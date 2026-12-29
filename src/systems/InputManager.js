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

const ALL_BOUND_CODES = new Set([...Object.values(P1_KEYS), ...Object.values(P2_KEYS)]);

export class InputManager {
  #onKeyDown;
  #onKeyUp;
  #onBlur;

  constructor() {
    this.held = new Set();
    this.justPressed = new Set();
    this.lastTapTime = { p1Left: 0, p1Right: 0, p2Left: 0, p2Right: 0 };
    this.doubleTapFlags = new Set();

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
    this.justPressed.clear();
    this.doubleTapFlags.clear();
  }
}
