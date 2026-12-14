# PROJECT_RULES.md — Reglas Permanentes de WingScore Online

Documento normativo complementario a `AGENTS.md` que fija las reglas permanentes heredadas de **TradeSync PG** y adaptadas a **WingScore Online**.

## 1. Arquitectura, Idioma y Nomenclatura
- **Código fuente en inglés técnico**; **interfaz y textos visibles en español natural** (centralizados en `src/i18n/es.ts`).
- **Sufijos obligatorios**: `*Panel.tsx`, `*Modal.tsx`, `*Engine.ts`, `*Service.ts`, `*Provider.ts`, `*Exporter.ts`, `*Plugin.java`, `*Service.java`.
- **Dominio desacoplado**: motores puros (`*Engine.ts`) para cálculo exacto de puntuación de Wingspan, importación/exportación JSON, mapeo 1 a 1 de jugadores, detección inteligente de duplicados (hasta 7 jugadores) y estadísticas/clasificaciones por combinación de expansiones.
- **Capa de red abstracta** en `src/services/backend/` preparada para convivir con el **modo base global inicial** (protegido por código de invitación + interruptor maestro admin) y evolucionar limpiamente a un **sistema de amigos** sin rehacer la base de datos.

## 2. Cero Datos Hardcodeados y Fidelidad 100 % a WingScore
- **Prohibido incluir nombres ficticios o partidas de ejemplo** en código, estados iniciales o placeholders funcionales.
- **Fidelidad 100 %**: reglas de puntuación, categorías, expansiones, néctar, bonificaciones, objetivos de ronda, desempates, modo 6–7 jugadores, paleta cromática, avatares de pájaros y esquema JSON exactamente según la auditoría de la APK y JSON originales (`ANALISIS_WINGSCORE.md`).

## 3. Perfiles Unificados, Importación y Red de Seguridad
- Cada jugador existe como una **única entidad** (`unclaimed` o `claimed` exclusivo 1 a 1). Al reclamar un perfil, la cuenta real reemplaza su identidad sin duplicados y hereda retroactivamente todas sus partidas.
- Al importar un JSON, preguntar **obligatoriamente jugador por jugador** contra los perfiles actuales y mostrar comparación explícita ante cualquier partida potencialmente duplicada.
- Incluir **herramienta de administración** (acceso protegido) para desactivar/activar el modo global, gestionar el código de invitación y revertir reclamaciones o fusiones erróneas sin pérdida de partidas.

## 4. Sistema de Tutoriales Versionados y Avisos Delta
- Todo módulo cuenta con tutorial contextual en `src/features/tutorials/tutorialCatalog.ts` gestionado por `tutorialEngine.ts` (incluyendo el mini-tutorial guiado para exportar e importar el JSON en Android).
- Cualquier cambio de UI o función nueva en versiones futuras obliga a actualizar el tutorial correspondiente, subir su `version` y etiquetar el paso con `sinceVersion` para mostrar solo el aviso delta a usuarios existentes.

## 5. Estrategia de Compilación (`sideload`, `playStore` e `iOS`)
- **Prioridad inmediata**: APK Android (`sideload`) con actualizador OTA (`version.json` + limpieza automática de `cache/updates/` y `dist-apk/`).
- **Preparado para el futuro**: *flavor* `playStore` (sin `REQUEST_INSTALL_PACKAGES` ni auto-actualizador sideload, listo para `.aab`) y código web/Capacitor desacoplado para compilar a **iOS** (`@capacitor/ios`) sin reescribir lógica.

## 6. Pipeline Obligatorio de Release y Mantenimiento
1. Verificar optimización de rendimiento, soporte offline-first, pausa en segundo plano (cero *polling* inactivo) y migraciones retrocompatibles (`schemaVersion`).
2. Ejecutar **100 % de tests** (`npm test` + tests unitarios Android). **Prohibido compilar una APK si falla algún test.**
3. Actualizar `README.md` y `dist-apk/version.json` con notas concisas, en viñetas de una sola pasada y **sin repeticiones**.
4. Limpiar APKs antiguas en `dist-apk/` antes de generar la nueva versión verificando `versionCode` y `versionName`.
5. En versiones posteriores a `v1.0.0`, consultar siempre a `Blitzex` antes de compilar qué funciones se activan para todos y cuáles quedan bajo *Feature Flags* en Modo Desarrollador.
