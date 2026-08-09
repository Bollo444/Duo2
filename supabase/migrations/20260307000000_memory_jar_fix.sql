-- File created: 2026-03-07T12:00:00-05:00 (EST)
-- Author: Antigravity Agent – DuoConnect Workspace
-- Purpose: Add Memory Jar support to messages table and create toggle RPC.

-- 1. Add is_starred column to messages
ALTER TABLE IF EXISTS public.messages 
ADD COLUMN IF NOT EXISTS is_starred BOOLEAN DEFAULT false;

-- 2. Create index for performance
CREATE INDEX IF NOT EXISTS idx_messages_starred ON public.messages(couple_id) WHERE is_starred = true;

-- 3. Create RPC function to toggle star status
-- This function handles the logic securely so users can star messages in their couple
CREATE OR REPLACE FUNCTION public.toggle_message_star(message_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_current_status BOOLEAN;
  v_couple_id UUID;
BEGIN
  -- Get current status and couple_id
  SELECT is_starred, couple_id INTO v_current_status, v_couple_id
  FROM messages
  WHERE id = message_id;

  -- Check if user is part of the couple
  IF EXISTS (
    SELECT 1 FROM couples
    WHERE id = v_couple_id
    AND (user1_id = auth.uid() OR user2_id = auth.uid())
  ) THEN
    -- Toggle status
    UPDATE messages
    SET is_starred = NOT v_current_status
    WHERE id = message_id;
    
    RETURN NOT v_current_status;
  ELSE
    RAISE EXCEPTION 'Not authorized to star this message';
  END IF;
END;
$$;
