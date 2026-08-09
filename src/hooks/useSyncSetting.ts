import { useState, useEffect } from 'react';

const SYNC_STORAGE_KEY = 'duoconnect_realtime_sync_enabled';

export function getSyncEnabled(): boolean {
  const val = localStorage.getItem(SYNC_STORAGE_KEY);
  return val === null ? true : val === 'true'; // Default enabled
}

export function setSyncEnabledState(enabled: boolean) {
  localStorage.setItem(SYNC_STORAGE_KEY, enabled ? 'true' : 'false');
  window.dispatchEvent(new CustomEvent('duoconnect_sync_changed', { detail: enabled }));
}

export function useSyncSetting() {
  const [syncEnabled, setSyncEnabled] = useState<boolean>(getSyncEnabled);

  useEffect(() => {
    const handleSyncChange = (e: Event) => {
      const customEvt = e as CustomEvent<boolean>;
      if (customEvt.detail !== undefined) {
        setSyncEnabled(customEvt.detail);
      } else {
        setSyncEnabled(getSyncEnabled());
      }
    };

    window.addEventListener('duoconnect_sync_changed', handleSyncChange);

    const handleStorage = (e: StorageEvent) => {
      if (e.key === SYNC_STORAGE_KEY) {
        setSyncEnabled(e.newValue !== 'false');
      }
    };
    window.addEventListener('storage', handleStorage);

    return () => {
      window.removeEventListener('duoconnect_sync_changed', handleSyncChange);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const toggleSync = () => {
    const next = !syncEnabled;
    setSyncEnabledState(next);
    setSyncEnabled(next);
    return next;
  };

  return {
    syncEnabled,
    toggleSync,
    setSyncEnabled: (val: boolean) => {
      setSyncEnabledState(val);
      setSyncEnabled(val);
    },
  };
}
