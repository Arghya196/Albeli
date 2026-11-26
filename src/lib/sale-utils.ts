// ═══════════════════════════════════════════════════════════
// ALBELI — Sale / Discount Utilities
// Pure helpers to compute effective prices considering
// time-bound sales on products. All money in INTEGER PAISE.
// ═══════════════════════════════════════════════════════════

import type { PlaceholderProduct, ProductSale } from "@/lib/placeholder-data";

/**
 * Returns true if a sale is currently active (between startDate and endDate).
 * Dates are compared as IST calendar days.
 */
export function isSaleActive(sale?: ProductSale, atDate?: Date | string | null): boolean {
  return isSaleActiveAtDate(sale, atDate === undefined ? new Date() : atDate);
}

/**
 * Returns true if a sale is active on a given date (Date or YYYY-MM-DD string).
 * Pass `null` during SSR/prerender to avoid calling `new Date()`.
 */
export function isSaleActiveAtDate(sale?: ProductSale, atDate: Date | string | null = new Date()): boolean {
  if (!atDate || !sale || !sale.enabled || !sale.startDate || !sale.endDate) return false;
  const ref = typeof atDate === "string" ? parseISTDate(atDate.slice(0, 10)) : atDate;
  const start = parseISTDate(sale.startDate);
  const end = parseISTDate(sale.endDate, true); // end of day
  return ref >= start && ref <= end;
}

/**
 * Parse a "YYYY-MM-DD" string as IST midnight (start of day).
 * If `endOfDay` is true, sets time to 23:59:59.999 IST.
 */
function parseISTDate(dateStr: string, endOfDay = false): Date {
  const clean = dateStr.trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return new Date(NaN);
  return new Date(`${clean}T${endOfDay ? "23:59:59.999" : "00:00:00.000"}+05:30`);
}

/**
 * Returns the effective selling price for a product, considering active sales.
 * - If a sale is active → sale.salePricePaise
 * - Otherwise → product.price (the normal selling price)
 */
export function getEffectivePrice(product: PlaceholderProduct, atDate?: Date | string | null): number {
  return getEffectivePriceAtDate(product, atDate === undefined ? new Date() : atDate);
}

/**
 * Returns the effective selling price for a product on a specific date.
 * Pass `null` during SSR/prerender to avoid calling `new Date()`.
 */
export function getEffectivePriceAtDate(
  product: Pick<PlaceholderProduct, "price" | "sale">,
  atDate: Date | string | null = new Date()
): number {
  if (isSaleActiveAtDate(product.sale, atDate) && product.sale && product.sale.salePricePaise > 0) {
    return product.sale.salePricePaise;
  }
  return product.price;
}

/**
 * Returns the "compare at" / MRP price to show as strikethrough.
 * When a sale is active the original price becomes the MRP.
 * When no sale, uses the existing compareAtPrice.
 */
export function getEffectiveCompareAt(product: PlaceholderProduct, atDate?: Date | string | null): number | null {
  const ref = atDate === undefined ? new Date() : atDate;
  if (isSaleActiveAtDate(product.sale, ref)) {
    // The original price or the original compareAtPrice (whichever is higher)
    return Math.max(product.price, product.compareAtPrice || 0);
  }
  return product.compareAtPrice || null;
}

/**
 * Returns the sale label (e.g. "Diwali Sale") or "SALE" if no custom label.
 */
export function getSaleLabel(product: PlaceholderProduct, atDate?: Date | string | null): string | null {
  const ref = atDate === undefined ? new Date() : atDate;
  if (!isSaleActiveAtDate(product.sale, ref)) return null;
  return product.sale!.label?.trim() || "SALE";
}

/**
 * Returns the discount percentage for display.
 */
export function getSaleDiscountPercent(product: PlaceholderProduct, atDate?: Date | string | null): number {
  const ref = atDate === undefined ? new Date() : atDate;
  if (!isSaleActiveAtDate(product.sale, ref)) {
    // Use compareAtPrice for non-sale discount
    if (product.compareAtPrice && product.compareAtPrice > product.price) {
      return Math.round(((product.compareAtPrice - product.price) / product.compareAtPrice) * 100);
    }
    return 0;
  }
  const originalPrice = Math.max(product.price, product.compareAtPrice || 0);
  if (originalPrice <= 0) return 0;
  return Math.round(((originalPrice - product.sale!.salePricePaise) / originalPrice) * 100);
}

/**
 * Returns remaining days for the sale. 0 if not active.
 */
export function getSaleRemainingDays(sale?: ProductSale, atDate?: Date | string | null): number {
  const ref = atDate === undefined ? new Date() : atDate;
  if (!ref || !sale || !isSaleActiveAtDate(sale, ref)) return 0;
  const end = parseISTDate(sale.endDate, true);
  const now = typeof ref === "string" ? parseISTDate(ref.slice(0, 10)) : ref;
  const diff = end.getTime() - now.getTime();
  return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
}

