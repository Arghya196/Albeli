import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/db";
import { requireFinanceAdmin } from "@/lib/finance-auth";
import { financeErrorResponse } from "@/lib/finance-db";
import {
  calcMarginPercent,
  calcSaleGrossProfit,
  calcSaleRevenue,
  computeFinanceSummary,
  isSaleExcludedFromTotals,
} from "@/lib/finance-formulas";

function resolveRange(range: string, customFrom?: string | null, customTo?: string | null) {
  const now = new Date();
  const end = customTo ? new Date(`${customTo}T23:59:59.999Z`) : now;
  let start: Date;

  switch (range) {
    case "today": {
      start = new Date(now);
      start.setHours(0, 0, 0, 0);
      break;
    }
    case "7d": {
      start = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      break;
    }
    case "month": {
      start = new Date(now.getFullYear(), now.getMonth(), 1);
      break;
    }
    case "fy": {
      // Indian Financial Year: April 1 -> March 31
      const fyYear = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
      start = new Date(fyYear, 3, 1);
      break;
    }
    case "custom": {
      start = customFrom ? new Date(`${customFrom}T00:00:00.000Z`) : new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      break;
    }
    case "30d":
    default: {
      start = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      break;
    }
  }

  const durationMs = Math.max(24 * 60 * 60 * 1000, end.getTime() - start.getTime());
  const prevEnd = new Date(start.getTime() - 1);
  const prevStart = new Date(prevEnd.getTime() - durationMs);

  return { start, end, prevStart, prevEnd };
}

export async function GET(req: Request) {
  try {
    await requireFinanceAdmin();
    const { searchParams } = new URL(req.url);
    const range = searchParams.get("range") || "30d";
    const { start, end, prevStart, prevEnd } = resolveRange(
      range,
      searchParams.get("from"),
      searchParams.get("to")
    );

    const [{ data: allSales, error: sErr }, { data: allExpenses, error: eErr }, { data: products, error: pErr }] =
      await Promise.all([
        supabaseAdmin.from("sales").select("*, sale_items(*)").order("sale_date", { ascending: true }),
        supabaseAdmin.from("expenses").select("*").order("expense_date", { ascending: true }),
        supabaseAdmin
          .from("products")
          .select("id, name, slug, sku, category, price, cost_price, packaging_cost, stock, low_stock_threshold, status"),
      ]);

    if (sErr) throw new Error(sErr.message);
    if (eErr) throw new Error(eErr.message);
    if (pErr) throw new Error(pErr.message);

    const prodMap = new Map((products || []).map((p: Record<string, unknown>) => [String(p.id), p]));

    const toInput = (s: Record<string, unknown>) => ({
      items: (Array.isArray(s.sale_items) ? s.sale_items : []).map((i: Record<string, unknown>) => ({
        product_id: String(i.product_id),
        product_name: String(i.product_name),
        quantity: Number(i.quantity || 0),
        selling_price: Number(i.selling_price || 0),
        cost_price: Number(i.cost_price || 0),
        packaging_cost: Number(i.packaging_cost || 0),
      })),
      discount: Number(s.discount || 0),
      shipping_charged: Number(s.shipping_charged || 0),
      shipping_cost: Number(s.shipping_cost || 0),
      payment_status: s.payment_status as "pending" | "paid" | "refunded",
      order_status: s.order_status as "confirmed" | "shipped" | "delivered" | "cancelled" | "returned",
      voided_at: s.voided_at ? String(s.voided_at) : null,
    });

    const curSales = (allSales || []).filter((s) => {
      const t = new Date(String(s.sale_date)).getTime();
      return t >= start.getTime() && t <= end.getTime();
    });
    const prevSales = (allSales || []).filter((s) => {
      const t = new Date(String(s.sale_date)).getTime();
      return t >= prevStart.getTime() && t <= prevEnd.getTime();
    });

    const curExpenses = (allExpenses || []).filter((e) => {
      const t = new Date(`${String(e.expense_date)}T12:00:00Z`).getTime();
      return t >= start.getTime() && t <= end.getTime();
    });
    const prevExpenses = (allExpenses || []).filter((e) => {
      const t = new Date(`${String(e.expense_date)}T12:00:00Z`).getTime();
      return t >= prevStart.getTime() && t <= prevEnd.getTime();
    });

    const current = computeFinanceSummary(curSales.map(toInput), curExpenses);
    const previous = computeFinanceSummary(prevSales.map(toInput), prevExpenses);

    // Inventory value
    const inventoryValue = (products || []).reduce(
      (sum, p) => sum + Math.max(0, Number(p.stock || 0)) * Number(p.cost_price || 0),
      0
    );

    // Daily series (revenue vs profit)
    const dailyMap = new Map<string, { date: string; revenue: number; profit: number }>();
    const productPerfMap = new Map<string, { id: string; name: string; units: number; revenue: number; profit: number }>();
    const categoryPerfMap = new Map<string, { category: string; revenue: number; profit: number; units: number }>();
    const sourcePerfMap = new Map<string, { source: string; revenue: number; orders: number }>();
    const soldProductIds30d = new Set<string>();
    const threeDaysAgo = Date.now() - 3 * 24 * 60 * 60 * 1000;

    for (const s of curSales) {
      const input = toInput(s);
      if (isSaleExcludedFromTotals(input)) continue;

      const rev = calcSaleRevenue(input);
      const prof = calcSaleGrossProfit(input);
      const dayKey = new Date(String(s.sale_date)).toISOString().slice(0, 10);
      const day = dailyMap.get(dayKey) || { date: dayKey, revenue: 0, profit: 0 };
      day.revenue += rev;
      day.profit += prof;
      dailyMap.set(dayKey, day);

      const srcKey = String(s.source || "instagram");
      const src = sourcePerfMap.get(srcKey) || { source: srcKey, revenue: 0, orders: 0 };
      src.revenue += rev;
      src.orders += 1;
      sourcePerfMap.set(srcKey, src);

      const itemGrossSubtotal = input.items.reduce((acc, i) => acc + i.selling_price * i.quantity, 0) || 1;
      for (const it of input.items) {
        soldProductIds30d.add(it.product_id);
        const share = (it.selling_price * it.quantity) / itemGrossSubtotal;
        const itemRev = Math.round(rev * share);
        const itemCogs = (it.cost_price + (it.packaging_cost || 0)) * it.quantity;
        const itemProf = itemRev - itemCogs - Math.round(input.shipping_cost * share);

        const pp = productPerfMap.get(it.product_id) || {
          id: it.product_id,
          name: it.product_name || it.product_id,
          units: 0,
          revenue: 0,
          profit: 0,
        };
        pp.units += it.quantity;
        pp.revenue += itemRev;
        pp.profit += itemProf;
        productPerfMap.set(it.product_id, pp);

        const catName = String(prodMap.get(it.product_id)?.category || "Uncategorized");
        const cp = categoryPerfMap.get(catName) || { category: catName, revenue: 0, profit: 0, units: 0 };
        cp.revenue += itemRev;
        cp.profit += itemProf;
        cp.units += it.quantity;
        categoryPerfMap.set(catName, cp);
      }
    }

    const expenseByCatMap = new Map<string, number>();
    for (const e of curExpenses) {
      const cat = String(e.category || "other");
      expenseByCatMap.set(cat, (expenseByCatMap.get(cat) || 0) + Number(e.amount || 0));
    }

    // Alerts
    const lowStockAlerts = (products || [])
      .filter((p) => Number(p.stock || 0) > 0 && Number(p.stock || 0) <= Number(p.low_stock_threshold ?? 3))
      .map((p) => ({ id: p.id, name: p.name, stock: p.stock, threshold: p.low_stock_threshold ?? 3 }));

    const outOfStockAlerts = (products || [])
      .filter((p) => Number(p.stock || 0) <= 0)
      .map((p) => ({ id: p.id, name: p.name }));

    const lowMarginAlerts = (products || [])
      .map((p) => {
        const price = Number(p.price || 0);
        const cost = Number(p.cost_price || 0) + Number(p.packaging_cost || 0);
        const margin = calcMarginPercent(price - cost, price);
        return { id: p.id, name: p.name, price, cost, margin };
      })
      .filter((p) => p.price > 0 && p.cost > 0 && p.margin < 15);

    const overduePendingAlerts = (allSales || [])
      .filter((s) => !s.voided_at && s.payment_status === "pending" && new Date(String(s.sale_date)).getTime() < threeDaysAgo)
      .map((s) => ({
        id: s.id,
        sale_code: s.sale_code,
        customer_name: s.customer_name,
        sale_date: s.sale_date,
        revenue: calcSaleRevenue(toInput(s)),
      }));

    const slowMovers = (products || [])
      .filter((p) => Number(p.stock || 0) > 0 && !soldProductIds30d.has(String(p.id)))
      .slice(0, 8)
      .map((p) => ({ id: p.id, name: p.name, stock: p.stock }));

    const hasSampleData =
      (allSales || []).some((s) => s.is_placeholder) ||
      (allExpenses || []).some((e) => e.is_placeholder);

    return NextResponse.json({
      current: { ...current, inventoryValue },
      previous,
      charts: {
        daily: Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date)),
        bestSelling: Array.from(productPerfMap.values()).sort((a, b) => b.units - a.units).slice(0, 6),
        mostProfitable: Array.from(productPerfMap.values()).sort((a, b) => b.profit - a.profit).slice(0, 6),
        byCategory: Array.from(categoryPerfMap.values()).sort((a, b) => b.revenue - a.revenue),
        bySource: Array.from(sourcePerfMap.values()).sort((a, b) => b.revenue - a.revenue),
        expensesByCategory: Array.from(expenseByCatMap.entries()).map(([category, amount]) => ({ category, amount })),
        stockHealth: {
          inStock: (products || []).filter((p) => Number(p.stock || 0) > Number(p.low_stock_threshold ?? 3)).length,
          lowStock: lowStockAlerts.length,
          outOfStock: outOfStockAlerts.length,
        },
      },
      alerts: {
        lowStock: lowStockAlerts,
        outOfStock: outOfStockAlerts,
        lowMargin: lowMarginAlerts,
        overduePending: overduePendingAlerts,
        slowMovers,
      },
      hasSampleData,
    });
  } catch (err) {
    return financeErrorResponse(err);
  }
}

