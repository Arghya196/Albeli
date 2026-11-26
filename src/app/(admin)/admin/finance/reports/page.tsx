"use client";

import { useCallback, useEffect, useState } from "react";
import { Download, Loader2, Printer } from "lucide-react";
import { useAdminStore } from "@/lib/store/adminStore";
import { formatINR, formatISTDate } from "@/lib/finance-formulas";

interface ReportsResponse {
  monthlyPnl: {
    month: string;
    revenue: number;
    cogs: number;
    shippingCost: number;
    grossProfit: number;
    expenses: number;
    netProfit: number;
    marginPct: number;
    orders: number;
    gst: number;
  }[];
  byProduct: { name: string; sku: string; units: number; revenue: number; cogs: number; profit: number }[];
  byCategory: { category: string; units: number; revenue: number; profit: number }[];
  byCustomer: { customer: string; phone: string; orders: number; revenue: number }[];
  bestDays: { day: string; revenue: number; orders: number }[];
  stockValuation: { name: string; sku: string; category: string; stock: number; cost_price: number; stock_value: number; retail_value: number }[];
  pendingPayments: { sale_code: string; customer_name: string; customer_phone: string | null; sale_date: string; amount: number }[];
}

export default function FinanceReportsPage() {
  const { settings } = useAdminStore();
  const [data, setData] = useState<ReportsResponse | null>(null);
  const [month, setMonth] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (month) params.set("month", month);
      const res = await fetch(`/api/finance/reports?${params.toString()}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not load reports");
      setData(json);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load reports");
    } finally {
      setLoading(false);
    }
  }, [month]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const exportPnlCsv = () => {
    if (!data) return;
    const headers = ["Month", "Orders", "Revenue INR", "COGS INR", "Courier INR", "Gross Profit INR", "Expenses INR", "Net Profit INR", "Margin %"];
    const lines = data.monthlyPnl.map((m) => [
      m.month,
      m.orders,
      (m.revenue / 100).toFixed(2),
      (m.cogs / 100).toFixed(2),
      (m.shippingCost / 100).toFixed(2),
      (m.grossProfit / 100).toFixed(2),
      (m.expenses / 100).toFixed(2),
      (m.netProfit / 100).toFixed(2),
      m.marginPct,
    ]);
    const csv = "data:text/csv;charset=utf-8," + [headers.join(","), ...lines.map((l) => l.join(","))].join("\n");
    const a = document.createElement("a");
    a.href = encodeURI(csv);
    a.download = `albeli_pnl_${month || "all"}.csv`;
    a.click();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 print:hidden">
        <div>
          <h1 className="font-display text-3xl text-[#1E1A1A] font-normal">Financial Reports</h1>
          <p className="text-xs font-sans text-[#1E1A1A]/60">
            Monthly P&amp;L, product/category/customer breakdown, stock valuation, and pending payments.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs font-sans">
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="px-3 py-2 bg-white border border-[#4A0612]/20 rounded-sm"
          />
          <button
            type="button"
            onClick={exportPnlCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-[#4A0612]/20 rounded-sm hover:bg-[#FBF6EE]"
          >
            <Download className="w-3.5 h-3.5 text-[#6B1F2E]" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#4A0612] text-[#FCEDEA] rounded-sm font-semibold uppercase tracking-wider"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print / PDF</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-sm text-xs text-red-700">{error}</div>
      )}

      {loading || !data ? (
        <div className="flex items-center justify-center py-12 text-xs text-[#1E1A1A]/60">
          <Loader2 className="w-5 h-5 animate-spin mr-2 text-[#6B1F2E]" /> Generating reports...
        </div>
      ) : (
        <div className="space-y-6">
          {/* Monthly P&L */}
          <section className="bg-white p-5 rounded-sm border border-[#4A0612]/15 space-y-3">
            <h2 className="font-display text-xl text-[#1E1A1A]">Monthly Profit &amp; Loss</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs font-sans border-collapse">
                <thead>
                  <tr className="bg-[#FBF6EE] border-b border-[#4A0612]/15 text-[10px] uppercase tracking-wider">
                    <th className="p-2.5">Month</th>
                    <th className="p-2.5">Orders</th>
                    <th className="p-2.5">Revenue</th>
                    <th className="p-2.5">COGS</th>
                    <th className="p-2.5">Courier</th>
                    <th className="p-2.5">Gross Profit</th>
                    <th className="p-2.5">Expenses</th>
                    <th className="p-2.5">Net Profit</th>
                    {settings.gstEnabled && <th className="p-2.5">GST ({settings.gstPercent || 3}%)</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#4A0612]/5">
                  {data.monthlyPnl.map((m) => (
                    <tr key={m.month}>
                      <td className="p-2.5 font-mono font-semibold">{m.month}</td>
                      <td className="p-2.5 font-mono">{m.orders}</td>
                      <td className="p-2.5 font-mono">{formatINR(m.revenue)}</td>
                      <td className="p-2.5 font-mono">{formatINR(m.cogs)}</td>
                      <td className="p-2.5 font-mono">{formatINR(m.shippingCost)}</td>
                      <td className="p-2.5 font-mono font-semibold text-[#4A0612]">{formatINR(m.grossProfit)} ({m.marginPct}%)</td>
                      <td className="p-2.5 font-mono">{formatINR(m.expenses)}</td>
                      <td className="p-2.5 font-mono font-bold text-emerald-800">{formatINR(m.netProfit)}</td>
                      {settings.gstEnabled && <td className="p-2.5 font-mono">{formatINR(m.gst)}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Product & Category Profit */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section className="bg-white p-5 rounded-sm border border-[#4A0612]/15 space-y-3">
              <h2 className="font-display text-xl">Product-wise Profit</h2>
              <div className="max-h-72 overflow-y-auto">
                <table className="w-full text-left text-xs font-sans">
                  <thead className="bg-[#FBF6EE] text-[10px] uppercase">
                    <tr>
                      <th className="p-2">Product</th>
                      <th className="p-2">Units</th>
                      <th className="p-2">Revenue</th>
                      <th className="p-2">Profit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#4A0612]/5">
                    {data.byProduct.map((p) => (
                      <tr key={p.name}>
                        <td className="p-2 truncate max-w-[160px]">{p.name}</td>
                        <td className="p-2 font-mono">{p.units}</td>
                        <td className="p-2 font-mono">{formatINR(p.revenue)}</td>
                        <td className="p-2 font-mono font-semibold text-emerald-700">{formatINR(p.profit)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="bg-white p-5 rounded-sm border border-[#4A0612]/15 space-y-3">
              <h2 className="font-display text-xl">Category-wise &amp; Best Days</h2>
              <table className="w-full text-left text-xs font-sans">
                <thead className="bg-[#FBF6EE] text-[10px] uppercase">
                  <tr>
                    <th className="p-2">Category</th>
                    <th className="p-2">Units</th>
                    <th className="p-2">Revenue</th>
                    <th className="p-2">Profit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#4A0612]/5">
                  {data.byCategory.map((c) => (
                    <tr key={c.category}>
                      <td className="p-2 font-medium">{c.category}</td>
                      <td className="p-2 font-mono">{c.units}</td>
                      <td className="p-2 font-mono">{formatINR(c.revenue)}</td>
                      <td className="p-2 font-mono font-semibold text-emerald-700">{formatINR(c.profit)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="pt-3 border-t border-[#4A0612]/10">
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#6B1F2E] mb-2">Best Days</h3>
                <div className="flex flex-wrap gap-2 text-xs font-sans">
                  {data.bestDays.map((d) => (
                    <span key={d.day} className="px-2.5 py-1 bg-[#FBF6EE] border border-[#4A0612]/15 rounded-xs">
                      {d.day}: {formatINR(d.revenue)} ({d.orders})
                    </span>
                  ))}
                </div>
              </div>
            </section>
          </div>

          {/* Customers & Pending Payments */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section className="bg-white p-5 rounded-sm border border-[#4A0612]/15 space-y-3">
              <h2 className="font-display text-xl">Top &amp; Repeat Customers</h2>
              <div className="max-h-60 overflow-y-auto">
                <table className="w-full text-left text-xs font-sans">
                  <thead className="bg-[#FBF6EE] text-[10px] uppercase">
                    <tr>
                      <th className="p-2">Customer</th>
                      <th className="p-2">Orders</th>
                      <th className="p-2">Total Spent</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#4A0612]/5">
                    {data.byCustomer.map((c, idx) => (
                      <tr key={idx}>
                        <td className="p-2">
                          {c.customer} {c.orders > 1 && <span className="text-[10px] text-[#6B1F2E] font-semibold">· Repeat</span>}
                        </td>
                        <td className="p-2 font-mono">{c.orders}</td>
                        <td className="p-2 font-mono font-semibold">{formatINR(c.revenue)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="bg-white p-5 rounded-sm border border-[#4A0612]/15 space-y-3">
              <h2 className="font-display text-xl">Pending Payments ({data.pendingPayments.length})</h2>
              <div className="max-h-60 overflow-y-auto">
                <table className="w-full text-left text-xs font-sans">
                  <thead className="bg-[#FBF6EE] text-[10px] uppercase">
                    <tr>
                      <th className="p-2">Code</th>
                      <th className="p-2">Customer</th>
                      <th className="p-2">Date</th>
                      <th className="p-2">Due</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#4A0612]/5">
                    {data.pendingPayments.map((p) => (
                      <tr key={p.sale_code}>
                        <td className="p-2 font-mono font-semibold text-[#4A0612]">{p.sale_code}</td>
                        <td className="p-2">{p.customer_name}</td>
                        <td className="p-2">{formatISTDate(p.sale_date)}</td>
                        <td className="p-2 font-mono font-semibold text-amber-800">{formatINR(p.amount)}</td>
                      </tr>
                    ))}
                    {data.pendingPayments.length === 0 && (
                      <tr>
                        <td colSpan={4} className="p-4 text-center text-[#1E1A1A]/50">No pending payments.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}

