"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Database,
  Info,
  Loader2,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { formatINR, formatISTDate } from "@/lib/finance-formulas";

interface OverviewResponse {
  current: {
    revenue: number;
    cogs: number;
    shippingCost: number;
    grossProfit: number;
    grossMarginPct: number;
    expenses: number;
    netProfit: number;
    unitsSold: number;
    orders: number;
    aov: number;
    pendingPayments: number;
    inventoryValue: number;
  };
  previous: {
    revenue: number;
    grossProfit: number;
    netProfit: number;
    orders: number;
  };
  charts: {
    daily: { date: string; revenue: number; profit: number }[];
    bestSelling: { id: string; name: string; units: number; revenue: number }[];
    mostProfitable: { id: string; name: string; profit: number }[];
    byCategory: { category: string; revenue: number; profit: number }[];
    bySource: { source: string; revenue: number; orders: number }[];
    expensesByCategory: { category: string; amount: number }[];
    stockHealth: { inStock: number; lowStock: number; outOfStock: number };
  };
  alerts: {
    lowStock: { id: string; name: string; stock: number; threshold: number }[];
    outOfStock: { id: string; name: string }[];
    lowMargin: { id: string; name: string; margin: number }[];
    overduePending: { id: string; sale_code: string; customer_name: string; sale_date: string; revenue: number }[];
    slowMovers: { id: string; name: string; stock: number }[];
  };
  hasSampleData: boolean;
}

function DeltaBadge({ cur, prev }: { cur: number; prev: number }) {
  if (prev === 0 && cur === 0) return <span className="text-[10px] text-[#1E1A1A]/40">—</span>;
  if (prev === 0) {
    return (
      <span className="inline-flex items-center text-[10px] font-medium text-emerald-700">
        <ArrowUpRight className="w-3 h-3" /> New
      </span>
    );
  }
  const pct = Math.round(((cur - prev) / Math.abs(prev)) * 100);
  const up = pct >= 0;
  return (
    <span className={`inline-flex items-center text-[10px] font-medium ${up ? "text-emerald-700" : "text-red-700"}`}>
      {up ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
      {Math.abs(pct)}% vs prev
    </span>
  );
}

export default function FinanceOverviewPage() {
  const [range, setRange] = useState("30d");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [migrationRequired, setMigrationRequired] = useState(false);
  const [showFormulas, setShowFormulas] = useState(false);
  const [busySeed, setBusySeed] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ range });
      if (range === "custom" && customFrom) params.set("from", customFrom);
      if (range === "custom" && customTo) params.set("to", customTo);
      const res = await fetch(`/api/finance/overview?${params.toString()}`);
      const json = await res.json();
      if (!res.ok) {
        setMigrationRequired(Boolean(json.migrationRequired));
        throw new Error(json.error || "Could not load finance overview");
      }
      setMigrationRequired(false);
      setData(json);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load overview");
    } finally {
      setLoading(false);
    }
  }, [range, customFrom, customTo]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const handleSeed = async () => {
    setBusySeed(true);
    try {
      const res = await fetch("/api/finance/seed", { method: "POST" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to seed sample data");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Seed failed");
    } finally {
      setBusySeed(false);
    }
  };

  const handleDeleteSample = async () => {
    if (!confirm("Delete all sample placeholder sales and expenses? Stock will be restored.")) return;
    setBusySeed(true);
    try {
      const res = await fetch("/api/finance/seed", { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to delete sample data");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Cleanup failed");
    } finally {
      setBusySeed(false);
    }
  };

  const c = data?.current;
  const p = data?.previous;

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl text-[#1E1A1A] font-normal">Finance Overview</h1>
          <p className="text-xs font-sans text-[#1E1A1A]/60 mt-0.5">
            Live P&amp;L, inventory valuation, and channel performance in INR (₹).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 font-sans text-xs">
          <select
            value={range}
            onChange={(e) => setRange(e.target.value)}
            aria-label="Date range"
            className="px-3 py-2 bg-white border border-[#4A0612]/20 rounded-sm text-xs"
          >
            <option value="today">Today</option>
            <option value="7d">Last 7 days</option>
            <option value="30d">Last 30 days</option>
            <option value="month">This Month</option>
            <option value="fy">This Financial Year (FY)</option>
            <option value="custom">Custom Range</option>
          </select>

          {range === "custom" && (
            <>
              <input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="px-2.5 py-1.5 bg-white border border-[#4A0612]/20 rounded-sm text-xs"
              />
              <input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="px-2.5 py-1.5 bg-white border border-[#4A0612]/20 rounded-sm text-xs"
              />
            </>
          )}

          <button
            type="button"
            onClick={() => setShowFormulas((v) => !v)}
            className="inline-flex items-center gap-1 px-3 py-2 bg-white border border-[#4A0612]/20 rounded-sm hover:bg-[#FBF6EE]"
          >
            <Info className="w-3.5 h-3.5 text-[#6B1F2E]" />
            <span>Formulas</span>
          </button>

          {data?.hasSampleData ? (
            <button
              type="button"
              disabled={busySeed}
              onClick={handleDeleteSample}
              className="inline-flex items-center gap-1 px-3 py-2 bg-red-50 text-red-700 border border-red-200 rounded-sm hover:bg-red-100 disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete sample finance data</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={busySeed || migrationRequired}
              onClick={handleSeed}
              className="inline-flex items-center gap-1 px-3 py-2 bg-white border border-[#4A0612]/20 rounded-sm hover:bg-[#FBF6EE] disabled:opacity-50"
            >
              <Database className="w-3.5 h-3.5 text-[#6B1F2E]" />
              <span>{busySeed ? "Seeding..." : "Seed 10 sample sales"}</span>
            </button>
          )}

          <button
            type="button"
            onClick={load}
            className="p-2 bg-white border border-[#4A0612]/20 rounded-sm hover:bg-[#FBF6EE]"
            aria-label="Refresh overview"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* Formula Tooltip Box */}
      {showFormulas && (
        <div className="bg-white border border-[#4A0612]/20 rounded-sm p-4 text-xs font-sans space-y-1">
          <p className="font-semibold text-[#4A0612]">Accounting Formulas Used</p>
          <p><strong>Revenue</strong> = sum(selling price × qty) − discounts + shipping charged</p>
          <p><strong>COGS</strong> = sum(cost price snapshot × qty) + packaging</p>
          <p><strong>Gross Profit</strong> = Revenue − COGS − shipping cost (actual courier)</p>
          <p><strong>Net Profit</strong> = Gross Profit − Expenses</p>
          <p className="text-[#1E1A1A]/60 pt-1">
            Refunded, returned, cancelled, and voided sales are automatically excluded.
          </p>
        </div>
      )}

      {/* Migration or Error Banner */}
      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-sm text-xs font-sans text-red-800 space-y-1">
          <p className="font-semibold">{error}</p>
          {migrationRequired && (
            <p>
              Run <code className="bg-red-100 px-1 rounded">supabase/migrations/00005_finance_and_inventory.sql</code> in your Supabase SQL Editor, then refresh this page.
            </p>
          )}
        </div>
      )}

      {loading && !data ? (
        <div className="flex items-center justify-center py-16 text-xs text-[#1E1A1A]/60">
          <Loader2 className="w-5 h-5 animate-spin mr-2 text-[#6B1F2E]" /> Loading finance metrics...
        </div>
      ) : c && p ? (
        <>
          {/* KPI Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            <div className="bg-white p-4 rounded-sm border border-[#4A0612]/10">
              <span className="text-[10px] uppercase tracking-wider text-[#1E1A1A]/50 font-sans">Revenue</span>
              <p className="font-display text-2xl text-[#1E1A1A] mt-1">{formatINR(c.revenue)}</p>
              <DeltaBadge cur={c.revenue} prev={p.revenue} />
            </div>

            <div className="bg-white p-4 rounded-sm border border-[#4A0612]/10">
              <span className="text-[10px] uppercase tracking-wider text-[#1E1A1A]/50 font-sans">COGS</span>
              <p className="font-display text-2xl text-[#1E1A1A] mt-1">{formatINR(c.cogs)}</p>
              <span className="text-[10px] text-[#1E1A1A]/50">Courier cost: {formatINR(c.shippingCost)}</span>
            </div>

            <div className="bg-white p-4 rounded-sm border border-[#4A0612]/10">
              <span className="text-[10px] uppercase tracking-wider text-[#1E1A1A]/50 font-sans">Gross Profit</span>
              <p className="font-display text-2xl text-[#4A0612] mt-1">{formatINR(c.grossProfit)}</p>
              <DeltaBadge cur={c.grossProfit} prev={p.grossProfit} />
            </div>

            <div className="bg-white p-4 rounded-sm border border-[#4A0612]/10">
              <span className="text-[10px] uppercase tracking-wider text-[#1E1A1A]/50 font-sans">Gross Margin %</span>
              <p className="font-display text-2xl text-[#1E1A1A] mt-1">{c.grossMarginPct}%</p>
              <span className="text-[10px] text-[#1E1A1A]/50">Of net revenue</span>
            </div>

            <div className="bg-white p-4 rounded-sm border border-[#4A0612]/10">
              <span className="text-[10px] uppercase tracking-wider text-[#1E1A1A]/50 font-sans">Expenses</span>
              <p className="font-display text-2xl text-[#1E1A1A] mt-1">{formatINR(c.expenses)}</p>
              <Link href="/admin/finance/expenses" className="text-[10px] text-[#6B1F2E] hover:underline">
                View expenses →
              </Link>
            </div>

            <div className="bg-[#4A0612] text-[#FCEDEA] p-4 rounded-sm border border-[#4A0612]">
              <span className="text-[10px] uppercase tracking-wider text-[#FCEDEA]/75 font-sans">NET PROFIT</span>
              <p className="font-display text-2xl text-white mt-1">{formatINR(c.netProfit)}</p>
              <span className="text-[10px] text-[#FCEDEA]/80">Prev: {formatINR(p.netProfit)}</span>
            </div>

            <div className="bg-white p-4 rounded-sm border border-[#4A0612]/10">
              <span className="text-[10px] uppercase tracking-wider text-[#1E1A1A]/50 font-sans">Orders / Units</span>
              <p className="font-display text-2xl text-[#1E1A1A] mt-1">
                {c.orders} <span className="text-sm text-[#1E1A1A]/50">/ {c.unitsSold}u</span>
              </p>
              <span className="text-[10px] text-[#1E1A1A]/50">AOV: {formatINR(c.aov)}</span>
            </div>

            <div className="bg-white p-4 rounded-sm border border-[#4A0612]/10">
              <span className="text-[10px] uppercase tracking-wider text-[#1E1A1A]/50 font-sans">Pending / Inv. Value</span>
              <p className="font-display text-2xl text-amber-800 mt-1">{formatINR(c.pendingPayments)}</p>
              <span className="text-[10px] text-[#1E1A1A]/60">Stock value: {formatINR(c.inventoryValue)}</span>
            </div>
          </div>

          {/* Charts Row */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Revenue vs Profit */}
            <div className="bg-white p-5 rounded-sm border border-[#4A0612]/10 space-y-3">
              <h2 className="font-display text-xl text-[#1E1A1A]">Revenue vs Gross Profit</h2>
              {data.charts.daily.length === 0 ? (
                <p className="text-xs text-[#1E1A1A]/50 py-8 text-center">No sales in this period yet.</p>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {(() => {
                    const maxRev = Math.max(...data.charts.daily.map((d) => d.revenue), 1);
                    return data.charts.daily.map((d) => (
                      <div key={d.date} className="space-y-1 text-[11px] font-sans">
                        <div className="flex justify-between text-[#1E1A1A]/75">
                          <span>{formatISTDate(d.date)}</span>
                          <span>
                            Rev {formatINR(d.revenue)} · Profit <strong className="text-[#4A0612]">{formatINR(d.profit)}</strong>
                          </span>
                        </div>
                        <div className="h-2 bg-[#FBF6EE] rounded-xs overflow-hidden flex">
                          <div
                            className="bg-[#6B1F2E]/35 h-full"
                            style={{ width: `${Math.max(2, (d.revenue / maxRev) * 100)}%` }}
                          />
                        </div>
                        <div className="h-1.5 bg-[#FBF6EE] rounded-xs overflow-hidden flex">
                          <div
                            className="bg-[#4A0612] h-full"
                            style={{ width: `${Math.max(0, (Math.max(0, d.profit) / maxRev) * 100)}%` }}
                          />
                        </div>
                      </div>
                    ));
                  })()}
                </div>
              )}
            </div>

            {/* Best Selling & Source */}
            <div className="bg-white p-5 rounded-sm border border-[#4A0612]/10 space-y-4">
              <h2 className="font-display text-xl text-[#1E1A1A]">Best-Selling Products &amp; Channels</h2>
              <div className="space-y-2">
                {data.charts.bestSelling.length === 0 ? (
                  <p className="text-xs text-[#1E1A1A]/50 py-4 text-center">No product sales yet.</p>
                ) : (
                  data.charts.bestSelling.map((bp) => (
                    <div key={bp.id} className="flex items-center justify-between text-xs font-sans border-b border-[#4A0612]/5 pb-1.5">
                      <span className="truncate pr-2 text-[#1E1A1A]">{bp.name}</span>
                      <span className="shrink-0 font-mono text-[#6B1F2E]">
                        {bp.units}u · {formatINR(bp.revenue)}
                      </span>
                    </div>
                  ))
                )}
              </div>

              <div className="pt-2 border-t border-[#4A0612]/10">
                <span className="text-[10px] uppercase tracking-wider text-[#1E1A1A]/50 block mb-2">
                  By Source
                </span>
                <div className="flex flex-wrap gap-2">
                  {data.charts.bySource.map((s) => (
                    <div key={s.source} className="px-3 py-1.5 bg-[#FBF6EE] border border-[#4A0612]/15 rounded-xs text-xs font-sans">
                      <span className="capitalize font-semibold text-[#4A0612]">{s.source}</span>:{" "}
                      {formatINR(s.revenue)} ({s.orders})
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Alerts & Stock Health */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="bg-white p-5 rounded-sm border border-[#4A0612]/10 space-y-3">
              <h3 className="font-display text-lg text-[#1E1A1A]">Stock Health</h3>
              <div className="grid grid-cols-3 gap-2 text-center font-sans text-xs">
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xs">
                  <p className="text-lg font-display text-emerald-800">{data.charts.stockHealth.inStock}</p>
                  <span className="text-[10px] text-emerald-700">In Stock</span>
                </div>
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-xs">
                  <p className="text-lg font-display text-amber-800">{data.charts.stockHealth.lowStock}</p>
                  <span className="text-[10px] text-amber-700">Low Stock</span>
                </div>
                <div className="p-3 bg-red-50 border border-red-200 rounded-xs">
                  <p className="text-lg font-display text-red-800">{data.charts.stockHealth.outOfStock}</p>
                  <span className="text-[10px] text-red-700">Out of Stock</span>
                </div>
              </div>
              {data.charts.expensesByCategory.length > 0 && (
                <div className="pt-2 border-t border-[#4A0612]/10 space-y-1 text-xs font-sans">
                  <span className="text-[10px] uppercase tracking-wider text-[#1E1A1A]/50">Expenses Breakdown</span>
                  {data.charts.expensesByCategory.map((e) => (
                    <div key={e.category} className="flex justify-between">
                      <span className="capitalize">{e.category.replace("_", " ")}</span>
                      <span className="font-mono">{formatINR(e.amount)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-2 bg-white p-5 rounded-sm border border-[#4A0612]/10 space-y-3">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-700" />
                <h3 className="font-display text-lg text-[#1E1A1A]">Actionable Alerts</h3>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-sans">
                <div className="p-3 bg-[#FBF6EE] rounded-xs border border-[#4A0612]/10">
                  <p className="font-semibold text-[#4A0612] mb-1">
                    Out / Low Stock ({data.alerts.outOfStock.length + data.alerts.lowStock.length})
                  </p>
                  <ul className="space-y-0.5 text-[11px] text-[#1E1A1A]/75 max-h-28 overflow-y-auto">
                    {data.alerts.outOfStock.map((p) => (
                      <li key={p.id} className="text-red-700">• {p.name} (Out of stock)</li>
                    ))}
                    {data.alerts.lowStock.map((p) => (
                      <li key={p.id} className="text-amber-800">• {p.name} ({p.stock} left)</li>
                    ))}
                    {data.alerts.outOfStock.length + data.alerts.lowStock.length === 0 && (
                      <li className="text-emerald-700">All products adequately stocked.</li>
                    )}
                  </ul>
                </div>

                <div className="p-3 bg-[#FBF6EE] rounded-xs border border-[#4A0612]/10">
                  <p className="font-semibold text-[#4A0612] mb-1">
                    Pending Payments &gt; 3d ({data.alerts.overduePending.length})
                  </p>
                  <ul className="space-y-0.5 text-[11px] text-[#1E1A1A]/75 max-h-28 overflow-y-auto">
                    {data.alerts.overduePending.map((s) => (
                      <li key={s.id}>
                        • {s.sale_code} ({s.customer_name}) — {formatINR(s.revenue)}
                      </li>
                    ))}
                    {data.alerts.overduePending.length === 0 && (
                      <li className="text-emerald-700">No overdue pending payments.</li>
                    )}
                  </ul>
                </div>

                <div className="p-3 bg-[#FBF6EE] rounded-xs border border-[#4A0612]/10">
                  <p className="font-semibold text-[#4A0612] mb-1">
                    Low / Negative Margin ({data.alerts.lowMargin.length})
                  </p>
                  <ul className="space-y-0.5 text-[11px] text-[#1E1A1A]/75 max-h-24 overflow-y-auto">
                    {data.alerts.lowMargin.map((p) => (
                      <li key={p.id} className="text-red-700">• {p.name} ({p.margin}%)</li>
                    ))}
                    {data.alerts.lowMargin.length === 0 && <li>All priced items have healthy margins.</li>}
                  </ul>
                </div>

                <div className="p-3 bg-[#FBF6EE] rounded-xs border border-[#4A0612]/10">
                  <p className="font-semibold text-[#4A0612] mb-1">
                    Slow Movers ({data.alerts.slowMovers.length})
                  </p>
                  <ul className="space-y-0.5 text-[11px] text-[#1E1A1A]/75 max-h-24 overflow-y-auto">
                    {data.alerts.slowMovers.map((p) => (
                      <li key={p.id}>• {p.name} ({p.stock}u unsold)</li>
                    ))}
                    {data.alerts.slowMovers.length === 0 && <li>No slow movers detected.</li>}
                  </ul>
                </div>
              </div>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}

