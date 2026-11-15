// Edge Function – fires every minute via pg_cron to deliver due scheduled
// messages into the `messages` table.
//
// Hardened invocation:
// - Requires the `x-cron-secret` header to equal CRON_SECRET (never a JWT and
//   never the service-role key, so nothing privileged is stored in the cron SQL).
// - No CORS: this endpoint is not callable from a browser origin.
//
// Wire-up SQL (run once in the SQL editor):
//   SELECT cron.schedule(
//     'send-scheduled-messages',
//     '* * * * *',
//     $$
//       SELECT net.http_post(
//         url     := 'https://<PROJECT_ID>.supabase.co/functions/v1/send-scheduled-messages',
//         headers := '{"Content-Type":"application/json","x-cron-secret":"<CRON_SECRET>"}',
//         body    := '{}'
//       ) AS request_id;
//     $$
//   );
// Store CRON_SECRET with: supabase secrets set CRON_SECRET=<random 32+ chars>

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ success: false, error: 'Method not allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    const expected = Deno.env.get('CRON_SECRET') ?? '';
    if (expected.length < 16) {
      console.error('[send-scheduled-messages] CRON_SECRET is not configured');
      return new Response(JSON.stringify({ success: false, error: 'Function is not configured' }), {
        status: 503,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    const provided = req.headers.get('x-cron-secret') ?? '';
    if (!timingSafeEqual(provided, expected)) {
      return new Response(JSON.stringify({ success: false, error: 'Unauthorized' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    if (!supabaseUrl || !serviceRoleKey) {
      return new Response(JSON.stringify({ success: false, error: 'Function is not configured' }), {
        status: 503,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false } });
    const { data, error } = await supabase.rpc('send_due_scheduled_messages');
    if (error) {
      console.error('[send-scheduled-messages] RPC error:', error.message);
      return new Response(JSON.stringify({ success: false, error: 'Internal error' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const sentCount = (data as number) ?? 0;
    console.log(`[send-scheduled-messages] Delivered ${sentCount} message(s).`);
    return new Response(JSON.stringify({ success: true, sent: sentCount }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    console.error('[send-scheduled-messages] Unhandled error:', err instanceof Error ? err.message : err);
    return new Response(JSON.stringify({ success: false, error: 'Internal error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
});
