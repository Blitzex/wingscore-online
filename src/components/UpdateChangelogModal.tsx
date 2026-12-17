import React, { useMemo } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Download,
  ExternalLink,
  Sparkles,
  X,
} from 'lucide-react';
import { APP_INFO } from '../config/appInfo';
import type {
  AppVersionInfo,
  DownloadProgressEvent,
  RemoteUpdateInfo,
} from '../services/updaterService';

interface UpdateChangelogModalProps {
  open: boolean;
  currentVersion: AppVersionInfo;
  remoteUpdate: RemoteUpdateInfo | null;
  isDownloading: boolean;
  downloadProgress: DownloadProgressEvent | null;
  onDownloadAndInstall: () => void;
  onClose: () => void;
}

export const UpdateChangelogModal: React.FC<UpdateChangelogModalProps> = ({
  open,
  currentVersion,
  remoteUpdate,
  isDownloading,
  downloadProgress,
  onDownloadAndInstall,
  onClose,
}) => {
  const items = useMemo(() => {
    if (!remoteUpdate?.changelog) return [];
    return remoteUpdate.changelog
      .split(/\r?\n+/)
      .map((l) => l.replace(/^[\s•\-*]+/, '').trim())
      .filter((l) => l.length > 0 && !l.startsWith('#'));
  }, [remoteUpdate?.changelog]);

  if (!open || !remoteUpdate) return null;

  const hasUpdate =
    remoteUpdate.versionCode > currentVersion.versionCode ||
    remoteUpdate.versionName !== currentVersion.versionName;

  const pct = downloadProgress?.percent ?? 0;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-3"
      role="dialog"
      aria-modal="true"
      aria-label="Novedades de actualización"
    >
      <div className="w-full max-w-md ws-card overflow-hidden shadow-2xl flex flex-col max-h-[88vh]">
        <div className="ws-header px-5 py-4 relative">
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar novedades"
            className="absolute top-3.5 right-3.5 w-8 h-8 rounded-full bg-white/15 flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-3 pr-8">
            <div className="w-11 h-11 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
              <Sparkles className="w-6 h-6" />
            </div>
            <div>
              <div className="text-[10px] font-extrabold uppercase tracking-wider opacity-85">
                {hasUpdate ? 'Nueva versión disponible' : 'Estás al día'}
              </div>
              <h2 className="text-base font-black leading-tight">
                {APP_INFO.appName} v{remoteUpdate.versionName}
              </h2>
            </div>
          </div>

          <div className="mt-3 flex items-center flex-wrap gap-2 text-[11px]">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/25 font-mono font-bold">
              v{currentVersion.versionName}
              <ArrowRight className="w-3 h-3" />
              v{remoteUpdate.versionName}
            </span>
            <span className="opacity-90">Tus partidas y cuenta se conservan intactas</span>
          </div>
        </div>

        <div className="p-4 overflow-y-auto space-y-2.5">
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--ws-text-muted)]">
            Qué hay de nuevo ({items.length})
          </div>

          {items.length > 0 ? (
            <div className="space-y-2">
              {items.map((text, idx) => (
                <div
                  key={idx}
                  className="p-3 rounded-xl ws-card-elevated text-xs leading-relaxed font-medium"
                >
                  • {text}
                </div>
              ))}
            </div>
          ) : (
            <div className="p-3 rounded-xl ws-card-elevated text-xs">
              Mejoras generales de estabilidad y rendimiento.
            </div>
          )}

          {isDownloading && (
            <div className="p-3 rounded-xl bg-[var(--ws-primary-soft)] border border-[var(--ws-primary-border)] space-y-2">
              <div className="flex items-center justify-between text-xs font-bold">
                <span>Descargando APK...</span>
                <span className="font-mono">{pct > 0 ? `${pct}%` : '...'}</span>
              </div>
              <div className="h-2 rounded-full bg-[var(--ws-bg)] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[var(--ws-primary)] transition-all"
                  style={{ width: `${Math.max(8, pct)}%` }}
                />
              </div>
            </div>
          )}
        </div>

        <div className="p-4 border-t border-[var(--ws-border)] bg-[var(--ws-surface-muted)] flex flex-col gap-2">
          {hasUpdate ? (
            <div className="space-y-1.5">
              <button
                type="button"
                disabled={isDownloading}
                onClick={onDownloadAndInstall}
                className="w-full py-3 rounded-xl ws-btn-primary font-extrabold text-sm flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <Download className="w-4 h-4" />
                {isDownloading
                  ? `Descargando v${remoteUpdate.versionName}...`
                  : `Actualizar a v${remoteUpdate.versionName}`}
              </button>
              <p className="text-[10px] text-center text-[var(--ws-text-muted)]">
                Se descarga e instala directamente dentro de la app · tus partidas se conservan intactas
              </p>
            </div>
          ) : (
            <div className="w-full py-2.5 rounded-xl bg-emerald-500/15 text-emerald-500 font-extrabold text-xs flex items-center justify-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              Ya tienes la última versión instalada
            </div>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2 rounded-xl ws-btn-secondary font-bold text-xs"
            >
              {hasUpdate ? 'Más tarde' : 'Cerrar'}
            </button>
            {remoteUpdate.apkUrl && (
              <a
                href={remoteUpdate.apkUrl}
                target="_blank"
                rel="noreferrer"
                className="px-3 py-2 rounded-xl ws-btn-secondary font-semibold text-xs inline-flex items-center gap-1"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Enlace APK
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
