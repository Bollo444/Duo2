-- ============================================
-- FIX: Location Shares Table
-- Created: February 2, 2026
-- 
-- Issues Fixed:
-- 1. Missing UPDATE RLS policy (required for upsert)
-- 2. Missing unique constraint on (couple_id, user_id)
-- 3. Missing updated_at column
-- 4. Missing indexes for performance
-- ============================================

-- 1. Add updated_at column
ALTER TABLE public.location_shares 
ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW();

-- 2. Add unique constraint on (couple_id, user_id) for upsert to work correctly
-- This ensures each user can only have one active location share per couple
ALTER TABLE public.location_shares 
DROP CONSTRAINT IF EXISTS location_shares_couple_user_unique;

ALTER TABLE public.location_shares 
ADD CONSTRAINT location_shares_couple_user_unique UNIQUE (couple_id, user_id);

-- 3. Create the missing UPDATE policy
DROP POLICY IF EXISTS "Users can update own location" ON public.location_shares;

CREATE POLICY "Users can update own location" ON public.location_shares
  FOR UPDATE USING (user_id = auth.uid())
  WITH CHECK (
    user_id = auth.uid() AND
    EXISTS (
      SELECT 1 FROM public.couples 
      WHERE id = couple_id AND (user1_id = auth.uid() OR user2_id = auth.uid())
    )
  );

-- 4. Add indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_location_shares_couple_id ON public.location_shares(couple_id);
CREATE INDEX IF NOT EXISTS idx_location_shares_expires_at ON public.location_shares(expires_at);

-- 5. Add trigger for updated_at
CREATE OR REPLACE FUNCTION update_location_shares_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_location_shares_updated_at ON public.location_shares;

CREATE TRIGGER update_location_shares_updated_at
  BEFORE UPDATE ON public.location_shares
  FOR EACH ROW
  EXECUTE FUNCTION update_location_shares_updated_at();
