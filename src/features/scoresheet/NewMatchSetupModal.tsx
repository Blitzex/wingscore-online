import React, { useEffect, useMemo, useState } from 'react';
import { Dices, Play, X } from 'lucide-react';
import { BirdAvatar } from '../../components/BirdAvatar';
import { ES_STRINGS } from '../../i18n/es';
import {
  getAllowedEndOfRoundTypes,
  isFlockModeForPlayerCount,
  resolveExpansionsConfig,
} from '../../engine/scoringEngine';
import type {
  EndOfRoundType,
  MatchExpansionsConfig,
  PlayerProfile,
} from '../../types/wingscoreTypes';

interface NewMatchSetupModalProps {
  open: boolean;
  selectedPlayers: PlayerProfile[];
  defaultOceania: boolean;
  defaultAmericas: boolean;
  defaultEndOfRoundType: EndOfRoundType;
  onStartMatch: (config: MatchExpansionsConfig) => void;
  onClose: () => void;
}

export const NewMatchSetupModal: React.FC<NewMatchSetupModalProps> = ({
  open,
  selectedPlayers,
  defaultOceania,
  defaultAmericas,
  defaultEndOfRoundType,
  onStartMatch,
  onClose,
}) => {
  const playerCount = selectedPlayers.length;
  const allowedEndTypes = useMemo(() => getAllowedEndOfRoundTypes(playerCount), [playerCount]);

  const [oceania, setOceania] = useState(defaultOceania);
  const [americas, setAmericas] = useState(defaultAmericas);
  const [endOfRoundType, setEndOfRoundType] = useState<EndOfRoundType>(
    allowedEndTypes.includes(defaultEndOfRoundType)
      ? defaultEndOfRoundType
      : 'MAJORITY_OF_TARGETED_ITEM'
  );
  const [starterIdx, setStarterIdx] = useState(() =>
    playerCount > 0 ? Math.floor(Math.random() * playerCount) : 0
  );

  // Keep end-of-round board valid whenever player count changes (e.g. Duet only for 2 players)
  useEffect(() => {
    if (!allowedEndTypes.includes(endOfRoundType)) {
      setEndOfRoundType(allowedEndTypes[0] ?? 'MAJORITY_OF_TARGETED_ITEM');
    }
  }, [allowedEndTypes, endOfRoundType]);

  if (!open || playerCount === 0) return null;

  const isFlock = isFlockModeForPlayerCount(playerCount);
  const starter = selectedPlayers[starterIdx % playerCount];

  const handleRerollStarter = () => {
    if (playerCount <= 1) return;
    let next = Math.floor(Math.random() * playerCount);
    if (next === starterIdx % playerCount) {
      next = (next + 1) % playerCount;
    }
    setStarterIdx(next);
  };

  const handleStart = () => {
    const config = resolveExpansionsConfig(playerCount, {
      oceania,
      americas,
      endOfRoundType,
    });
    onStartMatch(config);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-3"
      role="dialog"
      aria-modal="true"
      aria-label="Configurar nueva partida"
    >
      <div className="w-full max-w-md ws-card overflow-hidden flex flex-col max-h-[88dvh]">
        <div className="ws-header px-5 py-4 flex items-center justify-between">
          <div>
            <h2 className="text-base font-black">Jugador inicial y expansiones</h2>
            <p className="text-[11px] opacity-90">
              {playerCount} {playerCount === 1 ? 'jugador' : 'jugadores'} en mesa
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar configuración"
            className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {/* Random start player card (like WingScore Start Player) */}
          <div className="ws-card-elevated p-4 flex flex-col items-center text-center gap-2">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--ws-primary)]">
              Jugador inicial sorteado
            </span>
            <BirdAvatar avatarId={starter.avatarId} alt={starter.displayName} size="xl" />
            <div className="text-lg font-black">{starter.displayName}</div>
            {playerCount > 1 && (
              <button
                type="button"
                onClick={handleRerollStarter}
                className="px-3 py-1 rounded-full ws-btn-secondary text-[11px] font-bold inline-flex items-center gap-1.5"
              >
                <Dices className="w-3.5 h-3.5 text-[var(--ws-primary)]" />
                Volver a sortear
              </button>
            )}
          </div>

          {/* Expansions toggles */}
          <div className="space-y-2">
            <div className="text-xs font-extrabold uppercase tracking-wider text-[var(--ws-primary)]">
              Expansiones
            </div>
            <label className="flex items-center gap-3 p-3 rounded-xl ws-card-elevated cursor-pointer">
              <input
                type="checkbox"
                checked={oceania}
                onChange={(e) => setOceania(e.target.checked)}
                className="w-4 h-4 accent-[var(--ws-primary)]"
              />
              <div>
                <div className="text-sm font-bold">{ES_STRINGS.expansions.oceania}</div>
                <div className="text-[11px] text-[var(--ws-text-muted)]">
                  Activa la fila de Néctar gastado por hábitat
                </div>
              </div>
            </label>

            <label className="flex items-center gap-3 p-3 rounded-xl ws-card-elevated cursor-pointer">
              <input
                type="checkbox"
                checked={americas}
                onChange={(e) => setAmericas(e.target.checked)}
                className="w-4 h-4 accent-[var(--ws-primary)]"
              />
              <div>
                <div className="text-sm font-bold">{ES_STRINGS.expansions.americas}</div>
                <div className="text-[11px] text-[var(--ws-text-muted)]">
                  Activa Puntos de los colibríes (admite valores negativos)
                </div>
              </div>
            </label>

            {isFlock && (
              <div className="flex items-center gap-3 p-3 rounded-xl bg-[var(--ws-primary-soft)] border border-[var(--ws-primary-border)]">
                <input type="checkbox" checked disabled className="w-4 h-4 accent-[var(--ws-primary)]" />
                <div>
                  <div className="text-sm font-extrabold">{ES_STRINGS.expansions.flockMode}</div>
                  <div className="text-[11px] text-[var(--ws-text-muted)]">
                    Activado automáticamente al jugar con 6 o 7 jugadores
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* End of round goal board */}
          <div className="space-y-2">
            <div className="text-xs font-extrabold uppercase tracking-wider text-[var(--ws-primary)]">
              {ES_STRINGS.endOfRound.sectionTitle}
            </div>
            <div className="space-y-2">
              {allowedEndTypes.map((type) => {
                const selected = endOfRoundType === type;
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setEndOfRoundType(type)}
                    className={`w-full p-3 rounded-xl border text-left transition ${
                      selected
                        ? 'bg-[var(--ws-primary-soft)] border-[var(--ws-primary)]'
                        : 'ws-card-elevated'
                    }`}
                  >
                    <div className="text-sm font-extrabold">{ES_STRINGS.endOfRound.labels[type]}</div>
                    <div className="text-[11px] text-[var(--ws-text-muted)] mt-0.5">
                      {ES_STRINGS.endOfRound.descriptions[type]}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div
          className="px-5 py-3.5 border-t border-[var(--ws-border)] bg-[var(--ws-surface-muted)] flex gap-2"
          style={{ paddingBottom: 'max(0.875rem, env(safe-area-inset-bottom, 0px))' }}
        >
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl ws-btn-secondary text-xs font-extrabold"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleStart}
            className="flex-1 py-2.5 rounded-xl ws-btn-primary text-sm font-extrabold inline-flex items-center justify-center gap-2"
          >
            <Play className="w-4 h-4" />
            Empezar partida
          </button>
        </div>
      </div>
    </div>
  );
};
