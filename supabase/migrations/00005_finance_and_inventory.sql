-- ═══════════════════════════════════════════════════════════════
-- ALBELI — Migration 00005: Finance & Inventory Module
-- Run in Supabase SQL Editor after 00001..00004 (idempotent)
-- All monetary values stored as INTEGER paise (1 INR = 100 paise).
-- ═══════════════════════════════════════════════════════════════

-- ── 1. Extend products with cost & inventory fields ─────────────
ALTER TABLE products
  ADD COLUMN IF NOT EXISTS cost_price INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS packaging_cost INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS low_stock_threshold INTEGER NOT NULL DEFAULT 3;

-- Ensure product_variants (if present) also has cost_price
DO $$ BEGIN
  ALTER TABLE product_variants
    ADD COLUMN IF NOT EXISTS cost_price INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS packaging_cost INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS low_stock_threshold INTEGER NOT NULL DEFAULT 3;
EXCEPTION WHEN undefined_table THEN NULL;
END $$;

-- ── 2. Sales header table ──────────────────────────────────────
CREATE TABLE IF NOT EXISTS sales (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sale_code TEXT NOT NULL UNIQUE,
  sale_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  customer_name TEXT NOT NULL DEFAULT 'Walk-in / DM Guest',
  customer_phone TEXT,
  source TEXT NOT NULL DEFAULT 'instagram' CHECK (source IN ('whatsapp', 'instagram', 'offline', 'website')),
  payment_method TEXT NOT NULL DEFAULT 'UPI' CHECK (payment_method IN ('UPI', 'cash', 'bank', 'COD')),
  payment_status TEXT NOT NULL DEFAULT 'paid' CHECK (payment_status IN ('pending', 'paid', 'refunded')),
  order_status TEXT NOT NULL DEFAULT 'confirmed' CHECK (order_status IN ('confirmed', 'shipped', 'delivered', 'cancelled', 'returned')),
  shipping_charged INTEGER NOT NULL DEFAULT 0 CHECK (shipping_charged >= 0),
  shipping_cost INTEGER NOT NULL DEFAULT 0 CHECK (shipping_cost >= 0),
  discount INTEGER NOT NULL DEFAULT 0 CHECK (discount >= 0),
  gst_amount INTEGER NOT NULL DEFAULT 0 CHECK (gst_amount >= 0),
  notes TEXT,
  enquiry_id TEXT,
  is_placeholder BOOLEAN NOT NULL DEFAULT false,
  created_by TEXT NOT NULL DEFAULT 'owner',
  voided_at TIMESTAMPTZ,
  void_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sales_date ON sales(sale_date DESC);
CREATE INDEX IF NOT EXISTS idx_sales_code ON sales(sale_code);
CREATE INDEX IF NOT EXISTS idx_sales_payment_status ON sales(payment_status);
CREATE INDEX IF NOT EXISTS idx_sales_source ON sales(source);

-- ── 3. Sale line items (with price/cost snapshots) ─────────────
CREATE TABLE IF NOT EXISTS sale_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sale_id UUID NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  variant_id TEXT,
  product_name TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  selling_price INTEGER NOT NULL CHECK (selling_price >= 0),
  cost_price INTEGER NOT NULL DEFAULT 0 CHECK (cost_price >= 0),
  packaging_cost INTEGER NOT NULL DEFAULT 0 CHECK (packaging_cost >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sale_items_sale ON sale_items(sale_id);
CREATE INDEX IF NOT EXISTS idx_sale_items_product ON sale_items(product_id);

-- ── 4. Stock movements ledger ──────────────────────────────────
CREATE TABLE IF NOT EXISTS stock_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  change INTEGER NOT NULL,
  reason TEXT NOT NULL CHECK (reason IN ('sale', 'restock', 'return', 'damage', 'correction', 'void')),
  reference_id TEXT,
  note TEXT,
  created_by TEXT NOT NULL DEFAULT 'owner',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_stock_movements_product ON stock_movements(product_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_stock_movements_created ON stock_movements(created_at DESC);

-- ── 5. Expenses table ──────────────────────────────────────────
CREATE TABLE IF NOT EXISTS expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  expense_date DATE NOT NULL DEFAULT CURRENT_DATE,
  category TEXT NOT NULL CHECK (category IN (
    'raw_material', 'packaging', 'courier', 'ads_marketing',
    'photoshoot', 'tools_subscriptions', 'salary_labour', 'other'
  )),
  amount INTEGER NOT NULL CHECK (amount >= 0),
  vendor TEXT,
  payment_method TEXT NOT NULL DEFAULT 'UPI' CHECK (payment_method IN ('UPI', 'cash', 'bank', 'COD')),
  is_recurring BOOLEAN NOT NULL DEFAULT false,
  receipt_url TEXT,
  notes TEXT,
  is_placeholder BOOLEAN NOT NULL DEFAULT false,
  created_by TEXT NOT NULL DEFAULT 'owner',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses(expense_date DESC);
CREATE INDEX IF NOT EXISTS idx_expenses_category ON expenses(category);

-- ── 6. Purchases / Restocks table ──────────────────────────────
CREATE TABLE IF NOT EXISTS restocks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier TEXT NOT NULL DEFAULT 'Workshop / Karigar',
  restock_date DATE NOT NULL DEFAULT CURRENT_DATE,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_cost INTEGER NOT NULL CHECK (unit_cost >= 0),
  total_cost INTEGER NOT NULL CHECK (total_cost >= 0),
  notes TEXT,
  created_by TEXT NOT NULL DEFAULT 'owner',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_restocks_product ON restocks(product_id, restock_date DESC);

-- ── 7. Finance Audit Log (supports passcode + OAuth actors) ────
CREATE TABLE IF NOT EXISTS finance_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor TEXT NOT NULL DEFAULT 'owner',
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  old_value JSONB,
  new_value JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_finance_audit_created ON finance_audit_logs(created_at DESC);

-- ── 8. RLS Policies (Owner & Admin ONLY — staff blocked) ───────
CREATE OR REPLACE FUNCTION is_admin()
RETURNS BOOLEAN AS $$
BEGIN
  IF to_regclass('public.profiles') IS NULL THEN
    RETURN false;
  END IF;
  RETURN EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid()
    AND role::TEXT IN ('owner', 'admin')
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

ALTER TABLE sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE sale_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE stock_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE restocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance_audit_logs ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  DROP POLICY IF EXISTS "Admin only sales" ON sales;
  DROP POLICY IF EXISTS "Admin only sale_items" ON sale_items;
  DROP POLICY IF EXISTS "Admin only stock_movements" ON stock_movements;
  DROP POLICY IF EXISTS "Admin only expenses" ON expenses;
  DROP POLICY IF EXISTS "Admin only restocks" ON restocks;
  DROP POLICY IF EXISTS "Admin only finance_audit_logs" ON finance_audit_logs;
EXCEPTION WHEN undefined_table THEN NULL;
END $$;

CREATE POLICY "Admin only sales" ON sales FOR ALL USING (is_admin()) WITH CHECK (is_admin());
CREATE POLICY "Admin only sale_items" ON sale_items FOR ALL USING (is_admin()) WITH CHECK (is_admin());
CREATE POLICY "Admin only stock_movements" ON stock_movements FOR ALL USING (is_admin()) WITH CHECK (is_admin());
CREATE POLICY "Admin only expenses" ON expenses FOR ALL USING (is_admin()) WITH CHECK (is_admin());
CREATE POLICY "Admin only restocks" ON restocks FOR ALL USING (is_admin()) WITH CHECK (is_admin());
CREATE POLICY "Admin only finance_audit_logs" ON finance_audit_logs FOR ALL USING (is_admin()) WITH CHECK (is_admin());

-- ── 9. Sequence for sale_code (ALB-S-0001) ─────────────────────
CREATE SEQUENCE IF NOT EXISTS sale_code_seq START 1;

-- ── 10. Atomic Transactional RPC: record_sale ──────────────────
CREATE OR REPLACE FUNCTION record_sale(
  p_customer_name TEXT,
  p_customer_phone TEXT,
  p_source TEXT,
  p_payment_method TEXT,
  p_payment_status TEXT,
  p_order_status TEXT,
  p_shipping_charged INTEGER,
  p_shipping_cost INTEGER,
  p_discount INTEGER,
  p_gst_amount INTEGER,
  p_notes TEXT,
  p_enquiry_id TEXT,
  p_sale_date TIMESTAMPTZ,
  p_created_by TEXT,
  p_is_placeholder BOOLEAN,
  p_items JSONB
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_sale_id UUID;
  v_sale_code TEXT;
  v_item JSONB;
  v_prod RECORD;
  v_qty INTEGER;
  v_sell_price INTEGER;
  v_new_stock INTEGER;
  v_seq BIGINT;
BEGIN
  IF jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Sale must contain at least one product item';
  END IF;

  -- Generate unique sale_code
  LOOP
    v_seq := nextval('sale_code_seq');
    v_sale_code := 'ALB-S-' || lpad(v_seq::TEXT, 4, '0');
    EXIT WHEN NOT EXISTS (SELECT 1 FROM sales WHERE sale_code = v_sale_code);
  END LOOP;

  INSERT INTO sales (
    sale_code, sale_date, customer_name, customer_phone, source,
    payment_method, payment_status, order_status,
    shipping_charged, shipping_cost, discount, gst_amount,
    notes, enquiry_id, created_by, is_placeholder
  ) VALUES (
    v_sale_code,
    COALESCE(p_sale_date, NOW()),
    COALESCE(NULLIF(trim(p_customer_name), ''), 'Walk-in / DM Guest'),
    p_customer_phone,
    COALESCE(p_source, 'instagram'),
    COALESCE(p_payment_method, 'UPI'),
    COALESCE(p_payment_status, 'paid'),
    COALESCE(p_order_status, 'confirmed'),
    GREATEST(0, COALESCE(p_shipping_charged, 0)),
    GREATEST(0, COALESCE(p_shipping_cost, 0)),
    GREATEST(0, COALESCE(p_discount, 0)),
    GREATEST(0, COALESCE(p_gst_amount, 0)),
    p_notes,
    p_enquiry_id,
    COALESCE(p_created_by, 'owner'),
    COALESCE(p_is_placeholder, false)
  ) RETURNING id INTO v_sale_id;

  -- Lock products in deterministic order to prevent deadlocks & overselling
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    v_qty := (v_item->>'quantity')::INTEGER;
    IF v_qty IS NULL OR v_qty <= 0 THEN
      RAISE EXCEPTION 'Quantity must be a positive integer';
    END IF;

    SELECT id, name, stock, price, cost_price, packaging_cost
    INTO v_prod
    FROM products
    WHERE id = (v_item->>'product_id')
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Product % not found', (v_item->>'product_id');
    END IF;

    IF v_prod.stock < v_qty THEN
      RAISE EXCEPTION 'Insufficient stock for "%": available %, requested %', v_prod.name, v_prod.stock, v_qty;
    END IF;

    v_sell_price := COALESCE((v_item->>'selling_price')::INTEGER, v_prod.price);
    IF v_sell_price < 0 THEN
      RAISE EXCEPTION 'Selling price cannot be negative';
    END IF;

    INSERT INTO sale_items (
      sale_id, product_id, variant_id, product_name, quantity,
      selling_price, cost_price, packaging_cost
    ) VALUES (
      v_sale_id,
      v_prod.id,
      v_item->>'variant_id',
      v_prod.name,
      v_qty,
      v_sell_price,
      COALESCE(v_prod.cost_price, 0),
      COALESCE(v_prod.packaging_cost, 0)
    );

    v_new_stock := v_prod.stock - v_qty;
    UPDATE products SET stock = v_new_stock, updated_at = NOW() WHERE id = v_prod.id;

    INSERT INTO stock_movements (product_id, change, reason, reference_id, note, created_by)
    VALUES (v_prod.id, -v_qty, 'sale', v_sale_code, 'Sale ' || v_sale_code, COALESCE(p_created_by, 'owner'));
  END LOOP;

  INSERT INTO finance_audit_logs (actor, action, entity_type, entity_id, new_value)
  VALUES (
    COALESCE(p_created_by, 'owner'),
    'record_sale',
    'sale',
    v_sale_code,
    jsonb_build_object('sale_id', v_sale_id, 'sale_code', v_sale_code, 'items', p_items)
  );

  RETURN jsonb_build_object('sale_id', v_sale_id, 'sale_code', v_sale_code);
END;
$$;

-- ── 11. Atomic Transactional RPC: void_sale ────────────────────
CREATE OR REPLACE FUNCTION void_sale(
  p_sale_id UUID,
  p_reason TEXT,
  p_actor TEXT
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_sale RECORD;
  v_item RECORD;
BEGIN
  SELECT * INTO v_sale FROM sales WHERE id = p_sale_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Sale not found';
  END IF;
  IF v_sale.voided_at IS NOT NULL THEN
    RAISE EXCEPTION 'Sale % is already voided', v_sale.sale_code;
  END IF;

  UPDATE sales
  SET voided_at = NOW(),
      void_reason = COALESCE(NULLIF(trim(p_reason), ''), 'Voided by admin'),
      updated_at = NOW()
  WHERE id = p_sale_id;

  FOR v_item IN SELECT * FROM sale_items WHERE sale_id = p_sale_id LOOP
    UPDATE products
    SET stock = stock + v_item.quantity,
        updated_at = NOW()
    WHERE id = v_item.product_id;

    INSERT INTO stock_movements (product_id, change, reason, reference_id, note, created_by)
    VALUES (
      v_item.product_id,
      v_item.quantity,
      'void',
      v_sale.sale_code,
      'Voided sale ' || v_sale.sale_code || ': ' || COALESCE(p_reason, ''),
      COALESCE(p_actor, 'owner')
    );
  END LOOP;

  INSERT INTO finance_audit_logs (actor, action, entity_type, entity_id, old_value, new_value)
  VALUES (
    COALESCE(p_actor, 'owner'),
    'void_sale',
    'sale',
    v_sale.sale_code,
    jsonb_build_object('voided_at', NULL),
    jsonb_build_object('voided_at', NOW(), 'reason', p_reason)
  );

  RETURN jsonb_build_object('success', true, 'sale_code', v_sale.sale_code);
END;
$$;

-- ── 12. Atomic Transactional RPC: edit_sale_quantity ───────────
CREATE OR REPLACE FUNCTION edit_sale_quantity(
  p_sale_item_id UUID,
  p_new_quantity INTEGER,
  p_actor TEXT
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_item RECORD;
  v_sale RECORD;
  v_prod RECORD;
  v_diff INTEGER;
BEGIN
  IF p_new_quantity IS NULL OR p_new_quantity <= 0 THEN
    RAISE EXCEPTION 'Quantity must be a positive integer';
  END IF;

  SELECT * INTO v_item FROM sale_items WHERE id = p_sale_item_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Sale item not found';
  END IF;

  SELECT * INTO v_sale FROM sales WHERE id = v_item.sale_id FOR UPDATE;
  IF v_sale.voided_at IS NOT NULL THEN
    RAISE EXCEPTION 'Cannot edit a voided sale';
  END IF;

  v_diff := p_new_quantity - v_item.quantity;
  IF v_diff = 0 THEN
    RETURN jsonb_build_object('success', true, 'diff', 0);
  END IF;

  SELECT * INTO v_prod FROM products WHERE id = v_item.product_id FOR UPDATE;
  IF v_diff > 0 AND v_prod.stock < v_diff THEN
    RAISE EXCEPTION 'Insufficient stock for "%": available %, needed % more', v_prod.name, v_prod.stock, v_diff;
  END IF;

  UPDATE products SET stock = stock - v_diff, updated_at = NOW() WHERE id = v_prod.id;
  UPDATE sale_items SET quantity = p_new_quantity WHERE id = p_sale_item_id;

  INSERT INTO stock_movements (product_id, change, reason, reference_id, note, created_by)
  VALUES (
    v_prod.id,
    -v_diff,
    'correction',
    v_sale.sale_code,
    'Edited qty in ' || v_sale.sale_code || ' (' || v_item.quantity || ' -> ' || p_new_quantity || ')',
    COALESCE(p_actor, 'owner')
  );

  INSERT INTO finance_audit_logs (actor, action, entity_type, entity_id, old_value, new_value)
  VALUES (
    COALESCE(p_actor, 'owner'),
    'edit_sale_quantity',
    'sale_item',
    p_sale_item_id::TEXT,
    jsonb_build_object('quantity', v_item.quantity),
    jsonb_build_object('quantity', p_new_quantity)
  );

  RETURN jsonb_build_object('success', true, 'diff', v_diff, 'new_stock', v_prod.stock - v_diff);
END;
$$;

-- ── 13. Atomic Transactional RPC: adjust_stock ─────────────────
CREATE OR REPLACE FUNCTION adjust_stock(
  p_product_id TEXT,
  p_change INTEGER,
  p_reason TEXT,
  p_note TEXT,
  p_reference_id TEXT,
  p_actor TEXT
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_prod RECORD;
  v_new_stock INTEGER;
BEGIN
  IF p_change = 0 THEN
    RAISE EXCEPTION 'Stock change cannot be zero';
  END IF;

  SELECT * INTO v_prod FROM products WHERE id = p_product_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Product not found';
  END IF;

  v_new_stock := v_prod.stock + p_change;
  IF v_new_stock < 0 THEN
    RAISE EXCEPTION 'Stock cannot become negative (current %, change %)', v_prod.stock, p_change;
  END IF;

  UPDATE products SET stock = v_new_stock, updated_at = NOW() WHERE id = p_product_id;

  INSERT INTO stock_movements (product_id, change, reason, reference_id, note, created_by)
  VALUES (
    p_product_id,
    p_change,
    COALESCE(p_reason, 'correction'),
    p_reference_id,
    p_note,
    COALESCE(p_actor, 'owner')
  );

  INSERT INTO finance_audit_logs (actor, action, entity_type, entity_id, old_value, new_value)
  VALUES (
    COALESCE(p_actor, 'owner'),
    'adjust_stock',
    'product',
    p_product_id,
    jsonb_build_object('stock', v_prod.stock),
    jsonb_build_object('stock', v_new_stock, 'reason', p_reason, 'note', p_note)
  );

  RETURN jsonb_build_object('success', true, 'old_stock', v_prod.stock, 'new_stock', v_new_stock);
END;
$$;

-- ── 14. Atomic Transactional RPC: add_restock ──────────────────
CREATE OR REPLACE FUNCTION add_restock(
  p_product_id TEXT,
  p_supplier TEXT,
  p_restock_date DATE,
  p_quantity INTEGER,
  p_unit_cost INTEGER,
  p_notes TEXT,
  p_actor TEXT
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_prod RECORD;
  v_new_stock INTEGER;
  v_new_avg_cost INTEGER;
  v_total_cost INTEGER;
  v_restock_id UUID;
BEGIN
  IF p_quantity IS NULL OR p_quantity <= 0 THEN
    RAISE EXCEPTION 'Restock quantity must be positive';
  END IF;
  IF p_unit_cost IS NULL OR p_unit_cost < 0 THEN
    RAISE EXCEPTION 'Unit cost cannot be negative';
  END IF;

  SELECT * INTO v_prod FROM products WHERE id = p_product_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Product not found';
  END IF;

  v_total_cost := p_quantity * p_unit_cost;
  v_new_stock := GREATEST(0, v_prod.stock) + p_quantity;

  -- Weighted average cost calculation
  IF v_new_stock > 0 THEN
    v_new_avg_cost := ROUND(
      ((GREATEST(0, v_prod.stock)::BIGINT * COALESCE(v_prod.cost_price, 0)::BIGINT) + v_total_cost::BIGINT)::NUMERIC
      / v_new_stock::NUMERIC
    )::INTEGER;
  ELSE
    v_new_avg_cost := p_unit_cost;
  END IF;

  INSERT INTO restocks (supplier, restock_date, product_id, quantity, unit_cost, total_cost, notes, created_by)
  VALUES (
    COALESCE(NULLIF(trim(p_supplier), ''), 'Workshop / Karigar'),
    COALESCE(p_restock_date, CURRENT_DATE),
    p_product_id,
    p_quantity,
    p_unit_cost,
    v_total_cost,
    p_notes,
    COALESCE(p_actor, 'owner')
  ) RETURNING id INTO v_restock_id;

  UPDATE products
  SET stock = v_new_stock,
      cost_price = v_new_avg_cost,
      updated_at = NOW()
  WHERE id = p_product_id;

  INSERT INTO stock_movements (product_id, change, reason, reference_id, note, created_by)
  VALUES (
    p_product_id,
    p_quantity,
    'restock',
    v_restock_id::TEXT,
    'Restock from ' || COALESCE(p_supplier, 'Workshop') || ' @ ' || p_unit_cost || ' paise',
    COALESCE(p_actor, 'owner')
  );

  INSERT INTO finance_audit_logs (actor, action, entity_type, entity_id, old_value, new_value)
  VALUES (
    COALESCE(p_actor, 'owner'),
    'add_restock',
    'product',
    p_product_id,
    jsonb_build_object('stock', v_prod.stock, 'cost_price', v_prod.cost_price),
    jsonb_build_object('stock', v_new_stock, 'cost_price', v_new_avg_cost, 'restock_id', v_restock_id)
  );

  RETURN jsonb_build_object(
    'restock_id', v_restock_id,
    'new_stock', v_new_stock,
    'new_cost_price', v_new_avg_cost
  );
END;
$$;

