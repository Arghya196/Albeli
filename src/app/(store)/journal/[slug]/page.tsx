import { notFound } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { ArrowLeft, Calendar, User, Clock, Share2, Tag, Sparkles, MessageCircle } from "lucide-react";
import { FALLBACK_BLOG_POSTS, type BlogPostItem } from "@/lib/journal-data";
import { supabaseAdmin } from "@/lib/supabase/db";
import { siteConfig } from "@/lib/utils";

export const instant = false;

export async function generateStaticParams() {
  return FALLBACK_BLOG_POSTS.map((post) => ({
    slug: post.slug,
  }));
}

async function getPostBySlug(slug: string): Promise<BlogPostItem | null> {
  "use cache";
  try {
    const { data, error } = await supabaseAdmin
      .from("blog_posts")
      .select("*")
      .eq("slug", slug)
      .eq("is_published", true)
      .is("deleted_at", null)
      .single();

    if (!error && data) {
      return {
        id: data.id,
        title: data.title,
        slug: data.slug,
        excerpt: data.excerpt || "",
        content: data.content || "",
        coverImageUrl: data.cover_image_url || "/images/hero-1.jpg",
        author: data.author || "Albeli Editorial",
        category: data.category || "Editorial",
        readingTimeMinutes: Number(data.reading_time_minutes) || 4,
        isPublished: Boolean(data.is_published),
        publishedAt: data.published_at,
        deletedAt: data.deleted_at,
        createdAt: data.created_at,
        updatedAt: data.updated_at,
      };
    }
  } catch {}

  const fallback = FALLBACK_BLOG_POSTS.find((p) => p.slug === slug);
  return fallback || null;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPostBySlug(slug);

  if (!post) {
    return {
      title: "Story Not Found",
    };
  }

  const ogImageUrl = post.coverImageUrl.startsWith("http")
    ? post.coverImageUrl
    : `https://albeli.shop${post.coverImageUrl}`;

  return {
    title: `${post.title} — The Albeli Journal`,
    description: post.excerpt,
    openGraph: {
      title: post.title,
      description: post.excerpt,
      type: "article",
      publishedTime: post.publishedAt || post.createdAt,
      authors: [post.author],
      url: `https://albeli.shop/journal/${post.slug}`,
      siteName: "Albeli",
      images: [
        {
          url: ogImageUrl,
          width: 1200,
          height: 630,
          alt: post.title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: post.title,
      description: post.excerpt,
      images: [ogImageUrl],
    },
  };
}

export default async function JournalArticlePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const post = await getPostBySlug(slug);

  if (!post) {
    notFound();
  }

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: post.title,
    description: post.excerpt,
    image: post.coverImageUrl.startsWith("http")
      ? post.coverImageUrl
      : `https://albeli.shop${post.coverImageUrl}`,
    author: {
      "@type": "Organization",
      name: post.author,
    },
    publisher: {
      "@type": "Organization",
      name: "Albeli",
      logo: {
        "@type": "ImageObject",
        url: "https://albeli.shop/brand/logo-full-dark.png",
      },
    },
    datePublished: post.publishedAt || post.createdAt,
    dateModified: post.updatedAt || post.createdAt,
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": `https://albeli.shop/journal/${post.slug}`,
    },
  };

  const whatsappMsg = encodeURIComponent(
    `Read this story on The Albeli Journal: "${post.title}"\nhttps://albeli.shop/journal/${post.slug}`
  );
  const whatsappShareUrl = `https://wa.me/?text=${whatsappMsg}`;

  // Related posts
  const otherPosts = FALLBACK_BLOG_POSTS.filter((p) => p.slug !== post.slug).slice(0, 2);

  return (
    <article className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-16">
      {/* Inject JSON-LD Schema */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      {/* Back to Journal Link */}
      <div className="mb-8">
        <Link
          href="/journal"
          className="inline-flex items-center gap-1.5 text-xs uppercase tracking-wider text-[#6B1F2E] hover:text-[#4A0612] font-semibold transition-colors group"
        >
          <ArrowLeft className="w-3.5 h-3.5 group-hover:-translate-x-0.5 transition-transform" />
          <span>Back to Journal</span>
        </Link>
      </div>

      {/* Header */}
      <header className="mb-8 space-y-4">
        <div className="flex flex-wrap items-center gap-3 text-xs font-sans text-[#1E1A1A]/60 uppercase tracking-wider">
          <span className="px-2.5 py-0.5 bg-[#4A0612]/5 text-[#6B1F2E] font-semibold rounded-xs">
            {post.category}
          </span>
          <span>•</span>
          <span className="flex items-center gap-1">
            <Clock className="w-3 h-3 text-[#6B1F2E]" />
            <span>{post.readingTimeMinutes} min read</span>
          </span>
          {post.publishedAt && (
            <>
              <span>•</span>
              <span className="flex items-center gap-1">
                <Calendar className="w-3 h-3 text-[#6B1F2E]" />
                <span>
                  {new Date(post.publishedAt).toLocaleDateString("en-IN", {
                    month: "long",
                    year: "numeric",
                  })}
                </span>
              </span>
            </>
          )}
        </div>

        <h1 className="font-display text-3xl sm:text-5xl text-[#1E1A1A] font-normal tracking-tight leading-tight">
          {post.title}
        </h1>

        <p className="font-serif italic text-base sm:text-lg text-[#1E1A1A]/70 leading-relaxed border-l-2 border-[#6B1F2E] pl-4">
          {post.excerpt}
        </p>

        <div className="pt-2 flex items-center justify-between text-xs text-[#1E1A1A]/60 font-sans border-t border-[#4A0612]/10">
          <span className="flex items-center gap-1.5">
            <User className="w-3.5 h-3.5 text-[#6B1F2E]" />
            <span>Written by <strong>{post.author}</strong></span>
          </span>

          <a
            href={whatsappShareUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1 bg-[#25D366]/10 hover:bg-[#25D366]/20 text-[#1E1A1A] rounded-xs transition-colors font-medium text-[11px]"
          >
            <MessageCircle className="w-3 h-3 text-[#25D366]" />
            <span>Share on WhatsApp</span>
          </a>
        </div>
      </header>

      {/* Featured Cover Image */}
      <div className="aspect-[16/9] rounded-sm overflow-hidden bg-[#FBF6EE] mb-12 shadow-sm border border-[#4A0612]/10">
        <img
          src={post.coverImageUrl}
          alt={post.title}
          className="w-full h-full object-cover"
        />
      </div>

      {/* Article Body Content */}
      <div className="prose prose-stone max-w-none space-y-6 text-sm sm:text-base text-[#1E1A1A]/85 font-sans leading-relaxed">
        {post.content.split("\n\n").map((para, i) => {
          if (para.startsWith("### ")) {
            return (
              <h2
                key={i}
                className="font-display text-2xl sm:text-3xl text-[#1E1A1A] font-normal pt-4 mt-6 border-t border-[#4A0612]/10"
              >
                {para.replace("### ", "")}
              </h2>
            );
          }
          if (para.startsWith("1. ") || para.startsWith("2. ") || para.startsWith("3. ") || para.startsWith("4. ")) {
            return (
              <p key={i} className="pl-4 py-1 border-l border-[#6B1F2E]/30 font-medium text-[#1E1A1A]">
                {para}
              </p>
            );
          }
          return <p key={i}>{para}</p>;
        })}
      </div>

      {/* Story Footer / Shop CTA Banner */}
      <div className="mt-14 p-6 sm:p-8 bg-[#4A0612] text-[#FCEDEA] rounded-sm shadow-sm flex flex-col sm:flex-row items-center justify-between gap-6">
        <div>
          <span className="font-hindi text-xs text-[#F1DFD8]/70 block mb-1">
            अलबेli संग्रह
          </span>
          <h3 className="font-display text-2xl text-white font-normal mb-1">
            Explore Handcrafted Delhi Designs
          </h3>
          <p className="text-xs text-[#FCEDEA]/80 font-sans max-w-md">
            Every piece highlighted in this story is crafted in limited batches by Old Delhi artisans.
          </p>
        </div>

        <Link
          href="/shop"
          className="px-6 py-3 bg-[#FCEDEA] hover:bg-[#F1DFD8] text-[#4A0612] text-xs font-semibold uppercase tracking-widest rounded-sm transition-colors shrink-0"
        >
          View Catalogue
        </Link>
      </div>

      {/* Related Stories */}
      {otherPosts.length > 0 && (
        <section className="mt-16 pt-10 border-t border-[#4A0612]/10">
          <h3 className="font-display text-2xl text-[#1E1A1A] mb-6">
            More from the Journal
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            {otherPosts.map((other) => (
              <Link
                key={other.id}
                href={`/journal/${other.slug}`}
                className="group bg-white p-4 rounded-sm border border-[#4A0612]/10 hover:shadow-sm transition-all flex flex-col justify-between"
              >
                <div>
                  <span className="text-[10px] font-sans text-[#6B1F2E] uppercase tracking-wider font-semibold block mb-1">
                    {other.category}
                  </span>
                  <h4 className="font-display text-lg text-[#1E1A1A] group-hover:text-[#6B1F2E] transition-colors leading-snug mb-2">
                    {other.title}
                  </h4>
                  <p className="text-xs text-[#1E1A1A]/60 line-clamp-2">
                    {other.excerpt}
                  </p>
                </div>
                <span className="text-[11px] text-[#6B1F2E] font-semibold uppercase tracking-wider mt-4 flex items-center gap-1 group-hover:underline">
                  <span>Read Article</span>
                  <ArrowLeft className="w-3 h-3 rotate-180" />
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </article>
  );
}
