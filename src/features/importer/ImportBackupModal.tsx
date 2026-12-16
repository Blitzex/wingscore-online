import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Database,
  FileJson,
  GitCompare,
  Upload,
  UserCheck,
  UserMinus,
  UserPlus,
  X,
} from 'lucide-react';
import { BirdAvatar } from '../../components/BirdAvatar';
import { parseWingScoreSqliteBackup } from '../../engine/wingscoreDbImporterEngine';
import { parseWingScoreOnlineJsonBackup } from '../../engine/jsonBackupEngine';
import {
  normalizePlayerName,
  resolveImportedBundleWithMapping,
  type ImportPlayerMappingChoice,
} from '../../engine/profileMergeEngine';
import {
  analyzeImportedMatchDuplicates,
  type DuplicateMatchAnalysisItem,
} from '../../engine/duplicateMatchEngine';
import { formatExpansionCombinationLabel, getExpansionCombinationKey } from '../../engine/scoringEngine';
import type {
  ImportedDatasetBundle,
  MatchRecord,
  PlayerProfile,
} from '../../types/wingscoreTypes';

interface ImportBackupModalProps {
  open: boolean;
  existingProfiles: Record<string, PlayerProfile>;
  existingMatches: Record<string, MatchRecord>;
  hostProfileId: string;
  onShowImportTutorial: () => void;
  onCommitImport: (params: {
    newProfiles: PlayerProfile[];
    mappedProfileIds: string[];
    matchesToSave: MatchRecord[];
    skippedDuplicatesCount: number;
    omittedPlayersCount: number;
  }) => void;
  onClose: () => void;
}

export const ImportBackupModal: React.FC<ImportBackupModalProps> = ({
  open,
  existingProfiles,
  existingMatches,
  hostProfileId,
  onShowImportTutorial,
  onCommitImport,
  onClose,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [step, setStep] = useState<'select' | 'mapping' | 'duplicates'>('select');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [bundle, setBundle] = useState<ImportedDatasetBundle | null>(null);
  const [mappingIndex, setMappingIndex] = useState(0);
  const [mappingChoices, setMappingChoices] = useState<Record<string, ImportPlayerMappingChoice>>({});
  const [newProfilesPreview, setNewProfilesPreview] = useState<PlayerProfile[]>([]);
  const [mappedProfileIdsPreview, setMappedProfileIdsPreview] = useState<string[]>([]);
  const [omittedCountPreview, setOmittedCountPreview] = useState(0);
  const [duplicateItems, setDuplicateItems] = useState<DuplicateMatchAnalysisItem[]>([]);
  /** Decision per exact_duplicate match id: 'skip' (same match) | 'keep_separate' */
  const [duplicateDecisions, setDuplicateDecisions] = useState<Record<string, 'skip' | 'keep_separate'>>({});

  // Pin logged-in user's own profile at the very top so they never accidentally create a duplicate of themselves
  const globalProfilesList = useMemo(
    () =>
      Object.values(existingProfiles)
        .filter((p) => !p.deleted)
        .sort((a, b) => {
          if (a.id === hostProfileId) return -1;
          if (b.id === hostProfileId) return 1;
          return a.displayName.localeCompare(b.displayName, 'es');
        }),
    [existingProfiles, hostProfileId]
  );

  if (!open) return null;

  const resetAndClose = () => {
    setStep('select');
    setBundle(null);
    setMappingIndex(0);
    setMappingChoices({});
    setNewProfilesPreview([]);
    setMappedProfileIdsPreview([]);
    setOmittedCountPreview(0);
    setDuplicateItems([]);
    setDuplicateDecisions({});
    setError('');
    onClose();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLoading(true);
    setError('');

    try {
      const lower = file.name.toLowerCase();
      let parsedResult:
        | { ok: true; bundle: ImportedDatasetBundle }
        | { ok: false; error: string };

      if (lower.endsWith('.json')) {
        const text = await file.text();
        parsedResult = parseWingScoreOnlineJsonBackup(text, file.name);
      } else {
        const buffer = await file.arrayBuffer();
        const bytes = new Uint8Array(buffer);
        // Auto-detect JSON even if renamed
        const head = new TextDecoder().decode(bytes.slice(0, 15)).trim();
        if (head.startsWith('{')) {
          parsedResult = parseWingScoreOnlineJsonBackup(new TextDecoder().decode(bytes), file.name);
        } else {
          parsedResult = await parseWingScoreSqliteBackup(bytes, file.name);
        }
      }

      if (!parsedResult.ok) {
        setError(parsedResult.error);
        return;
      }

      if (parsedResult.bundle.players.length === 0) {
        setError('El archivo no contiene jugadores para importar.');
        return;
      }

      setBundle(parsedResult.bundle);
      setMappingChoices({});
      setMappingIndex(0);
      setStep('mapping');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al leer el archivo.');
    } finally {
      setLoading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const currentRawPlayer = bundle?.players[mappingIndex];

  const handleSelectMappingForCurrent = (choice: ImportPlayerMappingChoice) => {
    if (!bundle || !currentRawPlayer) return;
    const nextChoices = { ...mappingChoices, [currentRawPlayer.sourceId]: choice };
    setMappingChoices(nextChoices);

    if (mappingIndex + 1 < bundle.players.length) {
      setMappingIndex(mappingIndex + 1);
    } else {
      // All players explicitly mapped -> run duplicate detection
      const resolved = resolveImportedBundleWithMapping(
        bundle,
        existingProfiles,
        nextChoices,
        hostProfileId
      );
      if (!resolved.ok) {
        setError(resolved.error);
        return;
      }

      const combinedProfileNames: Record<string, string> = {};
      for (const p of Object.values(existingProfiles)) combinedProfileNames[p.id] = p.displayName;
      for (const p of resolved.result.newProfiles) combinedProfileNames[p.id] = p.displayName;

      const analysis = analyzeImportedMatchDuplicates(
        resolved.result.resolvedMatches,
        Object.values(existingMatches),
        (id) => combinedProfileNames[id] ?? id
      );

      const defaultDecisions: Record<string, 'skip' | 'keep_separate'> = {};
      for (const item of analysis) {
        if (item.kind === 'exact_duplicate') {
          defaultDecisions[item.importedMatch.id] = 'skip';
        }
      }

      setNewProfilesPreview(resolved.result.newProfiles);
      setMappedProfileIdsPreview(resolved.result.mappedGlobalProfileIds);
      setOmittedCountPreview(resolved.result.omittedCount);
      setDuplicateItems(analysis);
      setDuplicateDecisions(defaultDecisions);
      setStep('duplicates');
    }
  };

  const exactDuplicates = duplicateItems.filter((d) => d.kind === 'exact_duplicate');
  const similarDiffs = duplicateItems.filter((d) => d.kind === 'similar_with_differences');
  const uniqueMatches = duplicateItems.filter((d) => d.kind === 'unique');

  const handleFinishImport = () => {
    const matchesToSave: MatchRecord[] = [];
    let skippedDuplicatesCount = 0;

    for (const item of duplicateItems) {
      if (item.kind === 'exact_duplicate') {
        if (duplicateDecisions[item.importedMatch.id] === 'keep_separate') {
          matchesToSave.push(item.importedMatch);
        } else {
          skippedDuplicatesCount++;
        }
      } else {
        matchesToSave.push(item.importedMatch);
      }
    }

    onCommitImport({
      newProfiles: newProfilesPreview,
      mappedProfileIds: mappedProfileIdsPreview,
      matchesToSave,
      skippedDuplicatesCount,
      omittedPlayersCount: omittedCountPreview,
    });
    resetAndClose();
  };

  const resolveDisplayName = (pid: string): string => {
    if (existingProfiles[pid]) return existingProfiles[pid].displayName;
    const created = newProfilesPreview.find((p) => p.id === pid);
    return created?.displayName ?? pid;
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-3"
      role="dialog"
      aria-modal="true"
      aria-label="Importar partidas"
    >
      <div className="w-full max-w-lg ws-card overflow-hidden flex flex-col max-h-[92vh]">
        <div className="ws-header px-5 py-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Upload className="w-5 h-5" />
            <div>
              <h2 className="text-base font-black">Importar Backup de WingScore</h2>
              <p className="text-[11px] opacity-85">
                {step === 'select' && 'Compatible con .db (WingScore) y .json (WingScore Online)'}
                {step === 'mapping' &&
                  bundle &&
                  `Mapeo obligatorio: jugador ${mappingIndex + 1} de ${bundle.players.length}`}
                {step === 'duplicates' && 'Revisión inteligente de partidas antes de guardar'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            aria-label="Cerrar importación"
            className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-[var(--ws-danger)]/15 border border-[var(--ws-danger)]/40 text-xs font-bold text-[var(--ws-danger)] flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {step === 'select' && (
            <>
              <div className="ws-card-elevated p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold">¿Cómo sacar el archivo de WingScore en Android?</span>
                  <button
                    type="button"
                    onClick={onShowImportTutorial}
                    className="text-[11px] font-extrabold text-[var(--ws-primary)] inline-flex items-center gap-1"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    Ver mini-tutorial
                  </button>
                </div>
                <ol className="text-xs text-[var(--ws-text-muted)] space-y-1 list-decimal list-inside leading-relaxed">
                  <li>
                    Abre tu app <strong>WingScore</strong> original → menú (⋮) → <strong>Backup</strong>.
                  </li>
                  <li>
                    Pulsa <strong>Create Backup</strong> y guarda el archivo{' '}
                    <code className="text-[11px]">backup_wingscore_...db</code> en <strong>Descargas</strong> o{' '}
                    <strong>Documentos</strong>.
                  </li>
                  <li>Selecciónalo abajo con el selector de archivos.</li>
                </ol>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept=".db,.sqlite,.sqlite3,.json,application/octet-stream,application/json"
                onChange={handleFileChange}
                className="hidden"
              />

              <button
                type="button"
                disabled={loading}
                onClick={() => fileInputRef.current?.click()}
                className="w-full py-4 px-4 rounded-2xl ws-btn-primary font-extrabold text-sm flex items-center justify-center gap-2.5 shadow-md disabled:opacity-60"
              >
                <Database className="w-5 h-5" />
                {loading ? 'Analizando archivo...' : 'Seleccionar archivo .db o .json'}
              </button>

              <div className="flex items-center justify-center gap-4 text-[11px] text-[var(--ws-text-muted)]">
                <span className="inline-flex items-center gap-1">
                  <Database className="w-3.5 h-3.5" /> WingScore SQLite (.db)
                </span>
                <span className="inline-flex items-center gap-1">
                  <FileJson className="w-3.5 h-3.5" /> Respaldo JSON (.json)
                </span>
              </div>
            </>
          )}

          {step === 'mapping' && bundle && currentRawPlayer && (
            <>
              {bundle.warnings.length > 0 && mappingIndex === 0 && (
                <div className="p-3 rounded-xl bg-[var(--ws-primary-soft)] border border-[var(--ws-primary-border)] text-[11px] space-y-1">
                  {bundle.warnings.map((w, idx) => (
                    <div key={idx}>{w}</div>
                  ))}
                </div>
              )}

              <div className="ws-card-elevated p-4 flex items-center gap-3">
                <BirdAvatar avatarId={currentRawPlayer.avatarId} alt={currentRawPlayer.name} size="lg" />
                <div className="min-w-0 flex-1">
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--ws-primary)]">
                    Jugador del archivo ({mappingIndex + 1}/{bundle.players.length})
                  </div>
                  <div className="text-lg font-black truncate">{currentRawPlayer.name}</div>
                  <div className="text-xs text-[var(--ws-text-muted)]">
                    {currentRawPlayer.matchCount}{' '}
                    {currentRawPlayer.matchCount === 1 ? 'partida en el archivo' : 'partidas en el archivo'}
                  </div>
                </div>
              </div>

              <div className="text-xs font-extrabold">
                ¿Con qué perfil global corresponde «{currentRawPlayer.name}»?
              </div>

              {globalProfilesList.length > 0 && (
                <div className="space-y-2 max-h-56 overflow-y-auto">
                  {globalProfilesList.map((gp) => {
                    const isSelf = gp.id === hostProfileId;
                    const normRaw = normalizePlayerName(currentRawPlayer.name);
                    const exactNameHint =
                      normalizePlayerName(gp.displayName) === normRaw ||
                      (isSelf &&
                        Boolean(gp.preClaimDisplayName) &&
                        normalizePlayerName(gp.preClaimDisplayName!) === normRaw);
                    return (
                      <button
                        key={gp.id}
                        type="button"
                        onClick={() =>
                          handleSelectMappingForCurrent({ action: 'merge', targetProfileId: gp.id })
                        }
                        className={`w-full p-2.5 rounded-xl border flex items-center gap-3 text-left transition ${
                          exactNameHint || isSelf
                            ? 'bg-[var(--ws-primary-soft)] border-[var(--ws-primary)]'
                            : 'bg-[var(--ws-bg)] border-[var(--ws-border)] hover:border-[var(--ws-primary)]'
                        }`}
                      >
                        <BirdAvatar avatarId={gp.avatarId} alt={gp.displayName} size="sm" />
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-extrabold truncate flex items-center gap-1.5 flex-wrap">
                            {gp.displayName}
                            {isSelf && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-600 text-white">
                                Tu cuenta
                              </span>
                            )}
                            {exactNameHint && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[var(--ws-primary)] text-[var(--ws-on-primary)]">
                                Coincide
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[var(--ws-text-muted)]">
                            {isSelf
                              ? 'Tu propia cuenta · selecciona esto si este jugador eres tú'
                              : gp.status === 'claimed'
                                ? 'Cuenta vinculada · sus partidas se sincronizarán automáticamente'
                                : 'Perfil sin cuenta · fusionar historial'}
                          </div>
                        </div>
                        <UserCheck className="w-4 h-4 text-[var(--ws-primary)] shrink-0" />
                      </button>
                    );
                  })}
                </div>
              )}

              <button
                type="button"
                onClick={() =>
                  handleSelectMappingForCurrent({
                    action: 'create_new',
                    customName: currentRawPlayer.name,
                    avatarId: currentRawPlayer.avatarId,
                  })
                }
                className="w-full p-3 rounded-xl ws-btn-primary text-xs font-extrabold flex items-center justify-center gap-2"
              >
                <UserPlus className="w-4 h-4" />
                No existe aún · Crear perfil «{currentRawPlayer.name}» (Sin cuenta)
              </button>

              <button
                type="button"
                onClick={() => handleSelectMappingForCurrent({ action: 'omit' })}
                className="w-full p-2.5 rounded-xl ws-btn-secondary text-xs font-bold text-[var(--ws-text-muted)] flex items-center justify-center gap-1.5"
              >
                <UserMinus className="w-3.5 h-3.5 text-[var(--ws-danger)]" />
                Omitir a «{currentRawPlayer.name}» (no crear perfil, conservar partidas del resto)
              </button>

              {mappingIndex > 0 && (
                <button
                  type="button"
                  onClick={() => setMappingIndex((i) => Math.max(0, i - 1))}
                  className="w-full py-2 rounded-xl ws-btn-secondary text-xs font-bold"
                >
                  Volver al jugador anterior
                </button>
              )}
            </>
          )}

          {step === 'duplicates' && (
            <>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="ws-card-elevated p-3">
                  <div className="text-lg font-black text-[var(--ws-forest)]">{uniqueMatches.length}</div>
                  <div className="text-[10px] font-bold text-[var(--ws-text-muted)]">Nuevas</div>
                </div>
                <div className="ws-card-elevated p-3">
                  <div className="text-lg font-black text-[var(--ws-primary)]">{exactDuplicates.length}</div>
                  <div className="text-[10px] font-bold text-[var(--ws-text-muted)]">Coincidentes</div>
                </div>
                <div className="ws-card-elevated p-3">
                  <div className="text-lg font-black text-[var(--ws-gold)]">{similarDiffs.length}</div>
                  <div className="text-[10px] font-bold text-[var(--ws-text-muted)]">Con diferencias</div>
                </div>
              </div>

              {exactDuplicates.length > 0 && (
                <div className="space-y-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold">
                    <GitCompare className="w-4 h-4 text-[var(--ws-primary)]" />
                    Partidas exactamente coincidentes (decide una por una)
                  </div>
                  {exactDuplicates.map((item) => {
                    const m = item.importedMatch;
                    const decision = duplicateDecisions[m.id] ?? 'skip';
                    const combo = formatExpansionCombinationLabel(getExpansionCombinationKey(m.expansions));
                    return (
                      <div key={m.id} className="ws-card-elevated p-3.5 space-y-2">
                        <div className="flex items-center justify-between text-xs font-bold">
                          <span>{m.startedAt.slice(0, 16).replace('T', ' · ')}</span>
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--ws-primary-soft)] text-[var(--ws-primary)]">
                            {combo}
                          </span>
                        </div>
                        <div className="text-[11px] text-[var(--ws-text-muted)] space-y-0.5">
                          {m.participants.map((p) => (
                            <div key={p.playerId} className="flex justify-between">
                              <span>
                                {p.placement > 0 ? `${p.placement}.º ` : ''}
                                {resolveDisplayName(p.playerId)}
                              </span>
                              <span className="font-mono font-bold text-[var(--ws-text)]">
                                {p.total} pts (Aves {p.feathers}, Bonif {p.bonusCards}, Rond {p.roundGoals}, Huev {p.eggs})
                              </span>
                            </div>
                          ))}
                        </div>
                        <div className="flex gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() =>
                              setDuplicateDecisions((d) => ({ ...d, [m.id]: 'skip' }))
                            }
                            className={`flex-1 py-1.5 rounded-lg text-[11px] font-extrabold border ${
                              decision === 'skip' ? 'ws-btn-primary' : 'ws-btn-secondary'
                            }`}
                          >
                            Es la misma (omitir)
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDuplicateDecisions((d) => ({ ...d, [m.id]: 'keep_separate' }))
                            }
                            className={`flex-1 py-1.5 rounded-lg text-[11px] font-extrabold border ${
                              decision === 'keep_separate' ? 'ws-btn-primary' : 'ws-btn-secondary'
                            }`}
                          >
                            Guardar aparte
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {similarDiffs.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-extrabold text-[var(--ws-gold)]">
                    Partidas con fecha/jugadores similares pero diferencias (se guardarán aparte):
                  </div>
                  {similarDiffs.map((item) => (
                    <div key={item.importedMatch.id} className="ws-card-elevated p-3 space-y-1 text-[11px]">
                      <div className="font-bold">
                        {item.importedMatch.startedAt.slice(0, 16).replace('T', ' · ')}
                      </div>
                      {item.differences.slice(0, 6).map((diff, idx) => (
                        <div key={idx} className="text-[var(--ws-text-muted)]">
                          • <strong>{diff.field}:</strong> existente {diff.existingValue} vs importado {diff.importedValue}
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              )}

              <button
                type="button"
                onClick={handleFinishImport}
                className="w-full py-3 rounded-xl ws-btn-primary text-sm font-extrabold flex items-center justify-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4" />
                Confirmar e importar ({uniqueMatches.length + similarDiffs.length + exactDuplicates.filter((e) => duplicateDecisions[e.importedMatch.id] === 'keep_separate').length} partidas)
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
