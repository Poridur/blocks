import test from 'node:test';
import assert from 'node:assert/strict';
import { SIZE, SHAPES, createBoard, canPlace, place, scoreFor, isGameOver, shapeById, newTray, fullLines, pieceShape, COLOR_COUNT, extraBonus, addScore, TOP_N, bestOf, nextPiece, BIG } from '../src/logic.js';

const fill = (board, cells) => { for (const [r, c] of cells) board[r * SIZE + c] = 1; return board; };

test('10 Punkte pro Feld (5 Felder = 50)', () => {
  const res = place(createBoard(), shapeById('l5a'), 7, 0);
  assert.equal(res.points, 50);
  assert.equal(res.lines, 0);
});

test('Reihen-Bonus wächst mit gleichzeitigen Reihen', () => {
  assert.equal(scoreFor(1, 1), 110);
  assert.equal(scoreFor(1, 2), 310);
  assert.equal(scoreFor(1, 3), 610);
});

test('volle Reihe wird abgeräumt', () => {
  const b = createBoard();
  for (let c = 0; c < 9; c++) b[c] = 1;
  const res = place(b, shapeById('dot'), 0, 9);
  assert.deepEqual(res.rows, [0]);
  assert.equal(res.board.slice(0, SIZE).every((v) => v === 0), true);
  assert.equal(res.points, 10 + 100);
});

test('Reihe und Spalte gleichzeitig, Kreuzungsfeld nur einmal', () => {
  const b = createBoard();
  for (let i = 1; i < SIZE; i++) { b[i] = 1; b[i * SIZE] = 1; }
  const res = place(b, shapeById('dot'), 0, 0);
  assert.equal(res.lines, 2);
  assert.equal(res.clearedCells.length, 19);
  assert.equal(res.points, 10 + 300);
  assert.equal(res.board.every((v) => v === 0), true);
});

test('kein Setzen außerhalb oder auf belegte Felder', () => {
  const b = createBoard();
  assert.equal(canPlace(b, shapeById('i5h'), 0, 6), false);
  assert.equal(canPlace(b, shapeById('i5h'), 0, 5), true);
  b[5] = 1;
  assert.equal(place(b, shapeById('i5h'), 0, 5), null);
});

test('Spielende, wenn kein Teil mehr passt', () => {
  const b = createBoard().map((_, i) => ((Math.floor(i / SIZE) + (i % SIZE)) % 2 ? 1 : 0));
  assert.equal(isGameOver(b, ['i2h', 'o2', null]), true);
  assert.equal(isGameOver(b, ['dot', 'o2', null]), false);
});

test('alle Formen sind normiert und Tray hat 3 gültige Teile', () => {
  for (const s of SHAPES) {
    assert.equal(Math.min(...s.cells.map((c) => c[0])), 0, s.id);
    assert.equal(Math.min(...s.cells.map((c) => c[1])), 0, s.id);
  }
  const tray = newTray();
  assert.equal(tray.length, 3);
  tray.forEach((item) => {
    assert.ok(shapeById(item.id));
    assert.ok(item.color >= 0 && item.color < COLOR_COUNT);
  });
  assert.deepEqual(fullLines(createBoard()), { rows: [], cols: [] });
});

test('Punkte hängen nicht von der Farbe ab (lila 3×3 = 90, roter 3er + Reihe = 130)', () => {
  assert.equal(place(createBoard(), pieceShape({ id: 'o3', color: 5 }), 0, 0).points, 90);
  const b = createBoard();
  for (let c = 3; c < SIZE; c++) b[8 * SIZE + c] = 1;
  const res = place(b, pieceShape({ id: 'i3h', color: 2 }), 8, 0);
  assert.equal(res.points, 130);
  assert.equal(res.board[8 * SIZE], 0);
});

test('Farbe des Teils wird aufs Brett übernommen, alte Spielstände bleiben lesbar', () => {
  const res = place(createBoard(), pieceShape({ id: 'dot', color: 4 }), 0, 0);
  assert.equal(res.board[0], 5);
  assert.equal(pieceShape('i2h').id, 'i2h');
  assert.equal(isGameOver(createBoard(), [{ id: 'o3', color: 1 }, null, null]), false);
});

test('Extra-Boni: Combo steigt um 100 je Zug, leeres Brett +1000, ohne Abräumen nichts', () => {
  assert.equal(extraBonus({ lines: 1, combo: 1, boardEmpty: false }).total, 0);
  assert.equal(extraBonus({ lines: 1, combo: 2, boardEmpty: false }).total, 100);
  assert.equal(extraBonus({ lines: 2, combo: 4, boardEmpty: false }).total, 300);
  assert.equal(extraBonus({ lines: 1, combo: 1, boardEmpty: true }).total, 1000);
  assert.equal(extraBonus({ lines: 0, combo: 5, boardEmpty: true }).total, 0);
});

test('Bestenliste: sortiert, max. 10 Plätze, Platz wird gemeldet', () => {
  let list = [];
  for (let i = 1; i <= 12; i++) list = addScore(list, { score: i * 100 }).list;
  assert.equal(list.length, TOP_N);
  assert.equal(bestOf(list), 1200);
  assert.equal(list.at(-1).score, 300);
  assert.equal(addScore(list, { score: 50 }).rank, 0);
  assert.equal(addScore(list, { score: 1250 }).rank, 1);
  assert.equal(addScore(list, { score: 0 }).rank, 0);
});

// einfacher, reproduzierbarer Zufallsgenerator für Tests
const seeded = (seed) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);

test('Ablage fair: nie zwei 3×3-Blöcke, nie drei große Teile', () => {
  const rng = seeded(42);
  for (let n = 0; n < 5000; n++) {
    const tray = newTray(rng);
    assert.ok(tray.filter((t) => t.id === 'o3').length <= 1);
    assert.ok(tray.filter((t) => BIG.has(t.id)).length <= 2);
  }
});

test('Neues Teil hängt nicht vom Brett ab (keine Rettung durch Einzelsteine)', () => {
  const rng = seeded(7);
  const ids = new Set();
  for (let n = 0; n < 300; n++) ids.add(nextPiece([{ id: 'o3', color: 0 }, null, { id: 'i5h', color: 0 }], rng).id);
  assert.ok(!ids.has('o3'), 'kein zweiter 3×3-Block');
  assert.ok(![...ids].some((id) => BIG.has(id)), 'kein drittes großes Teil');
  assert.ok(ids.size >= 8, 'sonst frei gelost');
});
