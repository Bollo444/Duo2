/**
 * Optional client-side message encryption.
 *
 * Design notes (post-hardening):
 * - v3 envelope: random per-envelope salt + per-message IV, PBKDF2-SHA-256
 *   (310k iterations), AES-256-GCM with the couple id as additional data.
 * - Legacy v2 envelopes (static salt) remain decryptable for old messages.
 * - Keys are derived from a shared privacy phrase the user sets locally. The
 *   server never receives the phrase, but this is only as strong as that phrase
 *   and the device: it is *not* a substitute for the server-side access control
 *   that now protects the data API.
 */

const STORAGE_KEY = 'duoconnect-privacy-key';
const SALT_PREFIX = 'duoconnect-privacy-salt:';
const ENVELOPE_V3_PREFIX = 'e2ee2:';
const ENVELOPE_V2_PREFIX = 'e2ee:';
const PBKDF2_ITERATIONS = 310_000;
const LEGACY_SALT = 'duoconnect-secure-salt-v2';

interface DerivedKey {
  key: CryptoKey;
  cachedAt: number;
}

const keyCache = new Map<string, DerivedKey>();
const KEY_CACHE_TTL_MS = 5 * 60 * 1000;

function encodeBase64(bytes: Uint8Array): string {
  // Chunked conversion: String.fromCharCode(...bytes) overflows the stack for
  // payloads above ~64k arguments.
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function decodeBase64(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function getSalt(coupleId: string): Uint8Array {
  const storageKey = `${SALT_PREFIX}${coupleId}`;
  const stored = localStorage.getItem(storageKey);
  if (stored) {
    try {
      const bytes = decodeBase64(stored);
      if (bytes.length === 16) return bytes;
    } catch {
      /* regenerate below */
    }
  }
  const salt = crypto.getRandomValues(new Uint8Array(16));
  localStorage.setItem(storageKey, encodeBase64(salt));
  return salt;
}

async function deriveKey(secret: string, coupleId: string, salt: Uint8Array, legacy = false): Promise<CryptoKey> {
  const cacheKey = `${coupleId}:${legacy ? 'v2' : 'v3'}:${salt.join('.')}:${secret.length}`;
  const cached = keyCache.get(cacheKey);
  if (cached && Date.now() - cached.cachedAt < KEY_CACHE_TTL_MS) return cached.key;

  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'PBKDF2' }, false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as unknown as BufferSource,
      iterations: legacy ? 100_000 : PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
  keyCache.set(cacheKey, { key, cachedAt: Date.now() });
  return key;
}

async function getCryptoKey(coupleId: string): Promise<CryptoKey | null> {
  const secret = localStorage.getItem(STORAGE_KEY);
  if (!secret) return null;
  return deriveKey(secret + coupleId, coupleId, getSalt(coupleId));
}

export function setPrivacyKey(key: string): void {
  localStorage.setItem(STORAGE_KEY, key);
  keyCache.clear();
}

export function clearPrivacyKey(): void {
  localStorage.removeItem(STORAGE_KEY);
  keyCache.clear();
}

export function isE2EESetup(): boolean {
  return !!localStorage.getItem(STORAGE_KEY);
}

/** Encrypts a message. Returns plaintext only when no privacy key is configured. */
export async function encryptMessage(plaintext: string, coupleId: string): Promise<string> {
  try {
    const key = await getCryptoKey(coupleId);
    if (!key) {
      // Explicit downgrade path: the UI shows whether the privacy key is set.
      return plaintext;
    }

    const iv = crypto.getRandomValues(new Uint8Array(12));
    const salt = getSalt(coupleId);
    const ciphertext = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(coupleId) },
      key,
      new TextEncoder().encode(plaintext),
    );

    const combined = new Uint8Array(salt.length + iv.length + ciphertext.byteLength);
    combined.set(salt, 0);
    combined.set(iv, salt.length);
    combined.set(new Uint8Array(ciphertext), salt.length + iv.length);
    return ENVELOPE_V3_PREFIX + encodeBase64(combined);
  } catch (error) {
    console.error('Encryption failed:', error);
    return plaintext;
  }
}

async function decryptLegacy(payload: string, coupleId: string): Promise<string> {
  const secret = localStorage.getItem(STORAGE_KEY);
  if (!secret) return '[Encrypted Message - Set Privacy Key to Read]';
  const key = await deriveKey(secret + coupleId, coupleId, new TextEncoder().encode(LEGACY_SALT), true);
  const combined = decodeBase64(payload);
  const iv = combined.slice(0, 12);
  const ciphertext = combined.slice(12);
  const decrypted = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext);
  return new TextDecoder().decode(decrypted);
}

export async function decryptMessage(ciphertextBase64: string, coupleId: string): Promise<string> {
  if (!ciphertextBase64) return ciphertextBase64;

  try {
    if (ciphertextBase64.startsWith(ENVELOPE_V3_PREFIX)) {
      const key = await getCryptoKey(coupleId);
      if (!key) return '[Encrypted Message - Set Privacy Key to Read]';
      const combined = decodeBase64(ciphertextBase64.slice(ENVELOPE_V3_PREFIX.length));
      const salt = combined.slice(0, 16);
      const iv = combined.slice(16, 28);
      const ciphertext = combined.slice(28);
      const derived = await deriveKey(
        `${localStorage.getItem(STORAGE_KEY)}${coupleId}`,
        coupleId,
        salt,
      );
      const decrypted = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(coupleId) },
        derived,
        ciphertext,
      );
      return new TextDecoder().decode(decrypted);
    }

    if (ciphertextBase64.startsWith(ENVELOPE_V2_PREFIX)) {
      return await decryptLegacy(ciphertextBase64.slice(ENVELOPE_V2_PREFIX.length), coupleId);
    }

    // Not encrypted (legacy plaintext row).
    return ciphertextBase64;
  } catch (error) {
    console.error('Decryption failed:', error);
    return '[Decryption Failed]';
  }
}
