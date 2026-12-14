import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRightLeft,
  Calculator,
  CheckCircle2,
  Eye,
  HelpCircle,
  Radio,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react';
import { WingScoreIcon } from '../../components/WingScoreIcon';
import { BirdAvatar } from '../../components/BirdAvatar';
import { ES_STRINGS } from '../../i18n/es';
import {
  createEmptyDraftScore,
  evaluateMatchScores,
  finalizeScoreInputOnBlur,
  formatExpansionCombinationLabel,
  getExpansionCombinationKey,
  sanitizeScoreInput,
  SCORE_CATEGORIES,
} from '../../engine/scoringEngine';
import type {
  PlacementAssistantKind,
  PlacementSelections,
} from '../../engine/placementAssistantEngine';
import { PlacementAssistantModal } from './PlacementAssistantModal';
import type { WingScoreIconKey } from '../../assets/wingscoreIcons';
import type {
  DraftPlayerScoreInput,
  LiveMatchSession,
  PlayerMatchScore,
  PlayerProfile,
  ScoreCategoryKey,
} from '../../types/wingscoreTypes';

interface ScoreSheetPanelProps {
  session: LiveMatchSession;
  profiles: Record<string, PlayerProfile>;
  currentProfileId: string;
  isAdmin?: boolean;
  isOnline: boolean;
  isEditingSavedMatch?: boolean;
  onUpdateDrafts: (nextDrafts: Record<string, DraftPlayerScoreInput>) => void;
  onTransferRecorder: (nextRecorderProfileId: string) => void;
  onFinishAndSave: (result: {
    participants: PlayerMatchScore[];
    tieBreakerUsed: boolean;
    durationMinutes: number;
  }) => void;
  onCancelLiveMatch?: () => void;
  onExit: () => void;
}

const CATEGORY_ICON_MAP: Record<ScoreCategoryKey, WingScoreIconKey> = {
  feathers: 'feathers',
  bonusCards: 'bonusCards',
  roundGoals: 'roundGoals',
  eggs: 'eggs',
  foodOnCards: 'foodOnCards',
  tuckedCards: 'tuckedCards',
  nectar: 'nectar',
  hummingbirds: 'hummingbirds',
  duetTokens: 'duetTokens',
};

export const ScoreSheetPanel: React.FC<ScoreSheetPanelProps> = ({
  session,
  profiles,
  currentProfileId,
  isAdmin = false,
  isOnline,
  isEditingSavedMatch = false,
  onUpdateDrafts,
  onTransferRecorder,
  onFinishAndSave,
  onCancelLiveMatch,
  onExit,
}) => {
  const [assistantKind, setAssistantKind] = useState<PlacementAssistantKind | null>(null);
  const [ruleInfo, setRuleInfo] = useState<{ title: string; body: string } | null>(null);
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const [calculated, setCalculated] = useState(false);
  const [tieBreakerAlert, setTieBreakerAlert] = useState(false);

  const canEdit = session.activeRecorderProfileId === currentProfileId;
  const canCancelLive =
    !isEditingSavedMatch &&
    Boolean(onCancelLiveMatch) &&
    (canEdit ||
      isAdmin ||
      session.hostProfileId === currentProfileId ||
      session.participantIds.includes(currentProfileId));
  const activeRecorderName =
    profiles[session.activeRecorderProfileId]?.displayName ?? 'Registrador';

  const participantsInfo = useMemo(
    () =>
      session.participantIds.map((pid) => ({
        id: pid,
        profile: profiles[pid],
        name: profiles[pid]?.displayName ?? pid,
      })),
    [session.participantIds, profiles]
  );

  // Eligible linked accounts to receive recorder handoff
  const eligibleHandoffPlayers = useMemo(
    () =>
      participantsInfo.filter(
        (p) => p.id !== currentProfileId && p.profile?.status === 'claimed'
      ),
    [participantsInfo, currentProfileId]
  );

  const visibleCategories = useMemo(
    () => SCORE_CATEGORIES.filter((c) => c.isVisible(session.expansions)),
    [session.expansions]
  );

  const liveEvaluation = useMemo(
    () => evaluateMatchScores(session.participantIds, session.draftScores, session.expansions),
    [session.participantIds, session.draftScores, session.expansions]
  );

  const updateCell = (playerId: string, field: keyof DraftPlayerScoreInput, value: string) => {
    if (!canEdit) return;
    setCalculated(false);
    const current = session.draftScores[playerId] ?? createEmptyDraftScore();
    onUpdateDrafts({
      ...session.draftScores,
      [playerId]: {
        ...current,
        [field]: value,
      },
    });
  };

  const toggleNegativeSign = (playerId: string) => {
    if (!canEdit) return;
    const current = session.draftScores[playerId]?.hummingbirds ?? '';
    const next = current.startsWith('-') ? current.slice(1) : `-${current}`;
    updateCell(playerId, 'hummingbirds', sanitizeScoreInput(next, 'both'));
  };

  const buildInitialAssistantSelections = (kind: PlacementAssistantKind): PlacementSelections => {
    const out: PlacementSelections = {};
    for (const pid of session.participantIds) {
      const draft = session.draftScores[pid];
      const map = kind === 'nectar' ? draft?.nectarPlacements : draft?.roundGoalPlacements;
      if (!map) continue;
      for (const [blockStr, optIdx] of Object.entries(map)) {
        const blockIdx = Number(blockStr);
        out[blockIdx] = { ...(out[blockIdx] ?? {}), [pid]: optIdx };
      }
    }
    return out;
  };

  const handleApplyAssistant = (
    pointsByPlayerId: Record<string, number>,
    selections: PlacementSelections
  ) => {
    if (!canEdit || !assistantKind) return;
    setCalculated(false);
    const nextDrafts = { ...session.draftScores };
    const isNectar = assistantKind === 'nectar';

    for (const pid of session.participantIds) {
      const prev = nextDrafts[pid] ?? createEmptyDraftScore();
      const playerPlacementMap: Record<number, number> = {};
      for (const [bStr, playerMap] of Object.entries(selections)) {
        if (typeof playerMap[pid] === 'number') {
          playerPlacementMap[Number(bStr)] = playerMap[pid];
        }
      }
      nextDrafts[pid] = {
        ...prev,
        ...(isNectar
          ? {
              nectar: String(pointsByPlayerId[pid] ?? 0),
              nectarPlacements: playerPlacementMap,
            }
          : {
              roundGoals: String(pointsByPlayerId[pid] ?? 0),
              roundGoalPlacements: playerPlacementMap,
            }),
      };
    }
    onUpdateDrafts(nextDrafts);
  };

  const handleCalculateAndSave = () => {
    if (!canEdit) return;
    const evaluated = evaluateMatchScores(
      session.participantIds,
      session.draftScores,
      session.expansions
    );
    setCalculated(true);
    if (evaluated.tieBreakerUsed) {
      setTieBreakerAlert(true);
    }
    const elapsedMin = Math.max(
      1,
      Math.round((Date.now() - new Date(session.startedAt).getTime()) / 60_000)
    );
    onFinishAndSave({
      participants: evaluated.participants,
      tieBreakerUsed: evaluated.tieBreakerUsed,
      durationMinutes: Number.isFinite(elapsedMin) && elapsedMin < 1440 ? elapsedMin : 45,
    });
  };

  const comboLabel = formatExpansionCombinationLabel(getExpansionCombinationKey(session.expansions));

  return (
    <div className="space-y-3 pb-safe">
      {/* Top status & recorder control bar */}
      <div className="ws-card p-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onExit}
            aria-label="Volver"
            className="p-2 rounded-xl ws-btn-secondary shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <div className="text-xs font-black flex items-center gap-1.5">
              {isEditingSavedMatch ? (
                'Editando partida guardada'
              ) : canEdit ? (
                <>
                  <Radio className="w-3.5 h-3.5 text-[var(--ws-primary)] animate-pulse" />
                  Registrando en vivo
                </>
              ) : (
                <>
                  <Eye className="w-3.5 h-3.5 text-[var(--ws-primary)]" />
                  Viendo en directo · Edita {activeRecorderName}
                </>
              )}
            </div>
            <div className="text-[11px] text-[var(--ws-text-muted)] truncate flex items-center gap-1.5">
              <span>{comboLabel}</span>
              <span>·</span>
              <span>{ES_STRINGS.endOfRound.labels[session.expansions.endOfRoundType]}</span>
              {!isOnline && (
                <span className="inline-flex items-center gap-0.5 text-[var(--ws-gold)] font-bold">
                  <WifiOff className="w-3 h-3" /> Offline
                </span>
              )}
            </div>
          </div>
        </div>

        {canEdit && !isEditingSavedMatch && eligibleHandoffPlayers.length > 0 && (
          <button
            type="button"
            onClick={() => setShowTransferModal(true)}
            className="px-3 py-1.5 rounded-xl ws-btn-secondary text-[11px] font-extrabold inline-flex items-center gap-1.5"
          >
            <ArrowRightLeft className="w-3.5 h-3.5 text-[var(--ws-primary)]" />
            Ceder control
          </button>
        )}
      </div>

      {/* Main ScoreSheet Table (scroll horizontal limpio para 5–7 jugadores) */}
      <div className="ws-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse min-w-[320px]">
            <thead>
              <tr className="border-b-2 border-[var(--ws-border)]">
                <th className="w-14 p-2 sticky left-0 z-10 bg-[var(--ws-surface)]">
                  <button
                    type="button"
                    onClick={() =>
                      setRuleInfo({
                        title: 'Hoja de puntuación de Wingspan',
                        body: 'Pulsa cualquier icono de la columna izquierda para ver la regla exacta de esa categoría.',
                      })
                    }
                    className="w-10 h-10 mx-auto rounded-xl flex items-center justify-center hover:bg-[var(--ws-surface-elevated)]"
                    title="Información de la hoja"
                  >
                    <WingScoreIcon icon="players" className="w-8 h-8" />
                  </button>
                </th>
                {participantsInfo.map((p, idx) => (
                  <th
                    key={p.id}
                    className={`p-2 text-center min-w-[74px] border-l border-[var(--ws-border)] ${
                      idx % 2 === 0 ? 'ws-score-col-even' : 'ws-score-col-odd'
                    }`}
                  >
                    <div className="flex flex-col items-center gap-1">
                      <BirdAvatar avatarId={p.profile?.avatarId} alt={p.name} size="xs" />
                      <span className="text-xs font-extrabold truncate max-w-[76px]">
                        {p.name}
                      </span>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visibleCategories.map((cat) => {
                const catStrings = ES_STRINGS.categories[cat.key];
                const usesAssistant = cat.usesPlacementAssistant(session.expansions);
                const assistantType: PlacementAssistantKind =
                  cat.key === 'nectar'
                    ? 'nectar'
                    : session.expansions.flockMode
                      ? 'roundGoalsFlock'
                      : 'roundGoalsStandard';

                return (
                  <tr key={cat.key} className="border-b border-[var(--ws-border)]/70">
                    <td className="p-1.5 sticky left-0 z-10 bg-[var(--ws-surface)]">
                      <button
                        type="button"
                        onClick={() =>
                          setRuleInfo({
                            title: catStrings.label,
                            body: catStrings.description,
                          })
                        }
                        className="w-11 h-11 mx-auto rounded-xl flex flex-col items-center justify-center hover:bg-[var(--ws-surface-elevated)]"
                        aria-label={`Regla: ${catStrings.label}`}
                      >
                        <WingScoreIcon icon={CATEGORY_ICON_MAP[cat.key]} className="w-7 h-7" />
                      </button>
                    </td>
                    {participantsInfo.map((p, colIdx) => {
                      const draft = session.draftScores[p.id] ?? createEmptyDraftScore();
                      const rawVal = String(draft[cat.key] ?? '');
                      const colClass = colIdx % 2 === 0 ? 'ws-score-col-even' : 'ws-score-col-odd';

                      return (
                        <td
                          key={p.id}
                          className={`p-1 text-center border-l border-[var(--ws-border)] ${colClass}`}
                        >
                          {usesAssistant ? (
                            <button
                              type="button"
                              disabled={!canEdit}
                              onClick={() => setAssistantKind(assistantType)}
                              className="w-full h-10 rounded-lg font-mono text-base font-black hover:bg-black/10 transition flex items-center justify-center disabled:opacity-90"
                              aria-label={`${catStrings.label} ${p.name}`}
                            >
                              {rawVal || '0'}
                            </button>
                          ) : cat.sign === 'both' ? (
                            <div className="flex items-center gap-0.5">
                              {canEdit && (
                                <button
                                  type="button"
                                  onClick={() => toggleNegativeSign(p.id)}
                                  className="w-6 h-8 rounded-md bg-[var(--ws-surface)]/80 border border-[var(--ws-border)] text-xs font-black shrink-0"
                                  title="Cambiar signo (+/-)"
                                  aria-label={`Cambiar signo de colibríes para ${p.name}`}
                                >
                                  ±
                                </button>
                              )}
                              <input
                                type="text"
                                inputMode="text"
                                readOnly={!canEdit}
                                value={rawVal}
                                placeholder="0"
                                aria-label={`${catStrings.label} ${p.name}`}
                                onChange={(e) =>
                                  updateCell(
                                    p.id,
                                    cat.key,
                                    sanitizeScoreInput(e.target.value, 'both')
                                  )
                                }
                                onBlur={(e) =>
                                  updateCell(p.id, cat.key, finalizeScoreInputOnBlur(e.target.value))
                                }
                                className="w-full h-10 bg-transparent text-center font-mono text-base font-black focus:outline-none focus:ring-2 focus:ring-[var(--ws-primary)] rounded-lg"
                              />
                            </div>
                          ) : (
                            <input
                              type="text"
                              inputMode="numeric"
                              readOnly={!canEdit}
                              value={rawVal}
                              placeholder="0"
                              aria-label={`${catStrings.label} ${p.name}`}
                              onChange={(e) =>
                                updateCell(
                                  p.id,
                                  cat.key,
                                  sanitizeScoreInput(e.target.value, 'positive')
                                )
                              }
                              className="w-full h-10 bg-transparent text-center font-mono text-base font-black focus:outline-none focus:ring-2 focus:ring-[var(--ws-primary)] rounded-lg"
                            />
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}

              {/* TieBreaker Row (Alimento sobrante — visually separated) */}
              <tr className="border-t-4 border-[var(--ws-border)] border-b-2">
                <td className="p-1.5 sticky left-0 z-10 bg-[var(--ws-surface)]">
                  <button
                    type="button"
                    onClick={() =>
                      setRuleInfo({
                        title: ES_STRINGS.tieBreaker.label,
                        body: ES_STRINGS.tieBreaker.description,
                      })
                    }
                    className="w-11 h-11 mx-auto rounded-xl flex items-center justify-center hover:bg-[var(--ws-surface-elevated)]"
                    aria-label={ES_STRINGS.tieBreaker.label}
                  >
                    <WingScoreIcon icon="tieBreaker" className="w-7 h-7" />
                  </button>
                </td>
                {participantsInfo.map((p, colIdx) => {
                  const draft = session.draftScores[p.id] ?? createEmptyDraftScore();
                  return (
                    <td
                      key={p.id}
                      className={`p-1 text-center border-l border-[var(--ws-border)] ${
                        colIdx % 2 === 0 ? 'ws-tb-col-even' : 'ws-tb-col-odd'
                      }`}
                    >
                      <input
                        type="text"
                        inputMode="numeric"
                        readOnly={!canEdit}
                        value={draft.tieBreaker}
                        placeholder="0"
                        aria-label={`${ES_STRINGS.tieBreaker.label} ${p.name}`}
                        onChange={(e) =>
                          updateCell(
                            p.id,
                            'tieBreaker',
                            sanitizeScoreInput(e.target.value, 'positive')
                          )
                        }
                        className="w-full h-10 bg-transparent text-center font-mono text-base font-bold focus:outline-none focus:ring-2 focus:ring-[var(--ws-primary)] rounded-lg"
                      />
                    </td>
                  );
                })}
              </tr>

              {/* Total Row */}
              <tr className="border-b border-[var(--ws-border)]">
                <td className="p-1.5 sticky left-0 z-10 bg-[var(--ws-surface)]">
                  <button
                    type="button"
                    onClick={() =>
                      setRuleInfo({
                        title: ES_STRINGS.total.label,
                        body: ES_STRINGS.total.description,
                      })
                    }
                    className="w-11 h-11 mx-auto rounded-xl flex items-center justify-center"
                    aria-label={ES_STRINGS.total.label}
                  >
                    <WingScoreIcon icon="total" className="w-8 h-8" />
                  </button>
                </td>
                {liveEvaluation.participants.map((res, colIdx) => (
                  <td
                    key={res.playerId}
                    className={`p-2 text-center border-l border-[var(--ws-border)] font-mono text-lg font-black ${
                      colIdx % 2 === 0 ? 'ws-score-col-even' : 'ws-score-col-odd'
                    } ${calculated ? 'text-[var(--ws-text)]' : 'text-[var(--ws-danger)]'}`}
                  >
                    {res.total}
                  </td>
                ))}
              </tr>

              {/* Placement Row (visible for 2+ players) */}
              {session.participantIds.length >= 2 && (
                <tr>
                  <td className="p-1.5 sticky left-0 z-10 bg-[var(--ws-surface)]">
                    <div className="w-11 h-11 mx-auto flex items-center justify-center">
                      <WingScoreIcon icon="placement" className="w-7 h-7" />
                    </div>
                  </td>
                  {liveEvaluation.participants.map((res, colIdx) => (
                    <td
                      key={res.playerId}
                      className={`p-2 text-center border-l border-[var(--ws-border)] font-extrabold text-sm ${
                        colIdx % 2 === 0 ? 'ws-score-col-even' : 'ws-score-col-odd'
                      }`}
                    >
                      {res.placement === 1 ? (
                        <span className="inline-flex items-center gap-0.5 text-[var(--ws-gold)]">
                          🏆 1.º
                        </span>
                      ) : (
                        `${res.placement}.º`
                      )}
                    </td>
                  ))}
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Action footer */}
      {canEdit ? (
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onExit}
            className="px-3.5 py-3 rounded-2xl ws-btn-secondary text-xs font-extrabold"
          >
            Salir
          </button>
          {canCancelLive && (
            <button
              type="button"
              onClick={() => setShowCancelConfirm(true)}
              aria-label="Borrar partida en curso"
              className="px-3.5 py-3 rounded-2xl bg-[var(--ws-danger)]/15 text-[var(--ws-danger)] border border-[var(--ws-danger)]/40 text-xs font-extrabold inline-flex items-center justify-center gap-1"
            >
              <Trash2 className="w-4 h-4" />
              Borrar
            </button>
          )}
          <button
            type="button"
            onClick={handleCalculateAndSave}
            className="flex-1 py-3 rounded-2xl ws-btn-primary text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-md"
          >
            <Calculator className="w-4 h-4" />
            {isEditingSavedMatch ? 'Guardar corrección' : 'Calcular y guardar partida'}
          </button>
        </div>
      ) : (
        <div className="ws-card-elevated p-3.5 space-y-2 text-xs text-center text-[var(--ws-text-muted)]">
          <div>
            Solo <strong>{activeRecorderName}</strong> puede editar las casillas ahora mismo. Los cambios aparecen aquí en tiempo real.
          </div>
          {canCancelLive && (
            <button
              type="button"
              onClick={() => setShowCancelConfirm(true)}
              className="px-3.5 py-2 rounded-xl bg-[var(--ws-danger)]/15 text-[var(--ws-danger)] border border-[var(--ws-danger)]/40 text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Borrar partida en curso
            </button>
          )}
        </div>
      )}

      {/* Placement Assistant Modal */}
      {assistantKind && (
        <PlacementAssistantModal
          open={true}
          kind={assistantKind}
          players={participantsInfo.map((p) => ({ id: p.id, name: p.name }))}
          initialSelections={buildInitialAssistantSelections(assistantKind)}
          onApply={handleApplyAssistant}
          onClose={() => setAssistantKind(null)}
        />
      )}

      {/* Rule Help Modal */}
      {ruleInfo && (
        <div
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
          onClick={() => setRuleInfo(null)}
        >
          <div
            className="w-full max-w-sm ws-card p-5 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-black flex items-center gap-2">
                <HelpCircle className="w-5 h-5 text-[var(--ws-primary)]" />
                {ruleInfo.title}
              </h3>
              <button type="button" onClick={() => setRuleInfo(null)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm leading-relaxed text-[var(--ws-text-muted)]">{ruleInfo.body}</p>
            <button
              type="button"
              onClick={() => setRuleInfo(null)}
              className="w-full py-2.5 rounded-xl ws-btn-primary text-xs font-extrabold"
            >
              Cerrar
            </button>
          </div>
        </div>
      )}

      {/* TieBreaker Notification */}
      {tieBreakerAlert && (
        <div
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
          onClick={() => setTieBreakerAlert(false)}
        >
          <div className="w-full max-w-sm ws-card p-5 space-y-3" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-base font-black text-[var(--ws-primary)]">
              {ES_STRINGS.tieBreaker.resolvedTitle}
            </h3>
            <p className="text-sm text-[var(--ws-text-muted)]">
              {ES_STRINGS.tieBreaker.resolvedMessage}
            </p>
            <button
              type="button"
              onClick={() => setTieBreakerAlert(false)}
              className="w-full py-2.5 rounded-xl ws-btn-primary text-xs font-extrabold"
            >
              Entendido
            </button>
          </div>
        </div>
      )}

      {/* Confirm Cancel Live Match Modal */}
      {showCancelConfirm && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => setShowCancelConfirm(false)}
        >
          <div
            className="w-full max-w-sm ws-card p-5 space-y-3.5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[var(--ws-danger)]/15 text-[var(--ws-danger)] flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-base font-black leading-tight">
                  ¿Eliminar esta partida en curso?
                </h3>
                <p className="text-xs text-[var(--ws-text-muted)] mt-1 leading-relaxed">
                  Se cancelará para todos los participantes y se perderán las puntuaciones introducidas hasta ahora. Podrás empezar una partida nueva al instante.
                </p>
              </div>
            </div>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowCancelConfirm(false)}
                className="flex-1 py-2.5 rounded-xl ws-btn-secondary text-xs font-extrabold"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowCancelConfirm(false);
                  onCancelLiveMatch?.();
                }}
                className="flex-1 py-2.5 rounded-xl bg-[var(--ws-danger)] text-white text-xs font-extrabold"
              >
                Sí, eliminar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Recorder Handoff Modal */}
      {showTransferModal && (
        <div
          className="fixed inset-0 z-50 bg-black/70 flex items-end sm:items-center justify-center p-3"
          onClick={() => setShowTransferModal(false)}
        >
          <div
            className="w-full max-w-sm ws-card p-5 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black">Ceder control de registro</h3>
              <button type="button" onClick={() => setShowTransferModal(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[var(--ws-text-muted)]">
              Elige a qué jugador con cuenta vinculada quieres pasar el control de edición en directo:
            </p>
            <div className="space-y-2">
              {eligibleHandoffPlayers.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    onTransferRecorder(p.id);
                    setShowTransferModal(false);
                  }}
                  className="w-full p-2.5 rounded-xl ws-card-elevated flex items-center gap-3 text-left hover:border-[var(--ws-primary)]"
                >
                  <BirdAvatar avatarId={p.profile?.avatarId} alt={p.name} size="sm" />
                  <span className="text-sm font-extrabold flex-1">{p.name}</span>
                  <CheckCircle2 className="w-4 h-4 text-[var(--ws-primary)]" />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
