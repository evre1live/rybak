// Этап 56: рыбаки в лодках на шести локациях — распорядок, кто они, где ночуют и ловят, пути по воде, улов и реплики.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { FISHERS, FISHER_DAY, FISHER_SESSIONS, FISHER_LINES, fisherPlan, fisherLines, legEnds } from '../client/fishers.js';
import { sessionCycles } from '../client/oldman.js';
import { ITEMS, FISH_BY_ID } from '../shared/data.js';
import { LOCATIONS } from '../shared/locations.js';

test('распорядок рыбака: ночью дома, на рассвете выходит, ловит на двух местах, к вечеру возвращается', () => {
  const p = (h) => fisherPlan(h);
  assert.equal(p(2).act, 'away');
  assert.equal(p(23).act, 'away');
  assert.equal(p(4.9).act, 'ready');
  assert.deepEqual([p(5.4).act, p(5.4).leg], ['go', 0]);
  assert.ok(p(5.4).u > 0 && p(5.4).u < 1);
  assert.deepEqual([p(8).act, p(8).sess], ['fish', 0]);
  assert.deepEqual([p(11.4).act, p(11.4).leg], ['go', 1]);
  assert.deepEqual([p(15).act, p(15).sess], ['fish', 1]);
  assert.deepEqual([p(19.2).act, p(19.2).leg], ['go', 2]);
  assert.equal(p(20).act, 'away');
  // переходы непрерывны: доля пути растёт от 0 до 1 за свой отрезок
  for (const [i, [h0, act]] of FISHER_DAY.entries()) {
    if (act !== 'go') continue;
    const h1 = FISHER_DAY[i + 1][0];
    assert.ok(Math.abs(p(h0 + 1e-6).u) < 1e-3 && Math.abs(p(h1 - 1e-6).u - 1) < 1e-3, `переход с ${h0} до ${h1}`);
  }
  // ловит ровно между переходами
  assert.deepEqual(FISHER_SESSIONS, [[5.8, 11.15], [11.8, 19.0]]);
  // концы переходов: дом → место 0 → место 1 → дом
  const d = FISHERS.lake[0];
  assert.deepEqual(legEnds(d, 0), [d.home, d.spots[0]]);
  assert.deepEqual(legEnds(d, 1), [d.spots[0], d.spots[1]]);
  assert.deepEqual(legEnds(d, 2), [d.spots[1], d.home]);
});

test('на каждой локации, кроме бухты, свой рыбак — свой житель (не герой игры) со своей снастью, разные жители', () => {
  const man = JSON.parse(readFileSync(new URL('../public/models/manifest.json', import.meta.url), 'utf8'));
  // этап 60: рыбаки — свои жители с лицами (npc-*): игроку не предлагаются, двойника своего героя на воде нет
  const heroes = new Map(man.heroes.filter((h) => h.npc).map((h) => [h.id, h]));
  const playable = new Set(man.heroes.filter((h) => !h.npc).map((h) => h.name));
  const seen = new Set();
  for (const L of LOCATIONS) {
    const list = FISHERS[L.id] || [];
    if (L.id === 'bay') {
      assert.equal(list.length, 0, 'в бухте вместо рыбака в лодке — дед Матвей');
      continue;
    }
    assert.ok(list.length >= 1, `${L.id}: есть рыбак`);
    for (const d of list) {
      const h = heroes.get(d.hero);
      assert.ok(h, `${d.id}: житель ${d.hero} есть в игре`);
      assert.equal(d.name, h.name, `${d.id}: зовут как в списке моделей`);
      assert.ok(!playable.has(d.name), `${d.id}: имя не совпадает с героем игрока`);
      assert.ok(h.clips.includes('idle') && h.clips.includes('walk'), `${d.id}: стойка и шаг`);
      assert.ok(!seen.has(d.hero), `${d.hero} — только на одной локации`);
      seen.add(d.hero);
      assert.equal(ITEMS[d.rod].cat, 'rod');
      assert.equal(ITEMS[d.reel].cat, 'reel');
      assert.equal(ITEMS[d.line].cat, 'line');
      assert.equal(ITEMS[d.fl].cat, 'float');
      assert.equal(ITEMS[d.bait].cat, 'tackle', `${d.id}: наживка`);
      assert.equal(d.spots.length, 2);
      for (const k of ['hi', 'caught', 'small', 'lost', 'trophy', 'praise', 'lore']) assert.ok(fisherLines(d, k).length && fisherLines(d, k).every((t) => typeof t === 'string' && t.length > 3), `${d.id}: реплики ${k}`);
    }
  }
});

test('места рыбаков: лодка помещается и дома, и на якоре; до причалов игроков далеко; поплавок на глубине; рыба есть; пути по воде', () => {
  const script = new URL('./fishers-place.mjs', import.meta.url).pathname;
  for (const loc of Object.keys(FISHERS)) {
    const res = JSON.parse(execFileSync(process.execPath, [script, loc], { encoding: 'utf8', cwd: new URL('..', import.meta.url).pathname }));
    for (const r of res) {
      const id = `${loc}/${r.id}`;
      assert.ok(r.home.fits, `${id}: лодка у дома помещается`);
      assert.ok(r.home.moor >= 9, `${id}: дом не у причала игроков (${r.home.moor.toFixed(1)} м)`);
      assert.ok(r.home.deck >= 3, `${id}: лодка у дома не в настиле (${r.home.deck.toFixed(1)} м)`);
      for (const [i, s] of r.spots.entries()) {
        assert.ok(s.fits, `${id}, место ${i}: лодка на якоре помещается`);
        assert.ok(s.moor >= 40 && s.deck >= 35, `${id}, место ${i}: далеко от причалов (${s.moor.toFixed(0)} м) и настилов (${s.deck.toFixed(0)} м)`);
        assert.equal(s.shallow, 0, `${id}, место ${i}: поплавок ложится на глубину`);
        assert.ok(s.junk < 0.1 && s.kinds >= 2, `${id}, место ${i}: в зоне ${s.zone} клюёт рыба (хлама ${Math.round(s.junk * 100)} %, видов ${s.kinds})`);
      }
      for (const [k, g] of r.legs.entries()) {
        assert.ok(g.ok, `${id}, переход ${k}: путь по воде есть`);
        assert.equal(g.dry, 0, `${id}, переход ${k}: путь не идёт по суше`);
        assert.ok(g.len < 420, `${id}, переход ${k}: ${g.len.toFixed(0)} м`);
        assert.ok(g.peak <= g.vmax, `${id}, переход ${k}: лодка не быстрее своего полного хода (${g.peak.toFixed(1)} из ${g.vmax} м/с)`);
      }
    }
  }
});

test('заходы рыбака — свои у каждого, повторяются при тех же часах и числе комнаты и не совпадают с дедовыми', () => {
  const spot = { zone: 'deep', depth: 6, pier: false, hot: false };
  const o = { who: 'fisher-archie', spot, bait: 'fly', yaw: 0, dist: [9, 4.5] };
  const a = sessionCycles(77, 3, 0, 1000, 4000, 'lake', o);
  const b = sessionCycles(77, 3, 0, 1000, 4000, 'lake', o);
  assert.deepEqual(a, b, 'у всех игроков одно и то же');
  const old = sessionCycles(77, 3, 0, 1000, 4000, 'lake');
  assert.notDeepEqual(a.map((c) => c.c && c.c.sp), old.map((c) => c.c && c.c.sp), 'у рыбака свой счёт, не дедов');
  assert.ok(a.filter((c) => c.c).length >= a.length * 0.6, 'почти каждый заход — с рыбой');
  for (const c of a) {
    assert.ok(Math.abs(c.ang) <= 0.35 + 1e-9, 'забрасывает в свою сторону');
    assert.ok(c.dist >= 9 && c.dist <= 13.5);
    if (c.c) assert.ok(FISH_BY_ID[c.c.sp], c.c.sp);
  }
});

test('реплики рыбаков и деда о собаке переведены на английский', async () => {
  const en = JSON.parse(readFileSync(new URL('../client/lang/en.json', import.meta.url), 'utf8'));
  const { OLDMAN_DOG } = await import('../client/oldman.js');
  const lines = new Set(OLDMAN_DOG);
  for (const L of Object.values(FISHER_LINES)) L.forEach((t) => lines.add(t));
  for (const list of Object.values(FISHERS)) for (const d of list) for (const L of Object.values(d.lines || {})) L.forEach((t) => lines.add(t));
  for (const t of lines) assert.ok(en[t] && !/[а-яё]/i.test(en[t]), `перевод: ${t}`);
});
