export const ARCHETYPES = Object.freeze({
  Balanced: Object.freeze({
    id: 'Balanced',
    name: 'Balanced',
    labelEs: 'Equilibrado',
    color: '#3b82f6',
    badgeBg: 'rgba(59, 130, 246, 0.2)',
    description: 'Versátil en todas las distancias; combina golpes precisos, movilidad sólida y estados de transformación.',
    defaultStats: {
      maxHp: 1000,
      walkSpeed: 5.0,
      backWalkSpeed: 4.0,
      dashSpeed: 12.0,
      dashDuration: 13,
      jumpForce: 18.0,
      weight: 1.0,
      meterGainMultiplier: 1.0
    },
    modifiers: {
      armorDamageReduction: 0.6,
      throwRangeMultiplier: 1.0,
      throwDamageMultiplier: 1.0,
      allowHitCancel: true,
      stanceSwapCooldown: 1.5,
      comboScalingFloor: 0.35
    },
    aiProfile: {
      aggression: 0.62,
      preferredRange: 105,
      blockChance: 0.38,
      throwTendency: 0.16,
      specialStateThreshold: 40
    }
  }),

  Heavyweight: Object.freeze({
    id: 'Heavyweight',
    name: 'Heavyweight',
    labelEs: 'Peso Pesado',
    color: '#f59e0b',
    badgeBg: 'rgba(245, 158, 11, 0.2)',
    description: 'Gran reserva de vida y ataques devastadores con Super Armor capaz de absorber impactos sin interrumpirse.',
    defaultStats: {
      maxHp: 1250,
      walkSpeed: 3.8,
      backWalkSpeed: 3.1,
      dashSpeed: 9.6,
      dashDuration: 14,
      jumpForce: 16.5,
      weight: 1.4,
      meterGainMultiplier: 1.0
    },
    modifiers: {
      armorDamageReduction: 0.48,
      throwRangeMultiplier: 1.08,
      throwDamageMultiplier: 1.15,
      allowHitCancel: true,
      stanceSwapCooldown: 1.8,
      comboScalingFloor: 0.42
    },
    aiProfile: {
      aggression: 0.56,
      preferredRange: 112,
      blockChance: 0.32,
      throwTendency: 0.2,
      specialStateThreshold: 45
    }
  }),

  Rushdown: Object.freeze({
    id: 'Rushdown',
    name: 'Rushdown',
    labelEs: 'Presión Veloz',
    color: '#06b6d4',
    badgeBg: 'rgba(6, 182, 212, 0.2)',
    description: 'Movilidad explosiva y ataques de arranque ultra rápido enfocados en presión constante y combos encadenados.',
    defaultStats: {
      maxHp: 890,
      walkSpeed: 7.2,
      backWalkSpeed: 6.0,
      dashSpeed: 16.8,
      dashDuration: 11,
      jumpForce: 19.5,
      weight: 0.85,
      meterGainMultiplier: 1.1
    },
    modifiers: {
      armorDamageReduction: 0.65,
      throwRangeMultiplier: 0.96,
      throwDamageMultiplier: 0.95,
      allowHitCancel: true,
      stanceSwapCooldown: 1.2,
      comboScalingFloor: 0.32
    },
    aiProfile: {
      aggression: 0.84,
      preferredRange: 88,
      blockChance: 0.24,
      throwTendency: 0.14,
      specialStateThreshold: 38
    }
  }),

  Grappler: Object.freeze({
    id: 'Grappler',
    name: 'Grappler',
    labelEs: 'Agarre / Presa',
    color: '#10b981',
    badgeBg: 'rgba(16, 185, 129, 0.2)',
    description: 'Especialista en distancia corta con agarres imbloqueables de mayor alcance y daño brutal.',
    defaultStats: {
      maxHp: 1180,
      walkSpeed: 4.1,
      backWalkSpeed: 3.3,
      dashSpeed: 10.4,
      dashDuration: 13,
      jumpForce: 16.8,
      weight: 1.3,
      meterGainMultiplier: 1.05
    },
    modifiers: {
      armorDamageReduction: 0.55,
      throwRangeMultiplier: 1.32,
      throwDamageMultiplier: 1.28,
      allowHitCancel: true,
      stanceSwapCooldown: 1.6,
      comboScalingFloor: 0.4
    },
    aiProfile: {
      aggression: 0.66,
      preferredRange: 72,
      blockChance: 0.36,
      throwTendency: 0.42,
      specialStateThreshold: 40
    }
  }),

  Stance: Object.freeze({
    id: 'Stance',
    name: 'Stance',
    labelEs: 'Cambio de Guardia',
    color: '#a855f7',
    badgeBg: 'rgba(168, 85, 247, 0.2)',
    description: 'Maestro técnico que alterna entre múltiples posturas de combate modificando sus estadísticas y movimientos.',
    defaultStats: {
      maxHp: 980,
      walkSpeed: 5.4,
      backWalkSpeed: 4.5,
      dashSpeed: 12.6,
      dashDuration: 12,
      jumpForce: 18.2,
      weight: 0.98,
      meterGainMultiplier: 1.08
    },
    modifiers: {
      armorDamageReduction: 0.6,
      throwRangeMultiplier: 1.04,
      throwDamageMultiplier: 1.02,
      allowHitCancel: true,
      stanceSwapCooldown: 0.8,
      comboScalingFloor: 0.36
    },
    aiProfile: {
      aggression: 0.64,
      preferredRange: 100,
      blockChance: 0.42,
      throwTendency: 0.18,
      specialStateThreshold: 30
    }
  })
});

export const ARCHETYPE_KEYS = Object.freeze(Object.keys(ARCHETYPES));

export function getArchetype(name) {
  if (name && Object.prototype.hasOwnProperty.call(ARCHETYPES, name)) {
    return ARCHETYPES[name];
  }
  return ARCHETYPES.Balanced;
}
