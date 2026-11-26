"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { PLACEHOLDER_PRODUCTS, PlaceholderProduct } from "@/lib/placeholder-data";

let activeMutations = 0;
let lastMutationAt = 0;

function trackMutation(promise: Promise<Response>, label: string) {
  activeMutations += 1;
  lastMutationAt = Date.now();
  promise
    .then(async (res) => {
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        console.error(`Error syncing ${label}:`, body?.error || res.status);
      }
    })
    .catch((err) => console.error(`Error syncing ${label}:`, err))
    .finally(() => {
      activeMutations = Math.max(0, activeMutations - 1);
      lastMutationAt = Date.now();
    });
}

export interface AdminEnquiry {
  id: string;
  customerName?: string;
  customerContact?: string;
  productName: string;
  channel: "whatsapp" | "instagram" | "custom_design";
  status: "new" | "contacted" | "converted" | "lost";
  notes?: string;
  timestamp: string;
}

import {
  DEFAULT_CATEGORIES,
  DEFAULT_HERO_SLIDES,
  DEFAULT_SETTINGS,
  DEFAULT_REVIEWS,
  DEFAULT_NAVIGATION,
  type AdminCategory,
  type HeroSlide,
  type NavItem,
  type NavigationData,
  type AdminReview,
  type SiteSettingsData,
} from "@/lib/default-data";

export {
  DEFAULT_CATEGORIES,
  DEFAULT_HERO_SLIDES,
  DEFAULT_SETTINGS,
  DEFAULT_REVIEWS,
  DEFAULT_NAVIGATION,
  type AdminCategory,
  type HeroSlide,
  type NavItem,
  type NavigationData,
  type AdminReview,
  type SiteSettingsData,
};

interface AdminState {
  products: PlaceholderProduct[];
  enquiries: AdminEnquiry[];
  categories: AdminCategory[];
  settings: SiteSettingsData;
  navigation: NavigationData;
  reviews: AdminReview[];
  hasSyncedFromDb: boolean;

  // Actions
  addProduct: (product: Omit<PlaceholderProduct, "id">) => void;
  updateProduct: (id: string, updates: Partial<PlaceholderProduct>) => void;
  deleteProduct: (id: string) => void;
  archiveProduct: (id: string) => Promise<void>;
  unarchiveProduct: (id: string) => Promise<void>;
  restoreProduct: (id: string) => Promise<void>;
  permanentDeleteProduct: (id: string) => Promise<void>;
  deleteAllPlaceholders: () => void;
  restoreDefaultVariety: () => void;

  updateEnquiryStatus: (id: string, status: AdminEnquiry["status"]) => void;
  addEnquiry: (enquiry: Omit<AdminEnquiry, "id">) => void;

  addCategory: (
    name: string,
    slug: string,
    parentId?: string | null,
    description?: string,
    imageUrl?: string
  ) => void;
  updateCategory: (id: string, updates: Partial<AdminCategory>) => void;
  deleteCategory: (id: string) => void;

  updateSettings: (updates: Partial<SiteSettingsData>) => void;

  updateNavigation: (nav: Partial<NavigationData>) => void;

  addReview: (review: Omit<AdminReview, "id" | "createdAt">) => void;
  deleteReview: (id: string) => void;
  toggleReviewVisibility: (id: string) => void;

  syncFromDatabase: () => Promise<void>;
}

export const useAdminStore = create<AdminState>()(
  persist(
    (set, get) => ({
      products: PLACEHOLDER_PRODUCTS,

      enquiries: [
        {
          id: "enq-01",
          customerName: "Pooja Malhotra",
          customerContact: "+91 98112 45890",
          productName: "Mayura Peacock Chandbali Earrings",
          channel: "whatsapp",
          status: "converted",
          notes: "Ordered 2 pairs for Delhi wedding. Dispatched via Bluedart.",
          timestamp: "2026-11-26T18:00:00.000Z",
        },
        {
          id: "enq-02",
          customerName: "Kavita Singhal",
          customerContact: "@kavita.singhal",
          productName: "Noorani Polki Emerald Choker",
          channel: "instagram",
          status: "contacted",
          notes: "Enquired about custom emerald bead length.",
          timestamp: "2026-11-25T23:00:00.000Z",
        },
        {
          id: "enq-03",
          customerName: "Simran Kaur",
          customerContact: "+91 99881 23456",
          productName: "Hansak Peacock Carved Hasli Collar",
          channel: "whatsapp",
          status: "new",
          notes: "Wants urgent delivery in Chandigarh for Friday event.",
          timestamp: "2026-11-26T21:00:00.000Z",
        },
      ],

      categories: DEFAULT_CATEGORIES,

      settings: DEFAULT_SETTINGS,

      navigation: {
        header: [
          { id: "nav-h1", label: "Shop", href: "/shop", visible: true },
          { id: "nav-h2", label: "Collections", href: "/collections/all", visible: true },
          { id: "nav-h3", label: "Lookbook", href: "/lookbook", visible: true },
          { id: "nav-h4", label: "Journal", href: "/journal", visible: true },
          { id: "nav-h5", label: "About", href: "/about", visible: true },
          { id: "nav-h6", label: "Contact", href: "/contact", visible: true },
        ],
        footer: [
          { id: "nav-f1", label: "Shop All", href: "/shop", visible: true },
          { id: "nav-f2", label: "About", href: "/about", visible: true },
          { id: "nav-f3", label: "Contact", href: "/contact", visible: true },
          { id: "nav-f4", label: "Shipping", href: "/shipping", visible: true },
          { id: "nav-f5", label: "Care Guide", href: "/materials-care", visible: true },
          { id: "nav-f6", label: "Privacy Policy", href: "/privacy", visible: true },
          { id: "nav-f7", label: "Terms", href: "/terms", visible: true },
        ],
      },

      reviews: DEFAULT_REVIEWS,
      hasSyncedFromDb: false,

      addProduct: (prod) => {
        const id = `prod-${Date.now().toString().slice(-4)}`;
        const newProduct = { ...prod, id } as PlaceholderProduct;
        set({ products: [newProduct, ...get().products] });
        if (typeof window !== "undefined") {
          trackMutation(
            fetch("/api/products", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(newProduct),
            }),
            "product create"
          );
        }
      },

      updateProduct: (id, updates) => {
        set({
          products: get().products.map((p) => (p.id === id ? { ...p, ...updates } : p)),
        });
        if (typeof window !== "undefined") {
          const updated = get().products.find((p) => p.id === id);
          if (updated) {
            trackMutation(
              fetch("/api/products", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(updated),
              }),
              "product update"
            );
          }
        }
      },

      deleteProduct: (id) => {
        set({
          products: get().products.filter((p) => p.id !== id),
        });
        if (typeof window !== "undefined") {
          trackMutation(
            fetch(`/api/products?id=${encodeURIComponent(id)}`, {
              method: "DELETE",
            }),
            "product delete"
          );
        }
      },

      archiveProduct: async (id) => {
        set({
          products: get().products.filter((p) => p.id !== id),
        });
        if (typeof window !== "undefined") {
          trackMutation(
            fetch("/api/products", {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ id, action: "archive" }),
            }),
            "product archive"
          );
        }
      },

      unarchiveProduct: async (id) => {
        if (typeof window !== "undefined") {
          try {
            const res = await fetch("/api/products", {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ id, action: "unarchive" }),
            });
            if (res.ok) {
              const data = await res.json();
              if (data.product) {
                set({
                  products: [
                    data.product,
                    ...get().products.filter((p) => p.id !== id),
                  ],
                });
              }
            }
          } catch (err) {
            console.error("Error unarchiving product:", err);
          }
        }
      },

      restoreProduct: async (id) => {
        if (typeof window !== "undefined") {
          try {
            await fetch("/api/products", {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ id, action: "restore" }),
            });
            await get().syncFromDatabase();
          } catch (err) {
            console.error("Error restoring product:", err);
          }
        }
      },

      permanentDeleteProduct: async (id) => {
        set({
          products: get().products.filter((p) => p.id !== id),
        });
        if (typeof window !== "undefined") {
          try {
            await fetch(`/api/products?id=${id}&permanent=true`, {
              method: "DELETE",
            });
          } catch (err) {
            console.error("Error permanently deleting product:", err);
          }
        }
      },

      deleteAllPlaceholders: () => {
        set({
          products: get().products.filter((p) => !p.isPlaceholder),
        });
      },

      restoreDefaultVariety: () => {
        const current = get().products;
        const customProducts = current.filter((p) => !p.isPlaceholder);
        const customSlugs = new Set(customProducts.map((p) => p.slug));
        const nonConflictingPlaceholders = PLACEHOLDER_PRODUCTS.filter(
          (p) => !customSlugs.has(p.slug)
        );
        const merged = [...customProducts, ...nonConflictingPlaceholders];
        set({ products: merged });
        if (typeof window !== "undefined") {
          // Sync restored products to DB
          merged.forEach((p) => {
            fetch("/api/products", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(p),
            }).catch(() => {});
          });
        }
      },

      updateEnquiryStatus: (id, status) => {
        set({
          enquiries: get().enquiries.map((e) => (e.id === id ? { ...e, status } : e)),
        });
      },

      addEnquiry: (enq) => {
        const id = `enq-${Date.now().toString().slice(-4)}`;
        const newEnq = { ...enq, id };
        set({
          enquiries: [newEnq, ...get().enquiries],
        });
        if (typeof window !== "undefined") {
          fetch("/api/enquiries", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(newEnq),
          }).catch((err) => console.error("Error syncing enquiry to DB:", err));
        }
      },

      addCategory: (name, slug, parentId = null, description = "", imageUrl = "") => {
        const id = parentId ? `sub-${Date.now().toString().slice(-4)}` : `cat-${Date.now().toString().slice(-4)}`;
        const newCat: AdminCategory = {
          id,
          name,
          slug,
          parentId: parentId || null,
          itemCount: 0,
          description,
          imageUrl,
        };
        set({
          categories: [...get().categories, newCat],
        });
        if (typeof window !== "undefined") {
          trackMutation(
            fetch("/api/categories", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(newCat),
            }),
            "category create"
          );
        }
      },

      updateCategory: (id, updates) => {
        set({
          categories: get().categories.map((c) => (c.id === id ? { ...c, ...updates } : c)),
        });
        if (typeof window !== "undefined") {
          const updated = get().categories.find((c) => c.id === id);
          if (updated) {
            trackMutation(
              fetch("/api/categories", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(updated),
              }),
              "category update"
            );
          }
        }
      },

      deleteCategory: (id) => {
        set({
          categories: get().categories.filter((c) => c.id !== id && c.parentId !== id),
        });
        if (typeof window !== "undefined") {
          trackMutation(
            fetch(`/api/categories?id=${encodeURIComponent(id)}`, {
              method: "DELETE",
            }),
            "category delete"
          );
        }
      },

      updateSettings: (updates) => {
        const updated = { ...get().settings, ...updates };
        set({
          settings: updated,
        });
        if (typeof window !== "undefined") {
          trackMutation(
            fetch("/api/settings", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(updated),
            }),
            "settings update"
          );
        }
      },

      updateNavigation: (nav) => {
        const updated = { ...get().navigation, ...nav };
        set({
          navigation: updated,
        });
        if (typeof window !== "undefined") {
          trackMutation(
            fetch("/api/navigation", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(updated),
            }),
            "navigation update"
          );
        }
      },

      addReview: (review) => {
        const id = `rev-${Date.now().toString().slice(-4)}`;
        const newRev: AdminReview = { ...review, id, createdAt: new Date().toISOString() };
        set({
          reviews: [newRev, ...get().reviews],
        });
        if (typeof window !== "undefined") {
          trackMutation(
            fetch("/api/reviews", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(newRev),
            }),
            "review create"
          );
        }
      },

      deleteReview: (id) => {
        set({
          reviews: get().reviews.filter((r) => r.id !== id),
        });
        if (typeof window !== "undefined") {
          trackMutation(
            fetch(`/api/reviews?id=${encodeURIComponent(id)}`, {
              method: "DELETE",
            }),
            "review delete"
          );
        }
      },

      toggleReviewVisibility: (id) => {
        const updatedReviews = get().reviews.map((r) =>
          r.id === id ? { ...r, visible: !r.visible } : r
        );
        set({ reviews: updatedReviews });
        if (typeof window !== "undefined") {
          const changed = updatedReviews.find((r) => r.id === id);
          if (changed) {
            trackMutation(
              fetch("/api/reviews", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(changed),
              }),
              "review toggle"
            );
          }
        }
      },

      syncFromDatabase: async () => {
        if (typeof window === "undefined") return;
        if (activeMutations > 0 || Date.now() - lastMutationAt < 4000) {
          return;
        }
        try {
          const [pRes, cRes, sRes, rRes, nRes] = await Promise.all([
            fetch("/api/products"),
            fetch("/api/categories"),
            fetch("/api/settings"),
            fetch("/api/reviews"),
            fetch("/api/navigation"),
          ]);

          if (activeMutations > 0 || Date.now() - lastMutationAt < 4000) {
            return;
          }

          if (pRes.ok) {
            const pData = await pRes.json();
            if (pData.source === "database" && Array.isArray(pData.products)) {
              const incoming: PlaceholderProduct[] = pData.products;
              if (pData.saleSupported === false) {
                const localSaleById = new Map(
                  get().products.filter((p) => p.sale).map((p) => [p.id, p.sale])
                );
                set({
                  products: incoming.map((p) => ({
                    ...p,
                    sale: p.sale ?? localSaleById.get(p.id),
                  })),
                });
              } else {
                set({ products: incoming });
              }
            }
          }
          if (cRes.ok) {
            const cData = await cRes.json();
            if (cData.source === "database" && Array.isArray(cData.categories)) {
              set({ categories: cData.categories });
            }
          }
          if (sRes.ok) {
            const sData = await sRes.json();
            if (sData.source === "database" && sData.settings && Object.keys(sData.settings).length > 0) {
              set({ settings: { ...get().settings, ...sData.settings } });
            }
          }
          if (rRes.ok) {
            const rData = await rRes.json();
            if (rData.source === "database" && Array.isArray(rData.reviews)) {
              set({ reviews: rData.reviews });
            }
          }
          if (nRes.ok) {
            const nData = await nRes.json();
            if (nData.source === "database" && nData.navigation && (nData.navigation.header || nData.navigation.footer)) {
              set({ navigation: { ...get().navigation, ...nData.navigation } });
            }
          }
          set({ hasSyncedFromDb: true });
        } catch (err) {
          console.error("Database sync failed, continuing with cached data:", err);
        }
      },
    }),
    {
      name: "albeli_admin_store_v3",
      version: 3,
      migrate: (persistedState: unknown) => {
        if (!persistedState || typeof persistedState !== "object") return persistedState;
        const state = persistedState as { products?: PlaceholderProduct[] };
        const oldProducts: PlaceholderProduct[] = state.products || [];
        const customProducts = oldProducts.filter((p) => !p.isPlaceholder);
        const customSlugs = new Set(customProducts.map((p) => p.slug));
        const merged = [
          ...customProducts,
          ...PLACEHOLDER_PRODUCTS.filter((p) => !customSlugs.has(p.slug)),
        ];
        return {
          ...state,
          products: merged,
        };
      },
      storage: createJSONStorage(() => {
        if (typeof window !== "undefined") {
          try {
            const v3Raw = localStorage.getItem("albeli_admin_store_v3");
            const v2Raw = localStorage.getItem("albeli_admin_store_v2");
            if (!v3Raw && v2Raw) {
              const v2Data = JSON.parse(v2Raw);
              if (v2Data?.state) {
                const oldProducts: PlaceholderProduct[] = v2Data.state.products || [];
                const customProducts = oldProducts.filter((p) => !p.isPlaceholder);
                const customSlugs = new Set(customProducts.map((p) => p.slug));
                v2Data.state.products = [
                  ...customProducts,
                  ...PLACEHOLDER_PRODUCTS.filter((p) => !customSlugs.has(p.slug)),
                ];
                localStorage.setItem("albeli_admin_store_v3", JSON.stringify(v2Data));
              }
            } else if (v3Raw) {
              const v3Data = JSON.parse(v3Raw);
              const prods: PlaceholderProduct[] = v3Data?.state?.products || [];
              const jhumkas = prods.filter(
                (p) => p.subcategorySlug === "jhumkas" || p.subcategory?.toLowerCase() === "jhumkas"
              );
              if (jhumkas.length <= 1) {
                const customProducts = prods.filter((p) => !p.isPlaceholder);
                const customSlugs = new Set(customProducts.map((p) => p.slug));
                v3Data.state.products = [
                  ...customProducts,
                  ...PLACEHOLDER_PRODUCTS.filter((p) => !customSlugs.has(p.slug)),
                ];
                localStorage.setItem("albeli_admin_store_v3", JSON.stringify(v3Data));
              }
            }
          } catch {}
          return localStorage;
        }
        return {
          getItem: () => null,
          setItem: () => {},
          removeItem: () => {},
        };
      }),
    }
  )
);
