-- ============================================================================
-- 0004_functions_and_triggers.sql
-- Helper functions (SECURITY DEFINER), updated_at, ticket_id, profile creation,
-- privilege escalation guard, status_history, notifications, and immutability
-- ============================================================================

-- 1. Generic updated_at trigger function
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- Apply updated_at triggers to all mutable tables
DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'departments',
    'complaint_categories',
    'profiles',
    'locations',
    'qr_codes',
    'complaints',
    'assignments',
    'comments',
    'announcements',
    'feedback'
  ]
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_set_updated_at ON public.%I;', tbl);
    EXECUTE format(
      'CREATE TRIGGER trg_set_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();',
      tbl
    );
  END LOOP;
END $$;

-- 2. Security helper functions for RLS (SECURITY DEFINER avoids recursive RLS on profiles)
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS public.user_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.role
  FROM public.profiles p
  WHERE p.id = auth.uid()
    AND p.is_active = true
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.current_user_approval_status()
RETURNS public.approval_status
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.approval_status
  FROM public.profiles p
  WHERE p.id = auth.uid()
    AND p.is_active = true
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.current_user_department_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.department_id
  FROM public.profiles p
  WHERE p.id = auth.uid()
    AND p.is_active = true
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(public.current_user_role() = 'admin', false);
$$;

CREATE OR REPLACE FUNCTION public.is_approved_faculty()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    public.current_user_role() = 'faculty'
    AND public.current_user_approval_status() = 'approved',
    false
  );
$$;

CREATE OR REPLACE FUNCTION public.is_staff()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(public.current_user_role() = 'staff', false);
$$;

CREATE OR REPLACE FUNCTION public.is_staff_assigned_to_complaint(p_complaint_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.assignments a
    WHERE a.complaint_id = p_complaint_id
      AND a.staff_id = auth.uid()
      AND a.is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.can_access_complaint(p_complaint_id uuid)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role public.user_role;
  v_approval public.approval_status;
  v_dept uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN false;
  END IF;

  SELECT p.role, p.approval_status, p.department_id
    INTO v_role, v_approval, v_dept
  FROM public.profiles p
  WHERE p.id = auth.uid()
    AND p.is_active = true;

  IF v_role IS NULL THEN
    RETURN false;
  END IF;

  IF v_role = 'admin' THEN
    RETURN true;
  END IF;

  IF v_role = 'staff' THEN
    RETURN public.is_staff_assigned_to_complaint(p_complaint_id);
  END IF;

  IF v_role = 'faculty' AND v_approval = 'approved' THEN
    RETURN EXISTS (
      SELECT 1
      FROM public.complaints c
      WHERE c.id = p_complaint_id
        AND (
          c.reporter_id = auth.uid()
          OR (v_dept IS NOT NULL AND c.department_id = v_dept)
        )
    );
  END IF;

  IF v_role = 'student' AND v_approval = 'approved' THEN
    RETURN EXISTS (
      SELECT 1
      FROM public.complaints c
      WHERE c.id = p_complaint_id
        AND c.reporter_id = auth.uid()
    );
  END IF;

  RETURN false;
END;
$$;

-- 3. Auto-create profile on auth.users signup (role ALWAYS defaults to 'student')
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_full_name text;
  v_requested_role_raw text;
  v_requested_role public.user_role := 'student';
  v_approval public.approval_status := 'approved';
  v_dept_id uuid := NULL;
  v_roll_or_emp text := NULL;
  v_phone text := NULL;
  v_is_seed boolean := false;
BEGIN
  v_full_name := NULLIF(trim(COALESCE(NEW.raw_user_meta_data->>'full_name', '')), '');
  IF v_full_name IS NULL OR char_length(v_full_name) < 2 THEN
    v_full_name := split_part(COALESCE(NEW.email, 'Campus User'), '@', 1);
    IF char_length(v_full_name) < 2 THEN
      v_full_name := 'Campus User';
    END IF;
  END IF;

  -- Only 'student' or 'faculty' may be requested via public signup.
  -- Actual role ALWAYS starts as 'student'; only an admin can elevate role.
  v_requested_role_raw := lower(COALESCE(NEW.raw_user_meta_data->>'requested_role', 'student'));
  IF v_requested_role_raw = 'faculty' THEN
    v_requested_role := 'faculty';
    v_approval := 'pending';
  ELSE
    v_requested_role := 'student';
    v_approval := 'approved';
  END IF;

  IF NULLIF(trim(COALESCE(NEW.raw_user_meta_data->>'department_id', '')), '') IS NOT NULL THEN
    BEGIN
      v_dept_id := (NEW.raw_user_meta_data->>'department_id')::uuid;
      IF NOT EXISTS (SELECT 1 FROM public.departments WHERE id = v_dept_id) THEN
        v_dept_id := NULL;
      END IF;
    EXCEPTION WHEN invalid_text_representation THEN
      v_dept_id := NULL;
    END;
  END IF;

  v_roll_or_emp := NULLIF(trim(COALESCE(NEW.raw_user_meta_data->>'roll_or_employee_id', '')), '');
  v_phone := NULLIF(trim(COALESCE(NEW.raw_user_meta_data->>'phone', '')), '');
  IF v_phone IS NOT NULL AND (char_length(v_phone) < 7 OR char_length(v_phone) > 20) THEN
    v_phone := NULL;
  END IF;

  IF lower(COALESCE(NEW.raw_user_meta_data->>'is_seed', 'false')) = 'true' THEN
    v_is_seed := true;
  END IF;

  INSERT INTO public.profiles (
    id,
    email,
    role,
    requested_role,
    approval_status,
    department_id,
    full_name,
    roll_or_employee_id,
    phone,
    is_active,
    is_seed
  ) VALUES (
    NEW.id,
    COALESCE(NEW.email, NEW.id::text || '@campusflow.local'),
    'student',
    v_requested_role,
    v_approval,
    v_dept_id,
    v_full_name,
    v_roll_or_emp,
    v_phone,
    true,
    v_is_seed
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- 4. Privilege escalation prevention on profiles
CREATE OR REPLACE FUNCTION public.prevent_profile_privilege_escalation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Allow service_role / postgres superuser migrations (auth.uid() IS NULL) and active admins
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    IF NEW.role IS DISTINCT FROM OLD.role
       OR NEW.requested_role IS DISTINCT FROM OLD.requested_role
       OR NEW.approval_status IS DISTINCT FROM OLD.approval_status
       OR NEW.is_active IS DISTINCT FROM OLD.is_active
       OR NEW.email IS DISTINCT FROM OLD.email
       OR NEW.is_seed IS DISTINCT FROM OLD.is_seed
    THEN
      RAISE EXCEPTION 'Only administrators can modify role, requested_role, approval_status, email, or active status.'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_profile_privilege_escalation ON public.profiles;
CREATE TRIGGER trg_prevent_profile_privilege_escalation
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_profile_privilege_escalation();

-- 5. Complaint BEFORE INSERT: generate CF-YYYY-NNNNNN ticket_id, default department & SLA
CREATE OR REPLACE FUNCTION public.complaints_before_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_seq bigint;
  v_year text;
  v_sla_hours integer := 48;
  v_default_dept uuid;
  v_multiplier numeric := 1.0;
BEGIN
  IF NEW.ticket_id IS NULL OR trim(NEW.ticket_id) = '' THEN
    v_seq := nextval('public.complaint_ticket_seq');
    v_year := to_char(COALESCE(NEW.created_at, now()) AT TIME ZONE 'UTC', 'YYYY');
    NEW.ticket_id := format('CF-%s-%s', v_year, lpad(v_seq::text, 6, '0'));
  END IF;

  SELECT cc.default_sla_hours, cc.default_department_id
    INTO v_sla_hours, v_default_dept
  FROM public.complaint_categories cc
  WHERE cc.slug = NEW.category;

  IF NEW.department_id IS NULL THEN
    -- Prefer location's department if set, else category's default department
    SELECT COALESCE(l.department_id, v_default_dept)
      INTO NEW.department_id
    FROM public.locations l
    WHERE l.id = NEW.location_id;
  END IF;

  IF NEW.sla_due_at IS NULL THEN
    v_multiplier := CASE NEW.priority
      WHEN 'critical' THEN 0.25
      WHEN 'high' THEN 0.5
      WHEN 'medium' THEN 1.0
      WHEN 'low' THEN 1.5
      ELSE 1.0
    END;
    NEW.sla_due_at := COALESCE(NEW.created_at, now())
      + make_interval(hours => GREATEST(2, round(COALESCE(v_sla_hours, 48) * v_multiplier)::integer));
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_complaints_before_insert ON public.complaints;
CREATE TRIGGER trg_complaints_before_insert
  BEFORE INSERT ON public.complaints
  FOR EACH ROW
  EXECUTE FUNCTION public.complaints_before_insert();

-- 6. Complaint BEFORE UPDATE: maintain resolved_at & prevent non-admin field tampering
CREATE OR REPLACE FUNCTION public.complaints_before_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF NEW.status = 'resolved' AND NEW.resolved_at IS NULL THEN
      NEW.resolved_at := now();
    ELSIF NEW.status = 'reopened' THEN
      NEW.resolved_at := NULL;
    END IF;
  END IF;

  -- Ticket ID and reporter_id are immutable
  IF NEW.ticket_id IS DISTINCT FROM OLD.ticket_id THEN
    RAISE EXCEPTION 'ticket_id cannot be modified.' USING ERRCODE = '42501';
  END IF;
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() AND NEW.reporter_id IS DISTINCT FROM OLD.reporter_id THEN
    RAISE EXCEPTION 'reporter_id cannot be modified.' USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_complaints_before_update ON public.complaints;
CREATE TRIGGER trg_complaints_before_update
  BEFORE UPDATE ON public.complaints
  FOR EACH ROW
  EXECUTE FUNCTION public.complaints_before_update();

-- 7. Complaint AFTER INSERT: append initial status_history & notify reporter
CREATE OR REPLACE FUNCTION public.complaints_after_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.status_history (
    complaint_id,
    from_status,
    to_status,
    changed_by,
    note,
    is_seed,
    created_at
  ) VALUES (
    NEW.id,
    NULL,
    NEW.status,
    COALESCE(auth.uid(), NEW.reporter_id),
    'Complaint submitted',
    NEW.is_seed,
    NEW.created_at
  );

  INSERT INTO public.notifications (
    user_id,
    type,
    title,
    message,
    complaint_id,
    link,
    is_seed,
    created_at
  ) VALUES (
    NEW.reporter_id,
    'complaint_created',
    format('Ticket %s submitted', NEW.ticket_id),
    format('Your complaint "%s" has been logged and queued for review.', left(NEW.title, 120)),
    NEW.id,
    format('/complaints/%s', NEW.id),
    NEW.is_seed,
    NEW.created_at
  );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_complaints_after_insert ON public.complaints;
CREATE TRIGGER trg_complaints_after_insert
  AFTER INSERT ON public.complaints
  FOR EACH ROW
  EXECUTE FUNCTION public.complaints_after_insert();

-- 8. Complaint AFTER UPDATE OF status: append status_history & notify stakeholders
CREATE OR REPLACE FUNCTION public.complaints_after_status_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor uuid;
  v_active_staff uuid;
BEGIN
  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  v_actor := auth.uid();

  INSERT INTO public.status_history (
    complaint_id,
    from_status,
    to_status,
    changed_by,
    note,
    is_seed
  ) VALUES (
    NEW.id,
    OLD.status,
    NEW.status,
    v_actor,
    format('Status changed from %s to %s', OLD.status, NEW.status),
    NEW.is_seed
  );

  -- Notify reporter (unless reporter made the change)
  IF v_actor IS NULL OR v_actor <> NEW.reporter_id THEN
    INSERT INTO public.notifications (
      user_id,
      type,
      title,
      message,
      complaint_id,
      link,
      is_seed
    ) VALUES (
      NEW.reporter_id,
      'status_changed',
      format('%s status: %s', NEW.ticket_id, replace(NEW.status::text, '_', ' ')),
      format('Complaint "%s" moved from %s to %s.', left(NEW.title, 100), OLD.status, NEW.status),
      NEW.id,
      format('/complaints/%s', NEW.id),
      NEW.is_seed
    );
  END IF;

  -- Notify active assigned staff if someone else changed status (e.g., reopened/verified)
  SELECT a.staff_id INTO v_active_staff
  FROM public.assignments a
  WHERE a.complaint_id = NEW.id AND a.is_active = true
  LIMIT 1;

  IF v_active_staff IS NOT NULL AND (v_actor IS NULL OR v_actor <> v_active_staff) THEN
    INSERT INTO public.notifications (
      user_id,
      type,
      title,
      message,
      complaint_id,
      link,
      is_seed
    ) VALUES (
      v_active_staff,
      'status_changed',
      format('%s updated to %s', NEW.ticket_id, replace(NEW.status::text, '_', ' ')),
      format('Assigned complaint "%s" is now %s.', left(NEW.title, 100), NEW.status),
      NEW.id,
      format('/staff/complaints/%s', NEW.id),
      NEW.is_seed
    );
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_complaints_status_history ON public.complaints;
CREATE TRIGGER trg_complaints_status_history
  AFTER UPDATE OF status ON public.complaints
  FOR EACH ROW
  EXECUTE FUNCTION public.complaints_after_status_change();

-- 9. Assignments notification trigger
CREATE OR REPLACE FUNCTION public.assignments_notify()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ticket_id text;
  v_title text;
BEGIN
  SELECT c.ticket_id, c.title INTO v_ticket_id, v_title
  FROM public.complaints c
  WHERE c.id = NEW.complaint_id;

  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.notifications (
      user_id,
      type,
      title,
      message,
      complaint_id,
      link,
      is_seed,
      created_at
    ) VALUES (
      NEW.staff_id,
      'assigned',
      format('New assignment: %s', COALESCE(v_ticket_id, 'Complaint')),
      format('You have been assigned "%s". Please review and accept.', left(COALESCE(v_title, ''), 120)),
      NEW.complaint_id,
      format('/staff/complaints/%s', NEW.complaint_id),
      NEW.is_seed,
      NEW.assigned_at
    );
  ELSIF TG_OP = 'UPDATE' AND NEW.status IS DISTINCT FROM OLD.status THEN
    IF NEW.status = 'accepted' THEN
      INSERT INTO public.notifications (user_id, type, title, message, complaint_id, link, is_seed)
      VALUES (
        NEW.assigned_by,
        'assignment_accepted',
        format('%s accepted by staff', COALESCE(v_ticket_id, 'Complaint')),
        format('Assigned staff accepted "%s".', left(COALESCE(v_title, ''), 120)),
        NEW.complaint_id,
        format('/admin/complaints/%s', NEW.complaint_id),
        NEW.is_seed
      );
    ELSIF NEW.status = 'rejected' THEN
      INSERT INTO public.notifications (user_id, type, title, message, complaint_id, link, is_seed)
      VALUES (
        NEW.assigned_by,
        'assignment_rejected',
        format('%s rejected by staff', COALESCE(v_ticket_id, 'Complaint')),
        format('Assignment rejected: %s', left(COALESCE(NEW.rejection_reason, 'No reason'), 160)),
        NEW.complaint_id,
        format('/admin/complaints/%s', NEW.complaint_id),
        NEW.is_seed
      );
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_assignments_notify ON public.assignments;
CREATE TRIGGER trg_assignments_notify
  AFTER INSERT OR UPDATE OF status ON public.assignments
  FOR EACH ROW
  EXECUTE FUNCTION public.assignments_notify();

-- 10. Comments notification trigger
CREATE OR REPLACE FUNCTION public.comments_notify()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ticket_id text;
  v_reporter_id uuid;
  v_active_staff uuid;
BEGIN
  SELECT c.ticket_id, c.reporter_id
    INTO v_ticket_id, v_reporter_id
  FROM public.complaints c
  WHERE c.id = NEW.complaint_id;

  -- Notify reporter for public comments authored by others
  IF NOT NEW.is_internal AND v_reporter_id IS NOT NULL AND v_reporter_id <> NEW.author_id THEN
    INSERT INTO public.notifications (user_id, type, title, message, complaint_id, link, is_seed, created_at)
    VALUES (
      v_reporter_id,
      'comment_added',
      format('New comment on %s', COALESCE(v_ticket_id, 'your complaint')),
      left(NEW.body, 160),
      NEW.complaint_id,
      format('/complaints/%s', NEW.complaint_id),
      NEW.is_seed,
      NEW.created_at
    );
  END IF;

  -- Notify active assignee if authored by someone else
  SELECT a.staff_id INTO v_active_staff
  FROM public.assignments a
  WHERE a.complaint_id = NEW.complaint_id AND a.is_active = true
  LIMIT 1;

  IF v_active_staff IS NOT NULL AND v_active_staff <> NEW.author_id THEN
    INSERT INTO public.notifications (user_id, type, title, message, complaint_id, link, is_seed, created_at)
    VALUES (
      v_active_staff,
      'comment_added',
      format('New update on %s', COALESCE(v_ticket_id, 'assigned complaint')),
      left(NEW.body, 160),
      NEW.complaint_id,
      format('/staff/complaints/%s', NEW.complaint_id),
      NEW.is_seed,
      NEW.created_at
    );
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_comments_notify ON public.comments;
CREATE TRIGGER trg_comments_notify
  AFTER INSERT ON public.comments
  FOR EACH ROW
  EXECUTE FUNCTION public.comments_notify();

-- 11. Append-only immutability triggers for status_history & audit_logs
CREATE OR REPLACE FUNCTION public.enforce_append_only()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Table % is append-only; UPDATE and DELETE operations are prohibited.', TG_TABLE_NAME
    USING ERRCODE = '42501';
END;
$$;

DROP TRIGGER IF EXISTS trg_status_history_immutable ON public.status_history;
CREATE TRIGGER trg_status_history_immutable
  BEFORE UPDATE OR DELETE ON public.status_history
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_append_only();

DROP TRIGGER IF EXISTS trg_audit_logs_immutable ON public.audit_logs;
CREATE TRIGGER trg_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_append_only();
