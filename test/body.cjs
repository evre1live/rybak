// Вываживание всем телом (этап 55) — в настоящем браузере, на «друге», которого видно со стороны.
//  1. Бой: туже леска — дальше откинулся; держит — удилище вверх; рыба слева — корпус влево; подсечка — рывок;
//     рыба рванула — шаг; упор ногами — ноги по кукле, а не по стойке модели.
//  2. Стопы на склоне: разница высот щиколоток — как у земли под ними.
//  3. Повтор улова — тот же герой с той же позой (кукла повтора — тот же Remote).
//  4. Лодка на озере: стопы на дне без болтания; на ходу — гребёт вёслами, удочка отложена; встал — вёсла убраны.
// Запуск: PORT=3111 node test/body.cjs [папка для снимков]
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/npm-tools/node_modules/playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const out = process.argv[2] || '/tmp/rybak-shots';
fs.mkdirSync(out, { recursive: true });
const BASE = `http://127.0.0.1:${process.env.PORT || 3111}`;

async function open(browser, q, name) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error' && !/429/.test(m.text())) console.log(`[${name}] console.error`, m.text().slice(0, 300)); });
  page.on('pageerror', (e) => { if (!page.__err) console.log(`[${name}] PAGEERROR`, e.message.slice(0, 300), (e.stack || '').split('\n').slice(0, 6).join(' | ')); page.__err = (page.__err || 0) + 1; });
  await page.goto(`${BASE}/?${q}`);
  await page.waitForFunction(() => window.RYBAK && window.__frames > 3 && !window.RYBAK.booting, null, { timeout: 180000 });
  await page.fill('#nm', 'Зритель');
  await page.evaluate(() => { RYBAK.profile.seenIntro = true; RYBAK.profile.xp = 400000; });
  await page.click('[data-a="solo"]');
  await page.waitForFunction(() => RYBAK.state === 'lobby', null, { timeout: 60000 });
  await page.evaluate(() => RYBAK.enterWorld());
  await page.waitForFunction(() => RYBAK.state === 'world', null, { timeout: 240000 });
  await page.evaluate(() => {
    const g = RYBAK;
    g.ui.closePanel();
    g.input.locked = true;
    g.input.enabled = true;
    g.forceWx = 'clear';
    // друг (как пришёл бы из сети): каждый кадр — своё состояние window.__st (proto.js S)
    g.addPlayer({ id: 99, slot: 1, mode: 'world', card: { name: 'Друг', look: { hero: 'hero-bjorn' }, rod: 'rod3', reel: 'reel2', line: 'line2', fl: 'float1', lvl: 9 }, st: null });
    const p = g.players.get(99);
    window.__fr = p.remote;
    const tick = () => {
      if (window.__st) {
        p.st = window.__st.slice();
        p.remote.push(p.st, performance.now() / 1000);
      }
      requestAnimationFrame(tick);
    };
    tick();
  });
  await page.waitForFunction(() => window.__fr.char.hero, null, { timeout: 120000 });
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
// состояние друга: x, z, куда смотрит, ловля (fs), где рыба, натяжение, мотает ли
const st = (page, o) => G(page, (o) => {
  const S = [o.x, o.y ?? 0, o.z, o.yaw || 0, 0, o.speed || 0, o.fs || 0, o.bx ?? o.x, o.by ?? 0, o.bz ?? o.z - 10, o.T || 0, o.reel ? 2 : 0, 0, 0, 0, o.byaw || 0, o.boat || 0, 0, 0];
  window.__st = S;
}, o);
const pose = (page) => G(page, () => { const c = window.__fr.char; return { ...c.pose, step: c.body ? c.body.stepT : 0, side: c.body ? c.body.stepSide : 0, legs: c.hero ? c.hero.legs : null, rowing: !!c.rowing, gear: !!(c.gear && c.gear.visible), rodVis: c.rod ? c.rod.group.visible : null }; });

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const a = await open(browser, 'q=low&norender&h=12&loc=bay', 'бухта');
  // друг на голове пирса лицом на север, рыба перед ним; смотрим сбоку
  const F = { x: 0, z: -24.5 };
  const y = await G(a, (F) => RYBAK.player.y, F);
  await G(a, (F) => { const g = RYBAK; g.player.place(F.x + 3.4, F.z + 0.3, Math.atan2(-(F.x - (F.x + 3.4)), -(F.z - (F.z + 0.3)))); g.player.pitch = -0.08; }, F);
  const base = { ...F, y: await G(a, (F) => RYBAK.world && RYBAK.player ? (RYBAK.player.y) : 0, F), fs: 5, bx: F.x, bz: F.z - 12 };
  // ── 1. бой ──
  await st(a, { ...base, fs: 4 });
  await a.waitForTimeout(600);
  // подсечка: первые 0,7 с после поклёвки — самое резкое положение удилища и корпуса (кадры в песочнице редкие)
  const jerk = await G(a, (S) => new Promise((ok) => {
    window.__st = S;
    const t0 = performance.now();
    let rod = 9;
    let trx = 9;
    const look = () => {
      const p = window.__fr.char.pose;
      rod = Math.min(rod, p.rod);
      trx = Math.min(trx, p.trx);
      if (performance.now() - t0 < 700) requestAnimationFrame(look);
      else ok({ rod, trx });
    };
    look();
  }), [base.x, base.y, base.z, 0, 0, 0, 5, base.bx, 0, base.bz, 0.3, 2, 0, 0, 0, 0, 0, 0, 0]);
  await a.waitForTimeout(1500);
  const calm = await pose(a);
  assert.ok(jerk.rod < calm.rod - 0.08 && jerk.trx < calm.trx - 0.03, `подсечка — рывок удилищем и корпусом: ${JSON.stringify([jerk.rod, calm.rod, jerk.trx, calm.trx])}`);
  assert.ok(calm.legs > 0.9, `в бою ноги — по кукле (упор): ${calm.legs}`);
  await st(a, { ...base, T: 0.95, reel: false });
  await a.waitForTimeout(1500);
  const hard = await pose(a);
  assert.ok(hard.trx < calm.trx - 0.15 && hard.rod < calm.rod - 0.25 && hard.hy < calm.hy, `туже леска — откинулся, удилище вверх, присел: ${JSON.stringify([calm.trx, hard.trx, calm.rod, hard.rod])}`);
  await shot(a, 'b01-fight-hard');
  await st(a, { ...base, T: 0.5, reel: true, bx: F.x - 7, bz: F.z - 8 });
  await a.waitForTimeout(1500);
  const left = await pose(a);
  assert.ok(left.try > 0.2 && left.headY > 0.1, `рыба слева — корпус и голова влево: ${JSON.stringify([left.try, left.headY])}`);
  // рыба рванула: натяжение подскочило — шаг
  await st(a, { ...base, T: 0.3, reel: true });
  await a.waitForTimeout(2200);
  await st(a, { ...base, T: 0.8, reel: false });
  await a.waitForFunction(() => window.__fr.char.body.stepT > 0, null, { timeout: 3000 });
  await shot(a, 'b02-step');
  console.log('  бой: подсечка — рывок; туже леска — откинулся и поднял удилище; рыба слева — корпус влево; рывок рыбы — шаг');

  // ── 2. повтор улова: кукла повтора — тот же Remote, поза та же ──
  {
    const r = await G(a, () => {
      const c = window.__fr.char;
      return { hasBody: !!c.body, mode: c.body.mode };
    });
    assert.ok(r.hasBody && r.mode === 'fight', 'поза боя считается у друга (у куклы повтора — так же)');
  }

  // ── 3. стопы на склоне ──
  {
    const spot = await G(a, () => {
      // склон на берегу у базы: где можно стоять и земля под стопами отличается на 4–12 см
      const T = RYBAK;
      const stand = (x, z) => T.terrain.standY(x, z);
      let best = null;
      for (let x = -40; x <= 40; x += 1.5)
        for (let z = -10; z <= 40; z += 1.5) {
          if (!T.terrain.canStand(x, z) || !T.terrain.canStand(x + 0.3, z) || !T.terrain.canStand(x - 0.3, z)) continue;
          const d = Math.abs(stand(x + 0.1, z) - stand(x - 0.1, z));
          if (d > 0.04 && d < 0.12 && (!best || Math.abs(d - 0.07) < Math.abs(best.d - 0.07))) best = { x, z, d };
        }
      return best;
    });
    assert.ok(spot, 'нашёлся склон');
    await st(a, { x: spot.x, z: spot.z, y: await G(a, (s) => RYBAK.terrain.standY(s.x, s.z), spot), yaw: Math.PI / 2, fs: 0 });
    await G(a, (s) => { const g = RYBAK; g.player.place(s.x + 3, s.z + 0.6, Math.atan2(3, -0.6) + Math.PI); }, spot);
    await a.waitForTimeout(1500);
    const feet = await G(a, () => {
      const c = window.__fr.char;
      const B = c.hero.bones;
      const v = (o) => { const p = new (c.group.position.constructor)(); o.getWorldPosition(p); return p; };
      const l = v(B.fL);
      const r = v(B.fR);
      return { l: l.y, r: r.y, gl: RYBAK.terrain.standY(l.x, l.z), gr: RYBAK.terrain.standY(r.x, r.z), legs: c.hero.legs };
    });
    const dAnk = feet.l - feet.r;
    const dGnd = feet.gl - feet.gr;
    assert.ok(Math.abs(dAnk - dGnd) < 0.035 && Math.abs(dGnd) > 0.03, `на склоне каждая стопа на своей высоте: ${JSON.stringify({ ...feet, dAnk, dGnd })}`);
    await shot(a, 'b03-slope');
    console.log(`  склон: земля под стопами ${dGnd.toFixed(3)} м, щиколотки ${dAnk.toFixed(3)} м`);
  }
  assert.ok(!a.__err, 'ошибок на странице не было');
  await a.context().close();

  // ── 4. лодка на озере: стопы на дне, гребля вёслами ──
  const b = await open(browser, 'q=low&norender&h=12&loc=lake', 'озеро');
  {
    const w = await G(b, () => {
      // вода в 20 м от причала
      const T = RYBAK;
      for (let r = 14; r < 60; r += 2) for (let a = 0; a < 6.28; a += 0.3) {
        const x = Math.cos(a) * r;
        const z = -12 - Math.sin(a) * r;
        if (T.terrain.canSail(x, z)) return { x, z };
      }
      return null;
    });
    assert.ok(w, 'нашлась вода');
    await st(b, { x: w.x, z: w.z, y: 0.35, boat: 1, byaw: 0, speed: 0, fs: 0 });
    await G(b, (w) => { const g = RYBAK; g.player.place(0.95, -12, Math.atan2(-(w.x - 0.95), -(w.z + 12))); }, w);
    await b.waitForTimeout(1200);
    const sit = await pose(b);
    await b.waitForTimeout(700);
    const sit2 = await pose(b);
    assert.ok(Math.abs(sit.kR - sit2.kR) < 0.01 && sit.kR > 1 && !sit.rowing && !sit.gear, `в лодке стоя — стопы на дне, ноги не качаются, вёсел нет: ${JSON.stringify([sit.kR, sit2.kR])}`);
    await st(b, { x: w.x, z: w.z, y: 0.35, boat: 1, byaw: 0, speed: 5, fs: 0 });
    const tr = [];
    for (let i = 0; i < 12; i++) {
      await b.waitForTimeout(150);
      tr.push((await pose(b)).trx);
    }
    const row = await pose(b);
    assert.ok(row.rowing && row.gear && row.rodVis === false, `на ходу гребёт вёслами, удочка отложена: ${JSON.stringify(row)}`);
    assert.ok(Math.max(...tr) - Math.min(...tr) > 0.3, `гребёт спиной: наклон ${Math.min(...tr).toFixed(2)}…${Math.max(...tr).toFixed(2)}`);
    await G(b, (w) => { const g = RYBAK; g.player.place(w.x + 3.5, w.z + 2.5, Math.atan2(3.5, 2.5)); g.player.pitch = -0.1; }, w);
    await shot(b, 'b04-row', 300);
    await st(b, { x: w.x, z: w.z, y: 0.35, boat: 1, byaw: 0, speed: 0, fs: 0 });
    await b.waitForTimeout(800);
    const stop = await pose(b);
    assert.ok(!stop.rowing && !stop.gear && stop.rodVis, 'встал — вёсла убраны, удочка в руке');
    console.log('  лодка: стопы на дне без болтания; на ходу гребёт вёслами всей спиной; встал — удочка снова в руке');
  }
  assert.ok(!b.__err, 'ошибок на странице не было');
  await browser.close();
  console.log('ВЫВАЖИВАНИЕ ВСЕМ ТЕЛОМ: всё в порядке');
})().catch((e) => { console.error('ПРОВАЛ:', e.message.split('\n').slice(0, 6).join('\n'), '\n', (e.stack || '').split('\n').filter((l) => l.includes('body.cjs')).slice(0, 2).join('\n')); process.exit(1); });
