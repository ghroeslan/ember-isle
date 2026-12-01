// Ember Isle — keyboard and mouse input.
// Produces one plain state object per frame that world.js consumes; this module
// owns the DOM listeners and nothing else, so the game logic stays testable.
import { VIEW_W, VIEW_H } from './config.js';

const MOVE_KEYS = {
  KeyW: { x: 0, y: -1 },
  ArrowUp: { x: 0, y: -1 },
  KeyS: { x: 0, y: 1 },
  ArrowDown: { x: 0, y: 1 },
  KeyA: { x: -1, y: 0 },
  ArrowLeft: { x: -1, y: 0 },
  KeyD: { x: 1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
};

const HANDLED = new Set([
  ...Object.keys(MOVE_KEYS),
  'Space',
  'KeyE',
  'KeyC',
  'KeyF',
  'KeyB',
]);

export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set();
  let click = null;
  let mouse = { x: VIEW_W / 2, y: VIEW_H / 2 };

  function toCanvas(e) {
    const r = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * VIEW_W,
      y: ((e.clientY - r.top) / r.height) * VIEW_H,
    };
  }

  function onKeyDown(e) {
    if (!HANDLED.has(e.code)) return;
    e.preventDefault();
    if (!keys.has(e.code)) pressed.add(e.code);
    keys.add(e.code);
  }

  function onKeyUp(e) {
    keys.delete(e.code);
  }

  function onMouseMove(e) {
    mouse = toCanvas(e);
  }

  function onMouseDown(e) {
    mouse = toCanvas(e);
    click = { ...mouse };
  }

  function onBlur() {
    keys.clear();
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);

  function axis() {
    let x = 0;
    let y = 0;
    for (const code of keys) {
      const d = MOVE_KEYS[code];
      if (d) {
        x += d.x;
        y += d.y;
      }
    }
    if (x !== 0 && y !== 0) {
      const inv = 1 / Math.hypot(x, y);
      x *= inv;
      y *= inv;
    }
    return { x, y };
  }

  return {
    // Snapshot the frame's input for world.update, then clear the edge flags.
    poll() {
      const state = {
        axis: axis(),
        interact: pressed.has('Space') || click !== null,
        eat: pressed.has('KeyE'),
        cook: pressed.has('KeyC'),
        fuel: pressed.has('KeyF'),
        build: pressed.has('KeyB'),
        start: pressed.has('Space'),
        click,
        mouse: { ...mouse },
      };
      pressed.clear();
      click = null;
      return state;
    },
    detach() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      canvas.removeEventListener('mousemove', onMouseMove);
      canvas.removeEventListener('mousedown', onMouseDown);
    },
  };
}
