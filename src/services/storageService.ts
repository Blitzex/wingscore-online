import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { Clipboard } from '@capacitor/clipboard';
import { Share } from '@capacitor/share';
import type { PersistedAppState } from '../types/wingscoreTypes';
import { APP_INFO } from '../config/appInfo';

export const STORAGE_KEY = 'wingscore_online_state_v1';
export const CURRENT_STATE_SCHEMA_VERSION = 3;

/**
 * Creates a completely clean initial state with ZERO hardcoded test players, matches, or group codes.
 */
export function createInitialAppState(): PersistedAppState {
  return {
    schemaVersion: CURRENT_STATE_SCHEMA_VERSION,
    localAccount: null,
    groupConfig: {
      globalModeEnabled: true,
      inviteCode: '',
      updatedAt: 0,
      revision: 0,
    },
    profiles: {},
    matches: {},
    liveMatches: {},
    friendProfileIds: [],
    pendingSyncQueue: [],
    tutorialProgress: {},
    settings: {
      themeMode: 'dark',
      defaultOceania: true,
      defaultAmericas: false,
      defaultEndOfRoundType: 'MAJORITY_OF_TARGETED_ITEM',
      showCategoryRuleHints: true,
      updateSourceUrl: APP_INFO.repoSlug,
      backendMode: 'relay',
      customBackendUrl: '',
      hiddenProfileIds: [],
      myVisibleProfileIds: null,
      featureFlags: {
        showDeveloperCredits: APP_INFO.showDeveloperCredits,
        enableFriendsModePreview: false,
      },
    },
    lastSyncedAt: null,
  };
}

/**
 * Lossless, backward-compatible migration layer for persisted local state.
 */
export function migratePersistedState(raw: Partial<PersistedAppState> | null | undefined): PersistedAppState {
  const base = createInitialAppState();
  if (!raw || typeof raw !== 'object') return base;

  const rawProfiles =
    raw.profiles && typeof raw.profiles === 'object' ? raw.profiles : {};
  const localProfileId =
    raw.localAccount && raw.localAccount.profileId ? raw.localAccount.profileId : null;
  const rawHidden = Array.isArray(raw.settings?.hiddenProfileIds)
    ? raw.settings.hiddenProfileIds
    : [];
  const hiddenProfileIds = Array.from(
    new Set(
      rawHidden.filter(
        (id): id is string => typeof id === 'string' && id.trim().length > 0 && id !== localProfileId
      )
    )
  );
  const hiddenSet = new Set(hiddenProfileIds);

  const rawMatches =
    raw.matches && typeof raw.matches === 'object' ? raw.matches : {};

  // Schema v3 migration: isolate each user's own circle into explicit opt-in myVisibleProfileIds
  // (yourself + players from matches you hosted/imported or played directly with, minus any already hidden).
  // Profiles imported by other group members with whom you haven't played stay cleanly in "Otros perfiles del grupo".
  let myVisibleProfileIds: string[] | null = null;
  if (Array.isArray(raw.settings?.myVisibleProfileIds)) {
    const cleaned = raw.settings.myVisibleProfileIds.filter(
      (id): id is string => typeof id === 'string' && id.trim().length > 0
    );
    if (localProfileId && !cleaned.includes(localProfileId)) {
      cleaned.unshift(localProfileId);
    }
    myVisibleProfileIds = Array.from(new Set(cleaned));
  } else if (localProfileId) {
    const ownCircleIds = new Set<string>([localProfileId]);
    for (const m of Object.values(rawMatches)) {
      if (!m || m.deleted) continue;
      const involvesSelf =
        m.hostProfileId === localProfileId ||
        m.participants.some((part) => part.playerId === localProfileId);
      if (!involvesSelf) continue;
      for (const part of m.participants) {
        if (!hiddenSet.has(part.playerId) && !rawProfiles[part.playerId]?.deleted) {
          ownCircleIds.add(part.playerId);
        }
      }
    }
    myVisibleProfileIds = Array.from(ownCircleIds);
  }

  return {
    ...base,
    ...raw,
    schemaVersion: CURRENT_STATE_SCHEMA_VERSION,
    localAccount: localProfileId ? raw.localAccount! : null,
    groupConfig: {
      ...base.groupConfig,
      ...(raw.groupConfig ?? {}),
      globalModeEnabled: raw.groupConfig?.globalModeEnabled ?? true,
      inviteCode: raw.groupConfig?.inviteCode?.trim() || base.groupConfig.inviteCode,
    },
    profiles: rawProfiles,
    matches: raw.matches && typeof raw.matches === 'object' ? raw.matches : {},
    liveMatches: raw.liveMatches && typeof raw.liveMatches === 'object' ? raw.liveMatches : {},
    friendProfileIds: Array.isArray(raw.friendProfileIds) ? raw.friendProfileIds : [],
    pendingSyncQueue: Array.isArray(raw.pendingSyncQueue) ? raw.pendingSyncQueue : [],
    tutorialProgress:
      raw.tutorialProgress && typeof raw.tutorialProgress === 'object' ? raw.tutorialProgress : {},
    settings: {
      ...base.settings,
      ...(raw.settings ?? {}),
      themeMode: raw.settings?.themeMode === 'light' ? 'light' : 'dark',
      hiddenProfileIds,
      myVisibleProfileIds,
      featureFlags: {
        ...base.settings.featureFlags,
        ...(raw.settings?.featureFlags ?? {}),
      },
    },
    lastSyncedAt: typeof raw.lastSyncedAt === 'number' ? raw.lastSyncedAt : null,
  };
}

export async function loadPersistedState(): Promise<PersistedAppState> {
  try {
    if (!Capacitor.isNativePlatform() && typeof navigator !== 'undefined' && navigator.storage?.persist) {
      void navigator.storage.persist().catch(() => {});
    }
    let raw: string | null = null;
    if (Capacitor.isNativePlatform()) {
      const res = await Preferences.get({ key: STORAGE_KEY });
      raw = res.value;
    } else if (typeof window !== 'undefined' && window.localStorage) {
      raw = window.localStorage.getItem(STORAGE_KEY);
    }
    if (!raw) return createInitialAppState();
    return migratePersistedState(JSON.parse(raw) as Partial<PersistedAppState>);
  } catch {
    return createInitialAppState();
  }
}

export async function savePersistedState(state: PersistedAppState): Promise<void> {
  const serialized = JSON.stringify(state);
  try {
    if (Capacitor.isNativePlatform()) {
      await Preferences.set({ key: STORAGE_KEY, value: serialized });
    }
  } catch {
    // fallback below
  }
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(STORAGE_KEY, serialized);
    }
  } catch {
    // ignore quota errors
  }
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (Capacitor.isNativePlatform()) {
      await Clipboard.write({ string: text });
      return true;
    }
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fallback
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export async function shareTextOrFile(title: string, text: string): Promise<boolean> {
  try {
    if (Capacitor.isNativePlatform()) {
      await Share.share({ title, text, dialogTitle: title });
      return true;
    }
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      await navigator.share({ title, text });
      return true;
    }
  } catch {
    // cancelled or unavailable
  }
  return copyTextToClipboard(text);
}

export function triggerJsonDownload(fileName: string, content: string): void {
  if (typeof document === 'undefined') return;
  const blob = new Blob([content], { type: 'application/json;charset=utf-8' });

  // On iOS Safari / standalone PWA, prefer Web Share API with File so users can tap "Guardar en Archivos"
  if (
    typeof navigator !== 'undefined' &&
    typeof File !== 'undefined' &&
    typeof navigator.share === 'function' &&
    /iPad|iPhone|iPod/.test(navigator.userAgent)
  ) {
    try {
      const file = new File([blob], fileName, { type: 'application/json' });
      if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
        void navigator.share({ title: fileName, files: [file] }).catch(() => {
          // user dismissed share sheet
        });
        return;
      }
    } catch {
      // fall through to standard anchor download
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
