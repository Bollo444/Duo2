import { useEffect, useRef, useState } from 'react';
import { ConfettiBurst } from './ConfettiBurst';
import { useAuth } from '@/hooks/useAuth';
import {
  CELEBRATE_EVENT,
  getCelebrationIntensity,
  type CelebrationType,
} from '@/lib/celebrate';

interface Burst {
  id: number;
  count: number;
  type: CelebrationType;
}

const COALESCE_MS = 300; // merge bursts arriving within this window into one
const MAX_COUNT = 120; // cap merged piece count so rapid events don't explode

/**
 * CelebrationLayer - a single global confetti overlay mounted once in App.tsx.
 * Listens for the `duo:celebrate` window event (see lib/celebrate.ts) and plays
 * a one-shot ConfettiBurst above everything (z-[80]). Survives navigation, so
 * celebrations keep raining even when a flow unmounts right after succeeding.
 *
 * - Coalesces bursts arriving within ~300ms into one (count sums, golden wins),
 *   so e.g. all three daily questions completing at once rains once, bigger.
 * - Respects the per-couple intensity setting (off / subtle / full).
 * - The app-lock screen renders at z-[9999] (above this layer's z-[80]), so
 *   bursts are naturally hidden while the app is locked - no extra gating.
 */
export function CelebrationLayer() {
  const { couple } = useAuth();
  const [burst, setBurst] = useState<Burst | null>(null);
  const pendingRef = useRef<{ count: number; type: CelebrationType } | null>(null);
  const coalesceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dismissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flush = () => {
    const pending = pendingRef.current;
    pendingRef.current = null;
    if (!pending) return;
    if (getCelebrationIntensity(couple?.id) === 'off') return;
    const count =
      getCelebrationIntensity(couple?.id) === 'subtle' ? Math.min(pending.count, 18) : pending.count;
    setBurst({ id: Date.now(), count, type: pending.type });
  };

  useEffect(() => {
    const onCelebrate = (e: Event) => {
      const detail = (e as CustomEvent<{
        count?: number;
        type?: CelebrationType;
        preview?: boolean;
      }>).detail;
      if (detail?.preview) {
        // Preview: render immediately at the current intensity scale so the
        // settings picker can show what each level looks like (no coalescing).
        const intensity = getCelebrationIntensity(couple?.id);
        if (intensity === 'off') return;
        const count =
          intensity === 'subtle' ? Math.min(detail.count ?? 36, 18) : detail.count ?? 36;
        setBurst({ id: Date.now(), count, type: detail.type === 'golden' ? 'golden' : 'confetti' });
        return;
      }
      const type: CelebrationType = detail?.type === 'golden' ? 'golden' : 'confetti';
      const count = detail?.count ?? 44;
      pendingRef.current = {
        count: Math.min((pendingRef.current?.count ?? 0) + count, MAX_COUNT),
        type: pendingRef.current?.type === 'golden' || type === 'golden' ? 'golden' : 'confetti',
      };
      if (coalesceTimerRef.current) clearTimeout(coalesceTimerRef.current);
      coalesceTimerRef.current = setTimeout(flush, COALESCE_MS);
    };
    window.addEventListener(CELEBRATE_EVENT, onCelebrate);
    return () => {
      window.removeEventListener(CELEBRATE_EVENT, onCelebrate);
      if (coalesceTimerRef.current) clearTimeout(coalesceTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [couple?.id]);

  // Auto-dismiss after the longest confetti piece finishes (~5.8s max).
  useEffect(() => {
    if (!burst) return;
    if (dismissTimerRef.current) clearTimeout(dismissTimerRef.current);
    dismissTimerRef.current = setTimeout(() => setBurst(null), 6000);
    return () => {
      if (dismissTimerRef.current) clearTimeout(dismissTimerRef.current);
    };
  }, [burst]);

  return burst ? (
    <ConfettiBurst key={burst.id} count={burst.count} variant={burst.type} />
  ) : null;
}
