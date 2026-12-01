// Ember Isle — shared tuning constants (all gameplay numbers live here).
export const VIEW_W = 1280;
export const VIEW_H = 720;
export const WORLD_W = 2400;
export const WORLD_H = 1800;

// One full day/night cycle lasts 75 seconds: 45 s of daylight, 30 s of night.
export const DAY_SECONDS = 45;
export const NIGHT_SECONDS = 30;
export const CYCLE_SECONDS = DAY_SECONDS + NIGHT_SECONDS;
export const DAYS_TO_WIN = 3;

export const PLAYER_SPEED = 215;
export const PLAYER_RADIUS = 16;
export const PLAYER_MAX_HP = 100;
export const PLAYER_MAX_FOOD = 100;
export const FOOD_DRAIN_PER_SEC = 0.55;
export const STARVE_HP_PER_SEC = 2.5;
export const HP_REGEN_PER_SEC = 1.5;
export const HP_REGEN_FOOD_ABOVE = 75;

export const INTERACT_RANGE = 100;
export const COOK_RANGE = 140;
export const FUEL_RANGE = 140;
export const PICKUP_RADIUS = 36;

// How many hits a node takes, and how many of each node the island holds.
export const NODE_HITS = { tree: 3, rock: 3, bush: 3, grass: 2 };
export const NODE_COUNTS = { tree: 26, rock: 14, bush: 16, grass: 24 };
export const NODE_RADIUS = { tree: 26, rock: 24, bush: 22, grass: 16 };
// What each node gives per hit.
export const NODE_YIELD = { tree: 'wood', rock: 'stone', bush: 'berry', grass: 'fiber' };

export const WOLF_SPEED = 172;
export const WOLF_BITE = 8;
export const WOLF_BITE_COOLDOWN = 1.2;
export const WOLF_MAX_ALIVE = 3;
export const WOLF_SPAWN_INTERVAL = 9;
export const WOLF_DESPAWN_DIST = 620;

export const FIRE_LIGHT_RADIUS = 215;
export const FIRE_FUEL_MAX = 60;
export const FIRE_FUEL_START = 32;
export const FIRE_FUEL_PER_WOOD = 25;
export const CAMPFIRE_COST = { wood: 3, stone: 2 };
export const WALL_COST = { wood: 2 };
export const WALL_RADIUS = 20;

export const EAT_BERRY_FOOD = 18;
export const EAT_COOKED_FOOD = 38;
export const EAT_COOKED_HP = 6;

export const INVENTORY_SLOTS = ['wood', 'stone', 'berry', 'meat', 'cooked', 'fiber'];
export const SLOT_LABEL = {
  wood: 'Kayu',
  stone: 'Batu',
  berry: 'Berry',
  meat: 'Daging',
  cooked: 'Masakan',
  fiber: 'Serat',
};
export const SLOT_COLOR = {
  wood: '#b07a3e',
  stone: '#9aa0a8',
  berry: '#d84a6a',
  meat: '#c25e4a',
  cooked: '#e8a13c',
  fiber: '#8fbf6a',
};
