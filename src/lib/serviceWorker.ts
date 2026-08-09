// File created: 2026-02-19T01:33:07-05:00 (EST)
// Author: Antigravity Agent – DuoConnect Workspace

import { supabase } from '@/integrations/supabase/client';

// ---------------------------------------------------------------------------
// Service Worker registration
// ---------------------------------------------------------------------------

export async function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) {
    console.warn('Service Worker not supported');
    return null;
  }

  try {
    const registration = await navigator.serviceWorker.register('/sw.js', {
      scope: '/',
    });

    console.log('Service Worker registered:', registration);
    
    // Force an update to clear old cached logic
    await registration.update();
    
    // Also explicitly clear all caches from the main thread
    if ('caches' in window) {
      try {
        const cacheNames = await caches.keys();
        await Promise.all(cacheNames.map(name => caches.delete(name)));
        console.log('Cleared old caches manually.');
      } catch (e) {
        console.error('Failed to clear caches', e);
      }
    }

    registration.addEventListener('updatefound', () => {
      const newWorker = registration.installing;
      if (newWorker) {
        newWorker.addEventListener('statechange', () => {
          if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
            console.log('New service worker available');
            window.location.reload(); // Force reload to apply new worker
          }
        });
      }
    });

    return registration;
  } catch (error) {
    console.error('Service Worker registration failed:', error);
    return null;
  }
}

export async function unregisterServiceWorker() {
  if (!('serviceWorker' in navigator)) return false;

  try {
    const registration = await navigator.serviceWorker.getRegistration();
    if (registration) {
      const success = await registration.unregister();
      console.log('Service Worker unregistered:', success);
      return success;
    }
    return false;
  } catch (error) {
    console.error('Service Worker unregister failed:', error);
    return false;
  }
}

// ---------------------------------------------------------------------------
// Notification permission
// ---------------------------------------------------------------------------

export async function requestNotificationPermission() {
  if (!('Notification' in window)) {
    console.warn('This browser does not support notifications');
    return 'denied';
  }
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission !== 'denied') {
    return await Notification.requestPermission();
  }
  return Notification.permission;
}

// ---------------------------------------------------------------------------
// Push subscription (VAPID)
// ---------------------------------------------------------------------------

/**
 * Subscribe the current browser to Web Push and persist the subscription
 * to the `push_subscriptions` table so Edge Functions can send notifications.
 *
 * Requires VITE_VAPID_PUBLIC_KEY in the environment.
 * Generate with: npx web-push generate-vapid-keys
 */
export async function subscribeToPushNotifications() {
  try {
    const registration = await navigator.serviceWorker.ready;

    // Reuse existing subscription if present
    let subscription = await registration.pushManager.getSubscription();

    if (!subscription) {
      const vapidPublicKey = import.meta.env.VITE_VAPID_PUBLIC_KEY;
      if (!vapidPublicKey) {
        console.warn('[Push] VITE_VAPID_PUBLIC_KEY not set – skipping subscription.');
        return null;
      }

      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidPublicKey) as BufferSource,
      });
    }

    // Persist to DB so the send-push-notification Edge Function can reach this device
    await saveSubscriptionToDb(subscription);

    console.log('[Push] Subscribed:', subscription.endpoint);
    return subscription;
  } catch (error) {
    console.error('[Push] Failed to subscribe:', error);
    return null;
  }
}

export async function unsubscribeFromPushNotifications() {
  try {
    const registration = await navigator.serviceWorker.ready;
    const subscription = await registration.pushManager.getSubscription();

    if (subscription) {
      // Remove from DB first
      const keys = subscription.toJSON().keys as { p256dh: string; auth: string } | undefined;
      if (keys) {
        await supabase
          .from('push_subscriptions')
          .delete()
          .eq('endpoint', subscription.endpoint);
      }
      await subscription.unsubscribe();
      console.log('[Push] Unsubscribed.');
      return true;
    }
    return false;
  } catch (error) {
    console.error('[Push] Failed to unsubscribe:', error);
    return false;
  }
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

/**
 * Upserts the subscription into `push_subscriptions`.
 * Uses the user_id from the current Supabase session.
 */
async function saveSubscriptionToDb(subscription: PushSubscription) {
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    console.warn('[Push] Cannot save subscription – user not authenticated.');
    return;
  }

  const keys = subscription.toJSON().keys as { p256dh: string; auth: string } | undefined;
  if (!keys) {
    console.warn('[Push] Subscription has no keys – cannot save.');
    return;
  }

  const { error } = await supabase
    .from('push_subscriptions')
    .upsert(
      {
        user_id: user.id,
        endpoint: subscription.endpoint,
        p256dh: keys.p256dh,
        auth: keys.auth,
        user_agent: navigator.userAgent.slice(0, 200),
      },
      { onConflict: 'user_id,endpoint' },
    );

  if (error) {
    console.error('[Push] Failed to save subscription to DB:', error.message);
  }
}

/** Converts a base64url-encoded VAPID public key to a Uint8Array. */
function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

// ---------------------------------------------------------------------------
// Local (non-push) test notification
// ---------------------------------------------------------------------------

export function showTestNotification(title: string, body: string) {
  if (Notification.permission === 'granted') {
    new Notification(title, {
      body,
      icon: '/icon-192.png',
      badge: '/icon-192.png',
    });
  }
}
