import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Filter,
  Flame,
  Medal,
  Swords,
  Trophy,
} from 'lucide-react';
import { BirdAvatar } from '../../components/BirdAvatar';
import { WingScoreIcon } from '../../components/WingScoreIcon';
import { ES_STRINGS } from '../../i18n/es';
import {
  computeCategoryBreakdown,
  computeExpansionCombinationSummaries,
  computeHeadToHead,
  computePlayerLeaderboard,
  DEFAULT_STATISTICS_FILTER,
  filterMatchesForStatistics,
  type AmericasFilterOption,
  type AsiaFilterOption,
  type OceaniaFilterOption,
  type StatisticsFilter,
} from '../../engine/statsEngine';
import type { WingScoreIconKey } from '../../assets/wingscoreIcons';
import type {
  MatchRecord,
  PlayerProfile,
  ScoreCategoryKey,
} from '../../types/wingscoreTypes';

interface StatsAndRankingsPanelProps {
  matches: MatchRecord[];
  profiles: Record<string, PlayerProfile>;
  myVisibleProfileIds?: string[];
}

const CAT_ICON: Record<ScoreCategoryKey, WingScoreIconKey> = {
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

export const StatsAndRankingsPanel: React.FC<StatsAndRankingsPanelProps> = ({
  matches,
  profiles,
  myVisibleProfileIds,
}) => {
  const [tab, setTab] = useState<'ranking' | 'categories' | 'positions' | 'h2h'>('ranking');
  const [filter, setFilter] = useState<StatisticsFilter>(DEFAULT_STATISTICS_FILTER);
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [includeOthers, setIncludeOthers] = useState(false);
  const [selectedCategoryPlayer, setSelectedCategoryPlayer] = useState<string>('ALL');
  const [positionsMode, setPositionsMode] = useState<'absolute' | 'percent'>('absolute');
  const [h2hA, setH2hA] = useState<string>('');
  const [h2hB, setH2hB] = useState<string>('');

  const visibleSet = useMemo(
    () => (myVisibleProfileIds ? new Set(myVisibleProfileIds) : null),
    [myVisibleProfileIds]
  );

  const combinationSummaries = useMemo(
    () => computeExpansionCombinationSummaries(matches),
    [matches]
  );

  const filteredMatches = useMemo(
    () => filterMatchesForStatistics(matches, filter),
    [matches, filter]
  );

  const fullLeaderboard = useMemo(
    () =>
      computePlayerLeaderboard(filteredMatches, profiles).filter(
        (e) => !profiles[e.profileId]?.deleted
      ),
    [filteredMatches, profiles]
  );

  const otherProfilesInLeaderboardCount = useMemo(
    () =>
      visibleSet ? fullLeaderboard.filter((e) => !visibleSet.has(e.profileId)).length : 0,
    [fullLeaderboard, visibleSet]
  );

  const leaderboard = useMemo(
    () =>
      includeOthers || !visibleSet
        ? fullLeaderboard
        : fullLeaderboard.filter((e) => visibleSet.has(e.profileId)),
    [fullLeaderboard, includeOthers, visibleSet]
  );

  const categoryScores = useMemo(() => {
    const all = filteredMatches.flatMap((m) => m.participants);
    const visibleOnly =
      includeOthers || !visibleSet ? all : all.filter((p) => visibleSet.has(p.playerId));
    if (selectedCategoryPlayer === 'ALL') return visibleOnly;
    return all.filter((p) => p.playerId === selectedCategoryPlayer);
  }, [filteredMatches, selectedCategoryPlayer, includeOthers, visibleSet]);

  const categoryBreakdown = useMemo(
    () => computeCategoryBreakdown(categoryScores),
    [categoryScores]
  );

  const maxPlayersInFiltered = useMemo(
    () => Math.max(0, ...filteredMatches.map((m) => m.numberOfPlayers)),
    [filteredMatches]
  );

  const activePlayerIds = useMemo(() => {
    const ids = leaderboard.map((e) => e.profileId);
    return ids;
  }, [leaderboard]);

  const effectiveH2hA = h2hA && profiles[h2hA] ? h2hA : activePlayerIds[0] ?? '';
  const effectiveH2hB = h2hB && profiles[h2hB] ? h2hB : activePlayerIds[1] ?? '';

  const headToHead = useMemo(() => {
    if (!effectiveH2hA || !effectiveH2hB || effectiveH2hA === effectiveH2hB) return null;
    return computeHeadToHead(filteredMatches, effectiveH2hA, effectiveH2hB);
  }, [filteredMatches, effectiveH2hA, effectiveH2hB]);

  const visibleCatKeys: ScoreCategoryKey[] = useMemo(() => {
    const base: ScoreCategoryKey[] = [
      'feathers',
      'bonusCards',
      'roundGoals',
      'eggs',
      'foodOnCards',
      'tuckedCards',
    ];
    if (categoryBreakdown.nectar.count > 0) base.push('nectar');
    if (categoryBreakdown.hummingbirds.count > 0) base.push('hummingbirds');
    if (categoryBreakdown.duetTokens.count > 0) base.push('duetTokens');
    return base;
  }, [categoryBreakdown]);

  if (matches.length === 0) {
    return (
      <div className="ws-card p-6 text-center space-y-2">
        <Trophy className="w-10 h-10 mx-auto text-[var(--ws-primary)] opacity-80" />
        <h2 className="text-base font-black">Sin estadísticas todavía</h2>
        <p className="text-xs text-[var(--ws-text-muted)]">
          Registra tu primera partida o importa un backup de WingScore (.db / .json) para ver clasificaciones, récords y estadísticas por expansiones.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3 pb-safe">
      {/* Agrupación rápida por combinación exacta de expansiones */}
      <div className="ws-card p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-extrabold flex items-center gap-1.5">
            <Filter className="w-3.5 h-3.5 text-[var(--ws-primary)]" />
            Agrupar por expansiones ({filteredMatches.length}{' '}
            {filteredMatches.length === 1 ? 'partida' : 'partidas'})
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {otherProfilesInLeaderboardCount > 0 && (
              <button
                type="button"
                onClick={() => setIncludeOthers((v) => !v)}
                className={`px-2 py-1 rounded-lg text-[10px] font-extrabold border inline-flex items-center gap-1 ${
                  includeOthers ? 'ws-btn-primary' : 'ws-btn-secondary'
                }`}
                title="Mostrar u ocultar otros perfiles del grupo en las estadísticas"
              >
                {includeOthers ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                Otros ({otherProfilesInLeaderboardCount})
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowAdvancedFilters((v) => !v)}
              className="text-[11px] font-bold text-[var(--ws-primary)] inline-flex items-center gap-1"
            >
              Filtros individuales
              {showAdvancedFilters ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>

        {/* Chips de combinaciones exactas */}
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setFilter((f) => ({ ...f, combinationKey: 'ALL' }))}
            className={`px-3 py-1.5 rounded-full text-[11px] font-extrabold shrink-0 border transition ${
              filter.combinationKey === 'ALL' ? 'ws-btn-primary' : 'ws-btn-secondary'
            }`}
          >
            Todas ({matches.length})
          </button>
          {combinationSummaries.map((combo) => (
            <button
              key={combo.combinationKey}
              type="button"
              onClick={() =>
                setFilter((f) => ({
                  ...f,
                  combinationKey: combo.combinationKey,
                  oceania: 'ALL',
                  asia: 'ALL',
                  americas: 'ALL',
                }))
              }
              className={`px-3 py-1.5 rounded-full text-[11px] font-extrabold shrink-0 border transition ${
                filter.combinationKey === combo.combinationKey
                  ? 'ws-btn-primary'
                  : 'ws-btn-secondary'
              }`}
            >
              {combo.label} ({combo.matchCount})
            </button>
          ))}
        </div>

        {/* Filtros individuales (coherentes con WingScore) */}
        {showAdvancedFilters && (
          <div className="pt-2 border-t border-[var(--ws-border)] grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
            <div>
              <label className="block text-[10px] font-extrabold uppercase text-[var(--ws-text-muted)] mb-1">
                {ES_STRINGS.expansions.oceania}
              </label>
              <select
                value={filter.oceania}
                onChange={(e) =>
                  setFilter((f) => ({
                    ...f,
                    combinationKey: 'ALL',
                    oceania: e.target.value as OceaniaFilterOption,
                  }))
                }
                className="w-full px-2.5 py-1.5 rounded-xl bg-[var(--ws-bg)] border border-[var(--ws-border)] text-xs font-semibold"
              >
                <option value="ALL">Con y sin Oceanía</option>
                <option value="WITH_OCEANIA">Solo con Oceanía</option>
                <option value="WITHOUT_OCEANIA">Sin Oceanía</option>
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-extrabold uppercase text-[var(--ws-text-muted)] mb-1">
                {ES_STRINGS.expansions.asia}
              </label>
              <select
                value={filter.asia}
                onChange={(e) =>
                  setFilter((f) => ({
                    ...f,
                    combinationKey: 'ALL',
                    asia: e.target.value as AsiaFilterOption,
                  }))
                }
                className="w-full px-2.5 py-1.5 rounded-xl bg-[var(--ws-bg)] border border-[var(--ws-border)] text-xs font-semibold"
              >
                <option value="ALL">Todos los modos</option>
                <option value="DUET_MODE">Solo Modo Dúo</option>
                <option value="NORMAL_MODE">Solo partidas estándar</option>
                <option value="FLOCK_MODE">Solo Modo Bandada (6–7)</option>
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-extrabold uppercase text-[var(--ws-text-muted)] mb-1">
                {ES_STRINGS.expansions.americas}
              </label>
              <select
                value={filter.americas}
                onChange={(e) =>
                  setFilter((f) => ({
                    ...f,
                    combinationKey: 'ALL',
                    americas: e.target.value as AmericasFilterOption,
                  }))
                }
                className="w-full px-2.5 py-1.5 rounded-xl bg-[var(--ws-bg)] border border-[var(--ws-border)] text-xs font-semibold"
              >
                <option value="ALL">Con y sin América</option>
                <option value="WITH_AMERICAS">Solo con América</option>
                <option value="WITHOUT_AMERICAS">Sin América</option>
              </select>
            </div>
            <div className="sm:col-span-3 flex items-center gap-1.5 flex-wrap pt-1">
              <span className="text-[10px] font-extrabold uppercase text-[var(--ws-text-muted)]">
                Jugadores en mesa:
              </span>
              {[null, 2, 3, 4, 5, 6, 7].map((cnt) => (
                <button
                  key={String(cnt)}
                  type="button"
                  onClick={() => setFilter((f) => ({ ...f, playerCountFilter: cnt }))}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                    filter.playerCountFilter === cnt ? 'ws-btn-primary' : 'ws-btn-secondary'
                  }`}
                >
                  {cnt === null ? 'Todos' : `${cnt}J`}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Sub-navigation tabs */}
      <div className="grid grid-cols-4 gap-1.5">
        {(
          [
            { id: 'ranking', label: 'Ranking', icon: Trophy },
            { id: 'categories', label: 'Medias', icon: BarChart3 },
            { id: 'positions', label: 'Puestos', icon: Medal },
            { id: 'h2h', label: 'Cara a cara', icon: Swords },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`py-2 px-1 rounded-xl text-[11px] font-extrabold border flex flex-col items-center gap-1 ${
                active ? 'ws-btn-primary' : 'ws-btn-secondary'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {filteredMatches.length === 0 ? (
        <div className="ws-card p-6 text-center text-xs text-[var(--ws-text-muted)]">
          No hay partidas que coincidan con este filtro de expansiones.
        </div>
      ) : (
        <>
          {/* TAB 1: RANKING */}
          {tab === 'ranking' && (
            <div className="space-y-2.5">
              {/* Highlight KPIs */}
              <div className="grid grid-cols-3 gap-2">
                <div className="ws-card p-3 text-center">
                  <div className="text-[10px] font-bold uppercase text-[var(--ws-text-muted)]">
                    Partidas
                  </div>
                  <div className="text-xl font-black text-[var(--ws-primary)]">
                    {filteredMatches.length}
                  </div>
                </div>
                <div className="ws-card p-3 text-center">
                  <div className="text-[10px] font-bold uppercase text-[var(--ws-text-muted)]">
                    Media global
                  </div>
                  <div className="text-xl font-black font-mono">
                    {categoryBreakdown.total.average.toFixed(1)}
                  </div>
                </div>
                <div className="ws-card p-3 text-center">
                  <div className="text-[10px] font-bold uppercase text-[var(--ws-text-muted)]">
                    Récord
                  </div>
                  <div className="text-xl font-black font-mono text-[var(--ws-gold)]">
                    {categoryBreakdown.total.max}
                  </div>
                </div>
              </div>

              {/* Player Leaderboard Cards */}
              {leaderboard.map((entry, idx) => (
                <div
                  key={entry.profileId}
                  className="ws-card p-3.5 ws-list-virtual flex items-center gap-3"
                >
                  <div
                    className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-black shrink-0 ${
                      idx === 0
                        ? 'bg-[var(--ws-gold)] text-[#1a1816]'
                        : 'bg-[var(--ws-surface-elevated)] text-[var(--ws-text-muted)]'
                    }`}
                  >
                    {idx + 1}
                  </div>
                  <BirdAvatar avatarId={entry.avatarId} alt={entry.displayName} size="md" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-black truncate">{entry.displayName}</span>
                      {entry.currentWinStreak >= 2 && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[var(--ws-primary-soft)] text-[var(--ws-primary)] font-extrabold inline-flex items-center gap-0.5">
                          <Flame className="w-3 h-3" /> {entry.currentWinStreak}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[var(--ws-text-muted)] flex flex-wrap gap-x-2.5 gap-y-0.5 mt-0.5">
                      <span>
                        <strong>{entry.wins}</strong> vict. ({entry.winRate.toFixed(0)}%)
                      </span>
                      <span>
                        <strong>{entry.gamesPlayed}</strong> part.
                      </span>
                      <span>
                        Media <strong className="font-mono">{entry.averageScore.toFixed(1)}</strong>
                      </span>
                      <span>
                        Récord <strong className="font-mono">{entry.bestScore}</strong>
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* TAB 2: CATEGORY BREAKDOWN */}
          {tab === 'categories' && (
            <div className="ws-card p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-black uppercase tracking-wider text-[var(--ws-primary)]">
                  Desglose por categoría
                </h3>
                <select
                  value={selectedCategoryPlayer}
                  onChange={(e) => setSelectedCategoryPlayer(e.target.value)}
                  className="px-2.5 py-1 rounded-xl bg-[var(--ws-bg)] border border-[var(--ws-border)] text-xs font-bold"
                >
                  <option value="ALL">Todos los jugadores</option>
                  {leaderboard.map((e) => (
                    <option key={e.profileId} value={e.profileId}>
                      {e.displayName} ({e.gamesPlayed})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2.5">
                {visibleCatKeys.map((key) => {
                  const stat = categoryBreakdown[key];
                  const pct = Math.max(0, Math.min(100, stat.percentageOfTotal));
                  return (
                    <div key={key} className="ws-card-elevated p-3 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <WingScoreIcon icon={CAT_ICON[key]} className="w-6 h-6 shrink-0" />
                          <span className="text-xs font-extrabold truncate">
                            {ES_STRINGS.categories[key].label}
                          </span>
                        </div>
                        <div className="text-xs font-mono font-black">
                          Ø {stat.average.toFixed(1)}{' '}
                          <span className="text-[10px] font-bold text-[var(--ws-text-muted)]">
                            ({pct.toFixed(1)}%)
                          </span>
                        </div>
                      </div>
                      <div className="h-1.5 rounded-full bg-[var(--ws-bg)] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[var(--ws-primary)]"
                          style={{ width: `${Math.max(2, pct)}%` }}
                        />
                      </div>
                      <div className="flex justify-between text-[10px] text-[var(--ws-text-muted)] font-mono">
                        <span>Mín: {stat.min}</span>
                        <span>Máx: {stat.max}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 3: POSITIONS DISTRIBUTION */}
          {tab === 'positions' && (
            <div className="ws-card p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-black uppercase tracking-wider text-[var(--ws-primary)]">
                  Distribución de puestos
                </h3>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => setPositionsMode('absolute')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                      positionsMode === 'absolute' ? 'ws-btn-primary' : 'ws-btn-secondary'
                    }`}
                  >
                    Absoluto
                  </button>
                  <button
                    type="button"
                    onClick={() => setPositionsMode('percent')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                      positionsMode === 'percent' ? 'ws-btn-primary' : 'ws-btn-secondary'
                    }`}
                  >
                    %
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--ws-border)] text-[10px] text-[var(--ws-text-muted)]">
                      <th className="text-left py-2 pr-2 font-extrabold">Jugador</th>
                      {Array.from({ length: Math.max(2, maxPlayersInFiltered) }, (_, i) => i + 1).map(
                        (pos) => (
                          <th key={pos} className="text-center py-2 px-1.5 font-extrabold">
                            {pos}.º
                          </th>
                        )
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {leaderboard.map((entry) => (
                      <tr key={entry.profileId} className="border-b border-[var(--ws-border)]/50">
                        <td className="py-2 pr-2 font-extrabold truncate max-w-[110px]">
                          {entry.displayName}
                        </td>
                        {Array.from(
                          { length: Math.max(2, maxPlayersInFiltered) },
                          (_, i) => i + 1
                        ).map((pos) => {
                          const count = entry.placementCounts[pos] ?? 0;
                          const pct =
                            entry.multiplayerGames > 0
                              ? Math.round((count * 100) / entry.multiplayerGames)
                              : 0;
                          return (
                            <td key={pos} className="text-center py-2 px-1.5 font-mono font-bold">
                              {positionsMode === 'percent' ? `${pct}%` : count}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 4: HEAD TO HEAD */}
          {tab === 'h2h' && (
            <div className="ws-card p-4 space-y-4">
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={effectiveH2hA}
                  onChange={(e) => setH2hA(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-[var(--ws-bg)] border border-[var(--ws-border)] text-xs font-bold"
                >
                  {leaderboard.map((e) => (
                    <option key={e.profileId} value={e.profileId}>
                      {e.displayName}
                    </option>
                  ))}
                </select>
                <select
                  value={effectiveH2hB}
                  onChange={(e) => setH2hB(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-[var(--ws-bg)] border border-[var(--ws-border)] text-xs font-bold"
                >
                  {leaderboard.map((e) => (
                    <option key={e.profileId} value={e.profileId}>
                      {e.displayName}
                    </option>
                  ))}
                </select>
              </div>

              {headToHead && headToHead.sharedMatches > 0 ? (
                <div className="space-y-3">
                  <div className="text-center text-xs text-[var(--ws-text-muted)]">
                    <strong>{headToHead.sharedMatches}</strong>{' '}
                    {headToHead.sharedMatches === 1 ? 'partida compartida' : 'partidas compartidas'}
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center items-center">
                    <div className="ws-card-elevated p-3 space-y-1">
                      <div className="text-2xl font-black text-[var(--ws-primary)]">
                        {headToHead.playerAWins}
                      </div>
                      <div className="text-[11px] font-extrabold truncate">
                        {profiles[headToHead.playerAId]?.displayName}
                      </div>
                      <div className="text-[10px] text-[var(--ws-text-muted)] font-mono">
                        Ø {headToHead.playerAAvgScore.toFixed(1)} pts
                      </div>
                    </div>
                    <div className="text-center">
                      <div className="text-xs font-black uppercase text-[var(--ws-text-muted)]">
                        Empates
                      </div>
                      <div className="text-lg font-black font-mono">{headToHead.ties}</div>
                    </div>
                    <div className="ws-card-elevated p-3 space-y-1">
                      <div className="text-2xl font-black text-[var(--ws-primary)]">
                        {headToHead.playerBWins}
                      </div>
                      <div className="text-[11px] font-extrabold truncate">
                        {profiles[headToHead.playerBId]?.displayName}
                      </div>
                      <div className="text-[10px] text-[var(--ws-text-muted)] font-mono">
                        Ø {headToHead.playerBAvgScore.toFixed(1)} pts
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-center text-[var(--ws-text-muted)] py-4">
                  Selecciona dos jugadores distintos que hayan coincidido al menos en una partida bajo este filtro.
                </p>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};
