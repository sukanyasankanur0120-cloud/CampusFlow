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
