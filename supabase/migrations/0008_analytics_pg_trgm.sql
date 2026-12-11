-- ============================================================================
-- 0008_analytics_pg_trgm.sql
-- Enables pg_trgm for duplicate detection, adds analytics composite indexes,
-- and provides SQL views & RPCs for recurring problems and similarity search
-- ============================================================================

-- 1. Trigram extension & GIN indexes for fast similarity / duplicate search
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX IF NOT EXISTS idx_complaints_title_trgm
  ON public.complaints USING gin (title gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_complaints_description_trgm
  ON public.complaints USING gin (description gin_trgm_ops);

-- 2. Composite analytics indexes (checked via EXPLAIN on heavy analytics queries)
CREATE INDEX IF NOT EXISTS idx_complaints_location_category_created
  ON public.complaints(location_id, category, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_complaints_dept_status_created
  ON public.complaints(department_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_complaints_resolved_at
  ON public.complaints(resolved_at DESC)
  WHERE resolved_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_feedback_created_at
  ON public.feedback(created_at DESC);

-- 3. SQL View: Recurring / Chronic Problems (3+ complaints in 30 days at same location + category)
CREATE OR REPLACE VIEW public.v_recurring_problems
WITH (security_invoker = true)
AS
SELECT
  c.location_id,
  l.code AS location_code,
  l.name AS location_name,
  l.building,
  l.floor,
  l.room,
  c.category,
  c.department_id,
  COUNT(*)::integer AS complaint_count_30d,
  COUNT(*) FILTER (WHERE c.status NOT IN ('resolved', 'verified', 'closed', 'rejected'))::integer AS open_count,
  MAX(c.created_at) AS latest_reported_at
FROM public.complaints c
JOIN public.locations l ON l.id = c.location_id
WHERE c.created_at >= (now() - interval '30 days')
  AND c.status <> 'rejected'
GROUP BY c.location_id, l.code, l.name, l.building, l.floor, l.room, c.category, c.department_id
HAVING COUNT(*) >= 3
ORDER BY complaint_count_30d DESC, latest_reported_at DESC;

-- 4. RPC: Find similar open complaints at the same location using pg_trgm similarity
CREATE OR REPLACE FUNCTION public.find_similar_open_complaints(
  p_location_id uuid,
  p_query text,
  p_limit integer DEFAULT 5
)
RETURNS TABLE (
  id uuid,
  ticket_id text,
  title text,
  category public.complaint_category,
  status public.complaint_status,
  created_at timestamptz,
  similarity_score real
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    c.id,
    c.ticket_id,
    c.title,
    c.category,
    c.status,
    c.created_at,
    GREATEST(
      similarity(lower(c.title), lower(p_query)),
      similarity(lower(left(c.description, 300)), lower(p_query))
    ) AS similarity_score
  FROM public.complaints c
  WHERE c.location_id = p_location_id
    AND c.status NOT IN ('closed', 'rejected')
    AND c.created_at >= (now() - interval '30 days')
    AND (
      similarity(lower(c.title), lower(p_query)) >= 0.15
      OR similarity(lower(left(c.description, 300)), lower(p_query)) >= 0.12
    )
  ORDER BY similarity_score DESC, c.created_at DESC
  LIMIT GREATEST(1, LEAST(p_limit, 10));
$$;

REVOKE ALL ON FUNCTION public.find_similar_open_complaints(uuid, text, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.find_similar_open_complaints(uuid, text, integer) TO authenticated;
