// Морская охота (этап 54) в настоящем браузере, в «Синем просторе»:
//  1. Донка с колокольчиком на причале: поставить (H), тишина — ждём, звякнуло — подсечь (H), бой и улов, удилище
//     возвращается на рогульку; наживка тратится по штуке; снять донку.
//  2. Троллинг с катера: L — приманка за корму, на ходу она идёт в кильватере в 24 м; ход ограничен малым; удар —
//     сам, рыба толщи воды; в бою на ходу натяжение растёт, когда катер уходит от рыбы, и спадает на малом ходу.
//  3. Вдвоём: подруга — пассажир в катере хозяина, у неё своя приманка вбок от кильватера, на ходу её леска не
//     сматывается; удар у неё — хозяин слышит визг катушки, получает подсказку, где рыба, и ведёт катер за ней.
// Запуск: PORT=3111 node test/hunt.cjs [папка для снимков]
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/npm-tools/node_modules/playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const out = process.argv[2] || '/tmp/rybak-shots';
fs.mkdirSync(out, { recursive: true });
const BASE = `http://127.0.0.1:${process.env.PORT || 3111}`;
const Q = 'q=low&norender&ts=3&h=13&loc=blue';

async function open(browser, url, name) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error' && !/429/.test(m.text())) console.log(`[${name}] console.error`, m.text().slice(0, 300)); });
  page.on('pageerror', (e) => { console.log(`[${name}] PAGEERROR`, e.message.slice(0, 500)); page.__err = (page.__err || 0) + 1; });
  await page.goto(url);
  await page.waitForFunction(() => window.RYBAK && window.__frames > 3 && !window.RYBAK.booting, null, { timeout: 180000 });
  return page;
}
async function shot(page, file, wait = 0) {
  if (wait) await page.waitForTimeout(wait);
  const before = await page.evaluate(() => { window.__render = true; return window.__rendered || 0; });
  await page.waitForFunction((b) => (window.__rendered || 0) > b, before, { timeout: 120000 });
  await page.screenshot({ path: `${out}/${file}.png` });
  console.log('  снимок', file);
}
const G = (page, fn, arg) => page.evaluate(fn, arg);
const toast = (page, re, timeout = 20000) => page.waitForFunction((src) => new RegExp(src).test(document.querySelector('#toasts').textContent), re.source, { timeout });
const hints = (page) => G(page, () => document.querySelector('#hints').textContent);
// довести бой до конца: рыба у ног, рыбак мотает (как в play.cjs)
async function land(page) {
  await G(page, () => { const f = RYBAK.fishing; Object.assign(f.fight, { p: 0.999, T: 0.5, boss: 0, stuck: false }); RYBAK.input.primary = true; });
  await page.waitForFunction(() => RYBAK.fishing.state === 'landed', null, { timeout: 30000 });
  await G(page, () => { RYBAK.input.primary = false; });
}
const hint = (page, re, timeout = 20000) => page.waitForFunction((src) => new RegExp(src).test(document.querySelector('#hints').textContent), re.source, { timeout });
// ось Течения у x = 0 (client/loc/blue.js: CURRENT и извив полосы) и направление вдоль неё — на восток
const CUR = { x: 0, z: -359, yaw: Math.atan2(-0.9717, 0.2342) };

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const a = await open(browser, `${BASE}/?${Q}`, 'А');
  await G(a, () => { const p = RYBAK.profile; p.xp = 200000; p.seenIntro = true; RYBAK.ui.showTitle(); });
  await a.fill('#nm', 'Жамшид');
  await a.click('[data-a="create"]');
  await a.waitForFunction(() => RYBAK.state === 'lobby' && RYBAK.code.length === 4, null, { timeout: 60000 });
  const code = await G(a, () => RYBAK.code);
  await G(a, () => {
    const g = RYBAK;
    const p = g.profile;
    p.coins = 50000;
    p.owned.rod6 = true;
    p.owned.gaff = true;
    p.equip.rod = 'rod6';
    p.tackle.wobbler = 6;
    p.tackle.worm = 6;
    p.equip.tackle = 'worm';
    g.fishing.refreshGear();
    g.enterWorld();
  });
  await a.waitForFunction(() => RYBAK.state === 'world', null, { timeout: 240000 });
  await G(a, () => { const g = RYBAK; g.ui.closePanel(); g.input.locked = true; g.input.enabled = true; g.fixedHour = 13; g.forceWx = 'clear'; });
  console.log('  комната', code, '— «Синий простор»');

  // ── 1. донка с колокольчиком на голове причала ──
  await G(a, () => { const g = RYBAK; g.player.place(-4, -26.4, 0); g.player.pitch = -0.2; });
  await hint(a, /H.*Поставить донку/); // подсказка: H — поставить донку
  const worm0 = await G(a, () => RYBAK.profile.tackle.worm);
  await G(a, () => RYBAK.input.pressed.add('KeyH'));
  await a.waitForFunction(() => RYBAK.donka.on);
  await toast(a, /Донка стоит/);
  const dk = await G(a, () => {
    const d = RYBAK.donka;
    const left = d.left;
    d.left = 1e6; // до поры не клюёт: время в проверке идёт втрое быстрее
    const o = d.obj.position;
    return { x: o.x, z: o.z, cx: d.cx, cz: d.cz, line: d.line.line.visible, worm: RYBAK.profile.tackle.worm, rod: d.obj.userData.rod.visible, left };
  });
  assert.ok(Math.hypot(dk.x + 4, dk.z + 26.9) < 0.3, `рогулька у ног: ${JSON.stringify(dk)}`);
  assert.ok(dk.cz < -36 && Math.abs(dk.cx + 4) < 0.5, `донка заброшена в воду перед рыбаком: ${JSON.stringify(dk)}`);
  assert.equal(dk.worm, worm0 - 1, 'насадили одного червя');
  assert.ok(dk.left > 2, 'клюёт не сразу');
  await a.waitForTimeout(400);
  assert.ok(await G(a, () => RYBAK.donka.line.line.visible), 'леска донки видна');
  await G(a, () => { const g = RYBAK; g.player.place(-2.5, -25, -0.4); g.player.pitch = -0.3; });
  await shot(a, 'h01-donka', 300);
  // свободен: можно отойти — колокольчик звякнет и вдали
  await G(a, () => { const g = RYBAK; g.player.place(0, -14, 0); g.donka.left = 0.4; });
  await a.waitForFunction(() => RYBAK.donka.ringing, null, { timeout: 10000 });
  await G(a, () => { RYBAK.donka.ringT = 600; }); // звенит, пока не подойдём (иначе рыба уйдёт за 11 с игры — 4 с проверки)
  await toast(a, /Звенит колокольчик на донке — бегите/);
  await hint(a, /Звенит донка/);
  // колокольчик звенит с места донки: звук идёт через узел «с места» (HRTF), а не в уши
  const ding = await G(a, () => new Promise((res) => {
    const A = RYBAK.audio;
    const at = A.at;
    let pos = null;
    A.at = function (x, y, z, o) { pos = [x, y, z]; return at.call(this, x, y, z, o); };
    RYBAK.donka.dingT = 0;
    setTimeout(() => { A.at = at; res(pos); }, 400);
  }));
  assert.ok(ding && Math.hypot(ding[0] + 4, ding[2] + 25) < 3, `звон — с кончика донки: ${JSON.stringify(ding)}`);
  // далеко — подсечь нельзя
  await G(a, () => RYBAK.input.pressed.add('KeyH'));
  await toast(a, /подойдите к ней/);
  // подошли: подсказка «подсечь», подсечка — бой, удилище с рогульки в руках
  await G(a, () => { const g = RYBAK; g.player.place(-4, -25.6, 0); });
  await a.waitForFunction(() => /ДОНКА ЗВЕНИТ — ПОДСЕЧЬ/.test(document.querySelector('#prompt').textContent), null, { timeout: 10000 });
  await G(a, () => RYBAK.input.pressed.add('KeyE'));
  await a.waitForFunction(() => RYBAK.fishing.state === 'fight');
  const fd = await G(a, () => ({ inHand: RYBAK.donka.inHand, rod: RYBAK.donka.obj.userData.rod.visible, worm: RYBAK.profile.tackle.worm, ringing: RYBAK.donka.ringing, sp: RYBAK.fishing.catch.sp, bx: RYBAK.fishing.bx, bz: RYBAK.fishing.bz }));
  assert.ok(fd.inHand && !fd.rod && !fd.ringing, `удилище с донки в руках: ${JSON.stringify(fd)}`);
  assert.equal(fd.worm, worm0 - 2, 'после поклёвки насадили нового червя');
  assert.ok(fd.bz < -30, `рыба там, куда заброшена донка: ${JSON.stringify(fd)}`);
  await land(a);
  await G(a, () => RYBAK.fishing.finish(false));
  await a.waitForFunction(() => RYBAK.fishing.state === 'idle' && !RYBAK.donka.inHand && RYBAK.donka.obj.userData.rod.visible, null, { timeout: 20000 });
  // тишина: снять донку
  await a.waitForFunction(() => /СНЯТЬ ДОНКУ/.test(document.querySelector('#prompt').textContent), null, { timeout: 10000 });
  await G(a, () => RYBAK.input.pressed.add('KeyE'));
  await a.waitForFunction(() => !RYBAK.donka.on && !RYBAK.scene.children.includes(RYBAK.donka.obj));
  // не успели — рыба уходит, донка ждёт дальше (с новой наживкой)
  await G(a, () => { const g = RYBAK; g.player.place(-4, -26.4, 0); g.input.pressed.add('KeyH'); });
  await a.waitForFunction(() => RYBAK.donka.on);
  await G(a, () => { const d = RYBAK.donka; d.left = 0.2; });
  await a.waitForFunction(() => RYBAK.donka.ringing, null, { timeout: 10000 });
  await G(a, () => { RYBAK.donka.ringT = 0.3; });
  await toast(a, /Не успели: рыба объела наживку/);
  assert.ok(await G(a, () => RYBAK.donka.on && !RYBAK.donka.ringing && RYBAK.donka.left > 0), 'донка снова ждёт');
  // у тихой донки H — снять её
  await G(a, () => RYBAK.input.pressed.add('KeyH'));
  await a.waitForFunction(() => !RYBAK.donka.on);
  console.log('  донка: поставили, звон с её места, подсечка у донки — бой, наживка по штуке, не успели — ушла, сняли');

  // ── 2. троллинг с катера ──
  await G(a, () => { const g = RYBAK; const p = g.profile; p.equip.tackle = 'wobbler'; g.fishing.refreshGear(); g.player.place(0.95, -12, -Math.PI / 2); });
  await a.waitForFunction(() => /НАПРОКАТ/.test(document.querySelector('#prompt').textContent), null, { timeout: 20000 });
  await G(a, () => RYBAK.input.pressed.add('KeyE'));
  await a.waitForFunction(() => RYBAK.boat.active && RYBAK.player.boat === RYBAK.boat);
  await hint(a, /L.*Троллинг/); // в катере — подсказка про троллинг
  // у причала мелко и тесно: L — подсказка, что нужна глубина (приманка легла бы на мель у пирса)
  const nearPier = await G(a, () => { const g = RYBAK; const s = g.fishing.trollSpot(g.boat); return s ? s.depth : 0; });
  if (nearPier < 5) {
    await G(a, () => RYBAK.input.pressed.add('KeyL'));
    await toast(a, /мелко/);
  }

  // ── 3. подруга садится в катер пассажиром ──
  const b = await open(browser, `${BASE}/?room=${code}&${Q}`, 'Б');
  await b.fill('#nm', 'Нори');
  await b.click('[data-a="join"]');
  await b.waitForFunction(() => RYBAK.state === 'lobby' && RYBAK.players.size >= 1, null, { timeout: 60000 });
  await G(b, () => { const g = RYBAK; const p = g.profile; p.seenIntro = true; p.xp = 200000; p.owned.rod6 = true; p.equip.rod = 'rod6'; p.tackle.wobbler = 4; p.equip.tackle = 'wobbler'; g.fishing.refreshGear(); g.enterWorld(); });
  await b.waitForFunction(() => RYBAK.state === 'world', null, { timeout: 240000 });
  await G(b, () => { const g = RYBAK; g.ui.closePanel(); g.input.locked = true; g.input.enabled = true; g.fixedHour = 13; g.forceWx = 'clear'; g.player.place(0.95, -12, -Math.PI / 2); });
  await b.waitForFunction(() => /СЕСТЬ В ЛОДКУ — ЖАМШИД/.test(document.querySelector('#prompt').textContent), null, { timeout: 30000 });
  await G(b, () => RYBAK.input.pressed.add('KeyE'));
  await b.waitForFunction(() => RYBAK.ride && RYBAK.player.boat === RYBAK.ride);
  await a.waitForFunction(() => /Нори.*садится к вам в лодку/.test(document.querySelector('#feed').textContent), null, { timeout: 20000 });

  // катер — на Течение (переносим: идти туда своим ходом проверке незачем), нос — вдоль полосы
  await G(a, (c) => { const g = RYBAK; const bt = g.boat; bt.x = c.x; bt.z = c.z; bt.yaw = c.yaw; bt.v = 0; g.player.yaw = c.yaw; }, CUR);
  await b.waitForFunction((c) => Math.hypot(RYBAK.player.x - c.x, RYBAK.player.z - c.z) < 8, CUR, { timeout: 30000 });
  // хозяин пускает приманку за корму; на стоянке она не играет — ждём хода
  await G(a, () => RYBAK.input.pressed.add('KeyL'));
  await a.waitForFunction(() => RYBAK.fishing.troll && RYBAK.fishing.state === 'wait');
  await toast(a, /Троллинг: малый ход/);
  // удар — когда скажем: время в проверке идёт втрое быстрее, и на хорошем ходу рыба взяла бы раньше, чем мы всё проверим
  const z0 = await G(a, () => { const f = RYBAK.fishing; f.biteLeft = 1e6; return f.biteLeft; });
  await a.waitForTimeout(600);
  assert.ok(Math.abs((await G(a, () => RYBAK.fishing.biteLeft)) - z0) < 1e-6, 'катер стоит — удара не ждём');
  // подруга пускает свою — вбок от кильватера
  await G(b, () => RYBAK.input.pressed.add('KeyL'));
  await b.waitForFunction(() => RYBAK.fishing.troll && RYBAK.fishing.state === 'wait');
  await G(b, () => { RYBAK.fishing.biteLeft = 1e6; });
  assert.ok(Math.abs(await G(b, () => RYBAK.fishing.trollSide)) > 2, 'у пассажира своя линия');
  // полный газ: на троллинге ход малый — не больше шести метров в секунду
  await G(a, () => RYBAK.input.keys.add('KeyW'));
  await a.waitForFunction(() => RYBAK.boat.v > 4.5, null, { timeout: 30000 });
  await a.waitForTimeout(2500);
  await hint(a, /Троллинг: \d\.\d м\/с — в самый раз/);
  const tr = await G(a, () => {
    const g = RYBAK;
    const f = g.fishing;
    const bt = g.boat;
    const g0 = bt.vis.group.position;
    const fx = -Math.sin(bt.yaw), fz = -Math.cos(bt.yaw);
    const dx = f.bx - g0.x, dz = f.bz - g0.z;
    return { v: bt.v, spd: f.trollSpd, good: f.trollGood, back: -(dx * fx + dz * fz), side: dx * -fz + dz * fx, depth: f.trollDepth, zone: f.spot.zone, troll: f.spot.troll, hint: document.querySelector('#hints').textContent };
  });
  assert.ok(tr.v > 4 && tr.v <= 6.05, `на троллинге ход малый: ${tr.v.toFixed(2)} м/с`);
  assert.ok(tr.good && tr.depth > 20 && tr.troll, `приманка играет над глубиной: ${JSON.stringify(tr)}`);
  assert.ok(tr.back > 20 && tr.back < 38 && Math.abs(tr.side) < 6, `приманка за кормой в кильватере: ${JSON.stringify(tr)}`);
  // у пассажира на ходу леска не сматывается сама (на обычной ловле — сматывается на ходу больше 4 м/с)
  const bt = await G(b, () => ({ st: RYBAK.fishing.state, troll: RYBAK.fishing.troll, v: RYBAK.ride.v, good: RYBAK.fishing.trollGood }));
  assert.ok(bt.st === 'wait' && bt.troll && bt.v > 4 && bt.good, `приманка подруги идёт на ходу: ${JSON.stringify(bt)}`);
  await G(a, () => { const g = RYBAK; g.player.yaw = g.boat.yaw + Math.PI - 0.15; g.player.pitch = -0.12; });
  await shot(a, 'h02-troll-wake', 400);

  // ── удар у подруги: визг катушки у хозяина, подсказка рулевому ──
  await G(b, () => { RYBAK.fishing.biteLeft = 0.2; });
  await b.waitForFunction(() => RYBAK.fishing.state === 'fight' && RYBAK.fishing.trollFight, null, { timeout: 20000 });
  await toast(b, /Удар! Держите рыбу — рулевой подвернёт/);
  const caught = await G(b, () => RYBAK.fishing.catch.sp);
  await toast(a, /Удар у Нори! Сбавьте ход и доверните нос к рыбе/);
  await a.waitForFunction(() => /Нори тянет рыбу — она/.test(document.querySelector('#hints').textContent), null, { timeout: 20000 });
  const helm = await hints(a);
  assert.match(helm, /за кормой/, `рыба за кормой: ${helm}`);
  assert.match(helm, /Сбавьте ход/, 'катер идёт от рыбы — подсказка сбавить ход');
  // катер уходит от рыбы — у подруги леска туже, чем на малом ходу
  const away = await G(b, () => new Promise((res) => {
    const f = RYBAK.fishing;
    f.fight.T = 0.4;
    const t0 = f.fight.T;
    setTimeout(() => res({ a: f.boatAway(RYBAK.player), dT: f.fight.T - t0, T: f.fight.T, p: f.fight.p }), 700);
  }));
  assert.ok(away.a > 3, `катер уходит от рыбы подруги: ${JSON.stringify(away)}`);
  // рулевой сбавляет ход и разворачивает катер к рыбе
  await G(a, () => { const k = RYBAK.input.keys; k.delete('KeyW'); k.add('KeyS'); });
  await a.waitForFunction(() => RYBAK.boat.v < 0.5, null, { timeout: 30000 });
  await G(a, () => RYBAK.input.keys.delete('KeyS'));
  await b.waitForFunction(() => Math.abs(RYBAK.ride.v) < 1, null, { timeout: 20000 });
  const slow = await G(b, () => RYBAK.fishing.boatAway(RYBAK.player));
  assert.ok(slow < 1.2, `катер остановился — натяжения от хода нет: ${slow.toFixed(2)}`);
  // бой подруги замираем (иначе за паузу ниже рыба без подмотки сойдёт): дальше рыбу берёт рулевой
  await G(b, () => { const f = RYBAK.fishing; window.__upd = f.update; f.update = () => {}; });
  // пассажир остановившегося катера сидит на своей банке (раньше его уводило «к борту» хозяина и положение
  // становилось «не числом»: звук сыпал ошибками, друзья видели его в начале координат)
  await b.waitForTimeout(1500);
  const seat = await G(b, () => { const g = RYBAK; const o = g.ride.vis.group.position; return { x: g.player.x, z: g.player.z, d: Math.hypot(g.player.x - o.x, g.player.z - o.z), sent: g.myState().slice(0, 3) }; });
  assert.ok(Number.isFinite(seat.x + seat.z) && seat.d < 3.5 && seat.sent.every(Number.isFinite), `пассажир на своём месте в катере: ${JSON.stringify(seat)}`);
  // катер встал — рулевой бросает штурвал и берёт рыбу подруги багром или подсаком (свою приманку сначала сматывает)
  await G(a, () => RYBAK.input.pressed.add('KeyL'));
  await a.waitForFunction(() => !RYBAK.fishing.troll && RYBAK.fishing.state === 'idle');
  await G(b, () => { Object.assign(RYBAK.fishing.fight, { p: 0.9, jumpT: 0, stuck: false, boss: 0 }); });
  await a.waitForFunction(() => /(ПОДСАЧИТЬ РЫБУ|ВЗЯТЬ ГИГАНТА БАГРОМ) — НОРИ/.test(document.querySelector('#prompt').textContent), null, { timeout: 20000 });
  await G(a, () => RYBAK.input.pressed.add('KeyE'));
  await b.waitForFunction(() => RYBAK.fishing.state === 'landed', null, { timeout: 20000 });
  assert.equal(await G(b, () => RYBAK.fishing.catch.help), 'Жамшид', 'рыбу подруги взял рулевой');
  await G(b, () => { const f = RYBAK.fishing; f.update = window.__upd; f.finish(false); RYBAK.ui.catchCard(null); });
  await a.waitForFunction(() => !/Нори тянет рыбу/.test(document.querySelector('#hints').textContent), null, { timeout: 20000 });
  console.log(`  вдвоём: подруга троллит из катера хозяина, удар у неё (${caught}) — хозяину визг и подсказка, он сбавил ход и взял рыбу`);

  // ── удар у хозяина: сам за штурвалом, бой на ходу ──
  await G(a, () => RYBAK.input.pressed.add('KeyL'));
  await a.waitForFunction(() => RYBAK.fishing.troll, null, { timeout: 5000 });
  await G(a, () => { RYBAK.fishing.biteLeft = 1e6; });
  await G(a, () => RYBAK.input.keys.add('KeyW'));
  await a.waitForFunction(() => RYBAK.boat.v > 4, null, { timeout: 30000 });
  await G(a, () => { RYBAK.fishing.biteLeft = 0.2; });
  await a.waitForFunction(() => RYBAK.fishing.state === 'fight' && RYBAK.fishing.trollFight, null, { timeout: 20000 });
  await toast(a, /Удар! Катушка визжит/);
  const own = await G(a, () => ({ sp: RYBAK.fishing.catch.sp, hint: document.querySelector('#hints').textContent, drive: RYBAK.boat.v }));
  assert.match(own.hint, /Вести рыбу и руль/, 'в бою с катера — руль под рукой');
  // в бою хозяин может вести катер: газ — ход есть (раньше в бою лодка стояла); дальше сбавляет — на полном ходу
  // от рыбы леска лопнула бы (это проверено в hunt.test.js)
  await a.waitForTimeout(500);
  assert.ok(await G(a, () => RYBAK.boat.v > 2 && RYBAK.fishing.state === 'fight'), 'в бою с рыбой с троллинга катер идёт');
  await G(a, () => { const g = RYBAK; const k = g.input.keys; k.delete('KeyW'); k.add('KeyS'); g.fishing.fight.T = 0.4; });
  await a.waitForFunction(() => RYBAK.boat.v < 1, null, { timeout: 30000 });
  await G(a, () => { const g = RYBAK; g.input.keys.delete('KeyS'); window.__updA = g.fishing.update; g.fishing.update = () => {}; g.player.yaw = g.boat.yaw + Math.PI; g.player.pitch = -0.1; });
  await shot(a, 'h03-fight-astern', 300);
  await G(a, () => { RYBAK.fishing.update = window.__updA; });
  await land(a);
  await G(a, () => RYBAK.fishing.finish(false));
  await a.waitForFunction(() => RYBAK.fishing.state === 'idle');
  console.log(`  троллинг: ход ≤ 6 м/с, приманка в ${tr.back.toFixed(0)} м за кормой, удар сам (${own.sp}), бой на ходу`);

  for (const p of [a, b]) assert.ok(!p.__err, 'ошибок на страницах не было');
  await browser.close();
  console.log('МОРСКАЯ ОХОТА: всё в порядке');
})().catch((e) => { console.error('ПРОВАЛ:', e.message.split('\n').slice(0, 6).join('\n'), '\n', (e.stack || '').split('\n').filter((l) => l.includes('hunt.cjs')).slice(0, 2).join('\n')); process.exit(1); });
