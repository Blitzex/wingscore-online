# WingScore Online

Aplicación móvil Android (Capacitor + React + TypeScript + Java) y PWA instalable para **iPhone / iOS** (`https://blitzex.github.io/wingscore-online/`) 100 % en español para llevar puntuaciones, partidas en directo, importación de backups y clasificaciones avanzadas de **Wingspan**.

## Novedades

### v1.0.12 (24 nuevos iconos reales de aves y cambio rápido de avatar)
- **24 nuevas fotografías reales de aves (57 en total):** incorporadas 24 especies distintas verificadas (búho real, abubilla, abejaruco europeo, pavo real, cucaburra, cacatúa galah, carraca lila, picozapato, halcón peregrino, cisne negro, grulla de Manchuria, ibis escarlata, espátula rosada, águila pescadora, ratona australiana azul, herrerillo común, ampelis europeo, garza azulada, piquero patiazul, casuario, cálao bicorne, cuervo grande, colorín sietecolores y faisán dorado), todas reales y sin IA.
- **Cambio rápido de avatar en 1 toque:** toca tu propio avatar en la esquina superior izquierda desde cualquier pantalla para abrir el selector rápido con pestañas **«Nuevas (24)»** y **«Todas (57)»** y sincronizar el cambio al instante con el grupo.
- **Aviso tutorial *delta*:** notificación contextual al entrar al menú principal informando de los nuevos iconos disponibles y de cómo cambiar el tuyo.

### v1.0.11 (Historial por cuenta + últimas partidas de amigos y descarga in-app como TradeSync PG)
- **Historial dividido en 2 apartados:** «Mi historial» muestra únicamente tus partidas y las de tus perfiles propios, y la pestaña «Amigos» reúne aparte las últimas partidas jugadas por tus amigos del grupo (ordenadas por fecha más reciente y con filtro rápido por amigo).
- **Actualizaciones directas dentro de la app (Android):** restaurada la descarga e instalación in-app con barra de progreso idéntica a **TradeSync PG** (`FileProvider` acotado a `cache/updates/` y `REQUEST_INSTALL_PACKAGES` limitado al *flavor* `sideload`, fuera de `playStore`).

### v1.0.10 (Desplegables por usuario, propiedad de perfiles y protección total de cuentas)
- **Separación estricta por propietario (`schemaVersion: 4`):** cada perfil registra quién lo creó o importó (`createdByProfileId`), evitando que perfiles de backups de otros miembros se cuelen en tu Inicio aunque hayas coincidido en una partida importada por ellos.
- **Ajustes organizados por desplegables:** «Mis perfiles ocultos» queda estrictamente separado de los perfiles de otras personas, agrupados en desplegables independientes por dueño («Perfiles de ...»), todos plegados por defecto.
- **Protección total de cuentas vinculadas y borrado reforzado:** nadie (ni siquiera un administrador) puede borrar la cuenta personal vinculada de otra persona; los botones de borrado de perfiles sin cuenta pasan a un desplegable avanzado aparte con confirmación obligatoria, y dar de baja tu propia cuenta queda en la Zona peligrosa al final de Ajustes con verificación en 2 pasos + casilla + palabra `ELIMINAR`.

### v1.0.9 (Separación automática de perfiles, borrado seguro de usuarios y duplicados por puntuación exacta)
- **Separación por usuario (`schemaVersion: 3`):** Inicio y Clasificaciones muestran solo tus propios perfiles visibles (los que importas, añades o juegas con ellos); los perfiles subidos por otras personas del grupo quedan aparte en **Ajustes → Otros perfiles del grupo** (sin ensuciar Inicio).
- **Borrado seguro de usuarios:** permite borrar perfiles sin cuenta o tu propia cuenta desde Ajustes con aviso de seguridad irreversible y *tombstone* sincronizado, conservando intactos los resultados y puntos del resto de jugadores.
- **Importación y duplicados exactos:** fija tu propia cuenta en primer lugar al mapear (detectando también coincidencia previa al reclamar), añade la opción *Omitir jugador* conservando el resto y detecta duplicados comparando el 100 % de las puntuaciones por categoría aunque difiera la hora, duración o fecha de registro.

### v1.0.8 (Botón compartir app, auto-selección de perfil y modal fresco)
- **Compartir app en cabecera:** sustituido el botón superior derecho por el acceso directo para compartir los enlaces oficiales de Android e iPhone (con copia rápida y casilla opcional para incluir el código del grupo).
- **Inicio y Nueva partida:** tu perfil se preselecciona automáticamente en cada arranque de la app, pulsar *Nueva partida* con 0 jugadores muestra un aviso claro y el modal se monta fresco en cada apertura.

### v1.0.7 (Borrado seguro y sincronizado de partidas en curso y guardadas)
- **Partidas en curso:** botón de borrado con confirmación desde el aviso en Inicio y desde la hoja de puntuación, cancelando la sesión en directo para todos los participantes.
- **Partidas guardadas:** opción *Borrar partida* en el Historial con modal de confirmación de seguridad, marca sincronizada (*tombstone*) que evita reapariciones al reconectar y recálculo automático de estadísticas.

### v1.0.6 (Perfiles ocultos, sincronización reforzada y versión instalable para iPhone)
- **Perfiles ocultos:** botón «Ocultar» en Inicio, exclusión automática en Clasificaciones (con botón opcional *Ocultos*), sección dedicada *Perfiles ocultos* en Ajustes para mostrar/ocultar cualquier perfil localmente y migración sin pérdidas (`schemaVersion: 2`).
- **Sincronización de cuentas vinculadas:** re-anuncio automático del perfil propio al conectar con los relays, encolado seguro al completar el registro y bloque *Ya vinculados con cuenta* en la pantalla de alta.
- **Versión instalable para iPhone (iOS):** PWA offline desplegada automáticamente en GitHub Pages (`manifest.webmanifest`, `sw.js`, `apple-touch-icon.png`, rutas relativas, exportación nativa con iOS Share Sheet, guía de instalación en Safari y tutoriales *delta* específicos por plataforma).

### v1.0.5 (Permisos mínimos anti Play Protect y mejoras de calidad de vida)
- **Permisos mínimos para Play Protect:** retirados por completo `REQUEST_INSTALL_PACKAGES`, `FileProvider` y el descargador interno de APK; la app solicita únicamente `INTERNET` y notificaciones opcionales, abriendo las actualizaciones oficiales HTTPS de GitHub en el navegador (manteniendo intactos los avisos automáticos en segundo plano).
- **Calidad de vida:** guardado inmediato al pasar a segundo plano, refresco instantáneo de sincronización y avisos al volver a primer plano o recuperar conexión, y firma APK limpia sin bloque VCS.

### v1.0.4 (Eliminación definitiva de falsos positivos de Play Protect)
- **APK 100 % limpia en `assets/`:** retirados el binario `.wasm` y la semilla cifrada del interior de la APK (se descargan bajo demanda por HTTPS solo cuando se usan).
- **Endurecimiento de firma y actualizador:** `FileProvider` limitado estrictamente a caché interna, firma APK v1+v2+v3 limpia sin `META-INF` sin firmar, lista blanca de dominios oficiales y verificación del paquete antes de instalar.

### v1.0.3 (Seguridad Play Protect, paridad Android/iOS y depuración de base inicial)
- **Seguridad y firma Android:** reglas ProGuard/R8 (`-keep` para clases propias y Capacitor), `network_security_config.xml` HTTPS estricto, eliminación de permisos transitivos (`RECEIVE_BOOT_COMPLETED`/`WAKE_LOCK`), semilla en `group-seed.json` y firma con keystore Release persistente.
- **Paridad Android e iOS:** adaptación a barras de navegación de 3 botones, gestos, recortes y teclado (`WindowInsetsCompat`), redirecciones HTTPS seguras con verificación de integridad de APK en `ApkUpdaterPlugin`, aislamiento estricto de iOS y paso *delta* de tutorial en Ajustes.
- **Base inicial:** depurada conservando intactas las 68 partidas y puntuaciones del resto de jugadores.

### v1.0.2 (Base inicial cifrada y avisos de actualización en segundo plano)
- **Base inicial cifrada del grupo:** al introducir el código privado del grupo se descifra automáticamente la base inicial (perfiles `unclaimed` + partidas) para sugerir perfiles en *«¿Alguno de estos perfiles eres tú?»*, manteniendo el acceso vacío para terceros.
- **Actualizaciones automáticas sin abrir la app:** mismo motor dual de TradeSync PG (`JobScheduler` cada 15 min + `AlarmManager` cada 20 min + `MY_PACKAGE_REPLACED` + `version.json` prioritario sin permisos sensibles), modal de novedades con barra de descarga y diagnóstico de notificaciones/batería en Ajustes.
- **Navegación atrás paso a paso en Android:** cierra modales y vuelve a Inicio antes de solicitar doble toque para salir.

### v1.0.1 (Código de invitación sin autorrelleno)
- **Seguridad: código de invitación del grupo vacío al iniciar:** eliminado el código por defecto pre-rellenado (`WINGSPAN-2026`); ahora el campo empieza completamente vacío y bloquea el acceso hasta introducir manualmente el código o PIN privado del grupo.

### v1.0.0 (Lanzamiento inicial)
- **Fidelidad 100 % a WingScore y Wingspan:** 9 categorías puntuables con sus 12 iconos vectoriales y 33 avatares de pájaros, Expansión de Oceanía (asistente de Néctar gastado por hábitat), Expansión de América (Puntos de los colibríes con valores negativos), Expansión de Asia (Modo Dúo para 2 jugadores y Modo Bandada automático para 6–7 jugadores), tablero de objetivos Mayoría (verde) / Por unidad (azul), desempate por Alimento sobrante y ranking de competición estándar (`1, 2, 2, 4`).
- **Base compartida privada y perfiles unificados 1 a 1:** sincronización cifrada extremo a extremo (sin servidor ni cuentas externas) protegida por código de invitación del grupo, perfiles `unclaimed` / `claimed` exclusivos con herencia retroactiva de partidas, interruptor maestro (Modo Global ↔ Modo Amigos) y panel de Administración con red de seguridad.
- **Importación real de WingScore (`.db` SQLite) y respaldo `.json`:** lectura offline de archivos `.db` de WingScore (v4–v19) con mini-tutorial guiado para Android, mapeo obligatorio jugador por jugador, detección inteligente de partidas duplicadas (hasta 7 jugadores) y exportación a `.json`.
- **Partidas en directo, traspaso de registrador y soporte offline:** un registrador activo con visualización en vivo para participantes vinculados, cesión de control en directo, edición post-partida propagada y cola offline con autosincronización.
- **Clasificaciones por expansiones y temas:** agrupación por combinación exacta de expansiones + filtros individuales, ranking con rachas, medias por categoría, tabla de posiciones (absolutas y %), comparativa cara a cara, tutoriales versionados con avisos *delta* y temas **Oscuro WingScore** y **Claro Wingspan**.

## Desarrollo, Tests y Compilación

```bash
# 1. Tests unitarios e integración (Vitest) y bundle web
npm test
npm run build

# 2. Sincronizar Capacitor Android
npx cap sync android

# 3. Tests unitarios nativos Android (JUnit)
cd android
./gradlew testSideloadDebugUnitTest

# 4. Compilar APK sideload (o verificar flavor playStore)
./gradlew assembleSideloadRelease
./gradlew assemblePlayStoreDebug
```

## Aviso Legal

WingScore Online es una herramienta comunitaria independiente sin afiliación ni respaldo de Stonemaier Games, Maldito Games ni Feuerland-Spiele.
