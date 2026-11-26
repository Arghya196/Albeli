// ═══════════════════════════════════════════════════════════════
// ALBELI — Finance Formulas, Formatting & Sheet Paste Helpers
import { getEffectivePriceAtDate } from "@/lib/sale-utils";
import type { ProductSale } from "@/lib/placeholder-data";
// All money amounts are INTEGER PAISE (₹1 = 100 paise).
// ═══════════════════════════════════════════════════════════════

export interface SaleItemSnapshot {
  product_id: string;
  product_name?: string;
  quantity: number;
  selling_price: number; // paise
  cost_price: number; // paise
  packaging_cost?: number; // paise
}

export interface SaleFinancialInput {
  items: SaleItemSnapshot[];
  discount: number; // paise
  shipping_charged: number; // paise
  shipping_cost: number; // paise
  payment_status?: "pending" | "paid" | "refunded";
  order_status?: "confirmed" | "shipped" | "delivered" | "cancelled" | "returned";
  voided_at?: string | null;
}

/**
 * Returns true if the sale should be excluded from Revenue / Profit totals.
 * Refunded, returned, cancelled, and voided sales are excluded automatically.
 */
export function isSaleExcludedFromTotals(sale: Pick<SaleFinancialInput, "payment_status" | "order_status" | "voided_at">): boolean {
  if (sale.voided_at) return true;
  if (sale.payment_status === "refunded") return true;
  if (sale.order_status === "cancelled" || sale.order_status === "returned") return true;
  return false;
}

/**
 * Revenue = sum(selling_price * qty) - discount + shipping_charged
 */
export function calcSaleRevenue(sale: Pick<SaleFinancialInput, "items" | "discount" | "shipping_charged">): number {
  const itemsSubtotal = sale.items.reduce(
    (sum, item) => sum + Math.round(item.selling_price) * Math.round(item.quantity),
    0
  );
  return itemsSubtotal - Math.round(sale.discount || 0) + Math.round(sale.shipping_charged || 0);
}

/**
 * COGS = sum(cost_price * qty) + sum(packaging_cost * qty)
 */
export function calcSaleCOGS(sale: Pick<SaleFinancialInput, "items">): number {
  return sale.items.reduce(
    (sum, item) =>
      sum +
      (Math.round(item.cost_price || 0) + Math.round(item.packaging_cost || 0)) *
      Math.round(item.quantity),
    0
  );
}

/**
 * Gross Profit = Revenue - COGS - shipping_cost
 */
export function calcSaleGrossProfit(sale: SaleFinancialInput): number {
  const revenue = calcSaleRevenue(sale);
  const cogs = calcSaleCOGS(sale);
  return revenue - cogs - Math.round(sale.shipping_cost || 0);
}

/**
 * Net Profit = Gross Profit - Expenses
 */
export function calcNetProfit(grossProfitPaise: number, expensesPaise: number): number {
  return Math.round(grossProfitPaise) - Math.round(expensesPaise);
}

/**
 * Gross Margin % = (profit / revenue) * 100 (rounded to 1 decimal place)
 */
export function calcMarginPercent(profitPaise: number, revenuePaise: number): number {
  if (revenuePaise <= 0) return 0;
  return Math.round((profitPaise / revenuePaise) * 1000) / 10;
}

/**
 * Weighted average cost after a restock:
 * newCost = round((existingStock * existingCost + addedQty * unitCost) / (existingStock + addedQty))
 */
export function calcWeightedAverageCost(
  existingStock: number,
  existingCostPaise: number,
  addedQty: number,
  unitCostPaise: number
): number {
  const safeExisting = Math.max(0, Math.round(existingStock));
  const safeQty = Math.max(0, Math.round(addedQty));
  const totalUnits = safeExisting + safeQty;
  if (totalUnits <= 0) return Math.max(0, Math.round(unitCostPaise));
  return Math.round(
    (safeExisting * Math.max(0, existingCostPaise) + safeQty * Math.max(0, unitCostPaise)) / totalUnits
  );
}

/**
 * Aggregate a list of sales and expenses into period totals.
 */
export function computeFinanceSummary(
  sales: SaleFinancialInput[],
  expenses: { amount: number }[]
) {
  let revenue = 0;
  let cogs = 0;
  let shippingCost = 0;
  let unitsSold = 0;
  let orders = 0;
  let pendingPayments = 0;

  for (const sale of sales) {
    if (isSaleExcludedFromTotals(sale)) continue;
    const rev = calcSaleRevenue(sale);
    const cost = calcSaleCOGS(sale);
    revenue += rev;
    cogs += cost;
    shippingCost += Math.round(sale.shipping_cost || 0);
    unitsSold += sale.items.reduce((s, i) => s + Math.round(i.quantity), 0);
    orders += 1;
    if (sale.payment_status === "pending") {
      pendingPayments += rev;
    }
  }

  const grossProfit = revenue - cogs - shippingCost;
  const totalExpenses = expenses.reduce((s, e) => s + Math.round(e.amount || 0), 0);
  const netProfit = calcNetProfit(grossProfit, totalExpenses);
  const grossMarginPct = calcMarginPercent(grossProfit, revenue);
  const aov = orders > 0 ? Math.round(revenue / orders) : 0;

  return {
    revenue,
    cogs,
    shippingCost,
    grossProfit,
    grossMarginPct,
    expenses: totalExpenses,
    netProfit,
    unitsSold,
    orders,
    aov,
    pendingPayments,
  };
}

/**
 * Format integer paise in Indian numbering style: ₹1,23,456 (or -₹1,23,456).
 */
export function formatINR(paise: number, showDecimals = false): string {
  const rupees = (paise || 0) / 100;
  const isNeg = rupees < 0;
  const abs = Math.abs(rupees);
  const formatted = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(abs);
  return isNeg ? `-${formatted}` : formatted;
}

/**
 * Format ISO timestamp in Indian Standard Time (IST).
 */
export function formatISTDate(iso: string | Date, includeTime = false): string {
  const date = typeof iso === "string" ? new Date(iso) : iso;
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    ...(includeTime ? { hour: "2-digit", minute: "2-digit" } : {}),
  }).format(date);
}

/**
 * Parse TSV/CSV rows pasted from Google Sheets or Excel.
 * Expected column order:
 * Date | Product Name or SKU | Qty | Selling Price (INR) | Discount (INR) | Customer | Source | Payment Method | Payment Status | Notes
 */
export interface ParsedPasteSaleRow {
  rowNumber: number;
  raw: string;
  date: string;
  productQuery: string;
  matchedProductId: string | null;
  matchedProductName: string | null;
  quantity: number;
  sellingPricePaise: number;
  discountPaise: number;
  customerName: string;
  source: "whatsapp" | "instagram" | "offline" | "website";
  paymentMethod: "UPI" | "cash" | "bank" | "COD";
  paymentStatus: "pending" | "paid" | "refunded";
  notes: string;
  error?: string;
}

export function parsePastedSalesRows(
  text: string,
  products: { id: string; name: string; sku: string; price: number; stock: number; sale?: ProductSale }[]
): ParsedPasteSaleRow[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) return [];

  // Skip header row if it looks like column titles
  const startIdx =
    lines[0].toLowerCase().includes("product") && lines[0].toLowerCase().includes("qty") ? 1 : 0;

  return lines.slice(startIdx).map((line, idx) => {
    const cols = line.includes("\t") ? line.split("\t") : line.split(",");
    const c = (i: number) => (cols[i] || "").trim();

    const dateStr = c(0) || new Date().toISOString().slice(0, 10);
    const productQuery = c(1);
    const qtyNum = Number(c(2) || 1);
    const priceInr = Number((c(3) || "").replace(/[₹,\s]/g, ""));
    const discountInr = Number((c(4) || "0").replace(/[₹,\s]/g, "")) || 0;
    const customerName = c(5) || "Walk-in / DM Guest";

    const rawSource = c(6).toLowerCase();
    const source: ParsedPasteSaleRow["source"] =
      rawSource === "whatsapp" || rawSource === "instagram" || rawSource === "offline" || rawSource === "website"
        ? rawSource
        : "instagram";

    const rawMethod = c(7).toUpperCase();
    const paymentMethod: ParsedPasteSaleRow["paymentMethod"] =
      rawMethod === "UPI"
        ? "UPI"
        : rawMethod === "CASH"
          ? "cash"
          : rawMethod === "BANK"
            ? "bank"
            : rawMethod === "COD"
              ? "COD"
              : "UPI";

    const rawStatus = c(8).toLowerCase();
    const paymentStatus: ParsedPasteSaleRow["paymentStatus"] =
      rawStatus === "pending" || rawStatus === "paid" || rawStatus === "refunded"
        ? rawStatus
        : "paid";

    const notes = c(9);

    const q = productQuery.toLowerCase();
    const matched = products.find(
      (p) => p.sku.toLowerCase() === q || p.name.toLowerCase() === q || p.name.toLowerCase().includes(q)
    );

    let error: string | undefined;
    if (!productQuery) error = "Missing product name or SKU";
    else if (!matched) error = `Product "${productQuery}" not found`;
    else if (!Number.isInteger(qtyNum) || qtyNum <= 0) error = "Qty must be a positive integer";
    else if (matched.stock < qtyNum) error = `Insufficient stock (avail: ${matched.stock})`;
    else if (Number.isNaN(priceInr) && !matched.price) error = "Invalid selling price";

    const sellingPricePaise =
      !Number.isNaN(priceInr) && priceInr > 0
        ? Math.round(priceInr * 100)
        : matched
          ? getEffectivePriceAtDate(matched, dateStr)
          : 0;

    return {
      rowNumber: idx + 1 + startIdx,
      raw: line,
      date: dateStr,
      productQuery,
      matchedProductId: matched?.id || null,
      matchedProductName: matched?.name || null,
      quantity: Number.isInteger(qtyNum) ? qtyNum : 1,
      sellingPricePaise,
      discountPaise: Math.max(0, Math.round(discountInr * 100)),
      customerName,
      source,
      paymentMethod,
      paymentStatus,
      notes,
      error,
    };
  });
}

