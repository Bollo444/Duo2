// File created: 2026-02-19T01:33:07-05:00 (EST)
// Purpose: App Lock utility – WebAuthn biometric + PIN fallback.
//
// This is a device-local screen lock, not an account-security boundary: the
// server session remains the authority, and a determined attacker with the
// unlocked device and developer tools can bypass the overlay. The PIN is
// therefore stored as a slow, salted KDF output and unlocks are throttled so a
// casual attacker cannot brute-force a 4-8 digit PIN from localStorage.

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const STORAGE_KEY_ENABLED = 'duo_lock_enabled';
const STORAGE_KEY_PIN_HASH = 'duo_lock_pin';
const STORAGE_KEY_PIN_SALT = 'duo_lock_salt';
const STORAGE_KEY_WEBAUTHN_CRED = 'duo_lock_wacred_id';
const STORAGE_KEY_ATTEMPTS = 'duo_lock_attempts';

const PIN_ITERATIONS = 210_000;
const MAX_ATTEMPTS_BEFORE_DELAY = 5;
const BASE_DELAY_MS = 30_000;
const MAX_DELAY_MS = 15 * 60_000;

/** Minutes of inactivity before auto-lock. */
export const AUTO_LOCK_AFTER_MINUTES = 5;

interface AttemptState {
  failures: number;
  lockUntil: number;
}

function readAttempts(): AttemptState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_ATTEMPTS);
    if (!raw) return { failures: 0, lockUntil: 0 };
    const parsed = JSON.parse(raw) as AttemptState;
    return {
      failures: Number(parsed.failures) || 0,
      lockUntil: Number(parsed.lockUntil) || 0,
    };
  } catch {
    return { failures: 0, lockUntil: 0 };
  }
}

function writeAttempts(state: AttemptState): void {
  localStorage.setItem(STORAGE_KEY_ATTEMPTS, JSON.stringify(state));
}

/** Milliseconds until the next PIN attempt is allowed (0 when unlocked). */
export function pinLockoutRemainingMs(): number {
  return Math.max(0, readAttempts().lockUntil - Date.now());
}

// ---------------------------------------------------------------------------
// Lock state helpers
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
  localStorage.removeItem(STORAGE_KEY_ATTEMPTS);
}

// ---------------------------------------------------------------------------
// PIN management
// ---------------------------------------------------------------------------

function encodeBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

function decodeBase64(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function derivePin(pin: string, salt: Uint8Array, iterations = PIN_ITERATIONS): Promise<string> {
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey('raw', enc.encode(pin), { name: 'PBKDF2' }, false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: salt as unknown as BufferSource, iterations, hash: 'SHA-256' },
    baseKey,
    256,
  );
  return Array.from(new Uint8Array(bits))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/**
 * Save a new PIN. Returns `true` on success.
 * Stored as PBKDF2-SHA-256 with a random 16-byte salt and 210k iterations.
 */
export async function setPin(pin: string): Promise<boolean> {
  if (pin.length < 4 || pin.length > 8 || !/^\d+$/.test(pin)) {
    throw new Error('PIN must be 4–8 digits');
  }
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await derivePin(pin, salt);
  localStorage.setItem(STORAGE_KEY_PIN_HASH, `pbkdf2$${PIN_ITERATIONS}$${hash}`);
  localStorage.setItem(STORAGE_KEY_PIN_SALT, encodeBase64(salt));
  localStorage.removeItem(STORAGE_KEY_ATTEMPTS);
  return true;
}

export function hasPin(): boolean {
  return !!localStorage.getItem(STORAGE_KEY_PIN_HASH);
}

/** Returns `true` if the provided PIN matches the stored hash. */
export async function verifyPin(pin: string): Promise<boolean> {
  const storedHash = localStorage.getItem(STORAGE_KEY_PIN_HASH);
  const saltB64 = localStorage.getItem(STORAGE_KEY_PIN_SALT);
  if (!storedHash || !saltB64) return false;

  const attempts = readAttempts();
  if (attempts.lockUntil > Date.now()) return false;

  let ok = false;
  try {
    const salt = decodeBase64(saltB64);
    if (storedHash.startsWith('pbkdf2$')) {
      const [, iterationsRaw, expected] = storedHash.split('$');
      const actual = await derivePin(pin, salt, Number(iterationsRaw) || PIN_ITERATIONS);
      ok = constantTimeEqual(actual, expected || '');
    } else {
      // Legacy unsalted single-round SHA-256: verify, then transparently upgrade.
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(pin + saltB64));
      const legacy = Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
      ok = constantTimeEqual(legacy, storedHash);
      if (ok) await setPin(pin);
    }
  } catch (err) {
    console.warn('[AppLock] PIN verification failed:', err);
    ok = false;
  }

  if (ok) {
    localStorage.removeItem(STORAGE_KEY_ATTEMPTS);
    return true;
  }

  const failures = attempts.failures + 1;
  const over = Math.max(0, failures - MAX_ATTEMPTS_BEFORE_DELAY);
  const delay = over > 0 ? Math.min(BASE_DELAY_MS * 2 ** (over - 1), MAX_DELAY_MS) : 0;
  writeAttempts({ failures, lockUntil: Date.now() + delay });
  return false;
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

    const credential = (await navigator.credentials.create({
      publicKey: {
        challenge,
        rp: { name: 'DuoConnect', id: window.location.hostname },
        user: {
          id: userId,
          name: displayName,
          displayName,
        },
        pubKeyCredParams: [
          { alg: -7, type: 'public-key' }, // ES256
          { alg: -257, type: 'public-key' }, // RS256
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
        },
        timeout: 60000,
      },
    })) as PublicKeyCredential | null;

    if (!credential) return false;

    const credId = encodeBase64(new Uint8Array(credential.rawId));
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
    const credIdBytes = decodeBase64(credIdStr);
    const challenge = crypto.getRandomValues(new Uint8Array(32));

    const assertion = await navigator.credentials.get({
      publicKey: {
        challenge,
        allowCredentials: [{ id: credIdBytes as unknown as BufferSource, type: 'public-key' }],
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
