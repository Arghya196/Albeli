import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/db";
import { requireFinanceAdmin } from "@/lib/finance-auth";
import { financeErrorResponse, logFinanceAudit, revalidateStorefrontStock } from "@/lib/finance-db";

export async function POST() {
  try {
    const actor = await requireFinanceAdmin();

    // Ensure products have realistic cost prices if 0
    const { data: products, error: pErr } = await supabaseAdmin
      .from("products")
      .select("id, name, price, cost_price, stock")
      .gt("stock", 0)
      .limit(10);

    if (pErr) throw new Error(pErr.message);
    if (!products || products.length === 0) {
      return NextResponse.json({ error: "No in-stock products available to seed sample sales." }, { status: 400 });
    }

    for (const p of products) {
      if (!p.cost_price || Number(p.cost_price) === 0) {
        await supabaseAdmin
          .from("products")
          .update({ cost_price: Math.round(Number(p.price) * 0.42), packaging_cost: 6500 })
          .eq("id", p.id);
      }
    }

    const sources = ["instagram", "whatsapp", "instagram", "offline", "whatsapp"] as const;
    const methods = ["UPI", "UPI", "COD", "cash", "bank"] as const;
    const customers = [
      "Ananya Sharma",
      "Rhea Sen",
      "Meher Gill",
      "Kavya Nair",
      "Ishita Verma",
      "Nandini Rao",
      "Zoya Khan",
      "Tara Malhotra",
      "Simran Kaur",
      "Diya Kapoor",
    ];

    let seededSales = 0;
    for (let i = 0; i < 10; i++) {
      const p = products[i % products.length];
      const { data: fresh } = await supabaseAdmin
        .from("products")
        .select("stock, price")
        .eq("id", p.id)
        .single();
      if (!fresh || Number(fresh.stock) < 1) continue;

      const saleDate = new Date(Date.now() - (i * 2 + 1) * 24 * 60 * 60 * 1000).toISOString();
      const { error } = await supabaseAdmin.rpc("record_sale", {
        p_customer_name: customers[i],
        p_customer_phone: `+9198110000${10 + i}`,
        p_source: sources[i % sources.length],
        p_payment_method: methods[i % methods.length],
        p_payment_status: i === 2 || i === 7 ? "pending" : "paid",
        p_order_status: i % 3 === 0 ? "delivered" : "confirmed",
        p_shipping_charged: i % 2 === 0 ? 10000 : 0,
        p_shipping_cost: 8500,
        p_discount: i % 4 === 0 ? 15000 : 0,
        p_gst_amount: 0,
        p_notes: "Sample placeholder sale",
        p_enquiry_id: null,
        p_sale_date: saleDate,
        p_created_by: actor.actor,
        p_is_placeholder: true,
        p_items: [
          {
            product_id: p.id,
            quantity: 1,
            selling_price: Number(fresh.price),
          },
        ],
      });
      if (!error) seededSales += 1;
    }

    const today = new Date().toISOString().slice(0, 10);
    const sampleExpenses = [
      {
        expense_date: today,
        category: "packaging",
        amount: 245000,
        vendor: "Chandni Chowk Box Makers",
        payment_method: "UPI",
        is_recurring: false,
        notes: "Maroon velvet gift boxes (sample)",
        is_placeholder: true,
        created_by: actor.actor,
      },
      {
        expense_date: today,
        category: "ads_marketing",
        amount: 350000,
        vendor: "Meta Ads",
        payment_method: "bank",
        is_recurring: true,
        notes: "Instagram Reels boost (sample)",
        is_placeholder: true,
        created_by: actor.actor,
      },
      {
        expense_date: today,
        category: "courier",
        amount: 180000,
        vendor: "Delhivery",
        payment_method: "UPI",
        is_recurring: false,
        notes: "Monthly dispatch settlement (sample)",
        is_placeholder: true,
        created_by: actor.actor,
      },
    ];

    const { error: expErr } = await supabaseAdmin.from("expenses").insert(sampleExpenses);
    if (expErr) throw new Error(expErr.message);

    await logFinanceAudit({
      actor: actor.actor,
      action: "seed_sample_finance",
      entityType: "finance",
      newValue: { seededSales, seededExpenses: 3 },
    });

    revalidateStorefrontStock();
    return NextResponse.json({ success: true, seededSales, seededExpenses: 3 });
  } catch (err) {
    return financeErrorResponse(err);
  }
}

export async function DELETE() {
  try {
    const actor = await requireFinanceAdmin();

    // Void placeholder sales first so stock returns cleanly, then delete placeholder rows
    const { data: placeholderSales } = await supabaseAdmin
      .from("sales")
      .select("id, voided_at")
      .eq("is_placeholder", true);

    for (const s of placeholderSales || []) {
      if (!s.voided_at) {
        await supabaseAdmin.rpc("void_sale", {
          p_sale_id: s.id,
          p_reason: "Deleted sample finance data",
          p_actor: actor.actor,
        });
      }
      await supabaseAdmin.from("sales").delete().eq("id", s.id);
    }

    await supabaseAdmin.from("expenses").delete().eq("is_placeholder", true);

    await logFinanceAudit({
      actor: actor.actor,
      action: "delete_sample_finance",
      entityType: "finance",
    });

    revalidateStorefrontStock();
    return NextResponse.json({ success: true });
  } catch (err) {
    return financeErrorResponse(err);
  }
}

