// File created: 2026-02-19T01:33:07-05:00 (EST)
// Author: Antigravity Agent – DuoConnect Workspace
// Purpose: React hook that manages the app lock state, auto-lock timer,
//          and exposes lock/unlock actions to components.

import { useState, useEffect, useCallback, useRef } from 'react';
import {
      isAppLockEnabled,
      AUTO_LOCK_AFTER_MINUTES,
      verifyPin,
      verifyBiometric,
      hasBiometricRegistered,
      hasPin,
} from '@/lib/app-lock';

const LAST_ACTIVE_KEY = 'duo_lock_last_active';
const AUTO_LOCK_MS = AUTO_LOCK_AFTER_MINUTES * 60 * 1000;

export function useAppLock() {
      const [isLocked, setIsLocked] = useState(false);
      const [isAppLockOn, setIsAppLockOn] = useState(false);
      const [isInitialized, setIsInitialized] = useState(false);
      const activityTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

      // ── Initialization ──────────────────────────────────────────────────────
      useEffect(() => {
            try {
                  const enabled = isAppLockEnabled();
                  setIsAppLockOn(enabled);

                  if (!enabled) {
                        setIsInitialized(true);
                        return;
                  }

                  // Check if we were locked before the page reloaded
                  const lastActive = parseInt(localStorage.getItem(LAST_ACTIVE_KEY) ?? '0', 10);
                  const elapsed = Date.now() - lastActive;
                  const wasAway = elapsed > AUTO_LOCK_MS || lastActive === 0;

                  // Only lock if PIN or biometric is set up
                  const hasUnlockMethod = hasPin() || hasBiometricRegistered();
                  if (wasAway && hasUnlockMethod) {
                        setIsLocked(true);
                  } else if (!hasUnlockMethod) {
                        // Disable app lock if no unlock method is set
                        localStorage.setItem('duo_lock_enabled', 'false');
                        setIsAppLockOn(false);
                  }
            } catch (err) {
                  console.warn('[AppLock] Initialization error:', err);
            } finally {
                  setIsInitialized(true);
            }
      }, []);

      // ── Activity tracker – resets on any user interaction ──────────────────
      const resetActivityTimer = useCallback(() => {
            if (!isAppLockOn || isLocked || !isInitialized) return;

            localStorage.setItem(LAST_ACTIVE_KEY, String(Date.now()));

            if (activityTimer.current) clearTimeout(activityTimer.current);
            activityTimer.current = setTimeout(() => {
                  setIsLocked(true);
            }, AUTO_LOCK_MS);
      }, [isAppLockOn, isLocked, isInitialized]);

      useEffect(() => {
            if (!isAppLockOn || !isInitialized) return;

            const events = ['mousedown', 'keydown', 'touchstart', 'scroll'] as const;
            events.forEach((e) => window.addEventListener(e, resetActivityTimer, { passive: true }));

            // Also lock when the tab is hidden
            const handleVisibilityChange = () => {
                  if (document.hidden) {
                        localStorage.setItem(LAST_ACTIVE_KEY, String(Date.now() - AUTO_LOCK_MS));
                  } else {
                        // Re-check when tab becomes visible again
                        const lastActive = parseInt(localStorage.getItem(LAST_ACTIVE_KEY) ?? '0', 10);
                        const elapsed = Date.now() - lastActive;
                        if (elapsed >= AUTO_LOCK_MS) setIsLocked(true);
                  }
            };
            document.addEventListener('visibilitychange', handleVisibilityChange);
            resetActivityTimer();

            return () => {
                  events.forEach((e) => window.removeEventListener(e, resetActivityTimer));
                  document.removeEventListener('visibilitychange', handleVisibilityChange);
                  if (activityTimer.current) clearTimeout(activityTimer.current);
            };
      }, [isAppLockOn, isInitialized, resetActivityTimer]);

      // ── Unlock methods ───────────────────────────────────────────────────────

      const unlockWithBiometric = useCallback(async (): Promise<boolean> => {
            if (!hasBiometricRegistered()) return false;
            const success = await verifyBiometric();
            if (success) {
                  setIsLocked(false);
                  localStorage.setItem(LAST_ACTIVE_KEY, String(Date.now()));
            }
            return success;
      }, []);

      const unlockWithPin = useCallback(async (pin: string): Promise<boolean> => {
            if (!hasPin()) return false;
            const success = await verifyPin(pin);
            if (success) {
                  setIsLocked(false);
                  localStorage.setItem(LAST_ACTIVE_KEY, String(Date.now()));
            }
            return success;
      }, []);

      /** Called by the settings toggle — re-reads enabled state from storage. */
      const refreshLockState = useCallback(() => {
            const enabled = isAppLockEnabled();
            setIsAppLockOn(enabled);
            if (!enabled) setIsLocked(false);
      }, []);

      return {
            isLocked,
            isAppLockOn,
            unlockWithBiometric,
            unlockWithPin,
            refreshLockState,
      };
}
