const P1_KEYS = {
  left: 'KeyA',
  right: 'KeyD',
  up: 'KeyW',
  down: 'KeyS',
  dash: 'ShiftLeft',
  light: 'KeyF',
  heavy: 'KeyG',
  special: 'KeyH',
  throw: 'KeyE',
  super: 'KeyR',
  specialState: 'KeyT'
};

const P2_KEYS = {
  left: 'ArrowLeft',
  right: 'ArrowRight',
  up: 'ArrowUp',
  down: 'ArrowDown',
  dash: 'ShiftRight',
  light: 'KeyJ',
  heavy: 'KeyK',
  special: 'KeyL',
  throw: 'KeyO',
  super: 'KeyU',
  specialState: 'KeyI'
};

const DEBUG_FINISHER_KEY = 'F7';
const ALL_BOUND_CODES = new Set([
  ...Object.values(P1_KEYS),
  ...Object.values(P2_KEYS),
  DEBUG_FINISHER_KEY
]);

export class InputManager {
  #onKeyDown;
  #onKeyUp;
  #onBlur;
  #capturedThisFrame;

  constructor() {
    this.held = new Set();
    this.justPressed = new Set();
    this.lastTapTime = { p1Left: 0, p1Right: 0, p2Left: 0, p2Right: 0 };
    this.doubleTapFlags = new Set();

    // Buffer permisivo de comandos con marcas de tiempo (últimos 2.0 s por jugador)
    this.frameCounter = 0;
    this.historyMaxMs = 2000;
    this.inputHistory = [[], []];
    this.lastReleaseTimeMs = [{}, {}];
    this.#capturedThisFrame = false;

    this.#onKeyDown = this.#handleKeyDown.bind(this);
    this.#onKeyUp = this.#handleKeyUp.bind(this);
    this.#onBlur = () => {
      this.held.clear();
      this.justPressed.clear();
      this.doubleTapFlags.clear();
    };

    window.addEventListener('keydown', this.#onKeyDown);
    window.addEventListener('keyup', this.#onKeyUp);
    window.addEventListener('blur', this.#onBlur);
  }

  destroy() {
    window.removeEventListener('keydown', this.#onKeyDown);
    window.removeEventListener('keyup', this.#onKeyUp);
    window.removeEventListener('blur', this.#onBlur);
  }

  clearTransientState() {
    this.held.clear();
    this.justPressed.clear();
    this.doubleTapFlags.clear();
  }

  clearCommandHistory(playerIndex = null) {
    if (playerIndex === 0 || playerIndex === 1) {
      this.inputHistory[playerIndex] = [];
      return;
    }
    this.inputHistory[0] = [];
    this.inputHistory[1] = [];
  }

  consumeDebugFinisherKey() {
    if (!this.justPressed.has(DEBUG_FINISHER_KEY)) return false;
    this.justPressed.delete(DEBUG_FINISHER_KEY);
    return true;
  }

  getRecentCommandSummary(playerIndex, windowMs = 2000) {
    if (playerIndex !== 0 && playerIndex !== 1) return [];
    this.#captureFrameHistory();
    const nowMs = performance.now();
    const minMs = nowMs - windowMs;
    return this.inputHistory[playerIndex]
      .filter((entry) => entry.timeMs >= minMs)
      .map((entry) => `${[...entry.actions].join('+')}@${Math.round(nowMs - entry.timeMs)}ms`);
  }

  #captureFrameHistory() {
    if (this.#capturedThisFrame) return;
    this.#capturedThisFrame = true;

    const nowMs = performance.now();
    const minMs = nowMs - this.historyMaxMs;
    const maps = [P1_KEYS, P2_KEYS];

    for (let p = 0; p < 2; p += 1) {
      const map = maps[p];
      const history = this.inputHistory[p];

      while (history.length > 0 && history[0].timeMs < minMs) {
        history.shift();
      }

      const actions = new Set();
      for (const [actionName, keyCode] of Object.entries(map)) {
        if (this.justPressed.has(keyCode)) {
          actions.add(actionName);
        }
      }

      if (actions.size > 0) {
        history.push({
          frame: this.frameCounter,
          timeMs: nowMs,
          actions
        });
      }
    }
  }

  #translateSequenceToken(token, facing) {
    if (token === 'forward') return facing === 1 ? 'right' : 'left';
    if (token === 'back') return facing === 1 ? 'left' : 'right';
    return token;
  }

  #normalizeCommandTokens(sequence, facing, finalAction = 'super') {
    const raw = sequence.map((t) => String(t).toLowerCase());
    const last = raw[raw.length - 1];
    const isDirectional = last === 'down' || last === 'up' || last === 'forward' || last === 'back' || last === 'left' || last === 'right';
    const full = isDirectional ? [...raw, finalAction] : raw;
    return full.map((t) => this.#translateSequenceToken(t, facing));
  }

  /**
   * Evalúa si una secuencia de comando (ej. ['down', 'down', 'forward', 'super'])
   * se completó en el buffer circular de 2.0 s usando búsqueda de subsecuencia
   * permisiva con marcas de tiempo reales (tolera ~0.80 s entre pasos, diagonales,
   * pausas en neutro y hasta ~0.45 s entre la última dirección y el botón final).
   */
  checkCommandSequence(playerIndex, sequence, facing = 1, options = {}) {
    if (!Array.isArray(sequence) || sequence.length === 0) return false;
    if (playerIndex !== 0 && playerIndex !== 1) return false;

    this.#captureFrameHistory();

    const history = this.inputHistory[playerIndex];
    if (history.length === 0) return false;

    const opts = typeof options === 'number' ? {} : options || {};
    const totalWindowMs = Math.max(500, Math.min(this.historyMaxMs, Number(opts.totalWindowMs ?? 2000)));
    const maxStepGapMs = Math.max(180, Number(opts.maxStepGapMs ?? 800));
    const finalButtonGapMs = Math.max(120, Number(opts.finalButtonGapMs ?? 450));
    const finalGraceFrames = Math.max(1, Number(opts.finalGraceFrames ?? 4));

    const map = playerIndex === 0 ? P1_KEYS : P2_KEYS;
    const tokens = this.#normalizeCommandTokens(sequence, facing, opts.finalAction || 'super');

    // 1. Localizar pulsación reciente del botón final (ej. "super" / R / U)
    const lastToken = tokens[tokens.length - 1];
    let endIdx = -1;
    for (let i = history.length - 1; i >= 0; i -= 1) {
      if (this.frameCounter - history[i].frame > finalGraceFrames) break;
      if (history[i].actions.has(lastToken)) {
        endIdx = i;
        break;
      }
    }
    if (endIdx === -1) return false;
    if (tokens.length === 1) return true;

    const endTimeMs = history[endIdx].timeMs;
    const minTimeMs = endTimeMs - totalWindowMs;
    const prefix = tokens.slice(0, -1);

    // 2. Búsqueda hacia atrás (greedy desde el botón final) para evitar que toques viejos rompan una secuencia fresca
    let anchorIdx = endIdx;
    let anchorTimeMs = endTimeMs;
    let nextToken = lastToken;

    for (let s = prefix.length - 1; s >= 0; s -= 1) {
      const needed = prefix[s];
      const isFinalDirection =
        s === prefix.length - 1 && (needed === 'left' || needed === 'right' || needed === 'up' || needed === 'down');
      const allowedGapMs = isFinalDirection ? finalButtonGapMs : maxStepGapMs;

      // Si es la misma tecla consecutiva (ej. ↓ seguido de ↓), exigir una pulsación anterior distinta
      // Si es distinta (ej. ↓ + → diagonal o → + R simultáneo), permitir el mismo frame
      const maxSearchIdx = needed === nextToken ? anchorIdx - 1 : anchorIdx;
      let matchedIdx = -1;

      for (let j = maxSearchIdx; j >= 0; j -= 1) {
        const entry = history[j];
        if (entry.timeMs < minTimeMs) break;
        if (anchorTimeMs - entry.timeMs > allowedGapMs) break;
        if (entry.actions.has(needed)) {
          matchedIdx = j;
          break;
        }
      }

      if (matchedIdx !== -1) {
        anchorIdx = matchedIdx;
        anchorTimeMs = history[matchedIdx].timeMs;
        nextToken = needed;
        continue;
      }

      // Tolerancia adicional para la última dirección antes de R (ej. → mantenida o soltada hace <= 450 ms)
      if (isFinalDirection) {
        const opp = needed === 'right' ? 'left' : needed === 'left' ? 'right' : null;
        const heldNow = this.held.has(map[needed]) && (!opp || !this.held.has(map[opp]));
        const releaseMs = this.lastReleaseTimeMs[playerIndex][needed] ?? -Infinity;
        const releasedRecently = endTimeMs - releaseMs <= finalButtonGapMs;
        if (heldNow || releasedRecently) {
          // Buscar cuándo se pulsó inicialmente esa dirección si existe en el buffer para encadenar el paso previo
          for (let j = anchorIdx; j >= 0; j -= 1) {
            if (history[j].timeMs < minTimeMs) break;
            if (history[j].actions.has(needed)) {
              anchorIdx = j;
              anchorTimeMs = history[j].timeMs;
              break;
            }
          }
          nextToken = needed;
          continue;
        }
      }

      return false;
    }

    return true;
  }

  /**
   * Devuelve cuántos pasos direccionales de la secuencia ya están activos en el buffer
   * para iluminar el progreso en tiempo real durante ¡ACÁBALO!.
   */
  getCommandSequenceProgress(playerIndex, sequence, facing = 1, options = {}) {
    if (!Array.isArray(sequence) || sequence.length === 0) {
      return { completedCount: 0, totalDirectional: 0 };
    }
    if (playerIndex !== 0 && playerIndex !== 1) {
      return { completedCount: 0, totalDirectional: 0 };
    }

    this.#captureFrameHistory();

    const tokens = this.#normalizeCommandTokens(sequence, facing, options.finalAction || 'super');
    const prefix = tokens.slice(0, -1);
    const totalDirectional = prefix.length;
    if (totalDirectional === 0) {
      return { completedCount: 0, totalDirectional: 0 };
    }

    const history = this.inputHistory[playerIndex];
    if (history.length === 0) {
      return { completedCount: 0, totalDirectional };
    }

    const nowMs = performance.now();
    const totalWindowMs = Math.max(500, Math.min(this.historyMaxMs, Number(options.totalWindowMs ?? 2000)));
    const maxStepGapMs = Math.max(180, Number(options.maxStepGapMs ?? 800));
    const finalButtonGapMs = Math.max(120, Number(options.finalButtonGapMs ?? 450));
    const map = playerIndex === 0 ? P1_KEYS : P2_KEYS;
    const minTimeMs = nowMs - totalWindowMs;

    // Probar desde el prefijo más largo completado (k = totalDirectional .. 1)
    for (let k = totalDirectional; k >= 1; k -= 1) {
      let anchorIdx = history.length - 1;
      let anchorTimeMs = nowMs;
      let nextToken = null;
      let matchedAll = true;

      for (let s = k - 1; s >= 0; s -= 1) {
        const needed = prefix[s];
        const isLatestStep = s === k - 1;
        const allowedGapMs = isLatestStep
          ? k === totalDirectional
            ? finalButtonGapMs
            : maxStepGapMs
          : maxStepGapMs;

        const maxSearchIdx = nextToken !== null && needed === nextToken ? anchorIdx - 1 : anchorIdx;
        let matchedIdx = -1;

        for (let j = maxSearchIdx; j >= 0; j -= 1) {
          const entry = history[j];
          if (entry.timeMs < minTimeMs) break;
          if (anchorTimeMs - entry.timeMs > allowedGapMs) break;
          if (entry.actions.has(needed)) {
            matchedIdx = j;
            break;
          }
        }

        if (matchedIdx !== -1) {
          anchorIdx = matchedIdx;
          anchorTimeMs = history[matchedIdx].timeMs;
          nextToken = needed;
          continue;
        }

        // Si el último paso completo (ej. →) sigue mantenido, mantenerlo iluminado
        if (isLatestStep && k === totalDirectional && (needed === 'left' || needed === 'right' || needed === 'up' || needed === 'down')) {
          const opp = needed === 'right' ? 'left' : needed === 'left' ? 'right' : null;
          if (this.held.has(map[needed]) && (!opp || !this.held.has(map[opp]))) {
            for (let j = anchorIdx; j >= 0; j -= 1) {
              if (history[j].timeMs < minTimeMs) break;
              if (history[j].actions.has(needed)) {
                anchorIdx = j;
                anchorTimeMs = history[j].timeMs;
                break;
              }
            }
            nextToken = needed;
            continue;
          }
        }

        matchedAll = false;
        break;
      }

      if (matchedAll) {
        return { completedCount: k, totalDirectional };
      }
    }

    return { completedCount: 0, totalDirectional };
  }

  #handleKeyDown(e) {
    if (ALL_BOUND_CODES.has(e.code)) {
      const activeTag = document.activeElement?.tagName;
      if (activeTag !== 'INPUT' && activeTag !== 'TEXTAREA') {
        e.preventDefault();
      }
    }

    if (!this.held.has(e.code)) {
      this.justPressed.add(e.code);
      const now = performance.now();
      this.#checkDoubleTap(e.code, now);
    }
    this.held.add(e.code);
  }

  #handleKeyUp(e) {
    this.held.delete(e.code);
    const nowMs = performance.now();
    const maps = [P1_KEYS, P2_KEYS];
    for (let p = 0; p < 2; p += 1) {
      for (const [actionName, keyCode] of Object.entries(maps[p])) {
        if (keyCode === e.code) {
          this.lastReleaseTimeMs[p][actionName] = nowMs;
        }
      }
    }
  }

  #checkDoubleTap(code, now) {
    const windowMs = 230;
    const checks = [
      [P1_KEYS.left, 'p1Left'],
      [P1_KEYS.right, 'p1Right'],
      [P2_KEYS.left, 'p2Left'],
      [P2_KEYS.right, 'p2Right']
    ];
    for (const [keyCode, slot] of checks) {
      if (code === keyCode) {
        if (now - this.lastTapTime[slot] <= windowMs) {
          this.doubleTapFlags.add(slot);
          this.lastTapTime[slot] = 0;
        } else {
          this.lastTapTime[slot] = now;
        }
      }
    }
  }

  getPlayerInput(playerIndex, facing) {
    this.#captureFrameHistory();
    const map = playerIndex === 0 ? P1_KEYS : P2_KEYS;
    const leftHeld = this.held.has(map.left);
    const rightHeld = this.held.has(map.right);

    const forward = facing === 1 ? rightHeld : leftHeld;
    const back = facing === 1 ? leftHeld : rightHeld;

    const tapLeft = this.doubleTapFlags.has(playerIndex === 0 ? 'p1Left' : 'p2Left');
    const tapRight = this.doubleTapFlags.has(playerIndex === 0 ? 'p1Right' : 'p2Right');

    const leftJustPressed = this.justPressed.has(map.left);
    const rightJustPressed = this.justPressed.has(map.right);
    const backJustPressed = facing === 1 ? leftJustPressed : rightJustPressed;

    const dashPressed = this.justPressed.has(map.dash);
    const dashForward = (facing === 1 ? tapRight : tapLeft) || (dashPressed && !back);
    const dashBack = (facing === 1 ? tapLeft : tapRight) || (dashPressed && back);

    return {
      forward,
      back,
      backJustPressed,
      dashKeyPressed: dashPressed,
      up: this.held.has(map.up),
      down: this.held.has(map.down),
      dashForward,
      dashBack,
      light: this.justPressed.has(map.light),
      heavy: this.justPressed.has(map.heavy),
      special: this.justPressed.has(map.special),
      throw: this.justPressed.has(map.throw),
      super: this.justPressed.has(map.super),
      specialState: this.justPressed.has(map.specialState)
    };
  }

  endFrame() {
    this.#captureFrameHistory();
    this.justPressed.clear();
    this.doubleTapFlags.clear();
    this.frameCounter += 1;
    this.#capturedThisFrame = false;
  }
}
