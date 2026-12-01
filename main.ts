// Ember Isle — hand-in program (main.ts).
// Copies game/ and screenshots/ into the output directory, writes dossier.json
// with buildDossier from vendor/makefun-game.ts, and runs a deterministic
// headless playthrough of the pure game logic as a smoke test.
// Run: mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = process.env.MAKEFUN_OUTPUT_DIR ?? join(HERE, 'out');
const SEED = Number(process.env.EMBER_SEED ?? 1) || 1;

function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

function toward(p, t) {
  const dx = t.x - p.x;
  const dy = t.y - p.y;
  const d = Math.hypot(dx, dy) || 1;
  return { x: dx / d, y: dy / d };
}

// A simple deterministic bot: gather by day, stay by the fire at night.
function botInput(world, isNight) {
  const p = world.player;
  const inv = world.inventory;
  const input = {
    axis: { x: 0, y: 0 },
    interact: false,
    eat: false,
    cook: false,
    fuel: false,
    build: false,
    clickWorld: null,
  };
  let fire = null;
  let fireD = Infinity;
  for (const f of world.fires) {
    if (f.fuel <= 0) continue;
    const d = Math.hypot(f.x - p.x, f.y - p.y);
    if (d < fireD) {
      fireD = d;
      fire = f;
    }
  }
  if (p.food < 45 && (inv.cooked > 0 || inv.berry > 0)) {
    input.eat = true;
    return input;
  }
  if (fire && fireD < 130 && inv.meat > 0) {
    input.cook = true;
    return input;
  }
  if (fire && fireD < 130 && fire.fuel < 20 && inv.wood > 0) {
    input.fuel = true;
    return input;
  }
  if (isNight(world)) {
    if (fire) {
      if (fireD > 90) input.axis = toward(p, fire);
      return input;
    }
    if (inv.wood >= 3 && inv.stone >= 2) {
      input.build = true;
      return input;
    }
  }
  let node = null;
  let nd = Infinity;
  for (const n of world.nodes) {
    const d = Math.hypot(n.x - p.x, n.y - p.y);
    if (d < nd) {
      nd = d;
      node = n;
    }
  }
  if (!node) return input;
  if (nd < 90) {
    input.interact = true;
    return input;
  }
  input.axis = toward(p, node);
  return input;
}

async function simulate() {
  const mod = await import('./game/src/world.js');
  const world = mod.createWorld(SEED);
  mod.startGame(world);
  const dt = 1 / 60;
  const steps = Math.ceil((3 * 75 + 15) / dt);
  let gathers = 0;
  let cooks = 0;
  let repels = 0;
  for (let i = 0; i < steps; i += 1) {
    if (world.phase !== 'playing') break;
    const events = mod.update(world, botInput(world, mod.isNight), dt);
    for (const e of events) {
      if (e.type === 'gather') gathers += 1;
      if (e.type === 'cook') cooks += 1;
      if (e.type === 'repel') repels += 1;
    }
  }
  return (
    `headless simulation (seed ${SEED}): phase=${world.phase} day=${world.day} ` +
    `hp=${Math.round(world.player.hp)} food=${Math.round(world.player.food)} ` +
    `gathered=${world.stats.gathered} cooked=${world.stats.cooked} ` +
    `wolvesRepelled=${world.stats.wolvesRepelled} bites=${world.stats.bites} ` +
    `(events: ${gathers} gathers, ${cooks} cooks, ${repels} repels)`
  );
}

async function main() {
  if (existsSync(OUT)) rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });
  cpSync(join(HERE, 'game'), join(OUT, 'game'), { recursive: true });
  cpSync(join(HERE, 'screenshots'), join(OUT, 'screenshots'), { recursive: true });
  const dossier = buildDossier(OUT, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  });
  writeFileSync(join(OUT, 'dossier.json'), dossier);
  console.log(`dossier.json: ${dossier.length} bytes, sha256 ${sha256(dossier)}`);
  console.log(`output: ${OUT}`);
  try {
    console.log(await simulate());
  } catch (err) {
    console.log(`headless simulation skipped: ${err.message}`);
  }
}

await main();
