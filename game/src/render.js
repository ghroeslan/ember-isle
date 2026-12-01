// Painting: the island, its creatures and fires, the day/night dark with its pools of
// light, and the HUD — health, hunger, inventory, day clock and build buttons — plus
// the title, pause, game-over and win screens. Everything is drawn on one canvas, so
// a screenshot is exactly what a player sees.

import { FIELD, FONT, PALETTE, PHASE, PLAYER, WOLF } from './config.js';
import { isNight, nearestFire, phaseOf } from './world.js';

/** Wolf health, for the pips above a hurt wolf. */
const WOLF_HEALTH = WOLF.health;

export const SCREEN_TITLE = 0;
export const SCREEN_PLAY = 1;
export const SCREEN_PAUSED = 2;
export const SCREEN_OVER = 3;
export const SCREEN_WIN = 4;

/** Darkness over the world per phase: 0 in full day, deepest at night. */
function darknessAlpha(state) {
  const t = state.timeOfDay;
  if (t < PHASE.dayEnd) return 0;
  if (t < PHASE.duskEnd) return ((t - PHASE.dayEnd) / (PHASE.duskEnd - PHASE.dayEnd)) * 0.3;
  if (t < PHASE.nightEnd) return 0.3 + ((t - PHASE.duskEnd) / (PHASE.nightEnd - PHASE.duskEnd)) * 0.32;
  return 0.62 - ((t - PHASE.nightEnd) / (1 - PHASE.nightEnd)) * 0.62;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const dark = document.createElement('canvas');
  dark.width = FIELD.width;
  dark.height = FIELD.height;
  const darkCtx = dark.getContext('2d');

  function fit() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth || FIELD.width;
    const h = canvas.clientHeight || FIELD.height;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(canvas.width / FIELD.width, 0, 0, canvas.height / FIELD.height, 0, 0);
  }
  fit();
  window.addEventListener('resize', fit);

  /** CSS-pixel pointer position to logical field coordinates. */
  function toLogical(cssX, cssY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (cssX / rect.width) * FIELD.width,
      y: (cssY / rect.height) * FIELD.height,
    };
  }

  function bar(x, y, w, h, frac, fill, label) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    roundRect(ctx, x, y, w, h, h / 2);
    ctx.fill();
    ctx.fillStyle = fill;
    if (frac > 0) {
      roundRect(ctx, x + 2, y + 2, Math.max(6, (w - 4) * frac), h - 4, (h - 4) / 2);
      ctx.fill();
    }
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 13px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + 8, y + h / 2 + 0.5);
  }

  function drawIcon(kind, x, y, size) {
    ctx.save();
    ctx.translate(x, y);
    if (kind === 'wood') {
      ctx.fillStyle = '#8d6e63';
      roundRect(ctx, -size / 2, -size / 4, size, size / 2, 3);
      ctx.fill();
      ctx.fillStyle = '#d7ccc8';
      ctx.beginPath();
      ctx.arc(size / 2 - 1, 0, size / 4, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'stone') {
      ctx.fillStyle = PALETTE.rock;
      ctx.beginPath();
      ctx.arc(0, 1, size / 2 - 1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.rockDark;
      ctx.beginPath();
      ctx.arc(-size / 5, -size / 5, size / 5, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'berry') {
      ctx.fillStyle = PALETTE.berry;
      for (const [dx, dy] of [[-4, -2], [4, -3], [0, 4]]) {
        ctx.beginPath();
        ctx.arc(dx, dy, size / 5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (kind === 'meat') {
      ctx.fillStyle = '#a1887f';
      ctx.beginPath();
      ctx.ellipse(0, 0, size / 2 - 1, size / 3, 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#efebe9';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(size / 3, size / 4);
      ctx.lineTo(size / 2, size / 2);
      ctx.stroke();
    } else if (kind === 'cooked') {
      ctx.fillStyle = '#6d4c41';
      ctx.beginPath();
      ctx.ellipse(0, 0, size / 2 - 1, size / 3, 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffca28';
      ctx.beginPath();
      ctx.arc(-size / 5, -size / 4, size / 6, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'fiber') {
      ctx.strokeStyle = '#9ccc65';
      ctx.lineWidth = 2;
      for (const dx of [-4, 0, 4]) {
        ctx.beginPath();
        ctx.moveTo(dx, size / 2);
        ctx.quadraticCurveTo(dx + 3, 0, dx, -size / 2);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  /** HUD build/action buttons in logical coordinates, for click hit-testing. */
  function buttons(state) {
    const inv = state.inventory;
    const y = FIELD.height - 30;
    const defs = [
      { id: 'fire', label: '1 Campfire', hint: '3 wood 2 stone', enabled: inv.wood >= 3 && inv.stone >= 2, w: 150 },
      { id: 'wall', label: '2 Wall', hint: '4 wood 2 fibre', enabled: inv.wood >= 4 && inv.fiber >= 2, w: 130 },
      { id: 'eat', label: 'E Eat', hint: 'berry / meat', enabled: inv.berry > 0 || inv.meat > 0 || inv.cooked > 0, w: 104 },
      { id: 'cook', label: 'C Cook', hint: 'by a fire', enabled: inv.meat > 0 && nearestFire(state, state.player.x, state.player.y, 95) !== null, w: 104 },
      { id: 'fuel', label: 'F Feed fire', hint: '1 wood', enabled: inv.wood > 0 && nearestFire(state, state.player.x, state.player.y, 85) !== null, w: 130 },
    ];
    let x = 16;
    return defs.map((d) => {
      const b = { ...d, x, y, h: 22 };
      x += d.w + 10;
      return b;
    });
  }

  function drawGround(state) {
    ctx.fillStyle = PALETTE.grassA;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.fillStyle = PALETTE.grassB;
    const tile = 64;
    for (let ty = 0; ty < FIELD.height / tile; ty += 1) {
      for (let tx = 0; tx < FIELD.width / tile; tx += 1) {
        if ((tx + ty) % 2 === 0) ctx.fillRect(tx * tile, ty * tile, tile, tile);
      }
    }
    // Sandy shore along the top and bottom edges.
    ctx.fillStyle = PALETTE.sand;
    ctx.fillRect(0, 0, FIELD.width, 18);
    ctx.fillRect(0, FIELD.height - 18, FIELD.width, 18);
    // The pond.
    ctx.fillStyle = PALETTE.waterDeep;
    ctx.beginPath();
    ctx.ellipse(state.pond.x, state.pond.y, state.pond.rx, state.pond.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.water;
    ctx.beginPath();
    ctx.ellipse(state.pond.x, state.pond.y, state.pond.rx - 10, state.pond.ry - 7, 0, 0, Math.PI * 2);
    ctx.fill();
    for (const f of state.flowers) {
      ctx.fillStyle = f.hue;
      ctx.beginPath();
      ctx.arc(f.x, f.y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#4c8a3f';
    ctx.lineWidth = 2;
    for (const t of state.tufts) {
      ctx.beginPath();
      ctx.moveTo(t.x - 4, t.y + 4);
      ctx.lineTo(t.x - 2, t.y - 5);
      ctx.moveTo(t.x, t.y + 4);
      ctx.lineTo(t.x, t.y - 6);
      ctx.moveTo(t.x + 4, t.y + 4);
      ctx.lineTo(t.x + 2, t.y - 5);
      ctx.stroke();
    }
  }

  function drawTree(t) {
    if (t.hp <= 0) {
      // A stump is all that is left.
      ctx.fillStyle = PALETTE.treeTrunk;
      ctx.beginPath();
      ctx.arc(t.x, t.y, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#a1887f';
      ctx.beginPath();
      ctx.arc(t.x, t.y, 4, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    ctx.fillStyle = PALETTE.treeTrunk;
    ctx.fillRect(t.x - 4, t.y - 2, 8, 16);
    ctx.fillStyle = PALETTE.treeLeaf;
    ctx.beginPath();
    ctx.arc(t.x, t.y - 14, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.treeLeafLight;
    ctx.beginPath();
    ctx.arc(t.x - 5, t.y - 19, 9, 0, Math.PI * 2);
    ctx.fill();
    if (t.hp < t.maxHp) {
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(t.x - 12, t.y - 34, 24, 4);
      ctx.fillStyle = PALETTE.gold;
      ctx.fillRect(t.x - 12, t.y - 34, 24 * (t.hp / t.maxHp), 4);
    }
  }

  function drawRock(r) {
    ctx.fillStyle = PALETTE.rockDark;
    ctx.beginPath();
    ctx.ellipse(r.x, r.y + 3, 16, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.rock;
    ctx.beginPath();
    ctx.ellipse(r.x, r.y, 15, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    if (r.hp < r.maxHp) {
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(r.x - 12, r.y - 18, 24, 4);
      ctx.fillStyle = PALETTE.gold;
      ctx.fillRect(r.x - 12, r.y - 18, 24 * (r.hp / r.maxHp), 4);
    }
  }

  function drawBush(b) {
    ctx.fillStyle = PALETTE.bush;
    ctx.beginPath();
    ctx.arc(b.x, b.y, 13, 0, Math.PI * 2);
    ctx.fill();
    if (b.berries > 0) {
      ctx.fillStyle = PALETTE.berry;
      for (const [dx, dy] of [[-6, -2], [5, -4], [0, 5], [6, 3], [-3, 6]]) {
        ctx.beginPath();
        ctx.arc(b.x + dx, b.y + dy, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawFire(f, elapsed) {
    const flick = Math.sin(elapsed * 9 + f.x) * 2 + Math.sin(elapsed * 13 + f.y) * 1.5;
    // Ring of stones.
    ctx.fillStyle = '#9e9e9e';
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(f.x + Math.cos(a) * 15, f.y + Math.sin(a) * 10, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    // Crossed logs.
    ctx.strokeStyle = '#6d4c41';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(f.x - 9, f.y + 6);
    ctx.lineTo(f.x + 9, f.y - 4);
    ctx.moveTo(f.x + 9, f.y + 6);
    ctx.lineTo(f.x - 9, f.y - 4);
    ctx.stroke();
    const h = 26 + flick;
    ctx.fillStyle = PALETTE.fireOuter;
    ctx.beginPath();
    ctx.moveTo(f.x - 11, f.y + 2);
    ctx.quadraticCurveTo(f.x - 6, f.y - h, f.x, f.y - h - 6);
    ctx.quadraticCurveTo(f.x + 6, f.y - h, f.x + 11, f.y + 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.fireMid;
    ctx.beginPath();
    ctx.moveTo(f.x - 7, f.y + 2);
    ctx.quadraticCurveTo(f.x - 3, f.y - h * 0.62, f.x, f.y - h * 0.62 - 4);
    ctx.quadraticCurveTo(f.x + 3, f.y - h * 0.62, f.x + 7, f.y + 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.fireCore;
    ctx.beginPath();
    ctx.arc(f.x, f.y - 3, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawWall(w) {
    ctx.fillStyle = PALETTE.wallDark;
    roundRect(ctx, w.x - w.w / 2 - 2, w.y - w.h / 2 - 2, w.w + 4, w.h + 4, 4);
    ctx.fill();
    ctx.fillStyle = PALETTE.wall;
    roundRect(ctx, w.x - w.w / 2, w.y - w.h / 2, w.w, w.h, 3);
    ctx.fill();
    ctx.strokeStyle = PALETTE.wallDark;
    ctx.lineWidth = 1.5;
    for (const dx of [-w.w / 6, w.w / 6]) {
      ctx.beginPath();
      ctx.moveTo(w.x + dx, w.y - w.h / 2);
      ctx.lineTo(w.x + dx, w.y + w.h / 2);
      ctx.stroke();
    }
  }

  function drawWolf(w, elapsed) {
    const bob = Math.sin(elapsed * 8 + w.x) * 1.5;
    ctx.fillStyle = PALETTE.wolfDark;
    ctx.beginPath();
    ctx.ellipse(w.x - 12, w.y + 2 + bob * 0.3, 9, 5, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.wolf;
    ctx.beginPath();
    ctx.ellipse(w.x, w.y + bob * 0.3, 15, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(w.x + 12, w.y - 4 + bob * 0.3, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.wolfDark;
    for (const dx of [-3, 4]) {
      ctx.beginPath();
      ctx.moveTo(w.x + 12 + dx - 3, w.y - 9 + bob * 0.3);
      ctx.lineTo(w.x + 12 + dx, w.y - 16 + bob * 0.3);
      ctx.lineTo(w.x + 12 + dx + 3, w.y - 9 + bob * 0.3);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = PALETTE.wolfEye;
    ctx.beginPath();
    ctx.arc(w.x + 15, w.y - 6 + bob * 0.3, 1.8, 0, Math.PI * 2);
    ctx.fill();
    // Health pips above a hurt wolf.
    if (w.hp < WOLF_HEALTH) {
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(w.x - 13, w.y - 26, 26, 4);
      ctx.fillStyle = PALETTE.health;
      ctx.fillRect(w.x - 13, w.y - 26, 26 * (w.hp / WOLF_HEALTH), 4);
    }
  }

  function drawPlayer(state) {
    const p = state.player;
    const blink = p.hurtT < 0.25 && Math.floor(p.hurtT * 12) % 2 === 0;
    if (blink) ctx.globalAlpha = 0.45;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 12, 13, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Axe while swinging.
    if (p.swingT > 0) {
      const prog = 1 - p.swingT / PLAYER.swingSeconds;
      const a = p.swingAngle - 1.1 + prog * 2.2;
      ctx.strokeStyle = '#8d6e63';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + Math.cos(a) * 30, p.y + Math.sin(a) * 30);
      ctx.stroke();
      ctx.fillStyle = '#b0bec5';
      ctx.beginPath();
      ctx.arc(p.x + Math.cos(a) * 32, p.y + Math.sin(a) * 32, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    // Body and head.
    ctx.fillStyle = PALETTE.player;
    ctx.beginPath();
    ctx.arc(p.x, p.y + 2, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffccbc';
    ctx.beginPath();
    ctx.arc(p.x, p.y - 6, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4e342e';
    ctx.beginPath();
    ctx.arc(p.x, p.y - 10, 8.5, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#222';
    ctx.beginPath();
    ctx.arc(p.x + Math.cos(p.facing) * 3 - 2.5, p.y - 6, 1.4, 0, Math.PI * 2);
    ctx.arc(p.x + Math.cos(p.facing) * 3 + 2.5, p.y - 6, 1.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  function drawDarkness(state) {
    const alpha = darknessAlpha(state);
    if (alpha <= 0) return;
    darkCtx.setTransform(1, 0, 0, 1, 0, 0);
    darkCtx.globalCompositeOperation = 'source-over';
    darkCtx.clearRect(0, 0, FIELD.width, FIELD.height);
    darkCtx.fillStyle = `rgba(6, 10, 24, ${alpha})`;
    darkCtx.fillRect(0, 0, FIELD.width, FIELD.height);
    darkCtx.globalCompositeOperation = 'destination-out';
    const hole = (x, y, r) => {
      const g = darkCtx.createRadialGradient(x, y, r * 0.25, x, y, r);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(0.75, 'rgba(0,0,0,0.85)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      darkCtx.fillStyle = g;
      darkCtx.beginPath();
      darkCtx.arc(x, y, r, 0, Math.PI * 2);
      darkCtx.fill();
    };
    hole(state.player.x, state.player.y, 170);
    for (const f of state.fires) hole(f.x, f.y, 230);
    ctx.drawImage(dark, 0, 0);
  }

  function drawHud(state, best) {
    // Top bar.
    ctx.fillStyle = PALETTE.hud;
    ctx.fillRect(0, 0, FIELD.width, 56);
    ctx.strokeStyle = PALETTE.hudBorder;
    ctx.beginPath();
    ctx.moveTo(0, 56.5);
    ctx.lineTo(FIELD.width, 56.5);
    ctx.stroke();
    ctx.textBaseline = 'middle';
    // Day and clock.
    const phase = phaseOf(state);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 20px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(`DAY ${state.day}`, 16, 29);
    ctx.font = `13px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(phase === 'night' ? 'Night — wolves hunt' : phase === 'dusk' ? 'Dusk — build a fire' : phase === 'dawn' ? 'Dawn' : 'Daytime', 16, 46);
    // Day-progress arc.
    const cx = 150;
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, 30, 13, Math.PI, 0);
    ctx.stroke();
    const a = Math.PI + state.timeOfDay * Math.PI;
    ctx.fillStyle = phase === 'night' ? '#eceff1' : PALETTE.gold;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * 13, 30 - Math.sin(a) * 13, 5, 0, Math.PI * 2);
    ctx.fill();
    // Health and hunger.
    bar(200, 12, 170, 16, state.player.health / PLAYER.maxHealth, PALETTE.health, 'HP');
    bar(200, 32, 170, 16, state.player.hunger / PLAYER.maxHunger, PALETTE.hunger, 'Food');
    // Inventory.
    const inv = state.inventory;
    const slots = [
      ['wood', inv.wood],
      ['stone', inv.stone],
      ['berry', inv.berry],
      ['meat', inv.meat],
      ['cooked', inv.cooked],
      ['fiber', inv.fiber],
    ];
    let x = 400;
    ctx.font = `bold 15px ${FONT}`;
    for (const [kind, count] of slots) {
      ctx.fillStyle = 'rgba(255,255,255,0.07)';
      roundRect(ctx, x, 10, 56, 36, 6);
      ctx.fill();
      drawIcon(kind, x + 15, 28, 20);
      ctx.fillStyle = count > 0 ? PALETTE.text : PALETTE.muted;
      ctx.textAlign = 'left';
      ctx.fillText(String(count), x + 30, 29);
      x += 62;
    }
    // Score.
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 18px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(`Score ${best}`, FIELD.width - 16, 24);
    ctx.font = `12px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(`Best ${best}`, FIELD.width - 16, 42);

    // Bottom bar: build and action buttons.
    ctx.fillStyle = PALETTE.hud;
    ctx.fillRect(0, FIELD.height - 40, FIELD.width, 40);
    ctx.strokeStyle = PALETTE.hudBorder;
    ctx.beginPath();
    ctx.moveTo(0, FIELD.height - 40.5);
    ctx.lineTo(FIELD.width, FIELD.height - 40.5);
    ctx.stroke();
    for (const b of buttons(state)) {
      ctx.fillStyle = b.enabled ? 'rgba(255,202,40,0.9)' : 'rgba(255,255,255,0.12)';
      roundRect(ctx, b.x, b.y, b.w, b.h, 5);
      ctx.fill();
      ctx.fillStyle = b.enabled ? '#1a1a1a' : PALETTE.muted;
      ctx.font = `bold 12px ${FONT}`;
      ctx.textAlign = 'left';
      ctx.fillText(b.label, b.x + 8, b.y + 11.5);
      ctx.fillStyle = b.enabled ? 'rgba(0,0,0,0.55)' : PALETTE.muted;
      ctx.font = `10px ${FONT}`;
      ctx.textAlign = 'right';
      ctx.fillText(b.hint, b.x + b.w - 8, b.y + 11.5);
    }
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `12px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText('WASD move · Click chop / attack · P pause', FIELD.width - 16, FIELD.height - 19);

    // Messages.
    ctx.textAlign = 'left';
    ctx.font = `14px ${FONT}`;
    let my = FIELD.height - 52;
    const visible = state.messages.slice(-3);
    for (let i = visible.length - 1; i >= 0; i -= 1) {
      const m = visible[i];
      ctx.globalAlpha = Math.max(0, 1 - m.age / 5);
      ctx.fillStyle = PALETTE.text;
      ctx.fillText(m.text, 16, my);
      my -= 19;
    }
    ctx.globalAlpha = 1;
  }

  function overlay(title, lines, accent) {
    ctx.fillStyle = 'rgba(6, 10, 24, 0.72)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = accent;
    ctx.font = `bold 58px ${FONT}`;
    ctx.fillText(title, FIELD.width / 2, 250);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `20px ${FONT}`;
    let y = 310;
    for (const line of lines) {
      ctx.fillText(line, FIELD.width / 2, y);
      y += 34;
    }
  }

  function draw(state, screen, best) {
    fit();
    drawGround(state);
    for (const t of state.trees) drawTree(t);
    for (const r of state.rocks) drawRock(r);
    for (const b of state.bushes) drawBush(b);
    for (const w of state.walls) drawWall(w);
    for (const f of state.fires) drawFire(f, state.elapsed);
    for (const w of state.wolves) drawWolf(w, state.elapsed);
    drawPlayer(state);
    drawDarkness(state);
    drawHud(state, best);
    if (screen === SCREEN_TITLE) {
      overlay('EMBER ISLE', [
        'You are shipwrecked. Survive 3 days.',
        'Chop wood, mine stone, pick berries. Build a campfire before night.',
        'Wolves hunt after dark — keep the fire lit.',
        '',
        'WASD / arrows to move · Click to chop, mine and fight',
        '1 campfire · 2 wall · E eat · C cook · F feed the fire · P pause',
        '',
        'Click or press Space to start',
      ], PALETTE.gold);
    } else if (screen === SCREEN_PAUSED) {
      overlay('PAUSED', ['Press P or Space to keep playing.'], PALETTE.text);
    } else if (screen === SCREEN_OVER) {
      overlay('THE ISLE CLAIMS YOU', [
        `You survived ${state.day - 1} day${state.day - 1 === 1 ? '' : 's'}  ·  Score ${best}`,
        'Press Space to try again.',
      ], PALETTE.health);
    } else if (screen === SCREEN_WIN) {
      overlay('YOU SURVIVED!', [
        `Three days on Ember Isle  ·  Score ${best}`,
        `Wolves driven off: ${state.wolvesKilled}  ·  Resources gathered: ${state.gathered}`,
        'Press Space to play again.',
      ], PALETTE.gold);
    }
  }

  return { draw, buttons, toLogical };
}
