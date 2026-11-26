"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type { PlaceholderProduct } from "@/lib/placeholder-data";
import { getEffectivePrice, getEffectiveCompareAt, getSaleLabel } from "@/lib/sale-utils";

export interface CartItem {
  productId: string;
  slug: string;
  name: string;
  sku: string;
  category: string;
  price: number; // paise
  compareAtPrice?: number; // paise
  primaryImage: string;
  stock: number;
  quantity: number;
  saleLabel?: string;
}

interface CartState {
  items: CartItem[];
  addItem: (product: PlaceholderProduct, quantity?: number) => { added: boolean; reason?: string };
  updateQuantity: (productId: string, quantity: number) => void;
  removeItem: (productId: string) => void;
  clearCart: () => void;
  syncWithCatalogue: (products: PlaceholderProduct[]) => void;
}

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      items: [],

      addItem: (product, quantity = 1) => {
        if (product.stock <= 0) {
          return { added: false, reason: "This design is currently sold out." };
        }
        const safeQty = Math.max(1, Math.floor(quantity));
        const { items } = get();
        const existing = items.find((item) => item.productId === product.id);

        const effectivePrice = getEffectivePrice(product);
        const effectiveCompareAt = getEffectiveCompareAt(product) ?? undefined;
        const saleLabel = getSaleLabel(product) ?? undefined;

        if (existing) {
          const nextQty = Math.min(product.stock, existing.quantity + safeQty);
          if (nextQty === existing.quantity && existing.quantity >= product.stock) {
            return { added: false, reason: `Only ${product.stock} available in stock.` };
          }
          set({
            items: items.map((item) =>
              item.productId === product.id
                ? {
                    ...item,
                    price: effectivePrice,
                    compareAtPrice: effectiveCompareAt,
                    saleLabel,
                    stock: product.stock,
                    primaryImage: product.primaryImage,
                    quantity: nextQty,
                  }
                : item
            ),
          });
          return { added: true };
        }

        const newItem: CartItem = {
          productId: product.id,
          slug: product.slug,
          name: product.name,
          sku: product.sku,
          category: product.category,
          price: effectivePrice,
          compareAtPrice: effectiveCompareAt,
          primaryImage: product.primaryImage,
          stock: product.stock,
          quantity: Math.min(product.stock, safeQty),
          saleLabel,
        };
        set({ items: [newItem, ...items] });
        return { added: true };
      },

      updateQuantity: (productId, quantity) => {
        const { items } = get();
        if (quantity <= 0) {
          set({ items: items.filter((item) => item.productId !== productId) });
          return;
        }
        set({
          items: items.map((item) => {
            if (item.productId !== productId) return item;
            const maxAllowed = item.stock > 0 ? item.stock : 1;
            return {
              ...item,
              quantity: Math.max(1, Math.min(maxAllowed, Math.floor(quantity))),
            };
          }),
        });
      },

      removeItem: (productId) => {
        set({ items: get().items.filter((item) => item.productId !== productId) });
      },

      clearCart: () => {
        set({ items: [] });
      },

      syncWithCatalogue: (products) => {
        const { items } = get();
        if (items.length === 0 || products.length === 0) return;
        const byId = new Map(products.map((p) => [p.id, p]));
        let changed = false;
        const nextItems = items.map((item) => {
          const live = byId.get(item.productId);
          if (!live) return item;
          const livePrice = getEffectivePrice(live);
          const liveCompareAt = getEffectiveCompareAt(live) ?? undefined;
          const liveSaleLabel = getSaleLabel(live) ?? undefined;
          const clampedQty = live.stock > 0 ? Math.min(item.quantity, live.stock) : item.quantity;
          if (
            livePrice !== item.price ||
            liveCompareAt !== item.compareAtPrice ||
            live.stock !== item.stock ||
            live.name !== item.name ||
            live.primaryImage !== item.primaryImage ||
            clampedQty !== item.quantity ||
            liveSaleLabel !== item.saleLabel
          ) {
            changed = true;
            return {
              ...item,
              name: live.name,
              price: livePrice,
              compareAtPrice: liveCompareAt,
              stock: live.stock,
              primaryImage: live.primaryImage,
              quantity: clampedQty,
              saleLabel: liveSaleLabel,
            };
          }
          return item;
        });
        if (changed) set({ items: nextItems });
      },
    }),
    {
      name: "albeli_cart_v1",
      storage: createJSONStorage(() => {
        if (typeof window !== "undefined") {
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
