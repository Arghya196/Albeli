import Link from "next/link";
import { ArrowRight, Clock } from "lucide-react";
import { supabaseAdmin } from "@/lib/supabase/db";
import { FALLBACK_BLOG_POSTS, type BlogPostItem } from "@/lib/journal-data";

export const instant = false;

interface DbPostSummary {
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

async function getPublishedArticles(): Promise<BlogPostItem[]> {
  try {
    const { data, error } = await supabaseAdmin
      .from("blog_posts")
      .select("*")
      .eq("is_published", true)
      .is("deleted_at", null)
      .order("published_at", { ascending: false });

    if (!error && data && data.length > 0) {
      return (data as unknown as DbPostSummary[]).map((r) => ({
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
      }));
    }
  } catch {}

  return FALLBACK_BLOG_POSTS;
}

export default async function JournalPage() {
  const articles = await getPublishedArticles();

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-16">
      <div className="text-center max-w-xl mx-auto mb-14">
        <span className="font-hindi text-sm text-[#6B1F2E] block mb-1">
          अलबेली पत्रिका
        </span>
        <h1 className="font-display text-4xl sm:text-5xl text-[#1E1A1A] font-normal tracking-tight mb-3">
          The Albeli Journal
        </h1>
        <p className="font-sans text-xs sm:text-sm text-[#1E1A1A]/60">
          Notes on Indian jewellery styling, Delhi artisan heritage, and modern festive dressing.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
        {articles.map((art) => (
          <Link
            key={art.id}
            href={`/journal/${art.slug}`}
            className="bg-white rounded-sm border border-[#4A0612]/10 overflow-hidden flex flex-col hover:shadow-md transition-shadow group"
          >
            <div className="aspect-[16/10] overflow-hidden bg-[#FBF6EE]">
              <img
                src={art.coverImageUrl}
                alt={art.title}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
              />
            </div>

            <div className="p-6 flex-1 flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-3 text-[11px] font-sans text-[#1E1A1A]/50 uppercase tracking-wider mb-2">
                  <span className="text-[#6B1F2E] font-semibold">{art.category}</span>
                  <span>•</span>
                  <span className="flex items-center gap-1">
                    <Clock className="w-3 h-3 text-[#6B1F2E]" />
                    <span>{art.readingTimeMinutes} min</span>
                  </span>
                </div>

                <h2 className="font-display text-xl text-[#1E1A1A] group-hover:text-[#6B1F2E] transition-colors leading-snug mb-3">
                  {art.title}
                </h2>

                <p className="text-xs text-[#1E1A1A]/70 font-sans leading-relaxed line-clamp-3">
                  {art.excerpt}
                </p>
              </div>

              <div className="pt-4 mt-4 border-t border-[#4A0612]/5 flex items-center justify-between">
                <span className="text-[11px] text-[#1E1A1A]/50 font-sans">
                  By {art.author}
                </span>
                <span className="text-xs font-semibold uppercase tracking-wider text-[#6B1F2E] group-hover:underline flex items-center gap-1">
                  <span>Read Article</span>
                  <ArrowRight className="w-3 h-3" />
                </span>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
