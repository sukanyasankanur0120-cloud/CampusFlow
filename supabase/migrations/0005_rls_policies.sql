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
