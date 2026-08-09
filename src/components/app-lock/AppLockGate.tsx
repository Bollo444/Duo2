// File created: 2026-02-19T01:33:07-05:00 (EST)
// Author: Antigravity Agent – DuoConnect Workspace
// Purpose: App Lock gate wrapper – renders LockScreen over the entire app when
//          the app is locked. Drop this at the root of the component tree.

import { AnimatePresence } from 'framer-motion';
import { useAppLock } from '@/hooks/useAppLock';
import { LockScreen } from './LockScreen';

interface AppLockGateProps {
      children: React.ReactNode;
}

export function AppLockGate({ children }: AppLockGateProps) {
      const { isLocked, isAppLockOn, unlockWithBiometric, unlockWithPin } = useAppLock();

      // Don't render lock screen during initialization
      // The useAppLock hook will handle its own loading state internally
      return (
            <>
                  {children}
                  <AnimatePresence>
                        {isAppLockOn && isLocked && (
                              <LockScreen
                                    key="lock-screen"
                                    onUnlockBiometric={unlockWithBiometric}
                                    onUnlockPin={unlockWithPin}
                              />
                        )}
                  </AnimatePresence>
            </>
      );
}
