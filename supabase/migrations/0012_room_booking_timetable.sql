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
