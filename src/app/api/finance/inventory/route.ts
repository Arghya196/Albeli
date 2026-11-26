import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/db";
import { requireFinanceAdmin } from "@/lib/finance-auth";
import { financeErrorResponse, logFinanceAudit, revalidateStorefrontStock } from "@/lib/finance-db";
import { addRestockSchema, adjustStockSchema, bulkInventorySchema } from "@/lib/zod-finance";

export async function GET(req: Request) {
  try {
    await requireFinanceAdmin();
    const { searchParams } = new URL(req.url);
    const productId = searchParams.get("historyFor");

    if (productId) {
      const [{ data: movements, error: mErr }, { data: restocks }] = await Promise.all([
        supabaseAdmin
          .from("stock_movements")
          .select("*")
          .eq("product_id", productId)
          .order("created_at", { ascending: false })
          .limit(100),
        supabaseAdmin
          .from("restocks")
          .select("*")
          .eq("product_id", productId)
          .order("restock_date", { ascending: false })
          .limit(50),
      ]);
      if (mErr) throw new Error(mErr.message);
      return NextResponse.json({ movements: movements || [], restocks: restocks || [] });
    }

    const { data: products, error: pErr } = await supabaseAdmin
      .from("products")
      .select("id, name, slug, sku, category, category_slug, primary_image, price, cost_price, packaging_cost, stock, low_stock_threshold, status")
      .order("category", { ascending: true })
      .order("name", { ascending: true });

    if (pErr) throw new Error(pErr.message);

    // Aggregate units sold (all time and last 30 days) from non-voided sales
    const { data: salesRows } = await supabaseAdmin
      .from("sales")
      .select("id, sale_date, payment_status, order_status, voided_at, sale_items(product_id, quantity)");

    const cutoff30d = Date.now() - 30 * 24 * 60 * 60 * 1000;
    const soldAllMap = new Map<string, number>();
    const sold30Map = new Map<string, number>();

    for (const s of salesRows || []) {
      if (s.voided_at || s.payment_status === "refunded" || s.order_status === "cancelled" || s.order_status === "returned") {
        continue;
      }
      const isRecent = new Date(String(s.sale_date)).getTime() >= cutoff30d;
      const items = Array.isArray(s.sale_items) ? s.sale_items : [];
      for (const it of items) {
        const pid = String(it.product_id);
        const qty = Number(it.quantity || 0);
        soldAllMap.set(pid, (soldAllMap.get(pid) || 0) + qty);
        if (isRecent) {
          sold30Map.set(pid, (sold30Map.get(pid) || 0) + qty);
        }
      }
    }

    const inventory = (products || []).map((p: Record<string, unknown>) => {
      const id = String(p.id);
      const stock = Number(p.stock || 0);
      const threshold = Number(p.low_stock_threshold ?? 3);
      const costPrice = Number(p.cost_price || 0);
      const price = Number(p.price || 0);
      const unitsSoldAll = soldAllMap.get(id) || 0;
      const unitsSold30d = sold30Map.get(id) || 0;
      const totalSupply = stock + unitsSoldAll;
      const sellThroughPct = totalSupply > 0 ? Math.round((unitsSoldAll / totalSupply) * 1000) / 10 : 0;

      const stockStatus: "in_stock" | "low" | "out" =
        stock <= 0 ? "out" : stock <= threshold ? "low" : "in_stock";

      return {
        ...p,
        stock,
        cost_price: costPrice,
        packaging_cost: Number(p.packaging_cost || 0),
        low_stock_threshold: threshold,
        price,
        stock_value: stock * costPrice,
        potential_revenue: stock * price,
        units_sold_all: unitsSoldAll,
        units_sold_30d: unitsSold30d,
        sell_through_pct: sellThroughPct,
        stock_status: stockStatus,
      };
    });

    return NextResponse.json({ inventory });
  } catch (err) {
    return financeErrorResponse(err);
  }
}

export async function POST(req: Request) {
  try {
    const actor = await requireFinanceAdmin();
    const body = await req.json();

    if (body?.action === "restock") {
      const parsed = addRestockSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message || "Invalid restock payload" },
          { status: 400 }
        );
      }
      const d = parsed.data;
      const { data, error } = await supabaseAdmin.rpc("add_restock", {
        p_product_id: d.product_id,
        p_supplier: d.supplier,
        p_restock_date: d.restock_date || new Date().toISOString().slice(0, 10),
        p_quantity: d.quantity,
        p_unit_cost: d.unit_cost,
        p_notes: d.notes || "",
        p_actor: actor.actor,
      });
      if (error) throw new Error(error.message);

      const { data: prod } = await supabaseAdmin.from("products").select("slug").eq("id", d.product_id).single();
      revalidateStorefrontStock(prod?.slug ? [String(prod.slug)] : []);
      return NextResponse.json({ success: true, result: data });
    }

    if (body?.action === "adjust") {
      const parsed = adjustStockSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message || "Invalid stock adjustment" },
          { status: 400 }
        );
      }
      const d = parsed.data;
      const { data, error } = await supabaseAdmin.rpc("adjust_stock", {
        p_product_id: d.product_id,
        p_change: d.change,
        p_reason: d.reason,
        p_note: d.note || "",
        p_reference_id: null,
        p_actor: actor.actor,
      });
      if (error) throw new Error(error.message);

      const { data: prod } = await supabaseAdmin.from("products").select("slug").eq("id", d.product_id).single();
      revalidateStorefrontStock(prod?.slug ? [String(prod.slug)] : []);
      return NextResponse.json({ success: true, result: data });
    }

    if (body?.action === "bulk") {
      const parsed = bulkInventorySchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message || "Invalid bulk inventory request" },
          { status: 400 }
        );
      }
      const d = parsed.data;
      const touchedSlugs: string[] = [];

      for (const pid of d.product_ids) {
        if (d.add_units && d.add_units !== 0) {
          const { error: adjErr } = await supabaseAdmin.rpc("adjust_stock", {
            p_product_id: pid,
            p_change: d.add_units,
            p_reason: d.reason,
            p_note: d.note,
            p_reference_id: null,
            p_actor: actor.actor,
          });
          if (adjErr) throw new Error(adjErr.message);
        }

        if (d.price_percent_change && d.price_percent_change !== 0) {
          const { data: prod } = await supabaseAdmin
            .from("products")
            .select("price, slug")
            .eq("id", pid)
            .single();
          if (prod) {
            const newPrice = Math.max(
              0,
              Math.round(Number(prod.price) * (1 + d.price_percent_change / 100))
            );
            await supabaseAdmin
              .from("products")
              .update({ price: newPrice, updated_at: new Date().toISOString() })
              .eq("id", pid);
            await logFinanceAudit({
              actor: actor.actor,
              action: "bulk_price_change",
              entityType: "product",
              entityId: pid,
              oldValue: { price: prod.price },
              newValue: { price: newPrice },
            });
            if (prod.slug) touchedSlugs.push(String(prod.slug));
          }
        }
      }

      revalidateStorefrontStock(touchedSlugs);
      return NextResponse.json({ success: true, updated: d.product_ids.length });
    }

    return NextResponse.json({ error: "Unsupported inventory action" }, { status: 400 });
  } catch (err) {
    return financeErrorResponse(err);
  }
}

export async function PATCH(req: Request) {
  try {
    const actor = await requireFinanceAdmin();
    const body = await req.json();
    const { product_id, cost_price, packaging_cost, low_stock_threshold, price } = body || {};

    if (!product_id) {
      return NextResponse.json({ error: "product_id is required" }, { status: 400 });
    }

    const { data: oldProd } = await supabaseAdmin
      .from("products")
      .select("id, slug, price, cost_price, packaging_cost, low_stock_threshold")
      .eq("id", product_id)
      .single();

    if (!oldProd) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (cost_price !== undefined) {
      if (Number(cost_price) < 0) return NextResponse.json({ error: "Cost price cannot be negative" }, { status: 400 });
      updates.cost_price = Math.round(Number(cost_price));
    }
    if (packaging_cost !== undefined) {
      if (Number(packaging_cost) < 0) return NextResponse.json({ error: "Packaging cost cannot be negative" }, { status: 400 });
      updates.packaging_cost = Math.round(Number(packaging_cost));
    }
    if (low_stock_threshold !== undefined) {
      if (Number(low_stock_threshold) < 0) return NextResponse.json({ error: "Threshold cannot be negative" }, { status: 400 });
      updates.low_stock_threshold = Math.round(Number(low_stock_threshold));
    }
    if (price !== undefined) {
      if (Number(price) < 0) return NextResponse.json({ error: "Price cannot be negative" }, { status: 400 });
      updates.price = Math.round(Number(price));
    }

    const { error } = await supabaseAdmin.from("products").update(updates).eq("id", product_id);
    if (error) throw new Error(error.message);

    await logFinanceAudit({
      actor: actor.actor,
      action: "update_product_finance",
      entityType: "product",
      entityId: product_id,
      oldValue: oldProd,
      newValue: updates,
    });

    revalidateStorefrontStock(oldProd.slug ? [String(oldProd.slug)] : []);
    return NextResponse.json({ success: true });
  } catch (err) {
    return financeErrorResponse(err);
  }
}

