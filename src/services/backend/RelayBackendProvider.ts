import { finalizeEvent, verifyEvent, type Event as NostrEvent } from 'nostr-tools';
import {
  decryptGroupPayload,
  deriveGroupChannelSecrets,
  encryptGroupPayload,
  type GroupChannelSecrets,
} from '../../sync/groupCrypto';
import type {
  GroupConfig,
  LiveMatchSession,
  MatchRecord,
  PlayerProfile,
} from '../../types/wingscoreTypes';
import type {
  GroupSyncCallbacks,
  GroupSyncHandle,
  SyncEnvelope,
  WingScoreBackendProvider,
} from './BackendTypes';

export const DEFAULT_WINGSCORE_RELAYS = [
  'wss://relay.damus.io',
  'wss://nos.lol',
  'wss://relay.primal.net',
];

interface RelaySlot {
  url: string;
  ws: WebSocket | null;
  connected: boolean;
  reconnectTimer: ReturnType<typeof setTimeout> | null;
  backoffMs: number;
}

/**
 * Zero-cost, zero-external-account, end-to-end encrypted real-time sync provider
 * using NIP-33 Parameterized Replaceable Events (kind: 30078) over redundant public relays.
 * Inherited directly from TradeSync PG's InstantRoomSyncClient architecture with:
 * - Strict AES-256-GCM encryption derived from the private group invite code.
 * - Automatic battery pause 12s after backgrounding (0% background polling drain).
 * - Automatic offline queue flush when connectivity returns.
 */
class RelayGroupSyncHandle implements GroupSyncHandle {
  private inviteCode: string;
  private memberId: string;
  private callbacks: GroupSyncCallbacks;
  private relayUrls: string[];
  private secrets: GroupChannelSecrets | null = null;
  private slots: RelaySlot[] = [];
  private disposed = false;
  private paused = false;
  private pauseTimer: ReturnType<typeof setTimeout> | null = null;
  private visibilityListener: (() => void) | null = null;
  private seenEventIds = new Set<string>();
  private queuedEvents: NostrEvent[] = [];
  private subCounter = 0;

  constructor(
    inviteCode: string,
    memberId: string,
    callbacks: GroupSyncCallbacks,
    relayUrls: string[] = DEFAULT_WINGSCORE_RELAYS
  ) {
    this.inviteCode = inviteCode;
    this.memberId = memberId;
    this.callbacks = callbacks;
    this.relayUrls = relayUrls;
  }

  public async start(): Promise<void> {
    this.disposed = false;
    if (
      typeof WebSocket === 'undefined' ||
      (typeof import.meta !== 'undefined' &&
        (import.meta as unknown as { env?: { MODE?: string } }).env?.MODE === 'test')
    ) {
      this.callbacks.onStatusChange('offline', 'Modo local / sin red');
      return;
    }

    this.callbacks.onStatusChange('connecting', 'Conectando con el grupo...');
    try {
      this.secrets = await deriveGroupChannelSecrets(this.inviteCode, this.memberId);
    } catch {
      this.callbacks.onStatusChange('error', 'No se pudo inicializar el cifrado del grupo');
      return;
    }

    if (this.disposed) return;

    this.slots = this.relayUrls.map((url) => ({
      url,
      ws: null,
      connected: false,
      reconnectTimer: null,
      backoffMs: 2000,
    }));

    for (const slot of this.slots) {
      this.connectSlot(slot);
    }

    if (typeof document !== 'undefined' && !this.visibilityListener) {
      this.visibilityListener = () => {
        if (this.disposed) return;
        if (document.hidden) {
          if (!this.pauseTimer) {
            this.pauseTimer = setTimeout(() => {
              this.pauseTimer = null;
              if (!this.disposed && document.hidden) {
                this.pauseConnections();
              }
            }, 12_000);
          }
        } else {
          if (this.pauseTimer) {
            clearTimeout(this.pauseTimer);
            this.pauseTimer = null;
          }
          if (this.paused) {
            this.resumeConnections();
          } else {
            this.forceRefresh();
          }
        }
      };
      document.addEventListener('visibilitychange', this.visibilityListener);
    }
  }

  public stop(): void {
    this.disposed = true;
    this.paused = false;
    if (this.pauseTimer) {
      clearTimeout(this.pauseTimer);
      this.pauseTimer = null;
    }
    if (typeof document !== 'undefined' && this.visibilityListener) {
      document.removeEventListener('visibilitychange', this.visibilityListener);
      this.visibilityListener = null;
    }
    for (const slot of this.slots) {
      if (slot.reconnectTimer) {
        clearTimeout(slot.reconnectTimer);
        slot.reconnectTimer = null;
      }
      if (slot.ws) {
        try {
          slot.ws.close();
        } catch {
          // ignore
        }
        slot.ws = null;
      }
      slot.connected = false;
    }
  }

  public forceRefresh(): void {
    if (this.disposed || !this.secrets) return;
    for (const slot of this.slots) {
      if (slot.connected && slot.ws) {
        this.subscribeSlot(slot);
      } else if (!slot.ws && !this.paused) {
        this.connectSlot(slot);
      }
    }
  }

  public async publishGroupConfig(config: GroupConfig): Promise<boolean> {
    return this.publishEnvelope('config', { kind: 'group_config', config });
  }

  public async publishProfile(profile: PlayerProfile): Promise<boolean> {
    return this.publishEnvelope(`prof:${profile.id}`, { kind: 'profile', profile });
  }

  public async publishMatch(match: MatchRecord): Promise<boolean> {
    return this.publishEnvelope(`match:${match.id}`, { kind: 'match', match });
  }

  public async publishLiveMatch(session: LiveMatchSession): Promise<boolean> {
    return this.publishEnvelope(`live:${session.matchId}`, { kind: 'live_match', session });
  }

  public async publishBulk(profiles: PlayerProfile[], matches: MatchRecord[]): Promise<boolean> {
    // Chunk bulk imports so individual relay events stay well under relay size limits (~64KB)
    const BATCH_SIZE = 20;
    let allSent = true;
    for (let i = 0; i < profiles.length; i += BATCH_SIZE) {
      const slice = profiles.slice(i, i + BATCH_SIZE);
      const ok = await this.publishEnvelope(`bulk-p:${Date.now()}-${i}`, {
        kind: 'bulk_sync',
        profiles: slice,
        matches: [],
      });
      if (!ok) allSent = false;
    }
    for (let i = 0; i < matches.length; i += BATCH_SIZE) {
      const slice = matches.slice(i, i + BATCH_SIZE);
      const ok = await this.publishEnvelope(`bulk-m:${Date.now()}-${i}`, {
        kind: 'bulk_sync',
        profiles: [],
        matches: slice,
      });
      if (!ok) allSent = false;
    }
    return allSent;
  }

  private async publishEnvelope(dSuffix: string, envelope: SyncEnvelope): Promise<boolean> {
    if (!this.secrets) {
      try {
        this.secrets = await deriveGroupChannelSecrets(this.inviteCode, this.memberId);
      } catch {
        return false;
      }
    }

    const encrypted = await encryptGroupPayload(this.secrets.aesKey, envelope);
    const dTag = `${this.secrets.channelTag}:${dSuffix}`;
    const event = finalizeEvent(
      {
        kind: 30078,
        created_at: Math.floor(Date.now() / 1000),
        tags: [
          ['d', dTag],
          ['t', this.secrets.channelTag],
        ],
        content: encrypted,
      },
      this.secrets.signingPrivKey
    );

    this.seenEventIds.add(event.id);
    const sent = this.broadcastEvent(event);
    if (!sent) {
      // Queue for automatic retry when connection resumes
      this.queuedEvents.push(event);
      if (this.queuedEvents.length > 120) {
        this.queuedEvents.shift();
      }
    }
    return sent;
  }

  private broadcastEvent(event: NostrEvent): boolean {
    let sentCount = 0;
    const frame = JSON.stringify(['EVENT', event]);
    for (const slot of this.slots) {
      if (slot.connected && slot.ws && slot.ws.readyState === WebSocket.OPEN) {
        try {
          slot.ws.send(frame);
          sentCount++;
        } catch {
          // ignore individual socket failure
        }
      }
    }
    return sentCount > 0;
  }

  private pauseConnections(): void {
    this.paused = true;
    for (const slot of this.slots) {
      if (slot.reconnectTimer) {
        clearTimeout(slot.reconnectTimer);
        slot.reconnectTimer = null;
      }
      if (slot.ws) {
        try {
          slot.ws.close();
        } catch {
          // ignore
        }
        slot.ws = null;
      }
      slot.connected = false;
    }
  }

  private resumeConnections(): void {
    this.paused = false;
    for (const slot of this.slots) {
      slot.backoffMs = 2000;
      if (!slot.ws && !slot.reconnectTimer) {
        this.connectSlot(slot);
      }
    }
  }

  private connectSlot(slot: RelaySlot): void {
    if (this.disposed || this.paused) return;
    try {
      const ws = new WebSocket(slot.url);
      slot.ws = ws;

      ws.onopen = () => {
        if (this.disposed) {
          ws.close();
          return;
        }
        slot.connected = true;
        slot.backoffMs = 2000;
        this.emitConnectionStatus();
        this.subscribeSlot(slot);

        // Flush any queued offline events
        if (this.queuedEvents.length > 0) {
          const pending = [...this.queuedEvents];
          this.queuedEvents = [];
          for (const ev of pending) {
            try {
              ws.send(JSON.stringify(['EVENT', ev]));
            } catch {
              this.queuedEvents.push(ev);
            }
          }
        }
      };

      ws.onmessage = (ev) => {
        void this.handleRelayMessage(String(ev.data ?? ''));
      };

      ws.onclose = () => {
        slot.connected = false;
        slot.ws = null;
        this.emitConnectionStatus();
        this.scheduleReconnect(slot);
      };

      ws.onerror = () => {
        slot.connected = false;
      };
    } catch {
      this.scheduleReconnect(slot);
    }
  }

  private scheduleReconnect(slot: RelaySlot): void {
    if (this.disposed || this.paused || slot.reconnectTimer) return;
    slot.reconnectTimer = setTimeout(() => {
      slot.reconnectTimer = null;
      slot.backoffMs = Math.min(slot.backoffMs * 2, 30_000);
      this.connectSlot(slot);
    }, slot.backoffMs);
  }

  private subscribeSlot(slot: RelaySlot): void {
    if (!slot.ws || slot.ws.readyState !== WebSocket.OPEN || !this.secrets) return;
    this.subCounter++;
    const subId = `wso-${this.subCounter}`;
    try {
      slot.ws.send(
        JSON.stringify([
          'REQ',
          subId,
          {
            kinds: [30078],
            '#t': [this.secrets.channelTag],
            limit: 500,
          },
        ])
      );
    } catch {
      // ignore
    }
  }

  private emitConnectionStatus(): void {
    const active = this.slots.filter((s) => s.connected).length;
    if (active > 0) {
      this.callbacks.onStatusChange(
        'connected',
        `En línea (${active}/${this.slots.length} relays cifrados)`
      );
    } else {
      this.callbacks.onStatusChange('offline', 'Sin conexión · modo offline activo');
    }
  }

  private async handleRelayMessage(raw: string): Promise<void> {
    if (!this.secrets) return;
    try {
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed) || parsed[0] !== 'EVENT' || !parsed[2]) return;
      const event = parsed[2] as NostrEvent;
      if (!event.id || this.seenEventIds.has(event.id)) return;
      if (!verifyEvent(event)) return;
      this.seenEventIds.add(event.id);

      const envelope = await decryptGroupPayload<SyncEnvelope>(this.secrets.aesKey, event.content);
      if (!envelope) return;

      switch (envelope.kind) {
        case 'group_config':
          this.callbacks.onGroupConfigReceived(envelope.config);
          break;
        case 'profile':
          this.callbacks.onProfileReceived(envelope.profile);
          break;
        case 'match':
          this.callbacks.onMatchReceived(envelope.match);
          break;
        case 'live_match':
          this.callbacks.onLiveMatchReceived(envelope.session);
          break;
        case 'bulk_sync':
          for (const p of envelope.profiles) this.callbacks.onProfileReceived(p);
          for (const m of envelope.matches) this.callbacks.onMatchReceived(m);
          break;
      }
    } catch {
      // ignore malformed frames
    }
  }
}

export const relayBackendProvider: WingScoreBackendProvider = {
  mode: 'relay',
  createGroupSync(inviteCode, memberId, callbacks) {
    return new RelayGroupSyncHandle(inviteCode, memberId, callbacks);
  },
};

/**
 * Deterministic state merge helpers for incoming remote sync events.
 * Preserves claimed 1-to-1 locks and deletion tombstones unless overridden by a strictly newer update.
 */
export function mergeIncomingProfile(
  existing: PlayerProfile | undefined,
  incoming: PlayerProfile
): PlayerProfile {
  if (!existing) return incoming;
  const withPreservedOwner = (winner: PlayerProfile, loser: PlayerProfile): PlayerProfile => {
    if (winner.createdByProfileId || !loser.createdByProfileId) return winner;
    return { ...winner, createdByProfileId: loser.createdByProfileId };
  };
  // Deletion tombstones always beat older snapshots (prevents relays/seed from resurrecting deleted profiles)
  if (existing.deleted && !incoming.deleted) {
    return incoming.updatedAt > existing.updatedAt
      ? withPreservedOwner(incoming, existing)
      : withPreservedOwner(existing, incoming);
  }
  if (incoming.deleted && !existing.deleted) {
    return incoming.updatedAt >= existing.updatedAt
      ? withPreservedOwner(incoming, existing)
      : withPreservedOwner(existing, incoming);
  }
  // Newer updatedAt always wins, except an unclaimed stale snapshot cannot overwrite a claimed profile
  if (existing.status === 'claimed' && incoming.status === 'unclaimed') {
    return incoming.updatedAt > existing.updatedAt
      ? withPreservedOwner(incoming, existing)
      : withPreservedOwner(existing, incoming);
  }
  if (incoming.status === 'claimed' && existing.status === 'unclaimed') {
    return incoming.updatedAt >= existing.updatedAt
      ? withPreservedOwner(incoming, existing)
      : withPreservedOwner(existing, incoming);
  }
  return incoming.updatedAt >= existing.updatedAt
    ? withPreservedOwner(incoming, existing)
    : withPreservedOwner(existing, incoming);
}

export function mergeIncomingMatch(
  existing: MatchRecord | undefined,
  incoming: MatchRecord
): MatchRecord {
  if (!existing) return incoming;
  if (incoming.revision > existing.revision) return incoming;
  if (incoming.revision === existing.revision && incoming.updatedAt >= existing.updatedAt) {
    return incoming;
  }
  return existing;
}

export function mergeIncomingLiveMatch(
  existing: LiveMatchSession | undefined,
  incoming: LiveMatchSession
): LiveMatchSession {
  if (!existing) return incoming;
  if (incoming.revision > existing.revision) return incoming;
  if (incoming.revision === existing.revision && incoming.updatedAt >= existing.updatedAt) {
    return incoming;
  }
  return existing;
}
