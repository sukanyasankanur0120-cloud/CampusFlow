-- ============================================================================
-- 0006_storage_buckets_and_policies.sql
-- Storage buckets (complaint-evidence, resolution-proof, avatars) + RLS
-- ============================================================================

-- Safe UUID parser helper so storage path checks never throw cast exceptions
CREATE OR REPLACE FUNCTION public.try_parse_uuid(p_text text)
RETURNS uuid
LANGUAGE plpgsql
IMMUTABLE
AS $$
BEGIN
  RETURN p_text::uuid;
EXCEPTION WHEN invalid_text_representation THEN
  RETURN NULL;
END;
$$;

-- Create or update buckets with strict size and MIME limits
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  (
    'complaint-evidence',
    'complaint-evidence',
    false,
    5242880,
    ARRAY['image/jpeg', 'image/png', 'image/webp']
  ),
  (
    'resolution-proof',
    'resolution-proof',
    false,
    5242880,
    ARRAY['image/jpeg', 'image/png', 'image/webp']
  ),
  (
    'avatars',
    'avatars',
    true,
    2097152,
    ARRAY['image/jpeg', 'image/png', 'image/webp']
  )
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- ============================================================================
-- Bucket 1: complaint-evidence (path: <complaint_id>/<uploader_id>/<filename>)
-- ============================================================================
DROP POLICY IF EXISTS "storage_complaint_evidence_select" ON storage.objects;
CREATE POLICY "storage_complaint_evidence_select"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'complaint-evidence'
    AND (
      public.is_admin()
      OR public.can_access_complaint(public.try_parse_uuid((storage.foldername(name))[1]))
    )
  );

DROP POLICY IF EXISTS "storage_complaint_evidence_insert" ON storage.objects;
CREATE POLICY "storage_complaint_evidence_insert"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'complaint-evidence'
    AND (
      public.is_admin()
      OR (
        (storage.foldername(name))[2] = auth.uid()::text
        AND EXISTS (
          SELECT 1
          FROM public.complaints c
          WHERE c.id = public.try_parse_uuid((storage.foldername(name))[1])
            AND c.reporter_id = auth.uid()
        )
      )
    )
  );

DROP POLICY IF EXISTS "storage_complaint_evidence_delete" ON storage.objects;
CREATE POLICY "storage_complaint_evidence_delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'complaint-evidence'
    AND (
      public.is_admin()
      OR (storage.foldername(name))[2] = auth.uid()::text
    )
  );

-- ============================================================================
-- Bucket 2: resolution-proof (path: <complaint_id>/<staff_id>/<filename>)
-- ============================================================================
DROP POLICY IF EXISTS "storage_resolution_proof_select" ON storage.objects;
CREATE POLICY "storage_resolution_proof_select"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'resolution-proof'
    AND (
      public.is_admin()
      OR public.can_access_complaint(public.try_parse_uuid((storage.foldername(name))[1]))
    )
  );

DROP POLICY IF EXISTS "storage_resolution_proof_insert" ON storage.objects;
CREATE POLICY "storage_resolution_proof_insert"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'resolution-proof'
    AND (
      public.is_admin()
      OR (
        public.is_staff()
        AND (storage.foldername(name))[2] = auth.uid()::text
        AND public.is_staff_assigned_to_complaint(public.try_parse_uuid((storage.foldername(name))[1]))
      )
    )
  );

DROP POLICY IF EXISTS "storage_resolution_proof_delete" ON storage.objects;
CREATE POLICY "storage_resolution_proof_delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'resolution-proof'
    AND (
      public.is_admin()
      OR (
        public.is_staff()
        AND (storage.foldername(name))[2] = auth.uid()::text
      )
    )
  );

-- ============================================================================
-- Bucket 3: avatars (path: <user_id>/<filename>)
-- ============================================================================
DROP POLICY IF EXISTS "storage_avatars_public_select" ON storage.objects;
CREATE POLICY "storage_avatars_public_select"
  ON storage.objects FOR SELECT
  TO public
  USING (bucket_id = 'avatars');

DROP POLICY IF EXISTS "storage_avatars_owner_insert" ON storage.objects;
CREATE POLICY "storage_avatars_owner_insert"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'avatars'
    AND (
      public.is_admin()
      OR (storage.foldername(name))[1] = auth.uid()::text
    )
  );

DROP POLICY IF EXISTS "storage_avatars_owner_update" ON storage.objects;
CREATE POLICY "storage_avatars_owner_update"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (
      public.is_admin()
      OR (storage.foldername(name))[1] = auth.uid()::text
    )
  )
  WITH CHECK (
    bucket_id = 'avatars'
    AND (
      public.is_admin()
      OR (storage.foldername(name))[1] = auth.uid()::text
    )
  );

DROP POLICY IF EXISTS "storage_avatars_owner_delete" ON storage.objects;
CREATE POLICY "storage_avatars_owner_delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (
      public.is_admin()
      OR (storage.foldername(name))[1] = auth.uid()::text
    )
  );
