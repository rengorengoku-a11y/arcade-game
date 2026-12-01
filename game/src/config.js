// Lumen Drift — every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size. A run is a chain of waves:
// each wave throws a mix of drift-rocks, seekers and weavers at the skiff, and every
// third wave adds a bulwark. Kills drop lumen shards; grabbing them quickly in a row
// builds the combo multiplier that makes the score climb.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const PLAYER = {
  radius: 16,
  thrust: 900,
  drag: 1.6,
  maxSpeed: 460,
  fireCooldown: 0.16,
  rapidCooldown: 0.07,
  invulnerable: 2.0,
  bulletSpeed: 720,
};

export const LIVES = 3;
export const MAX_LIVES = 5;

export const ROCK = {
  radius: 26,
  speed: 90,
  speedJitter: 70,
  hp: 1,
  points: 50,
  shards: 2,
};

export const SEEKER = {
  radius: 17,
  speed: 150,
  accel: 260,
  turn: 3.2,
  hp: 1,
  points: 100,
  shards: 3,
};

export const WEAVER = {
  radius: 15,
  speed: 210,
  sway: 130,
  swayRate: 2.4,
  hp: 1,
  points: 80,
  shards: 2,
};

export const BULWARK = {
  radius: 44,
  speed: 55,
  hp: 6,
  points: 400,
  shards: 8,
};

/** Shards drift, fade after a while, and are worth more the hotter the combo is. */
export const SHARD = {
  radius: 9,
  value: 10,
  life: 9,
  collectRadius: 30,
};

/** Seconds a combo survives without a pickup; each pickup adds one to the chain. */
export const COMBO = { window: 3.0, max: 8 };

/** A wave is worth its number in bonus, times 100, when its last enemy falls. */
export const WAVE = {
  breather: 3.0,
  baseEnemies: 6,
  perWave: 3,
  spawnInterval: 0.55,
  minSpawnInterval: 0.25,
  clearBonus: 100,
};

/** A kill drops a power-up about this often; a heart only when a life is missing. */
export const POWERUP = { dropChance: 0.12, life: 10, radius: 14 };

export const POOL = { bullets: 48, enemies: 40, shards: 80, powerups: 8, particles: 220, floaters: 24 };

/** How many stars speckle the backdrop, and how bright the brightest is. */
export const STARS = 90;

export const PALETTE = {
  backdrop: '#070a18',
  space: '#0b1026',
  nebulaA: '#141b3d',
  nebulaB: '#1c1440',
  player: '#7df9ff',
  playerCore: '#e8feff',
  bullet: '#ffe066',
  rock: '#8d7d6b',
  rockDark: '#5d5347',
  seeker: '#ff5d73',
  weaver: '#c77dff',
  bulwark: '#ff9e5e',
  shard: '#59ffc8',
  shield: '#4fc3f7',
  rapid: '#ffd166',
  heart: '#ff6b9d',
  panel: '#12172e',
  panelEdge: '#2c3a6e',
  text: '#eef1f5',
  muted: '#9aa3c0',
  gold: '#ffd166',
  danger: '#ff5d73',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'lumen-drift.best';
