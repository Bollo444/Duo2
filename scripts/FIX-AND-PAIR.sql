-- RUN THIS IN SUPABASE SQL EDITOR FIRST
-- This fixes the broken trigger and pairs the users

-- 1. Drop the broken trigger
DROP TRIGGER IF EXISTS on_couple_created_todo ON couples;
DROP FUNCTION IF EXISTS create_default_todo_list();

-- 2. Create the fixed function (with correct column name)
CREATE OR REPLACE FUNCTION create_default_todo_list()
RETURNS TRIGGER AS $$
BEGIN
  -- Only insert if todo_lists table exists
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'todo_lists') THEN
    INSERT INTO todo_lists (couple_id, name, icon, color, created_by)
    VALUES (NEW.id, 'Shared Tasks', '✨', '#8B5CF6', NEW.user1_id);
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 3. Pair the users: ariel1530@gmail.com with a.marine0515@gmail.com
INSERT INTO couples (user1_id, user2_id)
VALUES (
  'a9a4212f-f261-4353-b922-b9a8467a31c1',  -- ariel1530
  'e052afee-a489-425d-9222-afc346c006d4'   -- a.marine0515
);

-- 4. Update profiles to mark as paired
UPDATE profiles SET is_paired = true 
WHERE user_id IN (
  'a9a4212f-f261-4353-b922-b9a8467a31c1',
  'e052afee-a489-425d-9222-afc346c006d4'
);

-- 5. Verify
SELECT 'Couples:' as info;
SELECT id, user1_id, user2_id FROM couples;

SELECT 'Profiles:' as info;
SELECT username, email, is_paired FROM profiles;
