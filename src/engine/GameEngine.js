import { GAME_CONFIG, FIGHTER_STATES, MATCH_PHASES } from '../config/constants.js';
import { Fighter } from '../entities/Fighter.js';
import { CombatSystem } from '../systems/CombatSystem.js';
import { SpecialStateSystem } from '../systems/SpecialStateSystem.js';
import { InputManager } from '../systems/InputManager.js';
import { AIController, DEFAULT_AI_DIFFICULTY, normalizeAIDifficulty } from '../systems/AIController.js';
import { buildModularFinisherSteps } from '../systems/FinisherChoreography.js';
import { Renderer } from '../graphics/Renderer.js';

export class GameEngine {
  constructor(canvas, spriteProcessor, onMatchEnd = null, audioSystem = null) {
    this.canvas = canvas;
    this.spriteProcessor = spriteProcessor;
    this.onMatchEnd = onMatchEnd;
    this.audioSystem = audioSystem;

    this.renderer = new Renderer(canvas);
    this.combatSystem = new CombatSystem();
    this.specialStateSystem = new SpecialStateSystem();
    this.inputManager = new InputManager();
    this.cpuDifficulty = DEFAULT_AI_DIFFICULTY;
    this.aiControllers = [
      new AIController(this.cpuDifficulty),
      new AIController(this.cpuDifficulty)
    ];

    this.fighters = [];
    this.mode = '1p-cpu';
    this.showHitboxes = false;
    this.useDemoChroma = false;

    this.rafId = null;
    this.lastTime = 0;
    this.accumulator = 0;
    this.paused = false;

    this.roundNumber = 1;
    this.roundWins = [0, 0];
    this.timerSeconds = GAME_CONFIG.ROUND_TIME_SECONDS;
    this.phase = MATCH_PHASES.IDLE; // INTRO | FIGHT | FINISHER_WINDOW | FINISHER_CINEMATIC | KO_DELAY | MATCH_END
    this.phaseTimer = 0;
    this.hitstopFrames = 0;
    this.impactFrame = null;
    this.pendingKoFinish = false;
    this.pendingTrainingFinisherWindow = false;
    this.finisherWindow = null;
    this.finisherCinematic = null;
    this.finisherWindowUsed = false;
    this.finisherCompleted = false;
    this.trainingFade = null;
    this.bannerText = '';
    this.matchConfig = null;
    this.lastRoundOutcome = null;

    // Estado auxiliar para Modo Entrenamiento (Training)
    this.trainingDummyIdleSec = 0;
    this.trainingMeterDelaySec = 0;
  }

  get isTraining() {
    return this.mode === 'training';
  }

  async startMatch(p1Data, p2Data, mode = '1p-cpu', options = {}) {
    this.stop();
    const resolvedCpuDifficulty =
      options.cpuDifficulty !== undefined
        ? normalizeAIDifficulty(options.cpuDifficulty)
        : this.cpuDifficulty;
    const p1Difficulty =
      options.p1Difficulty !== undefined
        ? normalizeAIDifficulty(options.p1Difficulty)
        : resolvedCpuDifficulty;
    const p2Difficulty =
      options.p2Difficulty !== undefined
        ? normalizeAIDifficulty(options.p2Difficulty)
        : resolvedCpuDifficulty;

    this.cpuDifficulty = resolvedCpuDifficulty;
    this.aiControllers[0].setDifficulty(p1Difficulty);
    this.aiControllers[1].setDifficulty(p2Difficulty);

    this.matchConfig = {
      p1Data,
      p2Data,
      mode,
      cpuDifficulty: resolvedCpuDifficulty,
      p1Difficulty: options.p1Difficulty !== undefined ? p1Difficulty : undefined,
      p2Difficulty: options.p2Difficulty !== undefined ? p2Difficulty : undefined
    };
    this.mode = mode;
    if (options.showHitboxes !== undefined) this.showHitboxes = options.showHitboxes;
    if (options.useDemoChroma !== undefined) this.useDemoChroma = options.useDemoChroma;

    const startLeft = GAME_CONFIG.STAGE_WIDTH * 0.5 - 210;
    const startRight = GAME_CONFIG.STAGE_WIDTH * 0.5 + 210;

    const f1 = new Fighter(p1Data, 0, startLeft, 1, this.spriteProcessor);
    const f2 = new Fighter(p2Data, 1, startRight, -1, this.spriteProcessor);
    this.fighters = [f1, f2];

    await Promise.all([
      f1.initSprites(this.useDemoChroma),
      f2.initSprites(this.useDemoChroma)
    ]);

    this.roundNumber = 1;
    this.roundWins = [0, 0];
    this.#setupRound();

    this.lastTime = performance.now();
    this.accumulator = 0;
    this.rafId = requestAnimationFrame((t) => this.#loop(t));
  }

  async rematch() {
    if (!this.matchConfig) return;
    await this.startMatch(this.matchConfig.p1Data, this.matchConfig.p2Data, this.matchConfig.mode, {
      showHitboxes: this.showHitboxes,
      useDemoChroma: this.useDemoChroma,
      cpuDifficulty: this.matchConfig.cpuDifficulty ?? this.cpuDifficulty,
      p1Difficulty: this.matchConfig.p1Difficulty,
      p2Difficulty: this.matchConfig.p2Difficulty
    });
  }

  setCpuDifficulty(difficulty, slotIndex = null) {
    const normalized = normalizeAIDifficulty(difficulty);
    if (slotIndex === 0 || slotIndex === 1) {
      this.aiControllers[slotIndex].setDifficulty(normalized);
      return normalized;
    }
    this.cpuDifficulty = normalized;
    this.aiControllers[0].setDifficulty(normalized);
    this.aiControllers[1].setDifficulty(normalized);
    return normalized;
  }

  getCpuDifficulty(slotIndex = null) {
    if (slotIndex === 0 || slotIndex === 1) {
      return this.aiControllers[slotIndex].getDifficulty();
    }
    return this.cpuDifficulty;
  }

  stop() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.paused = false;
  }

  canPause() {
    if (this.rafId === null || this.fighters.length !== 2) return false;
    return (
      this.phase !== MATCH_PHASES.IDLE &&
      this.phase !== MATCH_PHASES.FINISHER_CINEMATIC &&
      this.phase !== MATCH_PHASES.MATCH_END
    );
  }

  isPaused() {
    return this.paused;
  }

  setPaused(paused) {
    const next = Boolean(paused);
    if (next && !this.canPause()) return false;
    if (this.paused === next) return true;

    this.paused = next;
    this.inputManager.clearTransientState();
    if (!this.paused) {
      this.lastTime = performance.now();
      this.accumulator = 0;
    }
    return true;
  }

  setShowHitboxes(enabled) {
    this.showHitboxes = Boolean(enabled);
  }

  async setUseDemoChroma(enabled) {
    this.useDemoChroma = Boolean(enabled);
    if (this.fighters.length === 2) {
      await Promise.all(this.fighters.map((f) => f.initSprites(this.useDemoChroma)));
    }
  }

  #setupRound() {
    const startLeft = GAME_CONFIG.STAGE_WIDTH * 0.5 - 210;
    const startRight = GAME_CONFIG.STAGE_WIDTH * 0.5 + 210;
    this.fighters[0].resetForRound(startLeft, 1);
    this.fighters[1].resetForRound(startRight, -1);

    this.renderer.reset();
    this.inputManager.clearCommandHistory();
    this.aiControllers[0].reset();
    this.aiControllers[1].reset();
    this.hitstopFrames = 0;
    this.impactFrame = null;
    this.pendingKoFinish = false;
    this.pendingTrainingFinisherWindow = false;
    this.finisherWindow = null;
    this.finisherCinematic = null;
    this.finisherWindowUsed = false;
    this.finisherCompleted = false;
    this.trainingFade = null;
    this.lastRoundOutcome = null;
    this.trainingDummyIdleSec = 0;
    this.trainingMeterDelaySec = 0;

    if (this.isTraining) {
      this.timerSeconds = Infinity;
      this.fighters[0].meter = this.fighters[0].maxMeter;
      this.fighters[1].meter = 0;
      this.phase = 'INTRO';
      this.phaseTimer = 0.65;
      this.bannerText = 'ENTRENAMIENTO';
    } else {
      this.timerSeconds = GAME_CONFIG.ROUND_TIME_SECONDS;
      this.phase = 'INTRO';
      this.phaseTimer = 1.45;
      this.bannerText = `ROUND ${this.roundNumber}`;
    }

    for (const f of this.fighters) {
      this.audioSystem?.playFighterCue(f.config, 'round_intro');
    }
  }

  #loop(now) {
    if (this.paused) {
      this.lastTime = now;
      this.accumulator = 0;
      this.rafId = requestAnimationFrame((t) => this.#loop(t));
      return;
    }

    const frameTime = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;
    this.accumulator += frameTime;

    while (this.accumulator >= GAME_CONFIG.FIXED_DT) {
      this.#stepFixed(GAME_CONFIG.FIXED_DT);
      this.accumulator -= GAME_CONFIG.FIXED_DT;
    }

    this.renderer.render({
      fighters: this.fighters,
      timerSeconds: this.timerSeconds,
      roundNumber: this.roundNumber,
      roundWins: this.roundWins,
      bannerText: this.bannerText,
      showHitboxes: this.showHitboxes,
      useDemoChroma: this.useDemoChroma,
      mode: this.mode,
      phase: this.phase,
      impactFrame: this.impactFrame,
      finisherWindow: this.finisherWindow,
      finisherCinematic: this.finisherCinematic,
      screenFadeAlpha: this.#getScreenFadeAlpha()
    });

    // Garantizar que cada Impact Frame se haya pintado en pantalla antes de descontar framesLeft
    if (this.impactFrame) {
      this.impactFrame.painted = true;
    }

    this.rafId = requestAnimationFrame((t) => this.#loop(t));
  }

  #getScreenFadeAlpha() {
    if (!this.trainingFade) return 0;
    const { phase, frame, halfDuration } = this.trainingFade;
    const denom = Math.max(1, halfDuration);
    if (phase === 'out') {
      return Math.min(1, frame / denom);
    }
    return Math.max(0, 1 - frame / denom);
  }

  #stepTrainingFade() {
    const fade = this.trainingFade;
    if (!fade) return false;

    fade.frame += 1;
    if (fade.phase === 'out' && fade.frame >= fade.halfDuration) {
      // En negro total: reiniciar banderas, cámara y posiciones iniciales sin pop visual
      const startLeft = GAME_CONFIG.STAGE_WIDTH * 0.5 - 210;
      const startRight = GAME_CONFIG.STAGE_WIDTH * 0.5 + 210;
      this.fighters[0].resetForRound(startLeft, 1);
      this.fighters[1].resetForRound(startRight, -1);
      this.fighters[0].meter = this.fighters[0].maxMeter;
      this.fighters[1].meter = 0;

      this.renderer.reset();
      this.inputManager.clearCommandHistory();
      this.finisherWindow = null;
      this.finisherCinematic = null;
      this.finisherWindowUsed = false;
      this.finisherCompleted = false;
      this.hitstopFrames = 0;
      this.impactFrame = null;
      this.phase = MATCH_PHASES.FIGHT;

      fade.phase = 'in';
      fade.frame = 0;
      return true;
    }

    if (fade.phase === 'in' && fade.frame >= fade.halfDuration) {
      this.trainingFade = null;
      return false;
    }

    return true;
  }

  #getImpactPriority(type) {
    switch (type) {
      case 'ko':
        return 4;
      case 'super':
        return 3;
      case 'special_t':
        return 2;
      case 'parry':
        return 1;
      default:
        return 0;
    }
  }

  #stepFixed(dt) {
    this.renderer.updateEffects();

    if (this.impactFrame && this.impactFrame.painted) {
      this.impactFrame.painted = false;
      this.impactFrame.framesLeft -= 1;
      if (this.impactFrame.framesLeft <= 0) {
        this.impactFrame = null;
      }
    }

    // En combates con reloj, si el tiempo llega a 0 durante un hitstop sin KO pendiente, resolver de inmediato
    if (!this.isTraining && this.phase === 'FIGHT' && this.timerSeconds <= 0 && !this.pendingKoFinish) {
      this.hitstopFrames = 0;
      this.impactFrame = null;
      this.#finishRound('timeout');
      this.inputManager.endFrame();
      return;
    }

    if (this.hitstopFrames > 0 || this.impactFrame) {
      if (this.hitstopFrames > 0) {
        this.hitstopFrames -= 1;
      }
      if (this.hitstopFrames === 0 && !this.impactFrame) {
        if (this.pendingTrainingFinisherWindow) {
          this.pendingTrainingFinisherWindow = false;
          this.#enterFinisherWindow(0, 1);
        } else if (this.pendingKoFinish) {
          this.pendingKoFinish = false;
          this.#resolveKoOrFinisherWindow();
        }
      }
      this.inputManager.endFrame();
      return;
    }

    if (this.trainingFade) {
      this.#stepTrainingFade();
      this.inputManager.endFrame();
      return;
    }

    // Tecla F7 exclusiva de Entrenamiento: coloca a ambos a distancia ideal y lanza el Finisher al instante
    if (
      this.isTraining &&
      (this.phase === MATCH_PHASES.FIGHT || this.phase === MATCH_PHASES.FINISHER_WINDOW) &&
      this.inputManager.consumeDebugFinisherKey()
    ) {
      this.#triggerTrainingDebugFinisher();
      this.inputManager.endFrame();
      return;
    }

    if (this.phase === MATCH_PHASES.FINISHER_WINDOW) {
      this.#stepFinisherWindow(dt);
      this.inputManager.endFrame();
      return;
    }

    if (this.phase === MATCH_PHASES.FINISHER_CINEMATIC) {
      this.#stepFinisherCinematic(dt);
      this.inputManager.endFrame();
      return;
    }

    if (this.phase === 'INTRO') {
      this.phaseTimer -= dt;
      if (!this.isTraining && this.phaseTimer <= 0.45) {
        this.bannerText = 'FIGHT!';
      }
      if (this.phaseTimer <= 0) {
        this.phase = 'FIGHT';
        this.bannerText = '';
      }
      this.inputManager.endFrame();
      return;
    }

    if (this.phase === 'KO_DELAY') {
      this.phaseTimer -= dt;
      if (this.finisherCinematic?.showFinishBanner) {
        this.finisherCinematic.finishBannerAge += 1;
      }
      // Permitir que las físicas de caída/victoria terminen sin aceptar entradas nuevas
      const empty = {};
      this.fighters[0].update(empty, this.fighters[1], null, dt);
      this.fighters[1].update(empty, this.fighters[0], null, dt);

      if (this.phaseTimer <= 0) {
        this.#advanceAfterRound();
      }
      this.inputManager.endFrame();
      return;
    }

    if (this.phase === 'MATCH_END') {
      if (this.finisherCinematic?.showFinishBanner) {
        this.finisherCinematic.finishBannerAge += 1;
      }
      this.inputManager.endFrame();
      return;
    }

    // Fase FIGHT activa
    if (!this.isTraining) {
      this.timerSeconds = Math.max(0, this.timerSeconds - dt);
      if (this.timerSeconds <= 0) {
        this.#finishRound('timeout');
        this.inputManager.endFrame();
        return;
      }
    }

    const [f1, f2] = this.fighters;
    const prevF1Meter = f1.meter;
    const prevF2Hp = f2.hp;

    // Atajo en Entrenamiento: disparar Fatality con buffer permisivo cuando el saco tiene <= 30% de vida
    if (this.isTraining && f1.finisher && f2.hp <= f2.maxHp * 0.3) {
      const finCfg = f1.finisher;
      const dist = Math.abs(f1.x - f2.x);
      const effectiveRange = Math.max(finCfg.maxRange || 340, 440);
      const canExec = this.#canFighterTriggerFinisher(f1);
      const seqMatched = this.inputManager.checkCommandSequence(0, finCfg.command, f1.facing);

      if (seqMatched && canExec && dist <= effectiveRange) {
        console.log(`[Finisher] comando detectado (atajo Entrenamiento <=30% HP) -> ${finCfg.name}`);
        this.inputManager.clearCommandHistory(0);
        this.#startFinisherCinematic(0, 1);
        this.inputManager.endFrame();
        return;
      }

      if (this.inputManager.justPressed.has('KeyR') && seqMatched) {
        const reasons = [];
        if (!canExec) reasons.push(`estado no permitido (${f1.state}, grounded=${f1.isGrounded()})`);
        if (dist > effectiveRange) reasons.push(`distancia ${Math.round(dist)}px > ${effectiveRange}px`);
        console.log(`[Finisher] bloqueado por: ${reasons.join(' | ')}`);
      }
    }

    const p1IsCpu = this.mode === 'cpu-cpu';
    const p2IsCpu = this.mode === '1p-cpu' || this.mode === 'cpu-cpu';

    const input1 = p1IsCpu
      ? this.aiControllers[0].getInput(f1, f2)
      : this.inputManager.getPlayerInput(0, f1.facing);
    const input2 = this.isTraining
      ? {}
      : p2IsCpu
        ? this.aiControllers[1].getInput(f2, f1)
        : this.inputManager.getPlayerInput(1, f2.facing);

    f1.update(input1, f2, this.specialStateSystem, dt);
    f2.update(input2, f1, this.specialStateSystem, dt);

    // Callouts por activación de estado especial y sonidos propios del luchador
    for (const f of this.fighters) {
      if (f.pendingAudioCues?.length > 0) {
        for (const cue of f.pendingAudioCues) {
          this.audioSystem?.playFighterCue(f.config, cue);
        }
        f.pendingAudioCues.length = 0;
      }
      if (f.pendingCallout) {
        this.renderer.spawnCallout(f.x, f.y - 150, f.pendingCallout.text, f.pendingCallout.color);
        this.renderer.spawnSpark(f.x, f.y - 75, f.pendingCallout.color, 16);
        f.pendingCallout = null;
      }
    }

    this.combatSystem.resolvePushboxes(f1, f2);
    const events = this.combatSystem.resolveAttacks(f1, f2, [input1, input2]);

    for (const ev of events) {
      this.audioSystem?.playCombatEvent(ev);
      this.renderer.spawnSpark(ev.x, ev.y, ev.color, ev.type === 'block' ? 7 : 14);

      const candidateImpact =
        this.isTraining && ev.impactFrame?.type === 'ko' && prevF2Hp <= 1
          ? ev.fallbackImpactFrame
          : ev.impactFrame;

      if (candidateImpact && candidateImpact.framesLeft > 0) {
        const nextPrio = this.#getImpactPriority(candidateImpact.type);
        const curPrio = this.impactFrame ? this.#getImpactPriority(this.impactFrame.type) : 0;
        if (nextPrio >= curPrio) {
          this.impactFrame = { ...candidateImpact, painted: false };
        }
      }

      if (ev.shake > 0) {
        const shakeDuration = candidateImpact
          ? Math.max(8, ev.hitstop || 10)
          : 10;
        this.renderer.triggerShake(ev.shake, shakeDuration);
      }
      if (ev.hitstop > 0) this.hitstopFrames = Math.max(this.hitstopFrames, ev.hitstop);
      if (ev.callout && !(this.isTraining && ev.type === 'ko')) {
        this.renderer.spawnCallout(ev.x, ev.y - 36, ev.callout, ev.color);
      }
    }

    if (this.isTraining) {
      if (prevF2Hp > 1 && f2.hp <= 0 && f1.config.finisher) {
        f2.hp = 1;
        f2.state = FIGHTER_STATES.HITSTUN;
        f2.stateFrame = 0;
        f2.vx = 0;
        f2.vy = 0;
        f2.y = GAME_CONFIG.GROUND_Y;
        if (this.hitstopFrames > 0 || this.impactFrame) {
          this.pendingTrainingFinisherWindow = true;
        } else {
          this.#enterFinisherWindow(0, 1);
        }
        this.inputManager.endFrame();
        return;
      }
      this.#updateTrainingState(f1, f2, prevF1Meter, prevF2Hp, dt);
      this.inputManager.endFrame();
      return;
    }

    // Comprobar fin de ronda por KO o Tiempo (esperando el hitstop dramático si hubo KO)
    if (f1.hp <= 0 || f2.hp <= 0 || this.timerSeconds <= 0) {
      if (f1.hp <= 0 || f2.hp <= 0) {
        if (this.hitstopFrames > 0 || this.impactFrame) {
          this.pendingKoFinish = true;
        } else {
          this.#resolveKoOrFinisherWindow();
        }
      } else {
        this.#finishRound('timeout');
      }
    }

    this.inputManager.endFrame();
  }

  #updateTrainingState(f1, f2, prevF1Meter, prevF2Hp, dt) {
    // 1. El saco de pruebas (J2) nunca queda fuera de combate permanente
    if (f2.hp <= 0 || f2.state === FIGHTER_STATES.KO) {
      f2.hp = 1;
      if (f2.state === FIGHTER_STATES.KO) {
        f2.state = FIGHTER_STATES.KNOCKDOWN;
        f2.stateFrame = 0;
        f2.knockdownFrames = 32;
      }
    }

    // 2. Regeneración de vida de J2 tras unos segundos sin recibir golpes
    const dummyTookHit =
      f2.hp < prevF2Hp ||
      f2.state === FIGHTER_STATES.HITSTUN ||
      f2.state === FIGHTER_STATES.KNOCKDOWN ||
      f2.state === FIGHTER_STATES.BLOCK ||
      f2.state === FIGHTER_STATES.PARRY;

    if (dummyTookHit) {
      this.trainingDummyIdleSec = 0;
    } else {
      this.trainingDummyIdleSec += dt;
      if (this.trainingDummyIdleSec >= 2.2 && f2.hp < f2.maxHp) {
        f2.hp = Math.min(f2.maxHp, f2.hp + f2.maxHp * 0.95 * dt);
      }
    }

    // 3. Regenerar vida de J1 si probó estados con drenaje de HP (ej. Advance)
    if (!f1.activeSpecialState?.hpDrainPerSec && f1.hp < f1.maxHp) {
      f1.hp = Math.min(f1.maxHp, f1.hp + f1.maxHp * 0.7 * dt);
    }

    // 4. Recarga automática de energía (100%) y enfriamiento rápido para probar Súpers (R) y Estados (T)
    if (f1.meter < prevF1Meter - 1) {
      this.trainingMeterDelaySec = 0.35;
    } else if (this.trainingMeterDelaySec > 0) {
      this.trainingMeterDelaySec = Math.max(0, this.trainingMeterDelaySec - dt);
    }

    if (this.trainingMeterDelaySec <= 0 && f1.meter < f1.maxMeter) {
      f1.meter = Math.min(f1.maxMeter, f1.meter + 120 * dt);
    }

    for (const key of Object.keys(f1.specialCooldowns)) {
      if (f1.specialCooldowns[key] > 0.25) {
        f1.specialCooldowns[key] = 0.25;
      }
    }
  }

  #haltFighterOnRoundEnd(fighter, isWinner, options = {}) {
    const { preserveFinisherPose = false } = options;
    fighter.currentAttack = null;
    fighter.currentAttackKey = null;
    fighter.dashTimer = 0;
    fighter.vx = 0;

    if (preserveFinisherPose && isWinner) {
      fighter.state = FIGHTER_STATES.FINISHER;
      fighter.holdFinisherEndPose = true;
      return;
    }

    if (fighter.hp <= 0) {
      fighter.state = FIGHTER_STATES.KO;
      fighter.stateFrame = 0;
      return;
    }

    if (isWinner) {
      fighter.state = FIGHTER_STATES.VICTORY;
      fighter.stateFrame = 0;
      this.audioSystem?.playFighterCue(fighter.config, 'victory');
    } else if (
      fighter.state !== FIGHTER_STATES.HITSTUN &&
      fighter.state !== FIGHTER_STATES.KNOCKDOWN
    ) {
      fighter.state = FIGHTER_STATES.IDLE;
      fighter.stateFrame = 0;
    }
  }

  #canFighterTriggerFinisher(fighter) {
    if (!fighter || !fighter.isGrounded()) return false;
    if (
      fighter.state === FIGHTER_STATES.IDLE ||
      fighter.state === FIGHTER_STATES.WALK_FORWARD ||
      fighter.state === FIGHTER_STATES.WALK_BACK ||
      fighter.state === FIGHTER_STATES.CROUCH ||
      fighter.state === FIGHTER_STATES.DASH_FORWARD ||
      fighter.state === FIGHTER_STATES.DASH_BACK ||
      fighter.state === FIGHTER_STATES.STATE_ACTIVATE
    ) {
      return true;
    }
    // Permitir cancelar desde frames de recuperación de un golpe normal
    if (fighter.state === FIGHTER_STATES.ATTACK && fighter.currentAttack) {
      const recoveryStart = fighter.currentAttack.startup + fighter.currentAttack.active;
      return fighter.stateFrame >= recoveryStart;
    }
    return false;
  }

  #triggerTrainingDebugFinisher() {
    const [f1, f2] = this.fighters;
    const winnerIdx = f1?.finisher ? 0 : f2?.finisher ? 1 : -1;
    if (winnerIdx === -1) {
      console.log('[Finisher] F7 ignorado: ningún luchador en pantalla tiene bloque finisher.');
      return;
    }
    const loserIdx = 1 - winnerIdx;
    const winner = this.fighters[winnerIdx];
    const loser = this.fighters[loserIdx];

    const centerX = GAME_CONFIG.STAGE_WIDTH * 0.5;
    loser.x = centerX + 85;
    loser.y = GAME_CONFIG.GROUND_Y;
    loser.vx = 0;
    loser.vy = 0;
    loser.hp = 1;
    loser.hiddenByFinisher = false;

    winner.x = centerX - 95;
    winner.y = GAME_CONFIG.GROUND_Y;
    winner.vx = 0;
    winner.vy = 0;
    winner.facing = 1;
    loser.facing = -1;

    console.log(`[Finisher] Atajo F7 en Entrenamiento -> iniciando ${winner.finisher.name}`);
    this.inputManager.clearCommandHistory();
    this.#startFinisherCinematic(winnerIdx, loserIdx);
  }

  #canTriggerMatchFinisher(winnerIdx) {
    const winner = this.fighters[winnerIdx];
    if (!winner?.finisher) return false;
    if (this.finisherWindowUsed) return false;
    return this.roundWins[winnerIdx] + 1 >= GAME_CONFIG.ROUNDS_TO_WIN;
  }

  #resolveKoOrFinisherWindow() {
    const [f1, f2] = this.fighters;
    if (!(f1.hp <= 0 && f2.hp <= 0) && (f1.hp <= 0 || f2.hp <= 0)) {
      const winnerIdx = f1.hp <= 0 ? 1 : 0;
      const loserIdx = 1 - winnerIdx;
      if (this.#canTriggerMatchFinisher(winnerIdx)) {
        this.#enterFinisherWindow(winnerIdx, loserIdx);
        return;
      }
    }
    this.#finishRound('ko');
  }

  #buildFinisherCommandSteps(command, playerIndex, facing) {
    const raw = Array.isArray(command) && command.length > 0 ? command : ['down', 'down', 'forward', 'super'];
    const tokenToArrow = (tok) => {
      const t = String(tok).toLowerCase();
      if (t === 'down') return '↓';
      if (t === 'up') return '↑';
      if (t === 'forward') return facing === 1 ? '→' : '←';
      if (t === 'back') return facing === 1 ? '←' : '→';
      if (t === 'left') return '←';
      if (t === 'right') return '→';
      return t.toUpperCase();
    };

    const last = String(raw[raw.length - 1]).toLowerCase();
    const hasFinalBtn = last !== 'down' && last !== 'up' && last !== 'forward' && last !== 'back' && last !== 'left' && last !== 'right';
    const dirTokens = hasFinalBtn ? raw.slice(0, -1) : raw;
    const finalKey = playerIndex === 0 ? 'R' : 'U';

    return {
      directionalLabels: dirTokens.map(tokenToArrow),
      finalKeyLabel: finalKey
    };
  }

  #formatFinisherCommandHint(playerIndex, facing, command = null) {
    const { directionalLabels, finalKeyLabel } = this.#buildFinisherCommandSteps(command, playerIndex, facing);
    return `${directionalLabels.join('  ')}  +  ${finalKeyLabel}`;
  }

  #enterFinisherWindow(winnerIdx, loserIdx) {
    const winner = this.fighters[winnerIdx];
    const loser = this.fighters[loserIdx];
    if (!winner?.config?.finisher || !loser) {
      this.#finishRound('ko');
      return;
    }

    this.finisherWindowUsed = true;
    this.phase = MATCH_PHASES.FINISHER_WINDOW;
    this.bannerText = '';

    // Mantener al rival derrotado tambaleándose en pie durante ~3.5s (210 frames)
    loser.hp = 1;
    loser.currentAttack = null;
    loser.currentAttackKey = null;
    loser.vx = 0;
    loser.vy = 0;
    loser.y = GAME_CONFIG.GROUND_Y;
    loser.invulnFrames = 0;
    loser.hiddenByFinisher = false;
    loser.state = FIGHTER_STATES.DIZZY;
    loser.stateFrame = 0;

    winner.currentAttack = null;
    winner.currentAttackKey = null;
    winner.vx = 0;
    if (winner.isGrounded()) {
      winner.state = FIGHTER_STATES.IDLE;
      winner.stateFrame = 0;
    }
    winner.facing = loser.x >= winner.x ? 1 : -1;
    loser.facing = -winner.facing;

    this.inputManager.clearCommandHistory(winnerIdx);
    this.aiControllers[winnerIdx].finisherPlan = null;
    const cmdSteps = this.#buildFinisherCommandSteps(winner.finisher.command, winnerIdx, winner.facing);
    this.finisherWindow = {
      winnerIdx,
      loserIdx,
      framesLeft: 210,
      totalFrames: 210,
      finisherName: winner.finisher.name,
      commandHint: this.#formatFinisherCommandHint(winnerIdx, winner.facing, winner.finisher.command),
      commandSteps: cmdSteps,
      completedSteps: 0
    };

    const effectiveRange = Math.max(winner.finisher.maxRange || 340, 440);
    console.log(
      `[Finisher] ventana abierta -> ${winner.config.name} (${winner.finisher.name}) | comando: ${this.finisherWindow.commandHint} | rango <= ${effectiveRange}px`
    );

    this.audioSystem?.playSystemCue('finish_him');
  }

  #stepFinisherWindow(dt) {
    if (!this.finisherWindow) {
      this.#finishRound('ko');
      return;
    }

    const { winnerIdx, loserIdx } = this.finisherWindow;
    const winner = this.fighters[winnerIdx];
    const loser = this.fighters[loserIdx];
    const finCfg = winner?.finisher;

    if (!finCfg) {
      this.finisherWindow = null;
      this.#finishRound('ko');
      return;
    }

    loser.y = GAME_CONFIG.GROUND_Y;
    loser.vy = 0;
    if (loser.state !== FIGHTER_STATES.DIZZY) {
      loser.state = FIGHTER_STATES.DIZZY;
    }

    this.finisherWindow.commandHint = this.#formatFinisherCommandHint(winnerIdx, winner.facing, finCfg.command);
    this.finisherWindow.commandSteps = this.#buildFinisherCommandSteps(finCfg.command, winnerIdx, winner.facing);

    const winnerIsCpu =
      (winnerIdx === 0 && this.mode === 'cpu-cpu') ||
      (winnerIdx === 1 && (this.mode === '1p-cpu' || this.mode === 'cpu-cpu'));
    const dist = Math.abs(winner.x - loser.x);
    const effectiveRange = Math.max(finCfg.maxRange || 340, 440);
    const inRange = dist <= effectiveRange;
    const canExec = this.#canFighterTriggerFinisher(winner);

    // 1. Comprobar secuencia permisiva (buffer 2.0 s) con prioridad absoluta ANTES de que Fighter.update vea R/U
    let cpuFinisherInput = null;
    if (!winnerIsCpu) {
      const progress = this.inputManager.getCommandSequenceProgress(winnerIdx, finCfg.command, winner.facing);
      this.finisherWindow.completedSteps = progress.completedCount;

      const superCode = winnerIdx === 0 ? 'KeyR' : 'KeyU';
      const superJustPressed = this.inputManager.justPressed.has(superCode);
      const seqMatched = this.inputManager.checkCommandSequence(
        winnerIdx,
        finCfg.command,
        winner.facing
      );

      if (seqMatched && inRange && canExec) {
        console.log(`[Finisher] comando detectado -> iniciando ${finCfg.name} (dist=${Math.round(dist)}px)`);
        this.inputManager.clearCommandHistory(winnerIdx);
        this.#startFinisherCinematic(winnerIdx, loserIdx);
        return;
      }

      if (superJustPressed) {
        const reasons = [];
        if (!seqMatched) {
          const buf = this.inputManager.getRecentCommandSummary(winnerIdx, 2000);
          reasons.push(`secuencia incompleta (buffer: [${buf.join(', ')}])`);
        }
        if (!inRange) reasons.push(`fuera de rango (${Math.round(dist)}px > ${effectiveRange}px)`);
        if (!canExec) reasons.push(`estado bloqueado (${winner.state}, grounded=${winner.isGrounded()})`);
        console.log(`[Finisher] bloqueado por: ${reasons.join(' | ')}`);
      }
    } else {
      this.finisherWindow.completedSteps = 0;
      const cpuAction = this.aiControllers[winnerIdx].getFinisherWindowAction(
        winner,
        loser,
        this.finisherWindow,
        canExec
      );
      if (cpuAction.triggerFinisher && inRange && canExec) {
        this.#startFinisherCinematic(winnerIdx, loserIdx);
        return;
      }
      cpuFinisherInput = cpuAction.input;
    }

    // 2. Movimiento libre del ganador mientras corre la cuenta de ¡ACÁBALO!
    // Bloqueamos el Super normal (R/U) dentro de FINISHER_WINDOW para que un intento de Fatality
    // nunca lance el Super normal por accidente y cierre la ronda antes de tiempo.
    const rawWinInput = winnerIsCpu
      ? cpuFinisherInput || {}
      : this.inputManager.getPlayerInput(winnerIdx, winner.facing);
    const winInput = { ...rawWinInput, super: false };

    winner.update(winInput, loser, this.specialStateSystem, dt);
    loser.update({}, winner, null, dt);

    if (winner.pendingAudioCues?.length > 0) {
      for (const cue of winner.pendingAudioCues) {
        this.audioSystem?.playFighterCue(winner.config, cue);
      }
      winner.pendingAudioCues.length = 0;
    }

    this.combatSystem.resolvePushboxes(this.fighters[0], this.fighters[1]);
    const pairInputs = winnerIdx === 0 ? [winInput, {}] : [{}, winInput];
    const events = this.combatSystem.resolveAttacks(this.fighters[0], this.fighters[1], pairInputs);

    // 3. Si el ganador conecta cualquier golpe normal, cerrar con KO estándar
    if (events.length > 0) {
      for (const ev of events) {
        this.audioSystem?.playCombatEvent(ev);
        this.renderer.spawnSpark(ev.x, ev.y, ev.color, 14);
        if (ev.shake > 0) this.renderer.triggerShake(ev.shake, 12);
        if (ev.hitstop > 0) this.hitstopFrames = Math.max(this.hitstopFrames, ev.hitstop);
      }
      this.finisherWindow = null;

      if (this.isTraining) {
        this.finisherWindowUsed = false;
        loser.hp = 1;
        loser.state = FIGHTER_STATES.KNOCKDOWN;
        loser.stateFrame = 0;
        loser.knockdownFrames = 32;
        this.phase = MATCH_PHASES.FIGHT;
        return;
      }

      loser.hp = 0;
      loser.state = FIGHTER_STATES.KO;
      loser.stateFrame = 0;
      if (this.hitstopFrames > 0) {
        this.pendingKoFinish = true;
        this.phase = MATCH_PHASES.FIGHT;
      } else {
        this.#finishRound('ko');
      }
      return;
    }

    // 4. Expiración de la ventana de 210 frames (~3.5s)
    this.finisherWindow.framesLeft -= 1;
    if (this.finisherWindow.framesLeft <= 0) {
      this.finisherWindow = null;
      if (this.isTraining) {
        this.finisherWindowUsed = false;
        loser.hp = 1;
        loser.state = FIGHTER_STATES.KNOCKDOWN;
        loser.stateFrame = 0;
        loser.knockdownFrames = 30;
        this.phase = MATCH_PHASES.FIGHT;
        return;
      }
      loser.hp = 0;
      loser.state = FIGHTER_STATES.KO;
      loser.stateFrame = 0;
      this.#finishRound('ko');
    }
  }

  #buildFinisherSteps(winnerConfig, finCfg) {
    return buildModularFinisherSteps(winnerConfig, finCfg);
  }

  #startFinisherCinematic(winnerIdx, loserIdx) {
    const winner = this.fighters[winnerIdx];
    const loser = this.fighters[loserIdx];
    const finCfg = winner?.config?.finisher;
    if (!finCfg) return;

    this.finisherWindow = null;
    this.phase = MATCH_PHASES.FINISHER_CINEMATIC;
    this.bannerText = '';
    this.hitstopFrames = 0;
    this.impactFrame = null;

    // Asegurar margen lateral suficiente en el escenario para que la coreografía no se corte
    const safeMinX = GAME_CONFIG.STAGE_PADDING + 150;
    const safeMaxX = GAME_CONFIG.STAGE_WIDTH - GAME_CONFIG.STAGE_PADDING - 150;
    loser.x = Math.max(safeMinX, Math.min(safeMaxX, loser.x));
    loser.y = GAME_CONFIG.GROUND_Y;
    loser.vx = 0;
    loser.vy = 0;
    loser.currentAttack = null;
    loser.currentAttackKey = null;
    loser.state = FIGHTER_STATES.DIZZY;
    loser.stateFrame = 0;
    loser.hiddenByFinisher = false;

    const facing = loser.x > winner.x ? 1 : loser.x < winner.x ? -1 : winner.facing;
    winner.facing = facing;
    loser.facing = -facing;

    winner.y = GAME_CONFIG.GROUND_Y;
    winner.vx = 0;
    winner.vy = 0;
    winner.currentAttack = null;
    winner.currentAttackKey = null;
    winner.afterimages = [];
    winner.state = FIGHTER_STATES.IDLE;
    winner.stateFrame = 0;
    winner.finisherFrameIndex = 0;

    const contactOffset = Number(finCfg.contactOffset ?? 56);
    const contactX = Math.max(
      GAME_CONFIG.STAGE_PADDING + 60,
      Math.min(GAME_CONFIG.STAGE_WIDTH - GAME_CONFIG.STAGE_PADDING - 60, loser.x - facing * contactOffset)
    );

    const steps = this.#buildFinisherSteps(winner.config, finCfg);

    this.finisherCinematic = {
      winnerIdx,
      loserIdx,
      finisherName: finCfg.name || 'KENGAN FINISH',
      bannerTitle: 'KENGAN FINISH',
      introBannerText: null,
      introBannerFrames: 0,
      shadowIntro: {
        frame: 0,
        totalFrames: 20
      },
      shadowMorphProgress: 0,
      loserShadowAlpha: 0,
      steps,
      stepIndex: 0,
      stepFrame: 0,
      startX: winner.x,
      contactX,
      targetZoom: 1.04,
      focusX: (winner.x + loser.x) * 0.5,
      focusY: GAME_CONFIG.GROUND_Y - 102,
      darkFlashFrames: 0,
      maxDarkFlashFrames: 4,
      hitFlashFrames: 0,
      maxHitFlashFrames: 3,
      hitFlashColor: '#ffffff',
      showFinishBanner: false,
      finishBannerAge: 0,
      trainingPostVictoryFrames: 0
    };

    this.audioSystem?.playSystemCue('finisher_shadow_morph');
  }

  #applyFinisherStepEffects(step) {
    if (!step || !this.finisherCinematic) return;
    const cin = this.finisherCinematic;
    const { winnerIdx, loserIdx } = cin;
    const winner = this.fighters[winnerIdx];
    const loser = this.fighters[loserIdx];

    winner.finisherFrameIndex = step.frame;
    loser.hiddenByFinisher = Boolean(step.hideOpponent);
    cin.targetZoom = step.zoom || 1.18;

    if (step.introBanner) {
      cin.introBannerText = step.introBanner;
      cin.introBannerFrames = 78;
    }

    if (step.bannerTitle) {
      cin.bannerTitle = step.bannerTitle;
    }

    if (step.snapToContact || (step.frame === 1 && step.hideOpponent)) {
      winner.x = cin.contactX;
    }
    if (step.shiftX) {
      const nextX = winner.x + winner.facing * step.shiftX;
      winner.x = Math.max(
        GAME_CONFIG.STAGE_PADDING + 80,
        Math.min(GAME_CONFIG.STAGE_WIDTH - GAME_CONFIG.STAGE_PADDING - 80, nextX)
      );
    }

    cin.focusX = step.hideOpponent
      ? winner.x + (step.frame <= 9 ? winner.facing * 24 : 0)
      : (winner.x + loser.x) * 0.5;
    cin.focusY = GAME_CONFIG.GROUND_Y - (step.frame >= 7 && step.frame <= 9 ? 94 : 108);

    if (step.darkFlash) {
      cin.darkFlashFrames = step.darkFlash;
      cin.maxDarkFlashFrames = step.darkFlash;
    }

    if (Array.isArray(step.hitFlash)) {
      cin.hitFlashFrames = step.hitFlash[0];
      cin.maxHitFlashFrames = step.hitFlash[0];
      cin.hitFlashColor = step.hitFlash[1] || '#ffffff';
    }

    if (step.hitstop) {
      this.hitstopFrames = Math.max(this.hitstopFrames, step.hitstop);
    }

    if (step.sfx) {
      this.audioSystem?.playSystemCue(step.sfx);
    }

    if (Array.isArray(step.shake)) {
      this.renderer.triggerShake(step.shake[0], step.shake[1]);
    }

    if (Array.isArray(step.spark)) {
      const [ox, oy, color] = step.spark;
      this.renderer.spawnSpark(winner.x + winner.facing * ox, winner.y + oy, color || '#fde047', 16);
    }

    const impactPointX = winner.x + winner.facing * 56;
    if (step.spawnCraterAtWinner) {
      this.renderer.spawnCrater(winner.x, GAME_CONFIG.GROUND_Y);
    } else if (step.spawnCrater) {
      this.renderer.spawnCrater(impactPointX, GAME_CONFIG.GROUND_Y);
    }

    if (step.spawnBloodPoolAtCenter) {
      this.renderer.spawnBloodPool(winner.x, GAME_CONFIG.GROUND_Y, 64);
    } else if (step.spawnBloodPool) {
      this.renderer.spawnBloodPool(winner.x + winner.facing * 42, GAME_CONFIG.GROUND_Y, 64);
    }

    if (step.dustBurst === 'slam') {
      this.renderer.spawnDustBurst(impactPointX, GAME_CONFIG.GROUND_Y, 26, 'slam');
    } else if (step.dustBurst === 'sweep') {
      this.renderer.spawnDustBurst(winner.x + winner.facing * 72, GAME_CONFIG.GROUND_Y, 16, 'sweep');
    } else if (step.dustBurst === 'rei_skid') {
      this.renderer.spawnDustBurst(winner.x + winner.facing * 95, GAME_CONFIG.GROUND_Y, 18, 'sweep');
    }

    if (step.steamBurst === 'crimson') {
      this.renderer.spawnDustBurst(winner.x, winner.y - 84, 14, 'crimson_steam');
    } else if (step.steamBurst === 'white') {
      this.renderer.spawnDustBurst(winner.x, winner.y - 96, 16, 'white_steam');
    }

    if (step.bloodBurst === 'rip') {
      this.renderer.spawnBloodSplatter(winner.x, winner.y - 118, 38, 1.25);
    } else if (step.bloodBurst === 'halves') {
      this.renderer.spawnBloodSplatter(winner.x - 56, winner.y - 108, 22, 0.9);
      this.renderer.spawnBloodSplatter(winner.x + 56, winner.y - 108, 22, 0.9);
    } else if (step.bloodBurst === 'slam') {
      this.renderer.spawnBloodSplatter(impactPointX, GAME_CONFIG.GROUND_Y - 14, 34, 1.15);
    } else if (step.bloodBurst === 'rei_hit') {
      this.renderer.spawnBloodSplatter(winner.x, GAME_CONFIG.GROUND_Y - 104, 24, 1.0);
    } else if (step.bloodBurst === 'rei_fountain') {
      this.renderer.spawnBloodFountain(winner.x, GAME_CONFIG.GROUND_Y - 114, -winner.facing, 46);
    } else if (step.bloodBurst === 'kanoh_head_fountain') {
      this.renderer.spawnBloodFountain(winner.x + winner.facing * 64, GAME_CONFIG.GROUND_Y - 122, winner.facing * 0.25, 56);
    } else if (step.bloodBurst === 'pierce_back') {
      this.renderer.spawnBackBloodExplosion(
        winner.x + winner.facing * 82,
        GAME_CONFIG.GROUND_Y - 96,
        winner.facing,
        62
      );
      this.renderer.spawnBloodSplatter(winner.x + winner.facing * 68, GAME_CONFIG.GROUND_Y - 92, 24, 1.05);
    }

    if (step.showFinishBanner) {
      cin.showFinishBanner = true;
      cin.finishBannerAge = 0;
    }

    if (step.impact) {
      const ix = winner.x + winner.facing * (step.impact.offsetX || 0);
      const iy = winner.y + (step.impact.offsetY ?? -116);
      this.impactFrame = {
        framesLeft: step.impact.totalFrames,
        totalFrames: step.impact.totalFrames,
        type: step.impact.type,
        x: ix,
        y: iy,
        accentColor: step.impact.accentColor || '#ff1e38',
        painted: false
      };
    }
  }

  #stepFinisherCinematic() {
    const cin = this.finisherCinematic;
    if (!cin) return;

    const winner = this.fighters[cin.winnerIdx];
    const loser = this.fighters[cin.loserIdx];

    // Fase post-final en Modo Entrenamiento: mantener pose final unos frames y lanzar fundido a negro de 18f
    if (cin.trainingPostVictoryFrames > 0) {
      cin.trainingPostVictoryFrames -= 1;
      if (cin.showFinishBanner) {
        cin.finishBannerAge += 1;
      }
      if (cin.trainingPostVictoryFrames <= 0) {
        this.trainingFade = { phase: 'out', frame: 0, halfDuration: 9 };
      }
      return;
    }

    if (cin.darkFlashFrames > 0) cin.darkFlashFrames -= 1;
    if (cin.hitFlashFrames > 0) cin.hitFlashFrames -= 1;
    if (cin.introBannerFrames > 0) cin.introBannerFrames -= 1;
    if (cin.showFinishBanner) cin.finishBannerAge += 1;

    // Fase global previa "Shadow Morph" (~20 frames / ~0.33s) antes de arrancar F0
    if (cin.shadowIntro) {
      const si = cin.shadowIntro;
      const t = Math.min(1, (si.frame + 1) / Math.max(1, si.totalFrames));
      const eased = 1 - (1 - t) * (1 - t);

      cin.shadowMorphProgress = t;
      cin.loserShadowAlpha = Math.min(1, t * 1.15);
      cin.targetZoom = 1.0 + 0.13 * eased;
      cin.focusX = (winner.x + loser.x) * 0.5;

      // En los últimos 5 frames: humo/tinta oscura envolviendo al rival y breve destello de corte (2f)
      if (si.frame === si.totalFrames - 5) {
        this.renderer.spawnDustBurst(loser.x, GAME_CONFIG.GROUND_Y - 72, 22, 'dark_ink');
      }
      if (si.frame === si.totalFrames - 2) {
        cin.darkFlashFrames = 2;
        cin.maxDarkFlashFrames = 2;
      }

      si.frame += 1;
      if (si.frame >= si.totalFrames) {
        cin.shadowIntro = null;
        cin.shadowMorphProgress = 1;
        cin.loserShadowAlpha = 1;
        winner.state = FIGHTER_STATES.FINISHER;
        winner.stateFrame = 0;
        winner.finisherFrameIndex = 0;
        this.#applyFinisherStepEffects(cin.steps[0]);
      }
      return;
    }

    const step = cin.steps[cin.stepIndex];
    if (!step) return;

    // Interpolación rápida durante dash al objetivo (ej. F1 de Raian)
    if (step.dashToTarget) {
      const t = Math.min(1, (cin.stepFrame + 1) / Math.max(1, step.duration));
      const eased = 1 - (1 - t) * (1 - t);
      winner.x = cin.startX + (cin.contactX - cin.startX) * eased;
      cin.focusX = (winner.x + loser.x) * 0.5;
    }

    // Micro-temblor y zoom progresivo en aumento construyendo tensión
    if (Array.isArray(step.progressiveTremor)) {
      const progress = Math.min(1, cin.stepFrame / Math.max(1, step.duration - 1));
      const [minShake, maxShake] = step.progressiveTremor;
      this.renderer.triggerShake(minShake + (maxShake - minShake) * progress, 2);
      if (step.zoomEnd) {
        cin.targetZoom = (step.zoom || 1.26) + (step.zoomEnd - (step.zoom || 1.26)) * progress;
      }
      if (cin.stepFrame === Math.floor(step.duration * 0.52) && step.sfx === 'finisher_tension') {
        this.audioSystem?.playSystemCue('finisher_tension_peak');
      }
    } else if (step.continuousTremor) {
      this.renderer.triggerShake(step.continuousTremor, 2);
    }

    // Ráfagas escalonadas de sangre pixel-art
    if (Array.isArray(step.extraBloodFrames) && step.extraBloodFrames.includes(cin.stepFrame)) {
      if (step.bloodBurst === 'rip') {
        this.renderer.spawnBloodSplatter(winner.x, winner.y - 118, 24, 1.15);
        this.renderer.triggerShake(12, 8);
      } else if (step.bloodBurst === 'halves') {
        this.renderer.spawnBloodSplatter(winner.x - 58, winner.y - 106, 16, 0.85);
        this.renderer.spawnBloodSplatter(winner.x + 58, winner.y - 106, 16, 0.85);
        this.audioSystem?.playSystemCue('finisher_splat');
      } else if (step.bloodBurst === 'rei_fountain') {
        this.renderer.spawnBloodFountain(winner.x, GAME_CONFIG.GROUND_Y - 112, -winner.facing, 26);
        this.renderer.triggerShake(7, 5);
      } else if (step.bloodBurst === 'kanoh_head_fountain') {
        this.renderer.spawnBloodFountain(winner.x + winner.facing * 64, GAME_CONFIG.GROUND_Y - 122, winner.facing * 0.25, 28);
        this.renderer.triggerShake(8, 5);
      } else if (step.bloodBurst === 'pierce_back') {
        this.renderer.spawnBackBloodExplosion(
          winner.x + winner.facing * 84,
          GAME_CONFIG.GROUND_Y - 94,
          winner.facing,
          28
        );
        this.renderer.triggerShake(10, 6);
      }
    }

    // Goteo pixel-art continuo de sangre
    if (step.bloodDrip && cin.stepFrame > 0 && cin.stepFrame % 5 === 0) {
      if (step.bloodDrip === 'ohma_arm') {
        this.renderer.spawnBloodSplatter(winner.x + winner.facing * 64, winner.y - 96, 6, 0.42);
      } else if (step.bloodDrip === 'ohma_fists') {
        this.renderer.spawnBloodSplatter(winner.x - 22, winner.y - 68, 3, 0.25);
        this.renderer.spawnBloodSplatter(winner.x + 22, winner.y - 68, 3, 0.25);
      } else {
        this.renderer.spawnBloodSplatter(winner.x - 58, winner.y - 98, 4, 0.35);
        this.renderer.spawnBloodSplatter(winner.x + 58, winner.y - 98, 4, 0.35);
      }
    }

    cin.stepFrame += 1;
    if (cin.stepFrame >= step.duration) {
      cin.stepIndex += 1;
      cin.stepFrame = 0;

      if (cin.stepIndex < cin.steps.length) {
        this.#applyFinisherStepEffects(cin.steps[cin.stepIndex]);
        return;
      }

      // Fin de los 12 frames -> anclar al ganador en su último frame y mantener oculto al rival derrotado
      const lastFrameIdx = Math.max(0, (winner.finisher?.rects?.length || 12) - 1);
      winner.state = FIGHTER_STATES.FINISHER;
      winner.finisherFrameIndex = lastFrameIdx;
      winner.holdFinisherEndPose = true;

      loser.hiddenByFinisher = true;
      loser.hp = 0;
      loser.state = FIGHTER_STATES.KO;
      loser.stateFrame = 0;
      this.finisherCompleted = true;

      if (this.isTraining) {
        cin.targetZoom = 1.15;
        cin.trainingPostVictoryFrames = 24;
        return;
      }

      cin.targetZoom = 1.15;
      this.#finishRound('ko', { fromFinisher: true });
    }
  }

  #finishRound(trigger = 'ko', options = {}) {
    const [f1, f2] = this.fighters;
    const { fromFinisher = false } = options;
    this.hitstopFrames = 0;
    this.phase = 'KO_DELAY';
    this.phaseTimer = fromFinisher ? 1.5 : 1.9;

    // 1. Doble K.O.
    if (f1.hp <= 0 && f2.hp <= 0) {
      this.roundWins[0] += 1;
      this.roundWins[1] += 1;
      this.lastRoundOutcome = { type: 'draw', reason: 'Doble K.O.' };
      this.bannerText = 'DOBLE K.O. · EMPATE!';
      this.#haltFighterOnRoundEnd(f1, false);
      this.#haltFighterOnRoundEnd(f2, false);
      return;
    }

    // 2. K.O. estándar o Remate Cinematográfico (KENGAN FINISH)
    if (f1.hp <= 0 || f2.hp <= 0) {
      const winnerIdx = f1.hp <= 0 ? 1 : 0;
      const loserIdx = 1 - winnerIdx;
      this.roundWins[winnerIdx] += 1;
      this.lastRoundOutcome = {
        type: 'ko',
        winnerIdx,
        reason: fromFinisher
          ? `Remate ${this.fighters[winnerIdx].config.finisher?.name || 'Kengan Finish'}`
          : 'Victoria por K.O.'
      };
      this.bannerText = fromFinisher ? '' : 'K.O.!';
      this.#haltFighterOnRoundEnd(this.fighters[winnerIdx], true, {
        preserveFinisherPose: fromFinisher
      });
      this.#haltFighterOnRoundEnd(this.fighters[loserIdx], false);
      if (fromFinisher) {
        this.fighters[loserIdx].hiddenByFinisher = true;
      }
      return;
    }

    // 3. Fin de tiempo (Time-Out): comparar porcentaje de vida
    this.timerSeconds = 0;
    const r1 = Math.max(0, f1.hp) / Math.max(1, f1.maxHp);
    const r2 = Math.max(0, f2.hp) / Math.max(1, f2.maxHp);
    const diff = r1 - r2;

    if (Math.abs(diff) <= 1e-4) {
      // Doble Empate (Draw): otorga punto a ambos para avanzar limpio sin bucle infinito
      this.roundWins[0] += 1;
      this.roundWins[1] += 1;
      this.lastRoundOutcome = {
        type: 'draw',
        reason: `Tiempo agotado (${Math.round(r1 * 100)}% - ${Math.round(r2 * 100)}%)`
      };
      this.bannerText = 'TIEMPO! · DOBLE EMPATE!';
      this.#haltFighterOnRoundEnd(f1, false);
      this.#haltFighterOnRoundEnd(f2, false);
      return;
    }

    const winnerIdx = diff > 0 ? 0 : 1;
    const loserIdx = 1 - winnerIdx;
    const winPct = Math.round((winnerIdx === 0 ? r1 : r2) * 100);
    const losePct = Math.round((winnerIdx === 0 ? r2 : r1) * 100);

    this.roundWins[winnerIdx] += 1;
    this.lastRoundOutcome = {
      type: 'timeout',
      winnerIdx,
      reason: `Decisión por tiempo (${winPct}% vs ${losePct}%)`
    };
    this.bannerText = `TIEMPO! · ${this.fighters[winnerIdx].config.name.toUpperCase()}`;
    this.#haltFighterOnRoundEnd(this.fighters[winnerIdx], true);
    this.#haltFighterOnRoundEnd(this.fighters[loserIdx], false);
  }

  #advanceAfterRound() {
    const p1Reached = this.roundWins[0] >= GAME_CONFIG.ROUNDS_TO_WIN;
    const p2Reached = this.roundWins[1] >= GAME_CONFIG.ROUNDS_TO_WIN;

    if (p1Reached || p2Reached) {
      this.phase = 'MATCH_END';

      // Empate global de combate (ej. 2 - 2 tras empates por tiempo o Doble K.O.)
      if (this.roundWins[0] === this.roundWins[1]) {
        this.bannerText = 'DOBLE EMPATE · DRAW!';
        if (this.onMatchEnd) {
          this.onMatchEnd({
            winnerIndex: -1,
            winner: null,
            isDraw: true,
            reason: this.lastRoundOutcome?.reason || 'Igualdad total',
            outcomeType: this.lastRoundOutcome?.type || 'draw',
            finisherCompleted: Boolean(this.finisherCompleted),
            roundWins: [...this.roundWins]
          });
        }
        return;
      }

      const winnerIdx = this.roundWins[0] > this.roundWins[1] ? 0 : 1;
      const winner = this.fighters[winnerIdx];
      this.bannerText = this.finisherCompleted ? '' : `${winner.config.name.toUpperCase()} GANA!`;
      if (this.onMatchEnd) {
        this.onMatchEnd({
          winnerIndex: winnerIdx,
          winner: winner.config,
          isDraw: false,
          reason: this.lastRoundOutcome?.reason || null,
          outcomeType: this.lastRoundOutcome?.type || 'ko',
          finisherCompleted: Boolean(this.finisherCompleted),
          roundWins: [...this.roundWins]
        });
      }
      return;
    }

    this.roundNumber += 1;
    this.#setupRound();
  }
}
