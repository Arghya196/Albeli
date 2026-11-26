-- ═════════════════════════════════════════════════════════════
-- ALBELI — Migration 00003: Soft Deletes, Blog Posts & Hardening
-- ═════════════════════════════════════════════════════════════
-- Non-destructive migration: Safe to run on existing production data.
-- Does NOT drop or reset any tables.
-- Run in: Supabase Dashboard -> SQL Editor

-- 1. Add deleted_at columns for soft-delete support
ALTER TABLE IF EXISTS products 
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ DEFAULT NULL;

ALTER TABLE IF EXISTS categories 
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ DEFAULT NULL;

ALTER TABLE IF EXISTS reviews 
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ DEFAULT NULL;

-- 2. Performance indexes for filtering active (non-deleted) items
CREATE INDEX IF NOT EXISTS idx_products_deleted_at ON products(deleted_at);
CREATE INDEX IF NOT EXISTS idx_categories_deleted_at ON categories(deleted_at);
CREATE INDEX IF NOT EXISTS idx_reviews_deleted_at ON reviews(deleted_at);

-- 3. Create or harden blog_posts table for Journal / Story CMS
CREATE TABLE IF NOT EXISTS blog_posts (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  title TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  excerpt TEXT,
  content TEXT NOT NULL DEFAULT '',
  cover_image_url TEXT,
  author TEXT NOT NULL DEFAULT 'Albeli Editorial',
  category TEXT NOT NULL DEFAULT 'Editorial',
  reading_time_minutes INTEGER NOT NULL DEFAULT 4,
  is_published BOOLEAN NOT NULL DEFAULT true,
  published_at TIMESTAMPTZ DEFAULT NOW(),
  deleted_at TIMESTAMPTZ DEFAULT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_blog_posts_slug ON blog_posts(slug);
CREATE INDEX IF NOT EXISTS idx_blog_posts_published ON blog_posts(is_published, deleted_at);

-- 4. Enable RLS on blog_posts if not already enabled
ALTER TABLE blog_posts ENABLE ROW LEVEL SECURITY;

-- 5. RLS Policies for blog_posts
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE tablename = 'blog_posts' AND policyname = 'Public read published blog_posts'
  ) THEN
    CREATE POLICY "Public read published blog_posts" 
      ON blog_posts FOR SELECT 
      USING (is_published = true AND deleted_at IS NULL);
  END IF;
END $$;

-- 6. Seed initial editorial articles if table is empty
INSERT INTO blog_posts (id, title, slug, excerpt, content, cover_image_url, author, category, reading_time_minutes, is_published, published_at)
VALUES 
(
  'post-1',
  'How to Style Heritage Polki Chokers with Contemporary Western Wear',
  'how-to-style-heritage-chokers-with-contemporary-western-wear',
  'Why pair a heavy choker only with a lehenga? Here is how Delhi stylists are wearing polki necklaces with oversized white poplin shirts and tailored blazers.',
  'Indian jewellery is often relegated to velvet lockets and bridal trousseaus, waiting for a wedding invitation to see daylight. At Albeli, we believe heirloom brass polki and meenakari are sculptural art pieces meant to be lived in.\n\n### 1. The Poplin Shirt Canvas\nPair an unbuttoned crisp white poplin shirt with our handcrafted Kundan choker. Let the jewel rest directly on the collarbone against bare skin. Roll the sleeves to 3/4 length and balance with understated studs.\n\n### 2. Tailored Blazers & Raw Silk Tops\nA sharp charcoal or ivory structured blazer creates an architectural juxtaposition against the organic floral meenakari on the reverse of our necklaces.\n\n### 3. Everyday Royal Minimalism\nYou do not need twenty pieces to make an impression. One exceptional choker against a monochrome linen silhouette tells a story of intentional heritage.',
  '/images/hero-1.jpg',
  'Albeli Editorial',
  'Styling Guide',
  5,
  true,
  NOW()
),
(
  'post-2',
  'The Lost Art of Old Delhi Meenakari Enamelling',
  'the-lost-art-of-old-delhi-meenakari-enamelling',
  'A peek inside the alleys of Dariba Kalan and how our generational artisans fire vibrant minerals to create lotus petals on brass.',
  'Behind the brass arches of Chandni Chowk lies Dariba Kalan, the historic jewellers market dating back to 1650. Here, master *meenakars* practice an art form unchanged for four centuries.\n\n### Firing the Pigments\nMeenakari begins with powdered minerals—cobalt for lapis blues, copper oxide for peacock greens, and ruby glass for crimson. Using delicate steel styluses, our artisans engrave delicate channels into brass, fill them with wet enamel powder, and heat the piece in small kilns until the glass fuses seamlessly.\n\n### Wearable Architecture\nEvery Albeli piece is detailed on both sides. Even the parts hidden against your skin carry secret painted peacocks and Mughal paisleys.',
  '/images/product-4-a.jpg',
  'Karigar Stories',
  'Artisan Craft',
  4,
  true,
  NOW()
),
(
  'post-3',
  'The Festive Jewellery Checklist: 4 Pieces Every Wardrobe Needs',
  'the-festive-jewellery-checklist-what-to-invest-in',
  'From versatile chandbalis to an architectural hasli collar, here are the four foundation pieces that carry you through every Diwali and wedding party.',
  'Building an Indian jewellery capsule does not require overflowing drawers. It requires four versatile masterpieces that adapt across celebrations.\n\n1. **The Royal Chandbali**: Crescent-shaped moon drops with pearl seed clusters that frame any jawline.\n2. **The Hasli Collar**: A torque collar necklace that anchors silk sarees or modern sweetheart necklines.\n3. **Solar Cocktail Ring**: An adjustable ring with polki glass stones that catches the candlelight.\n4. **Peacock Kada**: Intricate repoussé brass bangles that make a statement alone.',
  '/images/product-5-a.jpg',
  'Albeli Edit',
  'Curations',
  3,
  true,
  NOW()
)
ON CONFLICT (slug) DO NOTHING;
