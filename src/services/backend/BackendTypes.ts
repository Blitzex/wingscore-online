import type {
  BackendMode,
  GroupConfig,
  LiveMatchSession,
  MatchRecord,
  PlayerProfile,
} from '../../types/wingscoreTypes';

export type SyncConnectionState = 'offline' | 'connecting' | 'connected' | 'error';

export type SyncEnvelope =
  | { kind: 'group_config'; config: GroupConfig }
  | { kind: 'profile'; profile: PlayerProfile }
  | { kind: 'match'; match: MatchRecord }
  | { kind: 'live_match'; session: LiveMatchSession }
  | { kind: 'bulk_sync'; profiles: PlayerProfile[]; matches: MatchRecord[] };

export interface GroupSyncCallbacks {
  onStatusChange: (status: SyncConnectionState, message: string) => void;
  onGroupConfigReceived: (config: GroupConfig) => void;
  onProfileReceived: (profile: PlayerProfile) => void;
  onMatchReceived: (match: MatchRecord) => void;
  onLiveMatchReceived: (session: LiveMatchSession) => void;
}

export interface GroupSyncHandle {
  start: () => Promise<void>;
  stop: () => void;
  publishGroupConfig: (config: GroupConfig) => Promise<boolean>;
  publishProfile: (profile: PlayerProfile) => Promise<boolean>;
  publishMatch: (match: MatchRecord) => Promise<boolean>;
  publishLiveMatch: (session: LiveMatchSession) => Promise<boolean>;
  publishBulk: (profiles: PlayerProfile[], matches: MatchRecord[]) => Promise<boolean>;
  forceRefresh: () => void;
}

export interface WingScoreBackendProvider {
  readonly mode: BackendMode;
  createGroupSync: (
    inviteCode: string,
    memberId: string,
    callbacks: GroupSyncCallbacks
  ) => GroupSyncHandle;
}
