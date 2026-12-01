// Ember Isle: the world, its rules and its step. A fixed-step simulation (60 updates
// a second) over a seeded island: trees to chop, rocks to mine, berries to pick, fibre
// to gather, campfires and walls to build, and wolves that hunt at night. Nothing here
// reads the clock or the network, so the same seed and the same inputs always play the
// same game.

import {
  BUILD,
  DAY_LENGTH,
  DAYS_TO_WIN,
  FIELD,
  FOOD,
  HARVEST,
  PHASE,
  PLAYER,
  SCORE,
  WOLF,
  WORLD,
} from './config.js';
import { createRandom } from './random.js';

export const EVENT_HURT = 1;
export const EVENT_OVER = 2;
export const EVENT_WIN = 4;

/** Day phase of the world: 'day', 'dusk', 'night' or 'dawn'. */
export function phaseOf(state) {
  const t = state.timeOfDay;
  if (t < PHASE.dayEnd) return 'day';
  if (t < PHASE.duskEnd) return 'dusk';
  if (t < PHASE.nightEnd) return 'night';
  return 'dawn';
}

export function isNight(state) {
  const phase = phaseOf(state);
  return phase === 'night' || phase === 'dusk';
}

/** Nearest lit campfire within `maxDist` of (x, y), or null. */
export function nearestFire(state, x, y, maxDist) {
  let best = null;
  let bestDist = maxDist;
  for (const fire of state.fires) {
    const d = Math.hypot(fire.x - x, fire.y - y);
    if (d < bestDist) {
      bestDist = d;
      best = fire;
    }
  }
  return best;
}

function insideEllipse(pond, x, y) {
  const dx = (x - pond.x) / pond.rx;
  const dy = (y - pond.y) / pond.ry;
  return dx * dx + dy * dy < 1;
}

/** Scatter `count` resources of one kind, clear of the pond, the spawn and each other. */
function scatter(rng, kind, count, avoid) {
  const out = [];
  let guard = 0;
  while (out.length < count && guard < 400) {
    guard += 1;
    const x = rng.range(70, FIELD.width - 70);
    const y = rng.range(90, FIELD.height - 70);
    if (insideEllipse(WORLD.pond, x, y)) continue;
    if (avoid.some((p) => Math.hypot(p.x - x, p.y - y) < p.r)) continue;
    if (out.some((p) => Math.hypot(p.x - x, p.y - y) < 64)) continue;
    out.push({ x, y, kind });
  }
  return out;
}

export function createWorld(random) {
  const seed = random.seed ?? 1;
  let rng = random;

  function freshState() {
    rng = createRandom(seed);
    const spawn = { x: FIELD.width / 2, y: 430, r: 130 };
    const trees = scatter(rng, 'tree', WORLD.trees, [spawn]).map((p) => ({
      ...p,
      radius: 16,
      hp: HARVEST.treeHits,
      maxHp: HARVEST.treeHits,
    }));
    const rocks = scatter(rng, 'rock', WORLD.rocks, [spawn]).map((p) => ({
      ...p,
      radius: 15,
      hp: HARVEST.rockHits,
      maxHp: HARVEST.rockHits,
    }));
    const bushes = scatter(rng, 'bush', WORLD.bushes, [spawn]).map((p) => ({
      ...p,
      radius: 13,
      berries: HARVEST.bushBerries,
      regrow: 0,
    }));
    const tufts = scatter(rng, 'tuft', WORLD.tufts, [spawn]).map((p) => ({
      ...p,
      radius: 9,
    }));
    const flowers = scatter(rng, 'flower', WORLD.flowers, [spawn]).map((p) => ({
      ...p,
      radius: 5,
      hue: rng.pick(['#ff8a80', '#fff176', '#ce93d8', '#ffffff']),
    }));
    return {
      elapsed: 0,
      day: 1,
      timeOfDay: 0.08,
      player: {
        x: spawn.x,
        y: spawn.y,
        radius: PLAYER.radius,
        health: PLAYER.maxHealth,
        hunger: PLAYER.maxHunger,
        facing: -Math.PI / 2,
        swingT: 0,
        swingAngle: 0,
        swingCd: 0,
        hurtT: 99,
      },
      inventory: { wood: 0, stone: 0, berry: 0, meat: 0, cooked: 0, fiber: 0 },
      gathered: 0,
      wolvesKilled: 0,
      trees,
      rocks,
      bushes,
      tufts,
      flowers,
      pond: { ...WORLD.pond },
      fires: [],
      walls: [],
      wolves: [],
      messages: [],
      over: false,
      won: false,
      nightSpawned: false,
    };
  }

  let state = freshState();

  function say(text) {
    state.messages.push({ text, age: 0 });
    if (state.messages.length > 4) state.messages.shift();
  }

  function score() {
    return (state.day - 1) * SCORE.perDay + state.gathered * SCORE.perGathered + state.wolvesKilled * SCORE.perWolf;
  }

  function pushOutOf(p, c, radius) {
    const dx = p.x - c.x;
    const dy = p.y - c.y;
    const d = Math.hypot(dx, dy);
    const min = radius + p.radius;
    if (d < min && d > 0.001) {
      p.x = c.x + (dx / d) * min;
      p.y = c.y + (dy / d) * min;
    }
  }

  function collide(p) {
    p.x = Math.max(24 + p.radius, Math.min(FIELD.width - 24 - p.radius, p.x));
    p.y = Math.max(70 + p.radius, Math.min(FIELD.height - 24 - p.radius, p.y));
    for (const t of state.trees) if (t.hp > 0) pushOutOf(p, t, t.radius);
    for (const r of state.rocks) if (r.hp > 0) pushOutOf(p, r, r.radius);
    if (insideEllipse(state.pond, p.x, p.y)) {
      // Push out of the pond along the radial direction.
      const dx = (p.x - state.pond.x) / state.pond.rx;
      const dy = (p.y - state.pond.y) / state.pond.ry;
      const len = Math.hypot(dx, dy) || 1;
      p.x = state.pond.x + (dx / len) * (state.pond.rx + p.radius * 0.6);
      p.y = state.pond.y + (dy / len) * (state.pond.ry + p.radius * 0.6);
    }
    for (const w of state.walls) {
      const cx = Math.max(w.x - w.w / 2, Math.min(p.x, w.x + w.w / 2));
      const cy = Math.max(w.y - w.h / 2, Math.min(p.y, w.y + w.h / 2));
      const d = Math.hypot(p.x - cx, p.y - cy);
      if (d < p.radius && d > 0.001) {
        p.x = cx + ((p.x - cx) / d) * p.radius;
        p.y = cy + ((p.y - cy) / d) * p.radius;
      }
    }
  }

  /** The nearest thing an axe swing at `angle` can reach, or null. */
  function swingTarget(angle) {
    const p = state.player;
    let best = null;
    let bestDist = Infinity;
    const consider = (target, radius, kind) => {
      const dx = target.x - p.x;
      const dy = target.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d > PLAYER.swingRange + radius) return;
      let diff = Math.atan2(dy, dx) - angle;
      while (diff > Math.PI) diff -= 2 * Math.PI;
      while (diff < -Math.PI) diff += 2 * Math.PI;
      if (Math.abs(diff) > PLAYER.swingArc / 2 + 0.25) return;
      if (d < bestDist) {
        bestDist = d;
        best = { target, kind };
      }
    };
    for (const t of state.trees) if (t.hp > 0) consider(t, t.radius, 'tree');
    for (const r of state.rocks) if (r.hp > 0) consider(r, r.radius, 'rock');
    for (const b of state.bushes) if (b.berries > 0) consider(b, b.radius, 'bush');
    for (const t of state.tufts) consider(t, t.radius, 'tuft');
    for (const w of state.wolves) consider(w, w.radius, 'wolf');
    return best;
  }

  function doSwing(angle) {
    const p = state.player;
    if (p.swingCd > 0) return;
    p.swingCd = PLAYER.swingCooldown;
    p.swingT = PLAYER.swingSeconds;
    p.swingAngle = angle;
    p.facing = angle;
    const hit = swingTarget(angle);
    if (!hit) return;
    if (hit.kind === 'tree') {
      hit.target.hp -= 1;
      if (hit.target.hp <= 0) {
        state.inventory.wood += HARVEST.treeWood;
        state.gathered += HARVEST.treeWood;
        say(`Chopped a tree. +${HARVEST.treeWood} wood.`);
      }
    } else if (hit.kind === 'rock') {
      hit.target.hp -= 1;
      if (hit.target.hp <= 0) {
        state.inventory.stone += HARVEST.rockStone;
        state.gathered += HARVEST.rockStone;
        say(`Mined a rock. +${HARVEST.rockStone} stone.`);
      }
    } else if (hit.kind === 'bush') {
      state.inventory.berry += HARVEST.bushBerries;
      state.gathered += HARVEST.bushBerries;
      hit.target.berries = 0;
      hit.target.regrow = HARVEST.bushRegrowSeconds;
      say(`Picked berries. +${HARVEST.bushBerries} berries.`);
    } else if (hit.kind === 'tuft') {
      state.inventory.fiber += HARVEST.tuftFiber;
      state.gathered += HARVEST.tuftFiber;
      state.tufts.splice(state.tufts.indexOf(hit.target), 1);
      say(`Gathered fibre. +${HARVEST.tuftFiber} fibre.`);
    } else if (hit.kind === 'wolf') {
      hit.target.hp -= PLAYER.axeDamage;
      if (hit.target.hp <= 0) {
        state.wolves.splice(state.wolves.indexOf(hit.target), 1);
        state.inventory.meat += WOLF.meatDrop;
        state.wolvesKilled += 1;
        say(`Wolf driven off. +${WOLF.meatDrop} meat.`);
      } else {
        say('You hit the wolf!');
      }
    }
  }

  function tryBuild(kind) {
    const p = state.player;
    const inv = state.inventory;
    if (kind === 'fire') {
      if (inv.wood < BUILD.campfire.wood || inv.stone < BUILD.campfire.stone) {
        say(`Campfire needs ${BUILD.campfire.wood} wood and ${BUILD.campfire.stone} stone.`);
        return;
      }
      inv.wood -= BUILD.campfire.wood;
      inv.stone -= BUILD.campfire.stone;
      const fx = p.x + Math.cos(p.facing) * 34;
      const fy = p.y + Math.sin(p.facing) * 34;
      state.fires.push({ x: fx, y: fy, fuel: BUILD.fireFuelSeconds });
      say('Campfire built. Wolves keep their distance.');
    } else if (kind === 'wall') {
      if (inv.wood < BUILD.wall.wood || inv.fiber < BUILD.wall.fiber) {
        say(`Wall needs ${BUILD.wall.wood} wood and ${BUILD.wall.fiber} fibre.`);
        return;
      }
      inv.wood -= BUILD.wall.wood;
      inv.fiber -= BUILD.wall.fiber;
      const wx = p.x + Math.cos(p.facing) * 44;
      const wy = p.y + Math.sin(p.facing) * 44;
      state.walls.push({ x: wx, y: wy, w: BUILD.wallWidth, h: BUILD.wallHeight });
      say('Wooden wall built.');
    }
  }

  function eat() {
    const p = state.player;
    const inv = state.inventory;
    if (inv.berry > 0) {
      inv.berry -= 1;
      p.hunger = Math.min(PLAYER.maxHunger, p.hunger + FOOD.berryHunger);
      say('Ate berries. Hunger restored.');
    } else if (inv.cooked > 0) {
      inv.cooked -= 1;
      p.hunger = Math.min(PLAYER.maxHunger, p.hunger + FOOD.cookedMeatHunger);
      p.health = Math.min(PLAYER.maxHealth, p.health + FOOD.cookedMeatHealth);
      say('Ate cooked meat. Filling!');
    } else if (inv.meat > 0) {
      inv.meat -= 1;
      p.hunger = Math.min(PLAYER.maxHunger, p.hunger + FOOD.rawMeatHunger);
      p.health = Math.max(0, p.health + FOOD.rawMeatHealth);
      say('Ate raw meat. That was a bad idea.');
    } else {
      say('Nothing to eat. Gather berries first.');
    }
  }

  function cook() {
    const fire = nearestFire(state, state.player.x, state.player.y, 95);
    if (!fire) {
      say('Stand by a campfire to cook.');
      return;
    }
    if (state.inventory.meat <= 0) {
      say('No raw meat to cook.');
      return;
    }
    state.inventory.meat -= 1;
    state.inventory.cooked += 1;
    say('Cooked meat over the fire.');
  }

  function refuel() {
    const fire = nearestFire(state, state.player.x, state.player.y, 85);
    if (!fire) {
      say('Stand by a campfire to add wood.');
      return;
    }
    if (state.inventory.wood <= 0) {
      say('No wood to feed the fire.');
      return;
    }
    state.inventory.wood -= 1;
    fire.fuel += BUILD.fireRefuelSeconds;
    say('Fed the fire. It burns brighter.');
  }

  function spawnWolves() {
    const count = Math.min(1 + state.day, 4);
    for (let i = 0; i < count; i += 1) {
      const edge = rng.int(0, 3);
      let x;
      let y;
      if (edge === 0) { x = rng.range(60, FIELD.width - 60); y = 80; }
      else if (edge === 1) { x = rng.range(60, FIELD.width - 60); y = FIELD.height - 60; }
      else if (edge === 2) { x = 60; y = rng.range(100, FIELD.height - 60); }
      else { x = FIELD.width - 60; y = rng.range(100, FIELD.height - 60); }
      if (Math.hypot(x - state.player.x, y - state.player.y) < WOLF.spawnDistance) {
        x = FIELD.width - x;
        y = FIELD.height - y;
      }
      state.wolves.push({
        x, y, radius: WOLF.radius, hp: WOLF.health,
        speed: WOLF.speed + WOLF.speedPerDay * (state.day - 1),
        biteCd: 0, hurtT: 0,
      });
    }
    say(`Night falls. ${count} ${count === 1 ? 'wolf' : 'wolves'} stalk the island...`);
  }

  function dawnRegrow() {
    if (state.trees.filter((t) => t.hp > 0).length < WORLD.trees) {
      const spots = scatter(rng, 'tree', 2, [{ x: state.player.x, y: state.player.y, r: 120 }]);
      for (const s of spots) state.trees.push({ ...s, radius: 16, hp: HARVEST.treeHits, maxHp: HARVEST.treeHits });
    }
    if (state.rocks.filter((r) => r.hp > 0).length < WORLD.rocks) {
      const spots = scatter(rng, 'rock', 1, [{ x: state.player.x, y: state.player.y, r: 120 }]);
      for (const s of spots) state.rocks.push({ ...s, radius: 15, hp: HARVEST.rockHits, maxHp: HARVEST.rockHits });
    }
    for (let i = 0; i < 2; i += 1) {
      const spots = scatter(rng, 'tuft', 1, [{ x: state.player.x, y: state.player.y, r: 100 }]);
      for (const s of spots) state.tufts.push({ ...s, radius: 9 });
    }
    state.wolves = [];
    say('Dawn breaks. The wolves retreat. New growth appears.');
  }

  function stepWolves(dt) {
    const p = state.player;
    for (const w of [...state.wolves]) {
      w.biteCd = Math.max(0, w.biteCd - dt);
      const fire = nearestFire(state, w.x, w.y, WOLF.fireKeepAway);
      let dx;
      let dy;
      if (fire) {
        // A lit fire holds the wolf off: it circles away from the flames.
        dx = w.x - fire.x;
        dy = w.y - fire.y;
      } else {
        dx = p.x - w.x;
        dy = p.y - w.y;
      }
      const d = Math.hypot(dx, dy) || 1;
      w.x += (dx / d) * w.speed * dt;
      w.y += (dy / d) * w.speed * dt;
      w.x = Math.max(30, Math.min(FIELD.width - 30, w.x));
      w.y = Math.max(76, Math.min(FIELD.height - 30, w.y));
      if (!fire && d < p.radius + w.radius + 4 && w.biteCd <= 0) {
        w.biteCd = WOLF.biteCooldown;
        p.health -= WOLF.biteDamage;
        p.hurtT = 0;
        say('A wolf bites you!');
      }
    }
  }

  /**
   * Advance the world by `dt` seconds.
   * ctl: { move: {x, y}, swing: angle|null, actions: bitmask } — the same shape the
   * autopilot in shots.js produces, so staged screenshots play by the real rules.
   * Returns a bitmask of EVENT_*.
   */
  function step(dt, ctl) {
    if (state.over) return 0;
    let events = 0;
    const prevPhase = phaseOf(state);
    const prevDay = state.day;
    state.elapsed += dt;
    state.day = Math.floor(state.elapsed / DAY_LENGTH) + 1;
    state.timeOfDay = (state.elapsed % DAY_LENGTH) / DAY_LENGTH;

    if (state.elapsed >= DAYS_TO_WIN * DAY_LENGTH) {
      state.over = true;
      state.won = true;
      say('You survived three days on Ember Isle!');
      return EVENT_WIN | EVENT_OVER;
    }

    const phase = phaseOf(state);
    if (prevPhase !== 'night' && phase === 'night' && !state.nightSpawned) {
      state.nightSpawned = true;
      spawnWolves();
    }
    if (prevPhase === 'night' && phase === 'dawn') {
      state.nightSpawned = false;
      dawnRegrow();
    }
    if (state.day !== prevDay) say(`Day ${state.day}.`);

    const p = state.player;
    p.hurtT += dt;
    p.swingCd = Math.max(0, p.swingCd - dt);
    p.swingT = Math.max(0, p.swingT - dt);

    // Movement.
    if (ctl.move.x !== 0 || ctl.move.y !== 0) {
      p.facing = Math.atan2(ctl.move.y, ctl.move.x);
      p.x += ctl.move.x * PLAYER.speed * dt;
      p.y += ctl.move.y * PLAYER.speed * dt;
      collide(p);
    }

    if (ctl.swing !== null && ctl.swing !== undefined) doSwing(ctl.swing);

    const actions = ctl.actions || 0;
    if (actions & 4) eat();
    if (actions & 8) cook();
    if (actions & 16) tryBuild('fire');
    if (actions & 32) tryBuild('wall');
    if (actions & 64) refuel();

    // Hunger and health.
    p.hunger -= (PLAYER.maxHunger / PLAYER.hungerDrainSeconds) * dt;
    if (p.hunger <= 0) {
      p.hunger = 0;
      p.health -= PLAYER.starvePerSecond * dt;
    }
    if (p.hunger > 70 && p.hurtT > PLAYER.regenDelay && p.health > 0) {
      p.health = Math.min(PLAYER.maxHealth, p.health + PLAYER.regenPerSecond * dt);
    }

    // Bushes regrow berries; fires burn down.
    for (const b of state.bushes) {
      if (b.berries === 0) {
        b.regrow -= dt;
        if (b.regrow <= 0) b.berries = HARVEST.bushBerries;
      }
    }
    for (let i = state.fires.length - 1; i >= 0; i -= 1) {
      state.fires[i].fuel -= dt;
      if (state.fires[i].fuel <= 0) {
        state.fires.splice(i, 1);
        say('Your campfire burned out.');
      }
    }

    stepWolves(dt);

    for (const m of state.messages) m.age += dt;
    state.messages = state.messages.filter((m) => m.age < 5);

    if (p.health <= 0) {
      p.health = 0;
      state.over = true;
      state.won = false;
      events |= EVENT_OVER;
    }
    return events;
  }

  return {
    // A getter: reset() swaps the state object, and every reader (renderer, shots,
    // debug snapshot) must see the current one, not the object from construction.
    get state() {
      return state;
    },
    score,
    reset() {
      state = freshState();
    },
    step,
  };
}
