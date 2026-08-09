// File created: 2026-03-07T12:05:00-05:00 (EST)
// Author: Antigravity Agent – DuoConnect Workspace
// Purpose: Manual trigger for scheduled messages processing.

import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import { resolve } from 'path';

// Load environment variables
dotenv.config({ path: resolve(process.cwd(), '.env') });

const supabaseUrl = process.env.VITE_SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
  console.error('❌ Error: VITE_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in .env');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseServiceKey);

async function triggerScheduledMessages() {
  console.log('⏳ Processing scheduled messages...');
  
  const { data, error } = await supabase.rpc('send_due_scheduled_messages');

  if (error) {
    console.error('❌ Error triggering messages:', error.message);
    process.exit(1);
  }

  console.log(`✅ Success! Processed ${data} due message(s).`);
}

triggerScheduledMessages();
