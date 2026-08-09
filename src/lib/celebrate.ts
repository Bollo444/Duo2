/**
 * Shared celebration event bus + per-couple intensity settings.
 *
 * Any component can call `celebrate()` to fire a confetti burst; the global
 * <CelebrationLayer /> (mounted once in App.tsx) listens for the event and
 * renders the ConfettiBurst overlay, surviving navigation between flows.
 */

export type CelebrationType = 'confetti' | 'golden';
export type CelebrationIntensity = 'off' | 'subtle' | 'full';

export const CELEBRATE_EVENT = 'duo:celebrate';

export interface CelebrateOptions {
  /** Preview: render immediately (no coalescing), still honoring the intensity gate. */
  preview?: boolean;
}

export function celebrate(count = 44, type: CelebrationType = 'confetti', options?: CelebrateOptions) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent(CELEBRATE_EVENT, { detail: { count, type, preview: options?.preview } })
  );
}

// ── Per-couple celebration intensity (Off / Subtle / Full) ──────────────────
// Persisted per device for now (consistent with milestone persistence); a
// couples-table column would sync it across both partners' devices.
const INTENSITY_KEY_PREFIX = 'duo:celebration-intensity:';

export function getCelebrationIntensity(coupleId?: string | null): CelebrationIntensity {
  if (!coupleId) return 'full';
  try {
    const value = localStorage.getItem(INTENSITY_KEY_PREFIX + coupleId);
    return value === 'off' || value === 'subtle' || value === 'full' ? value : 'full';
  } catch {
    return 'full';
  }
}

export function setCelebrationIntensity(coupleId: string, level: CelebrationIntensity) {
  try {
    localStorage.setItem(INTENSITY_KEY_PREFIX + coupleId, level);
  } catch {
    // Storage unavailable - setting just won't persist.
  }
}
