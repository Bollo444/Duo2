// Edge Function – sends a Web Push notification to a stored subscription.
//
// Authorization (hardened):
// - The caller must present a valid Supabase JWT.
// - A caller may only notify themselves or their own partner.
// - Accounts listed in ADMIN_EMAILS may notify anyone (ops use).
// CORS is restricted to APP_ORIGIN; with no APP_ORIGIN set the function is
// server-to-server only (no Access-Control-Allow-Origin is emitted).

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import webpush from 'npm:web-push@3';

const APP_ORIGIN = (Deno.env.get('APP_ORIGIN') ?? '').replace(/\/$/, '');

function corsHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  };
  if (APP_ORIGIN) headers['Access-Control-Allow-Origin'] = APP_ORIGIN;
  return headers;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(), 'Content-Type': 'application/json' },
  });
}

interface PushPayload {
  userId: string;
  title: string;
  body: string;
  url?: string;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders() });
  }
  if (req.method !== 'POST') {
    return json({ success: false, error: 'Method not allowed' }, 405);
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    const vapidSubject = Deno.env.get('VAPID_SUBJECT') ?? 'mailto:hello@duoconnect.app';
    const vapidPublicKey = Deno.env.get('VAPID_PUBLIC_KEY') ?? '';
    const vapidPrivateKey = Deno.env.get('VAPID_PRIVATE_KEY') ?? '';

    if (!supabaseUrl || !serviceRoleKey || !anonKey) {
      return json({ success: false, error: 'Function is not configured' }, 503);
    }
    if (!vapidPublicKey || !vapidPrivateKey) {
      return json({ success: false, error: 'VAPID keys are not configured' }, 503);
    }

    const authorization = req.headers.get('Authorization') ?? '';
    const callerClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false },
    });
    const { data: callerData, error: callerError } = await callerClient.auth.getUser();
    if (callerError || !callerData?.user) {
      return json({ success: false, error: 'Unauthorized' }, 401);
    }

    const payload = (await req.json()) as Partial<PushPayload>;
    if (
      typeof payload.userId !== 'string' ||
      typeof payload.title !== 'string' ||
      typeof payload.body !== 'string' ||
      payload.title.length > 120 ||
      payload.body.length > 300
    ) {
      return json({ success: false, error: 'userId, title (<=120) and body (<=300) are required' }, 400);
    }
    if (payload.url !== undefined && (typeof payload.url !== 'string' || !payload.url.startsWith('/') || payload.url.length > 200)) {
      return json({ success: false, error: 'url must be a relative path' }, 400);
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false } });

    // Ownership check: self, partner, or admin.
    const adminEmails = (Deno.env.get('ADMIN_EMAILS') ?? '')
      .split(',')
      .map((value) => value.trim().toLowerCase())
      .filter(Boolean);
    const callerEmail = (callerData.user.email ?? '').toLowerCase();
    const isAdmin = adminEmails.includes(callerEmail);

    if (!isAdmin && payload.userId !== callerData.user.id) {
      const { data: profile } = await supabase
        .from('profiles')
        .select('couple_id')
        .eq('user_id', callerData.user.id)
        .maybeSingle();
      const coupleId = profile?.couple_id;
      let partnerId: string | null = null;
      if (coupleId) {
        const { data: couple } = await supabase
          .from('couples')
          .select('user1_id, user2_id')
          .eq('id', coupleId)
          .maybeSingle();
        if (couple) {
          partnerId = couple.user1_id === callerData.user.id ? couple.user2_id : couple.user1_id;
        }
      }
      if (payload.userId !== partnerId) {
        return json({ success: false, error: 'Forbidden' }, 403);
      }
    }

    webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);

    const { data: subscriptions, error: fetchError } = await supabase
      .from('push_subscriptions')
      .select('*')
      .eq('user_id', payload.userId);
    if (fetchError) throw fetchError;

    if (!subscriptions || subscriptions.length === 0) {
      return json({ success: true, sent: 0, message: 'No subscriptions found for user' });
    }

    const notificationPayload = JSON.stringify({
      title: payload.title,
      body: payload.body,
      url: payload.url ?? '/',
    });

    const results = await Promise.allSettled(
      subscriptions.map(async (sub) => {
        const pushSubscription = {
          endpoint: sub.endpoint,
          keys: { p256dh: sub.p256dh, auth: sub.auth },
        };
        try {
          await webpush.sendNotification(pushSubscription, notificationPayload);
          return { id: sub.id, status: 'sent' };
        } catch (err: unknown) {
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
    console.log(`[send-push-notification] caller=${callerData.user.id} sent=${sent} failed=${failed}`);
    return json({ success: true, sent, failed });
  } catch (err) {
    console.error('[send-push-notification] Error:', err instanceof Error ? err.message : err);
    return json({ success: false, error: 'Internal error' }, 500);
  }
});
