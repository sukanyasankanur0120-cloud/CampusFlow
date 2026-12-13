-- ============================================================================
-- Migration 0020: Module K — Study Resources Hub (Faculty Approval + AI Tags)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.study_resources (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  uploader_id     uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  department_id   uuid REFERENCES public.departments(id) ON DELETE SET NULL,
  title           text NOT NULL,
  subject         text NOT NULL,
  semester        text NOT NULL DEFAULT 'Sem 4',
  resource_type   text NOT NULL CHECK (resource_type IN ('notes', 'pyq', 'lab_manual', 'slides')),
  description     text NOT NULL DEFAULT '',
  file_url        text NOT NULL,
  mime_type       text NOT NULL DEFAULT 'application/pdf',
  file_size_bytes integer NOT NULL DEFAULT 0 CHECK (file_size_bytes >= 0 AND file_size_bytes <= 15728640),
  ai_summary      text,
  ai_tags         text[] NOT NULL DEFAULT '{}',
  ai_generated    boolean NOT NULL DEFAULT false,
  approval_status text NOT NULL DEFAULT 'pending' CHECK (approval_status IN ('pending', 'approved', 'rejected')),
  approved_by     uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  download_count  integer NOT NULL DEFAULT 0,
  is_seed         boolean NOT NULL DEFAULT false,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.study_resource_bookmarks (
  resource_id uuid NOT NULL REFERENCES public.study_resources(id) ON DELETE CASCADE,
  user_id     uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (resource_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.study_resource_ratings (
  resource_id uuid NOT NULL REFERENCES public.study_resources(id) ON DELETE CASCADE,
  user_id     uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  rating      smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (resource_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_study_resources_status_subj ON public.study_resources(approval_status, subject, semester);
CREATE INDEX IF NOT EXISTS idx_study_resources_uploader ON public.study_resources(uploader_id);

DROP TRIGGER IF EXISTS trg_study_resources_updated_at ON public.study_resources;
CREATE TRIGGER trg_study_resources_updated_at BEFORE UPDATE ON public.study_resources
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.study_resources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_resource_bookmarks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_resource_ratings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS study_resources_select_scoped ON public.study_resources;
CREATE POLICY study_resources_select_scoped ON public.study_resources
  FOR SELECT TO authenticated
  USING (
    approval_status = 'approved'
    OR uploader_id = auth.uid()
    OR public.current_user_role() IN ('faculty', 'admin')
  );

DROP POLICY IF EXISTS study_resource_bookmarks_self ON public.study_resource_bookmarks;
CREATE POLICY study_resource_bookmarks_self ON public.study_resource_bookmarks
  FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS study_resource_ratings_select ON public.study_resource_ratings;
CREATE POLICY study_resource_ratings_select ON public.study_resource_ratings
  FOR SELECT TO authenticated USING (true);
