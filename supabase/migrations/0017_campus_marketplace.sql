-- ============================================================================
-- Migration 0017: Module H — Campus Marketplace (Privacy-Preserving Contact)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.marketplace_listings (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id    uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  listing_type text NOT NULL CHECK (listing_type IN ('sell', 'lend', 'free')),
  category     text NOT NULL CHECK (category IN ('books', 'lab_coats', 'calculators', 'electronics', 'other')),
  title        text NOT NULL,
  description  text NOT NULL DEFAULT '',
  price_inr    integer NOT NULL DEFAULT 0 CHECK (price_inr >= 0),
  condition    text NOT NULL DEFAULT 'good' CHECK (condition IN ('new', 'like_new', 'good', 'fair')),
  tags         text[] NOT NULL DEFAULT '{}',
  photo_urls   text[] NOT NULL DEFAULT '{}',
  status       text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'reserved', 'sold', 'hidden')),
  is_seed      boolean NOT NULL DEFAULT false,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.marketplace_interests (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id uuid NOT NULL REFERENCES public.marketplace_listings(id) ON DELETE CASCADE,
  buyer_id   uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  message    text NOT NULL DEFAULT '',
  status     text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined')),
  is_seed    boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (listing_id, buyer_id)
);

CREATE TABLE IF NOT EXISTS public.marketplace_messages (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  interest_id uuid NOT NULL REFERENCES public.marketplace_interests(id) ON DELETE CASCADE,
  sender_id   uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  body        text NOT NULL,
  is_seed     boolean NOT NULL DEFAULT false,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.marketplace_reports (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id  uuid NOT NULL REFERENCES public.marketplace_listings(id) ON DELETE CASCADE,
  reporter_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reason      text NOT NULL,
  status      text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'dismissed', 'actioned')),
  reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  is_seed     boolean NOT NULL DEFAULT false,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_mp_listings_status_cat ON public.marketplace_listings(status, category, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_mp_listings_seller ON public.marketplace_listings(seller_id);
CREATE INDEX IF NOT EXISTS idx_mp_interests_listing ON public.marketplace_interests(listing_id);
CREATE INDEX IF NOT EXISTS idx_mp_interests_buyer ON public.marketplace_interests(buyer_id);
CREATE INDEX IF NOT EXISTS idx_mp_messages_interest ON public.marketplace_messages(interest_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_mp_reports_status ON public.marketplace_reports(status, created_at DESC);

DROP TRIGGER IF EXISTS trg_mp_listings_updated_at ON public.marketplace_listings;
CREATE TRIGGER trg_mp_listings_updated_at BEFORE UPDATE ON public.marketplace_listings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_mp_interests_updated_at ON public.marketplace_interests;
CREATE TRIGGER trg_mp_interests_updated_at BEFORE UPDATE ON public.marketplace_interests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.marketplace_listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketplace_interests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketplace_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketplace_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS mp_listings_select_auth ON public.marketplace_listings;
CREATE POLICY mp_listings_select_auth ON public.marketplace_listings
  FOR SELECT TO authenticated USING (status <> 'hidden' OR seller_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS mp_listings_insert_self ON public.marketplace_listings;
CREATE POLICY mp_listings_insert_self ON public.marketplace_listings
  FOR INSERT TO authenticated WITH CHECK (seller_id = auth.uid());

DROP POLICY IF EXISTS mp_listings_update_owner_or_admin ON public.marketplace_listings;
CREATE POLICY mp_listings_update_owner_or_admin ON public.marketplace_listings
  FOR UPDATE TO authenticated USING (seller_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS mp_interests_select_scoped ON public.marketplace_interests;
CREATE POLICY mp_interests_select_scoped ON public.marketplace_interests
  FOR SELECT TO authenticated
  USING (
    buyer_id = auth.uid()
    OR public.is_admin()
    OR EXISTS (SELECT 1 FROM public.marketplace_listings l WHERE l.id = marketplace_interests.listing_id AND l.seller_id = auth.uid())
  );

DROP POLICY IF EXISTS mp_messages_select_scoped ON public.marketplace_messages;
CREATE POLICY mp_messages_select_scoped ON public.marketplace_messages
  FOR SELECT TO authenticated
  USING (
    sender_id = auth.uid()
    OR public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.marketplace_interests mi
      JOIN public.marketplace_listings l ON l.id = mi.listing_id
      WHERE mi.id = marketplace_messages.interest_id AND (mi.buyer_id = auth.uid() OR l.seller_id = auth.uid())
    )
  );

DROP POLICY IF EXISTS mp_reports_select_admin ON public.marketplace_reports;
CREATE POLICY mp_reports_select_admin ON public.marketplace_reports
  FOR SELECT TO authenticated USING (public.is_admin() OR reporter_id = auth.uid());
