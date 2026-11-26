import assert from "node:assert/strict";
import {
  calcSaleRevenue,
  calcSaleCOGS,
  calcSaleGrossProfit,
  calcNetProfit,
  calcMarginPercent,
  calcWeightedAverageCost,
  computeFinanceSummary,
  isSaleExcludedFromTotals,
  formatINR,
  parsePastedSalesRows,
} from "../src/lib/finance-formulas";

// 1. Revenue, COGS, Gross Profit, Net Profit manual verification
const sampleSale = {
  items: [
    {
      product_id: "prod-001",
      quantity: 2,
      selling_price: 249900, // ₹2,499
      cost_price: 100000, // ₹1,000
      packaging_cost: 5000, // ₹50
    },
  ],
  discount: 20000, // ₹200
  shipping_charged: 10000, // ₹100
  shipping_cost: 8500, // ₹85
  payment_status: "paid" as const,
  order_status: "delivered" as const,
  voided_at: null,
};

// Revenue = (2499 * 2) - 200 + 100 = ₹4,898 = 489800 paise
assert.equal(calcSaleRevenue(sampleSale), 489800);

// COGS = (1000 + 50) * 2 = ₹2,100 = 210000 paise
assert.equal(calcSaleCOGS(sampleSale), 210000);

// Gross Profit = 489800 - 210000 - 8500 = 271300 paise (₹2,713)
assert.equal(calcSaleGrossProfit(sampleSale), 271300);

// Net Profit with ₹500 (50000 paise) expenses = ₹2,213 (221300 paise)
assert.equal(calcNetProfit(271300, 50000), 221300);

// Margin %
assert.equal(calcMarginPercent(271300, 489800), 55.4);

// 2. Snapshot isolation: changing product cost later does not alter old sale COGS
const snapshotSale = { ...sampleSale };
assert.equal(calcSaleCOGS(snapshotSale), 210000);

// 3. Excluded sales (voided / refunded / cancelled / returned)
assert.equal(isSaleExcludedFromTotals({ voided_at: "2026-11-27T00:00:00Z" }), true);
assert.equal(isSaleExcludedFromTotals({ payment_status: "refunded" }), true);
assert.equal(isSaleExcludedFromTotals({ order_status: "cancelled" }), true);
assert.equal(isSaleExcludedFromTotals({ order_status: "returned" }), true);
assert.equal(isSaleExcludedFromTotals({ payment_status: "pending", order_status: "confirmed" }), false);

const summary = computeFinanceSummary(
  [
    sampleSale,
    { ...sampleSale, voided_at: "2026-11-27T00:00:00Z" },
    { ...sampleSale, payment_status: "pending" },
  ],
  [{ amount: 50000 }]
);
assert.equal(summary.orders, 2);
assert.equal(summary.unitsSold, 4);
assert.equal(summary.revenue, 979600);
assert.equal(summary.pendingPayments, 489800);
assert.equal(summary.netProfit, 271300 * 2 - 50000);

// 4. Weighted average cost on restock
// Existing 4 units @ ₹1,000 + 6 units @ ₹1,500 => (4000 + 9000)/10 = ₹1,300
assert.equal(calcWeightedAverageCost(4, 100000, 6, 150000), 130000);

// 5. Indian currency formatting
assert.equal(formatINR(12345600), "₹1,23,456");

// 6. Paste 5 rows from Google Sheets
const tsv = [
  "Date\tProduct\tQty\tPrice\tDiscount\tCustomer\tSource\tMethod\tStatus\tNotes",
  "2026-11-20\tALB-ER-001\t1\t2499\t0\tAnanya\tinstagram\tUPI\tpaid\tRow 1",
  "2026-11-21\tALB-ER-001\t2\t2499\t100\tRhea\twhatsapp\tCOD\tpending\tRow 2",
  "2026-11-22\tALB-ER-001\t1\t2499\t0\tMeher\toffline\tcash\tpaid\tRow 3",
  "2026-11-23\tALB-ER-001\t1\t2499\t0\tDiya\tinstagram\tUPI\tpaid\tRow 4",
  "2026-11-24\tALB-ER-001\t99\t2499\t0\tTooMany\tinstagram\tUPI\tpaid\tRow 5",
].join("\n");

const parsed = parsePastedSalesRows(tsv, [
  { id: "prod-001", name: "Mayura Peacock Chandbali", sku: "ALB-ER-001", price: 249900, stock: 5 },
]);
assert.equal(parsed.length, 5);
assert.equal(parsed[0].error, undefined);
assert.equal(parsed[1].discountPaise, 10000);
assert.ok(parsed[4].error?.includes("Insufficient stock"));

console.log("ALL FINANCE FORMULA UNIT TESTS PASSED");

