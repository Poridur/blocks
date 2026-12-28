// Blocks – Copyright (C) 2026 Poridur
// SPDX-License-Identifier: GPL-3.0-or-later

// Reine Spiellogik – ohne DOM, damit sie testbar bleibt.

export const SIZE = 10;

// Punkte: 10 pro gesetztem Feld.
// Reihen-Bonus: 100, 300, 600, 1000 … (100 · n·(n+1)/2) – gängiges Schema, ggf. nachjustieren.
export const POINTS_PER_CELL = 10;
export const LINE_BONUS_BASE = 100;

const H = (n) => Array.from({ length: n }, (_, i) => [0, i]);
const V = (n) => Array.from({ length: n }, (_, i) => [i, 0]);
const SQ = (n) => Array.from({ length: n * n }, (_, i) => [Math.floor(i / n), i % n]);

// Teile-Typen mit Farbe (Index in die Palette) und Gewicht für die Zufallsauswahl.
// Gewichte nach der bewährten Verteilung des Klassikers „1010!“ (2×2 am häufigsten, große L am seltensten),
// nur der 3×3-Block ist halbiert. Summe 41 → z. B. 2×2 ≈ 14,6 %, 3×3 ≈ 2,4 %, großes L je ≈ 2,4 %.
export const SHAPES = [
  { id: 'dot', color: 0, weight: 2, cells: [[0, 0]] },
  { id: 'i2h', color: 1, weight: 2, cells: H(2) },
  { id: 'i2v', color: 1, weight: 2, cells: V(2) },
  { id: 'i3h', color: 2, weight: 2, cells: H(3) },
  { id: 'i3v', color: 2, weight: 2, cells: V(3) },
  { id: 'i4h', color: 3, weight: 3, cells: H(4) },
  { id: 'i4v', color: 3, weight: 3, cells: V(4) },
  { id: 'i5h', color: 4, weight: 3, cells: H(5) },
  { id: 'i5v', color: 4, weight: 3, cells: V(5) },
  { id: 'o2', color: 5, weight: 6, cells: SQ(2) },
  { id: 'o3', color: 6, weight: 1, cells: SQ(3) },
  { id: 'l3a', color: 7, weight: 2, cells: [[0, 0], [1, 0], [1, 1]] },
  { id: 'l3b', color: 7, weight: 2, cells: [[0, 0], [0, 1], [1, 0]] },
  { id: 'l3c', color: 7, weight: 2, cells: [[0, 0], [0, 1], [1, 1]] },
  { id: 'l3d', color: 7, weight: 2, cells: [[0, 1], [1, 0], [1, 1]] },
  { id: 'l5a', color: 8, weight: 1, cells: [[0, 0], [1, 0], [2, 0], [2, 1], [2, 2]] },
  { id: 'l5b', color: 8, weight: 1, cells: [[0, 0], [0, 1], [0, 2], [1, 0], [2, 0]] },
  { id: 'l5c', color: 8, weight: 1, cells: [[0, 0], [0, 1], [0, 2], [1, 2], [2, 2]] },
  { id: 'l5d', color: 8, weight: 1, cells: [[0, 2], [1, 2], [2, 0], [2, 1], [2, 2]] },
];

export const shapeById = (id) => SHAPES.find((s) => s.id === id);

export function shapeSize(shape) {
  let rows = 0, cols = 0;
  for (const [r, c] of shape.cells) { rows = Math.max(rows, r + 1); cols = Math.max(cols, c + 1); }
  return { rows, cols };
}

// Brett: Array(SIZE*SIZE), 0 = leer, sonst Farbindex + 1.
export const createBoard = () => new Array(SIZE * SIZE).fill(0);

export function canPlace(board, shape, row, col) {
  for (const [r, c] of shape.cells) {
    const rr = row + r, cc = col + c;
    if (rr < 0 || cc < 0 || rr >= SIZE || cc >= SIZE) return false;
    if (board[rr * SIZE + cc]) return false;
  }
  return true;
}

export function fitsAnywhere(board, shape) {
  for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) if (canPlace(board, shape, r, c)) return true;
  return false;
}

export function fullLines(board) {
  const rows = [], cols = [];
  for (let i = 0; i < SIZE; i++) {
    let rowFull = true, colFull = true;
    for (let j = 0; j < SIZE; j++) {
      if (!board[i * SIZE + j]) rowFull = false;
      if (!board[j * SIZE + i]) colFull = false;
    }
    if (rowFull) rows.push(i);
    if (colFull) cols.push(i);
  }
  return { rows, cols };
}

// Extra-Boni (in den Einstellungen abschaltbar):
// Combo: jeder weitere Abräum-Zug direkt hintereinander +100 mehr (2. Zug +100, 3. +200 …).
// Leeres Brett: +1000.
export const COMBO_STEP = 100;
export const CLEAR_BOARD_BONUS = 1000;

export function extraBonus({ lines, combo, boardEmpty }) {
  if (!lines) return { combo: 0, clear: 0, total: 0 };
  const c = combo >= 2 ? COMBO_STEP * (combo - 1) : 0;
  const e = boardEmpty ? CLEAR_BOARD_BONUS : 0;
  return { combo: c, clear: e, total: c + e };
}

export const lineBonus = (lines) => (LINE_BONUS_BASE * lines * (lines + 1)) / 2;
export const scoreFor = (cells, lines) => cells * POINTS_PER_CELL + lineBonus(lines);

// Setzt ein Teil, räumt volle Reihen/Spalten ab. Gibt neues Brett + Details zurück.
export function place(board, shape, row, col) {
  if (!canPlace(board, shape, row, col)) return null;
  const next = board.slice();
  for (const [r, c] of shape.cells) next[(row + r) * SIZE + col + c] = shape.color + 1;
  const { rows, cols } = fullLines(next);
  const clearedCells = new Set();
  for (const r of rows) for (let c = 0; c < SIZE; c++) clearedCells.add(r * SIZE + c);
  for (const c of cols) for (let r = 0; r < SIZE; r++) clearedCells.add(r * SIZE + c);
  const before = next.slice();
  for (const i of clearedCells) next[i] = 0;
  const lines = rows.length + cols.length;
  return {
    board: next,
    boardBeforeClear: before,
    rows, cols, lines,
    clearedCells: [...clearedCells],
    points: scoreFor(shape.cells.length, lines),
  };
}

export function randomShape(rng = Math.random) {
  const total = SHAPES.reduce((s, x) => s + x.weight, 0);
  let t = rng() * total;
  for (const s of SHAPES) { t -= s.weight; if (t < 0) return s; }
  return SHAPES[SHAPES.length - 1];
}

export const COLOR_COUNT = 9;

// Die Farbe eines Teils ist zufällig und hängt nicht an der Form.
export const newPiece = (rng = Math.random) => ({ id: randomShape(rng).id, color: Math.floor(rng() * COLOR_COUNT) });

// Faire Auswahl für die Ablage: höchstens ein 3×3-Block und höchstens zwei große Teile gleichzeitig.
// Ob das Teil aufs Brett passt, spielt bewusst keine Rolle – das Spiel soll fordernd bleiben.
export const BIG = new Set(['o3', 'i5h', 'i5v', 'l5a', 'l5b', 'l5c', 'l5d']);
export function nextPiece(tray, rng = Math.random) {
  const others = tray.filter(Boolean);
  for (;;) {
    const p = newPiece(rng);
    if (p.id === 'o3' && others.some((o) => o.id === 'o3')) continue;
    if (BIG.has(p.id) && others.filter((o) => BIG.has(o.id)).length >= 2) continue;
    return p;
  }
}

export function newTray(rng = Math.random) {
  const tray = [null, null, null];
  for (let i = 0; i < 3; i++) tray[i] = nextPiece(tray, rng);
  return tray;
}

// Ablage-Eintrag -> Form mit der Farbe dieses Teils. Ältere Spielstände speicherten nur die ID.
export function pieceShape(item) {
  if (!item) return null;
  if (typeof item === 'string') return shapeById(item);
  return { ...shapeById(item.id), color: item.color };
}

// Spiel ist aus, wenn keines der verbleibenden Teile irgendwo passt.
export function isGameOver(board, tray) {
  const left = tray.filter(Boolean);
  return left.length > 0 && !left.some((item) => fitsAnywhere(board, pieceShape(item)));
}

// ---------- Bestenliste ----------
export const TOP_N = 10;

// Fügt ein Ergebnis ein; gibt neue Liste und Platz (1-basiert, 0 = nicht in den Top 10) zurück.
export function addScore(list, entry) {
  if (!entry.score) return { list, rank: 0 };
  const next = [...list, entry].sort((a, b) => b.score - a.score).slice(0, TOP_N);
  return { list: next, rank: next.indexOf(entry) + 1 };
}

export const bestOf = (list) => (list.length ? list[0].score : 0);
