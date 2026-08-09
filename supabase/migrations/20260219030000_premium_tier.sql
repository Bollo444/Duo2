-- ============================================
-- Premium Tier – Stripe Integration
-- Created: 2026-02-19T04:48:44-05:00 (EST)
-- Author: Antigravity Agent – DuoConnect Workspace
-- ============================================

ALTER TABLE couples 
ADD COLUMN IF NOT EXISTS is_premium BOOLEAN DEFAULT FALSE,
ADD COLUMN IF NOT EXISTS stripe_customer_id TEXT,
ADD COLUMN IF NOT EXISTS stripe_subscription_id TEXT,
ADD COLUMN IF NOT EXISTS premium_until TIMESTAMPTZ;

-- Index for checking premium status
CREATE INDEX IF NOT EXISTS idx_couples_premium ON couples(is_premium) WHERE is_premium = TRUE;
