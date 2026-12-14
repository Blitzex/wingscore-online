import { describe, expect, it } from 'vitest';
import {
  computeCategoryBreakdown,
  computeExpansionCombinationSummaries,
  computeHeadToHead,
  computePlayerLeaderboard,
  DEFAULT_STATISTICS_FILTER,
  filterMatchesForStatistics,
} from '../src/engine/statsEngine';
import { createUnclaimedProfile } from '../src/engine/profileMergeEngine';
import type { MatchRecord, PlayerProfile } from '../src/types/wingscoreTypes';

function makeMatch(
  id: string,
  startedAt: string,
  exp: { oceania: boolean; americas: boolean; duetMode: boolean; flockMode?: boolean },
  scores: Array<{ playerId: string; feathers: number; nectar?: number | null; hummingbirds?: number | null; duetTokens?: number | null; placement: number }>
): MatchRecord {
  const numberOfPlayers = exp.flockMode ? 6 : scores.length;
  return {
    id,
    numberOfPlayers,
    startedAt,
    durationMinutes: 45,
    expansions: {
      oceania: exp.oceania,
      americas: exp.americas,
      duetMode: exp.duetMode,
      flockMode: Boolean(exp.flockMode),
      endOfRoundType: exp.duetMode ? 'DUET_MODE_ASIA_EXTENSION' : 'MAJORITY_OF_TARGETED_ITEM',
    },
    participants: scores.map((s) => {
      const total =
        s.feathers +
        (s.nectar ?? 0) +
        (s.hummingbirds ?? 0) +
        (s.duetTokens ?? 0);
      return {
        playerId: s.playerId,
        feathers: s.feathers,
        bonusCards: 0,
        roundGoals: 0,
        eggs: 0,
        foodOnCards: 0,
        tuckedCards: 0,
        nectar: s.nectar ?? null,
        hummingbirds: s.hummingbirds ?? null,
        duetTokens: s.duetTokens ?? null,
        tieBreaker: 0,
        total,
        placement: s.placement,
      };
    }),
    hostProfileId: scores[0].playerId,
    tieBreakerUsed: false,
    source: 'live',
    revision: 1,
    createdAt: 1000,
    updatedAt: 1000,
  };
}

describe('statsEngine — expansion combinations, leaderboard & head-to-head', () => {
  const profiles: Record<string, PlayerProfile> = {
    a: createUnclaimedProfile('Bird A', 'PLAYER_IMAGE_0', 1000, 'a'),
    b: createUnclaimedProfile('Bird B', 'PLAYER_IMAGE_1', 1000, 'b'),
  };

  const matches: MatchRecord[] = [
    makeMatch('m1', '2026-01-01T18:00:00', { oceania: false, americas: false, duetMode: false }, [
      { playerId: 'a', feathers: 70, placement: 1 },
      { playerId: 'b', feathers: 60, placement: 2 },
    ]),
    makeMatch('m2', '2026-01-02T18:00:00', { oceania: true, americas: false, duetMode: true }, [
      { playerId: 'a', feathers: 60, nectar: 10, duetTokens: 8, placement: 1 },
      { playerId: 'b', feathers: 55, nectar: 7, duetTokens: 5, placement: 2 },
    ]),
    makeMatch('m3', '2026-01-03T18:00:00', { oceania: true, americas: true, duetMode: true }, [
      { playerId: 'a', feathers: 50, nectar: 5, hummingbirds: -2, duetTokens: 4, placement: 2 },
      { playerId: 'b', feathers: 65, nectar: 10, hummingbirds: 14, duetTokens: 6, placement: 1 },
    ]),
  ];

  it('groups matches by exact expansion combinations and supports individual filters', () => {
    const combos = computeExpansionCombinationSummaries(matches);
    expect(combos.map((c) => c.combinationKey).sort()).toEqual([
      'base',
      'oceania+americas+duet',
      'oceania+duet',
    ]);

    const onlyAmericas = filterMatchesForStatistics(matches, {
      ...DEFAULT_STATISTICS_FILTER,
      americas: 'WITH_AMERICAS',
    });
    expect(onlyAmericas).toHaveLength(1);
    expect(onlyAmericas[0].id).toBe('m3');

    const onlyCombo = filterMatchesForStatistics(matches, {
      ...DEFAULT_STATISTICS_FILTER,
      combinationKey: 'oceania+duet',
    });
    expect(onlyCombo).toHaveLength(1);
    expect(onlyCombo[0].id).toBe('m2');
  });

  it('computes leaderboard metrics, streaks, category breakdown, and head-to-head accurately', () => {
    const board = computePlayerLeaderboard(matches, profiles);
    expect(board[0].profileId).toBe('a');
    expect(board[0].wins).toBe(2);
    expect(board[0].bestWinStreak).toBe(2);
    expect(board[0].currentWinStreak).toBe(0);
    expect(board[1].profileId).toBe('b');
    expect(board[1].wins).toBe(1);
    expect(board[1].currentWinStreak).toBe(1);

    const h2h = computeHeadToHead(matches, 'a', 'b');
    expect(h2h.sharedMatches).toBe(3);
    expect(h2h.playerAWins).toBe(2);
    expect(h2h.playerBWins).toBe(1);

    const breakdown = computeCategoryBreakdown(matches.flatMap((m) => m.participants));
    expect(breakdown.hummingbirds.count).toBe(2);
    expect(breakdown.hummingbirds.min).toBe(-2);
    expect(breakdown.hummingbirds.max).toBe(14);
    expect(breakdown.tieBreaker.percentageOfTotal).toBe(0);
  });
});
