import { useEffect, useState } from 'react';

export type FxQuality = 'low' | 'medium' | 'high';

interface NavWithPerf extends Navigator {
  // hardwareConcurrency is already required in lib.dom; don't redeclare it.
  deviceMemory?: number;
  connection?: {
    saveData?: boolean;
    effectiveType?: string;
    addEventListener?: (type: string, cb: () => void) => void;
    removeEventListener?: (type: string, cb: () => void) => void;
  };
}

function detectFxQuality(): FxQuality {
  if (typeof window === 'undefined') return 'high';
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return 'low';

  const nav = navigator as NavWithPerf;
  const memory = nav.deviceMemory ?? 8;
  const cores = nav.hardwareConcurrency ?? 4;
  const saveData = nav.connection?.saveData === true;
  const effectiveType = nav.connection?.effectiveType ?? '4g';

  if (saveData || memory <= 2 || cores <= 2 || effectiveType === '2g' || effectiveType === 'slow-2g') {
    return 'low';
  }
  if (memory <= 4 || cores <= 4 || effectiveType === '3g') {
    return 'medium';
  }
  return 'high';
}

/**
 * useFxQuality - detects the device's capability for heavy full-screen visual
 * effects (reduced motion, low memory/cores, save-data, slow connections) and
 * reacts to changes at runtime. Consumers use it to drop the costliest layers
 * (film grain -> aurora -> starfield) before they jank the UI.
 */
export function useFxQuality(): FxQuality {
  const [quality, setQuality] = useState<FxQuality>(() => detectFxQuality());

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const nav = navigator as NavWithPerf;

    const update = () => setQuality(detectFxQuality());
    mq.addEventListener('change', update);
    nav.connection?.addEventListener?.('change', update);

    return () => {
      mq.removeEventListener('change', update);
      nav.connection?.removeEventListener?.('change', update);
    };
  }, []);

  return quality;
}
