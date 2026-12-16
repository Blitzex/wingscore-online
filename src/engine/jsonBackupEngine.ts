import type {
  ImportedDatasetBundle,
  ImportedRawMatch,
  ImportedRawPlayer,
  MatchRecord,
  PlayerProfile,
  WingScoreOnlineJsonBackup,
} from '../types/wingscoreTypes';
import { DEFAULT_BIRD_AVATAR_ID } from '../data/birdAvatars';
import { calculatePlayerTotal, isFlockModeForPlayerCount, parseScoreInt } from './scoringEngine';

export const CURRENT_BACKUP_SCHEMA_VERSION = 1;

export function buildWingScoreOnlineJsonBackup(
  profiles: PlayerProfile[],
  matches: MatchRecord[]
): WingScoreOnlineJsonBackup {
  return {
    app: 'wingscore-online',
    schemaVersion: CURRENT_BACKUP_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    profiles: profiles
      .filter((p) => !p.deleted)
      .sort((a, b) => a.displayName.localeCompare(b.displayName, 'es')),
    matches: matches
      .filter((m) => !m.deleted)
      .sort((a, b) => a.startedAt.localeCompare(b.startedAt)),
  };
}

export function serializeJsonBackup(profiles: PlayerProfile[], matches: MatchRecord[]): string {
  return JSON.stringify(buildWingScoreOnlineJsonBackup(profiles, matches), null, 2);
}

/**
 * Parses a WingScore Online JSON backup into an ImportedDatasetBundle
 * so it goes through the exact same mandatory 1-to-1 player mapping & duplicate check flow.
 */
export function parseWingScoreOnlineJsonBackup(
  rawText: string,
  fileName: string
): { ok: true; bundle: ImportedDatasetBundle } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      ok: false,
      error: 'El archivo JSON no es válido o está incompleto.',
    };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'Estructura JSON no reconocida.' };
  }

  const obj = parsed as Partial<WingScoreOnlineJsonBackup>;
  if (obj.app !== 'wingscore-online' || !Array.isArray(obj.profiles) || !Array.isArray(obj.matches)) {
    return {
      ok: false,
      error:
        'Este archivo JSON no corresponde a una copia de seguridad de WingScore Online. Si buscas importar datos desde la app WingScore original, selecciona su archivo de respaldo (.db).',
    };
  }

  const warnings: string[] = [];
  if (typeof obj.schemaVersion === 'number' && obj.schemaVersion > CURRENT_BACKUP_SCHEMA_VERSION) {
    warnings.push(
      `El respaldo fue generado con una versión más reciente (esquema v${obj.schemaVersion}). Se importarán todos los campos compatibles.`
    );
  }

  const matchCountByPlayer = new Map<string, number>();
  const matches: ImportedRawMatch[] = [];

  for (const m of obj.matches) {
    if (!m || !Array.isArray(m.participants) || m.participants.length === 0) continue;

    const numberOfPlayers = Math.max(
      parseScoreInt(m.numberOfPlayers) || m.participants.length,
      m.participants.length
    );

    const oceania = Boolean(m.expansions?.oceania);
    const americas = Boolean(m.expansions?.americas);
    const duetMode = Boolean(m.expansions?.duetMode);
    const flockMode = m.expansions?.flockMode ?? isFlockModeForPlayerCount(numberOfPlayers);
    const endOfRoundType =
      m.expansions?.endOfRoundType ??
      (duetMode ? 'DUET_MODE_ASIA_EXTENSION' : 'MAJORITY_OF_TARGETED_ITEM');

    const expansions = { oceania, americas, duetMode, flockMode, endOfRoundType };

    const participants = m.participants.map((p) => {
      matchCountByPlayer.set(p.playerId, (matchCountByPlayer.get(p.playerId) ?? 0) + 1);
      const base = {
        playerId: String(p.playerId),
        feathers: parseScoreInt(p.feathers),
        bonusCards: parseScoreInt(p.bonusCards),
        roundGoals: parseScoreInt(p.roundGoals),
        eggs: parseScoreInt(p.eggs),
        foodOnCards: parseScoreInt(p.foodOnCards),
        tuckedCards: parseScoreInt(p.tuckedCards),
        nectar: oceania ? parseScoreInt(p.nectar) : null,
        hummingbirds: americas ? parseScoreInt(p.hummingbirds) : null,
        duetTokens: duetMode ? parseScoreInt(p.duetTokens) : null,
        tieBreaker: parseScoreInt(p.tieBreaker),
      };
      return {
        ...base,
        total: calculatePlayerTotal(base, expansions),
        placement: typeof p.placement === 'number' ? p.placement : -1,
      };
    });

    matches.push({
      sourceMatchId: String(m.id || `json-${matches.length + 1}`),
      numberOfPlayers,
      startedAt: typeof m.startedAt === 'string' && m.startedAt ? m.startedAt : new Date().toISOString(),
      durationMinutes: parseScoreInt(m.durationMinutes),
      expansions,
      participants,
    });
  }

  const players: ImportedRawPlayer[] = obj.profiles
    .filter((p): p is PlayerProfile => Boolean(p && p.id && p.displayName))
    .map((p) => ({
      sourceId: String(p.id),
      name: String(p.displayName).trim(),
      avatarId: p.avatarId || DEFAULT_BIRD_AVATAR_ID,
      matchCount: matchCountByPlayer.get(String(p.id)) ?? 0,
    }));

  return {
    ok: true,
    bundle: {
      format: 'wingscore_json',
      sourceFileName: fileName,
      players,
      matches,
      warnings,
    },
  };
}
