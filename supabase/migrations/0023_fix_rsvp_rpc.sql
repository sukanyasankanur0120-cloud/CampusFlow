-- ============================================================================
-- Migration 0023: Fix ambiguous OUT parameter `rsvp_id` in rsvp_to_event()
-- ============================================================================

CREATE OR REPLACE FUNCTION public.rsvp_to_event(p_event_id uuid, p_user_id uuid)
RETURNS TABLE (rsvp_id uuid, rsvp_status text, ticket_token text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
#variable_conflict use_column
DECLARE
  v_event public.events%ROWTYPE;
  v_confirmed_count integer;
  v_next_waitlist integer;
  v_status text;
  v_rsvp_id uuid;
  v_token text;
BEGIN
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
    ON CONFLICT ON CONSTRAINT event_tickets_rsvp_id_key DO UPDATE SET is_active = true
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
