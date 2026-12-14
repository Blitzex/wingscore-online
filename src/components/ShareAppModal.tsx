import React, { useState } from 'react';
import { Copy, Share2, Smartphone, X } from 'lucide-react';
import { APP_INFO } from '../config/appInfo';
import { copyTextToClipboard, shareTextOrFile } from '../services/storageService';

type ShareTarget = 'android' | 'ios' | 'both';

interface ShareAppModalProps {
  open: boolean;
  inviteCode?: string;
  onToast: (msg: string) => void;
  onClose: () => void;
}

export const ShareAppModal: React.FC<ShareAppModalProps> = ({
  open,
  inviteCode,
  onToast,
  onClose,
}) => {
  const [target, setTarget] = useState<ShareTarget>('android');
  const [includeInviteCode, setIncludeInviteCode] = useState(false);

  if (!open) return null;

  const cleanCode = inviteCode?.trim() ?? '';

  const buildShareMessage = (): string => {
    const lines = ['WingScore Online — Puntuación, partidas en vivo y estadísticas de Wingspan:'];
    if (target === 'android' || target === 'both') {
      lines.push(`Android (descargar APK oficial): ${APP_INFO.latestReleaseUrl}`);
    }
    if (target === 'ios' || target === 'both') {
      lines.push(
        `iPhone / iOS (abrir en Safari → Compartir → Añadir a pantalla de inicio): ${APP_INFO.iosPwaUrl}`
      );
    }
    if (includeInviteCode && cleanCode) {
      lines.push(`Código privado del grupo: ${cleanCode}`);
    }
    return lines.join('\n');
  };

  const targetLabel =
    target === 'android' ? 'Android' : target === 'ios' ? 'iPhone' : 'Android e iPhone';

  const handleNativeShare = async () => {
    const ok = await shareTextOrFile(`WingScore Online (${targetLabel})`, buildShareMessage());
    if (ok) {
      onToast(`Enlace para ${targetLabel} listo para compartir.`);
    }
  };

  const handleCopyMessage = async () => {
    const ok = await copyTextToClipboard(buildShareMessage());
    if (ok) {
      onToast(`Mensaje para ${targetLabel} copiado al portapapeles.`);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-3"
      role="dialog"
      aria-modal="true"
      aria-label="Compartir WingScore Online"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md ws-card overflow-hidden flex flex-col max-h-[88dvh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="ws-header px-5 py-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Share2 className="w-5 h-5" />
            <div>
              <h2 className="text-base font-black leading-tight">Compartir WingScore Online</h2>
              <p className="text-[11px] opacity-90">Elige si compartes para Android, iPhone o ambos</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar compartir"
            className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-3">
          {/* Selector Android / iPhone / Ambos */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--ws-text-muted)]">
              ¿Para qué móvil lo compartes?
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'android', label: 'Android' },
                  { id: 'ios', label: 'iPhone' },
                  { id: 'both', label: 'Ambos' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTarget(opt.id)}
                  className={`py-2.5 px-2 rounded-xl text-xs font-extrabold border inline-flex items-center justify-center gap-1 transition ${
                    target === opt.id ? 'ws-btn-primary' : 'ws-btn-secondary'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Vista previa del enlace / instrucciones */}
          <div className="p-3 rounded-xl bg-[var(--ws-bg)] border border-[var(--ws-border)] space-y-2 text-xs">
            {(target === 'android' || target === 'both') && (
              <div className="space-y-0.5">
                <div className="font-extrabold text-[var(--ws-primary)]">Android (APK oficial)</div>
                <div className="text-[11px] font-mono text-[var(--ws-text-muted)] break-all">
                  {APP_INFO.latestReleaseUrl}
                </div>
              </div>
            )}
            {(target === 'ios' || target === 'both') && (
              <div className="space-y-0.5">
                <div className="font-extrabold text-[var(--ws-primary)]">iPhone / iOS (Safari)</div>
                <div className="text-[11px] font-mono text-[var(--ws-text-muted)] break-all">
                  {APP_INFO.iosPwaUrl}
                </div>
                <div className="text-[10px] text-[var(--ws-text-muted)]">
                  Abrir en Safari → Compartir (↑) → Añadir a pantalla de inicio.
                </div>
              </div>
            )}
          </div>

          {cleanCode && (
            <label className="flex items-center gap-2.5 p-3 rounded-xl ws-card-elevated cursor-pointer text-xs">
              <input
                type="checkbox"
                checked={includeInviteCode}
                onChange={(e) => setIncludeInviteCode(e.target.checked)}
                className="w-4 h-4 accent-[var(--ws-primary)]"
              />
              <span className="leading-snug">
                Incluir también el <strong>código privado del grupo</strong> al compartir
              </span>
            </label>
          )}
        </div>

        <div
          className="px-4 py-3.5 border-t border-[var(--ws-border)] bg-[var(--ws-surface-muted)] flex gap-2"
          style={{ paddingBottom: 'max(0.875rem, env(safe-area-inset-bottom, 0px))' }}
        >
          <button
            type="button"
            onClick={() => void handleCopyMessage()}
            className="px-4 py-2.5 rounded-xl ws-btn-secondary text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
          >
            <Copy className="w-3.5 h-3.5" />
            Copiar
          </button>
          <button
            type="button"
            onClick={() => void handleNativeShare()}
            className="flex-1 py-2.5 rounded-xl ws-btn-primary text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
          >
            <Share2 className="w-4 h-4" />
            Compartir ({targetLabel})
          </button>
        </div>
      </div>
    </div>
  );
};
