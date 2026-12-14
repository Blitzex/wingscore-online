import type {
  DraftPlayerScoreInput,
  EndOfRoundType,
  MatchExpansionsConfig,
  PlayerMatchScore,
  ScoreCategoryKey,
  ScoreInputSign,
} from '../types/wingscoreTypes';

export const MIN_PLAYERS = 1;
export const MAX_PLAYERS = 7;
export const FLOCK_MODE_MIN_PLAYERS = 6;
export const MAX_SIGNED_INPUT_LENGTH = 4;

export interface ScoreCategoryDefinition {
  key: ScoreCategoryKey;
  sign: ScoreInputSign;
  isVisible: (expansions: MatchExpansionsConfig) => boolean;
  usesPlacementAssistant: (expansions: MatchExpansionsConfig) => boolean;
}

/**
 * Exact category order and validation rules extracted from ScoreSheetActivityImpl
 * and activity_scoresheet_fragment.xml of WingScore v2.2.2.
 */
export const SCORE_CATEGORIES: readonly ScoreCategoryDefinition[] = [
  {
    key: 'feathers',
    sign: 'positive',
    isVisible: () => true,
    usesPlacementAssistant: () => false,
  },
  {
    key: 'bonusCards',
    sign: 'positive',
    isVisible: () => true,
    usesPlacementAssistant: () => false,
  },
  {
    key: 'roundGoals',
    sign: 'positive',
    isVisible: () => true,
    usesPlacementAssistant: (exp) => exp.endOfRoundType === 'MAJORITY_OF_TARGETED_ITEM',
  },
  {
    key: 'eggs',
    sign: 'positive',
    isVisible: () => true,
    usesPlacementAssistant: () => false,
  },
  {
    key: 'foodOnCards',
    sign: 'positive',
    isVisible: () => true,
    usesPlacementAssistant: () => false,
  },
  {
    key: 'tuckedCards',
    sign: 'positive',
    isVisible: () => true,
    usesPlacementAssistant: () => false,
  },
  {
    key: 'nectar',
    sign: 'positive',
    isVisible: (exp) => exp.oceania,
    usesPlacementAssistant: (exp) => exp.oceania,
  },
  {
    key: 'hummingbirds',
    sign: 'both',
    isVisible: (exp) => exp.americas,
    usesPlacementAssistant: () => false,
  },
  {
    key: 'duetTokens',
    sign: 'positive',
    isVisible: (exp) => exp.duetMode || exp.endOfRoundType === 'DUET_MODE_ASIA_EXTENSION',
    usesPlacementAssistant: () => false,
  },
] as const;

export function isFlockModeForPlayerCount(playerCount: number): boolean {
  return playerCount >= FLOCK_MODE_MIN_PLAYERS;
}

export function getAllowedEndOfRoundTypes(playerCount: number): EndOfRoundType[] {
  const types: EndOfRoundType[] = [];
  if (playerCount === 2) {
    types.push('DUET_MODE_ASIA_EXTENSION');
  }
  types.push('MAJORITY_OF_TARGETED_ITEM', 'ONE_POINT_PER_TARGETED_ITEM');
  return types;
}

export function resolveExpansionsConfig(
  playerCount: number,
  options: {
    oceania: boolean;
    americas: boolean;
    endOfRoundType: EndOfRoundType;
  }
): MatchExpansionsConfig {
  const allowed = getAllowedEndOfRoundTypes(playerCount);
  const endOfRoundType = allowed.includes(options.endOfRoundType)
    ? options.endOfRoundType
    : 'ONE_POINT_PER_TARGETED_ITEM';

  return {
    oceania: Boolean(options.oceania),
    americas: Boolean(options.americas),
    duetMode: playerCount === 2 && endOfRoundType === 'DUET_MODE_ASIA_EXTENSION',
    flockMode: isFlockModeForPlayerCount(playerCount),
    endOfRoundType,
  };
}

/**
 * Exact EditTextChangeListener sanitization from WingScore v2.2.2:
 * - 'positive': only digits (\d*)
 * - 'both' (hummingbirds): optional leading '-' + digits (-?\d*), max 4 chars
 */
export function sanitizeScoreInput(raw: string, sign: ScoreInputSign): string {
  const trimmed = raw.replace(/\s+/g, '');
  if (!trimmed) return '';

  if (sign === 'both') {
    const match = trimmed.match(/^-?\d*/);
    const cleaned = match ? match[0] : '';
    return cleaned.slice(0, MAX_SIGNED_INPUT_LENGTH);
  }

  const match = trimmed.match(/^\d*/);
  const cleaned = match ? match[0] : '';
  return cleaned.slice(0, 4);
}

/**
 * Exact EditTextHelper focus-loss rule: a lone '-' becomes '0'.
 */
export function finalizeScoreInputOnBlur(raw: string): string {
  return raw.trim() === '-' ? '0' : raw.trim();
}

export function parseScoreInt(raw: string | number | null | undefined): number {
  if (raw === null || raw === undefined) return 0;
  if (typeof raw === 'number') return Number.isFinite(raw) ? Math.trunc(raw) : 0;
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '-') return 0;
  const parsed = Number.parseInt(trimmed, 10);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function createEmptyDraftScore(): DraftPlayerScoreInput {
  return {
    feathers: '',
    bonusCards: '',
    roundGoals: '',
    eggs: '',
    foodOnCards: '',
    tuckedCards: '',
    nectar: '',
    hummingbirds: '',
    duetTokens: '',
    tieBreaker: '',
  };
}

export function draftFromPlayerScore(score: PlayerMatchScore): DraftPlayerScoreInput {
  return {
    feathers: String(score.feathers),
    bonusCards: String(score.bonusCards),
    roundGoals: String(score.roundGoals),
    eggs: String(score.eggs),
    foodOnCards: String(score.foodOnCards),
    tuckedCards: String(score.tuckedCards),
    nectar: score.nectar !== null ? String(score.nectar) : '',
    hummingbirds: score.hummingbirds !== null ? String(score.hummingbirds) : '',
    duetTokens: score.duetTokens !== null ? String(score.duetTokens) : '',
    tieBreaker: String(score.tieBreaker),
    nectarPlacements: score.nectarPlacements ? { ...score.nectarPlacements } : undefined,
    roundGoalPlacements: score.roundGoalPlacements ? { ...score.roundGoalPlacements } : undefined,
  };
}

export function calculatePlayerTotal(
  score: Omit<PlayerMatchScore, 'total' | 'placement'>,
  expansions: MatchExpansionsConfig
): number {
  let sum =
    score.feathers +
    score.bonusCards +
    score.roundGoals +
    score.eggs +
    score.foodOnCards +
    score.tuckedCards;

  if (expansions.oceania && score.nectar !== null) {
    sum += score.nectar;
  }
  if (expansions.americas && score.hummingbirds !== null) {
    sum += score.hummingbirds;
  }
  if ((expansions.duetMode || expansions.endOfRoundType === 'DUET_MODE_ASIA_EXTENSION') && score.duetTokens !== null) {
    sum += score.duetTokens;
  }
  return sum;
}

export interface EvaluatedMatchResult {
  participants: PlayerMatchScore[];
  tieBreakerUsed: boolean;
}

/**
 * Exact sum, tiebreaker, and standard competition ranking (1, 2, 2, 4) algorithm
 * extracted from AbstractScoreSheetService.calculateSum() & calculatePlatzierung().
 */
export function evaluateMatchScores(
  participantIds: string[],
  drafts: Record<string, DraftPlayerScoreInput>,
  expansions: MatchExpansionsConfig
): EvaluatedMatchResult {
  const baseScores: PlayerMatchScore[] = participantIds.map((playerId) => {
    const d = drafts[playerId] ?? createEmptyDraftScore();
    const raw: Omit<PlayerMatchScore, 'total' | 'placement'> = {
      playerId,
      feathers: parseScoreInt(d.feathers),
      bonusCards: parseScoreInt(d.bonusCards),
      roundGoals: parseScoreInt(d.roundGoals),
      eggs: parseScoreInt(d.eggs),
      foodOnCards: parseScoreInt(d.foodOnCards),
      tuckedCards: parseScoreInt(d.tuckedCards),
      nectar: expansions.oceania ? parseScoreInt(d.nectar) : null,
      hummingbirds: expansions.americas ? parseScoreInt(d.hummingbirds) : null,
      duetTokens:
        expansions.duetMode || expansions.endOfRoundType === 'DUET_MODE_ASIA_EXTENSION'
          ? parseScoreInt(d.duetTokens)
          : null,
      tieBreaker: parseScoreInt(d.tieBreaker),
      nectarPlacements: d.nectarPlacements ? { ...d.nectarPlacements } : undefined,
      roundGoalPlacements: d.roundGoalPlacements ? { ...d.roundGoalPlacements } : undefined,
    };

    return {
      ...raw,
      total: calculatePlayerTotal(raw, expansions),
      placement: participantIds.length <= 1 ? -1 : 1,
    };
  });

  if (baseScores.length <= 1) {
    return { participants: baseScores, tieBreakerUsed: false };
  }

  // Sort copy descending by total, then descending by tieBreaker
  const sorted = [...baseScores].sort((a, b) => {
    const diffTotal = b.total - a.total;
    if (diffTotal !== 0) return diffTotal;
    return b.tieBreaker - a.tieBreaker;
  });

  let tieBreakerUsed = false;
  const placementByPlayerId = new Map<string, number>();

  placementByPlayerId.set(sorted[0].playerId, 1);
  let currentRank = 1;
  let tiedCount = 1;

  for (let i = 1; i < sorted.length; i++) {
    const curr = sorted[i];
    const prev = sorted[i - 1];
    if (curr.total < prev.total) {
      currentRank += tiedCount;
      tiedCount = 1;
    } else if (curr.total === prev.total && curr.tieBreaker < prev.tieBreaker) {
      currentRank += tiedCount;
      tiedCount = 1;
      tieBreakerUsed = true;
    } else {
      // Exact tie on both total and remaining food tokens -> shared rank
      tiedCount++;
    }
    placementByPlayerId.set(curr.playerId, currentRank);
  }

  const participants = baseScores.map((s) => ({
    ...s,
    placement: placementByPlayerId.get(s.playerId) ?? 1,
  }));

  return { participants, tieBreakerUsed };
}

/**
 * Computes a clean canonical expansion signature key for grouping/filtering statistics
 * by exact combination of expansions.
 */
export function getExpansionCombinationKey(
  exp: Pick<MatchExpansionsConfig, 'oceania' | 'americas' | 'duetMode' | 'flockMode'>
): string {
  const parts: string[] = [];
  if (exp.oceania) parts.push('oceania');
  if (exp.americas) parts.push('americas');
  if (exp.duetMode) parts.push('duet');
  if (exp.flockMode) parts.push('flock');
  return parts.length > 0 ? parts.join('+') : 'base';
}

export function formatExpansionCombinationLabel(comboKey: string): string {
  if (comboKey === 'base') return 'Juego base';
  const map: Record<string, string> = {
    oceania: 'Oceanía',
    americas: 'América',
    duet: 'Asia (Dúo)',
    flock: 'Asia (Bandada)',
  };
  return comboKey
    .split('+')
    .map((p) => map[p] ?? p)
    .join(' + ');
}
