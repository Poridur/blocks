// Blocks – Copyright (C) 2026 Poridur
// SPDX-License-Identifier: GPL-3.0-or-later

import { SIZE, pieceShape, nextPiece, shapeSize, extraBonus, addScore, bestOf, canPlace, place, newTray, isGameOver, fitsAnywhere, createBoard } from './logic.js';
import { Sound } from './sound.js';
import './compat.js';
import { PALETTE, tileSprite, boardSprite, clearSprites, spriteCount, rr } from './render.js';

const STORE_KEY = 'blocks.v1';
const PRAISE = { 2: 'Schön!', 3: 'Großartig!', 4: 'Brillant!', 5: 'Meisterhaft!' };

// ---------- Zustand ----------
function freshGame(prev = {}) {
  return {
    board: createBoard(),
    tray: newTray(),
    score: 0,
    scores: prev.scores || [],
    setupDone: prev.setupDone || false,
    games: prev.games || 0,
    sound: prev.sound !== undefined ? prev.sound : true,
    extras: prev.extras !== undefined ? prev.extras : true,
    combo: 0,
    over: false,
  };
}

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(STORE_KEY));
    if (s && Array.isArray(s.board) && s.board.length === SIZE * SIZE && Array.isArray(s.tray)) {
      // Ältere Spielstände: bisherigen Rekord in die Bestenliste übernehmen
      if (!Array.isArray(s.scores)) {
        s.scores = s.best ? [{ score: s.best, date: null, legacy: true }] : [];
        s.setupDone = s.setupDone || !!s.best;
      }
      delete s.best;
      return s;
    }
  } catch {}
  return freshGame();
}
const save = () => localStorage.setItem(STORE_KEY, JSON.stringify(state));

let state = load();
const sound = new Sound(() => state.sound);
const best = () => Math.max(bestOf(state.scores), state.over ? 0 : state.score);

// ---------- DOM ----------
// Drei Ebenen, damit pro Bild möglichst wenig gemalt wird:
// – bg:    Brett mit Rahmen (nur bei Größenänderung)
// – tiles: liegende Steine und Ablage (nur wenn sich etwas ändert, nicht beim Ziehen)
// – game:  gezogenes Teil, Vorschau, Effekte (pro Bild)
const bgCanvas = document.getElementById('bg');
const bgCtx = bgCanvas.getContext('2d');
const tilesCanvas = document.getElementById('tiles');
const tctx = tilesCanvas.getContext('2d');
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
// Eigene Ebene über der ganzen Seite für das gezogene Teil – sonst verschwindet es unter der Kopfzeile.
const liftCanvas = document.getElementById('lift');
const lctx = liftCanvas.getContext('2d');
let liftDrawn = false;
let cur = ctx;            // Ziel-Ebene für drawTile/drawShape
let tilesDirty = true;    // Steine-Ebene neu malen?
let slotKey = '';         // welche Ablage-Plätze gerade von Animationen belegt sind
let scoreShownAt = 0;
const stage = document.getElementById('stage');
const $score = document.getElementById('score');
const $best = document.getElementById('best');
const fmt = (n) => Math.round(n).toLocaleString('de-DE');

let L = null;            // Layout
let drag = null;         // aktuelles Ziehen
let anims = [];          // laufende Animationen
let particles = [];      // Funken beim Abräumen
let shownScore = state.score;
let rafPending = false;

// ---------- Layout ----------
function layout() {
  const dpr = window.devicePixelRatio || 1;
  const W = stage.clientWidth, H = stage.clientHeight;
  for (const cv of [canvas, tilesCanvas, bgCanvas]) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  syncLift(dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  tctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  tilesDirty = true;
  clearSprites();

  const pad = Math.max(18, Math.min(W, H) * 0.04);
  const landscape = W > H * 1.15;
  let side, bx, by, slots;
  if (landscape) {
    side = Math.min(H - pad * 2, (W - pad * 3) / 1.45);
    const trayW = side * 0.4;
    const total = side + pad * 1.6 + trayW;
    bx = (W - total) / 2; by = (H - side) / 2;
    const tx = bx + side + pad * 1.6;
    slots = [0, 1, 2].map((i) => ({ x: tx, y: by + (side / 3) * i, w: trayW, h: side / 3 }));
  } else {
    side = Math.min(W - pad * 2, (H - pad * 2.5) / 1.38);
    const trayH = side * 0.34;
    const total = side + pad * 1.4 + trayH;
    bx = (W - side) / 2; by = Math.max(pad * 0.6, (H - total) / 2);
    const ty = by + side + pad * 1.4;
    slots = [0, 1, 2].map((i) => ({ x: bx + (side / 3) * i, y: ty, w: side / 3, h: trayH }));
  }
  const cell = side / SIZE;
  const frame = Math.max(8, cell * 0.2);
  const trayCell = Math.min(cell * 0.58, (Math.min(slots[0].w, slots[0].h) * 0.86) / 5);
  L = { W, H, side, bx, by, cell, slots, trayCell, frame, dpr };
  window.__L = L; window.__spriteCount = spriteCount; // für automatisierte Tests
  drawBackground();
  draw();
}
// Die obere Ebene nach ihrer tatsächlich angezeigten Größe ausrichten. Beim Drehen meldet iOS
// window.innerWidth/innerHeight teils noch mit alten Werten – dann wäre das Bild verzerrt und
// das gezogene Teil läge unten/seitlich außerhalb des Bildschirms.
function syncLift(dpr = window.devicePixelRatio || 1) {
  const w = Math.round(liftCanvas.clientWidth * dpr), h = Math.round(liftCanvas.clientHeight * dpr);
  if (liftCanvas.width !== w || liftCanvas.height !== h) { liftCanvas.width = w; liftCanvas.height = h; }
  liftDrawn = true;
}
if (window.ResizeObserver) {
  new ResizeObserver(layout).observe(stage);
  new ResizeObserver(() => { syncLift(); requestDraw(); }).observe(liftCanvas);
}
else {
  // ältere Safari-Versionen: auf Fenstergröße und Drehen reagieren
  const relayout = () => setTimeout(layout, 50);
  window.addEventListener('resize', relayout);
  window.addEventListener('orientationchange', relayout);
  setTimeout(layout, 0); // erst zeichnen, wenn das ganze Modul geladen ist
}

// ---------- Zeichnen ----------
function drawTile(x, y, s, colorIdx, alpha = 1, scale = 1) {
  // Nur zwei Sprite-Größen (Brett und Ablage); Zwischengrößen werden beim Kopieren skaliert.
  const base = s * scale > (L.cell + L.trayCell) / 2 ? L.cell : L.trayCell;
  const spr = tileSprite(colorIdx, base * L.dpr);
  const d = s * scale;
  cur.globalAlpha = alpha;
  cur.drawImage(spr, x + (s - d) / 2, y + (s - d) / 2, d, d);
  cur.globalAlpha = 1;
}

function drawShape(shape, x, y, s, alpha = 1, scale = 1) {
  for (const [r, c] of shape.cells) drawTile(x + c * s, y + r * s, s, shape.color, alpha, scale);
}

function drawBackground() {
  const { bx, by, side, cell, frame, dpr } = L;
  bgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  bgCtx.clearRect(0, 0, L.W, L.H);
  bgCtx.save();
  bgCtx.shadowColor = 'rgba(0,0,0,0.45)';
  bgCtx.shadowBlur = cell * 0.8;
  bgCtx.shadowOffsetY = cell * 0.25;
  bgCtx.fillStyle = '#000';
  rr(bgCtx, bx - frame, by - frame, side + frame * 2, side + frame * 2, frame * 1.4);
  bgCtx.fill();
  bgCtx.restore();
  bgCtx.drawImage(boardSprite(side, cell, frame, dpr), bx - frame, by - frame, side + frame * 2, side + frame * 2);
}

// Steine-Ebene: liegende Steine und Ablage. Wird beim Ziehen nicht neu gemalt.
function drawTiles() {
  const { bx, by, cell } = L;
  cur = tctx;
  tctx.clearRect(0, 0, L.W, L.H);
  for (let i = 0; i < SIZE * SIZE; i++) {
    const v = state.board[i];
    if (v) drawTile(bx + (i % SIZE) * cell, by + Math.floor(i / SIZE) * cell, cell, v - 1);
  }
  drawTray();
  cur = ctx;
}

// Vorschau beim Ziehen (auf der obersten Ebene).
function drawGhost() {
  const g = drag ? drag.ghost : null;
  if (!g) return;
  const { bx, by, side, cell } = L;
  if (g.rows.length || g.cols.length) {
    // Reihen, die verschwinden würden, leuchten; ihre Steine nehmen die Farbe des Teils an.
    ctx.fillStyle = 'rgba(255,236,180,0.24)';
    for (const r of g.rows) ctx.fillRect(bx, by + r * cell, side, cell);
    for (const c of g.cols) ctx.fillRect(bx + c * cell, by, cell, side);
    for (let i = 0; i < SIZE * SIZE; i++) {
      if (!state.board[i]) continue;
      const r = Math.floor(i / SIZE), c = i % SIZE;
      if (g.rows.includes(r) || g.cols.includes(c)) drawTile(bx + c * cell, by + r * cell, cell, drag.shape.color);
    }
  }
  drawShape(drag.shape, bx + g.col * cell, by + g.row * cell, cell, 0.42);
}

// Ob ein Ablage-Teil noch passt, wird nur neu berechnet, wenn sich Brett oder Teil geändert haben.
const fitsCache = [];
function trayFits(i, shape) {
  const c = fitsCache[i];
  if (c && c.board === state.board && c.item === state.tray[i]) return c.fits;
  const fits = fitsAnywhere(state.board, shape);
  fitsCache[i] = { board: state.board, item: state.tray[i], fits };
  return fits;
}

function trayPos(i, shape) {
  const sl = L.slots[i], s = L.trayCell, sz = shapeSize(shape);
  return { x: sl.x + (sl.w - sz.cols * s) / 2, y: sl.y + (sl.h - sz.rows * s) / 2, s };
}

function drawTray() {
  state.tray.forEach((id, i) => {
    if (!id || (drag && drag.slot === i) || anims.some((a) => a.slot === i)) return;
    const shape = pieceShape(id);
    const p = trayPos(i, shape);
    drawShape(shape, p.x, p.y, p.s, trayFits(i, shape) ? 1 : 0.28);
  });
}

function shapeImage(shape) {
  const s = L.cell, sz = shapeSize(shape), pad = s * 0.6, dpr = L.dpr;
  const w = sz.cols * s + pad * 2, h = sz.rows * s + pad * 2;
  const cv = document.createElement('canvas');
  cv.width = Math.ceil(w * dpr); cv.height = Math.ceil(h * dpr);
  const c = cv.getContext('2d');
  c.scale(dpr, dpr);
  c.shadowColor = 'rgba(0,0,0,0.45)'; c.shadowBlur = 18; c.shadowOffsetY = 10;
  const spr = tileSprite(shape.color, s * dpr);
  for (const [r, k] of shape.cells) c.drawImage(spr, pad + k * s, pad + r * s, s, s);
  return { cv, pad, w, h };
}

// Lage des gezogenen Teils. Es wächst beim Anheben auf Brettgröße, und zwar um den Anfasspunkt herum:
// Die Stelle des Teils, die man berührt hat, bleibt immer genau unter dem Finger.
function dragPos(d = drag, now = performance.now()) {
  const sz = shapeSize(d.shape);
  const k = ease(Math.min(1, (now - d.t0) / 150));
  const s = d.fromS + (L.cell - d.fromS) * k;
  return { x: d.px - d.relX * sz.cols * s, y: d.py - d.relY * sz.rows * s, s };
}

function draw() {
  rafPending = false;
  if (!L) return;
  const now = performance.now();
  // Abgelaufene Animationen zuerst entfernen – sonst blenden sie im letzten Bild noch Steine aus,
  // und danach wird nicht mehr gezeichnet (Teil bliebe unsichtbar).
  anims = anims.filter((a) => now - a.start < a.dur + (a.delay || 0));
  // Steine-Ebene nur neu malen, wenn sich etwas geändert hat – bei Ablage-Animationen nur zu Beginn und Ende.
  let key = '';
  for (const a of anims) if (a.slot !== undefined) key += a.slot;
  if (tilesDirty || key !== slotKey) { drawTiles(); tilesDirty = false; slotKey = key; }
  const lifting = drag && now - drag.t0 < 200;
  if (lifting) updateGhost();
  ctx.clearRect(0, 0, L.W, L.H);
  drawGhost();

  const progress = (a) => Math.min(1, Math.max(0, (now - a.start - (a.delay || 0)) / a.dur));
  let liftAnims = false;
  for (const a of anims) { if (a.lift) liftAnims = true; else a.draw(progress(a), now); }
  drawParticles(now);

  // Obere Ebene (über der Kopfzeile): gezogenes Teil und Punkte-Texte.
  if (liftDrawn || drag || liftAnims) {
    if (drag) syncLift(L.dpr);
    const r = canvas.getBoundingClientRect(), lr = liftCanvas.getBoundingClientRect();
    lctx.setTransform(L.dpr, 0, 0, L.dpr, 0, 0);
    lctx.clearRect(0, 0, liftCanvas.width, liftCanvas.height);
    lctx.translate(r.left - lr.left, r.top - lr.top); // Spielfeld-Koordinaten wie auf den anderen Ebenen
    liftDrawn = false;
    for (const a of anims) if (a.lift) { a.draw(progress(a), now, lctx); liftDrawn = true; }
    if (drag) {
      // Teil samt Schatten wurde beim Anheben einmal vorgerendert; hier nur noch kopieren.
      const p = dragPos(drag, now);
      const img = drag.img, k2 = p.s / L.cell;
      lctx.drawImage(img.cv, p.x - img.pad * k2, p.y - img.pad * k2, img.w * k2, img.h * k2);
      liftDrawn = true;
    }
  }

  // Punkteanzeige zählt sanft hoch – die Zahl wird höchstens alle 60 ms neu gesetzt (spart Neuberechnungen der Seite).
  if (shownScore !== state.score && now - scoreShownAt >= 60) {
    const diff = state.score - shownScore;
    shownScore = Math.abs(diff) < 4 ? state.score : shownScore + diff * 0.35;
    $score.textContent = fmt(shownScore);
    scoreShownAt = now;
  }
  const b = fmt(best());
  if ($best.textContent !== b) $best.textContent = b;

  // Nur weiterzeichnen, solange sich etwas bewegt; beim Ziehen sorgt jede Fingerbewegung für ein neues Bild.
  if (anims.length || particles.length || lifting || shownScore !== state.score) requestDraw();
}

function requestDraw() {
  if (!rafPending) { rafPending = true; requestAnimationFrame(draw); }
}

// ---------- Animationen ----------
const ease = (t) => 1 - Math.pow(1 - t, 3);

function animReturn(slot, shape, from) {
  const to = trayPos(slot, shape);
  anims.push({
    slot, start: performance.now(), dur: 200,
    draw: (t) => {
      const e = ease(t);
      drawShape(shape, from.x + (to.x - from.x) * e, from.y + (to.y - from.y) * e, from.s + (to.s - from.s) * e);
    },
  });
}

function animClear(res, colorIdx, centerRow, centerCol) {
  const { bx, by, cell } = L;
  const start = performance.now();
  for (const i of res.clearedCells) {
    const r = Math.floor(i / SIZE), c = i % SIZE;
    const delay = Math.hypot(r - centerRow, c - centerCol) * 24;
    anims.push({
      start, delay, dur: 280, // vor dem Start (t=0) steht der Stein noch voll da
      draw: (t) => {
        if (t <= 0) return drawTile(bx + c * cell, by + r * cell, cell, colorIdx);
        drawTile(bx + c * cell, by + r * cell, cell, colorIdx, 1 - t, 1 + 0.25 * t);
        // weißer Blitz
        ctx.fillStyle = `rgba(255,250,230,${0.6 * (1 - t)})`;
        ctx.fillRect(bx + c * cell, by + r * cell, cell, cell);
      },
    });
    setTimeout(() => burst(bx + (c + 0.5) * cell, by + (r + 0.5) * cell, colorIdx), delay);
  }
}

function burst(x, y, colorIdx) {
  const now = performance.now();
  for (let k = 0; k < 2; k++) {
    const a = Math.random() * Math.PI * 2, v = (0.08 + Math.random() * 0.18) * L.cell / 16;
    particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - L.cell * 0.006, t0: now, life: 500 + Math.random() * 300,
      size: L.cell * (0.1 + Math.random() * 0.12), color: Math.random() < 0.4 ? '#f6dc95' : PALETTE[colorIdx],
    });
  }
  requestDraw();
}

function drawParticles(now) {
  particles = particles.filter((p) => now - p.t0 < p.life);
  for (const p of particles) {
    const t = now - p.t0, k = t / p.life;
    const x = p.x + p.vx * t, y = p.y + p.vy * t + 0.0009 * L.cell / 16 * t * t;
    ctx.globalAlpha = 1 - k;
    ctx.fillStyle = p.color;
    const s = p.size * (1 - k * 0.5);
    ctx.fillRect(x - s / 2, y - s / 2, s, s);
  }
  ctx.globalAlpha = 1;
}

// Neues Teil in der Ablage wächst sanft heran.
function animAppear(slot) {
  const shape = pieceShape(state.tray[slot]);
  anims.push({
    slot, start: performance.now(), dur: 220,
    draw: (t) => {
      const p = trayPos(slot, shape), e = ease(t), sz = shapeSize(shape);
      const s = p.s * (0.4 + 0.6 * e);
      drawShape(shape, p.x + (sz.cols * (p.s - s)) / 2, p.y + (sz.rows * (p.s - s)) / 2, s, e);
    },
  });
}

function animPlaced(shape, row, col) {
  const { bx, by, cell } = L;
  // Der vergrößerte Stein liegt über dem schon gemalten – die Steine-Ebene muss dafür nicht neu gezeichnet werden.
  anims.push({
    start: performance.now(), dur: 180,
    draw: (t) => {
      const sc = 1.1 - 0.1 * ease(t);
      for (const [r, c] of shape.cells) {
        if (!state.board[(row + r) * SIZE + col + c]) continue;
        drawTile(bx + (col + c) * cell, by + (row + r) * cell, cell, shape.color, 1, sc);
      }
    },
  });
}

// Text wird einmal samt Schatten vorgerendert und dann nur noch als Bild skaliert und eingeblendet.
function animText(text, x, y, size, { color = '#fff8e6', font = 'Avenir Next, system-ui, sans-serif', weight = 700, dur = 900, rise = 1 } = {}) {
  const dpr = L.dpr, f = `${weight} ${size}px ${font}`;
  ctx.font = f;
  const w = Math.ceil(ctx.measureText(text).width + size * 0.4), h = Math.ceil(size * 1.5);
  const cv = document.createElement('canvas');
  cv.width = Math.ceil(w * dpr); cv.height = Math.ceil(h * dpr);
  const c = cv.getContext('2d');
  c.scale(dpr, dpr);
  c.font = f; c.textAlign = 'center'; c.textBaseline = 'middle';
  // günstiger Schatten: Text versetzt dunkel darunter statt Weichzeichner
  c.fillStyle = 'rgba(0,0,0,0.55)';
  c.fillText(text, w / 2, h / 2 + size * 0.06);
  c.fillStyle = color;
  c.fillText(text, w / 2, h / 2);
  // Auf der oberen Ebene, damit Punkte aus der obersten Reihe nicht unter der Kopfzeile verschwinden.
  anims.push({
    start: performance.now(), dur, lift: true,
    draw: (t, now, g) => {
      const sc = t < 0.15 ? 0.6 + (t / 0.15) * 0.4 : 1;
      const ty = y - ease(t) * L.cell * rise;
      g.globalAlpha = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
      g.drawImage(cv, x - (w * sc) / 2, ty - (h * sc) / 2, w * sc, h * sc);
      g.globalAlpha = 1;
    },
  });
}

// ---------- Eingabe ----------
function hitSlot(x, y) {
  return L.slots.findIndex((s) => x >= s.x && x <= s.x + s.w && y >= s.y - L.cell * 0.4 && y <= s.y + s.h + L.cell * 0.4);
}

function updateGhost() {
  const p = dragPos();
  const col = Math.round((p.x - L.bx) / L.cell);
  const row = Math.round((p.y - L.by) / L.cell);
  if (canPlace(state.board, drag.shape, row, col)) {
    if (!drag.ghost || drag.ghost.row !== row || drag.ghost.col !== col) {
      const res = place(state.board, drag.shape, row, col);
      drag.ghost = { row, col, rows: res.rows, cols: res.cols };
    }
  } else drag.ghost = null;
}

// Eingabe: Pointer-Events, auf älteren iPads (vor iOS 13) Touch- bzw. Maus-Events.
function startDrag(clientX, clientY, id, touch) {
  sound.unlock();
  if (drag || state.over) return false;
  const rect = canvas.getBoundingClientRect();
  const x = clientX - rect.left, y = clientY - rect.top;
  const slot = hitSlot(x, y);
  if (slot < 0 || !state.tray[slot]) return false;
  const shape = pieceShape(state.tray[slot]);
  const tp = trayPos(slot, shape), sz = shapeSize(shape);
  const clamp01 = (v) => Math.min(1, Math.max(0, v));
  drag = {
    slot, shape, px: x, py: y, touch, id, t0: performance.now(), fromS: L.trayCell,
    // Anfasspunkt relativ zum Teil (0…1), damit es beim Anheben nicht wegspringt
    relX: clamp01((x - tp.x) / (sz.cols * tp.s)),
    relY: clamp01((y - tp.y) / (sz.rows * tp.s)),
  };
  drag.img = shapeImage(drag.shape);
  tilesDirty = true;
  updateGhost();
  sound.pick();
  requestDraw();
  return true;
}

function moveDrag(clientX, clientY, id) {
  if (!drag || id !== drag.id) return;
  const rect = canvas.getBoundingClientRect();
  drag.px = clientX - rect.left; drag.py = clientY - rect.top;
  updateGhost();
  requestDraw();
}

function endDrag(id, dropped) {
  if (!drag || id !== drag.id) return;
  const d = drag;
  drag = null;
  tilesDirty = true;
  if (d.ghost && dropped) commit(d.slot, d.shape, d.ghost.row, d.ghost.col);
  else {
    animReturn(d.slot, d.shape, dragPos(d));
    sound.fail();
  }
  requestDraw();
}

if (window.PointerEvent) {
  canvas.addEventListener('pointerdown', (e) => {
    if (startDrag(e.clientX, e.clientY, e.pointerId, e.pointerType !== 'mouse')) canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => moveDrag(e.clientX, e.clientY, e.pointerId));
  canvas.addEventListener('pointerup', (e) => endDrag(e.pointerId, true));
  canvas.addEventListener('pointercancel', (e) => endDrag(e.pointerId, false));
} else {
  const findTouch = (list, id) => Array.prototype.find.call(list, (t) => t.identifier === id);
  canvas.addEventListener('touchstart', (e) => {
    const t = e.changedTouches[0];
    if (startDrag(t.clientX, t.clientY, 't' + t.identifier, true)) e.preventDefault();
  }, { passive: false });
  canvas.addEventListener('touchmove', (e) => {
    if (!drag) return;
    e.preventDefault();
    const t = findTouch(e.changedTouches, +String(drag.id).slice(1));
    if (t) moveDrag(t.clientX, t.clientY, drag.id);
  }, { passive: false });
  canvas.addEventListener('touchend', (e) => {
    if (drag && findTouch(e.changedTouches, +String(drag.id).slice(1))) endDrag(drag.id, true);
  });
  canvas.addEventListener('touchcancel', () => { if (drag) endDrag(drag.id, false); });
  canvas.addEventListener('mousedown', (e) => startDrag(e.clientX, e.clientY, 'm', false));
  window.addEventListener('mousemove', (e) => moveDrag(e.clientX, e.clientY, 'm'));
  window.addEventListener('mouseup', () => endDrag('m', true));
}

// ---------- Spielzug ----------
function commit(slot, shape, row, col) {
  const res = place(state.board, shape, row, col);
  if (!res) return;
  state.board = res.board;
  tilesDirty = true;
  state.combo = res.lines ? (state.combo || 0) + 1 : 0;
  const bonus = state.extras !== false
    ? extraBonus({ lines: res.lines, combo: state.combo, boardEmpty: res.board.every((v) => !v) })
    : { combo: 0, clear: 0, total: 0 };
  state.score += res.points + bonus.total;
  // Sofort ein neues Teil nachlegen – es liegen immer drei Teile bereit.
  state.tray[slot] = null;
  state.tray[slot] = nextPiece(state.tray);
  animAppear(slot);

  const sz = shapeSize(shape);
  const cx = Math.min(Math.max(L.bx + (col + sz.cols / 2) * L.cell, L.bx + L.cell * 1.5), L.bx + L.side - L.cell * 1.5);
  const cy = L.by + (row + sz.rows / 2) * L.cell;
  animPlaced(shape, row, col);
  if (res.lines) {
    animClear(res, shape.color, row + sz.rows / 2, col + sz.cols / 2);
    sound.clear(res.lines);
    const praise = PRAISE[Math.min(res.lines, 5)];
    if (praise) animText(praise, L.bx + L.side / 2, L.by + L.side / 2, L.cell * 1.05,
      { color: '#f3d98e', font: 'Baskerville, Georgia, serif', weight: 'italic 600', dur: 1300, rise: 0.6 });
  } else sound.place();
  if (bonus.clear) animText(`Brett leer!  +${fmt(bonus.clear)}`, L.bx + L.side / 2, L.by + L.side * 0.66, L.cell * 0.7,
    { color: '#f6dc95', dur: 1600, rise: 0.4 });
  if (bonus.combo) animText(`Combo ×${state.combo}  +${fmt(bonus.combo)}`, L.bx + L.side / 2, L.by + L.side * 0.36, L.cell * 0.62,
    { color: '#bfe6d2', dur: 1300, rise: 0.5 });
  animText(`+${fmt(res.points)}`, cx, cy, L.cell * (res.lines ? 0.8 : 0.6), { color: res.lines ? '#f6dc95' : '#fff8e6' });
  $score.parentElement.classList.remove('bump'); void $score.offsetWidth; $score.parentElement.classList.add('bump');

  if (isGameOver(state.board, state.tray)) {
    state.over = true;
    state.games = (state.games || 0) + 1;
    recordScore();
    setTimeout(showGameOver, 800);
  }
  save();
}

// ---------- Bestenliste ----------
let lastRank = 0;
function recordScore() {
  const entry = { score: state.score, date: Date.now() };
  const res = addScore(state.scores, entry);
  state.scores = res.list;
  lastRank = res.rank;
  state.lastEntry = res.rank ? entry.date : null;
}

const $scores = document.getElementById('scores');
function showScores() {
  const ol = document.getElementById('score-list');
  ol.innerHTML = '';
  const dateFmt = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
  for (let i = 0; i < 10; i++) {
    const e = state.scores[i];
    const li = document.createElement('li');
    if (e && state.lastEntry && e.date === state.lastEntry) li.className = 'latest';
    const rank = document.createElement('span'); rank.className = 'rank'; rank.textContent = i + 1;
    const pts = document.createElement('span'); pts.className = 'pts'; pts.textContent = e ? fmt(e.score) : '–';
    const date = document.createElement('span'); date.className = 'date';
    date.textContent = !e ? '' : e.legacy ? 'übernommen' : dateFmt.format(e.date);
    li.append(rank, pts, date);
    ol.append(li);
  }
  $scores.showModal();
}
document.getElementById('btn-scores').addEventListener('click', showScores);

// ---------- Dialoge ----------
const $menu = document.getElementById('menu');
const $over = document.getElementById('over');
const $confirm = document.getElementById('confirm');
const $welcome = document.getElementById('welcome');

function showGameOver() {
  sound.over();
  document.getElementById('final-score').textContent = fmt(state.score);
  const isRecord = lastRank === 1;
  document.getElementById('final-best').textContent = isRecord ? 'Neuer Rekord!'
    : lastRank ? `Platz ${lastRank} der Bestenliste` : `Rekord ${fmt(best())}`;
  $over.classList.toggle('record', isRecord);
  $over.showModal();
}

function newGame() {
  state = freshGame(state);
  shownScore = 0;
  $score.textContent = '0';
  anims = []; particles = [];
  tilesDirty = true;
  save();
  requestDraw();
}

$over.addEventListener('close', newGame);

document.getElementById('btn-new').addEventListener('click', () => {
  if (state.score === 0 && !state.over) return newGame();
  $confirm.returnValue = '';
  $confirm.showModal();
});
$confirm.addEventListener('close', () => {
  if ($confirm.returnValue !== 'ok') return;
  if (!state.over) recordScore(); // abgebrochene Partie zählt auch für die Bestenliste
  newGame();
});

document.getElementById('btn-menu').addEventListener('click', () => {
  document.getElementById('sound-toggle').checked = state.sound;
  document.getElementById('extras-toggle').checked = state.extras !== false;
  updater.refreshVersion();
  document.getElementById('stats').textContent = `Gespielte Partien: ${state.games || 0}`;
  $menu.returnValue = '';
  $menu.showModal();
});
const $confirmReset = document.getElementById('confirm-reset');
$menu.addEventListener('close', () => {
  if ($menu.returnValue === 'reset-scores') {
    $confirmReset.returnValue = '';
    $confirmReset.showModal();
    return;
  }
  if ($menu.returnValue !== 'save') return;
  state.sound = document.getElementById('sound-toggle').checked;
  state.extras = document.getElementById('extras-toggle').checked;
  save();
});

// Bestenliste löschen – die laufende Partie zählt danach wie gewohnt.
$confirmReset.addEventListener('close', () => {
  if ($confirmReset.returnValue !== 'ok') return;
  state.scores = [];
  state.lastEntry = null;
  save();
  requestDraw(); // Rekordanzeige aktualisieren
});

// Erster Start: einmalig einen bisherigen Highscore übernehmen.
$welcome.addEventListener('close', () => {
  const v = parseInt(document.getElementById('legacy-input').value.replace(/\D/g, ''), 10);
  if ($welcome.returnValue === 'ok' && v > 0) state.scores = addScore(state.scores, { score: v, date: null, legacy: true }).list;
  state.setupDone = true;
  save();
  requestDraw();
});
if (!state.setupDone) setTimeout(() => $welcome.showModal(), 200);

// iOS: Doppeltipp-Zoom und Pinch verhindern
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('dblclick', (e) => e.preventDefault());

$score.textContent = fmt(state.score);
if (state.over) setTimeout(showGameOver, 300);

// ---------- Offline & Updates ----------
const updater = createUpdater();

function createUpdater() {
  const $ver = document.getElementById('app-version');
  const $btn = document.getElementById('btn-update');
  const $msg = document.getElementById('update-msg');
  const canSW = 'serviceWorker' in navigator && (location.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(location.hostname));
  // updateViaCache 'all': Der Browser holt sw.js nicht bei jedem Start neu.
  const ready = canSW ? navigator.serviceWorker.register('sw.js', { updateViaCache: 'all' }).then(() => navigator.serviceWorker.ready) : null;

  async function ask(type) {
    if (!ready) return { status: 'unsupported' };
    const reg = await ready;
    return new Promise((resolve) => {
      const ch = new MessageChannel();
      ch.port1.onmessage = (e) => resolve(e.data);
      reg.active.postMessage({ type }, [ch.port2]);
      setTimeout(() => resolve({ status: 'timeout' }), 30000);
    });
  }

  async function refreshVersion() {
    try {
      const v = await (await fetch('version.json')).json();
      $ver.textContent = `Version ${v.version}`;
    } catch { $ver.textContent = 'Version unbekannt'; }
  }

  $btn.addEventListener('click', async (e) => {
    e.preventDefault();
    if ($btn.dataset.reload) return location.reload();
    $btn.disabled = true;
    $msg.textContent = 'Suche nach Updates …';
    const r = await ask('update');
    $btn.disabled = false;
    if (r.status === 'updated') {
      $msg.textContent = `Version ${r.version} ist installiert.`;
      $btn.textContent = 'Jetzt neu starten';
      $btn.dataset.reload = '1';
    } else if (r.status === 'current') $msg.textContent = 'Du hast bereits die neueste Version.';
    else if (r.status === 'offline') $msg.textContent = 'Keine Internetverbindung.';
    else if (r.status === 'unsupported') $msg.textContent = 'Updates gehen nur in der installierten App.';
    else $msg.textContent = 'Update fehlgeschlagen, bitte später erneut versuchen.';
  });

  return { refreshVersion };
}
