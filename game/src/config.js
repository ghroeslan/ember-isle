// Every tuning number and colour in one place. The playfield is a fixed 1280x720
// logical area and the renderer scales it to the window, so no rule below depends on
// the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display rate. */
export const STEP = 1 / 60;

/** One full day (day + night) in seconds of play. */
export const DAY_LENGTH = 75;
/** Survive this many full days to win. */
export const DAYS_TO_WIN = 3;
/** Day phase boundaries within a day, as fractions of DAY_LENGTH. */
export const PHASE = { dayEnd: 0.55, duskEnd: 0.65, nightEnd: 0.95 };

export const PLAYER = {
  radius: 14,
  speed: 185,
  maxHealth: 100,
  maxHunger: 100,
  /** Hunger drains from full to empty over this many seconds. */
  hungerDrainSeconds: 150,
  /** Health regained per second while well fed and unhurt. */
  regenPerSecond: 1.5,
  /** Health lost per second while starving. */
  starvePerSecond: 2,
  /** Seconds after taking damage before health starts to regrow. */
  regenDelay: 5,
  swingRange: 58,
  swingArc: 1.9,
  swingSeconds: 0.25,
  swingCooldown: 0.32,
  axeDamage: 12,
};

export const HARVEST = {
  treeHits: 3,
  treeWood: 2,
  rockHits: 3,
  rockStone: 2,
  bushBerries: 3,
  bushRegrowSeconds: 30,
  tuftFiber: 2,
};

export const FOOD = {
  berryHunger: 18,
  rawMeatHunger: 10,
  rawMeatHealth: -3,
  cookedMeatHunger: 40,
  cookedMeatHealth: 6,
};

export const BUILD = {
  campfire: { wood: 3, stone: 2 },
  wall: { wood: 4, fiber: 2 },
  fireFuelSeconds: 120,
  fireRefuelSeconds: 60,
  fireLightRadius: 230,
  playerLightRadius: 170,
  wallWidth: 46,
  wallHeight: 14,
};

export const WOLF = {
  radius: 13,
  health: 30,
  speed: 96,
  speedPerDay: 9,
  biteDamage: 8,
  biteCooldown: 1.0,
  meatDrop: 2,
  /** Wolves keep this far from a lit campfire. */
  fireKeepAway: 150,
  /** Wolves spawn this far from the player, at the field edge. */
  spawnDistance: 420,
};

export const WORLD = {
  trees: 14,
  rocks: 8,
  bushes: 8,
  tufts: 26,
  flowers: 22,
  pond: { x: 1010, y: 150, rx: 130, ry: 62 },
};

export const SCORE = {
  perDay: 100,
  perGathered: 5,
  perWolf: 25,
};

export const PALETTE = {
  backdrop: '#0e1420',
  grassA: '#5d9b4a',
  grassB: '#548f43',
  sand: '#d9c07a',
  water: '#3f7fb8',
  waterDeep: '#2f6a9e',
  treeTrunk: '#6b4a2b',
  treeLeaf: '#2f7d32',
  treeLeafLight: '#43a047',
  rock: '#8d99a6',
  rockDark: '#6e7b89',
  bush: '#2e7d32',
  berry: '#e53935',
  player: '#ff7043',
  playerDark: '#d84315',
  wolf: '#7a7f8a',
  wolfDark: '#565b66',
  wolfEye: '#ff5252',
  fireCore: '#ffca28',
  fireMid: '#ff7043',
  fireOuter: '#e53935',
  wall: '#8d6e63',
  wallDark: '#6d4c41',
  night: '#060a18',
  hud: 'rgba(10, 14, 24, 0.78)',
  hudBorder: 'rgba(255, 255, 255, 0.14)',
  text: '#f2f5f7',
  muted: '#aab4c0',
  health: '#ef5350',
  hunger: '#ffa726',
  gold: '#ffca28',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'ember-isle.best';
