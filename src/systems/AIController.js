import { GAME_CONFIG, FIGHTER_STATES } from '../config/constants.js';

export const DEFAULT_AI_DIFFICULTY = 'normal';

export const AI_DIFFICULTIES = Object.freeze({
  easy: Object.freeze({
    id: 'easy',
    label: 'Fácil',
    reactionFrames: 22,
    decisionCooldownMin: 16,
    decisionCooldownMax: 28,
    actionCooldownMin: 18,
    actionCooldownMax: 30,
    blockChance: 0.28,
    crouchBlockAccuracy: 0.45,
    parryChance: 0.0,
    parryPunishChance: 0.35,
    comboChance: 0.22,
    superConfirmChance: 0.15,
    whiffPunishChance: 0.18,
    antiAirChance: 0.16,
    airAttackChance: 0.14,
    mixupChance: 0.18,
    dashChance: 0.25,
    specialStateChance: 0.26,
    finisherChance: 0.0,
    aggressionScale: 0.65
  }),
  normal: Object.freeze({
    id: 'normal',
    label: 'Normal',
    reactionFrames: 14,
    decisionCooldownMin: 11,
    decisionCooldownMax: 20,
    actionCooldownMin: 10,
    actionCooldownMax: 18,
    blockChance: 0.52,
    crouchBlockAccuracy: 0.68,
    parryChance: 0.04,
    parryPunishChance: 0.65,
    comboChance: 0.52,
    superConfirmChance: 0.42,
    whiffPunishChance: 0.42,
    antiAirChance: 0.42,
    airAttackChance: 0.26,
    mixupChance: 0.38,
    dashChance: 0.48,
    specialStateChance: 0.56,
    finisherChance: 0.35,
    aggressionScale: 0.92
  }),
  hard: Object.freeze({
    id: 'hard',
    label: 'Difícil',
    reactionFrames: 10,
    decisionCooldownMin: 7,
    decisionCooldownMax: 14,
    actionCooldownMin: 6,
    actionCooldownMax: 12,
    blockChance: 0.72,
    crouchBlockAccuracy: 0.84,
    parryChance: 0.17,
    parryPunishChance: 0.88,
    comboChance: 0.76,
    superConfirmChance: 0.68,
    whiffPunishChance: 0.68,
    antiAirChance: 0.66,
    airAttackChance: 0.34,
    mixupChance: 0.58,
    dashChance: 0.68,
    specialStateChance: 0.78,
    finisherChance: 0.82,
    aggressionScale: 1.08
  }),
  kengan: Object.freeze({
    id: 'kengan',
    label: 'Kengan',
    reactionFrames: 7,
    decisionCooldownMin: 5,
    decisionCooldownMax: 10,
    actionCooldownMin: 4,
    actionCooldownMax: 8,
    blockChance: 0.84,
    crouchBlockAccuracy: 0.92,
    parryChance: 0.27,
    parryPunishChance: 0.96,
    comboChance: 0.9,
    superConfirmChance: 0.85,
    whiffPunishChance: 0.85,
    antiAirChance: 0.82,
    airAttackChance: 0.4,
    mixupChance: 0.74,
    dashChance: 0.82,
    specialStateChance: 0.92,
    finisherChance: 0.95,
    aggressionScale: 1.22
  })
});

export const AI_DIFFICULTY_KEYS = Object.freeze(Object.keys(AI_DIFFICULTIES));

export function normalizeAIDifficulty(level) {
  const key = String(level || '').toLowerCase();
  return Object.prototype.hasOwnProperty.call(AI_DIFFICULTIES, key)
    ? key
    : DEFAULT_AI_DIFFICULTY;
}

export function getAIDifficultyConfig(level) {
  return AI_DIFFICULTIES[normalizeAIDifficulty(level)];
}

function createEmptyInput() {
  return {
    forward: false,
    back: false,
    backJustPressed: false,
    dashKeyPressed: false,
    up: false,
    down: false,
    dashForward: false,
    dashBack: false,
    light: false,
    heavy: false,
    special: false,
    throw: false,
    super: false,
    specialState: false
  };
}

function randInt(min, max) {
  return min + Math.floor(Math.random() * Math.max(1, max - min + 1));
}

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function computeAttackReach(attack, fallback = 80) {
  if (!attack) return fallback;
  const base = (attack.hitbox?.offsetX ?? 16) + (attack.hitbox?.width ?? fallback);
  const move = attack.movement;
  if (!move || !move.vx || move.vx <= 0) return base;
  const moveFrames = Math.max(0, Math.min(10, (move.endFrame ?? 8) - (move.startFrame ?? 0)));
  return base + move.vx * moveFrames * 0.65;
}

function isLowAttack(attackKey, attack) {
  if (!attack) return false;
  if (attackKey === 'crouch_light' || attackKey === 'crouch_heavy') return true;
  if (attack.hitbox && attack.hitbox.offsetY >= -68) return true;
  return false;
}

/**
 * Deduce el arquetipo táctico (rushdown | bruiser | technical) y métricas de alcance
 * a partir de los atributos existentes en el fighterConfig del JSON.
 */
function buildFighterStyleProfile(fighter) {
  const cfg = fighter.config;
  const stats = cfg.stats || {};
  const attacks = cfg.attacks || {};
  const archId = cfg.archetype || 'Balanced';
  const baseAi = fighter.archetype?.aiProfile || {};

  const walkSpeed = Number(stats.walkSpeed ?? 5.0);
  const dashSpeed = Number(stats.dashSpeed ?? 12.0);
  const maxHp = Number(stats.maxHp ?? 1000);
  const weight = Number(stats.weight ?? 1.0);

  const light = attacks.light;
  const heavy = attacks.heavy;
  const special = attacks.special;
  const superAtk = attacks.super;
  const throwAtk = attacks.throw;

  const lightStartup = light?.startup ?? 6;
  const heavyDamage = (heavy?.damage ?? 100) * (heavy?.multiHit?.hits ?? 1);
  const hasArmorMove = Boolean(
    heavy?.superArmor ||
      special?.superArmor ||
      superAtk?.superArmor ||
      cfg.specialStates?.some((s) => s.type === 'superArmor')
  );
  const hasCounterMove = Boolean(
    special?.type === 'counter' || superAtk?.type === 'counter'
  );
  const hasStances = Boolean(cfg.stances && Object.keys(cfg.stances).length >= 2);

  const lightReach = computeAttackReach(light, 78);
  const heavyReach = computeAttackReach(heavy, 98);
  const specialReach = computeAttackReach(special, 120);
  const superReach = computeAttackReach(superAtk, 130);
  const throwReach =
    computeAttackReach(throwAtk, 74) * (fighter.archetype?.modifiers?.throwRangeMultiplier ?? 1);
  const sweepReach = computeAttackReach(attacks.crouch_heavy, heavyReach);

  // Puntuación automática para los 3 arquetipos tácticos
  let rushdownScore = 0;
  let bruiserScore = 0;
  let technicalScore = 0;

  if (archId === 'Rushdown') rushdownScore += 3.2;
  if (archId === 'Heavyweight') bruiserScore += 3.2;
  if (archId === 'Grappler') bruiserScore += 2.6;
  if (archId === 'Stance') technicalScore += 3.0;
  if (archId === 'Balanced') technicalScore += 1.6;

  if (walkSpeed >= 5.7) rushdownScore += 2.0;
  else if (walkSpeed <= 4.3) bruiserScore += 1.8;
  else technicalScore += 0.9;

  if (dashSpeed >= 13.8) rushdownScore += 1.6;
  else if (dashSpeed <= 10.8) bruiserScore += 1.2;

  if (maxHp >= 1150) bruiserScore += 1.8;
  else if (maxHp <= 950) rushdownScore += 1.0;

  if (weight >= 1.22) bruiserScore += 1.5;
  else if (weight <= 0.95) rushdownScore += 1.0;

  if (lightStartup <= 5) rushdownScore += 1.1;
  if (heavyDamage >= 120) bruiserScore += 1.2;
  if (hasArmorMove) bruiserScore += 1.4;
  if (hasCounterMove) technicalScore += 2.2;
  if (hasStances) technicalScore += 1.8;
  if (heavyReach >= 108 || specialReach >= 145) technicalScore += 1.1;

  let style = 'technical';
  if (rushdownScore >= bruiserScore && rushdownScore >= technicalScore) {
    style = 'rushdown';
  } else if (bruiserScore >= rushdownScore && bruiserScore >= technicalScore) {
    style = 'bruiser';
  }

  // Pesos tácticos diferenciados según el arquetipo deducido
  const stylePresets = {
    rushdown: {
      preferredRange: clamp((baseAi.preferredRange ?? 90) - 8, 72, 102),
      aggression: clamp((baseAi.aggression ?? 0.72) + 0.14, 0.55, 0.96),
      dashForwardBias: 1.38,
      dashBackBias: 0.78,
      lightBias: 1.35,
      heavyBias: 0.85,
      sweepBias: 1.05,
      specialBias: 1.12,
      throwBias: archId === 'Grappler' ? 1.5 : 0.95,
      parryBias: 0.82,
      whiffPunishBias: 0.95,
      airBias: 1.25
    },
    bruiser: {
      preferredRange: clamp((baseAi.preferredRange ?? 108), 80, 125),
      aggression: clamp((baseAi.aggression ?? 0.6), 0.48, 0.85),
      dashForwardBias: 0.85,
      dashBackBias: 0.72,
      lightBias: 0.78,
      heavyBias: 1.42,
      sweepBias: 1.28,
      specialBias: 1.18,
      throwBias: archId === 'Grappler' ? 1.75 : 1.18,
      parryBias: 0.78,
      whiffPunishBias: 1.12,
      airBias: 0.72
    },
    technical: {
      preferredRange: clamp((baseAi.preferredRange ?? 112) + 12, 98, 144),
      aggression: clamp((baseAi.aggression ?? 0.62), 0.5, 0.84),
      dashForwardBias: 1.0,
      dashBackBias: 1.28,
      lightBias: 1.02,
      heavyBias: 1.05,
      sweepBias: 1.12,
      specialBias: 1.05,
      throwBias: 1.0,
      parryBias: 1.32,
      whiffPunishBias: 1.32,
      airBias: 0.96
    }
  };

  return {
    fighterId: cfg.id,
    style,
    archetypeId: archId,
    hasCounterMove,
    hasArmorMove,
    hasStances,
    baseThrowTendency: baseAi.throwTendency ?? 0.16,
    baseBlockChance: baseAi.blockChance ?? 0.36,
    specialStateThreshold: baseAi.specialStateThreshold ?? 38,
    reaches: {
      light: lightReach,
      heavy: heavyReach,
      sweep: sweepReach,
      special: specialReach,
      super: superReach,
      throw: throwReach
    },
    ...stylePresets[style]
  };
}

export class AIController {
  constructor(difficulty = DEFAULT_AI_DIFFICULTY) {
    this.difficulty = normalizeAIDifficulty(difficulty);
    this.diffConfig = getAIDifficultyConfig(this.difficulty);
    this.styleProfile = null;
    this.reset();
  }

  setDifficulty(difficulty) {
    this.difficulty = normalizeAIDifficulty(difficulty);
    this.diffConfig = getAIDifficultyConfig(this.difficulty);
  }

  getDifficulty() {
    return this.difficulty;
  }

  reset() {
    this.perceptionBuffer = [];
    this.decisionCooldown = randInt(4, 10);
    this.actionCooldown = randInt(6, 12);
    this.defenseCooldown = 0;
    this.dashCooldown = 0;
    this.jumpCooldown = 0;
    this.stateEvalCooldown = 35;
    this.antiAirCooldown = 0;

    this.currentHold = { forward: false, back: false, up: false, down: false };
    this.blockTimer = 0;
    this.blockLow = false;
    this.parryIntent = null;

    this.opponentStandBlockScore = 0;
    this.lastFighterState = FIGHTER_STATES.IDLE;
    this.postPressureFrames = 0;

    // Decisión por ventana de Finisher (se evalúa 1 vez por ventana)
    this.finisherPlan = null;
  }

  #ensureStyleProfile(fighter) {
    if (!this.styleProfile || this.styleProfile.fighterId !== fighter.config.id) {
      this.styleProfile = buildFighterStyleProfile(fighter);
    }
    return this.styleProfile;
  }

  #recordOpponentPerception(opponent) {
    const atk = opponent.currentAttack;
    const atkKey = opponent.currentAttackKey;
    const snapshot = {
      x: opponent.x,
      y: opponent.y,
      vx: opponent.vx,
      vy: opponent.vy,
      facing: opponent.facing,
      state: opponent.state,
      stateFrame: opponent.stateFrame,
      grounded: opponent.isGrounded(),
      hpRatio: opponent.hp / Math.max(1, opponent.maxHp),
      meter: opponent.meter,
      invuln: opponent.invulnFrames > 0,
      blocking: opponent.state === FIGHTER_STATES.BLOCK,
      crouchBlocking: Boolean(opponent.crouchBlocking),
      attackKey: atkKey,
      attackType: atk?.type || null,
      attackStartup: atk?.startup || 0,
      attackActive: atk?.active || 0,
      attackRecovery: atk?.recovery || 0,
      attackReach: atk ? computeAttackReach(atk, 95) : 0,
      attackIsLow: isLowAttack(atkKey, atk),
      attackHasArmor: Boolean(atk?.superArmor)
    };

    this.perceptionBuffer.push(snapshot);
    const maxLen = Math.max(2, this.diffConfig.reactionFrames + 2);
    while (this.perceptionBuffer.length > maxLen) {
      this.perceptionBuffer.shift();
    }

    const delayIdx = Math.max(0, this.perceptionBuffer.length - 1 - this.diffConfig.reactionFrames);
    return this.perceptionBuffer[delayIdx];
  }

  #isBackedIntoCorner(fighter) {
    const margin = 145;
    const leftCorner = fighter.x <= GAME_CONFIG.STAGE_PADDING + margin && fighter.facing === 1;
    const rightCorner =
      fighter.x >= GAME_CONFIG.STAGE_WIDTH - GAME_CONFIG.STAGE_PADDING - margin && fighter.facing === -1;
    return leftCorner || rightCorner;
  }

  #isOpponentCornered(opponent) {
    const margin = 145;
    return (
      opponent.x <= GAME_CONFIG.STAGE_PADDING + margin ||
      opponent.x >= GAME_CONFIG.STAGE_WIDTH - GAME_CONFIG.STAGE_PADDING - margin
    );
  }

  #getDynamicReaches(fighter, style) {
    const light = fighter.getEffectiveAttack('light');
    const heavy = fighter.getEffectiveAttack('heavy');
    const sweep = fighter.getEffectiveAttack('crouch_heavy');
    const special = fighter.getEffectiveAttack('special');
    const superAtk = fighter.getEffectiveAttack('super');
    const throwAtk = fighter.getEffectiveAttack('throw');

    return {
      light: light ? computeAttackReach(light, style.reaches.light) : style.reaches.light,
      heavy: heavy ? computeAttackReach(heavy, style.reaches.heavy) : style.reaches.heavy,
      sweep: sweep ? computeAttackReach(sweep, style.reaches.sweep) : style.reaches.sweep,
      special: special ? computeAttackReach(special, style.reaches.special) : style.reaches.special,
      super: superAtk ? computeAttackReach(superAtk, style.reaches.super) : style.reaches.super,
      throw:
        (throwAtk ? computeAttackReach(throwAtk, 74) : style.reaches.throw) *
        (fighter.archetype?.modifiers?.throwRangeMultiplier ?? 1)
    };
  }

  #tickCooldowns(fighter) {
    if (this.decisionCooldown > 0) this.decisionCooldown -= 1;
    if (this.actionCooldown > 0) this.actionCooldown -= 1;
    if (this.defenseCooldown > 0) this.defenseCooldown -= 1;
    if (this.dashCooldown > 0) this.dashCooldown -= 1;
    if (this.jumpCooldown > 0) this.jumpCooldown -= 1;
    if (this.stateEvalCooldown > 0) this.stateEvalCooldown -= 1;
    if (this.antiAirCooldown > 0) this.antiAirCooldown -= 1;
    if (this.postPressureFrames > 0) this.postPressureFrames -= 1;

    // Detectar salida de hitstun/blockstun para considerar retroceso táctico
    if (
      (this.lastFighterState === FIGHTER_STATES.HITSTUN ||
        this.lastFighterState === FIGHTER_STATES.BLOCK) &&
      fighter.canAct()
    ) {
      this.postPressureFrames = 18;
    }
    this.lastFighterState = fighter.state;
  }

  #tryHitCancel(fighter, opponent, reaches, diff) {
    if (fighter.state !== FIGHTER_STATES.ATTACK || !fighter.hasHitCurrentSwing) {
      return null;
    }
    // Pequeña ventana humana para que no cancele en el primer frame exacto cada vez
    if (this.actionCooldown > 3) return null;

    const dist = Math.abs(opponent.x - fighter.x);
    const out = createEmptyInput();
    const superAtk = fighter.getEffectiveAttack('super');
    const specialAtk = fighter.getEffectiveAttack('special');
    const crouchHeavy = fighter.getEffectiveAttack('crouch_heavy');

    const oppHpRatio = opponent.hp / Math.max(1, opponent.maxHp);
    const superAffordable =
      superAtk &&
      superAtk.type !== 'counter' &&
      fighter.meter >= (superAtk.meterCost ?? 50) &&
      dist <= reaches.super + 18;

    if (
      superAffordable &&
      fighter.canCancelInto('super') &&
      Math.random() < diff.superConfirmChance * (oppHpRatio <= 0.45 ? 1.25 : 0.72)
    ) {
      out.super = true;
      this.actionCooldown = randInt(diff.actionCooldownMin, diff.actionCooldownMax);
      return out;
    }

    const specialAffordable =
      specialAtk &&
      specialAtk.type !== 'counter' &&
      fighter.meter >= (specialAtk.meterCost ?? 15) &&
      dist <= reaches.special + 24;

    if (
      specialAffordable &&
      fighter.canCancelInto('special') &&
      Math.random() < diff.comboChance * 0.82
    ) {
      out.special = true;
      this.actionCooldown = randInt(diff.actionCooldownMin, diff.actionCooldownMax);
      return out;
    }

    if (
      crouchHeavy &&
      (fighter.canCancelInto('crouch_heavy') || fighter.canCancelInto('heavy')) &&
      dist <= reaches.sweep + 10 &&
      Math.random() < diff.comboChance * 0.45
    ) {
      out.down = true;
      out.heavy = true;
      this.actionCooldown = randInt(diff.actionCooldownMin, diff.actionCooldownMax);
      return out;
    }

    if (
      fighter.canCancelInto('heavy') &&
      dist <= reaches.heavy + 16 &&
      Math.random() < diff.comboChance * 0.88
    ) {
      out.heavy = true;
      this.actionCooldown = randInt(diff.actionCooldownMin, diff.actionCooldownMax);
      return out;
    }

    return null;
  }

  #tryParryPunish(fighter, opponent, reaches, diff) {
    if (fighter.state !== FIGHTER_STATES.PARRY || fighter.stateFrame < 3) {
      return null;
    }
    if (Math.random() > diff.parryPunishChance) {
      return null;
    }

    const dist = Math.abs(opponent.x - fighter.x);
    const out = createEmptyInput();
    const superAtk = fighter.getEffectiveAttack('super');
    const specialAtk = fighter.getEffectiveAttack('special');

    if (
      superAtk &&
      superAtk.type !== 'counter' &&
      fighter.meter >= (superAtk.meterCost ?? 50) &&
      dist <= reaches.super + 12 &&
      Math.random() < diff.superConfirmChance
    ) {
      out.super = true;
    } else if (
      specialAtk &&
      specialAtk.type !== 'counter' &&
      fighter.meter >= (specialAtk.meterCost ?? 15) &&
      dist <= reaches.special + 14 &&
      Math.random() < 0.55
    ) {
      out.special = true;
    } else if (dist <= reaches.heavy + 14) {
      out.heavy = true;
    } else if (dist <= reaches.light + 16) {
      out.light = true;
    } else {
      return null;
    }

    this.actionCooldown = randInt(diff.actionCooldownMin, diff.actionCooldownMax);
    this.blockTimer = 0;
    this.parryIntent = null;
    return out;
  }

  #tryAirAttack(fighter, opponent, diff) {
    if (fighter.isGrounded() || fighter.hasUsedAirAttack) return null;
    if (fighter.state !== FIGHTER_STATES.JUMP) return null;

    // Esperar a estar cerca del vértice o descendiendo para que el hitbox conecte bien
    if (fighter.vy < -3.5) return null;

    const dist = Math.abs(opponent.x - fighter.x);
    const heightAboveGround = GAME_CONFIG.GROUND_Y - fighter.y;
    if (dist > 148 || heightAboveGround > 175 || heightAboveGround < 18) {
      return null;
    }

    const out = createEmptyInput();
    if (fighter.x < opponent.x ? fighter.facing === 1 : fighter.facing === -1) {
      out.forward = true;
    }

    if (Math.random() < 0.65) {
      out.heavy = true;
    } else {
      out.light = true;
    }
    this.actionCooldown = randInt(diff.actionCooldownMin, diff.actionCooldownMax);
    return out;
  }

  #handleActiveParryIntent(fighter) {
    if (!this.parryIntent) return null;
    this.parryIntent.framesLeft -= 1;

    if (!fighter.canGuardOrParry() || fighter.parryCooldownFrames > 0) {
      this.parryIntent = null;
      return null;
    }

    const out = createEmptyInput();
    if (this.parryIntent.framesLeft <= 0) {
      out.back = true;
      out.backJustPressed = true;
      out.down = this.parryIntent.isLow;
      this.blockTimer = 8;
      this.blockLow = this.parryIntent.isLow;
      this.parryIntent = null;
      return out;
    }

    // Soltar atrás mientras prepara el timing de Just Guard para que backJustPressed sea válido
    out.back = false;
    out.down = this.parryIntent.isLow;
    return out;
  }

  #tryReactiveDefense(fighter, perceived, style, diff) {
    if (!fighter.canGuardOrParry()) return null;

    const dist = Math.abs(perceived.x - fighter.x);

    // 1. Defensa contra ataques del oponente (basada en estado percibido con retardo humano)
    if (
      perceived.state === FIGHTER_STATES.ATTACK &&
      perceived.attackType !== 'throw' &&
      perceived.attackType !== 'counter'
    ) {
      const threatRange = Math.max(135, perceived.attackReach + 32);
      const totalActiveEnd = perceived.attackStartup + perceived.attackActive;
      const stillDangerous = perceived.stateFrame < totalActiveEnd;

      if (stillDangerous && dist <= threatRange && this.defenseCooldown <= 0) {
        const framesUntilActive = Math.max(0, perceived.attackStartup - perceived.stateFrame);
        const isPredictableOrHeavy =
          perceived.attackStartup >= 8 ||
          perceived.attackKey === 'heavy' ||
          perceived.attackKey === 'crouch_heavy' ||
          perceived.attackKey === 'special' ||
          perceived.attackKey === 'super' ||
          !perceived.grounded;

        // Intentar Parry justo en Hard / Kengan (nunca infalible, tope ~34%)
        const effectiveParryChance = clamp(
          diff.parryChance * style.parryBias * (isPredictableOrHeavy ? 1.12 : 0.45),
          0,
          0.34
        );

        if (
          effectiveParryChance > 0 &&
          fighter.parryCooldownFrames <= 0 &&
          framesUntilActive >= 1 &&
          framesUntilActive <= 9 &&
          Math.random() < effectiveParryChance
        ) {
          this.parryIntent = {
            framesLeft: Math.max(0, framesUntilActive - 2),
            isLow: perceived.attackIsLow && Math.random() < diff.crouchBlockAccuracy
          };
          this.defenseCooldown = 18;
          return this.#handleActiveParryIntent(fighter);
        }

        // Bloqueo normal (alto o agachado según si el ataque es bajo)
        const blockProb = clamp(
          diff.blockChance * (0.78 + style.baseBlockChance * 0.55),
          0.15,
          0.9
        );

        this.defenseCooldown = randInt(10, 18);
        if (Math.random() < blockProb) {
          const shouldCrouchBlock = perceived.attackIsLow
            ? Math.random() < diff.crouchBlockAccuracy
            : false;
          this.blockTimer = randInt(10, 18);
          this.blockLow = shouldCrouchBlock;
          const out = createEmptyInput();
          out.back = true;
          out.down = shouldCrouchBlock;
          return out;
        }
      }
    }

    // 2. Respuesta a salto del rival (antiaéreo o cobertura alta)
    if (!perceived.grounded && dist < 195 && this.antiAirCooldown <= 0) {
      this.antiAirCooldown = randInt(14, 24);
      if (Math.random() < diff.antiAirChance) {
        const oppHeight = GAME_CONFIG.GROUND_Y - perceived.y;
        const canStrikeAntiAir =
          fighter.canAct() &&
          this.actionCooldown <= 0 &&
          dist <= 118 &&
          oppHeight <= 140 &&
          perceived.vy >= -2;

        if (canStrikeAntiAir && Math.random() < 0.55) {
          const out = createEmptyInput();
          if (Math.random() < 0.6) {
            out.heavy = true;
          } else {
            out.light = true;
          }
          this.actionCooldown = randInt(diff.actionCooldownMin, diff.actionCooldownMax);
          return out;
        }

        // Cubrirse arriba contra el ataque aéreo
        this.blockTimer = randInt(12, 18);
        this.blockLow = false;
        const out = createEmptyInput();
        out.back = true;
        return out;
      }
    }

    return null;
  }

  #tryWhiffPunish(fighter, perceived, reaches, style, diff) {
    if (!fighter.canAct() || !fighter.isGrounded() || this.actionCooldown > 0) {
      return null;
    }
    if (perceived.state !== FIGHTER_STATES.ATTACK || perceived.invuln) {
      return null;
    }

    const recoveryStart = perceived.attackStartup + perceived.attackActive;
    const totalFrames = recoveryStart + perceived.attackRecovery;
    const inRecovery = perceived.stateFrame >= recoveryStart && perceived.stateFrame < totalFrames - 2;
    if (!inRecovery) return null;

    const dist = Math.abs(perceived.x - fighter.x);
    const punishProb = clamp(diff.whiffPunishChance * style.whiffPunishBias, 0, 0.92);
    if (Math.random() > punishProb) return null;

    const out = createEmptyInput();
    const superAtk = fighter.getEffectiveAttack('super');
    const specialAtk = fighter.getEffectiveAttack('special');
    const sweepAtk = fighter.getEffectiveAttack('crouch_heavy');

    if (
      superAtk &&
      superAtk.type !== 'counter' &&
      fighter.meter >= (superAtk.meterCost ?? 50) &&
      dist <= reaches.super + 10 &&
      Math.random() < diff.superConfirmChance * 0.65
    ) {
      out.super = true;
    } else if (
      specialAtk &&
      specialAtk.type !== 'counter' &&
      fighter.meter >= (specialAtk.meterCost ?? 0) &&
      dist <= reaches.special + 16 &&
      Math.random() < 0.55
    ) {
      out.special = true;
    } else if (sweepAtk && dist <= reaches.sweep + 8 && Math.random() < 0.45) {
      out.down = true;
      out.heavy = true;
    } else if (dist <= reaches.heavy + 12) {
      out.heavy = true;
    } else if (dist <= reaches.light + 12) {
      out.light = true;
    } else if (dist <= reaches.heavy + 95 && this.dashCooldown <= 0) {
      out.dashForward = true;
      this.dashCooldown = 22;
      return out;
    } else {
      return null;
    }

    this.actionCooldown = randInt(diff.actionCooldownMin, diff.actionCooldownMax);
    return out;
  }

  #trySpecialStateActivation(fighter, perceived, style, diff) {
    if (!fighter.canAct() || !fighter.isGrounded() || this.stateEvalCooldown > 0) {
      return null;
    }
    this.stateEvalCooldown = randInt(24, 42);

    const spec = fighter.config.specialStates?.[0];
    if (!spec) return null;

    const dist = Math.abs(perceived.x - fighter.x);
    const cd = fighter.specialCooldowns[spec.id] || 0;
    if (cd > 0) return null;

    // Cambio de postura táctico para luchadores Stance
    if (spec.type === 'stance' && style.hasStances) {
      if (dist >= 115 && Math.random() < diff.specialStateChance * 0.45) {
        const out = createEmptyInput();
        out.specialState = true;
        this.actionCooldown = randInt(10, 16);
        return out;
      }
      return null;
    }

    if (fighter.activeSpecialState) return null;
    const minMeter = Math.max(spec.meterCost, style.specialStateThreshold * 0.85);
    if (fighter.meter < minMeter) return null;
    if (fighter.hp <= spec.minHpThreshold + 55) return null;

    const hpRatio = fighter.hp / Math.max(1, fighter.maxHp);
    const safeMoment =
      dist >= 155 ||
      perceived.state === FIGHTER_STATES.KNOCKDOWN ||
      perceived.state === FIGHTER_STATES.WAKEUP;
    const comebackMoment = hpRatio <= 0.65 && dist >= 95 && perceived.state !== FIGHTER_STATES.ATTACK;

    if (!safeMoment && !comebackMoment) return null;

    const activateProb = clamp(
      diff.specialStateChance * (comebackMoment ? 1.15 : 0.72),
      0.1,
      0.95
    );
    if (Math.random() < activateProb) {
      const out = createEmptyInput();
      out.specialState = true;
      this.actionCooldown = randInt(12, 20);
      return out;
    }

    return null;
  }

  #tryOffensiveAction(fighter, perceived, reaches, style, diff) {
    if (!fighter.canAct() || !fighter.isGrounded() || this.actionCooldown > 0) {
      return null;
    }
    if (
      perceived.state === FIGHTER_STATES.KNOCKDOWN ||
      perceived.state === FIGHTER_STATES.KO ||
      perceived.invuln
    ) {
      return null;
    }

    // No atacar de frente contra una postura Counter activa del rival
    if (perceived.state === FIGHTER_STATES.ATTACK && perceived.attackType === 'counter') {
      return null;
    }

    const dist = Math.abs(perceived.x - fighter.x);
    const engageProb = clamp(style.aggression * diff.aggressionScale * 0.34, 0.08, 0.65);
    if (Math.random() > engageProb) return null;

    const out = createEmptyInput();
    const superAtk = fighter.getEffectiveAttack('super');
    const specialAtk = fighter.getEffectiveAttack('special');
    const throwAtk = fighter.getEffectiveAttack('throw');
    const crouchHeavy = fighter.getEffectiveAttack('crouch_heavy');
    const crouchLight = fighter.getEffectiveAttack('crouch_light');

    const oppTurtling = this.opponentStandBlockScore > 14;
    const oppAirborne = !perceived.grounded;

    // 1. Counter Super/Special si el luchador tiene counter y el rival ataca
    if (perceived.state === FIGHTER_STATES.ATTACK && dist <= 150) {
      if (
        superAtk?.type === 'counter' &&
        fighter.meter >= (superAtk.meterCost ?? 50) &&
        Math.random() < diff.parryChance + 0.12
      ) {
        out.super = true;
        this.actionCooldown = randInt(diff.actionCooldownMin, diff.actionCooldownMax);
        return out;
      }
      if (
        specialAtk?.type === 'counter' &&
        fighter.meter >= (specialAtk.meterCost ?? 15) &&
        Math.random() < diff.parryChance + 0.16
      ) {
        out.special = true;
        this.actionCooldown = randInt(diff.actionCooldownMin, diff.actionCooldownMax);
        return out;
      }
    }

    // 2. Super en rango efectivo (no a pantalla completa al azar)
    if (
      superAtk &&
      superAtk.type !== 'counter' &&
      fighter.meter >= (superAtk.meterCost ?? 50) &&
      dist <= reaches.super + 8 &&
      !perceived.blocking &&
      !oppAirborne &&
      Math.random() < diff.superConfirmChance * 0.34
    ) {
      out.super = true;
      this.actionCooldown = randInt(diff.actionCooldownMin + 4, diff.actionCooldownMax + 6);
      return out;
    }

    // 3. Agarre a corta distancia (reforzado si el rival bloquea mucho o es Grappler)
    if (
      throwAtk &&
      !oppAirborne &&
      dist <= reaches.throw + 6 &&
      Math.random() <
        clamp(
          style.baseThrowTendency * style.throwBias * (oppTurtling ? 1.85 : 1.0) * diff.aggressionScale,
          0.05,
          0.55
        )
    ) {
      out.throw = true;
      this.actionCooldown = randInt(diff.actionCooldownMin, diff.actionCooldownMax);
      return out;
    }

    // 4. Mixups bajos / barridas si el rival bloquea demasiado de pie o en distancia media-corta
    const mixupBoost = oppTurtling ? 1.75 : 1.0;
    if (
      !oppAirborne &&
      crouchHeavy &&
      dist <= reaches.sweep + 8 &&
      Math.random() < clamp(diff.mixupChance * style.sweepBias * mixupBoost * 0.42, 0.06, 0.58)
    ) {
      out.down = true;
      out.heavy = true;
      this.actionCooldown = randInt(diff.actionCooldownMin, diff.actionCooldownMax);
      return out;
    }

    if (
      !oppAirborne &&
      crouchLight &&
      dist <= reaches.light + 8 &&
      Math.random() < clamp(diff.mixupChance * mixupBoost * 0.35, 0.05, 0.45)
    ) {
      out.down = true;
      out.light = true;
      this.actionCooldown = randInt(diff.actionCooldownMin, diff.actionCooldownMax);
      return out;
    }

    // 5. Golpes principales según alcance y arquetipo
    if (dist <= reaches.light + 10) {
      const lightWeight = 0.52 * style.lightBias;
      const heavyWeight = 0.32 * style.heavyBias;
      if (Math.random() < lightWeight / (lightWeight + heavyWeight)) {
        out.light = true;
      } else {
        out.heavy = true;
      }
      this.actionCooldown = randInt(diff.actionCooldownMin, diff.actionCooldownMax);
      return out;
    }

    if (dist <= reaches.heavy + 14) {
      if (Math.random() < clamp(0.58 * style.heavyBias, 0.25, 0.85)) {
        out.heavy = true;
        this.actionCooldown = randInt(diff.actionCooldownMin, diff.actionCooldownMax);
        return out;
      }
    }

    // 6. Especial en rango efectivo (con avance incluido)
    if (
      specialAtk &&
      specialAtk.type !== 'counter' &&
      fighter.meter >= (specialAtk.meterCost ?? 0) &&
      dist <= reaches.special + 18 &&
      dist >= 55 &&
      Math.random() < clamp(0.38 * style.specialBias * diff.aggressionScale, 0.12, 0.65)
    ) {
      out.special = true;
      this.actionCooldown = randInt(diff.actionCooldownMin + 2, diff.actionCooldownMax + 4);
      return out;
    }

    // 7. Salto ofensivo con ataque aéreo contra oponentes pasivos o a distancia media
    if (
      this.jumpCooldown <= 0 &&
      dist >= 145 &&
      dist <= 275 &&
      perceived.state !== FIGHTER_STATES.ATTACK &&
      Math.random() < clamp(diff.airAttackChance * style.airBias * (oppTurtling ? 1.4 : 0.85), 0.04, 0.45)
    ) {
      out.up = true;
      out.forward = true;
      this.jumpCooldown = randInt(48, 85);
      this.actionCooldown = randInt(10, 16);
      return out;
    }

    return null;
  }

  #chooseMovement(fighter, perceived, style, diff) {
    const out = createEmptyInput();
    const dist = Math.abs(perceived.x - fighter.x);
    const cornered = this.#isBackedIntoCorner(fighter);
    const oppCornered = this.#isOpponentCornered(perceived);

    // Si acaba de salir de presión/blockstun y NO está arrinconada, considerar backdash táctico
    if (
      this.postPressureFrames > 0 &&
      !cornered &&
      dist < 115 &&
      this.dashCooldown <= 0 &&
      fighter.canAct() &&
      fighter.isGrounded() &&
      Math.random() < clamp(diff.dashChance * style.dashBackBias * 0.35, 0.05, 0.45)
    ) {
      out.dashBack = true;
      out.dashKeyPressed = true;
      this.dashCooldown = randInt(28, 46);
      this.postPressureFrames = 0;
      return out;
    }

    if (this.decisionCooldown <= 0) {
      this.decisionCooldown = randInt(diff.decisionCooldownMin, diff.decisionCooldownMax);
      this.currentHold = { forward: false, back: false, up: false, down: false };

      // Escape de esquina: nunca caminar hacia la pared; saltar o avanzar
      if (cornered) {
        if (
          dist < 130 &&
          this.jumpCooldown <= 0 &&
          Math.random() < clamp(0.32 + diff.aggressionScale * 0.18, 0.25, 0.6)
        ) {
          out.up = true;
          out.forward = true;
          this.jumpCooldown = randInt(45, 75);
          return out;
        }
        if (dist > 105 && this.dashCooldown <= 0 && Math.random() < diff.dashChance * 0.6) {
          out.dashForward = true;
          this.dashCooldown = randInt(22, 36);
          return out;
        }
        this.currentHold.forward = true;
      } else if (perceived.state === FIGHTER_STATES.KNOCKDOWN) {
        // Oki / posicionamiento a distancia óptima mientras el rival está derribado
        const okiRange = style.preferredRange + 20;
        if (dist > okiRange + 35) {
          this.currentHold.forward = true;
        } else if (dist < okiRange - 30) {
          this.currentHold.back = true;
        }
      } else if (
        dist > style.preferredRange + 115 &&
        this.dashCooldown <= 0 &&
        Math.random() < clamp(diff.dashChance * style.dashForwardBias, 0.12, 0.88)
      ) {
        // Dash ofensivo para cerrar distancia
        out.dashForward = true;
        this.dashCooldown = randInt(22, 38);
        return out;
      } else if (dist > style.preferredRange + 14) {
        this.currentHold.forward = true;
      } else if (dist < style.preferredRange - 32 && !oppCornered) {
        if (
          this.dashCooldown <= 0 &&
          Math.random() < clamp(diff.dashChance * style.dashBackBias * 0.24, 0.04, 0.32)
        ) {
          out.dashBack = true;
          out.dashKeyPressed = true;
          this.dashCooldown = randInt(32, 52);
          return out;
        }
        if (Math.random() < (style.style === 'technical' ? 0.62 : 0.32)) {
          this.currentHold.back = true;
        } else if (Math.random() < style.aggression * 0.65) {
          this.currentHold.forward = true;
        }
      } else {
        // Zona de footsies: micro-ajustes humanos con pausas breves
        const r = Math.random();
        if (r < style.aggression * 0.52) {
          this.currentHold.forward = true;
        } else if (r < style.aggression * 0.52 + (style.style === 'technical' ? 0.28 : 0.16)) {
          this.currentHold.back = true;
        }
      }
    }

    // Evitar caminar contra la esquina si el hold era back
    if (cornered && this.currentHold.back) {
      this.currentHold.back = false;
      this.currentHold.forward = true;
    }

    out.forward = this.currentHold.forward;
    out.back = this.currentHold.back;
    out.up = this.currentHold.up;
    out.down = this.currentHold.down;
    return out;
  }

  /**
   * Comportamiento dedicado durante FINISHER_WINDOW cuando la CPU gana la ronda decisiva
   * con un luchador que posee finisher (ej. Raian).
   */
  getFinisherWindowAction(fighter, opponent, finisherWindow, canExec) {
    const out = createEmptyInput();
    const finCfg = fighter?.finisher;
    if (!finCfg || !finisherWindow) {
      return { input: out, triggerFinisher: false };
    }

    // Planificar una sola vez por ventana de finisher
    if (!this.finisherPlan || this.finisherPlan.totalFrames !== finisherWindow.totalFrames) {
      const goForFinisher = Math.random() < this.diffConfig.finisherChance;
      this.finisherPlan = {
        totalFrames: finisherWindow.totalFrames,
        goForFinisher,
        triggerDelayFrames: randInt(24, 42)
      };
    }

    const dist = Math.abs(fighter.x - opponent.x);
    const effectiveRange = Math.max(finCfg.maxRange || 340, 420);
    const idealFinisherRange = Math.min(effectiveRange - 40, 240);
    const elapsed = finisherWindow.totalFrames - finisherWindow.framesLeft;

    if (this.finisherPlan.goForFinisher) {
      if (dist <= idealFinisherRange && canExec && elapsed >= this.finisherPlan.triggerDelayFrames) {
        return { input: out, triggerFinisher: true };
      }

      // Acercarse al oponente mareado (dash si está lejos, caminar si está a media distancia)
      if (dist > idealFinisherRange + 95 && fighter.canAct() && fighter.isGrounded() && this.dashCooldown <= 0) {
        out.dashForward = true;
        this.dashCooldown = 20;
      } else if (dist > idealFinisherRange - 25) {
        out.forward = true;
      }
      return { input: out, triggerFinisher: false };
    }

    // Si decidió no hacer finisher (ej. Fácil o tirada normal), remata con golpe básico tras breve pausa
    if (elapsed >= 28) {
      if (dist > 105) {
        out.forward = true;
      } else if (fighter.canAct() && fighter.isGrounded()) {
        out.heavy = true;
      }
    }
    return { input: out, triggerFinisher: false };
  }

  getInput(fighter, opponent) {
    const style = this.#ensureStyleProfile(fighter);
    const diff = this.diffConfig;
    const reaches = this.#getDynamicReaches(fighter, style);

    this.#tickCooldowns(fighter);
    const perceived = this.#recordOpponentPerception(opponent);

    // Rastrear si el jugador abusa del bloqueo de pie para introducir barridas/agarres
    if (perceived.blocking && !perceived.crouchBlocking) {
      this.opponentStandBlockScore = Math.min(45, this.opponentStandBlockScore + 1.2);
    } else {
      this.opponentStandBlockScore = Math.max(0, this.opponentStandBlockScore - 0.35);
    }

    // 1. Castigo inmediato tras conectar un Parry (propiocepción)
    const parryPunish = this.#tryParryPunish(fighter, opponent, reaches, diff);
    if (parryPunish) return parryPunish;

    // 2. Hit-cancel en combo tras confirmar impacto propio
    const hitCancel = this.#tryHitCancel(fighter, opponent, reaches, diff);
    if (hitCancel) return hitCancel;

    // 3. Ataque aéreo si la CPU está en el aire
    const airAtk = this.#tryAirAttack(fighter, opponent, diff);
    if (airAtk) return airAtk;

    // 4. Intento de Parry en curso (timing de Just Guard)
    const parryStep = this.#handleActiveParryIntent(fighter);
    if (parryStep) return parryStep;

    // 5. Mantener bloqueo activo sin oscilar a 1 frame
    if (this.blockTimer > 0) {
      this.blockTimer -= 1;
      const out = createEmptyInput();
      out.back = true;
      out.down = this.blockLow;
      return out;
    }

    // 6. Defensa reactiva (con retardo de reacción humano) y antiaéreo
    const reactiveDefense = this.#tryReactiveDefense(fighter, perceived, style, diff);
    if (reactiveDefense) return reactiveDefense;

    // 7. Whiff punish contra golpes en recuperación del rival
    const whiffPunish = this.#tryWhiffPunish(fighter, perceived, reaches, style, diff);
    if (whiffPunish) return whiffPunish;

    // 8. Activación táctica de Estado Especial / Transformación / Stance
    const stateAct = this.#trySpecialStateActivation(fighter, perceived, style, diff);
    if (stateAct) return stateAct;

    // 9. Decisiones ofensivas (mixups, barridas, agarres, golpes, especiales, supers, saltos)
    const offense = this.#tryOffensiveAction(fighter, perceived, reaches, style, diff);
    if (offense) return offense;

    // 10. Espaciado, footsies, dashes y escape de esquina
    return this.#chooseMovement(fighter, perceived, style, diff);
  }
}
