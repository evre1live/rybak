// Места, куда можно зайти (этап 57) — в настоящем браузере.
//  1. Бухта: от мостков «Причала у маяка» пешком по лестнице, тропой через калитку — к двери маяка; «действие» —
//     подъём по винтовой лестнице (нутро башни видно, пока идёшь); галерея: по кругу, журнал смотрителя, снимок;
//     спуск — снова у двери. Друг на галерее стоит на ней, а не висит в воздухе. Подъём засчитывает шаг истории бухты
//     «поднимись на маяк», вход в пещеру — шаг истории Водопадной чаши (этап 51).
//  2. Водопадная чаша: с мостков у Каскада — ходом в зал за водопадом; сундучок даёт монеты один раз; заводь —
//     прицел на неё ловит зону «пещера». Проёмы в склоне видны снаружи.
// Запуск: PORT=3111 node test/places.cjs [папка для снимков]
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

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  try {
    // ── 1. маяк в бухте ──
    const a = await open(browser, 'bay', 'бухта');
    await G(a, () => RYBAK.player.place(-7.7, -73.9, 0));
    await a.waitForFunction(() => { window.__render = true; return RYBAK.lightModelsReady && RYBAK.lightModelsReady(); }, null, { timeout: 300000, polling: 1000 });
    const L = await G(a, () => RYBAK.terrain.LH);
    assert.ok(L, 'в бухте есть маяк, куда можно подняться');
    const S = L.stairs;
    await G(a, () => { RYBAK.player.pitch = 0.3; });
    await shot(a, 'p01-stairs');
    let w = await walk(a, [[-7.7, S.mid + 0.6], [-6.2, S.mid + 0.6], [-6.2, (S.top + S.topS) / 2], ...L.route.slice(0, 3)], 'лестница');
    assert.ok(w.y > 12 && w.dy < 0.45, `поднялся по лестнице на остров: y ${w.y.toFixed(2)}, отрыв ${w.dy.toFixed(2)}`);
    // с лестницы и тропы не забросить
    await G(a, () => { RYBAK.player.pitch = -0.4; RYBAK.input.pressed.add('Primary'); });
    await a.waitForTimeout(400);
    assert.equal(await G(a, () => RYBAK.fishing.state), 'idle', 'на острове заброса нет');
    w = await walk(a, L.route.slice(3), 'тропа');
    assert.ok(Math.hypot(w.x - L.door.x, w.z - L.door.z) < 2.4, 'дошёл до двери');
    await G(a, () => { const p = RYBAK.player; const D = RYBAK.terrain.LH.door; p.yaw = Math.atan2(-(D.x - p.x), -(D.z - p.z)); p.pitch = 0.15; });
    assert.equal(await G(a, () => RYBAK.useAct && RYBAK.useAct.text), 'МАЯК — ПОДНЯТЬСЯ НА ГАЛЕРЕЮ');
    await shot(a, 'p02-door');
    // этап 51: история бухты на шаге «поднимись на маяк» — подъём его засчитает
    await G(a, () => { RYBAK.profile.story.bay = { s: 2, c: 0 }; });
    await G(a, () => RYBAK.input.pressed.add('KeyE'));
    await a.waitForFunction(() => RYBAK.world.scenery.tower.inside.visible, null, { timeout: 20000 });
    await a.waitForFunction(() => { const T = RYBAK.player.track; return T && T.s / T.L > 0.4; }, null, { timeout: 30000, polling: 50 });
    await G(a, () => { const T = RYBAK.player.track; T.keep = T.speed; T.speed = 0; RYBAK._lhVeil.style.opacity = '0'; });
    await shot(a, 'p03-inside');
    const mid = await G(a, () => ({ y: RYBAK.player.y, r: Math.hypot(RYBAK.player.x - RYBAK.terrain.LH.tower.x, RYBAK.player.z - RYBAK.terrain.LH.tower.z) }));
    assert.ok(mid.r < 1.3 && mid.y > L.door.y + 2, `идёт по винтовой лестнице внутри башни (r ${mid.r.toFixed(2)}, y ${mid.y.toFixed(1)})`);
    await G(a, () => { const T = RYBAK.player.track; T.speed = T.keep; });
    await a.waitForFunction(() => !RYBAK.player.track, null, { timeout: 60000 });
    await a.waitForTimeout(900);
    const top = await G(a, () => ({ y: RYBAK.player.y, on: RYBAK.terrain.onGallery(RYBAK.player.x, RYBAK.player.z), inside: RYBAK.world.scenery.tower.inside.visible, veil: Number(RYBAK._lhVeil.style.opacity), at: RYBAK.profile.places.lh && RYBAK.profile.places.lh.at }));
    assert.ok(top.on && Math.abs(top.y - L.gal.y) < 0.05, 'на галерее');
    assert.ok(!top.inside && top.veil < 0.05 && top.at, 'нутро башни спрятано, затемнение снято, место отмечено');
    assert.deepEqual(await G(a, () => RYBAK.profile.story.bay), { s: 3, c: 0 }, 'история бухты: шаг «маяк» засчитан');
    await G(a, () => { RYBAK.player.pitch = -0.2; });
    await shot(a, 'p04-gallery');
    w = await walk(a, await galTo(a, '3.0'), 'по галерее');
    assert.ok(w.dy < 0.01, 'по галерее — на одной высоте');
    w = await walk(a, await galTo(a, 'log'), 'к журналу');
    assert.equal(await G(a, () => RYBAK.useAct && RYBAK.useAct.text), 'ВАХТЕННЫЙ ЖУРНАЛ — ПРОЧИТАТЬ');
    await G(a, () => RYBAK.input.pressed.add('KeyE'));
    await a.waitForFunction(() => RYBAK.ui.panel === 'note', null, { timeout: 5000 });
    await shot(a, 'p05-log');
    await G(a, () => RYBAK.ui.closePanel());
    await G(a, () => { window.__render = true; RYBAK.input.pressed.add('KeyP'); });
    await a.waitForFunction(() => RYBAK.ui.panel === 'card', null, { timeout: 60000 });
    const card = await G(a, () => ({ head: RYBAK.pcard.t.head, lh: RYBAK.profile.places.lh }));
    assert.equal(card.head, 'Вид с маяка');
    assert.ok(card.lh.log && card.lh.photo, 'журнал и снимок — находки места');
    await G(a, () => RYBAK.ui.closePanel());
    // друг на галерее стоит на её полу
    await G(a, () => {
      const g = RYBAK;
      g.addPlayer({ id: 98, slot: 1, mode: 'world', card: { name: 'Друг', look: { hero: 'hero-bjorn' }, rod: 'rod3', reel: 'reel2', line: 'line2', fl: 'float1', lvl: 9 }, st: null });
      const p = g.players.get(98);
      const T = g.terrain.LH.tower;
      const a1 = g.terrain.LH.gal.a + 2.2;
      const x = T.x + Math.cos(a1) * 1.98;
      const z = T.z + Math.sin(a1) * 1.98;
      window.__fst = [x, g.terrain.LH.gal.y, z, 0, 0, 0, 0, x, 0, z, 0, 0, 0, 0, 0, 0, 0, 0, 0];
      const tick = () => { p.st = window.__fst.slice(); p.remote.push(p.st, performance.now() / 1000); requestAnimationFrame(tick); };
      tick();
      window.__fr = p.remote;
    });
    await a.waitForFunction(() => window.__fr.char && window.__fr.char.group.visible !== false, null, { timeout: 60000 });
    await a.waitForTimeout(1500);
    const fy = await G(a, () => window.__fr.char.group.position.y);
    assert.ok(Math.abs(fy - L.gal.y) < 0.15, `друг стоит на полу галереи (${fy.toFixed(2)} при полу ${L.gal.y.toFixed(2)})`);
    // спуск
    await walk(a, await galTo(a, 'door'), 'к дверце');
    assert.equal(await G(a, () => RYBAK.useAct && RYBAK.useAct.text), 'СПУСТИТЬСЯ С МАЯКА');
    await G(a, () => RYBAK.input.pressed.add('KeyE'));
    await a.waitForFunction(() => RYBAK.player.track, null, { timeout: 10000 });
    await a.waitForFunction(() => !RYBAK.player.track, null, { timeout: 60000 });
    const down = await G(a, () => ({ x: RYBAK.player.x, z: RYBAK.player.z, y: RYBAK.player.y, ok: RYBAK.terrain.canStand(RYBAK.player.x, RYBAK.player.z), st: RYBAK.terrain.standY(RYBAK.player.x, RYBAK.player.z) }));
    assert.ok(down.ok && Math.abs(down.y - down.st) < 0.05 && Math.hypot(down.x - L.door.x, down.z - L.door.z) < 2.4, 'спустился — у двери на земле');
    assert.ok(!a.__err, 'без ошибок на странице');
    console.log('маяк: лестница по скале, тропа, подъём на галерею, журнал, снимок, друг на галерее, спуск');
    await a.context().close();

    // ── 2. пещера за водопадом ──
    const b = await open(browser, 'cascade', 'чаша');
    await G(b, () => { const m = RYBAK.terrain.MOORINGS.find((x) => x.id === 'cave'); RYBAK.player.place(m.sx, m.sz, m.syaw); });
    await b.waitForFunction(() => { window.__render = true; return RYBAK.lightModelsReady && RYBAK.lightModelsReady(); }, null, { timeout: 300000, polling: 1000 });
    const K = await G(b, () => RYBAK.terrain.CAVE);
    assert.ok(K, 'в чаше есть пещера');
    const tris = await G(b, () => RYBAK.world.scenery.cave.tris);
    assert.ok(tris > 5000 && tris < 40000, `стены пещеры: ${tris} треугольников`);
    await G(b, () => { RYBAK.camOverride = { p: [-6.2, 3.2, -88.6], t: [-6.1, 2.4, -93.2] }; });
    await shot(b, 'p06-mouth');
    await G(b, () => { RYBAK.camOverride = null; });
    await G(b, () => { RYBAK.profile.story.cascade = { s: 1, c: 0 }; }); // этап 51: шаг истории «сходи в пещеру»
    w = await walk(b, [...K.path.map((p) => [p[0], p[1]]), [K.hall.x - 1.5, K.hall.z + 0.6]], 'в зал');
    assert.ok(w.dy < 0.3 && w.y > 0.3 && w.y < 1.5 && Math.hypot(w.x - K.hall.x, w.z - K.hall.z) < 3, `в зале (y ${w.y.toFixed(2)}, отрыв ${w.dy.toFixed(2)})`);
    await b.waitForTimeout(1200);
    assert.ok(await G(b, () => RYBAK.profile.places.cave && RYBAK.profile.places.cave.at), 'пещера отмечена как найденное место');
    assert.deepEqual(await G(b, () => RYBAK.profile.story.cascade), { s: 2, c: 0 }, 'история чаши: шаг «пещера» засчитан');
    await G(b, () => { const p = RYBAK.player; const P = RYBAK.terrain.CAVE.pool; p.yaw = Math.atan2(-(P.x - p.x), -(P.z - p.z)); p.pitch = -0.15; });
    await shot(b, 'p07-hall');
    w = await walk(b, [[K.chest.x + 1.0, K.chest.z + 0.4]], 'к сундучку');
    assert.equal(await G(b, () => RYBAK.useAct && RYBAK.useAct.text), 'СУНДУЧОК — ОТКРЫТЬ');
    const c0 = await G(b, () => RYBAK.profile.coins);
    await G(b, () => RYBAK.input.pressed.add('KeyE'));
    await b.waitForFunction(() => RYBAK.ui.panel === 'note', null, { timeout: 5000 });
    await shot(b, 'p08-chest');
    await G(b, () => RYBAK.ui.closePanel());
    const c1 = await G(b, () => RYBAK.profile.coins);
    assert.equal(c1 - c0, 2500, 'сундучок — 2 500 монет');
    await b.waitForFunction(() => RYBAK.useAct && RYBAK.useAct.text === 'ЗАПИСКА У СУНДУЧКА — ПРОЧИТАТЬ', null, { timeout: 5000 }); // второй раз — только записка
    await G(b, () => RYBAK.input.pressed.add('KeyE'));
    await b.waitForFunction(() => RYBAK.ui.panel === 'note', null, { timeout: 5000 });
    await G(b, () => RYBAK.ui.closePanel());
    assert.equal(await G(b, () => RYBAK.profile.coins), c1, 'второй раз монет нет');
    // заводь: прицел — на воду пещеры
    w = await walk(b, [[K.pool.x - K.pool.r - 0.6, K.pool.z + 0.3]], 'к заводи');
    const aim = await G(b, () => { const g = RYBAK; const p = g.player; const P = g.terrain.CAVE.pool; p.yaw = Math.atan2(-(P.x - p.x), -(P.z - p.z)); const d = Math.hypot(P.x - p.x, P.z - p.z) + 0.3; p.pitch = -Math.atan2(p.y + 1.62, d); g.fishing.updateAim(p); return { ok: g.fishing.aim.ok, zone: g.fishing.aim.spot && g.fishing.aim.spot.zone }; });
    assert.ok(aim.ok && aim.zone === 'cave', `прицел на заводь: ${JSON.stringify(aim)}`);
    assert.ok(!b.__err, 'без ошибок на странице');
    console.log('пещера: мостки, ход, зал за водопадом, сундучок (монеты один раз), заводь — зона «пещера»');
    await b.context().close();
    console.log('МЕСТА, КУДА МОЖНО ЗАЙТИ: всё в порядке');
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error('ОШИБКА', e.message);
  process.exit(1);
});
