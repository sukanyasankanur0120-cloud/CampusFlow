-- ============================================================================
-- Migration 0018: Module I — Ride & Carpool Board (Atomic Seat Decrement)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.carpool_trips (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  driver_id       uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  origin          text NOT NULL,
  destination     text NOT NULL,
  departure_at    timestamptz NOT NULL,
  total_seats     smallint NOT NULL CHECK (total_seats BETWEEN 1 AND 8),
  seats_available smallint NOT NULL CHECK (seats_available >= 0 AND seats_available <= total_seats),
  cost_share_note text NOT NULL DEFAULT 'Split fuel equally',
  women_only      boolean NOT NULL DEFAULT false,
  vehicle_type    text NOT NULL DEFAULT 'car' CHECK (vehicle_type IN ('car', 'bike', 'auto_share', 'cab_share')),
  is_recurring    boolean NOT NULL DEFAULT false,
  recurrence_note text,
  status          text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'full', 'completed', 'expired', 'cancelled')),
  is_seed         boolean NOT NULL DEFAULT false,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.carpool_requests (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id         uuid NOT NULL REFERENCES public.carpool_trips(id) ON DELETE CASCADE,
  rider_id        uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  seats_requested smallint NOT NULL DEFAULT 1 CHECK (seats_requested BETWEEN 1 AND 4),
  note            text NOT NULL DEFAULT '',
  status          text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'cancelled')),
  is_seed         boolean NOT NULL DEFAULT false,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (trip_id, rider_id)
);

CREATE INDEX IF NOT EXISTS idx_carpool_trips_status_dep ON public.carpool_trips(status, departure_at);
CREATE INDEX IF NOT EXISTS idx_carpool_trips_driver ON public.carpool_trips(driver_id);
CREATE INDEX IF NOT EXISTS idx_carpool_requests_trip ON public.carpool_requests(trip_id);
CREATE INDEX IF NOT EXISTS idx_carpool_requests_rider ON public.carpool_requests(rider_id);

DROP TRIGGER IF EXISTS trg_carpool_trips_updated_at ON public.carpool_trips;
CREATE TRIGGER trg_carpool_trips_updated_at BEFORE UPDATE ON public.carpool_trips
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_carpool_requests_updated_at ON public.carpool_requests;
CREATE TRIGGER trg_carpool_requests_updated_at BEFORE UPDATE ON public.carpool_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Atomic seat decrement when driver accepts a rider
CREATE OR REPLACE FUNCTION public.accept_carpool_request(p_request_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_req public.carpool_requests%ROWTYPE;
  v_trip public.carpool_trips%ROWTYPE;
BEGIN
  SELECT * INTO v_req FROM public.carpool_requests WHERE id = p_request_id FOR UPDATE;
  IF NOT FOUND OR v_req.status <> 'pending' THEN
    RAISE EXCEPTION 'Request is no longer pending';
  END IF;

  SELECT * INTO v_trip FROM public.carpool_trips WHERE id = v_req.trip_id FOR UPDATE;
  IF NOT FOUND OR v_trip.status <> 'open' THEN
    RAISE EXCEPTION 'Trip is not open';
  END IF;
  IF v_trip.seats_available < v_req.seats_requested THEN
    RAISE EXCEPTION 'Not enough seats remaining';
  END IF;

  UPDATE public.carpool_trips
  SET
    seats_available = seats_available - v_req.seats_requested,
    status = CASE WHEN seats_available - v_req.seats_requested = 0 THEN 'full' ELSE 'open' END,
    updated_at = now()
  WHERE id = v_trip.id;

  UPDATE public.carpool_requests
  SET status = 'accepted', updated_at = now()
  WHERE id = v_req.id;

  RETURN true;
END;
$$;

-- Atomic seat restoration when an accepted rider cancels
CREATE OR REPLACE FUNCTION public.cancel_carpool_request(p_request_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_req public.carpool_requests%ROWTYPE;
BEGIN
  SELECT * INTO v_req FROM public.carpool_requests WHERE id = p_request_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Request not found';
  END IF;

  IF v_req.status = 'accepted' THEN
    UPDATE public.carpool_trips
    SET
      seats_available = LEAST(total_seats, seats_available + v_req.seats_requested),
      status = CASE WHEN status = 'full' THEN 'open' ELSE status END,
      updated_at = now()
    WHERE id = v_req.trip_id;
  END IF;

  UPDATE public.carpool_requests SET status = 'cancelled', updated_at = now() WHERE id = v_req.id;
  RETURN true;
END;
$$;

-- Auto-expire past trips (pg_cron)
CREATE OR REPLACE FUNCTION public.expire_past_carpool_trips()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_cnt integer;
BEGIN
  UPDATE public.carpool_trips
  SET status = 'expired', updated_at = now()
  WHERE status IN ('open', 'full') AND departure_at < now() - interval '2 hours';
  GET DIAGNOSTICS v_cnt = ROW_COUNT;
  RETURN v_cnt;
END;
$$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.schedule('campusflow-carpool-expire-hourly', '15 * * * *', $cron$SELECT public.expire_past_carpool_trips();$cron$);
  END IF;
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

ALTER TABLE public.carpool_trips ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.carpool_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS carpool_trips_select_auth ON public.carpool_trips;
CREATE POLICY carpool_trips_select_auth ON public.carpool_trips FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS carpool_trips_insert_self ON public.carpool_trips;
CREATE POLICY carpool_trips_insert_self ON public.carpool_trips FOR INSERT TO authenticated WITH CHECK (driver_id = auth.uid());

DROP POLICY IF EXISTS carpool_trips_update_owner_or_admin ON public.carpool_trips;
CREATE POLICY carpool_trips_update_owner_or_admin ON public.carpool_trips
  FOR UPDATE TO authenticated USING (driver_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS carpool_requests_select_scoped ON public.carpool_requests;
CREATE POLICY carpool_requests_select_scoped ON public.carpool_requests
  FOR SELECT TO authenticated
  USING (
    rider_id = auth.uid()
    OR public.is_admin()
    OR EXISTS (SELECT 1 FROM public.carpool_trips t WHERE t.id = carpool_requests.trip_id AND t.driver_id = auth.uid())
  );
