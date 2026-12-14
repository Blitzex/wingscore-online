# ANALISIS_WINGSCORE.md — Auditoría Técnica de WingScore v2.2.2 y Backup SQLite

Documento generado tras decompilar la APK real `de.michael.spiele.fluegelschlag` (**WingScore v2.2.2**, extraída de `WingScore_2.2.2-fluegelschlag_APKPure.xapk`) con `jadx` + `apktool` y auditar el archivo de backup real `backup_wingscore_2026-12-14T11_47_06.db`.

---

## 1. Hallazgo Crítico sobre el Formato de Backup Original

- **WingScore NO exporta JSON:** su función nativa `BackupActivity.java` exporta directamente el archivo **SQLite 3** de Room (`backup_wingscore_<YYYY-MM-DDTHH_MM_SS>.db`, MIME `application/x-sqlite3`), validando `DatabaseProperties.packageName == "de.michael.spiele.fluegelschlag"` y `PRAGMA user_version <= 19`.
- **Implicación para WingScore Online:**
  1. Debemos soportar **importación directa de archivos `.db` de WingScore** (versiones de esquema Room v4–v19, leyendo SQLite localmente en cliente con `sql.js` WebAssembly — 100 % offline y compatible con Android, iOS y Web).
  2. Además, **WingScore Online** implementará su propio formato **`.json` abierto y retrocompatible** (`schemaVersion`) para copias de seguridad, exportación completa y migración sin dependencias cerradas.

---

## 2. Identidad Visual, Paleta Cromática y Activos Extraídos

### 2.1. Paleta exacta (`values/colors.xml` y `values-night/colors.xml`)
| Token | Modo Claro (`values`) | Modo Oscuro (`values-night`) | Uso en WingScore |
| :--- | :--- | :--- | :--- |
| `colorPrimary` | `#d67200` | `#d15f00` | Barra superior, acentos y botones principales |
| `colorPrimaryDark` | `#a25400` | `#a25400` | Barra de estado / degradado oscuro |
| `buttonCornerBright` | `#ffb861` | `#ffb861` | Borde/resalte de botón naranja |
| `colorAccentDisabled` | `#753e00` | `#7e4100` | Controles deshabilitados |
| `columnDark` | `#a6fff76b` | `#665c513b` | Columna par de hoja de puntuación |
| `columnBright` | `#a6f8f4ac` | `#66a9a16d` | Columna impar de hoja de puntuación |
| `columnDarkTieBreaker` | `#a6aaaaaa` | `#a64b4b4b` | Celda par de fila de desempate |
| `columnBrightTieBreaker` | `#a6cfcfcf` | `#a6646464` | Celda impar de fila de desempate |
| `secondaryButtonColorTint` | `#ffffff` | `#505050` | Botones secundarios |
| `ic_launcher_background` | `#00681a` | `#00681a` | Verde bosque del icono |

> **Mejora visual propuesta (heredando criterios de TradeSync PG):** conservar el naranja ámbar cálido (`#d67200` / `#d15f00`), los tonos pergamino/oliva de la hoja de puntuación y el verde bosque de acento, eliminando negros puros (`#000000`) y blancos cegadores (`#ffffff`) con dos temas pulidos (**Oscuro Cálido** y **Claro Pergamino**), barra inferior fija moderna y tarjetas limpias sin desbordamiento horizontal.

### 2.2. Activos gráficos disponibles en `referencia/apktool-res/res/drawable/`
- **33 avatares fotográficos de pájaros:** `player_image0.png` hasta `player_image32.jpg` (mapeados por `PlayerResourceModel.java` como `PLAYER_IMAGE_0` … `PLAYER_IMAGE_32`). Nota: `player_image20` es `.webp` y `player_image30`–`32` son `.jpg`.
- **12 iconos vectoriales XML exactos de la hoja de puntuación:**
  1. `spieler.xml` (cabecera jugadores)
  2. `ic_feathers.xml` (Aves / Plumas)
  3. `ic_bonus_card.xml` (Cartas de bonificación)
  4. `ic_end_of_round_goals.xml` (Objetivos de fin de ronda)
  5. `ic_eggs.xml` (Huevos)
  6. `ic_resources_on_cards.xml` (Alimento acumulado sobre cartas)
  7. `ic_tucked_cards.xml` (Cartas solapadas bajo aves)
  8. `ic_nectar.xml` (Néctar gastado — Oceanía)
  9. `ic_hummingbird.xml` (Pistas de colibríes — Américas)
  10. `duet_tokens.xml` (Fichas de Dúo — Asia)
  11. `ic_remaining_resources.xml` (Fichas de alimento sobrantes — Desempate)
  12. `summe.xml` (Total $\Sigma$) y `platzierung.xml` (Clasificación / Trofeo)
- **Banner principal:** `main_banner.png`.

---

## 3. Lógica Exacta de Puntuación de Wingspan (`ScoreSheetActivityImpl` + `AbstractScoreSheetService` + `PlacementPointsFragment`)

### 3.1. Configuración previa de partida (`PreMatchActivityImpl` + `integers.xml`)
- **Jugadores permitidos:** `1` a `7` (`min_number_of_players = 1`, `max_number_of_players = 7`).
- **Expansiones activables (checkboxes independientes):**
  - `isOceaniaExpansionUsed`: **Expansión Oceanía** (activa fila Néctar gastado).
  - `isAmericasExpansionUsed`: **Expansión Américas** (activa fila Pistas de colibríes).
  - **Modo Bandada (Flock Mode — Expansión Asia):** se activa **automáticamente** e不可desactivable cuando `numberOfPlayers >= 6` (`min_number_of_players_for_flock_mode = 6`).
- **Tablero de objetivos de fin de ronda (`EndOfRoundType`):**
  1. `DUET_MODE_ASIA_EXPANSION` (*Modo Dúo — Expansión Asia*, clave BD: `"DUET_MODE_ASIA_EXTENSION"`): **solo disponible cuando `numberOfPlayers === 2`**. Activa entrada numérica directa en Objetivos de ronda y muestra la fila `duetTokensInLargestGroup`.
  2. `MAJORITY_OF_TARGETED_ITEM` (*Cara verde — Mayoría*): disponible para 1–7 jugadores. Abre el **asistente de puestos por ronda (Rondas 1 a 4)**.
  3. `ONE_POINT_PER_TARGETED_ITEM` (*Cara azul — 1 punto por elemento*): disponible para 1–7 jugadores. Entrada numérica directa en Objetivos de ronda.

### 3.2. Categorías de la hoja de puntuación (orden exacto y validaciones)

| # | Campo BD (`PlayerResults`) | Visibilidad | Tipo de entrada (`NumberSignType`) | ¿Suma al total? |
| :-: | :--- | :--- | :--- | :-: |
| 1 | `anzahlFedern` | Siempre | Entero $\ge 0$ (`POSITIVE`) | Sí |
| 2 | `bonusKarten` | Siempre | Entero $\ge 0$ (`POSITIVE`) | Sí |
| 3 | `rundenziele` | Siempre | Asistente de puestos (Cara verde) o Entero $\ge 0$ (Cara azul / Dúo) | Sí |
| 4 | `anzahlEier` | Siempre | Entero $\ge 0$ (`POSITIVE`) | Sí |
| 5 | `gelagertesFutter` | Siempre | Entero $\ge 0$ (`POSITIVE`) | Sí |
| 6 | `kartenUnterVoegeln` | Siempre | Entero $\ge 0$ (`POSITIVE`) | Sí |
| 7 | `nektar` | Solo si `isOceaniaExpansionUsed` | Asistente por hábitat (Bosque/Pradera/Humedal) | Sí |
| 8 | `hummingbirdTracks` | Solo si `isAmericasExpansionUsed` | **Entero con signo (`BOTH`, permite negativos, ej. `-2`, `-3`, máx. 4 chars)** | Sí |
| 9 | `duetTokensInLargestGroup` | Solo si Modo Dúo (o valor no nulo en historial) | Entero $\ge 0$ (`POSITIVE`) | Sí |
| — | `tieBreaker` | Siempre (separada por divisor) | Entero $\ge 0$ (`POSITIVE`) | **No** (solo desempate) |
| $\Sigma$ | `summe` | Siempre | Calculada automáticamente | — |
| 🏆 | `platzierung` | Solo si `numPlayers >= 2` (en 1 jugador guarda `-1`) | Calculada automáticamente | — |

**Validaciones exactas de campo (`EditTextChangeListener` + `EditTextHelper`):**
- Celdas vacías o nulas valen `0` en la suma.
- En campos `POSITIVE`, solo dígitos (`\d*`).
- En campos `BOTH` (`hummingbirdTracks`), patrón `-?\d*` (máx. 4 caracteres); si el usuario deja un `-` suelto al salir del foco, se convierte automáticamente a `0`.

### 3.3. Tablas y algoritmo exacto de los asistentes de clasificación (`PlacementPointsFragment`)

#### A. Objetivos de Fin de Ronda — Cara Verde Estándar (1–5 jugadores, `MajorityEndOfRoundScoreHandler`)
| Ronda | 1.º | 2.º | 3.º | Sin puntos |
| :--- | :-: | :-: | :-: | :-: |
| Ronda 1 | **4** | **1** | **0** | 0 |
| Ronda 2 | **5** | **2** | **1** | 0 |
| Ronda 3 | **6** | **3** | **2** | 0 |
| Ronda 4 | **7** | **4** | **3** | 0 |

#### B. Objetivos de Fin de Ronda — Cara Verde Modo Bandada (6–7 jugadores, `MajorityEndOfRoundScoreFlockModeHandler`)
| Ronda | 1.º | 2.º | 3.º | 4.º | 5.º | Sin puntos |
| :--- | :-: | :-: | :-: | :-: | :-: | :-: |
| Ronda 1 | **5** | **2** | **1** | **0** | **0** | 0 |
| Ronda 2 | **6** | **3** | **2** | **1** | **0** | 0 |
| Ronda 3 | **7** | **4** | **3** | **2** | **1** | 0 |
| Ronda 4 | **8** | **5** | **4** | **3** | **2** | 0 |

#### C. Néctar Gastado — Expansión Oceanía (`NektarTableRowHandler`)
3 bloques independientes: **Bosque**, **Pradera** y **Humedal**.
| Hábitat | 1.º | 2.º | Sin puntos |
| :--- | :-: | :-: | :-: |
| Bosque / Pradera / Humedal | **5** | **2** | 0 |

#### D. Reglas exactas de empates y validación en asistentes (`PlacementPointsFragment.java`)
- **En partidas de 1–5 jugadores (`!isFlockModeActive`):**
  1. Si $k > 1$ jugadores seleccionan el mismo puesto $p$ (salvo *Sin puntos*), se **deshabilitan** los $k - 1$ puestos inmediatamente posteriores ($p + 1 \dots p + k - 1$, excluyendo *Sin puntos*) para el resto de jugadores.
  2. Si algún jugador tenía marcado un puesto que queda deshabilitado, al pulsar Aceptar se rechaza el cálculo y se muestra aviso de entrada inválida.
  3. **Fórmula de reparto en empate:** se suman los puntos de los puestos ocupados desde $p$ hasta $\min(p + k, \text{numPuestos}) - 1$ y se realiza **división entera truncada hacia abajo** (`Math.floor(totalPoints / k)`).
     - Ej. Néctar: 2 empatados en 1.º $\rightarrow \lfloor(5+2)/2\rfloor = 3$ pts c/u (2.º bloqueado). 3 empatados en 1.º $\rightarrow \lfloor(5+2+0)/3\rfloor = 2$ pts c/u. 2 empatados en 2.º $\rightarrow \lfloor(2+0)/2\rfloor = 1$ pto c/u.
- **En Modo Bandada (6–7 jugadores, `isFlockModeActive`):**
  - Se muestra aviso `Modo Bandada activo`.
  - No se bloquean puestos ni se dividen puntos entre empatados: cada jugador recibe íntegros los puntos de su puesto seleccionado (coincide con el comportamiento exacto de `calculatePointsWithFlockMode`).

### 3.4. Cálculo de total, desempate y posición final (`AbstractScoreSheetService`)
1. `summe` = suma de todas las categorías visibles activas (**sin** `tieBreaker`).
2. Si `numPlayers === 1`, `platzierung = -1` (modo solitario).
3. Si `numPlayers >= 2`, ordenar jugadores por `summe DESC`, y a igualdad por `tieBreaker DESC`.
4. **Ranking de competición estándar (`1, 2, 2, 4`):**
   - El primero recibe `1`.
   - Para cada siguiente jugador $i$:
     - Si `summe[i] < summe[i-1]`: `rank += tiedCount; tiedCount = 1`.
     - Si `summe[i] == summe[i-1]` y `tieBreaker[i] < tieBreaker[i-1]`: `rank += tiedCount; tiedCount = 1; tieBreakerUsed = true`.
     - Si ambos coinciden (`summe` y `tieBreaker` iguales): empate real, comparten `rank` y `tiedCount++`.
   - Si `tieBreakerUsed === true`, la app muestra un aviso indicando que se utilizaron las fichas de alimento sobrantes para desempatar.

---

## 4. Auditoría del Esquema SQLite y Backup Real (`backup_wingscore_2026-12-14T11_47_06.db`)

### 4.1. Tablas exactas (Room `user_version = 19`)
- **`Player`**: `playerId` (PK), `playerName` (TEXT), `resourceName` (TEXT, `PLAYER_IMAGE_0`..`32`).
- **`Match`**: `matchId` (PK), `numberOfPlayers` (INT), `legacyMatchEndingTime` (TEXT nullable), `matchStartingTime` (TEXT ISO-8601 local), `matchDuration` (INT, minutos).
- **`Participant`**: `participantId` (PK), `matchId` (FK CASCADE), `playerId` (FK CASCADE), `playerResultsId` (FK CASCADE), `platzierung` (INT).
- **`PlayerResults`**: `playerResultsId` (PK), `anzahlFedern`, `bonusKarten`, `rundenziele`, `anzahlEier`, `gelagertesFutter`, `kartenUnterVoegeln`, `nektar`, `duetTokensInLargestGroup`, `summe`, `tieBreaker`, `isOceaniaExpansionUsed` (0/1), `hummingbirdTracks`, `isAmericasExpansionUsed` (0/1).
- **`AdditionalSettings`**: guarda preferencias por defecto (`isOceaniaUsed`, `isAmericasExpansionUsed`, `defaultEndOfRoundType`, `oceaniaStatisticsOption`, `asiaStatisticsOption`, `americasStatisticsOption`).
- **`DatabaseProperties`**: `packageName = "de.michael.spiele.fluegelschlag"`.

### 4.2. Diagnóstico del archivo real de Blitzex
- **Jugadores:** 11 perfiles registrados (con avatares entre `PLAYER_IMAGE_0` y `PLAYER_IMAGE_22`).
- **Partidas:** 68 partidas registradas entre `2023-11-11` y `2026-08-29`:
  - 2 jugadores: 42 partidas | 3 jugadores: 15 | 4 jugadores: 8 | 5 jugadores: 3.
- **Resultados:** 163 filas de `PlayerResults` con **0 descuadres de suma** respecto a la fórmula auditada.
- **Uso de expansiones en el histórico real:**
  - Oceanía activa en las 163 filas (100 %).
  - Américas activa en 15 filas (`hummingbirdTracks` entre `-3` y `+28`).
  - Modo Dúo (Asia) presente en 18 filas (`duetTokensInLargestGroup` entre `0` y `10`).
- **Casos borde reales detectados:**
  1. **11 partidas con participantes faltantes** (`actualParticipants < numberOfPlayers`, ej. partida de 4 jugadores con 3 participantes en tabla) porque WingScore borra filas de `Participant` por `ON DELETE CASCADE` al eliminar un jugador. **Solución:** preservar `numberOfPlayers` original de la partida para no falsear estadísticas por tamaño de mesa y mostrar un indicador limpio de *«1 jugador no registrado»* cuando ocurra.
  2. **Empate real en Match 21:** `69 (2.º), 69 (2.º), 64 (4.º)` confirmando ranking de competición estándar.
  3. **Valores vacíos `""` en campos numéricos** (ej. jugador con 0 puntos o `tieBreaker = ""`): normalizar siempre `""` / `null` a `0` al calcular y mantener `null` para campos de expansiones inactivas (`duetTokensInLargestGroup`, `hummingbirdTracks`).
  4. **Compatibilidad con backups de versiones antiguas de WingScore (v4–v18):** inspeccionar dinámicamente columnas presentes vía `PRAGMA table_info(PlayerResults)` (p. ej. `verbleidendeNahrung` / `ungenutzteNahrung` / `tieBreaker`, presencia o no de `nektar`, `duetTokensInLargestGroup`, `hummingbirdTracks`, `isOceaniaExpansionUsed`, `isAmericasExpansionUsed`).

---

## 5. Estadísticas y Filtros de Expansiones

### 5.1. Lógica actual en WingScore (`FillStatisticServiceImpl` + `AbstractInitScoringPositionActivityTask`)
- **4 vistas:** Todas las partidas, Por jugador, Posiciones finales (absoluto y %), Comparar jugadores (Media / Mín / Máx).
- **Métricas por categoría:** Media (`sum / N`), Mínimo, Máximo y Contribución porcentual (`categoryAvg * 100 / totalAvg`; 0 % para desempate).
- **Modos de selección de jugadores:** Todas las partidas / Solo jugadores seleccionados exactamente / Partidas que incluyan a los jugadores seleccionados (con otros).
- **Filtros independientes de expansión:**
  - Oceanía: Todas / Con Oceanía / Sin Oceanía (`isOceaniaExpansionUsed`).
  - Asia: Todas / Solo Dúo (`duetTokens != null`) / Solo Estándar (`duetTokens == null && numberOfPlayers < 6`) / Solo Bandada (`numberOfPlayers >= 6`).
  - Américas: Todas / Con Américas / Sin Américas (`isAmericasExpansionUsed`).

### 5.2. Mejoras para WingScore Online (100 % coherente con el esquema)
- **Agrupación por combinación exacta de expansiones** además de los filtros individuales y la vista global (p. ej. *Base*, *Oceanía*, *Oceanía + Dúo*, *Oceanía + Américas*, *Oceanía + Américas + Dúo*, *Oceanía + Bandada*, etc.), detectada automáticamente sobre las combinaciones presentes en las partidas.
- **Clasificaciones enriquecidas (estilo moderno tipo TradeSync PG):** tabla clasificatoria con victorias, podios, porcentaje de victoria, media total, récord personal, mejor puntuación por categoría, racha actual, evolución temporal y comparativa cara a cara (*head-to-head*) entre jugadores.
- **Gráficas limpias** de distribución de puntos por categoría y evolución de puntuaciones.

---

## 6. Terminología Oficial en Español (Validada)

Terminología definitiva validada para **WingScore Online** (100 % español natural):

| Inglés (WingScore) | Término definitivo en Español | Notas |
| :--- | :--- | :--- |
| Number of feathers | **Puntos de aves** | Icono de pluma |
| Bonus card points | **Cartas de bonificación** | |
| End-of-round points | **Objetivos de fin de ronda** | |
| Number of eggs | **Huevos** | |
| Food on cards | **Alimento en aves** | Alimento sobre cartas de ave |
| Cards under birds | **Cartas solapadas** | Cartas debajo de aves |
| Spent Nectar Points | **Néctar gastado** | Expansión de Oceanía |
| Forest / Grassland / Wetland | **Bosque / Pradera / Humedal** | Los 3 hábitats |
| Duet tokens in largest group | **Fichas de Dúo** *(grupo contiguo mayor)* | Expansión de Asia (2 jugadores) |
| Flock mode (6–7 players) | **Modo Bandada** *(6–7 jugadores)* | Expansión de Asia |
| Hummingbird Garden Points | **Puntos de los colibríes** | Expansión de América (admite negativos) |
| Majority of targeted item (green) | **Mayoría (verde)** | Tablero competitivo |
| One point per targeted item (blue) | **Por unidad (azul)** *(1 punto por objetivo)* | Tablero no competitivo |
| Remaining food tokens | **Alimento sobrante** | Desempate |
| Oceania / Asia / Americas Expansion | **Expansión de Oceanía / Expansión de Asia / Expansión de América** | Siempre con preposición «de» |
