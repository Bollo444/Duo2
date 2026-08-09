-- ============================================
-- RPC: unpair_users
-- Created: 2026-02-19T04:44:30-05:00 (EST)
-- Author: Antigravity Agent – DuoConnect Workspace
-- Purpose: Safely disconnect two users.
--          1. Unsets couple_id and is_paired on profiles.
--          2. Deletes the couple record.
-- ============================================

CREATE OR REPLACE FUNCTION unpair_users()
RETURNS BOOLEAN AS $$
DECLARE
    v_user_id UUID := auth.uid();
    v_couple_id UUID;
BEGIN
    -- Get the couple_id for the current user
    SELECT couple_id INTO v_couple_id
    FROM profiles
    WHERE user_id = v_user_id;

    IF v_couple_id IS NULL THEN
        RETURN FALSE;
    END IF;

    -- Update both profiles in the couple
    UPDATE profiles
    SET 
        couple_id = NULL,
        is_paired = FALSE,
        onboarding_completed = FALSE -- Optional: force re-onboarding for next pairing
    WHERE couple_id = v_couple_id;

    -- Delete the couple record (cascades to related data if configured, 
    -- otherwise we might want to keep the messages but they'll be orphaned)
    DELETE FROM couples
    WHERE id = v_couple_id;

    RETURN TRUE;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
