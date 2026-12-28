// Blocks – Copyright (C) 2026 Poridur
// SPDX-License-Identifier: GPL-3.0-or-later

// Zeichen-Bausteine: Steine und Brett werden einmal vorgerendert (Sprites) und dann nur kopiert.
// Das hält das Spiel auch auf älteren iPads flüssig.

// Edelstein-Palette: lebendig, aber warm und edel (kein Neon).
export const PALETTE = [
  '#d9695f', // Koralle   – 1er
  '#3f73d6', // Saphir    – 2er
  '#cf3f45', // Rubin     – 3er
  '#e8ad35', // Bernstein – 4er
  '#e57f3a', // Kupfer    – 5er
  '#8b5fcf', // Amethyst  – 2×2
  '#23a08e', // Jade      – 3×3
  '#47b4dc', // Aquamarin – kleines L
  '#78b545', // Smaragd   – großes L
];

export const THEME = {
  boardBase: '#0c2219',
  cellTop: '#10291f',
  cellBottom: '#173a2c',
  gold: ['#f3dfa2', '#c9a253', '#8f6a2a', '#e7cc85', '#a27a35'],
};

function mix(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const t = amt < 0 ? 0 : 255, p = Math.abs(amt);
  r = Math.round((t - r) * p + r); g = Math.round((t - g) * p + g); b = Math.round((t - b) * p + b);
  return `rgb(${r},${g},${b})`;
}

// Abgerundetes Rechteck als Pfad (ctx.roundRect gibt es erst ab Safari 16).
export function rr(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function poly(ctx, color, pts) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let k = 2; k < pts.length; k += 2) ctx.lineTo(pts[k], pts[k + 1]);
  ctx.closePath();
  ctx.fill();
}

const tileSprites = new Map();
// Bei Größenänderung (Drehen des iPads) alte Sprites verwerfen, damit der Speicher nicht wächst.
export const clearSprites = () => tileSprites.clear();
export const spriteCount = () => tileSprites.size;

// Ein Stein als Sprite mit Kantenlänge px (Gerätepixel).
export function tileSprite(colorIdx, px) {
  px = Math.max(4, Math.round(px));
  const key = colorIdx + ':' + px;
  if (tileSprites.has(key)) return tileSprites.get(key);
  const cv = document.createElement('canvas');
  cv.width = cv.height = px;
  const c = cv.getContext('2d');
  const base = PALETTE[colorIdx];
  const gap = Math.max(1, px * 0.035);
  const x0 = gap, y0 = gap, s = px - gap * 2, x1 = x0 + s, y1 = y0 + s;
  const rad = s * 0.1;

  // Grundkörper + dunkle Kontur
  rr(c, x0, y0, s, s, rad);
  c.fillStyle = mix(base, -0.5);
  c.fill();
  c.save();
  rr(c, x0 + 0.6, y0 + 0.6, s - 1.2, s - 1.2, rad * 0.9);
  c.clip();

  // Facetten (Licht von oben)
  const b = s * 0.15;
  const ix0 = x0 + b, iy0 = y0 + b, ix1 = x1 - b, iy1 = y1 - b;
  poly(c, mix(base, 0.5), [x0, y0, x1, y0, ix1, iy0, ix0, iy0]);
  poly(c, mix(base, 0.18), [x0, y0, ix0, iy0, ix0, iy1, x0, y1]);
  poly(c, mix(base, -0.2), [x1, y0, x1, y1, ix1, iy1, ix1, iy0]);
  poly(c, mix(base, -0.38), [x0, y1, ix0, iy1, ix1, iy1, x1, y1]);

  // Mittelfläche
  const g = c.createLinearGradient(ix0, iy0, ix1, iy1);
  g.addColorStop(0, mix(base, 0.16));
  g.addColorStop(1, mix(base, -0.06));
  c.fillStyle = g;
  c.fillRect(ix0, iy0, ix1 - ix0, iy1 - iy0);

  // Glanz auf der oberen Hälfte
  const sh = c.createLinearGradient(0, iy0, 0, iy0 + (iy1 - iy0) * 0.55);
  sh.addColorStop(0, 'rgba(255,255,255,0.26)');
  sh.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = sh;
  c.fillRect(ix0, iy0, ix1 - ix0, (iy1 - iy0) * 0.55);

  // feine Lichtkante oben
  c.fillStyle = 'rgba(255,255,255,0.45)';
  c.fillRect(x0 + rad, y0 + 0.6, s - rad * 2, Math.max(1, px * 0.015));
  c.restore();

  tileSprites.set(key, cv);
  return cv;
}

// Brett (Rahmen + leere Felder) als ein Sprite.
export function boardSprite(side, cell, frame, dpr) {
  const W = Math.round((side + frame * 2) * dpr);
  const cv = document.createElement('canvas');
  cv.width = cv.height = W;
  const c = cv.getContext('2d');
  c.scale(dpr, dpr);
  const T = side + frame * 2;

  // Goldrahmen
  const gg = c.createLinearGradient(0, 0, T, T);
  THEME.gold.forEach((col, i) => gg.addColorStop(i / (THEME.gold.length - 1), col));
  rr(c, 0, 0, T, T, frame * 1.4);
  c.fillStyle = gg;
  c.fill();
  // feine Prägelinie im Gold
  c.strokeStyle = 'rgba(255,246,214,0.55)';
  c.lineWidth = 1;
  rr(c, frame * 0.35, frame * 0.35, T - frame * 0.7, T - frame * 0.7, frame);
  c.stroke();
  // dunkle Innenkante
  rr(c, frame - 2, frame - 2, side + 4, side + 4, frame * 0.5);
  c.fillStyle = '#071510';
  c.fill();

  // Spielfläche
  c.fillStyle = THEME.boardBase;
  c.fillRect(frame, frame, side, side);
  const gap = Math.max(1, cell * 0.035);
  for (let r = 0; r < 10; r++) for (let k = 0; k < 10; k++) {
    const x = frame + k * cell + gap, y = frame + r * cell + gap, s = cell - gap * 2;
    const g = c.createLinearGradient(0, y, 0, y + s);
    g.addColorStop(0, THEME.cellTop);
    g.addColorStop(1, THEME.cellBottom);
    rr(c, x, y, s, s, s * 0.1);
    c.fillStyle = g;
    c.fill();
    // Innenschatten oben
    c.fillStyle = 'rgba(0,0,0,0.28)';
    c.fillRect(x + s * 0.1, y, s * 0.8, Math.max(1, s * 0.04));
  }
  // Vignette über der Fläche
  const v = c.createRadialGradient(frame + side / 2, frame + side / 2, side * 0.2, frame + side / 2, frame + side / 2, side * 0.75);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(0,0,0,0.22)');
  c.fillStyle = v;
  c.fillRect(frame, frame, side, side);
  return cv;
}
