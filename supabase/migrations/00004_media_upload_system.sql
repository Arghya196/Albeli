-- Albeli media upload system. Run after 00001_initial_schema.sql and 00002_rls_policies.sql.
-- Files go directly from the browser to a signed Supabase Storage upload URL;
-- this migration stores validation metadata and responsive variant locations.

CREATE TABLE IF NOT EXISTS media_assets (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  url TEXT NOT NULL,
  filename TEXT NOT NULL,
  alt TEXT,
  tags TEXT[] NOT NULL DEFAULT '{}',
  size_bytes INTEGER NOT NULL DEFAULT 0,
  mime_type TEXT NOT NULL DEFAULT 'image/jpeg',
  focal_x REAL,
  focal_y REAL,
  usage_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE media_assets ADD COLUMN IF NOT EXISTS storage_path TEXT;
ALTER TABLE media_assets ADD COLUMN IF NOT EXISTS sha256 TEXT;
ALTER TABLE media_assets ADD COLUMN IF NOT EXISTS width INTEGER;
ALTER TABLE media_assets ADD COLUMN IF NOT EXISTS height INTEGER;
ALTER TABLE media_assets ADD COLUMN IF NOT EXISTS blur_data_url TEXT;
ALTER TABLE media_assets ADD COLUMN IF NOT EXISTS variants JSONB NOT NULL DEFAULT '{}'::jsonb;

CREATE UNIQUE INDEX IF NOT EXISTS media_assets_sha256_idx ON media_assets(sha256) WHERE sha256 IS NOT NULL;
CREATE INDEX IF NOT EXISTS media_assets_filename_idx ON media_assets USING gin (to_tsvector('simple', filename));

INSERT INTO storage.buckets (id, name, public)
VALUES ('media', 'media', true)
ON CONFLICT (id) DO UPDATE SET public = true;

INSERT INTO storage.buckets (id, name, public)
VALUES ('customer-uploads', 'customer-uploads', false)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Public can read Albeli media" ON storage.objects;
CREATE POLICY "Public can read Albeli media"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'media');

DROP POLICY IF EXISTS "Staff can manage Albeli media" ON storage.objects;
CREATE POLICY "Staff can manage Albeli media"
  ON storage.objects FOR ALL
  USING (bucket_id = 'media' AND is_staff_or_above())
  WITH CHECK (bucket_id = 'media' AND is_staff_or_above());

DROP POLICY IF EXISTS "Staff can manage customer uploads" ON storage.objects;
CREATE POLICY "Staff can manage customer uploads"
  ON storage.objects FOR ALL
  USING (bucket_id = 'customer-uploads' AND is_staff_or_above())
  WITH CHECK (bucket_id = 'customer-uploads' AND is_staff_or_above());
