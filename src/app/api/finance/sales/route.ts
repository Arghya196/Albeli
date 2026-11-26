import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/db";
import { requireFinanceAdmin } from "@/lib/finance-auth";
import { financeErrorResponse, logFinanceAudit, revalidateStorefrontStock } from "@/lib/finance-db";
import { createSaleSchema, updateSaleSchema, voidSaleSchema } from "@/lib/zod-finance";
import { calcSaleCOGS, calcSaleGrossProfit, calcSaleRevenue, calcMarginPercent, isSaleExcludedFromTotals } from "@/lib/finance-formulas";

export async function GET(req: Request) {
  try {
    await requireFinanceAdmin();
    const { searchParams } = new URL(req.url);
    const page = Math.max(1, Number(searchParams.get("page") || 1));
    const limit = Math.min(100, Math.max(10, Number(searchParams.get("limit") || 50)));
    const search = (searchParams.get("q") || "").trim().toLowerCase();
    const source = searchParams.get("source") || "all";
    const paymentStatus = searchParams.get("paymentStatus") || "all";
    const from = searchParams.get("from");
    const to = searchParams.get("to");
    const productId = searchParams.get("productId") || "all";
    const category = searchParams.get("category") || "all";

    let query = supabaseAdmin
      .from("sales")
      .select("*, sale_items(*)", { count: "exact" })
      .order("sale_date", { ascending: false });

    if (source !== "all") query = query.eq("source", source);
    if (paymentStatus !== "all") query = query.eq("payment_status", paymentStatus);
    if (from) query = query.gte("sale_date", from);
    if (to) query = query.lte("sale_date", `${to}T23:59:59.999Z`);

    const { data, error } = await query;
    if (error) throw new Error(error.message);

    // Fetch products map for thumbnails & category filtering
    const { data: prodRows } = await supabaseAdmin
      .from("products")
      .select("id, name, slug, sku, category, category_slug, primary_image, stock");
    const prodMap = new Map(
      (prodRows || []).map((p: Record<string, unknown>) => [String(p.id), p])
    );

    const enriched: Record<string, unknown>[] = (data || []).map((s: Record<string, unknown>) => {
      const items = Array.isArray(s.sale_items) ? (s.sale_items as Record<string, unknown>[]) : [];
      const mappedItems: Record<string, unknown>[] = items.map((it: Record<string, unknown>) => {
        const p = prodMap.get(String(it.product_id));
        return {
          ...it,
          sku: p?.sku || "",
          category: p?.category || "",
          category_slug: p?.category_slug || "",
          primary_image: p?.primary_image || "/images/product-1-a.jpg",
        };
      });

      const saleInput = {
        items: mappedItems.map((i) => ({
          product_id: String(i.product_id),
          product_name: String(i.product_name),
          quantity: Number(i.quantity),
          selling_price: Number(i.selling_price),
          cost_price: Number(i.cost_price),
          packaging_cost: Number(i.packaging_cost || 0),
        })),
        discount: Number(s.discount || 0),
        shipping_charged: Number(s.shipping_charged || 0),
        shipping_cost: Number(s.shipping_cost || 0),
        payment_status: s.payment_status as "pending" | "paid" | "refunded",
        order_status: s.order_status as "confirmed" | "shipped" | "delivered" | "cancelled" | "returned",
        voided_at: s.voided_at ? String(s.voided_at) : null,
      };

      const revenue = calcSaleRevenue(saleInput);
      const cogs = calcSaleCOGS(saleInput);
      const profit = calcSaleGrossProfit(saleInput);
      const margin_pct = calcMarginPercent(profit, revenue);

      return {
        ...s,
        items: mappedItems,
        revenue,
        cogs,
        profit,
        margin_pct,
        excluded: isSaleExcludedFromTotals(saleInput),
      };
    });

    const filtered = enriched.filter((s) => {
      const sItems = (s.items as Record<string, unknown>[]) || [];
      if (productId !== "all" && !sItems.some((i) => i.product_id === productId)) {
        return false;
      }
      if (category !== "all" && !sItems.some((i) => i.category_slug === category)) {
        return false;
      }
      if (search) {
        const hitSale =
          String(s.sale_code || "").toLowerCase().includes(search) ||
          String(s.customer_name || "").toLowerCase().includes(search) ||
          String(s.customer_phone || "").toLowerCase().includes(search) ||
          String(s.notes || "").toLowerCase().includes(search);
        const hitItem = sItems.some(
          (i) =>
            String(i.product_name || "").toLowerCase().includes(search) ||
            String(i.sku || "").toLowerCase().includes(search)
        );
        if (!hitSale && !hitItem) return false;
      }
      return true;
    });

    const totals = filtered.reduce<{
      revenue: number;
      cogs: number;
      profit: number;
      shipping_charged: number;
      shipping_cost: number;
      discount: number;
      qty: number;
      count: number;
    }>(
      (acc, s) => {
        if (s.excluded) return acc;
        const sItems = (s.items as Record<string, unknown>[]) || [];
        acc.revenue += Number(s.revenue || 0);
        acc.cogs += Number(s.cogs || 0);
        acc.profit += Number(s.profit || 0);
        acc.shipping_charged += Number(s.shipping_charged || 0);
        acc.shipping_cost += Number(s.shipping_cost || 0);
        acc.discount += Number(s.discount || 0);
        acc.qty += sItems.reduce((q: number, i) => q + Number(i.quantity || 0), 0);
        acc.count += 1;
        return acc;
      },
      { revenue: 0, cogs: 0, profit: 0, shipping_charged: 0, shipping_cost: 0, discount: 0, qty: 0, count: 0 }
    );

    const start = (page - 1) * limit;
    const paginated = filtered.slice(start, start + limit);

    return NextResponse.json({
      sales: paginated,
      total: filtered.length,
      page,
      limit,
      totals,
    });
  } catch (err) {
    return financeErrorResponse(err);
  }
}

export async function POST(req: Request) {
  try {
    const actor = await requireFinanceAdmin();
    const body = await req.json();

    // Support bulk import (array of sales) or single sale
    const rows = Array.isArray(body?.bulk) ? body.bulk : [body];
    const created: unknown[] = [];
    const touchedSlugs: string[] = [];

    for (const rawRow of rows) {
      const parsed = createSaleSchema.safeParse(rawRow);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message || "Invalid sale payload" },
          { status: 400 }
        );
      }

      const d = parsed.data;
      const { data, error } = await supabaseAdmin.rpc("record_sale", {
        p_customer_name: d.customer_name,
        p_customer_phone: d.customer_phone ?? null,
        p_source: d.source,
        p_payment_method: d.payment_method,
        p_payment_status: d.payment_status,
        p_order_status: d.order_status,
        p_shipping_charged: d.shipping_charged,
        p_shipping_cost: d.shipping_cost,
        p_discount: d.discount,
        p_gst_amount: d.gst_amount,
        p_notes: d.notes ?? null,
        p_enquiry_id: d.enquiry_id ?? null,
        p_sale_date: d.sale_date ? new Date(d.sale_date).toISOString() : new Date().toISOString(),
        p_created_by: actor.actor,
        p_is_placeholder: d.is_placeholder,
        p_items: d.items,
      });

      if (error) throw new Error(error.message);
      created.push(data);

      // Mark linked enquiry as converted if enquiry_id provided
      if (d.enquiry_id) {
        await supabaseAdmin
          .from("enquiries")
          .update({ status: "converted" })
          .eq("id", d.enquiry_id)
          .then(() => { });
      }

      const itemIds = d.items.map((i) => i.product_id);
      const { data: slugRows } = await supabaseAdmin
        .from("products")
        .select("slug")
        .in("id", itemIds);
      for (const sr of slugRows || []) {
        if (sr.slug) touchedSlugs.push(String(sr.slug));
      }
    }

    revalidateStorefrontStock(touchedSlugs);

    return NextResponse.json({
      success: true,
      created: Array.isArray(body?.bulk) ? created : created[0],
    });
  } catch (err) {
    return financeErrorResponse(err);
  }
}

export async function PATCH(req: Request) {
  try {
    const actor = await requireFinanceAdmin();
    const body = await req.json();

    if (body?.action === "void") {
      const parsed = voidSaleSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message || "Invalid void request" },
          { status: 400 }
        );
      }

      const { data, error } = await supabaseAdmin.rpc("void_sale", {
        p_sale_id: parsed.data.id,
        p_reason: parsed.data.reason,
        p_actor: actor.actor,
      });
      if (error) throw new Error(error.message);

      revalidateStorefrontStock();
      return NextResponse.json({ success: true, result: data });
    }

    const parsed = updateSaleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid update payload" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const { data: existingSale } = await supabaseAdmin
      .from("sales")
      .select("*")
      .eq("id", d.id)
      .single();

    if (!existingSale) {
      return NextResponse.json({ error: "Sale not found" }, { status: 404 });
    }
    if (existingSale.voided_at) {
      return NextResponse.json({ error: "Voided sales cannot be edited" }, { status: 400 });
    }

    if (d.sale_item_id && d.quantity !== undefined) {
      const { error: qtyErr } = await supabaseAdmin.rpc("edit_sale_quantity", {
        p_sale_item_id: d.sale_item_id,
        p_new_quantity: d.quantity,
        p_actor: actor.actor,
      });
      if (qtyErr) throw new Error(qtyErr.message);
    }

    if (d.sale_item_id && d.selling_price !== undefined) {
      const { error: priceErr } = await supabaseAdmin
        .from("sale_items")
        .update({ selling_price: d.selling_price })
        .eq("id", d.sale_item_id);
      if (priceErr) throw new Error(priceErr.message);
    }

    const saleUpdates: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (d.customer_name !== undefined) saleUpdates.customer_name = d.customer_name;
    if (d.customer_phone !== undefined) saleUpdates.customer_phone = d.customer_phone;
    if (d.source !== undefined) saleUpdates.source = d.source;
    if (d.payment_method !== undefined) saleUpdates.payment_method = d.payment_method;
    if (d.payment_status !== undefined) saleUpdates.payment_status = d.payment_status;
    if (d.order_status !== undefined) saleUpdates.order_status = d.order_status;
    if (d.shipping_charged !== undefined) saleUpdates.shipping_charged = d.shipping_charged;
    if (d.shipping_cost !== undefined) saleUpdates.shipping_cost = d.shipping_cost;
    if (d.discount !== undefined) saleUpdates.discount = d.discount;
    if (d.notes !== undefined) saleUpdates.notes = d.notes;
    if (d.sale_date !== undefined) saleUpdates.sale_date = new Date(d.sale_date).toISOString();

    if (Object.keys(saleUpdates).length > 1) {
      const { error: upErr } = await supabaseAdmin
        .from("sales")
        .update(saleUpdates)
        .eq("id", d.id);
      if (upErr) throw new Error(upErr.message);
    }

    await logFinanceAudit({
      actor: actor.actor,
      action: "update_sale",
      entityType: "sale",
      entityId: String(existingSale.sale_code || d.id),
      oldValue: existingSale,
      newValue: d,
    });

    revalidateStorefrontStock();
    return NextResponse.json({ success: true });
  } catch (err) {
    return financeErrorResponse(err);
  }
}

