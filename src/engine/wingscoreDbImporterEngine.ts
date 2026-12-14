import initSqlJs, { type Database, type SqlJsStatic } from 'sql.js';
import type {
  EndOfRoundType,
  ImportedDatasetBundle,
  ImportedRawMatch,
  ImportedRawPlayer,
  PlayerMatchScore,
} from '../types/wingscoreTypes';
import { DEFAULT_BIRD_AVATAR_ID } from '../data/birdAvatars';
import { calculatePlayerTotal, isFlockModeForPlayerCount, parseScoreInt } from './scoringEngine';

export const WINGSCORE_ORIGINAL_PACKAGE = 'de.michael.spiele.fluegelschlag';
export const WINGSCORE_MAX_SUPPORTED_DB_VERSION = 19;

let cachedSqlJs: Promise<SqlJsStatic> | null = null;

const REMOTE_SQL_WASM_URL =
  'https://cdn.jsdelivr.net/npm/sql.js@1.17.0/dist/sql-wasm.wasm';

async function getSqlJs(wasmBinary?: Uint8Array): Promise<SqlJsStatic> {
  if (wasmBinary) {
    return initSqlJs({ wasmBinary: wasmBinary.buffer as ArrayBuffer });
  }
  if (!cachedSqlJs) {
    // Loaded strictly on-demand over HTTPS when a user imports a legacy .db file
    // (keeps the Android APK free of bundled compiled .wasm binaries)
    cachedSqlJs = initSqlJs({
      locateFile: () => REMOTE_SQL_WASM_URL,
    });
  }
  return cachedSqlJs;
}

function getTableColumns(db: Database, tableName: string): Set<string> {
  const res = db.exec(`PRAGMA table_info("${tableName}")`);
  const cols = new Set<string>();
  if (res.length > 0) {
    for (const row of res[0].values) {
      if (typeof row[1] === 'string') {
        cols.add(row[1]);
      }
    }
  }
  return cols;
}

function tableExists(db: Database, tableName: string): boolean {
  const res = db.exec(
    `SELECT name FROM sqlite_master WHERE type='table' AND name='${tableName.replace(/'/g, "''")}'`
  );
  return res.length > 0 && res[0].values.length > 0;
}

function queryObjects(db: Database, sql: string): Record<string, unknown>[] {
  const res = db.exec(sql);
  if (res.length === 0) return [];
  const { columns, values } = res[0];
  return values.map((row) => {
    const obj: Record<string, unknown> = {};
    columns.forEach((col, i) => {
      obj[col] = row[i];
    });
    return obj;
  });
}

function asNullableString(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  return String(v);
}

/**
 * Parses an authentic WingScore Android SQLite backup (.db, Room user_version 4..19)
 * into a lossless ImportedDatasetBundle ready for 1-to-1 player mapping.
 *
 * - Supports legacy schemas (verbleidendeNahrung / ungenutzteNahrung / tieBreaker,
 *   pre-Oceania, pre-Asia, pre-Americas).
 * - Preserves original Match.numberOfPlayers even when WingScore deleted some Participant rows via CASCADE.
 */
export async function parseWingScoreSqliteBackup(
  bytes: Uint8Array,
  fileName: string,
  options?: { wasmBinary?: Uint8Array }
): Promise<{ ok: true; bundle: ImportedDatasetBundle } | { ok: false; error: string }> {
  // Check SQLite magic header: "SQLite format 3\0"
  if (bytes.length < 100) {
    return { ok: false, error: 'El archivo seleccionado es demasiado pequeño o está dañado.' };
  }
  const header = new TextDecoder().decode(bytes.slice(0, 15));
  if (header !== 'SQLite format 3') {
    return {
      ok: false,
      error: 'El archivo no es una base de datos SQLite válida exportada desde WingScore (.db).',
    };
  }

  let db: Database | null = null;
  try {
    const SQL = await getSqlJs(options?.wasmBinary);
    db = new SQL.Database(bytes);

    const warnings: string[] = [];

    // 1. Validate DatabaseProperties (present from v14+)
    if (tableExists(db, 'DatabaseProperties')) {
      const props = queryObjects(db, 'SELECT packageName FROM DatabaseProperties LIMIT 1');
      const pkg = props[0]?.packageName;
      if (pkg && String(pkg) !== WINGSCORE_ORIGINAL_PACKAGE) {
        return {
          ok: false,
          error: `Esta base de datos pertenece a otra aplicación (${String(pkg)}) y no a WingScore.`,
        };
      }
    }

    // 2. Check user_version
    const uvRows = queryObjects(db, 'PRAGMA user_version');
    const dbVersion = Number(uvRows[0]?.user_version ?? 0);
    if (dbVersion > WINGSCORE_MAX_SUPPORTED_DB_VERSION) {
      warnings.push(
        `El backup proviene de una versión más nueva de WingScore (v${dbVersion}). Se importarán todos los campos conocidos.`
      );
    }

    // 3. Ensure core tables exist
    for (const required of ['Player', 'Match', 'Participant', 'PlayerResults']) {
      if (!tableExists(db, required)) {
        return {
          ok: false,
          error: `Falta la tabla obligatoria «${required}» en el archivo de backup de WingScore.`,
        };
      }
    }

    const playerCols = getTableColumns(db, 'Player');
    const matchCols = getTableColumns(db, 'Match');
    const partCols = getTableColumns(db, 'Participant');
    const resCols = getTableColumns(db, 'PlayerResults');

    // 4. Read players
    const rawPlayerRows = queryObjects(db, 'SELECT * FROM Player ORDER BY playerId ASC');
    const playerMatchCounts = new Map<string, number>();

    // 5. Read participants & results indexed by matchId
    const rawParticipants = queryObjects(db, 'SELECT * FROM Participant ORDER BY participantId ASC');
    const rawResults = queryObjects(db, 'SELECT * FROM PlayerResults');
    const resultsById = new Map<number, Record<string, unknown>>();
    for (const r of rawResults) {
      resultsById.set(Number(r.playerResultsId), r);
    }

    const participantsByMatchId = new Map<number, Record<string, unknown>[]>();
    for (const part of rawParticipants) {
      const mid = Number(part.matchId);
      const pid = String(part.playerId);
      playerMatchCounts.set(pid, (playerMatchCounts.get(pid) ?? 0) + 1);
      const list = participantsByMatchId.get(mid) ?? [];
      list.push(part);
      participantsByMatchId.set(mid, list);
    }

    const players: ImportedRawPlayer[] = rawPlayerRows.map((p) => {
      const sourceId = String(p.playerId);
      const rawName = asNullableString(p.playerName)?.trim() || `Jugador ${sourceId}`;
      const avatarId =
        playerCols.has('resourceName') && typeof p.resourceName === 'string' && p.resourceName.startsWith('PLAYER_IMAGE_')
          ? p.resourceName
          : DEFAULT_BIRD_AVATAR_ID;
      return {
        sourceId,
        name: rawName,
        avatarId,
        matchCount: playerMatchCounts.get(sourceId) ?? 0,
      };
    });

    // 6. Read matches and map exact WingScore scoring fields
    const rawMatches = queryObjects(db, 'SELECT * FROM Match ORDER BY matchId ASC');
    const tieBreakerCol = resCols.has('tieBreaker')
      ? 'tieBreaker'
      : resCols.has('ungenutzteNahrung')
        ? 'ungenutzteNahrung'
        : resCols.has('verbleidendeNahrung')
          ? 'verbleidendeNahrung'
          : null;

    const matches: ImportedRawMatch[] = [];
    let partialMatchesCount = 0;

    for (const m of rawMatches) {
      const matchIdNum = Number(m.matchId);
      const matchParts = participantsByMatchId.get(matchIdNum) ?? [];
      if (matchParts.length === 0) {
        continue;
      }

      const numberOfPlayers = Math.max(
        Number(m.numberOfPlayers ?? matchParts.length),
        matchParts.length
      );
      if (matchParts.length < numberOfPlayers) {
        partialMatchesCount++;
      }

      const startedAt =
        (matchCols.has('matchStartingTime') ? asNullableString(m.matchStartingTime) : null) ||
        (matchCols.has('legacyMatchEndingTime') ? asNullableString(m.legacyMatchEndingTime) : null) ||
        new Date().toISOString();

      const durationMinutes = matchCols.has('matchDuration') ? parseScoreInt(m.matchDuration as number) : 0;

      // Determine expansions active in this match (consistent across all participants in WingScore)
      let oceania = false;
      let americas = false;
      let duetMode = false;

      for (const part of matchParts) {
        const res = resultsById.get(Number(part.playerResultsId));
        if (!res) continue;
        if (resCols.has('isOceaniaExpansionUsed') && Number(res.isOceaniaExpansionUsed) === 1) {
          oceania = true;
        } else if (!resCols.has('isOceaniaExpansionUsed') && resCols.has('nektar') && asNullableString(res.nektar)) {
          oceania = true;
        }
        if (resCols.has('isAmericasExpansionUsed') && Number(res.isAmericasExpansionUsed) === 1) {
          americas = true;
        }
        if (resCols.has('duetTokensInLargestGroup') && res.duetTokensInLargestGroup !== null && res.duetTokensInLargestGroup !== undefined) {
          duetMode = true;
        }
      }

      const flockMode = isFlockModeForPlayerCount(numberOfPlayers);
      const endOfRoundType: EndOfRoundType = duetMode
        ? 'DUET_MODE_ASIA_EXTENSION'
        : 'MAJORITY_OF_TARGETED_ITEM';

      const expansions = {
        oceania,
        americas,
        duetMode,
        flockMode,
        endOfRoundType,
      };

      const participants: PlayerMatchScore[] = [];
      for (const part of matchParts) {
        const res = resultsById.get(Number(part.playerResultsId));
        if (!res) continue;

        const baseScore: Omit<PlayerMatchScore, 'total' | 'placement'> = {
          playerId: String(part.playerId),
          feathers: parseScoreInt(res.anzahlFedern as string | null),
          bonusCards: parseScoreInt(res.bonusKarten as string | null),
          roundGoals: parseScoreInt(res.rundenziele as string | null),
          eggs: parseScoreInt(res.anzahlEier as string | null),
          foodOnCards: parseScoreInt(res.gelagertesFutter as string | null),
          tuckedCards: parseScoreInt(res.kartenUnterVoegeln as string | null),
          nectar: oceania ? parseScoreInt(res.nektar as string | null) : null,
          hummingbirds: americas ? parseScoreInt(res.hummingbirdTracks as string | null) : null,
          duetTokens: duetMode ? parseScoreInt(res.duetTokensInLargestGroup as string | null) : null,
          tieBreaker: tieBreakerCol ? parseScoreInt(res[tieBreakerCol] as string | null) : 0,
        };

        const computedTotal = calculatePlayerTotal(baseScore, expansions);
        const storedSum = parseScoreInt(res.summe as string | null);
        const placement = partCols.has('platzierung') ? parseScoreInt(part.platzierung as number) : -1;

        participants.push({
          ...baseScore,
          total: storedSum === computedTotal ? storedSum : computedTotal,
          placement,
        });
      }

      if (participants.length > 0) {
        matches.push({
          sourceMatchId: String(matchIdNum),
          numberOfPlayers,
          startedAt,
          durationMinutes,
          expansions,
          participants,
        });
      }
    }

    if (partialMatchesCount > 0) {
      warnings.push(
        `${partialMatchesCount} partida(s) tenían algún jugador borrado anteriormente en WingScore; se conserva el número original de jugadores en mesa.`
      );
    }

    return {
      ok: true,
      bundle: {
        format: 'wingscore_db',
        sourceFileName: fileName,
        dbVersion,
        players,
        matches,
        warnings,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: `No se pudo leer el archivo .db de WingScore: ${
        err instanceof Error ? err.message : 'error SQLite desconocido'
      }`,
    };
  } finally {
    if (db) {
      try {
        db.close();
      } catch {
        // ignore close error
      }
    }
  }
}
