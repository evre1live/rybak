// Продавец в зале лавки (vendorplan.js): куда встать у витрины, что показать, что сказать, как пройти через служебную дверь.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  faceOf,
  takes,
  standFor,
  pickItem,
  pitch,
  sayDur,
  coinsWord,
  route,
  waitSpot,
  hallSide,
  DOOR_Z,
  HUB,
  DOOR_HALL,
  DOOR_NOOK
} from '../client/vendorplan.js';
import { HALL, FLOOR, VDOOR, VENDOR_SPOT, SHOP_BLOCKS, inHall } from '../client/shopplan.js';
import { ITEMS } from '../shared/data.js';
import { newProfile } from '../shared/logic.js';

// места вещей в зале — как их раскладывает лавка (shop.js): середины мест на витринах
const SLOTS = [
  { id: 'rod5', c: { x: -10.7, y: 2.38, z: 15.03 } },
  { id: 'rod1', c: { x: -9.46, y: 2.38, z: 15.03 } },
  { id: 'spinner', c: { x: -12.74, y: 3, z: 14.17 } },
  { id: 'float3', c: { x: -12.74, y: 2.42, z: 13.57 } },
  { id: 'bag3', c: { x: -12.64, y: 1.55, z: 13.75 } },
  { id: 'reel3', c: { x: -10.12, y: 1.74, z: 10.76 } },
  { id: 'line2', c: { x: -10.42, y: 2.57, z: 10.71 } },
  { id: 'net', c: { x: -9.0, y: 2.19, z: 13.4 } },
  { id: 'maggot', c: { x: -9.05, y: 2.45, z: 14.82 } },
  { id: 'krakenbait', c: { x: -8.95, y: 2.83, z: 11.85 } },
  { id: 'boat', c: { x: -9.05, y: 3.28, z: 14.48 } }
];
const at = (id) => SLOTS.find((s) => s.id === id);

test('витрины: север — прилавок, юг — удочки, запад — щит и садки, восток — перегородка (и холодильник у южной стены)', () => {
  assert.deepEqual(
    [faceOf(-10.1, 10.76).nz, faceOf(-10.7, 15.03).nz, faceOf(-12.74, 14.17).nx, faceOf(-9.05, 14.82).nx, faceOf(-9.46, 15.03).nz],
    [1, -1, 1, -1, -1]
  );
});

test('берёт в руки — с открытых витрин; за стеклом, лодку и пояс — показывает рукой', () => {
  for (const id of ['rod3', 'spinner', 'float2', 'bag4', 'line3', 'sonar', 'lantern', 'net', 'bignet', 'gaff']) assert.ok(takes(id), id);
  for (const id of ['reel2', 'hook3', 'maggot', 'krakenbait', 'boat', 'belt']) assert.ok(!takes(id), id);
});

test('куда встать: на линии перед витриной, на свободном полу, вещь под рукой и в полушаге', () => {
  const me = { x: -10.9, z: 12.9 };
  for (const s of SLOTS) {
    const p = standFor(s.c, takes(s.id), me, [me]);
    const f = faceOf(s.c.x, s.c.z);
    const d = Math.hypot(p.x - s.c.x, p.z - s.c.z);
    assert.ok(d < 1.0, `${s.id}: до вещи ${d.toFixed(2)} м`);
    assert.ok((p.x >= FLOOR.x0 - 0.05 && p.x <= FLOOR.x1 + 0.01) || f.nx < 0, `${s.id}: x ${p.x}`);
    assert.ok(inHall(p.x, p.z), `${s.id}: в зале`);
    // лицом к вещи
    const want = Math.atan2(s.c.x - p.x, s.c.z - p.z);
    assert.ok(Math.abs(Math.atan2(Math.sin(p.yaw - want), Math.cos(p.yaw - want))) < 1e-6, `${s.id}: лицом к вещи`);
    // в игроков не встаёт
    assert.ok(Math.hypot(p.x - me.x, p.z - me.z) > 0.7, `${s.id}: не вплотную к покупателю`);
  }
  // удочку берёт левой: стоит правее неё, если смотреть на стойку (на юг: правее — к западу)
  const r = standFor(at('rod5').c, true, { x: -12, z: 12 }, []);
  assert.ok(r.x > at('rod5').c.x, `справа от удочки (лицом к стойке): ${r.x}`);
  // покупатель стоит там, где встал бы продавец, — продавец встаёт по другую сторону
  const busy = { x: r.x, z: r.z };
  const r2 = standFor(at('rod5').c, true, { x: -12, z: 12 }, [busy]);
  assert.ok(Math.hypot(r2.x - busy.x, r2.z - busy.z) > 0.7, `обошёл покупателя: ${JSON.stringify(r2)}`);
});

test('совет: чего нет, по карману и лучше того, что сейчас; купленное и только что показанное — нет', () => {
  const p = newProfile();
  p.coins = 2000;
  const me = { x: -11, z: 13.8, fx: 0, fz: 1 };
  const all = Object.keys(ITEMS).map((id, i) => ({ id, c: { x: -10.5, y: 2, z: 12 + (i % 5) * 0.3 } }));
  const seen = new Set();
  for (let k = 0; k < 40; k++) {
    const s = pickItem(all, p, me, [], () => (k * 0.137) % 1);
    assert.ok(s, 'есть что посоветовать');
    const it = ITEMS[s.id];
    assert.ok(s.id !== 'bread', 'хлеб — даром, его не советуют');
    assert.ok(it.count || !p.owned[s.id], `не советует купленное: ${s.id}`);
    seen.add(s.id);
  }
  // по карману — чаще, чем не по карману
  const cheap = [...seen].filter((id) => ITEMS[id].price * (ITEMS[id].pack || 1) <= p.coins).length;
  assert.ok(cheap >= seen.size / 2, `по карману: ${cheap} из ${seen.size}`);
  // только что показанное — не повторяет
  const first = pickItem(all, p, me, [], () => 0.5);
  const second = pickItem(all, p, me, [first.id], () => 0.5);
  assert.notEqual(second.id, first.id);
});

test('что говорит: название, описание из магазина, цена — с верным словом «монета»; по карману или нет', () => {
  const p = newProfile();
  p.coins = 500;
  const a = pitch('line2', p, true, 0);
  assert.equal(a.length, 3);
  assert.ok(a[0].includes('<b>Плетёнка</b>') && /Приглянулось/.test(a[0]), a[0]);
  assert.equal(a[1], ITEMS.line2.desc);
  assert.ok(/320 монет/.test(a[2]) && /по карману|Бери|Всего/.test(a[2]), a[2]);
  const b = pitch('rod4', p, false, 1);
  assert.ok(/5 200 монет/.test(b[2]) && /Подкопишь|Половишь/.test(b[2]), b[2]);
  const w = pitch('worm', p, false, 0);
  assert.ok(/10 штук — 30 монет/.test(w[2]), w[2]);
  p.owned.rod2 = true;
  assert.ok(/уже есть/.test(pitch('rod2', p, true, 0)[2]));
  assert.deepEqual([1, 2, 5, 11, 21, 22, 25, 111, 1600].map(coinsWord), ['монета', 'монеты', 'монет', 'монет', 'монета', 'монеты', 'монет', 'монет', 'монет']);
  // облачко держится по длине фразы, но не дольше пяти с половиной секунд
  assert.ok(sayDur('Да.') >= 2 && sayDur('x'.repeat(400)) <= 5.5);
  // в описаниях нет разметки — в облачко идут как есть
  for (const it of Object.values(ITEMS)) assert.ok(!/[<>]/.test(it.desc || ''), it.id);
});

test('служебная дверь: прямо за спиной продавца, путь в зал и обратно — через неё, игроку туда хода нет', () => {
  assert.ok(VDOOR.z0 < VENDOR_SPOT.z && VENDOR_SPOT.z < VDOOR.z1, 'дверь — за спиной у окна');
  assert.ok(Math.abs(DOOR_Z - (VDOOR.z0 + VDOOR.z1) / 2) < 1e-9);
  const into = route(VENDOR_SPOT, { x: -11, z: 13 });
  assert.deepEqual(
    into.slice(0, 3),
    [DOOR_NOOK, DOOR_HALL, HUB].map((q) => ({ x: q.x, z: q.z }))
  );
  assert.deepEqual(into[into.length - 1], { x: -11, z: 13 });
  const back = route({ x: -11, z: 13 }, VENDOR_SPOT);
  assert.deepEqual(
    back.map((q) => hallSide(q.x)),
    [true, true, false, false]
  );
  // в зале — напрямик
  assert.equal(route({ x: -11, z: 13 }, { x: -10, z: 12 }).length, 1);
  // проход в двери уже наличников и не задевает витрин: от двери до HUB — по середине проёма
  for (const q of [DOOR_HALL, HUB]) assert.equal(q.z, DOOR_Z);
  // игрок к двери не подойдёт: у перегородки — преграда
  const blocked = SHOP_BLOCKS.some((b) => DOOR_HALL.x > b.x0 && DOOR_HALL.x < b.x1 && DOOR_Z > b.z0 && DOOR_Z < b.z1);
  assert.ok(blocked, 'место у служебной двери закрыто для игрока');
  assert.ok(HUB.x < HALL.x1 - 1 && HUB.x > FLOOR.x0);
});

test('где ждать: в паре шагов от покупателя, не на нём', () => {
  const me = { x: -10.5, z: 12.5 };
  const w = waitSpot(me, { x: -9.9, z: 12.9 }, [me]);
  const d = Math.hypot(w.x - me.x, w.z - me.z);
  assert.ok(d > 0.9 && d < 2.8, `в ${d.toFixed(2)} м`);
  assert.ok(inHall(w.x, w.z));
});
