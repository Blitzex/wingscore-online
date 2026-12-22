import React, { useEffect, useMemo, useState } from 'react';
import { Check, Sparkles, X } from 'lucide-react';
import { BIRD_AVATARS } from '../data/birdAvatars';
import { BirdAvatar } from './BirdAvatar';

interface QuickAvatarPickerModalProps {
  open: boolean;
  displayName: string;
  currentAvatarId: string;
  onSaveAvatar: (avatarId: string) => void;
  onClose: () => void;
}

type AvatarFilterTab = 'new' | 'all';

export const QuickAvatarPickerModal: React.FC<QuickAvatarPickerModalProps> = ({
  open,
  displayName,
  currentAvatarId,
  onSaveAvatar,
  onClose,
}) => {
  const [selectedAvatarId, setSelectedAvatarId] = useState(currentAvatarId);
  const [filterTab, setFilterTab] = useState<AvatarFilterTab>('new');

  useEffect(() => {
    if (open) {
      setSelectedAvatarId(currentAvatarId);
      setFilterTab('new');
    }
  }, [open, currentAvatarId]);

  const newAvatars = useMemo(() => BIRD_AVATARS.filter((b) => b.isNew), []);
  const visibleList = filterTab === 'new' ? newAvatars : BIRD_AVATARS;
  const selectedDef = useMemo(
    () => BIRD_AVATARS.find((b) => b.id === selectedAvatarId) ?? BIRD_AVATARS[0],
    [selectedAvatarId]
  );

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-end sm:items-center justify-center p-3"
      role="dialog"
      aria-modal="true"
      aria-label="Cambiar avatar de perfil"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md ws-card overflow-hidden flex flex-col max-h-[86vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="ws-header px-4 py-3.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <BirdAvatar avatarId={selectedAvatarId} alt={displayName} size="md" />
            <div className="min-w-0">
              <div className="text-[10px] font-extrabold uppercase tracking-wider opacity-85">
                Cambiar mi avatar
              </div>
              <div className="text-sm font-black truncate">{displayName}</div>
              {selectedDef.label && (
                <div className="text-[11px] opacity-90 truncate">{selectedDef.label}</div>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar selector de avatar"
            className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3.5 space-y-3 overflow-y-auto">
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[var(--ws-bg)] border border-[var(--ws-border)]">
            <button
              type="button"
              onClick={() => setFilterTab('new')}
              className={`py-2 px-3 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition ${
                filterTab === 'new'
                  ? 'ws-btn-primary shadow-sm'
                  : 'text-[var(--ws-text-muted)] hover:text-[var(--ws-text)]'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              Nuevas ({newAvatars.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterTab('all')}
              className={`py-2 px-3 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition ${
                filterTab === 'all'
                  ? 'ws-btn-primary shadow-sm'
                  : 'text-[var(--ws-text-muted)] hover:text-[var(--ws-text)]'
              }`}
            >
              Todas ({BIRD_AVATARS.length})
            </button>
          </div>

          <div className="grid grid-cols-4 gap-2">
            {visibleList.map((bird) => {
              const isSelected = selectedAvatarId === bird.id;
              return (
                <button
                  key={bird.id}
                  type="button"
                  onClick={() => setSelectedAvatarId(bird.id)}
                  title={bird.label ?? `Ave ${bird.index + 1}`}
                  aria-label={bird.label ?? `Ave ${bird.index + 1}`}
                  className={`rounded-xl p-1 border-2 transition flex flex-col items-center gap-1 relative ${
                    isSelected
                      ? 'border-[var(--ws-primary)] bg-[var(--ws-primary-soft)]'
                      : 'border-[var(--ws-border)] bg-[var(--ws-bg)] hover:border-[var(--ws-primary)]/50'
                  }`}
                >
                  <img
                    src={bird.src}
                    alt={bird.label ?? `Ave ${bird.index + 1}`}
                    loading="lazy"
                    className="w-full aspect-square object-cover rounded-lg"
                  />
                  {bird.label && (
                    <span className="text-[9px] font-bold truncate w-full text-center text-[var(--ws-text-muted)]">
                      {bird.label}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="p-3.5 border-t border-[var(--ws-border)] bg-[var(--ws-surface-muted)] flex gap-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2.5 rounded-xl ws-btn-secondary text-xs font-extrabold"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => {
              onSaveAvatar(selectedAvatarId);
              onClose();
            }}
            className="flex-1 py-2.5 rounded-xl ws-btn-primary text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
          >
            <Check className="w-4 h-4" />
            Guardar avatar
          </button>
        </div>
      </div>
    </div>
  );
};
