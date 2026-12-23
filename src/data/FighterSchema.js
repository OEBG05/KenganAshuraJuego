import { getArchetype } from '../config/archetypes.js';

const DEFAULT_HURTBOXES = Object.freeze({
  standing: { offsetX: -28, offsetY: -132, width: 56, height: 132 },
  crouching: { offsetX: -32, offsetY: -88, width: 64, height: 88 },
  airborne: { offsetX: -28, offsetY: -118, width: 56, height: 118 },
  pushbox: { offsetX: -24, offsetY: -118, width: 48, height: 118 }
});

const DEFAULT_COLORS = Object.freeze({
  primary: '#374151',
  secondary: '#dc2626',
  skin: '#e5b899',
  accent: '#f59e0b',
  aura: '#ef4444'
});

function cloneBox(box, fallback) {
  const src = box && typeof box === 'object' ? box : fallback;
  return {
    offsetX: Number(src.offsetX ?? fallback.offsetX),
    offsetY: Number(src.offsetY ?? fallback.offsetY),
    width: Math.max(8, Number(src.width ?? fallback.width)),
    height: Math.max(8, Number(src.height ?? fallback.height))
  };
}

function normalizeAttack(key, raw) {
  if (!raw || typeof raw !== 'object') {
    throw new Error(`Ataque inválido "${key}"`);
  }

  const startup = Math.max(1, Math.round(Number(raw.startup ?? 6)));
  const active = Math.max(1, Math.round(Number(raw.active ?? 4)));
  const recovery = Math.max(1, Math.round(Number(raw.recovery ?? 10)));

  const hitbox = raw.hitbox
    ? cloneBox(raw.hitbox, { offsetX: 16, offsetY: -108, width: 64, height: 36 })
    : { offsetX: 16, offsetY: -108, width: 64, height: 36 };

  const knockback = raw.knockback && typeof raw.knockback === 'object'
    ? { x: Number(raw.knockback.x ?? 6), y: Number(raw.knockback.y ?? 0) }
    : { x: 6, y: 0 };

  const movement = raw.movement && typeof raw.movement === 'object'
    ? {
        startFrame: Math.max(0, Math.round(Number(raw.movement.startFrame ?? 0))),
        endFrame: Math.max(1, Math.round(Number(raw.movement.endFrame ?? startup + active))),
        vx: Number(raw.movement.vx ?? 0),
        vy: Number(raw.movement.vy ?? 0)
      }
    : null;

  const superArmor = raw.superArmor && typeof raw.superArmor === 'object'
    ? {
        startFrame: Math.max(0, Math.round(Number(raw.superArmor.startFrame ?? 0))),
        endFrame: Math.max(1, Math.round(Number(raw.superArmor.endFrame ?? startup + active))),
        maxHits: Math.max(1, Math.round(Number(raw.superArmor.maxHits ?? 1))),
        damageScale: Math.max(0, Math.min(1, Number(raw.superArmor.damageScale ?? 0.5)))
      }
    : null;

  const multiHit = raw.multiHit && typeof raw.multiHit === 'object'
    ? {
        hits: Math.max(1, Math.round(Number(raw.multiHit.hits ?? 1))),
        interval: Math.max(1, Math.round(Number(raw.multiHit.interval ?? 4)))
      }
    : null;

  return {
    key,
    name: String(raw.name || key),
    type: String(raw.type || 'strike'),
    startup,
    active,
    recovery,
    damage: Math.max(0, Number(raw.damage ?? 50)),
    chipDamage: Math.max(0, Number(raw.chipDamage ?? 5)),
    hitstun: Math.max(1, Math.round(Number(raw.hitstun ?? 14))),
    blockstun: Math.max(0, Math.round(Number(raw.blockstun ?? 10))),
    hitstop: Math.max(0, Math.round(Number(raw.hitstop ?? 5))),
    meterGain: Math.max(0, Number(raw.meterGain ?? 6)),
    meterCost: Math.max(0, Number(raw.meterCost ?? 0)),
    knockdown: Boolean(raw.knockdown),
    knockback,
    hitbox,
    movement,
    superArmor,
    multiHit,
    cancelInto: Array.isArray(raw.cancelInto) ? raw.cancelInto.map(String) : [],
    animation: String(raw.animation || key)
  };
}

function normalizeVisualEffects(rawVfx, rawVisuals, fallbackName) {
  const vfx = rawVfx && typeof rawVfx === 'object' ? rawVfx : {};
  const legacy = rawVisuals && typeof rawVisuals === 'object' ? rawVisuals : {};

  const baseColor = String(vfx.aura?.color || legacy.auraColor || '#ef4444');
  const rawTint = vfx.spriteTint && typeof vfx.spriteTint === 'object' ? vfx.spriteTint : {};
  const rawAura = vfx.aura && typeof vfx.aura === 'object' ? vfx.aura : {};
  const rawAfter = vfx.afterimages && typeof vfx.afterimages === 'object' ? vfx.afterimages : {};
  const rawParticles = vfx.particles && typeof vfx.particles === 'object' ? vfx.particles : {};

  return {
    callout: String(vfx.callout || legacy.callout || fallbackName || 'ACTIVO!'),
    aura: {
      enabled: rawAura.enabled !== false,
      color: baseColor,
      secondaryColor: String(rawAura.secondaryColor || baseColor),
      glowBlur: Math.max(0, Number(rawAura.glowBlur ?? 18)),
      pulseSpeed: Math.max(0.02, Number(rawAura.pulseSpeed ?? 0.2)),
      intensity: Math.max(0, Math.min(1.5, Number(rawAura.intensity ?? 0.85)))
    },
    spriteTint: {
      enabled: rawTint.enabled !== undefined ? Boolean(rawTint.enabled) : Boolean(legacy.bodyTint),
      color: String(rawTint.color || baseColor),
      opacity: Math.max(0, Math.min(0.85, Number(rawTint.opacity ?? 0.24)))
    },
    afterimages: {
      enabled: rawAfter.enabled !== undefined ? Boolean(rawAfter.enabled) : Boolean(legacy.afterimage),
      color: String(rawAfter.color || baseColor),
      opacity: Math.max(0.05, Math.min(0.9, Number(rawAfter.opacity ?? 0.45))),
      lifetimeFrames: Math.max(3, Math.round(Number(rawAfter.lifetimeFrames ?? 12))),
      intervalFrames: Math.max(1, Math.round(Number(rawAfter.intervalFrames ?? 2))),
      onDash: rawAfter.onDash !== false,
      onAttack: rawAfter.onAttack !== false,
      onMove: Boolean(rawAfter.onMove)
    },
    particles: {
      enabled: Boolean(rawParticles.enabled),
      style: String(rawParticles.style || 'steam'),
      color: String(rawParticles.color || baseColor),
      secondaryColor: String(rawParticles.secondaryColor || '#fca5a5'),
      spawnPerFrame: Math.max(0, Math.min(6, Number(rawParticles.spawnPerFrame ?? 2))),
      riseSpeedMin: Math.max(0.2, Number(rawParticles.riseSpeedMin ?? 1.3)),
      riseSpeedMax: Math.max(0.5, Number(rawParticles.riseSpeedMax ?? 3.1)),
      sizeMin: Math.max(1, Number(rawParticles.sizeMin ?? 3)),
      sizeMax: Math.max(2, Number(rawParticles.sizeMax ?? 8.5)),
      sway: Math.max(0, Number(rawParticles.sway ?? 0.9)),
      lifetimeFrames: Math.max(8, Math.round(Number(rawParticles.lifetimeFrames ?? 28)))
    }
  };
}

function normalizeSpecialState(raw, idx) {
  const fallbackName = String(raw.name || `Estado Especial ${idx + 1}`);
  const visualEffects = normalizeVisualEffects(raw.visualEffects, raw.visuals, fallbackName);

  return {
    id: String(raw.id || `state_${idx}`),
    name: fallbackName,
    type: String(raw.type || 'transformation'),
    meterCost: Math.max(0, Number(raw.meterCost ?? 30)),
    duration: Math.max(0.5, Number(raw.duration ?? 5)),
    cooldown: Math.max(0, Number(raw.cooldown ?? 1.5)),
    meterDrainPerSec: Math.max(0, Number(raw.meterDrainPerSec ?? 0)),
    hpDrainPerSec: Math.max(0, Number(raw.hpDrainPerSec ?? 0)),
    minHpThreshold: Math.max(1, Number(raw.minHpThreshold ?? 1)),
    activationFrames: Math.max(1, Math.round(Number(raw.activationFrames ?? 12))),
    armorHits: Math.max(0, Math.round(Number(raw.armorHits ?? (raw.type === 'superArmor' ? 2 : 0)))),
    stanceId: raw.stanceId ? String(raw.stanceId) : null,
    modifiers: {
      damageMultiplier: Number(raw.modifiers?.damageMultiplier ?? 1),
      damageTakenMultiplier: Number(raw.modifiers?.damageTakenMultiplier ?? 1),
      speedMultiplier: Number(raw.modifiers?.speedMultiplier ?? 1),
      dashSpeedMultiplier: Number(raw.modifiers?.dashSpeedMultiplier ?? 1),
      startupMultiplier: Number(raw.modifiers?.startupMultiplier ?? 1),
      recoveryMultiplier: Number(raw.modifiers?.recoveryMultiplier ?? 1)
    },
    attackOverrides: raw.attackOverrides && typeof raw.attackOverrides === 'object'
      ? Object.fromEntries(
          Object.entries(raw.attackOverrides).map(([k, v]) => [k, normalizeAttack(k, v)])
        )
      : null,
    visualEffects,
    visuals: {
      auraColor: visualEffects.aura.color,
      bodyTint: raw.visuals?.bodyTint ? String(raw.visuals.bodyTint) : null,
      afterimage: visualEffects.afterimages.enabled,
      callout: visualEffects.callout
    }
  };
}

function normalizeStances(rawStances) {
  if (!rawStances || typeof rawStances !== 'object') {
    return null;
  }
  const normalized = {};
  for (const [stanceId, stance] of Object.entries(rawStances)) {
    normalized[stanceId] = {
      id: stanceId,
      name: String(stance.name || stanceId),
      statMultipliers: stance.statMultipliers && typeof stance.statMultipliers === 'object'
        ? { ...stance.statMultipliers }
        : {},
      attacks: stance.attacks && typeof stance.attacks === 'object'
        ? Object.fromEntries(
            Object.entries(stance.attacks).map(([k, v]) => [k, normalizeAttack(k, v)])
          )
        : {}
    };
  }
  return normalized;
}

export function normalizeFighterData(raw, sourceFile = 'unknown.json') {
  if (!raw || typeof raw !== 'object') {
    throw new Error(`${sourceFile}: El archivo no contiene un objeto JSON válido.`);
  }
  if (!raw.id || !raw.name) {
    throw new Error(`${sourceFile}: Faltan campos obligatorios ("id" o "name").`);
  }
  if (!raw.attacks || typeof raw.attacks !== 'object' || !raw.attacks.light) {
    throw new Error(`${sourceFile}: Debe definir "attacks" con al menos un ataque "light".`);
  }

  const archetype = getArchetype(raw.archetype);
  const stats = {
    ...archetype.defaultStats,
    ...(raw.stats && typeof raw.stats === 'object' ? raw.stats : {})
  };

  const hurtboxes = {
    standing: cloneBox(raw.hurtboxes?.standing, DEFAULT_HURTBOXES.standing),
    crouching: cloneBox(raw.hurtboxes?.crouching, DEFAULT_HURTBOXES.crouching),
    airborne: cloneBox(raw.hurtboxes?.airborne, DEFAULT_HURTBOXES.airborne),
    pushbox: cloneBox(raw.hurtboxes?.pushbox, DEFAULT_HURTBOXES.pushbox)
  };

  const rawRender = raw.render && typeof raw.render === 'object' ? raw.render : {};
  const rawSprite = rawRender.sprite && typeof rawRender.sprite === 'object' ? rawRender.sprite : {};

  const render = {
    mode: String(rawRender.mode || 'auto'),
    dimensions: {
      width: Math.max(24, Number(rawRender.dimensions?.width ?? hurtboxes.standing.width)),
      height: Math.max(48, Number(rawRender.dimensions?.height ?? hurtboxes.standing.height))
    },
    colors: {
      ...DEFAULT_COLORS,
      ...(rawRender.colors && typeof rawRender.colors === 'object' ? rawRender.colors : {})
    },
    sprite: {
      sheet: rawSprite.sheet ? String(rawSprite.sheet) : null,
      extraSheets:
        rawSprite.extraSheets && typeof rawSprite.extraSheets === 'object'
          ? Object.fromEntries(
              Object.entries(rawSprite.extraSheets)
                .filter(([, v]) => Boolean(v))
                .map(([k, v]) => [String(k), String(v)])
            )
          : {},
      chromaKey: String(rawSprite.chromaKey || '#00FF00'),
      chromaTolerance: Math.max(0, Number(rawSprite.chromaTolerance ?? 70)),
      chromaFeather: Math.max(0, Number(rawSprite.chromaFeather ?? 22)),
      despill: rawSprite.despill !== false,
      scale: Math.max(0.25, Number(rawSprite.scale ?? 1.75)),
      defaultFacing: rawSprite.defaultFacing === -1 ? -1 : 1,
      anchor: {
        x: Number(rawSprite.anchor?.x ?? 0.5),
        y: Number(rawSprite.anchor?.y ?? 1)
      },
      frames: rawSprite.frames && typeof rawSprite.frames === 'object' ? rawSprite.frames : {}
    }
  };

  const attacks = {};
  for (const [key, attackRaw] of Object.entries(raw.attacks)) {
    attacks[key] = normalizeAttack(key, attackRaw);
  }

  const specialStates = Array.isArray(raw.specialStates)
    ? raw.specialStates.map((st, i) => normalizeSpecialState(st, i))
    : [];

  const audio = raw.audio && typeof raw.audio === 'object'
    ? {
        enabled: raw.audio.enabled !== false,
        profile: String(raw.audio.profile || 'hyakkimaru_blade'),
        volume: Math.max(0, Math.min(1.5, Number(raw.audio.volume ?? 1))),
        cues: raw.audio.cues && typeof raw.audio.cues === 'object' ? { ...raw.audio.cues } : {}
      }
    : null;

  return {
    sourceFile,
    id: String(raw.id),
    name: String(raw.name),
    epithet: String(raw.epithet || ''),
    archetype: archetype.id,
    subStyle: String(raw.subStyle || archetype.labelEs),
    affiliation: String(raw.affiliation || 'Asociación Kengan'),
    bio: String(raw.bio || ''),
    stats,
    hurtboxes,
    render,
    audio,
    attacks,
    specialStates,
    stances: normalizeStances(raw.stances),
    defaultStance: raw.defaultStance ? String(raw.defaultStance) : null
  };
}
