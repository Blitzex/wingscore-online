import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  GitMerge,
  Globe,
  KeyRound,
  Lock,
  Shield,
  Unlink,
  Users,
  X,
} from 'lucide-react';
import { BirdAvatar } from '../../components/BirdAvatar';
import { normalizeInviteCode } from '../../sync/groupCrypto';
import type { GroupConfig, MatchRecord, PlayerProfile } from '../../types/wingscoreTypes';

interface AdminPanelModalProps {
  open: boolean;
  groupConfig: GroupConfig;
  profiles: Record<string, PlayerProfile>;
  matches: Record<string, MatchRecord>;
  onUpdateGroupConfig: (next: GroupConfig) => void;
  onAdminUnclaim: (profileId: string) => { ok: boolean; message: string };
  onAdminMerge: (sourceId: string, targetId: string) => { ok: boolean; message: string };
  onAdminReassignMatch: (matchId: string, fromId: string, toId: string) => { ok: boolean; message: string };
  onClose: () => void;
}

const ADMIN_PIN = '2026';

export const AdminPanelModal: React.FC<AdminPanelModalProps> = ({
  open,
  groupConfig,
  profiles,
  matches,
  onUpdateGroupConfig,
  onAdminUnclaim,
  onAdminMerge,
  onAdminReassignMatch,
  onClose,
}) => {
  const [unlocked, setUnlocked] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [inviteInput, setInviteInput] = useState(groupConfig.inviteCode);
  const [mergeSource, setMergeSource] = useState('');
  const [mergeTarget, setMergeTarget] = useState('');
  const [reassignMatchId, setReassignMatchId] = useState('');
  const [reassignFrom, setReassignFrom] = useState('');
  const [reassignTo, setReassignTo] = useState('');
  const [feedback, setFeedback] = useState('');

  const profileList = useMemo(
    () =>
      Object.values(profiles).sort((a, b) =>
        a.displayName.localeCompare(b.displayName, 'es')
      ),
    [profiles]
  );

  const matchList = useMemo(
    () =>
      Object.values(matches).sort((a, b) => b.startedAt.localeCompare(a.startedAt)),
    [matches]
  );

  if (!open) return null;

  const handleUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (pinInput.trim() === ADMIN_PIN) {
      setUnlocked(true);
      setPinInput('');
      setFeedback('');
    } else {
      setFeedback('PIN de administrador incorrecto.');
    }
  };

  const handleToggleGlobalMode = () => {
    onUpdateGroupConfig({
      ...groupConfig,
      globalModeEnabled: !groupConfig.globalModeEnabled,
      revision: groupConfig.revision + 1,
      updatedAt: Date.now(),
    });
    setFeedback(
      !groupConfig.globalModeEnabled
        ? 'Modo base global activado.'
        : 'Modo base global desactivado (modo lista de amigos activo).'
    );
  };

  const handleSaveInviteCode = () => {
    const norm = normalizeInviteCode(inviteInput);
    if (norm.length < 4) {
      setFeedback('El código debe tener al menos 4 caracteres.');
      return;
    }
    onUpdateGroupConfig({
      ...groupConfig,
      inviteCode: norm,
      revision: groupConfig.revision + 1,
      updatedAt: Date.now(),
    });
    setInviteInput(norm);
    setFeedback(`Código de invitación actualizado a ${norm}.`);
  };

  const selectedMatchForReassign = reassignMatchId ? matches[reassignMatchId] : undefined;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-3"
      role="dialog"
      aria-modal="true"
      aria-label="Administración del grupo"
    >
      <div className="w-full max-w-lg ws-card overflow-hidden flex flex-col max-h-[90vh]">
        <div className="ws-header px-5 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Shield className="w-5 h-5" />
            <div>
              <h2 className="text-base font-black">Administración y Red de Seguridad</h2>
              <p className="text-[11px] opacity-85">Control global del grupo y corrección de perfiles</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar administración"
            className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {!unlocked ? (
            <form onSubmit={handleUnlock} className="space-y-3">
              <div className="flex items-center gap-2 text-xs text-[var(--ws-text-muted)]">
                <Lock className="w-4 h-4 text-[var(--ws-primary)]" />
                Introduce el PIN de administrador para desbloquear estas herramientas.
              </div>
              <input
                type="password"
                inputMode="numeric"
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="PIN de administrador"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--ws-bg)] border border-[var(--ws-border)] font-mono text-sm"
              />
              {feedback && <p className="text-xs font-bold text-[var(--ws-danger)]">{feedback}</p>}
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl ws-btn-primary text-sm font-extrabold"
              >
                Desbloquear
              </button>
            </form>
          ) : (
            <>
              {feedback && (
                <div className="p-3 rounded-xl bg-[var(--ws-primary-soft)] border border-[var(--ws-primary-border)] text-xs font-bold">
                  {feedback}
                </div>
              )}

              {/* Interruptor maestro: Modo Global vs Amigos */}
              <section className="ws-card-elevated p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    {groupConfig.globalModeEnabled ? (
                      <Globe className="w-4 h-4 text-[var(--ws-primary)]" />
                    ) : (
                      <Users className="w-4 h-4 text-[var(--ws-primary)]" />
                    )}
                    <div>
                      <div className="text-xs font-extrabold">Interruptor maestro: Base Global</div>
                      <div className="text-[11px] text-[var(--ws-text-muted)]">
                        {groupConfig.globalModeEnabled
                          ? 'Activo: todos los perfiles y partidas del grupo son visibles para los miembros.'
                          : 'Desactivado: modo lista de amigos preparado sin rehacer la base de datos.'}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleToggleGlobalMode}
                    className={`px-3 py-1.5 rounded-xl text-xs font-extrabold shrink-0 ${
                      groupConfig.globalModeEnabled ? 'ws-btn-primary' : 'ws-btn-secondary'
                    }`}
                  >
                    {groupConfig.globalModeEnabled ? 'Activo' : 'Inactivo'}
                  </button>
                </div>
              </section>

              {/* Código de invitación del grupo */}
              <section className="ws-card-elevated p-4 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-extrabold">
                  <KeyRound className="w-4 h-4 text-[var(--ws-primary)]" />
                  Código de invitación del grupo
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={inviteInput}
                    onChange={(e) => setInviteInput(e.target.value.toUpperCase())}
                    className="flex-1 px-3 py-2 rounded-xl bg-[var(--ws-bg)] border border-[var(--ws-border)] font-mono text-xs font-bold"
                  />
                  <button
                    type="button"
                    onClick={handleSaveInviteCode}
                    className="px-3.5 py-2 rounded-xl ws-btn-primary text-xs font-extrabold"
                  >
                    Guardar
                  </button>
                </div>
              </section>

              {/* Desvincular reclamaciones erróneas */}
              <section className="ws-card-elevated p-4 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-extrabold">
                  <Unlink className="w-4 h-4 text-[var(--ws-primary)]" />
                  Desvincular cuenta reclamada por error (sin perder partidas)
                </div>
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {profileList.filter((p) => p.status === 'claimed').length === 0 ? (
                    <p className="text-xs text-[var(--ws-text-muted)]">No hay perfiles vinculados actualmente.</p>
                  ) : (
                    profileList
                      .filter((p) => p.status === 'claimed')
                      .map((p) => (
                        <div
                          key={p.id}
                          className="p-2 rounded-xl bg-[var(--ws-bg)] border border-[var(--ws-border)] flex items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <BirdAvatar avatarId={p.avatarId} alt={p.displayName} size="xs" />
                            <div className="min-w-0">
                              <div className="text-xs font-bold truncate">{p.displayName}</div>
                              {p.preClaimDisplayName && (
                                <div className="text-[10px] text-[var(--ws-text-muted)]">
                                  Antes: {p.preClaimDisplayName}
                                </div>
                              )}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              const res = onAdminUnclaim(p.id);
                              setFeedback(res.message);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-[var(--ws-danger)]/15 text-[var(--ws-danger)] text-[11px] font-extrabold shrink-0"
                          >
                            Desvincular
                          </button>
                        </div>
                      ))
                  )}
                </div>
              </section>

              {/* Fusionar dos perfiles */}
              <section className="ws-card-elevated p-4 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-extrabold">
                  <GitMerge className="w-4 h-4 text-[var(--ws-primary)]" />
                  Fusionar perfiles (mover todas las partidas al destino)
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={mergeSource}
                    onChange={(e) => setMergeSource(e.target.value)}
                    className="px-2.5 py-2 rounded-xl bg-[var(--ws-bg)] border border-[var(--ws-border)] text-xs"
                  >
                    <option value="">Origen (se absorberá)</option>
                    {profileList.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.displayName} ({p.status === 'claimed' ? 'Con cuenta' : 'Sin cuenta'})
                      </option>
                    ))}
                  </select>
                  <select
                    value={mergeTarget}
                    onChange={(e) => setMergeTarget(e.target.value)}
                    className="px-2.5 py-2 rounded-xl bg-[var(--ws-bg)] border border-[var(--ws-border)] text-xs"
                  >
                    <option value="">Destino (permanece)</option>
                    {profileList.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.displayName} ({p.status === 'claimed' ? 'Con cuenta' : 'Sin cuenta'})
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  disabled={!mergeSource || !mergeTarget}
                  onClick={() => {
                    const res = onAdminMerge(mergeSource, mergeTarget);
                    setFeedback(res.message);
                    if (res.ok) {
                      setMergeSource('');
                      setMergeTarget('');
                    }
                  }}
                  className="w-full py-2 rounded-xl ws-btn-secondary text-xs font-extrabold disabled:opacity-45"
                >
                  Fusionar origen → destino
                </button>
              </section>

              {/* Reasignar jugador en una partida concreta */}
              <section className="ws-card-elevated p-4 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-extrabold">
                  <AlertTriangle className="w-4 h-4 text-[var(--ws-primary)]" />
                  Corregir jugador en una partida concreta
                </div>
                <select
                  value={reassignMatchId}
                  onChange={(e) => {
                    setReassignMatchId(e.target.value);
                    setReassignFrom('');
                  }}
                  className="w-full px-2.5 py-2 rounded-xl bg-[var(--ws-bg)] border border-[var(--ws-border)] text-xs"
                >
                  <option value="">Selecciona una partida...</option>
                  {matchList.slice(0, 60).map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.startedAt.slice(0, 10)} · {m.participants.map((p) => profiles[p.playerId]?.displayName ?? p.playerId).join(', ')}
                    </option>
                  ))}
                </select>
                {selectedMatchForReassign && (
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={reassignFrom}
                      onChange={(e) => setReassignFrom(e.target.value)}
                      className="px-2.5 py-2 rounded-xl bg-[var(--ws-bg)] border border-[var(--ws-border)] text-xs"
                    >
                      <option value="">Jugador actual</option>
                      {selectedMatchForReassign.participants.map((p) => (
                        <option key={p.playerId} value={p.playerId}>
                          {profiles[p.playerId]?.displayName ?? p.playerId} ({p.total} pts)
                        </option>
                      ))}
                    </select>
                    <select
                      value={reassignTo}
                      onChange={(e) => setReassignTo(e.target.value)}
                      className="px-2.5 py-2 rounded-xl bg-[var(--ws-bg)] border border-[var(--ws-border)] text-xs"
                    >
                      <option value="">Reasignar a...</option>
                      {profileList.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.displayName}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <button
                  type="button"
                  disabled={!reassignMatchId || !reassignFrom || !reassignTo}
                  onClick={() => {
                    const res = onAdminReassignMatch(reassignMatchId, reassignFrom, reassignTo);
                    setFeedback(res.message);
                  }}
                  className="w-full py-2 rounded-xl ws-btn-secondary text-xs font-extrabold disabled:opacity-45"
                >
                  Reasignar sin perder datos
                </button>
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
