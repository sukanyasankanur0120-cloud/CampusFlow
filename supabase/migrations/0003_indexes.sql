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
