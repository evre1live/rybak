// Живые герои (этап 36).
//  1. Записанные движения (жесты, танцы) ложатся на каждого из девяти героев и на скупщика: кости целы, ноги у земли,
//     голова выше таза — движение записано для одного героя, остальным его переносит игра (client/mocap.js, hero.js).
//  2. Скупщик провожает игрока взглядом и машет подошедшему; постояв без дела, герой «оживает» (оглядывается).
//  3. От первого лица: кончик удилища пружинит (проскакивает нужный изгиб), руки дышат.
// Запуск: PORT=3111 node test/heroes.cjs
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/npm-tools/node_modules/playwright');
const assert = require('node:assert/strict');
const BASE = `http://127.0.0.1:${process.env.PORT || 3111}`;
const HEROES = ['hero-yellow', 'hero-finn', 'hero-nori', 'hero-pip', 'hero-archie', 'hero-black', 'hero-gosha', 'hero-kai', 'hero-bjorn', 'npc-vendor'];
const MOVES = [['wave', 0, 1.6], ['thumb', 0, 1.5], ['cheer', 0, 1.8], ['dance', 0, 3], ['dance', 1, 3.5], ['dance', 2, 4], ['win', 0, 0.8], ['sad', 0, 1.6]];

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 } });
  const errors = [];
  page.on('pageerror', (e) => { errors.push(e.message); console.log('PAGEERROR', e.message.slice(0, 300)); });
  await page.goto(`${BASE}/?q=low&norender&h=12&loc=bay`);
  await page.waitForFunction(() => window.RYBAK && window.__frames > 3 && RYBAK.state === 'title', null, { timeout: 300000 });
  await page.fill('#nm', 'Герои');
  await page.evaluate(() => { RYBAK.profile.seenIntro = true; });
  await page.click('[data-a="solo"]');
  await page.waitForFunction(() => RYBAK.state === 'lobby', null, { timeout: 60000 });
  await page.evaluate(() => RYBAK.enterWorld());
  await page.waitForFunction(() => RYBAK.state === 'world', null, { timeout: 180000 });
  await page.evaluate(() => {
    const g = RYBAK; g.ui.closePanel(); g.input.locked = true; g.input.enabled = true; g.fixedHour = 12; g.forceWx = 'clear';
    window.__go = (sec) => { const raf = window.requestAnimationFrame; window.requestAnimationFrame = () => 0; let now = performance.now(); g.last = now; for (let t = 0; t < sec; t += 1 / 60) { now += 1000 / 60; g.frame(now); } window.requestAnimationFrame = raf; g.last = performance.now(); };
    // скупщик — на открытом месте настила: вокруг ничего, пол ровный
    g.player.place(-2, 13, Math.PI / 2);
    g.vendor.group.position.set(-5.1, g.player.y, 13);
    g.vendor.group.rotation.y = Math.PI / 2;
  });

  // ── 1. движения на всех героях ──
  let checked = 0;
  for (const id of HEROES) {
    await page.evaluate((id) => { const v = RYBAK.vendor; v.setLook({ ...v.look, hero: id }); }, id);
    await page.waitForFunction((id) => RYBAK.vendor.hero && RYBAK.vendor.hero.tpl.info.id === id, id, { timeout: 120000 });
    for (const [k, n, age] of MOVES) {
      await page.evaluate(([k, n, age]) => { RYBAK.vendorDemo = { k, n, age }; }, [k, n, age]);
      // клипы подгружаются при первой надобности
      await page.waitForFunction(() => { window.__go(0.1); return !!RYBAK.vendor.hero.mq.hips; }, null, { timeout: 60000 });
      const m = await page.evaluate(() => {
        const g = RYBAK, v = g.vendor, h = v.hero;
        window.__go(0.6);
        v.group.updateMatrixWorld(true);
        const P = new g.camera.position.constructor();
        const y = (k) => h.bones[k].getWorldPosition(P).y - v.group.position.y;
        let bad = 0;
        for (const k in h.bones) { const q = h.bones[k].quaternion; const l = Math.hypot(q.x, q.y, q.z, q.w); if (!(l > 0.98 && l < 1.02)) bad++; }
        return { bad, fL: y('fL'), fR: y('fR'), hips: y('hips'), head: y('head'), legs: h.legs, up: h.up, rod: v.rod ? v.rod.group.visible : null, tall: h.tpl.at.head.y };
      });
      const tag = `${id}, ${k}${n ? ' ' + n : ''}`;
      assert.equal(m.bad, 0, `${tag}: повороты костей целы`);
      assert.ok(m.legs > 0.95 && m.up > 0.95, `${tag}: тело ведёт клип: ${JSON.stringify(m)}`);
      assert.ok(Math.min(m.fL, m.fR) > -0.14 && Math.min(m.fL, m.fR) < 0.45, `${tag}: опорная стопа у земли: ${m.fL.toFixed(2)}, ${m.fR.toFixed(2)}`);
      assert.ok(Math.max(m.fL, m.fR) < 1.0, `${tag}: вторая стопа не выше метра: ${m.fL.toFixed(2)}, ${m.fR.toFixed(2)}`);
      assert.ok(m.hips > 0.3 && m.hips < 1.35 && m.head > m.hips + 0.25 && m.head < m.tall + 0.45, `${tag}: таз и голова на месте: ${JSON.stringify(m)}`);
      checked++;
    }
  }
  console.log(`ок: ${checked} поз — ${MOVES.length} движений на ${HEROES.length} героях: кости целы, ноги у земли`);

  // ── 2. скупщик замечает игрока; жизнь на месте ──
  const vd = await page.evaluate(() => {
    const g = RYBAK, v = g.vendor;
    g.vendorDemo = null;
    v.setLook({ ...v.look, hero: 'npc-vendor' });
    v.group.position.set(-8.35, g.player.y, 12.9);
    v.group.rotation.y = Math.PI / 2;
    g.vendorHiAt = -99; g.vendorNear = false; g.vendorHiT = 0;
    g.player.place(-2, 2, 0); // далеко и сбоку
    window.__go(1.5);
    const far = { hi: g.vendorHiT, head: g.vendorHead };
    g.player.place(-5.2, 9.2, 0); // подошли сбоку
    window.__go(1.2);
    const near = { hi: g.vendorHiT, head: g.vendorHead };
    window.__go(6);
    const after = { hi: g.vendorHiT };
    // отошли и сразу вернулись — второй раз подряд не машет
    g.player.place(-2, -10, 0); window.__go(1); g.player.place(-5.2, 9.2, 0); window.__go(1);
    return { far, near, after, again: g.vendorHiT };
  });
  assert.ok(!(vd.far.hi > 0) && Math.abs(vd.far.head) < 1.25, `издали скупщик не машет: ${JSON.stringify(vd.far)}`);
  assert.ok(vd.near.hi > 0 && Math.abs(vd.near.head) > 0.25, `подошедшему машет и поворачивает к нему голову: ${JSON.stringify(vd.near)}`);
  assert.ok(!(vd.after.hi > 0) && !(vd.again > 0), `помахал — и хватит: ${JSON.stringify(vd)}`);
  const idle = await page.evaluate(() => {
    const g = RYBAK, v = g.vendor;
    g.player.place(-2, -15, 0);
    let seen = null;
    for (let i = 0; i < 40 && !seen; i++) { window.__go(1); if (v.idleClip) seen = v.idleClip; }
    return seen;
  });
  assert.ok(idle, 'постояв без дела, герой оживает (оглядывается, разминается)');
  console.log(`ок: скупщик машет подошедшему (голова повёрнута на ${vd.near.head.toFixed(2)} рад), без дела — «${idle}»`);

  // ── 3. от первого лица: пружина кончика удилища и дыхание ──
  const fp = await page.evaluate(() => {
    const g = RYBAK, vm = g.vm, f = g.fishing;
    g.player.place(0, -24.5, 0.32);
    window.__go(1);
    const a = [];
    for (let i = 0; i < 90; i++) { window.__go(1 / 30); a.push(vm.pivot.position.y); }
    const breath = Math.max(...a) - Math.min(...a);
    // рыба на леске: изгиб удилища идёт к 0,55+ и проскакивает его
    f.startFight('shuka', 0.5, 9); f.land();
    const b = [];
    for (let i = 0; i < 150; i++) { window.__go(1 / 60); b.push(vm.p.bend); }
    const peak = Math.max(...b);
    const end = b[b.length - 1];
    f.finish(true);
    return { breath, peak, end, ok: b.every((x) => Number.isFinite(x)) };
  });
  assert.ok(fp.ok && fp.breath > 0.002 && fp.breath < 0.03, `руки дышат: ход ${fp.breath.toFixed(4)} м`);
  assert.ok(fp.peak > fp.end * 1.03 && fp.end > 0.5, `кончик удилища проскакивает нужный изгиб и возвращается: пик ${fp.peak.toFixed(3)}, итог ${fp.end.toFixed(3)}`);
  console.log(`ок: от первого лица — дыхание ${(fp.breath * 1000).toFixed(1)} мм, изгиб удилища ${fp.end.toFixed(2)} с пиком ${fp.peak.toFixed(2)}`);
  assert.equal(errors.length, 0, 'ошибок на странице нет');
  await browser.close();
})().catch((e) => { console.error(e.message); process.exit(1); });
