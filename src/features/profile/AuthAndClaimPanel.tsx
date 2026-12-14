import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldCheck,
  Upload,
  UserPlus,
} from 'lucide-react';
import { BIRD_AVATARS, DEFAULT_BIRD_AVATAR_ID } from '../../data/birdAvatars';
import { BirdAvatar } from '../../components/BirdAvatar';
import { IosInstallBanner } from '../../components/IosInstallBanner';
import {
  derivePublicKeyFromRecoveryKey,
  generateAccountOwnershipKeys,
  normalizeInviteCode,
} from '../../sync/groupCrypto';
import type { LocalUserAccount, MatchRecord, PlayerProfile } from '../../types/wingscoreTypes';

interface AuthAndClaimPanelProps {
  profiles: Record<string, PlayerProfile>;
  matches: Record<string, MatchRecord>;
  connectionMessage: string;
  onRefreshGroup: (inviteCode: string) => void;
  onCompleteSignup: (params: {
    inviteCode: string;
    account: LocalUserAccount;
    claimProfileId: string | null;
    openImportAfter: boolean;
  }) => void;
}

export const AuthAndClaimPanel: React.FC<AuthAndClaimPanelProps> = ({
  profiles,
  matches,
  connectionMessage,
  onRefreshGroup,
  onCompleteSignup,
}) => {
  const [step, setStep] = useState<'invite' | 'identity' | 'claim'>('invite');
  const [mode, setMode] = useState<'signup' | 'recover'>('signup');
  const [inviteCode, setInviteCode] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [avatarId, setAvatarId] = useState(DEFAULT_BIRD_AVATAR_ID);
  const [recoveryKeyInput, setRecoveryKeyInput] = useState('');
  const [selectedClaimId, setSelectedClaimId] = useState<string | null>(null);
  const [openImportAfter, setOpenImportAfter] = useState(false);
  const [error, setError] = useState('');

  const unclaimedProfiles = useMemo(() => {
    const matchList = Object.values(matches);
    return Object.values(profiles)
      .filter((p) => p.status === 'unclaimed')
      .map((p) => ({
        profile: p,
        matchCount: matchList.filter((m) => m.participants.some((part) => part.playerId === p.id))
          .length,
      }))
      .sort((a, b) => b.matchCount - a.matchCount || a.profile.displayName.localeCompare(b.profile.displayName, 'es'));
  }, [profiles, matches]);

  const claimedProfiles = useMemo(
    () =>
      Object.values(profiles)
        .filter((p) => p.status === 'claimed')
        .sort((a, b) => a.displayName.localeCompare(b.displayName, 'es')),
    [profiles]
  );

  const handleValidateInvite = (e: React.FormEvent) => {
    e.preventDefault();
    const norm = normalizeInviteCode(inviteCode);
    if (norm.length < 4) {
      setError('Introduce el código de invitación del grupo (mínimo 4 caracteres).');
      return;
    }
    setError('');
    onRefreshGroup(norm);
    setStep('identity');
  };

  const handleIdentityNext = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const normCode = normalizeInviteCode(inviteCode);

    if (mode === 'recover') {
      const pub = derivePublicKeyFromRecoveryKey(recoveryKeyInput);
      if (!pub) {
        setError('La clave de recuperación debe tener 64 caracteres hexadecimales válidos.');
        return;
      }
      const existing = Object.values(profiles).find(
        (p) => p.status === 'claimed' && p.ownerPublicKey === pub
      );
      const name = existing?.displayName || displayName.trim();
      if (!name) {
        setError('No se encontró un perfil remoto con esa clave todavía; indica también tu nombre de jugador.');
        return;
      }
      const account: LocalUserAccount = {
        profileId: existing?.id ?? `prof-${pub.slice(0, 10)}`,
        displayName: name,
        avatarId: existing?.avatarId ?? avatarId,
        ownerPublicKey: pub,
        recoveryKey: recoveryKeyInput.trim().toLowerCase(),
        isAdmin: name.trim().toLowerCase() === 'blitzex',
        createdAt: existing?.createdAt ?? Date.now(),
      };
      onCompleteSignup({
        inviteCode: normCode,
        account,
        claimProfileId: existing?.id ?? null,
        openImportAfter: false,
      });
      return;
    }

    if (displayName.trim().length < 2) {
      setError('Escribe tu nombre de jugador (al menos 2 caracteres).');
      return;
    }
    setStep('claim');
  };

  const handleFinalizeSignup = () => {
    const normCode = normalizeInviteCode(inviteCode);
    const keys = generateAccountOwnershipKeys();
    const cleanName = displayName.trim();
    const isAdmin =
      cleanName.toLowerCase() === 'blitzex' || Object.keys(profiles).length === 0;

    const account: LocalUserAccount = {
      profileId: selectedClaimId ?? `prof-${keys.ownerPublicKey.slice(0, 12)}`,
      displayName: cleanName,
      avatarId,
      ownerPublicKey: keys.ownerPublicKey,
      recoveryKey: keys.recoveryKey,
      isAdmin,
      createdAt: Date.now(),
    };

    onCompleteSignup({
      inviteCode: normCode,
      account,
      claimProfileId: selectedClaimId,
      openImportAfter,
    });
  };

  return (
    <div className="min-h-screen flex flex-col">
      <header className="ws-header pt-safe px-5 py-5 shadow-md">
        <div className="max-w-lg mx-auto flex items-center gap-3">
          <img
            src="./favicon.png"
            alt="WingScore Online"
            className="w-11 h-11 rounded-2xl shadow border border-white/25"
          />
          <div>
            <h1 className="text-xl font-black leading-tight">WingScore Online</h1>
            <p className="text-xs opacity-90">
              Puntuación, estadísticas y partidas en vivo de Wingspan
            </p>
          </div>
        </div>
      </header>

      <main className="flex-1 px-4 py-5 max-w-lg w-full mx-auto space-y-4">
        <IosInstallBanner />
        {/* Stepper */}
        <div className="flex items-center gap-2 text-[11px] font-bold">
          {(['invite', 'identity', 'claim'] as const).map((s, i) => (
            <div
              key={s}
              className={`flex-1 py-1.5 px-2 rounded-xl text-center border ${
                step === s
                  ? 'bg-[var(--ws-primary-soft)] border-[var(--ws-primary)] text-[var(--ws-text)]'
                  : 'bg-[var(--ws-surface)] border-[var(--ws-border)] text-[var(--ws-text-muted)]'
              }`}
            >
              {i + 1}. {s === 'invite' ? 'Grupo' : s === 'identity' ? 'Tu cuenta' : 'Perfil'}
            </div>
          ))}
        </div>

        {step === 'invite' && (
          <form onSubmit={handleValidateInvite} className="ws-card p-5 space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-[var(--ws-primary-soft)] flex items-center justify-center text-[var(--ws-primary)]">
                <Lock className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-extrabold">Código de invitación del grupo</h2>
                <p className="text-xs text-[var(--ws-text-muted)]">
                  Protege y cifra de extremo a extremo la base compartida de tu grupo.
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="invite-code" className="block text-xs font-bold">
                Código o PIN privado del grupo
              </label>
              <input
                id="invite-code"
                type="text"
                autoComplete="off"
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                placeholder="Introduce el código que te dio tu grupo"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--ws-bg)] border border-[var(--ws-border)] font-mono text-sm font-bold tracking-wider"
              />
              <p className="text-[11px] text-[var(--ws-text-muted)]">
                Si eres el primero del grupo, inventa un código o PIN (mín. 4 caracteres) y compártelo solo con tus amigos. Quien no conozca el código no podrá acceder ni descifrar vuestra base.
              </p>
            </div>

            {error && <p className="text-xs font-bold text-[var(--ws-danger)]">{error}</p>}

            <button
              type="submit"
              disabled={normalizeInviteCode(inviteCode).length < 4}
              className="w-full py-3 rounded-xl ws-btn-primary font-extrabold text-sm disabled:opacity-45"
            >
              Continuar al grupo
            </button>
          </form>
        )}

        {step === 'identity' && (
          <form onSubmit={handleIdentityNext} className="ws-card p-5 space-y-4">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setMode('signup')}
                className={`flex-1 py-2 rounded-xl text-xs font-extrabold border inline-flex items-center justify-center gap-1.5 ${
                  mode === 'signup' ? 'ws-btn-primary' : 'ws-btn-secondary'
                }`}
              >
                <UserPlus className="w-4 h-4" />
                Nueva cuenta
              </button>
              <button
                type="button"
                onClick={() => setMode('recover')}
                className={`flex-1 py-2 rounded-xl text-xs font-extrabold border inline-flex items-center justify-center gap-1.5 ${
                  mode === 'recover' ? 'ws-btn-primary' : 'ws-btn-secondary'
                }`}
              >
                <KeyRound className="w-4 h-4" />
                Recuperar clave
              </button>
            </div>

            {mode === 'recover' ? (
              <div className="space-y-3">
                <div className="space-y-1">
                  <label className="block text-xs font-bold">Clave de recuperación (64 hex)</label>
                  <textarea
                    rows={2}
                    value={recoveryKeyInput}
                    onChange={(e) => setRecoveryKeyInput(e.target.value)}
                    placeholder="Pega aquí tu clave de recuperación guardada en Ajustes"
                    className="w-full px-3 py-2 rounded-xl bg-[var(--ws-bg)] border border-[var(--ws-border)] font-mono text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-bold">Nombre de jugador (opcional si ya está sincronizado)</label>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Tu nombre visible"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--ws-bg)] border border-[var(--ws-border)] text-sm"
                  />
                </div>
              </div>
            ) : (
              <>
                <div className="flex items-center gap-3">
                  <BirdAvatar avatarId={avatarId} alt={displayName || 'Avatar'} size="lg" />
                  <div className="flex-1 space-y-1">
                    <label htmlFor="player-name" className="block text-xs font-bold">
                      Tu nombre de cuenta
                    </label>
                    <input
                      id="player-name"
                      type="text"
                      maxLength={28}
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Nombre visible para el grupo"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--ws-bg)] border border-[var(--ws-border)] text-sm font-semibold"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-bold">Elige tu avatar de ave (33 disponibles)</div>
                  <div className="grid grid-cols-6 gap-2 max-h-48 overflow-y-auto p-1">
                    {BIRD_AVATARS.map((bird) => {
                      const active = bird.id === avatarId;
                      return (
                        <button
                          key={bird.id}
                          type="button"
                          onClick={() => setAvatarId(bird.id)}
                          className={`rounded-xl p-0.5 border-2 transition ${
                            active
                              ? 'border-[var(--ws-primary)] scale-105'
                              : 'border-transparent opacity-80 hover:opacity-100'
                          }`}
                          aria-label={`Ave ${bird.index + 1}`}
                        >
                          <img
                            src={bird.src}
                            alt={`Ave ${bird.index + 1}`}
                            loading="lazy"
                            className="w-full aspect-square object-cover rounded-lg"
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            {error && <p className="text-xs font-bold text-[var(--ws-danger)]">{error}</p>}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setStep('invite')}
                className="px-4 py-2.5 rounded-xl ws-btn-secondary text-xs font-bold"
              >
                Atrás
              </button>
              <button
                type="submit"
                className="flex-1 py-2.5 rounded-xl ws-btn-primary text-sm font-extrabold"
              >
                {mode === 'recover' ? 'Recuperar mi cuenta' : 'Siguiente'}
              </button>
            </div>
          </form>
        )}

        {step === 'claim' && (
          <div className="ws-card p-5 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-extrabold">¿Alguno de estos perfiles eres tú?</h2>
                <p className="text-xs text-[var(--ws-text-muted)] mt-0.5">
                  Si ya apareces en partidas importadas del grupo, selecciona tu perfil: tu cuenta reemplazará su identidad sin duplicados y heredarás todas sus partidas al instante.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onRefreshGroup(normalizeInviteCode(inviteCode))}
                className="p-2 rounded-xl ws-btn-secondary shrink-0"
                title="Actualizar perfiles del grupo"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>

            <div className="text-[11px] text-[var(--ws-text-muted)] flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[var(--ws-primary)]" />
              {connectionMessage || 'Sincronización lista'}
            </div>

            {unclaimedProfiles.length > 0 ? (
              <div className="space-y-2 max-h-56 overflow-y-auto">
                {unclaimedProfiles.map(({ profile, matchCount }) => {
                  const selected = selectedClaimId === profile.id;
                  return (
                    <button
                      key={profile.id}
                      type="button"
                      onClick={() => setSelectedClaimId(selected ? null : profile.id)}
                      className={`w-full p-2.5 rounded-xl border flex items-center gap-3 text-left transition ${
                        selected
                          ? 'bg-[var(--ws-primary-soft)] border-[var(--ws-primary)]'
                          : 'bg-[var(--ws-bg)] border-[var(--ws-border)]'
                      }`}
                    >
                      <BirdAvatar avatarId={profile.avatarId} alt={profile.displayName} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-extrabold truncate">{profile.displayName}</div>
                        <div className="text-[11px] text-[var(--ws-text-muted)]">
                          Sin cuenta · {matchCount} {matchCount === 1 ? 'partida acumulada' : 'partidas acumuladas'}
                        </div>
                      </div>
                      {selected && <CheckCircle2 className="w-5 h-5 text-[var(--ws-primary)] shrink-0" />}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="p-3.5 rounded-xl bg-[var(--ws-bg)] border border-[var(--ws-border)] text-xs text-[var(--ws-text-muted)]">
                Todavía no hay perfiles sin vincular en este grupo. Se creará tu perfil nuevo directamente.
              </div>
            )}

            {claimedProfiles.length > 0 && (
              <div className="p-3 rounded-xl bg-[var(--ws-surface-elevated)] border border-[var(--ws-border)] space-y-1.5">
                <div className="text-[11px] font-extrabold text-[var(--ws-text-muted)] flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-emerald-500" />
                  Ya vinculados con cuenta ({claimedProfiles.length})
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {claimedProfiles.map((cp) => (
                    <span
                      key={cp.id}
                      className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-[var(--ws-bg)] border border-[var(--ws-border)] text-[11px] font-bold"
                    >
                      <BirdAvatar avatarId={cp.avatarId} alt={cp.displayName} size="xs" />
                      <span>{cp.displayName}</span>
                    </span>
                  ))}
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setSelectedClaimId(null)}
              className={`w-full p-2.5 rounded-xl border text-xs font-bold text-left flex items-center justify-between ${
                selectedClaimId === null
                  ? 'bg-[var(--ws-primary-soft)] border-[var(--ws-primary)]'
                  : 'bg-[var(--ws-bg)] border-[var(--ws-border)]'
              }`}
            >
              <span>Crear perfil nuevo como «{displayName.trim()}»</span>
              {selectedClaimId === null && <CheckCircle2 className="w-4 h-4 text-[var(--ws-primary)]" />}
            </button>

            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-[var(--ws-surface-elevated)] border border-[var(--ws-border)] cursor-pointer">
              <input
                type="checkbox"
                checked={openImportAfter}
                onChange={(e) => setOpenImportAfter(e.target.checked)}
                className="mt-0.5 accent-[var(--ws-primary)]"
              />
              <span className="text-xs leading-snug">
                <strong className="inline-flex items-center gap-1">
                  <Upload className="w-3.5 h-3.5 text-[var(--ws-primary)]" />
                  Importar ahora mi backup de WingScore (.db o .json)
                </strong>
                <span className="block text-[11px] text-[var(--ws-text-muted)] mt-0.5">
                  También podrás hacerlo en cualquier momento desde Ajustes.
                </span>
              </span>
            </label>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setStep('identity')}
                className="px-4 py-2.5 rounded-xl ws-btn-secondary text-xs font-bold"
              >
                Atrás
              </button>
              <button
                type="button"
                onClick={handleFinalizeSignup}
                className="flex-1 py-3 rounded-xl ws-btn-primary text-sm font-extrabold"
              >
                {selectedClaimId ? 'Reclamar perfil y entrar' : 'Crear cuenta y entrar'}
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
