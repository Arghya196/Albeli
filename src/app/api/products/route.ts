import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { supabaseAdmin } from "@/lib/supabase/db";
import { PLACEHOLDER_PRODUCTS, type PlaceholderProduct, type ProductSale } from "@/lib/placeholder-data";
import { slugify } from "@/lib/utils";

interface DbProductRow {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  price: number;
  compare_at_price: number | null;
  cost_price?: number | null;
  packaging_cost?: number | null;
  low_stock_threshold?: number | null;
  stock: number;
  sku: string | null;
  category: string;
  category_slug: string;
  subcategory: string | null;
  subcategory_slug: string | null;
  primary_image: string;
  secondary_image: string | null;
  images: string[] | null;
  badges: string[] | null;
  outfit_pairings: string[] | null;
  materials_care: string | null;
  shipping_info: string | null;
  video_url?: string | null;
  status: string;
  sale?: ProductSale | null;
  is_placeholder: boolean;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

function mapDbRowToProduct(row: DbProductRow): PlaceholderProduct & { deletedAt?: string | null } {
  const rowImages = Array.isArray(row.images) ? row.images.filter(Boolean) : [];
  const primary = row.primary_image || rowImages[0] || "/images/product-1-a.jpg";
  const secondary = row.secondary_image || rowImages[1] || primary;
  const images = rowImages.length > 0 ? rowImages : Array.from(new Set([primary, secondary].filter(Boolean)));

  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description || "",
    price: Number(row.price) || 0,
    compareAtPrice: row.compare_at_price ? Number(row.compare_at_price) : null,
    costPrice: row.cost_price ? Number(row.cost_price) : 0,
    packagingCost: row.packaging_cost ? Number(row.packaging_cost) : 0,
    lowStockThreshold: row.low_stock_threshold !== undefined && row.low_stock_threshold !== null ? Number(row.low_stock_threshold) : 3,
    stock: Number(row.stock) || 0,
    sku: row.sku || "",
    category: row.category || "Earrings",
    categorySlug: row.category_slug || slugify(row.category || "Earrings"),
    subcategory: row.subcategory || undefined,
    subcategorySlug: row.subcategory_slug || undefined,
    primaryImage: primary,
    secondaryImage: secondary,
    images,
    badges: Array.isArray(row.badges)
      ? row.badges.map((b) => String(b).trim()).filter(Boolean)
      : ["new_arrival"],
    outfitPairings: Array.isArray(row.outfit_pairings) ? row.outfit_pairings : [],
    materialsCare: row.materials_care || "",
    shippingInfo: row.shipping_info || "",
    videoUrl: row.video_url || undefined,
    status: (row.status as PlaceholderProduct["status"]) || "published",
    sale: row.sale && typeof row.sale === "object" ? row.sale : undefined,
    isPlaceholder: Boolean(row.is_placeholder),
    deletedAt: row.deleted_at,
  };
}

function mapProductToDbRow(p: Partial<PlaceholderProduct> & { id?: string; name: string }) {
  const providedImages = Array.isArray(p.images) ? p.images.filter(Boolean) : [];
  const primaryImg = providedImages[0] || p.primaryImage || "/images/product-1-a.jpg";
  const secondaryImg = providedImages[1] || p.secondaryImage || primaryImg;
  const images = providedImages.length > 0 ? providedImages : Array.from(new Set([primaryImg, secondaryImg].filter(Boolean)));

  return {
    id: p.id || `prod-${Date.now()}`,
    name: p.name,
    slug: p.slug || slugify(p.name),
    description: p.description || "",
    price: Number(p.price) || 0,
    compare_at_price: p.compareAtPrice ? Number(p.compareAtPrice) : null,
    ...(p.costPrice !== undefined ? { cost_price: Math.max(0, Math.round(Number(p.costPrice))) } : {}),
    ...(p.packagingCost !== undefined ? { packaging_cost: Math.max(0, Math.round(Number(p.packagingCost))) } : {}),
    ...(p.lowStockThreshold !== undefined ? { low_stock_threshold: Math.max(0, Math.round(Number(p.lowStockThreshold))) } : {}),
    stock: Number(p.stock) || 5,
    sku: p.sku || `ALB-${Date.now().toString().slice(-4)}`,
    category: p.category || "Earrings",
    category_slug: p.categorySlug || slugify(p.category || "Earrings"),
    subcategory: p.subcategory || null,
    subcategory_slug: p.subcategorySlug || (p.subcategory ? slugify(p.subcategory) : null),
    primary_image: primaryImg,
    secondary_image: secondaryImg,
    images: images,
    badges: Array.isArray(p.badges) ? p.badges : ["new_arrival"],
    outfit_pairings: p.outfitPairings || [],
    materials_care: p.materialsCare || "",
    shipping_info: p.shippingInfo || "",
    video_url: p.videoUrl || null,
    status: p.status || "published",
    sale: p.sale ?? null,
    is_placeholder: false,
    updated_at: new Date().toISOString(),
  };
}

function revalidateProductPaths(slug?: string) {
  try {
    revalidatePath("/");
    revalidatePath("/shop");
    revalidatePath("/collections");
    if (slug) {
      revalidatePath(`/product/${slug}`);
    }
  } catch (e) {
    console.warn("Path revalidation warning:", e);
  }
}

// GET /api/products?trash=true | ?archived=true
export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const isTrash = searchParams.get("trash") === "true";
    const isArchived = searchParams.get("archived") === "true";

    let data: unknown[] | null = null;
    let error: { message: string } | null = null;

    if (isTrash) {
      const res = await supabaseAdmin
        .from("products")
        .select("*")
        .not("deleted_at", "is", null)
        .order("deleted_at", { ascending: false });
      data = res.data;
      error = res.error;
      if (error?.message?.includes("deleted_at")) {
        return NextResponse.json({ products: [], source: "database" });
      }
    } else if (isArchived) {
      const res = await supabaseAdmin
        .from("products")
        .select("*")
        .eq("status", "archived")
        .is("deleted_at", null)
        .order("updated_at", { ascending: false });
      data = res.data;
      error = res.error;
      if (error?.message?.includes("deleted_at")) {
        const retry = await supabaseAdmin
          .from("products")
          .select("*")
          .eq("status", "archived")
          .order("updated_at", { ascending: false });
        data = retry.data;
        error = retry.error;
      }
      if (error || !data) {
        return NextResponse.json({ products: [], source: "database" });
      }
      return NextResponse.json({
        products: (data as unknown as DbProductRow[]).map(mapDbRowToProduct),
        source: "database",
      });
    } else {
      const res = await supabaseAdmin
        .from("products")
        .select("*")
        .eq("status", "published")
        .is("deleted_at", null)
        .order("sort_order", { ascending: true });
      data = res.data;
      error = res.error;
      if (error?.message?.includes("deleted_at")) {
        const retry = await supabaseAdmin
          .from("products")
          .select("*")
          .eq("status", "published")
          .order("sort_order", { ascending: true });
        data = retry.data;
        error = retry.error;
      }
    }

    if (error || !data || (data.length === 0 && !isTrash)) {
      return NextResponse.json({
        products: isTrash ? [] : PLACEHOLDER_PRODUCTS,
        source: isTrash ? "database" : "fallback",
      });
    }

    const saleSupported = data.length === 0 ? true : Object.prototype.hasOwnProperty.call(data[0], "sale");
    const mapped = (data as unknown as DbProductRow[]).map(mapDbRowToProduct);
    return NextResponse.json({
      products: mapped,
      saleSupported,
      source: "database",
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal error";
    console.error("GET /api/products error:", message);
    return NextResponse.json({
      products: PLACEHOLDER_PRODUCTS,
      source: "fallback",
    });
  }
}

// POST /api/products (Create or Upsert product)
export async function POST(req: Request) {
  try {
    const body = await req.json();
    if (!body || !body.name) {
      return NextResponse.json({ error: "Product name is required" }, { status: 400 });
    }

    const dbRow = mapProductToDbRow(body);
    let { data, error } = await supabaseAdmin
      .from("products")
      .upsert(dbRow)
      .select()
      .single();

    if (error?.message?.includes("sale")) {
      const { sale: _omitSale, ...rowWithoutSale } = dbRow;
      void _omitSale;
      const retry = await supabaseAdmin
        .from("products")
        .upsert(rowWithoutSale)
        .select()
        .single();
      data = retry.data;
      error = retry.error;
    }

    if (error) {
      console.error("Supabase upsert error:", error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    revalidateProductPaths(data.slug);

    return NextResponse.json({
      success: true,
      product: mapDbRowToProduct(data as unknown as DbProductRow),
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// PATCH /api/products (Restore soft-deleted product)
export async function PATCH(req: Request) {
  try {
    const body = await req.json();
    const { id, action } = body;

    if (!id) {
      return NextResponse.json({ error: "Product ID required" }, { status: 400 });
    }

    if (action === "restore") {
      const { data, error } = await supabaseAdmin
        .from("products")
        .update({ deleted_at: null, updated_at: new Date().toISOString() })
        .eq("id", id)
        .select()
        .single();

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }

      revalidateProductPaths(data?.slug);
      return NextResponse.json({ success: true, restored: true, product: data });
    }

    if (action === "archive" || action === "unarchive") {
      const nextStatus = action === "archive" ? "archived" : "published";
      const { data, error } = await supabaseAdmin
        .from("products")
        .update({ status: nextStatus, updated_at: new Date().toISOString() })
        .eq("id", id)
        .select()
        .single();

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }

      revalidateProductPaths(data?.slug);
      return NextResponse.json({
        success: true,
        status: nextStatus,
        product: mapDbRowToProduct(data as unknown as DbProductRow),
      });
    }

    return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// DELETE /api/products?id=prod-123&permanent=true
export async function DELETE(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    const isPermanent = searchParams.get("permanent") === "true";

    if (!id) {
      return NextResponse.json({ error: "Product ID required" }, { status: 400 });
    }

    if (isPermanent) {
      const { error } = await supabaseAdmin.from("products").delete().eq("id", id);
      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      revalidateProductPaths();
      return NextResponse.json({ success: true, deletedId: id, permanent: true });
    }

    // Soft delete, falling back to hard delete if deleted_at column doesn't exist
    const { error } = await supabaseAdmin
      .from("products")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", id);

    if (error?.message?.includes("deleted_at")) {
      const hard = await supabaseAdmin.from("products").delete().eq("id", id);
      if (hard.error) {
        return NextResponse.json({ error: hard.error.message }, { status: 500 });
      }
      revalidateProductPaths();
      return NextResponse.json({ success: true, deletedId: id, permanent: true });
    }

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    revalidateProductPaths();
    return NextResponse.json({ success: true, deletedId: id, softDeleted: true });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
