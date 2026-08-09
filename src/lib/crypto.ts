/**
 * Crypto Utility for End-to-End Encryption (E2EE)
 *
 * Provides secure message encryption/decryption using the Web Crypto API.
 * Uses a user-provided shared secret (stored in localStorage) to derive unique keys.
 */

const STORAGE_KEY = 'duoconnect-privacy-key';

/**
 * Derives a consistent AES key from a shared secret and couple_id.
 */
async function getCryptoKey(coupleId: string): Promise<CryptoKey | null> {
  const secret = localStorage.getItem(STORAGE_KEY);
  if (!secret) return null;

  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret + coupleId),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );

  return await crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: enc.encode('duoconnect-secure-salt-v2'),
      iterations: 100000,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

/**
 * Sets the shared privacy key for E2EE.
 */
export function setPrivacyKey(key: string) {
  localStorage.setItem(STORAGE_KEY, key);
}

/**
 * Checks if E2EE is set up.
 */
export function isE2EESetup(): boolean {
  return !!localStorage.getItem(STORAGE_KEY);
}

/**
 * Encrypts a plaintext message using AES-GCM and a unique couple key.
 */
export async function encryptMessage(plaintext: string, coupleId: string): Promise<string> {
  try {
    const key = await getCryptoKey(coupleId);
    if (!key) return plaintext; // Fallback to plaintext if no key set

    const iv = crypto.getRandomValues(new Uint8Array(12));
    const encoded = new TextEncoder().encode(plaintext);

    const ciphertext = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      key,
      encoded
    );

    // Combine IV and Ciphertext for storage (Base64 encoded)
    const combined = new Uint8Array(iv.length + ciphertext.byteLength);
    combined.set(iv);
    combined.set(new Uint8Array(ciphertext), iv.length);

    return 'e2ee:' + btoa(String.fromCharCode(...combined));
  } catch (error) {
    console.error('Encryption failed:', error);
    return plaintext;
  }
}

/**
 * Decrypts a base64 encoded ciphertext using AES-GCM and a unique couple key.
 */
export async function decryptMessage(ciphertextBase64: string, coupleId: string): Promise<string> {
  try {
    // If it doesn't have our prefix, it's not encrypted or legacy
    if (!ciphertextBase64 || !ciphertextBase64.startsWith('e2ee:')) {
      return ciphertextBase64;
    }

    const key = await getCryptoKey(coupleId);
    if (!key) return '[Encrypted Message - Set Privacy Key to Read]';

    const rawData = ciphertextBase64.substring(5);
    const combined = new Uint8Array(
      atob(rawData).split('').map(c => c.charCodeAt(0))
    );

    const iv = combined.slice(0, 12);
    const ciphertext = combined.slice(12);

    const decrypted = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv },
      key,
      ciphertext
    );

    return new TextDecoder().decode(decrypted);
  } catch (error) {
    console.error('Decryption failed:', error);
    return '[Decryption Failed]';
  }
}
