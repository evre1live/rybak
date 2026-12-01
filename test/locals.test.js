// Этап 46: распорядок деда Матвея, его путь по базе и заходы рыбалки из часов комнаты.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NODES, EDGES, route, oldmanPlan, sessionCycles, SESSIONS, OLDMAN_LINES } from '../client/oldman.js';
import { clockHours, dayIndex, realAtHour, FISH_BY_ID } from '../shared/data.js';
import { LOCATIONS } from '../shared/locations.js';

test('распорядок деда: ночью дома, утром и днём ловит, в полдень у прилавка, вечером сидит, в дождь под навесом', () => {
  const act = (h, rain = 0) => oldmanPlan(h, rain).act;
  assert.equal(act(23), 'away');
  assert.equal(act(3), 'away');
  assert.equal(act(4.7), 'come');
  assert.equal(act(8), 'fish');
  assert.equal(act(12), 'chat');
  assert.equal(act(15), 'fish');
  assert.equal(act(20.2), 'sit');
  assert.equal(act(20.9), 'leave');
  assert.equal(act(8, 0.8), 'shelter');
  assert.equal(act(23, 0.8), 'away', 'ночью дождь его из дома не выгоняет');
  for (let h = 0; h < 24; h += 0.25) assert.ok(NODES[oldmanPlan(h, 0).at], `место на ${h} ч`);
});

test('путь по базе: от любой точки до любой — по настилам, соседними точками', () => {
  for (const a of Object.keys(NODES))
    for (const b of Object.keys(NODES)) {
      const p = route(a, b);
      assert.equal(p[p.length - 1], b);
      let prev = a;
      for (const k of p) {
        if (k !== prev) assert.ok(EDGES.some(([u, v]) => (u === prev && v === k) || (u === k && v === prev)), `${prev} → ${k}`);
        prev = k;
      }
    }
});

test('часы: сутки и час обратимы на всех локациях', () => {
  for (const L of LOCATIONS)
    for (const T of [0, 333, 1500, 2879, 5000, 99999]) {
      const h = clockHours(T, L.start ?? 8, L.dayShare);
      const d = dayIndex(T, L.start ?? 8, L.dayShare);
      assert.ok(Math.abs(realAtHour(d, h, L.start ?? 8, L.dayShare) - T) < 1e-6, `${L.id} ${T}`);
    }
});

test('заходы рыбалки: одни и те же у всех, идут подряд, рыба — настоящая, не хлам', () => {
  const [h0, h1] = SESSIONS[0];
  const t0 = realAtHour(3, h0);
  const t1 = realAtHour(3, h1);
  const a = sessionCycles('ROOM', 3, 0, t0, t1, 'bay');
  const b = sessionCycles('ROOM', 3, 0, t0, t1, 'bay');
  assert.deepEqual(a, b, 'то же число комнаты и день — то же самое');
  assert.notDeepEqual(sessionCycles('OTHER', 3, 0, t0, t1, 'bay').map((c) => c.c && c.c.sp), a.map((c) => c.c && c.c.sp));
  assert.ok(a.length >= 8 && a.length < 60, `заходов за утро: ${a.length}`);
  for (let i = 0; i < a.length; i++) {
    const c = a[i];
    if (i) assert.equal(c.t0, a[i - 1].t1, 'заходы встык');
    for (let k = 1; k < c.P.length; k++) assert.ok(c.P[k][1] > c.P[k - 1][1], 'фазы по порядку');
    if (c.c) {
      assert.ok(FISH_BY_ID[c.c.sp] && !c.c.junk, `улов ${c.c.sp}`);
      assert.ok(c.c.w > 0);
    }
  }
  assert.ok(a.filter((c) => c.c).length >= a.length * 0.6, 'почти каждый заход — с рыбой');
  assert.ok(a[a.length - 1].t0 < t1, 'последний заход начат до конца сессии');
});

test('реплики деда: у каждого ключа есть текст', () => {
  for (const [k, L] of Object.entries(OLDMAN_LINES)) assert.ok(L.length && L.every((x) => typeof x === 'string' && x.length > 3), k);
});
