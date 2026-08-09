-- ============================================
-- DuoConnect - Clear All Test Data
-- ============================================
-- This script deletes all test data while preserving the schema
-- Run this in your Supabase SQL Editor to start fresh
-- ============================================

-- ⚠️ WARNING: This will DELETE ALL data permanently!
-- Make sure you want to do this before running.

-- Delete in order to respect foreign key constraints

-- 1. Delete WebRTC signals
DELETE FROM webrtc_signals;

-- 2. Delete push subscriptions
DELETE FROM push_subscriptions;

-- 3. Delete scheduled messages
DELETE FROM scheduled_messages;

-- 4. Delete memory jar entries
DELETE FROM memory_jar;

-- 5. Delete couple daily questions
DELETE FROM couple_daily_questions;

-- 6. Delete daily questions
DELETE FROM daily_questions;

-- 7. Delete nudges
DELETE FROM nudges;

-- 8. Delete messages (chat history)
DELETE FROM messages;

-- 9. Delete calendar events
DELETE FROM calendar_events;

-- 10. Delete location shares
DELETE FROM location_shares;

-- 11. Delete couples (this will also unlink partners)
DELETE FROM couples;

-- 12. Reset profiles (clear pairing info but keep user accounts)
UPDATE profiles 
SET 
  is_paired = false,
  couple_code = CONCAT(UPPER(SUBSTRING(md5(random()::text) FROM 1 FOR 3)), '-', UPPER(SUBSTRING(md5(random()::text) FROM 1 FOR 3))),
  mood = 'happy',
  avatar_url = NULL,
  onboarding_completed = false,
  updated_at = NOW()
WHERE TRUE;

-- 13. Clear storage bucket (couple-media)
-- Note: This requires storage admin privileges
-- You may need to delete files manually in Supabase Storage UI

-- Verify cleanup
SELECT 
  'profiles' as table_name, COUNT(*) as row_count FROM profiles
UNION ALL
SELECT 'couples', COUNT(*) FROM couples
UNION ALL
SELECT 'messages', COUNT(*) FROM messages
UNION ALL
SELECT 'calendar_events', COUNT(*) FROM calendar_events
UNION ALL
SELECT 'nudges', COUNT(*) FROM nudges
UNION ALL
SELECT 'location_shares', COUNT(*) FROM location_shares
UNION ALL
SELECT 'memory_jar', COUNT(*) FROM memory_jar
UNION ALL
SELECT 'scheduled_messages', COUNT(*) FROM scheduled_messages;

-- ============================================
-- Cleanup Complete!
-- ============================================
-- Your test data has been cleared.
-- Users can now go through onboarding again.
-- ============================================
