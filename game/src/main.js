// Ember Isle — entry point: canvas, game loop, camera, URL shots, debug hooks.
import { VIEW_W, VIEW_H, WORLD_W, WORLD_H } from './config.js';
import { createWorld, startGame, update } from './world.js';
import { draw } from './render.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { setupShot, SHOT_NAMES } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') ?? 1) || 1;
const shot = params.get('shot');

const audio = createAudio();
const input = createInput(canvas);

let world = createWorld(seed);
if (shot && SHOT_NAMES.includes(shot)) {
  setupShot(world, shot);
}

function cameraFor(worldState) {
  const p = worldState.player;
  return {
    x: Math.max(0, Math.min(WORLD_W - VIEW_W, p.x - VIEW_W / 2)),
    y: Math.max(0, Math.min(WORLD_H - VIEW_H, p.y - VIEW_H / 2)),
  };
}

let frames = 0;
let last = performance.now();

function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  const state = input.poll();
  const cam = cameraFor(world);
  if (state.click) {
    state.clickWorld = { x: cam.x + state.click.x, y: cam.y + state.click.y };
  }
  if (state.start) {
    audio.unlock();
    if (world.phase === 'title') {
      startGame(world);
    } else if (world.phase === 'won' || world.phase === 'lost') {
      world = createWorld(seed);
      startGame(world);
    }
  }
  const events = update(world, state, dt);
  for (const e of events) {
    if (e.type === 'gather') audio.sfx('gather');
    else if (e.type === 'pickup') audio.sfx('pickup');
    else if (e.type === 'eat') audio.sfx('eat');
    else if (e.type === 'cook') audio.sfx('cook');
    else if (e.type === 'fuel') audio.sfx('fuel');
    else if (e.type === 'build') audio.sfx('build');
    else if (e.type === 'bite') audio.sfx('bite');
    else if (e.type === 'repel') audio.sfx('repel');
    else if (e.type === 'dawn') audio.sfx('dawn');
    else if (e.type === 'night') audio.sfx('night');
    else if (e.type === 'fireOut') audio.sfx('fireOut');
    else if (e.type === 'won') audio.sfx('won');
    else if (e.type === 'lost') audio.sfx('lost');
  }
  draw(ctx, world, cameraFor(world));
  frames += 1;
  if (frames >= 2) window.__shotReady = true;
  requestAnimationFrame(frame);
}

window.__emberDebug = () => ({
  phase: world.phase,
  day: world.day,
  time: Math.round(world.time * 100) / 100,
  hp: Math.round(world.player.hp * 10) / 10,
  food: Math.round(world.player.food * 10) / 10,
  inventory: { ...world.inventory },
  wolves: world.wolves.length,
  fires: world.fires.length,
  nodes: world.nodes.length,
  player: {
    x: Math.round(world.player.x),
    y: Math.round(world.player.y),
  },
  stats: { ...world.stats },
});

window.addEventListener('pointerdown', () => audio.unlock(), { once: true });
requestAnimationFrame(frame);
