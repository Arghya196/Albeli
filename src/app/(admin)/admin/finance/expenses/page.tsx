"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Plus, Trash2, Loader2, Receipt } from "lucide-react";
import ImageUploader from "@/components/admin/ImageUploader";
import { formatINR, formatISTDate } from "@/lib/finance-formulas";

interface ExpenseRow {
  id: string;
  expense_date: string;
  category: string;
  amount: number;
  vendor: string | null;
  payment_method: string;
  is_recurring: boolean;
  receipt_url: string | null;
  notes: string | null;
  is_placeholder?: boolean;
}

const EXPENSE_CATEGORIES = [
  { value: "raw_material", label: "Raw Material" },
  { value: "packaging", label: "Packaging" },
  { value: "courier", label: "Courier" },
  { value: "ads_marketing", label: "Ads / Marketing" },
  { value: "photoshoot", label: "Photoshoot" },
  { value: "tools_subscriptions", label: "Tools / Subscriptions" },
  { value: "salary_labour", label: "Salary / Labour" },
  { value: "other", label: "Other" },
];

export default function FinanceExpensesPage() {
  const [expenses, setExpenses] = useState<ExpenseRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [toast, setToast] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    expense_date: new Date().toISOString().slice(0, 10),
    category: "packaging",
    amountInr: "",
    vendor: "",
    payment_method: "UPI",
    is_recurring: false,
    receipt_url: "",
    notes: "",
  });

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 2500);
  };

  const loadExpenses = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (categoryFilter !== "all") params.set("category", categoryFilter);
      const res = await fetch(`/api/finance/expenses?${params.toString()}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not load expenses");
      setExpenses(json.expenses || []);
      setTotal(json.total || 0);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load expenses");
    } finally {
      setLoading(false);
    }
  }, [categoryFilter]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadExpenses();
  }, [loadExpenses]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountPaise = Math.round(Number(form.amountInr) * 100);
    if (Number.isNaN(amountPaise) || amountPaise < 0) {
      setError("Enter a valid non-negative amount");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/finance/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          expense_date: form.expense_date,
          category: form.category,
          amount: amountPaise,
          vendor: form.vendor,
          payment_method: form.payment_method,
          is_recurring: form.is_recurring,
          receipt_url: form.receipt_url || null,
          notes: form.notes,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save expense");
      setForm({
        expense_date: new Date().toISOString().slice(0, 10),
        category: "packaging",
        amountInr: "",
        vendor: "",
        payment_method: "UPI",
        is_recurring: false,
        receipt_url: "",
        notes: "",
      });
      showToast("Expense saved");
      await loadExpenses();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to save expense");
    } finally {
      setSaving(false);
    }
  };

  const handleInlineUpdate = async (row: ExpenseRow, patch: Partial<ExpenseRow>) => {
    try {
      const res = await fetch("/api/finance/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...row, ...patch }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Update failed");
      showToast("Saved");
      await loadExpenses();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Update failed");
    }
  };

  const handleDelete = async (row: ExpenseRow) => {
    if (!confirm(`Delete expense "${row.vendor || row.category}" (${formatINR(row.amount)})?`)) return;
    try {
      const res = await fetch(`/api/finance/expenses?id=${encodeURIComponent(row.id)}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Delete failed");
      showToast("Expense deleted");
      await loadExpenses();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Delete failed");
    }
  };

  return (
    <div className="space-y-6">
      {toast && (
        <div className="fixed top-6 right-6 z-50 bg-[#4A0612] text-[#FCEDEA] px-4 py-2.5 rounded-sm shadow-lg flex items-center gap-2 text-xs font-sans">
          <CheckCircle2 className="w-4 h-4 text-[#25D366]" />
          <span>{toast}</span>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl text-[#1E1A1A] font-normal">Expenses Sheet</h1>
          <p className="text-xs font-sans text-[#1E1A1A]/60">
            Track raw materials, packaging, courier, ads, and recurring monthly costs. Total: <strong>{formatINR(total)}</strong>
          </p>
        </div>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3 py-2 bg-white border border-[#4A0612]/20 rounded-sm text-xs font-sans"
        >
          <option value="all">All Categories</option>
          {EXPENSE_CATEGORIES.map((c) => (
            <option key={c.value} value={c.value}>{c.label}</option>
          ))}
        </select>
      </div>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-sm text-xs text-red-700 font-sans">
          {error}
        </div>
      )}

      {/* Add Expense Form */}
      <form onSubmit={handleAdd} className="bg-white p-4 rounded-sm border border-[#4A0612]/15 space-y-4">
        <div className="flex items-center gap-2 text-xs font-sans font-semibold text-[#4A0612] uppercase tracking-wider">
          <Receipt className="w-3.5 h-3.5" />
          <span>+ Add Expense</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs font-sans">
          <div>
            <label className="block font-medium mb-1">Date</label>
            <input
              type="date"
              required
              value={form.expense_date}
              onChange={(e) => setForm({ ...form, expense_date: e.target.value })}
              className="w-full px-3 py-2 bg-[#FBF6EE]/40 border border-[#4A0612]/20 rounded-sm"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Category</label>
            <select
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              className="w-full px-3 py-2 bg-[#FBF6EE]/40 border border-[#4A0612]/20 rounded-sm"
            >
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>{c.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Amount (₹ INR) *</label>
            <input
              type="number"
              min={0}
              step="0.01"
              required
              placeholder="e.g. 1500"
              value={form.amountInr}
              onChange={(e) => setForm({ ...form, amountInr: e.target.value })}
              className="w-full px-3 py-2 bg-[#FBF6EE]/40 border border-[#4A0612]/20 rounded-sm"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Vendor</label>
            <input
              type="text"
              placeholder="e.g. Delhivery / Meta"
              value={form.vendor}
              onChange={(e) => setForm({ ...form, vendor: e.target.value })}
              className="w-full px-3 py-2 bg-[#FBF6EE]/40 border border-[#4A0612]/20 rounded-sm"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Payment Method</label>
            <select
              value={form.payment_method}
              onChange={(e) => setForm({ ...form, payment_method: e.target.value })}
              className="w-full px-3 py-2 bg-[#FBF6EE]/40 border border-[#4A0612]/20 rounded-sm"
            >
              <option value="UPI">UPI</option>
              <option value="cash">Cash</option>
              <option value="bank">Bank</option>
              <option value="COD">COD</option>
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Notes</label>
            <input
              type="text"
              placeholder="Optional note"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="w-full px-3 py-2 bg-[#FBF6EE]/40 border border-[#4A0612]/20 rounded-sm"
            />
          </div>
          <div className="flex items-end">
            <label className="inline-flex items-center gap-2 py-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.is_recurring}
                onChange={(e) => setForm({ ...form, is_recurring: e.target.checked })}
                className="accent-[#4A0612]"
              />
              <span>Recurring Monthly</span>
            </label>
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              disabled={saving}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-[#4A0612] hover:bg-[#6B1F2E] text-[#FCEDEA] font-semibold uppercase tracking-wider rounded-sm disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{saving ? "Saving..." : "Add Expense"}</span>
            </button>
          </div>
        </div>

        <ImageUploader
          label="Receipt image (stored in private bucket)"
          value={form.receipt_url}
          onChange={(next) => setForm({ ...form, receipt_url: String(next) })}
        />
      </form>

      {/* Expenses Table */}
      <div className="bg-white rounded-sm border border-[#4A0612]/10 overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-12 text-xs text-[#1E1A1A]/60">
            <Loader2 className="w-5 h-5 animate-spin mr-2 text-[#6B1F2E]" /> Loading expenses...
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs font-sans">
              <thead>
                <tr className="bg-[#FBF6EE] border-b border-[#4A0612]/10 text-[11px] uppercase tracking-wider text-[#1E1A1A]/60">
                  <th className="py-3 px-3">Date</th>
                  <th className="py-3 px-3">Category</th>
                  <th className="py-3 px-3">Vendor</th>
                  <th className="py-3 px-3">Amount</th>
                  <th className="py-3 px-3">Method</th>
                  <th className="py-3 px-3">Recurring</th>
                  <th className="py-3 px-3">Notes</th>
                  <th className="py-3 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#4A0612]/5">
                {expenses.map((row) => (
                  <tr key={row.id} className="hover:bg-[#FBF6EE]/40">
                    <td className="py-2.5 px-3 whitespace-nowrap">{formatISTDate(row.expense_date)}</td>
                    <td className="py-2.5 px-3 capitalize">{row.category.replace("_", " ")}</td>
                    <td className="py-2.5 px-3">
                      <input
                        defaultValue={row.vendor || ""}
                        onBlur={(e) => {
                          if (e.target.value !== (row.vendor || "")) {
                            void handleInlineUpdate(row, { vendor: e.target.value });
                          }
                        }}
                        className="bg-transparent border-b border-transparent focus:border-[#6B1F2E] outline-none w-32"
                      />
                    </td>
                    <td className="py-2.5 px-3 font-mono font-semibold text-[#4A0612]">
                      {formatINR(row.amount)}
                    </td>
                    <td className="py-2.5 px-3">{row.payment_method}</td>
                    <td className="py-2.5 px-3">
                      <input
                        type="checkbox"
                        checked={row.is_recurring}
                        onChange={(e) => void handleInlineUpdate(row, { is_recurring: e.target.checked })}
                        className="accent-[#4A0612]"
                      />
                    </td>
                    <td className="py-2.5 px-3 max-w-xs truncate text-[#1E1A1A]/70">{row.notes || "—"}</td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => void handleDelete(row)}
                        className="p-1 text-red-600 hover:bg-red-50 rounded-xs"
                        aria-label="Delete expense"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
                {expenses.length === 0 && (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-[#1E1A1A]/50">
                      No expenses recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

