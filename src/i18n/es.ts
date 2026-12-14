import type { EndOfRoundType, ScoreCategoryKey } from '../types/wingscoreTypes';

export const ES_STRINGS = {
  app: {
    name: 'WingScore Online',
    tagline: 'Puntuación, estadísticas y partidas en vivo de Wingspan',
  },
  nav: {
    home: 'Inicio',
    newGame: 'Partida',
    history: 'Historial',
    stats: 'Clasificación',
    settings: 'Ajustes',
  },
  expansions: {
    baseOnly: 'Juego base',
    oceania: 'Expansión de Oceanía',
    oceaniaShort: 'Oceanía',
    americas: 'Expansión de América',
    americasShort: 'América',
    asia: 'Expansión de Asia',
    asiaShort: 'Asia',
    duetMode: 'Modo Dúo (Expansión de Asia)',
    duetShort: 'Modo Dúo',
    flockMode: 'Modo Bandada (6–7 jugadores · Expansión de Asia)',
    flockShort: 'Modo Bandada',
    standardMode: 'Partida estándar',
  },
  endOfRound: {
    sectionTitle: 'Tablero de objetivos de fin de ronda',
    labels: {
      MAJORITY_OF_TARGETED_ITEM: 'Mayoría (verde)',
      ONE_POINT_PER_TARGETED_ITEM: 'Por unidad (azul)',
      DUET_MODE_ASIA_EXTENSION: 'Modo Dúo (Expansión de Asia)',
    } as Record<EndOfRoundType, string>,
    descriptions: {
      MAJORITY_OF_TARGETED_ITEM: 'Tablero competitivo por puestos (1.º, 2.º, 3.º) en las 4 rondas.',
      ONE_POINT_PER_TARGETED_ITEM: '1 punto por cada objetivo cumplido en las 4 rondas (entrada directa).',
      DUET_MODE_ASIA_EXTENSION: 'Exclusivo para 2 jugadores con tablero y fichas de Dúo.',
    } as Record<EndOfRoundType, string>,
  },
  categories: {
    feathers: {
      label: 'Puntos de aves',
      short: 'Aves',
      description: 'Suma de los puntos de pluma impresos en todas tus cartas de ave jugadas.',
    },
    bonusCards: {
      label: 'Cartas de bonificación',
      short: 'Bonif.',
      description: 'Todos los puntos obtenidos por las condiciones cumplidas en tus cartas de bonificación.',
    },
    roundGoals: {
      label: 'Objetivos de fin de ronda',
      short: 'Rondas',
      description: 'Total de puntos conseguidos en los objetivos de las 4 rondas.',
    },
    eggs: {
      label: 'Huevos',
      short: 'Huevos',
      description: '1 punto por cada huevo situado sobre tus cartas de ave al final de la partida.',
    },
    foodOnCards: {
      label: 'Alimento en aves',
      short: 'Alimento',
      description: '1 punto por cada ficha de alimento almacenada sobre tus cartas de ave.',
    },
    tuckedCards: {
      label: 'Cartas solapadas',
      short: 'Solapadas',
      description: '1 punto por cada carta solapada debajo de tus cartas de ave.',
    },
    nectar: {
      label: 'Néctar gastado',
      short: 'Néctar',
      description:
        'Cuenta el néctar gastado en cada hábitat (Bosque, Pradera y Humedal). En cada hábitat, 1.º suma 5 puntos y 2.º suma 2 puntos. En caso de empate, se suman los puestos implicados y se dividen entre los empatados redondeando hacia abajo.',
    },
    hummingbirds: {
      label: 'Puntos de los colibríes',
      short: 'Colibríes',
      description:
        'Suma de puntos de las 5 pistas del jardín de colibríes de la Expansión de América. Puede ser un valor negativo.',
    },
    duetTokens: {
      label: 'Fichas de Dúo',
      short: 'Dúo',
      description:
        '1 punto por cada ficha de Dúo que forme parte de tu mayor grupo contiguo en el mapa de Dúo.',
    },
  } as Record<ScoreCategoryKey, { label: string; short: string; description: string }>,
  tieBreaker: {
    label: 'Alimento sobrante',
    short: 'Desempate',
    description:
      'Las fichas de alimento sobrantes no suman al total; solo se usan para resolver empates de puntuación total.',
    resolvedTitle: 'Desempate por alimento sobrante',
    resolvedMessage:
      'Varios jugadores empataron a puntos totales y se usaron las fichas de alimento sobrantes para decidir la clasificación.',
  },
  total: {
    label: 'Puntuación total',
    short: 'Total',
    description:
      'Suma de todas las categorías activas (sin incluir el alimento sobrante). Gana quien obtenga más puntos; si hay empate total, se comparte la victoria.',
  },
  placement: {
    label: 'Posición',
    first: '1.º',
    second: '2.º',
    third: '3.º',
    fourth: '4.º',
    fifth: '5.º',
    none: 'Sin puntos',
  },
  habitats: {
    forest: 'Bosque',
    grassland: 'Pradera',
    wetland: 'Humedal',
  },
  rounds: {
    r1: 'Ronda 1',
    r2: 'Ronda 2',
    r3: 'Ronda 3',
    r4: 'Ronda 4',
  },
  validation: {
    invalidPlacementTitle: 'Selección de puestos no válida',
    invalidPlacementMulti:
      'Cuando varios jugadores empatan en un puesto, se saltan los puestos inmediatamente siguientes. Ejemplo: si 2 jugadores empatan en 1.º, el 2.º puesto se salta y el siguiente pasa a 3.º.',
    invalidPlacementTwoPositions:
      'Cuando varios jugadores empatan en 1.º puesto en un hábitat, el 2.º puesto no otorga puntos y queda bloqueado.',
  },
  legal: {
    disclaimer:
      'WingScore Online es una herramienta comunitaria independiente sin afiliación ni respaldo de Stonemaier Games, Maldito Games ni Feuerland-Spiele.',
  },
} as const;
