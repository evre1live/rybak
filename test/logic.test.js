import test from 'node:test';
import assert from 'node:assert/strict';
import { FISH, FISH_BY_ID, FIGHT_STYLES, ITEMS, RODS, ZONES, CATS, clockHours, dayPart, fmtClock, DAY_REAL_SEC, zonesOf, fishOf, locsOf, zoneInfo } from '../shared/data.js';
import { LOCATIONS, LOC_BY_ID, cleanLoc, canHost } from '../shared/locations.js';
import * as L from '../shared/logic.js';

const rng = () => L.mulberry32(42);

test('данные согласованы: у каждой рыбы есть зона, наживка и внешний вид', () => {
  const ids = new Set();
  for (const f of FISH) {
    assert.ok(!ids.has(f.id), f.id);
    ids.add(f.id);
    assert.ok(f.w[0] > 0 && f.w[1] > f.w[0], f.id);
    for (const z of Object.keys(f.zones)) assert.ok(ZONES[z], `${f.id}: зона ${z}`);
    for (const [loc, zs] of Object.entries(f.at || {})) {
      assert.ok(LOC_BY_ID[loc] && loc !== 'bay', `${f.id}: локация ${loc}`);
      for (const z of Object.keys(zs)) assert.ok(ZONES[z], `${f.id}: зона ${z} на локации ${loc}`);
    }
    assert.ok(locsOf(f).length >= 1, `${f.id}: водится хоть на одной локации`);
    for (const b of Object.keys(f.baits)) assert.ok(ITEMS[b] && ITEMS[b].cat === 'tackle', `${f.id}: наживка ${b}`);
    assert.ok(f.look && f.look.shape && f.look.lenK, f.id);
    assert.ok(Object.keys(f.baits).length || f.lure > 0, f.id);
  }
  const itemIds = CATS.flatMap((c) => c.items.map((i) => i.id));
  assert.equal(new Set(itemIds).size, itemIds.length);
});

test('каждую рыбу можно поймать хоть где-то и хоть на что-то — на своей локации, и только на ней', () => {
  const r = rng();
  const HEAVY = { heavy: true };
  const tackles = Object.values(ITEMS).filter((i) => i.count).map((i) => i.id);
  const all = new Set();
  for (const loc of LOCATIONS) {
    const caught = new Set();
    for (const zone of Object.keys(ZONES)) for (const tk of tackles) for (const hour of [6, 12, 19, 23]) {
      const spot = { zone, depth: ['sea', 'current'].includes(zone) ? 30 : ['deep', 'arch', 'pit', 'edge', 'channel', 'bank', 'reef'].includes(zone) ? 12 : 3, pier: zone === 'pier', hot: true };
      // с морской удочкой: гиганты берут только на неё
      for (const e of L.speciesWeights(spot, tk, hour, loc.id, HEAVY)) caught.add(e.f.id);
      for (const e of L.speciesWeights(spot, tk, hour, loc.id)) assert.ok(!e.f.giant, `${loc.id}: гигант ${e.f.id} на лёгкую снасть не берёт`);
      const c = L.rollFish(spot, tk, hour, r, loc.id, HEAVY);
      assert.ok(c.w > 0 && (c.junk || FISH_BY_ID[c.sp]));
      assert.ok(c.junk || Object.keys(zonesOf(FISH_BY_ID[c.sp], loc.id)).length, `${loc.id}: ${c.sp} здесь не водится`);
    }
    const here = fishOf(loc.id);
    assert.deepEqual([...caught].sort(), here.map((f) => f.id).sort(), `${loc.id}: ловится ровно рыба этой локации`);
    assert.ok(here.length >= 12, `${loc.id}: видов ${here.length}`);
    for (const id of caught) all.add(id);
  }
  assert.equal(all.size, FISH.length, FISH.filter((f) => !all.has(f.id)).map((f) => f.id).join());
  // без указания локации — бухта, как раньше
  assert.deepEqual(L.speciesWeights({ zone: 'pier', depth: 3, pier: true }, 'worm', 12).map((e) => e.f.id), L.speciesWeights({ zone: 'pier', depth: 3, pier: true }, 'worm', 12, 'bay').map((e) => e.f.id));
  assert.equal(fishOf('bay').length, 26);
});

test('локации: список, подписи зон, кто может открыть комнату', () => {
  assert.deepEqual(LOCATIONS.map((l) => l.id), ['bay', 'lake', 'keys', 'blue', 'cascade', 'mangrove', 'marina']);
  for (const l of LOCATIONS) {
    assert.ok(l.name.length > 3 && l.sub && l.about && l.place && /^img\/place-\w+\.webp$/.test(l.img) && l.pin.length === 2 && l.level >= 1, l.id);
    assert.ok(l.say.enter && l.say.back && l.say.top, `${l.id}: слова для сообщений`);
    for (const z of Object.keys(l.zones)) assert.ok(ZONES[z], `${l.id}: зона ${z}`);
  }
  assert.equal(cleanLoc('lake'), 'lake');
  assert.equal(cleanLoc('mars'), 'bay');
  assert.equal(cleanLoc(undefined), 'bay');
  assert.equal(cleanLoc({ toString: () => 'lake' }), 'bay');
  assert.ok(canHost('bay', 1) && !canHost('lake', 1) && canHost('lake', LOC_BY_ID.lake.level));
  assert.equal(zoneInfo('falls').hint, ZONES.falls.hint);
  assert.notEqual(zoneInfo('falls', 'lake').hint, ZONES.falls.hint);
  assert.equal(zoneInfo('falls', 'lake').name, ZONES.falls.name);
  // турнир: рыба не с этой локации в зачёт не идёт
  const s = L.tourBlank();
  assert.equal(L.tourAdd(s, { sp: 'tunec', w: 20 }, 1, 'lake'), false);
  assert.equal(L.tourAdd(s, { sp: 'taimen', w: 20 }, 1, 'lake'), true);
  assert.equal(L.tourAdd(s, { sp: 'taimen', w: 20 }, 2, 'bay'), false);
  assert.equal(L.tourAdd(s, { sp: 'tunec', w: 20 }, 3), true);
});

test('вес рыбы в пределах вида, трофеи редки', () => {
  const r = rng();
  let trophy = 0;
  let n = 0;
  for (let i = 0; i < 4000; i++) {
    const c = L.rollFish({ zone: 'mid', depth: 4, hot: false }, 'worm', 12, r);
    if (c.junk) continue;
    const f = FISH_BY_ID[c.sp];
    assert.ok(c.w >= f.w[0] - 1e-9 && c.w <= f.w[1] + 1e-9);
    n++;
    if (c.trophy) trophy++;
  }
  assert.ok(trophy / n < 0.12 && trophy > 0);
});

test('поклёвка: в разумных пределах, на косяке быстрее', () => {
  const p = L.newProfile();
  const kit = L.kitStats(p);
  const r = rng();
  const avg = (hot) => {
    let s = 0;
    for (let i = 0; i < 3000; i++) {
      const d = L.biteDelay({ zone: 'mid', depth: 4, hot }, 'worm', 12, kit, r);
      assert.ok(d.t >= 2.5 && d.t <= 28);
      s += d.t;
    }
    return s / 3000;
  };
  const a = avg(false);
  const b = avg(true);
  assert.ok(a > 7 && a < 14, String(a));
  assert.ok(b < a * 0.75);
});

test('вываживание: мелочь ловится стартовой удочкой, великан на ней рвёт леску у новичка', () => {
  const p = L.newProfile();
  const kit = L.kitStats(p);
  const r = rng();
  let ok = 0;
  for (let i = 0; i < 100; i++) if (L.botFight({ sp: 'okun', w: 0.5 }, kit, r, 0.5).result === 'landed') ok++;
  assert.ok(ok >= 95, 'окунь ' + ok);
  let snap = 0;
  for (let i = 0; i < 100; i++) if (L.botFight({ sp: 'som', w: 30 }, kit, r, 0.5).result !== 'landed') snap++;
  assert.ok(snap >= 95, 'сом ' + snap);
});

test('вываживание: если держать кнопку не отпуская — леска рвётся; если не мотать — рыба сходит', () => {
  const kit = L.kitStats(L.newProfile());
  const r = rng();
  const s = L.fightInit({ sp: 'kefal', w: 1.5 }, kit, r);
  for (let i = 0; i < 3000 && !s.result; i++) L.fightStep(s, { reel: true, steer: 0 }, 1 / 30, kit, r);
  assert.equal(s.result, 'snap');
  const s2 = L.fightInit({ sp: 'kefal', w: 1.5 }, kit, r);
  for (let i = 0; i < 3000 && !s2.result; i++) L.fightStep(s2, { reel: false, steer: 0 }, 1 / 30, kit, r);
  assert.equal(s2.result, 'escape');
});

// снасть для проверок вываживания: стартовая — из нового профиля, остальные собираем
const kitOf = (rod, line, reel, hook, net) => {
  const p = L.newProfile();
  Object.assign(p.equip, { rod, line, reel, hook });
  if (net) p.owned.net = true;
  return L.kitStats(p);
};
const MID = () => kitOf('rod3', 'line2', 'reel2', 'hook2', true);
const TOP = () => kitOf('rod6', 'line4', 'reel4', 'hook4', true);
const half = () => 0.5; // «случай», при котором всё происходит по среднему
const DT = 1 / 30;

test('манеры: у каждой рыбы своя, все семь в деле; у легенд два «вторых дыхания», у гиганта одно, у мусора — ничего', () => {
  const used = new Set();
  const kit = L.kitStats(L.newProfile());
  for (const f of FISH) {
    assert.ok(FIGHT_STYLES[f.style] && FIGHT_STYLES[f.style].name && FIGHT_STYLES[f.style].tip, f.id);
    assert.ok(L.STYLE_K[f.style], f.id);
    used.add(f.style);
    const s = L.fightInit({ sp: f.id, w: f.w[0] }, kit, half);
    assert.equal(s.style, f.style, f.id);
    assert.equal(s.boss, f.rar >= 4 ? 2 : f.giant ? 1 : 0, f.id);
    assert.equal(s.giant, !!f.giant, f.id);
  }
  assert.deepEqual([...used].sort(), Object.keys(FIGHT_STYLES).sort());
  assert.ok(FISH.filter((f) => f.rar >= 4).length >= 3);
  const junk = L.fightInit({ sp: 'boot', w: 1, junk: true }, kit, half);
  assert.equal(junk.style, 'plain');
  assert.equal(junk.boss, 0);
});

test('свеча: опасная зона начинается раньше, подмотка рвёт леску, отпущенная леска успевает ослабнуть', () => {
  const kit = L.kitStats(L.newProfile()); // щука на стартовой снасти — рыба в полную силу
  const start = () => {
    const s = L.fightInit({ sp: 'shuka', w: 4 }, kit, half);
    assert.ok(s.rho >= 1, String(s.rho));
    s.next = 'run';
    s.warned = true; // всплеск-предупреждение уже был
    s.phaseT = 0;
    s.T = 0.6;
    return s;
  };
  const a = start();
  assert.deepEqual(L.fightStep(a, { reel: false, steer: 0 }, DT, kit, half), ['run', 'jump']);
  assert.ok(a.jumpT > 0.7);
  assert.equal(L.dangerAt(a), L.T_DANGER, 'первые доли секунды — время заметить');
  for (let i = 0; i < 8; i++) L.fightStep(a, { reel: false, steer: 0 }, DT, kit, half);
  assert.equal(L.dangerAt(a), L.T_JUMP);
  for (let i = 0; i < 12; i++) L.fightStep(a, { reel: false, steer: 0 }, DT, kit, half);
  assert.equal(a.result, null);
  assert.ok(a.T < 0.45, 'отпустили — ослабла: ' + a.T.toFixed(2));
  assert.equal(a.slack, 0, 'в прыжке слабина сходом не грозит');
  for (let i = 0; i < 6; i++) L.fightStep(a, { reel: false, steer: 0 }, DT, kit, half);
  assert.equal(L.dangerAt(a), L.T_DANGER, 'рыба в воде — зона прежняя');
  // тот же прыжок, но кнопку не отпустили
  const b = start();
  let n = 0;
  while (!b.result && n < 30) {
    L.fightStep(b, { reel: true, steer: 0 }, DT, kit, half);
    n++;
  }
  assert.equal(b.result, 'snap');
  assert.ok(n * DT < 0.75, 'обрыв ещё в воздухе: ' + (n * DT).toFixed(2));
  // без свечи та же отпущенная леска в рывке почти не слабнет
  const c = start();
  c.style = 'bulldog';
  L.fightStep(c, { reel: false, steer: 0 }, DT, kit, () => 0.99);
  assert.equal(c.jumpT, 0);
  for (let i = 0; i < 20; i++) L.fightStep(c, { reel: false, steer: 0 }, DT, kit, half);
  assert.ok(c.T > 0.55, c.T.toFixed(2));
});

test('присоска: залегла — ни с места, пока не оторвёшь натяжением у верхней границы нормы', () => {
  const kit = L.kitStats(L.newProfile());
  const s = L.fightInit({ sp: 'skat', w: 12 }, kit, half);
  s.phase = 'run';
  s.next = 'calm';
  s.phaseT = 0;
  s.p = 0.4;
  s.T = 0.4;
  const ev = L.fightStep(s, { reel: true, steer: 0 }, DT, kit, half);
  assert.ok(ev.includes('stuck'), ev.join());
  const p0 = s.p;
  // мотаем на слабой леске — рыба не идёт
  for (let i = 0; i < 6; i++) L.fightStep(s, { reel: s.T < 0.5, steer: 0 }, DT, kit, half);
  assert.equal(s.p, p0);
  assert.equal(s.lift, 0);
  // держим у верхней границы нормы — отрывается
  let got = null;
  let n = 0;
  while (!got && n < 300) {
    const e = L.fightStep(s, { reel: s.T < 0.7, steer: 0 }, DT, kit, half);
    assert.ok(!e.includes('stuck'), 'пока лежит, заново не залегает');
    if (e.includes('unstuck')) got = n * DT;
    n++;
  }
  assert.ok(got != null && got < 4, String(got));
  assert.ok(s.p > p0, 'оторвали — подалась');
  assert.equal(s.stuck, 0);
  assert.ok(s.stickCd > 5, 'какое-то время больше не залегает');
  // а если ничего не делать, снимется сама, но не скоро
  const z = L.fightInit({ sp: 'skat', w: 12 }, kit, half);
  Object.assign(z, { phase: 'run', next: 'calm', phaseT: 0, p: 0.4 });
  L.fightStep(z, { reel: false, steer: 0 }, DT, kit, half);
  assert.equal(z.stuck, 1);
  z.slack = -100; // сход нас тут не интересует
  let t = 0;
  while (z.stuck && t < 20) {
    L.fightStep(z, { reel: false, steer: 0 }, DT, kit, half);
    z.slack = -100;
    t += DT;
  }
  assert.ok(t > 8 && t < 10, t.toFixed(1));
});

test('хитрец: не увёл от укрытия — леска заходит за камни; увёл — нет', () => {
  const kit = L.kitStats(L.newProfile());
  const start = () => {
    const s = L.fightInit({ sp: 'ugor', w: 2.5 }, kit, half);
    s.next = 'run';
    s.warned = true;
    s.phaseT = 0;
    s.T = 0.35;
    return s;
  };
  const a = start();
  assert.deepEqual(L.fightStep(a, { reel: false, steer: 0 }, DT, kit, half), ['run']);
  assert.ok(a.dir === 1 || a.dir === -1);
  let wraps = 0;
  let at = 0;
  let before = 0;
  for (let i = 0; i < 45 && a.phase === 'run'; i++) {
    const T0 = a.T;
    if (L.fightStep(a, { reel: false, steer: 0 }, DT, kit, half).includes('wrap')) {
      wraps++;
      at = i * DT;
      before = T0;
      assert.ok(a.T - T0 > 0.1, 'натяжение подскочило');
    }
  }
  assert.equal(wraps, 1);
  assert.ok(at > 1 && at < 1.2, at.toFixed(2));
  assert.ok(before < L.T_DANGER);
  const b = start();
  L.fightStep(b, { reel: false, steer: 0 }, DT, kit, half);
  for (let i = 0; i < 45 && b.phase === 'run'; i++) assert.ok(!L.fightStep(b, { reel: false, steer: -b.dir }, DT, kit, half).includes('wrap'));
  assert.equal(b.wrapT, 0);
  assert.ok(b.T < a.T);
});

test('тяжеловес идёт к берегу, только пока леска внатяг; трясун дёргает стрелку', () => {
  const kit = L.kitStats(L.newProfile());
  const gain = (T, style) => {
    const s = L.fightInit({ sp: 'som', w: 20 }, kit, half);
    s.style = style;
    s.T = T;
    const p0 = s.p;
    L.fightStep(s, { reel: true, steer: 0 }, DT, kit, half);
    return s.p - p0;
  };
  assert.ok(gain(0.4, 'bulldog') < gain(0.6, 'bulldog') * 0.5);
  assert.ok(Math.abs(gain(0.4, 'plain') - gain(0.6, 'plain')) < 1e-9);
  assert.ok(Math.abs(gain(0.6, 'bulldog') - gain(0.6, 'plain')) < 1e-9);
  // трясун: без кнопки стрелка у обычной рыбы идёт ровно вниз, у трясуна — с рывками вверх
  const path = (style) => {
    const s = L.fightInit({ sp: 'okun', w: 1.2 }, kit, half);
    s.style = style;
    s.rho = 1.2; // рыба в полную силу снасти: у слабой тряска вдвое меньше
    s.phaseT = 9;
    let ups = 0;
    for (let i = 0; i < 30; i++) {
      const T0 = s.T;
      L.fightStep(s, { reel: false, steer: 0 }, DT, kit, half);
      if (s.T > T0) ups++;
    }
    return ups;
  };
  assert.equal(path('plain'), 0);
  assert.ok(path('thrash') >= 5);
});

test('легенда дважды собирается с силами: забирает часть пути и рвёт; время боя при этом не сбрасывается', () => {
  const kit = TOP();
  const f = FISH_BY_ID.mech;
  const w = f.w[0] + (f.w[1] - f.w[0]) * 0.28;
  const s = L.fightInit({ sp: 'mech', w }, kit, half);
  s.p = 0.449;
  s.fat = 20;
  const t0 = s.t;
  let ev = L.fightStep(s, { reel: true, steer: 0 }, DT, kit, half);
  for (let i = 0; i < 8 && !ev.includes('rage'); i++) ev = L.fightStep(s, { reel: true, steer: 0 }, DT, kit, half);
  assert.ok(ev.includes('rage'));
  assert.equal(s.boss, 1);
  assert.ok(s.p < 0.37 && s.p > 0.33, s.p.toFixed(3));
  assert.ok(s.fat < 16 && s.fat > 14, 'усталость частью сброшена');
  assert.ok(s.t > t0, 'часы боя идут вперёд');
  assert.equal(s.warned, true);
  // рывок приходит через полсекунды, он длиннее и сильнее обычного
  let ran = false;
  for (let i = 0; i < 25 && !ran; i++) ran = L.fightStep(s, { reel: false, steer: 0 }, DT, kit, half).includes('run');
  assert.ok(ran);
  assert.ok(s.t - t0 > 0.5 && s.t - t0 < 1);
  // весь бой: у легенды два «вторых дыхания», у обычной рыбы — ни одного; сильный рыбак на лучшей снасти вытаскивает
  const r = rng();
  let ok = 0;
  let long = 0;
  for (let i = 0; i < 60; i++) {
    const b = L.botFight({ sp: 'mech', w }, kit, r, 0.85);
    if (b.result === 'landed') {
      ok++;
      assert.equal(b.seen.rage, 2);
      assert.ok(b.seen.jump >= 1);
    } else assert.ok((b.seen.rage || 0) <= 2);
    long += b.t;
  }
  assert.ok(ok >= 57, 'меч-рыба ' + ok);
  assert.ok(long / 60 > 25 && long / 60 < 50, (long / 60).toFixed(0));
  const plain = L.botFight({ sp: 'shuka', w: 4 }, MID(), r, 0.85);
  assert.equal(plain.result, 'landed');
  assert.equal(plain.seen.rage, undefined);
});

test('баланс манер: мелочь ловится у всех, редкая рыба на своей снасти — у умелого, легенды на лучшей — тоже', () => {
  const r = rng();
  const rate = (sp, k, kit, skill, n = 80) => {
    const f = FISH_BY_ID[sp];
    const w = f.w[0] + (f.w[1] - f.w[0]) * k;
    let ok = 0;
    for (let i = 0; i < n; i++) if (L.botFight({ sp, w }, kit, r, skill, 900).result === 'landed') ok++;
    return (100 * ok) / n;
  };
  const start = L.kitStats(L.newProfile());
  for (const f of FISH.filter((x) => x.rar === 0)) assert.ok(rate(f.id, 0.28, start, 0.5, 40) >= 95, f.id);
  const mid = MID();
  // рыба океана, джунглей и марины (только «Синий простор» с 8-го уровня, «Водопадная чаша» с 10-го и «Пальмовая
  // марина» с 15-го) — на своей снасти: «Закат Про» с флюорокарбоном
  const sea = kitOf('rod5', 'line3', 'reel3', 'hook3', true);
  const own = (f) => (locsOf(f).every((l) => l === 'blue' || l === 'cascade' || l === 'marina') ? sea : mid);
  for (const f of FISH.filter((x) => x.rar === 1 || x.rar === 2)) assert.ok(rate(f.id, 0.28, own(f), 0.5, 40) >= 95, f.id);
  for (const sp of ['som', 'tunec', 'losos', 'skat']) assert.ok(rate(sp, 0.28, mid, 0.85) >= 80, sp);
  const top = TOP();
  for (const f of FISH.filter((x) => x.rar >= 4)) {
    assert.ok(rate(f.id, 0.28, top, 0.85) >= 96, f.id);
    assert.ok(rate(f.id, 0.8, top, 0.85) >= 94, f.id + ' крупная');
  }
  // а новичку на лучшей снасти крупная меч-рыба и Старик даются не всегда
  assert.ok(rate('mech', 0.8, top, 0.5, 120) < 50);
  assert.ok(rate('starik', 0.8, top, 0.5, 120) < 60);
});

test('выслеженная рыба: наживка у крупной тени — клюёт скорее, не хлам и не мелочь; опыта за неё больше', () => {
  const kit = L.kitStats(L.newProfile());
  const spot = (big) => ({ zone: 'pier', depth: 3, pier: true, hot: false, big });
  const r = rng();
  const mean = (big) => {
    let t = 0;
    for (let i = 0; i < 4000; i++) t += L.biteDelay(spot(big), 'worm', 12, kit, r).t;
    return t / 4000;
  };
  const plain = mean(0);
  const seen = mean(0.5);
  assert.ok(seen < plain * 0.62, `поклёвка скорее: ${seen.toFixed(1)} с против ${plain.toFixed(1)} с`);
  const roll = (big, n = 3000) => {
    const out = { junk: 0, u: 0, min: 1, trophy: 0, stalked: 0 };
    for (let i = 0; i < n; i++) {
      const c = L.rollFish(spot(big), 'worm', 12, r);
      if (c.junk) { out.junk++; continue; }
      const f = FISH_BY_ID[c.sp];
      const u = (c.w - f.w[0]) / (f.w[1] - f.w[0]);
      out.u += u / n;
      out.min = Math.min(out.min, u);
      if (c.trophy) out.trophy++;
      if (c.stalked) out.stalked++;
    }
    return out;
  };
  const a = roll(0);
  const small = roll(0.05);
  const big = roll(1);
  assert.ok(a.junk > 50 && a.stalked === 0, 'обычный заброс у причала: бывает и хлам — ' + a.junk);
  assert.equal(small.junk + big.junk, 0, 'выслеженная рыба — не хлам');
  assert.equal(small.stalked, 3000);
  assert.ok(small.min > 0.34 && big.min > 0.74, `нижняя граница веса растёт с тенью: ${small.min.toFixed(2)} и ${big.min.toFixed(2)}`);
  assert.ok(a.u < 0.3 && small.u > 0.4 && big.u > 0.78, `в среднем: ${a.u.toFixed(2)} → ${small.u.toFixed(2)} → ${big.u.toFixed(2)}`);
  assert.ok(big.trophy > 1200 && big.trophy < 2700 && small.trophy < 400, `трофеи: у крупной тени — половина, у мелкой — редко (${big.trophy}, ${small.trophy})`);
  // опыт и счёт в журнале
  const c = { sp: 'okun', w: 0.6, len: 30, trophy: false, junk: false };
  assert.ok(L.xpFor({ ...c, stalked: true }) > L.xpFor(c) * 1.15);
  const p = L.newProfile();
  L.recordCatch(p, { ...c, stalked: true }, false);
  L.recordCatch(p, c, false);
  assert.equal(p.stats.stalked, 1);
  assert.equal(L.fixProfile({ ...L.newProfile(), stats: { casts: 3 } }).stats.stalked, 0, 'старым сохранениям счётчик добавляется');
});

test('цены: крупнее — дороже, трофей и спрос добавляют', () => {
  const m = L.marketState('seed', 100);
  assert.equal(m.hot.length, 3);
  for (const f of FISH) assert.ok(m.mult[f.id] >= 0.85 && m.mult[f.id] <= 1.6);
  const a = L.fishValue({ sp: 'okun', w: 0.3 }, null);
  const b = L.fishValue({ sp: 'okun', w: 1.0 }, null);
  const c = L.fishValue({ sp: 'okun', w: 1.0, trophy: true }, null);
  assert.ok(a < b && b < c);
  const same = L.marketState('seed', 101);
  assert.deepEqual(same.mult, m.mult);
  assert.notDeepEqual(L.marketState('seed', 700).mult, m.mult);
});

test('профиль: купить, взять, поймать, продать', () => {
  const p = L.newProfile();
  assert.equal(L.buy(p, 'rod2').ok, false);
  p.coins = 1000;
  assert.equal(L.buy(p, 'rod2').ok, true);
  assert.equal(p.equip.rod, 'rod2');
  assert.equal(p.coins, 550);
  assert.equal(L.buy(p, 'rod2').ok, false);
  assert.equal(L.equip(p, 'rod1').ok, true);
  assert.equal(L.equip(p, 'rod6').ok, false);
  assert.equal(L.buy(p, 'shrimp').ok, true);
  assert.equal(p.tackle.shrimp, 10);
  assert.equal(L.equip(p, 'shrimp').ok, true);
  for (let i = 0; i < 10; i++) L.spendTackle(p);
  assert.equal(p.equip.tackle, 'bread');
  assert.equal(L.spendTackle(p).left, Infinity);
  const kit = L.kitStats(p);
  for (let i = 0; i < kit.bagCap; i++) assert.equal(L.addCatch(p, { sp: 'okun', w: 0.4, len: 24 }, kit).ok, true);
  assert.equal(L.addCatch(p, { sp: 'okun', w: 0.4 }, kit).full, true);
  const r = L.recordCatch(p, { sp: 'okun', w: 0.4 }, false);
  assert.ok(r.isNew && r.xp > 0);
  const before = p.coins;
  const one = L.sell(p, 0, null);
  assert.ok(one.ok && one.n === 1);
  const all = L.sell(p, null, null);
  assert.equal(all.n, kit.bagCap - 1);
  assert.equal(p.coins, before + one.total + all.total);
  assert.equal(L.sell(p, null, null).ok, false);
  const fixed = L.fixProfile(JSON.parse(JSON.stringify(p)));
  assert.equal(fixed.coins, p.coins);
  assert.ok(L.fixProfile({ coins: 'x', equip: { rod: 'nope' } }).equip.rod === 'rod1');
});

test('уровни растут, часы идут по кругу', () => {
  assert.equal(L.levelInfo(0).lvl, 1);
  assert.ok(L.levelInfo(5000).lvl > L.levelInfo(500).lvl);
  assert.equal(fmtClock(clockHours(0, 8)), '08:00');
  let prev = clockHours(0, 8);
  let wraps = 0;
  for (let t = 10; t <= DAY_REAL_SEC; t += 10) {
    const h = clockHours(t, 8);
    if (h < prev) wraps++;
    prev = h;
  }
  assert.equal(wraps, 1);
  assert.ok(Math.abs(clockHours(DAY_REAL_SEC, 8) - 8) < 0.05);
  assert.equal(dayPart(12), 'day');
  assert.equal(dayPart(23), 'night');
  assert.ok(RODS.every((r, i) => !i || r.cast > RODS[i - 1].cast));
});

test('погода: одна на всех по зерну комнаты, меняется плавно, в непогоду клюёт чаще', () => {
  // первые пять минут — всегда ясно; дальше по зерну, у двух игроков с одним зерном — одно и то же
  assert.equal(L.weatherAt('room1', 0).kind, 'clear');
  assert.equal(L.weatherAt('room1', 250).rain, 0);
  const kinds = new Set();
  for (let t = 0; t < 400 * L.WEATHER_PERIOD; t += 97) {
    const a = L.weatherAt('room1', t);
    assert.deepEqual(a, L.weatherAt('room1', t));
    assert.ok(L.WEATHER[a.kind] && a.bite >= 1 && a.bite <= 1.3 + 1e-9 && a.cover >= 0 && a.cover <= 1 && a.rain >= 0 && a.rain <= 1 && a.fog >= 0 && a.fog <= 1);
    kinds.add(a.kind);
  }
  assert.deepEqual([...kinds].sort(), ['clear', 'cloudy', 'fog', 'rain', 'storm']);
  // переход без скачков: за секунду ни одна величина не меняется заметно
  let prev = L.weatherAt('room1', 0);
  for (let t = 1; t < 30 * L.WEATHER_PERIOD; t++) {
    const w = L.weatherAt('room1', t);
    for (const k of ['cover', 'rain', 'fog', 'bite']) assert.ok(Math.abs(w[k] - prev[k]) < 0.04, `${k} скачет на ${t}-й секунде`);
    prev = w;
  }
  // насильно заданная погода (для проверок) держится всё время
  assert.equal(L.weatherAt('room1', 12345, 'rain').rain, 1);
  assert.equal(L.weatherAt('room1', 12345, 'fog').kind, 'fog');
  // клёв: в дождь ждать меньше, эхолот показывает больше
  const kit = L.kitStats(L.newProfile());
  const mean = (wx) => {
    const r = rng();
    let s = 0;
    for (let i = 0; i < 3000; i++) s += L.biteDelay({ zone: 'mid', depth: 4, wx }, 'worm', 12, kit, r).t;
    return s / 3000;
  };
  const dry = mean(1);
  const wet = mean(L.WEATHER.rain.bite);
  assert.ok(wet < dry * 0.9 && wet > dry * 0.7, `в дождь ${wet.toFixed(1)} с против ${dry.toFixed(1)} с`);
  assert.ok(L.activity({ zone: 'mid', depth: 4, wx: 1.3 }, 'worm', 12, kit) > L.activity({ zone: 'mid', depth: 4 }, 'worm', 12, kit));
});

test('задания на день: три разной трудности, у всех одинаковые, числа и награды растут с уровнем', () => {
  const kindsSeen = new Set();
  for (let day = 20000; day < 20400; day++) {
    const a = L.makeQuests(day, 1);
    assert.deepEqual(a, L.makeQuests(day, 1));
    assert.equal(a.length, 3);
    assert.deepEqual(a.map((q) => q.tier), [0, 1, 2]);
    assert.equal(new Set(a.map((q) => q.k)).size, 3, 'виды заданий в один день не повторяются');
    for (const q of a) {
      kindsSeen.add(q.k);
      assert.ok(q.n > 0 && q.c === 0 && !q.done);
      const text = L.questText(q);
      assert.ok(text.length > 8 && !/undefined|NaN|\?/.test(text), text);
      if (q.k === 'sp') assert.ok(FISH_BY_ID[q.a] && FISH_BY_ID[q.a].rar <= 1);
      if (q.k === 'zone') assert.ok(ZONES[q.a], q.a);
      const r = L.questReward(q, 1);
      assert.ok(r.coins >= 25 && r.xp >= 20);
    }
    // у опытного игрока те же виды заданий, но числа и награды крупнее
    const b = L.makeQuests(day, 15);
    assert.deepEqual(b.map((q) => [q.k, q.a]), a.map((q) => [q.k, q.a]));
    for (let i = 0; i < 3; i++) {
      assert.ok(b[i].n >= a[i].n);
      assert.ok(L.questReward(b[i], 15).coins > L.questReward(a[i], 1).coins);
    }
    assert.ok(L.questReward(a[2], 1).coins > L.questReward(a[1], 1).coins && L.questReward(a[1], 1).coins > L.questReward(a[0], 1).coins);
  }
  assert.ok(kindsSeen.size >= 12, [...kindsSeen].join());
  // день считается по местному времени: в полночь по Москве (UTC+3) номер меняется
  const msk = -180;
  assert.equal(L.questDay(Date.UTC(2026, 10, 12, 20, 59), msk) + 1, L.questDay(Date.UTC(2026, 10, 12, 21, 1), msk));
});

test('задания: улов, продажа и турнир двигают счёт; награда приходит один раз, за все три — премия', () => {
  const p = L.newProfile();
  assert.equal(L.syncQuests(p, 20000), true);
  assert.equal(L.syncQuests(p, 20000), false, 'в тот же день задания не перевыдаются');
  // собираем свой набор — по одному заданию каждого вида счёта
  const set = (list) => (p.quests = { day: 20000, bonus: false, list: list.map(([k, n, a], tier) => ({ k, n, a, c: 0, tier, done: false, ...(k === 'kinds' ? { s: [] } : {}) })) });
  const okun = (w, extra = {}) => ({ t: 'catch', c: { sp: 'okun', w, junk: false, trophy: false }, zone: 'pier', boat: false, released: false, wx: 'clear', ...extra });
  set([['fish', 2], ['sp', 1, 'plotva'], ['kg', 1]]);
  const coins0 = p.coins;
  let r = L.questEvent(p, { t: 'catch', c: { sp: 'boot', w: 0.5, junk: true } });
  assert.equal(r.done.length, 0, 'хлам в зачёт не идёт');
  assert.equal(p.quests.list[0].c, 0);
  r = L.questEvent(p, okun(0.4));
  assert.deepEqual(p.quests.list.map((q) => q.c), [1, 0, 0.4]);
  assert.equal(L.questCount(p.quests.list[0]), '1 / 2');
  assert.equal(L.questCount(p.quests.list[2]), '0,4 / 1 кг');
  r = L.questEvent(p, okun(0.7));
  assert.deepEqual(r.done.map((q) => q.k), ['fish', 'kg']);
  assert.equal(r.coins, 25 + 130);
  assert.equal(p.coins, coins0 + 155);
  assert.equal(r.bonus, 0);
  r = L.questEvent(p, okun(0.7));
  assert.equal(r.done.length, 0, 'закрытое задание второй раз не платит');
  r = L.questEvent(p, { t: 'catch', c: { sp: 'plotva', w: 0.2 }, zone: 'backwater' });
  assert.deepEqual(r.done.map((q) => q.k), ['sp']);
  assert.ok(r.bonus >= L.QUEST_BONUS && r.coins >= 60, 'все три — премия (награды растут с уровнем, а он от опыта за задания вырос)');
  assert.equal(p.coins, coins0 + 155 + r.coins + r.bonus);
  assert.equal(p.stats.quests, 3);
  assert.equal(L.questEvent(p, okun(1)).bonus, 0, 'премия одна');
  // остальные виды счёта
  set([['kinds', 2], ['zone', 2, 'sea'], ['free', 1]]);
  L.questEvent(p, okun(0.3, { zone: 'sea', released: true }));
  L.questEvent(p, okun(0.3, { zone: 'sea' }));
  assert.deepEqual(p.quests.list.map((q) => [q.c, q.done]), [[1, false], [2, true], [1, true]]);
  L.questEvent(p, { t: 'catch', c: { sp: 'bychok', w: 0.1 }, zone: 'pier' });
  assert.equal(p.quests.list[0].done, true);
  set([['big', 1.2], ['rare', 1, 2], ['trophy', 1]]);
  L.questEvent(p, okun(1.1));
  assert.equal(L.questCount(p.quests.list[0]), 'пока 1,1 кг');
  L.questEvent(p, { t: 'catch', c: { sp: 'karp', w: 3, trophy: true }, zone: 'backwater' });
  assert.deepEqual(p.quests.list.map((q) => q.done), [true, false, true], 'карп — необычная рыба, редкой не считается');
  L.questEvent(p, { t: 'catch', c: { sp: 'shuka', w: 2 }, zone: 'backwater' });
  assert.equal(p.quests.list[1].done, true);
  set([['boat', 1], ['wx', 1], ['sell', 100]]);
  L.questEvent(p, okun(0.3));
  assert.deepEqual(p.quests.list.map((q) => q.c), [0, 0, 0]);
  L.questEvent(p, okun(0.3, { boat: true, wx: 'rain' }));
  L.questEvent(p, { t: 'sell', total: 60 });
  assert.equal(L.questCount(p.quests.list[2]), '60 / 100');
  L.questEvent(p, { t: 'sell', total: 60 });
  assert.deepEqual(p.quests.list.map((q) => q.done), [true, true, true]);
  set([['tour', 1], ['fish', 99], ['fish', 99]]);
  assert.equal(L.questEvent(p, { t: 'tour' }).done.length, 1);
  // новый день — новые задания; сломанное сохранение чинится
  assert.equal(L.syncQuests(p, 20001), true);
  assert.equal(p.quests.list.every((q) => !q.done && q.c === 0), true);
  p.quests = { day: 'x', list: 5 };
  p.stats.quests = 'много';
  L.fixProfile(p);
  assert.equal(p.quests, null);
  assert.equal(p.stats.quests, 0);
  assert.equal(L.questEvent(p, okun(1)).done.length, 0, 'без заданий событие ничего не ломает');
  const old = L.fixProfile({ name: 'Старожил', coins: 5, stats: { caught: 9 } });
  assert.equal(old.stats.caught, 9);
  assert.equal(old.stats.tours, 0);
  assert.equal(old.quests, null);
});

test('турнир: зачёт, таблица, призы и медали', () => {
  const a = L.tourBlank();
  assert.equal(L.tourAdd(a, { sp: 'boot', w: 0.5, junk: true }, 1), false, 'хлам не считается');
  assert.equal(L.tourAdd(a, { sp: 'нет такой', w: 3 }, 1), false);
  assert.equal(L.tourAdd(a, { sp: 'okun', w: 0.4 }, 10), true);
  assert.equal(L.tourAdd(a, { sp: 'okun', w: 999 }, 20), true);
  assert.ok(a.best <= FISH_BY_ID.okun.w[1] * 1.02 + 1e-9, 'вес не больше, чем бывает у вида');
  assert.equal(a.n, 2);
  const b = L.tourBlank();
  L.tourAdd(b, { sp: 'karp', w: 4.2 }, 30);
  const c = L.tourBlank();
  const rows = [{ id: 1, name: 'А', slot: 0, s: a }, { id: 2, name: 'Б', slot: 1, s: b }, { id: 3, name: 'В', slot: 2, s: c }];
  assert.deepEqual(L.tourTable('big', rows).map((r) => [r.id, r.place]), [[2, 1], [1, 2], [3, 0]]);
  assert.deepEqual(L.tourTable('count', rows).map((r) => [r.id, r.place]), [[1, 1], [2, 2], [3, 0]]);
  assert.deepEqual(L.tourTable('sum', rows).map((r) => r.id), [2, 1, 3]);
  assert.equal(L.tourScoreText('count', a), '2 рыбы');
  assert.equal(L.tourScoreText('big', b), '4,2 кг');
  // при равном счёте выше тот, кто набрал его раньше
  const d = L.tourBlank();
  L.tourAdd(d, { sp: 'karp', w: 4.2 }, 5);
  assert.deepEqual(L.tourTable('big', [...rows, { id: 4, name: 'Г', slot: 3, s: d }]).map((r) => r.id).slice(0, 2), [4, 2]);
  // призы: в комнате от двух человек; первое место больше второго; без улова — ничего
  assert.equal(L.tourPrize(1, 1, 300), 0);
  assert.equal(L.tourPrize(0, 4, 300), 0);
  for (const n of [2, 3, 5, 8]) for (const len of L.TOUR_LENS) {
    assert.ok(L.tourPrize(1, n, len) > L.tourPrize(2, n, len) && L.tourPrize(2, n, len) >= 10);
    assert.ok(L.tourPrize(1, n, len) <= 250);
  }
  assert.ok(L.tourPrize(1, 8, 600) > L.tourPrize(1, 2, 180));
  // медали в одиночку: пороги растут от бронзы к золоту, с длиной заплыва и со снастью
  const starter = L.kitStats(L.newProfile());
  for (const kind of Object.keys(L.TOURS)) for (const len of L.TOUR_LENS) {
    const t = L.tourTargets(kind, len, starter);
    assert.ok(t[0] > 0 && t[1] > t[0] && t[2] > t[1], `${kind} ${len}: ${t}`);
    assert.equal(L.tourMedal(kind, len, starter, L.tourBlank()), 0);
  }
  assert.ok(L.tourTargets('sum', 600, starter)[2] > L.tourTargets('sum', 180, starter)[2]);
  assert.ok(L.tourTargets('big', 300, { lineKg: 15 })[2] > L.tourTargets('big', 300, starter)[2]);
  const s = L.tourBlank();
  for (let i = 0; i < 7; i++) L.tourAdd(s, { sp: 'okun', w: 0.3 }, i);
  assert.equal(L.tourMedal('count', 300, starter, s), 3);
  assert.equal(L.tourMedal('count', 600, starter, s), 1);
  assert.ok(L.medalPrize(3, 300) > L.medalPrize(2, 300) && L.medalPrize(2, 300) > L.medalPrize(1, 300) && L.medalPrize(0, 300) === 0);
});

// ───── автоподбор качества (client/perf.js): чистая логика, без отрисовки ─────
import { newTuner, tuneStep, longShare, JIT_BAD, JIT_OK, needDrop, scaleFor, pickQuality, TARGET_MS, BAD_K, MEH_N, BUDGET_MS, FIT_K, HARD_MS, FLOOR, Perf, isSoftware, glowTry, glowFits, glowLooksOk, GLOW_TRY_MS, UP_MS, UP_WORK_MS, dropReal } from '../client/perf.js';

test('«среднее» со свечением: пробуем только с запасом и оставляем, если кадр укладывается в норму', () => {
  assert.ok(glowTry('medium', 6) && !glowTry('medium', GLOW_TRY_MS) && !glowTry('medium', 11), 'пробуем, пока простое «среднее» стоит мало');
  assert.ok(!glowTry('high', 3) && !glowTry('low', 3), 'только на «среднем»: на «высоком» свечение и так есть, «низкому» не до него');
  assert.ok(glowFits(BUDGET_MS) && glowFits(9) && !glowFits(BUDGET_MS + 0.1), 'оставляем, если со свечением кадр в норме');
  assert.ok(GLOW_TRY_MS < BUDGET_MS, 'между порогом пробы и нормой есть запас');
});

test('«среднее» со свечением: кадр сверяется с обычным — чёрный, белый или ровный кадр свечение выключает', () => {
  const plain = { mean: 120, dev: 40 };
  assert.ok(glowLooksOk(plain, { mean: 124, dev: 41 }), 'днём свечение почти не меняет кадр');
  assert.ok(glowLooksOk({ mean: 80, dev: 35 }, { mean: 95, dev: 38 }), 'ночью у огней кадр светлее на пятую часть — это и есть свечение');
  assert.ok(!glowLooksOk(plain, { mean: 0, dev: 0 }), 'чёрный кадр');
  assert.ok(!glowLooksOk(plain, { mean: 255, dev: 0 }), 'белый кадр');
  assert.ok(!glowLooksOk(plain, { mean: 118, dev: 3 }), 'ровная заливка той же яркости — картинки нет');
  assert.ok(!glowLooksOk(plain, { mean: NaN, dev: 0 }), 'не число');
  assert.ok(glowLooksOk({ mean: 6, dev: 2 }, { mean: 9, dev: 2 }), 'тёмная ночь: ровный тёмный кадр — не поломка');
});

test('подбор при загрузке: дорогой кадр — ступень ниже, небольшое превышение — разрешение меньше', () => {
  assert.ok(needDrop(40, 'high') && needDrop(40, 'medium') && !needDrop(40, 'low'), 'ниже «низкого» ступени нет');
  // с «высокого» уходим раньше, чем со «среднего»: разрешение ему помогает слабо (замер на Apple M4: 15,4 мс — остаёмся)
  assert.ok(!needDrop(15.4, 'high') && needDrop(19, 'high') && !needDrop(22, 'medium') && needDrop(27, 'medium'));
  assert.equal(scaleFor(6, 'high'), 1, 'запас есть — разрешение полное');
  assert.equal(scaleFor(BUDGET_MS * 1.05, 'high'), 1, 'чуть больше нормы — не трогаем');
  const s = scaleFor(20, 'high');
  assert.ok(s > 0.7 && s < 0.82, `20 мс на «высоком» → около 77 %: ${s}`);
  assert.equal(scaleFor(500, 'medium'), 0.62, 'нижняя граница на «среднем»');
  assert.equal(scaleFor(500, 'low'), 0.5, 'и на «низком»');
  assert.ok(isSoftware('Google, Vulkan 1.3.0 (SwiftShader Device (Subzero))') && isSoftware('llvmpipe (LLVM 15)') && !isSoftware('Apple M4') && !isSoftware('Intel(R) UHD Graphics 620'));
});

test('подбор на ходу: проседает — разрешение вниз, потом ступень; идёт ровно — разрешение обратно', () => {
  const st = newTuner();
  const q = { scale: 1, floor: 0.62, canDrop: true, drs: true };
  const run = (avg, n) => { const out = []; for (let i = 0; i < n; i++) { const r = tuneStep(st, avg, q); if (r) { out.push(r); if (r.scale) q.scale = r.scale; } } return out; };
  // ровные 60 кадров: ничего не трогаем
  assert.deepEqual(run(16.7, 40), []);
  // 30 мс на кадр: через секунду разрешение уходит вниз, и так до нижней границы
  const down = run(30, 40);
  assert.ok(down.length >= 3 && down[0].scale < 1 && down[0].scale >= 0.75, `первый шаг не резче четверти: ${JSON.stringify(down[0])}`);
  const drop = down.findIndex((r) => r.drop);
  assert.ok(drop > 0 && down.slice(0, drop).every((r) => r.scale), 'сначала разрешение, и только на нижней границе — ступень качества');
  assert.ok(Math.abs(q.scale - 0.62) < 0.001, `дошли до границы: ${q.scale}`);
  // полегчало: разрешение возвращается шагами, но не выше того, на чём просело, — пока не пройдёт время
  Object.assign(st, newTuner());
  q.scale = 0.7;
  st.ceil = 0.85;
  const up = run(16.7, 60);
  assert.ok(up.length >= 2 && up.every((r) => r.scale > 0.7) && q.scale > 0.82 && q.scale <= 0.85, `вернулись к потолку (с точностью до шага): ${q.scale}`);
  run(16.7, 200);
  assert.ok(st.ceil > 0.85 && q.scale > 0.85, 'долго ровно — потолок поднимается');
  // подняли — и тут же просело: значит, выше не по силам, следующая попытка откладывается вдвое
  Object.assign(st, newTuner());
  q.scale = 0.7;
  st.ceil = 0.8;
  assert.ok(run(16.7, 18).some((r) => r.scale > 0.7), 'подняли');
  assert.ok(run(30, 6).some((r) => r.scale < 0.76) && st.wait === 60, `просело сразу после подъёма — ждём дольше: ${st.wait}`);
  // цель — 60 кадров в секунду: 18 мс на кадр (55 кадров) — уже не «ровно», а 19 мс — «плохо»
  assert.ok(TARGET_MS < 17.5 && TARGET_MS > 16.7 && TARGET_MS * BAD_K < 19 && UP_WORK_MS < TARGET_MS * 0.75);
  // кадры между нормой и порогом (18 мс): по отдельности не «плохо», но секунды подряд — те же рывки: мягко убавляем
  // разрешение (через MEH_N окон), а ступень качества из-за этого не трогаем
  Object.assign(st, newTuner());
  q.scale = 0.8;
  const meh = run(18, 60);
  assert.ok(meh.length >= 1 && meh.every((r) => r.scale && r.scale < 0.8 + 1e-9) && !meh.some((r) => r.drop), `«почти ровно» — только разрешение: ${JSON.stringify(meh)}`);
  Object.assign(st, newTuner());
  q.scale = 0.8;
  assert.deepEqual(run(18, MEH_N - 1), [], 'и не раньше, чем через MEH_N окон');
  // на нижней границе разрешения «почти ровно» ничего не меняет: ступень остаётся
  Object.assign(st, newTuner());
  q.scale = 0.62;
  assert.deepEqual(run(18, 80), []);
  // потолок разрешения из замера при загрузке: выше него автоподбор не поднимает, сколько бы ни шло ровно
  Object.assign(st, newTuner(0.8));
  q.scale = 0.66;
  run(16.7, 400);
  assert.ok(q.scale > 0.76 && q.scale <= 0.8 + 1e-9 && st.ceil <= 0.8 + 1e-9, `не выше замеренного: ${q.scale}`);
  // без плавного разрешения: только ступень, и не раньше четырёх секунд
  Object.assign(st, newTuner());
  const q2 = { scale: 1, floor: 0.62, canDrop: true, drs: false };
  const outs = [];
  for (let i = 0; i < 8; i++) outs.push(tuneStep(st, 40, q2));
  assert.ok(outs.slice(0, 7).every((r) => r === null) && outs[7] && outs[7].drop);
  // ручное качество: ступень не трогаем никогда
  Object.assign(st, newTuner());
  const q3 = { scale: 0.62, floor: 0.62, canDrop: false, drs: true };
  for (let i = 0; i < 60; i++) assert.equal(tuneStep(st, 50, q3), null);
});

test('счётчик кадров: среднее, худшие кадры и рывки', () => {
  const p = new Perf({ getContext: () => ({ getExtension: () => null, getParameter: () => 'Тестовая карта', RENDERER: 1 }) });
  assert.equal(p.gpu, 'Тестовая карта');
  for (let i = 0; i < 99; i++) p.push(10);
  p.push(80);
  p.push(5000); // вкладка была в фоне — не считается
  const s = p.stats();
  assert.ok(s.n === 100 && Math.abs(s.avg - 10.7) < 0.01 && s.max === 80 && s.hitches === 1 && Math.round(s.fps) === 93, JSON.stringify(s));
});

test('подбор ступени и разрешения замерами: меньше точек, потом ступень ниже; вверх, если запас; неудачный замер не закрепляется', async () => {
  // «машина»: цена тяжёлого кадра ступени = то, что от числа точек не зависит, + то, что зависит (при полном разрешении),
  // + отражения на «высоком» (уровень 2 — мир и небо, 1 — небо)
  const run = async (m, start, { top = 'high', refl = 2, tryUp = true } = {}) => {
    const seen = [];
    const cost = async (tier, r, s) => {
      seen.push(tier + (tier === 'high' ? r : '') + '@' + s);
      const [fix, px] = m[tier];
      return fix + px * s * s + (tier === 'high' ? (m.refl || [0, 0, 0])[r] : 0);
    };
    const res = await pickQuality({ start, top, refl, tryUp, cost });
    return { ...res, seen: seen.join(' '), n: seen.length };
  };
  const fresh = { tier: 'high' };
  const strong = { high: [3, 5], medium: [2, 3], low: [1, 2] };
  let r = await run(strong, fresh);
  assert.ok(r.tier === 'high' && r.refl === 2 && r.scale === 1 && r.seen === 'high2@1', `сильная машина: один замер: ${r.seen}`);
  // Apple M4 после этапа 41: половина цены «высокого» от числа точек не зависит — разрешение подбирается замерами,
  // «высокое» с отражениями остаётся
  const m4 = { high: [6.3, 12.2], medium: [5, 7], low: [3.5, 5], refl: [0, 0.4, 0.7] };
  r = await run(m4, fresh);
  assert.ok(r.tier === 'high' && r.refl === 2 && r.scale > 0.62 && r.scale < 0.8 && r.ms <= BUDGET_MS * FIT_K && r.n <= 4, `M4: «высокое» с меньшим числом точек: ${JSON.stringify(r)}`);
  // запомненное с прошлого раза — один замер, если кадр по-прежнему укладывается
  r = await run(m4, { tier: 'high', refl: 2, scale: 0.7 });
  assert.ok(r.tier === 'high' && r.scale === 0.7 && r.n === 1, `с прошлого раза: ${r.seen}`);
  // …а если стало легче (в прошлый раз машина была занята) — разрешение возвращается
  r = await run(strong, { tier: 'high', refl: 2, scale: 0.7 });
  assert.ok(r.tier === 'high' && r.scale === 1 && r.n === 2, `запас — разрешение обратно: ${r.seen}`);
  // слабая: «высокое» не уложится и на нижней границе — на него тратится один замер (и один без отражений)
  const weak = { high: [30, 50], medium: [2, 28], low: [1, 12] };
  r = await run(weak, fresh);
  assert.ok(r.tier === 'medium' && r.scale < 0.7 && r.seen.startsWith('high2@1 high0@1 medium@1'), `слабая — «среднее» с меньшим числом точек: ${r.seen}`);
  const weaker = { high: [40, 80], medium: [20, 40], low: [2, 18] };
  r = await run(weaker, fresh);
  assert.ok(r.tier === 'low' && r.scale < 1 && r.scale >= FLOOR.low && r.ms <= HARD_MS, `совсем слабая — «низкое»: ${JSON.stringify(r)}`);
  const hopeless = { high: [90, 90], medium: [60, 60], low: [30, 30] };
  r = await run(hopeless, fresh);
  assert.ok(r.tier === 'low' && r.n <= 5 && r.scale === FLOOR.low, `ниже «низкого» ступени нет, разрешение — нижняя граница, и замеров немного: ${r.seen}`);
  // цена «высокого» почти не зависит от числа точек и не укладывается: без отражений — тоже нет → «среднее»
  const flat = { high: [17, 3], medium: [4, 5], low: [2, 3], refl: [0, 0.5, 1] };
  r = await run(flat, fresh);
  assert.ok(r.tier === 'medium' && r.scale === 1, `разрешение «высокому» не помогает — уходим на «среднее»: ${r.seen}`);
  // …а если мешают именно отражения — остаёмся на «высоком» без них
  const mirror = { high: [9, 4], medium: [4, 5], low: [2, 3], refl: [0, 3, 8] };
  r = await run(mirror, fresh);
  assert.ok(r.tier === 'high' && r.refl === 0, `отражения не по силам — «высокое» без них: ${JSON.stringify(r)}`);
  // в прошлый раз вышло «среднее», а сегодня при полном разрешении запас — пробуем выше
  r = await run(strong, { tier: 'medium', scale: 1 });
  assert.ok(r.tier === 'high' && r.refl === 2 && r.seen === 'medium@1 high2@1' && !r.upFail, `перепроверка вверх: ${r.seen}`);
  // попробовали выше — не потянула — остаёмся и запоминаем, что пробовали
  const mid = { high: [30, 20], medium: [3, 6], low: [2, 3] };
  r = await run(mid, { tier: 'medium', scale: 1 });
  assert.ok(r.tier === 'medium' && r.scale === 1 && r.upFail === true, `не потянула: ${r.seen}`);
  // недавно уже пробовали — второй раз заставку на это не тратим
  r = await run(mid, { tier: 'medium', scale: 1 }, { tryUp: false });
  assert.ok(r.tier === 'medium' && r.seen === 'medium@1' && !r.upFail);
  // разрешение ступени не полное — запаса на ступень выше нет, и пробовать нечего
  r = await run(m4, { tier: 'medium', scale: 0.8 });
  assert.ok(r.tier === 'medium' && !/high/.test(r.seen), `при неполном разрешении вверх не идём: ${r.seen}`);
  // с «низкого» через «среднее» до «высокого» — если машина позволяет
  r = await run(strong, { tier: 'low', scale: 1 });
  assert.ok(r.tier === 'high' && r.seen === 'low@1 medium@1 high2@1', `с низкого наверх: ${r.seen}`);
  // телефон: выше «среднего» не поднимаемся; без видеокарты — только «низкое»
  r = await run(strong, { tier: 'medium', scale: 1 }, { top: 'medium' });
  assert.ok(r.tier === 'medium' && r.seen === 'medium@1');
  r = await run(strong, { tier: 'high' }, { top: 'low' });
  assert.ok(r.tier === 'low' && r.seen === 'low@1');
  // отражения когда-то отключили, а теперь запас есть — возвращаем
  r = await run({ ...strong, refl: [0, 0.3, 0.8] }, { tier: 'high', refl: 0, scale: 1 });
  assert.ok(r.tier === 'high' && r.refl === 2 && r.seen === 'high0@1 high2@1', `вернули отражения: ${r.seen}`);
  r = await run(mirror, { tier: 'high', refl: 0, scale: 1 });
  assert.ok(r.tier === 'high' && r.refl === 0, 'запаса на них нет — не трогаем');
  // отражения запрещены (?refl=0) — их и не пробуем
  r = await run(strong, fresh, { refl: 0 });
  assert.ok(r.tier === 'high' && r.refl === 0 && r.seen === 'high0@1');
});

test('подбор: меньше точек, а кадр не дешевле — замеру помешали, меряем ещё раз', async () => {
  // за заставкой страница догружает модели и разбирает звук: один замер выходит случайно долгим
  let spiked = false;
  const seen = [];
  const cost = async (tier, r, s) => {
    seen.push(s);
    const ms = 4 + 10 * s * s;
    if (s < 0.99 && !spiked) {
      spiked = true;
      return ms + 9;
    }
    return ms;
  };
  const r = await pickQuality({ start: { tier: 'high' }, top: 'high', refl: 2, cost });
  assert.ok(r.tier === 'high' && r.scale > 0.9 && r.ms <= BUDGET_MS * FIT_K, `случайный долгий замер не уводит разрешение вниз: ${JSON.stringify(r)} ${seen.join(' ')}`);
  assert.equal(seen.filter((x) => x === r.scale).length, 2, 'то же разрешение — замерено дважды');
});

test('подбор на ходу: первым делом — отражения; во время вываживания вверх не идём', () => {
  const st = newTuner();
  const q = { scale: 1, floor: 0.62, canDrop: true, drs: true, refl: 2, reflFirst: true, busy: false };
  const outs = [];
  for (let i = 0; i < 12; i++) { const r = tuneStep(st, 30, q); if (r) { outs.push(r); if (r.refl != null) q.refl = r.refl; if (r.scale) q.scale = r.scale; } }
  assert.deepEqual(outs.slice(0, 2), [{ refl: 1 }, { refl: 0 }], 'зеркало мира (второй проход сцены): сначала только небо, потом без отражений');
  assert.ok(outs[2] && outs[2].scale < 1, 'и только потом разрешение');
  // отражение лучом по кадру дёшево: сначала разрешение до нижней границы, потом отражения, и только потом ступень
  Object.assign(st, newTuner());
  Object.assign(q, { scale: 1, refl: 2, reflFirst: false });
  const outs2 = [];
  for (let i = 0; i < 60; i++) { const r = tuneStep(st, 30, q); if (r) { outs2.push(r); if (r.refl != null) q.refl = r.refl; if (r.scale) q.scale = r.scale; } }
  const iRefl = outs2.findIndex((r) => r.refl != null);
  const iDrop = outs2.findIndex((r) => r.drop);
  assert.ok(iRefl > 0 && outs2.slice(0, iRefl).every((r) => r.scale) && Math.abs(q.scale - 0.62) < 1e-9, `сначала разрешение: ${JSON.stringify(outs2.slice(0, 5))}`);
  assert.ok(iDrop > iRefl && q.refl === 0, 'потом отражения и только потом ступень');
  // рыба на крючке: кадры ровные, но разрешение вверх не трогаем — смена сама даёт рывок
  Object.assign(st, newTuner());
  Object.assign(q, { scale: 0.7, refl: 0, busy: true });
  for (let i = 0; i < 80; i++) assert.equal(tuneStep(st, 16.7, q), null);
  q.busy = false;
  let up = null;
  for (let i = 0; i < 40 && !up; i++) up = tuneStep(st, 16.7, q);
  assert.ok(up && up.scale > 0.7, 'вытащили рыбу — можно');
  // а вниз — можно и во время вываживания: рывки хуже
  Object.assign(st, newTuner());
  Object.assign(q, { scale: 1, refl: 0, busy: true });
  let down = null;
  for (let i = 0; i < 6 && !down; i++) down = tuneStep(st, 30, q);
  assert.ok(down && down.scale < 1);
});

test('неровный ход: доля долгих кадров видна там, где средняя длительность молчит', () => {
  const win = (n, long, base = 16.7, k = 2) => Array.from({ length: n }, (_, i) => (i < long ? base * k : base) + (i % 3) * 0.2);
  assert.equal(longShare(win(30, 0)), 0, 'ровные 60 кадров в секунду');
  assert.ok(Math.abs(longShare(win(30, 6)) - 0.2) < 1e-9, 'каждый пятый кадр вдвое дольше');
  assert.equal(longShare(win(30, 1)), 1 / 30);
  assert.equal(longShare(win(15, 0, 33.3)), 0, 'ровные 30 кадров в секунду — не рывки (медленно, но ровно)');
  assert.equal(longShare(win(72, 0, 6.9)), 0, 'экран 144 Гц');
  assert.ok(longShare(win(36, 8, 13.9, 1.5)) > 0.2, 'экран 144 Гц: кадры то в два, то в три обновления');
  assert.equal(longShare([16, 17, 33]), 0, 'по трём кадрам не судим');
  // каждый пятый кадр вдвое дольше: в среднем 20 мс — «терпимо» по средней, но на глаз игра дёргается
  const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  const jerky = win(30, 6);
  assert.ok(avg(jerky) < TARGET_MS * 1.2 && longShare(jerky) > JIT_BAD);
  const st = newTuner();
  const q = { scale: 1, floor: 0.62, canDrop: true, drs: true, refl: 2, reflFirst: true, busy: true, jit: longShare(jerky) };
  const outs = [];
  for (let i = 0; i < 14; i++) { const r = tuneStep(st, avg(jerky), q); if (r) { outs.push(r); if (r.refl != null) q.refl = r.refl; if (r.scale) q.scale = r.scale; } }
  assert.deepEqual(outs.slice(0, 2), [{ refl: 1 }, { refl: 0 }], 'рывки — первым делом дешевеют отражения, даже во время вываживания');
  assert.ok(outs[2] && outs[2].scale >= 0.8 && outs[2].scale <= 0.9, `потом разрешение — на шаг, а не обвалом: средняя-то почти в порядке: ${JSON.stringify(outs[2])}`);
  // два долгих кадра из тридцати: по отдельности — случайность, но секунды подряд — те же рывки (55–58 кадров
  // с подёргиванием): разрешение мягко вниз, вверх не идём, ступень качества не трогаем
  Object.assign(st, newTuner());
  Object.assign(q, { scale: 0.7, refl: 0, busy: false, jit: 2 / 30 });
  assert.ok(q.jit < JIT_BAD && q.jit > JIT_OK);
  for (let i = 0; i < MEH_N - 1; i++) assert.equal(tuneStep(st, 17, q), null, 'первые секунды — ни вниз, ни вверх');
  const soft = [];
  for (let i = 0; i < 120; i++) { const r = tuneStep(st, 17, q); if (r) { soft.push(r); if (r.scale) q.scale = r.scale; } }
  assert.ok(soft.length >= 1 && soft.every((r) => r.scale && !r.drop) && q.scale < 0.7 && q.scale >= 0.62, `секунды подряд — разрешение вниз, но не ниже границы, и ступень на месте: ${JSON.stringify(soft)}`);
  Object.assign(st, newTuner());
  q.scale = 0.7;
  q.jit = 1 / 30;
  let up = null;
  for (let i = 0; i < 40 && !up; i++) up = tuneStep(st, 17, q);
  assert.ok(up && up.scale > 0.7, 'один долгий кадр из тридцати — ход ровный, разрешение возвращается');
});

test('друг с подсаком: берёт рыбу с 70 % пути — но не в свече, не со дна и не у легенды, которая ещё не выдохлась', () => {
  const kit = L.kitStats(L.newProfile());
  const mk = (sp, w) => L.fightInit({ sp, w, len: 30 }, kit, rng());
  const s = mk('okun', 0.3);
  assert.equal(L.assistBlock(null), 'early');
  s.p = 0.5;
  assert.equal(L.assistBlock(s), 'early');
  assert.equal(L.fightAssist(s), false);
  assert.equal(s.result, null);
  s.p = L.ASSIST_AT;
  assert.equal(L.assistBlock(s), '');
  s.jumpT = 0.4;
  assert.equal(L.assistBlock(s), 'air');
  s.jumpT = 0;
  s.stuck = 1;
  assert.equal(L.assistBlock(s), 'stuck');
  s.stuck = 0;
  assert.equal(L.fightAssist(s), true);
  assert.equal(s.result, 'landed');
  assert.equal(s.p, 1);
  assert.equal(L.assistBlock(s), 'early', 'бой окончен — второй раз не подсачить');
  // свой подсачек берёт позже, чем друг: помощь должна быть в радость
  assert.ok(L.ASSIST_AT < 0.85);
  // легенда: пока впереди «второе дыхание», подсак не поможет
  const boss = mk('koi', 9);
  assert.equal(boss.boss, 2);
  boss.p = 0.75;
  assert.equal(L.assistBlock(boss), 'boss');
  boss.boss = 0;
  assert.equal(L.assistBlock(boss), '');
  // помощнику — четверть опыта и отметка в журнале
  const p = L.newProfile();
  const c = { sp: 'shuka', w: 4, len: 70 };
  const r = L.recordAssist(p, c);
  assert.equal(r.xp, Math.max(2, Math.round(L.xpFor(c) * 0.25)));
  assert.equal(p.xp, r.xp);
  assert.equal(p.stats.assists, 1);
  assert.equal(L.assistXp({ sp: 'boot', junk: true }), 2);
  assert.equal(L.fixProfile({ ...L.newProfile(), stats: { caught: 3 } }).stats.assists, 0, 'старое сохранение получает счётчик');
});

test('своя лодка: покупается один раз, как подсачек; у новичка её нет', () => {
  const p = L.newProfile();
  assert.ok(ITEMS.boat && ITEMS.boat.cat === 'extra' && ITEMS.boat.price >= 3000);
  assert.equal(L.owns(p, 'boat'), false);
  assert.equal(L.buy(p, 'boat').ok, false, 'на стартовые монеты лодку не купить');
  p.coins = ITEMS.boat.price + 10;
  assert.equal(L.buy(p, 'boat').ok, true);
  assert.equal(p.coins, 10);
  assert.equal(L.owns(p, 'boat'), true);
  assert.equal(L.buy(p, 'boat').ok, false, 'второй раз не продаётся');
  assert.equal(L.owns(L.fixProfile(JSON.parse(JSON.stringify(p))), 'boat'), true, 'лодка переживает сохранение');
});

test('файл сохранения: уходит и возвращается целиком; чужой, битый и из будущей версии — не принимается', () => {
  const p = L.newProfile();
  p.name = 'Жамшид';
  p.coins = 777;
  p.xp = 5000;
  p.owned.net = 1;
  p.journal.okun = { n: 3, best: 0.42 };
  p.cooler.push({ sp: 'okun', w: 0.3, len: 22, trophy: false, junk: false });
  p.fresh = true;
  const text = L.exportSave(p, 1234567);
  assert.ok(!/"fresh"/.test(text), 'служебные поля в файл не идут');
  const r = L.importSave(text);
  assert.equal(r.ok, true);
  assert.equal(r.name, 'Жамшид');
  assert.equal(r.at, 1234567);
  assert.equal(r.lvl, L.levelInfo(5000).lvl);
  const { fresh, ...want } = p;
  assert.deepEqual(r.profile, L.fixProfile(JSON.parse(JSON.stringify(want))));
  assert.equal(r.profile.coins, 777);
  assert.equal(r.profile.journal.okun.best, 0.42);
  // не то
  for (const bad of ['', 'привет', '[]', '{}', '{"kind":"rybak-save"}', '{"kind":"other","profile":{}}', '{"kind":"rybak-save","profile":[]}']) assert.equal(L.importSave(bad).ok, false, bad);
  assert.match(L.importSave(JSON.stringify({ kind: L.SAVE_KIND, v: L.PROFILE_VERSION + 1, profile: {} })).why, /более новой версии/);
  // повреждённые поля чинятся так же, как при обычной загрузке
  const broken = L.importSave(JSON.stringify({ kind: L.SAVE_KIND, v: 1, profile: { name: 'Очень-очень длинное имя рыбака', coins: -50, xp: 'много', cooler: 'нет', equip: { rod: 'нет такой' } } }));
  assert.equal(broken.ok, true);
  assert.equal(broken.profile.coins, 0);
  assert.equal(broken.profile.xp, 0);
  assert.deepEqual(broken.profile.cooler, []);
  assert.equal(broken.profile.equip.rod, 'rod1');
  assert.equal(broken.profile.name.length, 16);
});

test('открытка: подписи про улов и про вид бухты, имя файла', async () => {
  const { cardText, cardFile, cardDate, CARD_W, CARD_H } = await import('../client/postcard.js');
  const date = new Date(2026, 10, 13, 9, 30);
  assert.equal(cardDate(date), '13 ноября 2026');
  assert.equal(CARD_W / CARD_H, 16 / 9);
  // улов: название, вес и длина, редкость своим цветом, отметки по порядку
  const t = cardText({ c: { sp: 'shuka', w: 3.24, len: 71, trophy: true, stalked: true, help: 'Тимур' }, name: 'Жамшид', lvl: 7, title: 'Бывалый', zone: 'pier', date, record: true, site: 'rybak.onrender.com' });
  assert.equal(t.head, FISH_BY_ID.shuka.name);
  assert.equal(t.sub, '3,24 кг · 71 см');
  assert.equal(t.rar.name.length > 2 && /^#/.test(t.rar.color), true);
  assert.deepEqual(t.tags, ['ЛИЧНЫЙ РЕКОРД', 'ТРОФЕЙ', 'ВЫСЛЕЖЕНА', 'ПОДСАЧИЛ: ТИМУР']);
  assert.equal(t.who, 'Жамшид · уровень 7, Бывалый');
  assert.equal(t.when, `13 ноября 2026 · ${ZONES.pier.name}`);
  assert.equal(t.site, 'rybak.onrender.com');
  assert.equal(cardFile(t, date), `rybak-${FISH_BY_ID.shuka.name.toLowerCase()}-2026-11-13.jpg`);
  // новый вид важнее рекорда; у хлама нет ни того, ни другого
  assert.deepEqual(cardText({ c: { sp: 'okun', w: 0.2, len: 20 }, isNew: true, record: true, date }).tags, ['НОВЫЙ ВИД']);
  const junk = cardText({ c: { sp: 'boot', w: 0.6, junk: true }, isNew: true, date });
  assert.deepEqual(junk.tags, []);
  assert.equal(junk.rar.name, 'Находка');
  assert.equal(junk.sub, '600 г');
  // без улова — вид бухты; без имени — «Рыбак»; неизвестная зона — «Солнечная бухта»
  const view = cardText({ date, lvl: 1 });
  assert.equal(view.head, 'Солнечная бухта');
  assert.equal(view.sub, '');
  assert.equal(view.rar, null);
  assert.equal(view.who, 'Рыбак · уровень 1');
  assert.equal(view.when, '13 ноября 2026 · Солнечная бухта');
  assert.match(cardFile(view, date), /^rybak-солнечная-бухта-2026-11-13\.jpg$/);
  // чужие данные не ломают подпись: неизвестный вид — как вид бухты, длинное имя режется
  assert.equal(cardText({ c: { sp: 'нет такой', w: 1 }, date }).head, 'Солнечная бухта');
  assert.equal(cardText({ name: 'Очень-очень длинное имя рыбака', date }).who.startsWith('Очень-очень длин ·'), true);
});

test('задания дня: на другой локации — здешние рыба и места', () => {
  // за сто дней на озере не бывает заданий про рыбу и места бухты
  for (let day = 20000; day < 20100; day++) {
    const bay = L.makeQuests(day, 5);
    const lake = L.makeQuests(day, 5, 'lake');
    assert.deepEqual(lake.map((q) => [q.k, q.tier]), bay.map((q) => [q.k, q.tier]), 'виды заданий в этот день одни и те же на всех локациях');
    for (const q of lake) {
      assert.ok(L.questHere(q, 'lake'), `задание выполнимо на озере: ${L.questText(q)}`);
      if (q.k === 'sp' || q.k === 'zone') assert.equal(q.loc, 'lake');
      else assert.deepEqual(q, bay[lake.indexOf(q)], 'задания, не привязанные к месту, совпадают с бухтой');
      assert.ok(L.questText(q, 'lake').length > 8 && !/бухта/.test(L.questText(q, 'lake')));
    }
    for (const q of bay) assert.ok(L.questHere(q, 'bay'));
  }
  // день, когда в бухте выпало задание про место, которого на озере нет
  let day = 20000;
  while (!L.makeQuests(day, 5).some((q) => !L.questHere(q, 'lake'))) day++;
  const p = L.newProfile();
  assert.equal(L.syncQuests(p, day), true);
  const i = p.quests.list.findIndex((q) => !L.questHere(q, 'lake'));
  const was = { ...p.quests.list[i] };
  assert.match(L.questText(was, 'lake'), /\(Солнечная бухта\)$/, 'на озере такое задание подписано бухтой');
  assert.ok(!/бухта/.test(L.questText(was, 'bay')) && !/бухта/.test(L.questText(was)));
  // перешли на озеро: нетронутое задание подменилось здешним того же вида и трудности, остальные — как были
  const others = p.quests.list.filter((q, k) => k !== i).map((q) => JSON.stringify(q));
  assert.equal(L.syncQuests(p, day, 'lake'), false, 'новых заданий не выдано — день тот же');
  const now = p.quests.list[i];
  assert.ok(now.k === was.k && now.tier === was.tier && now.a !== was.a && now.loc === 'lake' && L.questHere(now, 'lake'), JSON.stringify([was, now]));
  assert.deepEqual(p.quests.list.filter((q, k) => k !== i).map((q) => JSON.stringify(q)), others);
  // вернулись в бухту: теперь оно «озёрное», и, пока не начато, снова подменяется здешним
  assert.equal(L.syncQuests(p, day, 'bay'), false);
  assert.ok(L.questHere(p.quests.list[i], 'bay'));
  // начатое задание не подменяется: оно ждёт на своей локации
  const q2 = p.quests.list[i];
  const keep = q2.a;
  q2.c = 1;
  L.syncQuests(p, day, 'lake');
  assert.equal(p.quests.list[i].a, keep);
  if (!L.questHere(q2, 'lake')) assert.match(L.questText(q2, 'lake'), /\(Солнечная бухта\)$/);
});

test('рынок локации: в цене — только здешняя рыба; в бухте всё как было до озера', () => {
  const bayIds = fishOf('bay').map((f) => f.id);
  const lakeIds = fishOf('lake').map((f) => f.id);
  for (let i = 0; i < 300; i++) {
    const seed = 'комната' + i;
    const bay = L.marketState(seed, i * 613);
    const lake = L.marketState(seed, i * 613, 'lake');
    assert.ok(bay.hot.every((id) => bayIds.includes(id)), `в бухте в цене рыба бухты: ${bay.hot}`);
    assert.ok(lake.hot.every((id) => lakeIds.includes(id)), `на озере в цене рыба озера: ${lake.hot}`);
    assert.deepEqual(lake.hot.map((id) => Math.min(2, FISH.find((f) => f.id === id).rar)), [0, 1, 2], 'простая, необычная и редкая');
    for (const f of FISH) for (const m of [bay, lake]) assert.ok(m.mult[f.id] >= 0.85 && m.mult[f.id] <= 1.6, 'цена есть у любой рыбы — привозную тоже покупают');
    // как считалось раньше, когда рыба была только в бухте
    const rng = L.mulberry32(L.hashStr(seed + ':' + Math.floor((i * 613) / 600)));
    const old = {};
    const first = FISH.slice(0, bayIds.length);
    assert.deepEqual(first.map((f) => f.id), bayIds, 'рыба бухты стоит в общем списке первой');
    for (const f of first) old[f.id] = Math.round((0.85 + rng() * 0.35) * 100) / 100;
    const pick = (rars) => { const pool = first.filter((f) => rars.includes(f.rar)); return pool[Math.floor(rng() * pool.length)].id; };
    const hot = [pick([0]), pick([1]), pick([2, 3])];
    for (const id of hot) old[id] = 1.6;
    assert.deepEqual(bay.hot, hot);
    for (const id of bayIds) assert.equal(bay.mult[id], old[id]);
  }
});

// ───── этап 22: лестница снастей, особенности, мастерство ─────
import { RODS as RODS22, REELS as REELS22, LINES as LINES22, HOOKS as HOOKS22, FLOATS as FLOATS22, BAGS as BAGS22, LURES as LURES22, BAITS as BAITS22, EXTRAS as EXTRAS22 } from '../shared/data.js';

test('снасти: лестница цен растёт, у каждой ступени есть смысл', () => {
  for (const [name, list] of [['удочки', RODS22], ['катушки', REELS22], ['лески', LINES22], ['крючки', HOOKS22], ['поплавки', FLOATS22], ['садки', BAGS22], ['приманки', LURES22]]) {
    for (let i = 1; i < list.length; i++) assert.ok(list[i].price > list[i - 1].price, `${name}: ${list[i].name} дороже, чем ${list[i - 1].name}`);
  }
  assert.equal(RODS22.length, 10);
  assert.ok(RODS22[9].price >= 800000 && RODS22[9].price <= 1000000, 'лучшая удочка — около миллиона');
  // новые ступени удочек: каждая в 2–2,6 раза дороже прошлой и лучше её по всем трём числам
  for (let i = 6; i < 10; i++) {
    const a = RODS22[i - 1], b = RODS22[i];
    assert.ok(b.price / a.price >= 2 && b.price / a.price <= 2.6, `${b.name}: цена ×${(b.price / a.price).toFixed(2)}`);
    assert.ok(b.cast > a.cast && b.line > a.line && b.reel > a.reel, `${b.name} лучше ${a.name}`);
    assert.ok(L.rodPerks(b).length >= 1, `${b.name}: есть особенность`);
  }
  for (const r of RODS22) { const b = L.rodBars(r); for (const k of ['cast', 'line', 'reel']) assert.ok(b[k] > 0 && b[k] <= 1.0001, `${r.name}: полоска ${k} = ${b[k]}`); }
  assert.deepEqual(Object.values(L.rodBars(RODS22[9])).map((v) => +v.toFixed(3)), [1, 1, 1], 'у лучшей удочки полоски полные');
  assert.ok(REELS22.length === 7 && LINES22.length === 7 && HOOKS22.length === 6 && FLOATS22.length === 6 && BAGS22.length === 7 && LURES22.length === 7 && BAITS22.length === 10 && EXTRAS22.length === 8);
  // у каждого предмета — название, описание и своё имя в общем списке
  const ids = new Set();
  for (const it of Object.values(ITEMS)) { assert.ok(it.name && it.desc && !ids.has(it.id), it.id); ids.add(it.id); }
  // крючки: чем дороже, тем больше времени на подсечку и тем реже сход
  for (let i = 1; i < HOOKS22.length; i++) assert.ok(HOOKS22[i].win > HOOKS22[i - 1].win && HOOKS22[i].hold < HOOKS22[i - 1].hold);
  for (let i = 1; i < BAGS22.length; i++) assert.ok(BAGS22[i].cap > BAGS22[i - 1].cap);
  for (let i = 1; i < LINES22.length; i++) assert.ok(LINES22[i].mult > LINES22[i - 1].mult);
});

test('особенности снастей: ночь, прочность, подсак, эхолот', () => {
  const kit = (eq = {}, own = []) => { const p = L.newProfile(); Object.assign(p.equip, eq); for (const id of [...Object.values(eq), ...own]) p.owned[id] = 1; return L.kitStats(p); };
  const base = kit();
  assert.deepEqual([base.nightMult, base.tough, base.size, base.rare, base.landAt, base.sonar2, base.heavy, base.myth], [1, 1, 1, 1, 1, false, false, false]);
  // ночной клёв: удочка, поплавок и фонарь перемножаются
  assert.equal(kit({ rod: 'rod7' }).nightMult, 1.25);
  assert.equal(+kit({ rod: 'rod7', float: 'float5' }, ['lantern']).nightMult.toFixed(3), +(1.25 * 1.35 * 1.2).toFixed(3));
  assert.equal(kit({}, ['lantern']).nightMult, 1.2);
  // подсак: обычный — с 85 %, большой — с 75 %; большой заменяет обычный
  assert.deepEqual([kit({}, ['net']).landAt, kit({}, ['bignet']).landAt, kit({}, ['net', 'bignet']).landAt, kit({}, ['bignet']).net], [0.85, 0.75, 0.75, true]);
  // эхолот-профи умеет всё, что обычный
  assert.deepEqual([kit({}, ['sonar2']).sonar, kit({}, ['sonar2']).sonar2, kit({}, ['sonar']).sonar2], [true, true, false]);
  // пояс и дорогие катушки: натяжение растёт плавнее
  assert.ok(kit({}, ['belt']).smooth > base.smooth);
  const sm = REELS22.map((r) => kit({ reel: r.id }).smooth);
  for (let i = 1; i < sm.length; i++) assert.ok(sm[i] > sm[i - 1], `плавность катушек растёт: ${sm}`);
  assert.deepEqual(sm.slice(0, 4).map((v) => +v.toFixed(2)), [1, 1.13, 1.26, 1.39], 'у прежних катушек плавность прежняя');
  const top = kit({ rod: 'rod10', line: 'line7', reel: 'reel7' });
  assert.ok(top.myth && top.heavy && top.lineKg === 80 * 2.75 && top.tough < 1 && top.size > 1 && top.rare > 1);
  // в опасной зоне прочная удочка держит леску дольше — ровно во столько раз, во сколько написано
  const snapT = (tough) => {
    const k = { lineKg: 10, reel: 1, smooth: 1, hold: 1, net: false, tough };
    const s = L.fightInit({ sp: 'shuka', w: 6 }, k, () => 0.5);
    let t = 0;
    while (!s.result && t < 60) { s.T = 0.95; s.phase = 'calm'; s.phaseT = 5; s.next = 'calm'; L.fightStep(s, { reel: false, steer: 0 }, 1 / 60, k, () => 0.5); t += 1 / 60; }
    assert.equal(s.result, 'snap');
    return t;
  };
  const t1 = snapT(1), t2 = snapT(0.7);
  assert.ok(Math.abs(t2 / t1 - 1 / 0.7) < 0.06, `леска держится дольше: ${t1.toFixed(2)} с → ${t2.toFixed(2)} с`);
  // подсак берёт рыбу раньше
  const landP = (landAt) => { const k = { lineKg: 50, reel: 3, smooth: 1, hold: 0.2, net: landAt < 1, landAt }; const s = L.fightInit({ sp: 'okun', w: 0.5 }, k, () => 0.5); let n = 0; while (!s.result && n++ < 20000) { s.T = 0.5; L.fightStep(s, { reel: true, steer: 0 }, 1 / 60, k, () => 0.5); } assert.equal(s.result, 'landed'); return s.p; };
  assert.ok(landP(0.75) >= 0.75 && landP(0.75) < 0.8 && landP(0.85) >= 0.85 && landP(1) >= 1);
});

test('особенности удочек: крупнее рыба и больше редкой — в числах', () => {
  const run = (kit, tackle, spot, loc) => { const rng = L.mulberry32(77); let w = 0, rare = 0, tr = 0, n = 0; for (let i = 0; i < 12000; i++) { const c = L.rollFish(spot, tackle, 13, rng, loc, kit); if (c.junk) continue; const f = FISH_BY_ID[c.sp]; n++; w += (c.w - f.w[0]) / (f.w[1] - f.w[0]); if (f.rar >= 2) rare++; if (c.trophy) tr++; } return { u: w / n, rare: rare / n, tr: tr / n }; };
  const spot = { zone: 'deep', depth: 10, pier: false, hot: false };
  const a = run({ size: 1, rare: 1 }, 'squid', spot);
  const none = run(undefined, 'squid', spot);
  assert.deepEqual(a, none, 'без набора снастей — как с обычным');
  const big = run({ size: 1.25, rare: 1 }, 'squid', spot);
  assert.ok(big.u > a.u * 1.12 && big.tr > a.tr * 1.2, `«Гроза глубин»: рыба крупнее, трофеев больше: ${JSON.stringify([a, big])}`);
  const rr = run({ size: 1, rare: 1.3 }, 'squid', spot);
  assert.ok(rr.rare > a.rare * 1.04 && Math.abs(rr.u - a.u) < 0.02, `«Легенда»: редкой рыбы больше: ${JSON.stringify([a.rare, rr.rare])}`);
  // новые наживки: мушка — хариус под водопадом на озере, мотыль — ёрш у свай, краб — у арки берут великаны
  const topOf = (tackle, sp, loc) => L.speciesWeights(sp, tackle, 13, loc).sort((x, y) => y.w - x.w)[0].f.id;
  assert.equal(topOf('fly', { zone: 'falls', depth: 4 }, 'lake'), 'harius');
  assert.equal(topOf('bloodworm', { zone: 'pier', depth: 2, pier: true }, 'lake'), 'ersh');
  const share = (tackle) => { const l = L.speciesWeights({ zone: 'arch', depth: 10 }, tackle, 13, 'bay'); const t = l.reduce((s, e) => s + e.w, 0); return l.filter((e) => e.f.rar >= 3).reduce((s, e) => s + e.w, 0) / t; };
  assert.ok(share('crab') > share('squid'), `на краба у арки эпической и легендарной рыбы больше, чем на кальмара: ${share('crab').toFixed(3)} > ${share('squid').toFixed(3)}`);
});

test('звания после двадцатого уровня и мастерство по локациям', () => {
  assert.deepEqual([1, 2, 3, 15, 19, 20, 24, 25, 30, 40, 50, 70, 99].map((l) => L.titleOf(l)), ['Новичок', 'Новичок', 'Любитель', 'Морской волк', 'Морской волк', 'Легенда бухты', 'Легенда бухты', 'Гроза глубин', 'Хозяин вод', 'Повелитель приливов', 'Морской царь', 'Живая легенда', 'Живая легенда']);
  const p = L.newProfile();
  assert.deepEqual(p.mastery, {});
  assert.deepEqual([L.mastery(p, 'lake').stars, L.mastery(p, 'lake').of, L.mastery(p, 'bay').of], [0, 15, 26]);
  assert.match(L.mastery(p, 'lake').next, /откройте ещё 8 видов/);
  assert.deepEqual(L.claimMastery(p), []);
  // половина видов озера — первая звезда
  const lake = fishOf('lake');
  for (const f of lake.slice(0, 8)) p.journal[f.id] = { n: 1, best: f.w[0] };
  assert.equal(L.mastery(p, 'lake').stars, 1);
  const c0 = p.coins;
  assert.deepEqual(L.claimMastery(p), [{ loc: 'lake', stars: 1, coins: L.MASTERY_PRIZE[1] }]);
  assert.equal(p.coins, c0 + L.MASTERY_PRIZE[1]);
  assert.deepEqual(L.claimMastery(p), [], 'второй раз за ту же звезду не платят');
  // все виды — вторая; крупный экземпляр каждого — третья. Сразу две звезды — две награды
  for (const f of lake) p.journal[f.id] = { n: 2, best: f.w[0] + (f.w[1] - f.w[0]) * 0.59 };
  assert.equal(L.mastery(p, 'lake').stars, 2);
  assert.match(L.mastery(p, 'lake').next, /крупный экземпляр каждого вида — осталось 15/);
  for (const f of lake) p.journal[f.id].best = f.w[0] + (f.w[1] - f.w[0]) * 0.6;
  assert.equal(L.mastery(p, 'lake').stars, 3);
  const got = L.claimMastery(p);
  assert.deepEqual(got.map((m) => [m.loc, m.stars, m.coins]), [['lake', 2, L.MASTERY_PRIZE[2]], ['lake', 3, L.MASTERY_PRIZE[3]]]);
  assert.equal(p.mastery.lake, 3);
  // рыба озера, которая живёт и в бухте, идёт в зачёт бухты тоже — но до звезды там ещё далеко
  assert.equal(L.mastery(p, 'bay').got, 8);
  assert.equal(L.mastery(p, 'bay').stars, 0);
  // старое сохранение без поля мастерства: уже заработанное засчитывается при первой проверке
  const old = L.fixProfile({ ...L.newProfile(), mastery: undefined, journal: Object.fromEntries(fishOf('bay').slice(0, 13).map((f) => [f.id, { n: 1, best: f.w[0] }])) });
  assert.deepEqual(old.mastery, {});
  assert.deepEqual(L.claimMastery(old).map((m) => [m.loc, m.stars]), [['bay', 1]]);
});

test('гиганты: только на морскую удочку, у борта одно «второе дыхание», в подсак не влезают — берут багром', () => {
  const p = L.newProfile();
  const light = L.kitStats(p);
  // на лёгкую снасть гигант не клюёт даже там, где живёт
  const sea = { zone: 'sea', depth: 20, pier: false, hot: false };
  assert.ok(!L.speciesWeights(sea, 'squid', 12, 'bay', light).some((e) => e.f.giant));
  p.equip.rod = 'rod8';
  p.owned.rod8 = 1;
  p.owned.bignet = 1;
  const heavy = L.kitStats(p);
  assert.ok(heavy.heavy && !heavy.gaff && heavy.gaffAt === 1);
  assert.ok(L.speciesWeights(sea, 'squid', 12, 'bay', heavy).some((e) => e.f.id === 'mako'));
  const giants = FISH.filter((f) => f.giant);
  assert.deepEqual(giants.map((f) => f.id).sort(), ['arapaima', 'belakula', 'gigantun', 'goliaf', 'mako', 'marlin', 'molot', 'osetr', 'parusnik', 'pila', 'rifakula', 'tarpon']);
  for (const f of giants) assert.ok(f.rar >= 3 && f.w[1] >= 90 && f.minDepth >= 5, f.id);
  // большой подсак гиганту не помогает: без багра — до конца пути; с багром — с 90 %
  const s = L.fightInit({ sp: 'mako', w: 200 }, heavy, half);
  assert.ok(s.giant && s.boss === 1 && s.bossMax === 1);
  assert.equal(L.landAtOf(s, heavy), 1);
  p.owned.gaff = 1;
  const withGaff = L.kitStats(p);
  assert.equal(L.landAtOf(s, withGaff), L.GAFF_AT);
  assert.equal(L.landAtOf(L.fightInit({ sp: 'okun', w: 1 }, withGaff, half), withGaff), 0.75, 'обычную рыбу по-прежнему берут подсаком');
  // друг берёт гиганта багром позже, чем рыбу подсаком
  assert.equal(L.assistAt(s), L.ASSIST_GIANT);
  assert.ok(L.ASSIST_GIANT > L.ASSIST_AT);
  s.p = 0.75;
  s.boss = 0;
  assert.equal(L.assistBlock(s), 'early');
  s.p = L.ASSIST_GIANT;
  assert.equal(L.assistBlock(s), '');
  // у борта без багра гигант подаётся медленнее, чем с багром
  const pull = (kit) => {
    const t = L.fightInit({ sp: 'mako', w: 200 }, kit, half);
    t.boss = 0;
    t.p = 0.92;
    t.T = 0.5;
    t.phase = 'calm';
    t.phaseT = 99;
    t.next = 'calm';
    const p0 = t.p;
    L.fightStep(t, { reel: true, steer: 0 }, 0.1, { ...kit, landAt: 1, gaffAt: 1 }, half);
    return t.p - p0;
  };
  assert.ok(pull(heavy) < pull(withGaff) * 0.6, `${pull(heavy)} < ${pull(withGaff)}`);
  // бой с гигантом дольше, чем с обычной рыбой той же силы
  const tuna = L.fightInit({ sp: 'tunec', w: 60 }, heavy, half);
  const mako = L.fightInit({ sp: 'mako', w: 60 }, heavy, half);
  assert.ok(mako.stamina > tuna.stamina);
});

test('код «Моби Дик»: клюёт только крупное — гиганты, эпические и легендарные, всегда трофей и без хлама', () => {
  const r = rng();
  for (const loc of LOCATIONS) {
    const kit = { ...L.kitStats(L.newProfile()), moby: true }; // со стартовой снастью: снасть не важна
    const seen = new Set();
    for (let i = 0; i < 400; i++) {
      const zone = ['shallow', 'mid', 'deep', 'pier'][i % 4];
      const c = L.rollFish({ zone, depth: 1, pier: zone === 'pier', hot: false }, 'bread', (i * 7) % 24, r, loc.id, kit);
      assert.ok(!c.junk, `${loc.id}: хлама нет`);
      const f = FISH_BY_ID[c.sp];
      assert.ok(f.giant || f.rar >= 3, `${loc.id}: ${c.sp} — гигант, эпическая или легенда`);
      assert.ok(fishOf(loc.id).includes(f), `${loc.id}: ${c.sp} водится здесь`);
      assert.ok(c.trophy && c.w >= f.w[0] + (f.w[1] - f.w[0]) * 0.8, `${loc.id}: ${c.sp} трофейного веса (${c.w})`);
      seen.add(c.sp);
    }
    assert.ok(seen.size >= 3 && [...seen].some((id) => FISH_BY_ID[id].rar >= 4), `${loc.id}: попадаются разные, и легенды тоже: ${[...seen]}`);
    // эхолот-профи показывает то же, что клюёт
    assert.ok(L.speciesWeights({ zone: 'mid', depth: 3 }, 'bread', 12, loc.id, kit).every((e) => e.f.giant || e.f.rar >= 3));
  }
});

test('код «Бог Улова»: рыба не сходит и не рвёт леску при любом обращении, клики её вытаскивают', () => {
  const r = rng();
  const base = L.kitStats(L.newProfile());
  const kit = { ...base, god: true };
  let landed = 0;
  for (const sp of ['mako', 'starik', 'pila', 'molot', 'elugor', 'skat', 'karas']) {
    const f = FISH_BY_ID[sp];
    const s = L.fightInit({ sp, w: f.w[1], junk: false }, kit, r);
    const seen = new Set();
    // десять секунд худшего обращения: то держим кнопку весь рывок, то бросаем; без кликов
    for (let i = 0; i < 300; i++) for (const e of L.fightStep(s, { reel: i % 40 < 25, steer: 0 }, 1 / 30, kit, r)) seen.add(e);
    assert.ok(!seen.has('snap') && !seen.has('escape') && (!s.result || s.result === 'landed'), `${sp}: ни обрыва, ни схода (${[...seen]})`);
    assert.ok(!seen.has('rage') && !seen.has('stuck') && !seen.has('wrap'), `${sp}: ни «второго дыхания», ни залегания, ни камней`);
    // а теперь клики: около десяти — и рыба в руках
    let clicks = 0;
    while (!s.result && clicks < 12) {
      clicks++;
      L.fightStep(s, { reel: false, steer: 0, click: true }, 1 / 30, kit, r);
      for (let i = 0; i < 8 && !s.result; i++) L.fightStep(s, { reel: false, steer: 0 }, 1 / 30, kit, r);
    }
    assert.equal(s.result, 'landed', `${sp}: вытащена кликами (${clicks})`);
    landed++;
  }
  assert.equal(landed, 7);
  // без кода всё как было: гигант на стартовой снасти рвёт леску
  const s = L.fightInit({ sp: 'mako', w: FISH_BY_ID.mako.w[1], junk: false }, base, r);
  for (let i = 0; i < 3000 && !s.result; i++) L.fightStep(s, { reel: true, steer: 0 }, 1 / 30, base, r);
  assert.equal(s.result, 'snap');
});

test('улов под кодами — вне зачёта: ни опыта, ни журнала с рекордами, ни счёта; продаётся, но выручка не идёт в задания', async () => {
  const p = L.newProfile();
  const kit = L.kitStats(p);
  // обычный улов для сравнения
  const fair = { sp: 'okun', w: 0.3, len: 25, trophy: false, junk: false };
  assert.ok(L.addCatch(p, fair, kit).ok);
  const r0 = L.recordCatch(p, fair, false);
  assert.ok(r0.xp > 0 && p.journal.okun.n === 1 && p.stats.caught === 1);
  const before = JSON.stringify({ xp: p.xp, stats: p.stats, journal: p.journal });
  // легенда-гигант под кодами: в садок кладётся с отметкой, а прогресс не меняется
  const big = { sp: 'mako', w: 459, len: 386, trophy: true, junk: false, cheat: true };
  assert.ok(L.addCatch(p, big, kit).ok);
  assert.equal(p.cooler[1].cheat, true, 'в садке видно, что улов под кодом');
  assert.equal(p.cooler[0].cheat, undefined, 'у честного улова отметки нет');
  const r = L.recordCatch(p, big, false);
  assert.deepEqual(r, { xp: 0, isNew: false, record: false, levelUp: 0, cheat: true });
  assert.equal(JSON.stringify({ xp: p.xp, stats: p.stats, journal: p.journal }), before, 'опыт, счёт и журнал не тронуты');
  // то же при «отпустить»
  L.recordCatch(p, { ...big, w: 470 }, true);
  assert.equal(JSON.stringify({ xp: p.xp, stats: p.stats, journal: p.journal }), before);
  // продажа: монеты за всё, в задания — только честная выручка
  const market = { mult: {}, hot: [] };
  const v0 = L.fishValue(p.cooler[0], market);
  const v1 = L.fishValue(p.cooler[1], market);
  const coins = p.coins;
  const s = L.sell(p, null, market);
  assert.deepEqual([s.ok, s.total, s.fair, s.n], [true, v0 + v1, v0, 2]);
  assert.equal(p.coins, coins + v0 + v1);
  // таблица рекордов строится из сохранения — улова под кодом в ней нет
  const { saveSummary } = await import('../shared/cloud.js');
  const sum = saveSummary(p);
  assert.ok(!sum.records.some((x) => x.sp === 'mako') && sum.legends === 0 && sum.caught === 1, JSON.stringify(sum));
  // открытка: «под кодом» вместо «нового вида» и «рекорда»
  const { cardText } = await import('../client/postcard.js');
  assert.deepEqual(cardText({ c: big, isNew: true, record: true }).tags, ['ПОД КОДОМ', 'ТРОФЕЙ']);
});

test('гроза: часть прежнего дождя — остальная погода в комнатах на своих местах', () => {
  // прежнее правило выбора погоды (до этапа 38): те же доли, но без грозы
  const old = (seed, period) => {
    if (period <= 0) return 'clear';
    let r = L.mulberry32(L.hashStr(seed + ':w:' + period))();
    for (const [k, w] of [['clear', 0.46], ['cloudy', 0.26], ['rain', 0.17], ['fog', 0.11]]) {
      r -= w;
      if (r < 0) return k;
    }
    return 'clear';
  };
  const n = { clear: 0, cloudy: 0, rain: 0, storm: 0, fog: 0 };
  for (const seed of ['room1', 'КЛЁВ', 'x9']) {
    for (let p = 0; p < 3000; p++) {
      const was = old(seed, p);
      const now = L.weatherKind(seed, p);
      n[now]++;
      if (now === 'storm') assert.equal(was, 'rain', `гроза встаёт только на место дождя (${seed}, ${p})`);
      else assert.equal(now, was, `${seed}, ${p}`);
    }
  }
  const all = 9000;
  assert.ok(n.storm / all > 0.035 && n.storm / all < 0.065, `гроза — около 5 % времени: ${((n.storm / all) * 100).toFixed(1)} %`);
  assert.ok(n.rain / all > 0.1 && n.rain / all < 0.14, `дождь без грозы — около 12 %: ${((n.rain / all) * 100).toFixed(1)} %`);
  // сама гроза: ливень со шквалом, клюёт как в дождь; при переходе «сила грозы» меняется плавно
  const s = L.weatherAt('room1', 100, 'storm');
  assert.equal(s.kind, 'storm');
  assert.ok(s.storm === 1 && s.rain === 1 && s.wind === 1 && s.cover === 1);
  assert.equal(s.bite, L.WEATHER.rain.bite);
  assert.equal(L.weatherAt('room1', 100, 'rain').storm, 0);
  assert.equal(L.weatherAt('room1', 100, 'clear').storm, 0);
  for (const seed of ['room1', 'КЛЁВ']) {
    let prev = L.weatherAt(seed, 0);
    for (let t = 1; t < 60 * L.WEATHER_PERIOD; t++) {
      const w = L.weatherAt(seed, t);
      assert.ok(w.storm >= 0 && w.storm <= 1 && Math.abs(w.storm - prev.storm) < 0.04, `сила грозы скачет на ${t}-й секунде`);
      prev = w;
    }
  }
});

test('молнии грозы: общее расписание по зерну комнаты', () => {
  let hits = 0;
  for (let n = 0; n < 2000; n++) {
    const b = L.boltAt('room1', n);
    assert.deepEqual(b, L.boltAt('room1', n), 'у всех в комнате молния одна и та же');
    if (!b) continue;
    hits++;
    assert.ok(b.t >= n * L.BOLT_SLOT && b.t < (n + 1) * L.BOLT_SLOT, `молния в своём отрезке времени: ${b.t}`);
    assert.ok(b.az >= 0 && b.az < Math.PI * 2 && b.dist >= 320 && b.dist <= 3020 && b.k >= 0 && b.k < 1, JSON.stringify(b));
  }
  assert.ok(hits > 1050 && hits < 1350, `молния примерно в шести отрезках из десяти: ${hits} из 2000`);
  // в другой комнате расписание другое
  let same = 0;
  for (let n = 0; n < 200; n++) {
    const a = L.boltAt('room1', n);
    const b = L.boltAt('room2', n);
    if (a && b && Math.abs(a.t - b.t) < 1e-9) same++;
  }
  assert.ok(same < 3);
});

test('автоподбор не убавляет качество, когда кадры реже даёт сам браузер', () => {
  // экономия энергии держит 30 кадров (33 мс), а кадр на деле стоит 12 мс — убавлять незачем
  assert.equal(dropReal(12, 33.3), false);
  assert.equal(dropReal(16, 33.3), false);
  // скрытое окно: кадры раз в 0,3 с
  assert.equal(dropReal(12, 300), false);
  // кадр на деле дорогой и сам задаёт темп — убавляем
  assert.equal(dropReal(24, 33), true);
  assert.equal(dropReal(20, 25), true);
  // дёшево — дело не в отрисовке
  assert.equal(dropReal(5, 30), false);
  // проверки подставляют только цену кадра
  assert.equal(dropReal(999), true);
});

test('этап 48: рекорд помнит, когда пойман и кто подсачил; стена трофеев — самые ценные', () => {
  const p = L.newProfile();
  const f = FISH_BY_ID.okun;
  const t0 = Date.now();
  L.recordCatch(p, { sp: 'okun', w: f.w[0] + 0.01, help: 'Лена' }, false);
  assert.equal(p.journal.okun.by, 'Лена');
  assert.ok(p.journal.okun.at >= t0);
  // новый рекорд без помощника — подпись помощника уходит, дата обновляется
  L.recordCatch(p, { sp: 'okun', w: f.w[0] + 0.05 }, false);
  assert.equal(p.journal.okun.by, undefined);
  assert.equal(p.journal.okun.best, f.w[0] + 0.05);
  // рыба легче рекорда ничего не меняет
  const at = p.journal.okun.at;
  L.recordCatch(p, { sp: 'okun', w: f.w[0], help: 'Ахмед' }, false);
  assert.equal(p.journal.okun.at, at);
  assert.equal(p.journal.okun.by, undefined);
  // ранжирование: редкие выше обычных, при равной редкости — крупнее (относительно своего вида)
  const byRar = [...FISH].sort((a, b) => b.rar - a.rar);
  const rare = byRar[0];
  const common = byRar[byRar.length - 1];
  const q = L.newProfile();
  q.journal[common.id] = { n: 3, best: common.w[1] };
  q.journal[rare.id] = { n: 1, best: rare.w[0] };
  q.journal.nope = { n: 1, best: 5 }; // неизвестный вид — не на стену
  const top = L.topTrophies(q);
  assert.deepEqual(top.map((t) => t.sp), [rare.id, common.id]);
  assert.equal(L.topTrophies(q, 1).length, 1);
  assert.equal(L.topTrophies(null).length, 0);
});
