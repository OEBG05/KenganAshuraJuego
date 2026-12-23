import { FIGHTER_STATES } from '../config/constants.js';

export class SpecialStateSystem {
  tryActivate(fighter, stateIndex = 0) {
    const states = fighter.config.specialStates;
    if (!states || states.length === 0) return null;

    const spec = states[stateIndex] || states[0];
    if (!spec) return null;

    // Si ya está activo del mismo tipo, permitir cambio si es stance
    if (spec.type === 'stance' && fighter.config.stances) {
      const stanceKeys = Object.keys(fighter.config.stances);
      if (stanceKeys.length < 2) return null;
      const cd = fighter.specialCooldowns[spec.id] || 0;
      if (cd > 0) return null;

      const currentIdx = stanceKeys.indexOf(fighter.activeStanceId);
      const nextId = stanceKeys[(currentIdx + 1) % stanceKeys.length];
      fighter.activeStanceId = nextId;
      fighter.specialCooldowns[spec.id] = spec.cooldown || fighter.archetype.modifiers.stanceSwapCooldown;
      fighter.triggerFlash('#a855f7', 6);
      return {
        fighter,
        text: fighter.config.stances[nextId].name.toUpperCase(),
        color: '#c084fc'
      };
    }

    if (fighter.activeSpecialState) return null;
    if ((fighter.specialCooldowns[spec.id] || 0) > 0) return null;
    if (fighter.meter < spec.meterCost) return null;
    if (fighter.hp <= spec.minHpThreshold) return null;

    fighter.meter = Math.max(0, fighter.meter - spec.meterCost);
    fighter.activeSpecialState = {
      ...spec,
      remaining: spec.duration,
      armorHitsLeft: spec.armorHits
    };

    fighter.state = FIGHTER_STATES.STATE_ACTIVATE;
    fighter.stateFrame = 0;
    fighter.stateActivateFrames = spec.activationFrames;
    fighter.vx = 0;
    fighter.triggerFlash(spec.visuals.auraColor, 10);

    return {
      fighter,
      text: spec.visuals.callout || spec.name.toUpperCase(),
      color: spec.visuals.auraColor
    };
  }

  update(fighter, dt) {
    // Actualizar cooldowns
    for (const key of Object.keys(fighter.specialCooldowns)) {
      if (fighter.specialCooldowns[key] > 0) {
        fighter.specialCooldowns[key] = Math.max(0, fighter.specialCooldowns[key] - dt);
      }
    }

    const active = fighter.activeSpecialState;
    if (!active) return;

    active.remaining -= dt;

    if (active.meterDrainPerSec > 0) {
      fighter.meter = Math.max(0, fighter.meter - active.meterDrainPerSec * dt);
    }

    if (active.hpDrainPerSec > 0 && fighter.hp > 1) {
      fighter.hp = Math.max(1, fighter.hp - active.hpDrainPerSec * dt);
    }

    const armorDepleted = active.type === 'superArmor' && active.armorHitsLeft <= 0;
    const meterDepleted = active.meterDrainPerSec > 0 && fighter.meter <= 0;

    if (active.remaining <= 0 || armorDepleted || meterDepleted) {
      fighter.specialCooldowns[active.id] = active.cooldown;
      fighter.activeSpecialState = null;
    }
  }
}
