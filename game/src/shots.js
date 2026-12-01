// Ember Isle — guided shot scenarios for the screenshots.
// Each setup mutates a fresh world into one fixed, deterministic scene.
import { DAY_SECONDS, CYCLE_SECONDS, DAYS_TO_WIN, FIRE_FUEL_MAX } from './config.js';
import { addMessage } from './world.js';

export const SHOT_NAMES = ['start', 'day', 'night', 'end'];

function nearestKind(world, kind) {
  const p = world.player;
  let best = null;
  let bestD = Infinity;
  for (const node of world.nodes) {
    if (node.kind !== kind) continue;
    const d = Math.hypot(node.x - p.x, node.y - p.y);
    if (d < bestD) {
      bestD = d;
      best = node;
    }
  }
  return best;
}

function setupDay(world) {
  world.phase = 'playing';
  world.time = 20;
  world.day = 1;
  world.inventory = { wood: 6, stone: 4, berry: 3, meat: 0, cooked: 1, fiber: 5 };
  world.stats.gathered = 9;
  const p = world.player;
  // Pull one tree, one bush and one rock next to the player for a busy scene.
  const tree = nearestKind(world, 'tree');
  if (tree) {
    tree.x = p.x + 120;
    tree.y = p.y - 40;
    tree.hits = 2;
  }
  const bush = nearestKind(world, 'bush');
  if (bush) {
    bush.x = p.x - 130;
    bush.y = p.y + 70;
  }
  const rock = nearestKind(world, 'rock');
  if (rock) {
    rock.x = p.x + 60;
    rock.y = p.y + 130;
  }
  p.swing = 0.28;
  p.facing = { x: 1, y: 0 };
  addMessage(world, 'Pohon tumbang! Kayu +1.');
}

function setupNight(world) {
  world.phase = 'playing';
  world.time = DAY_SECONDS + 12;
  world.day = 1;
  world.wasNight = true;
  world.inventory = { wood: 4, stone: 2, berry: 1, meat: 1, cooked: 0, fiber: 3 };
  world.stats.gathered = 12;
  const p = world.player;
  world.fires.push({ x: p.x + 110, y: p.y + 50, fuel: FIRE_FUEL_MAX - 15 });
  world.wolves.push(
    { x: p.x + 260, y: p.y - 80, state: 'chase', biteCd: 0, repelled: false },
    { x: p.x - 240, y: p.y + 110, state: 'chase', biteCd: 0, repelled: false },
  );
  addMessage(world, 'Malam tiba. Serigala mendekat — tetap dekat api!');
}

function setupEnd(world) {
  world.phase = 'won';
  world.time = DAYS_TO_WIN * CYCLE_SECONDS;
  world.day = DAYS_TO_WIN;
  world.inventory = { wood: 5, stone: 3, berry: 2, meat: 0, cooked: 2, fiber: 4 };
  world.stats = { gathered: 27, cooked: 3, built: 2, eaten: 5, wolvesRepelled: 2, bites: 1 };
  world.player.hp = 64;
  world.player.food = 58;
}

export function setupShot(world, name) {
  if (name === 'start') {
    world.phase = 'title';
    world.time = 0;
    return;
  }
  if (name === 'day') {
    setupDay(world);
    return;
  }
  if (name === 'night') {
    setupNight(world);
    return;
  }
  if (name === 'end') {
    setupEnd(world);
    return;
  }
  throw new Error(`unknown shot: ${name}`);
}
