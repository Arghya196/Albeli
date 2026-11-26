import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { supabaseAdmin } from "@/lib/supabase/db";
import { DEFAULT_SETTINGS, type SiteSettingsData } from "@/lib/default-data";

export async function GET() {
  try {
    const { data, error } = await supabaseAdmin
      .from("settings")
      .select("data")
      .eq("id", "default")
      .single();

    if (error || !data || !data.data) {
      return NextResponse.json({
        settings: DEFAULT_SETTINGS,
        source: "fallback",
      });
    }

    return NextResponse.json({
      settings: data.data as SiteSettingsData,
      source: "database",
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal error";
    console.error("GET /api/settings error:", message);
    return NextResponse.json({
      settings: DEFAULT_SETTINGS,
      source: "fallback",
    });
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    if (!body) {
      return NextResponse.json({ error: "Settings data required" }, { status: 400 });
    }

    const { error } = await supabaseAdmin
      .from("settings")
      .upsert({
        id: "default",
        data: body,
        updated_at: new Date().toISOString(),
      });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    try {
      revalidatePath("/", "layout");
      revalidatePath("/shop");
    } catch (e) {
      console.warn("Settings revalidate error:", e);
    }

    return NextResponse.json({ success: true, settings: body });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
