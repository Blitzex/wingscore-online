import { describe, expect, it } from 'vitest';
import {
  createEmptyDraftScore,
  evaluateMatchScores,
  finalizeScoreInputOnBlur,
  getAllowedEndOfRoundTypes,
  getExpansionCombinationKey,
  resolveExpansionsConfig,
  sanitizeScoreInput,
} from '../src/engine/scoringEngine';
import {
  calculatePlacementAssistantPoints,
  getDisabledOptionsForPlayer,
  type PlacementSelections,
} from '../src/engine/placementAssistantEngine';

describe('scoringEngine — exact WingScore v2.2.2 rules', () => {
  it('enforces input sanitization for positive and signed (hummingbirds) categories', () => {
    expect(sanitizeScoreInput('45abc', 'positive')).toBe('45');
    expect(sanitizeScoreInput('-12', 'positive')).toBe('');
    expect(sanitizeScoreInput('-3', 'both')).toBe('-3');
    expect(sanitizeScoreInput('-12345', 'both')).toBe('-123');
    expect(finalizeScoreInputOnBlur('-')).toBe('0');
    expect(finalizeScoreInputOnBlur('-2')).toBe('-2');
  });

  it('restricts Duet Mode strictly to 2 players and auto-enables Flock Mode at 6-7 players', () => {
    expect(getAllowedEndOfRoundTypes(2)).toContain('DUET_MODE_ASIA_EXTENSION');
    expect(getAllowedEndOfRoundTypes(3)).not.toContain('DUET_MODE_ASIA_EXTENSION');

    const exp2 = resolveExpansionsConfig(2, {
      oceania: true,
      americas: true,
      endOfRoundType: 'DUET_MODE_ASIA_EXTENSION',
    });
    expect(exp2.duetMode).toBe(true);
    expect(exp2.flockMode).toBe(false);
    expect(getExpansionCombinationKey(exp2)).toBe('oceania+americas+duet');

    const exp6 = resolveExpansionsConfig(6, {
      oceania: true,
      americas: false,
      endOfRoundType: 'DUET_MODE_ASIA_EXTENSION',
    });
    expect(exp6.duetMode).toBe(false);
    expect(exp6.flockMode).toBe(true);
    expect(exp6.endOfRoundType).toBe('ONE_POINT_PER_TARGETED_ITEM');
    expect(getExpansionCombinationKey(exp6)).toBe('oceania+flock');
  });

  it('sums active categories including negative hummingbird points and excludes tieBreaker from total', () => {
    const exp = resolveExpansionsConfig(2, {
      oceania: true,
      americas: true,
      endOfRoundType: 'DUET_MODE_ASIA_EXTENSION',
    });

    const drafts = {
      p1: {
        ...createEmptyDraftScore(),
        feathers: '30',
        bonusCards: '8',
        roundGoals: '10',
        eggs: '5',
        foodOnCards: '2',
        tuckedCards: '4',
        nectar: '7',
        hummingbirds: '-3',
        duetTokens: '6',
        tieBreaker: '9',
      },
      p2: {
        ...createEmptyDraftScore(),
        feathers: '40',
        bonusCards: '5',
        roundGoals: '12',
        eggs: '4',
        foodOnCards: '1',
        tuckedCards: '2',
        nectar: '5',
        hummingbirds: '0',
        duetTokens: '0',
        tieBreaker: '1',
      },
    };

    // p1 = 30+8+10+5+2+4+7-3+6 = 69 (tieBreaker 9 excluded from total)
    // p2 = 40+5+12+4+1+2+5+0+0 = 69 (tieBreaker 1)
    const res = evaluateMatchScores(['p1', 'p2'], drafts, exp);
    expect(res.tieBreakerUsed).toBe(true);
    expect(res.participants[0].total).toBe(69);
    expect(res.participants[0].placement).toBe(1);
    expect(res.participants[1].total).toBe(69);
    expect(res.participants[1].placement).toBe(2);
  });

  it('applies standard competition ranking (1, 2, 2, 4) when total and tieBreaker are both tied', () => {
    const exp = resolveExpansionsConfig(4, {
      oceania: false,
      americas: false,
      endOfRoundType: 'MAJORITY_OF_TARGETED_ITEM',
    });

    const drafts = {
      p1: { ...createEmptyDraftScore(), feathers: '80', tieBreaker: '0' },
      p2: { ...createEmptyDraftScore(), feathers: '69', tieBreaker: '2' },
      p3: { ...createEmptyDraftScore(), feathers: '69', tieBreaker: '2' },
      p4: { ...createEmptyDraftScore(), feathers: '64', tieBreaker: '5' },
    };

    const res = evaluateMatchScores(['p1', 'p2', 'p3', 'p4'], drafts, exp);
    expect(res.tieBreakerUsed).toBe(false);
    expect(res.participants.map((p) => p.placement)).toEqual([1, 2, 2, 4]);
  });

  it('sets placement to -1 for solo 1-player games', () => {
    const exp = resolveExpansionsConfig(1, {
      oceania: false,
      americas: false,
      endOfRoundType: 'ONE_POINT_PER_TARGETED_ITEM',
    });
    const res = evaluateMatchScores(['solo'], { solo: { ...createEmptyDraftScore(), feathers: '55' } }, exp);
    expect(res.participants[0].total).toBe(55);
    expect(res.participants[0].placement).toBe(-1);
  });
});

describe('placementAssistantEngine — exact WingScore tie splitting & Flock mode', () => {
  it('computes Oceania nectar points with floor division on ties and disables skipped positions', () => {
    // 2 players tie for 1st in Forest -> (5+2)/2 = 3 pts each, 2nd place disabled for 3rd player
    const selections: PlacementSelections = {
      0: { p1: 0, p2: 0, p3: 2 }, // Forest: p1 & p2 1st, p3 none
      1: { p1: 0, p2: 1, p3: 1 }, // Grassland: p1 1st (5), p2 & p3 tie 2nd -> (2+0)/2 = 1 each
      2: { p1: 0, p2: 0, p3: 0 }, // Wetland: 3-way tie 1st -> (5+2+0)/3 = 2 each
    };

    const disabledForP3InForest = getDisabledOptionsForPlayer('nectar', 0, ['p1', 'p2', 'p3'], selections, 'p3');
    expect(disabledForP3InForest.has(1)).toBe(true); // 2nd place blocked

    const res = calculatePlacementAssistantPoints('nectar', ['p1', 'p2', 'p3'], selections);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.pointsByPlayerId).toEqual({
        p1: 3 + 5 + 2, // 10
        p2: 3 + 1 + 2, // 6
        p3: 0 + 1 + 2, // 3
      });
    }
  });

  it('rejects invalid placement selections when a player holds a position skipped by a tie', () => {
    // p1 & p2 tie for 1st in Forest, while p3 illegally selects 2nd
    const invalidSelections: PlacementSelections = {
      0: { p1: 0, p2: 0, p3: 1 },
      1: { p1: 2, p2: 2, p3: 2 },
      2: { p1: 2, p2: 2, p3: 2 },
    };
    const res = calculatePlacementAssistantPoints('nectar', ['p1', 'p2', 'p3'], invalidSelections);
    expect(res.ok).toBe(false);
  });

  it('computes standard green end-of-round goals across all 4 rounds (4/1/0, 5/2/1, 6/3/2, 7/4/3)', () => {
    const selections: PlacementSelections = {
      0: { p1: 0, p2: 1, p3: 2 }, // 4, 1, 0
      1: { p1: 0, p2: 0, p3: 2 }, // p1 & p2 tie 1st -> (5+2)/2=3; p3 gets 3rd -> 1
      2: { p1: 2, p2: 1, p3: 0 }, // 2, 3, 6
      3: { p1: 1, p2: 0, p3: 2 }, // 4, 7, 3
    };
    const res = calculatePlacementAssistantPoints('roundGoalsStandard', ['p1', 'p2', 'p3'], selections);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.pointsByPlayerId).toEqual({
        p1: 4 + 3 + 2 + 4, // 13
        p2: 1 + 3 + 3 + 7, // 14
        p3: 0 + 1 + 6 + 3, // 10
      });
    }
  });

  it('applies exact Flock Mode (6-7 players) rules: 5 scoring ranks and direct points without tie blocking', () => {
    const players = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'];
    const selections: PlacementSelections = {
      0: { p1: 0, p2: 0, p3: 1, p4: 2, p5: 3, p6: 4 }, // R1: 5, 5, 2, 1, 0, 0
      1: { p1: 0, p2: 1, p3: 2, p4: 3, p5: 4, p6: 5 }, // R2: 6, 3, 2, 1, 0, 0
      2: { p1: 0, p2: 1, p3: 2, p4: 3, p5: 4, p6: 5 }, // R3: 7, 4, 3, 2, 1, 0
      3: { p1: 0, p2: 1, p3: 2, p4: 3, p5: 4, p6: 5 }, // R4: 8, 5, 4, 3, 2, 0
    };
    const disabled = getDisabledOptionsForPlayer('roundGoalsFlock', 0, players, selections, 'p3');
    expect(disabled.size).toBe(0);

    const res = calculatePlacementAssistantPoints('roundGoalsFlock', players, selections);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.pointsByPlayerId.p1).toBe(5 + 6 + 7 + 8);
      expect(res.pointsByPlayerId.p2).toBe(5 + 3 + 4 + 5);
      expect(res.pointsByPlayerId.p5).toBe(0 + 0 + 1 + 2);
      expect(res.pointsByPlayerId.p6).toBe(0);
    }
  });
});
