-- =============================================================================
-- Campus Lost & Found Portal — Supabase Storage Buckets & Access Policies
-- =============================================================================

-- 1. Public-read bucket for item listing photos (max 5 MB, images only)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'item-photos',
  'item-photos',
  TRUE,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE
SET public = TRUE,
    file_size_limit = 5242880,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp'];

-- 2. Private bucket for confidential claim proof attachments (max 4 MB)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'claim-proofs',
  'claim-proofs',
  FALSE,
  4194304,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
ON CONFLICT (id) DO UPDATE
SET public = FALSE,
    file_size_limit = 4194304,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

-- Storage policies for item-photos
DROP POLICY IF EXISTS item_photos_public_read ON storage.objects;
CREATE POLICY item_photos_public_read ON storage.objects
  FOR SELECT
  USING (bucket_id = 'item-photos');

DROP POLICY IF EXISTS item_photos_authenticated_upload ON storage.objects;
CREATE POLICY item_photos_authenticated_upload ON storage.objects
  FOR INSERT
  WITH CHECK (
    bucket_id = 'item-photos'
    AND auth.role() = 'authenticated'
  );

DROP POLICY IF EXISTS item_photos_owner_or_staff_delete ON storage.objects;
CREATE POLICY item_photos_owner_or_staff_delete ON storage.objects
  FOR DELETE
  USING (
    bucket_id = 'item-photos'
    AND (auth.uid() = owner OR public.is_staff_or_admin())
  );

-- Storage policies for private claim-proofs
DROP POLICY IF EXISTS claim_proofs_restricted_read ON storage.objects;
CREATE POLICY claim_proofs_restricted_read ON storage.objects
  FOR SELECT
  USING (
    bucket_id = 'claim-proofs'
    AND (auth.uid() = owner OR public.is_staff_or_admin())
  );

DROP POLICY IF EXISTS claim_proofs_authenticated_upload ON storage.objects;
CREATE POLICY claim_proofs_authenticated_upload ON storage.objects
  FOR INSERT
  WITH CHECK (
    bucket_id = 'claim-proofs'
    AND auth.role() = 'authenticated'
  );
