-- ============================================
-- Couple Games – Phase 3 Engagement
-- Created: 2026-02-19T04:34:12-05:00 (EST)
-- Author: Antigravity Agent – DuoConnect Workspace
-- ============================================

CREATE TABLE IF NOT EXISTS game_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  couple_id UUID NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  game_type TEXT NOT NULL, -- 'trivia' | 'wyr' | 'tod' | 'photo'
  state JSONB DEFAULT '{}',
  status TEXT DEFAULT 'active' CHECK (status IN ('active', 'completed', 'abandoned')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index for finding active games for a couple
CREATE INDEX IF NOT EXISTS idx_game_sessions_couple ON game_sessions(couple_id, status);

-- ── RLS ──────────────────────────────────────────────────────────────────────
ALTER TABLE game_sessions ENABLE ROW LEVEL SECURITY;

-- Helper function to check couple membership (exists in earlier migrations but recreating for safety)
CREATE OR REPLACE FUNCTION is_couple_member(p_couple_id UUID)
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM couples
    WHERE id = p_couple_id
    AND (user1_id = auth.uid() OR user2_id = auth.uid())
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Users can only see/manage games for their own couple
CREATE POLICY "Couple members can view their game sessions"
  ON game_sessions FOR SELECT
  USING (is_couple_member(couple_id));

CREATE POLICY "Couple members can create game sessions"
  ON game_sessions FOR INSERT
  WITH CHECK (is_couple_member(couple_id));

CREATE POLICY "Couple members can update their game sessions"
  ON game_sessions FOR UPDATE
  USING (is_couple_member(couple_id));

CREATE POLICY "Couple members can delete their game sessions"
  ON game_sessions FOR DELETE
  USING (is_couple_member(couple_id));

-- ── Updated-at trigger ────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION update_game_sessions_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS game_sessions_updated_at ON game_sessions;
CREATE TRIGGER game_sessions_updated_at
  BEFORE UPDATE ON game_sessions
  FOR EACH ROW EXECUTE FUNCTION update_game_sessions_updated_at();

-- ── Realtime ─────────────────────────────────────────────────────────────────
ALTER PUBLICATION supabase_realtime ADD TABLE game_sessions;
