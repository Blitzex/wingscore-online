import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { App } from '../src/App';
import {
  createInitialAppState,
  migratePersistedState,
  STORAGE_KEY,
} from '../src/services/storageService';
import {
  markTutorialCompleted,
  resolveTutorialForSection,
} from '../src/features/tutorials/tutorialEngine';
import { TUTORIAL_BY_SECTION } from '../src/features/tutorials/tutorialCatalog';
import { mergeIncomingMatch } from '../src/services/backend/RelayBackendProvider';
import { buildWingScoreOnlineJsonBackup } from '../src/engine/jsonBackupEngine';

describe('WingScore Online — UI & End-to-End Flows', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('starts completely clean with zero hardcoded players or matches', () => {
    const initial = createInitialAppState();
    expect(Object.keys(initial.profiles)).toHaveLength(0);
    expect(Object.keys(initial.matches)).toHaveLength(0);
    expect(initial.localAccount).toBeNull();
    expect(initial.groupConfig.globalModeEnabled).toBe(true);
  });

  it('migrates partial legacy persisted state cleanly without data loss and strips self from hiddenProfileIds', () => {
    const migrated = migratePersistedState({
      localAccount: {
        profileId: 'self-1',
        displayName: 'Cuenta Propia',
        avatarId: 'PLAYER_IMAGE_0',
        ownerPublicKey: 'a'.repeat(64),
        recoveryKey: 'b'.repeat(64),
        isAdmin: false,
        createdAt: 100,
      },
      settings: {
        themeMode: 'light',
        hiddenProfileIds: ['self-1', 'other-1', 'other-1', ''],
      } as never,
    });
    expect(migrated.schemaVersion).toBe(2);
    expect(migrated.settings.themeMode).toBe('light');
    expect(migrated.settings.hiddenProfileIds).toEqual(['other-1']);
    expect(migrated.groupConfig.globalModeEnabled).toBe(true);
  });

  it('triggers delta tutorial notices for existing users when new steps are added', () => {
    const homeDef = TUTORIAL_BY_SECTION.get('home')!;
    const legacyProgress = {
      home: {
        sectionId: 'home',
        completedVersion: '1.0.0',
        seenStepIds: ['home-global-base', 'home-start-match', 'home-live-banner'],
        updatedAt: 100,
      },
    };
    const delta = resolveTutorialForSection('home', legacyProgress);
    expect(delta?.mode).toBe('delta');
    expect(delta?.steps.map((s) => s.id)).toEqual(['home-hide-profiles', 'home-share-app']);

    const completed = markTutorialCompleted(legacyProgress, homeDef);
    expect(resolveTutorialForSection('home', completed)).toBeNull();
  });

  it('serves platform-specific tutorials for iOS vs Android without cross-noise', () => {
    const androidImport = resolveTutorialForSection('import', {}, 'android');
    const iosImport = resolveTutorialForSection('import', {}, 'ios');
    expect(androidImport?.steps.some((s) => s.id === 'import-android-export')).toBe(true);
    expect(androidImport?.steps.some((s) => s.id === 'import-ios-export')).toBe(false);
    expect(iosImport?.steps.some((s) => s.id === 'import-ios-export')).toBe(true);
    expect(iosImport?.steps.some((s) => s.id === 'import-android-export')).toBe(false);

    const androidSettings = resolveTutorialForSection('settings', {}, 'android');
    const iosSettings = resolveTutorialForSection('settings', {}, 'ios');
    expect(androidSettings?.steps.some((s) => s.id === 'settings-ota-updates')).toBe(true);
    expect(androidSettings?.steps.some((s) => s.id === 'settings-ios-pwa')).toBe(false);
    expect(iosSettings?.steps.some((s) => s.id === 'settings-ios-pwa')).toBe(true);
    expect(iosSettings?.steps.some((s) => s.id === 'settings-ota-updates')).toBe(false);
  });

  it('resolves full tutorial on first visit and returns null once completed for same version', () => {
    const first = resolveTutorialForSection('home', {});
    expect(first?.mode).toBe('full');
    expect(first?.steps.length).toBeGreaterThan(0);

    const def = TUTORIAL_BY_SECTION.get('home')!;
    const progress = markTutorialCompleted({}, def);
    const second = resolveTutorialForSection('home', progress);
    expect(second).toBeNull();
  });

  it('completes signup, creates a 2-player match with Americas negative hummingbirds, saves, and shows stats + light Wingspan theme', async () => {
    render(<App />);

    // Step 1: Invite code must start empty and block continuation until manually entered
    expect(await screen.findByText(/Código de invitación del grupo/i)).toBeInTheDocument();
    const inviteInput = screen.getByLabelText(/Código o PIN privado del grupo/i) as HTMLInputElement;
    expect(inviteInput.value).toBe('');
    const continueBtn = screen.getByRole('button', { name: /Continuar al grupo/i });
    expect(continueBtn).toBeDisabled();
    fireEvent.change(inviteInput, { target: { value: 'TEST-9999' } });
    expect(continueBtn).not.toBeDisabled();
    fireEvent.click(continueBtn);

    // Step 2: Account name
    const nameInput = await screen.findByLabelText(/Tu nombre de cuenta/i);
    fireEvent.change(nameInput, { target: { value: 'Cuenta Prueba' } });
    fireEvent.click(screen.getByRole('button', { name: /Siguiente/i }));

    // Step 3: Create profile
    fireEvent.click(await screen.findByRole('button', { name: /Crear cuenta y entrar/i }));

    // Dismiss home tutorial
    const skipBtn = await screen.findByRole('button', { name: /Omitir/i });
    fireEvent.click(skipBtn);

    // Add a second unclaimed player manually
    fireEvent.click(screen.getByRole('button', { name: /Añadir jugador/i }));
    const newPlayerInput = screen.getByPlaceholderText(/Nombre del jugador/i);
    fireEvent.change(newPlayerInput, { target: { value: 'Invitado Dos' } });
    fireEvent.click(screen.getByRole('button', { name: /Crear jugador/i }));

    // Select second player (first is auto-selected)
    fireEvent.click(screen.getByRole('button', { name: /Invitado Dos/i }));

    // Open New Match setup
    fireEvent.click(screen.getByRole('button', { name: /Nueva partida/i }));

    // Enable Americas expansion & select Duet Mode
    fireEvent.click(screen.getByLabelText(/Expansión de América/i));
    fireEvent.click(screen.getByText(/Modo Dúo \(Expansión de Asia\)/i));

    // Start match
    fireEvent.click(screen.getByRole('button', { name: /Empezar partida/i }));

    // Dismiss scoresheet tutorial if shown
    const scoreSkip = await screen.findByRole('button', { name: /Omitir/i });
    fireEvent.click(scoreSkip);

    // Enter points including negative hummingbirds for Cuenta Prueba
    const feathers1 = await screen.findByLabelText(/Puntos de aves Cuenta Prueba/i);
    fireEvent.change(feathers1, { target: { value: '45' } });
    const hb1 = screen.getByLabelText(/Puntos de los colibríes Cuenta Prueba/i);
    fireEvent.change(hb1, { target: { value: '-2' } });
    const duet1 = screen.getByLabelText(/Fichas de Dúo Cuenta Prueba/i);
    fireEvent.change(duet1, { target: { value: '7' } });

    const feathers2 = screen.getByLabelText(/Puntos de aves Invitado Dos/i);
    fireEvent.change(feathers2, { target: { value: '38' } });

    // Save match (Cuenta Prueba total = 45 - 2 + 7 = 50; Invitado Dos = 38)
    fireEvent.click(screen.getByRole('button', { name: /Calcular y guardar partida/i }));

    // Dismiss history tutorial
    const histSkip = await screen.findByRole('button', { name: /Omitir/i });
    fireEvent.click(histSkip);

    expect(await screen.findByText(/50 pts/i)).toBeInTheDocument();

    // Navigate to Stats & verify exact expansion combination chip appears
    fireEvent.click(screen.getByRole('button', { name: /Clasificación/i }));
    const statsSkip = await screen.findByRole('button', { name: /Omitir/i });
    fireEvent.click(statsSkip);

    expect(await screen.findByRole('button', { name: /Oceanía \+ América \+ Asia \(Dúo\) \(1\)/i })).toBeInTheDocument();

    // Switch to Settings and toggle Claro Wingspan theme
    fireEvent.click(screen.getByRole('button', { name: /Ajustes/i }));
    const settingsSkip = await screen.findByRole('button', { name: /Omitir/i });
    fireEvent.click(settingsSkip);

    const lightThemeBtn = await screen.findByRole('button', { name: /Claro Wingspan/i });
    fireEvent.click(lightThemeBtn);
    await waitFor(() => {
      expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    });

    // Verify local persistence happened
    await waitFor(() => {
      expect(window.localStorage.getItem(STORAGE_KEY)).toBeTruthy();
    });

    // Hide "Invitado Dos" from Inicio and restore it from Settings -> Perfiles ocultos
    fireEvent.click(screen.getByRole('button', { name: /^Inicio$/i }));
    fireEvent.click(await screen.findByRole('button', { name: /^Ocultar$/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Invitado Dos/i }));

    // Invitado Dos should disappear from Inicio grid and hidden counter shortcut should appear
    await waitFor(() => {
      expect(screen.getByText(/1 perfil oculto/i)).toBeInTheDocument();
    });

    // Open Settings via the hidden shortcut button and unhide Invitado Dos
    fireEvent.click(screen.getByRole('button', { name: /1 perfil oculto/i }));
    expect(await screen.findByText(/Perfiles ocultos \(1\)/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Mostrar$/i }));

    await waitFor(() => {
      expect(screen.getByText(/Perfiles ocultos \(0\)/i)).toBeInTheDocument();
    });

    // Return to Inicio and confirm Invitado Dos is visible again
    fireEvent.click(screen.getByRole('button', { name: /^Inicio$/i }));
    expect(await screen.findByRole('button', { name: /Invitado Dos/i })).toBeInTheDocument();

    // Start a live test match, exit back to Inicio, and delete the active live match via confirmation modal
    fireEvent.click(screen.getByRole('button', { name: /Nueva partida/i }));
    fireEvent.click(screen.getByRole('button', { name: /Empezar partida/i }));
    fireEvent.click(await screen.findByRole('button', { name: /^Salir$/i }));

    // Active live banner should appear with delete button
    fireEvent.click(screen.getByRole('button', { name: /Borrar partida en curso/i }));
    expect(await screen.findByText(/¿Eliminar partida en curso\?/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Sí, eliminar/i }));
    await waitFor(() => {
      expect(screen.queryByText(/Tienes una partida en directo/i)).not.toBeInTheDocument();
    });

    // Immediately start a SECOND new match after deleting the live one (must work cleanly)
    fireEvent.click(screen.getByRole('button', { name: /Nueva partida/i }));
    expect(await screen.findByText(/Jugador inicial y expansiones/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Empezar partida/i }));
    expect(await screen.findByRole('button', { name: /Calcular y guardar partida/i })).toBeInTheDocument();
    // Delete this second live match from inside ScoreSheetPanel
    fireEvent.click(screen.getByRole('button', { name: /Borrar partida en curso/i }));
    expect(await screen.findByText(/¿Eliminar esta partida en curso\?/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Sí, eliminar/i }));
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /Calcular y guardar partida/i })).not.toBeInTheDocument();
    });

    // Delete the saved match from Historial with mandatory safety confirmation
    fireEvent.click(screen.getByRole('button', { name: /^Historial$/i }));
    fireEvent.click(await screen.findByText(/50 pts/i));
    fireEvent.click(await screen.findByRole('button', { name: /Borrar partida/i }));
    expect(await screen.findByText(/¿Eliminar esta partida guardada\?/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Sí, eliminar partida/i }));
    expect(await screen.findByText(/Aún no hay partidas en el historial/i)).toBeInTheDocument();
  });

  it('prevents older relay/seed snapshots from resurrecting a deleted match tombstone and excludes it from JSON export', () => {
    const original = {
      id: 'seed-m-99',
      numberOfPlayers: 2,
      startedAt: '2026-10-01T12:00:00',
      durationMinutes: 45,
      expansions: {
        oceania: true,
        americas: false,
        duetMode: false,
        flockMode: false,
        endOfRoundType: 'MAJORITY_OF_TARGETED_ITEM' as const,
      },
      participants: [],
      hostProfileId: 'p1',
      tieBreakerUsed: false,
      source: 'live' as const,
      revision: 1,
      createdAt: 1,
      updatedAt: 1,
    };
    const tombstone = {
      ...original,
      deleted: true,
      deletedAt: 5000,
      revision: 2,
      updatedAt: 5000,
    };

    const merged = mergeIncomingMatch(tombstone, original);
    expect(merged.deleted).toBe(true);
    expect(merged.revision).toBe(2);

    const backup = buildWingScoreOnlineJsonBackup([], [tombstone]);
    expect(backup.matches).toHaveLength(0);
  });

  it('auto-selects current user on app reopen and guides user if 0 players are selected before Nueva partida', async () => {
    const persisted = createInitialAppState();
    persisted.localAccount = {
      profileId: 'p-self',
      displayName: 'Jugador Activo',
      avatarId: 'PLAYER_IMAGE_0',
      ownerPublicKey: 'a'.repeat(64),
      recoveryKey: 'b'.repeat(64),
      isAdmin: true,
      createdAt: 100,
    };
    persisted.groupConfig.inviteCode = 'TEST-9999';
    persisted.profiles['p-self'] = {
      id: 'p-self',
      displayName: 'Jugador Activo',
      normalizedName: 'jugador activo',
      avatarId: 'PLAYER_IMAGE_0',
      status: 'claimed',
      ownerPublicKey: 'a'.repeat(64),
      createdAt: 100,
      updatedAt: 100,
    };
    persisted.tutorialProgress = {
      home: {
        completedVersion: TUTORIAL_BY_SECTION.get('home')!.version,
        seenStepIds: TUTORIAL_BY_SECTION.get('home')!.steps.map((s) => s.id),
        updatedAt: 100,
      },
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(persisted));

    render(<App />);

    // Self profile must be auto-selected immediately on reopen
    expect(await screen.findByText(/1 seleccionados/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Nueva partida/i }));
    expect(await screen.findByText(/Jugador inicial y expansiones/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Cancelar/i }));

    // If user unselects themselves (0 selected), tapping Nueva partida shows helpful toast instead of silent dead button
    fireEvent.click(screen.getByRole('button', { name: /Jugador Activo/i }));
    expect(await screen.findByText(/0 seleccionados/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Nueva partida/i }));
    expect(await screen.findByText(/Toca primero al menos 1 jugador/i)).toBeInTheDocument();

    // Header top-right button opens Share App modal with Android / iPhone / Ambos selector
    fireEvent.click(screen.getByRole('button', { name: /Compartir app/i }));
    expect(await screen.findByText(/Compartir WingScore Online/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^iPhone$/i }));
    expect(screen.getByRole('button', { name: /Compartir \(iPhone\)/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Android$/i }));
    expect(screen.getByRole('button', { name: /Compartir \(Android\)/i })).toBeInTheDocument();
  });
});
