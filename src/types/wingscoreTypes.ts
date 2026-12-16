export type ThemeMode = 'dark' | 'light';

export type EndOfRoundType =
  | 'MAJORITY_OF_TARGETED_ITEM'
  | 'ONE_POINT_PER_TARGETED_ITEM'
  | 'DUET_MODE_ASIA_EXTENSION';

export type ScoreCategoryKey =
  | 'feathers'
  | 'bonusCards'
  | 'roundGoals'
  | 'eggs'
  | 'foodOnCards'
  | 'tuckedCards'
  | 'nectar'
  | 'hummingbirds'
  | 'duetTokens';

export type ScoreInputSign = 'positive' | 'both';

export type ProfileClaimStatus = 'unclaimed' | 'claimed';

/**
 * Unified player profile in the shared global database.
 * Each player exists as a single entity:
 * - 'unclaimed': created from an imported backup or manually in a match; accumulates matches until claimed.
 * - 'claimed': bound 1-to-1 to a real user account (ownerPublicKey), replacing display identity with no duplicates.
 */
export interface PlayerProfile {
  id: string;
  /** Current visible display name (replaced by account name once claimed). */
  displayName: string;
  /** Normalized name for lookup/uniqueness checks. */
  normalizedName: string;
  /** Bird avatar id ('PLAYER_IMAGE_0' .. 'PLAYER_IMAGE_32'). */
  avatarId: string;
  status: ProfileClaimStatus;
  /** Cryptographic owner public key when claimed (exclusive 1-to-1 lock). */
  ownerPublicKey?: string;
  /** Timestamp when claimed by the real account. */
  claimedAt?: number;
  /** Previous display name before claiming (kept strictly for admin undo/audit, NEVER shown in UI lists). */
  preClaimDisplayName?: string;
  /** Previous avatar before claiming (kept strictly for admin undo/audit). */
  preClaimAvatarId?: string;
  /** List of merged legacy profile IDs for audit & admin recovery. */
  mergedFromIds?: string[];
  /** Profile ID of the user who originally created or imported this profile. */
  createdByProfileId?: string;
  createdAt: number;
  updatedAt: number;
  /** Synced deletion tombstone so relays and remote seed never resurrect a deleted profile. */
  deleted?: boolean;
  deletedAt?: number;
}

/**
 * Local real user account credentials stored on this device.
 */
export interface LocalUserAccount {
  profileId: string;
  displayName: string;
  avatarId: string;
  ownerPublicKey: string;
  recoveryKey: string;
  isAdmin: boolean;
  createdAt: number;
}

/**
 * Raw score breakdown for one player in one match.
 * Follows the exact audited WingScore schema:
 * - Numeric string fields or integers; null means expansion inactive.
 * - hummingbirds can be negative (e.g. -2, -3).
 */
export interface PlayerMatchScore {
  playerId: string;
  feathers: number;
  bonusCards: number;
  roundGoals: number;
  eggs: number;
  foodOnCards: number;
  tuckedCards: number;
  /** Oceania expansion spent nectar points (null when Oceania is inactive). */
  nectar: number | null;
  /** Americas expansion hummingbird points — allows negative values (null when Americas is inactive). */
  hummingbirds: number | null;
  /** Asia expansion Duet mode tokens in largest contiguous group (null when Duet mode is inactive). */
  duetTokens: number | null;
  /** Remaining food tokens — excluded from total, used strictly as tiebreaker. */
  tieBreaker: number;
  /** Computed sum of all active scoring categories (excluding tieBreaker). */
  total: number;
  /** Standard competition ranking (1, 2, 2, 4...) or -1 for 1-player solo matches. */
  placement: number;
  /** Optional placement breakdown persisted for interactive assistants. */
  nectarPlacements?: Record<number, number>;
  roundGoalPlacements?: Record<number, number>;
}

export interface MatchExpansionsConfig {
  oceania: boolean;
  americas: boolean;
  duetMode: boolean;
  flockMode: boolean;
  endOfRoundType: EndOfRoundType;
}

export interface MatchRecord {
  id: string;
  /** Original number of players at the table (1..7). May exceed participants.length for imported matches with deleted players. */
  numberOfPlayers: number;
  /** ISO-8601 local timestamp (e.g. '2026-08-29T13:08:04'). */
  startedAt: string;
  /** Match duration in minutes. */
  durationMinutes: number;
  expansions: MatchExpansionsConfig;
  participants: PlayerMatchScore[];
  /** Profile ID of the host/creator who recorded or last edited this match. */
  hostProfileId: string;
  /** Whether tieBreaker resolved at least one score tie. */
  tieBreakerUsed: boolean;
  /** Import source provenance (e.g. 'wingscore_db', 'wingscore_json', 'live'). */
  source: 'live' | 'wingscore_db' | 'wingscore_json';
  /** Revision counter for propagating host edits cleanly across linked participants. */
  revision: number;
  /** Profile ID of the user who originally created or imported this profile. */
  createdByProfileId?: string;
  createdAt: number;
  updatedAt: number;
  /** Synced deletion tombstone so relays and remote seed never resurrect a deleted match. */
  deleted?: boolean;
  deletedAt?: number;
}

/**
 * Real-time match session synced to all linked participants while only activeRecorderProfileId can edit.
 */
export interface LiveMatchSession {
  matchId: string;
  hostProfileId: string;
  activeRecorderProfileId: string;
  startedAt: string;
  expansions: MatchExpansionsConfig;
  participantIds: string[];
  /** Editable draft strings per player so intermediate typing (including '-' for hummingbirds) is preserved. */
  draftScores: Record<string, DraftPlayerScoreInput>;
  status: 'active' | 'finished' | 'cancelled';
  revision: number;
  updatedAt: number;
}

export interface DraftPlayerScoreInput {
  feathers: string;
  bonusCards: string;
  roundGoals: string;
  eggs: string;
  foodOnCards: string;
  tuckedCards: string;
  nectar: string;
  hummingbirds: string;
  duetTokens: string;
  tieBreaker: string;
  nectarPlacements?: Record<number, number>;
  roundGoalPlacements?: Record<number, number>;
}

/**
 * Group administration and global mode configuration.
 * Controls the master switch allowing clean transition from global group mode to future friends mode.
 */
export interface GroupConfig {
  /** Master switch: true = shared global database for the group; false = friends-only visibility mode. */
  globalModeEnabled: boolean;
  /** Group invitation code / PIN required on signup (normalized uppercase). */
  inviteCode: string;
  /** Admin profile public key allowed to issue admin overrides. */
  adminPublicKey?: string;
  updatedAt: number;
  revision: number;
}

export interface TutorialCompletionRecord {
  completedVersion: string;
  seenStepIds: string[];
  updatedAt: number;
}

export type BackendMode = 'relay' | 'custom_server';

export interface AppSettings {
  themeMode: ThemeMode;
  defaultOceania: boolean;
  defaultAmericas: boolean;
  defaultEndOfRoundType: EndOfRoundType;
  showCategoryRuleHints: boolean;
  updateSourceUrl: string;
  backendMode: BackendMode;
  customBackendUrl: string;
  /** Legacy hidden profile IDs (kept for backward-compatible migration into myVisibleProfileIds). */
  hiddenProfileIds: string[];
  /**
   * Local per-user opt-in list of profiles visible in Inicio & default Rankings.
   * null = uninitialized (migrated cleanly on upgrade); string[] = explicit visible list.
   */
  myVisibleProfileIds: string[] | null;
  /**
   * Local per-user list of profiles belonging to this user's own circle
   * (profiles created manually, imported/mapped by this user, or from their own imports).
   * Used to keep the user's personally hidden profiles strictly separate from other users' profiles.
   */
  myOwnedProfileIds: string[] | null;
  featureFlags: {
    showDeveloperCredits: boolean;
    enableFriendsModePreview: boolean;
  };
}

export interface PendingSyncMutation {
  id: string;
  kind: 'upsert_match' | 'upsert_profile' | 'update_group_config' | 'live_match';
  entityId: string;
  createdAt: number;
}

export interface PersistedAppState {
  schemaVersion: number;
  localAccount: LocalUserAccount | null;
  groupConfig: GroupConfig;
  /** Single source of truth for all profiles (claimed and unclaimed). */
  profiles: Record<string, PlayerProfile>;
  /** Single source of truth for all matches (imported, live, offline). */
  matches: Record<string, MatchRecord>;
  /** Active real-time match sessions visible to linked participants. */
  liveMatches: Record<string, LiveMatchSession>;
  /** Future-ready friends list (used cleanly when globalModeEnabled is switched off). */
  friendProfileIds: string[];
  /** Offline-first sync queue flushed automatically when connectivity returns. */
  pendingSyncQueue: PendingSyncMutation[];
  tutorialProgress: Record<string, TutorialCompletionRecord>;
  settings: AppSettings;
  lastSyncedAt: number | null;
}

/**
 * Parsed intermediate representation from an imported WingScore .db or WingScore Online .json file,
 * before the mandatory 1-to-1 player mapping step.
 */
export interface ImportedRawPlayer {
  sourceId: string;
  name: string;
  avatarId: string;
  matchCount: number;
}

export interface ImportedRawMatch {
  sourceMatchId: string;
  numberOfPlayers: number;
  startedAt: string;
  durationMinutes: number;
  expansions: MatchExpansionsConfig;
  participants: PlayerMatchScore[];
}

export interface ImportedDatasetBundle {
  format: 'wingscore_db' | 'wingscore_json';
  sourceFileName: string;
  dbVersion?: number;
  players: ImportedRawPlayer[];
  matches: ImportedRawMatch[];
  warnings: string[];
}

export interface WingScoreOnlineJsonBackup {
  app: 'wingscore-online';
  schemaVersion: number;
  exportedAt: string;
  profiles: PlayerProfile[];
  matches: MatchRecord[];
}
