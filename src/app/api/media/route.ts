import { NextResponse } from "next/server";
import { mediaIsConfigured, requireMediaAdmin } from "@/lib/media-actions";
import { MEDIA_BUCKET, type MediaAssetRecord } from "@/lib/media-registry";
import { supabaseAdmin } from "@/lib/supabase/db";

type MediaQuery = {
  select: (columns: string) => MediaQuery;
  order: (column: string, options: { ascending: boolean }) => MediaQuery;
  limit: (count: number) => MediaQuery;
  or: (filter: string) => MediaQuery;
  eq: (column: string, value: string) => MediaQuery;
  single: () => Promise<{ data: Record<string, unknown> | null; error: { message: string } | null }>;
  maybeSingle: () => Promise<{ data: Record<string, unknown> | null; error: { message: string } | null }>;
  delete: () => MediaQuery;
};

type MediaDb = { from: (table: string) => MediaQuery };

export async function GET(request: Request) {
  try {
    await requireMediaAdmin();
    if (!mediaIsConfigured()) return NextResponse.json({ assets: [] });
    const search = new URL(request.url).searchParams.get("q")?.trim() || "";
    const db = supabaseAdmin as unknown as MediaDb;
    let query = db.from("media_assets").select("*").order("created_at", { ascending: false }).limit(80);
    if (search) query = query.or(`filename.ilike.%${search}%,alt.ilike.%${search}%`);
    const result = await (query as unknown as Promise<{ data: MediaAssetRecord[] | null; error: { message: string } | null }>);
    if (result.error) {
      // If table doesn't exist, return empty array gracefully
      if (result.error.message.includes("schema cache") || result.error.message.includes("media_assets")) {
        return NextResponse.json({ assets: [], tableExists: false });
      }
      throw new Error(result.error.message);
    }
    return NextResponse.json({ assets: (result.data || []) as MediaAssetRecord[] });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load media library.";
    return NextResponse.json({ error: message }, { status: message.includes("authentication") ? 401 : 400 });
  }
}

export async function DELETE(request: Request) {
  try {
    await requireMediaAdmin();
    if (!mediaIsConfigured()) return NextResponse.json({ error: "Supabase Storage is not configured." }, { status: 503 });
    const id = new URL(request.url).searchParams.get("id");
    if (!id) return NextResponse.json({ error: "Media ID is required." }, { status: 400 });
    const db = supabaseAdmin as unknown as MediaDb;
    const found = await db.from("media_assets").select("*").eq("id", id).single();
    if (found.error || !found.data) return NextResponse.json({ error: "Image not found." }, { status: 404 });
    if (Number(found.data.usage_count) > 0) {
      return NextResponse.json({ error: `This image is used in ${found.data.usage_count} places. Replace those uses before deleting it.`, requiresReplacement: true }, { status: 409 });
    }
    const paths = [found.data.storage_path].filter(Boolean);
    const variants = found.data.variants && typeof found.data.variants === "object" ? Object.values(found.data.variants) : [];
    const storagePaths = [...paths, ...variants].map((value) => String(value).split(`/storage/v1/object/public/${MEDIA_BUCKET}/`)[1] || String(value));
    if (storagePaths.length) await supabaseAdmin.storage.from(MEDIA_BUCKET).remove(storagePaths);
    const removed = await (db.from("media_assets").delete().eq("id", id) as unknown as Promise<{ error: { message: string } | null }>);
    if (removed.error) throw new Error(removed.error.message);
    return NextResponse.json({ success: true, id });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not delete image.";
    return NextResponse.json({ error: message }, { status: message.includes("authentication") ? 401 : 400 });
  }
}
