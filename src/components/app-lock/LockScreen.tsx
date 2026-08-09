// File created: 2026-02-19T01:33:07-05:00 (EST)
// Author: Antigravity Agent – DuoConnect Workspace
// Purpose: Full-screen lock screen shown by AppLockGate when the app is locked.
//          Attempts biometric unlock automatically; falls back to PIN entry.

import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Fingerprint, Lock, Delete, Eye, EyeOff, AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { hasBiometricRegistered, hasPin } from '@/lib/app-lock';

interface LockScreenProps {
      onUnlockBiometric: () => Promise<boolean>;
      onUnlockPin: (pin: string) => Promise<boolean>;
}

/** Renders large keypad digit buttons. */
const KEYPAD = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'] as const;

export function LockScreen({ onUnlockBiometric, onUnlockPin }: LockScreenProps) {
      const [pin, setPin] = useState('');
      const [error, setError] = useState('');
      const [loading, setLoading] = useState(false);
      const [showPin, setShowPin] = useState(false);
      const [failedAttempts, setFailedAttempts] = useState(0);
      const hasBiometric = hasBiometricRegistered();
      const pinIsSet = hasPin();

      // Auto-attempt biometric on mount
      useEffect(() => {
            if (hasBiometric) {
                  handleBiometric();
            }
            // eslint-disable-next-line react-hooks/exhaustive-deps
      }, []);

      const handleBiometric = useCallback(async () => {
            setLoading(true);
            setError('');
            const success = await onUnlockBiometric();
            if (!success) {
                  setError('Biometric failed. Please enter your PIN.');
            }
            setLoading(false);
      }, [onUnlockBiometric]);

      const handleKeyPress = useCallback(async (key: string) => {
            if (key === 'del') {
                  setPin((p) => p.slice(0, -1));
                  return;
            }

            const newPin = pin + key;
            setPin(newPin);

            // Auto-submit after 6 digits
            if (newPin.length === 6) {
                  setLoading(true);
                  setError('');
                  const success = await onUnlockPin(newPin);
                  if (!success) {
                        const attempts = failedAttempts + 1;
                        setFailedAttempts(attempts);
                        setError(attempts >= 5 ? 'Too many failed attempts. Try biometrics.' : 'Incorrect PIN. Try again.');
                        setPin('');
                  }
                  setLoading(false);
            }
      }, [pin, failedAttempts, onUnlockPin]);

      // If no PIN is set and biometric isn't available or failed, show error
      const noUnlockMethod = !hasBiometric && !pinIsSet;

      if (noUnlockMethod) {
            return (
                  <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-background/95 backdrop-blur-xl"
                  >
                        <div className="flex flex-col items-center gap-4 text-center p-8">
                              <div className="h-16 w-16 rounded-full bg-destructive/10 flex items-center justify-center">
                                    <AlertTriangle className="h-8 w-8 text-destructive" />
                              </div>
                              <h1 className="text-xl font-semibold text-foreground">Unlock Method Not Set</h1>
                              <p className="text-sm text-muted-foreground">
                                    No PIN or biometric is configured. Please contact support or reinstall the app.
                              </p>
                        </div>
                  </motion.div>
            );
      }

      return (
            <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-background/95 backdrop-blur-xl"
            >
                  {/* Lock icon header */}
                  <motion.div
                        initial={{ y: -20, opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        transition={{ delay: 0.1 }}
                        className="flex flex-col items-center gap-3 mb-10"
                  >
                        <div className="h-16 w-16 rounded-full bg-primary/10 flex items-center justify-center">
                              <Lock className="h-8 w-8 text-primary" />
                        </div>
                        <h1 className="text-xl font-semibold text-foreground">DuoConnect is locked</h1>
                        <p className="text-sm text-muted-foreground">Enter your PIN to continue</p>
                  </motion.div>

                  {/* PIN dots display */}
                  <div className="flex gap-4 mb-8">
                        {Array.from({ length: 6 }).map((_, i) => (
                              <motion.div
                                    key={i}
                                    animate={{
                                          scale: pin.length === i + 1 ? [1, 1.3, 1] : 1,
                                    }}
                                    transition={{ duration: 0.15 }}
                                    className={`h-4 w-4 rounded-full transition-all duration-200 ${i < pin.length ? 'bg-primary' : 'bg-muted-foreground/30'
                                          }`}
                              />
                        ))}
                        <button
                              onClick={() => setShowPin((v) => !v)}
                              className="ml-2 text-muted-foreground hover:text-foreground transition-colors"
                              aria-label="Toggle PIN visibility"
                        >
                              {showPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                  </div>

                  {/* Show typed pin as text if revealed */}
                  {showPin && pin && (
                        <p className="text-sm text-muted-foreground mb-4 font-mono tracking-widest">{pin}</p>
                  )}

                  {/* Error message */}
                  <AnimatePresence>
                        {error && (
                              <motion.p
                                    initial={{ opacity: 0, y: -4 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={{ opacity: 0 }}
                                    className="text-sm text-destructive mb-4"
                              >
                                    {error}
                              </motion.p>
                        )}
                  </AnimatePresence>

                  {/* Keypad */}
                  <div className="grid grid-cols-3 gap-3 mb-6">
                        {KEYPAD.map((key) => {
                              if (key === '') return <div key="empty" />;
                              if (key === 'del') {
                                    return (
                                          <button
                                                key="del"
                                                onClick={() => handleKeyPress('del')}
                                                disabled={loading}
                                                className="h-16 w-16 mx-auto flex items-center justify-center rounded-full bg-muted hover:bg-muted/80 transition-all active:scale-95 disabled:opacity-50"
                                                aria-label="Delete"
                                          >
                                                <Delete className="h-5 w-5 text-foreground" />
                                          </button>
                                    );
                              }
                              return (
                                    <motion.button
                                          key={key}
                                          whileTap={{ scale: 0.92 }}
                                          onClick={() => handleKeyPress(key)}
                                          disabled={loading || pin.length >= 6}
                                          className="h-16 w-16 mx-auto flex items-center justify-center rounded-full bg-secondary hover:bg-secondary/80 text-xl font-medium text-foreground transition-all disabled:opacity-50"
                                    >
                                          {key}
                                    </motion.button>
                              );
                        })}
                  </div>

                  {/* Biometric button */}
                  {hasBiometric && (
                        <Button
                              variant="ghost"
                              size="sm"
                              onClick={handleBiometric}
                              disabled={loading}
                              className="gap-2 text-muted-foreground hover:text-foreground"
                        >
                              <Fingerprint className="h-5 w-5" />
                              Use Biometrics
                        </Button>
                  )}
            </motion.div>
      );
}
