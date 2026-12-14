import type {
  MatchRecord,
  PlayerMatchScore,
  PlayerProfile,
  ScoreCategoryKey,
} from '../types/wingscoreTypes';
import {
  formatExpansionCombinationLabel,
  getExpansionCombinationKey,
} from './scoringEngine';

export type OceaniaFilterOption = 'ALL' | 'WITH_OCEANIA' | 'WITHOUT_OCEANIA';
export type AmericasFilterOption = 'ALL' | 'WITH_AMERICAS' | 'WITHOUT_AMERICAS';
export type AsiaFilterOption = 'ALL' | 'DUET_MODE' | 'NORMAL_MODE' | 'FLOCK_MODE';
export type PlayerFilterMode = 'ALL_GAMES' | 'ONLY_SELECTED' | 'INCLUDES_SELECTED';

export interface StatisticsFilter {
  /** 'ALL' for global view, or an exact combination key like 'oceania+americas+duet' */
  combinationKey: 'ALL' | string;
  oceania: OceaniaFilterOption;
  asia: AsiaFilterOption;
  americas: AmericasFilterOption;
  playerFilterMode: PlayerFilterMode;
  selectedPlayerIds: string[];
  /** Optional filter by table size (e.g. 2, 3, 4, 5, 6, 7) or null for all */
  playerCountFilter: number | null;
}

export const DEFAULT_STATISTICS_FILTER: StatisticsFilter = {
  combinationKey: 'ALL',
  oceania: 'ALL',
  asia: 'ALL',
  americas: 'ALL',
  playerFilterMode: 'ALL_GAMES',
  selectedPlayerIds: [],
  playerCountFilter: null,
};

export interface CategoryAggregateStats {
  key: ScoreCategoryKey | 'tieBreaker' | 'total';
  count: number;
  average: number;
  min: number;
  max: number;
  /** Contribution percentage of total points (0 for tieBreaker, 100 for total) */
  percentageOfTotal: number;
}

export interface PlayerLeaderboardEntry {
  profileId: string;
  displayName: string;
  avatarId: string;
  isClaimed: boolean;
  gamesPlayed: number;
  multiplayerGames: number;
  wins: number;
  podiums: number;
  winRate: number;
  averageScore: number;
  bestScore: number;
  worstScore: number;
  currentWinStreak: number;
  bestWinStreak: number;
  placementCounts: Record<number, number>;
  categoryAverages: Record<ScoreCategoryKey, number | null>;
}

export interface ExpansionCombinationSummary {
  combinationKey: string;
  label: string;
  matchCount: number;
  averageScore: number;
  highestScore: number;
  highestScorePlayerId?: string;
}

export interface HeadToHeadSummary {
  playerAId: string;
  playerBId: string;
  sharedMatches: number;
  playerAWins: number;
  playerBWins: number;
  ties: number;
  playerAAvgScore: number;
  playerBAvgScore: number;
}

export interface ScoreTimelinePoint {
  matchId: string;
  startedAt: string;
  total: number;
  placement: number;
  numberOfPlayers: number;
  combinationKey: string;
}

export function filterMatchesForStatistics(
  matches: MatchRecord[],
  filter: StatisticsFilter
): MatchRecord[] {
  return matches.filter((m) => {
    if (filter.playerCountFilter !== null && m.numberOfPlayers !== filter.playerCountFilter) {
      return false;
    }

    if (filter.combinationKey !== 'ALL') {
      if (getExpansionCombinationKey(m.expansions) !== filter.combinationKey) {
        return false;
      }
    }

    if (filter.oceania === 'WITH_OCEANIA' && !m.expansions.oceania) return false;
    if (filter.oceania === 'WITHOUT_OCEANIA' && m.expansions.oceania) return false;

    if (filter.americas === 'WITH_AMERICAS' && !m.expansions.americas) return false;
    if (filter.americas === 'WITHOUT_AMERICAS' && m.expansions.americas) return false;

    if (filter.asia === 'DUET_MODE' && !m.expansions.duetMode) return false;
    if (filter.asia === 'FLOCK_MODE' && m.numberOfPlayers < 6) return false;
    if (filter.asia === 'NORMAL_MODE' && (m.expansions.duetMode || m.numberOfPlayers >= 6)) {
      return false;
    }

    if (filter.playerFilterMode !== 'ALL_GAMES' && filter.selectedPlayerIds.length > 0) {
      const matchPids = new Set(m.participants.map((p) => p.playerId));
      const allSelectedPresent = filter.selectedPlayerIds.every((pid) => matchPids.has(pid));
      if (!allSelectedPresent) return false;
      if (
        filter.playerFilterMode === 'ONLY_SELECTED' &&
        matchPids.size !== filter.selectedPlayerIds.length
      ) {
        return false;
      }
    }

    return true;
  });
}

/**
 * Discovers every exact expansion combination present across matches,
 * sorted by match count descending.
 */
export function computeExpansionCombinationSummaries(
  matches: MatchRecord[]
): ExpansionCombinationSummary[] {
  const buckets = new Map<string, MatchRecord[]>();
  for (const m of matches) {
    const key = getExpansionCombinationKey(m.expansions);
    const list = buckets.get(key) ?? [];
    list.push(m);
    buckets.set(key, list);
  }

  const summaries: ExpansionCombinationSummary[] = [];
  for (const [combinationKey, list] of buckets.entries()) {
    let scoreSum = 0;
    let scoreCount = 0;
    let highestScore = -Infinity;
    let highestScorePlayerId: string | undefined;

    for (const m of list) {
      for (const p of m.participants) {
        scoreSum += p.total;
        scoreCount++;
        if (p.total > highestScore) {
          highestScore = p.total;
          highestScorePlayerId = p.playerId;
        }
      }
    }

    summaries.push({
      combinationKey,
      label: formatExpansionCombinationLabel(combinationKey),
      matchCount: list.length,
      averageScore: scoreCount > 0 ? scoreSum / scoreCount : 0,
      highestScore: Number.isFinite(highestScore) ? highestScore : 0,
      highestScorePlayerId,
    });
  }

  return summaries.sort((a, b) => b.matchCount - a.matchCount || a.label.localeCompare(b.label, 'es'));
}

/**
 * Computes per-category average, min, max, and % contribution across a set of PlayerMatchScore rows.
 * Matches KategorieStatisticsModel.java semantics while cleanly ignoring null inactive-expansion cells
 * for expansion-specific averages.
 */
export function computeCategoryBreakdown(
  scores: PlayerMatchScore[]
): Record<ScoreCategoryKey | 'tieBreaker' | 'total', CategoryAggregateStats> {
  const keys: Array<ScoreCategoryKey | 'tieBreaker' | 'total'> = [
    'feathers',
    'bonusCards',
    'roundGoals',
    'eggs',
    'foodOnCards',
    'tuckedCards',
    'nectar',
    'hummingbirds',
    'duetTokens',
    'tieBreaker',
    'total',
  ];

  const totalAvg =
    scores.length > 0 ? scores.reduce((acc, s) => acc + s.total, 0) / scores.length : 0;

  const result = {} as Record<ScoreCategoryKey | 'tieBreaker' | 'total', CategoryAggregateStats>;

  for (const key of keys) {
    const values: number[] = [];
    for (const s of scores) {
      const v = s[key];
      if (typeof v === 'number' && Number.isFinite(v)) {
        values.push(v);
      }
    }

    if (values.length === 0) {
      result[key] = {
        key,
        count: 0,
        average: 0,
        min: 0,
        max: 0,
        percentageOfTotal: 0,
      };
      continue;
    }

    const sum = values.reduce((a, b) => a + b, 0);
    const avg = sum / values.length;
    const min = Math.min(...values);
    const max = Math.max(...values);

    // Contribution percentage against overall average (matching WingScore: 0% for tieBreaker, 100% for total)
    let percentageOfTotal = 0;
    if (key === 'total') {
      percentageOfTotal = 100;
    } else if (key !== 'tieBreaker' && totalAvg > 0) {
      const effectiveAvgAcrossAll = sum / scores.length;
      percentageOfTotal = (effectiveAvgAcrossAll * 100) / totalAvg;
    }

    result[key] = {
      key,
      count: values.length,
      average: avg,
      min,
      max,
      percentageOfTotal,
    };
  }

  return result;
}

/**
 * Builds the full player leaderboard sorted by wins DESC, winRate DESC, averageScore DESC.
 */
export function computePlayerLeaderboard(
  matches: MatchRecord[],
  profiles: Record<string, PlayerProfile>
): PlayerLeaderboardEntry[] {
  // Sort chronologically for accurate win streak calculation
  const chronological = [...matches].sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  const scoresByPlayer = new Map<string, Array<{ match: MatchRecord; score: PlayerMatchScore }>>();

  for (const m of chronological) {
    for (const p of m.participants) {
      const list = scoresByPlayer.get(p.playerId) ?? [];
      list.push({ match: m, score: p });
      scoresByPlayer.set(p.playerId, list);
    }
  }

  const entries: PlayerLeaderboardEntry[] = [];
  const catKeys: ScoreCategoryKey[] = [
    'feathers',
    'bonusCards',
    'roundGoals',
    'eggs',
    'foodOnCards',
    'tuckedCards',
    'nectar',
    'hummingbirds',
    'duetTokens',
  ];

  for (const [profileId, items] of scoresByPlayer.entries()) {
    const profile = profiles[profileId];
    const gamesPlayed = items.length;
    let multiplayerGames = 0;
    let wins = 0;
    let podiums = 0;
    let totalSum = 0;
    let bestScore = -Infinity;
    let worstScore = Infinity;
    let currentWinStreak = 0;
    let bestWinStreak = 0;
    const placementCounts: Record<number, number> = {};

    for (const { match, score } of items) {
      totalSum += score.total;
      if (score.total > bestScore) bestScore = score.total;
      if (score.total < worstScore) worstScore = score.total;

      if (match.numberOfPlayers >= 2 && score.placement > 0) {
        multiplayerGames++;
        placementCounts[score.placement] = (placementCounts[score.placement] ?? 0) + 1;
        if (score.placement === 1) {
          wins++;
          currentWinStreak++;
          if (currentWinStreak > bestWinStreak) bestWinStreak = currentWinStreak;
        } else {
          currentWinStreak = 0;
        }
        if (score.placement <= 3) {
          podiums++;
        }
      }
    }

    const breakdown = computeCategoryBreakdown(items.map((i) => i.score));
    const categoryAverages = {} as Record<ScoreCategoryKey, number | null>;
    for (const ck of catKeys) {
      categoryAverages[ck] = breakdown[ck].count > 0 ? breakdown[ck].average : null;
    }

    entries.push({
      profileId,
      displayName: profile?.displayName ?? profileId,
      avatarId: profile?.avatarId ?? 'PLAYER_IMAGE_0',
      isClaimed: profile?.status === 'claimed',
      gamesPlayed,
      multiplayerGames,
      wins,
      podiums,
      winRate: multiplayerGames > 0 ? (wins * 100) / multiplayerGames : 0,
      averageScore: gamesPlayed > 0 ? totalSum / gamesPlayed : 0,
      bestScore: Number.isFinite(bestScore) ? bestScore : 0,
      worstScore: Number.isFinite(worstScore) ? worstScore : 0,
      currentWinStreak,
      bestWinStreak,
      placementCounts,
      categoryAverages,
    });
  }

  return entries.sort(
    (a, b) =>
      b.wins - a.wins ||
      b.winRate - a.winRate ||
      b.averageScore - a.averageScore ||
      b.gamesPlayed - a.gamesPlayed
  );
}

/**
 * Computes head-to-head comparison between two players across all shared matches.
 */
export function computeHeadToHead(
  matches: MatchRecord[],
  playerAId: string,
  playerBId: string
): HeadToHeadSummary {
  let sharedMatches = 0;
  let playerAWins = 0;
  let playerBWins = 0;
  let ties = 0;
  let sumA = 0;
  let sumB = 0;

  for (const m of matches) {
    const a = m.participants.find((p) => p.playerId === playerAId);
    const b = m.participants.find((p) => p.playerId === playerBId);
    if (!a || !b) continue;

    sharedMatches++;
    sumA += a.total;
    sumB += b.total;

    if (a.total > b.total) {
      playerAWins++;
    } else if (b.total > a.total) {
      playerBWins++;
    } else if (a.tieBreaker > b.tieBreaker) {
      playerAWins++;
    } else if (b.tieBreaker > a.tieBreaker) {
      playerBWins++;
    } else {
      ties++;
    }
  }

  return {
    playerAId,
    playerBId,
    sharedMatches,
    playerAWins,
    playerBWins,
    ties,
    playerAAvgScore: sharedMatches > 0 ? sumA / sharedMatches : 0,
    playerBAvgScore: sharedMatches > 0 ? sumB / sharedMatches : 0,
  };
}

export function computePlayerScoreTimeline(
  matches: MatchRecord[],
  profileId: string
): ScoreTimelinePoint[] {
  return [...matches]
    .sort((a, b) => a.startedAt.localeCompare(b.startedAt))
    .map((m) => {
      const p = m.participants.find((part) => part.playerId === profileId);
      if (!p) return null;
      return {
        matchId: m.id,
        startedAt: m.startedAt,
        total: p.total,
        placement: p.placement,
        numberOfPlayers: m.numberOfPlayers,
        combinationKey: getExpansionCombinationKey(m.expansions),
      };
    })
    .filter((x): x is ScoreTimelinePoint => x !== null);
}
