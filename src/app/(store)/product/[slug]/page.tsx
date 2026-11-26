import { notFound } from "next/navigation";
import { Suspense } from "react";
import type { Metadata } from "next";
import { PLACEHOLDER_PRODUCTS } from "@/lib/placeholder-data";
import { ProductDetailClient } from "@/components/store/ProductDetailClient";

import { supabaseAdmin } from "@/lib/supabase/db";

export function generateStaticParams() {
  return PLACEHOLDER_PRODUCTS.map((p) => ({
    slug: p.slug,
  }));
}

async function fetchProductForMeta(slug: string) {
  "use cache";
  try {
    const { data } = await supabaseAdmin
      .from("products")
      .select("*")
      .eq("slug", slug)
      .is("deleted_at", null)
      .single();

    if (data) {
      return {
        id: data.id,
        name: data.name,
        slug: data.slug,
        description: data.description || "",
        price: Number(data.price) || 0,
        compareAtPrice: data.compare_at_price ? Number(data.compare_at_price) : null,
        stock: Number(data.stock) || 0,
        sku: data.sku || "",
        category: data.category || "Earrings",
        categorySlug: data.category_slug || "earrings",
        primaryImage: data.primary_image || "/images/product-1-a.jpg",
        secondaryImage: data.secondary_image || "/images/product-1-b.jpg",
        badges: ["new_arrival"],
        outfitPairings: [],
        materialsCare: data.materials_care || "",
        shippingInfo: data.shipping_info || "",
        isPlaceholder: false,
      };
    }
  } catch {}
  return undefined;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  let product = PLACEHOLDER_PRODUCTS.find((p) => p.slug === slug);

  if (!product) {
    product = await fetchProductForMeta(slug);
  }

  if (!product) {
    return {
      title: "Design Not Found",
    };
  }

  const priceFormatted = `₹${(product.price / 100).toLocaleString("en-IN")}`;
  const ogImageUrl = product.primaryImage.startsWith("http")
    ? product.primaryImage
    : `https://albeli.in${product.primaryImage}`;

  return {
    title: product.name,
    description: `${product.name} (${priceFormatted}) — Handcrafted in Delhi. ${product.description}`,
    openGraph: {
      title: `${product.name} (${priceFormatted}) — Albeli`,
      description: product.description,
      url: `https://albeli.in/product/${product.slug}`,
      siteName: "Albeli",
      images: [
        {
          url: ogImageUrl,
          width: 800,
          height: 800,
          alt: product.name,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: `${product.name} — Albeli`,
      description: product.description,
      images: [ogImageUrl],
    },
  };
}

async function ProductDetailLoader({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <ProductDetailClient slug={slug} />;
}

export default function ProductDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 text-center">
          <div className="w-8 h-8 border-2 border-[#4A0612] border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="font-display text-lg text-[#1E1A1A]/70">Loading artisanal design...</p>
        </div>
      }
    >
      <ProductDetailLoader params={params} />
    </Suspense>
  );
}
