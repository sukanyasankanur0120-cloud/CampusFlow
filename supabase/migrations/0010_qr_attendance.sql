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
