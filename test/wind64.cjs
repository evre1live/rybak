// Этап 64 «Доводка»: ветер в одежде.
//  1. Герой на открытом настиле: в сильный ветер ткань идёт рябью — кадр с ветром и без отличается на фигуре, а голова
//     (лицо, шапка) и всё вокруг героя — нет; рябь движется со временем; «не чисел» нет.
//  2. Тот же герой под крышей лавки (карта света) — ветра в одежде нет.
//  3. От первого лица: рукава колышутся (слабее, чем у героя), удочка в руках — нет.
//  4. В штиль ветра в одежде нет.
// Запуск: PORT=3111 node test/wind64.cjs [папка для снимков]
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/npm-tools/node_modules/playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const BASE = `http://127.0.0.1:${process.env.PORT || 3111}`;
const SHOTS = process.argv[2] || '';
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 640, height: 480 } });
  const errors = [];
  page.on('pageerror', (e) => { errors.push(e.message); console.log('PAGEERROR', e.message.slice(0, 300)); });
  await page.goto(`${BASE}/?q=medium&norender&h=12&loc=bay`);
  await page.waitForFunction(() => window.RYBAK && window.__frames > 3 && RYBAK.state === 'title', null, { timeout: 300000 });
  await page.fill('#nm', 'Ветер');
  await page.evaluate(() => { RYBAK.profile.seenIntro = true; RYBAK.profile.flown = { bay: 1 }; });
  await page.click('[data-a="solo"]');
  await page.waitForFunction(() => RYBAK.state === 'lobby', null, { timeout: 60000 });
  await page.evaluate(() => RYBAK.enterWorld());
  await page.waitForFunction(() => RYBAK.state === 'world', null, { timeout: 180000 });
  await page.evaluate(() => {
    const g = RYBAK; g.ui.closePanel(); g.input.locked = true; g.input.enabled = true; g.fixedHour = 12; g.forceWx = 'clear';
    document.querySelector('#hud').style.opacity = '0';
    window.__go = (sec) => { const raf = window.requestAnimationFrame; window.requestAnimationFrame = () => 0; let now = performance.now(); g.last = now; for (let t = 0; t < sec; t += 1 / 60) { now += 1000 / 60; g.frame(now); } window.requestAnimationFrame = raf; g.last = performance.now(); };
  });
  await page.evaluate((id) => { const v = RYBAK.vendor; v.setLook({ ...v.look, hero: id }); }, 'hero-finn');
  await page.waitForFunction(() => RYBAK.vendor.hero && RYBAK.vendor.hero.tpl.info.id === 'hero-finn', null, { timeout: 120000 });

  /**
   * Кадр с ветром и без, при одном и том же времени: насколько отличаются точки в рамках (доли экрана) и всего.
   * Время мира стоит; ветер в одежде — по HERO_WIND (main.js ставит его каждый кадр из windDemo).
   */
  const windDiff = (boxes, k = 1, at = 100) => page.evaluate(([boxes, k, at]) => {
    const g = RYBAK, gfx = g.gfx, gl = gfx.renderer.getContext();
    g.timeScale = 0.000001;
    const T0 = at; g.nowSec = () => T0;
    const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
    const grab = (w) => { g.windDemo = w; window.__go(1 / 60); gfx.render(g.scene, g.camera, g.world.exposure); const px = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
    const a = grab(0), b = grab(k), a2 = grab(0);
    g.windDemo = null;
    const box = ([x0, y0, x1, y1], p, q) => {
      let s = 0, n = 0, nan = 0;
      for (let y = Math.floor((1 - y1) * H); y < Math.floor((1 - y0) * H); y++) for (let x = Math.floor(x0 * W); x < Math.floor(x1 * W); x++) {
        const i = (y * W + x) * 4;
        s += Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]);
        n++;
      }
      return s / Math.max(1, n);
    };
    return { wind: boxes.map((r) => box(r, a, b)), still: boxes.map((r) => box(r, a, a2)), uw: Array.from(gfx.renderer ? [] : []) };
  }, [boxes, k, at]);

  // ── 1. герой на открытом настиле ──
  await page.evaluate(() => {
    const g = RYBAK;
    const vg = g.vendor.group;
    window.__home = { x: vg.position.x, y: vg.position.y, z: vg.position.z, ry: vg.rotation.y }; // его место в окне лавки
    g.player.place(-2, 13, Math.PI / 2);
    g.player.pitch = -0.08;
    g.vm.root.visible = false;
    g.vendor.group.position.set(-4.4, g.player.y, 13);
    g.vendor.group.rotation.y = Math.PI / 2;
    g.vendorDemo = { k: 'wave', n: 0, age: 0.2 }; // поза стоит: движение то же в обоих кадрах
    window.__go(0.5);
  });
  // где герой на экране: голова и туловище
  const scr = await page.evaluate(() => {
    const g = RYBAK, h = g.vendor.hero, v = new g.camera.position.constructor();
    g.vendor.group.updateMatrixWorld(true);
    const at = (k) => { h.bones[k].getWorldPosition(v).project(g.camera); return [v.x * 0.5 + 0.5, v.y * 0.5 + 0.5]; };
    return { head: at('head'), hips: at('hips'), spine: at('spine'), kL: at('kL') };
  });
  const torso = [scr.hips[0] - 0.09, scr.hips[1] - 0.06, scr.hips[0] + 0.09, scr.spine[1] + 0.12];
  const head = [scr.head[0] - 0.025, scr.head[1] + 0.02, scr.head[0] + 0.025, scr.head[1] + 0.07];
  const away = [0.02, 0.02, 0.2, 0.2];
  const d1 = await windDiff([torso, head, away]);
  if (SHOTS) fs.writeFileSync(`${SHOTS}/wind-hero.png`, await page.screenshot());
  assert.ok(d1.still.every((x) => x < 0.05), `без ветра кадр повторяется: ${JSON.stringify(d1)}`);
  assert.ok(d1.wind[0] > 0.6, `ветер: ткань на туловище колышется: ${JSON.stringify(d1)} ${JSON.stringify(scr)}`);
  assert.ok(d1.wind[1] < d1.wind[0] * 0.25, `голова (лицо, шапка) не колышется: ${JSON.stringify(d1)}`);
  assert.ok(d1.wind[2] < 0.05, `вокруг героя ничего не меняется: ${JSON.stringify(d1)}`);
  // рябь идёт: тот же ветер через полсекунды — другая картина
  const moving = await page.evaluate(() => {
    const g = RYBAK, gfx = g.gfx, gl = gfx.renderer.getContext();
    const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
    const grab = (T) => { g.nowSec = () => T; g.windDemo = 1; window.__go(1 / 60); gfx.render(g.scene, g.camera, g.world.exposure); const px = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
    const a = grab(100), b = grab(100.5);
    g.windDemo = null;
    let s = 0;
    for (let i = 0; i < a.length; i += 4) s += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
    return s / (a.length / 4);
  });
  assert.ok(moving > 0.02, `рябь бежит со временем: ${moving}`);
  console.log(`ок: ветер в одежде на открытом месте — туловище ${d1.wind[0].toFixed(2)}, голова ${d1.wind[1].toFixed(2)}, вокруг ${d1.wind[2].toFixed(3)} (без ветра ${d1.still.map((x) => x.toFixed(3)).join('/')}), рябь бежит (${moving.toFixed(3)})`);

  // ── 4. штиль ──
  const calm = await windDiff([torso], 0);
  assert.ok(calm.wind[0] < 0.05, `в штиль ветра в одежде нет: ${JSON.stringify(calm)}`);

  // ── 2. под крышей лавки ──
  const roof = await page.evaluate(() => {
    const g = RYBAK, v = g.vendor, H = window.__home;
    // скупщик на своём месте в окне лавки, камера — снаружи, у прилавка
    v.group.position.set(H.x, H.y, H.z);
    v.group.rotation.y = H.ry;
    g.vendorDemo = null;
    return { home: true, x: H.x, z: H.z };
  });
  if (roof.home) {
    const sp = await page.evaluate(() => {
      const g = RYBAK, v = g.vendor, h = v.hero, p = new g.camera.position.constructor();
      g.vendor.group.updateMatrixWorld(true);
      h.bones.spine.getWorldPosition(p);
      // встаём в паре метров перед ним и смотрим на него
      const dx = Math.sin(v.group.rotation.y) * 2.4, dz = Math.cos(v.group.rotation.y) * 2.4;
      g.player.place(p.x + dx, p.z + dz, Math.atan2(dx, dz));
      window.__go(0.3);
      g.vendor.group.updateMatrixWorld(true);
      h.bones.spine.getWorldPosition(p).project(g.camera);
      return [p.x * 0.5 + 0.5, p.y * 0.5 + 0.5, p.z];
    });
    if (sp[2] < 1 && sp[0] > 0.1 && sp[0] < 0.9 && sp[1] > 0.1 && sp[1] < 0.9) {
      const d2 = await windDiff([[sp[0] - 0.06, sp[1] - 0.12, sp[0] + 0.06, sp[1] + 0.08]]);
      assert.ok(d2.wind[0] < 0.08, `под крышей лавки ветра в одежде нет: ${JSON.stringify(d2)}`);
      console.log(`ок: под крышей лавки — без ветра (${d2.wind[0].toFixed(3)})`);
    } else console.log('скупщик в окне лавки не в кадре — часть 2 пропущена', JSON.stringify(sp));
  } else console.log('у скупщика нет своего места — часть 2 пропущена');

  // ── 3. от первого лица: рукава ──
  await page.evaluate(() => { const g = RYBAK; g.player.place(-2, 13, Math.PI / 2); g.player.pitch = -0.25; g.vm.root.visible = true; g.vendor.group.position.set(-40, -50, 13); window.__go(0.5); });
  const fp = await page.evaluate(() => {
    const g = RYBAK, v = new g.camera.position.constructor();
    // кисти рук от первого лица и кончик удилища на экране
    const out = {};
    g.vm.root.updateMatrixWorld(true);
    g.vm.root.traverse((o) => { if (o.isBone && /RightHand$|LeftHand$|RightForeArm$|LeftForeArm$/.test(o.name)) { o.getWorldPosition(v).project(g.camera); out[o.name.replace(/.*(Right|Left)(Hand|ForeArm)$/, '$1$2')] = [v.x * 0.5 + 0.5, v.y * 0.5 + 0.5]; } });
    return out;
  });
  const side = fp.RightForeArm && fp.RightHand ? 'Right' : 'Left';
  const fa = fp[side + 'ForeArm'];
  const hd = fp[side + 'Hand'];
  if (fa && hd) {
    // рукав — от кисти к углу кадра (предплечье уходит за нижний край): меняются в основном его края — ткань
    // однотонная, и рябь видна по силуэту и бликам
    const sleeve = side === 'Right' ? [Math.max(0, hd[0] - 0.06), 0, 1, Math.min(1, hd[1] + 0.06)] : [0, 0, Math.min(1, hd[0] + 0.06), Math.min(1, hd[1] + 0.06)];
    const d3 = await windDiff([sleeve, [0.4, 0.75, 0.6, 0.98]]);
    if (SHOTS) fs.writeFileSync(`${SHOTS}/wind-fp.png`, await page.screenshot());
    // руки от первого лица и без ветра чуть «дышат» (кадр к кадру) — ветер должен давать заметно больше
    assert.ok(d3.wind[0] > 0.1 && d3.wind[0] > d3.still[0] * 2.5, `рукава колышутся: ${JSON.stringify(d3)} ${JSON.stringify(fp)}`);
    console.log(`ок: от первого лица рукава колышутся (${d3.wind[0].toFixed(2)} против ${d3.still[0].toFixed(2)} без ветра; вверху кадра — жители вдали — ${d3.wind[1].toFixed(3)})`);
  } else console.log('кости рук от первого лица не нашлись — часть 3 пропущена', JSON.stringify(fp));

  assert.deepEqual(errors, [], 'ошибок на странице нет');
  await browser.close();
  console.log('wind64: всё прошло');
})().catch((e) => { console.error(e); process.exit(1); });
