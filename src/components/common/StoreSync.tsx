"use client";

import { useEffect } from "react";
import { useAdminStore } from "@/lib/store/adminStore";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

/**
 * StoreSync: Runs on client hydration to sync products, categories,
 * reviews, and settings from Supabase database across all devices and browsers,
 * and subscribes to Supabase Realtime for live stock/sales updates.
 */
export function StoreSync() {
  const syncFromDatabase = useAdminStore((s) => s.syncFromDatabase);

  useEffect(() => {
    syncFromDatabase();

    const handleFocus = () => {
      syncFromDatabase();
    };
    window.addEventListener("focus", handleFocus);

    const supabase = getSupabaseBrowserClient();
    const channel = supabase
      ? supabase
          .channel("albeli-live-sync")
          .on(
            "postgres_changes",
            { event: "*", schema: "public", table: "products" },
            () => {
              syncFromDatabase();
            }
          )
          .on(
            "postgres_changes",
            { event: "*", schema: "public", table: "sales" },
            () => {
              syncFromDatabase();
            }
          )
          .subscribe()
      : null;

    return () => {
      window.removeEventListener("focus", handleFocus);
      if (supabase && channel) {
        void supabase.removeChannel(channel);
      }
    };
  }, [syncFromDatabase]);

  return null;
}
