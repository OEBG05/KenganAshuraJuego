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

    // Buffer generoso de comandos (últimos 65 frames / ~1.1 s por jugador) para secuencias como ↓, ↓, → + R
    this.frameCounter = 0;
    this.historyMaxFrames = 65;
    this.inputHistory = [[], []];
    this.lastReleaseFrame = [{}, {}];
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

  getRecentCommandSummary(playerIndex, windowFrames = 65) {
    if (playerIndex !== 0 && playerIndex !== 1) return [];
    this.#captureFrameHistory();
    const minFrame = this.frameCounter - windowFrames;
    return this.inputHistory[playerIndex]
      .filter((entry) => entry.frame >= minFrame)
      .map((entry) => `${[...entry.actions].join('+')}@${this.frameCounter - entry.frame}f`);
  }

  #captureFrameHistory() {
    if (this.#capturedThisFrame) return;
    this.#capturedThisFrame = true;

    const minFrame = this.frameCounter - this.historyMaxFrames;
    const maps = [P1_KEYS, P2_KEYS];

    for (let p = 0; p < 2; p += 1) {
      const map = maps[p];
      const history = this.inputHistory[p];

      while (history.length > 0 && history[0].frame < minFrame) {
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

  checkCommandSequence(playerIndex, sequence, facing = 1, windowFrames = 65) {
    if (!Array.isArray(sequence) || sequence.length === 0) return false;
    if (playerIndex !== 0 && playerIndex !== 1) return false;

    this.#captureFrameHistory();

    const history = this.inputHistory[playerIndex];
    if (history.length === 0) return false;

    const map = playerIndex === 0 ? P1_KEYS : P2_KEYS;
    const maxWindow = Math.max(15, Math.min(this.historyMaxFrames, Number(windowFrames) || 65));
    const tokens = sequence.map((t) => this.#translateSequenceToken(String(t), facing));

    // 1. El botón final (ej. "super" / R) debe haberse pulsado en este frame (o buffer de 3f)
    const lastToken = tokens[tokens.length - 1];
    let endIdx = -1;
    for (let i = history.length - 1; i >= 0; i -= 1) {
      if (this.frameCounter - history[i].frame > 3) break;
      if (history[i].actions.has(lastToken)) {
        endIdx = i;
        break;
      }
    }
    if (endIdx === -1) return false;

    if (tokens.length === 1) return true;

    const endFrame = history[endIdx].frame;
    const minFrame = endFrame - maxWindow;

    // 2. Recorrer hacia adelante dentro de los últimos 65 frames ignorando neutros y teclas intermedias
    const prefix = tokens.slice(0, -1);
    const windowEntries = [];
    for (let i = 0; i <= endIdx; i += 1) {
      if (history[i].frame >= minFrame) {
        windowEntries.push(history[i]);
      }
    }

    let searchStart = 0;
    let lastMatchedIdx = -1;
    let lastMatchedToken = null;

    for (let s = 0; s < prefix.length; s += 1) {
      const needed = prefix[s];
      const isFinalDirection =
        s === prefix.length - 1 && (needed === 'left' || needed === 'right' || needed === 'up' || needed === 'down');

      // Si es distinta tecla a la anterior, permitir coincidencia en el mismo frame (ej. S+D o D+R)
      const startFrom =
        lastMatchedIdx >= 0 && needed !== lastMatchedToken ? lastMatchedIdx : searchStart;

      let matchedIdx = -1;
      for (let j = startFrom; j < windowEntries.length; j += 1) {
        if (windowEntries[j].actions.has(needed)) {
          matchedIdx = j;
          break;
        }
      }

      if (matchedIdx !== -1) {
        // Para la dirección previa al botón final (ej. D/A antes de R):
        // válida si está mantenida ahora, se pulsó cerca de R, o se soltó hace <= 12 frames
        if (isFinalDirection) {
          const opp = needed === 'right' ? 'left' : needed === 'left' ? 'right' : null;
          const heldNow = this.held.has(map[needed]) && (!opp || !this.held.has(map[opp]));
          const releaseFrame = this.lastReleaseFrame[playerIndex][needed] ?? -9999;
          const releasedRecently = endFrame - releaseFrame <= 12;
          const pressedCloseToFinal = endFrame - windowEntries[matchedIdx].frame <= 20;
          if (!heldNow && !releasedRecently && !pressedCloseToFinal) {
            // Buscar si hubo una pulsación más reciente de esa dirección dentro de la ventana
            let newerIdx = -1;
            for (let j = windowEntries.length - 1; j > matchedIdx; j -= 1) {
              if (windowEntries[j].actions.has(needed)) {
                newerIdx = j;
                break;
              }
            }
            if (newerIdx === -1 || endFrame - windowEntries[newerIdx].frame > 20) {
              return false;
            }
            matchedIdx = newerIdx;
          }
        }

        lastMatchedIdx = matchedIdx;
        lastMatchedToken = needed;
        searchStart = matchedIdx + 1;
        continue;
      }

      // Tolerancia arcade: si la dirección previa al botón final (ej. → en ↓, ↓, → + R) ya estaba
      // mantenida al pulsar R (o se soltó <= 12f antes de R) tras completar los ↓ ↓, aceptarla
      if (isFinalDirection) {
        const opp = needed === 'right' ? 'left' : needed === 'left' ? 'right' : null;
        const heldNow = this.held.has(map[needed]) && (!opp || !this.held.has(map[opp]));
        const releaseFrame = this.lastReleaseFrame[playerIndex][needed] ?? -9999;
        const releasedRecently = endFrame - releaseFrame <= 12;
        if (heldNow || releasedRecently) {
          continue;
        }
      }

      return false;
    }

    return true;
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
    const maps = [P1_KEYS, P2_KEYS];
    for (let p = 0; p < 2; p += 1) {
      for (const [actionName, keyCode] of Object.entries(maps[p])) {
        if (keyCode === e.code) {
          this.lastReleaseFrame[p][actionName] = this.frameCounter;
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
