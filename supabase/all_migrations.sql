-- ============================================================================
-- CampusFlow — Combined SQL Migrations Bundle
-- Generated from supabase/migrations/ (23 files)
-- Safe to run in Supabase Dashboard -> SQL Editor (idempotent)
-- Note: Not wrapped in a single BEGIN/COMMIT so ALTER TYPE ADD VALUE statements
-- commit cleanly before subsequent statements reference new enum values.
-- ============================================================================

-- >>> BEGIN 0001_enums_and_extensions.sql
-- ============================================================================
-- 0001_enums_and_extensions.sql
-- Extensions, PostgreSQL enum types, and sequences for CampusFlow
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $$ BEGIN
  CREATE TYPE public.user_role AS ENUM ('student', 'faculty', 'staff', 'admin');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.approval_status AS ENUM ('approved', 'pending', 'rejected');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.location_type AS ENUM (
    'classroom',
    'lab',
    'hostel',
    'library',
    'canteen',
    'washroom',
    'parking',
    'auditorium',
    'office',
    'corridor',
    'sports',
    'other'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.complaint_category AS ENUM (
    'electrical',
    'plumbing',
    'it_network',
    'cleanliness',
    'furniture',
    'hvac',
    'safety_security',
    'hostel',
    'academic_infra',
    'other'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.complaint_priority AS ENUM ('low', 'medium', 'high', 'critical');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.complaint_status AS ENUM (
    'submitted',
    'under_review',
    'assigned',
    'accepted',
    'in_progress',
    'resolved',
    'verified',
    'closed',
    'rejected',
    'reopened'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.complaint_image_type AS ENUM ('reporter_evidence', 'resolution_proof');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.assignment_status AS ENUM (
    'pending',
    'accepted',
    'rejected',
    'reassigned',
    'completed'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.notification_type AS ENUM (
    'complaint_created',
    'status_changed',
    'assigned',
    'assignment_accepted',
    'assignment_rejected',
    'comment_added',
    'announcement',
    'sla_warning',
    'feedback_received',
    'account_approved'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE SEQUENCE IF NOT EXISTS public.complaint_ticket_seq
  START WITH 1
  INCREMENT BY 1
  NO MINVALUE
  NO MAXVALUE
  CACHE 1;
-- <<< END 0001_enums_and_extensions.sql

-- >>> BEGIN 0002_core_tables.sql
-- ============================================================================
-- 0002_core_tables.sql
-- Core domain tables, primary keys, foreign keys, CHECK and UNIQUE constraints
-- ============================================================================

-- 1. Departments
CREATE TABLE IF NOT EXISTS public.departments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE CHECK (char_length(trim(code)) >= 2 AND char_length(code) <= 20),
  name text NOT NULL UNIQUE CHECK (char_length(trim(name)) >= 2 AND char_length(name) <= 120),
  description text,
  contact_email text CHECK (contact_email IS NULL OR position('@' in contact_email) > 1),
  is_active boolean NOT NULL DEFAULT true,
  is_seed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Complaint Categories (metadata + SLA defaults linked to complaint_category enum)
CREATE TABLE IF NOT EXISTS public.complaint_categories (
  slug public.complaint_category PRIMARY KEY,
  label text NOT NULL UNIQUE,
  description text,
  default_department_id uuid REFERENCES public.departments(id) ON DELETE SET NULL,
  default_sla_hours integer NOT NULL DEFAULT 48 CHECK (default_sla_hours >= 1 AND default_sla_hours <= 720),
  is_active boolean NOT NULL DEFAULT true,
  is_seed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3. Profiles (1:1 with auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL UNIQUE,
  role public.user_role NOT NULL DEFAULT 'student',
  requested_role public.user_role NOT NULL DEFAULT 'student' CHECK (requested_role IN ('student', 'faculty')),
  approval_status public.approval_status NOT NULL DEFAULT 'approved',
  department_id uuid REFERENCES public.departments(id) ON DELETE SET NULL,
  full_name text NOT NULL CHECK (char_length(trim(full_name)) >= 2 AND char_length(full_name) <= 120),
  roll_or_employee_id text UNIQUE,
  phone text CHECK (phone IS NULL OR char_length(trim(phone)) BETWEEN 7 AND 20),
  avatar_url text,
  is_active boolean NOT NULL DEFAULT true,
  is_seed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 4. Campus Locations
CREATE TABLE IF NOT EXISTS public.locations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE CHECK (char_length(trim(code)) >= 2 AND char_length(code) <= 40),
  name text NOT NULL CHECK (char_length(trim(name)) >= 2 AND char_length(name) <= 160),
  building text NOT NULL CHECK (char_length(trim(building)) >= 1 AND char_length(building) <= 100),
  floor text NOT NULL CHECK (char_length(trim(floor)) >= 1 AND char_length(floor) <= 40),
  room text NOT NULL CHECK (char_length(trim(room)) >= 1 AND char_length(room) <= 60),
  type public.location_type NOT NULL,
  department_id uuid REFERENCES public.departments(id) ON DELETE SET NULL,
  description text,
  is_active boolean NOT NULL DEFAULT true,
  is_seed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_locations_building_floor_room UNIQUE (building, floor, room)
);

-- 5. QR Codes (linked to locations)
CREATE TABLE IF NOT EXISTS public.qr_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token text NOT NULL UNIQUE CHECK (char_length(trim(token)) >= 8 AND char_length(token) <= 128),
  location_id uuid NOT NULL REFERENCES public.locations(id) ON DELETE CASCADE,
  active boolean NOT NULL DEFAULT true,
  scan_count integer NOT NULL DEFAULT 0 CHECK (scan_count >= 0),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  is_seed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 6. Complaints
CREATE TABLE IF NOT EXISTS public.complaints (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id text NOT NULL UNIQUE,
  title text NOT NULL CHECK (char_length(trim(title)) >= 5 AND char_length(title) <= 200),
  description text NOT NULL CHECK (char_length(trim(description)) >= 10 AND char_length(description) <= 5000),
  category public.complaint_category NOT NULL,
  priority public.complaint_priority NOT NULL DEFAULT 'medium',
  status public.complaint_status NOT NULL DEFAULT 'submitted',
  location_id uuid NOT NULL REFERENCES public.locations(id) ON DELETE RESTRICT,
  reporter_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  department_id uuid REFERENCES public.departments(id) ON DELETE SET NULL,
  ai_suggested_category public.complaint_category,
  ai_suggested_priority public.complaint_priority,
  duplicate_of uuid REFERENCES public.complaints(id) ON DELETE SET NULL,
  sla_due_at timestamptz,
  resolved_at timestamptz,
  is_seed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_complaints_not_self_duplicate CHECK (duplicate_of IS NULL OR duplicate_of <> id),
  CONSTRAINT chk_complaints_resolved_after_created CHECK (resolved_at IS NULL OR resolved_at >= created_at)
);

-- 7. Complaint Images (reporter evidence vs resolution proof)
CREATE TABLE IF NOT EXISTS public.complaint_images (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  complaint_id uuid NOT NULL REFERENCES public.complaints(id) ON DELETE CASCADE,
  uploaded_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  image_type public.complaint_image_type NOT NULL,
  storage_bucket text NOT NULL CHECK (storage_bucket IN ('complaint-evidence', 'resolution-proof')),
  storage_path text NOT NULL UNIQUE,
  mime_type text NOT NULL CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp')),
  file_size_bytes integer NOT NULL CHECK (file_size_bytes > 0 AND file_size_bytes <= 5242880),
  caption text CHECK (caption IS NULL OR char_length(caption) <= 300),
  is_seed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_complaint_images_bucket_matches_type CHECK (
    (image_type = 'reporter_evidence' AND storage_bucket = 'complaint-evidence') OR
    (image_type = 'resolution_proof' AND storage_bucket = 'resolution-proof')
  )
);

-- 8. Staff Assignments
CREATE TABLE IF NOT EXISTS public.assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  complaint_id uuid NOT NULL REFERENCES public.complaints(id) ON DELETE CASCADE,
  staff_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  assigned_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  status public.assignment_status NOT NULL DEFAULT 'pending',
  rejection_reason text,
  is_active boolean NOT NULL DEFAULT true,
  assigned_at timestamptz NOT NULL DEFAULT now(),
  accepted_at timestamptz,
  rejected_at timestamptz,
  completed_at timestamptz,
  is_seed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_assignments_rejection_reason CHECK (
    status <> 'rejected' OR (rejection_reason IS NOT NULL AND char_length(trim(rejection_reason)) >= 5)
  )
);

-- 9. Status History (append-only)
CREATE TABLE IF NOT EXISTS public.status_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  complaint_id uuid NOT NULL REFERENCES public.complaints(id) ON DELETE CASCADE,
  from_status public.complaint_status,
  to_status public.complaint_status NOT NULL,
  changed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  note text CHECK (note IS NULL OR char_length(note) <= 1000),
  is_seed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 10. Comments
CREATE TABLE IF NOT EXISTS public.comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  complaint_id uuid NOT NULL REFERENCES public.complaints(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  body text NOT NULL CHECK (char_length(trim(body)) >= 1 AND char_length(body) <= 3000),
  is_internal boolean NOT NULL DEFAULT false,
  is_seed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 11. Announcements
CREATE TABLE IF NOT EXISTS public.announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL CHECK (char_length(trim(title)) >= 3 AND char_length(title) <= 200),
  body text NOT NULL CHECK (char_length(trim(body)) >= 5 AND char_length(body) <= 5000),
  department_id uuid REFERENCES public.departments(id) ON DELETE SET NULL,
  target_role public.user_role,
  created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  is_pinned boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  expires_at timestamptz,
  is_seed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 12. Notifications
CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type public.notification_type NOT NULL,
  title text NOT NULL CHECK (char_length(trim(title)) >= 1 AND char_length(title) <= 200),
  message text NOT NULL CHECK (char_length(trim(message)) >= 1 AND char_length(message) <= 1000),
  complaint_id uuid REFERENCES public.complaints(id) ON DELETE CASCADE,
  link text,
  is_read boolean NOT NULL DEFAULT false,
  read_at timestamptz,
  is_seed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 13. Feedback (one rating per complaint)
CREATE TABLE IF NOT EXISTS public.feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  complaint_id uuid NOT NULL UNIQUE REFERENCES public.complaints(id) ON DELETE CASCADE,
  submitted_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  rating smallint NOT NULL CHECK (rating >= 1 AND rating <= 5),
  comment text CHECK (comment IS NULL OR char_length(comment) <= 2000),
  is_seed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 14. Audit Logs (append-only)
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  action text NOT NULL CHECK (char_length(trim(action)) >= 2 AND char_length(action) <= 100),
  entity_type text NOT NULL CHECK (char_length(trim(entity_type)) >= 2 AND char_length(entity_type) <= 60),
  entity_id uuid,
  old_data jsonb,
  new_data jsonb,
  ip_address text,
  user_agent text,
  is_seed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
-- <<< END 0002_core_tables.sql

-- >>> BEGIN 0003_indexes.sql
-- ============================================================================
-- 0003_indexes.sql
-- Indexes on every foreign key and high-frequency query filters
-- ============================================================================

-- complaint_categories
CREATE INDEX IF NOT EXISTS idx_complaint_categories_default_dept
  ON public.complaint_categories(default_department_id);

-- profiles
CREATE INDEX IF NOT EXISTS idx_profiles_department_id ON public.profiles(department_id);
CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);
CREATE INDEX IF NOT EXISTS idx_profiles_approval_status ON public.profiles(approval_status);
CREATE INDEX IF NOT EXISTS idx_profiles_active_role ON public.profiles(role, is_active);

-- locations
CREATE INDEX IF NOT EXISTS idx_locations_department_id ON public.locations(department_id);
CREATE INDEX IF NOT EXISTS idx_locations_building ON public.locations(building);
CREATE INDEX IF NOT EXISTS idx_locations_type ON public.locations(type);

-- qr_codes
CREATE INDEX IF NOT EXISTS idx_qr_codes_location_id ON public.qr_codes(location_id);
CREATE INDEX IF NOT EXISTS idx_qr_codes_created_by ON public.qr_codes(created_by);
CREATE UNIQUE INDEX IF NOT EXISTS idx_qr_codes_active_location
  ON public.qr_codes(location_id)
  WHERE active = true;

-- complaints (all FKs + common filters)
CREATE INDEX IF NOT EXISTS idx_complaints_location_id ON public.complaints(location_id);
CREATE INDEX IF NOT EXISTS idx_complaints_reporter_id ON public.complaints(reporter_id);
CREATE INDEX IF NOT EXISTS idx_complaints_department_id ON public.complaints(department_id);
CREATE INDEX IF NOT EXISTS idx_complaints_duplicate_of ON public.complaints(duplicate_of);
CREATE INDEX IF NOT EXISTS idx_complaints_status ON public.complaints(status);
CREATE INDEX IF NOT EXISTS idx_complaints_priority ON public.complaints(priority);
CREATE INDEX IF NOT EXISTS idx_complaints_category ON public.complaints(category);
CREATE INDEX IF NOT EXISTS idx_complaints_created_at ON public.complaints(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_complaints_sla_due_at ON public.complaints(sla_due_at);
CREATE INDEX IF NOT EXISTS idx_complaints_status_priority_created
  ON public.complaints(status, priority, created_at DESC);

-- complaint_images
CREATE INDEX IF NOT EXISTS idx_complaint_images_complaint_id ON public.complaint_images(complaint_id);
CREATE INDEX IF NOT EXISTS idx_complaint_images_uploaded_by ON public.complaint_images(uploaded_by);
CREATE INDEX IF NOT EXISTS idx_complaint_images_type ON public.complaint_images(complaint_id, image_type);

-- assignments
CREATE INDEX IF NOT EXISTS idx_assignments_complaint_id ON public.assignments(complaint_id);
CREATE INDEX IF NOT EXISTS idx_assignments_staff_id ON public.assignments(staff_id);
CREATE INDEX IF NOT EXISTS idx_assignments_assigned_by ON public.assignments(assigned_by);
CREATE INDEX IF NOT EXISTS idx_assignments_staff_active ON public.assignments(staff_id, is_active, status);
CREATE UNIQUE INDEX IF NOT EXISTS idx_assignments_active_complaint
  ON public.assignments(complaint_id)
  WHERE is_active = true;

-- status_history
CREATE INDEX IF NOT EXISTS idx_status_history_complaint_id ON public.status_history(complaint_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_status_history_changed_by ON public.status_history(changed_by);

-- comments
CREATE INDEX IF NOT EXISTS idx_comments_complaint_id ON public.comments(complaint_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_comments_author_id ON public.comments(author_id);

-- announcements
CREATE INDEX IF NOT EXISTS idx_announcements_department_id ON public.announcements(department_id);
CREATE INDEX IF NOT EXISTS idx_announcements_created_by ON public.announcements(created_by);
CREATE INDEX IF NOT EXISTS idx_announcements_active_created
  ON public.announcements(is_active, is_pinned DESC, created_at DESC);

-- notifications
CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON public.notifications(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_complaint_id ON public.notifications(complaint_id);
CREATE INDEX IF NOT EXISTS idx_notifications_user_unread
  ON public.notifications(user_id, created_at DESC)
  WHERE is_read = false;

-- feedback
CREATE INDEX IF NOT EXISTS idx_feedback_submitted_by ON public.feedback(submitted_by);
CREATE INDEX IF NOT EXISTS idx_feedback_rating ON public.feedback(rating);

-- audit_logs
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_id ON public.audit_logs(actor_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON public.audit_logs(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON public.audit_logs(created_at DESC);
-- <<< END 0003_indexes.sql

-- >>> BEGIN 0004_functions_and_triggers.sql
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
-- <<< END 0004_functions_and_triggers.sql

-- >>> BEGIN 0005_rls_policies.sql
-- ============================================================================
-- 0005_rls_policies.sql
-- Row Level Security policies on EVERY application table
-- ============================================================================

-- Enable RLS on all 14 tables
ALTER TABLE public.departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.complaint_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.qr_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.complaints ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.complaint_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 1. departments
-- ============================================================================
DROP POLICY IF EXISTS "departments_select_public_active" ON public.departments;
CREATE POLICY "departments_select_public_active"
  ON public.departments FOR SELECT
  TO anon, authenticated
  USING (is_active = true OR public.is_admin());

DROP POLICY IF EXISTS "departments_admin_insert" ON public.departments;
CREATE POLICY "departments_admin_insert"
  ON public.departments FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "departments_admin_update" ON public.departments;
CREATE POLICY "departments_admin_update"
  ON public.departments FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "departments_admin_delete" ON public.departments;
CREATE POLICY "departments_admin_delete"
  ON public.departments FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- ============================================================================
-- 2. complaint_categories
-- ============================================================================
DROP POLICY IF EXISTS "complaint_categories_select_authenticated" ON public.complaint_categories;
CREATE POLICY "complaint_categories_select_authenticated"
  ON public.complaint_categories FOR SELECT
  TO authenticated
  USING (is_active = true OR public.is_admin());

DROP POLICY IF EXISTS "complaint_categories_admin_insert" ON public.complaint_categories;
CREATE POLICY "complaint_categories_admin_insert"
  ON public.complaint_categories FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "complaint_categories_admin_update" ON public.complaint_categories;
CREATE POLICY "complaint_categories_admin_update"
  ON public.complaint_categories FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "complaint_categories_admin_delete" ON public.complaint_categories;
CREATE POLICY "complaint_categories_admin_delete"
  ON public.complaint_categories FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- ============================================================================
-- 3. profiles (strict anti-privilege-escalation)
-- ============================================================================
DROP POLICY IF EXISTS "profiles_select_self" ON public.profiles;
CREATE POLICY "profiles_select_self"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (id = auth.uid());

DROP POLICY IF EXISTS "profiles_select_admin" ON public.profiles;
CREATE POLICY "profiles_select_admin"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS "profiles_select_faculty_department" ON public.profiles;
CREATE POLICY "profiles_select_faculty_department"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (
    public.is_approved_faculty()
    AND department_id IS NOT NULL
    AND department_id = public.current_user_department_id()
  );

DROP POLICY IF EXISTS "profiles_select_staff_assigned_contacts" ON public.profiles;
CREATE POLICY "profiles_select_staff_assigned_contacts"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (
    public.is_staff()
    AND EXISTS (
      SELECT 1
      FROM public.assignments a
      JOIN public.complaints c ON c.id = a.complaint_id
      WHERE a.staff_id = auth.uid()
        AND a.is_active = true
        AND (c.reporter_id = profiles.id OR a.assigned_by = profiles.id)
    )
  );

DROP POLICY IF EXISTS "profiles_insert_admin_only" ON public.profiles;
CREATE POLICY "profiles_insert_admin_only"
  ON public.profiles FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "profiles_update_self_non_privileged" ON public.profiles;
CREATE POLICY "profiles_update_self_non_privileged"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (id = auth.uid())
  WITH CHECK (
    id = auth.uid()
    AND role = public.current_user_role()
    AND approval_status = public.current_user_approval_status()
    AND is_active = true
  );

DROP POLICY IF EXISTS "profiles_update_admin" ON public.profiles;
CREATE POLICY "profiles_update_admin"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "profiles_delete_admin" ON public.profiles;
CREATE POLICY "profiles_delete_admin"
  ON public.profiles FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- ============================================================================
-- 4. locations
-- ============================================================================
DROP POLICY IF EXISTS "locations_select_authenticated" ON public.locations;
CREATE POLICY "locations_select_authenticated"
  ON public.locations FOR SELECT
  TO authenticated
  USING (is_active = true OR public.is_admin());

DROP POLICY IF EXISTS "locations_admin_insert" ON public.locations;
CREATE POLICY "locations_admin_insert"
  ON public.locations FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "locations_admin_update" ON public.locations;
CREATE POLICY "locations_admin_update"
  ON public.locations FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "locations_admin_delete" ON public.locations;
CREATE POLICY "locations_admin_delete"
  ON public.locations FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- ============================================================================
-- 5. qr_codes
-- ============================================================================
DROP POLICY IF EXISTS "qr_codes_select_authenticated" ON public.qr_codes;
CREATE POLICY "qr_codes_select_authenticated"
  ON public.qr_codes FOR SELECT
  TO authenticated
  USING (active = true OR public.is_admin());

DROP POLICY IF EXISTS "qr_codes_admin_insert" ON public.qr_codes;
CREATE POLICY "qr_codes_admin_insert"
  ON public.qr_codes FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "qr_codes_admin_update" ON public.qr_codes;
CREATE POLICY "qr_codes_admin_update"
  ON public.qr_codes FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "qr_codes_admin_delete" ON public.qr_codes;
CREATE POLICY "qr_codes_admin_delete"
  ON public.qr_codes FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- ============================================================================
-- 6. complaints
-- Students: own only. Faculty: own + department. Staff: assigned only. Admin: all.
-- ============================================================================
DROP POLICY IF EXISTS "complaints_select_scoped" ON public.complaints;
CREATE POLICY "complaints_select_scoped"
  ON public.complaints FOR SELECT
  TO authenticated
  USING (public.can_access_complaint(id));

DROP POLICY IF EXISTS "complaints_insert_reporter" ON public.complaints;
CREATE POLICY "complaints_insert_reporter"
  ON public.complaints FOR INSERT
  TO authenticated
  WITH CHECK (
    reporter_id = auth.uid()
    AND (
      public.is_admin()
      OR (
        public.current_user_role() IN ('student', 'faculty')
        AND public.current_user_approval_status() = 'approved'
        AND status = 'submitted'
      )
    )
  );

DROP POLICY IF EXISTS "complaints_update_admin" ON public.complaints;
CREATE POLICY "complaints_update_admin"
  ON public.complaints FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "complaints_update_staff_assigned" ON public.complaints;
CREATE POLICY "complaints_update_staff_assigned"
  ON public.complaints FOR UPDATE
  TO authenticated
  USING (
    public.is_staff()
    AND public.is_staff_assigned_to_complaint(id)
  )
  WITH CHECK (
    public.is_staff()
    AND public.is_staff_assigned_to_complaint(id)
    AND status IN ('accepted', 'in_progress', 'resolved')
  );

DROP POLICY IF EXISTS "complaints_update_reporter" ON public.complaints;
CREATE POLICY "complaints_update_reporter"
  ON public.complaints FOR UPDATE
  TO authenticated
  USING (
    reporter_id = auth.uid()
    AND public.current_user_role() IN ('student', 'faculty')
    AND public.current_user_approval_status() = 'approved'
    AND status IN ('submitted', 'resolved')
  )
  WITH CHECK (
    reporter_id = auth.uid()
    AND status IN ('submitted', 'verified', 'reopened')
  );

DROP POLICY IF EXISTS "complaints_delete_admin" ON public.complaints;
CREATE POLICY "complaints_delete_admin"
  ON public.complaints FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- ============================================================================
-- 7. complaint_images
-- ============================================================================
DROP POLICY IF EXISTS "complaint_images_select_scoped" ON public.complaint_images;
CREATE POLICY "complaint_images_select_scoped"
  ON public.complaint_images FOR SELECT
  TO authenticated
  USING (public.can_access_complaint(complaint_id));

DROP POLICY IF EXISTS "complaint_images_insert_reporter" ON public.complaint_images;
CREATE POLICY "complaint_images_insert_reporter"
  ON public.complaint_images FOR INSERT
  TO authenticated
  WITH CHECK (
    uploaded_by = auth.uid()
    AND image_type = 'reporter_evidence'
    AND storage_bucket = 'complaint-evidence'
    AND EXISTS (
      SELECT 1
      FROM public.complaints c
      WHERE c.id = complaint_id
        AND c.reporter_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "complaint_images_insert_staff_resolution" ON public.complaint_images;
CREATE POLICY "complaint_images_insert_staff_resolution"
  ON public.complaint_images FOR INSERT
  TO authenticated
  WITH CHECK (
    uploaded_by = auth.uid()
    AND image_type = 'resolution_proof'
    AND storage_bucket = 'resolution-proof'
    AND public.is_staff()
    AND public.is_staff_assigned_to_complaint(complaint_id)
  );

DROP POLICY IF EXISTS "complaint_images_insert_admin" ON public.complaint_images;
CREATE POLICY "complaint_images_insert_admin"
  ON public.complaint_images FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "complaint_images_update_admin" ON public.complaint_images;
CREATE POLICY "complaint_images_update_admin"
  ON public.complaint_images FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "complaint_images_delete_owner_or_admin" ON public.complaint_images;
CREATE POLICY "complaint_images_delete_owner_or_admin"
  ON public.complaint_images FOR DELETE
  TO authenticated
  USING (
    public.is_admin()
    OR (
      uploaded_by = auth.uid()
      AND EXISTS (
        SELECT 1
        FROM public.complaints c
        WHERE c.id = complaint_id
          AND c.status = 'submitted'
      )
    )
  );

-- ============================================================================
-- 8. assignments
-- ============================================================================
DROP POLICY IF EXISTS "assignments_select_scoped" ON public.assignments;
CREATE POLICY "assignments_select_scoped"
  ON public.assignments FOR SELECT
  TO authenticated
  USING (
    public.is_admin()
    OR staff_id = auth.uid()
    OR public.can_access_complaint(complaint_id)
  );

DROP POLICY IF EXISTS "assignments_insert_admin" ON public.assignments;
CREATE POLICY "assignments_insert_admin"
  ON public.assignments FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "assignments_update_admin" ON public.assignments;
CREATE POLICY "assignments_update_admin"
  ON public.assignments FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "assignments_update_staff_self" ON public.assignments;
CREATE POLICY "assignments_update_staff_self"
  ON public.assignments FOR UPDATE
  TO authenticated
  USING (
    public.is_staff()
    AND staff_id = auth.uid()
    AND is_active = true
  )
  WITH CHECK (
    public.is_staff()
    AND staff_id = auth.uid()
    AND status IN ('accepted', 'rejected', 'completed')
  );

DROP POLICY IF EXISTS "assignments_delete_admin" ON public.assignments;
CREATE POLICY "assignments_delete_admin"
  ON public.assignments FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- ============================================================================
-- 9. status_history (append-only; no UPDATE/DELETE policies)
-- ============================================================================
DROP POLICY IF EXISTS "status_history_select_scoped" ON public.status_history;
CREATE POLICY "status_history_select_scoped"
  ON public.status_history FOR SELECT
  TO authenticated
  USING (public.can_access_complaint(complaint_id));

DROP POLICY IF EXISTS "status_history_insert_admin" ON public.status_history;
CREATE POLICY "status_history_insert_admin"
  ON public.status_history FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

-- ============================================================================
-- 10. comments
-- ============================================================================
DROP POLICY IF EXISTS "comments_select_scoped" ON public.comments;
CREATE POLICY "comments_select_scoped"
  ON public.comments FOR SELECT
  TO authenticated
  USING (
    public.can_access_complaint(complaint_id)
    AND (
      is_internal = false
      OR public.current_user_role() IN ('staff', 'admin')
    )
  );

DROP POLICY IF EXISTS "comments_insert_scoped" ON public.comments;
CREATE POLICY "comments_insert_scoped"
  ON public.comments FOR INSERT
  TO authenticated
  WITH CHECK (
    author_id = auth.uid()
    AND public.can_access_complaint(complaint_id)
    AND (
      is_internal = false
      OR public.current_user_role() IN ('staff', 'admin')
    )
  );

DROP POLICY IF EXISTS "comments_update_author_or_admin" ON public.comments;
CREATE POLICY "comments_update_author_or_admin"
  ON public.comments FOR UPDATE
  TO authenticated
  USING (author_id = auth.uid() OR public.is_admin())
  WITH CHECK (author_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "comments_delete_admin" ON public.comments;
CREATE POLICY "comments_delete_admin"
  ON public.comments FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- ============================================================================
-- 11. announcements
-- ============================================================================
DROP POLICY IF EXISTS "announcements_select_targeted" ON public.announcements;
CREATE POLICY "announcements_select_targeted"
  ON public.announcements FOR SELECT
  TO authenticated
  USING (
    public.is_admin()
    OR (
      is_active = true
      AND (expires_at IS NULL OR expires_at > now())
      AND (target_role IS NULL OR target_role = public.current_user_role())
      AND (department_id IS NULL OR department_id = public.current_user_department_id())
    )
  );

DROP POLICY IF EXISTS "announcements_admin_insert" ON public.announcements;
CREATE POLICY "announcements_admin_insert"
  ON public.announcements FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin() AND created_by = auth.uid());

DROP POLICY IF EXISTS "announcements_admin_update" ON public.announcements;
CREATE POLICY "announcements_admin_update"
  ON public.announcements FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "announcements_admin_delete" ON public.announcements;
CREATE POLICY "announcements_admin_delete"
  ON public.announcements FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- ============================================================================
-- 12. notifications
-- ============================================================================
DROP POLICY IF EXISTS "notifications_select_owner" ON public.notifications;
CREATE POLICY "notifications_select_owner"
  ON public.notifications FOR SELECT
  TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "notifications_insert_admin" ON public.notifications;
CREATE POLICY "notifications_insert_admin"
  ON public.notifications FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "notifications_update_owner" ON public.notifications;
CREATE POLICY "notifications_update_owner"
  ON public.notifications FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid() OR public.is_admin())
  WITH CHECK (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "notifications_delete_owner" ON public.notifications;
CREATE POLICY "notifications_delete_owner"
  ON public.notifications FOR DELETE
  TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());

-- ============================================================================
-- 13. feedback
-- ============================================================================
DROP POLICY IF EXISTS "feedback_select_scoped" ON public.feedback;
CREATE POLICY "feedback_select_scoped"
  ON public.feedback FOR SELECT
  TO authenticated
  USING (public.can_access_complaint(complaint_id));

DROP POLICY IF EXISTS "feedback_insert_reporter" ON public.feedback;
CREATE POLICY "feedback_insert_reporter"
  ON public.feedback FOR INSERT
  TO authenticated
  WITH CHECK (
    submitted_by = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.complaints c
      WHERE c.id = complaint_id
        AND c.reporter_id = auth.uid()
        AND c.status IN ('resolved', 'verified', 'closed')
    )
  );

DROP POLICY IF EXISTS "feedback_update_owner_or_admin" ON public.feedback;
CREATE POLICY "feedback_update_owner_or_admin"
  ON public.feedback FOR UPDATE
  TO authenticated
  USING (submitted_by = auth.uid() OR public.is_admin())
  WITH CHECK (submitted_by = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "feedback_delete_admin" ON public.feedback;
CREATE POLICY "feedback_delete_admin"
  ON public.feedback FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- ============================================================================
-- 14. audit_logs (admin read/insert only; append-only)
-- ============================================================================
DROP POLICY IF EXISTS "audit_logs_select_admin" ON public.audit_logs;
CREATE POLICY "audit_logs_select_admin"
  ON public.audit_logs FOR SELECT
  TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS "audit_logs_insert_admin" ON public.audit_logs;
CREATE POLICY "audit_logs_insert_admin"
  ON public.audit_logs FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());
-- <<< END 0005_rls_policies.sql

-- >>> BEGIN 0006_storage_buckets_and_policies.sql
-- ============================================================================
-- 0006_storage_buckets_and_policies.sql
-- Storage buckets (complaint-evidence, resolution-proof, avatars) + RLS
-- ============================================================================

-- Safe UUID parser helper so storage path checks never throw cast exceptions
CREATE OR REPLACE FUNCTION public.try_parse_uuid(p_text text)
RETURNS uuid
LANGUAGE plpgsql
IMMUTABLE
AS $$
BEGIN
  RETURN p_text::uuid;
EXCEPTION WHEN invalid_text_representation THEN
  RETURN NULL;
END;
$$;

-- Create or update buckets with strict size and MIME limits
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  (
    'complaint-evidence',
    'complaint-evidence',
    false,
    5242880,
    ARRAY['image/jpeg', 'image/png', 'image/webp']
  ),
  (
    'resolution-proof',
    'resolution-proof',
    false,
    5242880,
    ARRAY['image/jpeg', 'image/png', 'image/webp']
  ),
  (
    'avatars',
    'avatars',
    true,
    2097152,
    ARRAY['image/jpeg', 'image/png', 'image/webp']
  )
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- ============================================================================
-- Bucket 1: complaint-evidence (path: <complaint_id>/<uploader_id>/<filename>)
-- ============================================================================
DROP POLICY IF EXISTS "storage_complaint_evidence_select" ON storage.objects;
CREATE POLICY "storage_complaint_evidence_select"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'complaint-evidence'
    AND (
      public.is_admin()
      OR public.can_access_complaint(public.try_parse_uuid((storage.foldername(name))[1]))
    )
  );

DROP POLICY IF EXISTS "storage_complaint_evidence_insert" ON storage.objects;
CREATE POLICY "storage_complaint_evidence_insert"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'complaint-evidence'
    AND (
      public.is_admin()
      OR (
        (storage.foldername(name))[2] = auth.uid()::text
        AND EXISTS (
          SELECT 1
          FROM public.complaints c
          WHERE c.id = public.try_parse_uuid((storage.foldername(name))[1])
            AND c.reporter_id = auth.uid()
        )
      )
    )
  );

DROP POLICY IF EXISTS "storage_complaint_evidence_delete" ON storage.objects;
CREATE POLICY "storage_complaint_evidence_delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'complaint-evidence'
    AND (
      public.is_admin()
      OR (storage.foldername(name))[2] = auth.uid()::text
    )
  );

-- ============================================================================
-- Bucket 2: resolution-proof (path: <complaint_id>/<staff_id>/<filename>)
-- ============================================================================
DROP POLICY IF EXISTS "storage_resolution_proof_select" ON storage.objects;
CREATE POLICY "storage_resolution_proof_select"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'resolution-proof'
    AND (
      public.is_admin()
      OR public.can_access_complaint(public.try_parse_uuid((storage.foldername(name))[1]))
    )
  );

DROP POLICY IF EXISTS "storage_resolution_proof_insert" ON storage.objects;
CREATE POLICY "storage_resolution_proof_insert"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'resolution-proof'
    AND (
      public.is_admin()
      OR (
        public.is_staff()
        AND (storage.foldername(name))[2] = auth.uid()::text
        AND public.is_staff_assigned_to_complaint(public.try_parse_uuid((storage.foldername(name))[1]))
      )
    )
  );

DROP POLICY IF EXISTS "storage_resolution_proof_delete" ON storage.objects;
CREATE POLICY "storage_resolution_proof_delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'resolution-proof'
    AND (
      public.is_admin()
      OR (
        public.is_staff()
        AND (storage.foldername(name))[2] = auth.uid()::text
      )
    )
  );

-- ============================================================================
-- Bucket 3: avatars (path: <user_id>/<filename>)
-- ============================================================================
DROP POLICY IF EXISTS "storage_avatars_public_select" ON storage.objects;
CREATE POLICY "storage_avatars_public_select"
  ON storage.objects FOR SELECT
  TO public
  USING (bucket_id = 'avatars');

DROP POLICY IF EXISTS "storage_avatars_owner_insert" ON storage.objects;
CREATE POLICY "storage_avatars_owner_insert"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'avatars'
    AND (
      public.is_admin()
      OR (storage.foldername(name))[1] = auth.uid()::text
    )
  );

DROP POLICY IF EXISTS "storage_avatars_owner_update" ON storage.objects;
CREATE POLICY "storage_avatars_owner_update"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (
      public.is_admin()
      OR (storage.foldername(name))[1] = auth.uid()::text
    )
  )
  WITH CHECK (
    bucket_id = 'avatars'
    AND (
      public.is_admin()
      OR (storage.foldername(name))[1] = auth.uid()::text
    )
  );

DROP POLICY IF EXISTS "storage_avatars_owner_delete" ON storage.objects;
CREATE POLICY "storage_avatars_owner_delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (
      public.is_admin()
      OR (storage.foldername(name))[1] = auth.uid()::text
    )
  );
-- <<< END 0006_storage_buckets_and_policies.sql

-- >>> BEGIN 0007_realtime_and_workflow_enhancements.sql
-- ============================================================================
-- 0007_realtime_and_workflow_enhancements.sql
-- Enables Supabase Realtime publications on workflow tables, adds announcement
-- notification fanout trigger, and allows reporters to cancel submitted tickets
-- ============================================================================

-- 1. Enable Supabase Realtime publication (idempotent)
DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'notifications',
    'complaints',
    'assignments',
    'comments',
    'announcements'
  ]
  LOOP
    BEGIN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I;', tbl);
    EXCEPTION
      WHEN duplicate_object THEN NULL;
      WHEN undefined_object THEN NULL;
    END;
  END LOOP;
END $$;

-- 2. Inline reporter ownership on SELECT so INSERT ... RETURNING works cleanly
--    alongside STABLE can_access_complaint(id)
DROP POLICY IF EXISTS "complaints_select_scoped" ON public.complaints;
CREATE POLICY "complaints_select_scoped"
  ON public.complaints FOR SELECT
  TO authenticated
  USING (
    (
      reporter_id = auth.uid()
      AND public.current_user_role() IN ('student', 'faculty', 'admin')
      AND public.current_user_approval_status() = 'approved'
    )
    OR public.can_access_complaint(id)
  );

-- 3. Allow reporters to cancel their own complaint while still 'submitted'
--    and allow approved faculty to verify resolved complaints in their department
DROP POLICY IF EXISTS "complaints_update_reporter" ON public.complaints;
CREATE POLICY "complaints_update_reporter"
  ON public.complaints FOR UPDATE
  TO authenticated
  USING (
    (
      reporter_id = auth.uid()
      AND public.current_user_role() IN ('student', 'faculty')
      AND public.current_user_approval_status() = 'approved'
      AND status IN ('submitted', 'resolved')
    )
    OR (
      public.is_approved_faculty()
      AND department_id IS NOT NULL
      AND department_id = public.current_user_department_id()
      AND status = 'resolved'
    )
  )
  WITH CHECK (
    (
      reporter_id = auth.uid()
      AND status IN ('submitted', 'verified', 'closed', 'reopened')
    )
    OR (
      public.is_approved_faculty()
      AND department_id IS NOT NULL
      AND department_id = public.current_user_department_id()
      AND status IN ('verified', 'closed')
    )
  );

-- 3. Announcement fanout notification trigger
CREATE OR REPLACE FUNCTION public.announcements_notify()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.is_active = true AND NEW.is_seed = false THEN
    INSERT INTO public.notifications (
      user_id,
      type,
      title,
      message,
      link,
      is_seed
    )
    SELECT
      p.id,
      'announcement',
      format('Announcement: %s', left(NEW.title, 150)),
      left(NEW.body, 300),
      '/notifications',
      false
    FROM public.profiles p
    WHERE p.is_active = true
      AND p.approval_status = 'approved'
      AND p.id <> NEW.created_by
      AND (NEW.target_role IS NULL OR p.role = NEW.target_role)
      AND (NEW.department_id IS NULL OR p.department_id = NEW.department_id);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_announcements_notify ON public.announcements;
CREATE TRIGGER trg_announcements_notify
  AFTER INSERT ON public.announcements
  FOR EACH ROW
  EXECUTE FUNCTION public.announcements_notify();
-- <<< END 0007_realtime_and_workflow_enhancements.sql

-- >>> BEGIN 0008_analytics_pg_trgm.sql
-- ============================================================================
-- 0008_analytics_pg_trgm.sql
-- Enables pg_trgm for duplicate detection, adds analytics composite indexes,
-- and provides SQL views & RPCs for recurring problems and similarity search
-- ============================================================================

-- 1. Trigram extension & GIN indexes for fast similarity / duplicate search
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX IF NOT EXISTS idx_complaints_title_trgm
  ON public.complaints USING gin (title gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_complaints_description_trgm
  ON public.complaints USING gin (description gin_trgm_ops);

-- 2. Composite analytics indexes (checked via EXPLAIN on heavy analytics queries)
CREATE INDEX IF NOT EXISTS idx_complaints_location_category_created
  ON public.complaints(location_id, category, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_complaints_dept_status_created
  ON public.complaints(department_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_complaints_resolved_at
  ON public.complaints(resolved_at DESC)
  WHERE resolved_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_feedback_created_at
  ON public.feedback(created_at DESC);

-- 3. SQL View: Recurring / Chronic Problems (3+ complaints in 30 days at same location + category)
CREATE OR REPLACE VIEW public.v_recurring_problems
WITH (security_invoker = true)
AS
SELECT
  c.location_id,
  l.code AS location_code,
  l.name AS location_name,
  l.building,
  l.floor,
  l.room,
  c.category,
  c.department_id,
  COUNT(*)::integer AS complaint_count_30d,
  COUNT(*) FILTER (WHERE c.status NOT IN ('resolved', 'verified', 'closed', 'rejected'))::integer AS open_count,
  MAX(c.created_at) AS latest_reported_at
FROM public.complaints c
JOIN public.locations l ON l.id = c.location_id
WHERE c.created_at >= (now() - interval '30 days')
  AND c.status <> 'rejected'
GROUP BY c.location_id, l.code, l.name, l.building, l.floor, l.room, c.category, c.department_id
HAVING COUNT(*) >= 3
ORDER BY complaint_count_30d DESC, latest_reported_at DESC;

-- 4. RPC: Find similar open complaints at the same location using pg_trgm similarity
CREATE OR REPLACE FUNCTION public.find_similar_open_complaints(
  p_location_id uuid,
  p_query text,
  p_limit integer DEFAULT 5
)
RETURNS TABLE (
  id uuid,
  ticket_id text,
  title text,
  category public.complaint_category,
  status public.complaint_status,
  created_at timestamptz,
  similarity_score real
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    c.id,
    c.ticket_id,
    c.title,
    c.category,
    c.status,
    c.created_at,
    GREATEST(
      similarity(lower(c.title), lower(p_query)),
      similarity(lower(left(c.description, 300)), lower(p_query))
    ) AS similarity_score
  FROM public.complaints c
  WHERE c.location_id = p_location_id
    AND c.status NOT IN ('closed', 'rejected')
    AND c.created_at >= (now() - interval '30 days')
    AND (
      similarity(lower(c.title), lower(p_query)) >= 0.15
      OR similarity(lower(left(c.description, 300)), lower(p_query)) >= 0.12
    )
  ORDER BY similarity_score DESC, c.created_at DESC
  LIMIT GREATEST(1, LEAST(p_limit, 10));
$$;

REVOKE ALL ON FUNCTION public.find_similar_open_complaints(uuid, text, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.find_similar_open_complaints(uuid, text, integer) TO authenticated;
-- <<< END 0008_analytics_pg_trgm.sql

-- >>> BEGIN 0009_unified_platform_core.sql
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
-- <<< END 0009_unified_platform_core.sql

-- >>> BEGIN 0010_qr_attendance.sql
-- ============================================================================
-- Migration 0010: Module A — QR Attendance (Rotating 30s HMAC QR)
-- ============================================================================

-- 1. Extend notification_type enum for attendance alerts
ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'attendance_low_warning';
ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'attendance_override';

-- 2. Courses
CREATE TABLE IF NOT EXISTS public.courses (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code          text NOT NULL UNIQUE,
  name          text NOT NULL,
  department_id uuid REFERENCES public.departments(id) ON DELETE SET NULL,
  credits       smallint NOT NULL DEFAULT 3 CHECK (credits BETWEEN 1 AND 8),
  semester      text NOT NULL DEFAULT 'Fall 2026',
  is_active     boolean NOT NULL DEFAULT true,
  is_seed       boolean NOT NULL DEFAULT false,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

-- 3. Sections (course offering taught by a faculty member)
CREATE TABLE IF NOT EXISTS public.sections (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id           uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  name                text NOT NULL,
  faculty_id          uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  academic_term       text NOT NULL DEFAULT '2026-27',
  min_attendance_pct  smallint NOT NULL DEFAULT 75 CHECK (min_attendance_pct BETWEEN 1 AND 100),
  is_seed             boolean NOT NULL DEFAULT false,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  UNIQUE (course_id, name, academic_term)
);

-- 4. Enrollments (students enrolled in a section)
CREATE TABLE IF NOT EXISTS public.enrollments (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  section_id  uuid NOT NULL REFERENCES public.sections(id) ON DELETE CASCADE,
  student_id  uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  enrolled_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  is_seed     boolean NOT NULL DEFAULT false,
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (section_id, student_id)
);

-- 5. Class Sessions (each lecture/lab instance with rotating QR window)
CREATE TABLE IF NOT EXISTS public.class_sessions (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  section_id            uuid NOT NULL REFERENCES public.sections(id) ON DELETE CASCADE,
  faculty_id            uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  location_id           uuid REFERENCES public.locations(id) ON DELETE SET NULL,
  session_date          date NOT NULL DEFAULT CURRENT_DATE,
  starts_at             timestamptz NOT NULL DEFAULT now(),
  ends_at               timestamptz NOT NULL,
  status                text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  require_single_device boolean NOT NULL DEFAULT true,
  topic                 text,
  closed_at             timestamptz,
  is_seed               boolean NOT NULL DEFAULT false,
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at)
);

-- 6. Attendance Records (one per student per session)
CREATE TABLE IF NOT EXISTS public.attendance_records (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id         uuid NOT NULL REFERENCES public.class_sessions(id) ON DELETE CASCADE,
  student_id         uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status             text NOT NULL DEFAULT 'present' CHECK (status IN ('present', 'absent', 'excused')),
  marked_at          timestamptz NOT NULL DEFAULT now(),
  marked_via         text NOT NULL DEFAULT 'qr' CHECK (marked_via IN ('qr', 'manual_override')),
  device_fingerprint text,
  override_reason    text,
  overridden_by      uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  is_seed            boolean NOT NULL DEFAULT false,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  UNIQUE (session_id, student_id)
);

-- 7. Indexes on all FKs and common filters
CREATE INDEX IF NOT EXISTS idx_courses_department ON public.courses(department_id);
CREATE INDEX IF NOT EXISTS idx_sections_course ON public.sections(course_id);
CREATE INDEX IF NOT EXISTS idx_sections_faculty ON public.sections(faculty_id);
CREATE INDEX IF NOT EXISTS idx_enrollments_section ON public.enrollments(section_id);
CREATE INDEX IF NOT EXISTS idx_enrollments_student ON public.enrollments(student_id);
CREATE INDEX IF NOT EXISTS idx_class_sessions_section ON public.class_sessions(section_id);
CREATE INDEX IF NOT EXISTS idx_class_sessions_faculty ON public.class_sessions(faculty_id);
CREATE INDEX IF NOT EXISTS idx_class_sessions_location ON public.class_sessions(location_id);
CREATE INDEX IF NOT EXISTS idx_class_sessions_status_date ON public.class_sessions(status, session_date DESC);
CREATE INDEX IF NOT EXISTS idx_attendance_records_session ON public.attendance_records(session_id);
CREATE INDEX IF NOT EXISTS idx_attendance_records_student ON public.attendance_records(student_id);
CREATE INDEX IF NOT EXISTS idx_attendance_records_device ON public.attendance_records(session_id, device_fingerprint)
  WHERE device_fingerprint IS NOT NULL;

-- 8. updated_at triggers
DROP TRIGGER IF EXISTS trg_courses_updated_at ON public.courses;
CREATE TRIGGER trg_courses_updated_at BEFORE UPDATE ON public.courses
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_sections_updated_at ON public.sections;
CREATE TRIGGER trg_sections_updated_at BEFORE UPDATE ON public.sections
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_class_sessions_updated_at ON public.class_sessions;
CREATE TRIGGER trg_class_sessions_updated_at BEFORE UPDATE ON public.class_sessions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_attendance_records_updated_at ON public.attendance_records;
CREATE TRIGGER trg_attendance_records_updated_at BEFORE UPDATE ON public.attendance_records
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 9. Row Level Security
ALTER TABLE public.courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.class_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_records ENABLE ROW LEVEL SECURITY;

-- courses policies
DROP POLICY IF EXISTS courses_select_auth ON public.courses;
CREATE POLICY courses_select_auth ON public.courses
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS courses_manage_admin_faculty ON public.courses;
CREATE POLICY courses_manage_admin_faculty ON public.courses
  FOR ALL TO authenticated
  USING (public.current_user_role() IN ('admin', 'faculty'))
  WITH CHECK (public.current_user_role() IN ('admin', 'faculty'));

-- sections policies
DROP POLICY IF EXISTS sections_select_auth ON public.sections;
CREATE POLICY sections_select_auth ON public.sections
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS sections_manage_owner_or_admin ON public.sections;
CREATE POLICY sections_manage_owner_or_admin ON public.sections
  FOR ALL TO authenticated
  USING (public.is_admin() OR faculty_id = auth.uid())
  WITH CHECK (public.is_admin() OR (public.current_user_role() = 'faculty' AND faculty_id = auth.uid()));

-- enrollments policies
DROP POLICY IF EXISTS enrollments_select_scoped ON public.enrollments;
CREATE POLICY enrollments_select_scoped ON public.enrollments
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR student_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.sections s
      WHERE s.id = enrollments.section_id AND s.faculty_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS enrollments_manage_faculty_admin ON public.enrollments;
CREATE POLICY enrollments_manage_faculty_admin ON public.enrollments
  FOR ALL TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.sections s
      WHERE s.id = enrollments.section_id AND s.faculty_id = auth.uid()
    )
  )
  WITH CHECK (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.sections s
      WHERE s.id = enrollments.section_id AND s.faculty_id = auth.uid()
    )
  );

-- class_sessions policies
DROP POLICY IF EXISTS class_sessions_select_scoped ON public.class_sessions;
CREATE POLICY class_sessions_select_scoped ON public.class_sessions
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR faculty_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.enrollments e
      WHERE e.section_id = class_sessions.section_id AND e.student_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS class_sessions_manage_faculty_admin ON public.class_sessions;
CREATE POLICY class_sessions_manage_faculty_admin ON public.class_sessions
  FOR ALL TO authenticated
  USING (public.is_admin() OR faculty_id = auth.uid())
  WITH CHECK (public.is_admin() OR (public.current_user_role() = 'faculty' AND faculty_id = auth.uid()));

-- attendance_records policies
DROP POLICY IF EXISTS attendance_records_select_scoped ON public.attendance_records;
CREATE POLICY attendance_records_select_scoped ON public.attendance_records
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR student_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.class_sessions cs
      WHERE cs.id = attendance_records.session_id AND cs.faculty_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS attendance_records_manage_faculty_admin ON public.attendance_records;
CREATE POLICY attendance_records_manage_faculty_admin ON public.attendance_records
  FOR ALL TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.class_sessions cs
      WHERE cs.id = attendance_records.session_id AND cs.faculty_id = auth.uid()
    )
  )
  WITH CHECK (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.class_sessions cs
      WHERE cs.id = attendance_records.session_id AND cs.faculty_id = auth.uid()
    )
  );

-- 10. Daily low-attendance warning job (pg_cron when enabled)
CREATE OR REPLACE FUNCTION public.notify_low_attendance_students()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rec RECORD;
  v_notified integer := 0;
BEGIN
  FOR v_rec IN
    SELECT
      e.student_id,
      s.id AS section_id,
      c.code AS course_code,
      c.name AS course_name,
      s.min_attendance_pct,
      COUNT(cs.id) AS total_sessions,
      COUNT(ar.id) FILTER (WHERE ar.status IN ('present', 'excused')) AS attended_sessions
    FROM public.enrollments e
    JOIN public.sections s ON s.id = e.section_id
    JOIN public.courses c ON c.id = s.course_id
    JOIN public.class_sessions cs ON cs.section_id = s.id AND cs.status = 'closed'
    LEFT JOIN public.attendance_records ar
      ON ar.session_id = cs.id AND ar.student_id = e.student_id
    GROUP BY e.student_id, s.id, c.code, c.name, s.min_attendance_pct
    HAVING COUNT(cs.id) >= 3
      AND (COUNT(ar.id) FILTER (WHERE ar.status IN ('present', 'excused'))::numeric * 100.0 / COUNT(cs.id)) < s.min_attendance_pct
  LOOP
    -- Avoid spamming: at most one low-attendance alert per course per 7 days
    IF NOT EXISTS (
      SELECT 1 FROM public.notifications n
      WHERE n.user_id = v_rec.student_id
        AND n.type = 'attendance_low_warning'
        AND n.title LIKE '%' || v_rec.course_code || '%'
        AND n.created_at > now() - interval '7 days'
    ) THEN
      INSERT INTO public.notifications (user_id, type, title, message, link)
      VALUES (
        v_rec.student_id,
        'attendance_low_warning',
        'Low Attendance Warning — ' || v_rec.course_code,
        format(
          'Your attendance in %s (%s) is %s%% (%s/%s sessions), below the %s%% requirement.',
          v_rec.course_code,
          v_rec.course_name,
          round((v_rec.attended_sessions::numeric * 100.0 / v_rec.total_sessions), 1),
          v_rec.attended_sessions,
          v_rec.total_sessions,
          v_rec.min_attendance_pct
        ),
        '/attendance'
      );
      v_notified := v_notified + 1;
    END IF;
  END LOOP;

  RETURN v_notified;
END;
$$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.schedule(
      'campusflow-low-attendance-daily',
      '0 19 * * *',
      $cron$SELECT public.notify_low_attendance_students();$cron$
    );
  END IF;
EXCEPTION WHEN OTHERS THEN
  NULL;
END $$;

-- 11. Enable Realtime for live attendance counters
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'attendance_records'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.attendance_records;
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'class_sessions'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.class_sessions;
    END IF;
  END IF;
END $$;
-- <<< END 0010_qr_attendance.sql

-- >>> BEGIN 0011_events_clubs.sql
-- ============================================================================
-- Migration 0011: Module B — Events & Clubs Hub (Capacity, Waitlist, QR Tickets)
-- ============================================================================

ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'event_rsvp';
ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'event_waitlist_promoted';
ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'event_reminder';

-- 1. Clubs
CREATE TABLE IF NOT EXISTS public.clubs (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name               text NOT NULL UNIQUE,
  slug               text NOT NULL UNIQUE,
  description        text NOT NULL DEFAULT '',
  category           text NOT NULL DEFAULT 'Technical',
  faculty_advisor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  is_active          boolean NOT NULL DEFAULT true,
  is_seed            boolean NOT NULL DEFAULT false,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now()
);

-- 2. Club Members (organizer | member)
CREATE TABLE IF NOT EXISTS public.club_members (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id    uuid NOT NULL REFERENCES public.clubs(id) ON DELETE CASCADE,
  user_id    uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role       text NOT NULL DEFAULT 'member' CHECK (role IN ('organizer', 'member')),
  is_seed    boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (club_id, user_id)
);

-- 3. Events
CREATE TABLE IF NOT EXISTS public.events (
  id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id                 uuid REFERENCES public.clubs(id) ON DELETE SET NULL,
  title                   text NOT NULL,
  description             text NOT NULL DEFAULT '',
  banner_url              text,
  location_id             uuid REFERENCES public.locations(id) ON DELETE SET NULL,
  venue_text              text NOT NULL DEFAULT '',
  starts_at               timestamptz NOT NULL,
  ends_at                 timestamptz NOT NULL,
  capacity                integer NOT NULL CHECK (capacity > 0),
  status                  text NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published', 'cancelled')),
  requires_admin_approval boolean NOT NULL DEFAULT false,
  approved_by             uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_by              uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  is_seed                 boolean NOT NULL DEFAULT false,
  created_at              timestamptz NOT NULL DEFAULT now(),
  updated_at              timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at)
);

-- 4. Event RSVPs (capacity enforced in DB + automatic waitlist promotion)
CREATE TABLE IF NOT EXISTS public.event_rsvps (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id          uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  user_id           uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status            text NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'waitlisted', 'cancelled')),
  waitlist_position integer,
  is_seed           boolean NOT NULL DEFAULT false,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  UNIQUE (event_id, user_id)
);

-- 5. Event Tickets (QR token per confirmed RSVP)
CREATE TABLE IF NOT EXISTS public.event_tickets (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id   uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  rsvp_id    uuid NOT NULL UNIQUE REFERENCES public.event_rsvps(id) ON DELETE CASCADE,
  user_id    uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  qr_token   text NOT NULL UNIQUE,
  is_active  boolean NOT NULL DEFAULT true,
  is_seed    boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 6. Event Check-ins (duplicate scan prevented by UNIQUE (event_id, user_id))
CREATE TABLE IF NOT EXISTS public.event_checkins (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id      uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  user_id       uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  ticket_id     uuid REFERENCES public.event_tickets(id) ON DELETE SET NULL,
  checked_in_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  method        text NOT NULL DEFAULT 'event_ticket' CHECK (method IN ('event_ticket', 'digital_id')),
  checked_in_at timestamptz NOT NULL DEFAULT now(),
  is_seed       boolean NOT NULL DEFAULT false,
  UNIQUE (event_id, user_id)
);

-- 7. Indexes
CREATE INDEX IF NOT EXISTS idx_clubs_advisor ON public.clubs(faculty_advisor_id);
CREATE INDEX IF NOT EXISTS idx_club_members_club ON public.club_members(club_id);
CREATE INDEX IF NOT EXISTS idx_club_members_user ON public.club_members(user_id);
CREATE INDEX IF NOT EXISTS idx_events_club ON public.events(club_id);
CREATE INDEX IF NOT EXISTS idx_events_location ON public.events(location_id);
CREATE INDEX IF NOT EXISTS idx_events_status_starts ON public.events(status, starts_at);
CREATE INDEX IF NOT EXISTS idx_event_rsvps_event_status ON public.event_rsvps(event_id, status, created_at);
CREATE INDEX IF NOT EXISTS idx_event_rsvps_user ON public.event_rsvps(user_id);
CREATE INDEX IF NOT EXISTS idx_event_tickets_event ON public.event_tickets(event_id);
CREATE INDEX IF NOT EXISTS idx_event_tickets_user ON public.event_tickets(user_id);
CREATE INDEX IF NOT EXISTS idx_event_checkins_event ON public.event_checkins(event_id);
CREATE INDEX IF NOT EXISTS idx_event_checkins_user ON public.event_checkins(user_id);

-- 8. updated_at triggers
DROP TRIGGER IF EXISTS trg_clubs_updated_at ON public.clubs;
CREATE TRIGGER trg_clubs_updated_at BEFORE UPDATE ON public.clubs
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_events_updated_at ON public.events;
CREATE TRIGGER trg_events_updated_at BEFORE UPDATE ON public.events
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_event_rsvps_updated_at ON public.event_rsvps;
CREATE TRIGGER trg_event_rsvps_updated_at BEFORE UPDATE ON public.event_rsvps
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 9. Atomic RSVP function with DB capacity enforcement & waitlist
CREATE OR REPLACE FUNCTION public.rsvp_to_event(p_event_id uuid, p_user_id uuid)
RETURNS TABLE (rsvp_id uuid, rsvp_status text, ticket_token text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_event public.events%ROWTYPE;
  v_confirmed_count integer;
  v_next_waitlist integer;
  v_status text;
  v_rsvp_id uuid;
  v_token text;
BEGIN
  -- Lock event row to serialize concurrent capacity checks
  SELECT * INTO v_event FROM public.events WHERE id = p_event_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Event not found';
  END IF;
  IF v_event.status <> 'published' THEN
    RAISE EXCEPTION 'Event is not open for RSVP';
  END IF;

  SELECT COUNT(*) INTO v_confirmed_count
  FROM public.event_rsvps
  WHERE event_id = p_event_id AND status = 'confirmed';

  IF v_confirmed_count < v_event.capacity THEN
    v_status := 'confirmed';
    v_next_waitlist := NULL;
  ELSE
    v_status := 'waitlisted';
    SELECT COALESCE(MAX(waitlist_position), 0) + 1 INTO v_next_waitlist
    FROM public.event_rsvps
    WHERE event_id = p_event_id AND status = 'waitlisted';
  END IF;

  INSERT INTO public.event_rsvps (event_id, user_id, status, waitlist_position, is_seed)
  VALUES (p_event_id, p_user_id, v_status, v_next_waitlist, false)
  ON CONFLICT (event_id, user_id)
  DO UPDATE SET
    status = EXCLUDED.status,
    waitlist_position = EXCLUDED.waitlist_position,
    updated_at = now()
  RETURNING id INTO v_rsvp_id;

  IF v_status = 'confirmed' THEN
    v_token := 'cfevt_' || replace(gen_random_uuid()::text, '-', '');
    INSERT INTO public.event_tickets (event_id, rsvp_id, user_id, qr_token, is_active, is_seed)
    VALUES (p_event_id, v_rsvp_id, p_user_id, v_token, true, false)
    ON CONFLICT (rsvp_id) DO UPDATE SET is_active = true
    RETURNING qr_token INTO v_token;
  END IF;

  INSERT INTO public.notifications (user_id, type, title, message, link)
  VALUES (
    p_user_id,
    'event_rsvp',
    CASE WHEN v_status = 'confirmed' THEN 'RSVP Confirmed: ' || v_event.title
         ELSE 'Added to Waitlist: ' || v_event.title END,
    CASE WHEN v_status = 'confirmed' THEN 'Your QR ticket is ready in the Events Ticket Wallet.'
         ELSE 'Event is currently full. You will be automatically promoted if a spot opens.' END,
    '/events'
  );

  RETURN QUERY SELECT v_rsvp_id, v_status, v_token;
END;
$$;

-- 10. Automatic waitlist promotion trigger when a confirmed RSVP cancels
CREATE OR REPLACE FUNCTION public.promote_event_waitlist()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_next public.event_rsvps%ROWTYPE;
  v_event_title text;
  v_token text;
BEGIN
  IF OLD.status = 'confirmed' AND NEW.status = 'cancelled' THEN
    -- Deactivate cancelled user's ticket
    UPDATE public.event_tickets SET is_active = false WHERE rsvp_id = NEW.id;

    -- Promote earliest waitlisted attendee
    SELECT * INTO v_next
    FROM public.event_rsvps
    WHERE event_id = NEW.event_id AND status = 'waitlisted'
    ORDER BY waitlist_position ASC NULLS LAST, created_at ASC
    LIMIT 1
    FOR UPDATE SKIP LOCKED;

    IF FOUND THEN
      UPDATE public.event_rsvps
      SET status = 'confirmed', waitlist_position = NULL, updated_at = now()
      WHERE id = v_next.id;

      v_token := 'cfevt_' || replace(gen_random_uuid()::text, '-', '');
      INSERT INTO public.event_tickets (event_id, rsvp_id, user_id, qr_token, is_active, is_seed)
      VALUES (v_next.event_id, v_next.id, v_next.user_id, v_token, true, false)
      ON CONFLICT (rsvp_id) DO UPDATE SET is_active = true;

      SELECT title INTO v_event_title FROM public.events WHERE id = NEW.event_id;
      INSERT INTO public.notifications (user_id, type, title, message, link)
      VALUES (
        v_next.user_id,
        'event_waitlist_promoted',
        'Waitlist Spot Confirmed: ' || COALESCE(v_event_title, 'Campus Event'),
        'A seat opened up and your RSVP has been automatically confirmed! View your QR ticket.',
        '/events'
      );
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_event_rsvp_promote_waitlist ON public.event_rsvps;
CREATE TRIGGER trg_event_rsvp_promote_waitlist
  AFTER UPDATE OF status ON public.event_rsvps
  FOR EACH ROW EXECUTE FUNCTION public.promote_event_waitlist();

-- 11. 24-hour event reminder job (pg_cron)
CREATE OR REPLACE FUNCTION public.notify_upcoming_events_24h()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row RECORD;
  v_sent integer := 0;
BEGIN
  FOR v_row IN
    SELECT r.user_id, e.id AS event_id, e.title, e.starts_at
    FROM public.event_rsvps r
    JOIN public.events e ON e.id = r.event_id
    WHERE r.status = 'confirmed'
      AND e.status = 'published'
      AND e.starts_at BETWEEN now() + interval '23 hours' AND now() + interval '25 hours'
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM public.notifications n
      WHERE n.user_id = v_row.user_id
        AND n.type = 'event_reminder'
        AND n.title = 'Reminder: ' || v_row.title
        AND n.created_at > now() - interval '24 hours'
    ) THEN
      INSERT INTO public.notifications (user_id, type, title, message, link)
      VALUES (
        v_row.user_id,
        'event_reminder',
        'Reminder: ' || v_row.title,
        'Your registered campus event starts in ~24 hours. Have your QR ticket or Digital Campus ID ready.',
        '/events'
      );
      v_sent := v_sent + 1;
    END IF;
  END LOOP;
  RETURN v_sent;
END;
$$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.schedule(
      'campusflow-event-reminders-hourly',
      '0 * * * *',
      $cron$SELECT public.notify_upcoming_events_24h();$cron$
    );
  END IF;
EXCEPTION WHEN OTHERS THEN
  NULL;
END $$;

-- 12. RLS Policies
ALTER TABLE public.clubs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.club_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_rsvps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_checkins ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS clubs_select_auth ON public.clubs;
CREATE POLICY clubs_select_auth ON public.clubs FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS clubs_manage_admin_faculty ON public.clubs;
CREATE POLICY clubs_manage_admin_faculty ON public.clubs
  FOR ALL TO authenticated
  USING (public.current_user_role() IN ('admin', 'faculty'))
  WITH CHECK (public.current_user_role() IN ('admin', 'faculty'));

DROP POLICY IF EXISTS club_members_select_auth ON public.club_members;
CREATE POLICY club_members_select_auth ON public.club_members FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS club_members_manage_self_or_admin ON public.club_members;
CREATE POLICY club_members_manage_self_or_admin ON public.club_members
  FOR ALL TO authenticated
  USING (public.is_admin() OR user_id = auth.uid())
  WITH CHECK (public.is_admin() OR (user_id = auth.uid() AND role = 'member'));

DROP POLICY IF EXISTS events_select_auth ON public.events;
CREATE POLICY events_select_auth ON public.events
  FOR SELECT TO authenticated
  USING (status = 'published' OR created_by = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS events_manage_organizers ON public.events;
CREATE POLICY events_manage_organizers ON public.events
  FOR ALL TO authenticated
  USING (
    public.is_admin()
    OR created_by = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.club_members cm
      WHERE cm.club_id = events.club_id AND cm.user_id = auth.uid() AND cm.role = 'organizer'
    )
  )
  WITH CHECK (
    public.is_admin()
    OR public.current_user_role() = 'faculty'
    OR EXISTS (
      SELECT 1 FROM public.club_members cm
      WHERE cm.club_id = events.club_id AND cm.user_id = auth.uid() AND cm.role = 'organizer'
    )
  );

DROP POLICY IF EXISTS event_rsvps_select_scoped ON public.event_rsvps;
CREATE POLICY event_rsvps_select_scoped ON public.event_rsvps
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.events e
      WHERE e.id = event_rsvps.event_id AND e.created_by = auth.uid()
    )
  );

DROP POLICY IF EXISTS event_tickets_select_scoped ON public.event_tickets;
CREATE POLICY event_tickets_select_scoped ON public.event_tickets
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.events e
      WHERE e.id = event_tickets.event_id AND e.created_by = auth.uid()
    )
  );

DROP POLICY IF EXISTS event_checkins_select_scoped ON public.event_checkins;
CREATE POLICY event_checkins_select_scoped ON public.event_checkins
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR user_id = auth.uid()
    OR checked_in_by = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.events e
      WHERE e.id = event_checkins.event_id AND e.created_by = auth.uid()
    )
  );

-- 13. Realtime publication
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'event_checkins'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.event_checkins;
    END IF;
  END IF;
END $$;
-- <<< END 0011_events_clubs.sql

-- >>> BEGIN 0012_room_booking_timetable.sql
-- ============================================================================
-- Migration 0012: Module C — Room & Lab Booking + Timetable + Free-Room Finder
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'booking_status';

-- 1. Bookable Resources (seminar halls, labs, classrooms, sports facilities)
CREATE TABLE IF NOT EXISTS public.bookable_resources (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  location_id       uuid REFERENCES public.locations(id) ON DELETE SET NULL,
  code              text NOT NULL UNIQUE,
  name              text NOT NULL,
  resource_type     text NOT NULL CHECK (resource_type IN ('seminar_hall', 'lab', 'classroom', 'sports', 'auditorium')),
  capacity          integer NOT NULL CHECK (capacity > 0),
  equipment         text[] NOT NULL DEFAULT '{}',
  requires_approval boolean NOT NULL DEFAULT true,
  allowed_roles     text[] NOT NULL DEFAULT ARRAY['student', 'faculty', 'admin'],
  owner_id          uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  is_active         boolean NOT NULL DEFAULT true,
  is_seed           boolean NOT NULL DEFAULT false,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);

-- 2. Bookings with PostgreSQL GiST Exclusion Constraint preventing double-booking
CREATE TABLE IF NOT EXISTS public.bookings (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  resource_id         uuid NOT NULL REFERENCES public.bookable_resources(id) ON DELETE CASCADE,
  requester_id        uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title               text NOT NULL,
  purpose             text NOT NULL DEFAULT '',
  starts_at           timestamptz NOT NULL,
  ends_at             timestamptz NOT NULL,
  slot                tstzrange GENERATED ALWAYS AS (tstzrange(starts_at, ends_at, '[)')) STORED,
  status              text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled')),
  rejection_reason    text,
  approved_by         uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  recurrence_group_id uuid,
  is_seed             boolean NOT NULL DEFAULT false,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at)
);

-- Enforce zero overlapping active bookings at the DATABASE level (atomic under concurrency)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'bookings_no_overlap_active'
  ) THEN
    ALTER TABLE public.bookings
      ADD CONSTRAINT bookings_no_overlap_active
      EXCLUDE USING gist (
        resource_id WITH =,
        slot WITH &&
      ) WHERE (status IN ('pending', 'approved'));
  END IF;
END $$;

-- 3. Timetable Entries (weekly recurring academic schedule per room)
CREATE TABLE IF NOT EXISTS public.timetable_entries (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  resource_id  uuid NOT NULL REFERENCES public.bookable_resources(id) ON DELETE CASCADE,
  weekday      smallint NOT NULL CHECK (weekday BETWEEN 1 AND 7), -- 1=Mon .. 7=Sun
  start_time   time NOT NULL,
  end_time     time NOT NULL,
  course_code  text NOT NULL,
  section_name text NOT NULL DEFAULT 'Sec A',
  faculty_name text NOT NULL DEFAULT '',
  is_seed      boolean NOT NULL DEFAULT false,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  CHECK (end_time > start_time)
);

-- 4. Indexes
CREATE INDEX IF NOT EXISTS idx_bookable_resources_location ON public.bookable_resources(location_id);
CREATE INDEX IF NOT EXISTS idx_bookable_resources_type_cap ON public.bookable_resources(resource_type, capacity);
CREATE INDEX IF NOT EXISTS idx_bookings_resource ON public.bookings(resource_id);
CREATE INDEX IF NOT EXISTS idx_bookings_requester ON public.bookings(requester_id);
CREATE INDEX IF NOT EXISTS idx_bookings_status_starts ON public.bookings(status, starts_at);
CREATE INDEX IF NOT EXISTS idx_timetable_resource_weekday ON public.timetable_entries(resource_id, weekday, start_time);

-- 5. updated_at triggers
DROP TRIGGER IF EXISTS trg_bookable_resources_updated_at ON public.bookable_resources;
CREATE TRIGGER trg_bookable_resources_updated_at BEFORE UPDATE ON public.bookable_resources
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_bookings_updated_at ON public.bookings;
CREATE TRIGGER trg_bookings_updated_at BEFORE UPDATE ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_timetable_entries_updated_at ON public.timetable_entries;
CREATE TRIGGER trg_timetable_entries_updated_at BEFORE UPDATE ON public.timetable_entries
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 6. RLS Policies
ALTER TABLE public.bookable_resources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.timetable_entries ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS bookable_resources_select_auth ON public.bookable_resources;
CREATE POLICY bookable_resources_select_auth ON public.bookable_resources
  FOR SELECT TO authenticated USING (is_active = true OR public.is_admin());

DROP POLICY IF EXISTS bookable_resources_manage_admin ON public.bookable_resources;
CREATE POLICY bookable_resources_manage_admin ON public.bookable_resources
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS bookings_select_auth ON public.bookings;
CREATE POLICY bookings_select_auth ON public.bookings
  FOR SELECT TO authenticated
  USING (
    status = 'approved'
    OR requester_id = auth.uid()
    OR public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.bookable_resources br
      WHERE br.id = bookings.resource_id AND br.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS bookings_insert_self ON public.bookings;
CREATE POLICY bookings_insert_self ON public.bookings
  FOR INSERT TO authenticated
  WITH CHECK (requester_id = auth.uid() AND public.current_user_role() IN ('student', 'faculty', 'admin'));

DROP POLICY IF EXISTS bookings_update_owner_or_admin ON public.bookings;
CREATE POLICY bookings_update_owner_or_admin ON public.bookings
  FOR UPDATE TO authenticated
  USING (
    public.is_admin()
    OR requester_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.bookable_resources br
      WHERE br.id = bookings.resource_id AND br.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS timetable_entries_select_auth ON public.timetable_entries;
CREATE POLICY timetable_entries_select_auth ON public.timetable_entries
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS timetable_entries_manage_faculty_admin ON public.timetable_entries;
CREATE POLICY timetable_entries_manage_faculty_admin ON public.timetable_entries
  FOR ALL TO authenticated
  USING (public.current_user_role() IN ('admin', 'faculty'))
  WITH CHECK (public.current_user_role() IN ('admin', 'faculty'));
-- <<< END 0012_room_booking_timetable.sql

-- >>> BEGIN 0013_permissions_gate_pass.sql
-- ============================================================================
-- Migration 0013: Module D — Digital Permission Workflows + QR Gate Pass
-- ============================================================================

ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'permission_step';
ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'gate_overstay';

-- 1. Request Types (leave, gate_pass, no_dues, general_letter)
CREATE TABLE IF NOT EXISTS public.request_types (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug                text NOT NULL UNIQUE,
  label               text NOT NULL,
  description         text NOT NULL DEFAULT '',
  generates_gate_pass boolean NOT NULL DEFAULT false,
  is_active           boolean NOT NULL DEFAULT true,
  is_seed             boolean NOT NULL DEFAULT false,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

-- 2. Configurable Approval Chains per Request Type
CREATE TABLE IF NOT EXISTS public.request_chains (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_type_id uuid NOT NULL REFERENCES public.request_types(id) ON DELETE CASCADE,
  step_order      smallint NOT NULL CHECK (step_order >= 1),
  approver_role   public.user_role NOT NULL,
  is_optional     boolean NOT NULL DEFAULT false,
  is_seed         boolean NOT NULL DEFAULT false,
  created_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (request_type_id, step_order)
);

-- 3. Permission / Gate Pass Requests
CREATE TABLE IF NOT EXISTS public.requests (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_code       text NOT NULL UNIQUE,
  request_type_id    uuid NOT NULL REFERENCES public.request_types(id) ON DELETE RESTRICT,
  requester_id       uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reason             text NOT NULL,
  starts_at          timestamptz NOT NULL,
  ends_at            timestamptz NOT NULL,
  attachment_url     text,
  status             text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_review', 'approved', 'rejected', 'cancelled')),
  current_step_order smallint NOT NULL DEFAULT 1,
  gate_pass_token    text UNIQUE,
  is_seed            boolean NOT NULL DEFAULT false,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at >= starts_at)
);

-- 4. Request Approval Steps
CREATE TABLE IF NOT EXISTS public.request_steps (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id    uuid NOT NULL REFERENCES public.requests(id) ON DELETE CASCADE,
  step_order    smallint NOT NULL,
  approver_role public.user_role NOT NULL,
  status        text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  actor_id      uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  comment       text,
  acted_at      timestamptz,
  is_seed       boolean NOT NULL DEFAULT false,
  UNIQUE (request_id, step_order)
);

-- 5. Security Gate Exit/Entry Logs
CREATE TABLE IF NOT EXISTS public.gate_logs (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid REFERENCES public.requests(id) ON DELETE SET NULL,
  student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  direction  text NOT NULL CHECK (direction IN ('exit', 'entry')),
  scanned_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  method     text NOT NULL DEFAULT 'gate_pass_qr' CHECK (method IN ('gate_pass_qr', 'digital_id')),
  logged_at  timestamptz NOT NULL DEFAULT now(),
  notes      text,
  is_seed    boolean NOT NULL DEFAULT false
);

-- 6. Seed Default Request Types & Chains (idempotent)
INSERT INTO public.request_types (slug, label, description, generates_gate_pass, is_seed)
VALUES
  ('gate_pass', 'Hostel Gate Pass (Outing)', 'Approved outing pass with time-windowed QR verified at campus gate.', true, false),
  ('leave', 'Academic Leave Request', 'Multi-day leave request reviewed by faculty mentor.', false, false),
  ('no_dues', 'No-Dues Clearance', 'Department and administration clearance certificate.', false, false),
  ('general_letter', 'General Permission / Bonafide Letter', 'Official institutional letter signed by administration.', false, false)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.request_chains (request_type_id, step_order, approver_role, is_optional)
SELECT rt.id, c.step_order, c.approver_role::public.user_role, false
FROM public.request_types rt
JOIN (VALUES
  ('gate_pass', 1, 'faculty'),
  ('gate_pass', 2, 'warden'),
  ('leave', 1, 'faculty'),
  ('no_dues', 1, 'faculty'),
  ('no_dues', 2, 'admin'),
  ('general_letter', 1, 'admin')
) AS c(slug, step_order, approver_role) ON c.slug = rt.slug
ON CONFLICT (request_type_id, step_order) DO NOTHING;

-- 7. Indexes
CREATE INDEX IF NOT EXISTS idx_request_chains_type ON public.request_chains(request_type_id);
CREATE INDEX IF NOT EXISTS idx_requests_requester ON public.requests(requester_id);
CREATE INDEX IF NOT EXISTS idx_requests_status ON public.requests(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_request_steps_request ON public.request_steps(request_id);
CREATE INDEX IF NOT EXISTS idx_request_steps_role_status ON public.request_steps(approver_role, status);
CREATE INDEX IF NOT EXISTS idx_gate_logs_student ON public.gate_logs(student_id, logged_at DESC);
CREATE INDEX IF NOT EXISTS idx_gate_logs_request ON public.gate_logs(request_id);

-- 8. updated_at triggers
DROP TRIGGER IF EXISTS trg_request_types_updated_at ON public.request_types;
CREATE TRIGGER trg_request_types_updated_at BEFORE UPDATE ON public.request_types
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_requests_updated_at ON public.requests;
CREATE TRIGGER trg_requests_updated_at BEFORE UPDATE ON public.requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 9. Overstay detection job (pg_cron): exited without return past approved window
CREATE OR REPLACE FUNCTION public.notify_gate_pass_overstays()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rec RECORD;
  v_warden RECORD;
  v_alerts integer := 0;
BEGIN
  FOR v_rec IN
    SELECT r.id, r.request_code, r.requester_id, r.ends_at, p.full_name, p.hostel_block
    FROM public.requests r
    JOIN public.profiles p ON p.id = r.requester_id
    WHERE r.status = 'approved'
      AND r.gate_pass_token IS NOT NULL
      AND r.ends_at < now()
      AND EXISTS (
        SELECT 1 FROM public.gate_logs gl
        WHERE gl.request_id = r.id AND gl.direction = 'exit'
      )
      AND NOT EXISTS (
        SELECT 1 FROM public.gate_logs gl
        WHERE gl.request_id = r.id AND gl.direction = 'entry'
      )
  LOOP
    FOR v_warden IN
      SELECT id FROM public.profiles
      WHERE is_active = true
        AND (
          role = 'admin'
          OR (role = 'warden' AND (hostel_block IS NULL OR hostel_block = v_rec.hostel_block))
        )
    LOOP
      IF NOT EXISTS (
        SELECT 1 FROM public.notifications n
        WHERE n.user_id = v_warden.id
          AND n.type = 'gate_overstay'
          AND n.title LIKE '%' || v_rec.request_code || '%'
      ) THEN
        INSERT INTO public.notifications (user_id, type, title, message, link)
        VALUES (
          v_warden.id,
          'gate_overstay',
          'Gate Pass Overstay — ' || v_rec.request_code,
          format('%s has not returned past the approved gate pass window (%s).', v_rec.full_name, v_rec.ends_at),
          '/gate-pass'
        );
        v_alerts := v_alerts + 1;
      END IF;
    END LOOP;
  END LOOP;
  RETURN v_alerts;
END;
$$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.schedule(
      'campusflow-gate-overstay-check',
      '*/15 * * * *',
      $cron$SELECT public.notify_gate_pass_overstays();$cron$
    );
  END IF;
EXCEPTION WHEN OTHERS THEN
  NULL;
END $$;

-- 10. RLS Policies
ALTER TABLE public.request_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.request_chains ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.request_steps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gate_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS request_types_select_auth ON public.request_types;
CREATE POLICY request_types_select_auth ON public.request_types FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS request_chains_select_auth ON public.request_chains;
CREATE POLICY request_chains_select_auth ON public.request_chains FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS requests_select_scoped ON public.requests;
CREATE POLICY requests_select_scoped ON public.requests
  FOR SELECT TO authenticated
  USING (
    requester_id = auth.uid()
    OR public.current_user_role() IN ('admin', 'faculty', 'warden', 'security')
  );

DROP POLICY IF EXISTS request_steps_select_scoped ON public.request_steps;
CREATE POLICY request_steps_select_scoped ON public.request_steps
  FOR SELECT TO authenticated
  USING (
    public.current_user_role() IN ('admin', 'faculty', 'warden')
    OR EXISTS (
      SELECT 1 FROM public.requests r WHERE r.id = request_steps.request_id AND r.requester_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS gate_logs_select_scoped ON public.gate_logs;
CREATE POLICY gate_logs_select_scoped ON public.gate_logs
  FOR SELECT TO authenticated
  USING (
    student_id = auth.uid()
    OR public.current_user_role() IN ('admin', 'warden', 'security')
  );
-- <<< END 0013_permissions_gate_pass.sql

-- >>> BEGIN 0014_visitor_management.sql
-- ============================================================================
-- Migration 0014: Module E — Visitor Management (Pre-reg, Walk-in, Blacklist)
-- ============================================================================

ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'visitor_arrival';
ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'visitor_approval_request';

-- 1. Visitors directory (with Admin-managed blacklist)
CREATE TABLE IF NOT EXISTS public.visitors (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name        text NOT NULL,
  phone            text NOT NULL UNIQUE,
  id_document_ref  text,
  is_blacklisted   boolean NOT NULL DEFAULT false,
  blacklist_reason text,
  blacklisted_by   uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  is_seed          boolean NOT NULL DEFAULT false,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);

-- 2. Visitor Passes (pre-registered or walk-in requiring host approval)
CREATE TABLE IF NOT EXISTS public.visitor_passes (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  visitor_id           uuid NOT NULL REFERENCES public.visitors(id) ON DELETE CASCADE,
  host_id              uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  purpose              text NOT NULL,
  vehicle_number       text,
  expected_start       timestamptz NOT NULL,
  expected_end         timestamptz NOT NULL,
  pass_type            text NOT NULL DEFAULT 'pre_registered' CHECK (pass_type IN ('pre_registered', 'walk_in')),
  host_approval_status text NOT NULL DEFAULT 'approved' CHECK (host_approval_status IN ('approved', 'pending', 'denied')),
  qr_token             text NOT NULL UNIQUE,
  status               text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'checked_in', 'checked_out', 'denied', 'cancelled')),
  created_by           uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  is_seed              boolean NOT NULL DEFAULT false,
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now(),
  CHECK (expected_end > expected_start)
);

-- 3. Visitor Gate Entry / Exit Logs
CREATE TABLE IF NOT EXISTS public.visitor_logs (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pass_id     uuid NOT NULL REFERENCES public.visitor_passes(id) ON DELETE CASCADE,
  visitor_id  uuid NOT NULL REFERENCES public.visitors(id) ON DELETE CASCADE,
  action      text NOT NULL CHECK (action IN ('entry', 'exit')),
  recorded_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  logged_at   timestamptz NOT NULL DEFAULT now(),
  notes       text,
  is_seed     boolean NOT NULL DEFAULT false
);

-- 4. Indexes
CREATE INDEX IF NOT EXISTS idx_visitors_phone ON public.visitors(phone);
CREATE INDEX IF NOT EXISTS idx_visitors_blacklisted ON public.visitors(is_blacklisted) WHERE is_blacklisted = true;
CREATE INDEX IF NOT EXISTS idx_visitor_passes_visitor ON public.visitor_passes(visitor_id);
CREATE INDEX IF NOT EXISTS idx_visitor_passes_host ON public.visitor_passes(host_id);
CREATE INDEX IF NOT EXISTS idx_visitor_passes_status ON public.visitor_passes(status, expected_start DESC);
CREATE INDEX IF NOT EXISTS idx_visitor_logs_pass ON public.visitor_logs(pass_id);
CREATE INDEX IF NOT EXISTS idx_visitor_logs_visitor ON public.visitor_logs(visitor_id, logged_at DESC);

-- 5. updated_at triggers
DROP TRIGGER IF EXISTS trg_visitors_updated_at ON public.visitors;
CREATE TRIGGER trg_visitors_updated_at BEFORE UPDATE ON public.visitors
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_visitor_passes_updated_at ON public.visitor_passes;
CREATE TRIGGER trg_visitor_passes_updated_at BEFORE UPDATE ON public.visitor_passes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 6. RLS Policies
ALTER TABLE public.visitors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.visitor_passes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.visitor_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS visitors_select_scoped ON public.visitors;
CREATE POLICY visitors_select_scoped ON public.visitors
  FOR SELECT TO authenticated
  USING (
    public.current_user_role() IN ('admin', 'security')
    OR EXISTS (
      SELECT 1 FROM public.visitor_passes vp
      WHERE vp.visitor_id = visitors.id AND vp.host_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS visitors_manage_admin ON public.visitors;
CREATE POLICY visitors_manage_admin ON public.visitors
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS visitor_passes_select_scoped ON public.visitor_passes;
CREATE POLICY visitor_passes_select_scoped ON public.visitor_passes
  FOR SELECT TO authenticated
  USING (
    host_id = auth.uid()
    OR created_by = auth.uid()
    OR public.current_user_role() IN ('admin', 'security')
  );

DROP POLICY IF EXISTS visitor_logs_select_scoped ON public.visitor_logs;
CREATE POLICY visitor_logs_select_scoped ON public.visitor_logs
  FOR SELECT TO authenticated
  USING (
    public.current_user_role() IN ('admin', 'security')
    OR EXISTS (
      SELECT 1 FROM public.visitor_passes vp
      WHERE vp.id = visitor_logs.pass_id AND vp.host_id = auth.uid()
    )
  );
-- <<< END 0014_visitor_management.sql

-- >>> BEGIN 0015_emergency_sos.sql
-- ============================================================================
-- Migration 0015: Module F — Emergency SOS (Realtime Alerts & Privacy Retention)
-- ============================================================================

ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'sos_alert';

-- 1. SOS Events (live_lat/live_lng automatically purged on resolution)
CREATE TABLE IF NOT EXISTS public.sos_events (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status         text NOT NULL DEFAULT 'triggered'
                 CHECK (status IN ('triggered', 'acknowledged', 'responding', 'resolved', 'cancelled', 'false_alarm')),
  building_label text NOT NULL DEFAULT 'Campus Location (Unspecified)',
  initial_lat    double precision,
  initial_lng    double precision,
  live_lat       double precision,
  live_lng       double precision,
  message        text NOT NULL DEFAULT '',
  responder_id   uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  is_false_alarm boolean NOT NULL DEFAULT false,
  resolved_at    timestamptz,
  is_seed        boolean NOT NULL DEFAULT false,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);

-- 2. Append-only SOS Response Log
CREATE TABLE IF NOT EXISTS public.sos_response_logs (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sos_event_id uuid NOT NULL REFERENCES public.sos_events(id) ON DELETE CASCADE,
  actor_id     uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  action       text NOT NULL,
  note         text NOT NULL DEFAULT '',
  is_seed      boolean NOT NULL DEFAULT false,
  created_at   timestamptz NOT NULL DEFAULT now()
);

-- 3. Indexes
CREATE INDEX IF NOT EXISTS idx_sos_events_user ON public.sos_events(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sos_events_status ON public.sos_events(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sos_events_responder ON public.sos_events(responder_id);
CREATE INDEX IF NOT EXISTS idx_sos_response_logs_event ON public.sos_response_logs(sos_event_id, created_at ASC);

-- 4. Privacy Retention Trigger: purge live_lat & live_lng immediately upon resolution/cancellation
CREATE OR REPLACE FUNCTION public.purge_sos_live_track()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.status IN ('resolved', 'cancelled', 'false_alarm') THEN
    NEW.live_lat := NULL;
    NEW.live_lng := NULL;
    NEW.resolved_at := COALESCE(NEW.resolved_at, now());
    IF NEW.status = 'false_alarm' THEN
      NEW.is_false_alarm := true;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sos_purge_live_track ON public.sos_events;
CREATE TRIGGER trg_sos_purge_live_track
  BEFORE UPDATE OF status ON public.sos_events
  FOR EACH ROW EXECUTE FUNCTION public.purge_sos_live_track();

DROP TRIGGER IF EXISTS trg_sos_events_updated_at ON public.sos_events;
CREATE TRIGGER trg_sos_events_updated_at BEFORE UPDATE ON public.sos_events
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 5. Strict RLS: ONLY triggering user and responders (admin, security, warden) see SOS events
ALTER TABLE public.sos_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sos_response_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS sos_events_select_scoped ON public.sos_events;
CREATE POLICY sos_events_select_scoped ON public.sos_events
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR public.current_user_role() IN ('admin', 'security', 'warden')
  );

DROP POLICY IF EXISTS sos_events_insert_self ON public.sos_events;
CREATE POLICY sos_events_insert_self ON public.sos_events
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS sos_events_update_scoped ON public.sos_events;
CREATE POLICY sos_events_update_scoped ON public.sos_events
  FOR UPDATE TO authenticated
  USING (
    user_id = auth.uid()
    OR public.current_user_role() IN ('admin', 'security', 'warden')
  );

DROP POLICY IF EXISTS sos_response_logs_select_scoped ON public.sos_response_logs;
CREATE POLICY sos_response_logs_select_scoped ON public.sos_response_logs
  FOR SELECT TO authenticated
  USING (
    public.current_user_role() IN ('admin', 'security', 'warden')
    OR EXISTS (
      SELECT 1 FROM public.sos_events se
      WHERE se.id = sos_response_logs.sos_event_id AND se.user_id = auth.uid()
    )
  );

-- 6. Enable Realtime publication for live SOS alerts
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'sos_events'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.sos_events;
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'sos_response_logs'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.sos_response_logs;
    END IF;
  END IF;
END $$;
-- <<< END 0015_emergency_sos.sql

-- >>> BEGIN 0016_lost_and_found.sql
-- ============================================================================
-- Migration 0016: Module G — Lost & Found with AI Matching
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.lost_found_items (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  item_type             text NOT NULL CHECK (item_type IN ('lost', 'found')),
  category              text NOT NULL DEFAULT 'other',
  title                 text NOT NULL,
  description           text NOT NULL,
  building              text NOT NULL,
  location_detail       text NOT NULL DEFAULT '',
  item_date             date NOT NULL DEFAULT CURRENT_DATE,
  photo_urls            text[] NOT NULL DEFAULT '{}',
  verification_question text,
  verification_secret   text, -- Only visible to finder & admin (masked in public queries)
  status                text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'matched', 'claimed', 'returned', 'archived')),
  reporter_id           uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  is_seed               boolean NOT NULL DEFAULT false,
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.lost_found_matches (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lost_item_id  uuid NOT NULL REFERENCES public.lost_found_items(id) ON DELETE CASCADE,
  found_item_id uuid NOT NULL REFERENCES public.lost_found_items(id) ON DELETE CASCADE,
  score         smallint NOT NULL CHECK (score BETWEEN 0 AND 100),
  reason        text NOT NULL DEFAULT '',
  ai_generated  boolean NOT NULL DEFAULT false,
  status        text NOT NULL DEFAULT 'suggested' CHECK (status IN ('suggested', 'dismissed', 'confirmed')),
  is_seed       boolean NOT NULL DEFAULT false,
  created_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (lost_item_id, found_item_id)
);

CREATE TABLE IF NOT EXISTS public.lost_found_claims (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id             uuid NOT NULL REFERENCES public.lost_found_items(id) ON DELETE CASCADE,
  claimant_id         uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  verification_answer text NOT NULL,
  status              text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewed_by         uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  review_note         text,
  is_seed             boolean NOT NULL DEFAULT false,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_lf_items_type_status ON public.lost_found_items(item_type, status, item_date DESC);
CREATE INDEX IF NOT EXISTS idx_lf_items_reporter ON public.lost_found_items(reporter_id);
CREATE INDEX IF NOT EXISTS idx_lf_items_title_trgm ON public.lost_found_items USING gin (title gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_lf_matches_lost ON public.lost_found_matches(lost_item_id);
CREATE INDEX IF NOT EXISTS idx_lf_matches_found ON public.lost_found_matches(found_item_id);
CREATE INDEX IF NOT EXISTS idx_lf_claims_item ON public.lost_found_claims(item_id);

DROP TRIGGER IF EXISTS trg_lf_items_updated_at ON public.lost_found_items;
CREATE TRIGGER trg_lf_items_updated_at BEFORE UPDATE ON public.lost_found_items
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_lf_claims_updated_at ON public.lost_found_claims;
CREATE TRIGGER trg_lf_claims_updated_at BEFORE UPDATE ON public.lost_found_claims
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Auto-archive stale open items after 60 days (pg_cron)
CREATE OR REPLACE FUNCTION public.archive_stale_lost_found_items()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count integer;
BEGIN
  UPDATE public.lost_found_items
  SET status = 'archived', updated_at = now()
  WHERE status = 'open' AND created_at < now() - interval '60 days';
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.schedule('campusflow-lf-archive-daily', '0 2 * * *', $cron$SELECT public.archive_stale_lost_found_items();$cron$);
  END IF;
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

ALTER TABLE public.lost_found_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lost_found_matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lost_found_claims ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS lf_items_select_auth ON public.lost_found_items;
CREATE POLICY lf_items_select_auth ON public.lost_found_items FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS lf_items_insert_self ON public.lost_found_items;
CREATE POLICY lf_items_insert_self ON public.lost_found_items FOR INSERT TO authenticated WITH CHECK (reporter_id = auth.uid());

DROP POLICY IF EXISTS lf_items_update_owner_or_admin ON public.lost_found_items;
CREATE POLICY lf_items_update_owner_or_admin ON public.lost_found_items
  FOR UPDATE TO authenticated USING (reporter_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS lf_matches_select_auth ON public.lost_found_matches;
CREATE POLICY lf_matches_select_auth ON public.lost_found_matches FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS lf_claims_select_scoped ON public.lost_found_claims;
CREATE POLICY lf_claims_select_scoped ON public.lost_found_claims
  FOR SELECT TO authenticated
  USING (
    claimant_id = auth.uid()
    OR public.is_admin()
    OR EXISTS (SELECT 1 FROM public.lost_found_items i WHERE i.id = lost_found_claims.item_id AND i.reporter_id = auth.uid())
  );
-- <<< END 0016_lost_and_found.sql

-- >>> BEGIN 0017_campus_marketplace.sql
-- ============================================================================
-- Migration 0017: Module H — Campus Marketplace (Privacy-Preserving Contact)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.marketplace_listings (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id    uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  listing_type text NOT NULL CHECK (listing_type IN ('sell', 'lend', 'free')),
  category     text NOT NULL CHECK (category IN ('books', 'lab_coats', 'calculators', 'electronics', 'other')),
  title        text NOT NULL,
  description  text NOT NULL DEFAULT '',
  price_inr    integer NOT NULL DEFAULT 0 CHECK (price_inr >= 0),
  condition    text NOT NULL DEFAULT 'good' CHECK (condition IN ('new', 'like_new', 'good', 'fair')),
  tags         text[] NOT NULL DEFAULT '{}',
  photo_urls   text[] NOT NULL DEFAULT '{}',
  status       text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'reserved', 'sold', 'hidden')),
  is_seed      boolean NOT NULL DEFAULT false,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.marketplace_interests (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id uuid NOT NULL REFERENCES public.marketplace_listings(id) ON DELETE CASCADE,
  buyer_id   uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  message    text NOT NULL DEFAULT '',
  status     text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined')),
  is_seed    boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (listing_id, buyer_id)
);

CREATE TABLE IF NOT EXISTS public.marketplace_messages (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  interest_id uuid NOT NULL REFERENCES public.marketplace_interests(id) ON DELETE CASCADE,
  sender_id   uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  body        text NOT NULL,
  is_seed     boolean NOT NULL DEFAULT false,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.marketplace_reports (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id  uuid NOT NULL REFERENCES public.marketplace_listings(id) ON DELETE CASCADE,
  reporter_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reason      text NOT NULL,
  status      text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'dismissed', 'actioned')),
  reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  is_seed     boolean NOT NULL DEFAULT false,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_mp_listings_status_cat ON public.marketplace_listings(status, category, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_mp_listings_seller ON public.marketplace_listings(seller_id);
CREATE INDEX IF NOT EXISTS idx_mp_interests_listing ON public.marketplace_interests(listing_id);
CREATE INDEX IF NOT EXISTS idx_mp_interests_buyer ON public.marketplace_interests(buyer_id);
CREATE INDEX IF NOT EXISTS idx_mp_messages_interest ON public.marketplace_messages(interest_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_mp_reports_status ON public.marketplace_reports(status, created_at DESC);

DROP TRIGGER IF EXISTS trg_mp_listings_updated_at ON public.marketplace_listings;
CREATE TRIGGER trg_mp_listings_updated_at BEFORE UPDATE ON public.marketplace_listings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_mp_interests_updated_at ON public.marketplace_interests;
CREATE TRIGGER trg_mp_interests_updated_at BEFORE UPDATE ON public.marketplace_interests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.marketplace_listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketplace_interests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketplace_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketplace_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS mp_listings_select_auth ON public.marketplace_listings;
CREATE POLICY mp_listings_select_auth ON public.marketplace_listings
  FOR SELECT TO authenticated USING (status <> 'hidden' OR seller_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS mp_listings_insert_self ON public.marketplace_listings;
CREATE POLICY mp_listings_insert_self ON public.marketplace_listings
  FOR INSERT TO authenticated WITH CHECK (seller_id = auth.uid());

DROP POLICY IF EXISTS mp_listings_update_owner_or_admin ON public.marketplace_listings;
CREATE POLICY mp_listings_update_owner_or_admin ON public.marketplace_listings
  FOR UPDATE TO authenticated USING (seller_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS mp_interests_select_scoped ON public.marketplace_interests;
CREATE POLICY mp_interests_select_scoped ON public.marketplace_interests
  FOR SELECT TO authenticated
  USING (
    buyer_id = auth.uid()
    OR public.is_admin()
    OR EXISTS (SELECT 1 FROM public.marketplace_listings l WHERE l.id = marketplace_interests.listing_id AND l.seller_id = auth.uid())
  );

DROP POLICY IF EXISTS mp_messages_select_scoped ON public.marketplace_messages;
CREATE POLICY mp_messages_select_scoped ON public.marketplace_messages
  FOR SELECT TO authenticated
  USING (
    sender_id = auth.uid()
    OR public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.marketplace_interests mi
      JOIN public.marketplace_listings l ON l.id = mi.listing_id
      WHERE mi.id = marketplace_messages.interest_id AND (mi.buyer_id = auth.uid() OR l.seller_id = auth.uid())
    )
  );

DROP POLICY IF EXISTS mp_reports_select_admin ON public.marketplace_reports;
CREATE POLICY mp_reports_select_admin ON public.marketplace_reports
  FOR SELECT TO authenticated USING (public.is_admin() OR reporter_id = auth.uid());
-- <<< END 0017_campus_marketplace.sql

-- >>> BEGIN 0018_carpool.sql
-- ============================================================================
-- Migration 0018: Module I — Ride & Carpool Board (Atomic Seat Decrement)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.carpool_trips (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  driver_id       uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  origin          text NOT NULL,
  destination     text NOT NULL,
  departure_at    timestamptz NOT NULL,
  total_seats     smallint NOT NULL CHECK (total_seats BETWEEN 1 AND 8),
  seats_available smallint NOT NULL CHECK (seats_available >= 0 AND seats_available <= total_seats),
  cost_share_note text NOT NULL DEFAULT 'Split fuel equally',
  women_only      boolean NOT NULL DEFAULT false,
  vehicle_type    text NOT NULL DEFAULT 'car' CHECK (vehicle_type IN ('car', 'bike', 'auto_share', 'cab_share')),
  is_recurring    boolean NOT NULL DEFAULT false,
  recurrence_note text,
  status          text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'full', 'completed', 'expired', 'cancelled')),
  is_seed         boolean NOT NULL DEFAULT false,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.carpool_requests (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id         uuid NOT NULL REFERENCES public.carpool_trips(id) ON DELETE CASCADE,
  rider_id        uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  seats_requested smallint NOT NULL DEFAULT 1 CHECK (seats_requested BETWEEN 1 AND 4),
  note            text NOT NULL DEFAULT '',
  status          text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'cancelled')),
  is_seed         boolean NOT NULL DEFAULT false,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (trip_id, rider_id)
);

CREATE INDEX IF NOT EXISTS idx_carpool_trips_status_dep ON public.carpool_trips(status, departure_at);
CREATE INDEX IF NOT EXISTS idx_carpool_trips_driver ON public.carpool_trips(driver_id);
CREATE INDEX IF NOT EXISTS idx_carpool_requests_trip ON public.carpool_requests(trip_id);
CREATE INDEX IF NOT EXISTS idx_carpool_requests_rider ON public.carpool_requests(rider_id);

DROP TRIGGER IF EXISTS trg_carpool_trips_updated_at ON public.carpool_trips;
CREATE TRIGGER trg_carpool_trips_updated_at BEFORE UPDATE ON public.carpool_trips
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_carpool_requests_updated_at ON public.carpool_requests;
CREATE TRIGGER trg_carpool_requests_updated_at BEFORE UPDATE ON public.carpool_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Atomic seat decrement when driver accepts a rider
CREATE OR REPLACE FUNCTION public.accept_carpool_request(p_request_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_req public.carpool_requests%ROWTYPE;
  v_trip public.carpool_trips%ROWTYPE;
BEGIN
  SELECT * INTO v_req FROM public.carpool_requests WHERE id = p_request_id FOR UPDATE;
  IF NOT FOUND OR v_req.status <> 'pending' THEN
    RAISE EXCEPTION 'Request is no longer pending';
  END IF;

  SELECT * INTO v_trip FROM public.carpool_trips WHERE id = v_req.trip_id FOR UPDATE;
  IF NOT FOUND OR v_trip.status <> 'open' THEN
    RAISE EXCEPTION 'Trip is not open';
  END IF;
  IF v_trip.seats_available < v_req.seats_requested THEN
    RAISE EXCEPTION 'Not enough seats remaining';
  END IF;

  UPDATE public.carpool_trips
  SET
    seats_available = seats_available - v_req.seats_requested,
    status = CASE WHEN seats_available - v_req.seats_requested = 0 THEN 'full' ELSE 'open' END,
    updated_at = now()
  WHERE id = v_trip.id;

  UPDATE public.carpool_requests
  SET status = 'accepted', updated_at = now()
  WHERE id = v_req.id;

  RETURN true;
END;
$$;

-- Atomic seat restoration when an accepted rider cancels
CREATE OR REPLACE FUNCTION public.cancel_carpool_request(p_request_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_req public.carpool_requests%ROWTYPE;
BEGIN
  SELECT * INTO v_req FROM public.carpool_requests WHERE id = p_request_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Request not found';
  END IF;

  IF v_req.status = 'accepted' THEN
    UPDATE public.carpool_trips
    SET
      seats_available = LEAST(total_seats, seats_available + v_req.seats_requested),
      status = CASE WHEN status = 'full' THEN 'open' ELSE status END,
      updated_at = now()
    WHERE id = v_req.trip_id;
  END IF;

  UPDATE public.carpool_requests SET status = 'cancelled', updated_at = now() WHERE id = v_req.id;
  RETURN true;
END;
$$;

-- Auto-expire past trips (pg_cron)
CREATE OR REPLACE FUNCTION public.expire_past_carpool_trips()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_cnt integer;
BEGIN
  UPDATE public.carpool_trips
  SET status = 'expired', updated_at = now()
  WHERE status IN ('open', 'full') AND departure_at < now() - interval '2 hours';
  GET DIAGNOSTICS v_cnt = ROW_COUNT;
  RETURN v_cnt;
END;
$$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.schedule('campusflow-carpool-expire-hourly', '15 * * * *', $cron$SELECT public.expire_past_carpool_trips();$cron$);
  END IF;
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

ALTER TABLE public.carpool_trips ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.carpool_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS carpool_trips_select_auth ON public.carpool_trips;
CREATE POLICY carpool_trips_select_auth ON public.carpool_trips FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS carpool_trips_insert_self ON public.carpool_trips;
CREATE POLICY carpool_trips_insert_self ON public.carpool_trips FOR INSERT TO authenticated WITH CHECK (driver_id = auth.uid());

DROP POLICY IF EXISTS carpool_trips_update_owner_or_admin ON public.carpool_trips;
CREATE POLICY carpool_trips_update_owner_or_admin ON public.carpool_trips
  FOR UPDATE TO authenticated USING (driver_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS carpool_requests_select_scoped ON public.carpool_requests;
CREATE POLICY carpool_requests_select_scoped ON public.carpool_requests
  FOR SELECT TO authenticated
  USING (
    rider_id = auth.uid()
    OR public.is_admin()
    OR EXISTS (SELECT 1 FROM public.carpool_trips t WHERE t.id = carpool_requests.trip_id AND t.driver_id = auth.uid())
  );
-- <<< END 0018_carpool.sql

-- >>> BEGIN 0019_polls_suggestions.sql
-- ============================================================================
-- Migration 0019: Module J — Polls (Anonymous Ballots) & Suggestion Box
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.polls (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title           text NOT NULL,
  description     text NOT NULL DEFAULT '',
  allow_multiple  boolean NOT NULL DEFAULT false,
  target_role     public.user_role,
  target_dept_id  uuid REFERENCES public.departments(id) ON DELETE SET NULL,
  target_hostel   text,
  opens_at        timestamptz NOT NULL DEFAULT now(),
  closes_at       timestamptz NOT NULL,
  created_by      uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  is_seed         boolean NOT NULL DEFAULT false,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  CHECK (closes_at > opens_at)
);

CREATE TABLE IF NOT EXISTS public.poll_options (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  poll_id    uuid NOT NULL REFERENCES public.polls(id) ON DELETE CASCADE,
  label      text NOT NULL,
  sort_order smallint NOT NULL DEFAULT 0,
  is_seed    boolean NOT NULL DEFAULT false
);

-- Voter participation stored SEPARATELY from ballot choices so votes are strictly anonymous!
CREATE TABLE IF NOT EXISTS public.poll_participation (
  poll_id  uuid NOT NULL REFERENCES public.polls(id) ON DELETE CASCADE,
  user_id  uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  voted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (poll_id, user_id)
);

-- Anonymous ballots table intentionally has NO user_id column!
CREATE TABLE IF NOT EXISTS public.poll_ballots (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  poll_id    uuid NOT NULL REFERENCES public.polls(id) ON DELETE CASCADE,
  option_id  uuid NOT NULL REFERENCES public.poll_options(id) ON DELETE CASCADE,
  cast_at    timestamptz NOT NULL DEFAULT now(),
  is_seed    boolean NOT NULL DEFAULT false
);

-- Atomic anonymous vote RPC: enforces 1 vote per user via poll_participation PK,
-- then inserts unlinked rows into poll_ballots.
CREATE OR REPLACE FUNCTION public.cast_anonymous_vote(
  p_poll_id uuid,
  p_user_id uuid,
  p_option_ids uuid[]
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_poll public.polls%ROWTYPE;
  v_opt uuid;
BEGIN
  SELECT * INTO v_poll FROM public.polls WHERE id = p_poll_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Poll not found'; END IF;
  IF now() < v_poll.opens_at OR now() > v_poll.closes_at THEN
    RAISE EXCEPTION 'Poll is not currently open';
  END IF;
  IF array_length(p_option_ids, 1) IS NULL OR array_length(p_option_ids, 1) = 0 THEN
    RAISE EXCEPTION 'Select at least one option';
  END IF;
  IF NOT v_poll.allow_multiple AND array_length(p_option_ids, 1) > 1 THEN
    RAISE EXCEPTION 'This poll allows only a single choice';
  END IF;

  -- Unique PK (poll_id, user_id) atomically rejects duplicate voting
  INSERT INTO public.poll_participation (poll_id, user_id)
  VALUES (p_poll_id, p_user_id);

  FOREACH v_opt IN ARRAY p_option_ids LOOP
    IF NOT EXISTS (SELECT 1 FROM public.poll_options WHERE id = v_opt AND poll_id = p_poll_id) THEN
      RAISE EXCEPTION 'Invalid poll option';
    END IF;
    INSERT INTO public.poll_ballots (poll_id, option_id, is_seed)
    VALUES (p_poll_id, v_opt, false);
  END LOOP;

  RETURN true;
END;
$$;

-- Anonymous Suggestion Box (no author_id stored publicly)
CREATE TABLE IF NOT EXISTS public.anonymous_suggestions (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  target_group      text NOT NULL CHECK (target_group IN ('admin', 'mess', 'department', 'hostel')),
  title             text NOT NULL,
  body              text NOT NULL,
  status            text NOT NULL DEFAULT 'received' CHECK (status IN ('received', 'under_consideration', 'implemented', 'declined')),
  official_response text,
  responded_by      uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  upvote_count      integer NOT NULL DEFAULT 0,
  is_seed           boolean NOT NULL DEFAULT false,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.suggestion_upvotes (
  suggestion_id uuid NOT NULL REFERENCES public.anonymous_suggestions(id) ON DELETE CASCADE,
  user_id       uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (suggestion_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_polls_closes ON public.polls(closes_at DESC);
CREATE INDEX IF NOT EXISTS idx_poll_options_poll ON public.poll_options(poll_id);
CREATE INDEX IF NOT EXISTS idx_poll_ballots_poll ON public.poll_ballots(poll_id, option_id);
CREATE INDEX IF NOT EXISTS idx_suggestions_status ON public.anonymous_suggestions(status, upvote_count DESC);

ALTER TABLE public.polls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.poll_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.poll_participation ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.poll_ballots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.anonymous_suggestions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.suggestion_upvotes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS polls_select_auth ON public.polls;
CREATE POLICY polls_select_auth ON public.polls FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS poll_options_select_auth ON public.poll_options;
CREATE POLICY poll_options_select_auth ON public.poll_options FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS poll_participation_select_self ON public.poll_participation;
CREATE POLICY poll_participation_select_self ON public.poll_participation
  FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS poll_ballots_select_auth ON public.poll_ballots;
CREATE POLICY poll_ballots_select_auth ON public.poll_ballots FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS suggestions_select_auth ON public.anonymous_suggestions;
CREATE POLICY suggestions_select_auth ON public.anonymous_suggestions FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS suggestion_upvotes_select_self ON public.suggestion_upvotes;
CREATE POLICY suggestion_upvotes_select_self ON public.suggestion_upvotes
  FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_admin());

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'poll_ballots'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.poll_ballots;
    END IF;
  END IF;
END $$;
-- <<< END 0019_polls_suggestions.sql

-- >>> BEGIN 0020_study_resources.sql
-- ============================================================================
-- Migration 0020: Module K — Study Resources Hub (Faculty Approval + AI Tags)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.study_resources (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  uploader_id     uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  department_id   uuid REFERENCES public.departments(id) ON DELETE SET NULL,
  title           text NOT NULL,
  subject         text NOT NULL,
  semester        text NOT NULL DEFAULT 'Sem 4',
  resource_type   text NOT NULL CHECK (resource_type IN ('notes', 'pyq', 'lab_manual', 'slides')),
  description     text NOT NULL DEFAULT '',
  file_url        text NOT NULL,
  mime_type       text NOT NULL DEFAULT 'application/pdf',
  file_size_bytes integer NOT NULL DEFAULT 0 CHECK (file_size_bytes >= 0 AND file_size_bytes <= 15728640),
  ai_summary      text,
  ai_tags         text[] NOT NULL DEFAULT '{}',
  ai_generated    boolean NOT NULL DEFAULT false,
  approval_status text NOT NULL DEFAULT 'pending' CHECK (approval_status IN ('pending', 'approved', 'rejected')),
  approved_by     uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  download_count  integer NOT NULL DEFAULT 0,
  is_seed         boolean NOT NULL DEFAULT false,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.study_resource_bookmarks (
  resource_id uuid NOT NULL REFERENCES public.study_resources(id) ON DELETE CASCADE,
  user_id     uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (resource_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.study_resource_ratings (
  resource_id uuid NOT NULL REFERENCES public.study_resources(id) ON DELETE CASCADE,
  user_id     uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  rating      smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (resource_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_study_resources_status_subj ON public.study_resources(approval_status, subject, semester);
CREATE INDEX IF NOT EXISTS idx_study_resources_uploader ON public.study_resources(uploader_id);

DROP TRIGGER IF EXISTS trg_study_resources_updated_at ON public.study_resources;
CREATE TRIGGER trg_study_resources_updated_at BEFORE UPDATE ON public.study_resources
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.study_resources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_resource_bookmarks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_resource_ratings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS study_resources_select_scoped ON public.study_resources;
CREATE POLICY study_resources_select_scoped ON public.study_resources
  FOR SELECT TO authenticated
  USING (
    approval_status = 'approved'
    OR uploader_id = auth.uid()
    OR public.current_user_role() IN ('faculty', 'admin')
  );

DROP POLICY IF EXISTS study_resource_bookmarks_self ON public.study_resource_bookmarks;
CREATE POLICY study_resource_bookmarks_self ON public.study_resource_bookmarks
  FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS study_resource_ratings_select ON public.study_resource_ratings;
CREATE POLICY study_resource_ratings_select ON public.study_resource_ratings
  FOR SELECT TO authenticated USING (true);
-- <<< END 0020_study_resources.sql

-- >>> BEGIN 0021_opportunities.sql
-- ============================================================================
-- Migration 0021: Module L — Opportunities Board (3d/1d Deadline Reminders)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.opportunities (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  posted_by        uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  opportunity_type text NOT NULL CHECK (opportunity_type IN ('internship', 'hackathon', 'scholarship', 'competition')),
  title            text NOT NULL,
  organization     text NOT NULL DEFAULT '',
  description      text NOT NULL DEFAULT '',
  eligibility_text text NOT NULL DEFAULT 'Open to all branches',
  apply_url        text NOT NULL DEFAULT '',
  tags             text[] NOT NULL DEFAULT '{}',
  deadline_at      timestamptz NOT NULL,
  is_active        boolean NOT NULL DEFAULT true,
  is_seed          boolean NOT NULL DEFAULT false,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.opportunity_bookmarks (
  opportunity_id uuid NOT NULL REFERENCES public.opportunities(id) ON DELETE CASCADE,
  user_id        uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  interested     boolean NOT NULL DEFAULT false,
  created_at     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (opportunity_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_opportunities_deadline ON public.opportunities(is_active, deadline_at);
CREATE INDEX IF NOT EXISTS idx_opportunity_bookmarks_user ON public.opportunity_bookmarks(user_id);

DROP TRIGGER IF EXISTS trg_opportunities_updated_at ON public.opportunities;
CREATE TRIGGER trg_opportunities_updated_at BEFORE UPDATE ON public.opportunities
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- pg_cron reminders 3 days and 1 day before deadline for bookmarked students
CREATE OR REPLACE FUNCTION public.notify_opportunity_deadlines()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rec RECORD;
  v_sent integer := 0;
BEGIN
  FOR v_rec IN
    SELECT b.user_id, o.title, o.deadline_at,
           CASE
             WHEN o.deadline_at BETWEEN now() AND now() + interval '24 hours' THEN '1 day'
             ELSE '3 days'
           END AS horizon
    FROM public.opportunity_bookmarks b
    JOIN public.opportunities o ON o.id = b.opportunity_id
    WHERE o.is_active = true
      AND o.deadline_at > now()
      AND (
        o.deadline_at BETWEEN now() + interval '23 hours' AND now() + interval '25 hours'
        OR o.deadline_at BETWEEN now() + interval '71 hours' AND now() + interval '73 hours'
      )
  LOOP
    INSERT INTO public.notifications (user_id, type, title, message, link)
    VALUES (
      v_rec.user_id,
      'announcement',
      'Deadline in ' || v_rec.horizon || ': ' || v_rec.title,
      'Your bookmarked opportunity closes on ' || to_char(v_rec.deadline_at, 'YYYY-MM-DD HH24:MI'),
      '/opportunities'
    );
    v_sent := v_sent + 1;
  END LOOP;
  RETURN v_sent;
END;
$$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.schedule('campusflow-opp-deadlines-hourly', '30 * * * *', $cron$SELECT public.notify_opportunity_deadlines();$cron$);
  END IF;
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

ALTER TABLE public.opportunities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.opportunity_bookmarks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS opportunities_select_auth ON public.opportunities;
CREATE POLICY opportunities_select_auth ON public.opportunities
  FOR SELECT TO authenticated USING (is_active = true OR posted_by = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS opportunity_bookmarks_scoped ON public.opportunity_bookmarks;
CREATE POLICY opportunity_bookmarks_scoped ON public.opportunity_bookmarks
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_admin()
    OR EXISTS (SELECT 1 FROM public.opportunities o WHERE o.id = opportunity_bookmarks.opportunity_id AND o.posted_by = auth.uid())
  );
-- <<< END 0021_opportunities.sql

-- >>> BEGIN 0022_assistant_knowledge_base.sql
-- ============================================================================
-- Migration 0022: Part 3 — CampusFlow Assistant Knowledge Base (Postgres FTS)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.kb_documents (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title       text NOT NULL,
  category    text NOT NULL DEFAULT 'circular' CHECK (category IN ('circular', 'rules', 'faq', 'notice', 'academic')),
  uploaded_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  is_active   boolean NOT NULL DEFAULT true,
  is_seed     boolean NOT NULL DEFAULT false,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.kb_chunks (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL REFERENCES public.kb_documents(id) ON DELETE CASCADE,
  chunk_index integer NOT NULL DEFAULT 0,
  content     text NOT NULL,
  fts         tsvector GENERATED ALWAYS AS (to_tsvector('english', content)) STORED,
  is_seed     boolean NOT NULL DEFAULT false,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_kb_chunks_doc ON public.kb_chunks(document_id);
CREATE INDEX IF NOT EXISTS idx_kb_chunks_fts ON public.kb_chunks USING gin (fts);
CREATE INDEX IF NOT EXISTS idx_kb_chunks_trgm ON public.kb_chunks USING gin (content gin_trgm_ops);

DROP TRIGGER IF EXISTS trg_kb_documents_updated_at ON public.kb_documents;
CREATE TRIGGER trg_kb_documents_updated_at BEFORE UPDATE ON public.kb_documents
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.kb_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kb_chunks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS kb_documents_select_auth ON public.kb_documents;
CREATE POLICY kb_documents_select_auth ON public.kb_documents
  FOR SELECT TO authenticated USING (is_active = true OR public.is_admin());

DROP POLICY IF EXISTS kb_documents_manage_admin ON public.kb_documents;
CREATE POLICY kb_documents_manage_admin ON public.kb_documents
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS kb_chunks_select_auth ON public.kb_chunks;
CREATE POLICY kb_chunks_select_auth ON public.kb_chunks FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS kb_chunks_manage_admin ON public.kb_chunks;
CREATE POLICY kb_chunks_manage_admin ON public.kb_chunks
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
-- <<< END 0022_assistant_knowledge_base.sql

-- >>> BEGIN 0023_fix_rsvp_rpc.sql
-- ============================================================================
-- Migration 0023: Fix ambiguous OUT parameter `rsvp_id` in rsvp_to_event()
-- ============================================================================

CREATE OR REPLACE FUNCTION public.rsvp_to_event(p_event_id uuid, p_user_id uuid)
RETURNS TABLE (rsvp_id uuid, rsvp_status text, ticket_token text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
#variable_conflict use_column
DECLARE
  v_event public.events%ROWTYPE;
  v_confirmed_count integer;
  v_next_waitlist integer;
  v_status text;
  v_rsvp_id uuid;
  v_token text;
BEGIN
  SELECT * INTO v_event FROM public.events WHERE id = p_event_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Event not found';
  END IF;
  IF v_event.status <> 'published' THEN
    RAISE EXCEPTION 'Event is not open for RSVP';
  END IF;

  SELECT COUNT(*) INTO v_confirmed_count
  FROM public.event_rsvps
  WHERE event_id = p_event_id AND status = 'confirmed';

  IF v_confirmed_count < v_event.capacity THEN
    v_status := 'confirmed';
    v_next_waitlist := NULL;
  ELSE
    v_status := 'waitlisted';
    SELECT COALESCE(MAX(waitlist_position), 0) + 1 INTO v_next_waitlist
    FROM public.event_rsvps
    WHERE event_id = p_event_id AND status = 'waitlisted';
  END IF;

  INSERT INTO public.event_rsvps (event_id, user_id, status, waitlist_position, is_seed)
  VALUES (p_event_id, p_user_id, v_status, v_next_waitlist, false)
  ON CONFLICT (event_id, user_id)
  DO UPDATE SET
    status = EXCLUDED.status,
    waitlist_position = EXCLUDED.waitlist_position,
    updated_at = now()
  RETURNING id INTO v_rsvp_id;

  IF v_status = 'confirmed' THEN
    v_token := 'cfevt_' || replace(gen_random_uuid()::text, '-', '');
    INSERT INTO public.event_tickets (event_id, rsvp_id, user_id, qr_token, is_active, is_seed)
    VALUES (p_event_id, v_rsvp_id, p_user_id, v_token, true, false)
    ON CONFLICT ON CONSTRAINT event_tickets_rsvp_id_key DO UPDATE SET is_active = true
    RETURNING qr_token INTO v_token;
  END IF;

  INSERT INTO public.notifications (user_id, type, title, message, link)
  VALUES (
    p_user_id,
    'event_rsvp',
    CASE WHEN v_status = 'confirmed' THEN 'RSVP Confirmed: ' || v_event.title
         ELSE 'Added to Waitlist: ' || v_event.title END,
    CASE WHEN v_status = 'confirmed' THEN 'Your QR ticket is ready in the Events Ticket Wallet.'
         ELSE 'Event is currently full. You will be automatically promoted if a spot opens.' END,
    '/events'
  );

  RETURN QUERY SELECT v_rsvp_id, v_status, v_token;
END;
$$;
-- <<< END 0023_fix_rsvp_rpc.sql

-- End of CampusFlow migrations bundle
