import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { supabaseAdmin } from "@/lib/supabase/db";
import { DEFAULT_REVIEWS, type AdminReview } from "@/lib/default-data";

interface DbReviewRow {
  id: string;
  product_id: string | null;
  product_name: string | null;
  customer_name: string;
  location: string | null;
  rating: number;
  comment: string;
  verified: boolean;
  visible: boolean;
  deleted_at: string | null;
  created_at: string;
}

function mapDbRowToReview(r: DbReviewRow): AdminReview & { deletedAt?: string | null } {
  return {
    id: r.id,
    customerName: r.customer_name,
    location: r.location || "Delhi",
    rating: Number(r.rating) || 5,
    comment: r.comment,
    productName: r.product_name || "Jewellery",
    verified: Boolean(r.verified),
    visible: Boolean(r.visible),
    createdAt: r.created_at,
    deletedAt: r.deleted_at,
  };
}

function revalidateReviewPaths() {
  try {
    revalidatePath("/");
  } catch (e) {
    console.warn("Review revalidation warning:", e);
  }
}

// GET /api/reviews?trash=true
export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const isTrash = searchParams.get("trash") === "true";

    let data: unknown[] | null = null;
    let error: { message: string } | null = null;

    if (isTrash) {
      const res = await supabaseAdmin
        .from("reviews")
        .select("*")
        .not("deleted_at", "is", null)
        .order("deleted_at", { ascending: false });
      data = res.data;
      error = res.error;
      if (error?.message?.includes("deleted_at")) {
        return NextResponse.json({ reviews: [], source: "database" });
      }
    } else {
      const res = await supabaseAdmin
        .from("reviews")
        .select("*")
        .is("deleted_at", null)
        .order("created_at", { ascending: false });
      data = res.data;
      error = res.error;
      if (error?.message?.includes("deleted_at")) {
        const retry = await supabaseAdmin
          .from("reviews")
          .select("*")
          .order("created_at", { ascending: false });
        data = retry.data;
        error = retry.error;
      }
    }

    if (error || !data || (data.length === 0 && !isTrash)) {
      return NextResponse.json({
        reviews: isTrash ? [] : DEFAULT_REVIEWS,
        source: isTrash ? "database" : "fallback",
      });
    }

    const mapped = (data as unknown as DbReviewRow[]).map(mapDbRowToReview);
    return NextResponse.json({
      reviews: mapped,
      source: "database",
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal error";
    console.error("GET /api/reviews error:", message);
    return NextResponse.json({
      reviews: DEFAULT_REVIEWS,
      source: "fallback",
    });
  }
}

// POST /api/reviews
export async function POST(req: Request) {
  try {
    const body = await req.json();
    if (!body || !body.customerName || !body.comment) {
      return NextResponse.json({ error: "Name and comment required" }, { status: 400 });
    }

    const row = {
      id: body.id || `rev-${Date.now()}`,
      product_id: body.productId || null,
      product_name: body.productName || "Jewellery",
      customer_name: body.customerName,
      location: body.location || "Delhi",
      rating: Number(body.rating) || 5,
      comment: body.comment,
      verified: body.verified !== undefined ? body.verified : true,
      visible: body.visible !== undefined ? body.visible : true,
    };

    const { data, error } = await supabaseAdmin.from("reviews").upsert(row).select().single();
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    revalidateReviewPaths();
    return NextResponse.json({
      success: true,
      review: mapDbRowToReview(data as unknown as DbReviewRow),
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// PATCH /api/reviews (Restore review)
export async function PATCH(req: Request) {
  try {
    const body = await req.json();
    const { id, action } = body;

    if (!id) {
      return NextResponse.json({ error: "Review ID required" }, { status: 400 });
    }

    if (action === "restore") {
      const { data, error } = await supabaseAdmin
        .from("reviews")
        .update({ deleted_at: null })
        .eq("id", id)
        .select()
        .single();

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }

      revalidateReviewPaths();
      return NextResponse.json({ success: true, restored: true, review: data });
    }

    return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// DELETE /api/reviews?id=rev-123&permanent=true
export async function DELETE(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    const isPermanent = searchParams.get("permanent") === "true";

    if (!id) {
      return NextResponse.json({ error: "Review ID required" }, { status: 400 });
    }

    if (isPermanent) {
      const { error } = await supabaseAdmin.from("reviews").delete().eq("id", id);
      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      revalidateReviewPaths();
      return NextResponse.json({ success: true, deletedId: id, permanent: true });
    }

    // Soft delete, falling back to hard delete if deleted_at column doesn't exist
    const { error } = await supabaseAdmin
      .from("reviews")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", id);

    if (error?.message?.includes("deleted_at")) {
      const hard = await supabaseAdmin.from("reviews").delete().eq("id", id);
      if (hard.error) {
        return NextResponse.json({ error: hard.error.message }, { status: 500 });
      }
      revalidateReviewPaths();
      return NextResponse.json({ success: true, deletedId: id, permanent: true });
    }

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    revalidateReviewPaths();
    return NextResponse.json({ success: true, deletedId: id, softDeleted: true });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
