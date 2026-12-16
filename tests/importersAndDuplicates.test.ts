import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseWingScoreSqliteBackup } from '../src/engine/wingscoreDbImporterEngine';
import {
  parseWingScoreOnlineJsonBackup,
  serializeJsonBackup,
} from '../src/engine/jsonBackupEngine';
import {
  adminMergeProfiles,
  adminUnclaimProfile,
  claimUnclaimedProfile,
  createUnclaimedProfile,
  deleteProfilePreservingMatchResults,
  resolveImportedBundleWithMapping,
  type ImportPlayerMappingChoice,
} from '../src/engine/profileMergeEngine';
import { analyzeImportedMatchDuplicates } from '../src/engine/duplicateMatchEngine';
import { calculatePlayerTotal } from '../src/engine/scoringEngine';
import type { MatchRecord, PlayerProfile } from '../src/types/wingscoreTypes';

const REAL_DB_PATH = path.resolve(
  __dirname,
  '../referencia/backup_wingscore_2026-12-14T11_47_06.db'
);
const SQL_WASM_PATH = path.resolve(__dirname, '../node_modules/sql.js/dist/sql-wasm.wasm');

describe('wingscoreDbImporterEngine — real SQLite backup audit', () => {
  it('imports all 10 players, 68 matches, 160 results with 0 sum discrepancies and preserves negative hummingbirds & ties', async () => {
    if (!fs.existsSync(REAL_DB_PATH)) {
      return;
    }
    const dbBytes = new Uint8Array(fs.readFileSync(REAL_DB_PATH));
    const wasmBinary = new Uint8Array(fs.readFileSync(SQL_WASM_PATH));

    const parsed = await parseWingScoreSqliteBackup(dbBytes, 'backup_wingscore.db', { wasmBinary });
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const { bundle } = parsed;
    expect(bundle.dbVersion).toBe(19);
    expect(bundle.players).toHaveLength(10);
    expect(bundle.matches).toHaveLength(68);

    const totalParticipantRows = bundle.matches.reduce((acc, m) => acc + m.participants.length, 0);
    expect(totalParticipantRows).toBe(160);

    // Every single participant row matches exact formula
    for (const m of bundle.matches) {
      for (const p of m.participants) {
        expect(p.total).toBe(calculatePlayerTotal(p, m.expansions));
      }
    }

    // Verify negative hummingbird scores exist and were preserved accurately
    const negativeHummingbirds = bundle.matches
      .flatMap((m) => m.participants)
      .filter((p) => p.hummingbirds !== null && p.hummingbirds < 0);
    expect(negativeHummingbirds.length).toBeGreaterThanOrEqual(2);
    expect(negativeHummingbirds.some((p) => p.hummingbirds === -2)).toBe(true);
    expect(negativeHummingbirds.some((p) => p.hummingbirds === -3)).toBe(true);

    // Verify Duet mode matches detected
    const duetMatches = bundle.matches.filter((m) => m.expansions.duetMode);
    expect(duetMatches.length).toBeGreaterThan(0);

    // Verify partial matches (deleted WingScore players) preserve original numberOfPlayers
    const partialMatches = bundle.matches.filter((m) => m.participants.length < m.numberOfPlayers);
    expect(partialMatches).toHaveLength(13);

    // Verify standard competition tie placement (2, 2, 4) preserved in match #21
    const match21 = bundle.matches.find((m) => m.sourceMatchId === '21');
    expect(match21).toBeDefined();
    expect(match21?.participants.map((p) => p.placement).sort((a, b) => a - b)).toEqual([2, 2, 4]);
  });

  it('rejects non-SQLite files gracefully', async () => {
    const res = await parseWingScoreSqliteBackup(
      new TextEncoder().encode('not a sqlite file at all'.repeat(10)),
      'fake.db'
    );
    expect(res.ok).toBe(false);
  });
});

describe('profileMergeEngine, jsonBackupEngine & duplicateMatchEngine', () => {
  it('enforces exclusive 1-to-1 profile claim, replaces display identity, and allows lossless admin unclaim', () => {
    const p1 = createUnclaimedProfile('Player Alpha', 'PLAYER_IMAGE_1', 1000, 'prof-1');
    let profiles: Record<string, PlayerProfile> = { [p1.id]: p1 };

    const claimedRes = claimUnclaimedProfile(
      profiles,
      'prof-1',
      { displayName: 'Account One', avatarId: 'PLAYER_IMAGE_9', ownerPublicKey: 'pk-111' },
      2000
    );
    expect(claimedRes.ok).toBe(true);
    if (!claimedRes.ok) return;
    profiles = claimedRes.profiles;

    expect(profiles['prof-1'].status).toBe('claimed');
    expect(profiles['prof-1'].displayName).toBe('Account One');
    expect(profiles['prof-1'].avatarId).toBe('PLAYER_IMAGE_9');

    // Second account cannot claim an already claimed profile
    const hijacked = claimUnclaimedProfile(
      profiles,
      'prof-1',
      { displayName: 'Account Two', avatarId: 'PLAYER_IMAGE_2', ownerPublicKey: 'pk-222' },
      3000
    );
    expect(hijacked.ok).toBe(false);

    // Admin safety net unclaims without losing profile ID or matches
    const unclaimed = adminUnclaimProfile(profiles, 'prof-1', undefined, 4000);
    expect(unclaimed.ok).toBe(true);
    if (!unclaimed.ok) return;
    expect(unclaimed.restored.status).toBe('unclaimed');
    expect(unclaimed.restored.displayName).toBe('Player Alpha');
    expect(unclaimed.restored.ownerPublicKey).toBeUndefined();
  });

  it('requires explicit 1-to-1 player mapping, detects exact duplicates vs differences up to 7 players, and round-trips JSON backup', () => {
    const existingProfiles: Record<string, PlayerProfile> = {
      'g-1': createUnclaimedProfile('User One', 'PLAYER_IMAGE_1', 1000, 'g-1'),
      'g-2': createUnclaimedProfile('User Two', 'PLAYER_IMAGE_2', 1000, 'g-2'),
    };

    const existingMatch: MatchRecord = {
      id: 'm-1',
      numberOfPlayers: 2,
      startedAt: '2026-06-01T18:00:00',
      durationMinutes: 60,
      expansions: {
        oceania: true,
        americas: true,
        duetMode: true,
        flockMode: false,
        endOfRoundType: 'DUET_MODE_ASIA_EXTENSION',
      },
      participants: [
        {
          playerId: 'g-1',
          feathers: 40,
          bonusCards: 10,
          roundGoals: 12,
          eggs: 8,
          foodOnCards: 3,
          tuckedCards: 5,
          nectar: 7,
          hummingbirds: 10,
          duetTokens: 6,
          tieBreaker: 2,
          total: 101,
          placement: 1,
        },
        {
          playerId: 'g-2',
          feathers: 35,
          bonusCards: 6,
          roundGoals: 10,
          eggs: 6,
          foodOnCards: 2,
          tuckedCards: 4,
          nectar: 5,
          hummingbirds: -2,
          duetTokens: 4,
          tieBreaker: 1,
          total: 70,
          placement: 2,
        },
      ],
      hostProfileId: 'g-1',
      tieBreakerUsed: false,
      source: 'live',
      revision: 1,
      createdAt: 1000,
      updatedAt: 1000,
    };

    // Round-trip JSON backup
    const rawJson = serializeJsonBackup(Object.values(existingProfiles), [existingMatch]);
    const parsedJson = parseWingScoreOnlineJsonBackup(rawJson, 'backup.json');
    expect(parsedJson.ok).toBe(true);
    if (!parsedJson.ok) return;

    // Missing mapping must fail (mandatory 1-to-1 rule)
    const incomplete = resolveImportedBundleWithMapping(
      parsedJson.bundle,
      existingProfiles,
      { 'g-1': { action: 'merge', targetProfileId: 'g-1' } },
      'g-1'
    );
    expect(incomplete.ok).toBe(false);

    // Complete mapping
    const mapping: Record<string, ImportPlayerMappingChoice> = {
      'g-1': { action: 'merge', targetProfileId: 'g-1' },
      'g-2': { action: 'merge', targetProfileId: 'g-2' },
    };
    const resolved = resolveImportedBundleWithMapping(parsedJson.bundle, existingProfiles, mapping, 'g-1');
    expect(resolved.ok).toBe(true);
    if (!resolved.ok) return;

    // Duplicate detection: exact match flagged
    const dupCheck = analyzeImportedMatchDuplicates(
      resolved.result.resolvedMatches,
      [existingMatch],
      (id) => existingProfiles[id]?.displayName ?? id
    );
    expect(dupCheck[0].kind).toBe('exact_duplicate');
    expect(dupCheck[0].differences).toHaveLength(0);

    // Slightly different score on same timestamp flagged as similar_with_differences
    const modifiedImport: MatchRecord = {
      ...resolved.result.resolvedMatches[0],
      participants: resolved.result.resolvedMatches[0].participants.map((p) =>
        p.playerId === 'g-1' ? { ...p, eggs: p.eggs + 1, total: p.total + 1 } : p
      ),
    };
    const diffCheck = analyzeImportedMatchDuplicates(
      [modifiedImport],
      [existingMatch],
      (id) => existingProfiles[id]?.displayName ?? id
    );
    expect(diffCheck[0].kind).toBe('similar_with_differences');
    expect(diffCheck[0].differences.length).toBeGreaterThanOrEqual(2);

    // Admin merge prevents merging two players who played in the same match
    const badMerge = adminMergeProfiles(existingProfiles, { [existingMatch.id]: existingMatch }, 'g-2', 'g-1');
    expect(badMerge.ok).toBe(false);

    // Duplicate detection ignores different start hour/date/duration when 100% of category scores match
    const shiftedHourImport: MatchRecord = {
      ...resolved.result.resolvedMatches[0],
      startedAt: '2026-09-02T01:15:00',
      durationMinutes: 120,
    };
    const shiftedDup = analyzeImportedMatchDuplicates(
      [shiftedHourImport],
      [existingMatch],
      (id) => existingProfiles[id]?.displayName ?? id
    );
    expect(shiftedDup[0].kind).toBe('exact_duplicate');

    // Omitting a player on import skips creating them while preserving other players' match scores
    const omitResolved = resolveImportedBundleWithMapping(
      parsedJson.bundle,
      existingProfiles,
      {
        'g-1': { action: 'merge', targetProfileId: 'g-1' },
        'g-2': { action: 'omit' },
      },
      'g-1'
    );
    expect(omitResolved.ok).toBe(true);
    if (omitResolved.ok) {
      expect(omitResolved.result.omittedCount).toBe(1);
      expect(omitResolved.result.resolvedMatches[0].participants).toHaveLength(1);
      expect(omitResolved.result.resolvedMatches[0].participants[0].playerId).toBe('g-1');
      expect(omitResolved.result.resolvedMatches[0].numberOfPlayers).toBe(2);
    }

    // Claimed personal accounts can NEVER be deleted by another user, only by their own owner
    const withClaimedOwner: Record<string, PlayerProfile> = {
      ...existingProfiles,
      'g-1': {
        ...existingProfiles['g-1'],
        status: 'claimed',
        ownerPublicKey: 'pk-owner-1',
      },
    };
    const blockedClaimedDelete = deleteProfilePreservingMatchResults(
      withClaimedOwner,
      { [existingMatch.id]: existingMatch },
      'g-1',
      'g-2',
      9999
    );
    expect(blockedClaimedDelete.ok).toBe(false);

    const selfClaimedDelete = deleteProfilePreservingMatchResults(
      withClaimedOwner,
      { [existingMatch.id]: existingMatch },
      'g-1',
      'g-1',
      9999
    );
    expect(selfClaimedDelete.ok).toBe(true);

    // Deleting an unclaimed profile creates a tombstone and preserves all other players' scores & match metadata
    const delRes = deleteProfilePreservingMatchResults(
      existingProfiles,
      { [existingMatch.id]: existingMatch },
      'g-2',
      'g-1',
      9999
    );
    expect(delRes.ok).toBe(true);
    if (delRes.ok) {
      expect(delRes.deletedProfile.deleted).toBe(true);
      expect(delRes.matches[existingMatch.id].deleted).toBeUndefined();
      expect(delRes.matches[existingMatch.id].numberOfPlayers).toBe(2);
      expect(delRes.matches[existingMatch.id].participants).toHaveLength(1);
      expect(delRes.matches[existingMatch.id].participants[0].playerId).toBe('g-1');
      expect(delRes.matches[existingMatch.id].participants[0].total).toBe(existingMatch.participants[0].total);
    }
  });
});
