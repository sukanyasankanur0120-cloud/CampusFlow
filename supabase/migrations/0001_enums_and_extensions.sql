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
