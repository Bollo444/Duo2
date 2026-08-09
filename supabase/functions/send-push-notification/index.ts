// File created: 2026-02-19T01:33:07-05:00 (EST)
// Author: Antigravity Agent – DuoConnect Workspace
// Purpose: Edge Function – sends a Web Push notification to a stored subscription.
//          Called from the app or other Edge Functions (e.g., after delivering
//          a scheduled message, or on nudge).
//
// Required Supabase secrets (set via: supabase secrets set KEY=value):
//   VAPID_SUBJECT   – e.g. "mailto:hello@duoconnect.app"
//   VAPID_PUBLIC_KEY  – base64url encoded public key
//   VAPID_PRIVATE_KEY – base64url encoded private key
// ---------------------------------------------------------------------------

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import webpush from 'npm:web-push@3';

const corsHeaders = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface PushPayload {
      /** User ID to send the notification to */
      userId: string;
      /** Notification title */
      title: string;
      /** Notification body text */
      body: string;
      /** Optional URL to open when notification is clicked */
      url?: string;
}

Deno.serve(async (req: Request) => {
      if (req.method === 'OPTIONS') {
            return new Response('ok', { headers: corsHeaders });
      }

      try {
            // ── Environment ─────────────────────────────────────────────────────────
            const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
            const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
            const vapidSubject = Deno.env.get('VAPID_SUBJECT') ?? 'mailto:hello@duoconnect.app';
            const vapidPublicKey = Deno.env.get('VAPID_PUBLIC_KEY') ?? '';
            const vapidPrivateKey = Deno.env.get('VAPID_PRIVATE_KEY') ?? '';

            if (!vapidPublicKey || !vapidPrivateKey) {
                  return new Response(
                        JSON.stringify({ success: false, error: 'VAPID keys not configured. Run: supabase secrets set VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=...' }),
                        { status: 503, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
                  );
            }

            webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);

            // ── Parse request body ───────────────────────────────────────────────────
            const payload: PushPayload = await req.json();
            if (!payload.userId || !payload.title || !payload.body) {
                  return new Response(
                        JSON.stringify({ success: false, error: 'userId, title, and body are required' }),
                        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
                  );
            }

            // ── Fetch subscription from DB ───────────────────────────────────────────
            const supabase = createClient(supabaseUrl, serviceRoleKey, {
                  auth: { persistSession: false },
            });

            const { data: subscriptions, error: fetchError } = await supabase
                  .from('push_subscriptions')
                  .select('*')
                  .eq('user_id', payload.userId);

            if (fetchError) throw fetchError;
            if (!subscriptions || subscriptions.length === 0) {
                  return new Response(
                        JSON.stringify({ success: true, sent: 0, message: 'No subscriptions found for user' }),
                        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
                  );
            }

            // ── Send to all registered devices for this user ─────────────────────────
            const notificationPayload = JSON.stringify({
                  title: payload.title,
                  body: payload.body,
                  url: payload.url ?? '/',
            });

            const results = await Promise.allSettled(
                  subscriptions.map(async (sub) => {
                        const pushSubscription = {
                              endpoint: sub.endpoint,
                              keys: {
                                    p256dh: sub.p256dh,
                                    auth: sub.auth,
                              },
                        };

                        try {
                              await webpush.sendNotification(pushSubscription, notificationPayload);
                              return { id: sub.id, status: 'sent' };
                        } catch (err: unknown) {
                              // Remove expired/invalid subscriptions automatically
                              const statusCode = (err as { statusCode?: number }).statusCode;
                              if (statusCode === 404 || statusCode === 410) {
                                    await supabase.from('push_subscriptions').delete().eq('id', sub.id);
                                    return { id: sub.id, status: 'removed_stale' };
                              }
                              throw err;
                        }
                  }),
            );

            const sent = results.filter((r) => r.status === 'fulfilled').length;
            const failed = results.filter((r) => r.status === 'rejected').length;

            console.log(`[send-push-notification] Sent: ${sent}, Failed: ${failed}`);

            return new Response(
                  JSON.stringify({ success: true, sent, failed }),
                  { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
            );
      } catch (err) {
            const message = err instanceof Error ? err.message : 'Unknown error';
            console.error('[send-push-notification] Error:', message);
            return new Response(
                  JSON.stringify({ success: false, error: message }),
                  { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
            );
      }
});
