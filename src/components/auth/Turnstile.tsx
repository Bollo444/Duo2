import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
// eslint-disable-next-line no-restricted-imports -- Turnstile is the sanctioned bot-check

/**
 * Cloudflare Turnstile widget (explicit rendering).
 *
 * Rendered only when a site key is configured at build time
 * (VITE_TURNSTILE_SITE_KEY). Without a key this component renders nothing and
 * the auth flow proceeds as before — the server only enforces verification
 * when TURNSTILE_SECRET_KEY is set on the deployment.
 *
 * Tokens are single-use: the parent must call reset() after every attempt
 * (success or failure) before the user can submit again.
 */

const SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined;
const SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

export interface TurnstileHandle {
  reset: () => void;
}

interface TurnstileProps {
  action: 'login' | 'signup';
  onToken: (token: string) => void;
}

declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, options: Record<string, unknown>) => string;
      reset: (widgetId?: string) => void;
      remove: (widgetId: string) => void;
    };
  }
}

function loadScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (window.turnstile) {
      resolve();
      return;
    }
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${SCRIPT_SRC}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve());
      existing.addEventListener('error', () => reject(new Error('Turnstile script failed')));
      return;
    }
    const script = document.createElement('script');
    script.src = SCRIPT_SRC;
    // Cloudflare Turnstile propagates the nonce from its own script tag to
    // everything it injects (see the Turnstile CSP reference).
    const pageNonce = document.querySelector('script[nonce]')?.nonce;
    if (pageNonce) script.setAttribute('nonce', pageNonce);
    script.async = true;
    script.defer = true;
    script.addEventListener('load', () => resolve());
    script.addEventListener('error', () => reject(new Error('Turnstile script failed')));
    document.head.appendChild(script);
  });
}

export const Turnstile = forwardRef<TurnstileHandle, TurnstileProps>(
  function Turnstile({ action, onToken }, ref) {
    const containerRef = useRef<HTMLDivElement>(null);
    const widgetIdRef = useRef<string | null>(null);
    const [failed, setFailed] = useState(false);

    useImperativeHandle(ref, () => ({
      reset: () => {
        if (widgetIdRef.current && window.turnstile) {
          window.turnstile.reset(widgetIdRef.current);
        }
      },
    }));

    useEffect(() => {
      if (!SITE_KEY) return;
      let cancelled = false;
      loadScript()
        .then(() => {
          if (cancelled || !containerRef.current || !window.turnstile) return;
          if (widgetIdRef.current) window.turnstile.remove(widgetIdRef.current);
          widgetIdRef.current = window.turnstile.render(containerRef.current, {
            sitekey: SITE_KEY,
            action,
            callback: (token: string) => onToken(token),
            'expired-callback': () => onToken(''),
            'error-callback': () => {
              setFailed(true);
              return true;
            },
            theme: 'auto',
          });
        })
        .catch(() => setFailed(true));
      return () => {
        cancelled = true;
        if (widgetIdRef.current && window.turnstile) {
          try {
            window.turnstile.remove(widgetIdRef.current);
          } catch {
            /* widget already gone */
          }
          widgetIdRef.current = null;
        }
      };
      // onToken must not re-trigger rendering on every parent render.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [action]);

    if (!SITE_KEY) return null;

    // The widget failed to load (offline / blocked): show a note instead of a
    // permanently disabled form. The server decides whether to fail closed.
    if (failed) {
      return (
        <p className="text-xs text-muted-foreground text-center py-1">
          Bot check unavailable right now — try again shortly.
        </p>
      );
    }

    return (
      <div
        ref={containerRef}
        className="flex justify-center my-3"
        data-testid="turnstile-widget"
      />
    );
  },
);

export const turnstileEnabled = Boolean(SITE_KEY);
