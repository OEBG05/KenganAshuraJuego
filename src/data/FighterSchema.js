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

  const defaultCancels =
    key === 'crouch_light'
      ? ['crouch_heavy', 'heavy', 'special', 'super']
      : key === 'crouch_heavy'
        ? ['special', 'super']
        : [];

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
    cancelInto: Array.isArray(raw.cancelInto) ? raw.cancelInto.map(String) : defaultCancels,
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

function deriveDefaultAirAttack(key, baseAttack) {
  const isHeavy = key === 'heavy_air';
  const hits = baseAttack?.multiHit?.hits ?? 1;
  const baseTotal = Math.max(24, (baseAttack?.damage ?? (isHeavy ? 110 : 50)) * hits);
  const baseBox = baseAttack?.hitbox || { offsetX: 16, offsetY: -116, width: isHeavy ? 96 : 80, height: 48 };

  if (isHeavy) {
    return normalizeAttack('heavy_air', {
      name: `${baseAttack?.name || 'Ataque Pesado'} (Aéreo)`,
      type: 'strike',
      startup: Math.max(6, Math.min(9, (baseAttack?.startup ?? 8) - 1)),
      active: 8,
      recovery: 13,
      damage: Math.max(40, Math.round(baseTotal * 0.85)),
      chipDamage: Math.max(6, Math.round((baseAttack?.chipDamage ?? 10) * 0.85)),
      hitstun: 20,
      blockstun: 14,
      hitstop: 7,
      meterGain: Math.max(8, Math.round((baseAttack?.meterGain ?? 10) * 0.9)),
      meterCost: 0,
      knockdown: false,
      knockback: { x: 7.4, y: 0 },
      hitbox: {
        offsetX: Math.max(10, baseBox.offsetX - 2),
        offsetY: -94,
        width: Math.max(88, Math.round(baseBox.width * 0.98)),
        height: 76
      },
      cancelInto: [],
      animation: 'heavy_air'
    });
  }

  return normalizeAttack('light_air', {
    name: `${baseAttack?.name || 'Ataque Ligero'} (Aéreo)`,
    type: 'strike',
    startup: Math.max(4, Math.min(6, baseAttack?.startup ?? 5)),
    active: 7,
    recovery: 10,
    damage: Math.max(18, Math.round(baseTotal * 0.85)),
    chipDamage: Math.max(3, Math.round((baseAttack?.chipDamage ?? 6) * 0.85)),
    hitstun: 16,
    blockstun: 11,
    hitstop: 4,
    meterGain: Math.max(5, Math.round((baseAttack?.meterGain ?? 7) * 0.85)),
    meterCost: 0,
    knockdown: false,
    knockback: { x: 4.8, y: 0 },
    hitbox: {
      offsetX: Math.max(10, baseBox.offsetX - 2),
      offsetY: -88,
      width: Math.max(76, Math.round(baseBox.width * 0.96)),
      height: 68
    },
    cancelInto: [],
    animation: 'light_air'
  });
}

function withEntrySheet(rect, entry) {
  if (!rect || typeof rect !== 'object') return null;
  if (entry?.sheet && !rect.sheet) {
    return { ...rect, sheet: entry.sheet };
  }
  return { ...rect };
}

function normalizeSpriteFrames(rawFrames) {
  const frames = rawFrames && typeof rawFrames === 'object' ? { ...rawFrames } : {};

  const idle0 = withEntrySheet(frames.idle?.rects?.[0], frames.idle);
  const crouch0 = withEntrySheet(frames.crouch?.rects?.[0], frames.crouch);
  const blockRects = Array.isArray(frames.block?.rects)
    ? frames.block.rects.map((r) => withEntrySheet(r, frames.block)).filter(Boolean)
    : [];

  if (!frames.parry) {
    const super0 = withEntrySheet(frames.super?.rects?.[0], frames.super);
    if (super0 && super0.sheet && super0.sheet !== 'main') {
      const follow = blockRects[blockRects.length - 1] || super0;
      frames.parry = { fps: 14, loop: false, rects: [super0, follow] };
    } else if (blockRects.length > 0) {
      const lead = blockRects[blockRects.length - 1];
      const follow = blockRects[0];
      frames.parry = { fps: 14, loop: false, rects: [lead, follow] };
    } else if (idle0) {
      frames.parry = { fps: 12, loop: false, rects: [idle0] };
    }
  }

  if (!frames.crouch_block && crouch0) {
    frames.crouch_block = { fps: 8, loop: true, rects: [crouch0] };
  }

  if (!frames.jump_land && (crouch0 || idle0)) {
    frames.jump_land = {
      fps: 16,
      loop: false,
      rects: [crouch0 || idle0, idle0 || crouch0].filter(Boolean)
    };
  }

  if (!frames.crouch_light && frames.light?.rects?.length) {
    const lightMid = withEntrySheet(
      frames.light.rects[Math.min(1, frames.light.rects.length - 1)],
      frames.light
    );
    frames.crouch_light = {
      fps: 24,
      loop: false,
      rects: [crouch0 || lightMid, lightMid, lightMid, crouch0 || lightMid].filter(Boolean)
    };
  }

  if (!frames.crouch_heavy && frames.heavy?.rects?.length) {
    const heavyMid = withEntrySheet(
      frames.heavy.rects[Math.min(2, frames.heavy.rects.length - 1)],
      frames.heavy
    );
    frames.crouch_heavy = {
      fps: 14,
      loop: false,
      rects: [crouch0 || heavyMid, heavyMid, heavyMid, crouch0 || heavyMid].filter(Boolean)
    };
  }

  return frames;
}

function normalizeFinisherRect(rect, defaultSheet) {
  if (!rect || typeof rect !== 'object') return null;
  const out = {
    sheet: String(rect.sheet || defaultSheet || 'sheetC'),
    x: Math.round(Number(rect.x ?? 0)),
    y: Math.round(Number(rect.y ?? 0)),
    width: Math.max(1, Math.round(Number(rect.width ?? 96))),
    height: Math.max(1, Math.round(Number(rect.height ?? 96)))
  };
  if (rect.scale !== undefined) out.scale = Number(rect.scale);
  if (rect.anchorX !== undefined) out.anchorX = Number(rect.anchorX);
  if (rect.anchorY !== undefined) out.anchorY = Number(rect.anchorY);
  if (rect.offsetX !== undefined) out.offsetX = Number(rect.offsetX);
  if (rect.offsetY !== undefined) out.offsetY = Number(rect.offsetY);
  if (Array.isArray(rect.maskOut) && rect.maskOut.length > 0) {
    out.maskOut = rect.maskOut.map((m) => ({
      x: Math.round(Number(m.x ?? 0)),
      y: Math.round(Number(m.y ?? 0)),
      width: Math.max(1, Math.round(Number(m.width ?? 1))),
      height: Math.max(1, Math.round(Number(m.height ?? 1)))
    }));
  }
  return out;
}

function normalizeFinisher(rawFinisher) {
  if (!rawFinisher || typeof rawFinisher !== 'object') return null;
  const sheet = String(rawFinisher.sheet || 'sheetC');
  const rects = Array.isArray(rawFinisher.rects)
    ? rawFinisher.rects.map((r) => normalizeFinisherRect(r, sheet)).filter(Boolean)
    : [];
  if (rects.length === 0) return null;

  return {
    name: String(rawFinisher.name || 'KENGAN FINISHER'),
    description: rawFinisher.description ? String(rawFinisher.description) : '',
    choreography: rawFinisher.choreography ? String(rawFinisher.choreography) : null,
    command:
      Array.isArray(rawFinisher.command) && rawFinisher.command.length > 0
        ? rawFinisher.command.map((c) => String(c))
        : ['down', 'down', 'forward', 'super'],
    commandLabel: String(rawFinisher.commandLabel || '↓ ↓ → + R'),
    maxRange: Math.max(80, Number(rawFinisher.maxRange ?? 340)),
    sheet,
    scale: rawFinisher.scale !== undefined ? Number(rawFinisher.scale) : null,
    contactOffset: Number(rawFinisher.contactOffset ?? 78),
    kneelShiftX: Number(rawFinisher.kneelShiftX ?? 42),
    hideOpponentFromStep: Math.max(0, Math.round(Number(rawFinisher.hideOpponentFromStep ?? 1))),
    stepDurations: Array.isArray(rawFinisher.stepDurations)
      ? rawFinisher.stepDurations.map((d) => Math.max(1, Math.round(Number(d) || 12)))
      : null,
    rects,
    steps: Array.isArray(rawFinisher.steps) ? rawFinisher.steps.map((s) => ({ ...s })) : null
  };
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
      frames: normalizeSpriteFrames(rawSprite.frames)
    }
  };

  const attacks = {};
  for (const [key, attackRaw] of Object.entries(raw.attacks)) {
    attacks[key] = normalizeAttack(key, attackRaw);
  }
  if (!attacks.light_air && attacks.light) {
    attacks.light_air = deriveDefaultAirAttack('light_air', attacks.light);
  }
  if (!attacks.heavy_air && (attacks.heavy || attacks.light)) {
    attacks.heavy_air = deriveDefaultAirAttack('heavy_air', attacks.heavy || attacks.light);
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

  const finisher = normalizeFinisher(raw.finisher);
  if (finisher && !render.sprite.frames.finisher) {
    render.sprite.frames.finisher = {
      sheet: finisher.sheet,
      fps: 10,
      loop: false,
      rects: finisher.rects
    };
  }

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
    finisher,
    stances: normalizeStances(raw.stances),
    defaultStance: raw.defaultStance ? String(raw.defaultStance) : null
  };
}
