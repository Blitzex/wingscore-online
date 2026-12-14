import React, { useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import { WingScoreIcon } from '../../components/WingScoreIcon';
import {
  calculatePlacementAssistantPoints,
  getDisabledOptionsForPlayer,
  getPlacementBlocks,
  getPlayerOptionIndex,
  type PlacementAssistantKind,
  type PlacementSelections,
} from '../../engine/placementAssistantEngine';
import { ES_STRINGS } from '../../i18n/es';

interface PlacementAssistantModalProps {
  open: boolean;
  kind: PlacementAssistantKind;
  players: Array<{ id: string; name: string }>;
  initialSelections: PlacementSelections;
  onApply: (pointsByPlayerId: Record<string, number>, selections: PlacementSelections) => void;
  onClose: () => void;
}

export const PlacementAssistantModal: React.FC<PlacementAssistantModalProps> = ({
  open,
  kind,
  players,
  initialSelections,
  onApply,
  onClose,
}) => {
  const [selections, setSelections] = useState<PlacementSelections>(initialSelections);
  const [errorMsg, setErrorMsg] = useState('');

  const blocks = useMemo(() => getPlacementBlocks(kind), [kind]);
  const playerIds = useMemo(() => players.map((p) => p.id), [players]);

  const preview = useMemo(
    () => calculatePlacementAssistantPoints(kind, playerIds, selections),
    [kind, playerIds, selections]
  );

  if (!open) return null;

  const isNectar = kind === 'nectar';
  const isFlock = kind === 'roundGoalsFlock';

  const handleSelect = (blockIndex: number, playerId: string, optionIndex: number) => {
    setErrorMsg('');
    setSelections((prev) => ({
      ...prev,
      [blockIndex]: {
        ...(prev[blockIndex] ?? {}),
        [playerId]: optionIndex,
      },
    }));
  };

  const handleConfirm = () => {
    const calc = calculatePlacementAssistantPoints(kind, playerIds, selections);
    if (!calc.ok) {
      setErrorMsg(calc.errorMessage);
      return;
    }
    onApply(calc.pointsByPlayerId, selections);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-3"
      role="dialog"
      aria-modal="true"
      aria-label={isNectar ? ES_STRINGS.categories.nectar.label : ES_STRINGS.categories.roundGoals.label}
    >
      <div className="w-full max-w-lg ws-card overflow-hidden flex flex-col max-h-[90vh]">
        <div className="ws-header px-5 py-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <WingScoreIcon icon={isNectar ? 'nectar' : 'roundGoals'} className="w-7 h-7" />
            <div>
              <h2 className="text-base font-black">
                {isNectar
                  ? 'Clasificación de néctar gastado'
                  : 'Objetivos de fin de ronda · Mayoría (verde)'}
              </h2>
              <p className="text-[11px] opacity-90">
                {isFlock
                  ? 'Modo Bandada activo (6–7 jugadores · 5 puestos puntuables)'
                  : isNectar
                    ? '1.º = 5 pts · 2.º = 2 pts · Empates divididos hacia abajo'
                    : 'Selecciona el puesto de cada jugador por ronda'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar asistente"
            className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-4">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-[var(--ws-danger)]/15 border border-[var(--ws-danger)]/40 text-xs font-bold text-[var(--ws-danger)] flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {blocks.map((block) => (
            <div key={block.blockIndex} className="ws-card-elevated p-3 space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-black uppercase tracking-wider text-[var(--ws-primary)]">
                  {block.title}
                </h3>
                <div className="text-[10px] text-[var(--ws-text-muted)] font-mono">
                  {block.options
                    .filter((o) => !o.isNoneOption)
                    .map((o) => `${o.label}:${o.points}`)
                    .join(' · ')}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="text-[10px] text-[var(--ws-text-muted)]">
                      <th className="text-left py-1 pr-2 font-bold">Jugador</th>
                      {block.options.map((opt) => (
                        <th key={opt.index} className="text-center py-1 px-1 font-bold">
                          {opt.isNoneOption ? '0' : opt.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {players.map((player) => {
                      const currentOpt = getPlayerOptionIndex(selections, block, player.id);
                      const disabled = getDisabledOptionsForPlayer(
                        kind,
                        block.blockIndex,
                        playerIds,
                        selections,
                        player.id
                      );
                      return (
                        <tr
                          key={player.id}
                          className="border-t border-[var(--ws-border)]/60"
                        >
                          <td className="py-2 pr-2 font-bold truncate max-w-[96px]">{player.name}</td>
                          {block.options.map((opt) => {
                            const isSelected = currentOpt === opt.index;
                            const isDisabled = disabled.has(opt.index);
                            return (
                              <td key={opt.index} className="text-center py-1.5 px-1">
                                <button
                                  type="button"
                                  disabled={isDisabled && !isSelected}
                                  onClick={() => handleSelect(block.blockIndex, player.id, opt.index)}
                                  className={`w-7 h-7 rounded-full border-2 text-[10px] font-extrabold transition inline-flex items-center justify-center ${
                                    isSelected
                                      ? isDisabled
                                        ? 'border-[var(--ws-danger)] bg-[var(--ws-danger)]/20 text-[var(--ws-danger)]'
                                        : 'border-[var(--ws-primary)] bg-[var(--ws-primary)] text-[var(--ws-on-primary)]'
                                      : isDisabled
                                        ? 'border-[var(--ws-border)] opacity-25 cursor-not-allowed'
                                        : 'border-[var(--ws-border)] bg-[var(--ws-bg)]'
                                  }`}
                                  aria-label={`${player.name} ${block.title} ${opt.label}`}
                                >
                                  {isSelected ? '✓' : ''}
                                </button>
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ))}

          {/* Live points preview */}
          <div className="p-3 rounded-xl bg-[var(--ws-surface-muted)] border border-[var(--ws-border)]">
            <div className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--ws-text-muted)] mb-1.5">
              Vista previa de puntos
            </div>
            {preview.ok ? (
              <div className="flex flex-wrap gap-2">
                {players.map((p) => (
                  <span
                    key={p.id}
                    className="px-2.5 py-1 rounded-full bg-[var(--ws-surface)] border border-[var(--ws-border)] text-xs font-bold"
                  >
                    {p.name}:{' '}
                    <strong className="text-[var(--ws-primary)] font-mono">
                      {preview.pointsByPlayerId[p.id] ?? 0}
                    </strong>
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs font-bold text-[var(--ws-danger)]">{preview.errorMessage}</p>
            )}
          </div>
        </div>

        <div className="px-4 py-3.5 border-t border-[var(--ws-border)] bg-[var(--ws-surface-muted)] flex gap-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2.5 rounded-xl ws-btn-secondary text-xs font-extrabold"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            className="flex-1 py-2.5 rounded-xl ws-btn-primary text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
          >
            <CheckCircle2 className="w-4 h-4" />
            Aplicar puntos
          </button>
        </div>
      </div>
    </div>
  );
};
