// File created: 2026-02-19T01:33:07-05:00 (EST)
// Author: Antigravity Agent – DuoConnect Workspace
// Purpose: PIN setup/change flow — lets users set or update their app lock PIN.

import { useState } from 'react';
import { motion } from 'framer-motion';
import { ShieldCheck, ShieldX, Delete } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { setPin, hasPin } from '@/lib/app-lock';

interface PinSetupProps {
      /** Called after PIN is successfully saved */
      onComplete: () => void;
      /** Called if the user cancels setup */
      onCancel: () => void;
}

const KEYPAD = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'] as const;
const PIN_LENGTH = 6;

type Step = 'enter' | 'confirm';

export function PinSetup({ onComplete, onCancel }: PinSetupProps) {
      const [step, setStep] = useState<Step>('enter');
      const [pin, setPin] = useState('');
      const [pinConfirm, setPinConfirm] = useState('');
      const [error, setError] = useState('');
      const [saving, setSaving] = useState(false);

      const currentPin = step === 'enter' ? pin : pinConfirm;
      const setCurrentPin = step === 'enter' ? setPin : setPinConfirm;

      async function handleKeyPress(key: string) {
            if (key === 'del') {
                  setCurrentPin((p) => p.slice(0, -1));
                  setError('');
                  return;
            }

            const newPin = currentPin + key;
            setCurrentPin(newPin);

            if (newPin.length < PIN_LENGTH) return;

            // PIN length reached
            if (step === 'enter') {
                  setStep('confirm');
            } else {
                  // Confirm step
                  if (newPin !== pin) {
                        setError("PINs don't match. Start over.");
                        setPin('');
                        setPinConfirm('');
                        setStep('enter');
                        return;
                  }

                  // Save
                  setSaving(true);
                  try {
                        await setPin(newPin);
                        onComplete();
                  } catch (err) {
                        setError(err instanceof Error ? err.message : 'Failed to save PIN');
                        setPin('');
                        setPinConfirm('');
                        setStep('enter');
                  } finally {
                        setSaving(false);
                  }
            }
      }

      return (
            <div className="flex flex-col items-center gap-6 py-4">
                  {/* Header */}
                  <div className="flex flex-col items-center gap-1 text-center">
                        <div className="h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center mb-2">
                              <ShieldCheck className="h-6 w-6 text-primary" />
                        </div>
                        <h2 className="font-semibold text-foreground">
                              {hasPin() ? 'Change your PIN' : 'Set a PIN'}
                        </h2>
                        <p className="text-sm text-muted-foreground">
                              {step === 'enter' ? 'Enter a 6-digit PIN' : 'Confirm your PIN'}
                        </p>
                  </div>

                  {/* Dot indicators */}
                  <div className="flex gap-3">
                        {Array.from({ length: PIN_LENGTH }).map((_, i) => (
                              <motion.div
                                    key={i}
                                    animate={{ scale: currentPin.length === i + 1 ? [1, 1.3, 1] : 1 }}
                                    transition={{ duration: 0.15 }}
                                    className={`h-3 w-3 rounded-full transition-all duration-200 ${i < currentPin.length ? 'bg-primary' : 'bg-muted-foreground/30'
                                          }`}
                              />
                        ))}
                  </div>

                  {/* Error */}
                  {error && (
                        <div className="flex items-center gap-2 text-sm text-destructive">
                              <ShieldX className="h-4 w-4" />
                              {error}
                        </div>
                  )}

                  {/* Keypad */}
                  <div className="grid grid-cols-3 gap-3">
                        {KEYPAD.map((key) => {
                              if (key === '') return <div key="empty" />;
                              if (key === 'del') {
                                    return (
                                          <button
                                                key="del"
                                                onClick={() => handleKeyPress('del')}
                                                disabled={saving}
                                                className="h-14 w-14 mx-auto flex items-center justify-center rounded-full bg-muted hover:bg-muted/80 transition-all active:scale-95"
                                                aria-label="Delete"
                                          >
                                                <Delete className="h-4 w-4 text-foreground" />
                                          </button>
                                    );
                              }
                              return (
                                    <motion.button
                                          key={key}
                                          whileTap={{ scale: 0.92 }}
                                          onClick={() => handleKeyPress(key)}
                                          disabled={saving || currentPin.length >= PIN_LENGTH}
                                          className="h-14 w-14 mx-auto flex items-center justify-center rounded-full bg-secondary hover:bg-secondary/80 text-lg font-medium text-foreground transition-all disabled:opacity-50"
                                    >
                                          {key}
                                    </motion.button>
                              );
                        })}
                  </div>

                  <Button variant="ghost" size="sm" onClick={onCancel} disabled={saving}>
                        Cancel
                  </Button>
            </div>
      );
}
