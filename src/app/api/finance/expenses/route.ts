import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/db";
import { requireFinanceAdmin } from "@/lib/finance-auth";
import { financeErrorResponse, logFinanceAudit } from "@/lib/finance-db";
import { expenseSchema } from "@/lib/zod-finance";

export async function GET(req: Request) {
  try {
    await requireFinanceAdmin();
    const { searchParams } = new URL(req.url);
    const category = searchParams.get("category") || "all";
    const from = searchParams.get("from");
    const to = searchParams.get("to");

    let query = supabaseAdmin
      .from("expenses")
      .select("*")
      .order("expense_date", { ascending: false });

    if (category !== "all") query = query.eq("category", category);
    if (from) query = query.gte("expense_date", from);
    if (to) query = query.lte("expense_date", to);

    const { data, error } = await query;
    if (error) throw new Error(error.message);

    const expenses = data || [];
    const total = expenses.reduce((s, e) => s + Number(e.amount || 0), 0);

    return NextResponse.json({ expenses, total });
  } catch (err) {
    return financeErrorResponse(err);
  }
}

export async function POST(req: Request) {
  try {
    const actor = await requireFinanceAdmin();
    const body = await req.json();
    const parsed = expenseSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid expense payload" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const payload = {
      ...(d.id ? { id: d.id } : {}),
      expense_date: d.expense_date,
      category: d.category,
      amount: d.amount,
      vendor: d.vendor || null,
      payment_method: d.payment_method,
      is_recurring: d.is_recurring,
      receipt_url: d.receipt_url || null,
      notes: d.notes || null,
      is_placeholder: d.is_placeholder,
      created_by: actor.actor,
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await supabaseAdmin
      .from("expenses")
      .upsert(payload)
      .select()
      .single();

    if (error) throw new Error(error.message);

    await logFinanceAudit({
      actor: actor.actor,
      action: d.id ? "update_expense" : "create_expense",
      entityType: "expense",
      entityId: String(data.id),
      newValue: payload,
    });

    return NextResponse.json({ success: true, expense: data });
  } catch (err) {
    return financeErrorResponse(err);
  }
}

export async function DELETE(req: Request) {
  try {
    const actor = await requireFinanceAdmin();
    const id = new URL(req.url).searchParams.get("id");
    if (!id) return NextResponse.json({ error: "Expense ID is required" }, { status: 400 });

    const { data: oldExp } = await supabaseAdmin.from("expenses").select("*").eq("id", id).single();
    const { error } = await supabaseAdmin.from("expenses").delete().eq("id", id);
    if (error) throw new Error(error.message);

    await logFinanceAudit({
      actor: actor.actor,
      action: "delete_expense",
      entityType: "expense",
      entityId: id,
      oldValue: oldExp,
    });

    return NextResponse.json({ success: true, id });
  } catch (err) {
    return financeErrorResponse(err);
  }
}

