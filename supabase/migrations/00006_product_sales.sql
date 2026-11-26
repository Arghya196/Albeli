-- ═══════════════════════════════════════════════════════════════
-- ALBELI — Scheduled Product Sales
-- Adds JSONB `sale` column to `products` for time-bound sales:
-- { enabled, salePricePaise, startDate, endDate, label }
-- ═══════════════════════════════════════════════════════════════

ALTER TABLE products ADD COLUMN IF NOT EXISTS sale JSONB DEFAULT NULL;

