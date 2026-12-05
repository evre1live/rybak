// Этап 46: распорядок деда Матвея, его путь по базе и заходы рыбалки из часов комнаты.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NODES, EDGES, route, oldmanPlan, sessionCycles, SESSIONS, OLDMAN_LINES, VOICE_TAPE } from '../client/oldman.js';
import { readFileSync } from 'node:fs';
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

test('голоса жителей: у каждой реплики деда и скупщика бухты есть запись, и в ней те же слова, что над головой', () => {
  const spec = JSON.parse(readFileSync(new URL('../tools/voices.json', import.meta.url), 'utf8'));
  const said = new Map(spec.lines.map((l) => [l.id, l.text.replace(/\[[^\]]*\]/g, '').replace(/\s+/g, ' ').trim()]));
  const want = new Map();
  for (const [k, list] of Object.entries(OLDMAN_LINES)) list.forEach((t, i) => want.set(`oldman-${k}-${i}`, t));
  LOCATIONS.find((l) => l.id === 'bay').vendor.forEach((t, i) => want.set(`vendor-bay-${i}`, t));
  for (const [id, t] of want) assert.equal(said.get(id), t, `запись ${id}`);
  assert.ok(said.has('vendor-bay-hi-0') && said.has('vendor-bay-hi-1'), 'приветствия скупщика');
  assert.equal(said.size, want.size + 2, 'лишних записей нет');
  // опись дорожки: все реплики на месте, идут подряд и не налезают друг на друга
  const segs = Object.entries(VOICE_TAPE);
  if (!segs.length) return; // дорожки ещё нет — реплики идут текстом
  assert.deepEqual(new Set(segs.map(([k]) => k)), new Set(said.keys()));
  let end = 0;
  for (const [k, [at, dur]] of segs.sort((a, b) => a[1][0] - b[1][0])) {
    assert.ok(at >= end && dur > 0.4 && dur < 9, `${k}: ${at} + ${dur}`);
    end = at + dur;
  }
});

test('дед у прилавка рынка: стоит перед прилавком, а не в нём; к нему и под навес идёт, не задевая столбы и угол', async () => {
  const { SHOP } = await import('../client/shopplan.js');
  // прилавок рынка — снаружи окна лавки (scenery.js: buildShack): x1 + 0,2 ± 0,39, по z — середина ± 1,75; столбы навеса
  const cz = (SHOP.z0 + SHOP.z1) / 2;
  const desk = { x0: SHOP.x1 + 0.2 - 0.39, x1: SHOP.x1 + 0.2 + 0.39, z0: cz - 1.75, z1: cz + 1.75 };
  const poles = [
    [SHOP.x1 + 1.94, SHOP.z0 + 0.36],
    [SHOP.x1 + 1.94, SHOP.z1 - 0.36]
  ];
  const R = 0.28; // дед в плечах — с запасом
  const boxDist = (x, z) => Math.hypot(Math.max(desk.x0 - x, 0, x - desk.x1), Math.max(desk.z0 - z, 0, z - desk.z1));
  for (const k of ['vend', 'shel', 'vendN']) assert.ok(boxDist(...NODES[k]) > R, `${k}: до прилавка ${boxDist(...NODES[k]).toFixed(2)} м`);
  for (const [a, b] of EDGES) {
    if (![a, b].some((k) => ['vend', 'shel', 'vendN'].includes(k))) continue;
    const [ax, az] = NODES[a];
    const [bx, bz] = NODES[b];
    for (let t = 0; t <= 1.0001; t += 0.01) {
      const x = ax + (bx - ax) * t;
      const z = az + (bz - az) * t;
      assert.ok(boxDist(x, z) > R, `${a} → ${b}: сквозь прилавок у (${x.toFixed(2)}, ${z.toFixed(2)})`);
      for (const [px, pz] of poles) assert.ok(Math.hypot(x - px, z - pz) > R, `${a} → ${b}: сквозь столб навеса у (${x.toFixed(2)}, ${z.toFixed(2)})`);
    }
  }
});

test('собака деда (этап 52): не сквозь бочки, прилавок и столбы и не с настила в воду', async () => {
  const { dogStep, WALK } = await import('../client/oldman.js');
  const { canStand } = await import('../client/terrain.js');
  // идёт за дедом по всем дорожкам базы: цель — сбоку от него, как в игре (locals.js); шаг — 1/30 с
  const rnd = (() => { let a = 7; return () => ((a = (a * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff); })();
  let x = NODES.mid[0] + 0.9, z = NODES.mid[1] + 0.6;
  assert.ok(canStand(x, z), 'начинает на ногах');
  let bad = 0, moved = 0;
  for (const [a, b] of EDGES) {
    if (a === 'home' || b === 'home') continue; // тропа за краем карты
    for (const [p, q] of [[NODES[a], NODES[b]], [NODES[b], NODES[a]]]) {
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const yaw = Math.atan2(q[0] - p[0], q[1] - p[1]);
      for (let t = 0; t <= len / WALK; t += 1 / 30) {
        const ox = p[0] + ((q[0] - p[0]) * t * WALK) / len, oz = p[1] + ((q[1] - p[1]) * t * WALK) / len;
        const tx = ox + Math.cos(yaw) * 0.9 + Math.sin(yaw) * 0.7, tz = oz - Math.sin(yaw) * 0.9 + Math.cos(yaw) * 0.7;
        const d = Math.hypot(tx - x, tz - z);
        const v = d > 5 ? 4.2 : Math.min(1.5, 0.6 + d * 0.5);
        const [nx, nz] = dogStep(x, z, tx, tz, v, 1 / 30, canStand);
        if (nx !== x || nz !== z) moved++;
        x = nx; z = nz;
        if (!canStand(x, z)) bad++;
      }
    }
  }
  // и подходит «понюхать» к игроку, где бы тот ни стоял, — в том числе к краю пирса и за бочки
  for (let i = 0; i < 400; i++) {
    const px = -14 + rnd() * 20, pz = -27 + rnd() * 43;
    for (let k = 0; k < 90; k++) {
      const tx = px + (x - px) * 0.6, tz = pz + (z - pz) * 0.6;
      [x, z] = dogStep(x, z, tx, tz, 1.5, 1 / 30, canStand);
      if (!canStand(x, z)) bad++;
    }
  }
  assert.ok(moved > 500, `собака ходит (${moved} шагов)`);
  assert.equal(bad, 0, 'ни шагу туда, где нельзя стоять');
});
