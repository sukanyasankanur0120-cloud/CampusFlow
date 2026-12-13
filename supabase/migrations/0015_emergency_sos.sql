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
