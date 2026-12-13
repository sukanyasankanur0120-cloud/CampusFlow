-- ============================================================================
-- Migration 0016: Module G — Lost & Found with AI Matching
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.lost_found_items (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  item_type             text NOT NULL CHECK (item_type IN ('lost', 'found')),
  category              text NOT NULL DEFAULT 'other',
  title                 text NOT NULL,
  description           text NOT NULL,
  building              text NOT NULL,
  location_detail       text NOT NULL DEFAULT '',
  item_date             date NOT NULL DEFAULT CURRENT_DATE,
  photo_urls            text[] NOT NULL DEFAULT '{}',
  verification_question text,
  verification_secret   text, -- Only visible to finder & admin (masked in public queries)
  status                text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'matched', 'claimed', 'returned', 'archived')),
  reporter_id           uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  is_seed               boolean NOT NULL DEFAULT false,
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.lost_found_matches (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lost_item_id  uuid NOT NULL REFERENCES public.lost_found_items(id) ON DELETE CASCADE,
  found_item_id uuid NOT NULL REFERENCES public.lost_found_items(id) ON DELETE CASCADE,
  score         smallint NOT NULL CHECK (score BETWEEN 0 AND 100),
  reason        text NOT NULL DEFAULT '',
  ai_generated  boolean NOT NULL DEFAULT false,
  status        text NOT NULL DEFAULT 'suggested' CHECK (status IN ('suggested', 'dismissed', 'confirmed')),
  is_seed       boolean NOT NULL DEFAULT false,
  created_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (lost_item_id, found_item_id)
);

CREATE TABLE IF NOT EXISTS public.lost_found_claims (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id             uuid NOT NULL REFERENCES public.lost_found_items(id) ON DELETE CASCADE,
  claimant_id         uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  verification_answer text NOT NULL,
  status              text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewed_by         uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  review_note         text,
  is_seed             boolean NOT NULL DEFAULT false,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_lf_items_type_status ON public.lost_found_items(item_type, status, item_date DESC);
CREATE INDEX IF NOT EXISTS idx_lf_items_reporter ON public.lost_found_items(reporter_id);
CREATE INDEX IF NOT EXISTS idx_lf_items_title_trgm ON public.lost_found_items USING gin (title gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_lf_matches_lost ON public.lost_found_matches(lost_item_id);
CREATE INDEX IF NOT EXISTS idx_lf_matches_found ON public.lost_found_matches(found_item_id);
CREATE INDEX IF NOT EXISTS idx_lf_claims_item ON public.lost_found_claims(item_id);

DROP TRIGGER IF EXISTS trg_lf_items_updated_at ON public.lost_found_items;
CREATE TRIGGER trg_lf_items_updated_at BEFORE UPDATE ON public.lost_found_items
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_lf_claims_updated_at ON public.lost_found_claims;
CREATE TRIGGER trg_lf_claims_updated_at BEFORE UPDATE ON public.lost_found_claims
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Auto-archive stale open items after 60 days (pg_cron)
CREATE OR REPLACE FUNCTION public.archive_stale_lost_found_items()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count integer;
BEGIN
  UPDATE public.lost_found_items
  SET status = 'archived', updated_at = now()
  WHERE status = 'open' AND created_at < now() - interval '60 days';
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.schedule('campusflow-lf-archive-daily', '0 2 * * *', $cron$SELECT public.archive_stale_lost_found_items();$cron$);
  END IF;
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

ALTER TABLE public.lost_found_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lost_found_matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lost_found_claims ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS lf_items_select_auth ON public.lost_found_items;
CREATE POLICY lf_items_select_auth ON public.lost_found_items FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS lf_items_insert_self ON public.lost_found_items;
CREATE POLICY lf_items_insert_self ON public.lost_found_items FOR INSERT TO authenticated WITH CHECK (reporter_id = auth.uid());

DROP POLICY IF EXISTS lf_items_update_owner_or_admin ON public.lost_found_items;
CREATE POLICY lf_items_update_owner_or_admin ON public.lost_found_items
  FOR UPDATE TO authenticated USING (reporter_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS lf_matches_select_auth ON public.lost_found_matches;
CREATE POLICY lf_matches_select_auth ON public.lost_found_matches FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS lf_claims_select_scoped ON public.lost_found_claims;
CREATE POLICY lf_claims_select_scoped ON public.lost_found_claims
  FOR SELECT TO authenticated
  USING (
    claimant_id = auth.uid()
    OR public.is_admin()
    OR EXISTS (SELECT 1 FROM public.lost_found_items i WHERE i.id = lost_found_claims.item_id AND i.reporter_id = auth.uid())
  );
