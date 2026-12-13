-- ============================================================================
-- STEP 1 OF 2: Run this FIRST in Supabase SQL Editor and wait for Success.
-- PostgreSQL requires new ENUM values to be committed before functions,
-- policies, or inserts can reference them (avoids ERROR 55P04).
-- ============================================================================

ALTER TYPE public.user_role ADD VALUE IF NOT EXISTS 'warden';
ALTER TYPE public.user_role ADD VALUE IF NOT EXISTS 'security';
ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'attendance_low_warning';
ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'attendance_override';
ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'event_rsvp';
ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'event_waitlist_promoted';
ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'event_reminder';
ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'booking_status';
ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'permission_step';
ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'gate_overstay';
ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'visitor_arrival';
ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'visitor_approval_request';
ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'sos_alert';
