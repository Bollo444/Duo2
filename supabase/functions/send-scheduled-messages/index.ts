// File created: 2026-02-19T01:33:07-05:00 (EST)
// Author: Antigravity Agent – DuoConnect Workspace
// Purpose: Cron Edge Function – fires every minute via pg_cron to deliver
//          due scheduled messages into the messages table.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

// ---------------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------------
// This function is invoked by a pg_cron schedule.
// To wire up the schedule, run this SQL in your Supabase SQL Editor:
//
//   SELECT cron.schedule(
//     'send-scheduled-messages',
//     '* * * * *',          -- every 1 minute
//     $$
//       SELECT net.http_post(
//         url      := 'https://<PROJECT_ID>.supabase.co/functions/v1/send-scheduled-messages',
//         headers  := '{"Content-Type":"application/json","Authorization":"Bearer <ANON_KEY>"}',
//         body     := '{}'
//       ) AS request_id;
//     $$
//   );
//
// Replace <PROJECT_ID> with: hmhpusxuuutrgpaopqqz
// Replace <ANON_KEY> with the service role key (stored as Supabase secret, never in source).
// ---------------------------------------------------------------------------

const corsHeaders = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req: Request) => {
      // Handle CORS preflight
      if (req.method === 'OPTIONS') {
            return new Response('ok', { headers: corsHeaders });
      }

      try {
            // Use the service role key (set as Supabase secret: SUPABASE_SERVICE_ROLE_KEY)
            const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
            const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

            if (!supabaseUrl || !serviceRoleKey) {
                  throw new Error('Missing required environment variables: SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
            }

            // Admin client – bypasses RLS so it can write as the sender
            const supabase = createClient(supabaseUrl, serviceRoleKey, {
                  auth: { persistSession: false },
            });

            // Call the SQL function that was already created in migration 20260202000000
            // It inserts due messages into `messages` and marks them sent in one transaction.
            const { data, error } = await supabase.rpc('send_due_scheduled_messages');

            if (error) {
                  console.error('[send-scheduled-messages] RPC error:', error.message);
                  return new Response(
                        JSON.stringify({ success: false, error: error.message }),
                        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
                  );
            }

            const sentCount = data as number ?? 0;
            console.log(`[send-scheduled-messages] Delivered ${sentCount} message(s).`);

            return new Response(
                  JSON.stringify({ success: true, sent: sentCount }),
                  { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
            );
      } catch (err) {
            const message = err instanceof Error ? err.message : 'Unknown error';
            console.error('[send-scheduled-messages] Unhandled error:', message);
            return new Response(
                  JSON.stringify({ success: false, error: message }),
                  { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
            );
      }
});
