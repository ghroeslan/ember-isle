// Keyboard and mouse: movement keys, action keys, and clicks. The game reads the
// held keys every step and takes queued one-shot actions (clicks and key presses)
// once each.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_EAT = 4;
export const ACTION_COOK = 8;
export const ACTION_BUILD_FIRE = 16;
export const ACTION_BUILD_WALL = 32;
export const ACTION_REFUEL = 64;

/** Which key fires which one-shot action. */
const KEY_ACTIONS = {
  Space: ACTION_CONFIRM,
  Enter: ACTION_CONFIRM,
  KeyP: ACTION_PAUSE,
  Escape: ACTION_PAUSE,
  KeyE: ACTION_EAT,
  KeyC: ACTION_COOK,
  Digit1: ACTION_BUILD_FIRE,
  Digit2: ACTION_BUILD_WALL,
  KeyF: ACTION_REFUEL,
};

const ARROWS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];

export function createInput(canvas) {
  const held = new Set();
  let queued = 0;
  /** Latest pointer position in canvas CSS pixels, plus the last click. */
  const pointer = { x: 0, y: 0, clicked: false, clickX: 0, clickY: 0 };

  function codeOf(event) {
    return event.code || '';
  }

  window.addEventListener('keydown', (event) => {
    const code = codeOf(event);
    const action = KEY_ACTIONS[code];
    if (action !== undefined) {
      queued |= action;
      event.preventDefault();
    }
    held.add(code);
    if (ARROWS.includes(code)) event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    held.delete(codeOf(event));
  });
  window.addEventListener('blur', () => {
    held.clear();
  });

  function trackPointer(event) {
    const rect = canvas.getBoundingClientRect();
    pointer.x = event.clientX - rect.left;
    pointer.y = event.clientY - rect.top;
  }
  canvas.addEventListener('pointermove', trackPointer);
  canvas.addEventListener('pointerdown', (event) => {
    trackPointer(event);
    pointer.clicked = true;
    pointer.clickX = pointer.x;
    pointer.clickY = pointer.y;
  });

  function down(...codes) {
    return codes.some((code) => held.has(code));
  }

  return {
    pointer,
    /** Movement direction from the held keys: { x, y }, each -1, 0 or 1. */
    move() {
      const x = (down('KeyD', 'ArrowRight') ? 1 : 0) - (down('KeyA', 'ArrowLeft') ? 1 : 0);
      const y = (down('KeyS', 'ArrowDown') ? 1 : 0) - (down('KeyW', 'ArrowUp') ? 1 : 0);
      if (x !== 0 && y !== 0) {
        const n = Math.SQRT1_2;
        return { x: x * n, y: y * n };
      }
      return { x, y };
    },
    /** One-shot actions queued since the last take, as a bitmask. */
    takeActions() {
      const taken = queued;
      queued = 0;
      return taken;
    },
    /** A queued pointer click, once: { x, y } in CSS pixels, or null. */
    takeClick() {
      if (!pointer.clicked) return null;
      pointer.clicked = false;
      return { x: pointer.clickX, y: pointer.clickY };
    },
  };
}
