-- ============================================================================
-- Migration 0021: Module L — Opportunities Board (3d/1d Deadline Reminders)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.opportunities (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  posted_by        uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  opportunity_type text NOT NULL CHECK (opportunity_type IN ('internship', 'hackathon', 'scholarship', 'competition')),
  title            text NOT NULL,
  organization     text NOT NULL DEFAULT '',
  description      text NOT NULL DEFAULT '',
  eligibility_text text NOT NULL DEFAULT 'Open to all branches',
  apply_url        text NOT NULL DEFAULT '',
  tags             text[] NOT NULL DEFAULT '{}',
  deadline_at      timestamptz NOT NULL,
  is_active        boolean NOT NULL DEFAULT true,
  is_seed          boolean NOT NULL DEFAULT false,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.opportunity_bookmarks (
  opportunity_id uuid NOT NULL REFERENCES public.opportunities(id) ON DELETE CASCADE,
  user_id        uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  interested     boolean NOT NULL DEFAULT false,
  created_at     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (opportunity_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_opportunities_deadline ON public.opportunities(is_active, deadline_at);
CREATE INDEX IF NOT EXISTS idx_opportunity_bookmarks_user ON public.opportunity_bookmarks(user_id);

DROP TRIGGER IF EXISTS trg_opportunities_updated_at ON public.opportunities;
CREATE TRIGGER trg_opportunities_updated_at BEFORE UPDATE ON public.opportunities
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- pg_cron reminders 3 days and 1 day before deadline for bookmarked students
CREATE OR REPLACE FUNCTION public.notify_opportunity_deadlines()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rec RECORD;
  v_sent integer := 0;
BEGIN
  FOR v_rec IN
    SELECT b.user_id, o.title, o.deadline_at,
           CASE
             WHEN o.deadline_at BETWEEN now() AND now() + interval '24 hours' THEN '1 day'
             ELSE '3 days'
           END AS horizon
    FROM public.opportunity_bookmarks b
    JOIN public.opportunities o ON o.id = b.opportunity_id
    WHERE o.is_active = true
      AND o.deadline_at > now()
      AND (
        o.deadline_at BETWEEN now() + interval '23 hours' AND now() + interval '25 hours'
        OR o.deadline_at BETWEEN now() + interval '71 hours' AND now() + interval '73 hours'
      )
  LOOP
    INSERT INTO public.notifications (user_id, type, title, message, link)
    VALUES (
      v_rec.user_id,
      'announcement',
      'Deadline in ' || v_rec.horizon || ': ' || v_rec.title,
      'Your bookmarked opportunity closes on ' || to_char(v_rec.deadline_at, 'YYYY-MM-DD HH24:MI'),
      '/opportunities'
    );
    v_sent := v_sent + 1;
  END LOOP;
  RETURN v_sent;
END;
$$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.schedule('campusflow-opp-deadlines-hourly', '30 * * * *', $cron$SELECT public.notify_opportunity_deadlines();$cron$);
  END IF;
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

ALTER TABLE public.opportunities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.opportunity_bookmarks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS opportunities_select_auth ON public.opportunities;
CREATE POLICY opportunities_select_auth ON public.opportunities
  FOR SELECT TO authenticated USING (is_active = true OR posted_by = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS opportunity_bookmarks_scoped ON public.opportunity_bookmarks;
CREATE POLICY opportunity_bookmarks_scoped ON public.opportunity_bookmarks
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_admin()
    OR EXISTS (SELECT 1 FROM public.opportunities o WHERE o.id = opportunity_bookmarks.opportunity_id AND o.posted_by = auth.uid())
  );
