-- ============================================================================
-- 0009_unified_platform_core.sql
-- Adds warden & security roles, anonymous reporting + DB-enforced masked view,
-- complaint_supports ("Me too") + auto-priority bump trigger, critical hazard
-- auto-escalation, app_settings, SLA auto-escalation function (+ pg_cron if
-- enabled), and Digital Campus ID profile fields.
-- ============================================================================

-- 1. Extend user_role enum with warden & security
ALTER TYPE public.user_role ADD VALUE IF NOT EXISTS 'warden';
ALTER TYPE public.user_role ADD VALUE IF NOT EXISTS 'security';

-- 2. Extend profiles with hostel_block & campus_id_token
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS hostel_block text,
  ADD COLUMN IF NOT EXISTS campus_id_token text UNIQUE;

CREATE INDEX IF NOT EXISTS idx_profiles_hostel_block ON public.profiles(hostel_block)
  WHERE hostel_block IS NOT NULL;

-- 3. Extend complaints with is_anonymous, support_count, sla_escalated_at
ALTER TABLE public.complaints
  ADD COLUMN IF NOT EXISTS is_anonymous boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS support_count integer NOT NULL DEFAULT 0 CHECK (support_count >= 0),
  ADD COLUMN IF NOT EXISTS sla_escalated_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_complaints_support_count ON public.complaints(support_count DESC);
CREATE INDEX IF NOT EXISTS idx_complaints_is_anonymous ON public.complaints(is_anonymous)
  WHERE is_anonymous = true;

-- 4. Complaint Supports ("Me too" — one upvote per user per complaint)
CREATE TABLE IF NOT EXISTS public.complaint_supports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  complaint_id uuid NOT NULL REFERENCES public.complaints(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  is_seed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_complaint_supports_user UNIQUE (complaint_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_complaint_supports_complaint_id
  ON public.complaint_supports(complaint_id);
CREATE INDEX IF NOT EXISTS idx_complaint_supports_user_id
  ON public.complaint_supports(user_id);

ALTER TABLE public.complaint_supports ENABLE ROW LEVEL SECURITY;

-- 5. Centralized app_settings table (routing, SLA hours, support-count priority thresholds)
CREATE TABLE IF NOT EXISTS public.app_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  description text,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS trg_set_updated_at ON public.app_settings;
CREATE TRIGGER trg_set_updated_at
  BEFORE UPDATE ON public.app_settings
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

INSERT INTO public.app_settings (key, value, description)
VALUES
  (
    'sla_hours_by_priority',
    '{"critical": 6, "high": 18, "medium": 48, "low": 72}'::jsonb,
    'Target SLA hours by complaint priority'
  ),
  (
    'support_priority_thresholds',
    '{"medium": 3, "high": 6, "critical": 12}'::jsonb,
    'Support count thresholds that automatically bump complaint priority'
  )
ON CONFLICT (key) DO NOTHING;

DROP POLICY IF EXISTS "app_settings_select_authenticated" ON public.app_settings;
CREATE POLICY "app_settings_select_authenticated"
  ON public.app_settings FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "app_settings_admin_write" ON public.app_settings;
CREATE POLICY "app_settings_admin_write"
  ON public.app_settings FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 6. Warden helper & updated can_access_complaint (supports 6 roles: security has NO complaint access)
CREATE OR REPLACE FUNCTION public.current_user_hostel_block()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.hostel_block
  FROM public.profiles p
  WHERE p.id = auth.uid()
    AND p.is_active = true
  LIMIT 1;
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
  v_hostel text;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN false;
  END IF;

  SELECT p.role, p.approval_status, p.department_id, p.hostel_block
    INTO v_role, v_approval, v_dept, v_hostel
  FROM public.profiles p
  WHERE p.id = auth.uid()
    AND p.is_active = true;

  IF v_role IS NULL THEN
    RETURN false;
  END IF;

  -- Security role has NO complaint access
  IF v_role = 'security' THEN
    RETURN false;
  END IF;

  IF v_role = 'admin' THEN
    RETURN true;
  END IF;

  IF v_role = 'staff' THEN
    RETURN public.is_staff_assigned_to_complaint(p_complaint_id);
  END IF;

  IF v_role = 'warden' AND v_approval = 'approved' THEN
    RETURN EXISTS (
      SELECT 1
      FROM public.complaints c
      JOIN public.locations l ON l.id = c.location_id
      WHERE c.id = p_complaint_id
        AND (
          c.reporter_id = auth.uid()
          OR (
            (c.category = 'hostel' OR l.type = 'hostel')
            AND (v_hostel IS NULL OR lower(l.building) LIKE '%' || lower(v_hostel) || '%')
          )
        )
    );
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

-- 7. RLS policies for complaint_supports
DROP POLICY IF EXISTS "complaint_supports_select_authenticated" ON public.complaint_supports;
CREATE POLICY "complaint_supports_select_authenticated"
  ON public.complaint_supports FOR SELECT
  TO authenticated
  USING (user_id = auth.uid() OR public.can_access_complaint(complaint_id));

DROP POLICY IF EXISTS "complaint_supports_insert_self" ON public.complaint_supports;
CREATE POLICY "complaint_supports_insert_self"
  ON public.complaint_supports FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND public.current_user_role() IN ('student', 'faculty', 'warden', 'admin')
    AND public.current_user_approval_status() = 'approved'
  );

DROP POLICY IF EXISTS "complaint_supports_delete_self" ON public.complaint_supports;
CREATE POLICY "complaint_supports_delete_self"
  ON public.complaint_supports FOR DELETE
  TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());

-- 8. Trigger: maintain support_count & auto-bump priority on threshold crossing
CREATE OR REPLACE FUNCTION public.sync_complaint_support_count()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_cid uuid;
  v_count integer;
  v_cur_priority public.complaint_priority;
  v_thresholds jsonb;
  v_med integer := 3;
  v_high integer := 6;
  v_crit integer := 12;
  v_next_priority public.complaint_priority;
BEGIN
  v_cid := COALESCE(NEW.complaint_id, OLD.complaint_id);

  SELECT COUNT(*)::integer INTO v_count
  FROM public.complaint_supports
  WHERE complaint_id = v_cid;

  SELECT priority INTO v_cur_priority
  FROM public.complaints
  WHERE id = v_cid;

  SELECT value INTO v_thresholds
  FROM public.app_settings
  WHERE key = 'support_priority_thresholds';

  IF v_thresholds IS NOT NULL THEN
    v_med := COALESCE((v_thresholds->>'medium')::integer, 3);
    v_high := COALESCE((v_thresholds->>'high')::integer, 6);
    v_crit := COALESCE((v_thresholds->>'critical')::integer, 12);
  END IF;

  v_next_priority := v_cur_priority;
  IF v_count >= v_crit THEN
    v_next_priority := 'critical';
  ELSIF v_count >= v_high AND v_cur_priority IN ('low', 'medium') THEN
    v_next_priority := 'high';
  ELSIF v_count >= v_med AND v_cur_priority = 'low' THEN
    v_next_priority := 'medium';
  END IF;

  UPDATE public.complaints
  SET support_count = v_count,
      priority = v_next_priority
  WHERE id = v_cid;

  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_complaint_supports_sync ON public.complaint_supports;
CREATE TRIGGER trg_complaint_supports_sync
  AFTER INSERT OR DELETE ON public.complaint_supports
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_complaint_support_count();

-- 9. Critical hazard auto-priority & short SLA (2 hours) on BEFORE INSERT
CREATE OR REPLACE FUNCTION public.complaints_auto_critical_hazard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_text text;
BEGIN
  v_text := lower(COALESCE(NEW.title, '') || ' ' || COALESCE(NEW.description, ''));
  IF v_text ~ '(fire|smoke|electrical hazard|water near wiring|short circuit|electric shock|gas leak|live wire)' THEN
    NEW.priority := 'critical';
    NEW.sla_due_at := COALESCE(NEW.created_at, now()) + interval '2 hours';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_complaints_auto_critical_hazard ON public.complaints;
CREATE TRIGGER trg_complaints_auto_critical_hazard
  BEFORE INSERT ON public.complaints
  FOR EACH ROW
  EXECUTE FUNCTION public.complaints_auto_critical_hazard();

-- 10. Secure Masked View for Anonymous Complaints (enforces identity hiding at DB layer)
CREATE OR REPLACE VIEW public.v_complaints_safe
WITH (security_invoker = true)
AS
SELECT
  c.id,
  c.ticket_id,
  c.title,
  c.description,
  c.category,
  c.priority,
  c.status,
  c.location_id,
  CASE
    WHEN c.is_anonymous AND c.reporter_id <> auth.uid() THEN NULL
    ELSE c.reporter_id
  END AS reporter_id,
  c.is_anonymous,
  c.department_id,
  c.support_count,
  c.ai_suggested_category,
  c.ai_suggested_priority,
  c.duplicate_of,
  c.sla_due_at,
  c.sla_escalated_at,
  c.resolved_at,
  c.is_seed,
  c.created_at,
  c.updated_at
FROM public.complaints c;

GRANT SELECT ON public.v_complaints_safe TO authenticated;

-- 11. SLA Auto-Escalation Function (for pg_cron or scheduled server invocation)
CREATE OR REPLACE FUNCTION public.escalate_breached_slas()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row record;
  v_count integer := 0;
BEGIN
  FOR v_row IN
    SELECT c.id, c.ticket_id, c.title, c.priority
    FROM public.complaints c
    WHERE c.status NOT IN ('resolved', 'verified', 'closed', 'rejected')
      AND c.sla_due_at IS NOT NULL
      AND c.sla_due_at < now()
      AND c.sla_escalated_at IS NULL
  LOOP
    UPDATE public.complaints
    SET sla_escalated_at = now()
    WHERE id = v_row.id;

    INSERT INTO public.notifications (user_id, type, title, message, complaint_id, link, is_seed)
    SELECT
      p.id,
      'sla_warning',
      format('SLA Escalation: %s (%s)', v_row.ticket_id, upper(v_row.priority::text)),
      format('Open complaint "%s" has breached its SLA target and requires urgent escalation.', left(v_row.title, 120)),
      v_row.id,
      format('/admin/complaints/%s', v_row.id),
      false
    FROM public.profiles p
    WHERE p.role = 'admin' AND p.is_active = true;

    v_count := v_count + 1;
  END LOOP;

  RETURN v_count;
END;
$$;

-- Schedule pg_cron job every 15 minutes if pg_cron extension is installed
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.schedule(
      'campusflow-sla-escalation',
      '*/15 * * * *',
      'SELECT public.escalate_breached_slas();'
    );
  END IF;
EXCEPTION WHEN OTHERS THEN
  NULL;
END $$;

-- 12. Add complaint_supports to Supabase Realtime publication
DO $$
BEGIN
  EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE public.complaint_supports;';
EXCEPTION
  WHEN duplicate_object THEN NULL;
  WHEN undefined_object THEN NULL;
END $$;
