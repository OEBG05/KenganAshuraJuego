export const GAME_CONFIG = Object.freeze({
  CANVAS_WIDTH: 1280,
  CANVAS_HEIGHT: 720,
  STAGE_WIDTH: 1440,
  GROUND_Y: 600,
  STAGE_PADDING: 70,
  GRAVITY: 0.92,
  FIXED_DT: 1 / 60,
  ROUND_TIME_SECONDS: 99,
  ROUNDS_TO_WIN: 2,
  HITSTOP_DEFAULT: 5,
  MAX_METER: 100
});

export const MATCH_PHASES = Object.freeze({
  IDLE: 'IDLE',
  INTRO: 'INTRO',
  FIGHT: 'FIGHT',
  FINISHER_WINDOW: 'FINISHER_WINDOW',
  FINISHER_CINEMATIC: 'FINISHER_CINEMATIC',
  KO_DELAY: 'KO_DELAY',
  MATCH_END: 'MATCH_END'
});

export const FIGHTER_STATES = Object.freeze({
  IDLE: 'idle',
  WALK_FORWARD: 'walk_forward',
  WALK_BACK: 'walk_back',
  CROUCH: 'crouch',
  JUMP: 'jump',
  DASH_FORWARD: 'dash_forward',
  DASH_BACK: 'dash_back',
  ATTACK: 'attack',
  BLOCK: 'block',
  PARRY: 'parry',
  HITSTUN: 'hitstun',
  KNOCKDOWN: 'knockdown',
  WAKEUP: 'wakeup',
  DIZZY: 'dizzy',
  FINISHER: 'finisher',
  KO: 'ko',
  VICTORY: 'victory',
  STATE_ACTIVATE: 'state_activate'
});
