-- ============================================================================
-- Migration 0013: Module D — Digital Permission Workflows + QR Gate Pass
-- ============================================================================

ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'permission_step';
ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'gate_overstay';

-- 1. Request Types (leave, gate_pass, no_dues, general_letter)
CREATE TABLE IF NOT EXISTS public.request_types (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug                text NOT NULL UNIQUE,
  label               text NOT NULL,
  description         text NOT NULL DEFAULT '',
  generates_gate_pass boolean NOT NULL DEFAULT false,
  is_active           boolean NOT NULL DEFAULT true,
  is_seed             boolean NOT NULL DEFAULT false,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

-- 2. Configurable Approval Chains per Request Type
CREATE TABLE IF NOT EXISTS public.request_chains (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_type_id uuid NOT NULL REFERENCES public.request_types(id) ON DELETE CASCADE,
  step_order      smallint NOT NULL CHECK (step_order >= 1),
  approver_role   public.user_role NOT NULL,
  is_optional     boolean NOT NULL DEFAULT false,
  is_seed         boolean NOT NULL DEFAULT false,
  created_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (request_type_id, step_order)
);

-- 3. Permission / Gate Pass Requests
CREATE TABLE IF NOT EXISTS public.requests (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_code       text NOT NULL UNIQUE,
  request_type_id    uuid NOT NULL REFERENCES public.request_types(id) ON DELETE RESTRICT,
  requester_id       uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reason             text NOT NULL,
  starts_at          timestamptz NOT NULL,
  ends_at            timestamptz NOT NULL,
  attachment_url     text,
  status             text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_review', 'approved', 'rejected', 'cancelled')),
  current_step_order smallint NOT NULL DEFAULT 1,
  gate_pass_token    text UNIQUE,
  is_seed            boolean NOT NULL DEFAULT false,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at >= starts_at)
);

-- 4. Request Approval Steps
CREATE TABLE IF NOT EXISTS public.request_steps (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id    uuid NOT NULL REFERENCES public.requests(id) ON DELETE CASCADE,
  step_order    smallint NOT NULL,
  approver_role public.user_role NOT NULL,
  status        text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  actor_id      uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  comment       text,
  acted_at      timestamptz,
  is_seed       boolean NOT NULL DEFAULT false,
  UNIQUE (request_id, step_order)
);

-- 5. Security Gate Exit/Entry Logs
CREATE TABLE IF NOT EXISTS public.gate_logs (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid REFERENCES public.requests(id) ON DELETE SET NULL,
  student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  direction  text NOT NULL CHECK (direction IN ('exit', 'entry')),
  scanned_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  method     text NOT NULL DEFAULT 'gate_pass_qr' CHECK (method IN ('gate_pass_qr', 'digital_id')),
  logged_at  timestamptz NOT NULL DEFAULT now(),
  notes      text,
  is_seed    boolean NOT NULL DEFAULT false
);

-- 6. Seed Default Request Types & Chains (idempotent)
INSERT INTO public.request_types (slug, label, description, generates_gate_pass, is_seed)
VALUES
  ('gate_pass', 'Hostel Gate Pass (Outing)', 'Approved outing pass with time-windowed QR verified at campus gate.', true, false),
  ('leave', 'Academic Leave Request', 'Multi-day leave request reviewed by faculty mentor.', false, false),
  ('no_dues', 'No-Dues Clearance', 'Department and administration clearance certificate.', false, false),
  ('general_letter', 'General Permission / Bonafide Letter', 'Official institutional letter signed by administration.', false, false)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.request_chains (request_type_id, step_order, approver_role, is_optional)
SELECT rt.id, c.step_order, c.approver_role::public.user_role, false
FROM public.request_types rt
JOIN (VALUES
  ('gate_pass', 1, 'faculty'),
  ('gate_pass', 2, 'warden'),
  ('leave', 1, 'faculty'),
  ('no_dues', 1, 'faculty'),
  ('no_dues', 2, 'admin'),
  ('general_letter', 1, 'admin')
) AS c(slug, step_order, approver_role) ON c.slug = rt.slug
ON CONFLICT (request_type_id, step_order) DO NOTHING;

-- 7. Indexes
CREATE INDEX IF NOT EXISTS idx_request_chains_type ON public.request_chains(request_type_id);
CREATE INDEX IF NOT EXISTS idx_requests_requester ON public.requests(requester_id);
CREATE INDEX IF NOT EXISTS idx_requests_status ON public.requests(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_request_steps_request ON public.request_steps(request_id);
CREATE INDEX IF NOT EXISTS idx_request_steps_role_status ON public.request_steps(approver_role, status);
CREATE INDEX IF NOT EXISTS idx_gate_logs_student ON public.gate_logs(student_id, logged_at DESC);
CREATE INDEX IF NOT EXISTS idx_gate_logs_request ON public.gate_logs(request_id);

-- 8. updated_at triggers
DROP TRIGGER IF EXISTS trg_request_types_updated_at ON public.request_types;
CREATE TRIGGER trg_request_types_updated_at BEFORE UPDATE ON public.request_types
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_requests_updated_at ON public.requests;
CREATE TRIGGER trg_requests_updated_at BEFORE UPDATE ON public.requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 9. Overstay detection job (pg_cron): exited without return past approved window
CREATE OR REPLACE FUNCTION public.notify_gate_pass_overstays()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rec RECORD;
  v_warden RECORD;
  v_alerts integer := 0;
BEGIN
  FOR v_rec IN
    SELECT r.id, r.request_code, r.requester_id, r.ends_at, p.full_name, p.hostel_block
    FROM public.requests r
    JOIN public.profiles p ON p.id = r.requester_id
    WHERE r.status = 'approved'
      AND r.gate_pass_token IS NOT NULL
      AND r.ends_at < now()
      AND EXISTS (
        SELECT 1 FROM public.gate_logs gl
        WHERE gl.request_id = r.id AND gl.direction = 'exit'
      )
      AND NOT EXISTS (
        SELECT 1 FROM public.gate_logs gl
        WHERE gl.request_id = r.id AND gl.direction = 'entry'
      )
  LOOP
    FOR v_warden IN
      SELECT id FROM public.profiles
      WHERE is_active = true
        AND (
          role = 'admin'
          OR (role = 'warden' AND (hostel_block IS NULL OR hostel_block = v_rec.hostel_block))
        )
    LOOP
      IF NOT EXISTS (
        SELECT 1 FROM public.notifications n
        WHERE n.user_id = v_warden.id
          AND n.type = 'gate_overstay'
          AND n.title LIKE '%' || v_rec.request_code || '%'
      ) THEN
        INSERT INTO public.notifications (user_id, type, title, message, link)
        VALUES (
          v_warden.id,
          'gate_overstay',
          'Gate Pass Overstay — ' || v_rec.request_code,
          format('%s has not returned past the approved gate pass window (%s).', v_rec.full_name, v_rec.ends_at),
          '/gate-pass'
        );
        v_alerts := v_alerts + 1;
      END IF;
    END LOOP;
  END LOOP;
  RETURN v_alerts;
END;
$$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.schedule(
      'campusflow-gate-overstay-check',
      '*/15 * * * *',
      $cron$SELECT public.notify_gate_pass_overstays();$cron$
    );
  END IF;
EXCEPTION WHEN OTHERS THEN
  NULL;
END $$;

-- 10. RLS Policies
ALTER TABLE public.request_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.request_chains ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.request_steps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gate_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS request_types_select_auth ON public.request_types;
CREATE POLICY request_types_select_auth ON public.request_types FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS request_chains_select_auth ON public.request_chains;
CREATE POLICY request_chains_select_auth ON public.request_chains FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS requests_select_scoped ON public.requests;
CREATE POLICY requests_select_scoped ON public.requests
  FOR SELECT TO authenticated
  USING (
    requester_id = auth.uid()
    OR public.current_user_role() IN ('admin', 'faculty', 'warden', 'security')
  );

DROP POLICY IF EXISTS request_steps_select_scoped ON public.request_steps;
CREATE POLICY request_steps_select_scoped ON public.request_steps
  FOR SELECT TO authenticated
  USING (
    public.current_user_role() IN ('admin', 'faculty', 'warden')
    OR EXISTS (
      SELECT 1 FROM public.requests r WHERE r.id = request_steps.request_id AND r.requester_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS gate_logs_select_scoped ON public.gate_logs;
CREATE POLICY gate_logs_select_scoped ON public.gate_logs
  FOR SELECT TO authenticated
  USING (
    student_id = auth.uid()
    OR public.current_user_role() IN ('admin', 'warden', 'security')
  );
