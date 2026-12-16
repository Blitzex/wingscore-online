import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BatteryCharging,
  Bell,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Moon,
  RefreshCw,
  Share,
  Shield,
  Smartphone,
  Sun,
  Trash2,
  Upload,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  getBackgroundUpdaterStatus,
  isIOSPlatform,
  isStandalonePwa,
  openAppBatterySettings,
  refreshPwaForUpdate,
  runBackgroundUpdaterCheckNow,
  type BackgroundUpdaterStatus,
} from '../../services/updaterService';
import { BIRD_AVATARS } from '../../data/birdAvatars';
import { BirdAvatar } from '../../components/BirdAvatar';
import { APP_INFO } from '../../config/appInfo';
import { ES_STRINGS } from '../../i18n/es';
import { SECTION_TUTORIALS, type TutorialSectionId } from '../tutorials/tutorialCatalog';
import { copyTextToClipboard } from '../../services/storageService';
import { inferProfileOwnerId } from '../../engine/profileMergeEngine';
import type {
  AppSettings,
  GroupConfig,
  LocalUserAccount,
  MatchRecord,
  PlayerProfile,
  ThemeMode,
} from '../../types/wingscoreTypes';

interface SettingsPanelProps {
  account: LocalUserAccount;
  groupConfig: GroupConfig;
  settings: AppSettings;
  profiles: Record<string, PlayerProfile>;
  matches: Record<string, MatchRecord>;
  myVisibleProfileIds: string[];
  myOwnedProfileIds: string[];
  pendingSyncCount: number;
  connectionMessage: string;
  onUpdateAccountIdentity: (displayName: string, avatarId: string) => void;
  onUpdateTheme: (mode: ThemeMode) => void;
  onHideProfile: (profileId: string) => void;
  onShowProfile: (profileId: string) => void;
  onDeleteProfile: (profileId: string) => void;
  onOpenImport: () => void;
  onExportJsonBackup: () => void;
  onOpenAdmin: () => void;
  onOpenTutorial: (sectionId: TutorialSectionId) => void;
  onCheckUpdate: () => void;
  onToast: (msg: string) => void;
}

interface OwnerProfileGroup {
  groupKey: string;
  ownerProfile: PlayerProfile | null;
  title: string;
  profiles: PlayerProfile[];
  hiddenCount: number;
  visibleCount: number;
}

export const SettingsPanel: React.FC<SettingsPanelProps> = ({
  account,
  groupConfig,
  settings,
  profiles,
  matches,
  myVisibleProfileIds,
  myOwnedProfileIds,
  pendingSyncCount,
  connectionMessage,
  onUpdateAccountIdentity,
  onUpdateTheme,
  onHideProfile,
  onShowProfile,
  onDeleteProfile,
  onOpenImport,
  onExportJsonBackup,
  onOpenAdmin,
  onOpenTutorial,
  onCheckUpdate,
  onToast,
}) => {
  const [editingProfile, setEditingProfile] = useState(false);
  const [nameDraft, setNameDraft] = useState(account.displayName);
  const [avatarDraft, setAvatarDraft] = useState(account.avatarId);
  const [showRecovery, setShowRecovery] = useState(false);

  // Collapsible dropdown states (all collapsed by default to keep Settings clean)
  const [openMyHidden, setOpenMyHidden] = useState(false);
  const [openMyVisible, setOpenMyVisible] = useState(false);
  const [openOwnerGroups, setOpenOwnerGroups] = useState<Record<string, boolean>>({});
  const [ownerSearch, setOwnerSearch] = useState<Record<string, string>>({});
  const [visibleSearch, setVisibleSearch] = useState('');
  const [openUnclaimedDanger, setOpenUnclaimedDanger] = useState(false);
  const [openSelfAccountDanger, setOpenSelfAccountDanger] = useState(false);

  // Multi-step safety modal state
  const [confirmDeleteProfile, setConfirmDeleteProfile] = useState<PlayerProfile | null>(null);
  const [deleteStep, setDeleteStep] = useState<1 | 2>(1);
  const [deleteAckChecked, setDeleteAckChecked] = useState(false);
  const [deleteTypedConfirm, setDeleteTypedConfirm] = useState('');

  const [bgStatus, setBgStatus] = useState<BackgroundUpdaterStatus | null>(null);

  const visibleSet = useMemo(() => {
    const s = new Set(myVisibleProfileIds);
    s.add(account.profileId);
    return s;
  }, [myVisibleProfileIds, account.profileId]);

  const ownedSet = useMemo(() => {
    const s = new Set(myOwnedProfileIds);
    s.add(account.profileId);
    return s;
  }, [myOwnedProfileIds, account.profileId]);

  const matchCountsByProfile = useMemo(() => {
    const counts = new Map<string, number>();
    for (const m of Object.values(matches)) {
      if (m.deleted) continue;
      for (const part of m.participants) {
        counts.set(part.playerId, (counts.get(part.playerId) ?? 0) + 1);
      }
    }
    return counts;
  }, [matches]);

  // 1. My own personally hidden profiles (belong to my circle, currently hidden from Inicio)
  const myHiddenOwnProfiles = useMemo(() => {
    return Object.values(profiles)
      .filter(
        (p) =>
          !p.deleted &&
          p.id !== account.profileId &&
          ownedSet.has(p.id) &&
          !visibleSet.has(p.id)
      )
      .sort((a, b) => a.displayName.localeCompare(b.displayName, 'es'));
  }, [profiles, account.profileId, ownedSet, visibleSet]);

  // 2. Currently visible profiles in Inicio (excluding self)
  const myVisibleOtherProfiles = useMemo(() => {
    const q = visibleSearch.trim().toLowerCase();
    return Object.values(profiles)
      .filter((p) => !p.deleted && p.id !== account.profileId && visibleSet.has(p.id))
      .filter((p) => (!q ? true : p.displayName.toLowerCase().includes(q)))
      .sort((a, b) => a.displayName.localeCompare(b.displayName, 'es'));
  }, [profiles, account.profileId, visibleSet, visibleSearch]);

  // 3. Other users' profiles, cleanly grouped in separate collapsible dropdowns by who imported/created them
  const otherOwnerGroups = useMemo<OwnerProfileGroup[]>(() => {
    const buckets = new Map<string, PlayerProfile[]>();
    const claimedAccountsBucket: PlayerProfile[] = [];
    const unassignedBucket: PlayerProfile[] = [];

    for (const p of Object.values(profiles)) {
      if (p.deleted || p.id === account.profileId) continue;
      // Skip profiles that belong to my own personal circle
      if (ownedSet.has(p.id)) continue;

      const ownerId = inferProfileOwnerId(p, matches);
      if (ownerId && ownerId !== account.profileId && ownerId !== p.id && profiles[ownerId] && !profiles[ownerId].deleted) {
        const list = buckets.get(ownerId) ?? [];
        list.push(p);
        buckets.set(ownerId, list);
      } else if (p.status === 'claimed') {
        claimedAccountsBucket.push(p);
      } else {
        unassignedBucket.push(p);
      }
    }

    const groups: OwnerProfileGroup[] = [];
    for (const [ownerId, list] of buckets.entries()) {
      const ownerProfile = profiles[ownerId] ?? null;
      const sorted = [...list].sort((a, b) => a.displayName.localeCompare(b.displayName, 'es'));
      const visibleCount = sorted.filter((p) => visibleSet.has(p.id)).length;
      groups.push({
        groupKey: `owner:${ownerId}`,
        ownerProfile,
        title: ownerProfile ? `Perfiles de ${ownerProfile.displayName}` : 'Perfiles de otro usuario',
        profiles: sorted,
        visibleCount,
        hiddenCount: sorted.length - visibleCount,
      });
    }

    groups.sort((a, b) => a.title.localeCompare(b.title, 'es'));

    if (claimedAccountsBucket.length > 0) {
      const sorted = [...claimedAccountsBucket].sort((a, b) =>
        a.displayName.localeCompare(b.displayName, 'es')
      );
      const visibleCount = sorted.filter((p) => visibleSet.has(p.id)).length;
      groups.push({
        groupKey: 'group:claimed',
        ownerProfile: null,
        title: 'Cuentas registradas del grupo',
        profiles: sorted,
        visibleCount,
        hiddenCount: sorted.length - visibleCount,
      });
    }

    if (unassignedBucket.length > 0) {
      const sorted = [...unassignedBucket].sort((a, b) =>
        a.displayName.localeCompare(b.displayName, 'es')
      );
      const visibleCount = sorted.filter((p) => visibleSet.has(p.id)).length;
      groups.push({
        groupKey: 'group:unassigned',
        ownerProfile: null,
        title: 'Otros perfiles sin asignar',
        profiles: sorted,
        visibleCount,
        hiddenCount: sorted.length - visibleCount,
      });
    }

    return groups;
  }, [profiles, matches, account.profileId, ownedSet, visibleSet]);

  // 4. Deletable unclaimed profiles (NEVER includes any claimed personal account)
  const deletableUnclaimedProfiles = useMemo(() => {
    return Object.values(profiles)
      .filter(
        (p) =>
          !p.deleted &&
          p.status === 'unclaimed' &&
          p.id !== account.profileId &&
          (ownedSet.has(p.id) || account.isAdmin)
      )
      .sort((a, b) => a.displayName.localeCompare(b.displayName, 'es'));
  }, [profiles, account.profileId, account.isAdmin, ownedSet]);

  const ownProfile = profiles[account.profileId];

  useEffect(() => {
    let mounted = true;
    void getBackgroundUpdaterStatus().then((st) => {
      if (mounted) setBgStatus(st);
    });
    return () => {
      mounted = false;
    };
  }, []);

  const openDeleteModal = (target: PlayerProfile) => {
    setConfirmDeleteProfile(target);
    setDeleteStep(1);
    setDeleteAckChecked(false);
    setDeleteTypedConfirm('');
  };

  const closeDeleteModal = () => {
    setConfirmDeleteProfile(null);
    setDeleteStep(1);
    setDeleteAckChecked(false);
    setDeleteTypedConfirm('');
  };

  const handleSaveProfile = () => {
    const clean = nameDraft.trim();
    if (clean.length < 2) {
      onToast('El nombre debe tener al menos 2 caracteres.');
      return;
    }
    onUpdateAccountIdentity(clean, avatarDraft);
    setEditingProfile(false);
    onToast('Perfil actualizado y sincronizado con el grupo.');
  };

  const isDeletingSelf =
    confirmDeleteProfile !== null && confirmDeleteProfile.id === account.profileId;
  const selfConfirmWordValid = deleteTypedConfirm.trim().toUpperCase() === 'ELIMINAR';

  return (
    <div className="space-y-3 pb-safe">
      {/* Mi cuenta y avatar */}
      <section className="ws-card p-4 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <BirdAvatar avatarId={account.avatarId} alt={account.displayName} size="lg" />
            <div className="min-w-0">
              <div className="text-base font-black truncate">{account.displayName}</div>
              <div className="text-[11px] text-[var(--ws-text-muted)]">
                Cuenta vinculada 1 a 1 · {connectionMessage}
              </div>
              {pendingSyncCount > 0 && (
                <div className="text-[10px] font-bold text-[var(--ws-gold)]">
                  {pendingSyncCount} cambio(s) pendientes de sincronizar al volver la red
                </div>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setNameDraft(account.displayName);
              setAvatarDraft(account.avatarId);
              setEditingProfile((v) => !v);
            }}
            className="px-3 py-1.5 rounded-xl ws-btn-secondary text-xs font-extrabold shrink-0"
          >
            {editingProfile ? 'Cerrar' : 'Editar'}
          </button>
        </div>

        {editingProfile && (
          <div className="pt-3 border-t border-[var(--ws-border)] space-y-3">
            <input
              type="text"
              maxLength={28}
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl bg-[var(--ws-bg)] border border-[var(--ws-border)] text-sm font-bold"
            />
            <div className="grid grid-cols-6 gap-2 max-h-44 overflow-y-auto p-1">
              {BIRD_AVATARS.map((bird) => (
                <button
                  key={bird.id}
                  type="button"
                  onClick={() => setAvatarDraft(bird.id)}
                  className={`rounded-xl p-0.5 border-2 ${
                    avatarDraft === bird.id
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
              type="button"
              onClick={handleSaveProfile}
              className="w-full py-2.5 rounded-xl ws-btn-primary text-xs font-extrabold"
            >
              Guardar cambios de perfil
            </button>
          </div>
        )}
      </section>

      {/* Temas */}
      <section className="ws-card p-4 space-y-2.5">
        <div className="text-xs font-black uppercase tracking-wider text-[var(--ws-primary)]">
          Apariencia
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onUpdateTheme('dark')}
            className={`p-3 rounded-xl border text-left space-y-1 ${
              settings.themeMode === 'dark' ? 'ws-btn-primary' : 'ws-btn-secondary'
            }`}
          >
            <div className="flex items-center gap-1.5 text-xs font-extrabold">
              <Moon className="w-4 h-4" /> Oscuro WingScore
            </div>
            <div className="text-[10px] opacity-85">Grafito cálido y naranja ámbar</div>
          </button>
          <button
            type="button"
            onClick={() => onUpdateTheme('light')}
            className={`p-3 rounded-xl border text-left space-y-1 ${
              settings.themeMode === 'light' ? 'ws-btn-primary' : 'ws-btn-secondary'
            }`}
          >
            <div className="flex items-center gap-1.5 text-xs font-extrabold">
              <Sun className="w-4 h-4" /> Claro Wingspan
            </div>
            <div className="text-[10px] opacity-85">Azul cielo de la caja y papel</div>
          </button>
        </div>
      </section>

      {/* Perfiles personales y perfiles de otras personas del grupo (desplegables separados por usuario) */}
      <section className="ws-card p-4 space-y-3">
        <div className="text-xs font-black uppercase tracking-wider text-[var(--ws-primary)] flex items-center gap-1.5">
          <Users className="w-3.5 h-3.5" />
          Perfiles y visibilidad
        </div>
        <p className="text-[11px] text-[var(--ws-text-muted)] leading-snug">
          Tus perfiles propios están separados de los que han importado otras personas del grupo. Despliega cada apartado para mostrar u ocultar los que quieras en tu Inicio.
        </p>

        {/* Desplegable 1: Mis perfiles ocultos (solo los tuyos) */}
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={() => setOpenMyHidden((v) => !v)}
            className="w-full py-2.5 px-3 rounded-xl ws-btn-secondary text-xs font-extrabold flex items-center justify-between gap-2"
          >
            <span className="inline-flex items-center gap-2 min-w-0">
              {openMyHidden ? (
                <ChevronDown className="w-4 h-4 text-[var(--ws-primary)] shrink-0" />
              ) : (
                <ChevronRight className="w-4 h-4 text-[var(--ws-primary)] shrink-0" />
              )}
              <EyeOff className="w-3.5 h-3.5 text-[var(--ws-primary)] shrink-0" />
              <span className="truncate">Mis perfiles ocultos ({myHiddenOwnProfiles.length})</span>
            </span>
            <span className="text-[10px] text-[var(--ws-text-muted)] shrink-0">
              {openMyHidden ? 'Ocultar lista' : 'Desplegar'}
            </span>
          </button>

          {openMyHidden && (
            <div className="p-2.5 rounded-xl bg-[var(--ws-bg)] border border-[var(--ws-border)] space-y-1.5">
              {myHiddenOwnProfiles.length > 0 ? (
                myHiddenOwnProfiles.map((p) => {
                  const pMatches = matchCountsByProfile.get(p.id) ?? 0;
                  return (
                    <div
                      key={p.id}
                      className="p-2 rounded-lg bg-[var(--ws-surface)] border border-[var(--ws-border)] flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <BirdAvatar avatarId={p.avatarId} alt={p.displayName} size="xs" />
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold truncate">{p.displayName}</div>
                          <div className="text-[10px] text-[var(--ws-text-muted)] inline-flex items-center gap-1">
                            {p.status === 'claimed' ? (
                              <>
                                <UserCheck className="w-3 h-3 text-emerald-500" />
                                Cuenta vinculada
                              </>
                            ) : (
                              'Sin cuenta'
                            )}
                            {pMatches > 0 && ` · ${pMatches} part.`}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onShowProfile(p.id)}
                        className="px-2.5 py-1.5 rounded-lg ws-btn-primary text-[11px] font-extrabold inline-flex items-center gap-1 shrink-0"
                      >
                        <Eye className="w-3 h-3" />
                        Mostrar
                      </button>
                    </div>
                  );
                })
              ) : (
                <div className="text-[11px] text-[var(--ws-text-muted)] text-center py-2">
                  No tienes ninguno de tus perfiles propios oculto.
                </div>
              )}
            </div>
          )}
        </div>

        {/* Desplegable 2: Mis perfiles visibles actualmente en Inicio */}
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={() => setOpenMyVisible((v) => !v)}
            className="w-full py-2.5 px-3 rounded-xl ws-btn-secondary text-xs font-extrabold flex items-center justify-between gap-2"
          >
            <span className="inline-flex items-center gap-2 min-w-0">
              {openMyVisible ? (
                <ChevronDown className="w-4 h-4 text-[var(--ws-primary)] shrink-0" />
              ) : (
                <ChevronRight className="w-4 h-4 text-[var(--ws-primary)] shrink-0" />
              )}
              <Eye className="w-3.5 h-3.5 text-[var(--ws-primary)] shrink-0" />
              <span className="truncate">
                Mis perfiles visibles en Inicio ({myVisibleOtherProfiles.length})
              </span>
            </span>
            <span className="text-[10px] text-[var(--ws-text-muted)] shrink-0">
              {openMyVisible ? 'Ocultar lista' : 'Desplegar'}
            </span>
          </button>

          {openMyVisible && (
            <div className="p-2.5 rounded-xl bg-[var(--ws-bg)] border border-[var(--ws-border)] space-y-2">
              {myVisibleOtherProfiles.length > 6 && (
                <input
                  type="text"
                  value={visibleSearch}
                  onChange={(e) => setVisibleSearch(e.target.value)}
                  placeholder="Buscar en tus perfiles visibles..."
                  className="w-full px-3 py-1.5 rounded-lg bg-[var(--ws-surface)] border border-[var(--ws-border)] text-xs font-semibold"
                />
              )}
              {myVisibleOtherProfiles.length > 0 ? (
                <div className="space-y-1.5 max-h-52 overflow-y-auto">
                  {myVisibleOtherProfiles.map((p) => (
                    <div
                      key={p.id}
                      className="p-2 rounded-lg bg-[var(--ws-surface)] border border-[var(--ws-border)] flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <BirdAvatar avatarId={p.avatarId} alt={p.displayName} size="xs" />
                        <span className="text-xs font-bold truncate">{p.displayName}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onHideProfile(p.id)}
                        className="px-2.5 py-1 rounded-lg ws-btn-secondary text-[10px] font-extrabold inline-flex items-center gap-1 shrink-0"
                      >
                        <EyeOff className="w-3 h-3" />
                        Ocultar
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-[11px] text-[var(--ws-text-muted)] text-center py-2">
                  Solo está visible tu propio perfil en Inicio.
                </div>
              )}
            </div>
          )}
        </div>

        {/* División aparte: Perfiles de otras personas del grupo, en desplegables separados por persona */}
        {otherOwnerGroups.length > 0 && (
          <div className="pt-2.5 border-t border-[var(--ws-border)] space-y-2">
            <div className="text-[10px] font-black uppercase tracking-wider text-[var(--ws-text-muted)]">
              Perfiles de otras personas del grupo (ocultos por defecto)
            </div>
            {otherOwnerGroups.map((group) => {
              const isOpen = Boolean(openOwnerGroups[group.groupKey]);
              const query = (ownerSearch[group.groupKey] ?? '').trim().toLowerCase();
              const filteredList = !query
                ? group.profiles
                : group.profiles.filter((p) => p.displayName.toLowerCase().includes(query));
              return (
                <div key={group.groupKey} className="space-y-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setOpenOwnerGroups((prev) => ({
                        ...prev,
                        [group.groupKey]: !prev[group.groupKey],
                      }))
                    }
                    className="w-full py-2.5 px-3 rounded-xl bg-[var(--ws-bg)] border border-[var(--ws-border)] hover:border-[var(--ws-primary)]/50 text-left flex items-center justify-between gap-2 transition"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {isOpen ? (
                        <ChevronDown className="w-4 h-4 text-[var(--ws-primary)] shrink-0" />
                      ) : (
                        <ChevronRight className="w-4 h-4 text-[var(--ws-text-muted)] shrink-0" />
                      )}
                      {group.ownerProfile && (
                        <BirdAvatar
                          avatarId={group.ownerProfile.avatarId}
                          alt={group.ownerProfile.displayName}
                          size="xs"
                        />
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold truncate">
                          {group.title} ({group.profiles.length})
                        </div>
                        <div className="text-[10px] text-[var(--ws-text-muted)]">
                          {group.visibleCount > 0
                            ? `${group.visibleCount} visible(s) · ${group.hiddenCount} oculto(s)`
                            : `${group.hiddenCount} oculto(s) para ti`}
                        </div>
                      </div>
                    </div>
                    <span className="text-[10px] font-bold text-[var(--ws-primary)] shrink-0">
                      {isOpen ? 'Cerrar' : 'Ver'}
                    </span>
                  </button>

                  {isOpen && (
                    <div className="p-2.5 rounded-xl bg-[var(--ws-bg)] border border-[var(--ws-border)] space-y-2">
                      {group.profiles.length > 6 && (
                        <input
                          type="text"
                          value={ownerSearch[group.groupKey] ?? ''}
                          onChange={(e) =>
                            setOwnerSearch((prev) => ({
                              ...prev,
                              [group.groupKey]: e.target.value,
                            }))
                          }
                          placeholder={`Buscar en ${group.title}...`}
                          className="w-full px-3 py-1.5 rounded-lg bg-[var(--ws-surface)] border border-[var(--ws-border)] text-xs font-semibold"
                        />
                      )}
                      <div className="space-y-1.5 max-h-56 overflow-y-auto">
                        {filteredList.map((p) => {
                          const pMatches = matchCountsByProfile.get(p.id) ?? 0;
                          const isShown = visibleSet.has(p.id);
                          return (
                            <div
                              key={p.id}
                              className="p-2 rounded-lg bg-[var(--ws-surface)] border border-[var(--ws-border)] flex items-center justify-between gap-2"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <BirdAvatar avatarId={p.avatarId} alt={p.displayName} size="xs" />
                                <div className="min-w-0">
                                  <div className="text-xs font-extrabold truncate">
                                    {p.displayName}
                                  </div>
                                  <div className="text-[10px] text-[var(--ws-text-muted)] inline-flex items-center gap-1">
                                    {p.status === 'claimed' ? (
                                      <>
                                        <UserCheck className="w-3 h-3 text-emerald-500" />
                                        Cuenta vinculada
                                      </>
                                    ) : (
                                      'Sin cuenta'
                                    )}
                                    {pMatches > 0 && ` · ${pMatches} part.`}
                                  </div>
                                </div>
                              </div>
                              {isShown ? (
                                <button
                                  type="button"
                                  onClick={() => onHideProfile(p.id)}
                                  className="px-2.5 py-1 rounded-lg ws-btn-secondary text-[10px] font-extrabold inline-flex items-center gap-1 shrink-0"
                                >
                                  <EyeOff className="w-3 h-3" />
                                  Ocultar
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => onShowProfile(p.id)}
                                  className="px-2.5 py-1 rounded-lg ws-btn-primary text-[10px] font-extrabold inline-flex items-center gap-1 shrink-0"
                                >
                                  <Eye className="w-3 h-3" />
                                  Mostrar
                                </button>
                              )}
                            </div>
                          );
                        })}
                        {filteredList.length === 0 && (
                          <div className="text-[11px] text-[var(--ws-text-muted)] text-center py-2">
                            Ningún perfil coincide con la búsqueda.
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Zona discreta y plegada para eliminar perfiles SIN cuenta (nunca cuentas personales) */}
        {deletableUnclaimedProfiles.length > 0 && (
          <div className="pt-2 border-t border-[var(--ws-border)]">
            <button
              type="button"
              onClick={() => setOpenUnclaimedDanger((v) => !v)}
              className="w-full py-1.5 px-2 rounded-lg text-[11px] font-semibold text-[var(--ws-text-muted)] hover:text-[var(--ws-text)] flex items-center justify-between gap-2"
            >
              <span className="inline-flex items-center gap-1.5">
                {openUnclaimedDanger ? (
                  <ChevronDown className="w-3.5 h-3.5" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5" />
                )}
                Opciones avanzadas: borrar perfiles sin cuenta ({deletableUnclaimedProfiles.length})
              </span>
            </button>

            {openUnclaimedDanger && (
              <div className="mt-2 p-2.5 rounded-xl bg-[var(--ws-bg)] border border-[var(--ws-border)] space-y-2">
                <p className="text-[10px] text-[var(--ws-text-muted)] leading-snug">
                  Solo se pueden borrar perfiles <strong>sin cuenta vinculada</strong>. Las cuentas personales asignadas a usuarios del grupo están protegidas y nunca pueden ser borradas por otra persona.
                </p>
                <div className="space-y-1.5 max-h-44 overflow-y-auto">
                  {deletableUnclaimedProfiles.map((p) => {
                    const pMatches = matchCountsByProfile.get(p.id) ?? 0;
                    return (
                      <div
                        key={p.id}
                        className="p-2 rounded-lg bg-[var(--ws-surface)] border border-[var(--ws-border)] flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <BirdAvatar avatarId={p.avatarId} alt={p.displayName} size="xs" />
                          <div className="min-w-0">
                            <div className="text-xs font-bold truncate">{p.displayName}</div>
                            <div className="text-[10px] text-[var(--ws-text-muted)]">
                              Sin cuenta{pMatches > 0 ? ` · ${pMatches} part.` : ''}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => openDeleteModal(p)}
                          aria-label={`Eliminar perfil ${p.displayName}`}
                          className="px-2.5 py-1 rounded-lg text-[10px] font-bold text-[var(--ws-danger)] border border-[var(--ws-danger)]/35 hover:bg-[var(--ws-danger)]/10 inline-flex items-center gap-1 shrink-0"
                        >
                          <Trash2 className="w-3 h-3" />
                          Eliminar
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Copias de seguridad e Importación */}
      <section className="ws-card p-4 space-y-2.5">
        <div className="text-xs font-black uppercase tracking-wider text-[var(--ws-primary)]">
          Datos y copias de seguridad
        </div>
        <button
          type="button"
          onClick={onOpenImport}
          className="w-full py-3 px-4 rounded-xl ws-btn-primary text-xs font-extrabold flex items-center justify-center gap-2"
        >
          <Upload className="w-4 h-4" />
          Importar backup de WingScore (.db) o JSON
        </button>
        <button
          type="button"
          onClick={onExportJsonBackup}
          className="w-full py-2.5 px-4 rounded-xl ws-btn-secondary text-xs font-extrabold flex items-center justify-center gap-2"
        >
          <Download className="w-4 h-4 text-[var(--ws-primary)]" />
          Exportar copia de seguridad (.json)
        </button>
      </section>

      {/* Código del grupo y recuperación */}
      <section className="ws-card p-4 space-y-3">
        <div className="text-xs font-black uppercase tracking-wider text-[var(--ws-primary)]">
          Grupo privado y recuperación
        </div>
        <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[var(--ws-bg)] border border-[var(--ws-border)]">
          <div>
            <div className="text-[10px] text-[var(--ws-text-muted)] font-bold">
              Código de invitación activo
            </div>
            <div className="font-mono text-sm font-black tracking-wider">
              {groupConfig.inviteCode}
            </div>
          </div>
          <button
            type="button"
            onClick={async () => {
              await copyTextToClipboard(groupConfig.inviteCode);
              onToast('Código de invitación copiado.');
            }}
            className="px-3 py-1.5 rounded-xl ws-btn-secondary text-xs font-bold inline-flex items-center gap-1"
          >
            <Copy className="w-3.5 h-3.5" /> Copiar
          </button>
        </div>

        <div className="space-y-2">
          <button
            type="button"
            onClick={() => setShowRecovery((v) => !v)}
            className="w-full py-2 px-3 rounded-xl ws-btn-secondary text-xs font-bold flex items-center justify-between"
          >
            <span className="inline-flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 text-[var(--ws-primary)]" />
              Clave de recuperación de mi cuenta
            </span>
            <span className="text-[11px] text-[var(--ws-primary)]">
              {showRecovery ? 'Ocultar' : 'Mostrar'}
            </span>
          </button>
          {showRecovery && (
            <div className="p-3 rounded-xl bg-[var(--ws-bg)] border border-[var(--ws-border)] space-y-2">
              <code className="block break-all font-mono text-[10px] text-[var(--ws-text-muted)]">
                {account.recoveryKey}
              </code>
              <button
                type="button"
                onClick={async () => {
                  await copyTextToClipboard(account.recoveryKey);
                  onToast('Clave de recuperación copiada. Guárdala en un lugar seguro.');
                }}
                className="w-full py-1.5 rounded-lg ws-btn-primary text-[11px] font-extrabold"
              >
                Copiar clave de recuperación
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Tutoriales y Guías */}
      <section className="ws-card p-4 space-y-2">
        <div className="text-xs font-black uppercase tracking-wider text-[var(--ws-primary)] flex items-center gap-1.5">
          <BookOpen className="w-3.5 h-3.5" />
          Tutoriales y guías rápidas
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {SECTION_TUTORIALS.map((tut) => (
            <button
              key={tut.sectionId}
              type="button"
              onClick={() => onOpenTutorial(tut.sectionId)}
              className="p-2.5 rounded-xl ws-card-elevated text-left hover:border-[var(--ws-primary)]"
            >
              <div className="text-xs font-extrabold">{tut.title}</div>
              <div className="text-[10px] text-[var(--ws-text-muted)] line-clamp-1">
                {tut.subtitle}
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Administración y Actualizaciones */}
      <section className="ws-card p-4 space-y-2">
        <button
          type="button"
          onClick={onOpenAdmin}
          className="w-full py-2.5 px-4 rounded-xl ws-btn-secondary text-xs font-extrabold flex items-center justify-center gap-2"
        >
          <Shield className="w-4 h-4 text-[var(--ws-primary)]" />
          Herramientas de Administración (Modo Global / Red de seguridad)
        </button>
        {!isIOSPlatform() ? (
          <button
            type="button"
            onClick={onCheckUpdate}
            className="w-full py-2.5 px-4 rounded-xl ws-btn-primary text-xs font-extrabold flex items-center justify-center gap-2"
          >
            <RefreshCw className="w-4 h-4" />
            Comprobar actualizaciones ahora (v{APP_INFO.versionName})
          </button>
        ) : (
          <div className="p-3 rounded-xl ws-card-elevated space-y-2 text-[11px]">
            <div className="font-extrabold flex items-center gap-1.5 text-[var(--ws-primary)]">
              <Smartphone className="w-3.5 h-3.5" />
              App para iPhone / iOS (v{APP_INFO.versionName})
            </div>
            {isStandalonePwa() ? (
              <p className="text-[11px] text-[var(--ws-text-muted)] leading-snug">
                Instalada en tu pantalla de inicio con soporte offline y sincronización en directo con Android. Se actualiza automáticamente al abrirla con conexión.
              </p>
            ) : (
              <p className="text-[11px] text-[var(--ws-text-muted)] leading-snug">
                Para instalarla como app en tu iPhone: abre en Safari → pulsa{' '}
                <strong className="inline-flex items-center gap-0.5 text-[var(--ws-text)]">
                  <Share className="w-3 h-3 inline" /> Compartir
                </strong>{' '}
                → <strong>Añadir a pantalla de inicio</strong>.
              </p>
            )}
            <button
              type="button"
              onClick={async () => {
                const res = await refreshPwaForUpdate();
                onToast(res.message);
              }}
              className="w-full py-2 px-3 rounded-xl ws-btn-primary text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Comprobar versión iOS ahora
            </button>
          </div>
        )}

        {bgStatus && (
          <div className="p-3 rounded-xl ws-card-elevated space-y-2 text-[11px]">
            <div className="font-extrabold flex items-center gap-1.5 text-[var(--ws-primary)]">
              <Bell className="w-3.5 h-3.5" />
              Avisos automáticos sin abrir la app
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-[10px]">
              <div>
                Notificaciones:{' '}
                <strong className={bgStatus.notificationsGranted ? 'text-emerald-500' : 'text-[var(--ws-danger)]'}>
                  {bgStatus.notificationsGranted ? 'Permitidas' : 'Bloqueadas'}
                </strong>
              </div>
              <div>
                Segundo plano:{' '}
                <strong className={bgStatus.jobScheduled ? 'text-emerald-500' : 'text-[var(--ws-gold)]'}>
                  {bgStatus.jobScheduled ? 'Programado' : 'Pendiente'}
                </strong>
              </div>
              <div>
                Batería sin límite:{' '}
                <strong className={bgStatus.ignoringBatteryOptimizations ? 'text-emerald-500' : 'text-[var(--ws-gold)]'}>
                  {bgStatus.ignoringBatteryOptimizations ? 'Sí' : 'Restringida'}
                </strong>
              </div>
              <div>
                Chequeos: <strong className="font-mono">{bgStatus.checkCount}</strong>
              </div>
            </div>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={async () => {
                  const st = await runBackgroundUpdaterCheckNow();
                  if (st) {
                    setBgStatus(st);
                    onToast(`Chequeo en segundo plano completado (${st.lastCheckResult}).`);
                  }
                }}
                className="flex-1 py-1.5 rounded-lg ws-btn-secondary text-[10px] font-extrabold"
              >
                Probar aviso ahora
              </button>
              <button
                type="button"
                onClick={() => void openAppBatterySettings()}
                className="flex-1 py-1.5 rounded-lg ws-btn-secondary text-[10px] font-extrabold inline-flex items-center justify-center gap-1"
              >
                <BatteryCharging className="w-3.5 h-3.5 text-[var(--ws-primary)]" />
                Batería Android
              </button>
            </div>
          </div>
        )}

        {/* Zona peligrosa plegada al final de Ajustes: solo el titular puede borrar su propia cuenta tras múltiples avisos */}
        {ownProfile && (
          <div className="pt-3 mt-2 border-t border-[var(--ws-border)]">
            <button
              type="button"
              onClick={() => setOpenSelfAccountDanger((v) => !v)}
              className="w-full py-1.5 px-2 rounded-lg text-[10px] font-semibold text-[var(--ws-text-muted)] hover:text-[var(--ws-text)] flex items-center justify-between gap-2"
            >
              <span className="inline-flex items-center gap-1.5">
                {openSelfAccountDanger ? (
                  <ChevronDown className="w-3 h-3" />
                ) : (
                  <ChevronRight className="w-3 h-3" />
                )}
                <Lock className="w-3 h-3" />
                Zona peligrosa · Gestión de baja de mi cuenta
              </span>
            </button>

            {openSelfAccountDanger && (
              <div className="mt-2 p-3 rounded-xl bg-[var(--ws-bg)] border border-[var(--ws-border)] space-y-2.5">
                <p className="text-[10px] text-[var(--ws-text-muted)] leading-relaxed">
                  Las cuentas personales vinculadas están protegidas: <strong>nadie más puede borrar tu cuenta</strong> (y tú tampoco puedes borrar las cuentas personales de otros miembros). Si decides darte de baja definitivamente, se requerirá doble verificación de seguridad.
                </p>
                <button
                  type="button"
                  onClick={() => openDeleteModal(ownProfile)}
                  className="px-3 py-1.5 rounded-lg text-[11px] font-bold text-[var(--ws-danger)] border border-[var(--ws-danger)]/35 hover:bg-[var(--ws-danger)]/10 inline-flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Solicitar eliminación de mi cuenta...
                </button>
              </div>
            )}
          </div>
        )}

        <p className="text-[10px] text-center text-[var(--ws-text-muted)] pt-2 leading-relaxed">
          {ES_STRINGS.legal.disclaimer}
        </p>
      </section>

      {/* Modal de confirmación de seguridad reforzada para borrar un perfil o tu propia cuenta */}
      {confirmDeleteProfile && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={closeDeleteModal}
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
                <div className="text-[10px] font-black uppercase tracking-wider text-[var(--ws-danger)]">
                  {isDeletingSelf
                    ? `Verificación de seguridad · Paso ${deleteStep} de 2`
                    : 'Acción irreversible'}
                </div>
                <h3 className="text-base font-black leading-tight mt-0.5">
                  {isDeletingSelf
                    ? deleteStep === 1
                      ? '¿Seguro que quieres eliminar tu cuenta?'
                      : 'Confirmación final para borrar tu cuenta'
                    : `¿Eliminar el perfil «${confirmDeleteProfile.displayName}»?`}
                </h3>
                <p className="text-xs text-[var(--ws-text-muted)] mt-1 leading-relaxed">
                  <strong>Esta acción no es reversible.</strong> Se eliminará este usuario y se quitará su fila de las{' '}
                  <strong>{matchCountsByProfile.get(confirmDeleteProfile.id) ?? 0}</strong> partida(s) en las que aparece,{' '}
                  <strong>conservando intactos todos los resultados y puntos del resto de jugadores</strong>.
                  {isDeletingSelf &&
                    ' También se desvinculará tu identidad y se cerrará tu sesión en este dispositivo.'}
                </p>
              </div>
            </div>

            <div className="p-2.5 rounded-xl bg-[var(--ws-bg)] border border-[var(--ws-border)] flex items-center gap-2.5">
              <BirdAvatar
                avatarId={confirmDeleteProfile.avatarId}
                alt={confirmDeleteProfile.displayName}
                size="sm"
              />
              <div className="min-w-0">
                <div className="text-xs font-extrabold truncate">
                  {confirmDeleteProfile.displayName}
                </div>
                <div className="text-[10px] text-[var(--ws-text-muted)]">
                  {isDeletingSelf ? 'Tu cuenta personal vinculada' : 'Perfil sin cuenta'}
                </div>
              </div>
            </div>

            {/* Paso 1 para propia cuenta: primer aviso antes de pasar al paso 2 */}
            {isDeletingSelf && deleteStep === 1 ? (
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={closeDeleteModal}
                  className="flex-1 py-2.5 rounded-xl ws-btn-secondary text-xs font-extrabold"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteStep(2)}
                  className="flex-1 py-2.5 rounded-xl bg-[var(--ws-danger)]/85 text-white text-xs font-extrabold"
                >
                  Continuar (1/2)
                </button>
              </div>
            ) : (
              <>
                <label className="flex items-start gap-2 p-2.5 rounded-xl bg-[var(--ws-bg)] border border-[var(--ws-border)] text-[11px] leading-snug cursor-pointer">
                  <input
                    type="checkbox"
                    checked={deleteAckChecked}
                    onChange={(e) => setDeleteAckChecked(e.target.checked)}
                    className="mt-0.5 accent-[var(--ws-danger)]"
                  />
                  <span>
                    {isDeletingSelf
                      ? 'Confirmo que entiendo que eliminar mi cuenta es permanente e irreversible.'
                      : 'Entiendo que borrar este perfil sin cuenta no se puede deshacer y conserva las partidas del resto.'}
                  </span>
                </label>

                {isDeletingSelf && (
                  <div className="space-y-1">
                    <label
                      htmlFor="confirm-delete-word"
                      className="block text-[11px] font-bold text-[var(--ws-text-muted)]"
                    >
                      Escribe <strong className="text-[var(--ws-danger)]">ELIMINAR</strong> para confirmar:
                    </label>
                    <input
                      id="confirm-delete-word"
                      type="text"
                      autoComplete="off"
                      value={deleteTypedConfirm}
                      onChange={(e) => setDeleteTypedConfirm(e.target.value)}
                      placeholder="ELIMINAR"
                      className="w-full px-3 py-2 rounded-xl bg-[var(--ws-bg)] border border-[var(--ws-border)] text-xs font-mono font-black uppercase"
                    />
                  </div>
                )}

                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={closeDeleteModal}
                    className="flex-1 py-2.5 rounded-xl ws-btn-secondary text-xs font-extrabold"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={!deleteAckChecked || (isDeletingSelf && !selfConfirmWordValid)}
                    onClick={() => {
                      const targetId = confirmDeleteProfile.id;
                      closeDeleteModal();
                      onDeleteProfile(targetId);
                    }}
                    className="flex-1 py-2.5 rounded-xl bg-[var(--ws-danger)] text-white text-xs font-extrabold disabled:opacity-35 disabled:cursor-not-allowed"
                  >
                    {isDeletingSelf ? 'Eliminar mi cuenta' : 'Sí, eliminar perfil'}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
