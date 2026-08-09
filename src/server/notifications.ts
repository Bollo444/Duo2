import webpush from 'web-push';
import { createClient } from '@supabase/supabase-js';
import logger from './logger';

let supabaseUrl = process.env.VITE_SUPABASE_URL;
if (!supabaseUrl || typeof supabaseUrl !== 'string' || !supabaseUrl.startsWith('http')) {
  supabaseUrl = 'https://placeholder-project.supabase.co';
}

const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || 'placeholder';
const isSupabaseConfigured = !!(process.env.VITE_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.VITE_SUPABASE_URL.startsWith('http'));

const vapidSubject = process.env.VAPID_SUBJECT || 'mailto:ariel.m@decouvertquatrieme.online';
const vapidPublicKey = process.env.VITE_VAPID_PUBLIC_KEY || '';
const vapidPrivateKey = process.env.VAPID_PRIVATE_KEY || '';

let isVapidConfigured = false;
if (vapidPublicKey && vapidPrivateKey) {
  try {
    webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);
    logger.info('Web Push VAPID configured');
    isVapidConfigured = true;
  } catch (err) {
    logger.error('Error configuring Web Push VAPID (invalid keys or format):', err);
    isVapidConfigured = false;
  }
} else {
  logger.warn('Web Push VAPID keys not configured – push notifications will not work');
}

const supabase = createClient(supabaseUrl, serviceRoleKey);

/**
 * Send a push notification to a specific user by their Supabase user ID.
 * Looks up all registered push subscriptions for that user and sends to each.
 */
export async function sendPushToUser(
  userId: string,
  title: string,
  body: string,
  url = '/',
): Promise<{ sent: number; failed: number }> {
  if (!isSupabaseConfigured) {
    logger.warn('Cannot send push – Supabase credentials are not configured');
    return { sent: 0, failed: 0 };
  }

  if (!isVapidConfigured) {
    logger.warn('Cannot send push – VAPID keys are not configured or are invalid');
    return { sent: 0, failed: 0 };
  }

  // Fetch subscriptions
  const { data: subscriptions, error } = await supabase
    .from('push_subscriptions')
    .select('*')
    .eq('user_id', userId);

  if (error) {
    logger.error(`Failed to fetch push subscriptions for user ${userId}: ${error.message}`);
    return { sent: 0, failed: 0 };
  }

  if (!subscriptions || subscriptions.length === 0) {
    logger.info(`No push subscriptions for user ${userId}`);
    return { sent: 0, failed: 0 };
  }

  const payload = JSON.stringify({ title, body, url });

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
        await webpush.sendNotification(pushSubscription, payload);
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

  logger.info(`Push to ${userId}: sent=${sent}, failed=${failed}, title="${title}"`);
  return { sent, failed };
}

/**
 * Find the partner's user_id for a given couple and message sender,
 * then send them a push notification about a new message.
 */
export async function notifyPartnerOfNewMessage(
  coupleId: string,
  senderId: string,
  senderName: string,
  messagePreview: string,
): Promise<void> {
  if (!isSupabaseConfigured) {
    logger.warn('Skipping notifyPartnerOfNewMessage: Supabase is not configured');
    return;
  }

  // Look up the couple to find partner's user_id
  const { data: couple, error: coupleError } = await supabase
    .from('couples')
    .select('user1_id, user2_id')
    .eq('id', coupleId)
    .single();

  if (coupleError || !couple) {
    logger.error(`Cannot find couple ${coupleId}: ${coupleError?.message}`);
    return;
  }

  const partnerId = couple.user1_id === senderId ? couple.user2_id : couple.user1_id;
  if (!partnerId) {
    logger.info(`No partner found for couple ${coupleId}, sender ${senderId}`);
    return;
  }

  await sendPushToUser(partnerId, `💬 ${senderName}`, messagePreview);
}

/**
 * Notify partner about a nudge.
 */
export async function notifyPartnerOfNudge(
  coupleId: string,
  senderId: string,
): Promise<void> {
  if (!isSupabaseConfigured) {
    logger.warn('Skipping notifyPartnerOfNudge: Supabase is not configured');
    return;
  }

  const { data: couple } = await supabase
    .from('couples')
    .select('user1_id, user2_id')
    .eq('id', coupleId)
    .single();

  if (!couple) return;

  const partnerId = couple.user1_id === senderId ? couple.user2_id : couple.user1_id;
  if (!partnerId) return;

  await sendPushToUser(partnerId, '💕 Nudge!', 'You received a nudge from your partner');
}
