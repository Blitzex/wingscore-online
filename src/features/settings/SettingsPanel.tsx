import React, { useEffect, useState } from 'react';
import {
  BatteryCharging,
  Bell,
  BookOpen,
  Copy,
  Download,
  KeyRound,
  Moon,
  RefreshCw,
  Shield,
  Sun,
  Upload,
} from 'lucide-react';
import {
  getBackgroundUpdaterStatus,
  isIOSPlatform,
  openAppBatterySettings,
  runBackgroundUpdaterCheckNow,
  type BackgroundUpdaterStatus,
} from '../../services/updaterService';
import { BIRD_AVATARS } from '../../data/birdAvatars';
import { BirdAvatar } from '../../components/BirdAvatar';
import { APP_INFO } from '../../config/appInfo';
import { ES_STRINGS } from '../../i18n/es';
import { SECTION_TUTORIALS, type TutorialSectionId } from '../tutorials/tutorialCatalog';
import { copyTextToClipboard } from '../../services/storageService';
import type {
  AppSettings,
  GroupConfig,
  LocalUserAccount,
  ThemeMode,
} from '../../types/wingscoreTypes';

interface SettingsPanelProps {
  account: LocalUserAccount;
  groupConfig: GroupConfig;
  settings: AppSettings;
  pendingSyncCount: number;
  connectionMessage: string;
  onUpdateAccountIdentity: (displayName: string, avatarId: string) => void;
  onUpdateTheme: (mode: ThemeMode) => void;
  onOpenImport: () => void;
  onExportJsonBackup: () => void;
  onOpenAdmin: () => void;
  onOpenTutorial: (sectionId: TutorialSectionId) => void;
  onCheckUpdate: () => void;
  onToast: (msg: string) => void;
}

export const SettingsPanel: React.FC<SettingsPanelProps> = ({
  account,
  groupConfig,
  settings,
  pendingSyncCount,
  connectionMessage,
  onUpdateAccountIdentity,
  onUpdateTheme,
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
  const [bgStatus, setBgStatus] = useState<BackgroundUpdaterStatus | null>(null);

  useEffect(() => {
    let mounted = true;
    void getBackgroundUpdaterStatus().then((st) => {
      if (mounted) setBgStatus(st);
    });
    return () => {
      mounted = false;
    };
  }, []);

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
        {!isIOSPlatform() && (
          <button
            type="button"
            onClick={onCheckUpdate}
            className="w-full py-2.5 px-4 rounded-xl ws-btn-primary text-xs font-extrabold flex items-center justify-center gap-2"
          >
            <RefreshCw className="w-4 h-4" />
            Comprobar actualizaciones ahora (v{APP_INFO.versionName})
          </button>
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
        <p className="text-[10px] text-center text-[var(--ws-text-muted)] pt-2 leading-relaxed">
          {ES_STRINGS.legal.disclaimer}
        </p>
      </section>
    </div>
  );
};
