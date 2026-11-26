import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getServerAdminRole } from "@/lib/finance-auth";
import { FinanceSubNav } from "@/components/admin/FinanceSubNav";

async function FinanceRoleGate({ children }: { children: React.ReactNode }) {
  const role = await getServerAdminRole();

  // Strictly owner and admin only — staff cannot access Finance
  if (role !== "owner" && role !== "admin") {
    redirect("/admin");
  }

  return (
    <div className="space-y-6">
      <FinanceSubNav />
      {children}
    </div>
  );
}

export default function FinanceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense fallback={<div className="py-10 text-center text-xs text-[#1E1A1A]/60">Checking access...</div>}>
      <FinanceRoleGate>{children}</FinanceRoleGate>
    </Suspense>
  );
}
