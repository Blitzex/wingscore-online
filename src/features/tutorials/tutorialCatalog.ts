export type TutorialSectionId =
  | 'home'
  | 'scoresheet'
  | 'import'
  | 'history'
  | 'stats'
  | 'settings';

export interface TutorialStepDef {
  id: string;
  sinceVersion: string;
  title: string;
  body: string;
  highlightTip?: string;
  /** Optional platform scope so iOS and Android show exact platform instructions without cross-noise. */
  platform?: 'android' | 'ios';
}

export interface SectionTutorialDef {
  sectionId: TutorialSectionId;
  title: string;
  subtitle: string;
  version: string;
  steps: TutorialStepDef[];
}

/**
 * Versioned contextual tutorial catalog (inherited from TradeSync PG).
 * Rule: Any UI change or new feature must update the relevant section,
 * bump its `version`, and tag new/modified steps with `sinceVersion` so existing
 * users see only a concise delta notice instead of repeating the full guide.
 */
export const SECTION_TUTORIALS: readonly SectionTutorialDef[] = [
  {
    sectionId: 'home',
    title: 'Inicio y Perfiles del Grupo',
    subtitle: 'Tus perfiles visibles, nuevos avatares de aves y partidas en vivo',
    version: '1.0.12',
    steps: [
      {
        id: 'home-global-base',
        sinceVersion: '1.0.0',
        title: 'Base compartida del grupo',
        body: 'Todos los jugadores del grupo comparten la misma base privada protegida por código de invitación. Los perfiles sin cuenta aparecen etiquetados como «Sin cuenta» hasta que su dueño se registre y los reclame.',
      },
      {
        id: 'home-start-match',
        sinceVersion: '1.0.0',
        title: 'Nueva partida de 1 a 7 jugadores',
        body: 'Toca los avatares de los jugadores que van a jugar (de 1 a 7) y pulsa «Nueva partida». A partir de 6 jugadores se activa automáticamente el Modo Bandada de la Expansión de Asia.',
      },
      {
        id: 'home-live-banner',
        sinceVersion: '1.0.0',
        title: 'Partidas en directo',
        body: 'Si alguien del grupo inicia una partida en la que participas, verás un aviso arriba para seguir las puntuaciones en tiempo real desde tu móvil.',
      },
      {
        id: 'home-hide-profiles',
        sinceVersion: '1.0.10',
        title: 'Solo tus perfiles propios en Inicio',
        body: 'En Inicio solo aparecen los perfiles de tu propio círculo (los que tú hayas importado o añadido). Los perfiles subidos por otras personas del grupo nunca se mezclan aquí por defecto: están separados por persona en desplegables dentro de Ajustes.',
        highlightTip: 'Si ocultas alguno de tus propios perfiles con «Ocultar», pasará a «Mis perfiles ocultos» en Ajustes sin afectar a nadie más.',
      },
      {
        id: 'home-share-app',
        sinceVersion: '1.0.8',
        title: 'Compartir la app con amigos',
        body: 'Pulsa el botón de compartir arriba a la derecha para enviar o copiar en un toque los enlaces oficiales de WingScore Online para Android e iPhone (con opción de incluir el código privado del grupo).',
      },
      {
        id: 'home-new-bird-avatars',
        sinceVersion: '1.0.12',
        title: '¡24 nuevos iconos reales de aves disponibles!',
        body: 'Ya tienes 24 fotografías reales nuevas de aves distintas para tu perfil (57 en total: búho real, abubilla, abejaruco, pavo real, cucaburra, picozapato, carraca lila, halcón peregrino, cuervo grande y más). Toca tu propio avatar arriba a la izquierda en cualquier momento para cambiar el tuyo al instante.',
        highlightTip: 'Dentro del selector rápido puedes usar la pestaña «Nuevas (24)» para ver primero todas las aves recién añadidas.',
      },
    ],
  },
  {
    sectionId: 'import',
    title: 'Cómo importar tu historial desde WingScore',
    subtitle: 'Guía paso a paso para archivos .db y respaldos .json',
    version: '1.0.9',
    steps: [
      {
        id: 'import-android-export',
        sinceVersion: '1.0.0',
        platform: 'android',
        title: 'Paso 1: Exporta el backup desde WingScore',
        body: 'Android impide leer los datos internos privados de otra app. Abre tu app WingScore original → pulsa el menú (⋮) arriba a la derecha → «Backup» → «Create Backup» y guárdalo en Descargas o Documentos (creará un archivo «backup_wingscore_...db»).',
        highlightTip: 'También puedes importar archivos .json exportados desde WingScore Online.',
      },
      {
        id: 'import-ios-export',
        sinceVersion: '1.0.6',
        platform: 'ios',
        title: 'Paso 1: Selecciona tu backup desde Archivos en iPhone',
        body: 'Guarda tu archivo de respaldo (.db de WingScore o .json de WingScore Online) en la app «Archivos» o iCloud Drive de tu iPhone y pulsa «Seleccionar archivo .db o .json» para abrirlo.',
        highlightTip: 'La lectura del archivo .db y el mapeo se realizan directamente en tu iPhone.',
      },
      {
        id: 'import-player-mapping',
        sinceVersion: '1.0.9',
        title: 'Paso 2: Mapeo 1 a 1 u omitir jugadores',
        body: 'Al abrir el archivo, tu propia cuenta aparece fijada la primera para evitar duplicados. Puedes fusionar cada jugador con un perfil existente, crear uno nuevo o pulsar «Omitir» para no crear ese perfil conservando intactos los resultados del resto de jugadores.',
      },
      {
        id: 'import-duplicate-check',
        sinceVersion: '1.0.9',
        title: 'Paso 3: Detección exacta de duplicados',
        body: 'Si una partida coincide al 100 % en expansiones y en cada apartado de puntuación de sus participantes (aunque la hora o duración difieran entre móviles), se detecta como duplicada para que elijas omitirla o guardarla aparte.',
      },
    ],
  },
  {
    sectionId: 'scoresheet',
    title: 'Hoja de Puntuación y En Vivo',
    subtitle: 'Asistentes de Néctar/Rondas, negativos en Colibríes, traspaso y borrado',
    version: '1.0.7',
    steps: [
      {
        id: 'score-assistants',
        sinceVersion: '1.0.0',
        title: 'Asistentes interactivos y ayuda de reglas',
        body: 'Pulsa cualquier icono de la izquierda para consultar la regla oficial de esa fila. En Objetivos de fin de ronda (Mayoría verde) y Néctar gastado (Expansión de Oceanía), toca una celda para abrir el asistente automático de puestos y empates.',
      },
      {
        id: 'score-hummingbirds',
        sinceVersion: '1.0.0',
        title: 'Puntos de los colibríes y Alimento sobrante',
        body: 'En la Expansión de América, «Puntos de los colibríes» permite valores negativos (ej. -2). «Alimento sobrante» no suma al total y solo se usa para resolver empates.',
      },
      {
        id: 'score-recorder-handoff',
        sinceVersion: '1.0.0',
        title: 'Un registrador activo y traspaso en directo',
        body: 'Solo el registrador activo edita las casillas para evitar conflictos mientras el resto ve la partida en vivo. Puedes ceder el control de edición en cualquier momento a otro jugador con cuenta vinculada.',
      },
      {
        id: 'score-cancel-live',
        sinceVersion: '1.0.7',
        title: 'Borrar una partida en curso',
        body: 'Si creaste una partida de prueba o queréis cancelarla, pulsa «Borrar» en la hoja de puntuación o el icono de papelera en el aviso de Inicio. Tras confirmar, se cancela para todos y puedes iniciar otra al instante.',
      },
    ],
  },
  {
    sectionId: 'history',
    title: 'Historial de Partidas',
    subtitle: 'Mi historial, últimas partidas de amigos, corrección y borrado seguro',
    version: '1.0.11',
    steps: [
      {
        id: 'history-browse',
        sinceVersion: '1.0.0',
        title: 'Detalle completo y edición propagada',
        body: 'Toca cualquier partida para ver su desglose completo por categoría y expansiones. Si fuiste el anfitrión, puedes corregir cualquier error tras guardarla y la corrección se sincronizará con todos los participantes.',
      },
      {
        id: 'history-my-vs-friends',
        sinceVersion: '1.0.11',
        title: 'Tu historial separado de las partidas de amigos',
        body: 'En «Mi historial» ves solo tus partidas y las de tus perfiles propios. En la pestaña «Amigos» tienes un apartado dedicado para consultar las últimas partidas jugadas por tus amigos del grupo (con filtro rápido por amigo).',
      },
      {
        id: 'history-delete-match',
        sinceVersion: '1.0.7',
        title: 'Borrar partidas guardadas con aviso de seguridad',
        body: 'Al desplegar una partida, pulsa «Borrar partida» y confirma en el aviso de seguridad. La eliminación se sincroniza con el grupo y recalcula automáticamente las clasificaciones y estadísticas.',
      },
    ],
  },
  {
    sectionId: 'stats',
    title: 'Clasificaciones y Estadísticas',
    subtitle: 'Agrupación por combinación exacta de expansiones y cara a cara',
    version: '1.0.9',
    steps: [
      {
        id: 'stats-expansion-groups',
        sinceVersion: '1.0.0',
        title: 'Vista global y agrupación por expansiones',
        body: 'Cambia con un toque entre la vista global y cualquier combinación exacta de expansiones jugadas (p. ej. Oceanía, Oceanía + América, Oceanía + Asia Dúo...), o aplica filtros individuales por expansión y número de jugadores.',
      },
      {
        id: 'stats-h2h',
        sinceVersion: '1.0.0',
        title: 'Ranking, récords y comparativa cara a cara',
        body: 'Explora victorias, porcentaje de victoria, rachas, tabla de posiciones (absolutas y en %), medias por categoría y enfrentamientos directos entre dos jugadores.',
      },
      {
        id: 'stats-hidden-profiles',
        sinceVersion: '1.0.9',
        title: 'Tus perfiles en el ranking y resto del grupo aparte',
        body: 'En Clasificaciones aparecen por defecto solo tus perfiles visibles. Si alguna vez quieres ver también los de otras personas del grupo, pulsa el botón «Otros» arriba.',
      },
    ],
  },
  {
    sectionId: 'settings',
    title: 'Ajustes, Respaldo y Administración',
    subtitle: 'Temas, perfiles por usuario, protección de cuentas, copia JSON y actualizaciones',
    version: '1.0.11',
    steps: [
      {
        id: 'settings-themes-backup',
        sinceVersion: '1.0.0',
        title: 'Temas, copia JSON y tutoriales',
        body: 'Alterna entre el tema Oscuro (WingScore) y el Claro (caja de Wingspan), exporta tu copia de seguridad en JSON en cualquier momento o vuelve a consultar cualquier tutorial.',
      },
      {
        id: 'settings-ota-updates',
        sinceVersion: '1.0.11',
        platform: 'android',
        title: 'Avisos automáticos y descarga directa en la app',
        body: 'En Android, la app te avisa en segundo plano cuando sale una versión nueva y descarga e instala la actualización directamente desde dentro de la app con barra de progreso (como en TradeSync PG).',
      },
      {
        id: 'settings-ios-pwa',
        sinceVersion: '1.0.6',
        platform: 'ios',
        title: 'Instalación y actualizaciones en iPhone',
        body: 'Abre WingScore Online en Safari y pulsa Compartir → «Añadir a pantalla de inicio» para usarla a pantalla completa y sin conexión. Cuando haya mejoras, se actualiza automáticamente al abrirla o desde «Comprobar versión iOS ahora».',
      },
      {
        id: 'settings-hidden-profiles',
        sinceVersion: '1.0.10',
        title: 'Desplegables por persona y protección de cuentas',
        body: 'En «Perfiles y visibilidad» encontrarás desplegables separados: tus propios perfiles ocultos en «Mis perfiles ocultos» y los perfiles subidos por cada miembro del grupo en apartados independientes («Perfiles de ...»). Las cuentas personales vinculadas están protegidas y nunca pueden ser borradas por otra persona; solo su propio titular puede darse de baja desde la Zona peligrosa al final de Ajustes tras doble verificación.',
      },
    ],
  },
];

export const TUTORIAL_BY_SECTION = new Map<TutorialSectionId, SectionTutorialDef>(
  SECTION_TUTORIALS.map((t) => [t.sectionId, t])
);
