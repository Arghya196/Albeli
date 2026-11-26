import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { supabaseAdmin } from "@/lib/supabase/db";
import type { BlogPostItem } from "@/lib/journal-types";

export type { BlogPostItem } from "@/lib/journal-types";

const FALLBACK_BLOG_POSTS: BlogPostItem[] = [
  {
    id: "post-1",
    title: "How to Style Heritage Polki Chokers with Contemporary Western Wear",
    slug: "how-to-style-heritage-chokers-with-contemporary-western-wear",
    excerpt:
      "Why pair a heavy choker only with a lehenga? Here is how Delhi stylists are wearing polki necklaces with oversized white poplin shirts and tailored blazers.",
    content:
      "Indian jewellery is often relegated to velvet lockets and bridal trousseaus, waiting for a wedding invitation to see daylight. At Albeli, we believe heirloom brass polki and meenakari are sculptural art pieces meant to be lived in.\n\n### 1. The Poplin Shirt Canvas\nPair an unbuttoned crisp white poplin shirt with our handcrafted Kundan choker. Let the jewel rest directly on the collarbone against bare skin. Roll the sleeves to 3/4 length and balance with understated studs.\n\n### 2. Tailored Blazers & Raw Silk Tops\nA sharp charcoal or ivory structured blazer creates an architectural juxtaposition against the organic floral meenakari on the reverse of our necklaces.\n\n### 3. Everyday Royal Minimalism\nYou do not need twenty pieces to make an impression. One exceptional choker against a monochrome linen silhouette tells a story of intentional heritage.",
    coverImageUrl: "/images/hero-1.jpg",
    author: "Albeli Editorial",
    category: "Styling Guide",
    readingTimeMinutes: 5,
    isPublished: true,
    publishedAt: "2024-10-15T00:00:00Z",
    deletedAt: null,
    createdAt: "2024-10-15T00:00:00Z",
    updatedAt: "2024-10-15T00:00:00Z",
  },
  {
    id: "post-2",
    title: "The Lost Art of Old Delhi Meenakari Enamelling",
    slug: "the-lost-art-of-old-delhi-meenakari-enamelling",
    excerpt:
      "A peek inside the alleys of Dariba Kalan and how our generational artisans fire vibrant minerals to create lotus petals on brass.",
    content:
      "Behind the brass arches of Chandni Chowk lies Dariba Kalan, the historic jewellers market dating back to 1650. Here, master meenakars practice an art form unchanged for four centuries.\n\n### Firing the Pigments\nMeenakari begins with powdered minerals—cobalt for lapis blues, copper oxide for peacock greens, and ruby glass for crimson. Using delicate steel styluses, our artisans engrave delicate channels into brass, fill them with wet enamel powder, and heat the piece in small kilns until the glass fuses seamlessly.\n\n### Wearable Architecture\nEvery Albeli piece is detailed on both sides. Even the parts hidden against your skin carry secret painted peacocks and Mughal paisleys.",
    coverImageUrl: "/images/product-4-a.jpg",
    author: "Karigar Stories",
    category: "Artisan Craft",
    readingTimeMinutes: 4,
    isPublished: true,
    publishedAt: "2024-09-20T00:00:00Z",
    deletedAt: null,
    createdAt: "2024-09-20T00:00:00Z",
    updatedAt: "2024-09-20T00:00:00Z",
  },
  {
    id: "post-3",
    title: "The Festive Jewellery Checklist: 4 Pieces Every Wardrobe Needs",
    slug: "the-festive-jewellery-checklist-what-to-invest-in",
    excerpt:
      "From versatile chandbalis to an architectural hasli collar, here are the four foundation pieces that carry you through every Diwali and wedding party.",
    content:
      "Building an Indian jewellery capsule does not require overflowing drawers. It requires four versatile masterpieces that adapt across celebrations.\n\n1. **The Royal Chandbali**: Crescent-shaped moon drops with pearl seed clusters that frame any jawline.\n2. **The Hasli Collar**: A torque collar necklace that anchors silk sarees or modern sweetheart necklines.\n3. **Solar Cocktail Ring**: An adjustable ring with polki glass stones that catches the candlelight.\n4. **Peacock Kada**: Intricate repoussé brass bangles that make a statement alone.",
    coverImageUrl: "/images/product-5-a.jpg",
    author: "Albeli Edit",
    category: "Curations",
    readingTimeMinutes: 3,
    isPublished: true,
    publishedAt: "2024-08-10T00:00:00Z",
    deletedAt: null,
    createdAt: "2024-08-10T00:00:00Z",
    updatedAt: "2024-08-10T00:00:00Z",
  },
];

interface DbBlogPostRow {
  id: string;
  title: string;
  slug: string;
  excerpt: string | null;
  content: string | null;
  cover_image_url: string | null;
  author: string | null;
  category: string | null;
  reading_time_minutes: number | null;
  is_published: boolean;
  published_at: string | null;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

function mapRowToPost(r: DbBlogPostRow): BlogPostItem {
  return {
    id: r.id,
    title: r.title,
    slug: r.slug,
    excerpt: r.excerpt || "",
    content: r.content || "",
    coverImageUrl: r.cover_image_url || "/images/hero-1.jpg",
    author: r.author || "Albeli Editorial",
    category: r.category || "Editorial",
    readingTimeMinutes: Number(r.reading_time_minutes) || 4,
    isPublished: Boolean(r.is_published),
    publishedAt: r.published_at,
    deletedAt: r.deleted_at,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

// GET /api/journal?slug=...&all=true&trash=true
export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const slug = searchParams.get("slug");
    const isAll = searchParams.get("all") === "true"; // for admin view including drafts
    const isTrash = searchParams.get("trash") === "true";

    let query = supabaseAdmin.from("blog_posts").select("*");

    if (slug) {
      query = query.eq("slug", slug);
      if (!isAll) {
        query = query.eq("is_published", true).is("deleted_at", null);
      }
      const { data, error } = await query.single();
      if (error || !data) {
        const fallback = FALLBACK_BLOG_POSTS.find((p) => p.slug === slug);
        if (fallback) {
          return NextResponse.json({ post: fallback, source: "fallback" });
        }
        return NextResponse.json({ error: "Post not found" }, { status: 404 });
      }
      return NextResponse.json({ post: mapRowToPost(data as unknown as DbBlogPostRow), source: "database" });
    }

    if (isTrash) {
      query = query.not("deleted_at", "is", null).order("deleted_at", { ascending: false });
    } else if (!isAll) {
      query = query.eq("is_published", true).is("deleted_at", null).order("published_at", { ascending: false });
    } else {
      query = query.is("deleted_at", null).order("created_at", { ascending: false });
    }

    const { data, error } = await query;

    if (error || !data || (data.length === 0 && !isTrash && !isAll)) {
      return NextResponse.json({
        posts: isTrash ? [] : FALLBACK_BLOG_POSTS,
        source: isTrash ? "database" : "fallback",
      });
    }

    return NextResponse.json({
      posts: (data as unknown as DbBlogPostRow[]).map(mapRowToPost),
      source: "database",
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal error";
    console.error("GET /api/journal error:", message);
    return NextResponse.json({
      posts: FALLBACK_BLOG_POSTS,
      source: "fallback",
    });
  }
}

// POST /api/journal (Create or update)
export async function POST(req: Request) {
  try {
    const body = await req.json();
    if (!body || !body.title || !body.slug) {
      return NextResponse.json({ error: "Title and slug are required" }, { status: 400 });
    }

    const row = {
      id: body.id || `post-${Date.now()}`,
      title: body.title,
      slug: body.slug,
      excerpt: body.excerpt || "",
      content: body.content || "",
      cover_image_url: body.coverImageUrl || "/images/hero-1.jpg",
      author: body.author || "Albeli Editorial",
      category: body.category || "Editorial",
      reading_time_minutes: Number(body.readingTimeMinutes) || 4,
      is_published: body.isPublished !== undefined ? Boolean(body.isPublished) : true,
      published_at: body.publishedAt || new Date().toISOString(),
      deleted_at: null,
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await supabaseAdmin
      .from("blog_posts")
      .upsert(row)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    try {
      revalidatePath("/journal");
      revalidatePath(`/journal/${body.slug}`);
      revalidatePath("/");
    } catch (e) {
      console.warn("Journal revalidation warning:", e);
    }

    return NextResponse.json({
      success: true,
      post: mapRowToPost(data as unknown as DbBlogPostRow),
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// PATCH /api/journal (Restore)
export async function PATCH(req: Request) {
  try {
    const body = await req.json();
    const { id, action } = body;

    if (!id) {
      return NextResponse.json({ error: "Post ID required" }, { status: 400 });
    }

    if (action === "restore") {
      const { data, error } = await supabaseAdmin
        .from("blog_posts")
        .update({ deleted_at: null, updated_at: new Date().toISOString() })
        .eq("id", id)
        .select()
        .single();

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }

      try {
        revalidatePath("/journal");
        if (data?.slug) revalidatePath(`/journal/${data.slug}`);
      } catch (e) {
        console.warn(e);
      }

      return NextResponse.json({ success: true, restored: true, post: data });
    }

    return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// DELETE /api/journal?id=post-123&permanent=true
export async function DELETE(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    const isPermanent = searchParams.get("permanent") === "true";

    if (!id) {
      return NextResponse.json({ error: "Post ID required" }, { status: 400 });
    }

    if (isPermanent) {
      const { error } = await supabaseAdmin.from("blog_posts").delete().eq("id", id);
      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      try {
        revalidatePath("/journal");
      } catch (e) {
        console.warn(e);
      }
      return NextResponse.json({ success: true, deletedId: id, permanent: true });
    }

    const { error } = await supabaseAdmin
      .from("blog_posts")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    try {
      revalidatePath("/journal");
    } catch (e) {
      console.warn(e);
    }

    return NextResponse.json({ success: true, deletedId: id, softDeleted: true });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
