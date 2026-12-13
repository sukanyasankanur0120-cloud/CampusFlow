-- ============================================================================
-- Migration 0019: Module J — Polls (Anonymous Ballots) & Suggestion Box
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.polls (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title           text NOT NULL,
  description     text NOT NULL DEFAULT '',
  allow_multiple  boolean NOT NULL DEFAULT false,
  target_role     public.user_role,
  target_dept_id  uuid REFERENCES public.departments(id) ON DELETE SET NULL,
  target_hostel   text,
  opens_at        timestamptz NOT NULL DEFAULT now(),
  closes_at       timestamptz NOT NULL,
  created_by      uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  is_seed         boolean NOT NULL DEFAULT false,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  CHECK (closes_at > opens_at)
);

CREATE TABLE IF NOT EXISTS public.poll_options (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  poll_id    uuid NOT NULL REFERENCES public.polls(id) ON DELETE CASCADE,
  label      text NOT NULL,
  sort_order smallint NOT NULL DEFAULT 0,
  is_seed    boolean NOT NULL DEFAULT false
);

-- Voter participation stored SEPARATELY from ballot choices so votes are strictly anonymous!
CREATE TABLE IF NOT EXISTS public.poll_participation (
  poll_id  uuid NOT NULL REFERENCES public.polls(id) ON DELETE CASCADE,
  user_id  uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  voted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (poll_id, user_id)
);

-- Anonymous ballots table intentionally has NO user_id column!
CREATE TABLE IF NOT EXISTS public.poll_ballots (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  poll_id    uuid NOT NULL REFERENCES public.polls(id) ON DELETE CASCADE,
  option_id  uuid NOT NULL REFERENCES public.poll_options(id) ON DELETE CASCADE,
  cast_at    timestamptz NOT NULL DEFAULT now(),
  is_seed    boolean NOT NULL DEFAULT false
);

-- Atomic anonymous vote RPC: enforces 1 vote per user via poll_participation PK,
-- then inserts unlinked rows into poll_ballots.
CREATE OR REPLACE FUNCTION public.cast_anonymous_vote(
  p_poll_id uuid,
  p_user_id uuid,
  p_option_ids uuid[]
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_poll public.polls%ROWTYPE;
  v_opt uuid;
BEGIN
  SELECT * INTO v_poll FROM public.polls WHERE id = p_poll_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Poll not found'; END IF;
  IF now() < v_poll.opens_at OR now() > v_poll.closes_at THEN
    RAISE EXCEPTION 'Poll is not currently open';
  END IF;
  IF array_length(p_option_ids, 1) IS NULL OR array_length(p_option_ids, 1) = 0 THEN
    RAISE EXCEPTION 'Select at least one option';
  END IF;
  IF NOT v_poll.allow_multiple AND array_length(p_option_ids, 1) > 1 THEN
    RAISE EXCEPTION 'This poll allows only a single choice';
  END IF;

  -- Unique PK (poll_id, user_id) atomically rejects duplicate voting
  INSERT INTO public.poll_participation (poll_id, user_id)
  VALUES (p_poll_id, p_user_id);

  FOREACH v_opt IN ARRAY p_option_ids LOOP
    IF NOT EXISTS (SELECT 1 FROM public.poll_options WHERE id = v_opt AND poll_id = p_poll_id) THEN
      RAISE EXCEPTION 'Invalid poll option';
    END IF;
    INSERT INTO public.poll_ballots (poll_id, option_id, is_seed)
    VALUES (p_poll_id, v_opt, false);
  END LOOP;

  RETURN true;
END;
$$;

-- Anonymous Suggestion Box (no author_id stored publicly)
CREATE TABLE IF NOT EXISTS public.anonymous_suggestions (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  target_group      text NOT NULL CHECK (target_group IN ('admin', 'mess', 'department', 'hostel')),
  title             text NOT NULL,
  body              text NOT NULL,
  status            text NOT NULL DEFAULT 'received' CHECK (status IN ('received', 'under_consideration', 'implemented', 'declined')),
  official_response text,
  responded_by      uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  upvote_count      integer NOT NULL DEFAULT 0,
  is_seed           boolean NOT NULL DEFAULT false,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.suggestion_upvotes (
  suggestion_id uuid NOT NULL REFERENCES public.anonymous_suggestions(id) ON DELETE CASCADE,
  user_id       uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (suggestion_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_polls_closes ON public.polls(closes_at DESC);
CREATE INDEX IF NOT EXISTS idx_poll_options_poll ON public.poll_options(poll_id);
CREATE INDEX IF NOT EXISTS idx_poll_ballots_poll ON public.poll_ballots(poll_id, option_id);
CREATE INDEX IF NOT EXISTS idx_suggestions_status ON public.anonymous_suggestions(status, upvote_count DESC);

ALTER TABLE public.polls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.poll_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.poll_participation ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.poll_ballots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.anonymous_suggestions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.suggestion_upvotes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS polls_select_auth ON public.polls;
CREATE POLICY polls_select_auth ON public.polls FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS poll_options_select_auth ON public.poll_options;
CREATE POLICY poll_options_select_auth ON public.poll_options FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS poll_participation_select_self ON public.poll_participation;
CREATE POLICY poll_participation_select_self ON public.poll_participation
  FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS poll_ballots_select_auth ON public.poll_ballots;
CREATE POLICY poll_ballots_select_auth ON public.poll_ballots FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS suggestions_select_auth ON public.anonymous_suggestions;
CREATE POLICY suggestions_select_auth ON public.anonymous_suggestions FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS suggestion_upvotes_select_self ON public.suggestion_upvotes;
CREATE POLICY suggestion_upvotes_select_self ON public.suggestion_upvotes
  FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_admin());

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'poll_ballots'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.poll_ballots;
    END IF;
  END IF;
END $$;
