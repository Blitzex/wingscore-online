# AGENTS.md — WingScore Online Engineering Standards

These rules are **binding from v1.0.0 and for every future release or agent session** working on **WingScore Online**. They inherit and adapt the engineering standards established in **TradeSync PG**.

## 1. Official Naming Conventions & Architecture
- **Code language**: All source code, filenames, classes, interfaces, types, variables, and comments in clean, consistent **technical English**.
- **UI language**: All user-facing copy in natural **Spanish** (centralized in `src/i18n/es.ts` for future multi-language readiness).
- **No legacy or ad-hoc prefixes**: Every module must follow clean domain naming without personal presets or temporary prefixes.
- **Standard file suffixes**:
  - React panels: `*Panel.tsx`
  - React modals: `*Modal.tsx`
  - Pure domain/calculation engines: `*Engine.ts`
  - Services & orchestration: `*Service.ts`
  - Network/storage providers: `*Provider.ts`
  - Data/card/backup exporters: `*Exporter.ts`
  - Capacitor Android plugins: `*Plugin.java`
  - Android background/foreground services: `*Service.java`
- **Strict domain separation**: Keep pure scoring, expansion, deduplication, profile-merge, and statistics logic (`*Engine.ts`) completely decoupled from React UI and network providers.
- **Decoupled backend layer**: Abstract sync, global registry, live matches, and admin operations behind typed providers in `src/services/backend/` so the transport/backend can evolve (e.g., global mode → friends mode, or relay/serverless → custom server) without rewriting the domain or database schema.

## 2. Zero Hardcoded Test or Personal Data
- **Never** embed fake player names, sample matches, personal nicknames, or mock datasets anywhere in source code, UI placeholders, or default app states (except developer/admin verification constants where strictly required for Admin/Developer Mode).
- All players and matches must originate exclusively from real accounts, recorded matches, or user-imported JSON files.

## 3. 100% Fidelity to Original WingScore Rules & JSON Schema
- Every Wingspan scoring category, expansion toggle, nectar scoring, bonus cards, round goals, tiebreakers (e.g., food tokens), 6–7 player mode rules, and input validations must match the audited original WingScore APK (`ANALISIS_WINGSCORE.md`) with **zero invented or simplified rules**.
- JSON import and export must preserve 100% schema fidelity without fabricated fields or destructive conversions.
- Any ambiguity discovered in the APK or JSON must be confirmed with the developer (`Blitzex`) before implementing assumptions.

## 4. Backward-Compatible Migrations & Versioning
- Every persisted local state and backup JSON carries an explicit `schemaVersion`.
- All future releases must include automatic, lossless, backward-compatible migration layers (`migratePersistedState`) so existing profiles, claimed identities, match history, and settings survive upgrades untouched.
- Follow semantic versioning (`versionName` `x.y.z` + monotonic `versionCode`).

## 5. Automatic Cleanup of Old Builds & Update Caches
- Every release build must remove previous APKs from `dist-apk/` so only the active `WingScore-Online.apk` and `version.json` remain.
- `ApkUpdaterPlugin.java` (in `sideload` builds) must clear `cache/updates/` on app startup and immediately before starting any new APK download, and reject concurrent downloads.

## 6. Mandatory Performance, Offline-First & Battery Optimization Gate
Before every APK build, verify:
- **Offline-first operation**: Creating and scoring matches works cleanly without internet connectivity and syncs automatically when connectivity returns.
- **Zero background polling loops** when screen is off or app is backgrounded (`visibilitychange` / Capacitor lifecycle).
- `React.memo`, `useMemo`, `useCallback`, `React.lazy` code-splitting, debounced storage/network writes, and `content-visibility: auto` on large match/stats lists.
- Strict HTTPS traffic (`usesCleartextTraffic=false`), no unnecessary Android permissions, and `Release` builds properly hardened (`debuggable=false`, R8/ProGuard).

## 7. Mandatory Full Test Suite Gate
- Run both `npm test` (Vitest) and Android unit tests (`./gradlew testSideloadDebugUnitTest` or `./gradlew testDebugUnitTest`) covering scoring engines, expansion filters, JSON import/export, player 1-to-1 mapping, duplicate match detection, migrations, sync, and UI flows.
- **Never compile or publish an APK if any test fails.**

## 8. Synchronized & Concise Documentation (Every Release & Patch)
- On **every** update (major, minor, or patch `x.y.z`), update `README.md` and `dist-apk/version.json` with the real shipped changes before closing the release.
- **Concise, zero-repetition release notes**: Release notes, `dist-apk/version.json` (`highlights`), and `README.md` entries must be short, clear, single-pass bullet points (`- Categoría: cambio conciso`). Never repeat the same change in an intro summary paragraph and again in bullets or across multiple sections.

## 9. Visual Identity & Modernization
- Preserve the authentic chromatic palette, bird avatar catalog, and Wingspan feel extracted from the original WingScore APK while modernizing layout, spacing, readability, and touch ergonomics for mobile.
- Support comfortable themes with high contrast and no viewport horizontal overflow (`overflow-x: clip`).

## 10. Mandatory Tutorial & Delta Synchronization Rule
- Contextual tutorials are versioned per section in `src/features/tutorials/tutorialCatalog.ts` and resolved via `tutorialEngine.ts`.
- Any UI change, relocated control, or new feature shipped in future releases **must** update the corresponding section tutorial, bump that section's `version`, and register the new/modified step with `sinceVersion` so existing users receive a concise **delta notice** instead of repeating the full tutorial.
- Include the guided JSON export/import mini-tutorial for Android users (since Android sandboxes other apps' private storage).

## 11. Step-by-Step Milestone Execution & Feature Rollout Policy
- Work strictly step by step through verifiable milestones; do not implement unapproved phases.
- **Never compile an APK unless explicitly requested by the developer (`Blitzex`).** Make code changes and run fast verification (`tsc` / `npm test`) without building `.apk` files until asked.
- For every future release after `v1.0.0`, before compiling the APK, explicitly ask the developer (`Blitzex`) which new features should be enabled for all users and which should stay behind Developer/Admin Mode Feature Flags for staging tests.

## 12. Platform Targets & Distribution Channels
- **Android APK (`sideload`)** is the primary compilation target (with in-app OTA updater via `version.json` / GitHub Releases).
- **Play Store (`playStore` flavor)** and **iOS (`@capacitor/ios` / Safari PWA)** readiness: keep platform-specific native code isolated behind clean service wrappers (`Capacitor.getPlatform()`) so Android remains 100% intact and iOS can be compiled cleanly later with zero domain rewrites.
