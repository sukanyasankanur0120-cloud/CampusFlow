-- ============================================================================
-- Migration 0022: Part 3 — CampusFlow Assistant Knowledge Base (Postgres FTS)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.kb_documents (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title       text NOT NULL,
  category    text NOT NULL DEFAULT 'circular' CHECK (category IN ('circular', 'rules', 'faq', 'notice', 'academic')),
  uploaded_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  is_active   boolean NOT NULL DEFAULT true,
  is_seed     boolean NOT NULL DEFAULT false,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.kb_chunks (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL REFERENCES public.kb_documents(id) ON DELETE CASCADE,
  chunk_index integer NOT NULL DEFAULT 0,
  content     text NOT NULL,
  fts         tsvector GENERATED ALWAYS AS (to_tsvector('english', content)) STORED,
  is_seed     boolean NOT NULL DEFAULT false,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_kb_chunks_doc ON public.kb_chunks(document_id);
CREATE INDEX IF NOT EXISTS idx_kb_chunks_fts ON public.kb_chunks USING gin (fts);
CREATE INDEX IF NOT EXISTS idx_kb_chunks_trgm ON public.kb_chunks USING gin (content gin_trgm_ops);

DROP TRIGGER IF EXISTS trg_kb_documents_updated_at ON public.kb_documents;
CREATE TRIGGER trg_kb_documents_updated_at BEFORE UPDATE ON public.kb_documents
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.kb_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kb_chunks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS kb_documents_select_auth ON public.kb_documents;
CREATE POLICY kb_documents_select_auth ON public.kb_documents
  FOR SELECT TO authenticated USING (is_active = true OR public.is_admin());

DROP POLICY IF EXISTS kb_documents_manage_admin ON public.kb_documents;
CREATE POLICY kb_documents_manage_admin ON public.kb_documents
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS kb_chunks_select_auth ON public.kb_chunks;
CREATE POLICY kb_chunks_select_auth ON public.kb_chunks FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS kb_chunks_manage_admin ON public.kb_chunks;
CREATE POLICY kb_chunks_manage_admin ON public.kb_chunks
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
