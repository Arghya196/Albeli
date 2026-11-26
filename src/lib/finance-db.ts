// ═══════════════════════════════════════════════════════════════
// ALBELI — Finance Server Helpers, Revalidation & Audit
// ═══════════════════════════════════════════════════════════════
import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { supabaseAdmin } from "@/lib/supabase/db";
import { FinanceAuthError } from "@/lib/finance-auth";

export function revalidateStorefrontStock(slugs: string[] = []) {
  try {
    revalidatePath("/");
    revalidatePath("/shop");
    revalidatePath("/collections");
    revalidatePath("/search");
    revalidatePath("/saved");
    for (const slug of slugs) {
      if (slug) revalidatePath(`/product/${slug}`);
    }
  } catch (e) {
    console.warn("Storefront stock revalidation warning:", e);
  }
}

export async function logFinanceAudit(params: {
  actor: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  oldValue?: unknown;
  newValue?: unknown;
}) {
  try {
    await supabaseAdmin.from("finance_audit_logs").insert({
      actor: params.actor,
      action: params.action,
      entity_type: params.entityType,
      entity_id: params.entityId ?? null,
      old_value: params.oldValue ?? null,
      new_value: params.newValue ?? null,
    });
  } catch (e) {
    console.warn("Audit log insert warning:", e);
  }
}

export function financeErrorResponse(err: unknown) {
  if (err instanceof FinanceAuthError) {
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
  const message = err instanceof Error ? err.message : "Unexpected finance error";
  const isMissingTable =
    message.includes("schema cache") ||
    message.includes("does not exist") ||
    message.includes("Could not find the function");

  if (isMissingTable) {
    return NextResponse.json(
      {
        error:
          "Finance database tables or RPCs are not set up yet. Run supabase/migrations/00005_finance_and_inventory.sql in Supabase SQL Editor.",
        migrationRequired: true,
      },
      { status: 503 }
    );
  }

  const isClientError =
    message.includes("Insufficient stock") ||
    message.includes("cannot be negative") ||
    message.includes("must be") ||
    message.includes("already voided") ||
    message.includes("not found");

  return NextResponse.json({ error: message }, { status: isClientError ? 400 : 500 });
}

