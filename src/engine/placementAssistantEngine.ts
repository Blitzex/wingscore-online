import { ES_STRINGS } from '../i18n/es';
import { FLOCK_MODE_MIN_PLAYERS } from './scoringEngine';

export interface PlacementOptionDef {
  index: number;
  label: string;
  points: number;
  isNoneOption?: boolean;
}

export interface PlacementBlockDef {
  blockIndex: number;
  title: string;
  options: readonly PlacementOptionDef[];
}

export type PlacementAssistantKind = 'roundGoalsStandard' | 'roundGoalsFlock' | 'nectar';

/**
 * Exact point tables extracted from:
 * - MajorityEndOfRoundScoreHandler.java (1-5 players)
 * - MajorityEndOfRoundScoreFlockModeHandler.java (6-7 players)
 * - NektarTableRowHandler.java (Oceania habitats)
 */
const STANDARD_ROUND_BLOCKS: readonly PlacementBlockDef[] = [
  {
    blockIndex: 0,
    title: ES_STRINGS.rounds.r1,
    options: [
      { index: 0, label: '1.º', points: 4 },
      { index: 1, label: '2.º', points: 1 },
      { index: 2, label: '3.º', points: 0 },
      { index: 3, label: ES_STRINGS.placement.none, points: 0, isNoneOption: true },
    ],
  },
  {
    blockIndex: 1,
    title: ES_STRINGS.rounds.r2,
    options: [
      { index: 0, label: '1.º', points: 5 },
      { index: 1, label: '2.º', points: 2 },
      { index: 2, label: '3.º', points: 1 },
      { index: 3, label: ES_STRINGS.placement.none, points: 0, isNoneOption: true },
    ],
  },
  {
    blockIndex: 2,
    title: ES_STRINGS.rounds.r3,
    options: [
      { index: 0, label: '1.º', points: 6 },
      { index: 1, label: '2.º', points: 3 },
      { index: 2, label: '3.º', points: 2 },
      { index: 3, label: ES_STRINGS.placement.none, points: 0, isNoneOption: true },
    ],
  },
  {
    blockIndex: 3,
    title: ES_STRINGS.rounds.r4,
    options: [
      { index: 0, label: '1.º', points: 7 },
      { index: 1, label: '2.º', points: 4 },
      { index: 2, label: '3.º', points: 3 },
      { index: 3, label: ES_STRINGS.placement.none, points: 0, isNoneOption: true },
    ],
  },
];

const FLOCK_ROUND_BLOCKS: readonly PlacementBlockDef[] = [
  {
    blockIndex: 0,
    title: ES_STRINGS.rounds.r1,
    options: [
      { index: 0, label: '1.º', points: 5 },
      { index: 1, label: '2.º', points: 2 },
      { index: 2, label: '3.º', points: 1 },
      { index: 3, label: '4.º', points: 0 },
      { index: 4, label: '5.º', points: 0 },
      { index: 5, label: ES_STRINGS.placement.none, points: 0, isNoneOption: true },
    ],
  },
  {
    blockIndex: 1,
    title: ES_STRINGS.rounds.r2,
    options: [
      { index: 0, label: '1.º', points: 6 },
      { index: 1, label: '2.º', points: 3 },
      { index: 2, label: '3.º', points: 2 },
      { index: 3, label: '4.º', points: 1 },
      { index: 4, label: '5.º', points: 0 },
      { index: 5, label: ES_STRINGS.placement.none, points: 0, isNoneOption: true },
    ],
  },
  {
    blockIndex: 2,
    title: ES_STRINGS.rounds.r3,
    options: [
      { index: 0, label: '1.º', points: 7 },
      { index: 1, label: '2.º', points: 4 },
      { index: 2, label: '3.º', points: 3 },
      { index: 3, label: '4.º', points: 2 },
      { index: 4, label: '5.º', points: 1 },
      { index: 5, label: ES_STRINGS.placement.none, points: 0, isNoneOption: true },
    ],
  },
  {
    blockIndex: 3,
    title: ES_STRINGS.rounds.r4,
    options: [
      { index: 0, label: '1.º', points: 8 },
      { index: 1, label: '2.º', points: 5 },
      { index: 2, label: '3.º', points: 4 },
      { index: 3, label: '4.º', points: 3 },
      { index: 4, label: '5.º', points: 2 },
      { index: 5, label: ES_STRINGS.placement.none, points: 0, isNoneOption: true },
    ],
  },
];

const NECTAR_OPTIONS: readonly PlacementOptionDef[] = [
  { index: 0, label: '1.º', points: 5 },
  { index: 1, label: '2.º', points: 2 },
  { index: 2, label: ES_STRINGS.placement.none, points: 0, isNoneOption: true },
];

const NECTAR_BLOCKS: readonly PlacementBlockDef[] = [
  { blockIndex: 0, title: ES_STRINGS.habitats.forest, options: NECTAR_OPTIONS },
  { blockIndex: 1, title: ES_STRINGS.habitats.grassland, options: NECTAR_OPTIONS },
  { blockIndex: 2, title: ES_STRINGS.habitats.wetland, options: NECTAR_OPTIONS },
];

export function getPlacementBlocks(kind: PlacementAssistantKind): readonly PlacementBlockDef[] {
  switch (kind) {
    case 'roundGoalsStandard':
      return STANDARD_ROUND_BLOCKS;
    case 'roundGoalsFlock':
      return FLOCK_ROUND_BLOCKS;
    case 'nectar':
      return NECTAR_BLOCKS;
  }
}

/**
 * Selections map: blockIndex -> playerId -> optionIndex
 */
export type PlacementSelections = Record<number, Record<string, number>>;

export function getPlayerOptionIndex(
  selections: PlacementSelections,
  block: PlacementBlockDef,
  playerId: string
): number {
  const idx = selections[block.blockIndex]?.[playerId];
  if (typeof idx === 'number' && idx >= 0 && idx < block.options.length) {
    return idx;
  }
  return block.options.length - 1; // default: "Sin puntos"
}

/**
 * Computes which option indices are disabled for a given player in a block.
 * Matches PlacementPointsFragment.disableAllInvalidOptions():
 * - In Flock Mode (>=6 players), no options are disabled.
 * - Otherwise, if k > 1 players share placement p (excluding the last "Sin puntos" option),
 *   options p+1 .. p+k-1 (excluding "Sin puntos") are disabled for all players NOT in that tied group.
 */
export function getDisabledOptionsForPlayer(
  kind: PlacementAssistantKind,
  blockIndex: number,
  playerIds: string[],
  selections: PlacementSelections,
  targetPlayerId: string
): Set<number> {
  const disabled = new Set<number>();
  if (playerIds.length >= FLOCK_MODE_MIN_PLAYERS || kind === 'roundGoalsFlock') {
    return disabled;
  }

  const block = getPlacementBlocks(kind)[blockIndex];
  if (!block) return disabled;

  const noneIdx = block.options.length - 1;
  const groups = new Map<number, string[]>();
  for (const pid of playerIds) {
    const optIdx = getPlayerOptionIndex(selections, block, pid);
    const list = groups.get(optIdx) ?? [];
    list.push(pid);
    groups.set(optIdx, list);
  }

  for (const [optIdx, groupPids] of groups.entries()) {
    if (groupPids.length > 1 && optIdx < noneIdx && !groupPids.includes(targetPlayerId)) {
      for (let offset = 1; offset < groupPids.length; offset++) {
        const blockedIdx = optIdx + offset;
        if (blockedIdx < noneIdx) {
          disabled.add(blockedIdx);
        }
      }
    }
  }

  return disabled;
}

export type PlacementCalculationResult =
  | {
      ok: true;
      pointsByPlayerId: Record<string, number>;
    }
  | {
      ok: false;
      errorTitle: string;
      errorMessage: string;
    };

/**
 * Exact point calculation matching PlacementPointsFragment.calculatePoints():
 * - Validates no player has a checked option that became disabled by a tie.
 * - Flock Mode (>=6 players): each player directly receives the points of their selected option.
 * - Standard (1-5 players): tied players at index p (group size k) split the sum of points
 *   from p to min(p+k, numOptions)-1 using integer floor division (Math.floor(sum / k)).
 */
export function calculatePlacementAssistantPoints(
  kind: PlacementAssistantKind,
  playerIds: string[],
  selections: PlacementSelections
): PlacementCalculationResult {
  const blocks = getPlacementBlocks(kind);
  const isFlock = playerIds.length >= FLOCK_MODE_MIN_PLAYERS || kind === 'roundGoalsFlock';

  // 1. Validate no player has selected an option disabled by another tie
  if (!isFlock) {
    for (const block of blocks) {
      for (const pid of playerIds) {
        const chosen = getPlayerOptionIndex(selections, block, pid);
        const disabled = getDisabledOptionsForPlayer(kind, block.blockIndex, playerIds, selections, pid);
        if (disabled.has(chosen)) {
          const maxOptions = Math.max(...blocks.map((b) => b.options.length));
          return {
            ok: false,
            errorTitle: ES_STRINGS.validation.invalidPlacementTitle,
            errorMessage:
              maxOptions > 3
                ? ES_STRINGS.validation.invalidPlacementMulti
                : ES_STRINGS.validation.invalidPlacementTwoPositions,
          };
        }
      }
    }
  }

  const pointsByPlayerId: Record<string, number> = {};
  for (const pid of playerIds) {
    pointsByPlayerId[pid] = 0;
  }

  // 2. Sum points across all blocks
  for (const block of blocks) {
    if (isFlock) {
      for (const pid of playerIds) {
        const chosen = getPlayerOptionIndex(selections, block, pid);
        pointsByPlayerId[pid] += block.options[chosen]?.points ?? 0;
      }
    } else {
      const groups = new Map<number, string[]>();
      for (const pid of playerIds) {
        const chosen = getPlayerOptionIndex(selections, block, pid);
        const list = groups.get(chosen) ?? [];
        list.push(pid);
        groups.set(chosen, list);
      }

      for (const [startIdx, groupPids] of groups.entries()) {
        let pool = 0;
        for (
          let count = 0, idx = startIdx;
          count < groupPids.length && idx < block.options.length;
          count++, idx++
        ) {
          pool += block.options[idx].points;
        }
        const sharedPoints = Math.floor(pool / groupPids.length);
        for (const pid of groupPids) {
          pointsByPlayerId[pid] += sharedPoints;
        }
      }
    }
  }

  return { ok: true, pointsByPlayerId };
}
