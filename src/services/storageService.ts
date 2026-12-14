import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { Clipboard } from '@capacitor/clipboard';
import { Share } from '@capacitor/share';
import type { PersistedAppState } from '../types/wingscoreTypes';
import { APP_INFO } from '../config/appInfo';

export const STORAGE_KEY = 'wingscore_online_state_v1';
export const CURRENT_STATE_SCHEMA_VERSION = 1;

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

  return {
    ...base,
    ...raw,
    schemaVersion: CURRENT_STATE_SCHEMA_VERSION,
    localAccount: raw.localAccount && raw.localAccount.profileId ? raw.localAccount : null,
    groupConfig: {
      ...base.groupConfig,
      ...(raw.groupConfig ?? {}),
      globalModeEnabled: raw.groupConfig?.globalModeEnabled ?? true,
      inviteCode: raw.groupConfig?.inviteCode?.trim() || base.groupConfig.inviteCode,
    },
    profiles: raw.profiles && typeof raw.profiles === 'object' ? raw.profiles : {},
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
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
