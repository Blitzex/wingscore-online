import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  deriveGroupChannelSecrets,
  encryptGroupPayload,
  normalizeInviteCode,
} from '../src/sync/groupCrypto';
import { decryptGroupSeedFromCiphertext } from '../src/services/groupSeedService';
import { mergeIncomingProfile } from '../src/services/backend/RelayBackendProvider';
import { claimUnclaimedProfile, createUnclaimedProfile } from '../src/engine/profileMergeEngine';

const SEED_PATH = path.resolve(__dirname, '../dist-apk/group-seed.json');

describe('groupSeedService & groupCrypto — private encrypted initial group seed', () => {
  it('refuses to decrypt the bundled group-seed.json with a wrong invite code', async () => {
    if (!fs.existsSync(SEED_PATH)) return;
    const raw = JSON.parse(fs.readFileSync(SEED_PATH, 'utf8')) as { data: string };
    const wrong = await decryptGroupSeedFromCiphertext('WRONG-CODE-123', raw.data);
    expect(wrong).toBeNull();
  });

  it('normalizes invite codes case-insensitively and preserves claimed relay state over seed unclaimed state', async () => {
    const codeLower = 'demo-code';
    const codeUpper = 'DEMO-CODE';
    expect(normalizeInviteCode(codeLower)).toBe('DEMO-CODE');

    const seedProfile = createUnclaimedProfile('Seed Player', 'PLAYER_IMAGE_3', 1, 'seed-p-1');
    const secrets = await deriveGroupChannelSecrets(codeUpper, 'seed');
    const cipher = await encryptGroupPayload(secrets.aesKey, {
      schemaVersion: 1,
      profiles: [seedProfile],
      matches: [],
    });

    // Any case of the same invite code decrypts cleanly
    const decrypted = await decryptGroupSeedFromCiphertext(codeLower, cipher);
    expect(decrypted).not.toBeNull();
    expect(decrypted?.profiles).toHaveLength(1);
    expect(decrypted?.profiles[0].id).toBe('seed-p-1');

    // A claimed profile from relay (updatedAt > 1) ALWAYS wins over the seed's unclaimed record (updatedAt = 1)
    const claimedRes = claimUnclaimedProfile(
      { [seedProfile.id]: seedProfile },
      seedProfile.id,
      { displayName: 'Real Account', avatarId: 'PLAYER_IMAGE_9', ownerPublicKey: 'pk-abc' },
      5000
    );
    expect(claimedRes.ok).toBe(true);
    if (!claimedRes.ok) return;

    const merged = mergeIncomingProfile(claimedRes.claimed, decrypted!.profiles[0]);
    expect(merged.status).toBe('claimed');
    expect(merged.displayName).toBe('Real Account');
  });
});
