import { NextResponse } from "next/server";
import { makeStoragePath, mediaIsConfigured, requireMediaAdmin } from "@/lib/media-actions";
import { MAX_IMAGE_BYTES } from "@/lib/image-validation";
import { MEDIA_BUCKET } from "@/lib/media-registry";
import { supabaseAdmin } from "@/lib/supabase/db";

export async function POST(request: Request) {
  try {
    await requireMediaAdmin();
    if (!mediaIsConfigured()) return NextResponse.json({ error: "Supabase Storage is not configured." }, { status: 503 });
    const body = await request.json();
    if (!body?.name || typeof body.name !== "string") return NextResponse.json({ error: "A filename is required." }, { status: 400 });
    if (Number(body.size) > MAX_IMAGE_BYTES) return NextResponse.json({ error: "This image is larger than 10 MB." }, { status: 413 });

    if (typeof body.sha256 === "string" && body.sha256.length === 64) {
      const { data: existing } = await supabaseAdmin
        .from("media_assets")
        .select("*")
        .eq("sha256", body.sha256)
        .maybeSingle();
      if (existing) {
        return NextResponse.json({ duplicate: true, asset: existing });
      }
    }

    const path = makeStoragePath(body.name);
    const signed = await supabaseAdmin.storage.from(MEDIA_BUCKET).createSignedUploadUrl(path, { upsert: true });
    if (signed.error || !signed.data) return NextResponse.json({ error: signed.error?.message || "Could not create upload URL." }, { status: 500 });
    return NextResponse.json({ path, token: signed.data.token, bucket: MEDIA_BUCKET });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not authorize upload.";
    return NextResponse.json({ error: message }, { status: message.includes("authentication") ? 401 : 400 });
  }
}
