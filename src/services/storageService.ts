import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { Clipboard } from '@capacitor/clipboard';
import { Share } from '@capacitor/share';
import type { PersistedAppState } from '../types/wingscoreTypes';
import { APP_INFO } from '../config/appInfo';
import { computeOwnProfileCircleIds } from '../engine/profileMergeEngine';

export const STORAGE_KEY = 'wingscore_online_state_v1';
export const CURRENT_STATE_SCHEMA_VERSION = 4;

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
      myOwnedProfileIds: null,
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

  const rawSchemaVersion = typeof raw.schemaVersion === 'number' ? raw.schemaVersion : 1;

  // Schema v4 migration:
  // Strictly separate each user's own personal circle (profiles created/imported by them or in matches they hosted)
  // from profiles imported by other group members (which must never leak into Inicio by default).
  // Also keeps the user's personally hidden profiles in their own dedicated list instead of mixing them with others'.
  let myOwnedProfileIds: string[] | null = null;
  let myVisibleProfileIds: string[] | null = null;

  if (localProfileId) {
    const computedOwnCircle = computeOwnProfileCircleIds(localProfileId, rawProfiles, rawMatches);
    const computedOwnSet = new Set(computedOwnCircle);

    if (rawSchemaVersion >= 4 && Array.isArray(raw.settings?.myOwnedProfileIds)) {
      const cleanedOwned = raw.settings.myOwnedProfileIds.filter(
        (id): id is string => typeof id === 'string' && id.trim().length > 0
      );
      myOwnedProfileIds = Array.from(new Set([localProfileId, ...cleanedOwned, ...computedOwnCircle]));
    } else {
      myOwnedProfileIds = computedOwnCircle;
    }

    if (rawSchemaVersion >= 4 && Array.isArray(raw.settings?.myVisibleProfileIds)) {
      const cleanedVisible = raw.settings.myVisibleProfileIds.filter(
        (id): id is string => typeof id === 'string' && id.trim().length > 0
      );
      myVisibleProfileIds = Array.from(new Set([localProfileId, ...cleanedVisible]));
    } else {
      // Upgrading from <= v3: derive default visible profiles strictly from the user's own circle
      // minus any profiles they personally hid (removes any third-party profiles that v3 leaked via other users' imports).
      myVisibleProfileIds = Array.from(
        new Set([
          localProfileId,
          ...computedOwnCircle.filter((id) => !hiddenSet.has(id) && !rawProfiles[id]?.deleted),
        ])
      );
      // If user had zero own matches yet (e.g. fresh account that hadn't imported), keep only themselves
      if (computedOwnSet.size <= 1) {
        myVisibleProfileIds = [localProfileId];
      }
    }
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
      myOwnedProfileIds,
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
