import type { MatchRecord, PlayerMatchScore } from '../types/wingscoreTypes';

export interface DuplicateMatchDifference {
  field: string;
  existingValue: string;
  importedValue: string;
}

export interface DuplicateMatchAnalysisItem {
  importedMatch: MatchRecord;
  /** 'exact_duplicate': all fields match exactly (ask user whether to skip/merge or keep separately).
   *  'similar_with_differences': same date & resolved participants, but some expansion/score differs (treat as distinct and highlight differences).
   *  'unique': no overlapping match found.
   */
  kind: 'exact_duplicate' | 'similar_with_differences' | 'unique';
  matchedExistingMatch?: MatchRecord;
  differences: DuplicateMatchDifference[];
}

/**
 * Normalizes ISO timestamps to minute precision (YYYY-MM-DDTHH:MM) for overlap detection
 * while also comparing exact calendar dates (YYYY-MM-DD).
 */
export function extractDateKey(iso: string): string {
  const m = iso.trim().match(/^(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : iso.trim().slice(0, 10);
}

export function extractMinuteKey(iso: string): string {
  const m = iso.trim().match(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})/);
  return m ? m[1] : extractDateKey(iso);
}

function getParticipantSignature(match: MatchRecord): string {
  return [...match.participants]
    .map((p) => p.playerId)
    .sort()
    .join('|');
}

function compareParticipantScores(
  a: PlayerMatchScore,
  b: PlayerMatchScore,
  playerLabel: string
): DuplicateMatchDifference[] {
  const diffs: DuplicateMatchDifference[] = [];
  const fields: Array<{ key: keyof PlayerMatchScore; label: string }> = [
    { key: 'feathers', label: 'Puntos de aves' },
    { key: 'bonusCards', label: 'Cartas de bonificación' },
    { key: 'roundGoals', label: 'Objetivos de fin de ronda' },
    { key: 'eggs', label: 'Huevos' },
    { key: 'foodOnCards', label: 'Alimento en aves' },
    { key: 'tuckedCards', label: 'Cartas solapadas' },
    { key: 'nectar', label: 'Néctar gastado' },
    { key: 'hummingbirds', label: 'Puntos de los colibríes' },
    { key: 'duetTokens', label: 'Fichas de Dúo' },
    { key: 'tieBreaker', label: 'Alimento sobrante' },
    { key: 'total', label: 'Total' },
  ];

  for (const f of fields) {
    const va = a[f.key];
    const vb = b[f.key];
    if (va !== vb) {
      diffs.push({
        field: `${playerLabel} · ${f.label}`,
        existingValue: va === null || va === undefined ? '—' : String(va),
        importedValue: vb === null || vb === undefined ? '—' : String(vb),
      });
    }
  }
  return diffs;
}

function compareTwoMatches(
  existing: MatchRecord,
  imported: MatchRecord,
  resolvePlayerName: (id: string) => string
): DuplicateMatchDifference[] {
  const diffs: DuplicateMatchDifference[] = [];

  if (existing.numberOfPlayers !== imported.numberOfPlayers) {
    diffs.push({
      field: 'Número de jugadores',
      existingValue: String(existing.numberOfPlayers),
      importedValue: String(imported.numberOfPlayers),
    });
  }

  if (existing.expansions.oceania !== imported.expansions.oceania) {
    diffs.push({
      field: 'Expansión de Oceanía',
      existingValue: existing.expansions.oceania ? 'Activa' : 'Inactiva',
      importedValue: imported.expansions.oceania ? 'Activa' : 'Inactiva',
    });
  }
  if (existing.expansions.americas !== imported.expansions.americas) {
    diffs.push({
      field: 'Expansión de América',
      existingValue: existing.expansions.americas ? 'Activa' : 'Inactiva',
      importedValue: imported.expansions.americas ? 'Activa' : 'Inactiva',
    });
  }
  if (existing.expansions.duetMode !== imported.expansions.duetMode) {
    diffs.push({
      field: 'Modo Dúo (Expansión de Asia)',
      existingValue: existing.expansions.duetMode ? 'Activo' : 'Inactivo',
      importedValue: imported.expansions.duetMode ? 'Activo' : 'Inactivo',
    });
  }
  if (existing.expansions.flockMode !== imported.expansions.flockMode) {
    diffs.push({
      field: 'Modo Bandada (6–7 jugadores)',
      existingValue: existing.expansions.flockMode ? 'Activo' : 'Inactivo',
      importedValue: imported.expansions.flockMode ? 'Activo' : 'Inactivo',
    });
  }

  const existingMap = new Map(existing.participants.map((p) => [p.playerId, p]));
  const importedMap = new Map(imported.participants.map((p) => [p.playerId, p]));

  const allPlayerIds = new Set([...existingMap.keys(), ...importedMap.keys()]);
  for (const pid of allPlayerIds) {
    const pa = existingMap.get(pid);
    const pb = importedMap.get(pid);
    const label = resolvePlayerName(pid);
    if (!pa || !pb) {
      diffs.push({
        field: `Participante ${label}`,
        existingValue: pa ? `${pa.total} pts` : 'Ausente',
        importedValue: pb ? `${pb.total} pts` : 'Ausente',
      });
    } else {
      diffs.push(...compareParticipantScores(pa, pb, label));
    }
  }

  return diffs;
}

/**
 * Checks whether all shared participants (at least 2, or 1 in a 1-player solo game)
 * have 100% identical scores across every scoring category AND identical expansions & table size,
 * ignoring start hour, duration, or midnight date skew (common when two phones record the same game).
 */
function hasExactSubsetOrFullScoreMatch(existing: MatchRecord, imported: MatchRecord): boolean {
  if (existing.numberOfPlayers !== imported.numberOfPlayers) return false;
  if (
    existing.expansions.oceania !== imported.expansions.oceania ||
    existing.expansions.americas !== imported.expansions.americas ||
    existing.expansions.duetMode !== imported.expansions.duetMode ||
    existing.expansions.flockMode !== imported.expansions.flockMode
  ) {
    return false;
  }

  const existingMap = new Map(existing.participants.map((p) => [p.playerId, p]));
  const importedMap = new Map(imported.participants.map((p) => [p.playerId, p]));
  const smaller = existingMap.size <= importedMap.size ? existingMap : importedMap;
  const larger = existingMap.size <= importedMap.size ? importedMap : existingMap;

  if (smaller.size === 0) return false;
  // For multi-player tables, require at least 2 matching players if one record is a partial backup
  if (existing.numberOfPlayers > 1 && smaller.size < 2) return false;

  for (const [pid, pSmall] of smaller.entries()) {
    const pLarge = larger.get(pid);
    if (!pLarge) return false;
    if (compareParticipantScores(pSmall, pLarge, pid).length > 0) return false;
  }
  return true;
}

/**
 * Intelligent duplicate match detector (supports 1 to 7 players).
 * Compares each imported match (with resolved player IDs after 1-to-1 mapping)
 * against all active existing matches in the global database:
 * - 100% identical expansions + detailed scores across all categories for every participant
 *   (ignoring start hour, duration, or midnight date skew; also catches partial-backup subsets) => 'exact_duplicate'
 *   (NEVER auto-duplicates; surfaces comparison screen so user decides to skip/merge or save separately).
 * - Same exact timestamp (minute precision) & same resolved participants but different scores/expansions =>
 *   'similar_with_differences' (treated as distinct while pointing out exact field differences).
 * - Otherwise => 'unique'.
 */
export function analyzeImportedMatchDuplicates(
  importedMatches: MatchRecord[],
  existingMatches: MatchRecord[],
  resolvePlayerName: (id: string) => string
): DuplicateMatchAnalysisItem[] {
  const activeExisting = existingMatches.filter((ex) => !ex.deleted);

  return importedMatches.map((imported) => {
    const impDate = extractDateKey(imported.startedAt);
    const impMinute = extractMinuteKey(imported.startedAt);
    const impSig = getParticipantSignature(imported);

    // 1. Check for a 100% exact score & expansion match across ANY hour/duration/date
    // (covers both exact participant sets and partial backups with >=2 shared identical players)
    for (const candidate of activeExisting) {
      if (getParticipantSignature(candidate) === impSig) {
        const diffs = compareTwoMatches(candidate, imported, resolvePlayerName);
        if (diffs.length === 0) {
          return {
            importedMatch: imported,
            kind: 'exact_duplicate',
            matchedExistingMatch: candidate,
            differences: [],
          };
        }
      } else if (hasExactSubsetOrFullScoreMatch(candidate, imported)) {
        return {
          importedMatch: imported,
          kind: 'exact_duplicate',
          matchedExistingMatch: candidate,
          differences: [],
        };
      }
    }

    // 2. Check if there is a same-minute/same-participants candidate with differing fields
    const sameDayCandidates = activeExisting.filter(
      (ex) => extractDateKey(ex.startedAt) === impDate && getParticipantSignature(ex) === impSig
    );
    const sameMinuteCandidate = sameDayCandidates.find(
      (ex) => extractMinuteKey(ex.startedAt) === impMinute
    );
    if (sameMinuteCandidate) {
      const diffs = compareTwoMatches(sameMinuteCandidate, imported, resolvePlayerName);
      return {
        importedMatch: imported,
        kind: 'similar_with_differences',
        matchedExistingMatch: sameMinuteCandidate,
        differences: diffs,
      };
    }

    // 3. No overlap -> distinct match
    return {
      importedMatch: imported,
      kind: 'unique',
      differences: [],
    };
  });
}
