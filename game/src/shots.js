// The screenshot scenes behind ?shot=start|day|night|end. Each one plays the real
// rules forward from a fresh world for a fixed stretch, steered by a simple autopilot,
// so the frame is what a short game really looks like and the same seed always gives
// the same frame. No randomness here beyond the world's own seeded stream.

import { STEP } from './config.js';
import { nearestFire, phaseOf } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';

// Action bits, matching input.js.
const ACTION_EAT = 4;
const ACTION_COOK = 8;
const ACTION_BUILD_FIRE = 16;
const ACTION_BUILD_WALL = 32;

const SAMPLE = STEP;

function dist(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

function toward(px, py, tx, ty) {
  const d = dist(px, py, tx, ty) || 1;
  return { x: (tx - px) / d, y: (ty - py) / d };
}

function nearest(list, px, py, test) {
  let best = null;
  let bestDist = Infinity;
  for (const item of list) {
    if (test && !test(item)) continue;
    const d = dist(px, py, item.x, item.y);
    if (d < bestDist) {
      bestDist = d;
      best = item;
    }
  }
  return best;
}

/**
 * One step of the autopilot: a goal-based player that gathers by day, eats when
 * hungry, builds a campfire before dusk and shelters by it at night, fighting a wolf
 * only when it comes too close.
 */
function autopilot(state) {
  const p = state.player;
  const inv = state.inventory;
  const phase = phaseOf(state);
  const idle = { move: { x: 0, y: 0 }, swing: null, actions: 0 };

  // A wolf too close: swing at it.
  const wolf = nearest(state.wolves, p.x, p.y, null);
  if (wolf && dist(p.x, p.y, wolf.x, wolf.y) < 78) {
    return { move: { x: 0, y: 0 }, swing: Math.atan2(wolf.y - p.y, wolf.x - p.x), actions: 0 };
  }
  // A wolf hunting: fall back to the nearest campfire, or away from the wolf.
  if (wolf) {
    const fire = nearestFire(state, p.x, p.y, 500);
    if (fire) return { move: toward(p.x, p.y, fire.x, fire.y), swing: null, actions: 0 };
    const d = dist(p.x, p.y, wolf.x, wolf.y) || 1;
    return { move: { x: (p.x - wolf.x) / d, y: (p.y - wolf.y) / d }, swing: null, actions: 0 };
  }

  // Hungry: eat what is at hand.
  if (p.hunger < 42 && (inv.berry > 0 || inv.cooked > 0 || inv.meat > 0)) {
    return { ...idle, actions: ACTION_EAT };
  }
  // Meat and a fire nearby: cook it.
  if (inv.meat > 0 && nearestFire(state, p.x, p.y, 95)) {
    return { ...idle, actions: ACTION_COOK };
  }
  // Dusk and able: build the campfire before dark.
  if ((phase === 'day' || phase === 'dusk') && state.fires.length === 0 && inv.wood >= 3 && inv.stone >= 2 && state.timeOfDay > 0.4) {
    return { ...idle, actions: ACTION_BUILD_FIRE };
  }
  // Night: stay by the fire.
  if (phase === 'night' && state.fires.length > 0) {
    const fire = state.fires[0];
    if (dist(p.x, p.y, fire.x, fire.y) > 60) {
      return { move: toward(p.x, p.y, fire.x, fire.y), swing: null, actions: 0 };
    }
    return idle;
  }

  // Gather: wood first, then stone, then berries, then fibre.
  let target = null;
  if (inv.wood < 6) {
    target = nearest(state.trees, p.x, p.y, (t) => t.hp > 0);
  }
  if (!target && inv.stone < 4) {
    target = nearest(state.rocks, p.x, p.y, (r) => r.hp > 0);
  }
  if (!target && inv.berry < 3) {
    target = nearest(state.bushes, p.x, p.y, (b) => b.berries > 0);
  }
  if (!target && inv.fiber < 4) {
    target = nearest(state.tufts, p.x, p.y, null);
  }
  if (!target) {
    target = nearest(state.trees, p.x, p.y, (t) => t.hp > 0);
  }
  if (!target) return idle;
  const d = dist(p.x, p.y, target.x, target.y);
  const reach = 58 + (target.radius || 10);
  if (d <= reach) {
    return { move: { x: 0, y: 0 }, swing: Math.atan2(target.y - p.y, target.x - p.x), actions: 0 };
  }
  return { move: toward(p.x, p.y, target.x, target.y), swing: null, actions: 0 };
}

/** Run the world forward `seconds` with the autopilot, or until `stop` says to halt. */
function simulate(world, seconds, stop) {
  const steps = Math.floor(seconds / SAMPLE);
  for (let i = 0; i < steps; i += 1) {
    const ctl = autopilot(world.state);
    world.step(SAMPLE, ctl);
    if (world.state.over) break;
    if (stop && stop(world.state)) break;
  }
}

/**
 * Set `world` to the named scene (start, day, night or end; any other name is start)
 * and return the screen to draw over it.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'day' && name !== 'night' && name !== 'end') {
    simulate(world, 5, null);
    return { screen: SCREEN_TITLE };
  }
  if (name === 'day') {
    // 25 s of a 75 s day lands mid-day (phase 'day' ends at 0.55): bright daylight
    // with the autopilot already gathering, not dusk or night.
    simulate(world, 25, null);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'night') {
    simulate(world, 130, (state) => phaseOf(state) === 'night' && state.wolves.length > 0 && state.fires.length > 0);
    simulate(world, 4, null);
    return { screen: SCREEN_PLAY };
  }
  simulate(world, 400, null);
  return { screen: world.state.won ? SCREEN_WIN : SCREEN_OVER };
}
