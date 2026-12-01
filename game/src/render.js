// Ember Isle — canvas rendering: terrain, entities, lighting, HUD, screens.
import {
  VIEW_W,
  VIEW_H,
  WORLD_W,
  WORLD_H,
  DAY_SECONDS,
  CYCLE_SECONDS,
  DAYS_TO_WIN,
  PLAYER_RADIUS,
  PLAYER_MAX_HP,
  PLAYER_MAX_FOOD,
  FIRE_LIGHT_RADIUS,
  INVENTORY_SLOTS,
  SLOT_LABEL,
  SLOT_COLOR,
} from './config.js';
import { isNight, cycleProgress } from './world.js';

const ISLAND = { cx: WORLD_W / 2, cy: WORLD_H / 2, rx: 1080, ry: 780 };

function nightAlpha(world) {
  const t = world.time % CYCLE_SECONDS;
  if (t < DAY_SECONDS - 5) return 0;
  if (t < DAY_SECONDS) return 0.55 * ((t - (DAY_SECONDS - 5)) / 5);
  if (t < CYCLE_SECONDS - 5) return 0.55;
  return 0.55 * ((CYCLE_SECONDS - t) / 5);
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

function bar(ctx, x, y, w, h, frac, fill, label) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  roundRect(ctx, x - 2, y - 2, w + 4, h + 4, 5);
  ctx.fill();
  ctx.fillStyle = '#222';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, Math.max(0, Math.min(1, frac)) * w, h);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + 6, y + h / 2 + 0.5);
}

function drawTerrain(ctx, world, cam) {
  ctx.fillStyle = '#1d5f7a';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Gentle water waves: a few fixed arcs near the shore.
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 5; i += 1) {
    ctx.beginPath();
    ctx.ellipse(
      ISLAND.cx - cam.x,
      ISLAND.cy - cam.y,
      ISLAND.rx + 26 + i * 16,
      ISLAND.ry + 22 + i * 13,
      0,
      0.4 + i * 0.5,
      1.1 + i * 0.5,
    );
    ctx.stroke();
  }
  const ix = ISLAND.cx - cam.x;
  const iy = ISLAND.cy - cam.y;
  ctx.fillStyle = '#d9c08a';
  ctx.beginPath();
  ctx.ellipse(ix, iy, ISLAND.rx, ISLAND.ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#6fae5a';
  ctx.beginPath();
  ctx.ellipse(ix, iy, ISLAND.rx - 70, ISLAND.ry - 60, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#7cbb68';
  ctx.beginPath();
  ctx.ellipse(ix, iy, ISLAND.rx - 260, ISLAND.ry - 220, 0, 0, Math.PI * 2);
  ctx.fill();
  for (const d of world.decor) {
    ctx.fillStyle = d.kind === 'pebble' ? 'rgba(0,0,0,0.18)' : '#e8e06a';
    ctx.beginPath();
    ctx.arc(d.x - cam.x, d.y - cam.y, d.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawNode(ctx, node, cam, time) {
  const x = node.x - cam.x;
  const y = node.y - cam.y;
  const wear = node.hits / node.maxHits;
  if (node.kind === 'tree') {
    ctx.fillStyle = '#7a5230';
    ctx.fillRect(x - 5, y - 6, 10, 18);
    ctx.fillStyle = wear > 0.66 ? '#2f7d32' : wear > 0.33 ? '#4a9a3f' : '#7fb069';
    ctx.beginPath();
    ctx.arc(x, y - 18, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x - 14, y - 8, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x + 14, y - 8, 14, 0, Math.PI * 2);
    ctx.fill();
  } else if (node.kind === 'rock') {
    ctx.fillStyle = '#8d9299';
    ctx.beginPath();
    ctx.arc(x, y, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#a9adb3';
    ctx.beginPath();
    ctx.arc(x - 6, y - 6, 12, 0, Math.PI * 2);
    ctx.fill();
  } else if (node.kind === 'bush') {
    ctx.fillStyle = '#2e6b2f';
    ctx.beginPath();
    ctx.arc(x, y, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d84a6a';
    for (let i = 0; i < 3; i += 1) {
      const a = (i / 3) * Math.PI * 2 + 0.6;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * 10, y + Math.sin(a) * 8, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.strokeStyle = '#4d8a3d';
    ctx.lineWidth = 3;
    for (let i = -1; i <= 1; i += 1) {
      ctx.beginPath();
      ctx.moveTo(x + i * 8, y + 8);
      ctx.quadraticCurveTo(x + i * 8 + 3, y - 6, x + i * 8 + 6, y - 12);
      ctx.stroke();
    }
  }
  if (node.hits < node.maxHits) {
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(x - 16, y - 42, 32, 5);
    ctx.fillStyle = '#ffd54a';
    ctx.fillRect(x - 16, y - 42, 32 * wear, 5);
  }
}

function drawFire(ctx, fire, cam, time) {
  const x = fire.x - cam.x;
  const y = fire.y - cam.y;
  const flick = 0.85 + 0.15 * Math.sin(time * 9 + fire.x);
  ctx.fillStyle = 'rgba(255,170,60,0.20)';
  ctx.beginPath();
  ctx.arc(x, y, FIRE_LIGHT_RADIUS * 0.55 * flick, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#8d9299';
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * 20, y + Math.sin(a) * 14, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = '#6d4c2f';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(x - 12, y + 8);
  ctx.lineTo(x + 12, y - 4);
  ctx.moveTo(x + 12, y + 8);
  ctx.lineTo(x - 12, y - 4);
  ctx.stroke();
  if (fire.fuel > 0) {
    ctx.fillStyle = '#ff8c1a';
    ctx.beginPath();
    ctx.moveTo(x, y - 26 * flick);
    ctx.quadraticCurveTo(x + 12, y - 6, x, y + 6);
    ctx.quadraticCurveTo(x - 12, y - 6, x, y - 26 * flick);
    ctx.fill();
    ctx.fillStyle = '#ffd54a';
    ctx.beginPath();
    ctx.moveTo(x, y - 16 * flick);
    ctx.quadraticCurveTo(x + 7, y - 2, x, y + 5);
    ctx.quadraticCurveTo(x - 7, y - 2, x, y - 16 * flick);
    ctx.fill();
  }
}

function drawWolf(ctx, wolf, cam, time) {
  const x = wolf.x - cam.x;
  const y = wolf.y - cam.y;
  const bob = Math.sin(time * 10 + wolf.x) * 2;
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(x, y + 12, 20, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = wolf.state === 'flee' ? '#5a5f6b' : '#3a3f4a';
  ctx.beginPath();
  ctx.ellipse(x, y + bob, 24, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x + 20, y - 6 + bob, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x + 14, y - 14 + bob);
  ctx.lineTo(x + 18, y - 22 + bob);
  ctx.lineTo(x + 22, y - 13 + bob);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ff5252';
  ctx.beginPath();
  ctx.arc(x + 23, y - 8 + bob, 2.5, 0, Math.PI * 2);
  ctx.fill();
}

function drawPlayer(ctx, world, cam) {
  const p = world.player;
  const x = p.x - cam.x;
  const y = p.y - cam.y;
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(x, y + 13, 16, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2e7d32';
  ctx.beginPath();
  ctx.arc(x, y, PLAYER_RADIUS, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f2c89b';
  ctx.beginPath();
  ctx.arc(x + p.facing.x * 5, y + p.facing.y * 5 - 2, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#222';
  ctx.beginPath();
  ctx.arc(x + p.facing.x * 9, y + p.facing.y * 9 - 4, 2, 0, Math.PI * 2);
  ctx.fill();
  if (p.swing > 0) {
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(x, y, 30, -0.6 + p.facing.x, 1.2 + p.facing.x);
    ctx.stroke();
  }
}

function drawHud(ctx, world) {
  const p = world.player;
  bar(ctx, 16, 16, 230, 20, p.hp / PLAYER_MAX_HP, '#e5484d', `HP ${Math.ceil(p.hp)}`);
  bar(ctx, 16, 44, 230, 20, p.food / PLAYER_MAX_FOOD, '#f5a623', `Makanan ${Math.ceil(p.food)}`);

  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  roundRect(ctx, VIEW_W / 2 - 130, 14, 260, 52, 8);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const dayLabel = isNight(world) ? 'Malam' : 'Siang';
  ctx.fillText(`${dayLabel} • Hari ${Math.min(world.day, DAYS_TO_WIN)} / ${DAYS_TO_WIN}`, VIEW_W / 2, 30);
  ctx.fillStyle = '#333';
  ctx.fillRect(VIEW_W / 2 - 110, 50, 220, 8);
  ctx.fillStyle = isNight(world) ? '#7c6ff0' : '#ffcf4d';
  ctx.fillRect(VIEW_W / 2 - 110, 50, 220 * cycleProgress(world), 8);

  const slotW = 58;
  const totalW = INVENTORY_SLOTS.length * slotW + (INVENTORY_SLOTS.length - 1) * 6;
  let sx = VIEW_W - 16 - totalW;
  INVENTORY_SLOTS.forEach((slot) => {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    roundRect(ctx, sx - 2, 14, slotW + 4, 62, 8);
    ctx.fill();
    ctx.fillStyle = SLOT_COLOR[slot];
    ctx.fillRect(sx + 8, 22, slotW - 16, 22);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(world.inventory[slot] ?? 0), sx + slotW / 2, 56);
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillStyle = '#ddd';
    ctx.fillText(SLOT_LABEL[slot], sx + slotW / 2, 70);
    sx += slotW + 6;
  });

  ctx.textAlign = 'left';
  ctx.font = '15px system-ui, sans-serif';
  world.messages.forEach((m, i) => {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    const w = ctx.measureText(m.text).width + 16;
    roundRect(ctx, 16, VIEW_H - 92 - i * 26, w, 22, 6);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.fillText(m.text, 24, VIEW_H - 81 - i * 26);
  });

  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  roundRect(ctx, VIEW_W / 2 - 330, VIEW_H - 32, 660, 22, 6);
  ctx.fill();
  ctx.fillStyle = '#eee';
  ctx.font = '13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('WASD gerak  •  Klik / Spasi: kumpul  •  E makan  •  C masak  •  F bahan bakar  •  B bangun', VIEW_W / 2, VIEW_H - 21);
}

function overlay(ctx, title, lines, accent) {
  ctx.fillStyle = 'rgba(6,12,24,0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = accent;
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText(title, VIEW_W / 2, 250);
  ctx.fillStyle = '#fff';
  ctx.font = '19px system-ui, sans-serif';
  lines.forEach((line, i) => {
    ctx.fillText(line, VIEW_W / 2, 320 + i * 32);
  });
}

export function draw(ctx, world, cam) {
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  if (world.phase === 'title') {
    drawTerrain(ctx, world, cam);
    overlay(
      ctx,
      'EMBER ISLE',
      [
        'Terdampar di pulau. Bertahanlah 3 hari penuh.',
        'Tebang pohon, tambang batu, petik berry — dan jangan biarkan api padam.',
        'Serigala keluar di malam hari. Cahaya api mengusir mereka.',
        '',
        'Tekan SPASI untuk mulai',
      ],
      '#ffb347',
    );
    return;
  }
  drawTerrain(ctx, world, cam);
  for (const wall of world.walls) {
    ctx.fillStyle = '#8a6b45';
    roundRect(ctx, wall.x - cam.x - 20, wall.y - cam.y - 8, 40, 16, 6);
    ctx.fill();
    ctx.strokeStyle = '#6d4c2f';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(wall.x - cam.x - 20, wall.y - cam.y);
    ctx.lineTo(wall.x - cam.x + 20, wall.y - cam.y);
    ctx.stroke();
  }
  for (const node of world.nodes) drawNode(ctx, node, cam, world.time);
  for (const pk of world.pickups) {
    const x = pk.x - cam.x;
    const y = pk.y - cam.y;
    ctx.fillStyle = '#c25e4a';
    ctx.beginPath();
    ctx.arc(x, y, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f0d0c0';
    ctx.beginPath();
    ctx.arc(x + 3, y - 2, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const fire of world.fires) drawFire(ctx, fire, cam, world.time);
  for (const wolf of world.wolves) drawWolf(ctx, wolf, cam, world.time);
  drawPlayer(ctx, world, cam);

  const alpha = nightAlpha(world);
  if (alpha > 0) {
    ctx.fillStyle = `rgba(8,12,40,${alpha.toFixed(3)})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const fire of world.fires) {
      if (fire.fuel <= 0) continue;
      const x = fire.x - cam.x;
      const y = fire.y - cam.y;
      const g = ctx.createRadialGradient(x, y, 10, x, y, FIRE_LIGHT_RADIUS);
      g.addColorStop(0, 'rgba(255,170,60,0.34)');
      g.addColorStop(1, 'rgba(255,170,60,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, FIRE_LIGHT_RADIUS, 0, Math.PI * 2);
      ctx.fill();
    }
    const px = world.player.x - cam.x;
    const py = world.player.y - cam.y;
    const pg = ctx.createRadialGradient(px, py, 8, px, py, 130);
    pg.addColorStop(0, 'rgba(255,220,150,0.20)');
    pg.addColorStop(1, 'rgba(255,220,150,0)');
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.arc(px, py, 130, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawHud(ctx, world);

  if (world.phase === 'won') {
    overlay(
      ctx,
      'YOU SURVIVED!',
      [
        `Kamu bertahan ${DAYS_TO_WIN} hari di Ember Isle.`,
        `Terkumpul: ${world.stats.gathered} bahan  •  Dimasak: ${world.stats.cooked}  •  Serigala terusir: ${world.stats.wolvesRepelled}`,
        '',
        'Tekan SPASI untuk main lagi',
      ],
      '#7ee787',
    );
  } else if (world.phase === 'lost') {
    overlay(
      ctx,
      'TIDAK BERTAHAN',
      [
        `Kamu gugur di hari ${world.day}.`,
        `Terkumpul: ${world.stats.gathered} bahan  •  Dimasak: ${world.stats.cooked}`,
        '',
        'Tekan SPASI untuk coba lagi',
      ],
      '#ff7b72',
    );
  }
}
