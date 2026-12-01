// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between five screens: title, play, paused, game over and win.
//
// ?seed=N fixes the world. ?shot=start|day|night|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.

import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_HURT, EVENT_OVER, EVENT_WIN } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, world.score());
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  window.addEventListener('pointerdown', () => audio.unlock(), { once: true });
  window.addEventListener('keydown', () => audio.unlock(), { once: true });
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  /** Action bits for this frame that are not start/pause (eat, cook, build, refuel). */
  let frameActions = 0;

  // Read-only snapshot for play-testing (used by the screenshot script, never by play).
  window.__emberDebug = () => ({
    screen,
    day: world.state.day,
    timeOfDay: Number(world.state.timeOfDay.toFixed(3)),
    health: Math.round(world.state.player.health),
    hunger: Math.round(world.state.player.hunger),
    inventory: { ...world.state.inventory },
    wolves: world.state.wolves.length,
    fires: world.state.fires.length,
    over: world.state.over,
    won: world.state.won,
    score: world.score(),
  });

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    frameActions = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Survive 3 days on Ember Isle.');
  }

  function endGame(won) {
    screen = won ? SCREEN_WIN : SCREEN_OVER;
    const score = world.score();
    if (score > best) {
      best = score;
      saveBest(best);
    }
    announce(won ? `You survived! Score ${score}.` : `Game over. Score ${score}. Best ${best}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN)) {
      startGame();
      return;
    }
    // CONFIRM is consumed when it resumes from pause; on the play screen it stays a
    // gameplay bit, so Space swings the axe.
    let consumed = ACTION_PAUSE;
    if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
      consumed |= ACTION_CONFIRM;
    }
    frameActions |= actions & ~consumed;
  }

  /** One fixed step; `actions` are this frame's gameplay bits, applied once. */
  function step(actions) {
    const move = input.move();
    const click = input.takeClick();
    let swing = null;
    if (click) {
      const logical = renderer.toLogical(click.x, click.y);
      const hitButton = renderer.buttons(world.state).find(
        (b) => logical.x >= b.x && logical.x <= b.x + b.w && logical.y >= b.y && logical.y <= b.y + b.h,
      );
      if (hitButton && hitButton.enabled) {
        const bits = { fire: 16, wall: 32, eat: 4, cook: 8, fuel: 64 }[hitButton.id] ?? 0;
        world.step(0, { move: { x: 0, y: 0 }, swing: null, actions: bits });
        audio.build();
        return;
      }
      swing = Math.atan2(logical.y - world.state.player.y, logical.x - world.state.player.x);
      audio.chop();
    }
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { move: { x: 0, y: 0 }, swing: null, actions: 0 });
      return;
    }
    // Space during play swings the axe toward where the player faces.
    if (actions & ACTION_CONFIRM && screen === SCREEN_PLAY) {
      swing = world.state.player.facing;
      audio.chop();
    }
    const events = world.step(STEP, { move, swing, actions });
    if (events & EVENT_HURT) audio.hurt();
    if (events & EVENT_WIN) endGame(true);
    else if (events & EVENT_OVER) endGame(false);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      let first = true;
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step(first ? frameActions : 0);
        first = false;
        accumulator -= STEP;
      }
      frameActions = 0;
    } else {
      accumulator = 0;
      frameActions = 0;
    }
    renderer.draw(world.state, screen, Math.max(best, world.score()));
  }

  // Leaving the tab pauses a running game rather than letting wolves hunt unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Ember Isle. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
