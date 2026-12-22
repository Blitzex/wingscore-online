import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  History,
  Home,
  Pencil,
  Radio,
  Settings,
  Share2,
  Trophy,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { BirdAvatar } from './components/BirdAvatar';
import { IosInstallBanner } from './components/IosInstallBanner';
import { ES_STRINGS } from './i18n/es';
import {
  createInitialAppState,
  loadPersistedState,
  savePersistedState,
  triggerJsonDownload,
} from './services/storageService';
import {
  mergeIncomingLiveMatch,
  mergeIncomingMatch,
  mergeIncomingProfile,
  relayBackendProvider,
} from './services/backend/RelayBackendProvider';
import type { GroupSyncHandle, SyncConnectionState } from './services/backend/BackendTypes';
import {
  adminMergeProfiles,
  adminReassignMatchesForPlayer,
  adminUnclaimProfile,
  claimUnclaimedProfile,
  computeOwnProfileCircleIds,
  createClaimedProfile,
  createUnclaimedProfile,
  deleteProfilePreservingMatchResults,
  generateStableId,
  normalizePlayerName,
} from './engine/profileMergeEngine';
import {
  createEmptyDraftScore,
  draftFromPlayerScore,
  MAX_PLAYERS,
} from './engine/scoringEngine';
import { serializeJsonBackup } from './engine/jsonBackupEngine';
import { loadEncryptedGroupSeed } from './services/groupSeedService';
import {
  checkForAppUpdate,
  downloadAndInstallApk,
  FALLBACK_APP_VERSION,
  isIOSPlatform,
  type AppVersionInfo,
  type DownloadProgressEvent,
  type RemoteUpdateInfo,
} from './services/updaterService';
import { UpdateChangelogModal } from './components/UpdateChangelogModal';
import { ShareAppModal } from './components/ShareAppModal';
import { QuickAvatarPickerModal } from './components/QuickAvatarPickerModal';
import {
  markTutorialCompleted,
  resolveTutorialForSection,
  type ActiveTutorialResolution,
} from './features/tutorials/tutorialEngine';
import { TUTORIAL_BY_SECTION, type TutorialSectionId } from './features/tutorials/tutorialCatalog';
import { TutorialOverlayModal } from './features/tutorials/TutorialOverlayModal';
import { AuthAndClaimPanel } from './features/profile/AuthAndClaimPanel';
import { HomePanel } from './features/home/HomePanel';
import { NewMatchSetupModal } from './features/scoresheet/NewMatchSetupModal';
import type {
  DraftPlayerScoreInput,
  LiveMatchSession,
  LocalUserAccount,
  MatchExpansionsConfig,
  MatchRecord,
  PersistedAppState,
  PlayerMatchScore,
  PlayerProfile,
  ThemeMode,
} from './types/wingscoreTypes';

const ScoreSheetPanel = lazy(() =>
  import('./features/scoresheet/ScoreSheetPanel').then((m) => ({ default: m.ScoreSheetPanel }))
);
const StatsAndRankingsPanel = lazy(() =>
  import('./features/stats/StatsAndRankingsPanel').then((m) => ({
    default: m.StatsAndRankingsPanel,
  }))
);
const MatchHistoryPanel = lazy(() =>
  import('./features/history/MatchHistoryPanel').then((m) => ({ default: m.MatchHistoryPanel }))
);
const SettingsPanel = lazy(() =>
  import('./features/settings/SettingsPanel').then((m) => ({ default: m.SettingsPanel }))
);
const ImportBackupModal = lazy(() =>
  import('./features/importer/ImportBackupModal').then((m) => ({ default: m.ImportBackupModal }))
);
const AdminPanelModal = lazy(() =>
  import('./features/admin/AdminPanelModal').then((m) => ({ default: m.AdminPanelModal }))
);

type ActiveTab = 'home' | 'history' | 'stats' | 'settings';

export const App: React.FC = () => {
  const [state, setState] = useState<PersistedAppState>(() => createInitialAppState());
  const [hydrated, setHydrated] = useState(false);
  const [activeTab, setActiveTab] = useState<ActiveTab>('home');
  const [selectedPlayerIds, setSelectedPlayerIds] = useState<string[]>([]);
  const [showNewMatchSetup, setShowNewMatchSetup] = useState(false);
  const [activeLiveMatchId, setActiveLiveMatchId] = useState<string | null>(null);
  const [editingSavedMatchId, setEditingSavedMatchId] = useState<string | null>(null);
  const [showImportModal, setShowImportModal] = useState(false);
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showQuickAvatarModal, setShowQuickAvatarModal] = useState(false);
  const [activeTutorial, setActiveTutorial] = useState<ActiveTutorialResolution | null>(null);
  const [connState, setConnState] = useState<SyncConnectionState>('offline');
  const [connMsg, setConnMsg] = useState('Sincronizando...');
  const [toast, setToast] = useState<string | null>(null);
  const [updateModalOpen, setUpdateModalOpen] = useState(false);
  const [currentVersionInfo, setCurrentVersionInfo] = useState<AppVersionInfo>(FALLBACK_APP_VERSION);
  const [remoteUpdate, setRemoteUpdate] = useState<RemoteUpdateInfo | null>(null);
  const [isDownloadingApk, setIsDownloadingApk] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState<DownloadProgressEvent | null>(null);

  const syncHandleRef = useRef<GroupSyncHandle | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  // 1. Hydrate local persisted state on startup (pre-select own profile so Nueva partida works immediately)
  useEffect(() => {
    let mounted = true;
    void loadPersistedState().then((loaded) => {
      if (!mounted) return;
      setState(loaded);
      if (loaded.localAccount?.profileId) {
        setSelectedPlayerIds([loaded.localAccount.profileId]);
      }
      setHydrated(true);
    });
    return () => {
      mounted = false;
    };
  }, []);

  // 2. Apply theme to document element
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', state.settings.themeMode);
    }
  }, [state.settings.themeMode]);

  // 3. Debounced persistence write + immediate flush when backgrounded/pagehide
  useEffect(() => {
    if (!hydrated) return;
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      void savePersistedState(state);
    }, 180);
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, [state, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    const flushNow = () => {
      void savePersistedState(stateRef.current);
    };
    const onVisibility = () => {
      if (document.hidden) {
        flushNow();
      } else {
        syncHandleRef.current?.forceRefresh();
      }
    };
    const onOnline = () => {
      syncHandleRef.current?.forceRefresh();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', flushNow);
    window.addEventListener('online', onOnline);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', flushNow);
      window.removeEventListener('online', onOnline);
    };
  }, [hydrated]);

  // 4. Encrypted real-time group relay sync lifecycle
  const startGroupSync = useCallback((inviteCode: string, memberId: string) => {
    if (syncHandleRef.current) {
      syncHandleRef.current.stop();
      syncHandleRef.current = null;
    }

    let selfAnnouncedForSession = false;

    const handle = relayBackendProvider.createGroupSync(inviteCode, memberId, {
      onStatusChange: (status, message) => {
        setConnState(status);
        setConnMsg(message);
        if (status === 'connected') {
          const current = stateRef.current;
          // Ensure our own claimed profile is always announced once per sync session
          // so other members (e.g. new signups) immediately see it as claimed & locked.
          if (!selfAnnouncedForSession && current.localAccount) {
            const ownProfile = current.profiles[current.localAccount.profileId];
            if (ownProfile && ownProfile.status === 'claimed') {
              selfAnnouncedForSession = true;
              void handle.publishProfile(ownProfile);
            }
          }
          // Flush pending offline mutations
          if (current.pendingSyncQueue.length > 0) {
            const profilesToPush: PlayerProfile[] = [];
            const matchesToPush: MatchRecord[] = [];
            for (const mut of current.pendingSyncQueue) {
              if (mut.kind === 'upsert_profile' && current.profiles[mut.entityId]) {
                profilesToPush.push(current.profiles[mut.entityId]);
              } else if (mut.kind === 'upsert_match' && current.matches[mut.entityId]) {
                matchesToPush.push(current.matches[mut.entityId]);
              } else if (mut.kind === 'live_match' && current.liveMatches[mut.entityId]) {
                void handle.publishLiveMatch(current.liveMatches[mut.entityId]);
              } else if (mut.kind === 'update_group_config') {
                void handle.publishGroupConfig(current.groupConfig);
              }
            }
            if (profilesToPush.length > 0 || matchesToPush.length > 0) {
              void handle.publishBulk(profilesToPush, matchesToPush);
            }
            setState((prev) => ({
              ...prev,
              pendingSyncQueue: [],
              lastSyncedAt: Date.now(),
            }));
          }
        }
      },
      onGroupConfigReceived: (remoteCfg) => {
        setState((prev) => {
          if (remoteCfg.revision <= prev.groupConfig.revision) return prev;
          return { ...prev, groupConfig: remoteCfg, lastSyncedAt: Date.now() };
        });
      },
      onProfileReceived: (remoteProfile) => {
        setState((prev) => {
          const merged = mergeIncomingProfile(prev.profiles[remoteProfile.id], remoteProfile);
          if (prev.profiles[remoteProfile.id] === merged) return prev;
          return {
            ...prev,
            profiles: { ...prev.profiles, [merged.id]: merged },
            lastSyncedAt: Date.now(),
          };
        });
      },
      onMatchReceived: (remoteMatch) => {
        setState((prev) => {
          const merged = mergeIncomingMatch(prev.matches[remoteMatch.id], remoteMatch);
          if (prev.matches[remoteMatch.id] === merged) return prev;
          return {
            ...prev,
            matches: { ...prev.matches, [merged.id]: merged },
            lastSyncedAt: Date.now(),
          };
        });
      },
      onLiveMatchReceived: (remoteSession) => {
        setState((prev) => {
          const merged = mergeIncomingLiveMatch(
            prev.liveMatches[remoteSession.matchId],
            remoteSession
          );
          if (prev.liveMatches[remoteSession.matchId] === merged) return prev;
          return {
            ...prev,
            liveMatches: { ...prev.liveMatches, [merged.matchId]: merged },
            lastSyncedAt: Date.now(),
          };
        });
      },
    });

    syncHandleRef.current = handle;
    void handle.start();
  }, []);

  const applyEncryptedSeedIfMatching = useCallback(async (inviteCode: string) => {
    const seed = await loadEncryptedGroupSeed(inviteCode);
    if (!seed) return;
    setState((prev) => {
      const nextProfiles = { ...prev.profiles };
      let changed = false;
      for (const sp of seed.profiles) {
        const merged = mergeIncomingProfile(nextProfiles[sp.id], sp);
        if (nextProfiles[sp.id] !== merged) {
          nextProfiles[sp.id] = merged;
          changed = true;
        }
      }
      const nextMatches = { ...prev.matches };
      for (const sm of seed.matches) {
        const merged = mergeIncomingMatch(nextMatches[sm.id], sm);
        if (nextMatches[sm.id] !== merged) {
          nextMatches[sm.id] = merged;
          changed = true;
        }
      }
      if (!changed) return prev;
      return {
        ...prev,
        profiles: nextProfiles,
        matches: nextMatches,
      };
    });
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    if (state.groupConfig.inviteCode.trim().length < 4) {
      setConnState('offline');
      setConnMsg('Introduce el código de invitación del grupo');
      return;
    }
    const memberId = state.localAccount?.profileId ?? 'guest-browser';
    void applyEncryptedSeedIfMatching(state.groupConfig.inviteCode);
    startGroupSync(state.groupConfig.inviteCode, memberId);
    return () => {
      syncHandleRef.current?.stop();
      syncHandleRef.current = null;
    };
  }, [
    hydrated,
    state.groupConfig.inviteCode,
    state.localAccount?.profileId,
    startGroupSync,
    applyEncryptedSeedIfMatching,
  ]);

  // 5. Contextual versioned tutorials & delta notices
  const triggerTutorialIfNeeded = useCallback((sectionId: TutorialSectionId) => {
    const resolved = resolveTutorialForSection(sectionId, stateRef.current.tutorialProgress);
    if (resolved) {
      setActiveTutorial(resolved);
    }
  }, []);

  const openTutorialManually = useCallback((sectionId: TutorialSectionId) => {
    const def = TUTORIAL_BY_SECTION.get(sectionId);
    if (def) {
      const platform = isIOSPlatform() ? 'ios' : 'android';
      const steps = def.steps.filter((s) => !s.platform || s.platform === platform);
      setActiveTutorial({ mode: 'full', tutorial: def, steps });
    }
  }, []);

  useEffect(() => {
    if (!hydrated || !state.localAccount) return;
    if (activeLiveMatchId) {
      triggerTutorialIfNeeded('scoresheet');
    } else {
      triggerTutorialIfNeeded(activeTab);
    }
  }, [hydrated, state.localAccount, activeTab, activeLiveMatchId, triggerTutorialIfNeeded]);

  // 5b. Silent automatic update check on startup, foreground resume & reconnect (Android/Desktop APK channel; iOS updates via PWA SW)
  useEffect(() => {
    if (!hydrated || isIOSPlatform()) return;
    if (
      typeof import.meta !== 'undefined' &&
      (import.meta as unknown as { env?: { MODE?: string } }).env?.MODE === 'test'
    ) {
      return;
    }
    let cancelled = false;
    let lastCheckedAt = 0;

    const runCheckIfDue = (force = false) => {
      const now = Date.now();
      if (!force && now - lastCheckedAt < 120_000) return;
      lastCheckedAt = now;
      void checkForAppUpdate(stateRef.current.settings.updateSourceUrl).then((res) => {
        if (cancelled) return;
        setCurrentVersionInfo(res.current);
        if (res.hasUpdate && res.latest) {
          setRemoteUpdate(res.latest);
          setUpdateModalOpen(true);
        }
      });
    };

    runCheckIfDue(true);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') runCheckIfDue(false);
    };
    const onOnline = () => runCheckIfDue(true);

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('online', onOnline);
    const interval = setInterval(() => {
      if (!document.hidden) runCheckIfDue(false);
    }, 15 * 60_000);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('online', onOnline);
      clearInterval(interval);
    };
  }, [hydrated]);

  // 5c. Android hardware/gesture back button handler (step-by-step back navigation like TradeSync PG)
  useEffect(() => {
    const win = window as unknown as { __wingscoreHandleBack?: () => boolean };
    win.__wingscoreHandleBack = () => {
      if (activeTutorial) {
        setActiveTutorial(null);
        return true;
      }
      if (updateModalOpen) {
        setUpdateModalOpen(false);
        return true;
      }
      if (showShareModal) {
        setShowShareModal(false);
        return true;
      }
      if (showQuickAvatarModal) {
        setShowQuickAvatarModal(false);
        return true;
      }
      if (showImportModal) {
        setShowImportModal(false);
        return true;
      }
      if (showAdminModal) {
        setShowAdminModal(false);
        return true;
      }
      if (showNewMatchSetup) {
        setShowNewMatchSetup(false);
        return true;
      }
      if (activeLiveMatchId) {
        setActiveLiveMatchId(null);
        setEditingSavedMatchId(null);
        return true;
      }
      if (activeTab !== 'home') {
        setActiveTab('home');
        return true;
      }
      return false;
    };
    return () => {
      delete win.__wingscoreHandleBack;
    };
  }, [
    activeTutorial,
    updateModalOpen,
    showImportModal,
    showAdminModal,
    showShareModal,
    showQuickAvatarModal,
    showNewMatchSetup,
    activeLiveMatchId,
    activeTab,
  ]);

  // Helper to publish or queue offline mutation
  const publishOrQueueProfile = useCallback((profile: PlayerProfile) => {
    void (async () => {
      const ok = await syncHandleRef.current?.publishProfile(profile);
      if (!ok) {
        setState((prev) => ({
          ...prev,
          pendingSyncQueue: [
            ...prev.pendingSyncQueue,
            {
              id: generateStableId('mut'),
              kind: 'upsert_profile',
              entityId: profile.id,
              createdAt: Date.now(),
            },
          ],
        }));
      }
    })();
  }, []);

  const publishOrQueueMatch = useCallback((match: MatchRecord) => {
    void (async () => {
      const ok = await syncHandleRef.current?.publishMatch(match);
      if (!ok) {
        setState((prev) => ({
          ...prev,
          pendingSyncQueue: [
            ...prev.pendingSyncQueue,
            {
              id: generateStableId('mut'),
              kind: 'upsert_match',
              entityId: match.id,
              createdAt: Date.now(),
            },
          ],
        }));
      }
    })();
  }, []);

  // Visible profiles & matches respecting globalModeEnabled master switch
  // Active (non-deleted) profiles map — keeps tombstones in state.profiles so relays/seed never resurrect deleted profiles
  const activeProfilesMap = useMemo(() => {
    const out: Record<string, PlayerProfile> = {};
    for (const [id, p] of Object.entries(state.profiles)) {
      if (!p.deleted) out[id] = p;
    }
    return out;
  }, [state.profiles]);

  const visibleProfiles = useMemo(() => {
    if (state.groupConfig.globalModeEnabled || !state.localAccount) {
      return activeProfilesMap;
    }
    const allowed = new Set([state.localAccount.profileId, ...state.friendProfileIds]);
    const filtered: Record<string, PlayerProfile> = {};
    for (const [id, p] of Object.entries(activeProfilesMap)) {
      if (allowed.has(id)) filtered[id] = p;
    }
    return filtered;
  }, [activeProfilesMap, state.groupConfig.globalModeEnabled, state.localAccount, state.friendProfileIds]);

  const effectiveMyVisibleProfileIds = useMemo(() => {
    const selfId = state.localAccount?.profileId;
    if (!selfId) return [];
    const base = state.settings.myVisibleProfileIds ?? [selfId];
    return Array.from(new Set([selfId, ...base.filter((id) => Boolean(activeProfilesMap[id]))]));
  }, [state.localAccount?.profileId, state.settings.myVisibleProfileIds, activeProfilesMap]);

  // Active (non-deleted) matches map — keeps tombstones in state.matches so relays/seed never resurrect deleted matches
  const activeMatchesMap = useMemo(() => {
    const out: Record<string, MatchRecord> = {};
    for (const [id, m] of Object.entries(state.matches)) {
      if (!m.deleted) out[id] = m;
    }
    return out;
  }, [state.matches]);

  const effectiveMyOwnedProfileIds = useMemo(() => {
    const selfId = state.localAccount?.profileId;
    if (!selfId) return [];
    const stored = state.settings.myOwnedProfileIds ?? [selfId];
    const computed = computeOwnProfileCircleIds(selfId, activeProfilesMap, activeMatchesMap);
    return Array.from(
      new Set([selfId, ...stored, ...computed].filter((id) => Boolean(activeProfilesMap[id])))
    );
  }, [
    state.localAccount?.profileId,
    state.settings.myOwnedProfileIds,
    activeProfilesMap,
    activeMatchesMap,
  ]);

  const visibleMatchesList = useMemo(() => {
    const all = Object.values(activeMatchesMap);
    if (state.groupConfig.globalModeEnabled || !state.localAccount) {
      return all;
    }
    const allowed = new Set([state.localAccount.profileId, ...state.friendProfileIds]);
    return all.filter((m) => m.participants.some((p) => allowed.has(p.playerId)));
  }, [activeMatchesMap, state.groupConfig.globalModeEnabled, state.localAccount, state.friendProfileIds]);

  // Handlers
  const handleCompleteSignup = ({
    inviteCode,
    account,
    claimProfileId,
    openImportAfter,
  }: {
    inviteCode: string;
    account: LocalUserAccount;
    claimProfileId: string | null;
    openImportAfter: boolean;
  }) => {
    let nextProfiles = { ...state.profiles };
    let finalProfile: PlayerProfile;

    if (claimProfileId && nextProfiles[claimProfileId]) {
      const claimRes = claimUnclaimedProfile(nextProfiles, claimProfileId, {
        displayName: account.displayName,
        avatarId: account.avatarId,
        ownerPublicKey: account.ownerPublicKey,
      });
      if (!claimRes.ok) {
        showToast(claimRes.error);
        return;
      }
      nextProfiles = claimRes.profiles;
      finalProfile = claimRes.claimed;
    } else if (nextProfiles[account.profileId]) {
      finalProfile = {
        ...nextProfiles[account.profileId],
        displayName: account.displayName,
        normalizedName: normalizePlayerName(account.displayName),
        avatarId: account.avatarId,
        status: 'claimed',
        ownerPublicKey: account.ownerPublicKey,
        updatedAt: Date.now(),
      };
      nextProfiles[finalProfile.id] = finalProfile;
    } else {
      finalProfile = createClaimedProfile(
        account.displayName,
        account.avatarId,
        account.ownerPublicKey,
        Date.now(),
        account.profileId
      );
      nextProfiles[finalProfile.id] = finalProfile;
    }

    const finalAccount: LocalUserAccount = {
      ...account,
      profileId: finalProfile.id,
    };

    setState((prev) => ({
      ...prev,
      localAccount: finalAccount,
      groupConfig: {
        ...prev.groupConfig,
        inviteCode,
        adminPublicKey: prev.groupConfig.adminPublicKey ?? (finalAccount.isAdmin ? finalAccount.ownerPublicKey : undefined),
      },
      profiles: nextProfiles,
      settings: {
        ...prev.settings,
        hiddenProfileIds: prev.settings.hiddenProfileIds.filter((id) => id !== finalProfile.id),
        // Start clean for new accounts: only their own profile is visible in Inicio;
        // other group profiles stay neatly grouped by owner in Settings until imported or enabled.
        myVisibleProfileIds: [finalProfile.id],
        myOwnedProfileIds: [finalProfile.id],
      },
      // Queue directly in state so the authenticated relay handle started by useEffect
      // always flushes the claimed profile on open (zero race condition on socket restart).
      pendingSyncQueue: [
        ...prev.pendingSyncQueue,
        {
          id: generateStableId('mut'),
          kind: 'upsert_profile',
          entityId: finalProfile.id,
          createdAt: Date.now(),
        },
      ],
    }));

    setSelectedPlayerIds([finalProfile.id]);
    publishOrQueueProfile(finalProfile);

    if (openImportAfter) {
      setShowImportModal(true);
    }
    showToast(
      claimProfileId
        ? `¡Bienvenido, ${finalProfile.displayName}! Has heredado tu historial de partidas.`
        : `¡Cuenta creada como ${finalProfile.displayName}!`
    );
  };

  const handleHideProfile = useCallback(
    (profileId: string) => {
      const selfId = stateRef.current.localAccount?.profileId;
      if (selfId === profileId) {
        showToast('No puedes ocultar tu propio perfil.');
        return;
      }
      const targetName = stateRef.current.profiles[profileId]?.displayName ?? 'Jugador';
      setState((prev) => {
        const currentVisible =
          prev.settings.myVisibleProfileIds ??
          Object.keys(prev.profiles).filter((id) => !prev.profiles[id]?.deleted);
        return {
          ...prev,
          settings: {
            ...prev.settings,
            myVisibleProfileIds: currentVisible.filter((id) => id !== profileId),
            hiddenProfileIds: Array.from(new Set([...prev.settings.hiddenProfileIds, profileId])),
          },
        };
      });
      setSelectedPlayerIds((prev) => prev.filter((id) => id !== profileId));
      const isOwn = effectiveMyOwnedProfileIds.includes(profileId);
      showToast(
        isOwn
          ? `«${targetName}» movido a Mis perfiles ocultos (Ajustes).`
          : `«${targetName}» ocultado de tu Inicio (sigue en Ajustes).`
      );
    },
    [showToast, effectiveMyOwnedProfileIds]
  );

  const handleShowProfile = useCallback(
    (profileId: string) => {
      const targetName = stateRef.current.profiles[profileId]?.displayName ?? 'Jugador';
      setState((prev) => {
        const selfId = prev.localAccount?.profileId;
        const currentVisible = prev.settings.myVisibleProfileIds ?? (selfId ? [selfId] : []);
        return {
          ...prev,
          settings: {
            ...prev.settings,
            myVisibleProfileIds: Array.from(new Set([...currentVisible, profileId])),
            hiddenProfileIds: prev.settings.hiddenProfileIds.filter((id) => id !== profileId),
          },
        };
      });
      showToast(`«${targetName}» añadido a tus perfiles visibles.`);
    },
    [showToast]
  );

  const handleDeleteProfile = useCallback(
    (profileId: string) => {
      const current = stateRef.current;
      const requesterId = current.localAccount?.profileId;
      const isSelf = requesterId === profileId;
      const target = current.profiles[profileId];
      if (!target || target.deleted) return;
      // Strict rule: claimed personal accounts can NEVER be deleted by anyone else (not even admins).
      if (!isSelf && target.status === 'claimed') {
        showToast('Las cuentas personales vinculadas solo pueden ser eliminadas por su propio titular.');
        return;
      }

      const res = deleteProfilePreservingMatchResults(
        current.profiles,
        current.matches,
        profileId,
        requesterId
      );
      if (!res.ok) {
        showToast(res.error);
        return;
      }

      const now = Date.now();
      setState((prev) => ({
        ...prev,
        localAccount: isSelf ? null : prev.localAccount,
        profiles: res.profiles,
        matches: res.matches,
        friendProfileIds: prev.friendProfileIds.filter((id) => id !== profileId),
        settings: {
          ...prev.settings,
          hiddenProfileIds: prev.settings.hiddenProfileIds.filter((id) => id !== profileId),
          myVisibleProfileIds: prev.settings.myVisibleProfileIds
            ? prev.settings.myVisibleProfileIds.filter((id) => id !== profileId)
            : null,
          myOwnedProfileIds: prev.settings.myOwnedProfileIds
            ? prev.settings.myOwnedProfileIds.filter((id) => id !== profileId)
            : null,
        },
      }));

      setSelectedPlayerIds((prev) => (isSelf ? [] : prev.filter((id) => id !== profileId)));
      if (isSelf) {
        setActiveLiveMatchId(null);
        setEditingSavedMatchId(null);
        setActiveTab('home');
      }

      void (async () => {
        const ok = await syncHandleRef.current?.publishBulk(
          [res.deletedProfile],
          res.updatedMatches
        );
        if (!ok) {
          setState((prev) => ({
            ...prev,
            pendingSyncQueue: [
              ...prev.pendingSyncQueue,
              {
                id: generateStableId('mut'),
                kind: 'upsert_profile' as const,
                entityId: res.deletedProfile.id,
                createdAt: now,
              },
              ...res.updatedMatches.map((m) => ({
                id: generateStableId('mut'),
                kind: 'upsert_match' as const,
                entityId: m.id,
                createdAt: now,
              })),
            ],
          }));
        }
      })();

      showToast(
        isSelf
          ? 'Tu usuario y cuenta han sido eliminados. Los resultados del resto de jugadores se conservan intactos.'
          : `Perfil «${target.displayName}» eliminado. Los resultados del resto de jugadores se conservan intactos.`
      );
    },
    [showToast]
  );

  const handleToggleSelectPlayer = (pid: string) => {
    setSelectedPlayerIds((prev) => {
      if (prev.includes(pid)) {
        return prev.filter((id) => id !== pid);
      }
      if (prev.length >= MAX_PLAYERS) {
        showToast(`Máximo ${MAX_PLAYERS} jugadores por partida (Modo Bandada).`);
        return prev;
      }
      return [...prev, pid];
    });
  };

  // Keep only valid active profile IDs in current match selection
  const validSelectedPlayers = useMemo(
    () =>
      selectedPlayerIds
        .map((id) => activeProfilesMap[id])
        .filter((p): p is PlayerProfile => Boolean(p)),
    [selectedPlayerIds, activeProfilesMap]
  );

  const handleOpenNewMatchSetup = useCallback(() => {
    if (validSelectedPlayers.length === 0) {
      showToast('Toca primero al menos 1 jugador de la cuadrícula para empezar una partida.');
      return;
    }
    setShowNewMatchSetup(true);
  }, [validSelectedPlayers.length, showToast]);

  const handleStartLiveMatch = (expansions: MatchExpansionsConfig) => {
    if (!state.localAccount || validSelectedPlayers.length === 0) {
      showToast('Selecciona al menos 1 jugador para empezar.');
      return;
    }
    const participantIds = validSelectedPlayers.map((p) => p.id);
    const now = Date.now();
    const matchId = generateStableId('match');
    const draftScores: Record<string, DraftPlayerScoreInput> = {};
    for (const pid of participantIds) {
      draftScores[pid] = createEmptyDraftScore();
    }

    const session: LiveMatchSession = {
      matchId,
      hostProfileId: state.localAccount.profileId,
      activeRecorderProfileId: state.localAccount.profileId,
      startedAt: new Date(now).toISOString().slice(0, 19),
      expansions,
      participantIds,
      draftScores,
      status: 'active',
      revision: 1,
      updatedAt: now,
    };

    setState((prev) => {
      const selfId = prev.localAccount?.profileId;
      const currentVisible = prev.settings.myVisibleProfileIds ?? (selfId ? [selfId] : []);
      return {
        ...prev,
        settings: {
          ...prev.settings,
          defaultOceania: expansions.oceania,
          defaultAmericas: expansions.americas,
          defaultEndOfRoundType: expansions.endOfRoundType,
          myVisibleProfileIds: Array.from(new Set([...currentVisible, ...participantIds])),
        },
        liveMatches: { ...prev.liveMatches, [matchId]: session },
      };
    });

    void syncHandleRef.current?.publishLiveMatch(session);
    setShowNewMatchSetup(false);
    setEditingSavedMatchId(null);
    setActiveLiveMatchId(matchId);
  };

  const handleCancelLiveMatch = useCallback(
    (matchId: string) => {
      const existing = stateRef.current.liveMatches[matchId];
      if (!existing) return;
      const now = Date.now();
      const cancelled: LiveMatchSession = {
        ...existing,
        status: 'cancelled',
        revision: existing.revision + 1,
        updatedAt: now,
      };
      setState((prev) => ({
        ...prev,
        liveMatches: { ...prev.liveMatches, [matchId]: cancelled },
      }));
      void (async () => {
        const ok = await syncHandleRef.current?.publishLiveMatch(cancelled);
        if (!ok) {
          setState((prev) => ({
            ...prev,
            pendingSyncQueue: [
              ...prev.pendingSyncQueue,
              {
                id: generateStableId('mut'),
                kind: 'live_match',
                entityId: matchId,
                createdAt: now,
              },
            ],
          }));
        }
      })();
      if (activeLiveMatchId === matchId) {
        setActiveLiveMatchId(null);
        setEditingSavedMatchId(null);
      }
      showToast('Partida en curso eliminada.');
    },
    [activeLiveMatchId, showToast]
  );

  const handleDeleteSavedMatch = useCallback(
    (matchId: string) => {
      const existing = stateRef.current.matches[matchId];
      if (!existing || existing.deleted) return;
      const now = Date.now();
      const tombstone: MatchRecord = {
        ...existing,
        deleted: true,
        deletedAt: now,
        revision: existing.revision + 1,
        updatedAt: now,
      };
      setState((prev) => {
        const nextLive = { ...prev.liveMatches };
        if (nextLive[matchId] && nextLive[matchId].status === 'active') {
          nextLive[matchId] = {
            ...nextLive[matchId],
            status: 'cancelled',
            revision: nextLive[matchId].revision + 1,
            updatedAt: now,
          };
        }
        return {
          ...prev,
          matches: { ...prev.matches, [matchId]: tombstone },
          liveMatches: nextLive,
        };
      });
      publishOrQueueMatch(tombstone);
      if (activeLiveMatchId === matchId) {
        setActiveLiveMatchId(null);
        setEditingSavedMatchId(null);
      }
      showToast('Partida eliminada del historial y sincronizada con el grupo.');
    },
    [activeLiveMatchId, publishOrQueueMatch, showToast]
  );

  const handleEditSavedMatch = (match: MatchRecord) => {
    if (!state.localAccount) return;
    const draftScores: Record<string, DraftPlayerScoreInput> = {};
    for (const p of match.participants) {
      draftScores[p.playerId] = draftFromPlayerScore(p);
    }
    const editSession: LiveMatchSession = {
      matchId: match.id,
      hostProfileId: match.hostProfileId,
      activeRecorderProfileId: state.localAccount.profileId,
      startedAt: match.startedAt,
      expansions: match.expansions,
      participantIds: match.participants.map((p) => p.playerId),
      draftScores,
      status: 'active',
      revision: match.revision + 1,
      updatedAt: Date.now(),
    };
    setState((prev) => ({
      ...prev,
      liveMatches: { ...prev.liveMatches, [match.id]: editSession },
    }));
    setEditingSavedMatchId(match.id);
    setActiveLiveMatchId(match.id);
  };

  const handleUpdateLiveDrafts = (nextDrafts: Record<string, DraftPlayerScoreInput>) => {
    if (!activeLiveMatchId) return;
    const currentSession = state.liveMatches[activeLiveMatchId];
    if (!currentSession) return;
    const updated: LiveMatchSession = {
      ...currentSession,
      draftScores: nextDrafts,
      revision: currentSession.revision + 1,
      updatedAt: Date.now(),
    };
    setState((prev) => ({
      ...prev,
      liveMatches: { ...prev.liveMatches, [updated.matchId]: updated },
    }));
    if (!editingSavedMatchId) {
      void syncHandleRef.current?.publishLiveMatch(updated);
    }
  };

  const handleTransferRecorder = (nextRecorderProfileId: string) => {
    if (!activeLiveMatchId) return;
    const currentSession = state.liveMatches[activeLiveMatchId];
    if (!currentSession) return;
    const updated: LiveMatchSession = {
      ...currentSession,
      activeRecorderProfileId: nextRecorderProfileId,
      revision: currentSession.revision + 1,
      updatedAt: Date.now(),
    };
    setState((prev) => ({
      ...prev,
      liveMatches: { ...prev.liveMatches, [updated.matchId]: updated },
    }));
    void syncHandleRef.current?.publishLiveMatch(updated);
    const nextName = state.profiles[nextRecorderProfileId]?.displayName ?? 'jugador';
    showToast(`Control de edición cedido a ${nextName}.`);
  };

  const handleFinishAndSaveMatch = ({
    participants,
    tieBreakerUsed,
    durationMinutes,
  }: {
    participants: PlayerMatchScore[];
    tieBreakerUsed: boolean;
    durationMinutes: number;
  }) => {
    if (!activeLiveMatchId || !state.localAccount) return;
    const session = state.liveMatches[activeLiveMatchId];
    if (!session) return;

    const existing = editingSavedMatchId ? state.matches[editingSavedMatchId] : undefined;
    const now = Date.now();

    const record: MatchRecord = {
      id: session.matchId,
      numberOfPlayers: existing
        ? Math.max(existing.numberOfPlayers, participants.length)
        : participants.length,
      startedAt: session.startedAt,
      durationMinutes: existing ? existing.durationMinutes : durationMinutes,
      expansions: session.expansions,
      participants,
      hostProfileId: existing?.hostProfileId ?? session.hostProfileId,
      tieBreakerUsed,
      source: existing?.source ?? 'live',
      revision: (existing?.revision ?? 0) + 1,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };

    const closedSession: LiveMatchSession = {
      ...session,
      status: 'finished',
      revision: session.revision + 1,
      updatedAt: now,
    };

    setState((prev) => ({
      ...prev,
      matches: { ...prev.matches, [record.id]: record },
      liveMatches: { ...prev.liveMatches, [closedSession.matchId]: closedSession },
    }));

    publishOrQueueMatch(record);
    void syncHandleRef.current?.publishLiveMatch(closedSession);

    setActiveLiveMatchId(null);
    setEditingSavedMatchId(null);
    setActiveTab('history');
    showToast(
      existing
        ? 'Partida corregida y sincronizada con todos los participantes.'
        : connState === 'connected'
          ? 'Partida guardada y compartida con el grupo.'
          : 'Partida guardada offline · se sincronizará al volver la red.'
    );
  };

  const handleCommitImport = ({
    newProfiles,
    mappedProfileIds,
    matchesToSave,
    skippedDuplicatesCount,
    omittedPlayersCount,
  }: {
    newProfiles: PlayerProfile[];
    mappedProfileIds: string[];
    matchesToSave: MatchRecord[];
    skippedDuplicatesCount: number;
    omittedPlayersCount: number;
  }) => {
    setState((prev) => {
      const nextProfiles = { ...prev.profiles };
      for (const p of newProfiles) nextProfiles[p.id] = p;
      const nextMatches = { ...prev.matches };
      for (const m of matchesToSave) nextMatches[m.id] = m;
      const selfId = prev.localAccount?.profileId;
      const currentVisible = prev.settings.myVisibleProfileIds ?? (selfId ? [selfId] : []);
      const currentOwned = prev.settings.myOwnedProfileIds ?? (selfId ? [selfId] : []);
      const importedIds = [...mappedProfileIds, ...newProfiles.map((p) => p.id)];
      const nextVisible = Array.from(new Set([...currentVisible, ...importedIds]));
      const nextOwned = Array.from(new Set([...currentOwned, ...importedIds]));
      return {
        ...prev,
        profiles: nextProfiles,
        matches: nextMatches,
        settings: {
          ...prev.settings,
          myVisibleProfileIds: nextVisible,
          myOwnedProfileIds: nextOwned,
        },
      };
    });

    if (newProfiles.length > 0 || matchesToSave.length > 0) {
      void (async () => {
        const ok = await syncHandleRef.current?.publishBulk(newProfiles, matchesToSave);
        if (!ok) {
          setState((prev) => ({
            ...prev,
            pendingSyncQueue: [
              ...prev.pendingSyncQueue,
              ...newProfiles.map((p) => ({
                id: generateStableId('mut'),
                kind: 'upsert_profile' as const,
                entityId: p.id,
                createdAt: Date.now(),
              })),
              ...matchesToSave.map((m) => ({
                id: generateStableId('mut'),
                kind: 'upsert_match' as const,
                entityId: m.id,
                createdAt: Date.now(),
              })),
            ],
          }));
        }
      })();
    }

    showToast(
      `Importadas ${matchesToSave.length} partida(s) y ${newProfiles.length} perfil(es) nuevo(s)` +
        (omittedPlayersCount > 0 ? `, ${omittedPlayersCount} omitido(s)` : '') +
        (skippedDuplicatesCount > 0 ? ` (${skippedDuplicatesCount} duplicadas omitidas).` : '.')
    );
  };

  const handleCreateManualPlayer = (name: string, avatarId: string) => {
    const selfId = stateRef.current.localAccount?.profileId;
    const created = createUnclaimedProfile(name, avatarId, Date.now(), undefined, selfId);
    setState((prev) => {
      const curSelf = prev.localAccount?.profileId;
      const currentVisible = prev.settings.myVisibleProfileIds ?? (curSelf ? [curSelf] : []);
      const currentOwned = prev.settings.myOwnedProfileIds ?? (curSelf ? [curSelf] : []);
      return {
        ...prev,
        profiles: { ...prev.profiles, [created.id]: created },
        settings: {
          ...prev.settings,
          myVisibleProfileIds: Array.from(new Set([...currentVisible, created.id])),
          myOwnedProfileIds: Array.from(new Set([...currentOwned, created.id])),
        },
      };
    });
    publishOrQueueProfile(created);
    showToast(`Jugador «${created.displayName}» añadido a tus perfiles.`);
  };

  const handleUpdateAccountIdentity = (displayName: string, avatarId: string) => {
    if (!state.localAccount) return;
    const pid = state.localAccount.profileId;
    const existing = state.profiles[pid];
    const updatedProfile: PlayerProfile = existing
      ? {
          ...existing,
          displayName,
          normalizedName: normalizePlayerName(displayName),
          avatarId,
          updatedAt: Date.now(),
        }
      : createClaimedProfile(displayName, avatarId, state.localAccount.ownerPublicKey, Date.now(), pid);

    setState((prev) => ({
      ...prev,
      localAccount: prev.localAccount
        ? { ...prev.localAccount, displayName, avatarId }
        : null,
      profiles: { ...prev.profiles, [pid]: updatedProfile },
    }));
    publishOrQueueProfile(updatedProfile);
  };

  const handleExportJsonBackup = () => {
    const json = serializeJsonBackup(
      Object.values(activeProfilesMap),
      Object.values(activeMatchesMap)
    );
    const dateStamp = new Date().toISOString().slice(0, 10);
    triggerJsonDownload(`wingscore-online-backup-${dateStamp}.json`, json);
    showToast('Copia de seguridad .json exportada.');
  };

  const handleCheckUpdate = async () => {
    showToast('Comprobando actualizaciones...');
    const res = await checkForAppUpdate(state.settings.updateSourceUrl);
    setCurrentVersionInfo(res.current);
    if (res.error) {
      showToast(res.error);
      return;
    }
    if (res.latest) {
      setRemoteUpdate(res.latest);
      setUpdateModalOpen(true);
      if (!res.hasUpdate) {
        showToast(`Ya tienes la última versión (v${res.current.versionName}).`);
      }
    } else {
      showToast(`Ya tienes la última versión (v${res.current.versionName}).`);
    }
  };

  const handleDownloadAndInstallUpdate = async () => {
    if (!remoteUpdate?.apkUrl || isDownloadingApk) return;
    setIsDownloadingApk(true);
    setDownloadProgress({ percent: 0, downloadedBytes: 0, totalBytes: 0 });
    try {
      const dl = await downloadAndInstallApk(remoteUpdate.apkUrl, (ev) => {
        setDownloadProgress(ev);
      });
      showToast(dl.message);
    } finally {
      setIsDownloadingApk(false);
    }
  };

  if (!hydrated) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm font-bold text-[var(--ws-text-muted)]">
        Cargando WingScore Online...
      </div>
    );
  }

  // First-time signup & 1-to-1 profile claim screen
  if (!state.localAccount) {
    return (
      <>
        <AuthAndClaimPanel
          profiles={activeProfilesMap}
          matches={activeMatchesMap}
          connectionMessage={connMsg}
          onRefreshGroup={(code) => {
            const alreadySame = stateRef.current.groupConfig.inviteCode === code;
            if (!alreadySame) {
              setState((prev) => ({
                ...prev,
                groupConfig: { ...prev.groupConfig, inviteCode: code },
              }));
            } else {
              void applyEncryptedSeedIfMatching(code);
              if (syncHandleRef.current) {
                syncHandleRef.current.forceRefresh();
              } else {
                startGroupSync(code, 'signup-probe');
              }
            }
          }}
          onCompleteSignup={handleCompleteSignup}
        />
        {toast && (
          <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-2xl bg-[#1a1816] text-white text-xs font-bold shadow-xl border border-white/15">
            {toast}
          </div>
        )}
      </>
    );
  }

  const rawActiveLive = activeLiveMatchId ? state.liveMatches[activeLiveMatchId] : undefined;
  const activeLiveSession = rawActiveLive && rawActiveLive.status === 'active' ? rawActiveLive : undefined;
  const liveCount = Object.values(state.liveMatches).filter((s) => s.status === 'active').length;

  return (
    <div className="min-h-screen flex flex-col">
      {/* Header */}
      <header className="ws-header pt-safe sticky top-0 z-30 shadow-md">
        <div className="max-w-2xl mx-auto px-4 py-3 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setShowQuickAvatarModal(true)}
            aria-label="Cambiar mi avatar"
            title="Toca para cambiar tu icono de ave"
            className="flex items-center gap-2.5 min-w-0 text-left group rounded-xl pr-1.5 -ml-1 pl-1 py-0.5 hover:bg-white/10 transition"
          >
            <div className="relative shrink-0">
              <BirdAvatar
                avatarId={state.localAccount.avatarId}
                alt={state.localAccount.displayName}
                size="sm"
              />
              <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-[#1a1816] text-white border border-white/40 flex items-center justify-center shadow">
                <Pencil className="w-2.5 h-2.5" />
              </span>
            </div>
            <div className="min-w-0">
              <div className="text-sm font-black leading-tight truncate">
                {ES_STRINGS.app.name}
              </div>
              <div className="text-[10px] opacity-90 flex items-center gap-1 truncate">
                {connState === 'connected' ? (
                  <Wifi className="w-3 h-3 shrink-0" />
                ) : (
                  <WifiOff className="w-3 h-3 shrink-0" />
                )}
                <span className="truncate">{state.localAccount.displayName}</span>
                {!state.groupConfig.globalModeEnabled && (
                  <span className="px-1.5 py-0.2 rounded bg-black/25 text-[9px] font-extrabold">
                    Amigos
                  </span>
                )}
              </div>
            </div>
          </button>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowShareModal(true)}
              className="p-2 rounded-xl bg-white/15 hover:bg-white/25 transition"
              title="Compartir app (Android e iPhone)"
              aria-label="Compartir app"
            >
              <Share2 className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main content */}
      <main className="flex-1 max-w-2xl w-full mx-auto px-3.5 py-4 space-y-3">
        <IosInstallBanner />
        <Suspense
          fallback={
            <div className="py-12 text-center text-xs font-bold text-[var(--ws-text-muted)]">
              Cargando módulo...
            </div>
          }
        >
          {activeLiveSession ? (
            <ScoreSheetPanel
              session={activeLiveSession}
              profiles={state.profiles}
              currentProfileId={state.localAccount.profileId}
              isAdmin={state.localAccount.isAdmin}
              isOnline={connState === 'connected'}
              isEditingSavedMatch={Boolean(editingSavedMatchId)}
              onUpdateDrafts={handleUpdateLiveDrafts}
              onTransferRecorder={handleTransferRecorder}
              onFinishAndSave={handleFinishAndSaveMatch}
              onCancelLiveMatch={() => handleCancelLiveMatch(activeLiveSession.matchId)}
              onExit={() => {
                setActiveLiveMatchId(null);
                setEditingSavedMatchId(null);
              }}
            />
          ) : activeTab === 'home' ? (
            <HomePanel
              profiles={visibleProfiles}
              matches={activeMatchesMap}
              liveMatches={state.liveMatches}
              currentProfileId={state.localAccount.profileId}
              isAdmin={state.localAccount.isAdmin}
              selectedPlayerIds={validSelectedPlayers.map((p) => p.id)}
              myVisibleProfileIds={effectiveMyVisibleProfileIds}
              onToggleSelectPlayer={handleToggleSelectPlayer}
              onHideProfile={handleHideProfile}
              onStartSetup={handleOpenNewMatchSetup}
              onJoinLiveMatch={(id) => {
                const live = state.liveMatches[id];
                if (live) {
                  setState((prev) => {
                    const selfId = prev.localAccount?.profileId;
                    const cur = prev.settings.myVisibleProfileIds ?? (selfId ? [selfId] : []);
                    return {
                      ...prev,
                      settings: {
                        ...prev.settings,
                        myVisibleProfileIds: Array.from(new Set([...cur, ...live.participantIds])),
                      },
                    };
                  });
                }
                setEditingSavedMatchId(null);
                setActiveLiveMatchId(id);
              }}
              onCancelLiveMatch={handleCancelLiveMatch}
              onCreateUnclaimedPlayer={handleCreateManualPlayer}
              onOpenImport={() => setShowImportModal(true)}
            />
          ) : activeTab === 'history' ? (
            <MatchHistoryPanel
              matches={visibleMatchesList}
              profiles={activeProfilesMap}
              currentProfileId={state.localAccount.profileId}
              myOwnedProfileIds={effectiveMyOwnedProfileIds}
              isAdmin={state.localAccount.isAdmin}
              onEditMatch={handleEditSavedMatch}
              onDeleteMatch={handleDeleteSavedMatch}
            />
          ) : activeTab === 'stats' ? (
            <StatsAndRankingsPanel
              matches={visibleMatchesList}
              profiles={activeProfilesMap}
              myVisibleProfileIds={effectiveMyVisibleProfileIds}
            />
          ) : (
            <SettingsPanel
              account={state.localAccount}
              groupConfig={state.groupConfig}
              settings={state.settings}
              profiles={activeProfilesMap}
              matches={activeMatchesMap}
              myVisibleProfileIds={effectiveMyVisibleProfileIds}
              myOwnedProfileIds={effectiveMyOwnedProfileIds}
              pendingSyncCount={state.pendingSyncQueue.length}
              connectionMessage={connMsg}
              onUpdateAccountIdentity={handleUpdateAccountIdentity}
              onUpdateTheme={(mode: ThemeMode) =>
                setState((prev) => ({
                  ...prev,
                  settings: { ...prev.settings, themeMode: mode },
                }))
              }
              onHideProfile={handleHideProfile}
              onShowProfile={handleShowProfile}
              onDeleteProfile={handleDeleteProfile}
              onOpenImport={() => setShowImportModal(true)}
              onExportJsonBackup={handleExportJsonBackup}
              onOpenAdmin={() => setShowAdminModal(true)}
              onOpenTutorial={openTutorialManually}
              onCheckUpdate={handleCheckUpdate}
              onToast={showToast}
            />
          )}
        </Suspense>
      </main>

      {/* Bottom Navigation Bar */}
      {!activeLiveSession && (
        <nav
          aria-label="Navegación principal"
          className="fixed bottom-0 inset-x-0 z-30 bg-[var(--ws-surface)]/95 backdrop-blur border-t border-[var(--ws-border)]"
          style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
        >
          <div className="max-w-2xl mx-auto grid grid-cols-4 px-2 py-1.5">
            {(
              [
                { id: 'home', label: ES_STRINGS.nav.home, icon: Home, badge: liveCount },
                { id: 'history', label: ES_STRINGS.nav.history, icon: History, badge: 0 },
                { id: 'stats', label: ES_STRINGS.nav.stats, icon: Trophy, badge: 0 },
                { id: 'settings', label: ES_STRINGS.nav.settings, icon: Settings, badge: 0 },
              ] as const
            ).map((nav) => {
              const Icon = nav.icon;
              const active = activeTab === nav.id;
              return (
                <button
                  key={nav.id}
                  type="button"
                  onClick={() => setActiveTab(nav.id)}
                  className={`py-1.5 rounded-xl flex flex-col items-center gap-0.5 relative transition ${
                    active ? 'text-[var(--ws-primary)] font-black' : 'text-[var(--ws-text-muted)] font-semibold'
                  }`}
                >
                  <div className="relative">
                    <Icon className="w-5 h-5" />
                    {nav.badge > 0 && (
                      <Radio className="w-3 h-3 text-[var(--ws-primary)] absolute -top-1 -right-2 animate-pulse" />
                    )}
                  </div>
                  <span className="text-[10px]">{nav.label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      )}

      {/* Modals */}
      {showNewMatchSetup && validSelectedPlayers.length > 0 && (
        <NewMatchSetupModal
          open={showNewMatchSetup}
          selectedPlayers={validSelectedPlayers}
          defaultOceania={state.settings.defaultOceania}
          defaultAmericas={state.settings.defaultAmericas}
          defaultEndOfRoundType={state.settings.defaultEndOfRoundType}
          onStartMatch={handleStartLiveMatch}
          onClose={() => setShowNewMatchSetup(false)}
        />
      )}

      <Suspense fallback={null}>
        {showImportModal && (
          <ImportBackupModal
            open={showImportModal}
            existingProfiles={activeProfilesMap}
            existingMatches={activeMatchesMap}
            hostProfileId={state.localAccount.profileId}
            onShowImportTutorial={() => openTutorialManually('import')}
            onCommitImport={handleCommitImport}
            onClose={() => setShowImportModal(false)}
          />
        )}

        {showAdminModal && (
          <AdminPanelModal
            open={showAdminModal}
            groupConfig={state.groupConfig}
            profiles={activeProfilesMap}
            matches={activeMatchesMap}
            onUpdateGroupConfig={(nextCfg) => {
              setState((prev) => ({ ...prev, groupConfig: nextCfg }));
              void syncHandleRef.current?.publishGroupConfig(nextCfg);
            }}
            onAdminUnclaim={(profileId) => {
              const res = adminUnclaimProfile(state.profiles, profileId);
              if (!res.ok) return { ok: false, message: res.error };
              setState((prev) => ({ ...prev, profiles: res.profiles }));
              publishOrQueueProfile(res.restored);
              return {
                ok: true,
                message: `Perfil «${res.restored.displayName}» desvinculado sin perder partidas.`,
              };
            }}
            onAdminMerge={(sourceId, targetId) => {
              const res = adminMergeProfiles(state.profiles, state.matches, sourceId, targetId);
              if (!res.ok) return { ok: false, message: res.error };
              setState((prev) => ({
                ...prev,
                profiles: res.profiles,
                matches: res.matches,
              }));
              void syncHandleRef.current?.publishBulk(
                Object.values(res.profiles),
                Object.values(res.matches)
              );
              return {
                ok: true,
                message: `Perfiles fusionados (${res.updatedMatchesCount} partidas actualizadas).`,
              };
            }}
            onAdminReassignMatch={(matchId, fromId, toId) => {
              const res = adminReassignMatchesForPlayer(state.matches, [matchId], fromId, toId);
              if (res.updatedCount === 0) {
                return { ok: false, message: 'No se pudo reasignar (el jugador destino ya está en esa partida).' };
              }
              setState((prev) => ({ ...prev, matches: res.matches }));
              if (res.matches[matchId]) publishOrQueueMatch(res.matches[matchId]);
              return { ok: true, message: 'Jugador reasignado en la partida sin pérdida de datos.' };
            }}
            onClose={() => setShowAdminModal(false)}
          />
        )}
      </Suspense>

      <TutorialOverlayModal
        active={activeTutorial}
        onComplete={() => {
          if (activeTutorial) {
            setState((prev) => ({
              ...prev,
              tutorialProgress: markTutorialCompleted(
                prev.tutorialProgress,
                activeTutorial.tutorial
              ),
            }));
          }
          setActiveTutorial(null);
        }}
      />

      <ShareAppModal
        open={showShareModal}
        inviteCode={state.groupConfig.inviteCode}
        onToast={showToast}
        onClose={() => setShowShareModal(false)}
      />

      <QuickAvatarPickerModal
        open={showQuickAvatarModal}
        displayName={state.localAccount.displayName}
        currentAvatarId={state.localAccount.avatarId}
        onSaveAvatar={(nextAvatarId) => {
          handleUpdateAccountIdentity(state.localAccount!.displayName, nextAvatarId);
          showToast('Avatar actualizado y sincronizado con el grupo.');
        }}
        onClose={() => setShowQuickAvatarModal(false)}
      />

      <UpdateChangelogModal
        open={updateModalOpen}
        currentVersion={currentVersionInfo}
        remoteUpdate={remoteUpdate}
        isDownloading={isDownloadingApk}
        downloadProgress={downloadProgress}
        onDownloadAndInstall={handleDownloadAndInstallUpdate}
        onClose={() => setUpdateModalOpen(false)}
      />

      {toast && (
        <div
          role="status"
          className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 max-w-[90vw] px-4 py-2.5 rounded-2xl bg-[#1a1816] text-white text-xs font-bold shadow-xl border border-white/15 text-center"
        >
          {toast}
        </div>
      )}
    </div>
  );
};

export default App;
