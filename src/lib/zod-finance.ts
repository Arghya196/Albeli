// ═══════════════════════════════════════════════════════════════
// ALBELI — Zod Validation Schemas for Finance & Inventory
// ═══════════════════════════════════════════════════════════════
import { z } from "zod";

export const saleItemInputSchema = z.object({
  product_id: z.string().min(1, "Product is required"),
  variant_id: z.string().optional().nullable(),
  quantity: z.number().int("Quantity must be a whole number").positive("Quantity must be at least 1"),
  selling_price: z.number().int().min(0, "Selling price cannot be negative"),
});

export const createSaleSchema = z.object({
  customer_name: z.string().trim().max(120).default("Walk-in / DM Guest"),
  customer_phone: z.string().trim().max(30).optional().nullable(),
  source: z.enum(["whatsapp", "instagram", "offline", "website"]).default("instagram"),
  payment_method: z.enum(["UPI", "cash", "bank", "COD"]).default("UPI"),
  payment_status: z.enum(["pending", "paid", "refunded"]).default("paid"),
  order_status: z
    .enum(["confirmed", "shipped", "delivered", "cancelled", "returned"])
    .default("confirmed"),
  shipping_charged: z.number().int().min(0, "Shipping charged cannot be negative").default(0),
  shipping_cost: z.number().int().min(0, "Shipping cost cannot be negative").default(0),
  discount: z.number().int().min(0, "Discount cannot be negative").default(0),
  gst_amount: z.number().int().min(0).default(0),
  notes: z.string().trim().max(1000).optional().nullable(),
  enquiry_id: z.string().trim().max(80).optional().nullable(),
  sale_date: z.string().optional(),
  is_placeholder: z.boolean().optional().default(false),
  items: z.array(saleItemInputSchema).min(1, "Add at least one product"),
});

export const updateSaleSchema = z.object({
  id: z.string().uuid("Valid sale ID required"),
  customer_name: z.string().trim().min(1).max(120).optional(),
  customer_phone: z.string().trim().max(30).optional().nullable(),
  source: z.enum(["whatsapp", "instagram", "offline", "website"]).optional(),
  payment_method: z.enum(["UPI", "cash", "bank", "COD"]).optional(),
  payment_status: z.enum(["pending", "paid", "refunded"]).optional(),
  order_status: z.enum(["confirmed", "shipped", "delivered", "cancelled", "returned"]).optional(),
  shipping_charged: z.number().int().min(0).optional(),
  shipping_cost: z.number().int().min(0).optional(),
  discount: z.number().int().min(0).optional(),
  notes: z.string().trim().max(1000).optional().nullable(),
  sale_date: z.string().optional(),
  // Optional inline item qty/price edit
  sale_item_id: z.string().uuid().optional(),
  quantity: z.number().int().positive().optional(),
  selling_price: z.number().int().min(0).optional(),
});

export const voidSaleSchema = z.object({
  id: z.string().uuid("Valid sale ID required"),
  action: z.literal("void"),
  reason: z.string().trim().min(2, "Please provide a void reason").max(300),
});

export const adjustStockSchema = z.object({
  action: z.literal("adjust"),
  product_id: z.string().min(1),
  change: z.number().int("Stock change must be an integer").refine((n) => n !== 0, "Change cannot be 0"),
  reason: z.enum(["restock", "return", "damage", "correction"]),
  note: z.string().trim().max(300).optional().default(""),
});

export const addRestockSchema = z.object({
  action: z.literal("restock"),
  product_id: z.string().min(1),
  supplier: z.string().trim().min(1, "Supplier name is required").max(120),
  restock_date: z.string().optional(),
  quantity: z.number().int().positive("Quantity must be at least 1"),
  unit_cost: z.number().int().min(0, "Unit cost cannot be negative"),
  notes: z.string().trim().max(500).optional().default(""),
});

export const bulkInventorySchema = z.object({
  action: z.literal("bulk"),
  product_ids: z.array(z.string().min(1)).min(1),
  add_units: z.number().int().optional(),
  price_percent_change: z.number().min(-90).max(500).optional(),
  reason: z.enum(["restock", "return", "damage", "correction"]).default("correction"),
  note: z.string().trim().max(300).default("Bulk inventory update"),
});

export const expenseSchema = z.object({
  id: z.string().uuid().optional(),
  expense_date: z.string().min(1),
  category: z.enum([
    "raw_material",
    "packaging",
    "courier",
    "ads_marketing",
    "photoshoot",
    "tools_subscriptions",
    "salary_labour",
    "other",
  ]),
  amount: z.number().int().min(0, "Amount cannot be negative"),
  vendor: z.string().trim().max(120).optional().nullable(),
  payment_method: z.enum(["UPI", "cash", "bank", "COD"]).default("UPI"),
  is_recurring: z.boolean().default(false),
  receipt_url: z.string().trim().max(1000).optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
  is_placeholder: z.boolean().optional().default(false),
});

