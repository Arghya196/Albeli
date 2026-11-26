"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from "@tanstack/react-table";
import {
  CheckCircle2,
  Download,
  History,
  Loader2,
  PackagePlus,
  Search,
  X,
} from "lucide-react";
import { useAdminStore } from "@/lib/store/adminStore";
import { formatINR, formatISTDate } from "@/lib/finance-formulas";
import { cn } from "@/lib/utils";

interface InventoryRow {
  id: string;
  name: string;
  slug: string;
  sku: string;
  category: string;
  primary_image: string;
  price: number;
  cost_price: number;
  packaging_cost: number;
  stock: number;
  low_stock_threshold: number;
  stock_value: number;
  potential_revenue: number;
  units_sold_all: number;
  units_sold_30d: number;
  sell_through_pct: number;
  stock_status: "in_stock" | "low" | "out";
}

interface StockMovementRow {
  id: string;
  change: number;
  reason: string;
  reference_id: string | null;
  note: string | null;
  created_by: string;
  created_at: string;
}

export default function FinanceInventoryPage() {
  const { syncFromDatabase } = useAdminStore();
  const [rows, setRows] = useState<InventoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [sorting, setSorting] = useState<SortingState>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");

  // Stock adjustment modal (requires reason)
  const [adjustTarget, setAdjustTarget] = useState<{ row: InventoryRow; newStock: number } | null>(null);
  const [adjustReason, setAdjustReason] = useState<"restock" | "correction" | "damage" | "return">("correction");
  const [adjustNote, setAdjustNote] = useState("");

  // Restock modal
  const [restockModalOpen, setRestockModalOpen] = useState(false);
  const [restockForm, setRestockForm] = useState({
    product_id: "",
    supplier: "Workshop / Karigar",
    restock_date: new Date().toISOString().slice(0, 10),
    quantity: "10",
    unit_cost_inr: "",
    notes: "",
  });

  // History drawer
  const [historyProduct, setHistoryProduct] = useState<InventoryRow | null>(null);
  const [movements, setMovements] = useState<StockMovementRow[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  // Bulk edit inputs
  const [bulkUnits, setBulkUnits] = useState("");
  const [bulkPricePct, setBulkPricePct] = useState("");

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 2500);
  };

  const loadInventory = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/finance/inventory");
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not load inventory");
      setRows(json.inventory || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load inventory");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadInventory();
  }, [loadInventory]);

  const openHistory = async (row: InventoryRow) => {
    setHistoryProduct(row);
    setHistoryLoading(true);
    try {
      const res = await fetch(`/api/finance/inventory?historyFor=${encodeURIComponent(row.id)}`);
      const json = await res.json();
      setMovements(json.movements || []);
    } catch {
      setMovements([]);
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleConfirmAdjust = async () => {
    if (!adjustTarget) return;
    const diff = adjustTarget.newStock - adjustTarget.row.stock;
    if (diff === 0) {
      setAdjustTarget(null);
      return;
    }
    try {
      const res = await fetch("/api/finance/inventory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "adjust",
          product_id: adjustTarget.row.id,
          change: diff,
          reason: adjustReason,
          note: adjustNote,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Adjustment failed");
      showToast(`Stock updated (${adjustTarget.row.stock} → ${adjustTarget.newStock})`);
      setAdjustTarget(null);
      setAdjustNote("");
      await Promise.all([loadInventory(), syncFromDatabase()]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Adjustment failed");
    }
  };

  const handleRestockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch("/api/finance/inventory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "restock",
          product_id: restockForm.product_id,
          supplier: restockForm.supplier,
          restock_date: restockForm.restock_date,
          quantity: Math.round(Number(restockForm.quantity)),
          unit_cost: Math.round(Number(restockForm.unit_cost_inr || 0) * 100),
          notes: restockForm.notes,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Restock failed");
      showToast("Restock recorded & weighted average cost updated");
      setRestockModalOpen(false);
      await Promise.all([loadInventory(), syncFromDatabase()]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Restock failed");
    }
  };

  const updateProductField = useCallback(
    async (productId: string, field: "cost_price" | "price" | "low_stock_threshold", rawValue: string) => {
      const num = Number(rawValue);
      if (Number.isNaN(num) || num < 0) return;
      const val = field === "low_stock_threshold" ? Math.round(num) : Math.round(num * 100);
      try {
        const res = await fetch("/api/finance/inventory", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ product_id: productId, [field]: val }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Update failed");
        showToast("Saved ✓");
        await Promise.all([loadInventory(), syncFromDatabase()]);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Update failed");
      }
    },
    [loadInventory, syncFromDatabase]
  );

  const handleBulkApply = async () => {
    if (selectedIds.size === 0) return;
    try {
      const res = await fetch("/api/finance/inventory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "bulk",
          product_ids: Array.from(selectedIds),
          add_units: bulkUnits ? Math.round(Number(bulkUnits)) : undefined,
          price_percent_change: bulkPricePct ? Number(bulkPricePct) : undefined,
          reason: "correction",
          note: "Bulk edit from Inventory sheet",
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Bulk update failed");
      showToast(`Updated ${selectedIds.size} product(s)`);
      setSelectedIds(new Set());
      setBulkUnits("");
      setBulkPricePct("");
      await Promise.all([loadInventory(), syncFromDatabase()]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Bulk update failed");
    }
  };

  const exportCsv = () => {
    const headers = [
      "SKU",
      "Product",
      "Category",
      "Cost INR",
      "Selling INR",
      "Stock",
      "Low Threshold",
      "Stock Value INR",
      "Units Sold All",
      "Units Sold 30d",
      "Sell-through %",
      "Status",
    ];
    const lines = rows.map((r) => [
      r.sku,
      `"${r.name.replace(/"/g, '""')}"`,
      `"${r.category}"`,
      (r.cost_price / 100).toFixed(2),
      (r.price / 100).toFixed(2),
      r.stock,
      r.low_stock_threshold,
      (r.stock_value / 100).toFixed(2),
      r.units_sold_all,
      r.units_sold_30d,
      r.sell_through_pct,
      r.stock_status,
    ]);
    const csv = "data:text/csv;charset=utf-8," + [headers.join(","), ...lines.map((l) => l.join(","))].join("\n");
    const a = document.createElement("a");
    a.href = encodeURI(csv);
    a.download = `albeli_inventory_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.sku.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q)
    );
  }, [rows, search]);

  const columns = useMemo<ColumnDef<InventoryRow>[]>(
    () => [
      {
        id: "select",
        header: () => (
          <input
            type="checkbox"
            checked={filtered.length > 0 && selectedIds.size === filtered.length}
            onChange={(e) => {
              if (e.target.checked) setSelectedIds(new Set(filtered.map((r) => r.id)));
              else setSelectedIds(new Set());
            }}
            className="accent-[#4A0612]"
          />
        ),
        cell: ({ row }) => (
          <input
            type="checkbox"
            checked={selectedIds.has(row.original.id)}
            onChange={(e) => {
              const next = new Set(selectedIds);
              if (e.target.checked) next.add(row.original.id);
              else next.delete(row.original.id);
              setSelectedIds(next);
            }}
            className="accent-[#4A0612]"
          />
        ),
      },
      {
        accessorKey: "name",
        header: "Product",
        cell: ({ row }) => (
          <button
            type="button"
            onClick={() => void openHistory(row.original)}
            className="flex items-center gap-2 text-left hover:underline min-w-[180px]"
          >
            <img
              src={row.original.primary_image || "/images/product-1-a.jpg"}
              alt=""
              className="w-7 h-7 rounded-xs object-cover border border-[#4A0612]/15 shrink-0"
            />
            <span className="font-medium text-[#1E1A1A] truncate max-w-[170px]">{row.original.name}</span>
            <History className="w-3 h-3 text-[#6B1F2E] shrink-0" />
          </button>
        ),
      },
      { accessorKey: "sku", header: "SKU" },
      { accessorKey: "category", header: "Category" },
      {
        accessorKey: "cost_price",
        header: "Cost ₹",
        cell: ({ row }) => (
          <input
            type="number"
            min={0}
            defaultValue={row.original.cost_price / 100}
            onBlur={(e) => {
              if (Number(e.target.value) !== row.original.cost_price / 100) {
                void updateProductField(row.original.id, "cost_price", e.target.value);
              }
            }}
            className="w-20 px-1.5 py-1 bg-[#FBF6EE]/40 border border-[#4A0612]/15 rounded-xs font-mono text-xs"
          />
        ),
      },
      {
        accessorKey: "price",
        header: "Sell ₹",
        cell: ({ row }) => (
          <input
            type="number"
            min={0}
            defaultValue={row.original.price / 100}
            onBlur={(e) => {
              if (Number(e.target.value) !== row.original.price / 100) {
                void updateProductField(row.original.id, "price", e.target.value);
              }
            }}
            className="w-20 px-1.5 py-1 bg-[#FBF6EE]/40 border border-[#4A0612]/15 rounded-xs font-mono text-xs"
          />
        ),
      },
      {
        accessorKey: "stock",
        header: "Stock",
        cell: ({ row }) => (
          <input
            type="number"
            min={0}
            step={1}
            defaultValue={row.original.stock}
            key={`${row.original.id}-${row.original.stock}`}
            onBlur={(e) => {
              const next = Math.round(Number(e.target.value));
              if (!Number.isNaN(next) && next >= 0 && next !== row.original.stock) {
                setAdjustTarget({ row: row.original, newStock: next });
              }
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                const next = Math.round(Number((e.target as HTMLInputElement).value));
                if (!Number.isNaN(next) && next >= 0 && next !== row.original.stock) {
                  setAdjustTarget({ row: row.original, newStock: next });
                }
              }
            }}
            className="w-16 px-1.5 py-1 bg-white border border-[#4A0612]/25 rounded-xs font-mono font-semibold text-xs"
          />
        ),
      },
      {
        accessorKey: "low_stock_threshold",
        header: "Low At",
        cell: ({ row }) => (
          <input
            type="number"
            min={0}
            defaultValue={row.original.low_stock_threshold}
            onBlur={(e) => {
              if (Number(e.target.value) !== row.original.low_stock_threshold) {
                void updateProductField(row.original.id, "low_stock_threshold", e.target.value);
              }
            }}
            className="w-14 px-1.5 py-1 bg-[#FBF6EE]/40 border border-[#4A0612]/15 rounded-xs font-mono text-xs"
          />
        ),
      },
      {
        accessorKey: "stock_value",
        header: "Stock Val",
        cell: ({ row }) => <span className="font-mono whitespace-nowrap">{formatINR(row.original.stock_value)}</span>,
      },
      {
        accessorKey: "potential_revenue",
        header: "Pot. Rev",
        cell: ({ row }) => <span className="font-mono whitespace-nowrap">{formatINR(row.original.potential_revenue)}</span>,
      },
      {
        id: "sold",
        header: "Sold (All/30d)",
        cell: ({ row }) => (
          <span className="font-mono">
            {row.original.units_sold_all} / {row.original.units_sold_30d}
          </span>
        ),
      },
      {
        accessorKey: "sell_through_pct",
        header: "Sell-thru",
        cell: ({ row }) => <span className="font-mono">{row.original.sell_through_pct}%</span>,
      },
      {
        accessorKey: "stock_status",
        header: "Status",
        cell: ({ row }) => {
          const st = row.original.stock_status;
          return (
            <span
              className={cn(
                "px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase",
                st === "in_stock"
                  ? "bg-emerald-100 text-emerald-800"
                  : st === "low"
                    ? "bg-amber-100 text-amber-800"
                    : "bg-red-100 text-red-700"
              )}
            >
              {st === "in_stock" ? "In Stock" : st === "low" ? "Low" : "Out"}
            </span>
          );
        },
      },
    ],
    [filtered, selectedIds, updateProductField]
  );

  const table = useReactTable({
    data: filtered,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  return (
    <div className="space-y-5">
      {toast && (
        <div className="fixed top-6 right-6 z-50 bg-[#4A0612] text-[#FCEDEA] px-4 py-2.5 rounded-sm shadow-lg flex items-center gap-2 text-xs font-sans">
          <CheckCircle2 className="w-4 h-4 text-[#25D366]" />
          <span>{toast}</span>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl text-[#1E1A1A] font-normal">Inventory Sheet</h1>
          <p className="text-xs font-sans text-[#1E1A1A]/60">
            Click any product for its full stock movement timeline. Every stock change records an audit entry.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              const first = rows[0];
              setRestockForm((prev) => ({
                ...prev,
                product_id: first?.id || "",
                unit_cost_inr: first ? String(first.cost_price / 100) : "",
              }));
              setRestockModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#4A0612] hover:bg-[#6B1F2E] text-[#FCEDEA] text-xs font-semibold uppercase tracking-wider rounded-sm"
          >
            <PackagePlus className="w-4 h-4" />
            <span>+ Restock</span>
          </button>

          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-[#4A0612]/20 text-xs font-sans rounded-sm hover:bg-[#FBF6EE]"
          >
            <Download className="w-3.5 h-3.5 text-[#6B1F2E]" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-sm text-xs text-red-700 flex justify-between">
          <span>{error}</span>
          <button type="button" onClick={() => setError("")}><X className="w-4 h-4" /></button>
        </div>
      )}

      {/* Search & Bulk Edit */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3.5 rounded-sm border border-[#4A0612]/10 text-xs font-sans">
        <div className="relative w-full sm:w-72">
          <Search className="w-3.5 h-3.5 text-[#1E1A1A]/40 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search product, SKU, category..."
            className="w-full pl-8 pr-3 py-2 bg-[#FBF6EE]/40 border border-[#4A0612]/15 rounded-sm"
          />
        </div>

        {selectedIds.size > 0 && (
          <div className="flex flex-wrap items-center gap-2 bg-[#FBF6EE] px-3 py-1.5 rounded-sm border border-[#4A0612]/20">
            <span className="font-semibold text-[#4A0612]">{selectedIds.size} selected:</span>
            <input
              type="number"
              placeholder="+/- units"
              value={bulkUnits}
              onChange={(e) => setBulkUnits(e.target.value)}
              className="w-24 px-2 py-1 bg-white border border-[#4A0612]/20 rounded-xs"
            />
            <input
              type="number"
              placeholder="Price % (e.g. 10)"
              value={bulkPricePct}
              onChange={(e) => setBulkPricePct(e.target.value)}
              className="w-28 px-2 py-1 bg-white border border-[#4A0612]/20 rounded-xs"
            />
            <button
              type="button"
              onClick={handleBulkApply}
              className="px-3 py-1 bg-[#4A0612] text-white rounded-xs font-medium"
            >
              Apply Bulk
            </button>
          </div>
        )}
      </div>

      {/* Table */}
      <div className="bg-white rounded-sm border border-[#4A0612]/15 overflow-x-auto">
        {loading ? (
          <div className="flex items-center justify-center py-12 text-xs text-[#1E1A1A]/60">
            <Loader2 className="w-5 h-5 animate-spin mr-2 text-[#6B1F2E]" /> Loading inventory...
          </div>
        ) : (
          <table className="w-full text-left border-collapse text-xs font-sans">
            <thead>
              {table.getHeaderGroups().map((hg) => (
                <tr key={hg.id} className="bg-[#FBF6EE] border-b border-[#4A0612]/15 text-[10px] uppercase tracking-wider text-[#1E1A1A]/70">
                  {hg.headers.map((header) => (
                    <th
                      key={header.id}
                      onClick={header.column.getToggleSortingHandler()}
                      className="py-2.5 px-2.5 font-semibold whitespace-nowrap cursor-pointer"
                    >
                      {flexRender(header.column.columnDef.header, header.getContext())}
                    </th>
                  ))}
                </tr>
              ))}
            </thead>
            <tbody className="divide-y divide-[#4A0612]/5">
              {table.getRowModel().rows.map((row) => (
                <tr key={row.id} className="hover:bg-[#FBF6EE]/40">
                  {row.getVisibleCells().map((cell) => (
                    <td key={cell.id} className="py-2 px-2.5">
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Reason modal for inline stock edit */}
      {adjustTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-sm border border-[#4A0612]/15 max-w-md w-full p-6 space-y-4">
            <h2 className="font-display text-2xl">Confirm Stock Change</h2>
            <p className="text-xs font-sans text-[#1E1A1A]/70">
              {adjustTarget.row.name}: <strong>{adjustTarget.row.stock}</strong> → <strong>{adjustTarget.newStock}</strong>
            </p>
            <div className="space-y-3 text-xs font-sans">
              <div>
                <label className="block font-semibold mb-1">Reason *</label>
                <select
                  value={adjustReason}
                  onChange={(e) => setAdjustReason(e.target.value as typeof adjustReason)}
                  className="w-full px-3 py-2 border border-[#4A0612]/20 rounded-sm"
                >
                  <option value="restock">Restock</option>
                  <option value="correction">Inventory Correction</option>
                  <option value="damage">Damage / Loss</option>
                  <option value="return">Customer Return</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Note</label>
                <input
                  type="text"
                  value={adjustNote}
                  onChange={(e) => setAdjustNote(e.target.value)}
                  placeholder="Optional note"
                  className="w-full px-3 py-2 border border-[#4A0612]/20 rounded-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAdjustTarget(null)}
                className="px-4 py-2 border border-[#4A0612]/20 rounded-sm text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmAdjust}
                className="px-4 py-2 bg-[#4A0612] text-white rounded-sm text-xs font-semibold"
              >
                Save Movement
              </button>
            </div>
          </div>
        </div>
      )}

      {/* + Restock Modal */}
      {restockModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form
            onSubmit={handleRestockSubmit}
            className="bg-white rounded-sm border border-[#4A0612]/15 max-w-md w-full p-6 space-y-4 text-xs font-sans"
          >
            <div className="flex items-center justify-between border-b border-[#4A0612]/10 pb-2">
              <h2 className="font-display text-2xl">Record Restock / Purchase</h2>
              <button type="button" onClick={() => setRestockModalOpen(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <div>
              <label className="block font-semibold mb-1">Product *</label>
              <select
                required
                value={restockForm.product_id}
                onChange={(e) => {
                  const p = rows.find((r) => r.id === e.target.value);
                  setRestockForm({
                    ...restockForm,
                    product_id: e.target.value,
                    unit_cost_inr: p ? String(p.cost_price / 100) : restockForm.unit_cost_inr,
                  });
                }}
                className="w-full px-3 py-2 border border-[#4A0612]/20 rounded-sm"
              >
                {rows.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} (Stock: {r.stock})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">Supplier *</label>
                <input
                  type="text"
                  required
                  value={restockForm.supplier}
                  onChange={(e) => setRestockForm({ ...restockForm, supplier: e.target.value })}
                  className="w-full px-3 py-2 border border-[#4A0612]/20 rounded-sm"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Date</label>
                <input
                  type="date"
                  value={restockForm.restock_date}
                  onChange={(e) => setRestockForm({ ...restockForm, restock_date: e.target.value })}
                  className="w-full px-3 py-2 border border-[#4A0612]/20 rounded-sm"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Quantity Added *</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={restockForm.quantity}
                  onChange={(e) => setRestockForm({ ...restockForm, quantity: e.target.value })}
                  className="w-full px-3 py-2 border border-[#4A0612]/20 rounded-sm"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Unit Cost (₹) *</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  required
                  value={restockForm.unit_cost_inr}
                  onChange={(e) => setRestockForm({ ...restockForm, unit_cost_inr: e.target.value })}
                  className="w-full px-3 py-2 border border-[#4A0612]/20 rounded-sm"
                />
              </div>
            </div>
            <p className="text-[11px] text-[#1E1A1A]/60">
              Updates product stock and recalculates weighted average cost price automatically.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRestockModalOpen(false)}
                className="px-4 py-2 border border-[#4A0612]/20 rounded-sm"
              >
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 bg-[#4A0612] text-white rounded-sm font-semibold">
                Save Restock
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Stock History Drawer */}
      {historyProduct && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40">
          <div className="w-full max-w-md bg-white h-full p-6 overflow-y-auto space-y-4">
            <div className="flex items-center justify-between border-b border-[#4A0612]/10 pb-3">
              <div>
                <h2 className="font-display text-2xl">{historyProduct.name}</h2>
                <p className="text-xs text-[#1E1A1A]/60 font-sans">Stock Movement Timeline</p>
              </div>
              <button type="button" onClick={() => setHistoryProduct(null)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            {historyLoading ? (
              <p className="text-xs text-[#1E1A1A]/60">Loading history...</p>
            ) : movements.length === 0 ? (
              <p className="text-xs text-[#1E1A1A]/60">No stock movements recorded for this product yet.</p>
            ) : (
              <div className="space-y-2.5">
                {movements.map((m) => (
                  <div key={m.id} className="p-3 bg-[#FBF6EE] rounded-xs border border-[#4A0612]/10 text-xs font-sans">
                    <div className="flex justify-between">
                      <span className="font-semibold uppercase text-[#4A0612]">{m.reason}</span>
                      <span className={m.change >= 0 ? "text-emerald-700 font-mono font-bold" : "text-red-700 font-mono font-bold"}>
                        {m.change >= 0 ? `+${m.change}` : m.change}
                      </span>
                    </div>
                    {m.note && <p className="text-[#1E1A1A]/75 mt-1">{m.note}</p>}
                    <p className="text-[10px] text-[#1E1A1A]/50 mt-1">
                      {formatISTDate(m.created_at, true)} · by {m.created_by}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

