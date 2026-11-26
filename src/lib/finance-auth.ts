// ═══════════════════════════════════════════════════════════════
// ALBELI — Finance Server-Side Role Guard (Owner & Admin Only)
// Staff and customer roles are strictly denied.
// ═══════════════════════════════════════════════════════════════
import { cookies } from "next/headers";
import { connection } from "next/server";
import {
  ADMIN_COOKIE_NAME,
  DEV_COOKIE_NAME,
  getCurrentUser,
  isAdmin,
  verifyAdminSessionToken,
} from "@/lib/auth";

export interface FinanceActor {
  actor: string;
  role: "owner" | "admin";
}

/**
 * Verifies that the current request belongs to an owner or admin.
 * Rejects staff, customers, and unauthenticated callers.
 */
export async function requireFinanceAdmin(): Promise<FinanceActor> {
  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  const devCookie = cookieStore.get(DEV_COOKIE_NAME)?.value;

  if (verifyAdminSessionToken(token) || devCookie === "true") {
    return { actor: "owner", role: "owner" };
  }

  const user = await getCurrentUser();
  if (!user) {
    throw new FinanceAuthError("Authentication required.", 401);
  }

  if (!isAdmin(user)) {
    throw new FinanceAuthError(
      "Access denied. Finance is restricted to owner and admin roles.",
      403
    );
  }

  return {
    actor: user.email || user.id,
    role: user.role === "owner" ? "owner" : "admin",
  };
}

/**
 * Returns the current admin role ("owner" | "admin" | "staff" | null) for UI gating.
 */
export async function getServerAdminRole(): Promise<"owner" | "admin" | "staff" | null> {
  try {
    await connection();
  } catch {}
  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  const devCookie = cookieStore.get(DEV_COOKIE_NAME)?.value;

  if (verifyAdminSessionToken(token) || devCookie === "true") {
    return "owner";
  }

  const user = await getCurrentUser();
  if (!user) return null;
  if (user.role === "owner" || user.role === "admin" || user.role === "staff") {
    return user.role;
  }
  return null;
}

export class FinanceAuthError extends Error {
  status: number;
  constructor(message: string, status = 403) {
    super(message);
    this.status = status;
  }
}

