import { NextResponse } from "next/server";
import { finalizeStoredImage, mediaIsConfigured, requireMediaAdmin } from "@/lib/media-actions";

export async function POST(request: Request) {
  try {
    await requireMediaAdmin();
    if (!mediaIsConfigured()) return NextResponse.json({ error: "Supabase Storage is not configured." }, { status: 503 });
    const body = await request.json();
    if (!body?.path || !body?.name) return NextResponse.json({ error: "Upload path and filename are required." }, { status: 400 });
    const result = await finalizeStoredImage({
      storagePath: body.path,
      originalName: body.name,
      alt: typeof body.alt === "string" ? body.alt : "",
      allowSvg: body.allowSvg === true,
    });
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not finalize upload.";
    return NextResponse.json({ error: message }, { status: message.includes("authentication") ? 401 : 400 });
  }
}
