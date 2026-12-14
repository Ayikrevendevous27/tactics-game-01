// Emberfall Tactics — all canvas drawing: board, terrain, unit silhouettes,
// turn-order bar, side panel with damage preview, log, title and end screens.

import { BOARD, BUTTONS, CLASSES, OBJECTIVE, PANEL, TERRAIN, VIEW } from './config.js';
import { activeUnit, aliveUnits, game, terrainAt, unitAt, unitById } from './state.js';
import { rangeTiles, reachableTiles, pathTo, tileKey } from './pathfind.js';
import { previewAttack } from './combat.js';

const FONT = '"Segoe UI", system-ui, sans-serif';

export function tileCenter(x, y) {
  return {
    cx: BOARD.x + x * BOARD.tile + BOARD.tile / 2,
    cy: BOARD.y + y * BOARD.tile + BOARD.tile / 2,
  };
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function hash(x, y, i) {
  let h = (x * 374761393 + y * 668265263 + i * 974634211) >>> 0;
  h = (h ^ (h >> 13)) >>> 0;
  return ((h * 1274126177) >>> 0) / 4294967296;
}

function text(ctx, str, x, y, size, color, align = 'left', weight = '400') {
  ctx.font = weight + ' ' + size + 'px ' + FONT;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

function wrap(ctx, str, x, y, maxWidth, size, color, lineHeight, weight = '400') {
  ctx.font = weight + ' ' + size + 'px ' + FONT;
  const words = str.split(' ');
  let line = '';
  let cy = y;
  for (const word of words) {
    const test = line ? line + ' ' + word : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      text(ctx, line, x, cy, size, color, 'left', weight);
      line = word;
      cy += lineHeight;
    } else line = test;
  }
  if (line) text(ctx, line, x, cy, size, color, 'left', weight);
  return cy + lineHeight;
}

// ------------------------------------------------------------------ terrain
const TILE_COLORS = {
  '.': ['#4a5d3a', '#425434'],
  'F': ['#2e4a2c', '#294228'],
  'H': ['#7a6a4a', '#6f6042'],
  'R': ['#5d5a52', '#545149'],
  'W': ['#24506e', '#1f4662'],
};

function drawTerrainTile(ctx, x, y) {
  const t = BOARD.tile;
  const px = BOARD.x + x * t, py = BOARD.y + y * t;
  const glyph = terrainAt(x, y);
  const [c1, c2] = TILE_COLORS[glyph];
  const grad = ctx.createLinearGradient(px, py, px, py + t);
  grad.addColorStop(0, c1);
  grad.addColorStop(1, c2);
  ctx.fillStyle = grad;
  ctx.fillRect(px, py, t, t);

  // deterministic speckle texture
  for (let i = 0; i < 7; i++) {
    const sx = px + 6 + hash(x, y, i) * (t - 12);
    const sy = py + 6 + hash(y, x, i + 9) * (t - 12);
    ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.10)';
    ctx.beginPath();
    ctx.arc(sx, sy, 1.6 + hash(x, i, y) * 2.4, 0, Math.PI * 2);
    ctx.fill();
  }

  const { cx, cy } = tileCenter(x, y);
  if (glyph === 'F') {
    // three ashwood pines
    const spots = [[-16, 8, 26], [12, 12, 30], [0, -12, 34]];
    for (const [ox, oy, s] of spots) {
      ctx.fillStyle = '#3a2a1a';
      ctx.fillRect(cx + ox - 2, cy + oy + s * 0.32, 4, 7);
      ctx.fillStyle = '#1d3a22';
      ctx.beginPath();
      ctx.moveTo(cx + ox, cy + oy - s * 0.62);
      ctx.lineTo(cx + ox - s * 0.34, cy + oy + s * 0.36);
      ctx.lineTo(cx + ox + s * 0.34, cy + oy + s * 0.36);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(126,217,87,0.35)';
      ctx.beginPath();
      ctx.moveTo(cx + ox, cy + oy - s * 0.62);
      ctx.lineTo(cx + ox - s * 0.16, cy + oy - s * 0.05);
      ctx.lineTo(cx + ox + s * 0.16, cy + oy - s * 0.05);
      ctx.closePath();
      ctx.fill();
    }
  } else if (glyph === 'H') {
    ctx.strokeStyle = 'rgba(255,230,170,0.55)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 2; i++) {
      const yy = cy + 12 - i * 14;
      ctx.beginPath();
      ctx.moveTo(cx - 20, yy);
      ctx.lineTo(cx, yy - 13);
      ctx.lineTo(cx + 20, yy);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 22, 24, 6, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (glyph === 'W') {
    ctx.strokeStyle = 'rgba(170,220,255,0.5)';
    ctx.lineWidth = 2.4;
    for (let i = 0; i < 3; i++) {
      const yy = py + 16 + i * 18;
      const phase = Math.sin(game.time * 1.6 + x * 1.3 + i * 2.1) * 4;
      ctx.beginPath();
      for (let sx = 0; sx <= t - 14; sx += 6) {
        const wx = px + 7 + sx;
        const wy = yy + Math.sin((sx + phase * 3) * 0.35) * 2.4;
        if (sx === 0) ctx.moveTo(wx, wy); else ctx.lineTo(wx, wy);
      }
      ctx.stroke();
    }
  } else if (glyph === 'R') {
    // broken columns and a fallen lintel
    ctx.fillStyle = '#8b867a';
    ctx.fillRect(cx - 20, cy - 18, 9, 34);
    ctx.fillRect(cx + 11, cy - 8, 9, 24);
    ctx.fillStyle = '#a39d8f';
    ctx.fillRect(cx - 23, cy - 23, 15, 6);
    ctx.fillRect(cx + 8, cy - 13, 15, 6);
    ctx.save();
    ctx.translate(cx, cy + 20);
    ctx.rotate(-0.16);
    ctx.fillStyle = '#7c776b';
    ctx.fillRect(-22, -4, 44, 8);
    ctx.restore();
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cx - 15, cy - 14); ctx.lineTo(cx - 13, cy + 4); ctx.lineTo(cx - 17, cy + 14);
    ctx.stroke();
  } else {
    // ember plain: a few grass tufts
    ctx.strokeStyle = 'rgba(190,220,140,0.4)';
    ctx.lineWidth = 1.8;
    for (let i = 0; i < 3; i++) {
      const gx = px + 12 + hash(x, y, i + 30) * (t - 24);
      const gy = py + t - 10 - hash(y, x, i + 40) * 14;
      ctx.beginPath();
      ctx.moveTo(gx, gy); ctx.lineTo(gx - 3, gy - 8);
      ctx.moveTo(gx + 3, gy); ctx.lineTo(gx + 5, gy - 9);
      ctx.stroke();
    }
  }

  ctx.strokeStyle = 'rgba(10,14,10,0.45)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, t - 1, t - 1);
}

// ------------------------------------------------------------------ units
// Distinct silhouette per class: headgear + weapon drawn with paths.
export function drawSilhouette(ctx, classKey, cx, cy, s, color, dark) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // robe / body
  const wide = classKey === 'brute' ? 15 : classKey === 'stinger' || classKey === 'lurker' ? 9 : 12;
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.moveTo(-wide, 20);
  ctx.quadraticCurveTo(-wide - 2, -2, -7, -8);
  ctx.lineTo(7, -8);
  ctx.quadraticCurveTo(wide + 2, -2, wide, 20);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-wide + 3, 20);
  ctx.quadraticCurveTo(-wide + 1, 0, -5, -7);
  ctx.lineTo(5, -7);
  ctx.quadraticCurveTo(wide - 1, 0, wide - 3, 20);
  ctx.closePath();
  ctx.fill();
  // belt
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(-wide + 4, 8, (wide - 4) * 2, 3.4);

  // head
  ctx.fillStyle = '#f2c79b';
  ctx.beginPath();
  ctx.arc(0, -14, 7.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#e8eef5';
  ctx.fillStyle = '#e8eef5';
  ctx.lineWidth = 2.6;

  if (classKey === 'knight') {
    // great helm + plume, shield, sword
    ctx.fillStyle = '#c9d4e2';
    ctx.beginPath(); ctx.arc(0, -15, 8.4, Math.PI, 0); ctx.fill();
    ctx.fillRect(-8.4, -15, 16.8, 5);
    ctx.strokeStyle = '#3a4a5e'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(-5, -12.5); ctx.lineTo(5, -12.5); ctx.stroke();
    ctx.strokeStyle = color; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(0, -23); ctx.quadraticCurveTo(7, -27, 11, -22); ctx.stroke();
    // shield
    ctx.fillStyle = '#d7e3f2';
    ctx.strokeStyle = dark; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-19, -4); ctx.lineTo(-7, -4); ctx.lineTo(-7, 8);
    ctx.quadraticCurveTo(-7, 16, -13, 20);
    ctx.quadraticCurveTo(-19, 16, -19, 8);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = color;
    ctx.fillRect(-14.6, -2, 3.2, 15); ctx.fillRect(-17.5, 3, 9, 3.2);
    // sword
    ctx.strokeStyle = '#f4f8ff'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(11, 8); ctx.lineTo(21, -14); ctx.stroke();
    ctx.strokeStyle = '#8a6420'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(7, 3); ctx.lineTo(14, 9); ctx.stroke();
  } else if (classKey === 'archer') {
    // hood + longbow
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.moveTo(-9, -9); ctx.quadraticCurveTo(-8, -24, 2, -25);
    ctx.quadraticCurveTo(10, -20, 8, -9); ctx.quadraticCurveTo(0, -13, -9, -9);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f2c79b';
    ctx.beginPath(); ctx.arc(0, -14, 5.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2c2118';
    ctx.beginPath(); ctx.arc(-2, -14.6, 1, 0, Math.PI * 2); ctx.arc(2, -14.6, 1, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#a9743c'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(15, -2, 17, -1.25, 1.25); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.4;
    const bx = 15 + Math.cos(1.25) * 17, by = Math.sin(1.25) * 17;
    ctx.beginPath(); ctx.moveTo(bx, -2 - by); ctx.lineTo(6, -2); ctx.lineTo(bx, -2 + by); ctx.stroke();
    ctx.strokeStyle = '#f4f8ff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(6, -2); ctx.lineTo(24, -2); ctx.stroke();
  } else if (classKey === 'mage') {
    // pointed hat + ember staff
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.moveTo(-11, -17); ctx.lineTo(3, -34); ctx.lineTo(9, -17); ctx.closePath(); ctx.fill();
    ctx.fillRect(-13, -19, 26, 4);
    ctx.fillStyle = '#ffe066';
    ctx.beginPath(); ctx.arc(3, -34, 3, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#7a4a21'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(15, 20); ctx.lineTo(18, -16); ctx.stroke();
    const glow = ctx.createRadialGradient(18, -20, 1, 18, -20, 11);
    glow.addColorStop(0, 'rgba(255,220,120,0.95)');
    glow.addColorStop(1, 'rgba(255,140,40,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(18, -20, 11, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffb26b';
    ctx.beginPath(); ctx.arc(18, -20, 4.4, 0, Math.PI * 2); ctx.fill();
  } else if (classKey === 'cleric') {
    // circlet + tall cross staff
    ctx.strokeStyle = '#ffe9a8'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.arc(0, -16, 8, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
    ctx.strokeStyle = '#c9a24a'; ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.moveTo(15, 20); ctx.lineTo(15, -24); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(8, -17); ctx.lineTo(22, -17); ctx.stroke();
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath(); ctx.arc(15, -24, 3, 0, Math.PI * 2); ctx.fill();
    // white sash cross
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillRect(-1.8, -4, 3.6, 13); ctx.fillRect(-5.4, 0, 10.8, 3.6);
  } else if (classKey === 'brute') {
    // horned bulk + big axe
    ctx.strokeStyle = '#e8dcc4'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(-7, -19); ctx.quadraticCurveTo(-16, -24, -17, -15); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(7, -19); ctx.quadraticCurveTo(16, -24, 17, -15); ctx.stroke();
    ctx.fillStyle = dark;
    ctx.beginPath(); ctx.arc(0, -16, 8.6, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = '#7a4a21'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(13, 18); ctx.lineTo(20, -16); ctx.stroke();
    ctx.fillStyle = '#cfd8e3';
    ctx.beginPath();
    ctx.moveTo(20, -20); ctx.quadraticCurveTo(31, -14, 29, -2);
    ctx.quadraticCurveTo(24, -6, 19, -6); ctx.closePath(); ctx.fill();
  } else if (classKey === 'stinger') {
    // mask + twin daggers
    ctx.fillStyle = dark;
    ctx.beginPath(); ctx.arc(0, -15, 8.2, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
    ctx.fillRect(-8.2, -16, 16.4, 4.4);
    ctx.strokeStyle = '#f4f8ff'; ctx.lineWidth = 2.8;
    ctx.beginPath(); ctx.moveTo(-11, 6); ctx.lineTo(-20, -8); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(11, 6); ctx.lineTo(20, -8); ctx.stroke();
    ctx.strokeStyle = color; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(-4, -23); ctx.lineTo(0, -30); ctx.lineTo(4, -23); ctx.stroke();
  } else if (classKey === 'hexer') {
    // deep hood + floating orb
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.moveTo(-10, -8); ctx.quadraticCurveTo(-11, -26, 0, -27);
    ctx.quadraticCurveTo(11, -26, 10, -8); ctx.quadraticCurveTo(0, -13, -10, -8);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#2a1030';
    ctx.beginPath(); ctx.arc(0, -14, 6.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ff9ff3';
    ctx.beginPath(); ctx.arc(-2.4, -15, 1.3, 0, Math.PI * 2); ctx.arc(2.4, -15, 1.3, 0, Math.PI * 2); ctx.fill();
    const glow = ctx.createRadialGradient(17, -10, 1, 17, -10, 10);
    glow.addColorStop(0, 'rgba(255,159,243,0.9)');
    glow.addColorStop(1, 'rgba(224,86,253,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(17, -10, 10, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e056fd';
    ctx.beginPath(); ctx.arc(17, -10, 4, 0, Math.PI * 2); ctx.fill();
  } else if (classKey === 'lurker') {
    // ear-like hood points + claws
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.moveTo(-9, -10); ctx.lineTo(-13, -26); ctx.lineTo(-4, -19);
    ctx.lineTo(4, -19); ctx.lineTo(13, -26); ctx.lineTo(9, -10);
    ctx.quadraticCurveTo(0, -14, -9, -10);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#e8fffb'; ctx.lineWidth = 2.4;
    for (const sideSign of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(sideSign * 11, 4 + i * 4);
        ctx.quadraticCurveTo(sideSign * 19, 2 + i * 4, sideSign * 21, -3 + i * 4);
        ctx.stroke();
      }
    }
  } else if (classKey === 'shaman') {
    // feather headdress + totem staff
    const featherColors = ['#f368e0', '#ffd166', '#54d1c4', '#ff6b6b', '#c77dff'];
    featherColors.forEach((fc, i) => {
      const a = -0.85 + i * 0.42;
      ctx.strokeStyle = fc; ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.moveTo(Math.sin(a) * 5, -20);
      ctx.lineTo(Math.sin(a) * 14, -20 - Math.cos(a) * 11);
      ctx.stroke();
    });
    // pale mask face
    ctx.fillStyle = '#f5ead2';
    ctx.beginPath(); ctx.arc(0, -14, 6.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3a2410';
    ctx.beginPath(); ctx.arc(-2.2, -15, 1.2, 0, Math.PI * 2); ctx.arc(2.2, -15, 1.2, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#3a2410'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(-2.6, -10.6); ctx.quadraticCurveTo(0, -9.2, 2.6, -10.6); ctx.stroke();
    ctx.strokeStyle = '#7a4a21'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(15, 20); ctx.lineTo(15, -14); ctx.stroke();
    ctx.fillStyle = '#a9743c';
    rr(ctx, 9, -26, 12, 14, 3); ctx.fill();
    ctx.fillStyle = '#2a1a0c';
    ctx.beginPath(); ctx.arc(12.4, -20, 1.7, 0, Math.PI * 2); ctx.arc(17.6, -20, 1.7, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(11.5, -15.5, 7, 2);
  } else if (classKey === 'raider') {
    // horned helm + spear and round shield
    ctx.fillStyle = '#8a8f98';
    ctx.beginPath(); ctx.arc(0, -15, 8.4, Math.PI, 0); ctx.fill();
    ctx.fillRect(-8.4, -15, 16.8, 4);
    ctx.strokeStyle = '#e8dcc4'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-8, -18); ctx.quadraticCurveTo(-15, -20, -16, -27); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(8, -18); ctx.quadraticCurveTo(15, -20, 16, -27); ctx.stroke();
    ctx.strokeStyle = '#7a4a21'; ctx.lineWidth = 2.8;
    ctx.beginPath(); ctx.moveTo(16, 20); ctx.lineTo(16, -24); ctx.stroke();
    ctx.fillStyle = '#e8eef5';
    ctx.beginPath(); ctx.moveTo(16, -31); ctx.lineTo(12.6, -22); ctx.lineTo(19.4, -22); ctx.closePath(); ctx.fill();
    ctx.fillStyle = dark;
    ctx.beginPath(); ctx.arc(-14, 6, 9, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = color; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(-14, 6, 9, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#cfd8e3';
    ctx.beginPath(); ctx.arc(-14, 6, 3, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawUnit(ctx, unit) {
  const t = BOARD.tile;
  const cx = BOARD.x + unit.px * t + t / 2;
  const cy = BOARD.y + unit.py * t + t / 2;
  const cls = CLASSES[unit.classKey];
  const active = activeUnit() && activeUnit().id === unit.id && game.screen === 'battle';
  const bob = game.shotMode ? 0 : Math.sin(game.time * 2.4 + unit.id * 1.7) * 1.6;

  // ground shadow + side ring
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(cx, cy + 24, 22, 7, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = unit.side === 'player' ? '#6db3ff' : '#ff7b7b';
  ctx.lineWidth = active ? 3.4 : 2.2;
  ctx.beginPath(); ctx.ellipse(cx, cy + 24, 23, 8, 0, 0, Math.PI * 2); ctx.stroke();
  if (active) {
    const pulse = 26 + Math.sin(game.time * 5) * 2.5;
    ctx.strokeStyle = 'rgba(255,224,102,0.9)';
    ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.ellipse(cx, cy + 24, pulse, pulse * 0.36, 0, 0, Math.PI * 2); ctx.stroke();
  }

  const dimmed = unit.side === 'player' && unit.moved && unit.acted && !active;
  ctx.save();
  if (dimmed) ctx.globalAlpha = 0.55;
  drawSilhouette(ctx, unit.classKey, cx, cy + bob - 2, 1.02, cls.color, cls.dark);
  if (unit.flash > 0) {
    ctx.globalAlpha = unit.flash * 0.55;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(cx, cy - 4, 24, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

// HP bar, shield tag and name plate — drawn in a second pass over every
// sprite so a neighbour below never covers another unit's label.
function drawUnitPlate(ctx, unit) {
  const t = BOARD.tile;
  const cx = BOARD.x + unit.px * t + t / 2;
  const cy = BOARD.y + unit.py * t + t / 2;
  const cls = CLASSES[unit.classKey];

  // HP bar
  const bw = 46, bx = cx - bw / 2, by = cy - 38;
  ctx.fillStyle = 'rgba(8,10,14,0.78)';
  rr(ctx, bx - 1.5, by - 1.5, bw + 3, 9, 3); ctx.fill();
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = frac > 0.5 ? '#69db7c' : frac > 0.28 ? '#ffd43b' : '#ff6b6b';
  if (frac > 0) { rr(ctx, bx, by, bw * frac, 6, 2.5); ctx.fill(); }
  text(ctx, unit.hp + '/' + unit.maxHp, cx, by + 3.2, 9.5, '#ffffff', 'center', '700');

  if (unit.shield > 0) {
    ctx.fillStyle = '#2b5ea7';
    rr(ctx, cx + 14, by - 8, 30, 13, 4); ctx.fill();
    text(ctx, 'SH ' + unit.shield, cx + 29, by - 1.4, 9.5, '#cfe8ff', 'center', '700');
  }

  // name plate
  const label = unit.name + ' · ' + cls.label;
  ctx.font = '700 11.5px ' + FONT;
  const lw = ctx.measureText(label).width + 12;
  ctx.fillStyle = unit.side === 'player' ? 'rgba(16,42,78,0.88)' : 'rgba(78,18,22,0.88)';
  rr(ctx, cx - lw / 2, cy + 27, lw, 16, 5); ctx.fill();
  text(ctx, label, cx, cy + 35.4, 11.5, '#ffffff', 'center', '700');
}

// ------------------------------------------------------------------ overlays
function drawOverlays(ctx) {
  const unit = activeUnit();
  if (!unit || unit.side !== 'player' || game.screen !== 'battle') return;
  const t = BOARD.tile;

  const paint = (x, y, fill, stroke) => {
    const px = BOARD.x + x * t, py = BOARD.y + y * t;
    if (fill) { ctx.fillStyle = fill; ctx.fillRect(px + 2, py + 2, t - 4, t - 4); }
    if (stroke) {
      ctx.strokeStyle = stroke; ctx.lineWidth = 3;
      ctx.strokeRect(px + 3, py + 3, t - 6, t - 6);
    }
  };

  // attack range always outlined so positioning reads at a glance
  if (!unit.acted && game.mode !== 'ability') {
    for (const tile of rangeTiles(unit.x, unit.y, unit.range)) {
      const target = unitAt(tile.x, tile.y);
      if (target && target.side === 'enemy') paint(tile.x, tile.y, 'rgba(255,70,70,0.34)', '#ff5c5c');
      else paint(tile.x, tile.y, 'rgba(255,70,70,0.10)', 'rgba(255,92,92,0.9)');
    }
  }

  if (game.mode === 'move' && !unit.moved) {
    const reach = reachableTiles(unit);
    for (const [key, cost] of reach.cost) {
      const [x, y] = key.split(',').map(Number);
      if (x === unit.x && y === unit.y) continue;
      paint(x, y, 'rgba(64,140,255,0.38)', 'rgba(150,205,255,0.95)');
      const { cx, cy } = tileCenter(x, y);
      ctx.fillStyle = 'rgba(10,30,60,0.75)';
      ctx.beginPath(); ctx.arc(cx + 22, cy - 22, 9, 0, Math.PI * 2); ctx.fill();
      text(ctx, String(cost), cx + 22, cy - 21.6, 11, '#cfe8ff', 'center', '700');
    }
    // path preview to hovered tile
    const hov = game.hover;
    if (hov && reach.cost.has(tileKey(hov.x, hov.y)) && !(hov.x === unit.x && hov.y === unit.y)) {
      const steps = pathTo(unit, reach, hov.x, hov.y);
      if (steps) {
        ctx.strokeStyle = '#ffe066';
        ctx.lineWidth = 4;
        ctx.setLineDash([2, 7]);
        ctx.lineCap = 'round';
        ctx.beginPath();
        steps.forEach((s, i) => {
          const { cx, cy } = tileCenter(s.x, s.y);
          if (i === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
        });
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
  }

  if (game.mode === 'ability') {
    const ability = CLASSES[unit.classKey].ability;
    if (ability && ability.range) {
      for (const tile of rangeTiles(unit.x, unit.y, ability.range)) {
        paint(tile.x, tile.y, 'rgba(160,90,255,0.18)', 'rgba(216,164,255,0.95)');
      }
      // Ember Nova blast footprint under the cursor
      if (ability.kind === 'tile' && game.hover) {
        const h = game.hover;
        for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
          paint(h.x + dx, h.y + dy, 'rgba(255,140,40,0.42)', '#ffb26b');
        }
      }
    }
  }

  // hover / keyboard cursor frame
  const focus = game.usingKeyboard ? game.cursor : game.hover;
  if (focus) {
    const px = BOARD.x + focus.x * t, py = BOARD.y + focus.y * t;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.6;
    const c = 13;
    for (const [ox, oy, sx, sy] of [[0, 0, 1, 1], [t, 0, -1, 1], [0, t, 1, -1], [t, t, -1, -1]]) {
      ctx.beginPath();
      ctx.moveTo(px + ox + sx * c, py + oy);
      ctx.lineTo(px + ox, py + oy);
      ctx.lineTo(px + ox, py + oy + sy * c);
      ctx.stroke();
    }
  }
}

// What the preview box should show right now (shared wording with input).
export function currentPreview() {
  const unit = activeUnit();
  if (!unit || unit.side !== 'player' || !game.hover) return null;
  const target = unitAt(game.hover.x, game.hover.y);
  if (!target) return null;
  const ability = CLASSES[unit.classKey].ability;
  if (game.mode === 'ability' && ability) {
    if (ability.kind === 'enemy' && target.side === 'enemy') {
      return { kind: 'attack', title: ability.name, attacker: unit, defender: target,
        p: previewAttack(unit, target, { bonusDamage: 3, ignoreCover: true, range: ability.range }) };
    }
    if (ability.kind === 'ally' && target.side === 'player') {
      return { kind: 'heal', title: ability.name, attacker: unit, defender: target };
    }
    return null;
  }
  if (target.side === 'enemy' && !unit.acted) {
    return { kind: 'attack', title: 'Attack preview', attacker: unit, defender: target,
      p: previewAttack(unit, target) };
  }
  return null;
}

// ------------------------------------------------------------------ top bar
function drawTopBar(ctx) {
  ctx.fillStyle = 'rgba(12,16,24,0.92)';
  ctx.fillRect(0, 0, VIEW.w, 70);
  ctx.fillStyle = '#ffb26b';
  ctx.fillRect(0, 70, VIEW.w, 2);
  text(ctx, 'EMBERFALL', 24, 24, 21, '#ffd8a8', 'left', '800');
  text(ctx, 'TACTICS · turn order →', 24, 50, 12.5, '#9fb3c8', 'left', '600');

  // initiative chips
  const order = game.order.length ? game.order : game.units.map((u) => u.id);
  const chipW = 63, gap = 4, startX = 228;
  order.forEach((id, i) => {
    const u = unitById(id);
    if (!u) return;
    const x = startX + i * (chipW + gap);
    const isActive = i === game.turnIndex && game.screen === 'battle';
    const done = i < game.turnIndex || u.dead;
    ctx.fillStyle = u.side === 'player' ? 'rgba(28,58,102,0.95)' : 'rgba(92,30,34,0.95)';
    if (done) ctx.fillStyle = 'rgba(40,44,52,0.9)';
    rr(ctx, x, 8, chipW, 54, 8); ctx.fill();
    ctx.strokeStyle = isActive ? '#ffe066' : 'rgba(255,255,255,0.16)';
    ctx.lineWidth = isActive ? 3 : 1.2;
    rr(ctx, x, 8, chipW, 54, 8); ctx.stroke();
    const cls = CLASSES[u.classKey];
    ctx.fillStyle = cls.color;
    ctx.beginPath(); ctx.arc(x + 12, 24, 6.5, 0, Math.PI * 2); ctx.fill();
    ctx.font = '700 12.5px ' + FONT;
    const nameSize = ctx.measureText(u.name).width > chipW - 26 ? 10.5 : 12.5;
    text(ctx, u.name, x + 22, 24, nameSize, done ? '#8b95a5' : '#ffffff', 'left', '700');
    text(ctx, u.dead ? 'fallen' : cls.label, x + 8, 42, 10.5, done ? '#78828f' : '#c7d3e2', 'left', '600');
    // mini hp
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(x + 8, 52, chipW - 16, 5);
    ctx.fillStyle = u.hp / u.maxHp > 0.35 ? '#69db7c' : '#ff6b6b';
    ctx.fillRect(x + 8, 52, (chipW - 16) * Math.max(0, u.hp / u.maxHp), 5);
    if (isActive) text(ctx, 'NOW', x + chipW - 5, 14, 9.5, '#ffe066', 'right', '800');
  });

  const foes = aliveUnits('enemy').length;
  text(ctx, 'Round ' + game.round, 1256, 24, 19, '#ffffff', 'right', '800');
  text(ctx, 'Foes left: ' + foes + ' / 6', 1256, 50, 13.5, foes ? '#ffb3b3' : '#8dff9a', 'right', '700');
}

// ------------------------------------------------------------------ panel
function drawPanel(ctx) {
  const { x, y, w, h } = PANEL;
  ctx.fillStyle = 'rgba(14,19,29,0.94)';
  rr(ctx, x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,178,107,0.35)';
  ctx.lineWidth = 1.6;
  rr(ctx, x, y, w, h, 14); ctx.stroke();
  const ix = x + 24, iw = w - 48;

  text(ctx, 'OBJECTIVE', ix, y + 22, 13, '#ffb26b', 'left', '800');
  wrap(ctx, OBJECTIVE, ix, y + 42, iw, 14.5, '#e6edf5', 19);

  const unit = activeUnit();
  const cardY = y + 78;
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  rr(ctx, ix, cardY, iw, 96, 10); ctx.fill();

  if (unit) {
    const cls = CLASSES[unit.classKey];
    drawSilhouette(ctx, unit.classKey, ix + 44, cardY + 50, 1.3, cls.color, cls.dark);
    const tx = ix + 92;
    text(ctx, unit.name + ' — ' + cls.label, tx, cardY + 20, 19, '#ffffff', 'left', '800');
    text(ctx, unit.side === 'player' ? 'Your hero' : 'Enemy — acting…', tx + 250, cardY + 20, 13,
      unit.side === 'player' ? '#8fc3ff' : '#ff9d9d', 'left', '700');
    // hp bar
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    rr(ctx, tx, cardY + 33, 250, 14, 4); ctx.fill();
    const frac = Math.max(0, unit.hp / unit.maxHp);
    ctx.fillStyle = frac > 0.5 ? '#69db7c' : frac > 0.28 ? '#ffd43b' : '#ff6b6b';
    if (frac > 0) { rr(ctx, tx, cardY + 33, 250 * frac, 14, 4); ctx.fill(); }
    text(ctx, 'HP ' + unit.hp + '/' + unit.maxHp + (unit.shield ? '  ·  shield ' + unit.shield : ''),
      tx + 125, cardY + 40.5, 12, '#ffffff', 'center', '700');
    const stats = 'Move ' + unit.move + '   Range ' + unit.range[0] + '-' + unit.range[1] +
      '   Damage ' + unit.damage + '   Hit ' + unit.hit + '%';
    text(ctx, stats, tx, cardY + 61, 14.5, '#dbe6f2', 'left', '600');
    if (cls.ability) {
      const cd = unit.cooldown > 0 ? '  (ready in ' + unit.cooldown + ')' : '  (ready)';
      text(ctx, 'Ability: ' + cls.ability.name + cd, tx, cardY + 82, 14, '#e7c6ff', 'left', '700');
    } else {
      text(ctx, cls.blurb, tx, cardY + 82, 13.5, '#aebdd0', 'left', '400');
    }
  }

  // preview / guidance box
  const boxY = y + 182;
  ctx.fillStyle = 'rgba(255,224,102,0.07)';
  rr(ctx, ix, boxY, iw, 74, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(255,224,102,0.28)';
  rr(ctx, ix, boxY, iw, 74, 10); ctx.stroke();
  const preview = currentPreview();
  if (preview && preview.kind === 'attack') {
    const p = preview.p;
    text(ctx, preview.title + ': ' + preview.attacker.name + ' → ' + preview.defender.name,
      ix + 14, boxY + 16, 15.5, '#ffe9a8', 'left', '800');
    if (!p.inRange) {
      text(ctx, 'Out of range — distance ' + p.dist + ', weapon reach ' + p.minRange + '-' + p.maxRange + '.',
        ix + 14, boxY + 39, 14.5, '#ffb3b3', 'left', '700');
      text(ctx, 'Move closer on the blue tiles, then strike. Red outlines show attack range.',
        ix + 14, boxY + 59, 13, '#c7d3e2', 'left', '400');
    } else {
      text(ctx, 'Damage ' + p.damageMin + '-' + p.damageMax + '   ·   Hit ' + p.hitChance +
        '%   ·   Crit ' + p.critChance + '%',
        ix + 14, boxY + 38, 16.5, '#ffffff', 'left', '800');
      const modText = p.mods.slice(1).map((m) => m.label + ' ' + m.value).join('  ·  ') ||
        'No terrain modifiers — a clean shot. Click to attack.';
      ctx.font = '400 13px ' + FONT;
      const modSize = ctx.measureText(modText).width > iw - 28 ? 11.5 : 13;
      text(ctx, modText, ix + 14, boxY + 59, modSize, '#c7d3e2', 'left', '400');
    }
  } else if (preview && preview.kind === 'heal') {
    text(ctx, preview.title + ': ' + preview.attacker.name + ' → ' + preview.defender.name,
      ix + 14, boxY + 16, 15.5, '#b2ffc0', 'left', '800');
    text(ctx, 'Restore 11 HP  (' + preview.defender.hp + '/' + preview.defender.maxHp + ' now). Click to mend.',
      ix + 14, boxY + 44, 15, '#ffffff', 'left', '700');
  } else {
    drawGuidance(ctx, ix, boxY, iw);
  }

  drawButtons(ctx, unit);

  // combat log
  const logY = y + 372;
  text(ctx, 'COMBAT LOG', ix, logY, 13, '#ffb26b', 'left', '800');
  const entries = game.log.slice(-6);
  entries.forEach((entry, i) => {
    const colors = { info: '#c7d3e2', good: '#9fe8a8', bad: '#ffb3b3', miss: '#ffd8a8' };
    let line = entry.text;
    ctx.font = '400 13px ' + FONT;
    while (ctx.measureText(line).width > iw && line.length > 8) line = line.slice(0, -2);
    if (line !== entry.text) line = line.slice(0, -1) + '…';
    text(ctx, '• ' + line, ix, logY + 22 + i * 19.5, 13, colors[entry.kind] || colors.info);
  });
}

function drawGuidance(ctx, ix, boxY, iw) {
  const unit = activeUnit();
  const hov = game.hover;
  let title = 'How this turn works';
  let body = 'Blue tiles: movement (number = cost). Red outlines: attack range. Hover a foe to preview damage, then click to strike.';
  if (unit && unit.side === 'enemy') {
    title = unit.name + ' is acting';
    body = 'Foes use forest cover and hills too. Your next hero is marked in the turn order above.';
  } else if (unit && game.mode === 'ability') {
    const ability = CLASSES[unit.classKey].ability;
    title = ability.name + ' — pick a target';
    body = ability.text + ' Purple tiles are in reach. Esc cancels.';
  } else if (unit && game.mode === 'attack') {
    title = unit.name + ': choose a target';
    body = 'Hover a foe in the red outline to preview damage and hit chance. Click to attack.';
  } else if (hov) {
    const terr = TERRAIN[terrainAt(hov.x, hov.y)];
    const occupant = unitAt(hov.x, hov.y);
    title = terr.name + (occupant ? ' — ' + occupant.name + ' the ' + CLASSES[occupant.classKey].label : '');
    body = terr.hint + (occupant ? '  HP ' + occupant.hp + '/' + occupant.maxHp + '.' : '');
  }
  text(ctx, title, ix + 14, boxY + 16, 15.5, '#ffe9a8', 'left', '800');
  wrap(ctx, body, ix + 14, boxY + 38, iw - 28, 13.5, '#dbe6f2', 17);
}

function drawButtons(ctx, unit) {
  const ability = unit ? CLASSES[unit.classKey].ability : null;
  const labels = {
    attack: 'Attack (A)',
    ability: ability ? ability.name + ' (Q)' : 'Ability (Q)',
    wait: 'End Turn (Enter)',
    help: 'Help (H)',
    mute: game.muted ? 'Unmute (M)' : 'Mute (M)',
    restart: 'Restart (R)',
  };
  const enabled = {
    attack: unit && unit.side === 'player' && !unit.acted,
    ability: unit && unit.side === 'player' && !unit.acted && ability && unit.cooldown === 0,
    wait: unit && unit.side === 'player',
    help: true, mute: true, restart: true,
  };
  for (const b of BUTTONS) {
    const on = enabled[b.id];
    const selectedMode = (b.id === 'attack' && game.mode === 'attack') ||
      (b.id === 'ability' && game.mode === 'ability');
    ctx.fillStyle = selectedMode ? '#7a4d16' : on ? '#24344d' : '#1a2029';
    rr(ctx, b.x, b.y, b.w, b.h, 9); ctx.fill();
    ctx.strokeStyle = selectedMode ? '#ffe066' : on ? 'rgba(160,200,255,0.55)' : 'rgba(255,255,255,0.12)';
    ctx.lineWidth = selectedMode ? 2.6 : 1.4;
    rr(ctx, b.x, b.y, b.w, b.h, 9); ctx.stroke();
    text(ctx, labels[b.id], b.x + b.w / 2, b.y + b.h / 2 + 1, b.h > 40 ? 16 : 14.5,
      on ? '#ffffff' : '#6d7889', 'center', '700');
    if (b.id === 'ability' && unit && ability && unit.cooldown > 0) {
      text(ctx, 'cd ' + unit.cooldown, b.x + b.w - 10, b.y + 12, 11, '#e7c6ff', 'right', '700');
    }
  }
}

// ------------------------------------------------------------------ screens
function drawTitle(ctx) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  grad.addColorStop(0, '#1a2338');
  grad.addColorStop(0.55, '#2c2138');
  grad.addColorStop(1, '#3d2417');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);

  // ember particles drifting up
  for (let i = 0; i < 60; i++) {
    const ex = hash(i, 7, 3) * VIEW.w;
    const ey = VIEW.h - ((hash(i, 11, 5) * VIEW.h + game.time * (14 + hash(i, 3, 9) * 26)) % VIEW.h);
    ctx.fillStyle = 'rgba(255,' + (150 + Math.floor(hash(i, 5, 5) * 70)) + ',60,' + (0.25 + hash(i, 2, 8) * 0.5) + ')';
    ctx.beginPath();
    ctx.arc(ex + Math.sin(game.time + i) * 9, ey, 1.6 + hash(i, 4, 4) * 2.6, 0, Math.PI * 2);
    ctx.fill();
  }

  text(ctx, 'EMBERFALL TACTICS', VIEW.w / 2, 128, 76, '#ffd8a8', 'center', '800');
  text(ctx, 'Four heroes. Six foes. One river ford — and the forest decides who lives.',
    VIEW.w / 2, 182, 21, '#dbe6f2', 'center', '600');

  // hero line-up vs foe line-up
  const heroes = ['knight', 'archer', 'mage', 'cleric'];
  const foes = ['brute', 'stinger', 'hexer', 'lurker', 'shaman', 'raider'];
  heroes.forEach((k, i) => {
    const cx = 300 + i * 96;
    ctx.fillStyle = 'rgba(28,58,102,0.75)';
    rr(ctx, cx - 42, 222, 84, 104, 12); ctx.fill();
    drawSilhouette(ctx, k, cx, 268, 1.25, CLASSES[k].color, CLASSES[k].dark);
    text(ctx, CLASSES[k].label, cx, 312, 14.5, '#ffffff', 'center', '700');
  });
  text(ctx, 'VS', 716, 274, 30, '#ffb26b', 'center', '800');
  foes.forEach((k, i) => {
    const cx = 796 + (i % 3) * 96;
    const cy = i < 3 ? 268 : 268;
    if (i >= 3) return;
    ctx.fillStyle = 'rgba(92,30,34,0.75)';
    rr(ctx, cx - 42, 222, 84, 104, 12); ctx.fill();
    drawSilhouette(ctx, k, cx, cy, 1.25, CLASSES[k].color, CLASSES[k].dark);
    text(ctx, CLASSES[k].label, cx, 312, 14.5, '#ffffff', 'center', '700');
  });
  text(ctx, '+ Lurker, Shaman & Raider waiting in the trees', 892, 344, 14, '#ffb3b3', 'center', '600');

  const lines = [
    'Turn order runs by speed — the bar at the top always shows who acts next.',
    'Blue tiles are movement, red outlines are attack range. Hover any foe to preview',
    'exact damage, hit chance and terrain modifiers before you commit.',
    'Forest and ruins give cover, hills extend range, water blocks the way.',
    'Combine abilities: Shield Wall the ford, Ember Nova the bunch-up, Mend the wounded.',
  ];
  lines.forEach((line, i) => text(ctx, line, VIEW.w / 2, 402 + i * 27, 17.5, '#c7d3e2', 'center'));

  const pulse = 0.75 + Math.sin(game.time * 3.2) * 0.25;
  ctx.fillStyle = 'rgba(255,178,107,' + pulse + ')';
  rr(ctx, VIEW.w / 2 - 240, 556, 480, 58, 14); ctx.fill();
  text(ctx, 'CLICK OR PRESS ENTER TO START', VIEW.w / 2, 586, 22, '#2a1608', 'center', '800');
  text(ctx, 'Mouse + keyboard · A attack · Q ability · H help · M mute · R restart',
    VIEW.w / 2, 648, 15, '#9fb3c8', 'center', '600');
}

function drawEndScreen(ctx) {
  ctx.fillStyle = 'rgba(8,10,16,0.66)';
  ctx.fillRect(0, 70, VIEW.w, VIEW.h - 70);
  const won = game.screen === 'victory';
  text(ctx, won ? 'VICTORY' : 'DEFEAT', VIEW.w / 2, 250, 84, won ? '#ffe066' : '#ff8a8a', 'center', '800');
  text(ctx, won
    ? 'The ford is yours. Emberfall keeps its river — and its heroes.'
    : 'The heroes fall, and the river keeps the ford. Try the hills next time.',
    VIEW.w / 2, 312, 21, '#e6edf5', 'center', '600');
  const s = game.stats;
  const summary = 'Rounds: ' + game.round + '   ·   Foes defeated: ' + s.kills + '/6   ·   Damage dealt: ' +
    s.dealt + '   ·   Damage taken: ' + s.taken + '   ·   Healing done: ' + s.heals;
  text(ctx, summary, VIEW.w / 2, 362, 18, '#c7d3e2', 'center', '700');
  const survivors = aliveUnits('player');
  if (survivors.length) {
    text(ctx, 'Standing at the end: ' + survivors.map((u) => u.name + ' (' + u.hp + ' HP)').join(', '),
      VIEW.w / 2, 398, 16.5, '#9fe8a8', 'center', '600');
  }
  ctx.fillStyle = '#ffb26b';
  rr(ctx, VIEW.w / 2 - 200, 440, 400, 56, 14); ctx.fill();
  text(ctx, 'PRESS R OR CLICK TO PLAY AGAIN', VIEW.w / 2, 469, 20, '#2a1608', 'center', '800');
}

function drawHelp(ctx) {
  ctx.fillStyle = 'rgba(6,8,13,0.78)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  const x = 290, y = 92, w = 700, h = 536;
  ctx.fillStyle = '#141c2a';
  rr(ctx, x, y, w, h, 16); ctx.fill();
  ctx.strokeStyle = '#ffb26b'; ctx.lineWidth = 2;
  rr(ctx, x, y, w, h, 16); ctx.stroke();
  text(ctx, 'HOW TO PLAY', x + w / 2, y + 40, 30, '#ffd8a8', 'center', '800');
  const rows = [
    ['Goal', 'Defeat all 6 foes on the east bank. Lose if every hero falls.'],
    ['Turn order', 'Units act by speed, shown in the top bar. NOW marks the active unit.'],
    ['Move', 'Click a blue tile. Numbers are terrain cost: forest and hills cost 2.'],
    ['Attack', 'Hover a foe for the exact preview, click to strike. A = attack mode.'],
    ['Ability', 'Q or the Ability button. Each hero has one, with a cooldown.'],
    ['End turn', 'Enter / Space / End Turn. Moving and acting can happen in any order.'],
    ['Terrain', 'Forest -20% to be hit · Ruins -10% · Hill +10% hit, +1 ranged range · Water blocks.'],
    ['Keys', 'Arrow keys cursor · Enter confirm · Space end turn · Esc cancel · H/M/R.'],
    ['Tips', 'Archers cannot shoot adjacent foes. Mend before a hero drops, not after.'],
    ['', 'Ember Nova loves enemies bunched at the ford. The Shaman mends foes — kill it early.'],
  ];
  rows.forEach(([k, v], i) => {
    text(ctx, k, x + 36, y + 96 + i * 40, 16.5, '#ffb26b', 'left', '800');
    text(ctx, v, x + 168, y + 96 + i * 40, 16, '#e6edf5', 'left');
  });
  text(ctx, 'Press H or Esc to close', x + w / 2, y + h - 30, 15, '#9fb3c8', 'center', '600');
}

function drawHintBar(ctx) {
  const unit = activeUnit();
  let instruction = '';
  if (game.screen === 'battle' && unit) {
    if (unit.side === 'enemy') instruction = unit.name + ' the ' + CLASSES[unit.classKey].label + ' is acting…';
    else if (game.mode === 'move') instruction = unit.name + ': click a blue tile to move — or hover a foe and click to attack.';
    else if (game.mode === 'attack') instruction = unit.name + ': click a foe in the red outline to attack.';
    else if (game.mode === 'ability') instruction = unit.name + ': click a purple target for ' + CLASSES[unit.classKey].ability.name + '.';
  }
  text(ctx, instruction, BOARD.x, 652, 17.5, '#ffe9a8', 'left', '700');
  text(ctx, 'Click move/attack · A attack · Q ability · Enter end turn · Arrows + Enter keyboard play · H help · M mute · R restart',
    BOARD.x, 684, 14.5, '#9fb3c8', 'left', '600');
}

// ------------------------------------------------------------------ frame
export function draw(ctx) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  grad.addColorStop(0, '#141b2a');
  grad.addColorStop(1, '#241a20');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);

  if (game.screen === 'title') {
    drawTitle(ctx);
    if (game.showHelp) drawHelp(ctx);
    return;
  }

  ctx.save();
  if (game.shake > 0.2) {
    ctx.translate((Math.random() - 0.5) * game.shake, (Math.random() - 0.5) * game.shake);
  }
  // board frame
  ctx.fillStyle = '#0d1119';
  rr(ctx, BOARD.x - 8, BOARD.y - 8, BOARD.cols * BOARD.tile + 16, BOARD.rows * BOARD.tile + 16, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,178,107,0.4)';
  ctx.lineWidth = 2;
  rr(ctx, BOARD.x - 8, BOARD.y - 8, BOARD.cols * BOARD.tile + 16, BOARD.rows * BOARD.tile + 16, 14);
  ctx.stroke();

  for (let y = 0; y < BOARD.rows; y++) {
    for (let x = 0; x < BOARD.cols; x++) drawTerrainTile(ctx, x, y);
  }
  drawOverlays(ctx);

  const sorted = game.units.filter((u) => !u.dead).sort((a, b) => a.py - b.py);
  for (const unit of sorted) drawUnit(ctx, unit);
  // plates top-first so an upper unit's name stays readable over the
  // HP bar of the unit standing directly below it
  for (const unit of [...sorted].reverse()) drawUnitPlate(ctx, unit);

  // particles
  for (const p of game.particles) {
    const { cx, cy } = tileCenter(p.x, p.y);
    ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(cx + p.vx * p.age * 34, cy + p.vy * p.age * 34 + p.age * p.age * 60, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // floating combat text
  for (const f of game.floaters) {
    const { cx, cy } = tileCenter(f.x, f.y);
    const rise = f.age * 42;
    ctx.globalAlpha = Math.max(0, 1 - f.age / 1.5);
    ctx.font = '800 19px ' + FONT;
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(0,0,0,0.75)';
    const fy = cy - rise;
    ctx.strokeText(f.text, cx, fy);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, cx, fy);
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  drawTopBar(ctx);
  drawPanel(ctx);
  drawHintBar(ctx);

  if (game.banner && game.bannerAge < 1.6 && game.screen === 'battle') {
    const a = game.bannerAge < 0.25 ? game.bannerAge / 0.25 : Math.max(0, 1 - (game.bannerAge - 0.9) / 0.7);
    ctx.globalAlpha = a;
    text(ctx, game.banner, BOARD.x + BOARD.cols * BOARD.tile / 2, 330, 54, '#ffe9a8', 'center', '800');
    ctx.globalAlpha = 1;
  }

  if (game.screen === 'victory' || game.screen === 'defeat') drawEndScreen(ctx);
  if (game.showHelp) drawHelp(ctx);
}
