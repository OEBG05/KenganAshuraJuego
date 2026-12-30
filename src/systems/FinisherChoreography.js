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

const CHOREOGRAPHY_REGISTRY = Object.freeze({
  raian: buildRaianFinisherSteps,
  raian_kure: buildRaianFinisherSteps,
  ohma: buildOhmaFinisherSteps,
  ohma_asura: buildOhmaFinisherSteps
});

export function buildModularFinisherSteps(winnerConfig, finCfg) {
  if (Array.isArray(finCfg?.steps) && finCfg.steps.length > 0) {
    return finCfg.steps;
  }

  const key = String(finCfg?.choreography || winnerConfig?.id || 'raian').toLowerCase();
  const builder = CHOREOGRAPHY_REGISTRY[key] || buildRaianFinisherSteps;
  return builder(finCfg);
}
