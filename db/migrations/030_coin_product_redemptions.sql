-- Migration 030: configurable coin-redeemable products and fulfillment requests.
-- Existing checkout redemptions remain in the ledger for historical orders;
-- new product redemptions use their own reason and fulfillment records.

ALTER TABLE coin_transactions
  DROP CONSTRAINT IF EXISTS coin_transactions_reason_check;

ALTER TABLE coin_transactions
  ADD CONSTRAINT coin_transactions_reason_check
  CHECK (reason IN (
    'order_delivered',
    'redemption',
    'product_redemption',
    'redemption_refund',
    'admin_adjustment'
  ));

ALTER TABLE coin_transactions
  ADD COLUMN IF NOT EXISTS note TEXT;

CREATE TABLE IF NOT EXISTS coin_reward_products (
  product_code VARCHAR(64) PRIMARY KEY,
  product_name VARCHAR(200) NOT NULL,
  image_url TEXT,
  coin_cost INTEGER NOT NULL CHECK (coin_cost > 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS coin_redemptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_code VARCHAR(64) NOT NULL,
  product_name VARCHAR(200) NOT NULL,
  coin_cost INTEGER NOT NULL CHECK (coin_cost > 0),
  status VARCHAR(20) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'fulfilled', 'cancelled')),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
  handled_at TIMESTAMP WITH TIME ZONE,
  handled_by UUID REFERENCES users(id)
);

CREATE INDEX IF NOT EXISTS idx_coin_redemptions_status_created
  ON coin_redemptions(status, created_at DESC);
