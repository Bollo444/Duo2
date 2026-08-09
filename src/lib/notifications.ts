/**
 * Audio Chime & PWA Mobile Notification Utility
 * Provides robust Web Audio API sound, haptic vibration, and browser/PWA notifications.
 */

// Play a romantic Web Audio chime (works natively on mobile Chrome/Safari without external assets)
export function playNotificationChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      ctx.resume();
    }

    // Two-tone romantic arpeggio (E5 -> G#5 -> B5)
    const notes = [659.25, 830.61, 987.77];
    notes.forEach((freq, index) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime + index * 0.12);

      gain.gain.setValueAtTime(0.01, ctx.currentTime + index * 0.12);
      gain.gain.exponentialRampToValueAtTime(0.3, ctx.currentTime + index * 0.12 + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + index * 0.12 + 0.4);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(ctx.currentTime + index * 0.12);
      osc.stop(ctx.currentTime + index * 0.12 + 0.45);
    });
  } catch (err) {
    console.warn('Audio context play failed:', err);
  }
}

/**
 * Play a subtle, romantic sound effect when a partner pops an emoji.
 * Combines a soft bubble pop with a warm, crystalline harmonic chime.
 */
export function playPartnerEmojiPopSound(emoji?: string) {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;

    // Master gain for subtle, non-intrusive romantic volume
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.14, now);
    masterGain.connect(ctx.destination);

    // 1. Gentle Bubble Pop (pitch sweep 420Hz -> 880Hz)
    const popOsc = ctx.createOscillator();
    const popGain = ctx.createGain();
    popOsc.type = 'sine';
    popOsc.frequency.setValueAtTime(420, now);
    popOsc.frequency.exponentialRampToValueAtTime(880, now + 0.08);

    popGain.gain.setValueAtTime(0.01, now);
    popGain.gain.linearRampToValueAtTime(0.25, now + 0.02);
    popGain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);

    popOsc.connect(popGain);
    popGain.connect(masterGain);

    popOsc.start(now);
    popOsc.stop(now + 0.12);

    // 2. Romantic Harmonic Chime notes based on emoji feel
    let notes = [523.25, 659.25, 783.99, 1046.50]; // C5, E5, G5, C6 (warm romantic major)
    if (emoji === '✨' || emoji === '💌' || emoji === '🌸') {
      notes = [587.33, 739.99, 880.00, 1174.66]; // D5, F#5, A5, D6 (sparkly celeste)
    } else if (emoji === '😘' || emoji === '💋') {
      notes = [659.25, 830.61, 987.77, 1318.51]; // E5, G#5, B5, E6 (dreamy kiss)
    }

    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      // Alternate between soft sine and warm triangle wave for rich timbre
      osc.type = i % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, now + 0.03 + i * 0.04);

      const startTime = now + 0.03 + i * 0.04;
      gain.gain.setValueAtTime(0.001, startTime);
      gain.gain.linearRampToValueAtTime(0.18 / (i + 1), startTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.32);

      osc.connect(gain);
      gain.connect(masterGain);

      osc.start(startTime);
      osc.stop(startTime + 0.35);
    });

    // Gentle haptic feedback if supported
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate([40, 30, 60]);
      } catch (e) {
        // Ignore
      }
    }
  } catch (err) {
    console.warn('Partner pop audio context error:', err);
  }
}

/**
 * Play a very soft, subtle tactile pop sound when the local user pops an emoji.
 */
export function playLocalEmojiPopSound(emoji?: string) {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    const startFreq = 380 + Math.random() * 60;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(startFreq * 1.8, now + 0.06);

    gain.gain.setValueAtTime(0.01, now);
    gain.gain.linearRampToValueAtTime(0.08, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.09);

    // Subtle haptic vibration for local emoji pop
    triggerEmojiPopHaptic();
  } catch (err) {
    // Ignore
  }
}

/**
 * Subtle haptic feedback when user pops an emoji (30ms pulse).
 */
export function triggerEmojiPopHaptic() {
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    try {
      navigator.vibrate(30);
    } catch (e) {
      // Ignore
    }
  }
}

/**
 * Longer, distinct vibration pattern when a reset event is received from partner.
 */
export function triggerResetHaptic() {
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    try {
      navigator.vibrate([100, 60, 150, 60, 300]);
    } catch (e) {
      // Ignore
    }
  }
}

// Trigger haptic vibration on mobile devices
export function triggerHapticVibration(pattern: number | number[] = [150, 80, 150, 80, 250]) {
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    try {
      navigator.vibrate(pattern);
    } catch (e) {
      // Ignore vibration failures if blocked
    }
  }
}

// Request permission for Web / PWA Notifications
export async function requestNotificationPermission(): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }

  if (Notification.permission === 'granted') {
    return true;
  }

  if (Notification.permission !== 'denied') {
    const permission = await Notification.requestPermission();
    return permission === 'granted';
  }

  return false;
}

// Send a robust alert notification (Service Worker PWA + Browser API + Sound + Vibration + In-App PopUp)
export async function sendPartnerNotification(title: string, body: string, url: string = '/', extra?: { avatar?: string; senderName?: string }) {
  // 1. Always play chime & haptic vibration
  playNotificationChime();
  triggerHapticVibration();

  // 2. Dispatch event for floating in-app Quick Pop-Up Overlay banner
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('duoconnect_quick_popup', {
        detail: {
          title,
          body,
          url,
          avatar: extra?.avatar,
          senderName: extra?.senderName || 'Partner',
          timestamp: Date.now(),
        },
      })
    );

    // If document is not focused or hidden, flash document title for tab awareness
    if (document.hidden || !document.hasFocus()) {
      const origTitle = document.title;
      document.title = `(1) 💕 ${title}`;
      const clearTitle = () => {
        document.title = origTitle;
        window.removeEventListener('focus', clearTitle);
        document.removeEventListener('visibilitychange', clearTitle);
      };
      window.addEventListener('focus', clearTitle);
      document.addEventListener('visibilitychange', clearTitle);
    }
  }

  // 3. Request permission if needed
  if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
    try {
      await Notification.requestPermission();
    } catch (e) {
      // Ignore
    }
  }

  // 4. Try Service Worker push notification for background mobile/desktop OS popups
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      const registration = await navigator.serviceWorker.ready;
      if (registration && registration.active && 'showNotification' in registration) {
        registration.showNotification(title, {
          body,
          icon: extra?.avatar || '/icon-192.png',
          badge: '/icon-192.png',
          data: { url },
          tag: 'partner-alert-' + Date.now(),
        });
      }
    } catch (e) {
      // SW fallback to standard Notification
    }
  }

  // 5. Native Desktop / Mobile OS Notification API Quick Pop Up
  if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
    try {
      const n = new Notification(title, {
        body,
        icon: extra?.avatar || '/icon-192.png',
        badge: '/icon-192.png',
        vibrate: [200, 100, 200, 100, 300],
        tag: 'partner-alert-' + Date.now(),
        renotify: true,
      });
      n.onclick = () => {
        window.focus();
        if (url && url !== '/') {
          window.location.href = url;
        }
        n.close();
      };
    } catch (err) {
      console.warn('Failed to create browser notification:', err);
    }
  }
}
