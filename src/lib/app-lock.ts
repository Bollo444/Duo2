// File created: 2026-02-19T01:33:07-05:00 (EST)
// Author: Antigravity Agent – DuoConnect Workspace
// Purpose: App Lock utility – WebAuthn biometric + PIN fallback using Web Crypto API.
//          All secrets are stored locally (localStorage). Nothing is sent to the server.

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const STORAGE_KEY_ENABLED = 'duo_lock_enabled';
const STORAGE_KEY_PIN_HASH = 'duo_lock_pin';
const STORAGE_KEY_PIN_SALT = 'duo_lock_salt';
const STORAGE_KEY_WEBAUTHN_CRED = 'duo_lock_wacred_id';
/** Minutes of inactivity before auto-lock. */
export const AUTO_LOCK_AFTER_MINUTES = 5;

// ---------------------------------------------------------------------------
// Lock state helpers (pure localStorage — no server round-trips)
// ---------------------------------------------------------------------------

export function isAppLockEnabled(): boolean {
      return localStorage.getItem(STORAGE_KEY_ENABLED) === 'true';
}

export function enableAppLock() {
      localStorage.setItem(STORAGE_KEY_ENABLED, 'true');
}

export function disableAppLock() {
      localStorage.setItem(STORAGE_KEY_ENABLED, 'false');
      localStorage.removeItem(STORAGE_KEY_PIN_HASH);
      localStorage.removeItem(STORAGE_KEY_PIN_SALT);
      localStorage.removeItem(STORAGE_KEY_WEBAUTHN_CRED);
}

// ---------------------------------------------------------------------------
// PIN management
// ---------------------------------------------------------------------------

/** Generate a cryptographically random salt (base64-encoded). */
function generateSalt(): string {
      const bytes = crypto.getRandomValues(new Uint8Array(16));
      return btoa(String.fromCharCode(...bytes));
}

/** Derive a SHA-256 hash of the PIN + salt. */
async function hashPin(pin: string, salt: string): Promise<string> {
      const encoder = new TextEncoder();
      const data = encoder.encode(pin + salt);
      const hashBuffer = await crypto.subtle.digest('SHA-256', data);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Save a new PIN. Returns `true` on success.
 * PIN is hashed (SHA-256 + random salt) before storage.
 */
export async function setPin(pin: string): Promise<boolean> {
      if (pin.length < 4 || pin.length > 8 || !/^\d+$/.test(pin)) {
            throw new Error('PIN must be 4–8 digits');
      }
      const salt = generateSalt();
      const hash = await hashPin(pin, salt);
      localStorage.setItem(STORAGE_KEY_PIN_HASH, hash);
      localStorage.setItem(STORAGE_KEY_PIN_SALT, salt);
      return true;
}

export function hasPin(): boolean {
      return !!localStorage.getItem(STORAGE_KEY_PIN_HASH);
}

/** Returns `true` if the provided PIN matches the stored hash. */
export async function verifyPin(pin: string): Promise<boolean> {
      const storedHash = localStorage.getItem(STORAGE_KEY_PIN_HASH);
      const salt = localStorage.getItem(STORAGE_KEY_PIN_SALT);
      if (!storedHash || !salt) return false;
      const hash = await hashPin(pin, salt);
      return hash === storedHash;
}

// ---------------------------------------------------------------------------
// WebAuthn biometrics
// ---------------------------------------------------------------------------

/** Returns `true` if the browser supports WebAuthn. */
export function isBiometricsSupported(): boolean {
      return (
            typeof window !== 'undefined' &&
            'credentials' in navigator &&
            typeof PublicKeyCredential !== 'undefined'
      );
}

/**
 * Register a WebAuthn credential (biometrics) for app lock.
 * Must be called on user gesture (e.g., button click) in an HTTPS context.
 */
export async function registerBiometric(displayName: string): Promise<boolean> {
      if (!isBiometricsSupported()) return false;

      try {
            const challenge = crypto.getRandomValues(new Uint8Array(32));
            const userId = crypto.getRandomValues(new Uint8Array(16));

            const credential = await navigator.credentials.create({
                  publicKey: {
                        challenge,
                        rp: { name: 'DuoConnect', id: window.location.hostname },
                        user: {
                              id: userId,
                              name: displayName,
                              displayName,
                        },
                        pubKeyCredParams: [
                              { alg: -7, type: 'public-key' },   // ES256
                              { alg: -257, type: 'public-key' },  // RS256
                        ],
                        authenticatorSelection: {
                              authenticatorAttachment: 'platform', // Use device biometrics
                              userVerification: 'required',
                        },
                        timeout: 60000,
                  },
            }) as PublicKeyCredential | null;

            if (!credential) return false;

            // Store the credential ID so we can use it during verification
            const credId = btoa(String.fromCharCode(...new Uint8Array(credential.rawId)));
            localStorage.setItem(STORAGE_KEY_WEBAUTHN_CRED, credId);
            return true;
      } catch (err) {
            // AbortError or NotAllowedError = user cancelled
            console.warn('[AppLock] Biometric registration failed or was cancelled:', err);
            return false;
      }
}

export function hasBiometricRegistered(): boolean {
      return !!localStorage.getItem(STORAGE_KEY_WEBAUTHN_CRED);
}

/**
 * Verify using stored WebAuthn credential.
 * Prompts Face ID / Touch ID / Windows Hello depending on platform.
 */
export async function verifyBiometric(): Promise<boolean> {
      if (!isBiometricsSupported()) return false;

      const credIdStr = localStorage.getItem(STORAGE_KEY_WEBAUTHN_CRED);
      if (!credIdStr) return false;

      try {
            // Decode the stored credential ID back to ArrayBuffer
            const credIdBytes = Uint8Array.from(atob(credIdStr), (c) => c.charCodeAt(0));

            const challenge = crypto.getRandomValues(new Uint8Array(32));

            const assertion = await navigator.credentials.get({
                  publicKey: {
                        challenge,
                        allowCredentials: [{ id: credIdBytes, type: 'public-key' }],
                        userVerification: 'required',
                        timeout: 60000,
                        rpId: window.location.hostname,
                  },
            });

            return !!assertion;
      } catch (err) {
            console.warn('[AppLock] Biometric verification failed or was cancelled:', err);
            return false;
      }
}
