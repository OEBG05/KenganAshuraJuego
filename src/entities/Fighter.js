import { GAME_CONFIG, FIGHTER_STATES } from '../config/constants.js';
import { getArchetype } from '../config/archetypes.js';
import { SpriteAnimator } from '../graphics/SpriteAnimator.js';

export class Fighter {
  constructor(fighterData, playerIndex, startX, facing, spriteProcessor = null) {
    this.config = fighterData;
    this.archetype = getArchetype(fighterData.archetype);
    this.playerIndex = playerIndex;
    this.spriteProcessor = spriteProcessor;
    this.animator = null;
    this.spriteSheet = null;
    this.extraSpriteSheets = {};

    this.maxHp = fighterData.stats.maxHp;
    this.maxMeter = GAME_CONFIG.MAX_METER;
    this.meter = 0;

    this.specialCooldowns = {};
    this.activeStanceId = fighterData.defaultStance || null;
    if (!this.activeStanceId && fighterData.stances) {
      const keys = Object.keys(fighterData.stances);
      this.activeStanceId = keys[0] || null;
    }

    this.resetForRound(startX, facing);
  }

  get activeStance() {
    if (!this.activeStanceId || !this.config.stances) return null;
    return this.config.stances[this.activeStanceId] || null;
  }

  get finisher() {
    return this.config.finisher || null;
  }

  resetForRound(startX, facing) {
    this.x = startX;
    this.y = GAME_CONFIG.GROUND_Y;
    this.vx = 0;
    this.vy = 0;
    this.facing = facing;

    this.hp = this.maxHp;
    this.state = FIGHTER_STATES.IDLE;
    this.stateFrame = 0;

    this.currentAttack = null;
    this.currentAttackKey = null;
    this.isAirAttack = false;
    this.hasUsedAirAttack = false;
    this.attackHitCount = 0;
    this.hasHitCurrentSwing = false;
    this.attackArmorHitsLeft = 0;
    this.lastMultiHitIndex = -1;

    this.hitstunFrames = 0;
    this.blockstunFrames = 0;
    this.crouchBlocking = false;
    this.wasHoldingBack = false;
    this.parryWindowFrames = 0;
    this.parryCooldownFrames = 0;
    this.parryStateFrames = 0;
    this.parryGraceFrames = 0;
    this.dashTimer = 0;
    this.knockdownFrames = 0;
    this.wakeupFrames = 0;
    this.landingFrames = 0;
    this.landingLockFrames = 0;
    this.holdingDown = false;
    this.invulnFrames = 0;
    this.stateActivateFrames = 0;
    this.comboCount = 0;
    this.hiddenByFinisher = false;
    this.holdFinisherEndPose = false;
    this.finisherFrameIndex = 0;

    this.activeSpecialState = null;
    this.afterimages = [];
    this.auraParticles = [];
    this.pendingAudioCues = [];
    this.effectTick = 0;
    this.flashFrames = 0;
    this.flashColor = '#ffffff';
  }

  async initSprites(useDemoChroma = false) {
    if (!this.spriteProcessor) return;
    const spriteCfg = this.config.render.sprite;

    let sheet = null;
    const extraSheets = {};
    if (spriteCfg.sheet) {
      const extraEntries = Object.entries(spriteCfg.extraSheets || {});
      const [mainCleaned, ...extraCleaned] = await Promise.all([
        this.spriteProcessor.loadAndClean(spriteCfg.sheet, spriteCfg),
        ...extraEntries.map(([, url]) => this.spriteProcessor.loadAndClean(url, spriteCfg))
      ]);
      sheet = mainCleaned;
      extraEntries.forEach(([key], idx) => {
        if (extraCleaned[idx]) {
          extraSheets[key] = extraCleaned[idx];
        }
      });
    } else if (useDemoChroma) {
      sheet = this.spriteProcessor.createDemoChromaSheet(this.config.render.colors, spriteCfg);
    }

    this.spriteSheet = sheet;
    this.extraSpriteSheets = extraSheets;
    this.animator = new SpriteAnimator(spriteCfg, sheet, extraSheets);

    if (this.config.finisher) {
      const finSheetKey = this.config.finisher.sheet || 'sheetC';
      if (!this.extraSpriteSheets[finSheetKey]?.canvas) {
        console.warn(
          `[Finisher] ${this.config.name}: la hoja "${finSheetKey}" (${spriteCfg.extraSheets?.[finSheetKey] || 'no definida'}) no cargó correctamente.`
        );
      }
    }
  }

  getEffectiveStat(statName) {
    let val = Number(this.config.stats[statName] ?? 1);
    const stanceMult = this.activeStance?.statMultipliers?.[statName];
    if (stanceMult !== undefined) {
      val *= Number(stanceMult);
    }
    const mods = this.activeSpecialState?.modifiers;
    if (mods) {
      if (statName === 'walkSpeed' || statName === 'backWalkSpeed') {
        val *= mods.speedMultiplier ?? 1;
      } else if (statName === 'dashSpeed') {
        val *= mods.dashSpeedMultiplier ?? mods.speedMultiplier ?? 1;
      }
    }
    return val;
  }

  getEffectiveAttack(attackKey) {
    let base =
      this.activeSpecialState?.attackOverrides?.[attackKey] ||
      this.activeStance?.attacks?.[attackKey] ||
      this.config.attacks[attackKey];

    if (!base) return null;

    const mods = this.activeSpecialState?.modifiers;
    if (!mods) return base;

    const startupMult = mods.startupMultiplier ?? 1;
    const recoveryMult = mods.recoveryMultiplier ?? 1;
    const damageMult = mods.damageMultiplier ?? 1;

    return {
      ...base,
      startup: Math.max(2, Math.round(base.startup * startupMult)),
      recovery: Math.max(2, Math.round(base.recovery * recoveryMult)),
      damage: Math.round(base.damage * damageMult)
    };
  }

  isGrounded() {
    return this.y >= GAME_CONFIG.GROUND_Y - 0.5;
  }

  getWorldBox(localBox) {
    const x = this.facing === 1
      ? this.x + localBox.offsetX
      : this.x - localBox.offsetX - localBox.width;
    const y = this.y + localBox.offsetY;
    return { x, y, width: localBox.width, height: localBox.height };
  }

  getWorldHurtbox() {
    if (!this.isGrounded()) {
      return this.getWorldBox(this.config.hurtboxes.airborne);
    }
    const isCrouchAttack =
      this.state === FIGHTER_STATES.ATTACK &&
      (this.currentAttackKey === 'crouch_light' || this.currentAttackKey === 'crouch_heavy');
    const isCrouchBlock =
      this.state === FIGHTER_STATES.BLOCK && (this.crouchBlocking || this.holdingDown);
    if (
      this.state === FIGHTER_STATES.CROUCH ||
      this.state === FIGHTER_STATES.KNOCKDOWN ||
      isCrouchAttack ||
      isCrouchBlock
    ) {
      return this.getWorldBox(this.config.hurtboxes.crouching);
    }
    return this.getWorldBox(this.config.hurtboxes.standing);
  }

  getWorldPushbox() {
    return this.getWorldBox(this.config.hurtboxes.pushbox);
  }

  getActiveAttackFrameInfo() {
    if (this.state !== FIGHTER_STATES.ATTACK || !this.currentAttack) {
      return null;
    }
    const { startup, active } = this.currentAttack;
    if (this.stateFrame < startup || this.stateFrame >= startup + active) {
      return null;
    }
    return {
      activeIndex: this.stateFrame - startup,
      attack: this.currentAttack
    };
  }

  getWorldHitbox() {
    const info = this.getActiveAttackFrameInfo();
    if (!info) return null;
    return this.getWorldBox(info.attack.hitbox);
  }

  hasActiveSuperArmor() {
    if (this.activeSpecialState?.type === 'superArmor' && this.activeSpecialState.armorHitsLeft > 0) {
      return true;
    }
    if (this.state === FIGHTER_STATES.ATTACK && this.currentAttack?.superArmor && this.attackArmorHitsLeft > 0) {
      const sa = this.currentAttack.superArmor;
      return this.stateFrame >= sa.startFrame && this.stateFrame <= sa.endFrame;
    }
    return false;
  }

  isCounterActive() {
    const info = this.getActiveAttackFrameInfo();
    return Boolean(info && info.attack.type === 'counter');
  }

  canCancelInto(attackKey) {
    if (this.state !== FIGHTER_STATES.ATTACK || !this.currentAttack) return false;
    if (!this.hasHitCurrentSwing && this.attackHitCount === 0) return false;
    if (!this.archetype.modifiers.allowHitCancel) return false;
    return this.currentAttack.cancelInto?.includes(attackKey) ?? false;
  }

  canAct() {
    if (this.landingLockFrames > 0) return false;
    return (
      this.state === FIGHTER_STATES.IDLE ||
      this.state === FIGHTER_STATES.WALK_FORWARD ||
      this.state === FIGHTER_STATES.WALK_BACK ||
      this.state === FIGHTER_STATES.CROUCH ||
      this.state === FIGHTER_STATES.JUMP
    );
  }

  canGuardOrParry() {
    if (!this.isGrounded()) return false;
    return (
      this.state === FIGHTER_STATES.IDLE ||
      this.state === FIGHTER_STATES.WALK_FORWARD ||
      this.state === FIGHTER_STATES.WALK_BACK ||
      this.state === FIGHTER_STATES.CROUCH ||
      this.state === FIGHTER_STATES.BLOCK ||
      this.state === FIGHTER_STATES.PARRY
    );
  }

  startAttack(attackKey) {
    const attack = this.getEffectiveAttack(attackKey);
    if (!attack) return false;
    if (attack.meterCost > 0 && this.meter < attack.meterCost) return false;

    const airborne = !this.isGrounded();
    if (airborne && this.hasUsedAirAttack) return false;

    if (attack.meterCost > 0) {
      this.meter = Math.max(0, this.meter - attack.meterCost);
    }

    this.state = FIGHTER_STATES.ATTACK;
    this.stateFrame = 0;
    this.currentAttack = attack;
    this.currentAttackKey = attackKey;
    this.isAirAttack = airborne;
    if (airborne) {
      this.hasUsedAirAttack = true;
    }
    this.crouchBlocking = false;
    this.parryWindowFrames = 0;
    this.parryGraceFrames = 0;
    this.hasHitCurrentSwing = false;
    this.impactTriggeredSwing = null;
    this.attackHitCount = 0;
    this.lastMultiHitIndex = -1;
    this.attackArmorHitsLeft = attack.superArmor ? attack.superArmor.maxHits : 0;

    if (!airborne && !attack.movement) {
      this.vx = 0;
    }
    this.pendingAudioCues.push(`swing_${attackKey}`);
    return true;
  }

  triggerFlash(color = '#ffffff', frames = 6) {
    this.flashColor = color;
    this.flashFrames = frames;
  }

  update(input, opponent, specialStateSystem, dt) {
    this.stateFrame += 1;
    this.effectTick += 1;
    this.holdingDown = Boolean(input?.down);
    if (this.flashFrames > 0) this.flashFrames -= 1;
    if (this.invulnFrames > 0) this.invulnFrames -= 1;
    if (this.landingFrames > 0) this.landingFrames -= 1;
    if (this.landingLockFrames > 0) this.landingLockFrames -= 1;

    // Ventana de Just Guard / Parry (7 frames) con cooldown anti-spam (15 frames)
    if (this.parryWindowFrames > 0) this.parryWindowFrames -= 1;
    if (this.parryCooldownFrames > 0) this.parryCooldownFrames -= 1;
    if (this.parryGraceFrames > 0) this.parryGraceFrames -= 1;

    const holdingBackNow = Boolean(input?.back);
    const startedHoldingBack = Boolean(holdingBackNow && (!this.wasHoldingBack || input?.backJustPressed));
    if (startedHoldingBack) {
      if (this.parryCooldownFrames <= 0 && this.canGuardOrParry()) {
        this.parryWindowFrames = 7;
      }
      this.parryCooldownFrames = 15;
    } else if (!holdingBackNow) {
      this.parryWindowFrames = 0;
    }
    this.wasHoldingBack = holdingBackNow;

    // Actualizar estelas (afterimages)
    for (let i = this.afterimages.length - 1; i >= 0; i -= 1) {
      this.afterimages[i].life -= 1;
      if (this.afterimages[i].life <= 0) {
        this.afterimages.splice(i, 1);
      }
    }

    if (specialStateSystem) {
      specialStateSystem.update(this, dt);
    }

    this.#updateSpecialVisualEffects();

    // Orientación automática hacia el rival cuando está en estados neutrales en tierra
    if (opponent && this.isGrounded() && this.canAct() && this.state !== FIGHTER_STATES.JUMP) {
      this.facing = opponent.x >= this.x ? 1 : -1;
    }

    // Estados terminales, mareo de ¡ACÁBALO! o cinemática/pose final de Finisher
    if (this.state === FIGHTER_STATES.FINISHER || this.holdFinisherEndPose) {
      return;
    }

    if (this.state === FIGHTER_STATES.DIZZY) {
      this.vx *= 0.8;
      this.#applyPhysics();
      return;
    }

    if (this.state === FIGHTER_STATES.KO || this.state === FIGHTER_STATES.VICTORY) {
      this.#applyPhysics();
      return;
    }

    if (this.state === FIGHTER_STATES.STATE_ACTIVATE) {
      this.vx *= 0.8;
      this.stateActivateFrames -= 1;
      if (this.stateActivateFrames <= 0) {
        this.state = FIGHTER_STATES.IDLE;
        this.stateFrame = 0;
      }
      this.#applyPhysics();
      return;
    }

    if (this.state === FIGHTER_STATES.HITSTUN) {
      this.hitstunFrames -= 1;
      this.vx *= 0.86;
      if (this.hitstunFrames <= 0 && this.isGrounded()) {
        this.state = FIGHTER_STATES.IDLE;
        this.stateFrame = 0;
        this.comboCount = 0;
      }
      this.#applyPhysics();
      return;
    }

    if (this.state === FIGHTER_STATES.BLOCK) {
      this.blockstunFrames -= 1;
      this.vx *= 0.82;
      if (this.holdingDown) {
        this.crouchBlocking = true;
      }
      if (this.blockstunFrames <= 0) {
        this.crouchBlocking = false;
        this.state = this.holdingDown ? FIGHTER_STATES.CROUCH : FIGHTER_STATES.IDLE;
        this.stateFrame = 0;
      }
      this.#applyPhysics();
      return;
    }

    if (this.state === FIGHTER_STATES.PARRY) {
      this.parryStateFrames -= 1;
      this.vx *= 0.82;

      // Cancelable en contraataque o estado especial tras los primeros 3 frames
      if (this.stateFrame >= 3) {
        if (input?.specialState && specialStateSystem && this.isGrounded()) {
          const evt = specialStateSystem.tryActivate(this, 0);
          if (evt) {
            this.pendingCallout = evt;
            this.pendingAudioCues.push('special_state');
            this.#applyPhysics();
            return;
          }
        }
        if (this.#tryStartGroundedOrAirAttack(input)) {
          this.#applyPhysics();
          return;
        }
      }

      if (this.parryStateFrames <= 0) {
        this.state = this.holdingDown ? FIGHTER_STATES.CROUCH : FIGHTER_STATES.IDLE;
        this.stateFrame = 0;
      }
      this.#applyPhysics();
      return;
    }

    if (this.state === FIGHTER_STATES.KNOCKDOWN) {
      this.vx *= 0.88;
      if (this.isGrounded()) {
        this.knockdownFrames -= 1;
        if (this.knockdownFrames <= 0) {
          this.comboCount = 0;
          if (this.config.render.sprite.frames?.wakeup) {
            this.state = FIGHTER_STATES.WAKEUP;
            this.stateFrame = 0;
            this.wakeupFrames = 10;
            this.invulnFrames = 16;
          } else {
            this.state = FIGHTER_STATES.IDLE;
            this.stateFrame = 0;
            this.invulnFrames = 14;
          }
        }
      }
      this.#applyPhysics();
      return;
    }

    if (this.state === FIGHTER_STATES.WAKEUP) {
      this.vx *= 0.8;
      this.wakeupFrames -= 1;
      if (this.wakeupFrames <= 0) {
        this.state = FIGHTER_STATES.IDLE;
        this.stateFrame = 0;
      }
      this.#applyPhysics();
      return;
    }

    if (this.state === FIGHTER_STATES.DASH_FORWARD || this.state === FIGHTER_STATES.DASH_BACK) {
      this.dashTimer -= 1;
      const afterCfg = this.activeSpecialState?.visualEffects?.afterimages;
      const interval = afterCfg?.enabled ? afterCfg.intervalFrames : 2;
      if ((!afterCfg || afterCfg.onDash) && this.stateFrame % interval === 0) {
        this.#pushAfterimage(
          afterCfg?.enabled ? afterCfg.color : this.config.render.colors.aura,
          afterCfg?.enabled ? afterCfg.opacity : 0.35,
          afterCfg?.enabled ? afterCfg.lifetimeFrames : 10
        );
      }
      if (this.dashTimer <= 0) {
        this.state = FIGHTER_STATES.IDLE;
        this.stateFrame = 0;
        this.vx = 0;
      }
      this.#applyPhysics();
      return;
    }

    if (this.state === FIGHTER_STATES.ATTACK && this.currentAttack) {
      this.#updateAttackState(input);
      this.#applyPhysics();
      return;
    }

    // Estados neutrales (Idle, Walk, Crouch, Jump)
    this.#handleNeutralInput(input, opponent, specialStateSystem);
    this.#applyPhysics();
  }

  #updateAttackState(input) {
    const atk = this.currentAttack;
    const totalFrames = atk.startup + atk.active + atk.recovery;
    const afterCfg = this.activeSpecialState?.visualEffects?.afterimages;
    let pushedAttackGhost = false;

    // Movimiento propio del ataque
    if (atk.movement) {
      if (this.stateFrame >= atk.movement.startFrame && this.stateFrame <= atk.movement.endFrame) {
        this.vx = this.facing * atk.movement.vx;
        if (Math.abs(atk.movement.vx) >= 11 && this.stateFrame % 2 === 0) {
          this.#pushAfterimage(
            afterCfg?.enabled ? afterCfg.color : this.config.render.colors.secondary,
            afterCfg?.enabled ? afterCfg.opacity : 0.38,
            afterCfg?.enabled ? afterCfg.lifetimeFrames : 10
          );
          pushedAttackGhost = true;
        }
      } else if (this.isGrounded()) {
        this.vx *= 0.72;
      }
    } else if (this.isGrounded()) {
      this.vx *= 0.75;
    }

    // Estelas fantasma en cualquier ataque durante estados especiales (ej. Advance)
    if (!pushedAttackGhost && afterCfg?.enabled && afterCfg.onAttack) {
      if (this.stateFrame <= atk.startup + atk.active && this.stateFrame % afterCfg.intervalFrames === 0) {
        this.#pushAfterimage(afterCfg.color, afterCfg.opacity, afterCfg.lifetimeFrames);
      }
    }

    // Cancelación en impacto (Hit-Cancel)
    const cancelOrder = ['super', 'special', 'heavy', 'light'];
    const crouching = this.isGrounded() && Boolean(input?.down);
    for (const key of cancelOrder) {
      if (input[key]) {
        if (crouching && key === 'heavy' && this.getEffectiveAttack('crouch_heavy')) {
          if (this.canCancelInto('crouch_heavy') || this.canCancelInto('heavy')) {
            if (this.startAttack('crouch_heavy')) return;
          }
        }
        if (this.canCancelInto(key)) {
          const targetKey =
            crouching && (key === 'light' || key === 'heavy') && this.getEffectiveAttack(`crouch_${key}`)
              ? `crouch_${key}`
              : key;
          if (this.startAttack(targetKey)) {
            return;
          }
        }
      }
    }

    if (this.stateFrame >= totalFrames) {
      this.currentAttack = null;
      this.currentAttackKey = null;
      this.isAirAttack = false;
      if (!this.isGrounded()) {
        this.state = FIGHTER_STATES.JUMP;
      } else {
        this.state = input?.down ? FIGHTER_STATES.CROUCH : FIGHTER_STATES.IDLE;
      }
      this.stateFrame = 0;
    }
  }

  #tryStartGroundedOrAirAttack(input) {
    if (!input) return false;
    const grounded = this.isGrounded();

    if (!grounded) {
      if (this.hasUsedAirAttack) return false;
      const airOrder = ['heavy', 'light'];
      for (const key of airOrder) {
        if (input[key]) {
          const airKey = this.getEffectiveAttack(`${key}_air`) ? `${key}_air` : key;
          if (this.startAttack(airKey)) return true;
        }
      }
      return false;
    }

    const crouching = Boolean(input.down || this.state === FIGHTER_STATES.CROUCH);
    const attackPriority = ['super', 'special', 'throw', 'heavy', 'light'];
    for (const key of attackPriority) {
      if (input[key]) {
        let resolvedKey = key;
        if (crouching && (key === 'light' || key === 'heavy') && this.getEffectiveAttack(`crouch_${key}`)) {
          resolvedKey = `crouch_${key}`;
        }
        if (this.startAttack(resolvedKey)) return true;
      }
    }
    return false;
  }

  #handleNeutralInput(input, opponent, specialStateSystem) {
    if (this.landingLockFrames > 0) {
      if (this.isGrounded()) {
        this.vx *= 0.78;
      }
      return;
    }

    if (input.specialState && specialStateSystem && this.isGrounded()) {
      const evt = specialStateSystem.tryActivate(this, 0);
      if (evt) {
        this.pendingCallout = evt;
        this.pendingAudioCues.push('special_state');
        return;
      }
    }

    // Ataques en suelo (incluyendo crouch_light / crouch_heavy) y en aire (1 por salto)
    if (this.#tryStartGroundedOrAirAttack(input)) {
      return;
    }

    // Dashes en tierra (no interrumpen el agachado; evita backdash accidental al hacer Just Guard de cerca)
    if (this.isGrounded()) {
      const closeActiveThreat =
        Boolean(
          opponent &&
            opponent.state === FIGHTER_STATES.ATTACK &&
            opponent.currentAttack &&
            opponent.currentAttack.type !== 'throw' &&
            Math.abs(opponent.x - this.x) < 185
        ) && !input.dashKeyPressed;
      if (!input.down && input.dashForward) {
        this.state = FIGHTER_STATES.DASH_FORWARD;
        this.stateFrame = 0;
        this.dashTimer = this.config.stats.dashDuration;
        this.vx = this.facing * this.getEffectiveStat('dashSpeed');
        this.pendingAudioCues.push('dash');
        return;
      }
      if (!input.down && input.dashBack && !closeActiveThreat) {
        this.state = FIGHTER_STATES.DASH_BACK;
        this.stateFrame = 0;
        this.dashTimer = this.config.stats.dashDuration;
        this.vx = -this.facing * (this.getEffectiveStat('dashSpeed') * 0.9);
        this.pendingAudioCues.push('dash');
        return;
      }

      if (input.up) {
        this.vy = -this.config.stats.jumpForce;
        this.vx = input.forward
          ? this.facing * this.getEffectiveStat('walkSpeed')
          : input.back
            ? -this.facing * this.getEffectiveStat('backWalkSpeed')
            : 0;
        this.state = FIGHTER_STATES.JUMP;
        this.stateFrame = 0;
        this.hasUsedAirAttack = false;
        this.isAirAttack = false;
        this.pendingAudioCues.push('jump');
        return;
      }

      if (input.down) {
        this.state = FIGHTER_STATES.CROUCH;
        this.vx = 0;
        return;
      }

      if (input.forward) {
        this.state = FIGHTER_STATES.WALK_FORWARD;
        this.vx = this.facing * this.getEffectiveStat('walkSpeed');
      } else if (input.back) {
        this.state = FIGHTER_STATES.WALK_BACK;
        this.vx = -this.facing * this.getEffectiveStat('backWalkSpeed');
      } else {
        this.state = FIGHTER_STATES.IDLE;
        this.vx = 0;
      }
    } else {
      // Control aéreo ligero
      if (input.forward) {
        this.vx += this.facing * 0.25;
      } else if (input.back) {
        this.vx -= this.facing * 0.2;
      }
      this.vx = Math.max(-9, Math.min(9, this.vx));
    }

    // Estela continua al caminar/saltar en estados especiales con onMove activo
    const afterCfg = this.activeSpecialState?.visualEffects?.afterimages;
    if (afterCfg?.enabled && afterCfg.onMove) {
      const moveInterval = Math.max(2, afterCfg.intervalFrames * 2);
      if (this.stateFrame % moveInterval === 0 && (Math.abs(this.vx) > 2.2 || !this.isGrounded())) {
        this.#pushAfterimage(afterCfg.color, afterCfg.opacity * 0.72, afterCfg.lifetimeFrames);
      }
    }
  }

  #updateSpecialVisualEffects() {
    for (let i = this.auraParticles.length - 1; i >= 0; i -= 1) {
      const p = this.auraParticles[i];
      p.x += p.vx + Math.sin(this.effectTick * 0.16 + p.phase) * p.sway;
      p.y -= p.vy;
      if (p.style === 'steam') {
        p.size += 0.1;
      }
      p.life -= 1;
      if (p.life <= 0) {
        this.auraParticles.splice(i, 1);
      }
    }

    const pCfg = this.activeSpecialState?.visualEffects?.particles;
    if (!pCfg || !pCfg.enabled || this.auraParticles.length >= 90) return;

    const hurt = this.getWorldHurtbox();
    const wholeCount = Math.floor(pCfg.spawnPerFrame);
    const extra = Math.random() < (pCfg.spawnPerFrame - wholeCount) ? 1 : 0;
    const totalSpawn = wholeCount + extra;

    for (let i = 0; i < totalSpawn; i += 1) {
      const isSecondary = Math.random() < 0.38;
      const life = Math.max(8, Math.round(pCfg.lifetimeFrames * (0.75 + Math.random() * 0.5)));
      const vy = pCfg.riseSpeedMin + Math.random() * (pCfg.riseSpeedMax - pCfg.riseSpeedMin);
      const size = pCfg.sizeMin + Math.random() * (pCfg.sizeMax - pCfg.sizeMin);

      this.auraParticles.push({
        x: hurt.x - 6 + Math.random() * (hurt.width + 12),
        y: hurt.y + hurt.height * (0.18 + Math.random() * 0.78),
        vx: (Math.random() - 0.5) * 0.65,
        vy,
        size,
        sway: pCfg.sway,
        phase: Math.random() * Math.PI * 2,
        life,
        maxLife: life,
        color: isSecondary ? pCfg.secondaryColor : pCfg.color,
        style: pCfg.style,
        front: Math.random() < 0.45
      });
    }
  }

  #applyPhysics() {
    this.x += this.vx;
    this.y += this.vy;

    if (!this.isGrounded() || this.vy < 0) {
      this.vy += GAME_CONFIG.GRAVITY;
    }

    if (this.y >= GAME_CONFIG.GROUND_Y) {
      this.y = GAME_CONFIG.GROUND_Y;
      this.vy = 0;
      this.hasUsedAirAttack = false;

      if (this.state === FIGHTER_STATES.JUMP) {
        this.state = this.holdingDown ? FIGHTER_STATES.CROUCH : FIGHTER_STATES.IDLE;
        this.stateFrame = 0;
        this.vx = 0;
        if (this.config.render.sprite.frames?.jump_land) {
          this.landingFrames = 5;
        }
      } else if (this.state === FIGHTER_STATES.ATTACK && this.isAirAttack) {
        // Landing cancel clásico: cancela animación de ataque aéreo al aterrizar
        this.currentAttack = null;
        this.currentAttackKey = null;
        this.isAirAttack = false;
        this.state = this.holdingDown ? FIGHTER_STATES.CROUCH : FIGHTER_STATES.IDLE;
        this.stateFrame = 0;
        this.vx = 0;
        if (this.config.render.sprite.frames?.jump_land) {
          this.landingFrames = 6;
        }
        this.landingLockFrames = 4;
      }
    }

    const minX = GAME_CONFIG.STAGE_PADDING;
    const maxX = GAME_CONFIG.STAGE_WIDTH - GAME_CONFIG.STAGE_PADDING;
    if (this.x < minX) this.x = minX;
    if (this.x > maxX) this.x = maxX;
  }

  #resolveAnimKey() {
    const frames = this.config.render.sprite.frames;
    if ((this.state === FIGHTER_STATES.FINISHER || this.holdFinisherEndPose) && frames?.finisher) {
      return 'finisher';
    }
    if (this.state === FIGHTER_STATES.DIZZY) {
      return Math.floor(this.stateFrame / 14) % 2 === 0 && frames?.hitstun
        ? 'hitstun'
        : 'idle';
    }
    if (this.state === FIGHTER_STATES.ATTACK && this.currentAttack) {
      return !this.isGrounded() && frames?.[`${this.currentAttack.animation}_air`]
        ? `${this.currentAttack.animation}_air`
        : this.currentAttack.animation;
    }
    if (this.state === FIGHTER_STATES.PARRY && frames?.parry) {
      return 'parry';
    }
    if (
      (this.state === FIGHTER_STATES.IDLE || this.state === FIGHTER_STATES.CROUCH) &&
      this.landingFrames > 0 &&
      frames?.jump_land
    ) {
      return 'jump_land';
    }
    if (
      this.state === FIGHTER_STATES.BLOCK &&
      (this.crouchBlocking || this.holdingDown) &&
      frames?.crouch_block
    ) {
      return 'crouch_block';
    }
    return this.state;
  }

  #pushAfterimage(color, maxAlpha = 0.4, life = 10) {
    const animKey = this.#resolveAnimKey();

    this.afterimages.push({
      x: this.x,
      y: this.y,
      facing: this.facing,
      color: color || '#ef4444',
      maxAlpha,
      life,
      maxLife: life,
      crouching: this.state === FIGHTER_STATES.CROUCH,
      animKey,
      stateFrame: this.stateFrame,
      activeStateId: this.activeSpecialState?.id || null
    });
  }

  isHoldingBack(input) {
    if (!this.isGrounded()) return false;
    if (!input || !input.back) return false;
    return (
      this.state === FIGHTER_STATES.IDLE ||
      this.state === FIGHTER_STATES.WALK_BACK ||
      this.state === FIGHTER_STATES.CROUCH ||
      this.state === FIGHTER_STATES.BLOCK ||
      this.state === FIGHTER_STATES.PARRY
    );
  }

  render(ctx, options = {}) {
    if (this.hiddenByFinisher) return;
    const { showHitboxes = false, useDemoChroma = false, impactMode = false } = options;

    const animKey = this.#resolveAnimKey();

    const shouldUseSprite =
      this.animator?.sheet &&
      (this.config.render.mode === 'sprite' ||
        (this.config.render.mode === 'auto' && (useDemoChroma || this.config.render.sprite.sheet)));

    if (impactMode) {
      let drewImpactSprite = false;
      if (shouldUseSprite) {
        drewImpactSprite = this.animator.draw(ctx, this, animKey, this.stateFrame, {
          impactMode: true
        });
      }
      if (!drewImpactSprite) {
        this.#drawColorBoxBody(ctx);
      }
      return;
    }

    // 1. Estelas fantasma (afterimages de sprite o caja)
    for (const img of this.afterimages) {
      let drewGhost = false;
      if (shouldUseSprite) {
        drewGhost = this.animator.drawAfterimage(ctx, img);
      }
      if (!drewGhost) {
        const alpha = (img.life / img.maxLife) * (img.maxAlpha ?? 0.35);
        const box = img.crouching ? this.config.hurtboxes.crouching : this.config.hurtboxes.standing;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = img.color;
        ctx.beginPath();
        ctx.roundRect(img.x - box.width * 0.45, img.y + box.offsetY, box.width * 0.9, box.height, 8);
        ctx.fill();
        ctx.restore();
      }
    }

    // 2. Partículas traseras de vapor / energía
    this.#drawAuraParticles(ctx, false);

    // 3. Resplandor ambiental de estado especial / Super Armor
    const vfxAura = this.activeSpecialState?.visualEffects?.aura;
    if ((vfxAura && vfxAura.enabled) || this.hasActiveSuperArmor()) {
      const auraColor = vfxAura?.color || this.activeSpecialState?.visuals?.auraColor || '#f59e0b';
      const secondaryAura = vfxAura?.secondaryColor || auraColor;
      const box = this.getWorldHurtbox();
      ctx.save();
      const pulse = 0.24 + 0.1 * Math.sin(this.effectTick * (vfxAura?.pulseSpeed ?? 0.25));
      if (shouldUseSprite) {
        const cx = this.x;
        const cy = box.y + box.height * 0.52;
        const radius = Math.max(box.width, box.height) * 0.68;
        const grad = ctx.createRadialGradient(cx, cy, radius * 0.12, cx, cy, radius);
        grad.addColorStop(0, auraColor);
        grad.addColorStop(0.55, secondaryAura);
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.globalAlpha = pulse * (vfxAura?.intensity ?? 0.85);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.globalAlpha = pulse;
        ctx.strokeStyle = auraColor;
        ctx.lineWidth = 6;
        ctx.shadowColor = auraColor;
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.roundRect(box.x - 6, box.y - 6, box.width + 12, box.height + 12, 12);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 4. Sprite sheet limpio (con tinte y aura de contorno) o fallback cajas de color
    let drewSprite = false;
    if (shouldUseSprite) {
      drewSprite = this.animator.draw(ctx, this, animKey, this.stateFrame);
    }

    if (!drewSprite) {
      this.#drawColorBoxBody(ctx);
    }

    // 5. Partículas frontales ascendentes de vapor / energía
    this.#drawAuraParticles(ctx, true);

    // 6. Debug Hitboxes / Hurtboxes / Pushboxes
    if (showHitboxes) {
      this.#drawDebugBoxes(ctx);
    }
  }

  renderDebugBoxes(ctx) {
    this.#drawDebugBoxes(ctx);
  }

  #drawAuraParticles(ctx, frontLayer) {
    if (this.auraParticles.length === 0) return;

    ctx.save();
    for (const p of this.auraParticles) {
      if (p.front !== frontLayer) continue;
      const ratio = Math.max(0, p.life / p.maxLife);
      const fadeIn = Math.min(1, (1 - ratio) * 4);
      const alpha = ratio * fadeIn * (p.style === 'steam' ? 0.52 : 0.78);

      ctx.globalAlpha = alpha;
      if (p.style === 'steam') {
        const grad = ctx.createRadialGradient(p.x, p.y, p.size * 0.1, p.x, p.y, p.size);
        grad.addColorStop(0, p.color);
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = p.color;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 0.65, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  #drawColorBoxBody(ctx) {
    const colors = this.config.render.colors;
    const hurtbox = this.getWorldHurtbox();
    const isKnocked = this.state === FIGHTER_STATES.KNOCKDOWN || this.state === FIGHTER_STATES.KO;

    ctx.save();

    if (isKnocked) {
      ctx.fillStyle = colors.primary;
      ctx.strokeStyle = colors.secondary;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(this.x - 54, this.y - 26, 108, 24, 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = colors.skin;
      ctx.beginPath();
      ctx.arc(this.x - this.facing * 44, this.y - 16, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    // Torso / cuerpo principal
    const bodyX = hurtbox.x + 6;
    const bodyW = hurtbox.width - 12;
    const headR = Math.min(18, bodyW * 0.34);
    const torsoY = hurtbox.y + headR * 2 + 4;
    const torsoH = Math.max(24, hurtbox.height - headR * 2 - 4);

    // Sombra/tinte si está en estado especial
    ctx.fillStyle = colors.primary;
    ctx.strokeStyle = this.hasActiveSuperArmor() ? '#fbbf24' : colors.secondary;
    ctx.lineWidth = this.hasActiveSuperArmor() ? 3.5 : 2;
    ctx.beginPath();
    ctx.roundRect(bodyX, torsoY, bodyW, torsoH, 8);
    ctx.fill();
    ctx.stroke();

    // Tinte de transformación sobre torso
    if (this.activeSpecialState?.visuals?.bodyTint) {
      ctx.fillStyle = this.activeSpecialState.visuals.bodyTint;
      ctx.beginPath();
      ctx.roundRect(bodyX, torsoY, bodyW, torsoH, 8);
      ctx.fill();
    }

    // Banda/cinturón del estilo
    ctx.fillStyle = colors.secondary;
    ctx.fillRect(bodyX, torsoY + torsoH * 0.45, bodyW, 9);

    // Cabeza y cinta
    const headX = this.x + this.facing * 4;
    const headY = hurtbox.y + headR + 2;
    ctx.fillStyle = colors.skin;
    ctx.beginPath();
    ctx.arc(headX, headY, headR, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = colors.accent;
    ctx.fillRect(headX - headR, headY - 6, headR * 2, 5);

    // Brazo de guardia o extensión de ataque
    const shoulderY = torsoY + 14;
    const activeInfo = this.getActiveAttackFrameInfo();

    ctx.strokeStyle = colors.skin;
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(this.x + this.facing * 6, shoulderY);
    if (activeInfo) {
      const reach = activeInfo.attack.hitbox.offsetX + activeInfo.attack.hitbox.width - 8;
      ctx.lineTo(this.x + this.facing * reach, shoulderY + 2);
    } else if (this.state === FIGHTER_STATES.BLOCK) {
      ctx.lineTo(this.x + this.facing * 20, shoulderY - 14);
    } else {
      ctx.lineTo(this.x + this.facing * 24, shoulderY + 10);
    }
    ctx.stroke();

    // Efecto visual de ataque activo o counter
    if (activeInfo) {
      if (activeInfo.attack.type === 'counter') {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(this.x, torsoY + torsoH * 0.4, 48, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        const tipX = this.x + this.facing * (activeInfo.attack.hitbox.offsetX + activeInfo.attack.hitbox.width);
        ctx.fillStyle = colors.secondary;
        ctx.beginPath();
        ctx.arc(tipX, shoulderY + 2, 10, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Flash por golpe recibido o armadura
    if (this.flashFrames > 0) {
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = this.flashColor;
      ctx.beginPath();
      ctx.roundRect(hurtbox.x, hurtbox.y, hurtbox.width, hurtbox.height, 8);
      ctx.fill();
    }

    ctx.restore();
  }

  #drawDebugBoxes(ctx) {
    const push = this.getWorldPushbox();
    const hurt = this.getWorldHurtbox();
    const hit = this.getWorldHitbox();

    ctx.save();
    ctx.lineWidth = 2;

    // Pushbox (amarillo)
    ctx.strokeStyle = '#facc15';
    ctx.fillStyle = 'rgba(250, 204, 21, 0.14)';
    ctx.fillRect(push.x, push.y, push.width, push.height);
    ctx.strokeRect(push.x, push.y, push.width, push.height);

    // Hurtbox (verde)
    ctx.strokeStyle = '#22c55e';
    ctx.fillStyle = 'rgba(34, 197, 94, 0.16)';
    ctx.fillRect(hurt.x, hurt.y, hurt.width, hurt.height);
    ctx.strokeRect(hurt.x, hurt.y, hurt.width, hurt.height);

    // Hitbox activa (rojo)
    if (hit) {
      ctx.strokeStyle = '#ef4444';
      ctx.fillStyle = 'rgba(239, 68, 68, 0.32)';
      ctx.fillRect(hit.x, hit.y, hit.width, hit.height);
      ctx.strokeRect(hit.x, hit.y, hit.width, hit.height);
    }

    ctx.restore();
  }
}
