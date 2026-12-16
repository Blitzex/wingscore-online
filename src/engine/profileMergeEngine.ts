import type {
  ImportedDatasetBundle,
  MatchRecord,
  PlayerProfile,
} from '../types/wingscoreTypes';
import { DEFAULT_BIRD_AVATAR_ID } from '../data/birdAvatars';

export function normalizePlayerName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

export function generateStableId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 12)
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  return `${prefix}-${rand}`;
}

export function createUnclaimedProfile(
  displayName: string,
  avatarId = DEFAULT_BIRD_AVATAR_ID,
  now = Date.now(),
  explicitId?: string,
  createdByProfileId?: string
): PlayerProfile {
  const cleanName = displayName.trim();
  return {
    id: explicitId || generateStableId('prof'),
    displayName: cleanName,
    normalizedName: normalizePlayerName(cleanName),
    avatarId: avatarId || DEFAULT_BIRD_AVATAR_ID,
    status: 'unclaimed',
    ...(createdByProfileId ? { createdByProfileId } : {}),
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Infers which group member originally created/imported a profile:
 * 1. Explicit `createdByProfileId` stamped on creation/import.
 * 2. Fallback for legacy profiles: dominant `hostProfileId` across non-deleted imported matches containing this profile.
 */
export function inferProfileOwnerId(
  profile: PlayerProfile,
  matches: Record<string, MatchRecord>
): string | null {
  if (profile.createdByProfileId) return profile.createdByProfileId;
  const hostCounts = new Map<string, number>();
  for (const m of Object.values(matches)) {
    if (!m || m.deleted || !m.hostProfileId) continue;
    if (!m.participants.some((pt) => pt.playerId === profile.id)) continue;
    const weight = m.source === 'live' ? 1 : 3;
    hostCounts.set(m.hostProfileId, (hostCounts.get(m.hostProfileId) ?? 0) + weight);
  }
  let bestHost: string | null = null;
  let bestScore = 0;
  for (const [hostId, score] of hostCounts.entries()) {
    if (score > bestScore) {
      bestScore = score;
      bestHost = hostId;
    }
  }
  return bestHost;
}

/**
 * Computes the profile IDs belonging to a user's own personal circle purely from ownership & matches
 * hosted/imported by that user (never pulling in third-party players from another user's imports).
 */
export function computeOwnProfileCircleIds(
  localProfileId: string,
  profiles: Record<string, PlayerProfile>,
  matches: Record<string, MatchRecord>
): string[] {
  const own = new Set<string>([localProfileId]);
  for (const p of Object.values(profiles)) {
    if (!p || p.deleted) continue;
    if (p.createdByProfileId === localProfileId) {
      own.add(p.id);
    }
  }
  for (const m of Object.values(matches)) {
    if (!m || m.deleted) continue;
    if (m.hostProfileId !== localProfileId) continue;
    for (const part of m.participants) {
      if (!profiles[part.playerId]?.deleted) {
        own.add(part.playerId);
      }
    }
  }
  return Array.from(own);
}

export function createClaimedProfile(
  displayName: string,
  avatarId: string,
  ownerPublicKey: string,
  now = Date.now(),
  explicitId?: string
): PlayerProfile {
  const cleanName = displayName.trim();
  return {
    id: explicitId || generateStableId('prof'),
    displayName: cleanName,
    normalizedName: normalizePlayerName(cleanName),
    avatarId: avatarId || DEFAULT_BIRD_AVATAR_ID,
    status: 'claimed',
    ownerPublicKey,
    claimedAt: now,
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Exclusively claims an existing 'unclaimed' profile 1-to-1:
 * - Replaces the profile's visible displayName and avatarId with the real account's identity
 *   (no duplicate profiles, old name is never displayed in UI).
 * - Locks it with ownerPublicKey so nobody else can claim it.
 * - All accumulated matches linked to profile.id immediately belong to the claimed account retroactively.
 */
export function claimUnclaimedProfile(
  profiles: Record<string, PlayerProfile>,
  targetProfileId: string,
  account: { displayName: string; avatarId: string; ownerPublicKey: string },
  now = Date.now()
): { ok: true; profiles: Record<string, PlayerProfile>; claimed: PlayerProfile } | { ok: false; error: string } {
  const target = profiles[targetProfileId];
  if (!target) {
    return { ok: false, error: 'El perfil seleccionado ya no existe.' };
  }
  if (target.status === 'claimed' && target.ownerPublicKey !== account.ownerPublicKey) {
    return {
      ok: false,
      error: 'Este perfil ya está vinculado y bloqueado por otra cuenta.',
    };
  }

  // Ensure the same ownerPublicKey isn't already bound to a different profile
  const alreadyOwned = Object.values(profiles).find(
    (p) => p.status === 'claimed' && p.ownerPublicKey === account.ownerPublicKey && p.id !== targetProfileId
  );
  if (alreadyOwned) {
    return {
      ok: false,
      error: `Tu cuenta ya está vinculada al perfil «${alreadyOwned.displayName}».`,
    };
  }

  const cleanName = account.displayName.trim();
  const claimed: PlayerProfile = {
    ...target,
    displayName: cleanName,
    normalizedName: normalizePlayerName(cleanName),
    avatarId: account.avatarId || target.avatarId,
    status: 'claimed',
    ownerPublicKey: account.ownerPublicKey,
    claimedAt: now,
    preClaimDisplayName: target.preClaimDisplayName ?? target.displayName,
    preClaimAvatarId: target.preClaimAvatarId ?? target.avatarId,
    updatedAt: now,
  };

  return {
    ok: true,
    claimed,
    profiles: {
      ...profiles,
      [claimed.id]: claimed,
    },
  };
}

/**
 * Admin safety net: unclaims a mistakenly claimed profile WITHOUT losing any matches.
 * Restores pre-claim identity (or custom fallback name) and unlocks the profile.
 */
export function adminUnclaimProfile(
  profiles: Record<string, PlayerProfile>,
  targetProfileId: string,
  restoreDisplayName?: string,
  now = Date.now()
): { ok: true; profiles: Record<string, PlayerProfile>; restored: PlayerProfile } | { ok: false; error: string } {
  const target = profiles[targetProfileId];
  if (!target) {
    return { ok: false, error: 'Perfil no encontrado.' };
  }
  if (target.status !== 'claimed') {
    return { ok: false, error: 'Este perfil ya se encuentra sin vincular.' };
  }

  const nextName = (restoreDisplayName?.trim() || target.preClaimDisplayName || target.displayName).trim();
  const restored: PlayerProfile = {
    ...target,
    displayName: nextName,
    normalizedName: normalizePlayerName(nextName),
    avatarId: target.preClaimAvatarId || target.avatarId,
    status: 'unclaimed',
    ownerPublicKey: undefined,
    claimedAt: undefined,
    updatedAt: now,
  };

  return {
    ok: true,
    restored,
    profiles: {
      ...profiles,
      [restored.id]: restored,
    },
  };
}

/**
 * Admin safety net: merges two profiles (sourceId -> targetId), rewriting every match participant reference
 * cleanly without losing any match or duplicating participants in the same match.
 */
export function adminMergeProfiles(
  profiles: Record<string, PlayerProfile>,
  matches: Record<string, MatchRecord>,
  sourceProfileId: string,
  targetProfileId: string,
  now = Date.now()
):
  | {
      ok: true;
      profiles: Record<string, PlayerProfile>;
      matches: Record<string, MatchRecord>;
      updatedMatchesCount: number;
    }
  | { ok: false; error: string } {
  if (sourceProfileId === targetProfileId) {
    return { ok: false, error: 'Selecciona dos perfiles distintos para fusionar.' };
  }
  const source = profiles[sourceProfileId];
  const target = profiles[targetProfileId];
  if (!source || !target) {
    return { ok: false, error: 'Uno de los perfiles seleccionados no existe.' };
  }
  if (source.status === 'claimed' && target.status === 'claimed') {
    return {
      ok: false,
      error: 'Desvincula primero una de las dos cuentas antes de fusionarlas.',
    };
  }

  // Check if any match contains BOTH source and target (cannot collapse two different players in the same match)
  for (const m of Object.values(matches)) {
    const hasSource = m.participants.some((p) => p.playerId === sourceProfileId);
    const hasTarget = m.participants.some((p) => p.playerId === targetProfileId);
    if (hasSource && hasTarget) {
      return {
        ok: false,
        error: `No se pueden fusionar porque ambos perfiles jugaron juntos en la partida del ${m.startedAt.slice(0, 10)}.`,
      };
    }
  }

  const nextMatches: Record<string, MatchRecord> = {};
  let updatedMatchesCount = 0;

  for (const [mid, m] of Object.entries(matches)) {
    const hasSource = m.participants.some((p) => p.playerId === sourceProfileId);
    if (!hasSource && m.hostProfileId !== sourceProfileId) {
      nextMatches[mid] = m;
      continue;
    }
    updatedMatchesCount++;
    nextMatches[mid] = {
      ...m,
      hostProfileId: m.hostProfileId === sourceProfileId ? targetProfileId : m.hostProfileId,
      participants: m.participants.map((p) =>
        p.playerId === sourceProfileId ? { ...p, playerId: targetProfileId } : p
      ),
      revision: m.revision + 1,
      updatedAt: now,
    };
  }

  const nextProfiles: Record<string, PlayerProfile> = { ...profiles };
  nextProfiles[sourceProfileId] = {
    ...source,
    status: 'unclaimed',
    ownerPublicKey: undefined,
    deleted: true,
    deletedAt: now,
    updatedAt: now,
  };
  nextProfiles[targetProfileId] = {
    ...target,
    mergedFromIds: Array.from(new Set([...(target.mergedFromIds ?? []), sourceProfileId, ...(source.mergedFromIds ?? [])])),
    updatedAt: now,
  };

  return {
    ok: true,
    profiles: nextProfiles,
    matches: nextMatches,
    updatedMatchesCount,
  };
}

/**
 * Admin safety net: splits/reassigns specific matches from one profile to another (or a new unclaimed profile)
 * in case an import merge assigned the wrong player to certain matches.
 */
export function adminReassignMatchesForPlayer(
  matches: Record<string, MatchRecord>,
  matchIds: string[],
  fromProfileId: string,
  toProfileId: string,
  now = Date.now()
): { matches: Record<string, MatchRecord>; updatedCount: number } {
  const idSet = new Set(matchIds);
  const nextMatches: Record<string, MatchRecord> = { ...matches };
  let updatedCount = 0;

  for (const mid of idSet) {
    const m = nextMatches[mid];
    if (!m) continue;
    const hasFrom = m.participants.some((p) => p.playerId === fromProfileId);
    const hasTo = m.participants.some((p) => p.playerId === toProfileId);
    if (!hasFrom || hasTo) continue;

    nextMatches[mid] = {
      ...m,
      participants: m.participants.map((p) =>
        p.playerId === fromProfileId ? { ...p, playerId: toProfileId } : p
      ),
      revision: m.revision + 1,
      updatedAt: now,
    };
    updatedCount++;
  }

  return { matches: nextMatches, updatedCount };
}

/**
 * Permanently deletes a player profile (synced tombstone) while preserving 100% of
 * match history and scores for every other participant (identical to WingScore native deletion).
 * Only marks a match deleted if removing this player leaves 0 remaining participants.
 */
export function deleteProfilePreservingMatchResults(
  profiles: Record<string, PlayerProfile>,
  matches: Record<string, MatchRecord>,
  profileId: string,
  requesterProfileId?: string,
  now = Date.now()
):
  | {
      ok: true;
      profiles: Record<string, PlayerProfile>;
      matches: Record<string, MatchRecord>;
      deletedProfile: PlayerProfile;
      updatedMatches: MatchRecord[];
      affectedMatchesCount: number;
    }
  | { ok: false; error: string } {
  const target = profiles[profileId];
  if (!target || target.deleted) {
    return { ok: false, error: 'El perfil seleccionado ya no existe.' };
  }
  if (
    target.status === 'claimed' &&
    requesterProfileId &&
    requesterProfileId !== target.id
  ) {
    return {
      ok: false,
      error: 'Las cuentas personales vinculadas solo pueden ser eliminadas por su propio titular.',
    };
  }

  const deletedProfile: PlayerProfile = {
    ...target,
    status: 'unclaimed',
    ownerPublicKey: undefined,
    deleted: true,
    deletedAt: now,
    updatedAt: now,
  };

  const nextProfiles: Record<string, PlayerProfile> = {
    ...profiles,
    [profileId]: deletedProfile,
  };

  const nextMatches: Record<string, MatchRecord> = { ...matches };
  const updatedMatches: MatchRecord[] = [];
  let affectedMatchesCount = 0;

  for (const [mid, m] of Object.entries(matches)) {
    if (m.deleted) continue;
    const hasPlayer = m.participants.some((p) => p.playerId === profileId);
    if (!hasPlayer) continue;

    const remaining = m.participants.filter((p) => p.playerId !== profileId);
    let nextMatch: MatchRecord;
    if (remaining.length === 0) {
      nextMatch = {
        ...m,
        participants: [],
        deleted: true,
        deletedAt: now,
        revision: m.revision + 1,
        updatedAt: now,
      };
    } else {
      nextMatch = {
        ...m,
        participants: remaining,
        hostProfileId: m.hostProfileId === profileId ? remaining[0].playerId : m.hostProfileId,
        revision: m.revision + 1,
        updatedAt: now,
      };
    }
    nextMatches[mid] = nextMatch;
    updatedMatches.push(nextMatch);
    affectedMatchesCount++;
  }

  return {
    ok: true,
    profiles: nextProfiles,
    matches: nextMatches,
    deletedProfile,
    updatedMatches,
    affectedMatchesCount,
  };
}

/**
 * Player mapping choice for each source player found in an imported .db or .json bundle.
 * Every player in the bundle MUST have an explicit decision before proceeding.
 */
export type ImportPlayerMappingChoice =
  | { action: 'merge'; targetProfileId: string }
  | { action: 'create_new'; customName?: string; avatarId?: string }
  | { action: 'omit' };

export interface ResolvedImportResult {
  newProfiles: PlayerProfile[];
  resolvedMatches: MatchRecord[];
  sourceToGlobalProfileId: Record<string, string>;
  /** All global profile IDs referenced by this import (merged + newly created, excluding omitted). */
  mappedGlobalProfileIds: string[];
  omittedCount: number;
}

/**
 * Validates that EVERY player in the imported bundle has an explicit mapping choice,
 * builds any newly created 'unclaimed' profiles, omits excluded players while preserving
 * other participants' scores, and rewrites all imported match records ready for duplicate detection.
 */
export function resolveImportedBundleWithMapping(
  bundle: ImportedDatasetBundle,
  existingProfiles: Record<string, PlayerProfile>,
  mapping: Record<string, ImportPlayerMappingChoice>,
  hostProfileId: string,
  now = Date.now()
): { ok: true; result: ResolvedImportResult } | { ok: false; error: string } {
  for (const rawPlayer of bundle.players) {
    const choice = mapping[rawPlayer.sourceId];
    if (!choice) {
      return {
        ok: false,
        error: `Falta elegir el destino para el jugador «${rawPlayer.name}».`,
      };
    }
    if (
      choice.action === 'merge' &&
      (!existingProfiles[choice.targetProfileId] || existingProfiles[choice.targetProfileId].deleted)
    ) {
      return {
        ok: false,
        error: `El perfil destino elegido para «${rawPlayer.name}» ya no existe.`,
      };
    }
  }

  const newProfiles: PlayerProfile[] = [];
  const sourceToGlobalProfileId: Record<string, string> = {};
  const mappedGlobalProfileIdSet = new Set<string>();
  const omittedSourceIds = new Set<string>();

  for (const rawPlayer of bundle.players) {
    const choice = mapping[rawPlayer.sourceId];
    if (choice.action === 'omit') {
      omittedSourceIds.add(rawPlayer.sourceId);
    } else if (choice.action === 'merge') {
      sourceToGlobalProfileId[rawPlayer.sourceId] = choice.targetProfileId;
      mappedGlobalProfileIdSet.add(choice.targetProfileId);
    } else {
      const created = createUnclaimedProfile(
        choice.customName?.trim() || rawPlayer.name,
        choice.avatarId || rawPlayer.avatarId,
        now,
        undefined,
        hostProfileId
      );
      newProfiles.push(created);
      sourceToGlobalProfileId[rawPlayer.sourceId] = created.id;
      mappedGlobalProfileIdSet.add(created.id);
    }
  }

  const resolvedMatches: MatchRecord[] = [];
  for (let idx = 0; idx < bundle.matches.length; idx++) {
    const rawMatch = bundle.matches[idx];
    const mappedParticipants = rawMatch.participants
      .filter((p) => !omittedSourceIds.has(p.playerId))
      .map((p) => ({
        ...p,
        playerId: sourceToGlobalProfileId[p.playerId] ?? p.playerId,
      }));

    if (mappedParticipants.length === 0) continue;

    resolvedMatches.push({
      id: generateStableId(`match-imp-${idx}`),
      numberOfPlayers: rawMatch.numberOfPlayers,
      startedAt: rawMatch.startedAt,
      durationMinutes: rawMatch.durationMinutes,
      expansions: { ...rawMatch.expansions },
      participants: mappedParticipants,
      hostProfileId,
      tieBreakerUsed: false,
      source: bundle.format,
      revision: 1,
      createdAt: now,
      updatedAt: now,
    });
  }

  return {
    ok: true,
    result: {
      newProfiles,
      resolvedMatches,
      sourceToGlobalProfileId,
      mappedGlobalProfileIds: Array.from(mappedGlobalProfileIdSet),
      omittedCount: omittedSourceIds.size,
    },
  };
}
