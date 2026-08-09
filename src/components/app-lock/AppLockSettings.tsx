// File created: 2026-02-19T01:33:07-05:00 (EST)
// Author: Antigravity Agent – DuoConnect Workspace
// Purpose: Settings section component for enabling/disabling App Lock,
//          setting up biometrics, and managing the PIN.

import { useState, useEffect } from 'react';
import { Shield, Fingerprint, Key } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
      Dialog,
      DialogContent,
      DialogHeader,
      DialogTitle,
} from '@/components/ui/dialog';
import { toast } from 'sonner';
import {
      isAppLockEnabled,
      enableAppLock,
      disableAppLock,
      hasPin,
      hasBiometricRegistered,
      isBiometricsSupported,
      registerBiometric,
} from '@/lib/app-lock';
import { PinSetup } from '@/components/app-lock/PinSetup';
import { useAuth } from '@/hooks/useAuth';

export function AppLockSettings() {
      const { profile } = useAuth();
      const [lockEnabled, setLockEnabled] = useState(false);
      const [hasPinSet, setHasPinSet] = useState(false);
      const [hasBiometric, setHasBiometric] = useState(false);
      const [showPinSetup, setShowPinSetup] = useState(false);

      useEffect(() => {
            setLockEnabled(isAppLockEnabled());
            setHasPinSet(hasPin());
            setHasBiometric(hasBiometricRegistered());
      }, []);

      const handleToggleLock = (enabled: boolean) => {
            if (enabled) {
                  // Can't enable without a PIN
                  if (!hasPin()) {
                        toast.info('Set a PIN first to enable App Lock');
                        setShowPinSetup(true);
                        return;
                  }
                  enableAppLock();
                  setLockEnabled(true);
                  toast.success('App Lock enabled 🔒');
            } else {
                  disableAppLock();
                  setLockEnabled(false);
                  setHasPinSet(false);
                  setHasBiometric(false);
                  toast.info('App Lock disabled');
            }
      };

      const handleRegisterBiometric = async () => {
            if (!isBiometricsSupported()) {
                  toast.error('Biometrics not supported on this device/browser');
                  return;
            }
            const displayName = profile?.display_name ?? 'DuoConnect User';
            const success = await registerBiometric(displayName);
            if (success) {
                  setHasBiometric(true);
                  toast.success('Biometrics registered! 🏠');
            } else {
                  toast.error('Biometric setup cancelled or failed');
            }
      };

      const handlePinComplete = () => {
            setShowPinSetup(false);
            setHasPinSet(true);
            // Auto-enable lock after PIN is set if it wasn't already
            if (!isAppLockEnabled()) {
                  enableAppLock();
                  setLockEnabled(true);
            }
            toast.success('PIN saved! App Lock is active 🔒');
      };

      return (
            <>
                  <div className="space-y-4">
                        {/* Master toggle */}
                        <div className="flex items-center justify-between">
                              <div className="flex items-center gap-3">
                                    <Shield className="h-5 w-5 text-primary" />
                                    <div>
                                          <Label className="text-sm font-medium">App Lock</Label>
                                          <p className="text-xs text-muted-foreground">
                                                Require PIN or biometrics to open
                                          </p>
                                    </div>
                              </div>
                              <Switch checked={lockEnabled} onCheckedChange={handleToggleLock} />
                        </div>

                        {/* PIN setup / change */}
                        <div className="flex items-center justify-between pl-8">
                              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                                    <Key className="h-4 w-4" />
                                    <span>{hasPinSet ? 'PIN set' : 'No PIN set'}</span>
                              </div>
                              <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => setShowPinSetup(true)}
                              >
                                    {hasPinSet ? 'Change PIN' : 'Set PIN'}
                              </Button>
                        </div>

                        {/* Biometrics */}
                        {isBiometricsSupported() && (
                              <div className="flex items-center justify-between pl-8">
                                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                                          <Fingerprint className="h-4 w-4" />
                                          <span>{hasBiometric ? 'Biometrics active' : 'Biometrics not set'}</span>
                                    </div>
                                    <Button
                                          variant="outline"
                                          size="sm"
                                          onClick={handleRegisterBiometric}
                                    >
                                          {hasBiometric ? 'Re-register' : 'Set Up'}
                                    </Button>
                              </div>
                        )}
                  </div>

                  {/* PIN Setup Dialog */}
                  <Dialog open={showPinSetup} onOpenChange={setShowPinSetup}>
                        <DialogContent className="sm:max-w-sm">
                              <DialogHeader>
                                    <DialogTitle>App Lock PIN</DialogTitle>
                              </DialogHeader>
                              <PinSetup
                                    onComplete={handlePinComplete}
                                    onCancel={() => setShowPinSetup(false)}
                              />
                        </DialogContent>
                  </Dialog>
            </>
      );
}
