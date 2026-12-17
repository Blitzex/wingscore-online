import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { APP_INFO } from '../config/appInfo';

export interface AppVersionInfo {
  versionCode: number;
  versionName: string;
  packageName: string;
}

export interface RemoteUpdateInfo {
  versionCode: number;
  versionName: string;
  apkUrl: string;
  changelog: string;
  publishedAt?: string;
}

export interface DownloadProgressEvent {
  percent: number;
  downloadedBytes: number;
  totalBytes: number;
}

export interface BackgroundUpdaterStatus {
  notificationsGranted: boolean;
  updateChannelEnabled: boolean;
  ignoringBatteryOptimizations: boolean;
  jobScheduled: boolean;
  lastCheckAtMs: number;
  lastCheckSource: string;
  lastCheckResult: string;
  lastRemoteVersion: string;
  checkCount: number;
}

interface ApkUpdaterNativePlugin {
  getAppVersion(): Promise<AppVersionInfo>;
  canRequestPackageInstalls(): Promise<{ allowed: boolean }>;
  openInstallPermissionSettings(): Promise<void>;
  openAppBatterySettings(): Promise<void>;
  getBackgroundUpdaterStatus(): Promise<BackgroundUpdaterStatus>;
  runBackgroundCheckNow(): Promise<BackgroundUpdaterStatus>;
  downloadAndInstall(options: {
    apkUrl: string;
    fileName?: string;
  }): Promise<{ status: 'installer_launched' | 'permission_required'; message?: string; bytes?: number }>;
  openReleaseUrl(options: { url: string }): Promise<{ status: 'browser_opened' }>;
  addListener(
    eventName: 'downloadProgress',
    listenerFunc: (event: DownloadProgressEvent) => void
  ): Promise<PluginListenerHandle>;
}

const ApkUpdaterNative = registerPlugin<ApkUpdaterNativePlugin>('ApkUpdater');

export const FALLBACK_APP_VERSION: AppVersionInfo = {
  versionCode: APP_INFO.versionCode,
  versionName: APP_INFO.versionName,
  packageName: 'com.wingscoreonline.app',
};

export function isAndroidNative(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export function isIOSPlatform(): boolean {
  if (Capacitor.getPlatform() === 'ios') return true;
  if (typeof navigator !== 'undefined') {
    if (/iPad|iPhone|iPod/.test(navigator.userAgent)) return true;
    // Modern iPadOS reports MacIntel with multi-touch screen
    if (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) return true;
  }
  return false;
}

export function isStandalonePwa(): boolean {
  if (Capacitor.isNativePlatform()) return true;
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  if (nav.standalone === true) return true;
  return Boolean(window.matchMedia?.('(display-mode: standalone)').matches);
}

/**
 * Forces a clean Service Worker update check and reloads the iOS/Web PWA if a new bundle is ready.
 * Never wipes localStorage or user account data.
 */
export async function refreshPwaForUpdate(): Promise<{ updated: boolean; message: string }> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return { updated: false, message: 'Recarga la página en Safari para comprobar la última versión.' };
  }
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg) {
      window.location.reload();
      return { updated: true, message: 'Actualizando WingScore Online...' };
    }
    await reg.update();
    if (reg.waiting) {
      reg.waiting.postMessage({ type: 'SKIP_WAITING' });
      window.location.reload();
      return { updated: true, message: 'Nueva versión aplicada.' };
    }
    return { updated: false, message: `Ya tienes la última versión (v${APP_INFO.versionName}).` };
  } catch {
    return { updated: false, message: 'No se pudo comprobar en este momento. Inténtalo con conexión.' };
  }
}

export function compareVersionNames(a: string, b: string): number {
  const parse = (v: string) =>
    v
      .trim()
      .replace(/^v/i, '')
      .split('.')
      .map((part) => parseInt(part.replace(/[^0-9].*$/, ''), 10) || 0);
  const pa = parse(a);
  const pb = parse(b);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

export async function getCurrentAppVersion(): Promise<AppVersionInfo> {
  if (isAndroidNative()) {
    try {
      return await ApkUpdaterNative.getAppVersion();
    } catch {
      return FALLBACK_APP_VERSION;
    }
  }
  return FALLBACK_APP_VERSION;
}

export async function getBackgroundUpdaterStatus(): Promise<BackgroundUpdaterStatus | null> {
  if (!isAndroidNative()) return null;
  try {
    return await ApkUpdaterNative.getBackgroundUpdaterStatus();
  } catch {
    return null;
  }
}

export async function runBackgroundUpdaterCheckNow(): Promise<BackgroundUpdaterStatus | null> {
  if (!isAndroidNative()) return null;
  try {
    return await ApkUpdaterNative.runBackgroundCheckNow();
  } catch {
    return null;
  }
}

export async function openAppBatterySettings(): Promise<boolean> {
  if (!isAndroidNative()) return false;
  try {
    await ApkUpdaterNative.openAppBatterySettings();
    return true;
  } catch {
    return false;
  }
}

function parseRemotePayload(
  obj: Record<string, unknown>
): { ok: true; info: RemoteUpdateInfo } | { ok: false; error: string } {
  if (typeof obj.apkUrl === 'string' && obj.apkUrl.trim()) {
    const versionCode = Number(obj.versionCode) || 0;
    const versionName =
      typeof obj.versionName === 'string' && obj.versionName.trim()
        ? obj.versionName.trim()
        : `v${versionCode}`;
    const highlights = Array.isArray(obj.highlights)
      ? obj.highlights
          .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
          .map((x) => `- ${x.trim()}`)
      : [];
    const changelog =
      highlights.length > 0
        ? highlights.join('\n')
        : typeof obj.releaseNotes === 'string'
          ? obj.releaseNotes.trim()
          : '';
    return {
      ok: true,
      info: {
        versionCode,
        versionName,
        apkUrl: obj.apkUrl.trim(),
        changelog,
        publishedAt: typeof obj.publishedAt === 'string' ? obj.publishedAt : undefined,
      },
    };
  }

  if (typeof obj.tag_name === 'string' && Array.isArray(obj.assets)) {
    const asset = (obj.assets as Array<Record<string, unknown>>).find(
      (a) =>
        typeof a.name === 'string' &&
        a.name.toLowerCase().endsWith('.apk') &&
        typeof a.browser_download_url === 'string'
    );
    if (!asset) {
      return { ok: false, error: `La release ${obj.tag_name} no contiene ningún .apk.` };
    }
    const versionName = obj.tag_name.replace(/^v/i, '');
    return {
      ok: true,
      info: {
        versionCode: 0,
        versionName,
        apkUrl: String(asset.browser_download_url),
        changelog: typeof obj.body === 'string' ? obj.body : `Release ${obj.tag_name}`,
        publishedAt: typeof obj.published_at === 'string' ? obj.published_at : undefined,
      },
    };
  }

  return { ok: false, error: 'Formato de manifiesto no reconocido.' };
}

export function isRemoteNewer(current: AppVersionInfo, remote: RemoteUpdateInfo): boolean {
  if (remote.versionCode > 0 && current.versionCode > 0 && remote.versionCode !== current.versionCode) {
    return remote.versionCode > current.versionCode;
  }
  return compareVersionNames(remote.versionName, current.versionName) > 0;
}

/**
 * Checks dist-apk/version.json FIRST (zero GitHub API rate-limit, matches UpdateCheckWorker.java)
 * and falls back to GitHub Releases API when given a "owner/repo" slug.
 */
export async function checkForAppUpdate(
  sourceInput: string
): Promise<{ hasUpdate: boolean; current: AppVersionInfo; latest?: RemoteUpdateInfo; error?: string }> {
  const current = await getCurrentAppVersion();
  const trimmed = sourceInput.trim();
  if (!trimmed) {
    return { hasUpdate: false, current, error: 'Configura una fuente de actualización válida.' };
  }

  const urls: string[] = [];
  if (/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(trimmed)) {
    urls.push(
      `https://raw.githubusercontent.com/${trimmed}/main/dist-apk/version.json?t=${Date.now()}`,
      `https://api.github.com/repos/${trimmed}/releases/latest`
    );
  } else {
    urls.push(trimmed);
  }

  let lastError = 'No se pudo comprobar la actualización.';
  for (const url of urls) {
    try {
      const res = await fetch(url, { headers: { Accept: 'application/json' }, cache: 'no-store' });
      if (!res.ok) {
        lastError =
          res.status === 404
            ? 'No se encontró ninguna release o version.json publicado (404).'
            : `Error HTTP ${res.status} al comprobar actualizaciones.`;
        continue;
      }
      const json = (await res.json()) as Record<string, unknown>;
      const parsed = parseRemotePayload(json);
      if (!parsed.ok) {
        lastError = parsed.error;
        continue;
      }
      return {
        hasUpdate: isRemoteNewer(current, parsed.info),
        current,
        latest: parsed.info,
      };
    } catch (err) {
      lastError = err instanceof Error ? err.message : 'Error de red al comprobar actualizaciones.';
    }
  }

  return { hasUpdate: false, current, error: lastError };
}

export async function downloadAndInstallApk(
  apkUrl: string,
  onProgress?: (event: DownloadProgressEvent) => void
): Promise<{ ok: boolean; status?: string; message: string }> {
  if (isIOSPlatform()) {
    return {
      ok: false,
      status: 'ios_unsupported',
      message: 'Las descargas directas de APK solo están disponibles en Android.',
    };
  }
  if (!isAndroidNative()) {
    if (typeof window !== 'undefined') {
      window.open(apkUrl, '_blank', 'noopener,noreferrer');
    }
    return {
      ok: true,
      status: 'browser_download',
      message: 'Descarga oficial iniciada en el navegador. Toca el archivo descargado para actualizar.',
    };
  }

  let listener: PluginListenerHandle | null = null;
  try {
    if (onProgress) {
      listener = await ApkUpdaterNative.addListener('downloadProgress', (ev) => {
        onProgress(ev);
      });
    }
    const result = await ApkUpdaterNative.downloadAndInstall({
      apkUrl,
      fileName: 'WingScore-Online-update.apk',
    });
    if (result.status === 'permission_required') {
      return {
        ok: true,
        status: 'permission_required',
        message:
          result.message ||
          "Activa 'Permitir desde esta fuente' en Android y vuelve a pulsar Actualizar.",
      };
    }
    return {
      ok: true,
      status: result.status,
      message: 'Actualización descargada. Confirma la instalación en Android para actualizar.',
    };
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error
          ? err.message
          : 'No se pudo descargar o instalar la actualización.',
    };
  } finally {
    if (listener) {
      await listener.remove().catch(() => {});
    }
  }
}
