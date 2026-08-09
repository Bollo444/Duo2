-- ============================================
-- WebRTC Signaling Table
-- Created: 2026-02-19T04:49:04-05:00 (EST)
-- Author: Antigravity Agent – DuoConnect Workspace
-- Purpose: Ephemeral signaling for WebRTC peer-to-peer calls.
-- ============================================

CREATE TABLE IF NOT EXISTS webrtc_signals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    couple_id UUID NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
    sender_id UUID NOT NULL REFERENCES profiles(user_id) ON DELETE CASCADE,
    signal_data JSONB NOT NULL,
    type TEXT NOT NULL, -- 'offer', 'answer', 'candidate'
    created_at TIMESTAMPTZ DEFAULT now()
);

-- Enable RLS
ALTER TABLE webrtc_signals ENABLE ROW LEVEL SECURITY;

-- Policies: Members of the couple can read/write signals for that couple.
CREATE POLICY "Couple members can manage signals"
    ON webrtc_signals
    FOR ALL
    USING (
        EXISTS (
            SELECT 1 FROM profiles
            WHERE profiles.user_id = auth.uid()
              AND profiles.couple_id = webrtc_signals.couple_id
        )
    );

-- Index for cleanup (signals should be short-lived)
CREATE INDEX idx_webrtc_signals_created_at ON webrtc_signals(created_at);
CREATE INDEX idx_webrtc_signals_couple_id ON webrtc_signals(couple_id);

-- Optional: CRON to delete signals older than 5 minutes
-- (Usually handled by Supabase management or a custom Edge Function)
