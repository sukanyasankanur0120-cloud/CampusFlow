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
