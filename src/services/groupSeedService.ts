import { decryptGroupPayload, deriveGroupChannelSecrets, normalizeInviteCode } from '../sync/groupCrypto';
import type { MatchRecord, PlayerProfile } from '../types/wingscoreTypes';

export interface DecryptedGroupSeed {
  schemaVersion: number;
  profiles: PlayerProfile[];
  matches: MatchRecord[];
}

/**
 * Attempts to decrypt the bundled encrypted initial group seed (`public/group-seed.enc`)
 * using the AES-256-GCM key derived from the user-entered invite code.
 * - Valid group invite code: returns all initial unclaimed profiles and historical matches.
 * - Any other code: AES-GCM authentication fails cleanly and returns null (starts empty group).
 */
export async function decryptGroupSeedFromCiphertext(
  inviteCode: string,
  ciphertextB64: string
): Promise<DecryptedGroupSeed | null> {
  if (normalizeInviteCode(inviteCode).length < 4 || !ciphertextB64.trim()) {
    return null;
  }
  try {
    const secrets = await deriveGroupChannelSecrets(inviteCode, 'seed');
    const parsed = await decryptGroupPayload<DecryptedGroupSeed>(
      secrets.aesKey,
      ciphertextB64.trim()
    );
    if (!parsed || !Array.isArray(parsed.profiles) || !Array.isArray(parsed.matches)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function loadEncryptedGroupSeed(
  inviteCode: string
): Promise<DecryptedGroupSeed | null> {
  if (normalizeInviteCode(inviteCode).length < 4) return null;
  if (typeof fetch !== 'function') return null;
  if (
    typeof import.meta !== 'undefined' &&
    (import.meta as unknown as { env?: { MODE?: string } }).env?.MODE === 'test'
  ) {
    return null;
  }
  try {
    const res = await fetch('/group-seed.json', { cache: 'no-store' });
    if (!res.ok) return null;
    const raw = await res.text();
    let ciphertext = raw.trim();
    if (ciphertext.startsWith('{')) {
      const parsed = JSON.parse(ciphertext) as { data?: string };
      ciphertext = typeof parsed.data === 'string' ? parsed.data : '';
    }
    return decryptGroupSeedFromCiphertext(inviteCode, ciphertext);
  } catch {
    return null;
  }
}
