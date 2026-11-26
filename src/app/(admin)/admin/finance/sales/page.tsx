"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from "@tanstack/react-table";
import {
  Ban,
  CheckCircle2,
  ClipboardPaste,
  Loader2,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useAdminStore } from "@/lib/store/adminStore";
import {
  formatINR,
  formatISTDate,
  parsePastedSalesRows,
  type ParsedPasteSaleRow,
} from "@/lib/finance-formulas";
import { getEffectivePriceAtDate } from "@/lib/sale-utils";
import { cn } from "@/lib/utils";

interface SaleItemRow {
  id: string;
  product_id: string;
  product_name: string;
  quantity: number;
  selling_price: number;
  cost_price: number;
  packaging_cost: number;
  sku?: string;
  primary_image?: string;
}

interface SaleRow {
  id: string;
  sale_code: string;
  sale_date: string;
  customer_name: string;
  customer_phone: string | null;
  source: "whatsapp" | "instagram" | "offline" | "website";
  payment_method: "UPI" | "cash" | "bank" | "COD";
  payment_status: "pending" | "paid" | "refunded";
  order_status: "confirmed" | "shipped" | "delivered" | "cancelled" | "returned";
  shipping_charged: number;
  shipping_cost: number;
  discount: number;
  notes: string | null;
  voided_at: string | null;
  void_reason: string | null;
  items: SaleItemRow[];
  revenue: number;
  cogs: number;
  profit: number;
  margin_pct: number;
  excluded: boolean;
}

function SalesSheetContent() {
  const searchParams = useSearchParams();
  const { products, syncFromDatabase, settings } = useAdminStore();

  const [sales, setSales] = useState<SaleRow[]>([]);
  const [total, setTotal] = useState(0);
  const [totals, setTotals] = useState({ revenue: 0, cogs: 0, profit: 0, qty: 0, count: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [sorting, setSorting] = useState<SortingState>([]);

  // Filters & Pagination
  const [search, setSearch] = useState("");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [paymentFilter, setPaymentFilter] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [page, setPage] = useState(1);

  // Add sale state (desktop fast row + mobile bottom sheet)
  const [mobileAddOpen, setMobileAddOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [newSale, setNewSale] = useState({
    sale_date: new Date().toISOString().slice(0, 10),
    customer_name: "",
    customer_phone: "",
    source: "instagram" as "whatsapp" | "instagram" | "offline" | "website",
    payment_method: "UPI" as "UPI" | "cash" | "bank" | "COD",
    payment_status: "paid" as "pending" | "paid" | "refunded",
    order_status: "confirmed" as "confirmed" | "shipped" | "delivered" | "cancelled" | "returned",
    shipping_charged_inr: "0",
    shipping_cost_inr: "0",
    discount_inr: "0",
    notes: "",
    enquiry_id: "",
  });
  const [newItems, setNewItems] = useState<{ product_id: string; quantity: number; selling_price_inr: string }[]>([
    { product_id: "", quantity: 1, selling_price_inr: "" },
  ]);

  // Paste from Sheets Modal
  const [pasteModalOpen, setPasteModalOpen] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const [parsedPaste, setParsedPaste] = useState<ParsedPasteSaleRow[]>([]);

  // Void Modal
  const [voidTarget, setVoidTarget] = useState<SaleRow | null>(null);
  const [voidReason, setVoidReason] = useState("");

  // Active cell editing state
  const [editingCell, setEditingCell] = useState<{ saleId: string; field: string } | null>(null);
  const [cellDraft, setCellDraft] = useState("");
  const tableWrapRef = useRef<HTMLDivElement>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 2500);
  };

  // Pre-fill from enquiry query params if present
  useEffect(() => {
    const enqId = searchParams.get("fromEnquiry");
    if (!enqId) return;
    const customer = searchParams.get("customer") || "";
    const phone = searchParams.get("phone") || "";
    const prodName = searchParams.get("product") || "";
    const channel = searchParams.get("channel") || "instagram";

    const matched = products.find(
      (p) => p.name.toLowerCase() === prodName.toLowerCase() || p.name.toLowerCase().includes(prodName.toLowerCase())
    );
    setNewSale((prev) => ({
      ...prev,
      customer_name: customer,
      customer_phone: phone,
      source: channel === "whatsapp" ? "whatsapp" : "instagram",
      enquiry_id: enqId,
      notes: `Converted from enquiry ${enqId}`,
    }));
    if (matched) {
      setNewItems([{ product_id: matched.id, quantity: 1, selling_price_inr: String(getEffectivePriceAtDate(matched, newSale.sale_date) / 100) }]);
    }
    setMobileAddOpen(true);
  }, [searchParams, products, newSale.sale_date]);

  // Set default product on first load
  useEffect(() => {
    if (products.length > 0 && !newItems[0]?.product_id) {
      const first = products[0];
      setNewItems([{ product_id: first.id, quantity: 1, selling_price_inr: String(getEffectivePriceAtDate(first, newSale.sale_date) / 100) }]);
    }
  }, [products, newItems, newSale.sale_date]);

  const loadSales = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: "50",
        source: sourceFilter,
        paymentStatus: paymentFilter,
      });
      if (search.trim()) params.set("q", search.trim());
      if (fromDate) params.set("from", fromDate);
      if (toDate) params.set("to", toDate);

      const res = await fetch(`/api/finance/sales?${params.toString()}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not load sales");
      setSales(json.sales || []);
      setTotal(json.total || 0);
      setTotals(json.totals || { revenue: 0, cogs: 0, profit: 0, qty: 0, count: 0 });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load sales");
    } finally {
      setLoading(false);
    }
  }, [page, sourceFilter, paymentFilter, search, fromDate, toDate]);

  useEffect(() => {
    loadSales();
  }, [loadSales]);

  const handleRecordSale = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError("");
    try {
      const itemsPayload = newItems
        .filter((i) => i.product_id && i.quantity > 0)
        .map((i) => ({
          product_id: i.product_id,
          quantity: Math.round(Number(i.quantity)),
          selling_price: Math.round(Number(i.selling_price_inr || 0) * 100),
        }));

      const subtotalPaise = itemsPayload.reduce((s, i) => s + i.selling_price * i.quantity, 0);
      const gstAmount =
        settings.gstEnabled && settings.gstPercent
          ? Math.round((subtotalPaise * Number(settings.gstPercent)) / 100)
          : 0;

      const res = await fetch("/api/finance/sales", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sale_date: newSale.sale_date,
          customer_name: newSale.customer_name || "Walk-in / DM Guest",
          customer_phone: newSale.customer_phone || null,
          source: newSale.source,
          payment_method: newSale.payment_method,
          payment_status: newSale.payment_status,
          order_status: newSale.order_status,
          shipping_charged: Math.round(Number(newSale.shipping_charged_inr || 0) * 100),
          shipping_cost: Math.round(Number(newSale.shipping_cost_inr || 0) * 100),
          discount: Math.round(Number(newSale.discount_inr || 0) * 100),
          gst_amount: gstAmount,
          notes: newSale.notes || null,
          enquiry_id: newSale.enquiry_id || null,
          items: itemsPayload,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not record sale");

      showToast(`Recorded ${json.created?.sale_code || "sale"} — stock updated`);
      setMobileAddOpen(false);
      setNewSale((prev) => ({
        ...prev,
        customer_name: "",
        customer_phone: "",
        discount_inr: "0",
        notes: "",
        enquiry_id: "",
      }));
      await Promise.all([loadSales(), syncFromDatabase()]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to record sale");
    } finally {
      setSubmitting(false);
    }
  };

  const commitCellEdit = useCallback(
    async (sale: SaleRow, field: string, value: string) => {
      setEditingCell(null);
      if (sale.voided_at) return;
      try {
        const payload: Record<string, unknown> = { id: sale.id };
        const firstItem = sale.items[0];
        if (field === "quantity" && firstItem) {
          const q = Number(value);
          if (!Number.isInteger(q) || q <= 0) throw new Error("Qty must be a positive integer");
          if (q === firstItem.quantity) return;
          payload.sale_item_id = firstItem.id;
          payload.quantity = q;
        } else if (field === "selling_price" && firstItem) {
          const p = Math.round(Number(value) * 100);
          if (Number.isNaN(p) || p < 0) throw new Error("Price cannot be negative");
          if (p === firstItem.selling_price) return;
          payload.sale_item_id = firstItem.id;
          payload.selling_price = p;
        } else if (field === "discount" || field === "shipping_charged" || field === "shipping_cost") {
          const paise = Math.round(Number(value) * 100);
          if (Number.isNaN(paise) || paise < 0) throw new Error("Amount cannot be negative");
          payload[field] = paise;
        } else {
          payload[field] = value;
        }

        const res = await fetch("/api/finance/sales", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Update rejected");
        showToast("Saved ✓");
        await Promise.all([loadSales(), syncFromDatabase()]);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not save change");
      }
    },
    [loadSales, syncFromDatabase]
  );

  const handleVoidConfirm = async () => {
    if (!voidTarget) return;
    try {
      const res = await fetch("/api/finance/sales", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: voidTarget.id,
          action: "void",
          reason: voidReason.trim() || "Voided by owner",
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not void sale");
      showToast(`Voided ${voidTarget.sale_code} — stock restored`);
      setVoidTarget(null);
      setVoidReason("");
      await Promise.all([loadSales(), syncFromDatabase()]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Void failed");
    }
  };

  const handleBulkPasteImport = async () => {
    const valid = parsedPaste.filter((r) => !r.error && r.matchedProductId);
    if (valid.length === 0) return;
    setSubmitting(true);
    setError("");
    try {
      const bulk = valid.map((r) => ({
        sale_date: r.date,
        customer_name: r.customerName,
        source: r.source,
        payment_method: r.paymentMethod,
        payment_status: r.paymentStatus,
        discount: r.discountPaise,
        notes: r.notes || "Imported from sheet",
        items: [
          {
            product_id: r.matchedProductId!,
            quantity: r.quantity,
            selling_price: r.sellingPricePaise,
          },
        ],
      }));

      const res = await fetch("/api/finance/sales", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bulk }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Bulk import failed");
      showToast(`Imported ${valid.length} sales`);
      setPasteModalOpen(false);
      setPasteText("");
      setParsedPaste([]);
      await Promise.all([loadSales(), syncFromDatabase()]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Import failed");
    } finally {
      setSubmitting(false);
    }
  };

  const columns = useMemo<ColumnDef<SaleRow>[]>(
    () => [
      {
        accessorKey: "sale_date",
        header: "Date",
        cell: ({ row }) => (
          <span className="whitespace-nowrap">{formatISTDate(row.original.sale_date)}</span>
        ),
      },
      {
        accessorKey: "sale_code",
        header: "Code",
        cell: ({ row }) => (
          <span className="font-mono font-semibold text-[#4A0612] whitespace-nowrap">
            {row.original.sale_code}
          </span>
        ),
      },
      {
        id: "product",
        header: "Product",
        cell: ({ row }) => {
          const items = row.original.items;
          const first = items[0];
          if (!first) return "—";
          return (
            <div className="flex items-center gap-2 min-w-[170px]">
              <img
                src={first.primary_image || "/images/product-1-a.jpg"}
                alt=""
                className="w-7 h-7 rounded-xs object-cover border border-[#4A0612]/15 shrink-0"
              />
              <div className="min-w-0">
                <p className="truncate font-medium text-[#1E1A1A] max-w-[150px]">{first.product_name}</p>
                {items.length > 1 && (
                  <span className="text-[10px] text-[#6B1F2E]">+{items.length - 1} more item(s)</span>
                )}
              </div>
            </div>
          );
        },
      },
      {
        id: "qty",
        header: "Qty",
        cell: ({ row }) => {
          const first = row.original.items[0];
          const totalQty = row.original.items.reduce((s, i) => s + i.quantity, 0);
          const isEditing = editingCell?.saleId === row.original.id && editingCell.field === "quantity";
          if (isEditing && first) {
            return (
              <input
                type="number"
                min={1}
                autoFocus
                value={cellDraft}
                onChange={(e) => setCellDraft(e.target.value)}
                onBlur={() => void commitCellEdit(row.original, "quantity", cellDraft)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void commitCellEdit(row.original, "quantity", cellDraft);
                  if (e.key === "Escape") setEditingCell(null);
                }}
                className="w-14 px-1.5 py-1 border border-[#4A0612] rounded-xs text-xs bg-white"
              />
            );
          }
          return (
            <button
              type="button"
              disabled={Boolean(row.original.voided_at) || row.original.items.length > 1}
              onClick={() => {
                if (!first) return;
                setEditingCell({ saleId: row.original.id, field: "quantity" });
                setCellDraft(String(first.quantity));
              }}
              className="px-1.5 py-0.5 rounded-xs hover:bg-[#FBF6EE] font-mono disabled:opacity-60"
            >
              {totalQty}
            </button>
          );
        },
      },
      {
        id: "selling_price",
        header: "Sell ₹",
        cell: ({ row }) => {
          const first = row.original.items[0];
          const isEditing = editingCell?.saleId === row.original.id && editingCell.field === "selling_price";
          if (isEditing && first) {
            return (
              <input
                type="number"
                min={0}
                autoFocus
                value={cellDraft}
                onChange={(e) => setCellDraft(e.target.value)}
                onBlur={() => void commitCellEdit(row.original, "selling_price", cellDraft)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void commitCellEdit(row.original, "selling_price", cellDraft);
                  if (e.key === "Escape") setEditingCell(null);
                }}
                className="w-20 px-1.5 py-1 border border-[#4A0612] rounded-xs text-xs bg-white"
              />
            );
          }
          return (
            <button
              type="button"
              disabled={Boolean(row.original.voided_at) || !first}
              onClick={() => {
                if (!first) return;
                setEditingCell({ saleId: row.original.id, field: "selling_price" });
                setCellDraft(String(first.selling_price / 100));
              }}
              className="px-1.5 py-0.5 rounded-xs hover:bg-[#FBF6EE] font-mono whitespace-nowrap"
            >
              {first ? formatINR(first.selling_price) : "—"}
            </button>
          );
        },
      },
      {
        id: "discount",
        header: "Disc ₹",
        cell: ({ row }) => (
          <span className="font-mono whitespace-nowrap">{formatINR(row.original.discount)}</span>
        ),
      },
      {
        id: "cost_price",
        header: "COGS",
        cell: ({ row }) => (
          <span className="font-mono text-[#1E1A1A]/70 whitespace-nowrap">{formatINR(row.original.cogs)}</span>
        ),
      },
      {
        id: "shipping_charged",
        header: "Ship Chg",
        cell: ({ row }) => (
          <span className="font-mono whitespace-nowrap">{formatINR(row.original.shipping_charged)}</span>
        ),
      },
      {
        id: "shipping_cost",
        header: "Ship Cost",
        cell: ({ row }) => (
          <span className="font-mono whitespace-nowrap">{formatINR(row.original.shipping_cost)}</span>
        ),
      },
      {
        accessorKey: "revenue",
        header: "Revenue",
        cell: ({ row }) => (
          <span className="font-mono font-semibold text-[#1E1A1A] whitespace-nowrap">
            {formatINR(row.original.revenue)}
          </span>
        ),
      },
      {
        accessorKey: "profit",
        header: "Profit",
        cell: ({ row }) => (
          <span
            className={cn(
              "font-mono font-semibold whitespace-nowrap",
              row.original.profit >= 0 ? "text-emerald-700" : "text-red-700"
            )}
          >
            {formatINR(row.original.profit)} ({row.original.margin_pct}%)
          </span>
        ),
      },
      {
        accessorKey: "customer_name",
        header: "Customer",
        cell: ({ row }) => {
          const isEditing = editingCell?.saleId === row.original.id && editingCell.field === "customer_name";
          if (isEditing) {
            return (
              <input
                type="text"
                autoFocus
                value={cellDraft}
                onChange={(e) => setCellDraft(e.target.value)}
                onBlur={() => void commitCellEdit(row.original, "customer_name", cellDraft)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void commitCellEdit(row.original, "customer_name", cellDraft);
                  if (e.key === "Escape") setEditingCell(null);
                }}
                className="w-28 px-1.5 py-1 border border-[#4A0612] rounded-xs text-xs bg-white"
              />
            );
          }
          return (
            <button
              type="button"
              disabled={Boolean(row.original.voided_at)}
              onClick={() => {
                setEditingCell({ saleId: row.original.id, field: "customer_name" });
                setCellDraft(row.original.customer_name);
              }}
              className="text-left truncate max-w-[120px] hover:underline"
            >
              {row.original.customer_name}
            </button>
          );
        },
      },
      {
        accessorKey: "source",
        header: "Source",
        cell: ({ row }) => (
          <select
            value={row.original.source}
            disabled={Boolean(row.original.voided_at)}
            onChange={(e) => void commitCellEdit(row.original, "source", e.target.value)}
            className="bg-transparent text-xs capitalize focus:outline-none"
          >
            <option value="instagram">instagram</option>
            <option value="whatsapp">whatsapp</option>
            <option value="offline">offline</option>
            <option value="website">website</option>
          </select>
        ),
      },
      {
        accessorKey: "payment_method",
        header: "Method",
        cell: ({ row }) => (
          <select
            value={row.original.payment_method}
            disabled={Boolean(row.original.voided_at)}
            onChange={(e) => void commitCellEdit(row.original, "payment_method", e.target.value)}
            className="bg-transparent text-xs focus:outline-none"
          >
            <option value="UPI">UPI</option>
            <option value="cash">cash</option>
            <option value="bank">bank</option>
            <option value="COD">COD</option>
          </select>
        ),
      },
      {
        accessorKey: "payment_status",
        header: "Payment",
        cell: ({ row }) => (
          <select
            value={row.original.payment_status}
            disabled={Boolean(row.original.voided_at)}
            onChange={(e) => void commitCellEdit(row.original, "payment_status", e.target.value)}
            className={cn(
              "px-1.5 py-0.5 rounded-xs text-[11px] font-medium border border-[#4A0612]/15",
              row.original.payment_status === "paid"
                ? "bg-emerald-50 text-emerald-800"
                : row.original.payment_status === "pending"
                  ? "bg-amber-50 text-amber-800"
                  : "bg-red-50 text-red-700"
            )}
          >
            <option value="paid">paid</option>
            <option value="pending">pending</option>
            <option value="refunded">refunded</option>
          </select>
        ),
      },
      {
        accessorKey: "order_status",
        header: "Order",
        cell: ({ row }) => (
          <select
            value={row.original.order_status}
            disabled={Boolean(row.original.voided_at)}
            onChange={(e) => void commitCellEdit(row.original, "order_status", e.target.value)}
            className="bg-transparent text-xs capitalize focus:outline-none"
          >
            <option value="confirmed">confirmed</option>
            <option value="shipped">shipped</option>
            <option value="delivered">delivered</option>
            <option value="cancelled">cancelled</option>
            <option value="returned">returned</option>
          </select>
        ),
      },
      {
        accessorKey: "notes",
        header: "Notes",
        cell: ({ row }) => {
          const isEditing = editingCell?.saleId === row.original.id && editingCell.field === "notes";
          if (isEditing) {
            return (
              <input
                type="text"
                autoFocus
                value={cellDraft}
                onChange={(e) => setCellDraft(e.target.value)}
                onBlur={() => void commitCellEdit(row.original, "notes", cellDraft)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void commitCellEdit(row.original, "notes", cellDraft);
                  if (e.key === "Escape") setEditingCell(null);
                }}
                className="w-32 px-1.5 py-1 border border-[#4A0612] rounded-xs text-xs bg-white"
              />
            );
          }
          return (
            <button
              type="button"
              disabled={Boolean(row.original.voided_at)}
              onClick={() => {
                setEditingCell({ saleId: row.original.id, field: "notes" });
                setCellDraft(row.original.notes || "");
              }}
              className="text-left truncate max-w-[120px] text-[#1E1A1A]/60 hover:text-[#1E1A1A]"
            >
              {row.original.notes || "—"}
            </button>
          );
        },
      },
      {
        id: "actions",
        header: "",
        cell: ({ row }) =>
          row.original.voided_at ? (
            <span className="text-[10px] uppercase font-semibold text-red-700">Voided</span>
          ) : (
            <button
              type="button"
              onClick={() => setVoidTarget(row.original)}
              title="Void sale (restores stock)"
              className="inline-flex items-center gap-1 px-2 py-1 text-[10px] text-red-700 hover:bg-red-50 border border-red-200 rounded-xs"
            >
              <Ban className="w-3 h-3" />
              <span>Void</span>
            </button>
          ),
      },
    ],
    [editingCell, cellDraft, commitCellEdit]
  );

  const table = useReactTable({
    data: sales,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  const addSaleFormContent = (
    <form onSubmit={handleRecordSale} className="space-y-3 text-xs font-sans">
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5">
        <div>
          <label className="block font-medium mb-1">Date</label>
          <input
            type="date"
            value={newSale.sale_date}
            onChange={(e) => setNewSale({ ...newSale, sale_date: e.target.value })}
            className="w-full px-2.5 py-2 bg-[#FBF6EE]/40 border border-[#4A0612]/20 rounded-sm"
          />
        </div>
        <div>
          <label className="block font-medium mb-1">Customer</label>
          <input
            type="text"
            placeholder="Customer name"
            value={newSale.customer_name}
            onChange={(e) => setNewSale({ ...newSale, customer_name: e.target.value })}
            className="w-full px-2.5 py-2 bg-[#FBF6EE]/40 border border-[#4A0612]/20 rounded-sm"
          />
        </div>
        <div>
          <label className="block font-medium mb-1">Phone</label>
          <input
            type="text"
            placeholder="+91..."
            value={newSale.customer_phone}
            onChange={(e) => setNewSale({ ...newSale, customer_phone: e.target.value })}
            className="w-full px-2.5 py-2 bg-[#FBF6EE]/40 border border-[#4A0612]/20 rounded-sm"
          />
        </div>
        <div>
          <label className="block font-medium mb-1">Source</label>
          <select
            value={newSale.source}
            onChange={(e) => setNewSale({ ...newSale, source: e.target.value as typeof newSale.source })}
            className="w-full px-2.5 py-2 bg-[#FBF6EE]/40 border border-[#4A0612]/20 rounded-sm"
          >
            <option value="instagram">Instagram</option>
            <option value="whatsapp">WhatsApp</option>
            <option value="offline">Offline</option>
            <option value="website">Website</option>
          </select>
        </div>
        <div>
          <label className="block font-medium mb-1">Method</label>
          <select
            value={newSale.payment_method}
            onChange={(e) =>
              setNewSale({ ...newSale, payment_method: e.target.value as typeof newSale.payment_method })
            }
            className="w-full px-2.5 py-2 bg-[#FBF6EE]/40 border border-[#4A0612]/20 rounded-sm"
          >
            <option value="UPI">UPI</option>
            <option value="cash">Cash</option>
            <option value="bank">Bank</option>
            <option value="COD">COD</option>
          </select>
        </div>
        <div>
          <label className="block font-medium mb-1">Payment Status</label>
          <select
            value={newSale.payment_status}
            onChange={(e) =>
              setNewSale({ ...newSale, payment_status: e.target.value as typeof newSale.payment_status })
            }
            className="w-full px-2.5 py-2 bg-[#FBF6EE]/40 border border-[#4A0612]/20 rounded-sm"
          >
            <option value="paid">Paid</option>
            <option value="pending">Pending</option>
            <option value="refunded">Refunded</option>
          </select>
        </div>
      </div>

      {/* Product line items */}
      <div className="space-y-2">
        {newItems.map((item, idx) => (
          <div key={idx} className="grid grid-cols-12 gap-2 items-end">
            <div className="col-span-6 sm:col-span-6">
              <label className="block font-medium mb-1">Product #{idx + 1}</label>
              <select
                value={item.product_id}
                onChange={(e) => {
                  const p = products.find((prod) => prod.id === e.target.value);
                  setNewItems((prev) =>
                    prev.map((row, i) =>
                      i === idx
                        ? {
                          ...row,
                          product_id: e.target.value,
                          selling_price_inr: p ? String(getEffectivePriceAtDate(p, newSale.sale_date) / 100) : row.selling_price_inr,
                        }
                        : row
                    )
                  );
                }}
                className="w-full px-2.5 py-2 bg-[#FBF6EE]/40 border border-[#4A0612]/20 rounded-sm"
              >
                <option value="">Select product...</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.sku}) — Stock: {p.stock}
                  </option>
                ))}
              </select>
            </div>
            <div className="col-span-2 sm:col-span-2">
              <label className="block font-medium mb-1">Qty</label>
              <input
                type="number"
                min={1}
                step={1}
                required
                value={item.quantity}
                onChange={(e) =>
                  setNewItems((prev) =>
                    prev.map((row, i) => (i === idx ? { ...row, quantity: Number(e.target.value) } : row))
                  )
                }
                className="w-full px-2.5 py-2 bg-[#FBF6EE]/40 border border-[#4A0612]/20 rounded-sm"
              />
            </div>
            <div className="col-span-3 sm:col-span-3">
              <label className="block font-medium mb-1">Sell Price (₹)</label>
              <input
                type="number"
                min={0}
                required
                value={item.selling_price_inr}
                onChange={(e) =>
                  setNewItems((prev) =>
                    prev.map((row, i) => (i === idx ? { ...row, selling_price_inr: e.target.value } : row))
                  )
                }
                className="w-full px-2.5 py-2 bg-[#FBF6EE]/40 border border-[#4A0612]/20 rounded-sm"
              />
            </div>
            <div className="col-span-1 flex justify-end">
              {newItems.length > 1 && (
                <button
                  type="button"
                  onClick={() => setNewItems((prev) => prev.filter((_, i) => i !== idx))}
                  className="p-2 text-red-600 hover:bg-red-50 rounded-xs"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        ))}
        <button
          type="button"
          onClick={() => {
            const first = products[0];
            setNewItems((prev) => [
              ...prev,
              { product_id: first?.id || "", quantity: 1, selling_price_inr: first ? String(getEffectivePriceAtDate(first, newSale.sale_date) / 100) : "" },
            ]);
          }}
          className="text-[11px] text-[#6B1F2E] font-medium hover:underline"
        >
          + Add another product to this sale
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 items-end">
        <div>
          <label className="block font-medium mb-1">Discount (₹)</label>
          <input
            type="number"
            min={0}
            value={newSale.discount_inr}
            onChange={(e) => setNewSale({ ...newSale, discount_inr: e.target.value })}
            className="w-full px-2.5 py-2 bg-[#FBF6EE]/40 border border-[#4A0612]/20 rounded-sm"
          />
        </div>
        <div>
          <label className="block font-medium mb-1">Ship Charged (₹)</label>
          <input
            type="number"
            min={0}
            value={newSale.shipping_charged_inr}
            onChange={(e) => setNewSale({ ...newSale, shipping_charged_inr: e.target.value })}
            className="w-full px-2.5 py-2 bg-[#FBF6EE]/40 border border-[#4A0612]/20 rounded-sm"
          />
        </div>
        <div>
          <label className="block font-medium mb-1">Courier Cost (₹)</label>
          <input
            type="number"
            min={0}
            value={newSale.shipping_cost_inr}
            onChange={(e) => setNewSale({ ...newSale, shipping_cost_inr: e.target.value })}
            className="w-full px-2.5 py-2 bg-[#FBF6EE]/40 border border-[#4A0612]/20 rounded-sm"
          />
        </div>
        <div>
          <label className="block font-medium mb-1">Notes</label>
          <input
            type="text"
            placeholder="Optional note"
            value={newSale.notes}
            onChange={(e) => setNewSale({ ...newSale, notes: e.target.value })}
            className="w-full px-2.5 py-2 bg-[#FBF6EE]/40 border border-[#4A0612]/20 rounded-sm"
          />
        </div>
        <button
          type="submit"
          disabled={submitting}
          className="px-4 py-2.5 bg-[#4A0612] hover:bg-[#6B1F2E] text-[#FCEDEA] font-semibold uppercase tracking-wider rounded-sm disabled:opacity-50"
        >
          {submitting ? "Saving..." : "Record Sale"}
        </button>
      </div>
    </form>
  );

  return (
    <div className="space-y-5">
      {toast && (
        <div className="fixed top-6 right-6 z-50 bg-[#4A0612] text-[#FCEDEA] px-4 py-2.5 rounded-sm shadow-lg flex items-center gap-2 text-xs font-sans">
          <CheckCircle2 className="w-4 h-4 text-[#25D366]" />
          <span>{toast}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl text-[#1E1A1A] font-normal">Sales Sheet ({total})</h1>
          <p className="text-xs font-sans text-[#1E1A1A]/60">
            Click any editable cell to edit inline (Enter saves, Esc cancels). Every sale deducts stock atomically.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setPasteModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-[#4A0612]/20 text-xs font-sans font-medium rounded-sm hover:bg-[#FBF6EE]"
          >
            <ClipboardPaste className="w-3.5 h-3.5 text-[#6B1F2E]" />
            <span>Paste from Sheets</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileAddOpen(true)}
            className="sm:hidden inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#4A0612] text-[#FCEDEA] text-xs font-semibold uppercase tracking-wider rounded-sm"
          >
            <Plus className="w-4 h-4" />
            <span>Add Sale</span>
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="p-3 bg-red-50 border border-red-200 rounded-sm text-xs text-red-700 font-sans flex justify-between items-center">
          <span>{error}</span>
          <button type="button" onClick={() => setError("")}><X className="w-4 h-4" /></button>
        </div>
      )}

      {/* Desktop Fast-Entry "+ Add sale" bar */}
      <div className="hidden sm:block bg-white p-4 rounded-sm border border-[#4A0612]/15">
        <p className="text-[11px] font-sans font-semibold uppercase tracking-wider text-[#4A0612] mb-3">
          + Add Sale (Fast Entry)
        </p>
        {addSaleFormContent}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2.5 bg-white p-3.5 rounded-sm border border-[#4A0612]/10 text-xs font-sans">
        <div className="relative flex-1 min-w-[180px]">
          <Search className="w-3.5 h-3.5 text-[#1E1A1A]/40 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search sale code, customer, product, SKU..."
            className="w-full pl-8 pr-3 py-2 bg-[#FBF6EE]/40 border border-[#4A0612]/15 rounded-sm"
          />
        </div>
        <input
          type="date"
          value={fromDate}
          onChange={(e) => setFromDate(e.target.value)}
          className="px-2.5 py-2 bg-[#FBF6EE]/40 border border-[#4A0612]/15 rounded-sm"
        />
        <input
          type="date"
          value={toDate}
          onChange={(e) => setToDate(e.target.value)}
          className="px-2.5 py-2 bg-[#FBF6EE]/40 border border-[#4A0612]/15 rounded-sm"
        />
        <select
          value={sourceFilter}
          onChange={(e) => setSourceFilter(e.target.value)}
          className="px-2.5 py-2 bg-[#FBF6EE]/40 border border-[#4A0612]/15 rounded-sm"
        >
          <option value="all">All Sources</option>
          <option value="instagram">Instagram</option>
          <option value="whatsapp">WhatsApp</option>
          <option value="offline">Offline</option>
          <option value="website">Website</option>
        </select>
        <select
          value={paymentFilter}
          onChange={(e) => setPaymentFilter(e.target.value)}
          className="px-2.5 py-2 bg-[#FBF6EE]/40 border border-[#4A0612]/15 rounded-sm"
        >
          <option value="all">All Payments</option>
          <option value="paid">Paid</option>
          <option value="pending">Pending</option>
          <option value="refunded">Refunded</option>
        </select>
      </div>

      {/* Mobile Cards View */}
      <div className="sm:hidden space-y-2.5">
        {sales.map((s) => (
          <div
            key={s.id}
            className={cn(
              "bg-white p-3.5 rounded-sm border border-[#4A0612]/15 space-y-2 text-xs font-sans",
              s.voided_at && "opacity-50"
            )}
          >
            <div className="flex items-center justify-between">
              <span className="font-mono font-semibold text-[#4A0612]">{s.sale_code}</span>
              <span className="text-[11px] text-[#1E1A1A]/60">{formatISTDate(s.sale_date)}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="font-medium truncate pr-2">{s.items[0]?.product_name || "Sale"}</span>
              <span className="font-mono font-semibold">{formatINR(s.revenue)}</span>
            </div>
            <div className="flex items-center justify-between text-[11px] text-[#1E1A1A]/70">
              <span>{s.customer_name} · {s.source}</span>
              <span className={s.profit >= 0 ? "text-emerald-700 font-semibold" : "text-red-700"}>
                Profit {formatINR(s.profit)}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Desktop TanStack Spreadsheet */}
      <div
        ref={tableWrapRef}
        className="hidden sm:block bg-white rounded-sm border border-[#4A0612]/15 overflow-x-auto"
      >
        {loading ? (
          <div className="flex items-center justify-center py-12 text-xs text-[#1E1A1A]/60">
            <Loader2 className="w-5 h-5 animate-spin mr-2 text-[#6B1F2E]" /> Loading sales sheet...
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
                      className="py-2.5 px-2.5 font-semibold whitespace-nowrap cursor-pointer select-none"
                    >
                      {flexRender(header.column.columnDef.header, header.getContext())}
                    </th>
                  ))}
                </tr>
              ))}
            </thead>
            <tbody className="divide-y divide-[#4A0612]/5">
              {table.getRowModel().rows.map((row) => (
                <tr
                  key={row.id}
                  className={cn(
                    "hover:bg-[#FBF6EE]/40 transition-colors",
                    row.original.voided_at && "bg-gray-50 opacity-55 line-through"
                  )}
                >
                  {row.getVisibleCells().map((cell) => (
                    <td key={cell.id} className="py-2 px-2.5">
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </tr>
              ))}
              {sales.length === 0 && (
                <tr>
                  <td colSpan={columns.length} className="py-10 text-center text-[#1E1A1A]/50">
                    No sales recorded yet. Use the + Add Sale bar above or Paste from Sheets.
                  </td>
                </tr>
              )}
            </tbody>
            {sales.length > 0 && (
              <tfoot>
                <tr className="bg-[#FBF6EE] border-t-2 border-[#4A0612]/20 font-semibold text-xs">
                  <td className="py-2.5 px-2.5" colSpan={3}>
                    Filtered Totals ({totals.count} active sales)
                  </td>
                  <td className="py-2.5 px-2.5 font-mono">{totals.qty}</td>
                  <td colSpan={2} />
                  <td className="py-2.5 px-2.5 font-mono">{formatINR(totals.cogs)}</td>
                  <td colSpan={2} />
                  <td className="py-2.5 px-2.5 font-mono text-[#4A0612]">{formatINR(totals.revenue)}</td>
                  <td className="py-2.5 px-2.5 font-mono text-emerald-700">{formatINR(totals.profit)}</td>
                  <td colSpan={7} />
                </tr>
              </tfoot>
            )}
          </table>
        )}
      </div>

      {/* Pagination */}
      {total > 50 && (
        <div className="flex items-center justify-between text-xs font-sans">
          <span className="text-[#1E1A1A]/60">Page {page} · {total} total sales</span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="px-3 py-1.5 bg-white border border-[#4A0612]/20 rounded-sm disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page * 50 >= total}
              onClick={() => setPage((p) => p + 1)}
              className="px-3 py-1.5 bg-white border border-[#4A0612]/20 rounded-sm disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}

      {/* Mobile Add Sale Bottom Sheet */}
      {mobileAddOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:hidden">
          <div className="w-full max-h-[90vh] overflow-y-auto bg-white rounded-t-xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#4A0612]/10 pb-3">
              <h2 className="font-display text-xl">Record Sale</h2>
              <button type="button" onClick={() => setMobileAddOpen(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            {addSaleFormContent}
          </div>
        </div>
      )}

      {/* Paste from Google Sheets Modal */}
      {pasteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-sm border border-[#4A0612]/15 max-w-3xl w-full max-h-[85vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#4A0612]/10 pb-3">
              <div>
                <h2 className="font-display text-2xl">Paste from Google Sheets / Excel</h2>
                <p className="text-[11px] text-[#1E1A1A]/60 font-sans">
                  Columns: Date | Product Name or SKU | Qty | Selling Price (₹) | Discount (₹) | Customer | Source | Method | Payment Status | Notes
                </p>
              </div>
              <button type="button" onClick={() => setPasteModalOpen(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>

            <textarea
              rows={6}
              value={pasteText}
              onChange={(e) => {
                setPasteText(e.target.value);
                setParsedPaste(parsePastedSalesRows(e.target.value, products));
              }}
              placeholder={"2026-11-26\tALB-ER-001\t1\t2499\t0\tAnanya\tinstagram\tUPI\tpaid\tFestive order"}
              className="w-full p-3 bg-[#FBF6EE]/40 border border-[#4A0612]/20 rounded-sm text-xs font-mono"
            />

            {parsedPaste.length > 0 && (
              <div className="border border-[#4A0612]/15 rounded-sm overflow-x-auto">
                <table className="w-full text-left text-[11px] font-sans">
                  <thead className="bg-[#FBF6EE]">
                    <tr>
                      <th className="p-2">Row</th>
                      <th className="p-2">Product</th>
                      <th className="p-2">Qty</th>
                      <th className="p-2">Sell ₹</th>
                      <th className="p-2">Customer</th>
                      <th className="p-2">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {parsedPaste.map((r) => (
                      <tr key={r.rowNumber} className="border-t border-[#4A0612]/10">
                        <td className="p-2">{r.rowNumber}</td>
                        <td className="p-2">{r.matchedProductName || r.productQuery}</td>
                        <td className="p-2">{r.quantity}</td>
                        <td className="p-2">{formatINR(r.sellingPricePaise)}</td>
                        <td className="p-2">{r.customerName}</td>
                        <td className="p-2">
                          {r.error ? (
                            <span className="text-red-700">{r.error}</span>
                          ) : (
                            <span className="text-emerald-700 font-medium">Ready</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPasteModalOpen(false)}
                className="px-4 py-2 border border-[#4A0612]/20 rounded-sm text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting || parsedPaste.filter((r) => !r.error).length === 0}
                onClick={handleBulkPasteImport}
                className="px-4 py-2 bg-[#4A0612] text-[#FCEDEA] rounded-sm text-xs font-semibold uppercase tracking-wider disabled:opacity-40"
              >
                Import {parsedPaste.filter((r) => !r.error).length} Valid Row(s)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Void Confirmation Modal */}
      {voidTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-sm border border-[#4A0612]/15 max-w-md w-full p-6 space-y-4">
            <h2 className="font-display text-2xl text-[#1E1A1A]">Void {voidTarget.sale_code}?</h2>
            <p className="text-xs font-sans text-[#1E1A1A]/70">
              This will mark the sale as voided (greyed out in the ledger) and restore stock for all items in this order.
            </p>
            <div>
              <label className="block text-xs font-semibold mb-1">Reason *</label>
              <input
                type="text"
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                placeholder="e.g. Customer cancelled before dispatch"
                className="w-full px-3 py-2 border border-[#4A0612]/20 rounded-sm text-xs"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setVoidTarget(null)}
                className="px-4 py-2 border border-[#4A0612]/20 rounded-sm text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleVoidConfirm}
                className="px-4 py-2 bg-red-700 text-white rounded-sm text-xs font-semibold"
              >
                Confirm Void &amp; Restore Stock
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function FinanceSalesPage() {
  return (
    <Suspense fallback={<div className="py-12 text-center text-xs">Loading sales sheet...</div>}>
      <SalesSheetContent />
    </Suspense>
  );
}

