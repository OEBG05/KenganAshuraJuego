/**
 * Coreografías modulares de Fatalities por luchador (`raian`, `ohma`, etc.).
 * Permite escalar nuevos remates sin alterar a los luchadores existentes.
 */

export function buildRaianFinisherSteps(finCfg) {
  const steps = [
    { frame: 0, duration: 12, zoom: 1.14, hideOpponent: false, dashToTarget: true, sfx: 'dash' },
    {
      frame: 1,
      duration: 18,
      zoom: 1.18,
      hideOpponent: true,
      darkFlash: 4,
      hitFlash: [3, '#ffffff'],
      shake: [10, 7],
      sfx: 'finisher_hit',
      spark: [58, -120, '#fde047']
    },
    {
      frame: 2,
      duration: 18,
      zoom: 1.19,
      hideOpponent: true,
      hitFlash: [3, '#ff2442'],
      shake: [10, 7],
      sfx: 'finisher_hit',
      spark: [62, -124, '#fde047']
    },
    {
      frame: 3,
      duration: 18,
      zoom: 1.2,
      hideOpponent: true,
      hitFlash: [3, '#ffffff'],
      shake: [11, 8],
      sfx: 'finisher_hit',
      spark: [48, -98, '#fb923c']
    },
    {
      frame: 4,
      duration: 18,
      zoom: 1.21,
      hideOpponent: true,
      hitFlash: [3, '#ff2442'],
      shake: [13, 8],
      sfx: 'hit_heavy',
      spark: [76, -106, '#f8fafc']
    },
    {
      frame: 5,
      duration: 26,
      zoom: 1.23,
      hideOpponent: true,
      hitFlash: [4, '#ff2442'],
      shake: [16, 12],
      sfx: 'hit_super',
      spark: [76, -124, '#ef4444'],
      impact: { type: 'super', totalFrames: 8, accentColor: '#ff2442', offsetX: 74, offsetY: -124 }
    },
    {
      frame: 6,
      duration: 28,
      zoom: 1.25,
      hideOpponent: true,
      shake: [6, 6],
      sfx: 'finisher_grab'
    },
    {
      frame: 7,
      duration: 30,
      zoom: 1.26,
      hideOpponent: true,
      shiftX: 26,
      shake: [9, 8],
      sfx: 'hit_throw'
    },
    {
      frame: 8,
      duration: 42,
      zoom: 1.26,
      zoomEnd: 1.33,
      hideOpponent: true,
      progressiveTremor: [2.2, 7.2],
      sfx: 'finisher_tension'
    },
    {
      frame: 9,
      duration: 45,
      zoom: 1.3,
      hideOpponent: true,
      shiftX: 14,
      shake: [26, 24],
      sfx: 'finisher_rip',
      bloodBurst: 'rip',
      extraBloodFrames: [12, 26],
      impact: { type: 'ko', totalFrames: 16, accentColor: '#ff1e38', offsetX: 0, offsetY: -116 }
    },
    {
      frame: 10,
      duration: 38,
      zoom: 1.22,
      hideOpponent: true,
      shake: [11, 10],
      sfx: 'finisher_splat',
      bloodBurst: 'halves',
      extraBloodFrames: [14],
      bloodDrip: true
    },
    {
      frame: 11,
      duration: 95,
      zoom: 1.15,
      hideOpponent: true,
      showFinishBanner: true,
      sfx: 'finisher_chord'
    }
  ];

  if (Array.isArray(finCfg?.stepDurations)) {
    for (let i = 0; i < steps.length && i < finCfg.stepDurations.length; i += 1) {
      steps[i].duration = Math.max(1, Math.round(Number(finCfg.stepDurations[i]) || steps[i].duration));
    }
  }

  return steps;
}

export function buildOhmaFinisherSteps(finCfg) {
  // Coreografía integrada de 12 frames (2 filas x 6 columnas, ~4.6s):
  // Fila 1 (F0..F5): Advance + Change of Scenery + Azote + Rival se levanta + Earth Scraper
  // Fila 2 (F6..F11): Advance + Flashing Steel: Smash (Impact 3f + sangre espalda) + Retirada + Cierre FATALITY
  const steps = [
    // Fila 1: Advance + Change of Scenery + Earth Scraper
    {
      frame: 0,
      duration: 20,
      zoom: 1.15,
      hideOpponent: true,
      snapToContact: true,
      introBanner: 'EJECUCIÓN DEL ASURA',
      darkFlash: 4,
      shake: [6, 6],
      steamBurst: 'crimson',
      sfx: 'ohma_advance_burst'
    },
    {
      frame: 1,
      duration: 20,
      zoom: 1.19,
      hideOpponent: true,
      shake: [6, 6],
      sfx: 'swing_heavy',
      spark: [46, -110, '#ef4444']
    },
    {
      frame: 2,
      duration: 26,
      zoom: 1.23,
      hideOpponent: true,
      hitstop: 8,
      hitFlash: [4, '#ff2442'],
      shake: [22, 16],
      sfx: 'ohma_slam',
      spawnCrater: true,
      dustBurst: 'slam',
      bloodBurst: 'slam'
    },
    {
      frame: 3,
      duration: 20,
      zoom: 1.18,
      hideOpponent: true,
      steamBurst: 'crimson'
    },
    {
      frame: 4,
      duration: 20,
      zoom: 1.17,
      hideOpponent: true,
      steamBurst: 'white'
    },
    {
      frame: 5,
      duration: 22,
      zoom: 1.22,
      hideOpponent: true,
      hitstop: 5,
      hitFlash: [3, '#fde047'],
      shake: [12, 9],
      sfx: 'ohma_earth_scraper',
      dustBurst: 'sweep',
      spark: [84, -18, '#fde047']
    },

    // Fila 2: Advance + Flashing Steel: Smash + Cierre
    {
      frame: 6,
      duration: 20,
      zoom: 1.25,
      zoomEnd: 1.32,
      hideOpponent: true,
      progressiveTremor: [1.8, 5.0],
      steamBurst: 'crimson',
      sfx: 'ohma_advance_burst'
    },
    {
      frame: 7,
      duration: 24,
      zoom: 1.34,
      hideOpponent: true,
      hitstop: 15,
      hitFlash: [6, '#dc2626'],
      shake: [28, 22],
      sfx: 'ohma_flashing_steel',
      bloodBurst: 'pierce_back',
      extraBloodFrames: [6, 13],
      impact: {
        type: 'ohma_smash',
        totalFrames: 3,
        accentColor: '#ff1e38',
        offsetX: 68,
        offsetY: -96
      }
    },
    {
      frame: 8,
      duration: 20,
      zoom: 1.26,
      hideOpponent: true,
      bloodDrip: 'ohma_arm'
    },
    {
      frame: 9,
      duration: 22,
      zoom: 1.22,
      hideOpponent: true,
      shake: [12, 9],
      bloodBurst: 'pierce_back',
      sfx: 'finisher_splat'
    },
    {
      frame: 10,
      duration: 22,
      zoom: 1.18,
      hideOpponent: true,
      spawnBloodPool: true,
      steamBurst: 'white'
    },
    {
      frame: 11,
      duration: 56,
      zoom: 1.15,
      hideOpponent: true,
      bloodDrip: 'ohma_fists',
      steamBurst: 'white',
      showFinishBanner: true,
      bannerTitle: 'FATALITY',
      sfx: 'finisher_chord'
    }
  ];

  if (Array.isArray(finCfg?.stepDurations)) {
    for (let i = 0; i < steps.length && i < finCfg.stepDurations.length; i += 1) {
      steps[i].duration = Math.max(1, Math.round(Number(finCfg.stepDurations[i]) || steps[i].duration));
    }
  }

  return steps;
}

export function buildWakatsukiFinisherSteps(finCfg) {
  // Coreografía integrada de 12 frames (2 filas x 6 columnas, ~4.85s):
  // Fila 1 (F0..F5): Tanqueo + Agarre muñeca + Sujeción cuello + Postura karate + Compresión máxima + BLAST CORE
  // Fila 2 (F6..F11): Perforación + Vuelo + Impacto muerto en suelo + Vapor + Sacude sangre + Pose FATALITY
  const steps = [
    // Fila 1: Tanqueo, Agarre, Compresión y Estallido
    {
      frame: 0,
      duration: 20,
      zoom: 1.14,
      hideOpponent: true,
      snapToContact: true,
      introBanner: 'BLAST CORE',
      darkFlash: 4,
      shake: [6, 5],
      spark: [18, -106, '#fde047'],
      sfx: 'wakatsuki_tank'
    },
    {
      frame: 1,
      duration: 18,
      zoom: 1.17,
      hideOpponent: true,
      sfx: 'finisher_grab'
    },
    {
      frame: 2,
      duration: 18,
      zoom: 1.2,
      hideOpponent: true,
      shake: [5, 5],
      sfx: 'hit_light'
    },
    {
      frame: 3,
      duration: 18,
      zoom: 1.24,
      hideOpponent: true
    },
    {
      frame: 4,
      duration: 30,
      zoom: 1.26,
      zoomEnd: 1.35,
      hideOpponent: true,
      progressiveTremor: [2.2, 6.8],
      steamBurst: 'white',
      sfx: 'wakatsuki_charge'
    },
    {
      frame: 5,
      duration: 26,
      zoom: 1.35,
      hideOpponent: true,
      hitstop: 16,
      hitFlash: [6, '#fde047'],
      shake: [30, 24],
      spawnCraterAtWinner: true,
      dustBurst: 'slam',
      spark: [74, -98, '#fde047'],
      sfx: 'wakatsuki_blast_core',
      impact: {
        type: 'wakatsuki_blast_core',
        totalFrames: 3,
        accentColor: '#fbbf24',
        offsetX: 74,
        offsetY: -98
      }
    },

    // Fila 2: Perforación, Vuelo y Victoria
    {
      frame: 6,
      duration: 22,
      zoom: 1.28,
      hideOpponent: true,
      shake: [16, 12],
      bloodBurst: 'pierce_back',
      extraBloodFrames: [7, 14],
      sfx: 'finisher_splat'
    },
    {
      frame: 7,
      duration: 22,
      zoom: 1.23,
      hideOpponent: true,
      shake: [8, 7],
      dustBurst: 'sweep',
      bloodBurst: 'pierce_back'
    },
    {
      frame: 8,
      duration: 22,
      zoom: 1.2,
      hideOpponent: true,
      shake: [12, 9],
      spawnBloodPool: true,
      dustBurst: 'slam',
      sfx: 'hit_heavy'
    },
    {
      frame: 9,
      duration: 20,
      zoom: 1.18,
      hideOpponent: true,
      steamBurst: 'white',
      bloodDrip: 'ohma_arm'
    },
    {
      frame: 10,
      duration: 20,
      zoom: 1.16,
      hideOpponent: true,
      steamBurst: 'white',
      bloodDrip: 'ohma_fists'
    },
    {
      frame: 11,
      duration: 56,
      zoom: 1.15,
      hideOpponent: true,
      steamBurst: 'white',
      bloodDrip: 'ohma_fists',
      showFinishBanner: true,
      bannerTitle: 'FATALITY',
      sfx: 'finisher_chord'
    }
  ];

  if (Array.isArray(finCfg?.stepDurations)) {
    for (let i = 0; i < steps.length && i < finCfg.stepDurations.length; i += 1) {
      steps[i].duration = Math.max(1, Math.round(Number(finCfg.stepDurations[i]) || steps[i].duration));
    }
  }

  return steps;
}

export function buildReiFinisherSteps(finCfg) {
  // Coreografía integrada de 16 frames (4x4, ~6.55s con contraste velocidad extrema vs. pausas dramáticas):
  // Fila 1 (F0..F3): Setup legible + Dash + Sunfire + Ráfaga a puntos vitales (muy rápidos)
  // Fila 2 (F4..F7): Thunderclap + Salto atrás + Carga sprinter tensa + Ignición anillos sónicos
  // Fila 3 (F8..F11): Haz relámpago ultra breve + Impacto cuello (Impact 3f + hitstop 16f) + Derrape detrás + Pausa anime línea roja
  // Fila 4 (F12..F15): Fuente sangre + Cabeza disparada/cayendo + Giro sobre charco + Pose serena FATALITY
  const steps = [
    // Fila 1: Setup & Sunfire
    {
      frame: 0,
      duration: 22,
      zoom: 1.14,
      hideOpponent: true,
      snapToContact: true,
      introBanner: 'LIGHTNING FLASH',
      darkFlash: 4,
      spark: [-82, -14, '#e0f2fe'],
      sfx: 'rei_charge'
    },
    {
      frame: 1,
      duration: 11,
      zoom: 1.17,
      hideOpponent: true,
      dustBurst: 'sweep',
      sfx: 'dash'
    },
    {
      frame: 2,
      duration: 14,
      zoom: 1.21,
      hideOpponent: true,
      shake: [8, 7],
      spark: [0, -104, '#e0f2fe'],
      sfx: 'rei_sunfire'
    },
    {
      frame: 3,
      duration: 15,
      zoom: 1.23,
      hideOpponent: true,
      shake: [10, 8],
      bloodBurst: 'rei_hit',
      sfx: 'finisher_hit'
    },

    // Fila 2: Thunderclap & Carga Sprinter
    {
      frame: 4,
      duration: 16,
      zoom: 1.24,
      hideOpponent: true,
      hitFlash: [3, '#e0f2fe'],
      shake: [11, 8],
      spark: [0, -118, '#fde047'],
      sfx: 'hit_heavy'
    },
    {
      frame: 5,
      duration: 12,
      zoom: 1.17,
      hideOpponent: true,
      sfx: 'jump'
    },
    {
      frame: 6,
      duration: 36,
      zoom: 1.24,
      zoomEnd: 1.33,
      hideOpponent: true,
      progressiveTremor: [1.6, 5.2],
      spark: [-110, -24, '#38bdf8'],
      sfx: 'rei_charge'
    },
    {
      frame: 7,
      duration: 14,
      zoom: 1.26,
      hideOpponent: true,
      hitFlash: [3, '#ffffff'],
      shake: [12, 8],
      steamBurst: 'white',
      sfx: 'dash'
    },

    // Fila 3: The Fastest Lightning Flash & Pausa Anime
    {
      frame: 8,
      duration: 5,
      zoom: 1.28,
      hideOpponent: true,
      shake: [8, 5]
    },
    {
      frame: 9,
      duration: 24,
      zoom: 1.34,
      hideOpponent: true,
      hitstop: 16,
      hitFlash: [5, '#e0f2fe'],
      shake: [26, 20],
      spark: [0, -116, '#38bdf8'],
      sfx: 'rei_lightning_flash',
      impact: {
        type: 'rei_lightning_flash',
        totalFrames: 3,
        accentColor: '#38bdf8',
        offsetX: 0,
        offsetY: -116
      }
    },
    {
      frame: 10,
      duration: 27,
      zoom: 1.22,
      hideOpponent: true,
      dustBurst: 'rei_skid',
      sfx: 'dash'
    },
    {
      frame: 11,
      duration: 52,
      zoom: 1.26,
      hideOpponent: true,
      hitFlash: [2, '#ef4444'],
      sfx: 'rei_delay_slash'
    },

    // Fila 4: Decapitación Retardada & Victoria
    {
      frame: 12,
      duration: 26,
      zoom: 1.24,
      hideOpponent: true,
      shake: [18, 14],
      bloodBurst: 'rei_fountain',
      extraBloodFrames: [6, 13, 20],
      sfx: 'rei_blood_burst'
    },
    {
      frame: 13,
      duration: 25,
      zoom: 1.2,
      hideOpponent: true,
      shake: [10, 8],
      bloodBurst: 'rei_fountain',
      sfx: 'finisher_splat'
    },
    {
      frame: 14,
      duration: 24,
      zoom: 1.17,
      hideOpponent: true,
      spawnBloodPoolAtCenter: true,
      shake: [8, 6],
      sfx: 'hit_heavy'
    },
    {
      frame: 15,
      duration: 70,
      zoom: 1.15,
      hideOpponent: true,
      showFinishBanner: true,
      bannerTitle: 'FATALITY',
      sfx: 'finisher_chord'
    }
  ];

  if (Array.isArray(finCfg?.stepDurations)) {
    for (let i = 0; i < steps.length && i < finCfg.stepDurations.length; i += 1) {
      steps[i].duration = Math.max(1, Math.round(Number(finCfg.stepDurations[i]) || steps[i].duration));
    }
  }

  return steps;
}

export function buildKanohFinisherSteps(finCfg) {
  // Coreografía integrada de 16 frames (4x4, ~6.7s):
  // Fila 1 (F0..F3): Formless (aura, esquive líquido, ráfaga látigo, golpe curvo)
  // Fila 2 (F4..F7): Cambio frío a Artes Marciales + Primer Dragon Shot (abdomen)
  // Fila 3 (F8..F11): Pausa de una pulgada + Ascending Dragon Shot (Impact 3f + cráter) + Explosión de cabeza
  // Fila 4 (F12..F15): Caída sobre charco + Pose icónica agachado con puño humeante + Pose FATALITY
  const steps = [
    // Fila 1: Formless (fluido y salvaje)
    {
      frame: 0,
      duration: 24,
      zoom: 1.14,
      hideOpponent: true,
      snapToContact: true,
      introBanner: 'DRAGON SHOT',
      darkFlash: 4,
      steamBurst: 'white',
      sfx: 'kanoh_formless_aura'
    },
    {
      frame: 1,
      duration: 14,
      zoom: 1.17,
      hideOpponent: true,
      sfx: 'dash'
    },
    {
      frame: 2,
      duration: 17,
      zoom: 1.21,
      hideOpponent: true,
      shake: [9, 7],
      spark: [66, -104, '#fde047'],
      sfx: 'kanoh_formless_whip'
    },
    {
      frame: 3,
      duration: 17,
      zoom: 1.23,
      hideOpponent: true,
      shake: [12, 9],
      bloodBurst: 'slam',
      sfx: 'finisher_hit'
    },

    // Fila 2: Cambio a Artes Marciales & Primer Dragon Shot (abdomen)
    {
      frame: 4,
      duration: 19,
      zoom: 1.25,
      hideOpponent: true,
      hitFlash: [2, '#ffffff'],
      sfx: 'kanoh_switch_cold'
    },
    {
      frame: 5,
      duration: 20,
      zoom: 1.28,
      hideOpponent: true
    },
    {
      frame: 6,
      duration: 23,
      zoom: 1.3,
      hideOpponent: true,
      hitstop: 10,
      hitFlash: [4, '#ffffff'],
      shake: [20, 15],
      bloodBurst: 'pierce_back',
      spark: [64, -90, '#ffffff'],
      sfx: 'kanoh_dragon_shot_gut'
    },
    {
      frame: 7,
      duration: 20,
      zoom: 1.24,
      hideOpponent: true,
      bloodDrip: 'ohma_arm'
    },

    // Fila 3: Pausa de Una Pulgada & Ascending Dragon Shot
    {
      frame: 8,
      duration: 35,
      zoom: 1.28,
      zoomEnd: 1.35,
      hideOpponent: true,
      progressiveTremor: [1.4, 4.4],
      sfx: 'kanoh_switch_cold'
    },
    {
      frame: 9,
      duration: 25,
      zoom: 1.36,
      hideOpponent: true,
      hitstop: 16,
      hitFlash: [6, '#ffffff'],
      shake: [30, 24],
      spawnCraterAtWinner: true,
      dustBurst: 'slam',
      spark: [54, -124, '#ffffff'],
      sfx: 'kanoh_dragon_shot_ascend',
      impact: {
        type: 'kanoh_dragon_shot',
        totalFrames: 3,
        accentColor: '#ef4444',
        offsetX: 54,
        offsetY: -124
      }
    },
    {
      frame: 10,
      duration: 24,
      zoom: 1.27,
      hideOpponent: true,
      shake: [18, 14],
      bloodBurst: 'kanoh_head_fountain',
      extraBloodFrames: [5, 11, 17],
      sfx: 'kanoh_head_burst'
    },
    {
      frame: 11,
      duration: 22,
      zoom: 1.22,
      hideOpponent: true,
      shake: [10, 8],
      bloodBurst: 'pierce_back',
      sfx: 'finisher_splat'
    },

    // Fila 4: Caída & Pose Icónica del Puño Humeante
    {
      frame: 12,
      duration: 24,
      zoom: 1.19,
      hideOpponent: true,
      spawnBloodPool: true,
      dustBurst: 'slam',
      shake: [12, 9],
      steamBurst: 'white',
      sfx: 'kanoh_steam_hiss'
    },
    {
      frame: 13,
      duration: 37,
      zoom: 1.21,
      hideOpponent: true,
      steamBurst: 'white'
    },
    {
      frame: 14,
      duration: 23,
      zoom: 1.17,
      hideOpponent: true,
      steamBurst: 'white'
    },
    {
      frame: 15,
      duration: 69,
      zoom: 1.15,
      hideOpponent: true,
      steamBurst: 'white',
      showFinishBanner: true,
      bannerTitle: 'FATALITY',
      sfx: 'finisher_chord'
    }
  ];

  if (Array.isArray(finCfg?.stepDurations)) {
    for (let i = 0; i < steps.length && i < finCfg.stepDurations.length; i += 1) {
      steps[i].duration = Math.max(1, Math.round(Number(finCfg.stepDurations[i]) || steps[i].duration));
    }
  }

  return steps;
}

export function buildGaolangFinisherSteps(finCfg) {
  // Coreografía integrada de 16 frames (4x4, ~6.4s):
  // Fila 1 (F0..F3): Banner GOD GLOW + Hitman + Esquive + Ráfaga Flash
  // Fila 2 (F4..F7): Combinación boxeo/Muay Thai + Patada circular + Clinch + Rodillazo explosivo
  // Fila 3 (F8..F11): Carga dorada + Impacto GOD GLOW (Impact 3f + cráter) + Explosión de cabeza + Lanzamiento
  // Fila 4 (F12..F15): Caída sobre charco + Retracción con vapor + Giro sereno + Pose FATALITY
  const steps = [
    // Fila 1: Hitman & Flash
    {
      frame: 0,
      duration: 22,
      zoom: 1.14,
      hideOpponent: true,
      snapToContact: true,
      introBanner: 'GOD GLOW',
      darkFlash: 4
    },
    {
      frame: 1,
      duration: 14,
      zoom: 1.17,
      hideOpponent: true,
      sfx: 'dash'
    },
    {
      frame: 2,
      duration: 15,
      zoom: 1.21,
      hideOpponent: true,
      shake: [8, 6],
      spark: [62, -110, '#fde047'],
      sfx: 'gaolang_flash'
    },
    {
      frame: 3,
      duration: 16,
      zoom: 1.23,
      hideOpponent: true,
      shake: [10, 8],
      bloodBurst: 'slam',
      sfx: 'finisher_hit'
    },

    // Fila 2: Boxeo / Muay Thai
    {
      frame: 4,
      duration: 16,
      zoom: 1.23,
      hideOpponent: true,
      shake: [9, 7],
      spark: [56, -112, '#fde047'],
      sfx: 'gaolang_muay_thai'
    },
    {
      frame: 5,
      duration: 18,
      zoom: 1.25,
      hideOpponent: true,
      hitFlash: [3, '#ffffff'],
      shake: [13, 10],
      spark: [64, -96, '#ffffff'],
      sfx: 'hit_heavy'
    },
    {
      frame: 6,
      duration: 15,
      zoom: 1.27,
      hideOpponent: true,
      sfx: 'finisher_grab'
    },
    {
      frame: 7,
      duration: 18,
      zoom: 1.29,
      hideOpponent: true,
      hitFlash: [3, '#ff2442'],
      shake: [14, 10],
      spark: [44, -108, '#fde047'],
      sfx: 'gaolang_muay_thai'
    },

    // Fila 3: Carga Dorada & God Glow
    {
      frame: 8,
      duration: 34,
      zoom: 1.26,
      zoomEnd: 1.35,
      hideOpponent: true,
      progressiveTremor: [1.6, 5.2],
      spark: [-24, -122, '#facc15'],
      sfx: 'gaolang_god_charge'
    },
    {
      frame: 9,
      duration: 25,
      zoom: 1.36,
      hideOpponent: true,
      hitstop: 16,
      hitFlash: [6, '#facc15'],
      shake: [30, 24],
      spawnCraterAtWinner: true,
      dustBurst: 'slam',
      spark: [68, -116, '#facc15'],
      sfx: 'gaolang_god_glow',
      impact: {
        type: 'gaolang_god_glow',
        totalFrames: 3,
        accentColor: '#facc15',
        offsetX: 68,
        offsetY: -116
      }
    },
    {
      frame: 10,
      duration: 24,
      zoom: 1.27,
      hideOpponent: true,
      shake: [18, 14],
      bloodBurst: 'kanoh_head_fountain',
      extraBloodFrames: [5, 11, 17],
      sfx: 'gaolang_head_burst'
    },
    {
      frame: 11,
      duration: 21,
      zoom: 1.22,
      hideOpponent: true,
      shake: [10, 8],
      bloodBurst: 'pierce_back',
      sfx: 'finisher_splat'
    },

    // Fila 4: Caída & Pose Final
    {
      frame: 12,
      duration: 23,
      zoom: 1.19,
      hideOpponent: true,
      spawnBloodPool: true,
      dustBurst: 'slam',
      shake: [11, 8],
      sfx: 'hit_heavy'
    },
    {
      frame: 13,
      duration: 26,
      zoom: 1.18,
      hideOpponent: true,
      steamBurst: 'white',
      sfx: 'kanoh_steam_hiss'
    },
    {
      frame: 14,
      duration: 23,
      zoom: 1.16,
      hideOpponent: true
    },
    {
      frame: 15,
      duration: 68,
      zoom: 1.15,
      hideOpponent: true,
      steamBurst: 'white',
      showFinishBanner: true,
      bannerTitle: 'FATALITY',
      sfx: 'finisher_chord'
    }
  ];

  if (Array.isArray(finCfg?.stepDurations)) {
    for (let i = 0; i < steps.length && i < finCfg.stepDurations.length; i += 1) {
      steps[i].duration = Math.max(1, Math.round(Number(finCfg.stepDurations[i]) || steps[i].duration));
    }
  }

  return steps;
}

export function buildMeguroFinisherSteps(finCfg) {
  // Coreografía integrada de 16 frames (4x4, ~6.3s):
  // Fila 1 (F0..F3): Banner THE CRYING MAN + Guardia feral + Absorción en éxtasis + Embestida + Agarre
  // Fila 2 (F4..F7): Proyección de Judo + Azote agrietando el piso + Montada + Estrangulación psicótica
  // Fila 3 (F8..F11): Puño alzado + Primer smash + Puño ensangrentado + Estallido de cráneo (Impact 3f + cráter + fuente)
  // Fila 4 (F12..F15): Jadeo sobre cráter + Desmonte + Incorporación feral + Pose llorando sangre FATALITY
  const steps = [
    // Fila 1: Guardia feral, dolor en éxtasis y agarre
    {
      frame: 0,
      duration: 22,
      zoom: 1.14,
      hideOpponent: true,
      snapToContact: true,
      introBanner: 'THE CRYING MAN',
      darkFlash: 4,
      sfx: 'meguro_laugh'
    },
    {
      frame: 1,
      duration: 18,
      zoom: 1.17,
      hideOpponent: true,
      shake: [6, 5],
      spark: [12, -110, '#fde047'],
      sfx: 'hit_light'
    },
    {
      frame: 2,
      duration: 14,
      zoom: 1.2,
      hideOpponent: true,
      sfx: 'dash'
    },
    {
      frame: 3,
      duration: 16,
      zoom: 1.22,
      hideOpponent: true,
      shake: [7, 5],
      sfx: 'finisher_grab'
    },

    // Fila 2: Proyección de Judo, azote y montada
    {
      frame: 4,
      duration: 18,
      zoom: 1.24,
      hideOpponent: true,
      shake: [8, 6],
      sfx: 'meguro_throw'
    },
    {
      frame: 5,
      duration: 24,
      zoom: 1.26,
      hideOpponent: true,
      hitstop: 8,
      hitFlash: [4, '#ff2442'],
      shake: [22, 16],
      spawnCrater: true,
      dustBurst: 'slam',
      bloodBurst: 'slam',
      sfx: 'meguro_slam'
    },
    {
      frame: 6,
      duration: 18,
      zoom: 1.27,
      hideOpponent: true,
      shake: [7, 5],
      sfx: 'hit_light'
    },
    {
      frame: 7,
      duration: 20,
      zoom: 1.29,
      hideOpponent: true,
      progressiveTremor: [1.5, 4.0],
      sfx: 'meguro_laugh'
    },

    // Fila 3: Ground-and-Pound y estallido de cráneo
    {
      frame: 8,
      duration: 18,
      zoom: 1.3,
      hideOpponent: true
    },
    {
      frame: 9,
      duration: 22,
      zoom: 1.32,
      hideOpponent: true,
      hitstop: 9,
      hitFlash: [4, '#ef4444'],
      shake: [20, 15],
      bloodBurst: 'slam',
      dustBurst: 'slam',
      sfx: 'meguro_smash'
    },
    {
      frame: 10,
      duration: 20,
      zoom: 1.33,
      hideOpponent: true,
      bloodDrip: 'ohma_arm',
      sfx: 'meguro_laugh'
    },
    {
      frame: 11,
      duration: 26,
      zoom: 1.36,
      hideOpponent: true,
      hitstop: 16,
      hitFlash: [6, '#b91c1c'],
      shake: [30, 24],
      spawnCraterAtWinner: true,
      dustBurst: 'slam',
      bloodBurst: 'kanoh_head_fountain',
      extraBloodFrames: [5, 11, 17],
      sfx: 'meguro_crush',
      impact: {
        type: 'meguro_crush',
        totalFrames: 3,
        accentColor: '#b91c1c',
        offsetX: 64,
        offsetY: -28
      }
    },

    // Fila 4: Jadeo y pose final llorando sangre
    {
      frame: 12,
      duration: 24,
      zoom: 1.24,
      hideOpponent: true,
      spawnBloodPool: true,
      bloodDrip: 'ohma_fists'
    },
    {
      frame: 13,
      duration: 20,
      zoom: 1.2,
      hideOpponent: true
    },
    {
      frame: 14,
      duration: 22,
      zoom: 1.18,
      hideOpponent: true,
      sfx: 'meguro_laugh'
    },
    {
      frame: 15,
      duration: 68,
      zoom: 1.15,
      hideOpponent: true,
      bloodDrip: 'ohma_fists',
      showFinishBanner: true,
      bannerTitle: 'FATALITY',
      sfx: 'finisher_chord'
    }
  ];

  if (Array.isArray(finCfg?.stepDurations)) {
    for (let i = 0; i < steps.length && i < finCfg.stepDurations.length; i += 1) {
      steps[i].duration = Math.max(1, Math.round(Number(finCfg.stepDurations[i]) || steps[i].duration));
    }
  }

  return steps;
}

const CHOREOGRAPHY_REGISTRY = Object.freeze({
  raian: buildRaianFinisherSteps,
  raian_kure: buildRaianFinisherSteps,
  ohma: buildOhmaFinisherSteps,
  ohma_asura: buildOhmaFinisherSteps,
  wakatsuki: buildWakatsukiFinisherSteps,
  wakatsuki_blast_core: buildWakatsukiFinisherSteps,
  rei: buildReiFinisherSteps,
  rei_lightning_flash: buildReiFinisherSteps,
  agito: buildKanohFinisherSteps,
  kanoh: buildKanohFinisherSteps,
  kanoh_dragon_shot: buildKanohFinisherSteps,
  gaolang: buildGaolangFinisherSteps,
  gaolang_god_glow: buildGaolangFinisherSteps,
  meguro: buildMeguroFinisherSteps,
  meguro_crying_man: buildMeguroFinisherSteps
});

export function buildModularFinisherSteps(winnerConfig, finCfg) {
  if (Array.isArray(finCfg?.steps) && finCfg.steps.length > 0) {
    return finCfg.steps;
  }

  const key = String(finCfg?.choreography || winnerConfig?.id || 'raian').toLowerCase();
  const builder = CHOREOGRAPHY_REGISTRY[key] || buildRaianFinisherSteps;
  return builder(finCfg);
}
