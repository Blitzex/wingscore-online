import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  EyeOff,
  Play,
  Radio,
  Trash2,
  Upload,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { BIRD_AVATARS, DEFAULT_BIRD_AVATAR_ID } from '../../data/birdAvatars';
import { BirdAvatar } from '../../components/BirdAvatar';
import { MAX_PLAYERS } from '../../engine/scoringEngine';
import type { LiveMatchSession, MatchRecord, PlayerProfile } from '../../types/wingscoreTypes';

interface HomePanelProps {
  profiles: Record<string, PlayerProfile>;
  matches: Record<string, MatchRecord>;
  liveMatches: Record<string, LiveMatchSession>;
  currentProfileId: string;
  isAdmin?: boolean;
  selectedPlayerIds: string[];
  hiddenProfileIds: string[];
  onToggleSelectPlayer: (profileId: string) => void;
  onHideProfile: (profileId: string) => void;
  onOpenSettings: () => void;
  onStartSetup: () => void;
  onJoinLiveMatch: (matchId: string) => void;
  onCancelLiveMatch: (matchId: string) => void;
  onCreateUnclaimedPlayer: (name: string, avatarId: string) => void;
  onOpenImport: () => void;
}

export const HomePanel: React.FC<HomePanelProps> = ({
  profiles,
  matches,
  liveMatches,
  currentProfileId,
  isAdmin = false,
  selectedPlayerIds,
  hiddenProfileIds,
  onToggleSelectPlayer,
  onHideProfile,
  onOpenSettings,
  onStartSetup,
  onJoinLiveMatch,
  onCancelLiveMatch,
  onCreateUnclaimedPlayer,
  onOpenImport,
}) => {
  const [showAddPlayer, setShowAddPlayer] = useState(false);
  const [manageHiddenMode, setManageHiddenMode] = useState(false);
  const [confirmCancelSession, setConfirmCancelSession] = useState<LiveMatchSession | null>(null);
  const [newPlayerName, setNewPlayerName] = useState('');
  const [newPlayerAvatar, setNewPlayerAvatar] = useState(DEFAULT_BIRD_AVATAR_ID);

  const hiddenSet = useMemo(
    () => new Set(hiddenProfileIds.filter((id) => id !== currentProfileId)),
    [hiddenProfileIds, currentProfileId]
  );

  const sortedProfiles = useMemo(() => {
    const matchCount = new Map<string, number>();
    for (const m of Object.values(matches)) {
      for (const p of m.participants) {
        matchCount.set(p.playerId, (matchCount.get(p.playerId) ?? 0) + 1);
      }
    }
    return Object.values(profiles)
      .filter((p) => !hiddenSet.has(p.id))
      .sort((a, b) => {
        if (a.id === currentProfileId) return -1;
        if (b.id === currentProfileId) return 1;
        const diff = (matchCount.get(b.id) ?? 0) - (matchCount.get(a.id) ?? 0);
        if (diff !== 0) return diff;
        return a.displayName.localeCompare(b.displayName, 'es');
      });
  }, [profiles, matches, currentProfileId, hiddenSet]);

  const hiddenCount = useMemo(
    () => Object.keys(profiles).filter((id) => hiddenSet.has(id)).length,
    [profiles, hiddenSet]
  );

  const activeLiveSessions = useMemo(
    () =>
      Object.values(liveMatches)
        .filter((s) => s.status === 'active')
        .sort((a, b) => b.updatedAt - a.updatedAt),
    [liveMatches]
  );

  const handleCreatePlayer = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newPlayerName.trim();
    if (clean.length < 2) return;
    onCreateUnclaimedPlayer(clean, newPlayerAvatar);
    setNewPlayerName('');
    setNewPlayerAvatar(DEFAULT_BIRD_AVATAR_ID);
    setShowAddPlayer(false);
  };

  const canStart = selectedPlayerIds.length >= 1 && selectedPlayerIds.length <= MAX_PLAYERS;

  return (
    <div className="space-y-4 pb-safe">
      {/* Banner visual inspirado en WingScore */}
      <div className="ws-card overflow-hidden relative">
        <img
          src="./main_banner.png"
          alt="WingScore Online"
          className="w-full h-36 sm:h-44 object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent flex flex-col justify-end p-4">
          <div className="flex items-end justify-between gap-2">
            <div className="text-white">
              <div className="text-lg font-black leading-tight drop-shadow">
                Nueva partida de Wingspan
              </div>
              <div className="text-xs opacity-90">
                Selecciona de 1 a 7 jugadores ({selectedPlayerIds.length} seleccionados)
              </div>
            </div>
            <button
              type="button"
              onClick={onStartSetup}
              className={`px-4 py-2.5 rounded-2xl ws-btn-primary text-xs font-black inline-flex items-center gap-1.5 shadow-lg shrink-0 ${
                !canStart ? 'opacity-65' : ''
              }`}
            >
              <Play className="w-4 h-4 fill-current" />
              Nueva partida
            </button>
          </div>
        </div>
      </div>

      {/* Partidas activas en directo */}
      {activeLiveSessions.length > 0 && (
        <div className="space-y-2">
          {activeLiveSessions.map((session) => {
            const recorderName =
              profiles[session.activeRecorderProfileId]?.displayName ?? 'Registrador';
            const isParticipant = session.participantIds.includes(currentProfileId);
            const canCancel =
              isAdmin ||
              isParticipant ||
              session.hostProfileId === currentProfileId ||
              session.activeRecorderProfileId === currentProfileId;
            return (
              <div
                key={session.matchId}
                className="w-full p-3.5 rounded-2xl bg-[var(--ws-primary-soft)] border border-[var(--ws-primary)] flex items-center justify-between gap-2.5"
              >
                <button
                  type="button"
                  onClick={() => onJoinLiveMatch(session.matchId)}
                  className="min-w-0 flex-1 text-left"
                >
                  <div className="text-xs font-black text-[var(--ws-primary)] flex items-center gap-1.5">
                    <Radio className="w-4 h-4 animate-pulse shrink-0" />
                    <span className="truncate">
                      {isParticipant ? 'Tienes una partida en directo' : 'Partida del grupo en directo'}
                    </span>
                  </div>
                  <div className="text-xs text-[var(--ws-text)] font-bold truncate mt-0.5">
                    {session.participantIds
                      .map((pid) => profiles[pid]?.displayName ?? pid)
                      .join(', ')}
                  </div>
                  <div className="text-[10px] text-[var(--ws-text-muted)]">
                    Registrando: {recorderName}
                  </div>
                </button>
                <div className="flex items-center gap-1.5 shrink-0">
                  {canCancel && (
                    <button
                      type="button"
                      onClick={() => setConfirmCancelSession(session)}
                      aria-label="Borrar partida en curso"
                      title="Borrar partida en curso"
                      className="p-2 rounded-xl bg-[var(--ws-danger)]/15 text-[var(--ws-danger)] border border-[var(--ws-danger)]/40 hover:bg-[var(--ws-danger)]/25 transition"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onJoinLiveMatch(session.matchId)}
                    className="px-3 py-1.5 rounded-xl ws-btn-primary text-xs font-extrabold"
                  >
                    Abrir
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Acción rápida de importación si todavía no hay historial */}
      {Object.keys(matches).length === 0 && (
        <div className="ws-card-elevated p-4 flex items-center justify-between gap-3">
          <div className="text-xs">
            <div className="font-extrabold">¿Tienes historial en WingScore?</div>
            <div className="text-[11px] text-[var(--ws-text-muted)]">
              Importa tu backup .db o .json para cargar la base del grupo al instante.
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenImport}
            className="px-3 py-2 rounded-xl ws-btn-primary text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0"
          >
            <Upload className="w-3.5 h-3.5" />
            Importar
          </button>
        </div>
      )}

      {/* Cuadrícula de jugadores (3 columnas estilo WingScore modernizado) */}
      <div className="flex items-center justify-between gap-2 px-1">
        <span className="text-xs font-black uppercase tracking-wider text-[var(--ws-text-muted)]">
          Jugadores visibles ({sortedProfiles.length})
        </span>
        <div className="flex items-center gap-1.5 shrink-0">
          {sortedProfiles.length > 1 && (
            <button
              type="button"
              onClick={() => setManageHiddenMode((v) => !v)}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1 ${
                manageHiddenMode ? 'ws-btn-primary' : 'ws-btn-secondary'
              }`}
              title="Ocultar perfiles que no usas"
            >
              <EyeOff className="w-3.5 h-3.5" />
              {manageHiddenMode ? 'Listo' : 'Ocultar'}
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowAddPlayer(true)}
            aria-label="Añadir jugador"
            className="px-3 py-1.5 rounded-xl ws-btn-secondary text-xs font-extrabold inline-flex items-center gap-1.5"
          >
            <UserPlus className="w-3.5 h-3.5 text-[var(--ws-primary)]" />
            Añadir
          </button>
        </div>
      </div>

      {manageHiddenMode && (
        <div className="p-3 rounded-2xl bg-[var(--ws-primary-soft)] border border-[var(--ws-primary)] flex items-center justify-between gap-2 text-xs">
          <span className="leading-snug">
            Toca cualquier perfil que no uses para <strong>ocultarlo</strong> de tu lista (no se borra del grupo). Podrás volver a mostrarlo en <strong>Ajustes</strong>.
          </span>
          <button
            type="button"
            onClick={() => setManageHiddenMode(false)}
            className="px-3 py-1.5 rounded-xl ws-btn-primary text-[11px] font-extrabold shrink-0"
          >
            Listo
          </button>
        </div>
      )}

      <div className="grid grid-cols-3 gap-2.5">
        {sortedProfiles.map((profile) => {
          const isSelf = profile.id === currentProfileId;
          const selected = selectedPlayerIds.includes(profile.id);
          const selOrder = selectedPlayerIds.indexOf(profile.id);
          return (
            <button
              key={profile.id}
              type="button"
              onClick={() => {
                if (manageHiddenMode) {
                  if (!isSelf) onHideProfile(profile.id);
                  return;
                }
                onToggleSelectPlayer(profile.id);
              }}
              disabled={manageHiddenMode && isSelf}
              className={`ws-card p-2 flex flex-col items-center gap-1.5 transition relative ${
                manageHiddenMode
                  ? isSelf
                    ? 'opacity-55 cursor-not-allowed'
                    : 'border-[var(--ws-danger)]/60 hover:border-[var(--ws-danger)]'
                  : selected
                    ? 'ring-2 ring-[var(--ws-primary)] bg-[var(--ws-primary-soft)]'
                    : 'hover:border-[var(--ws-primary)]/60'
              }`}
            >
              {manageHiddenMode ? (
                !isSelf ? (
                  <span
                    className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-full bg-[var(--ws-danger)] text-white text-[9px] font-black inline-flex items-center gap-0.5 shadow z-10"
                    title={`Ocultar a ${profile.displayName}`}
                  >
                    <EyeOff className="w-2.5 h-2.5" />
                    Ocultar
                  </span>
                ) : (
                  <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-full bg-[var(--ws-surface-elevated)] text-[var(--ws-text-muted)] text-[9px] font-bold z-10">
                    Tú
                  </span>
                )
              ) : (
                selected && (
                  <span className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-[var(--ws-primary)] text-[var(--ws-on-primary)] text-[10px] font-black flex items-center justify-center shadow z-10">
                    {selOrder + 1}
                  </span>
                )
              )}
              <div className="w-full aspect-square rounded-xl overflow-hidden border border-[var(--ws-border)] relative">
                <BirdAvatar
                  avatarId={profile.avatarId}
                  alt={profile.displayName}
                  className="!w-full !h-full !rounded-none"
                />
                {profile.status === 'claimed' && (
                  <span
                    className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded-md bg-black/65 text-white text-[9px] font-bold inline-flex items-center gap-0.5"
                    title="Cuenta vinculada"
                  >
                    <UserCheck className="w-2.5 h-2.5 text-emerald-400" />
                    Cuenta
                  </span>
                )}
              </div>
              <span className="text-xs font-extrabold truncate w-full text-center">
                {profile.displayName}
              </span>
            </button>
          );
        })}
      </div>

      {hiddenCount > 0 && (
        <button
          type="button"
          onClick={onOpenSettings}
          className="w-full py-2.5 px-3.5 rounded-2xl ws-card-elevated text-xs font-bold text-[var(--ws-text-muted)] flex items-center justify-between hover:border-[var(--ws-primary)] transition"
        >
          <span className="inline-flex items-center gap-2">
            <EyeOff className="w-3.5 h-3.5 text-[var(--ws-primary)]" />
            {hiddenCount} {hiddenCount === 1 ? 'perfil oculto' : 'perfiles ocultos'}
          </span>
          <span className="text-[11px] font-extrabold text-[var(--ws-primary)]">
            Gestionar en Ajustes
          </span>
        </button>
      )}

      {/* Modal confirmación borrar partida en curso */}
      {confirmCancelSession && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => setConfirmCancelSession(null)}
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
                  ¿Eliminar partida en curso?
                </h3>
                <p className="text-xs text-[var(--ws-text-muted)] mt-1 leading-relaxed">
                  Se cancelará la partida en directo con{' '}
                  <strong>
                    {confirmCancelSession.participantIds
                      .map((pid) => profiles[pid]?.displayName ?? pid)
                      .join(', ')}
                  </strong>{' '}
                  para todos los participantes y se descartarán los puntos sin guardar.
                </p>
              </div>
            </div>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setConfirmCancelSession(null)}
                className="flex-1 py-2.5 rounded-xl ws-btn-secondary text-xs font-extrabold"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  onCancelLiveMatch(confirmCancelSession.matchId);
                  setConfirmCancelSession(null);
                }}
                className="flex-1 py-2.5 rounded-xl bg-[var(--ws-danger)] text-white text-xs font-extrabold"
              >
                Sí, eliminar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal añadir jugador manual (unclaimed) */}
      {showAddPlayer && (
        <div
          className="fixed inset-0 z-50 bg-black/70 flex items-end sm:items-center justify-center p-3"
          onClick={() => setShowAddPlayer(false)}
        >
          <form
            onSubmit={handleCreatePlayer}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md ws-card p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black">Añadir jugador al grupo</h3>
              <button type="button" onClick={() => setShowAddPlayer(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[var(--ws-text-muted)]">
              Se creará como perfil «Sin cuenta» y acumulará partidas hasta que esa persona se registre y lo reclame.
            </p>
            <div className="flex items-center gap-3">
              <BirdAvatar avatarId={newPlayerAvatar} alt={newPlayerName || 'Nuevo'} size="lg" />
              <input
                type="text"
                maxLength={28}
                required
                value={newPlayerName}
                onChange={(e) => setNewPlayerName(e.target.value)}
                placeholder="Nombre del jugador"
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-[var(--ws-bg)] border border-[var(--ws-border)] text-sm font-bold"
              />
            </div>
            <div className="grid grid-cols-6 gap-2 max-h-44 overflow-y-auto p-1">
              {BIRD_AVATARS.map((bird) => (
                <button
                  key={bird.id}
                  type="button"
                  onClick={() => setNewPlayerAvatar(bird.id)}
                  className={`rounded-xl p-0.5 border-2 ${
                    newPlayerAvatar === bird.id
                      ? 'border-[var(--ws-primary)]'
                      : 'border-transparent opacity-80'
                  }`}
                >
                  <img
                    src={bird.src}
                    alt={`Ave ${bird.index + 1}`}
                    loading="lazy"
                    className="w-full aspect-square object-cover rounded-lg"
                  />
                </button>
              ))}
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl ws-btn-primary text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
            >
              <Check className="w-4 h-4" />
              Crear jugador
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
