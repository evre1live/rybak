// Этап 50а: кухня базы (блюда из улова, силы от еды) и заказы жителей.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DISHES, DISH_MAX, BUFF, BUFF_CAP, cookPick, cook, kitchenStep, eat, feed, buffLeft, makeOrders, orderText, orderPick, syncOrders, orderGive, ORDER_FROM } from '../shared/life.js';
import { newProfile, fixProfile, kitStats, fishValue, speciesWeights } from '../shared/logic.js';
import { FISH_BY_ID, fishOf } from '../shared/data.js';
import { LOCATIONS } from '../shared/locations.js';

const T0 = 1765000000000;
const fish = (sp, w) => ({ sp, w, len: 20, trophy: false, junk: false });

test('кухня: в блюдо идут самые дешёвые подходящие рыбы; не хватает — не готовится', () => {
  const cooler = [fish('skumbria', 1.4), fish('stavrida', 0.2), fish('stavrida', 0.5), { sp: 'boot', w: 0.6, junk: true }, fish('kefal', 0.9), fish('tunec', 12)];
  // на угли — одна, самая дешёвая (хлам не годится)
  const g = cookPick(cooler, 'grill');
  assert.equal(g.length, 1);
  assert.equal(cooler[g[0]].sp, 'stavrida');
  assert.equal(cooler[g[0]].w, 0.2);
  // уха — три до килограмма
  const u = cookPick(cooler, 'ukha');
  assert.equal(u.length, 3);
  assert.ok(u.every((i) => cooler[i].w <= 1 && !cooler[i].junk));
  // копчёная — от двух килограммов: самая дешёвая из таких
  const s = cookPick(cooler, 'smoked');
  assert.equal(cooler[s[0]].sp, 'tunec');
  assert.equal(cookPick([fish('stavrida', 0.3), fish('stavrida', 0.4)], 'ukha'), null, 'двух рыб на уху мало');
  assert.equal(cookPick([fish('stavrida', 0.3)], 'smoked'), null, 'мелочь не коптят');
});

test('кухня: мангал и коптильня по одному блюду, готово через своё время, запас не больше пяти', () => {
  const p = newProfile();
  p.cooler = [fish('stavrida', 0.2), fish('stavrida', 0.3), fish('stavrida', 0.4), fish('kefal', 0.8), fish('tunec', 9)];
  const r = cook(p, 'ukha', T0);
  assert.ok(r.ok, r.error);
  assert.equal(r.used.length, 3);
  assert.equal(p.cooler.length, 2, 'три рыбы ушли из садка');
  assert.equal(r.done, T0 + DISHES.ukha.sec * 1000);
  assert.equal(cook(p, 'grill', T0).error, 'Мангал занят', 'на мангале одно блюдо');
  assert.ok(cook(p, 'smoked', T0).ok, 'коптильня — отдельно');
  assert.deepEqual(kitchenStep(p, T0 + 1000), [], 'рано');
  assert.deepEqual(kitchenStep(p, T0 + DISHES.ukha.sec * 1000), ['ukha']);
  assert.equal(p.dishes.ukha, 1);
  assert.deepEqual(kitchenStep(p, T0 + DISHES.smoked.sec * 1000), ['smoked']);
  assert.equal(p.dishes.smoked, 1);
  // запас не больше пяти
  p.dishes.grill = DISH_MAX;
  p.cooler = [fish('kefal', 0.8)];
  assert.match(cook(p, 'grill', T0).error, /Больше 5/);
});

test('силы от еды: подмотка, леска, редкая рыба и клёв — пока действуют; копятся не дольше получаса', () => {
  const p = newProfile();
  const base = kitStats(p, T0);
  p.dishes = { grill: 1, ukha: 1, smoked: 0 };
  assert.ok(eat(p, 'grill', T0));
  assert.equal(p.dishes.grill, 0);
  const k1 = kitStats(p, T0 + 1000);
  assert.ok(Math.abs(k1.reel / base.reel - BUFF.power.reel) < 1e-9 && Math.abs(k1.lineKg / base.lineKg - BUFF.power.line) < 1e-9, 'сила');
  assert.equal(k1.rare, base.rare, 'удачи пока нет');
  assert.ok(eat(p, 'ukha', T0));
  const k2 = kitStats(p, T0 + 1000);
  assert.ok(Math.abs(k2.rare / base.rare - BUFF.luck.rare) < 1e-9 && Math.abs(k2.biteMult / base.biteMult - BUFF.luck.bite) < 1e-9, 'удача');
  // через десять минут — всё как было
  const k3 = kitStats(p, T0 + 10 * 60000 + 1);
  assert.equal(k3.reel, base.reel);
  assert.equal(k3.rare, base.rare);
  assert.equal(eat(p, 'grill', T0), false, 'нечего есть');
  // удача поднимает долю редкой рыбы в улове
  const spot = { zone: 'sea', depth: 20, pier: false, hot: false };
  const share = (k) => { const l = speciesWeights(spot, 'worm', 12, 'bay', k); const t = l.reduce((a, e) => a + e.w, 0); return l.filter((e) => e.f.rar >= 2).reduce((a, e) => a + e.w, 0) / t; };
  assert.ok(share(k2) > share(base), `удача — больше редкой рыбы: ${share(k2).toFixed(4)} против ${share(base).toFixed(4)}`);
  // копятся, но не дальше получаса вперёд
  for (let i = 0; i < 6; i++) feed(p, 'smoked', T0);
  const left = buffLeft(p, T0);
  assert.equal(left.power, BUFF_CAP * 60000);
  assert.equal(left.luck, BUFF_CAP * 60000);
});

test('угостить друга: блюдо уходит из запаса, силы — тому, кого угостили', () => {
  const me = newProfile();
  const friend = newProfile();
  me.dishes = { smoked: 1 };
  assert.ok(eat(me, 'smoked', T0, false), 'отдали');
  assert.equal(me.dishes.smoked, 0);
  assert.deepEqual(buffLeft(me, T0), { power: 0, luck: 0 }, 'себе — ничего');
  assert.ok(feed(friend, 'smoked', T0));
  assert.equal(buffLeft(friend, T0).power, DISHES.smoked.min * 60000);
});

test('заказы: два на день, со здешней рыбой, платят вдвое против рынка; отдают рыбу из садка', () => {
  for (const L of LOCATIONS) {
    const list = makeOrders(20430, L.id, 10);
    assert.equal(list.length, 2, L.id);
    const here = new Set(fishOf(L.id).map((f) => f.id));
    for (const o of list) {
      assert.ok(here.has(o.sp), `${L.id}: ${o.sp} ловится здесь`);
      assert.ok(o.coins > 0 && o.xp > 0);
      assert.ok(ORDER_FROM[L.id].includes(o.from), o.from);
      assert.ok(orderText(o).length > 10);
      const w = Math.max(o.minW, FISH_BY_ID[o.sp].w[0] + (FISH_BY_ID[o.sp].w[1] - FISH_BY_ID[o.sp].w[0]) * 0.28);
      assert.ok(o.coins >= o.n * fishValue({ sp: o.sp, w }, null) * 1.8, `${L.id}: награда выше рынка: ${o.coins}`);
    }
    assert.deepEqual(makeOrders(20430, L.id, 10), list, 'в тот же день — те же заказы');
  }
  const p = newProfile();
  p.xp = 900;
  const O = syncOrders(p, 20430, 'bay');
  const a = O.list[0];
  assert.equal(orderGive(p, a.id).error, 'В садке нет такой рыбы');
  p.cooler = [fish(a.sp, 0.3), fish('kefal', 1), fish(a.sp, 0.2), fish(a.sp, 0.25), fish(a.sp, 0.4)];
  assert.equal(orderPick(p.cooler, a).length, 3);
  const coins = p.coins;
  const r = orderGive(p, a.id);
  assert.ok(r.ok);
  assert.equal(p.coins, coins + a.coins);
  assert.equal(p.cooler.length, 2, 'ушли три самые лёгкие');
  assert.ok(p.cooler.some((c) => c.sp === a.sp && c.w === 0.4), 'самая тяжёлая осталась');
  assert.equal(orderGive(p, a.id).error, 'Заказ уже отдан');
  assert.equal(p.stats.orders, 1);
  // новый день — новые заказы; отданное в тот же день помнится при перезаходе
  assert.equal(syncOrders(p, 20430, 'bay').done.length, 1);
  assert.equal(syncOrders(p, 20431, 'bay').done.length, 0);
});

test('сохранение: блюда, силы, кухня и заказы переживают починку; мусор отбрасывается', () => {
  const p = newProfile();
  p.dishes = { ukha: 2, smoked: 99, '<x>': 3 };
  p.buffs = { power: T0, luck: 'много', foo: 1 };
  p.kitchen = { grill: { dish: 'ukha', done: T0 }, smoke: 'да' };
  p.orders = [];
  const q = fixProfile(JSON.parse(JSON.stringify(p)));
  assert.deepEqual(q.dishes, { ukha: 2, smoked: 5 });
  assert.deepEqual(q.buffs, { power: T0 });
  assert.deepEqual(q.kitchen, { grill: { dish: 'ukha', done: T0 } });
  assert.equal(q.orders, null);
  const old = fixProfile({ coins: 10, xp: 5 }); // сохранение до этапа 50
  assert.deepEqual([old.dishes, old.buffs, old.kitchen, old.orders], [{}, {}, {}, null]);
});
