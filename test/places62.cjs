// Ещё четыре места (этап 62) — в настоящем браузере.
//  1. Синий простор: от конца мостков Маячной скалы по лестнице, через калитку — к двери маяка; подъём на галерею,
//     журнал деда Ульрики (ведёт на озеро), снимок — находки места «Маяк на Маячной скале»; спуск — у двери.
//  2. Сосновое озеро: избушка егеря — «действие» у двери, внутри комната (оболочки дома не видно, дождь не льёт),
//     дневник, коробка с блёснами (монеты — один раз), выход — снова у двери.
//  3. Мангровая протока: от мостков хижины по ступеням — в дверь; внутри не забросить; тетрадь Ирмы, банка с жемчугом.
//  4. Бухта: с плота у «Чайки» — по трапу в трюм; колокол, сундук капитана (монеты и сундук на полку); выход — на плот.
// Запуск: PORT=3111 node test/places62.cjs [папка для снимков]
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/npm-tools/node_modules/playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const out = process.argv[2] || '/tmp/rybak-shots';
fs.mkdirSync(out, { recursive: true });
const BASE = `http://127.0.0.1:${process.env.PORT || 3111}`;
const G = (p, fn, a) => p.evaluate(fn, a);

async function open(browser, loc, name) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error' && !/429|favicon/.test(m.text())) console.log(`[${name}] console.error`, m.text().slice(0, 300)); });
  page.on('pageerror', (e) => { console.log(`[${name}] PAGEERROR`, e.message.slice(0, 300), (e.stack || '').split('\n').slice(0, 6).join(' | ')); page.__err = (page.__err || 0) + 1; });
  await page.goto(`${BASE}/?q=high&norender&h=11&loc=${loc}`);
  await page.waitForFunction(() => window.RYBAK && window.__frames > 3 && !window.RYBAK.booting, null, { timeout: 240000 });
  await page.fill('#nm', 'Смотритель');
  await G(page, () => { RYBAK.profile.seenIntro = true; RYBAK.profile.xp = 400000; });
  await page.click('[data-a="solo"]');
  await page.waitForFunction(() => RYBAK.state === 'lobby', null, { timeout: 60000 });
  await G(page, () => { RYBAK.forceWx = 'clear'; RYBAK.enterWorld(); });
  await page.waitForFunction(() => RYBAK.state === 'world', null, { timeout: 240000 });
  await G(page, () => { const g = RYBAK; g.ui.closePanel(); g.input.locked = true; g.input.enabled = true; });
  return page;
}
async function shot(page, name) {
  await G(page, () => { RYBAK.vm.root.visible = false; });
  for (let i = 0; i < 2; i++) {
    const b = await G(page, () => { window.__render = true; return window.__rendered || 0; });
    await page.waitForFunction((b) => (window.__rendered || 0) > b, b, { timeout: 240000, polling: 200 });
  }
  await page.screenshot({ path: `${out}/${name}.png` });
  await G(page, () => { RYBAK.vm.root.visible = true; });
  console.log('  снимок', name);
}
/** Идти по точкам: держим «вперёд» и поворачиваемся к следующей точке. → где оказались и наибольший отрыв от земли. */
async function walk(page, pts, label, limit = 150000) {
  await G(page, (pts) => {
    const g = RYBAK;
    window.__wp = { pts, i: 0, done: false, dy: 0 };
    const step = () => {
      const W = window.__wp;
      if (!W || W.done) return;
      const p = g.player;
      const [tx, tz] = W.pts[W.i];
      const dx = tx - p.x;
      const dz = tz - p.z;
      if (Math.hypot(dx, dz) < 0.3) {
        W.i++;
        if (W.i >= W.pts.length) {
          W.done = true;
          g.input.keys.delete('KeyW');
          return;
        }
      } else {
        p.yaw = Math.atan2(-dx, -dz);
        g.input.keys.add('KeyW');
      }
      W.dy = Math.max(W.dy, Math.abs(g.terrain.standY(p.x, p.z) - p.y));
      requestAnimationFrame(step);
    };
    step();
  }, pts);
  try {
    await page.waitForFunction(() => window.__wp.done, null, { timeout: limit, polling: 250 });
  } catch (e) {
    throw new Error(`${label}: застрял в ${JSON.stringify(await G(page, () => ({ x: RYBAK.player.x, z: RYBAK.player.z, y: RYBAK.player.y, i: window.__wp.i })))}`);
  }
  return G(page, () => ({ x: RYBAK.player.x, z: RYBAK.player.z, y: RYBAK.player.y, dy: window.__wp.dy }));
}
/** Точки по галерее от того места, где стоим, до угла a (по кругу через ближнюю сторону). */
const galTo = (page, aExpr) =>
  G(page, (aExpr) => {
    const g = RYBAK;
    const T = g.terrain.LH.tower;
    const p = g.player;
    const a0 = Math.atan2(p.z - T.z, p.x - T.x);
    const a1 = aExpr === 'log' ? g.terrain.LH.gal.a + 1.0 : aExpr === 'door' ? g.terrain.LH.gal.a : a0 + Number(aExpr);
    let d = a1 - a0;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    if (aExpr !== 'log' && aExpr !== 'door') d = a1 - a0;
    const n = Math.max(1, Math.ceil(Math.abs(d) / 0.35));
    const pts = [];
    for (let k = 1; k <= n; k++) pts.push([T.x + Math.cos(a0 + (d * k) / n) * 1.98, T.z + Math.sin(a0 + (d * k) / n) * 1.98]);
    return pts;
  }, aExpr);


/** Комната, где стоит игрок: точка (u, v) → мир. */
const roomPt = (page, u, v) => G(page, ([u, v]) => RYBAK.player.room.world(u, v), [u, v]);
/** Дойти до точки и встать ровно в неё (walk останавливается в 0,3 м от цели). */
async function goTo(page, pt, label, via = []) {
  if (process.env.VERBOSE) console.log('  →', label);
  const w = await walk(page, [...via, pt], label);
  await G(page, (pt) => { const p = RYBAK.player; p.place(pt[0], pt[1], p.yaw); }, pt);
  return w;
}
async function useText(page, want, label) {
  try {
    await page.waitForFunction((w) => RYBAK.useAct && RYBAK.useAct.text === w, want, { timeout: 8000, polling: 100 });
  } catch (e) {
    throw new Error(`${label}: ждали «${want}», а там «${await G(page, () => RYBAK.useAct && RYBAK.useAct.text)}»`);
  }
}
async function press(page, key = 'KeyE') {
  await G(page, (k) => RYBAK.input.pressed.add(k), key);
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  try {
    // ── 1. маяк на Маячной скале ──
    const a = await open(browser, 'blue', 'скала');
    await G(a, () => RYBAK.player.place(46, -86.1, -Math.PI / 2));
    await a.waitForFunction(() => { window.__render = true; return RYBAK.lightModelsReady && RYBAK.lightModelsReady(); }, null, { timeout: 300000, polling: 1000 });
    const L = await G(a, () => RYBAK.terrain.LH);
    assert.ok(L && L.place === 'lhb', 'на Маячной скале есть маяк, куда можно подняться');
    const S = L.stairs;
    const x1 = (S.x1[0] + S.x1[1]) / 2;
    const x2 = (S.x2[0] + S.x2[1]) / 2;
    await G(a, () => { RYBAK.player.pitch = 0.25; });
    await shot(a, 'q01-rock-stairs');
    let w = await walk(a, [[x1, -86.1], [x1, S.mid + 0.6], [x2, S.mid + 0.6], [x2, (S.top + S.topS) / 2], ...L.route.slice(0, 3)], 'лестница');
    assert.ok(w.y > 8 && w.dy < 0.45, `поднялся по лестнице на макушку: y ${w.y.toFixed(2)}, отрыв ${w.dy.toFixed(2)}`);
    await G(a, () => { RYBAK.player.pitch = -0.4; RYBAK.input.pressed.add('Primary'); });
    await a.waitForTimeout(400);
    assert.equal(await G(a, () => RYBAK.fishing.state), 'idle', 'на скале заброса нет');
    w = await walk(a, L.route.slice(3), 'тропа');
    assert.ok(Math.hypot(w.x - L.door.x, w.z - L.door.z) < 2.4, 'дошёл до двери');
    await G(a, () => { const p = RYBAK.player; const D = RYBAK.terrain.LH.door; p.yaw = Math.atan2(-(D.x - p.x), -(D.z - p.z)); p.pitch = 0.15; });
    await useText(a, 'МАЯК — ПОДНЯТЬСЯ НА ГАЛЕРЕЮ', 'у двери маяка');
    await press(a);
    await a.waitForFunction(() => RYBAK.world.scenery.tower.inside.visible, null, { timeout: 20000 });
    await a.waitForFunction(() => !RYBAK.player.track && RYBAK.terrain.onGallery(RYBAK.player.x, RYBAK.player.z), null, { timeout: 90000 });
    await a.waitForTimeout(900);
    const top = await G(a, () => ({ y: RYBAK.player.y, inside: RYBAK.world.scenery.tower.inside.visible, at: RYBAK.profile.places.lhb && RYBAK.profile.places.lhb.at, lh: RYBAK.profile.places.lh }));
    assert.ok(Math.abs(top.y - L.gal.y) < 0.05 && !top.inside && top.at, 'на галерее, место отмечено');
    assert.equal(top.lh, undefined, 'маяк бухты не отмечен');
    await G(a, () => { RYBAK.player.pitch = -0.2; });
    await shot(a, 'q02-rock-gallery');
    await walk(a, await galTo(a, 'log'), 'к журналу');
    await useText(a, 'ВАХТЕННЫЙ ЖУРНАЛ — ПРОЧИТАТЬ', 'журнал');
    await press(a);
    await a.waitForFunction(() => RYBAK.ui.panel === 'note', null, { timeout: 5000 });
    assert.ok(await G(a, () => document.querySelector('#panel') ? document.querySelector('#panel').textContent.includes('Сосновое озеро') || document.body.textContent.includes('Сосновое озеро') : document.body.textContent.includes('Сосновое озеро')), 'журнал ведёт на Сосновое озеро');
    await G(a, () => RYBAK.ui.closePanel());
    await G(a, () => { window.__render = true; RYBAK.input.pressed.add('KeyP'); });
    await a.waitForFunction(() => RYBAK.ui.panel === 'card', null, { timeout: 60000 });
    const card = await G(a, () => ({ head: RYBAK.pcard.t.head, when: RYBAK.pcard.t.when, p: RYBAK.profile.places.lhb }));
    assert.equal(card.head, 'Вид с маяка');
    assert.ok(card.when.includes('Маячная скала') && card.p.log && card.p.photo, 'журнал и снимок — находки места');
    await G(a, () => RYBAK.ui.closePanel());
    await walk(a, await galTo(a, 'door'), 'к дверце');
    await useText(a, 'СПУСТИТЬСЯ С МАЯКА', 'дверца фонаря');
    await press(a);
    await a.waitForFunction(() => RYBAK.player.track, null, { timeout: 10000 });
    await a.waitForFunction(() => !RYBAK.player.track, null, { timeout: 60000 });
    const down = await G(a, () => ({ x: RYBAK.player.x, z: RYBAK.player.z, y: RYBAK.player.y, ok: RYBAK.terrain.canStand(RYBAK.player.x, RYBAK.player.z), st: RYBAK.terrain.standY(RYBAK.player.x, RYBAK.player.z) }));
    assert.ok(down.ok && Math.abs(down.y - down.st) < 0.05 && Math.hypot(down.x - L.door.x, down.z - L.door.z) < 2.4, 'спустился — у двери на макушке');
    assert.ok(!a.__err, 'без ошибок на странице');
    console.log('маяк на Маячной скале: лестница, калитка, тропа, галерея, журнал, снимок, спуск');
    await a.context().close();

    // ── 2. избушка егеря ──
    const b = await open(browser, 'lake', 'озеро');
    await b.waitForFunction(() => { window.__render = true; return RYBAK.lightModelsReady && RYBAK.lightModelsReady(); }, null, { timeout: 300000, polling: 1000 });
    const door = await G(b, () => { const R = RYBAK.world.scenery.rooms.find((q) => q.def.id === 'cabin'); const d = RYBAK.roomDoor(R); const o = R.outAt(); RYBAK.player.place(d.x, d.z, o.yaw + Math.PI); return d; });
    await useText(b, 'ИЗБУШКА ЕГЕРЯ — ВОЙТИ', 'у двери избушки');
    await G(b, () => { RYBAK.player.pitch = 0.05; });
    await shot(b, 'q03-cabin-door');
    await G(b, () => { RYBAK.forceWx = 'rain'; RYBAK.world.wx.rain = 1; });
    await press(b);
    await b.waitForFunction(() => RYBAK.player.room && !RYBAK.player.track, null, { timeout: 30000 });
    await b.waitForTimeout(1200);
    const inn = await G(b, () => {
      const g = RYBAK;
      const R = g.player.room;
      const shell = (g.envObjs.cottage || []).filter((o) => Math.hypot(o.position.x - R.def.x, o.position.z - R.def.z) < 30);
      const u = g.world.rain.uniforms.uRoof.value[2];
      return { y: g.player.y, ry: R.y, shell: shell.map((o) => o.visible), at: g.profile.places.cabin && g.profile.places.cabin.at, roof: [u.x, u.y, u.z, u.w], px: g.player.x, pz: g.player.z };
    });
    assert.ok(Math.abs(inn.y - inn.ry) < 0.05 && inn.at, 'внутри, на полу избушки; место отмечено');
    assert.ok(inn.shell.length && inn.shell.every((v) => !v), 'оболочки дома у себя не видно');
    assert.ok(inn.px > inn.roof[0] && inn.px < inn.roof[2] && inn.pz > inn.roof[1] && inn.pz < inn.roof[3], 'над головой — крыша для дождя');
    await G(b, () => { RYBAK.world.wx.rain = 0; RYBAK.forceWx = 'clear'; });
    await shot(b, 'q04-cabin-in');
    w = await goTo(b, await roomPt(b, 0.1, 0.9), 'к столу');
    await useText(b, 'ДНЕВНИК ЕГЕРЯ — ПРОЧИТАТЬ', 'дневник');
    await press(b);
    await b.waitForFunction(() => RYBAK.ui.panel === 'note', null, { timeout: 5000 });
    await G(b, () => RYBAK.ui.closePanel());
    w = await goTo(b, await roomPt(b, 2.6, -0.7), 'к полке', [await roomPt(b, 1.45, 0.95)]); // стол обходим справа
    await useText(b, 'КОРОБКА С БЛЁСНАМИ — ОТКРЫТЬ', 'коробка');
    const c0 = await G(b, () => RYBAK.profile.coins);
    await press(b);
    await b.waitForFunction(() => RYBAK.ui.panel === 'note', null, { timeout: 5000 });
    await G(b, () => RYBAK.ui.closePanel());
    assert.equal((await G(b, () => RYBAK.profile.coins)) - c0, 1500, 'коробка — 1 500 монет');
    await useText(b, 'КОРОБКА С БЛЁСНАМИ — ПОСМОТРЕТЬ', 'коробка второй раз');
    w = await goTo(b, await roomPt(b, 0.2, 1.5), 'к двери', [await roomPt(b, 1.45, 0.95)]);
    await useText(b, 'ВЫЙТИ ИЗ ИЗБУШКИ', 'выход');
    await press(b);
    await b.waitForFunction(() => !RYBAK.player.room && !RYBAK.player.track, null, { timeout: 30000 });
    const out1 = await G(b, () => ({ x: RYBAK.player.x, z: RYBAK.player.z, ok: RYBAK.terrain.canStand(RYBAK.player.x, RYBAK.player.z), shell: (RYBAK.envObjs.cottage || []).every((o) => o.visible) }));
    assert.ok(out1.ok && Math.hypot(out1.x - door.x, out1.z - door.z) < 0.6 && out1.shell, 'вышел к двери, дом снова виден');
    assert.ok(!b.__err, 'без ошибок на странице');
    console.log('избушка егеря: вход, дождь не льёт, дневник, коробка (монеты один раз), выход');
    await b.context().close();

    // ── 3. хижина Ирмы ──
    const c = await open(browser, 'mangrove', 'протока');
    const H = await G(c, () => { const m = RYBAK.terrain.MOORINGS.find((q) => q.id === 'hut'); RYBAK.player.place(m.sx, m.sz, 0); return { x: RYBAK.terrain.HUT.x, zb: RYBAK.terrain.HUT.z + 0.4, F: RYBAK.terrain.HUT.floor, spots: RYBAK.terrain.HUT_SPOTS }; });
    await c.waitForFunction(() => { window.__render = true; return RYBAK.lightModelsReady && RYBAK.lightModelsReady(); }, null, { timeout: 300000, polling: 1000 });
    w = await walk(c, [[H.x, H.zb + 1.6], [H.x, H.zb - 0.8], [H.x, H.zb - 3.0]], 'в хижину');
    assert.ok(Math.abs(w.y - H.F) < 0.05 && w.dy < 0.45, `в хижине на полу: y ${w.y.toFixed(2)}`);
    await c.waitForTimeout(1300);
    assert.ok(await G(c, () => RYBAK.profile.places.hut && RYBAK.profile.places.hut.at), 'хижина отмечена');
    await G(c, () => { RYBAK.player.pitch = -0.3; RYBAK.input.pressed.add('Primary'); });
    await c.waitForTimeout(400);
    assert.equal(await G(c, () => RYBAK.fishing.state), 'idle', 'под крышей заброса нет');
    await G(c, () => { RYBAK.player.pitch = -0.05; });
    await shot(c, 'q05-hut-in');
    w = await goTo(c, [H.spots.book.x, H.spots.book.z + 0.65], 'к столу');
    await useText(c, 'ТЕТРАДЬ ИРМЫ — ПРОЧИТАТЬ', 'тетрадь');
    await press(c);
    await c.waitForFunction(() => RYBAK.ui.panel === 'note', null, { timeout: 5000 });
    await G(c, () => RYBAK.ui.closePanel());
    w = await goTo(c, [H.spots.jar.x + 0.1, H.spots.jar.z + 1.15], 'к очагу');
    await useText(c, 'БАНКА С ЖЕМЧУГОМ — ВЗЯТЬ', 'банка');
    const j0 = await G(c, () => RYBAK.profile.coins);
    await press(c);
    await c.waitForFunction(() => RYBAK.ui.panel === 'note', null, { timeout: 5000 });
    await G(c, () => RYBAK.ui.closePanel());
    assert.equal((await G(c, () => RYBAK.profile.coins)) - j0, 2000, 'банка — 2 000 монет');
    assert.ok(!c.__err, 'без ошибок на странице');
    console.log('хижина Ирмы: по ступеням в дверь, заброса нет, тетрадь, банка (монеты)');
    await c.context().close();

    // ── 4. трюм «Чайки» ──
    const d = await open(browser, 'bay', 'бухта');
    await G(d, () => { const m = RYBAK.terrain.MOORINGS.find((q) => q.id === 'wreck'); RYBAK.player.place(m.sx, m.sz, m.syaw); });
    await d.waitForFunction(() => { window.__render = true; return RYBAK.lightModelsReady && RYBAK.lightModelsReady(); }, null, { timeout: 300000, polling: 1000 });
    const W = await G(d, () => RYBAK.terrain.WRECK_RAFT);
    assert.ok(Math.abs((await G(d, () => RYBAK.player.y)) - W.y) < 0.05, 'на плоту');
    await useText(d, 'ЗАТОНУВШИЙ КОРАБЛЬ — СПУСТИТЬСЯ В ТРЮМ', 'у трапа');
    await G(d, () => { RYBAK.player.pitch = 0.2; });
    await shot(d, 'q06-raft');
    await press(d);
    await d.waitForFunction(() => RYBAK.player.room && !RYBAK.player.track, null, { timeout: 40000 });
    await d.waitForTimeout(1000);
    assert.ok(await G(d, () => RYBAK.profile.places.wreck && RYBAK.profile.places.wreck.at && (RYBAK.envObjs.wreck || []).every((o) => !o.visible)), 'в трюме: место отмечено, корпус снаружи спрятан');
    await shot(d, 'q07-hold');
    w = await goTo(d, await roomPt(d, 1.0, -0.5), 'к колоколу');
    await useText(d, 'СУДОВОЙ КОЛОКОЛ — УДАРИТЬ', 'колокол');
    await press(d);
    await d.waitForFunction(() => RYBAK.ui.panel === 'note', null, { timeout: 5000 });
    await G(d, () => RYBAK.ui.closePanel());
    w = await goTo(d, await roomPt(d, 2.3, 0.05), 'к сундуку');
    await useText(d, 'СУНДУК КАПИТАНА — ОТКРЫТЬ', 'сундук');
    const s0 = await G(d, () => ({ c: RYBAK.profile.coins, f: (RYBAK.profile.home.finds && RYBAK.profile.home.finds.chest) || 0 }));
    await press(d);
    await d.waitForFunction(() => RYBAK.ui.panel === 'note', null, { timeout: 5000 });
    await G(d, () => RYBAK.ui.closePanel());
    const s1 = await G(d, () => ({ c: RYBAK.profile.coins, f: (RYBAK.profile.home.finds && RYBAK.profile.home.finds.chest) || 0 }));
    assert.equal(s1.c - s0.c, 3500, 'сундук капитана — 3 500 монет');
    assert.equal(s1.f - s0.f, 1, 'и сундук — на полку');
    w = await goTo(d, await roomPt(d, -2.55, 0), 'к трапу');
    await useText(d, 'ПОДНЯТЬСЯ ИЗ ТРЮМА', 'выход');
    await press(d);
    await d.waitForFunction(() => !RYBAK.player.room && !RYBAK.player.track, null, { timeout: 40000 });
    const back = await G(d, () => ({ y: RYBAK.player.y, raft: RYBAK.terrain.onRaft(RYBAK.player.x, RYBAK.player.z), hull: (RYBAK.envObjs.wreck || []).every((o) => o.visible) }));
    assert.ok(back.raft && Math.abs(back.y - W.y) < 0.05 && back.hull, 'вернулся на плот, корабль снова виден');
    assert.ok(!d.__err, 'без ошибок на странице');
    console.log('трюм «Чайки»: плот, трап, колокол, сундук капитана (монеты и полка), назад на плот');
    await d.context().close();
    console.log('ЕЩЁ ЧЕТЫРЕ МЕСТА: всё в порядке');
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error('ОШИБКА', e.message);
  process.exit(1);
});
