import { GAME_CONFIG, FIGHTER_STATES } from '../config/constants.js';

function boxesOverlap(a, b) {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

export class CombatSystem {
  resolvePushboxes(f1, f2) {
    if (!f1.isGrounded() || !f2.isGrounded()) return;
    if (f1.state === FIGHTER_STATES.KNOCKDOWN || f2.state === FIGHTER_STATES.KNOCKDOWN) return;
    if (f1.state === FIGHTER_STATES.KO || f2.state === FIGHTER_STATES.KO) return;

    const b1 = f1.getWorldPushbox();
    const b2 = f2.getWorldPushbox();
    if (!boxesOverlap(b1, b2)) return;

    const overlapX = Math.min(b1.x + b1.width, b2.x + b2.width) - Math.max(b1.x, b2.x);
    if (overlapX <= 0) return;

    const push = overlapX * 0.5 + 0.5;
    if (f1.x <= f2.x) {
      f1.x -= push;
      f2.x += push;
    } else {
      f1.x += push;
      f2.x -= push;
    }

    const minX = GAME_CONFIG.STAGE_PADDING;
    const maxX = GAME_CONFIG.STAGE_WIDTH - GAME_CONFIG.STAGE_PADDING;
    f1.x = Math.max(minX, Math.min(maxX, f1.x));
    f2.x = Math.max(minX, Math.min(maxX, f2.x));
  }

  resolveAttacks(f1, f2, inputs) {
    const events = [];

    const hit1on2 = this.#checkSingleDirection(f1, f2, inputs[1]);
    const hit2on1 = this.#checkSingleDirection(f2, f1, inputs[0]);

    if (hit1on2) events.push(...this.#applyImpact(f1, f2, hit1on2, inputs[1]));
    if (hit2on1) events.push(...this.#applyImpact(f2, f1, hit2on1, inputs[0]));

    return events;
  }

  #checkSingleDirection(attacker, defender, defenderInput) {
    if (defender.state === FIGHTER_STATES.KO || defender.state === FIGHTER_STATES.KNOCKDOWN) {
      return null;
    }
    if (defender.invulnFrames > 0) return null;

    const activeInfo = attacker.getActiveAttackFrameInfo();
    if (!activeInfo) return null;

    const { attack, activeIndex } = activeInfo;

    // Verificar multihit o golpe único
    if (attack.multiHit) {
      const { hits, interval } = attack.multiHit;
      if (attacker.attackHitCount >= hits) return null;
      const hitSlot = Math.floor(activeIndex / interval);
      if (hitSlot <= attacker.lastMultiHitIndex) return null;
    } else if (attacker.hasHitCurrentSwing) {
      return null;
    }

    // Counter no golpea proactivamente; espera ser golpeado
    if (attack.type === 'counter') {
      return null;
    }

    const hitbox = attacker.getWorldHitbox();
    const hurtbox = defender.getWorldHurtbox();
    if (!hitbox || !hurtbox) return null;

    // Ajuste de alcance de agarre por arquetipo (ej. Grappler)
    let testBox = hitbox;
    if (attack.type === 'throw') {
      if (!defender.isGrounded()) return null;
      const mult = attacker.archetype.modifiers.throwRangeMultiplier;
      if (mult !== 1) {
        const extraW = hitbox.width * (mult - 1);
        testBox = {
          ...hitbox,
          x: attacker.facing === 1 ? hitbox.x : hitbox.x - extraW,
          width: hitbox.width * mult
        };
      }
    }

    if (!boxesOverlap(testBox, hurtbox)) {
      return null;
    }

    return {
      attack,
      activeIndex,
      hitSlot: attack.multiHit ? Math.floor(activeIndex / attack.multiHit.interval) : 0,
      impactX: (Math.max(testBox.x, hurtbox.x) + Math.min(testBox.x + testBox.width, hurtbox.x + hurtbox.width)) * 0.5,
      impactY: (Math.max(testBox.y, hurtbox.y) + Math.min(testBox.y + testBox.height, hurtbox.y + hurtbox.height)) * 0.5,
      defenderHoldingBack: defender.isHoldingBack(defenderInput)
    };
  }

  #applyImpact(attacker, defender, impact, defenderInput = null) {
    const events = [];
    const { attack, hitSlot, impactX, impactY, defenderHoldingBack } = impact;

    attacker.hasHitCurrentSwing = true;
    attacker.attackHitCount += 1;
    attacker.lastMultiHitIndex = hitSlot;

    // 1. Defensa con Counter (ej. Demonsbane)
    if (attack.type !== 'throw' && defender.isCounterActive()) {
      const counterAtk = defender.currentAttack;
      defender.hasHitCurrentSwing = true;
      defender.attackHitCount += 1;
      defender.triggerFlash('#38bdf8', 10);

      const dmg = Math.round(counterAtk.damage * (defender.activeSpecialState?.modifiers?.damageMultiplier ?? 1));
      attacker.hp = Math.max(0, attacker.hp - dmg);
      attacker.vx = -attacker.facing * (counterAtk.knockback.x / attacker.config.stats.weight);
      attacker.vy = counterAtk.knockback.y;
      attacker.currentAttack = null;
      attacker.state = attacker.hp <= 0
        ? FIGHTER_STATES.KO
        : counterAtk.knockdown
          ? FIGHTER_STATES.KNOCKDOWN
          : FIGHTER_STATES.HITSTUN;
      attacker.stateFrame = 0;
      attacker.hitstunFrames = counterAtk.hitstun;
      attacker.knockdownFrames = 32;
      attacker.comboCount += 1;
      attacker.triggerFlash('#ffffff', 8);

      events.push({
        type: 'counter',
        attacker: defender,
        defender: attacker,
        attackKey: counterAtk.key || 'special',
        x: impactX,
        y: impactY,
        color: '#38bdf8',
        shake: 14,
        hitstop: counterAtk.hitstop,
        callout: 'COUNTER!'
      });
      return events;
    }

    // 2. Agarre (imbloqueable)
    if (attack.type === 'throw') {
      const throwDmg = Math.round(attack.damage * attacker.archetype.modifiers.throwDamageMultiplier);
      defender.hp = Math.max(0, defender.hp - throwDmg);
      defender.vx = attacker.facing * (attack.knockback.x / defender.config.stats.weight);
      defender.vy = attack.knockback.y;
      defender.currentAttack = null;
      defender.state = defender.hp <= 0 ? FIGHTER_STATES.KO : FIGHTER_STATES.KNOCKDOWN;
      defender.stateFrame = 0;
      defender.knockdownFrames = 34;
      defender.comboCount += 1;
      defender.triggerFlash('#f87171', 7);

      this.#grantMeter(attacker, attack.meterGain);
      this.#grantMeter(defender, 6);

      events.push({
        type: 'throw',
        attacker,
        defender,
        attackKey: attack.key,
        x: impactX,
        y: impactY,
        color: '#34d399',
        shake: 10,
        hitstop: attack.hitstop,
        callout: 'AGARRE!'
      });
      return events;
    }

    // 3. Just Guard / Parry (ventana de 7 frames al iniciar guardia) y Bloqueo normal
    if (defenderHoldingBack) {
      const freshParry = defender.parryWindowFrames > 0;
      const multiHitParryGrace =
        defender.state === FIGHTER_STATES.PARRY && defender.parryGraceFrames > 0;

      if (freshParry || multiHitParryGrace) {
        defender.state = FIGHTER_STATES.PARRY;
        defender.stateFrame = 0;
        defender.parryStateFrames = 11;
        defender.parryGraceFrames = 7;
        defender.parryWindowFrames = 0;
        defender.parryCooldownFrames = 0;
        defender.blockstunFrames = 0;
        defender.crouchBlocking = false;
        defender.vx = attacker.facing * 1.4;
        defender.triggerFlash('#38bdf8', 7);

        if (freshParry) {
          defender.meter = Math.min(defender.maxMeter, defender.meter + 15);
        }

        events.push({
          type: 'parry',
          attacker,
          defender,
          attackKey: attack.key,
          x: impactX,
          y: impactY,
          color: '#38bdf8',
          shake: 7,
          hitstop: 6,
          callout: freshParry ? 'PARRY!' : null
        });
        return events;
      }

      const chip = attack.chipDamage || 0;
      defender.hp = Math.max(1, defender.hp - chip);
      defender.state = FIGHTER_STATES.BLOCK;
      defender.stateFrame = 0;
      defender.blockstunFrames = attack.blockstun;
      defender.crouchBlocking = Boolean(
        defender.holdingDown ||
          defenderInput?.down ||
          defender.crouchBlocking
      );
      defender.vx = attacker.facing * Math.max(2.5, attack.knockback.x * 0.45);
      defender.triggerFlash('#60a5fa', 4);

      this.#grantMeter(attacker, attack.meterGain * 0.5);
      this.#grantMeter(defender, 5);

      events.push({
        type: 'block',
        attacker,
        defender,
        attackKey: attack.key,
        x: impactX,
        y: impactY,
        color: '#60a5fa',
        shake: 3,
        hitstop: Math.max(2, Math.floor(attack.hitstop * 0.6)),
        callout: null
      });
      return events;
    }

    // 4. Super Armor (del ataque o estado especial)
    if (defender.hasActiveSuperArmor()) {
      let scale = defender.archetype.modifiers.armorDamageReduction;
      if (defender.currentAttack?.superArmor && defender.attackArmorHitsLeft > 0) {
        scale = defender.currentAttack.superArmor.damageScale;
        defender.attackArmorHitsLeft -= 1;
      } else if (defender.activeSpecialState?.type === 'superArmor') {
        scale = defender.activeSpecialState.modifiers.damageTakenMultiplier ?? scale;
        defender.activeSpecialState.armorHitsLeft -= 1;
      }

      const armorDmg = Math.max(1, Math.round(attack.damage * scale));
      defender.hp = Math.max(0, defender.hp - armorDmg);
      defender.triggerFlash('#f59e0b', 6);

      if (defender.hp <= 0) {
        defender.state = FIGHTER_STATES.KO;
        defender.stateFrame = 0;
        defender.currentAttack = null;
      }

      this.#grantMeter(attacker, attack.meterGain * 0.7);
      this.#grantMeter(defender, 8);

      events.push({
        type: 'armor',
        attacker,
        defender,
        attackKey: attack.key,
        x: impactX,
        y: impactY,
        color: '#fbbf24',
        shake: 6,
        hitstop: attack.hitstop,
        callout: 'SUPER ARMOR!'
      });
      return events;
    }

    // 5. Impacto normal / Combo
    const comboFloor = attacker.archetype.modifiers.comboScalingFloor;
    const comboScale = Math.max(comboFloor, 1 - defender.comboCount * 0.1);
    const takenMult = defender.activeSpecialState?.modifiers?.damageTakenMultiplier ?? 1;
    const finalDmg = Math.max(1, Math.round(attack.damage * comboScale * takenMult));

    defender.hp = Math.max(0, defender.hp - finalDmg);
    defender.comboCount += 1;
    defender.currentAttack = null;
    defender.triggerFlash('#ffffff', 5);

    const weight = Math.max(0.6, defender.config.stats.weight || 1);
    defender.vx = attacker.facing * (attack.knockback.x / weight);
    if (attack.knockback.y < 0) {
      defender.vy = attack.knockback.y / Math.sqrt(weight);
    }

    const isLastMultiHit = !attack.multiHit || attacker.attackHitCount >= attack.multiHit.hits;
    const causeKnockdown = Boolean(attack.knockdown && isLastMultiHit);

    if (defender.hp <= 0) {
      defender.state = FIGHTER_STATES.KO;
      defender.stateFrame = 0;
    } else if (causeKnockdown) {
      defender.state = FIGHTER_STATES.KNOCKDOWN;
      defender.stateFrame = 0;
      defender.knockdownFrames = 30;
    } else {
      defender.state = FIGHTER_STATES.HITSTUN;
      defender.stateFrame = 0;
      defender.hitstunFrames = attack.hitstun;
    }

    this.#grantMeter(attacker, attack.meterGain);
    this.#grantMeter(defender, 7);

    events.push({
      type: defender.hp <= 0 ? 'ko' : 'hit',
      attacker,
      defender,
      attackKey: attack.key,
      x: impactX,
      y: impactY,
      color: attack.key === 'super' ? '#ef4444' : '#f97316',
      shake: attack.key === 'super' || causeKnockdown ? 11 : 5,
      hitstop: attack.hitstop,
      callout: defender.hp <= 0 ? 'K.O.!' : null
    });

    return events;
  }

  #grantMeter(fighter, amount) {
    if (!amount) return;
    const mult = fighter.config.stats.meterGainMultiplier ?? 1;
    fighter.meter = Math.min(fighter.maxMeter, fighter.meter + amount * mult);
  }
}
