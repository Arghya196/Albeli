import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { supabaseAdmin } from "@/lib/supabase/db";
import { DEFAULT_NAVIGATION, type NavigationData } from "@/lib/default-data";

export async function GET() {
  try {
    const { data, error } = await supabaseAdmin
      .from("settings")
      .select("data")
      .eq("id", "navigation")
      .single();

    if (error || !data || !data.data) {
      return NextResponse.json({
        navigation: DEFAULT_NAVIGATION,
        source: "fallback",
      });
    }

    return NextResponse.json({
      navigation: data.data as NavigationData,
      source: "database",
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal error";
    console.error("GET /api/navigation error:", message);
    return NextResponse.json({
      navigation: DEFAULT_NAVIGATION,
      source: "fallback",
    });
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    if (!body) {
      return NextResponse.json({ error: "Navigation data required" }, { status: 400 });
    }

    const { error } = await supabaseAdmin
      .from("settings")
      .upsert({
        id: "navigation",
        data: body,
        updated_at: new Date().toISOString(),
      });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    try {
      revalidatePath("/", "layout");
    } catch (e) {
      console.warn("Navigation revalidate error:", e);
    }

    return NextResponse.json({ success: true, navigation: body });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
