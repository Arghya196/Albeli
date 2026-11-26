-- ═══════════════════════════════════════════════
-- ALBELI — Media Upload System Setup
-- Run this in the Supabase SQL Editor (idempotent)
-- ═══════════════════════════════════════════════

-- 1. Create media_assets table
CREATE TABLE IF NOT EXISTS media_assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  url TEXT NOT NULL,
  filename TEXT NOT NULL,
  alt TEXT,
  tags TEXT[] NOT NULL DEFAULT '{}',
  size_bytes INTEGER NOT NULL DEFAULT 0,
  mime_type TEXT NOT NULL DEFAULT 'image/jpeg',
  focal_x REAL,
  focal_y REAL,
  usage_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  storage_path TEXT,
  sha256 TEXT,
  width INTEGER,
  height INTEGER,
  blur_data_url TEXT,
  variants JSONB NOT NULL DEFAULT '{}'::jsonb
);

-- 2. Unique index on hash for deduplication
CREATE UNIQUE INDEX IF NOT EXISTS media_assets_sha256_idx ON media_assets(sha256) WHERE sha256 IS NOT NULL;

-- 3. Index for ordering
CREATE INDEX IF NOT EXISTS media_assets_created_idx ON media_assets(created_at DESC);

-- 4. Enable RLS
ALTER TABLE media_assets ENABLE ROW LEVEL SECURITY;

-- 5. RLS Policies (drop-and-recreate for idempotency)
DROP POLICY IF EXISTS "Service role full access" ON media_assets;
CREATE POLICY "Service role full access" ON media_assets
  FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Public read" ON media_assets;
CREATE POLICY "Public read" ON media_assets
  FOR SELECT USING (true);

-- 6. Updated_at trigger
CREATE OR REPLACE FUNCTION update_media_updated_at()
RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_media_updated_at ON media_assets;
CREATE TRIGGER trg_media_updated_at
  BEFORE UPDATE ON media_assets
  FOR EACH ROW EXECUTE FUNCTION update_media_updated_at();

-- 7. Ensure the "site-images" bucket exists (public, 20 MB limit)
INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('site-images', 'site-images', true, 20971520)
ON CONFLICT (id) DO UPDATE SET public = true, file_size_limit = 20971520;

-- 8. Storage policy: allow all operations from service role
-- (Service role key bypasses RLS by default, but explicit policy for anon read)
DROP POLICY IF EXISTS "Public read site-images" ON storage.objects;
CREATE POLICY "Public read site-images" ON storage.objects
  FOR SELECT USING (bucket_id = 'site-images');

DROP POLICY IF EXISTS "Service insert site-images" ON storage.objects;
CREATE POLICY "Service insert site-images" ON storage.objects
  FOR INSERT WITH CHECK (bucket_id = 'site-images');

DROP POLICY IF EXISTS "Service update site-images" ON storage.objects;
CREATE POLICY "Service update site-images" ON storage.objects
  FOR UPDATE USING (bucket_id = 'site-images');

DROP POLICY IF EXISTS "Service delete site-images" ON storage.objects;
CREATE POLICY "Service delete site-images" ON storage.objects
  FOR DELETE USING (bucket_id = 'site-images');
