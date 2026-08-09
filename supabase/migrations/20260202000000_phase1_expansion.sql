-- ============================================
-- PHASE 1: QUICK WINS - DuoConnect Expansion
-- Created: February 2, 2026
-- ============================================

-- 1.1 Message Reactions (structured reactions table)
CREATE TABLE IF NOT EXISTS message_reactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id UUID REFERENCES messages(id) ON DELETE CASCADE,
  user_id UUID REFERENCES profiles(user_id) ON DELETE CASCADE,
  emoji TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(message_id, user_id, emoji)
);

CREATE INDEX idx_message_reactions_message ON message_reactions(message_id);

-- 1.2 Scheduled Messages
CREATE TABLE IF NOT EXISTS scheduled_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  couple_id UUID REFERENCES couples(id) ON DELETE CASCADE,
  sender_id UUID REFERENCES profiles(user_id) ON DELETE CASCADE,
  content TEXT,
  message_type TEXT DEFAULT 'text',
  file_url TEXT,
  file_name TEXT,
  scheduled_for TIMESTAMPTZ NOT NULL,
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'cancelled', 'failed')),
  sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_scheduled_messages_pending ON scheduled_messages(scheduled_for) 
  WHERE status = 'pending';
CREATE INDEX idx_scheduled_messages_couple ON scheduled_messages(couple_id);

-- 1.3 Shared To-Do Lists
CREATE TABLE IF NOT EXISTS todo_lists (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  couple_id UUID REFERENCES couples(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  icon TEXT DEFAULT '📝',
  color TEXT DEFAULT '#8B5CF6',
  is_archived BOOLEAN DEFAULT FALSE,
  created_by UUID REFERENCES profiles(user_id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_todo_lists_couple ON todo_lists(couple_id);

CREATE TABLE IF NOT EXISTS todo_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  list_id UUID REFERENCES todo_lists(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  is_completed BOOLEAN DEFAULT FALSE,
  completed_by UUID REFERENCES profiles(user_id),
  completed_at TIMESTAMPTZ,
  due_date DATE,
  priority INTEGER DEFAULT 0,
  position INTEGER DEFAULT 0,
  created_by UUID REFERENCES profiles(user_id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_todo_items_list ON todo_items(list_id, position);

-- ============================================
-- ROW LEVEL SECURITY POLICIES
-- ============================================

-- Enable RLS
ALTER TABLE message_reactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE scheduled_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE todo_lists ENABLE ROW LEVEL SECURITY;
ALTER TABLE todo_items ENABLE ROW LEVEL SECURITY;

-- Helper function to check couple membership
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

-- Helper function to get couple_id from message
CREATE OR REPLACE FUNCTION get_message_couple_id(p_message_id UUID)
RETURNS UUID AS $$
  SELECT couple_id FROM messages WHERE id = p_message_id;
$$ LANGUAGE sql SECURITY DEFINER;

-- Message Reactions Policies
CREATE POLICY "Users can view reactions on their couple's messages"
  ON message_reactions FOR SELECT
  USING (is_couple_member(get_message_couple_id(message_id)));

CREATE POLICY "Users can add reactions to their couple's messages"
  ON message_reactions FOR INSERT
  WITH CHECK (
    auth.uid() = user_id 
    AND is_couple_member(get_message_couple_id(message_id))
  );

CREATE POLICY "Users can remove their own reactions"
  ON message_reactions FOR DELETE
  USING (auth.uid() = user_id);

-- Scheduled Messages Policies
CREATE POLICY "Couple members can view scheduled messages"
  ON scheduled_messages FOR SELECT
  USING (is_couple_member(couple_id));

CREATE POLICY "Couple members can create scheduled messages"
  ON scheduled_messages FOR INSERT
  WITH CHECK (
    auth.uid() = sender_id 
    AND is_couple_member(couple_id)
  );

CREATE POLICY "Users can update their own scheduled messages"
  ON scheduled_messages FOR UPDATE
  USING (auth.uid() = sender_id);

CREATE POLICY "Users can delete their own scheduled messages"
  ON scheduled_messages FOR DELETE
  USING (auth.uid() = sender_id);

-- Todo Lists Policies
CREATE POLICY "Couple members can view their todo lists"
  ON todo_lists FOR SELECT
  USING (is_couple_member(couple_id));

CREATE POLICY "Couple members can create todo lists"
  ON todo_lists FOR INSERT
  WITH CHECK (is_couple_member(couple_id));

CREATE POLICY "Couple members can update todo lists"
  ON todo_lists FOR UPDATE
  USING (is_couple_member(couple_id));

CREATE POLICY "Couple members can delete todo lists"
  ON todo_lists FOR DELETE
  USING (is_couple_member(couple_id));

-- Todo Items Policies (need to check via list's couple_id)
CREATE OR REPLACE FUNCTION get_list_couple_id(p_list_id UUID)
RETURNS UUID AS $$
  SELECT couple_id FROM todo_lists WHERE id = p_list_id;
$$ LANGUAGE sql SECURITY DEFINER;

CREATE POLICY "Couple members can view todo items"
  ON todo_items FOR SELECT
  USING (is_couple_member(get_list_couple_id(list_id)));

CREATE POLICY "Couple members can create todo items"
  ON todo_items FOR INSERT
  WITH CHECK (is_couple_member(get_list_couple_id(list_id)));

CREATE POLICY "Couple members can update todo items"
  ON todo_items FOR UPDATE
  USING (is_couple_member(get_list_couple_id(list_id)));

CREATE POLICY "Couple members can delete todo items"
  ON todo_items FOR DELETE
  USING (is_couple_member(get_list_couple_id(list_id)));

-- ============================================
-- REALTIME SUBSCRIPTIONS
-- ============================================

-- Enable realtime for new tables
ALTER PUBLICATION supabase_realtime ADD TABLE message_reactions;
ALTER PUBLICATION supabase_realtime ADD TABLE scheduled_messages;
ALTER PUBLICATION supabase_realtime ADD TABLE todo_lists;
ALTER PUBLICATION supabase_realtime ADD TABLE todo_items;

-- ============================================
-- HELPER FUNCTIONS
-- ============================================

-- Function to send scheduled messages (called by cron/edge function)
CREATE OR REPLACE FUNCTION send_due_scheduled_messages()
RETURNS INTEGER AS $$
DECLARE
  sent_count INTEGER := 0;
  scheduled RECORD;
BEGIN
  FOR scheduled IN
    SELECT * FROM scheduled_messages
    WHERE status = 'pending'
    AND scheduled_for <= NOW()
  LOOP
    -- Insert into messages table
    INSERT INTO messages (
      couple_id, sender_id, content, message_type, file_url, file_name
    ) VALUES (
      scheduled.couple_id,
      scheduled.sender_id,
      scheduled.content,
      scheduled.message_type,
      scheduled.file_url,
      scheduled.file_name
    );
    
    -- Update scheduled message status
    UPDATE scheduled_messages
    SET status = 'sent', sent_at = NOW(), updated_at = NOW()
    WHERE id = scheduled.id;
    
    sent_count := sent_count + 1;
  END LOOP;
  
  RETURN sent_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create default todo list for new couples
CREATE OR REPLACE FUNCTION create_default_todo_list()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO todo_lists (couple_id, name, icon, color, created_by)
  VALUES (NEW.id, 'Shared Tasks', '✨', '#8B5CF6', NEW.user1_id);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger to create default list for new couples
DROP TRIGGER IF EXISTS on_couple_created_todo ON couples;
CREATE TRIGGER on_couple_created_todo
  AFTER INSERT ON couples
  FOR EACH ROW
  EXECUTE FUNCTION create_default_todo_list();
