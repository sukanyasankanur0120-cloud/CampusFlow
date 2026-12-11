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
