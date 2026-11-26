import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/db";
import { requireFinanceAdmin } from "@/lib/finance-auth";
import { financeErrorResponse } from "@/lib/finance-db";
import {
  calcMarginPercent,
  calcSaleCOGS,
  calcSaleGrossProfit,
  calcSaleRevenue,
  isSaleExcludedFromTotals,
} from "@/lib/finance-formulas";

export async function GET(req: Request) {
  try {
    await requireFinanceAdmin();
    const { searchParams } = new URL(req.url);
    const monthParam = searchParams.get("month"); // YYYY-MM optional

    const [{ data: sales, error: sErr }, { data: expenses, error: eErr }, { data: products, error: pErr }] =
      await Promise.all([
        supabaseAdmin.from("sales").select("*, sale_items(*)").order("sale_date", { ascending: false }),
        supabaseAdmin.from("expenses").select("*").order("expense_date", { ascending: false }),
        supabaseAdmin.from("products").select("id, name, sku, category, stock, cost_price, price"),
      ]);

    if (sErr) throw new Error(sErr.message);
    if (eErr) throw new Error(eErr.message);
    if (pErr) throw new Error(pErr.message);

    const prodMap = new Map((products || []).map((p: Record<string, unknown>) => [String(p.id), p]));

    const monthlyMap = new Map<
      string,
      { month: string; revenue: number; cogs: number; shippingCost: number; grossProfit: number; expenses: number; netProfit: number; orders: number; gst: number }
    >();
    const productMap = new Map<string, { name: string; sku: string; units: number; revenue: number; cogs: number; profit: number }>();
    const categoryMap = new Map<string, { category: string; units: number; revenue: number; profit: number }>();
    const customerMap = new Map<string, { customer: string; phone: string; orders: number; revenue: number }>();
    const dayOfWeekMap = new Map<string, { day: string; revenue: number; orders: number }>();
    const pendingPayments: { sale_code: string; customer_name: string; customer_phone: string | null; sale_date: string; amount: number }[] = [];

    for (const s of sales || []) {
      const monthKey = String(s.sale_date).slice(0, 7);
      if (monthParam && monthKey !== monthParam) continue;

      const items = (Array.isArray(s.sale_items) ? s.sale_items : []).map((i: Record<string, unknown>) => ({
        product_id: String(i.product_id),
        product_name: String(i.product_name),
        quantity: Number(i.quantity || 0),
        selling_price: Number(i.selling_price || 0),
        cost_price: Number(i.cost_price || 0),
        packaging_cost: Number(i.packaging_cost || 0),
      }));

      const saleInput = {
        items,
        discount: Number(s.discount || 0),
        shipping_charged: Number(s.shipping_charged || 0),
        shipping_cost: Number(s.shipping_cost || 0),
        payment_status: s.payment_status as "pending" | "paid" | "refunded",
        order_status: s.order_status as "confirmed" | "shipped" | "delivered" | "cancelled" | "returned",
        voided_at: s.voided_at ? String(s.voided_at) : null,
      };

      if (isSaleExcludedFromTotals(saleInput)) continue;

      const rev = calcSaleRevenue(saleInput);
      const cogs = calcSaleCOGS(saleInput);
      const gp = calcSaleGrossProfit(saleInput);

      const m = monthlyMap.get(monthKey) || {
        month: monthKey,
        revenue: 0,
        cogs: 0,
        shippingCost: 0,
        grossProfit: 0,
        expenses: 0,
        netProfit: 0,
        orders: 0,
        gst: 0,
      };
      m.revenue += rev;
      m.cogs += cogs;
      m.shippingCost += saleInput.shipping_cost;
      m.grossProfit += gp;
      m.orders += 1;
      m.gst += Number(s.gst_amount || 0);
      monthlyMap.set(monthKey, m);

      if (s.payment_status === "pending") {
        pendingPayments.push({
          sale_code: String(s.sale_code),
          customer_name: String(s.customer_name || "Guest"),
          customer_phone: s.customer_phone ? String(s.customer_phone) : null,
          sale_date: String(s.sale_date),
          amount: rev,
        });
      }

      const custKey = `${String(s.customer_name || "Guest").toLowerCase()}::${String(s.customer_phone || "")}`;
      const cust = customerMap.get(custKey) || {
        customer: String(s.customer_name || "Guest"),
        phone: String(s.customer_phone || ""),
        orders: 0,
        revenue: 0,
      };
      cust.orders += 1;
      cust.revenue += rev;
      customerMap.set(custKey, cust);

      const dayName = new Intl.DateTimeFormat("en-IN", {
        timeZone: "Asia/Kolkata",
        weekday: "long",
      }).format(new Date(String(s.sale_date)));
      const dow = dayOfWeekMap.get(dayName) || { day: dayName, revenue: 0, orders: 0 };
      dow.revenue += rev;
      dow.orders += 1;
      dayOfWeekMap.set(dayName, dow);

      const subtotal = items.reduce((sum: number, i: { selling_price: number; quantity: number }) => sum + i.selling_price * i.quantity, 0) || 1;
      for (const it of items) {
        const share = (it.selling_price * it.quantity) / subtotal;
        const itemRev = Math.round(rev * share);
        const itemCogs = (it.cost_price + (it.packaging_cost || 0)) * it.quantity;
        const itemProf = itemRev - itemCogs - Math.round(saleInput.shipping_cost * share);

        const pInfo = prodMap.get(it.product_id);
        const pm = productMap.get(it.product_id) || {
          name: it.product_name,
          sku: String(pInfo?.sku || ""),
          units: 0,
          revenue: 0,
          cogs: 0,
          profit: 0,
        };
        pm.units += it.quantity;
        pm.revenue += itemRev;
        pm.cogs += itemCogs;
        pm.profit += itemProf;
        productMap.set(it.product_id, pm);

        const cat = String(pInfo?.category || "Uncategorized");
        const cm = categoryMap.get(cat) || { category: cat, units: 0, revenue: 0, profit: 0 };
        cm.units += it.quantity;
        cm.revenue += itemRev;
        cm.profit += itemProf;
        categoryMap.set(cat, cm);
      }
    }

    for (const e of expenses || []) {
      const monthKey = String(e.expense_date).slice(0, 7);
      if (monthParam && monthKey !== monthParam) continue;
      const m = monthlyMap.get(monthKey) || {
        month: monthKey,
        revenue: 0,
        cogs: 0,
        shippingCost: 0,
        grossProfit: 0,
        expenses: 0,
        netProfit: 0,
        orders: 0,
        gst: 0,
      };
      m.expenses += Number(e.amount || 0);
      monthlyMap.set(monthKey, m);
    }

    const monthlyPnl = Array.from(monthlyMap.values())
      .map((m) => ({
        ...m,
        netProfit: m.grossProfit - m.expenses,
        marginPct: calcMarginPercent(m.grossProfit, m.revenue),
      }))
      .sort((a, b) => b.month.localeCompare(a.month));

    const stockValuation = (products || []).map((p: Record<string, unknown>) => ({
      name: String(p.name),
      sku: String(p.sku || ""),
      category: String(p.category || ""),
      stock: Number(p.stock || 0),
      cost_price: Number(p.cost_price || 0),
      stock_value: Math.max(0, Number(p.stock || 0)) * Number(p.cost_price || 0),
      retail_value: Math.max(0, Number(p.stock || 0)) * Number(p.price || 0),
    }));

    return NextResponse.json({
      monthlyPnl,
      byProduct: Array.from(productMap.values()).sort((a, b) => b.profit - a.profit),
      byCategory: Array.from(categoryMap.values()).sort((a, b) => b.revenue - a.revenue),
      byCustomer: Array.from(customerMap.values()).sort((a, b) => b.revenue - a.revenue),
      bestDays: Array.from(dayOfWeekMap.values()).sort((a, b) => b.revenue - a.revenue),
      stockValuation,
      pendingPayments,
    });
  } catch (err) {
    return financeErrorResponse(err);
  }
}

