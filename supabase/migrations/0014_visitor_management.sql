-- ============================================================================
-- Migration 0014: Module E — Visitor Management (Pre-reg, Walk-in, Blacklist)
-- ============================================================================

ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'visitor_arrival';
ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'visitor_approval_request';

-- 1. Visitors directory (with Admin-managed blacklist)
CREATE TABLE IF NOT EXISTS public.visitors (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name        text NOT NULL,
  phone            text NOT NULL UNIQUE,
  id_document_ref  text,
  is_blacklisted   boolean NOT NULL DEFAULT false,
  blacklist_reason text,
  blacklisted_by   uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  is_seed          boolean NOT NULL DEFAULT false,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);

-- 2. Visitor Passes (pre-registered or walk-in requiring host approval)
CREATE TABLE IF NOT EXISTS public.visitor_passes (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  visitor_id           uuid NOT NULL REFERENCES public.visitors(id) ON DELETE CASCADE,
  host_id              uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  purpose              text NOT NULL,
  vehicle_number       text,
  expected_start       timestamptz NOT NULL,
  expected_end         timestamptz NOT NULL,
  pass_type            text NOT NULL DEFAULT 'pre_registered' CHECK (pass_type IN ('pre_registered', 'walk_in')),
  host_approval_status text NOT NULL DEFAULT 'approved' CHECK (host_approval_status IN ('approved', 'pending', 'denied')),
  qr_token             text NOT NULL UNIQUE,
  status               text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'checked_in', 'checked_out', 'denied', 'cancelled')),
  created_by           uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  is_seed              boolean NOT NULL DEFAULT false,
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now(),
  CHECK (expected_end > expected_start)
);

-- 3. Visitor Gate Entry / Exit Logs
CREATE TABLE IF NOT EXISTS public.visitor_logs (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pass_id     uuid NOT NULL REFERENCES public.visitor_passes(id) ON DELETE CASCADE,
  visitor_id  uuid NOT NULL REFERENCES public.visitors(id) ON DELETE CASCADE,
  action      text NOT NULL CHECK (action IN ('entry', 'exit')),
  recorded_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  logged_at   timestamptz NOT NULL DEFAULT now(),
  notes       text,
  is_seed     boolean NOT NULL DEFAULT false
);

-- 4. Indexes
CREATE INDEX IF NOT EXISTS idx_visitors_phone ON public.visitors(phone);
CREATE INDEX IF NOT EXISTS idx_visitors_blacklisted ON public.visitors(is_blacklisted) WHERE is_blacklisted = true;
CREATE INDEX IF NOT EXISTS idx_visitor_passes_visitor ON public.visitor_passes(visitor_id);
CREATE INDEX IF NOT EXISTS idx_visitor_passes_host ON public.visitor_passes(host_id);
CREATE INDEX IF NOT EXISTS idx_visitor_passes_status ON public.visitor_passes(status, expected_start DESC);
CREATE INDEX IF NOT EXISTS idx_visitor_logs_pass ON public.visitor_logs(pass_id);
CREATE INDEX IF NOT EXISTS idx_visitor_logs_visitor ON public.visitor_logs(visitor_id, logged_at DESC);

-- 5. updated_at triggers
DROP TRIGGER IF EXISTS trg_visitors_updated_at ON public.visitors;
CREATE TRIGGER trg_visitors_updated_at BEFORE UPDATE ON public.visitors
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_visitor_passes_updated_at ON public.visitor_passes;
CREATE TRIGGER trg_visitor_passes_updated_at BEFORE UPDATE ON public.visitor_passes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 6. RLS Policies
ALTER TABLE public.visitors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.visitor_passes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.visitor_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS visitors_select_scoped ON public.visitors;
CREATE POLICY visitors_select_scoped ON public.visitors
  FOR SELECT TO authenticated
  USING (
    public.current_user_role() IN ('admin', 'security')
    OR EXISTS (
      SELECT 1 FROM public.visitor_passes vp
      WHERE vp.visitor_id = visitors.id AND vp.host_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS visitors_manage_admin ON public.visitors;
CREATE POLICY visitors_manage_admin ON public.visitors
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS visitor_passes_select_scoped ON public.visitor_passes;
CREATE POLICY visitor_passes_select_scoped ON public.visitor_passes
  FOR SELECT TO authenticated
  USING (
    host_id = auth.uid()
    OR created_by = auth.uid()
    OR public.current_user_role() IN ('admin', 'security')
  );

DROP POLICY IF EXISTS visitor_logs_select_scoped ON public.visitor_logs;
CREATE POLICY visitor_logs_select_scoped ON public.visitor_logs
  FOR SELECT TO authenticated
  USING (
    public.current_user_role() IN ('admin', 'security')
    OR EXISTS (
      SELECT 1 FROM public.visitor_passes vp
      WHERE vp.id = visitor_logs.pass_id AND vp.host_id = auth.uid()
    )
  );
