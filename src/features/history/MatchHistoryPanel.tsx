import React, { useMemo, useState } from 'react';
import { AlertTriangle, Calendar, Clock, Edit3, History, Search, Trash2, Trophy } from 'lucide-react';
import { BirdAvatar } from '../../components/BirdAvatar';
import { ES_STRINGS } from '../../i18n/es';
import {
  formatExpansionCombinationLabel,
  getExpansionCombinationKey,
  SCORE_CATEGORIES,
} from '../../engine/scoringEngine';
import type { MatchRecord, PlayerProfile } from '../../types/wingscoreTypes';

interface MatchHistoryPanelProps {
  matches: MatchRecord[];
  profiles: Record<string, PlayerProfile>;
  currentProfileId: string;
  isAdmin: boolean;
  onEditMatch: (match: MatchRecord) => void;
  onDeleteMatch: (matchId: string) => void;
}

export const MatchHistoryPanel: React.FC<MatchHistoryPanelProps> = ({
  matches,
  profiles,
  currentProfileId,
  isAdmin,
  onEditMatch,
  onDeleteMatch,
}) => {
  const [search, setSearch] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [confirmDeleteMatch, setConfirmDeleteMatch] = useState<MatchRecord | null>(null);

  const sortedMatches = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...matches]
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
      .filter((m) => {
        if (!q) return true;
        const combo = formatExpansionCombinationLabel(
          getExpansionCombinationKey(m.expansions)
        ).toLowerCase();
        if (combo.includes(q) || m.startedAt.toLowerCase().includes(q)) return true;
        return m.participants.some((p) =>
          (profiles[p.playerId]?.displayName ?? '').toLowerCase().includes(q)
        );
      });
  }, [matches, profiles, search]);

  if (matches.length === 0) {
    return (
      <div className="ws-card p-6 text-center space-y-2">
        <History className="w-10 h-10 mx-auto text-[var(--ws-primary)] opacity-80" />
        <h2 className="text-base font-black">Aún no hay partidas en el historial</h2>
        <p className="text-xs text-[var(--ws-text-muted)]">
          Cuando registres una partida o importes tu backup de WingScore, aparecerá aquí con su desglose completo.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3 pb-safe">
      <div className="relative">
        <Search className="w-4 h-4 text-[var(--ws-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar por jugador, fecha o expansión..."
          className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-[var(--ws-surface)] border border-[var(--ws-border)] text-xs font-semibold"
        />
      </div>

      <div className="space-y-2.5">
        {sortedMatches.map((match) => {
          const isExpanded = expandedId === match.id;
          const ordered = [...match.participants].sort((a, b) => {
            if (a.placement > 0 && b.placement > 0 && a.placement !== b.placement) {
              return a.placement - b.placement;
            }
            return b.total - a.total;
          });
          const winners = ordered.filter((p) => p.placement === 1);
          const combo = formatExpansionCombinationLabel(getExpansionCombinationKey(match.expansions));
          const missingCount = Math.max(0, match.numberOfPlayers - match.participants.length);
          const canHostEdit = match.hostProfileId === currentProfileId || isAdmin;
          const canDelete =
            canHostEdit || match.participants.some((p) => p.playerId === currentProfileId);
          const visibleCats = SCORE_CATEGORIES.filter((c) => c.isVisible(match.expansions));

          return (
            <div key={match.id} className="ws-card overflow-hidden ws-list-virtual">
              <button
                type="button"
                onClick={() => setExpandedId(isExpanded ? null : match.id)}
                className="w-full p-3.5 text-left space-y-2"
              >
                <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--ws-text-muted)]">
                  <span className="inline-flex items-center gap-1 font-bold">
                    <Calendar className="w-3.5 h-3.5" />
                    {match.startedAt.slice(0, 16).replace('T', ' · ')}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {match.durationMinutes > 0 && (
                      <span className="inline-flex items-center gap-0.5">
                        <Clock className="w-3 h-3" /> {match.durationMinutes} min
                      </span>
                    )}
                    <span className="px-2 py-0.5 rounded-full bg-[var(--ws-primary-soft)] text-[var(--ws-primary)] text-[10px] font-extrabold">
                      {combo}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Trophy className="w-4 h-4 text-[var(--ws-gold)] shrink-0" />
                    <span className="text-sm font-black truncate">
                      {winners.length > 0
                        ? winners
                            .map((w) => profiles[w.playerId]?.displayName ?? w.playerId)
                            .join(' & ')
                        : ordered[0]
                          ? profiles[ordered[0].playerId]?.displayName ?? ordered[0].playerId
                          : 'Partida'}
                    </span>
                  </div>
                  <span className="font-mono text-sm font-black text-[var(--ws-primary)] shrink-0">
                    {ordered[0]?.total ?? 0} pts
                  </span>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {ordered.map((p) => {
                    const prof = profiles[p.playerId];
                    return (
                      <span
                        key={p.playerId}
                        className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-[var(--ws-surface-elevated)] text-[11px] font-bold"
                      >
                        <BirdAvatar avatarId={prof?.avatarId} alt={prof?.displayName ?? ''} size="xs" />
                        <span>{prof?.displayName ?? p.playerId}</span>
                        <span className="font-mono text-[var(--ws-primary)]">{p.total}</span>
                      </span>
                    );
                  })}
                  {missingCount > 0 && (
                    <span className="px-2 py-1 rounded-lg bg-[var(--ws-surface-muted)] text-[10px] text-[var(--ws-text-muted)] font-semibold">
                      +{missingCount} jugador(es) no registrados
                    </span>
                  )}
                </div>
              </button>

              {isExpanded && (
                <div className="px-3.5 pb-3.5 pt-2 border-t border-[var(--ws-border)] space-y-2.5 bg-[var(--ws-surface-muted)]/50">
                  <div className="overflow-x-auto">
                    <table className="w-full text-[11px] border-collapse">
                      <thead>
                        <tr className="border-b border-[var(--ws-border)] text-[var(--ws-text-muted)]">
                          <th className="text-left py-1 pr-2">Categoría</th>
                          {ordered.map((p) => (
                            <th key={p.playerId} className="text-center py-1 px-1.5 font-extrabold">
                              {profiles[p.playerId]?.displayName ?? p.playerId}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {visibleCats.map((cat) => (
                          <tr key={cat.key} className="border-b border-[var(--ws-border)]/40">
                            <td className="py-1 pr-2 font-semibold">
                              {ES_STRINGS.categories[cat.key].label}
                            </td>
                            {ordered.map((p) => (
                              <td key={p.playerId} className="text-center py-1 px-1.5 font-mono">
                                {p[cat.key] ?? '—'}
                              </td>
                            ))}
                          </tr>
                        ))}
                        <tr className="border-b border-[var(--ws-border)]/40 text-[var(--ws-text-muted)]">
                          <td className="py-1 pr-2">{ES_STRINGS.tieBreaker.label}</td>
                          {ordered.map((p) => (
                            <td key={p.playerId} className="text-center py-1 px-1.5 font-mono">
                              {p.tieBreaker}
                            </td>
                          ))}
                        </tr>
                        <tr className="font-black">
                          <td className="py-1.5 pr-2">Total</td>
                          {ordered.map((p) => (
                            <td
                              key={p.playerId}
                              className="text-center py-1.5 px-1.5 font-mono text-[var(--ws-primary)]"
                            >
                              {p.total}
                            </td>
                          ))}
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  {(canHostEdit || canDelete) && (
                    <div className="flex gap-2">
                      {canHostEdit && (
                        <button
                          type="button"
                          onClick={() => onEditMatch(match)}
                          className="flex-1 py-2 px-3 rounded-xl ws-btn-secondary text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
                        >
                          <Edit3 className="w-3.5 h-3.5 text-[var(--ws-primary)]" />
                          Corregir
                        </button>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteMatch(match)}
                          className="py-2 px-3 rounded-xl bg-[var(--ws-danger)]/15 text-[var(--ws-danger)] border border-[var(--ws-danger)]/40 text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Borrar partida
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Modal de confirmación de seguridad para borrar partida guardada */}
      {confirmDeleteMatch && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => setConfirmDeleteMatch(null)}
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
                  ¿Eliminar esta partida guardada?
                </h3>
                <p className="text-xs text-[var(--ws-text-muted)] mt-1 leading-relaxed">
                  Esta acción eliminará la partida del historial para todo el grupo y recalculará automáticamente las clasificaciones y estadísticas. <strong>No se puede deshacer.</strong>
                </p>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-[var(--ws-bg)] border border-[var(--ws-border)] space-y-1 text-xs">
              <div className="font-bold text-[var(--ws-text-muted)] text-[11px]">
                {confirmDeleteMatch.startedAt.slice(0, 16).replace('T', ' · ')} ·{' '}
                {formatExpansionCombinationLabel(
                  getExpansionCombinationKey(confirmDeleteMatch.expansions)
                )}
              </div>
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {confirmDeleteMatch.participants.map((p) => (
                  <span
                    key={p.playerId}
                    className="px-2 py-0.5 rounded-lg bg-[var(--ws-surface-elevated)] font-bold text-[11px]"
                  >
                    {profiles[p.playerId]?.displayName ?? p.playerId}:{' '}
                    <span className="font-mono text-[var(--ws-primary)]">{p.total}</span>
                  </span>
                ))}
              </div>
            </div>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setConfirmDeleteMatch(null)}
                className="flex-1 py-2.5 rounded-xl ws-btn-secondary text-xs font-extrabold"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteMatch(confirmDeleteMatch.id);
                  setConfirmDeleteMatch(null);
                  setExpandedId(null);
                }}
                className="flex-1 py-2.5 rounded-xl bg-[var(--ws-danger)] text-white text-xs font-extrabold"
              >
                Sí, eliminar partida
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
