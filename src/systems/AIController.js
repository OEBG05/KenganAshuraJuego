import { FIGHTER_STATES } from '../config/constants.js';

export class AIController {
  constructor() {
    this.decisionTimer = 0;
    this.currentHold = { forward: false, back: false, up: false, down: false };
    this.blockTimer = 0;
  }

  getInput(fighter, opponent) {
    const profile = fighter.archetype.aiProfile;
    const dist = Math.abs(opponent.x - fighter.x);

    const out = {
      forward: false,
      back: false,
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

    // Hit-cancel automático cuando conecta un golpe
    if (fighter.state === FIGHTER_STATES.ATTACK && fighter.hasHitCurrentSwing) {
      if (fighter.canCancelInto('super') && fighter.meter >= (fighter.config.attacks.super?.meterCost ?? 50) && Math.random() < 0.45) {
        out.super = true;
        return out;
      }
      if (fighter.canCancelInto('special') && fighter.meter >= (fighter.config.attacks.special?.meterCost ?? 15) && Math.random() < 0.55) {
        out.special = true;
        return out;
      }
      if (fighter.canCancelInto('heavy') && Math.random() < 0.65) {
        out.heavy = true;
        return out;
      }
    }

    // Defensa reactiva si el rival está atacando cerca
    if (opponent.state === FIGHTER_STATES.ATTACK && dist < 165) {
      if (this.blockTimer <= 0 && Math.random() < profile.blockChance * 0.14) {
        this.blockTimer = 14;
      }
    }
    if (this.blockTimer > 0) {
      this.blockTimer -= 1;
      out.back = true;
      return out;
    }

    // Activar estado especial (Transformación / Super Armor / Overdrive / Stance)
    const spec = fighter.config.specialStates?.[0];
    if (
      spec &&
      !fighter.activeSpecialState &&
      fighter.meter >= Math.max(spec.meterCost, profile.specialStateThreshold) &&
      fighter.hp > spec.minHpThreshold + 40 &&
      (fighter.specialCooldowns[spec.id] || 0) <= 0 &&
      Math.random() < 0.03
    ) {
      out.specialState = true;
      return out;
    }

    // Decisión de ataque basada en alcance real del hitbox en el JSON
    const attacks = fighter.config.attacks;
    const lightReach = (attacks.light?.hitbox?.offsetX || 16) + (attacks.light?.hitbox?.width || 64);
    const heavyReach = (attacks.heavy?.hitbox?.offsetX || 18) + (attacks.heavy?.hitbox?.width || 80);
    const specialReach =
      (attacks.special?.hitbox?.offsetX || 16) +
      (attacks.special?.hitbox?.width || 85) +
      (attacks.special?.movement?.vx ? attacks.special.movement.vx * 6 : 0);

    if (Math.random() < profile.aggression * 0.12) {
      if (
        attacks.super &&
        fighter.meter >= (attacks.super.meterCost ?? 50) &&
        dist < 145 &&
        (attacks.super.type !== 'counter' || opponent.state === FIGHTER_STATES.ATTACK) &&
        Math.random() < 0.25
      ) {
        out.super = true;
        return out;
      }

      if (attacks.throw && dist < 82 * fighter.archetype.modifiers.throwRangeMultiplier && Math.random() < profile.throwTendency) {
        out.throw = true;
        return out;
      }

      if (dist <= lightReach + 12 && Math.random() < 0.55) {
        out.light = true;
        return out;
      }
      if (dist <= heavyReach + 16 && Math.random() < 0.45) {
        out.heavy = true;
        return out;
      }
      if (
        attacks.special &&
        fighter.meter >= (attacks.special.meterCost ?? 0) &&
        dist <= specialReach + 30 &&
        Math.random() < 0.35
      ) {
        out.special = true;
        return out;
      }
    }

    // Movimiento por arquetipo
    this.decisionTimer -= 1;
    if (this.decisionTimer <= 0) {
      this.decisionTimer = 10 + Math.floor(Math.random() * 14);
      this.currentHold = { forward: false, back: false, up: false, down: false };

      if (dist > profile.preferredRange + 140 && Math.random() < profile.aggression) {
        out.dashForward = true;
        return out;
      }

      if (dist > profile.preferredRange) {
        this.currentHold.forward = true;
      } else if (dist < 56 && Math.random() < 0.35) {
        this.currentHold.back = true;
      } else if (Math.random() < profile.aggression * 0.7) {
        this.currentHold.forward = true;
      }
    }

    out.forward = this.currentHold.forward;
    out.back = this.currentHold.back;
    out.up = this.currentHold.up;
    out.down = this.currentHold.down;
    return out;
  }
}
