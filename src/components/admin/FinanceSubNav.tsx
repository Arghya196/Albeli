"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  FileSpreadsheet,
  Boxes,
  Receipt,
  FileText,
  IndianRupee,
} from "lucide-react";
import { cn } from "@/lib/utils";

const FINANCE_TABS = [
  { label: "Overview", href: "/admin/finance", icon: BarChart3 },
  { label: "Sales", href: "/admin/finance/sales", icon: FileSpreadsheet },
  { label: "Inventory", href: "/admin/finance/inventory", icon: Boxes },
  { label: "Expenses", href: "/admin/finance/expenses", icon: Receipt },
  { label: "Reports", href: "/admin/finance/reports", icon: FileText },
];

export function FinanceSubNav() {
  const pathname = usePathname();

  return (
    <div className="border-b border-[#4A0612]/15 pb-3 print:hidden">
      <div className="flex items-center gap-2 text-[#6B1F2E] text-[11px] font-sans font-semibold uppercase tracking-widest mb-2">
        <IndianRupee className="w-3.5 h-3.5" />
        <span>Finance &amp; Inventory</span>
      </div>
      <nav
        aria-label="Finance sub-navigation"
        className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none"
      >
        {FINANCE_TABS.map((tab) => {
          const Icon = tab.icon;
          const active =
            tab.href === "/admin/finance"
              ? pathname === "/admin/finance"
              : pathname.startsWith(tab.href);

          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={cn(
                "inline-flex items-center gap-1.5 px-3.5 py-2 rounded-sm text-xs font-sans font-medium whitespace-nowrap transition-colors border",
                active
                  ? "bg-[#4A0612] text-[#FCEDEA] border-[#4A0612]"
                  : "bg-white text-[#1E1A1A]/75 border-[#4A0612]/15 hover:bg-[#FBF6EE] hover:text-[#4A0612]"
              )}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

