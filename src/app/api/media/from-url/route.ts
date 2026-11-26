import { NextResponse } from "next/server";
import { fetchExternalImage, finalizeStoredImage, makeStoragePath, mediaIsConfigured, requireMediaAdmin } from "@/lib/media-actions";
import { MEDIA_BUCKET } from "@/lib/media-registry";
import { supabaseAdmin } from "@/lib/supabase/db";

export async function POST(request: Request) {
  let storagePath = "";
  try {
    await requireMediaAdmin();
    if (!mediaIsConfigured()) return NextResponse.json({ error: "Supabase Storage is not configured." }, { status: 503 });
    const body = await request.json();
    if (!body?.url || typeof body.url !== "string") return NextResponse.json({ error: "Paste an image URL first." }, { status: 400 });
    const remote = await fetchExternalImage(body.url);
    storagePath = makeStoragePath(remote.name);
    const uploaded = await supabaseAdmin.storage.from(MEDIA_BUCKET).upload(storagePath, remote.buffer, {
      contentType: "application/octet-stream",
      upsert: false,
    });
    if (uploaded.error) throw new Error(uploaded.error.message);
    const result = await finalizeStoredImage({
      storagePath,
      originalName: remote.name,
      alt: typeof body.alt === "string" ? body.alt : "",
      allowSvg: body.allowSvg === true,
      sourceBuffer: remote.buffer,
    });
    return NextResponse.json(result);
  } catch (error) {
    if (storagePath && mediaIsConfigured()) await supabaseAdmin.storage.from(MEDIA_BUCKET).remove([storagePath]);
    const message = error instanceof Error ? error.message : "Could not import that image.";
    return NextResponse.json({ error: message }, { status: message.includes("authentication") ? 401 : 400 });
  }
}
