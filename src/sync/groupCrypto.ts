import { getPublicKey } from 'nostr-tools';

export interface GroupChannelSecrets {
  channelTag: string;
  aesKey: CryptoKey;
  signingPrivKey: Uint8Array;
}

const GROUP_NAMESPACE = 'wingscore-online-v1';

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

async function sha256(input: string): Promise<Uint8Array> {
  const data = new TextEncoder().encode(input);
  const hash = await crypto.subtle.digest('SHA-256', data);
  return new Uint8Array(hash);
}

export function normalizeInviteCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '');
}

/**
 * Generates a cryptographic keypair for a real user account (1-to-1 exclusive profile claim).
 */
export function generateAccountOwnershipKeys(): {
  ownerPublicKey: string;
  recoveryKey: string;
} {
  const bytes = new Uint8Array(32);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 32; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return {
    ownerPublicKey: getPublicKey(bytes),
    recoveryKey: bytesToHex(bytes),
  };
}

export function derivePublicKeyFromRecoveryKey(recoveryKeyHex: string): string | null {
  const clean = recoveryKeyHex.trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(clean)) return null;
  try {
    const bytes = new Uint8Array(32);
    for (let i = 0; i < 32; i++) {
      bytes[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
    }
    return getPublicKey(bytes);
  } catch {
    return null;
  }
}

/**
 * Derives end-to-end encryption AES-256-GCM key and channel tag from the private group invite code.
 * Only members with the exact group invite code can locate or decrypt any group records on relays.
 */
export async function deriveGroupChannelSecrets(
  inviteCode: string,
  memberId: string
): Promise<GroupChannelSecrets> {
  const normCode = normalizeInviteCode(inviteCode);
  const normMember = memberId.trim().toLowerCase() || 'member';

  const channelHash = await sha256(`${GROUP_NAMESPACE}:channel:${normCode}`);
  const aesMaterial = await sha256(`${GROUP_NAMESPACE}:aes:${normCode}`);
  const signMaterial = await sha256(`${GROUP_NAMESPACE}:sign:${normCode}:${normMember}`);

  const aesKey = await crypto.subtle.importKey(
    'raw',
    aesMaterial.buffer as ArrayBuffer,
    { name: 'AES-GCM' },
    false,
    ['encrypt', 'decrypt']
  );

  return {
    channelTag: `wso-${bytesToHex(channelHash).slice(0, 24)}`,
    aesKey,
    signingPrivKey: signMaterial,
  };
}

export async function encryptGroupPayload(aesKey: CryptoKey, payload: unknown): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(JSON.stringify(payload));
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aesKey, encoded);
  const combined = new Uint8Array(iv.length + cipher.byteLength);
  combined.set(iv, 0);
  combined.set(new Uint8Array(cipher), iv.length);
  return bytesToBase64(combined);
}

export async function decryptGroupPayload<T>(aesKey: CryptoKey, encodedB64: string): Promise<T | null> {
  try {
    const combined = base64ToBytes(encodedB64);
    if (combined.length < 13) return null;
    const iv = combined.slice(0, 12);
    const cipher = combined.slice(12);
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, aesKey, cipher);
    return JSON.parse(new TextDecoder().decode(plain)) as T;
  } catch {
    return null;
  }
}
