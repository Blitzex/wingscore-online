import React, { useState } from 'react';
import { Share, Smartphone, X } from 'lucide-react';
import { isIOSPlatform, isStandalonePwa } from '../services/updaterService';

const DISMISS_KEY = 'wingscore_ios_install_banner_dismissed_v1';

/**
 * Compact install hint shown strictly on iOS Safari before the user adds the PWA
 * to their iPhone Home Screen. Never renders on Android or inside standalone installs.
 */
export const IosInstallBanner: React.FC = () => {
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return typeof window !== 'undefined' && window.localStorage.getItem(DISMISS_KEY) === '1';
    } catch {
      return false;
    }
  });

  if (dismissed || !isIOSPlatform() || isStandalonePwa()) {
    return null;
  }

  const handleDismiss = () => {
    setDismissed(true);
    try {
      window.localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // ignore storage errors
    }
  };

  return (
    <div className="ws-card-elevated p-3 border-[var(--ws-primary-border)] flex items-start gap-2.5 text-xs">
      <div className="w-8 h-8 rounded-xl bg-[var(--ws-primary-soft)] text-[var(--ws-primary)] flex items-center justify-center shrink-0 mt-0.5">
        <Smartphone className="w-4 h-4" />
      </div>
      <div className="min-w-0 flex-1 space-y-0.5">
        <div className="font-black text-[var(--ws-text)]">Instálala primero en tu iPhone</div>
        <p className="text-[11px] text-[var(--ws-text-muted)] leading-snug">
          Antes de entrar, pulsa{' '}
          <span className="inline-flex items-center gap-0.5 font-extrabold text-[var(--ws-primary)]">
            <Share className="w-3 h-3 inline" /> Compartir
          </span>{' '}
          en Safari → <strong>«Añadir a pantalla de inicio»</strong> y ábrela desde ese icono para que tu cuenta y partidas queden siempre guardadas y funcione offline.
        </p>
      </div>
      <button
        type="button"
        onClick={handleDismiss}
        aria-label="Cerrar aviso de instalación en iPhone"
        className="p-1 rounded-lg text-[var(--ws-text-muted)] hover:text-[var(--ws-text)] shrink-0"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
};
