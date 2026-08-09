# 🧹 Clear Test Data & Reset DuoConnect

This guide helps you clear all test data and start fresh with a clean slate.

## Option 1: Clear Data via Supabase SQL Editor (Recommended)

### Steps:

1. **Go to your Supabase Dashboard**
   - Visit: https://app.supabase.com
   - Select your project: `hmhpusxuuutrgpaopqqz`

2. **Open SQL Editor**
   - Click on "SQL Editor" in the left sidebar
   - Click "New query"

3. **Copy & Run the Cleanup Script**
   - Open the file: `scripts/clear-test-data.sql`
   - Copy all the SQL code
   - Paste it into the Supabase SQL Editor
   - Click "Run" or press `Ctrl+Enter`

4. **Verify Cleanup**
   - The script will show a count of remaining records (should all be 0)
   - Your profiles table will be reset with `onboarding_completed = false`

5. **Clear Storage (Optional)**
   - Go to "Storage" in Supabase
   - Open the `couple-media` bucket
   - Delete all folders/files manually

## Option 2: Manual Deletion via Table Editor

If you prefer a GUI approach:

1. Go to "Table Editor" in Supabase
2. For each table below:
   - Select all rows (checkbox in header)
   - Click "Delete" button
   - Confirm deletion

**Order of deletion:**
1. `webrtc_signals`
2. `push_subscriptions`
3. `scheduled_messages`
4. `memory_jar`
5. `couple_daily_questions`
6. `daily_questions`
7. `nudges`
8. `messages`
9. `calendar_events`
10. `location_shares`
11. `couples`

Then update `profiles` table:
- Set `is_paired = false`
- Set `onboarding_completed = false`

## After Cleanup

1. **Refresh your browser** (http://localhost:8080)
2. You'll be logged out
3. Log back in with your account
4. You'll see the **Onboarding Flow** again
5. Complete the onboarding steps
6. Start fresh!

## What Gets Deleted

✅ **Deleted:**
- All messages (chat history)
- All calendar events
- All nudges
- All location shares
- All memory jar entries
- All scheduled messages
- All couple data (pairing)
- Daily questions & answers
- WebRTC signals
- Push subscriptions

❌ **NOT Deleted:**
- User accounts (auth.users)
- Profile records (just reset)
- Database schema/structure
- Storage buckets (files need manual deletion)

## Troubleshooting

**"Foreign key constraint" error:**
- Make sure you're deleting in the correct order (listed above)

**"Permission denied" error:**
- Ensure you're using the SQL Editor with proper permissions
- Or use the Table Editor GUI instead

**Storage files won't delete:**
- Go to Storage → couple-media
- Select all folders → Delete
- You may need to delete subfolders individually

---

**Need Help?** Check the Supabase documentation or reach out to support.
