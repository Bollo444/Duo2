-- ============================================
-- SHARED CALENDAR EVENTS
-- Created: February 2, 2026
-- ============================================

-- Calendar Events Table
CREATE TABLE IF NOT EXISTS calendar_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  couple_id UUID REFERENCES couples(id) ON DELETE CASCADE,
  created_by UUID REFERENCES profiles(user_id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  event_date TIMESTAMPTZ NOT NULL,
  end_date TIMESTAMPTZ,
  location TEXT,
  event_type TEXT DEFAULT 'general' CHECK (event_type IN ('general', 'date', 'anniversary', 'reminder', 'birthday', 'trip')),
  icon TEXT DEFAULT '📅',
  color TEXT DEFAULT '#8B5CF6',
  is_all_day BOOLEAN DEFAULT FALSE,
  reminder_minutes INTEGER, -- minutes before event to send reminder (e.g., 60 for 1 hour)
  is_completed BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_calendar_events_couple ON calendar_events(couple_id);
CREATE INDEX idx_calendar_events_date ON calendar_events(event_date);

-- Enable RLS
ALTER TABLE calendar_events ENABLE ROW LEVEL SECURITY;

-- Calendar Events Policies
CREATE POLICY "Couple members can view their events"
  ON calendar_events FOR SELECT
  USING (is_couple_member(couple_id));

CREATE POLICY "Couple members can create events"
  ON calendar_events FOR INSERT
  WITH CHECK (is_couple_member(couple_id));

CREATE POLICY "Couple members can update events"
  ON calendar_events FOR UPDATE
  USING (is_couple_member(couple_id));

CREATE POLICY "Couple members can delete events"
  ON calendar_events FOR DELETE
  USING (is_couple_member(couple_id));

-- Enable realtime
ALTER PUBLICATION supabase_realtime ADD TABLE calendar_events;

-- Function to get upcoming events
CREATE OR REPLACE FUNCTION get_upcoming_events(p_couple_id UUID, p_days INTEGER DEFAULT 30)
RETURNS TABLE (
  id UUID,
  title TEXT,
  description TEXT,
  event_date TIMESTAMPTZ,
  end_date TIMESTAMPTZ,
  event_type TEXT,
  icon TEXT,
  color TEXT,
  is_all_day BOOLEAN,
  days_until INTEGER
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    e.id,
    e.title,
    e.description,
    e.event_date,
    e.end_date,
    e.event_type,
    e.icon,
    e.color,
    e.is_all_day,
    EXTRACT(DAY FROM (e.event_date - NOW()))::INTEGER as days_until
  FROM calendar_events e
  WHERE e.couple_id = p_couple_id
    AND e.event_date >= NOW()
    AND e.event_date <= NOW() + (p_days || ' days')::INTERVAL
    AND e.is_completed = FALSE
  ORDER BY e.event_date ASC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
