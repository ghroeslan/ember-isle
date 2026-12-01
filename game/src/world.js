// Ember Isle — world state and pure game logic (no DOM, no canvas).
// Every rule lives here so main.ts can also run the game headlessly.
import {
  WORLD_W,
  WORLD_H,
  DAY_SECONDS,
  NIGHT_SECONDS,
  CYCLE_SECONDS,
  DAYS_TO_WIN,
  PLAYER_SPEED,
  PLAYER_RADIUS,
  PLAYER_MAX_HP,
  PLAYER_MAX_FOOD,
  FOOD_DRAIN_PER_SEC,
  STARVE_HP_PER_SEC,
  HP_REGEN_PER_SEC,
  HP_REGEN_FOOD_ABOVE,
  INTERACT_RANGE,
  COOK_RANGE,
  FUEL_RANGE,
  PICKUP_RADIUS,
  NODE_HITS,
  NODE_COUNTS,
  NODE_RADIUS,
  NODE_YIELD,
  WOLF_SPEED,
  WOLF_BITE,
  WOLF_BITE_COOLDOWN,
  WOLF_MAX_ALIVE,
  WOLF_SPAWN_INTERVAL,
  FIRE_LIGHT_RADIUS,
  FIRE_FUEL_MAX,
  FIRE_FUEL_START,
  FIRE_FUEL_PER_WOOD,
  CAMPFIRE_COST,
  WALL_COST,
  WALL_RADIUS,
  EAT_BERRY_FOOD,
  EAT_COOKED_FOOD,
  EAT_COOKED_HP,
} from './config.js';
import { makeRng, range } from './random.js';

const ISLAND = { cx: WORLD_W / 2, cy: WORLD_H / 2, rx: 1080, ry: 780 };
const SOLID_KINDS = new Set(['tree', 'rock']);

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function insideIsland(x, y, margin) {
  const nx = (x - ISLAND.cx) / (ISLAND.rx - margin);
  const ny = (y - ISLAND.cy) / (ISLAND.ry - margin);
  return nx * nx + ny * ny <= 1;
}

function clampToIsland(p, margin) {
  const nx = (p.x - ISLAND.cx) / (ISLAND.rx - margin);
  const ny = (p.y - ISLAND.cy) / (ISLAND.ry - margin);
  const d2 = nx * nx + ny * ny;
  if (d2 <= 1) return;
  const s = 1 / Math.sqrt(d2);
  p.x = ISLAND.cx + nx * s * (ISLAND.rx - margin);
  p.y = ISLAND.cy + ny * s * (ISLAND.ry - margin);
}

let nextNodeId = 1;

function scatterNodes(world, kind, count) {
  const rng = world.rng;
  const placed = [];
  for (let n = 0; n < count; n += 1) {
    let spot = null;
    for (let attempt = 0; attempt < 40; attempt += 1) {
      const a = rng() * Math.PI * 2;
      const r = Math.sqrt(rng());
      const x = ISLAND.cx + Math.cos(a) * r * (ISLAND.rx - 100);
      const y = ISLAND.cy + Math.sin(a) * r * (ISLAND.ry - 100);
      if (dist(x, y, ISLAND.cx, ISLAND.cy) < 160) continue;
      let clear = true;
      for (const other of world.nodes) {
        if (dist(x, y, other.x, other.y) < 66) {
          clear = false;
          break;
        }
      }
      if (!clear) continue;
      spot = { x, y };
      break;
    }
    if (!spot) continue;
    const node = {
      id: nextNodeId,
      kind,
      x: spot.x,
      y: spot.y,
      r: NODE_RADIUS[kind],
      hits: NODE_HITS[kind],
      maxHits: NODE_HITS[kind],
    };
    nextNodeId += 1;
    world.nodes.push(node);
    placed.push(node);
  }
  return placed;
}

export function createWorld(seed) {
  const rng = makeRng(seed);
  const world = {
    seed,
    rng,
    time: 0,
    day: 1,
    phase: 'title',
    player: {
      x: ISLAND.cx,
      y: ISLAND.cy,
      hp: PLAYER_MAX_HP,
      food: PLAYER_MAX_FOOD,
      facing: { x: 1, y: 0 },
      swing: 0,
      moving: false,
    },
    nodes: [],
    fires: [],
    walls: [],
    wolves: [],
    pickups: [],
    decor: [],
    inventory: { wood: 0, stone: 0, berry: 0, meat: 0, cooked: 0, fiber: 0 },
    messages: [],
    stats: { gathered: 0, cooked: 0, built: 0, eaten: 0, wolvesRepelled: 0, bites: 0 },
    wolfTimer: WOLF_SPAWN_INTERVAL,
    wasNight: false,
  };
  for (const kind of Object.keys(NODE_COUNTS)) {
    scatterNodes(world, kind, NODE_COUNTS[kind]);
  }
  for (let i = 0; i < 90; i += 1) {
    const a = rng() * Math.PI * 2;
    const r = Math.sqrt(rng());
    world.decor.push({
      x: ISLAND.cx + Math.cos(a) * r * (ISLAND.rx - 60),
      y: ISLAND.cy + Math.sin(a) * r * (ISLAND.ry - 60),
      r: range(rng, 2, 5),
      kind: rng() < 0.5 ? 'pebble' : 'flower',
    });
  }
  return world;
}

export function isNight(world) {
  return world.time % CYCLE_SECONDS >= DAY_SECONDS;
}

export function cycleProgress(world) {
  return (world.time % CYCLE_SECONDS) / CYCLE_SECONDS;
}

export function startGame(world) {
  world.phase = 'playing';
  addMessage(world, 'Hari 1 — kumpulkan kayu dan batu sebelum malam!');
}

export function addMessage(world, text) {
  world.messages.push({ text, ttl: 6 });
  if (world.messages.length > 3) world.messages.shift();
}

function nearestNode(world, x, y, maxDist) {
  let best = null;
  let bestD = maxDist;
  for (const node of world.nodes) {
    const d = dist(x, y, node.x, node.y);
    if (d < bestD) {
      bestD = d;
      best = node;
    }
  }
  return best;
}

function nearestFire(world, x, y, maxDist) {
  let best = null;
  let bestD = maxDist;
  for (const fire of world.fires) {
    const d = dist(x, y, fire.x, fire.y);
    if (d < bestD) {
      bestD = d;
      best = fire;
    }
  }
  return best;
}

function spawnWolf(world) {
  const a = world.rng() * Math.PI * 2;
  world.wolves.push({
    x: ISLAND.cx + Math.cos(a) * (ISLAND.rx - 80),
    y: ISLAND.cy + Math.sin(a) * (ISLAND.ry - 80),
    state: 'chase',
    biteCd: 0,
    repelled: false,
  });
}

function doInteract(world, events) {
  const p = world.player;
  const node = nearestNode(world, p.x, p.y, INTERACT_RANGE);
  p.swing = 0.28;
  if (!node) return;
  node.hits -= 1;
  const item = NODE_YIELD[node.kind];
  world.inventory[item] += 1;
  world.stats.gathered += 1;
  events.push({ type: 'gather', kind: node.kind });
  if (node.hits <= 0) {
    world.nodes = world.nodes.filter((n) => n !== node);
    addMessage(world, `${labelFor(node.kind)} habis — dapat ${item}.`);
  }
}

function labelFor(kind) {
  return { tree: 'Pohon', rock: 'Batu', bush: 'Semak', grass: 'Rumput' }[kind] ?? kind;
}

function doEat(world, events) {
  const inv = world.inventory;
  const p = world.player;
  if (inv.cooked > 0) {
    inv.cooked -= 1;
    p.food = Math.min(PLAYER_MAX_FOOD, p.food + EAT_COOKED_FOOD);
    p.hp = Math.min(PLAYER_MAX_HP, p.hp + EAT_COOKED_HP);
    world.stats.eaten += 1;
    events.push({ type: 'eat' });
    addMessage(world, 'Makan masakan hangat. (+38 makanan, +6 HP)');
  } else if (inv.berry > 0) {
    inv.berry -= 1;
    p.food = Math.min(PLAYER_MAX_FOOD, p.food + EAT_BERRY_FOOD);
    world.stats.eaten += 1;
    events.push({ type: 'eat' });
    addMessage(world, 'Makan berry. (+18 makanan)');
  } else {
    addMessage(world, 'Tidak ada makanan. Cari semak berry!');
  }
}

function doCook(world, events) {
  const p = world.player;
  const fire = nearestFire(world, p.x, p.y, COOK_RANGE);
  if (!fire || fire.fuel <= 0) {
    addMessage(world, 'Harus dekat api unggun yang menyala untuk memasak.');
    return;
  }
  if (world.inventory.meat <= 0) {
    addMessage(world, 'Tidak ada daging mentah untuk dimasak.');
    return;
  }
  world.inventory.meat -= 1;
  world.inventory.cooked += 1;
  world.stats.cooked += 1;
  events.push({ type: 'cook' });
  addMessage(world, 'Daging dimasak di atas api. (+1 masakan)');
}

function doFuel(world, events) {
  const p = world.player;
  const fire = nearestFire(world, p.x, p.y, FUEL_RANGE);
  if (!fire) {
    addMessage(world, 'Tidak ada api unggun di dekatmu.');
    return;
  }
  if (world.inventory.wood <= 0) {
    addMessage(world, 'Butuh kayu untuk bahan bakar api.');
    return;
  }
  world.inventory.wood -= 1;
  fire.fuel = Math.min(FIRE_FUEL_MAX, fire.fuel + FIRE_FUEL_PER_WOOD);
  events.push({ type: 'fuel' });
  addMessage(world, 'Api diisi kayu bakar.');
}

function doBuild(world, events) {
  const p = world.player;
  const inv = world.inventory;
  const nearFire = nearestFire(world, p.x, p.y, 130);
  if (inv.wood >= CAMPFIRE_COST.wood && inv.stone >= CAMPFIRE_COST.stone && !nearFire) {
    inv.wood -= CAMPFIRE_COST.wood;
    inv.stone -= CAMPFIRE_COST.stone;
    world.fires.push({
      x: p.x + p.facing.x * 44,
      y: p.y + p.facing.y * 44,
      fuel: FIRE_FUEL_START,
    });
    world.stats.built += 1;
    events.push({ type: 'build' });
    addMessage(world, 'Api unggun dibangun! Cahayanya mengusir serigala.');
    return;
  }
  if (inv.wood >= WALL_COST.wood) {
    inv.wood -= WALL_COST.wood;
    world.walls.push({
      x: p.x + p.facing.x * 48,
      y: p.y + p.facing.y * 48,
      r: WALL_RADIUS,
    });
    world.stats.built += 1;
    events.push({ type: 'build' });
    addMessage(world, 'Dinding kayu dibangun.');
    return;
  }
  addMessage(world, 'Butuh 3 kayu + 2 batu (api unggun) atau 2 kayu (dinding).');
}

function updateWolves(world, dt, events) {
  const p = world.player;
  for (const wolf of world.wolves) {
    wolf.biteCd = Math.max(0, wolf.biteCd - dt);
    const fire = nearestFire(world, wolf.x, wolf.y, FIRE_LIGHT_RADIUS);
    if (fire && fire.fuel > 0) {
      if (wolf.state !== 'flee') {
        wolf.state = 'flee';
        if (!wolf.repelled) {
          wolf.repelled = true;
          world.stats.wolvesRepelled += 1;
          world.pickups.push({ kind: 'meat', x: wolf.x, y: wolf.y });
          events.push({ type: 'repel' });
          addMessage(world, 'Serigala terusir oleh api! Daging jatuh.');
        }
      }
      const dx = wolf.x - fire.x;
      const dy = wolf.y - fire.y;
      const d = Math.hypot(dx, dy) || 1;
      wolf.x += (dx / d) * WOLF_SPEED * 0.9 * dt;
      wolf.y += (dy / d) * WOLF_SPEED * 0.9 * dt;
    } else {
      wolf.state = 'chase';
      const dx = p.x - wolf.x;
      const dy = p.y - wolf.y;
      const d = Math.hypot(dx, dy) || 1;
      wolf.x += (dx / d) * WOLF_SPEED * dt;
      wolf.y += (dy / d) * WOLF_SPEED * dt;
      if (d < 30 && wolf.biteCd <= 0) {
        wolf.biteCd = WOLF_BITE_COOLDOWN;
        p.hp -= WOLF_BITE;
        world.stats.bites += 1;
        events.push({ type: 'bite' });
        addMessage(world, `Serigala menggigit! (-${WOLF_BITE} HP)`);
      }
    }
  }
  world.wolves = world.wolves.filter((w) => dist(w.x, w.y, p.x, p.y) < 700);
}

export function update(world, input, dt) {
  const events = [];
  for (const m of world.messages) m.ttl -= dt;
  world.messages = world.messages.filter((m) => m.ttl > 0);
  if (world.phase !== 'playing') return events;

  const p = world.player;
  p.swing = Math.max(0, p.swing - dt);

  // Facing: a click turns the player toward it, otherwise movement steers.
  if (input.clickWorld) {
    const dx = input.clickWorld.x - p.x;
    const dy = input.clickWorld.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d > 4) p.facing = { x: dx / d, y: dy / d };
  } else if (input.axis.x !== 0 || input.axis.y !== 0) {
    p.facing = { ...input.axis };
  }

  // Movement with simple circle collision against solid nodes and walls.
  p.moving = input.axis.x !== 0 || input.axis.y !== 0;
  p.x += input.axis.x * PLAYER_SPEED * dt;
  p.y += input.axis.y * PLAYER_SPEED * dt;
  const solids = [];
  for (const node of world.nodes) if (SOLID_KINDS.has(node.kind)) solids.push(node);
  for (const wall of world.walls) solids.push(wall);
  for (const s of solids) {
    const d = dist(p.x, p.y, s.x, s.y);
    const min = s.r + PLAYER_RADIUS - 4;
    if (d < min && d > 0.01) {
      p.x = s.x + ((p.x - s.x) / d) * min;
      p.y = s.y + ((p.y - s.y) / d) * min;
    }
  }
  clampToIsland(p, 46);

  if (input.interact) doInteract(world, events);
  if (input.eat) doEat(world, events);
  if (input.cook) doCook(world, events);
  if (input.fuel) doFuel(world, events);
  if (input.build) doBuild(world, events);

  // Pickups.
  for (const pk of world.pickups) {
    if (dist(p.x, p.y, pk.x, pk.y) < PICKUP_RADIUS) {
      world.inventory[pk.kind] = (world.inventory[pk.kind] ?? 0) + 1;
      events.push({ type: 'pickup', kind: pk.kind });
      addMessage(world, `Mengambil ${pk.kind === 'meat' ? 'daging' : pk.kind}.`);
    }
  }
  world.pickups = world.pickups.filter((pk) => dist(p.x, p.y, pk.x, pk.y) >= PICKUP_RADIUS);

  // Hunger, starvation, recovery.
  p.food -= FOOD_DRAIN_PER_SEC * dt;
  if (p.food <= 0) {
    p.food = 0;
    p.hp -= STARVE_HP_PER_SEC * dt;
  } else if (p.food > HP_REGEN_FOOD_ABOVE) {
    p.hp = Math.min(PLAYER_MAX_HP, p.hp + HP_REGEN_PER_SEC * dt);
  }

  // Clock, day/night, dawn.
  const nightBefore = world.wasNight;
  world.time += dt;
  const nightNow = isNight(world);
  world.wasNight = nightNow;
  const newDay = Math.floor(world.time / CYCLE_SECONDS) + 1;
  if (newDay !== world.day) {
    world.day = newDay;
    world.wolves = [];
    scatterNodes(world, 'tree', 2);
    scatterNodes(world, 'rock', 1);
    scatterNodes(world, 'bush', 2);
    scatterNodes(world, 'grass', 2);
    events.push({ type: 'dawn', day: newDay });
    if (newDay <= DAYS_TO_WIN) addMessage(world, `Hari ${newDay} — fajar tiba, serigala pergi.`);
  }
  if (nightNow && !nightBefore) {
    world.wolfTimer = 4;
    events.push({ type: 'night' });
    addMessage(world, 'Malam tiba. Serigala mulai berkeliaran!');
  }

  // Wolf spawning at night.
  if (nightNow) {
    world.wolfTimer -= dt;
    if (world.wolfTimer <= 0 && world.wolves.length < WOLF_MAX_ALIVE) {
      spawnWolf(world);
      world.wolfTimer = WOLF_SPAWN_INTERVAL;
    }
  }

  // Campfire fuel burns down.
  for (const fire of world.fires) fire.fuel -= dt;
  const before = world.fires.length;
  world.fires = world.fires.filter((f) => f.fuel > 0);
  if (world.fires.length < before) {
    events.push({ type: 'fireOut' });
    addMessage(world, 'Api unggun padam. Bangun lagi sebelum malam!');
  }

  updateWolves(world, dt, events);

  if (p.hp <= 0) {
    p.hp = 0;
    world.phase = 'lost';
    events.push({ type: 'lost' });
  } else if (world.time >= DAYS_TO_WIN * CYCLE_SECONDS) {
    world.phase = 'won';
    events.push({ type: 'won' });
  }
  return events;
}
