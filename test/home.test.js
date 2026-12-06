// Этап 50б: свой домик (покупка, аквариум, находки) и своя лодка (краска, флаг, имя); что из этого видят друзья.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HOME_PRICE, TANK_MAX, TANK_W, PAINTS, FLAGS, buyHouse, buyAqua, tankable, tankAdd, tankRelease, recordFind, boatLookPrice, setBoatLook, homeCard, boatCard, cleanHomeCard, cleanBoatCard, cleanBoatName } from '../shared/home.js';
import { newProfile, fixProfile, recordCatch, exportSave, importSave } from '../shared/logic.js';
import { FISH_BY_ID } from '../shared/data.js';
import { HOUSE, ROOM, HOUSE_BLOCKS, HOUSE_CIRCLES, HDOOR_C, SIGN, NOTES, noteOf, inHouse } from '../client/houseplan.js';
import * as bay from '../client/loc/bay.js';

const fish = (sp, w) => ({ sp, w, len: 20, trophy: false, junk: false });

test('домик: покупка за свою цену, второй раз — нельзя; аквариум — только с домиком', () => {
  const p = newProfile();
  p.coins = HOME_PRICE.house - 1;
  assert.equal(buyHouse(p).ok, false, 'монет не хватает');
  assert.equal(buyAqua(p).ok, false, 'без домика аквариума нет');
  p.coins = HOME_PRICE.house + HOME_PRICE.aqua;
  assert.deepEqual(buyHouse(p), { ok: true, price: HOME_PRICE.house });
  assert.equal(p.home.house, 1);
  assert.equal(p.coins, HOME_PRICE.aqua);
  assert.equal(buyHouse(p).ok, false, 'уже куплен');
  assert.deepEqual(buyAqua(p), { ok: true, price: HOME_PRICE.aqua });
  assert.equal(p.coins, 0);
  assert.equal(buyAqua(p).ok, false);
});

test('аквариум: мелочь из садка — туда, крупная и хлам — нет; не больше восьми; отпустить', () => {
  const p = newProfile();
  p.home.house = 1;
  p.home.aqua = 1;
  p.cooler = [fish('stavrida', 0.3), fish('tunec', 9), { sp: 'bottle', w: 0.4, len: 0, junk: true }, fish('kefal', TANK_W + 0.1), fish('stavrida', 0.5)];
  assert.deepEqual(tankable(p), [0, 4]);
  assert.equal(tankAdd(p, 1).ok, false, 'тунец не влезет');
  assert.equal(tankAdd(p, 2).ok, false, 'бутылка — не рыба');
  assert.deepEqual(tankAdd(p, 0), { ok: true, sp: 'stavrida' });
  assert.equal(p.cooler.length, 4, 'рыба ушла из садка');
  assert.deepEqual(p.home.tank, [{ sp: 'stavrida', w: 0.3 }]);
  for (let i = 0; i < TANK_MAX; i++) p.cooler.push(fish('stavrida', 0.2));
  let n = 0;
  while (tankAdd(p, p.cooler.length - 1).ok) n++;
  assert.equal(p.home.tank.length, TANK_MAX, 'не больше восьми');
  assert.equal(n, TANK_MAX - 1);
  assert.deepEqual(tankRelease(p, 0), { ok: true, sp: 'stavrida' });
  assert.equal(p.home.tank.length, TANK_MAX - 1);
  assert.equal(tankRelease(p, 99).ok, false);
});

test('находки: бутылка и сундучок с крючка считаются (и без домика), у каждой бутылки — своя записка', () => {
  const p = newProfile();
  const r1 = recordCatch(p, { sp: 'bottle', w: 0.4, junk: true });
  const r2 = recordCatch(p, { sp: 'bottle', w: 0.3, junk: true });
  const r3 = recordCatch(p, { sp: 'chest', w: 4, junk: true });
  const r4 = recordCatch(p, { sp: 'boot', w: 0.5, junk: true });
  assert.deepEqual([r1.find, r2.find, r3.find, r4.find], [1, 2, 1, 0]);
  assert.deepEqual(p.home.finds, { bottle: 2, chest: 1 });
  assert.equal(recordFind(p, 'can'), 0);
  assert.ok(NOTES.length >= 10);
  assert.notEqual(noteOf(1), noteOf(2));
  assert.equal(noteOf(NOTES.length + 1), noteOf(1), 'записки идут по кругу');
});

test('лодка: имя бесплатно, краска и флаг — за смену; вернуть заводской вид — бесплатно; без своей лодки — нельзя', () => {
  const p = newProfile();
  p.coins = 100000;
  assert.equal(setBoatLook(p, { paint: 'red', flag: 'cross', name: 'Чайка' }).ok, false, 'своей лодки нет');
  p.owned.boat = 1;
  assert.equal(boatLookPrice(p, { paint: 'none', flag: 'pennant', name: 'Чайка' }), 0);
  assert.equal(boatLookPrice(p, { paint: 'red', flag: 'cross', name: '' }), HOME_PRICE.paint + HOME_PRICE.flag);
  assert.deepEqual(setBoatLook(p, { paint: 'red', flag: 'cross', name: '  <b>Чайка</b> ' }), { ok: true, price: HOME_PRICE.paint + HOME_PRICE.flag });
  assert.deepEqual(p.boatLook, { paint: 'red', flag: 'cross', name: 'bЧайкаb' });
  assert.equal(p.coins, 100000 - HOME_PRICE.paint - HOME_PRICE.flag);
  // имя — бесплатно, тот же цвет — бесплатно
  assert.deepEqual(setBoatLook(p, { paint: 'red', flag: 'cross', name: 'Чайка-2' }), { ok: true, price: 0 });
  assert.deepEqual(setBoatLook(p, { paint: 'none', flag: 'pennant', name: 'Чайка-2' }), { ok: true, price: 0 });
  p.coins = 10;
  assert.equal(setBoatLook(p, { paint: 'navy', flag: 'pennant', name: '' }).ok, false, 'монет мало');
  assert.equal(cleanBoatName('Очень-очень длинное имя лодки'), 'Очень-очень дл');
  assert.ok(PAINTS.length >= 6 && FLAGS.length >= 5);
});

test('сохранение: домик, аквариум, находки и вид лодки переживают починку, мусор отбрасывается; файл сохранения', () => {
  const p = newProfile();
  p.home = { house: 1, aqua: 1, tank: [{ sp: 'stavrida', w: 0.3 }, { sp: 'nope', w: 0.2 }, { sp: 'tunec', w: 40 }], finds: { bottle: 3, chest: 'x' } };
  p.boatLook = { paint: 'navy', flag: 'pirate', name: 'Буревестник' };
  const q = fixProfile(JSON.parse(JSON.stringify(p)));
  assert.deepEqual(q.home, { house: 1, aqua: 1, tank: [{ sp: 'stavrida', w: 0.3 }], finds: { bottle: 3, chest: 0 } });
  assert.deepEqual(q.boatLook, { paint: 'navy', flag: 'pirate', name: 'Буревестник' });
  const bad = fixProfile({ home: { house: 0, aqua: 1 }, boatLook: { paint: 'gold', flag: 'x', name: 5 } });
  assert.equal(bad.home.aqua, 0, 'аквариума без домика не бывает');
  assert.deepEqual(bad.boatLook, { paint: 'none', flag: 'pennant', name: '5' });
  const old = fixProfile({ coins: 5 });
  assert.deepEqual(old.home, { house: 0, aqua: 0, tank: [], finds: { bottle: 0, chest: 0 } });
  const r = importSave(exportSave(q));
  assert.ok(r.ok);
  assert.deepEqual(r.profile.home, q.home);
  assert.deepEqual(r.profile.boatLook, q.boatLook);
});

test('друзьям: в карточке — что в домике и какая лодка; сервер чистит чужое', () => {
  const p = newProfile();
  assert.equal(homeCard(p, null), null, 'без домика — ничего');
  assert.equal(boatCard(p), null, 'без своей лодки — ничего');
  p.home.house = 1;
  p.stats.tours = 2;
  p.stats.medals = 5;
  p.home.finds = { bottle: 4, chest: 1 };
  assert.deepEqual(homeCard(p, { sp: 'tunec', w: 31.4567 }), { b: ['tunec', 31.457], cu: 2, md: 5, aq: null, fd: [4, 1] });
  p.home.aqua = 1;
  p.home.tank = [{ sp: 'stavrida', w: 0.3 }];
  assert.deepEqual(homeCard(p, null).aq, ['stavrida']);
  p.owned.boat = 1;
  p.boatLook = { paint: 'teal', flag: 'fish', name: 'Нерпа' };
  assert.deepEqual(boatCard(p), { p: 'teal', f: 'fish', n: 'Нерпа' });
  assert.deepEqual(cleanHomeCard({ b: ['xx', 5], cu: 1e9, md: -3, aq: ['stavrida', 'zz', ...Array(20).fill('stavrida')], fd: ['7', 2.6] }), { b: null, cu: 99, md: 0, aq: Array(TANK_MAX).fill('stavrida'), fd: [7, 3] });
  assert.equal(cleanHomeCard('мусор'), null);
  assert.deepEqual(cleanBoatCard({ p: 'gold', f: 'cross', n: '<script>' }), { p: 'none', f: 'cross', n: 'script' });
  assert.ok(FISH_BY_ID.stavrida);
});

test('план домика: на западных мостках, дверь к дорожке проходима, табличка — на мостках', () => {
  // домик стоит на настиле, дверь смотрит на дорожку
  assert.ok(bay.deckAt(HOUSE.x0 + 0.1, HOUSE.z0 + 0.1) && bay.deckAt(HOUSE.x1 - 0.1, HOUSE.z1 - 0.1), 'на настиле');
  assert.ok(bay.deckAt(HDOOR_C.x + 1.2, HDOOR_C.z), 'перед дверью — мостки');
  assert.ok(bay.deckAt(SIGN.x, SIGN.z));
  const blocked = (x, z) => HOUSE_BLOCKS.some((b) => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) || HOUSE_CIRCLES.some((c) => Math.hypot(x - c.x, z - c.z) < c.r);
  // проём двери: из-за порога внутрь можно пройти по прямой
  for (let x = HDOOR_C.x + 0.8; x > HDOOR_C.x - 1.0; x -= 0.05) assert.ok(!blocked(x, HDOOR_C.z), `проход в дверь свободен: ${x.toFixed(2)}`);
  // стены: в стороне от двери не пройти
  assert.ok(blocked(HOUSE.x1 - 0.1, HOUSE.z0 + 0.6) && blocked(HOUSE.x1 - 0.1, HOUSE.z1 - 0.6));
  assert.ok(blocked(HOUSE.x0 + 0.1, 10) && blocked(-32, HOUSE.z0 + 0.1) && blocked(-32, HOUSE.z1 - 0.1));
  // внутри есть где ходить: от двери до полки находок и до аквариума
  assert.ok(inHouse(-31, 9.8) && !blocked(-31, 9.8));
  assert.ok(!blocked(-33.7, 9.0) && !blocked(-31.7, 10.9) && !blocked(-31.0, 11.1));
  assert.ok(ROOM.x0 > HOUSE.x0 && ROOM.x1 < HOUSE.x1);
});
