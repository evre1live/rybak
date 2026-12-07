// Этап 57 «Места, куда можно зайти»: маяк в бухте (лестница по скале, тропа, подъём на галерею, журнал, снимок) и
// пещера за Большим каскадом (мостки, ход, зал, заводь, сундучок). Правила находок — shared/places.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as B from '../client/loc/bay.js';
import * as C from '../client/loc/cascade.js';
import * as BL from '../client/loc/blue.js';
import * as MG from '../client/loc/mangrove.js';
import { climbPath, doorPath, innerR, spiral, lampDoor, logBox, lhClear } from '../client/lighthouse.js';
import { newProfile, fixProfile, speciesWeights } from '../shared/logic.js';
import { PLACES, markPlace, fixPlaces, placesCount, CAVE_CHEST_COINS, LOG_TEXT, LOG_B_TEXT, DIARY_TEXT, CAPTAIN_NOTE, BOOK_TEXT, FIND_COINS, FIND_NAMES } from '../shared/places.js';

/** Пройти по точкам шагом 5 см: где нельзя стоять и самый большой перепад высоты за шаг. */
function walkCheck(T, pts) {
  let blocked = 0;
  let jump = 0;
  let prev = null;
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1];
    const [bx, bz] = pts[i];
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.05);
    for (let k = 0; k <= n; k++) {
      const x = ax + ((bx - ax) * k) / n;
      const z = az + ((bz - az) * k) / n;
      if (!T.canStand(x, z)) blocked++;
      const y = T.standY(x, z);
      if (prev !== null) jump = Math.max(jump, Math.abs(y - prev));
      prev = y;
    }
  }
  return { blocked, jump };
}

test('маяк: от мостков причала по лестнице и тропе — до двери, без щелей и ступеней выше 9 см', () => {
  const S = B.LH.stairs;
  const route = [[-7.7, -74.2], [-7.7, S.mid + 0.6], [-6.2, S.mid + 0.6], [-6.2, (S.top + S.topS) / 2], ...B.LH.route];
  const r = walkCheck(B, route);
  assert.equal(r.blocked, 0, 'вся дорога проходима');
  assert.ok(r.jump < 0.09, `перепад за шаг ${r.jump.toFixed(3)} м`);
  // лестница: марши не круче 33°, площадки — на своих высотах, верх — вровень с землёй острова
  assert.ok(Math.atan(S.k) * 180 / Math.PI < 33, 'марши не круче 33°');
  assert.ok(Math.abs(S.yTop - B.groundH(S.end, S.endZ)) < 0.01, 'верхняя площадка вровень с землёй');
  assert.ok(Math.abs(B.standY(-6.2, S.mid + 0.6) - S.yMid) < 1e-6, 'средняя площадка');
  // ступени не уходят в скалу: под маршами везде воздух
  for (let z = S.foot; z >= S.turn; z -= 0.25) for (const x of S.x1) assert.ok(S.y0 + (S.foot - z) * S.k - B.groundH(x, z) > 0.3, `первый марш над землёй (${x}, ${z.toFixed(2)})`);
  for (let z = S.turn; z <= S.top; z += 0.25) for (const x of S.x2) assert.ok(S.yMid + (z - S.turn) * S.k - B.groundH(x, z) > 0.3, `второй марш над землёй (${x}, ${z.toFixed(2)})`);
});

test('маяк: с мостков не запрыгнуть на верхнюю площадку, с марша на марш — только через площадку', () => {
  const S = B.LH.stairs;
  // между мостками (1,1 м) и верхней площадкой (12 м над ними) — полоса, где стоять нельзя, шире шага за кадр
  for (const x of [-6, -5, -4, -3.45]) {
    assert.ok(B.canStand(x, -75.0) && B.canStand(x, S.topS - 0.3), `мостки и площадка у x=${x}`);
    let gap = 0;
    for (let z = -75.0; z > S.topS - 0.3; z -= 0.02) if (!B.canStand(x, z)) gap += 0.02;
    assert.ok(gap > 0.25, `между мостками и площадкой ${gap.toFixed(2)} м преграды (x=${x})`);
  }
  // между маршами
  for (let z = S.foot - 1; z > S.turn + 0.5; z -= 1) {
    let gap = 0;
    for (let x = S.x1[1] - 0.3; x < S.x2[0] + 0.3; x += 0.02) if (!B.canStand(x, z)) gap += 0.02;
    assert.ok(gap > 0.25, `между маршами ${gap.toFixed(2)} м (z=${z})`);
  }
});

test('маяк: на остров — только по лестнице; башня, домик и забор не пускают; калитка — проход', () => {
  const L = B.LH;
  // по скале с воды не подняться: у подножия острова стоять нельзя (кроме лестницы)
  assert.ok(!B.canStand(-3, -70), 'у скалы у мостков');
  assert.ok(!B.canStand(L.tower.x, L.tower.z + 3.5), 'цоколь маяка');
  assert.ok(!B.canStand(B.COTTAGE.x, B.COTTAGE.z), 'домик смотрителя');
  const F = L.fence;
  const ga = F.a0 + (F.gate + 0.5) * ((F.a1 - F.a0) / F.n);
  assert.ok(B.canStand(F.x + Math.cos(ga) * F.rx, F.z + Math.sin(ga) * F.rz), 'калитка');
  const fa = ga + 0.6;
  assert.ok(!B.canStand(F.x + Math.cos(fa) * F.rx, F.z + Math.sin(fa) * F.rz), 'сквозь забор не пройти');
  // по острову ходят: плато в глубине острова
  assert.ok(B.canStand(5, -88) && B.canStand(B.ISLAND.x - 6, B.ISLAND.z + 4), 'плато');
  // с плато не сойти с обрыва
  assert.ok(!B.canStand(B.ISLAND.x + B.islandR(0) - 2, B.ISLAND.z), 'край обрыва');
});

test('маяк: галерея — кольцо вокруг фонаря на высоте модели; с земли на неё не попасть', () => {
  const L = B.LH;
  const G = L.gal;
  assert.ok(Math.abs(G.y - (L.tower.y + 0.71 * L.tower.h)) < 1e-9, 'пол галереи по замеру модели');
  for (let a = 0; a < Math.PI * 2; a += 0.3) {
    const r = (G.r0 + G.r1) / 2;
    const x = L.tower.x + Math.cos(a) * r;
    const z = L.tower.z + Math.sin(a) * r;
    assert.ok(B.canStand(x, z) && Math.abs(B.standY(x, z) - G.y) < 1e-9, `кольцо галереи (угол ${a.toFixed(1)})`);
    // снаружи кольца — до цоколя — стоять нельзя: на галерею не войти с земли
    for (let rr = G.r1 + 0.02; rr < L.tower.r; rr += 0.05) assert.ok(!B.canStand(L.tower.x + Math.cos(a) * rr, L.tower.z + Math.sin(a) * rr), `стена башни r=${rr.toFixed(2)}`);
    assert.ok(!B.canStand(L.tower.x + Math.cos(a) * (G.r0 - 0.05), L.tower.z + Math.sin(a) * (G.r0 - 0.05)), 'в фонарь не зайти');
  }
  // дверца фонаря и ящик с журналом — на галерее, в двух шагах друг от друга
  const D = lampDoor();
  const J = logBox();
  assert.ok(B.canStand(D.sx, D.sz), 'место у дверцы фонаря');
  assert.ok(Math.hypot(D.sx - J.x, D.sz - J.z) > 1.4, 'ящик не у самой дверцы');
});

test('маяк: путь по винтовой лестнице — внутри башни, вверх без провалов, от порога до люка', () => {
  const T = B.LH.tower;
  const S = spiral();
  const up = climbPath(true);
  const down = climbPath(false);
  assert.deepEqual(down[0], up[up.length - 1], 'вниз — тот же путь обратно');
  let maxRise = 0;
  for (let i = 0; i < up.length; i++) {
    const [x, y, z] = up[i];
    const r = Math.hypot(x - T.x, z - T.z);
    assert.ok(r < innerR(y) - 0.25, `точка ${i} внутри стены (r ${r.toFixed(2)} < ${innerR(y).toFixed(2)})`);
    if (i && i < up.length - 1) maxRise = Math.max(maxRise, (y - up[i - 1][1]) / Math.max(0.01, Math.hypot(x - up[i - 1][0], z - up[i - 1][2])));
  }
  assert.ok(Math.abs(up[0][1] - S.floor) < 1e-9 && up[up.length - 1][1] < B.LH.gal.y - 1.5, 'от пола до головы под люком');
  assert.ok(maxRise < 0.75, `на винтовой лестнице не круче ступеней (кроме лесенки к люку): ${maxRise.toFixed(2)}`);
  // к двери снаружи: последняя точка — порог
  const d = doorPath(B.LH.door.x + B.LH.door.nx * 4, B.LH.door.z + B.LH.door.nz * 4, 18.5);
  assert.ok(Math.hypot(d[2][0] - B.LH.door.x, d[2][2] - B.LH.door.z) < 0.3, 'к порогу');
  // деревья, утёсы и глыбы не встают на лестницу и тропу
  assert.ok(lhClear(-7.7, -80, 0.5) && lhClear(B.LH.route[3][0], B.LH.route[3][1], 0.5), 'лестница и тропа под запретом');
  assert.ok(!lhClear(40, -100, 1), 'а в стороне — нет');
});

test('пещера: от мостков у Каскада — ходом в зал, к сундучку и к заводи', () => {
  const m = C.MOORINGS.find((x) => x.id === 'cave');
  assert.ok(m, 'причал у Каскада');
  assert.ok(C.canSail(m.x, m.z), 'лодка у мостков — на воде, не в кипени водопада');
  assert.ok(C.canStand(m.sx, m.sz), 'место, куда выходят из лодки');
  const K = C.CAVE;
  const pts = [[m.sx, m.sz], ...K.path.map((p) => [p[0], p[1]]), [K.hall.x - 1.5, K.hall.z + 0.6], [K.chest.x + 1.0, K.chest.z + 0.4]];
  const r = walkCheck(C, pts);
  assert.equal(r.blocked, 0, 'до сундучка — без преград');
  assert.ok(r.jump < 0.05, `перепад за шаг ${r.jump.toFixed(3)} м`);
  // пол спускается к заводи почти до воды; в саму заводь не зайти, но туда забрасывают
  const P = K.pool;
  assert.ok(C.canStand(P.x - P.r - 0.4, P.z) && C.standY(P.x - P.r - 0.4, P.z) < 0.5, 'край заводи низко над водой');
  assert.ok(!C.canStand(P.x, P.z), 'в заводь не войти');
  const s = C.spotAt(P.x, P.z);
  assert.equal(s.zone, 'cave');
  assert.ok(s.depth >= 3, 'глубина для сома');
  assert.equal(C.areaAt(K.hall.x, K.hall.z), 'cave');
  // пещера — внутри скалы: над залом и ходом (дальше трёх метров от входа) скала выше потолка
  for (let x = -7; x <= 8.5; x += 0.5)
    for (let z = -104; z <= -94.5; z += 0.5) {
      const f = C.caveFloor(x, z);
      if (f === null) continue;
      const inHall = Math.hypot((x - K.hall.x) / K.hall.rx, (z - K.hall.z) / K.hall.rz) < 1;
      assert.ok(C.groundH(x, z) > f + (inHall ? 6.3 : 3.0), `скала над пещерой (${x}, ${z})`);
    }
  // вход и окно — проёмы прямо в склоне: середина проёма у поверхности скалы
  for (const [hx, hy, hz] of K.holes) assert.ok(Math.abs(C.groundH(hx, hz) - hy) < 6, 'проём — на склоне');
});

test('пещера: где ходят — над головой и вокруг пусто (стены и потолок не задевают)', async () => {
  const { caveSd } = await import('../client/caveplan.js');
  let open = 0;
  let checked = 0;
  for (let x = -8; x <= 9; x += 0.25)
    for (let z = -104; z <= -92.6; z += 0.25) {
      const f = C.caveFloor(x, z);
      if (f === null) continue;
      checked++;
      let ok = true;
      for (let h = 0.25; h <= 1.85; h += 0.2) if (caveSd(x, f + h, z) > -0.05) ok = false;
      if (ok) open++;
    }
  assert.ok(checked > 300, `точек пола ${checked}`);
  assert.ok(open / checked > 0.985, `пусто над полом в ${((open / checked) * 100).toFixed(1)} % точек`);
  // над заводью — пусто до воды, под водой — чаша
  const P = C.CAVE.pool;
  assert.ok(caveSd(P.x, 0.5, P.z) < 0 && caveSd(P.x, -1.5, P.z) < 0, 'над заводью и в чаше — пустота');
  assert.ok(caveSd(P.x, -P.depth, P.z) > 0, 'дно чаши — скала');
});

test('пещера: в заводи чаще берёт редкая рыба чаши', () => {
  const at = (zone) => speciesWeights({ zone, depth: 3.4, pier: false }, 'live', 9, 'cascade', {});
  const share = (list) => {
    const all = list.reduce((s, e) => s + e.w, 0);
    return list.filter((e) => e.f.rar >= 2).reduce((s, e) => s + e.w, 0) / all;
  };
  const cave = at('cave');
  assert.ok(cave.length >= 4, 'в заводи есть кому клевать');
  assert.ok(share(cave) > share(at('falls')) && share(cave) > share(at('mid')) && share(cave) > 0.5, `редкой рыбы в заводи ${(share(cave) * 100).toFixed(0)} %`);
});

test('находки: что записано, что даёт и что переживает сохранение', () => {
  const p = newProfile();
  assert.deepEqual(p.places, {});
  assert.deepEqual(placesCount(p), { got: 0, all: 12 });
  assert.equal(markPlace(p, 'lh', 'at', 100).fresh, true);
  assert.equal(markPlace(p, 'lh', 'at', 200).fresh, false, 'пришёл второй раз — не новость');
  assert.equal(markPlace(p, 'lh', 'log', 300).fresh, true);
  assert.equal(markPlace(p, 'lh', 'log', 400).fresh, false);
  assert.equal(markPlace(p, 'lh', 'chest').fresh, false, 'у маяка сундучка нет');
  assert.equal(markPlace(p, 'nowhere', 'at').fresh, false);
  const c0 = p.coins;
  const r = markPlace(p, 'cave', 'chest', 500);
  assert.equal(r.coins, CAVE_CHEST_COINS);
  assert.equal(p.coins, c0 + CAVE_CHEST_COINS, 'монеты — один раз');
  assert.equal(p.home.finds.chest, 1, 'сундучок — на полку в домике');
  assert.equal(markPlace(p, 'cave', 'chest').coins, 0, 'второй раз — ничего');
  assert.equal(p.coins, c0 + CAVE_CHEST_COINS);
  assert.ok(p.places.cave.at, 'нашёл находку — значит, был на месте');
  assert.deepEqual(placesCount(p), { got: 2, all: 12 });
  // сохранение: чужие поля и мусор уходят, известное остаётся
  const q = JSON.parse(JSON.stringify(p));
  q.places.lh.junk = 5;
  q.places.moon = { at: 1 };
  q.places.cave.pool = 'x';
  fixProfile(q);
  assert.deepEqual(q.places, { lh: { at: 100, log: 300 }, cave: { at: 500, chest: 500 } });
  const old = { name: 'Старый', coins: 10 };
  fixProfile(old);
  assert.deepEqual(old.places, {}, 'старое сохранение — без мест');
  assert.equal(fixPlaces({ places: [1, 2] }).places.constructor, Object);
  assert.ok(PLACES.lh.finds.includes('photo') && PLACES.cave.finds.includes('pool'));
  assert.ok(LOG_TEXT[LOG_TEXT.length - 1].includes('Водопадн'), 'журнал ведёт в пещеру за водопадом');
});

// ───── этап 62: ещё четыре места ─────

test('маяк на Маячной скале: от мостков по лестнице, через калитку — до двери, без щелей и высоких ступеней', () => {
  const L = BL.LH;
  const S = L.stairs;
  assert.equal(L.place, 'lhb');
  const x1 = (S.x1[0] + S.x1[1]) / 2;
  const x2 = (S.x2[0] + S.x2[1]) / 2;
  const route = [[46, -86.1], [x1, -86.1], [x1, S.mid + 0.6], [x2, S.mid + 0.6], [x2, (S.top + S.topS) / 2], ...L.route];
  const r = walkCheck(BL, route);
  assert.equal(r.blocked, 0, 'вся дорога проходима');
  assert.ok(r.jump < 0.09, `перепад за шаг ${r.jump.toFixed(3)} м`);
  assert.ok(Math.atan(S.k) * 180 / Math.PI < 33, 'марши не круче 33°');
  assert.ok(Math.abs(S.yTop - BL.groundH(S.end, S.endZ)) < 0.01, 'верхняя площадка вровень с макушкой');
  for (let z = S.foot; z >= S.turn; z -= 0.25) for (const x of S.x1) assert.ok(S.y0 + (S.foot - z) * S.k - BL.groundH(x, z) > 0.3, `первый марш над водой и камнем (${x}, ${z.toFixed(2)})`);
  for (let z = S.turn; z <= S.top; z += 0.25) for (const x of S.x2) assert.ok(S.yMid + (z - S.turn) * S.k - BL.groundH(x, z) > 0.3, `второй марш над скалой (${x}, ${z.toFixed(2)})`);
  // у двери — там же, где у маяка в бухте: в 1,9 м перед порогом
  const D = L.door;
  assert.ok(BL.canStand(D.x + D.nx * 1.9, D.z + D.nz * 1.9), 'перед дверью');
  assert.ok(!BL.canStand(L.tower.x, L.tower.z + 3.5), 'цоколь маяка');
  assert.ok(!BL.canStand(BL.COTTAGE.x, BL.COTTAGE.z), 'домик смотрителя');
  // галерея: кольцо на высоте модели, с макушки на неё не попасть
  for (let a = 0; a < Math.PI * 2; a += 0.5) {
    const rr = (L.gal.r0 + L.gal.r1) / 2;
    const x = L.tower.x + Math.cos(a) * rr;
    const z = L.tower.z + Math.sin(a) * rr;
    assert.ok(BL.canStand(x, z) && Math.abs(BL.standY(x, z) - L.gal.y) < 1e-9, `кольцо галереи (${a.toFixed(1)})`);
  }
  // со скалы не сойти с обрыва, с воды на неё не забраться (кроме лестницы)
  assert.ok(!BL.canStand(BL.LIGHT_ROCK.x + BL.lightR(0) - 1.5, BL.LIGHT_ROCK.z), 'край обрыва');
  assert.ok(!BL.canStand(BL.LIGHT_ROCK.x, BL.LIGHT_ROCK.z - BL.lightR(-Math.PI / 2) - 0.5), 'у подножия скалы с воды');
  // с мостков не запрыгнуть на верхнюю площадку (она над концом мостков)
  let gap = 0;
  for (let x = 49.8; x < 51.4; x += 0.02) if (!BL.canStand(x, -85.9)) gap += 0.02;
  assert.ok(gap > 0.15, `между концом мостков и верхней площадкой ${gap.toFixed(2)} м преграды`);
});

test('хижина Ирмы: с мостков по ступеням в дверь, внутри — к столу и к очагу; стены и вещи не пускают', () => {
  const H = MG.HUT;
  const P = MG.HUT_PLAN;
  const m = MG.MOORINGS.find((q) => q.id === 'hut');
  const r = walkCheck(MG, [[m.sx, m.sz], [H.x, P.zb + 1.6], [H.x, P.zb - 0.6], [H.x, P.za + 1.5], [P.xa + 0.95, P.za + 1.3]]);
  assert.equal(r.blocked, 0, 'от каноэ до очага — без преград');
  assert.ok(r.jump < 0.09, `ступени без рывков: ${r.jump.toFixed(3)} м за шаг`);
  assert.ok(Math.abs(MG.standY(H.x, P.za + 2) - H.floor) < 1e-9 && MG.hutInside(H.x, P.za + 2), 'внутри — на полу хижины');
  // стены: мимо двери не пройти
  assert.ok(!MG.canStand(H.x - 2, P.zb), 'фасад');
  assert.ok(!MG.canStand(P.xa, P.za + 3) && !MG.canStand(P.xb, P.za + 3) && !MG.canStand(H.x, P.za), 'стены');
  // вещи: стол, очаг, гамак, сундук
  assert.ok(!MG.canStand(P.table.x, P.table.z), 'сквозь стол');
  assert.ok(!MG.canStand((P.hearth.x0 + P.hearth.x1) / 2, (P.hearth.z0 + P.hearth.z1) / 2), 'сквозь очаг');
  assert.ok(!MG.canStand(P.hammock.x, (P.hammock.z0 + P.hammock.z1) / 2), 'сквозь гамак');
  assert.ok(!MG.canStand((P.chest.x0 + P.chest.x1) / 2, (P.chest.z0 + P.chest.z1) / 2), 'сквозь сундук');
  // находки: до каждой можно дотянуться (меньше 0,95 м) с пола
  for (const k of PLACES.hut.finds) {
    const S = MG.HUT_SPOTS[k];
    let near = Infinity;
    for (let x = P.xa; x < P.xb; x += 0.05) for (let z = P.za; z < P.zb; z += 0.05) if (MG.canStand(x, z)) near = Math.min(near, Math.hypot(x - S.x, z - S.z));
    assert.ok(near < (k === 'jar' ? 1.05 : 0.8), `${k}: ближе всего ${near.toFixed(2)} м`); // банку берут через очаг (main.js: до 1,25 м)
  }
  // с мостков сбоку на верхние ступени не встать (только спереди)
  assert.ok(!MG.canStand(H.x - 0.6, P.zb + 0.4) && !MG.canStand(H.x + 0.8, P.zb + 0.4), 'косоуры');
});

test('затонувший корабль: плот у борта, лодка встаёт к нему, корпус лодку не пускает', () => {
  const W = B.WRECK_RAFT;
  const m = B.MOORINGS.find((q) => q.id === 'wreck');
  assert.ok(m && B.canSail(m.x, m.z), 'лодка у плота — на воде');
  assert.ok(B.canStand(m.sx, m.sz) && B.onRaft(m.sx, m.sz), 'выходят на плот');
  assert.ok(Math.abs(B.standY(W.lx, W.lz) - W.y) < 1e-9 && B.canStand(W.lx, W.lz), 'у трапа — на плоту');
  const d = Math.hypot(m.x - m.sx, m.z - m.sz);
  assert.ok(d > 1.5 && d < 3.6, `от плота до лодки ${d.toFixed(1)} м`);
  // корпус: от середины поперёк — к лодке не пробраться ближе борта
  const [hx, hz] = W.hull;
  assert.ok(!B.canSail(hx, hz) && !B.canSail(hx + W.ax[0] * 5, hz + W.ax[1] * 5), 'сквозь корабль не проплыть');
  assert.ok(!B.canSail(W.x, W.z), 'сквозь плот — тоже');
  // в воду с плота не сойти
  assert.ok(!B.canStand(W.x + W.px[0] * 1.3, W.z + W.px[1] * 1.3), 'за краем плота — вода');
});

test('находки этапа 62: монеты и сундук капитана на полку; записки ведут по кругу', () => {
  const p = newProfile();
  const c0 = p.coins;
  for (const [place, k] of [['cabin', 'box'], ['hut', 'jar'], ['wreck', 'captain']]) {
    const r = markPlace(p, place, k, 1000);
    assert.equal(r.fresh, true);
    assert.equal(r.coins, FIND_COINS[k], `${k}: монеты`);
    assert.equal(markPlace(p, place, k).coins, 0, `${k}: второй раз — ничего`);
  }
  assert.equal(p.coins, c0 + FIND_COINS.box + FIND_COINS.jar + FIND_COINS.captain);
  assert.equal(p.home.finds.chest, 1, 'сундук капитана — на полку в домике');
  for (const id of ['lhb', 'cabin', 'hut', 'wreck']) for (const k of PLACES[id].finds) assert.ok(FIND_NAMES[k], `название находки ${k}`);
  assert.deepEqual(placesCount(p), { got: 3, all: 12 });
  // круг: скала → избушка → корабль → хижина → скала
  assert.ok(LOG_B_TEXT[LOG_B_TEXT.length - 1].includes('Соснов'), 'журнал скалы — на Сосновое озеро');
  assert.ok(DIARY_TEXT[DIARY_TEXT.length - 1].includes('Чайк'), 'дневник — к «Чайке»');
  assert.ok(CAPTAIN_NOTE.includes('хижин'), 'записка капитана — в хижину');
  assert.ok(BOOK_TEXT[BOOK_TEXT.length - 1].includes('Маячн'), 'тетрадь Ирмы — на Маячную скалу');
  const q = JSON.parse(JSON.stringify(p));
  fixProfile(q);
  assert.deepEqual(Object.keys(q.places).sort(), ['cabin', 'hut', 'wreck']);
});
