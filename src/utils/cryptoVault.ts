const VAULT_VERIFIER_TEXT = 'gambit-vault-v1';
export const DEFAULT_PBKDF2_ITERATIONS = 250_000;
const MIN_ITERATIONS = 100_000;
const MAX_ITERATIONS = 1_000_000;

export interface VaultMetadata {
  salt: string; // base64 16 bytes
  verifierCipher: string; // base64 AES-256-GCM ciphertext
  verifierIv: string; // base64 12 bytes
  iterations: number;
}

export interface EncryptedBlob {
  cipher: string; // base64
  iv: string; // base64
}

export function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  if (typeof Buffer !== 'undefined') {
    const buf = Buffer.from(b64, 'base64');
    const out = new Uint8Array(new ArrayBuffer(buf.length));
    out.set(buf);
    return out;
  }
  const binary = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function getSubtle(): SubtleCrypto {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Secure Web Crypto API is unavailable in this browser.');
  }
  return subtle;
}

export function evaluatePassphraseStrength(passphrase: string): {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  valid: boolean;
} {
  const len = passphrase.length;
  if (len === 0) return { score: 0, label: 'Enter passphrase', valid: false };
  if (len < 8) return { score: 1, label: 'Too short (min 8 chars)', valid: false };

  let classes = 0;
  if (/[a-z]/.test(passphrase)) classes++;
  if (/[A-Z]/.test(passphrase)) classes++;
  if (/[0-9]/.test(passphrase)) classes++;
  if (/[^a-zA-Z0-9]/.test(passphrase)) classes++;

  if (len >= 14 && classes >= 3) return { score: 4, label: 'Strong', valid: true };
  if (len >= 10 && classes >= 2) return { score: 3, label: 'Good', valid: true };
  return { score: 2, label: 'Fair', valid: true };
}

export async function deriveVaultKey(
  passphrase: string,
  saltBase64: string,
  iterations: number = DEFAULT_PBKDF2_ITERATIONS
): Promise<CryptoKey> {
  if (!passphrase || passphrase.length < 8) {
    throw new Error('Vault passphrase must be at least 8 characters.');
  }
  const safeIterations = Math.min(MAX_ITERATIONS, Math.max(MIN_ITERATIONS, Math.floor(iterations)));
  const subtle = getSubtle();
  const enc = new TextEncoder();
  const keyMaterial = await subtle.importKey(
    'raw',
    enc.encode(passphrase),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );

  // Non-extractable AES-256-GCM key lives strictly in JS heap memory.
  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: base64ToBytes(saltBase64),
      iterations: safeIterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptSecret(key: CryptoKey, plaintext: string): Promise<EncryptedBlob> {
  const subtle = getSubtle();
  const iv = new Uint8Array(new ArrayBuffer(12));
  globalThis.crypto.getRandomValues(iv);
  const enc = new TextEncoder();
  const cipherBuffer = await subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    enc.encode(plaintext)
  );
  return {
    cipher: bytesToBase64(new Uint8Array(cipherBuffer)),
    iv: bytesToBase64(iv),
  };
}

export async function decryptSecret(key: CryptoKey, blob: EncryptedBlob): Promise<string> {
  const subtle = getSubtle();
  const plainBuffer = await subtle.decrypt(
    { name: 'AES-GCM', iv: base64ToBytes(blob.iv) },
    key,
    base64ToBytes(blob.cipher)
  );
  return new TextDecoder().decode(plainBuffer);
}

export async function createVault(
  passphrase: string,
  iterations: number = DEFAULT_PBKDF2_ITERATIONS
): Promise<{ metadata: VaultMetadata; key: CryptoKey }> {
  const strength = evaluatePassphraseStrength(passphrase);
  if (!strength.valid) {
    throw new Error('Choose a vault passphrase with at least 8 characters.');
  }
  const saltBytes = new Uint8Array(new ArrayBuffer(16));
  globalThis.crypto.getRandomValues(saltBytes);
  const salt = bytesToBase64(saltBytes);
  const key = await deriveVaultKey(passphrase, salt, iterations);
  const verifier = await encryptSecret(key, VAULT_VERIFIER_TEXT);
  return {
    metadata: {
      salt,
      verifierCipher: verifier.cipher,
      verifierIv: verifier.iv,
      iterations,
    },
    key,
  };
}

export async function unlockVault(
  passphrase: string,
  metadata: VaultMetadata
): Promise<CryptoKey | null> {
  try {
    const key = await deriveVaultKey(passphrase, metadata.salt, metadata.iterations);
    const decrypted = await decryptSecret(key, {
      cipher: metadata.verifierCipher,
      iv: metadata.verifierIv,
    });
    if (decrypted !== VAULT_VERIFIER_TEXT) return null;
    return key;
  } catch {
    return null;
  }
}

export function isValidVaultMetadata(raw: unknown): raw is VaultMetadata {
  if (!raw || typeof raw !== 'object') return false;
  const r = raw as Record<string, unknown>;
  return (
    typeof r.salt === 'string' && r.salt.length >= 16 && r.salt.length <= 64 &&
    typeof r.verifierCipher === 'string' && r.verifierCipher.length >= 16 && r.verifierCipher.length <= 256 &&
    typeof r.verifierIv === 'string' && r.verifierIv.length >= 12 && r.verifierIv.length <= 64 &&
    typeof r.iterations === 'number' && Number.isFinite(r.iterations) &&
    r.iterations >= MIN_ITERATIONS && r.iterations <= MAX_ITERATIONS
  );
}
