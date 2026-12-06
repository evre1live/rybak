// Этап 50в: вечер на базе — дартс, домино, гонка между буями.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dartScore, dartText, DART_R, DART_SECTORS, newDomino, dominoSet, fits, canMove, domPlay, domDraw, domPass, domBot, domPips, raceCourse, raceStart, raceTime } from '../shared/evening.js';
import * as keys from '../client/loc/keys.js';
import * as blue from '../client/loc/blue.js';
import * as cascade from '../client/loc/cascade.js';
import * as mangrove from '../client/loc/mangrove.js';
import * as bay from '../client/loc/bay.js';
import * as lake from '../client/loc/lake.js';
import * as marina from '../client/loc/marina.js';

test('дартс: сектора, утроение, удвоение, яблочко и промах — как на настоящей мишени', () => {
  assert.deepEqual(dartScore(0, 0), { pts: 50, mult: 2, sector: 25, ring: 'bull' });
  assert.equal(dartScore(0.01, 0).pts, 25);
  assert.deepEqual(dartScore(0, 0.05), { pts: 20, mult: 1, sector: 20, ring: 'single' });
  assert.equal(dartScore(0, 0.1).pts, 60, 'тройная двадцатка');
  assert.equal(dartScore(0, 0.165).pts, 40, 'двойная двадцатка');
  assert.equal(dartScore(0, 0.2).pts, 0, 'за удвоением — ноль');
  assert.equal(dartScore(0, 0.3).ring, 'miss');
  // справа (на «трёх часах») — шестёрка, внизу — тройка, слева — одиннадцать
  assert.equal(dartScore(0.05, 0).sector, 6);
  assert.equal(dartScore(0, -0.05).sector, 3);
  assert.equal(dartScore(-0.05, 0).sector, 11);
  // граница двадцатки и единицы — 9° от верха
  const a = (9.5 * Math.PI) / 180;
  assert.equal(dartScore(Math.sin(a) * 0.05, Math.cos(a) * 0.05).sector, 1);
  assert.equal(DART_SECTORS.length, 20);
  assert.equal(new Set(DART_SECTORS).size, 20);
  assert.equal(dartText(dartScore(0, 0.1)), 'Т20');
  assert.equal(dartText(dartScore(0, 0)), 'Яблочко!');
  assert.ok(DART_R.doubleOut < DART_R.board);
});

test('домино: 28 костей, по 7 на руки, у обоих партия одинаковая по общему числу', () => {
  assert.equal(dominoSet().length, 28);
  const g = newDomino(12345);
  const h = newDomino(12345);
  assert.deepEqual(g, h, 'одно число — одна партия');
  assert.equal(g.hands[0].length, 7);
  assert.equal(g.hands[1].length, 7);
  assert.equal(g.pool.length, 14);
  const all = [...g.hands[0], ...g.hands[1], ...g.pool].map((t) => t.join(''));
  assert.equal(new Set(all).size, 28);
  assert.notDeepEqual(newDomino(1).hands, newDomino(2).hands);
});

test('домино: ходы по правилам — к концам, чужой ход, лишний «базар» и пропуск', () => {
  const g = newDomino(7);
  const who = g.turn;
  const t = g.hands[who][0];
  assert.equal(domPlay(g, 1 - who, g.hands[1 - who][0], 'R').ok, false, 'не его ход');
  assert.equal(domPlay(g, who, t, 'R').ok, true);
  assert.deepEqual(g.ends, [t[0], t[1]]);
  // соперник: подходящая кость встаёт к своему концу, неподходящая — нет
  const o = 1 - who;
  const ok = g.hands[o].find((x) => fits(g, x).length);
  const bad = g.hands[o].find((x) => !fits(g, x).length);
  if (bad) assert.equal(domPlay(g, o, bad, 'L').ok, false);
  if (ok) {
    const end = fits(g, ok)[0];
    assert.equal(domPlay(g, o, ok, end).ok, true);
    // концы цепочки и сама цепочка сходятся
    for (let i = 1; i < g.line.length; i++) assert.equal(g.line[i - 1][1], g.line[i][0]);
    assert.equal(g.line[0][0], g.ends[0]);
    assert.equal(g.line[g.line.length - 1][1], g.ends[1]);
  } else {
    assert.equal(domPass(g, o).ok, false, 'базар не пуст — пропускать нельзя');
    assert.equal(domDraw(g, o).ok, true);
  }
});

test('домино: две «руки»-жителя доигрывают партию до конца; очки — по точкам соперника', () => {
  let outs = 0;
  let fish = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const g = newDomino(seed);
    let n = 0;
    while (!g.over && n++ < 500) {
      const r = domBot(g, g.turn);
      assert.ok(r && r.r.ok, `ход жителя по правилам (партия ${seed}): ${JSON.stringify(r)}`);
    }
    assert.ok(g.over, `партия ${seed} закончилась`);
    for (let i = 1; i < g.line.length; i++) assert.equal(g.line[i - 1][1], g.line[i][0], 'цепочка без разрывов');
    if (g.over.why === 'out') {
      outs++;
      assert.equal(g.hands[g.over.winner].length, 0);
      assert.equal(g.over.pts, domPips(g.hands[1 - g.over.winner]));
    } else fish++;
    assert.equal(g.line.length + g.hands[0].length + g.hands[1].length + g.pool.length, 28, 'кости не теряются');
  }
  assert.ok(outs > 30, `чаще выходят все кости: ${outs} из 60 (рыба — ${fish})`);
});

test('гонка: круг от причала через ближние буйки и обратно — на всех локациях, где буйки есть', () => {
  for (const L of [bay, lake, keys, blue, cascade, mangrove, marina]) {
    const m = L.MOORINGS[0];
    const start = raceStart(m);
    assert.ok(L.canSail(start.x, start.z), 'старт — на воде');
    const c = raceCourse(start, L.BUOYS, L.canSail);
    assert.ok(c && c.length >= 3 && c.length <= 5, JSON.stringify(c));
    assert.ok(c[c.length - 1].finish, 'последняя отметка — финиш у старта');
    for (const p of c) assert.ok(L.groundH(p.x, p.z) < -0.8, `буёк на воде: ${JSON.stringify(p)}`);
    // от отметки к отметке — по воде, не через пирс
    const pts = [start, ...c];
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      const d = Math.hypot(b.x - a.x, b.z - a.z);
      for (let k = 0; k <= d; k += 2) {
        const x = a.x + ((b.x - a.x) * k) / d;
        const z = a.z + ((b.z - a.z) * k) / d;
        if (Math.hypot(x - a.x, z - a.z) > 4 && Math.hypot(x - b.x, z - b.z) > 4) assert.ok(L.canSail(x, z), `путь по воде: ${x.toFixed(1)}, ${z.toFixed(1)}`);
      }
    }
  }
  assert.equal(raceCourse({ x: 0, z: 0 }, [[1, 1]]), null, 'буйков мало — гонки нет');
  assert.equal(raceTime(67.43), '1:07,4');
  assert.equal(raceTime(5), '0:05,0');
});
