import React, { useState } from 'react';
import { BookOpen, ChevronLeft, ChevronRight, Sparkles, X } from 'lucide-react';
import type { ActiveTutorialResolution } from './tutorialEngine';

interface TutorialOverlayModalProps {
  active: ActiveTutorialResolution | null;
  onComplete: () => void;
}

export const TutorialOverlayModal: React.FC<TutorialOverlayModalProps> = ({
  active,
  onComplete,
}) => {
  const [stepIdx, setStepIdx] = useState(0);

  if (!active) return null;

  const safeIdx = Math.min(stepIdx, active.steps.length - 1);
  const step = active.steps[safeIdx];
  const isLast = safeIdx >= active.steps.length - 1;

  const handleClose = () => {
    setStepIdx(0);
    onComplete();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-3"
      role="dialog"
      aria-modal="true"
      aria-label={active.tutorial.title}
    >
      <div className="w-full max-w-md ws-card overflow-hidden shadow-2xl">
        <div className="ws-header px-5 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              {active.mode === 'delta' ? (
                <Sparkles className="w-5 h-5" />
              ) : (
                <BookOpen className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase tracking-wider opacity-85">
                {active.mode === 'delta'
                  ? `Novedades v${active.tutorial.version}`
                  : `Guía rápida · Paso ${safeIdx + 1} de ${active.steps.length}`}
              </div>
              <h2 className="text-sm font-black truncate">{active.tutorial.title}</h2>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Cerrar tutorial"
            className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3">
          <h3 className="text-base font-extrabold leading-snug">{step.title}</h3>
          <p className="text-sm leading-relaxed text-[var(--ws-text-muted)]">{step.body}</p>
          {step.highlightTip && (
            <div className="p-3 rounded-xl bg-[var(--ws-primary-soft)] border border-[var(--ws-primary-border)] text-xs font-semibold">
              {step.highlightTip}
            </div>
          )}

          {active.steps.length > 1 && (
            <div className="flex items-center justify-center gap-1.5 pt-2">
              {active.steps.map((s, idx) => (
                <span
                  key={s.id}
                  className={`h-1.5 rounded-full transition-all ${
                    idx === safeIdx ? 'w-6 bg-[var(--ws-primary)]' : 'w-1.5 bg-[var(--ws-border)]'
                  }`}
                />
              ))}
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-[var(--ws-border)] flex items-center justify-between gap-2 bg-[var(--ws-surface-muted)]">
          {safeIdx > 0 ? (
            <button
              type="button"
              onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
              className="px-3.5 py-2 rounded-xl ws-btn-secondary text-xs font-bold inline-flex items-center gap-1"
            >
              <ChevronLeft className="w-4 h-4" />
              Anterior
            </button>
          ) : (
            <button
              type="button"
              onClick={handleClose}
              className="px-3.5 py-2 rounded-xl text-xs font-bold text-[var(--ws-text-muted)]"
            >
              Omitir
            </button>
          )}

          {isLast ? (
            <button
              type="button"
              onClick={handleClose}
              className="px-5 py-2.5 rounded-xl ws-btn-primary text-xs font-extrabold"
            >
              Entendido
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setStepIdx((i) => i + 1)}
              className="px-5 py-2.5 rounded-xl ws-btn-primary text-xs font-extrabold inline-flex items-center gap-1"
            >
              Siguiente
              <ChevronRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
