import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { supabaseAdmin } from "@/lib/supabase/db";
import { DEFAULT_CATEGORIES, type AdminCategory } from "@/lib/default-data";

interface DbCategoryRow {
  id: string;
  name: string;
  slug: string;
  item_count: number | null;
  parent_id: string | null;
  description: string | null;
  image_url: string | null;
  deleted_at: string | null;
  sort_order: number;
}

function mapDbRowToCategory(row: DbCategoryRow): AdminCategory & { deletedAt?: string | null } {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    itemCount: Number(row.item_count) || 0,
    parentId: row.parent_id || null,
    description: row.description || "",
    imageUrl: row.image_url || "",
    deletedAt: row.deleted_at,
  };
}

function revalidateCategoryPaths() {
  try {
    revalidatePath("/");
    revalidatePath("/shop");
    revalidatePath("/collections");
  } catch (e) {
    console.warn("Category revalidation warning:", e);
  }
}

// GET /api/categories?trash=true
export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const isTrash = searchParams.get("trash") === "true";

    let data: unknown[] | null = null;
    let error: { message: string } | null = null;

    if (isTrash) {
      const res = await supabaseAdmin
        .from("categories")
        .select("*")
        .not("deleted_at", "is", null)
        .order("deleted_at", { ascending: false });
      data = res.data;
      error = res.error;
      if (error?.message?.includes("deleted_at")) {
        return NextResponse.json({ categories: [], source: "database" });
      }
    } else {
      const res = await supabaseAdmin
        .from("categories")
        .select("*")
        .is("deleted_at", null)
        .order("sort_order", { ascending: true });
      data = res.data;
      error = res.error;
      if (error?.message?.includes("deleted_at")) {
        const retry = await supabaseAdmin
          .from("categories")
          .select("*")
          .order("sort_order", { ascending: true });
        data = retry.data;
        error = retry.error;
      }
    }

    if (error || !data || (data.length === 0 && !isTrash)) {
      return NextResponse.json({
        categories: isTrash ? [] : DEFAULT_CATEGORIES,
        source: isTrash ? "database" : "fallback",
      });
    }

    return NextResponse.json({
      categories: (data as unknown as DbCategoryRow[]).map(mapDbRowToCategory),
      source: "database",
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal error";
    console.error("GET /api/categories error:", message);
    return NextResponse.json({
      categories: DEFAULT_CATEGORIES,
      source: "fallback",
    });
  }
}

// POST /api/categories
export async function POST(req: Request) {
  try {
    const body = await req.json();
    if (!body || !body.name || !body.slug) {
      return NextResponse.json({ error: "Category name and slug are required" }, { status: 400 });
    }

    const row = {
      id: body.id || `cat-${Date.now()}`,
      name: body.name,
      slug: body.slug,
      description: body.description || "",
      image_url: body.imageUrl || "",
      parent_id: body.parentId || null,
      item_count: Number(body.itemCount) || 0,
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await supabaseAdmin
      .from("categories")
      .upsert(row)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    revalidateCategoryPaths();

    return NextResponse.json({
      success: true,
      category: mapDbRowToCategory(data as unknown as DbCategoryRow),
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// PATCH /api/categories (Restore)
export async function PATCH(req: Request) {
  try {
    const body = await req.json();
    const { id, action } = body;

    if (!id) {
      return NextResponse.json({ error: "Category ID required" }, { status: 400 });
    }

    if (action === "restore") {
      const { data, error } = await supabaseAdmin
        .from("categories")
        .update({ deleted_at: null, updated_at: new Date().toISOString() })
        .eq("id", id)
        .select()
        .single();

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }

      revalidateCategoryPaths();
      return NextResponse.json({ success: true, restored: true, category: data });
    }

    return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// DELETE /api/categories?id=cat-123&permanent=true
export async function DELETE(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    const isPermanent = searchParams.get("permanent") === "true";

    if (!id) {
      return NextResponse.json({ error: "Category ID is required" }, { status: 400 });
    }

    if (isPermanent) {
      await supabaseAdmin.from("categories").delete().eq("parent_id", id);
      const { error } = await supabaseAdmin.from("categories").delete().eq("id", id);
      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      revalidateCategoryPaths();
      return NextResponse.json({ success: true, deletedId: id, permanent: true });
    }

    // Soft delete, falling back to hard delete if deleted_at column doesn't exist
    const { error } = await supabaseAdmin
      .from("categories")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", id);

    if (error?.message?.includes("deleted_at")) {
      await supabaseAdmin.from("categories").delete().eq("parent_id", id);
      const hard = await supabaseAdmin.from("categories").delete().eq("id", id);
      if (hard.error) {
        return NextResponse.json({ error: hard.error.message }, { status: 500 });
      }
      revalidateCategoryPaths();
      return NextResponse.json({ success: true, deletedId: id, permanent: true });
    }

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    revalidateCategoryPaths();
    return NextResponse.json({ success: true, deletedId: id, softDeleted: true });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
