// Этап 63 «Истории: сцены и встречи»: расписания и планы — ночь свечения, регата, бутылка с картой, сломанное весло,
// знакомство с локацией (кадры облёта), починка профиля.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../shared/events.js';
import { raceCourse, raceStart } from '../shared/evening.js';
import { dayIndex, realAtHour, clockHours } from '../shared/data.js';
import { LOCATIONS } from '../shared/locations.js';
import { fixProfile, newProfile } from '../shared/logic.js';
import { FLY_ALL, flyCam } from '../client/flyover.js';
import * as bay from '../client/loc/bay.js';
import * as lake from '../client/loc/lake.js';
import * as keys from '../client/loc/keys.js';
import * as blue from '../client/loc/blue.js';
import * as cascade from '../client/loc/cascade.js';
import * as mangrove from '../client/loc/mangrove.js';
import * as marina from '../client/loc/marina.js';

const LOCS = { bay, lake, keys, blue, cascade, mangrove, marina };
const clock = (id) => {
  const L = LOCATIONS.find((l) => l.id === id);
  return [L.start ?? 8, L.dayShare];
};
const VMAX = { bay: 12.5, blue: 12.5, keys: 8.5, marina: 12.5, lake: 7.5 };

test('ночь свечения: у моря, примерно каждая третья, с вечера до рассвета; заранее — с 19:30', () => {
  for (const loc of ['lake', 'cascade', 'mangrove']) for (let d = 0; d < 50; d++) assert.equal(E.glowNight('s1', loc, d), false, loc);
  for (const loc of E.GLOW_LOCS) {
    let n = 0;
    for (let d = 0; d < 300; d++) if (E.glowNight('seed-' + loc, loc, d)) n++;
    assert.ok(n > 70 && n < 135, `${loc}: ${n} из 300`);
  }
  const [st, share] = clock('bay');
  let d = 1;
  while (!E.glowNight('abc', 'bay', d)) d++;
  const at = (h) => E.glowAt('abc', 'bay', realAtHour(d, h, st, share), st, share);
  assert.equal(at(19), null, 'днём о нём ещё не говорят');
  assert.ok(at(20).soon && !at(20).on, 'с 19:30 — скоро');
  assert.ok(at(22).on && at(23.9).on, 'ночью — идёт');
  // после полуночи — те же сутки игры (до 5:00), свечение до 4:30
  assert.ok(at(24 + 3).on, 'в три ночи — ещё светится');
  assert.equal(at(24 + 4.6), null, 'к рассвету гаснет');
  // у всех в комнате одно и то же
  assert.deepEqual(at(22), E.glowAt('abc', 'bay', realAtHour(d, 22, st, share), st, share));
});

test('ветер регаты — тот же, что у флагов', () => {
  for (const T of [0, 123.4, 9999]) assert.equal(E.windDir(T), 0.9 + Math.sin(T * 0.021) * 0.5 + Math.sin(T * 0.13) * 0.08);
});

test('регата: на пяти локациях круг есть, яхты всё время на воде (с корпусом), финишируют по порядку хода', () => {
  for (const loc of E.REGATTA_LOCS) {
    const B = LOCS[loc];
    const m = B.MOORINGS[0];
    const st = raceStart(m);
    const c = raceCourse(st, B.BUOYS, B.canSail);
    assert.ok(c && c.length >= 3, `${loc}: круг гонки`);
    for (const T0 of [5000, 77777]) {
      const plan = E.regattaPlan(st, c, { canSail: B.canSail, out: { x: -Math.sin(m.yaw), z: -Math.cos(m.yaw) }, vmax: VMAX[loc], T0, pre: 210 });
      assert.ok(plan.laps >= 1 && plan.laps <= 4 && plan.L > 300 && plan.L < 900, `${loc}: ${plan.laps} кругов, ${plan.L.toFixed(0)} м`);
      // путь проходит у каждого буйка на каждом круге
      const marks = c.filter((q) => !q.finish);
      for (let l = 0; l < plan.laps; l++) {
        const a = l ? plan.path.lapAt[l] : 0;
        const b = plan.path.lapAt[l + 1];
        for (const q of marks) {
          let best = Infinity;
          for (let i = 0; i < plan.path.length; i++) if (plan.path.acc[i] >= a && plan.path.acc[i] <= b) best = Math.min(best, Math.hypot(plan.path[i].x - q.x, plan.path[i].z - q.z));
          assert.ok(best < q.r + 1, `${loc}: круг ${l + 1}, буёк ${q.x},${q.z} — путь в ${best.toFixed(1)} м`);
        }
      }
      let bad = 0;
      for (let i = 0; i < plan.boats.length; i++)
        for (let t = -plan.pre; t < plan.boats[i].fin + 75; t += 0.5) {
          const p = E.regattaBoat(plan, i, t);
          if (!p.show) continue;
          for (const [u, v] of [[2.3, 0], [-2.3, 0], [0, 0.8], [0, -0.8]]) {
            const x = p.x + p.hx * u - p.hz * v;
            const z = p.z + p.hz * u + p.hx * v;
            if (!c.some((q) => !q.finish && Math.hypot(x - q.x, z - q.z) < 4) && !B.canSail(x, z)) bad++;
          }
          assert.ok(Math.abs(Math.hypot(p.hx, p.hz) - 1) < 1e-6, 'курс — единичный');
        }
      assert.equal(bad, 0, `${loc}: яхты не задевают берег и камни`);
      // яхты не идут одна сквозь другую: у каждой своя полоса, к старту — строем; бортами касаются от силы секунду-две
      let touch = 0;
      for (let t = -plan.pre; t < plan.end; t += 0.25) {
        const ps = plan.boats.map((_, i) => E.regattaBoat(plan, i, t));
        for (let i = 0; i < ps.length; i++)
          for (let j = i + 1; j < ps.length; j++) if (ps[i].show && ps[j].show && Math.hypot(ps[i].x - ps[j].x, ps[i].z - ps[j].z) < 1.7) touch += 0.25;
      }
      assert.ok(touch <= 2.5, `${loc}: яхты сходятся вплотную ${touch} с`);
      // кто быстрее, тот в среднем раньше: самая быстрая яхта не последняя, самая медленная не первая
      const order = [...plan.boats].sort((a, b) => a.fin - b.fin).map((b) => b.id);
      assert.notEqual(order[3], 'r1', `${loc}: ${order}`);
      assert.notEqual(order[0], 'r4', `${loc}: ${order}`);
      // игрок на полном ходу без поворотов первую не обгонит с запасом: призы надо заработать
      const fast = Math.min(...plan.boats.map((b) => b.fin));
      assert.ok(fast > plan.L / VMAX[loc] && fast < (plan.L / VMAX[loc]) * 1.35, `${loc}: первая — ${fast.toFixed(1)} с, путь — ${(plan.L / VMAX[loc]).toFixed(1)} с полным ходом`);
      // у всех одинаково
      assert.deepEqual(E.regattaPlan(st, c, { canSail: B.canSail, out: { x: -Math.sin(m.yaw), z: -Math.cos(m.yaw) }, vmax: VMAX[loc], T0, pre: 210 }).boats.map((b) => b.fin), plan.boats.map((b) => b.fin));
    }
  }
});

test('регата: до старта подходят и ждут у линии, после финиша уходят по началу круга и гаснут', () => {
  const B = bay;
  const m = B.MOORINGS[0];
  const st = raceStart(m);
  const c = raceCourse(st, B.BUOYS, B.canSail);
  const plan = E.regattaPlan(st, c, { canSail: B.canSail, out: { x: -Math.sin(m.yaw), z: -Math.cos(m.yaw) }, vmax: 12.5, T0: 1000, pre: 210 });
  const b = plan.boats[0];
  assert.equal(E.regattaBoat(plan, 0, -211).show, false);
  const in0 = E.regattaBoat(plan, 0, -208);
  assert.ok(in0.act === 'in' && in0.fade < 1, 'появляется вдали — прозрачностью');
  const w = E.regattaBoat(plan, 0, -30);
  assert.ok(w.act === 'wait' && Math.hypot(w.x - b.slot.x, w.z - b.slot.z) < 4, 'ждёт у своего места');
  const s0 = E.regattaBoat(plan, 0, 0.001);
  assert.ok(Math.hypot(s0.x - b.slot.x, s0.z - b.slot.z) < 0.2, 'со старта — со своего места, без скачка');
  const f0 = E.regattaBoat(plan, 0, b.fin - 0.01);
  const f1 = E.regattaBoat(plan, 0, b.fin + 0.01);
  assert.ok(Math.hypot(f1.x - f0.x, f1.z - f0.z) < 0.5 && f1.act === 'out', 'финиш без скачка');
  const gone = E.regattaBoat(plan, 0, b.fin + 74.9);
  assert.ok(gone.fade < 0.1 && Math.hypot(gone.x - st.x, gone.z - st.z) > 40, 'гаснет вдали');
  // места: игрок быстрее всех — первый
  const pl = E.regattaPlaces(plan, [{ id: 'me', t: 10 }]);
  assert.equal(pl[0].id, 'me');
  assert.equal(pl.length, 5);
  // окна: о регате говорят с 13:30, идёт после 15:00, кончается после ухода яхт
  const [s, share] = clock('bay');
  const r = E.regattaOf('bay', 4, s, share);
  assert.equal(E.regattaAt('bay', r.say - 1, s, share, plan.end), null);
  assert.ok(E.regattaAt('bay', r.say + 1, s, share, plan.end).soon);
  assert.ok(E.regattaAt('bay', r.at + 5, s, share, plan.end).on);
  assert.equal(E.regattaAt('bay', r.at + plan.end + 1, s, share, plan.end), null);
  assert.equal(E.regattaAt('cascade', r.at, s, share), null, 'у водопадов регаты нет');
  assert.ok(Math.abs(clockHours(r.at, s, share) - E.REGATTA_HOUR) < 1e-6);
});

test('бутылка — примерно каждые вторые сутки, днём; сломанное весло — примерно каждые третьи', () => {
  let n = 0;
  for (let d = 0; d < 400; d++) {
    const b = E.bottleOf('room', 'bay', d);
    if (!b) continue;
    n++;
    assert.ok(b.h0 >= 8 && b.h0 <= 15.5 && b.h1 > b.h0 && b.h2 > b.h1 && b.h2 <= 20.5, JSON.stringify(b));
  }
  assert.ok(n > 160 && n < 240, `бутылка: ${n} из 400`);
  let t = 0;
  for (let d = 0; d < 400; d++) if (E.towDay('room', 'lake', d, 'savely')) t++;
  assert.ok(t > 100 && t < 175, `весло: ${t} из 400`);
  assert.ok(E.TOW_H0 > 12 && E.TOW_H1 < 19, 'после обеда, до вечернего возвращения домой');
  // клад: та же точка у всех, только из того, что даёт локация
  const pick = (r) => (r() < 0.3 ? { x: 1, z: 2 } : null);
  assert.deepEqual(E.treasureOf('room', 'bay', 3, pick), E.treasureOf('room', 'bay', 3, pick));
  assert.equal(E.treasureOf('room', 'bay', 3, () => null), null);
});

test('знакомство с локацией: на каждой — места с подписью, камера над водой и землёй, место в кадре', () => {
  for (const [id, shots] of Object.entries(FLY_ALL)) {
    assert.ok(shots.length >= 2, id);
    const T = LOCS[id];
    for (const s of shots) {
      assert.ok(s.name && s.name.length > 3);
      for (const k of [0, 0.5, 1]) {
        const q = flyCam(s, k, T);
        assert.ok(q.y > T.groundH(q.x, q.z) + 3, `${id} «${s.name}»: камера над землёй`);
        const d = Math.hypot(q.x - s.x, q.z - s.z);
        assert.ok(d > 15 && d < 80, `${id} «${s.name}»: ${d.toFixed(0)} м до места`);
      }
    }
  }
});

test('профиль: встречи и облёт — только известные поля', () => {
  const p = fixProfile({ ...newProfile(), meets: { map: { loc: 'bay', x: 10, z: -50, day: 3 }, bottle: 'bay:3:x', regs: 2, regWins: -4, junk: { a: 1 } }, flown: { bay: 123, nowhere: 1 } });
  assert.deepEqual(p.meets, { bottle: 'bay:3:x', regs: 2, regWins: 0, map: { loc: 'bay', x: 10, z: -50, day: 3 } });
  assert.deepEqual(p.flown, { bay: 123 });
  const q = fixProfile({ ...newProfile(), meets: { map: { loc: 'mars', x: 1, z: 1 } }, flown: 'x' });
  assert.deepEqual(q.meets, {});
  assert.deepEqual(q.flown, {});
});
