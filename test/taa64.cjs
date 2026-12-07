// Этап 64 «Доводка»: сглаживание во времени дешевле — те же кадры, меньше проходов по буферу кадра.
//  1. «Высокая» с облаками: облака на небо одним проходом со сценой (лучи — до неё), готовый кадр в буфер сцены —
//     квадратом в одном проходе с «поздними» (руки с удочкой, леска). Кадр в буфере сцены — точка в точку как прежним
//     путём (?cput=0, ?tcopy=0), «не чисел» нет. Проходов по буферу сцены после самой сцены: было 3 (облака, копия,
//     «поздние»), стало 1 (копия вместе с «поздними»); blitFramebuffer в буфер сцены больше не зовётся.
//  2. «Кино» (размытие в движении): то же — кадр как прежним путём.
//  3. Для сведения: цена кадра в песочнице (программная видеокарта — проходов по памяти она не чувствует, поэтому
//     только «не стало ли заметно дороже»).
// Запуск: PORT=3111 node test/taa64.cjs   (ONLY=1,2 — только эти части)
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/npm-tools/node_modules/playwright');
const assert = require('node:assert/strict');
const BASE = `http://127.0.0.1:${process.env.PORT || 3111}`;
const ONLY = (process.env.ONLY || '').split(',').filter(Boolean).map(Number);
const run = (n) => !ONLY.length || ONLY.includes(n);

async function boot(browser, query) {
  const ctx = await browser.newContext({ viewport: { width: 800, height: 450 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => { page.errors.push(e.message); console.log('PAGEERROR', e.message.slice(0, 300)); });
  await page.goto(`${BASE}/?${query}`);
  await page.waitForFunction(() => window.RYBAK && window.__frames > 3 && RYBAK.state === 'title', null, { timeout: 300000 });
  await page.fill('#nm', 'Доводка');
  await page.evaluate(() => { RYBAK.profile.seenIntro = true; RYBAK.profile.xp = 2000000; RYBAK.profile.flown = { bay: 1, blue: 1, isles: 1, marina: 1, lake: 1, mangrove: 1, cascade: 1 }; });
  await page.click('[data-a="solo"]');
  await page.waitForFunction(() => RYBAK.state === 'lobby', null, { timeout: 60000 });
  await page.evaluate(() => RYBAK.enterWorld());
  await page.waitForFunction(() => RYBAK.state === 'world', null, { timeout: 180000 });
  await page.evaluate(() => { const g = RYBAK; g.ui.closePanel(); g.input.locked = true; g.input.enabled = true; document.querySelector('#hud').style.opacity = '0'; g.timeScale = 0.0001; const T0 = g.nowSec(); g.nowSec = () => T0; });
  return page;
}
async function draw(page, n = 1) {
  for (let i = 0; i < n; i++) {
    const b = await page.evaluate(() => { window.__render = true; return window.__rendered || 0; });
    await page.waitForFunction((b) => (window.__rendered || 0) > b, b, { timeout: 400000 });
  }
}

/** Кадр прежним и новым путём: буфер сцены после «поздних» (16 бит на канал) и счёт проходов по нему. */
const compare = (page) => page.evaluate(() => {
  const g = RYBAK, gfx = g.gfx, p = gfx.post, r = gfx.renderer, gl = r.getContext();
  gfx.jitHold = true; // сдвиг на долю точки не меняется
  const sceneFb = () => r.properties.get(p.scene).__webglFramebuffer;
  const grab = (early, copy) => {
    gfx.putEarly = early;
    gfx.tCopy = copy;
    gfx.frame = 1000; // облака: тот же сдвиг шагов
    p.taaFresh = true; // прошлое сброшено: кадр зависит только от этого прохода
    // счёт: сколько раз после самой сцены буфер сцены становится тем, куда рисуют (новый проход по нему)
    const log = [];
    const bf = gl.bindFramebuffer;
    const bl = gl.blitFramebuffer;
    const rr = r.render;
    let drawFb = null;
    let ended = false;
    gl.bindFramebuffer = function (t, fb) { if (t === gl.FRAMEBUFFER || t === gl.DRAW_FRAMEBUFFER) { if (fb !== drawFb) log.push(fb === sceneFb() ? 'S' : fb === null ? '-' : 'x'); drawFb = fb; } return bf.call(this, t, fb); };
    gl.blitFramebuffer = function (...a) { log.push(drawFb === sceneFb() ? 'B>S' : 'B'); return bl.apply(this, a); };
    // конец прохода самой сцены — после первого r.render(сцена, камера игрока)
    r.render = function (s, c) { const o = rr.call(this, s, c); if (!ended && s === g.scene && c === g.camera) { ended = true; log.push('END'); } return o; };
    try {
      gfx.render(g.scene, g.camera, g.world.exposure);
    } finally {
      gl.bindFramebuffer = bf;
      gl.blitFramebuffer = bl;
      r.render = rr;
    }
    const rt = p.scene;
    const buf = new Uint16Array(rt.width * rt.height * 4);
    r.readRenderTargetPixels(rt, 0, 0, rt.width, rt.height, buf);
    return { buf, log };
  };
  const a = grab(false, false);
  const b = grab(true, true);
  const a2 = grab(false, false);
  gfx.putEarly = true;
  gfx.tCopy = true;
  gfx.jitHold = false;
  let diff = 0, noise = 0, nan = 0, sky = 0;
  for (let i = 0; i < a.buf.length; i += 4) {
    let d = 0, d2 = 0;
    for (let c = 0; c < 3; c++) { d = Math.max(d, Math.abs(a.buf[i + c] - b.buf[i + c])); d2 = Math.max(d2, Math.abs(a.buf[i + c] - a2.buf[i + c])); if (((b.buf[i + c] >> 10) & 31) === 31) nan++; }
    if (d > 0) diff++;
    if (d2 > 0) noise++;
  }
  // проходы по буферу сцены после самой сцены: сколько раз после её конца (END) буфер сцены снова становится тем, куда
  // рисуют. Облака, положенные без смены буфера, — тот же проход, что и сцена: их тут не видно — так и задумано
  const after = (log) => log.slice(log.indexOf('END')).join(' ');
  const passes = (log) => log.slice(log.indexOf('END')).filter((x) => x === 'S').length;
  return { px: a.buf.length / 4, diff, noise, nan, logOld: after(a.log), logNew: after(b.log), passesOld: passes(a.log), passesNew: passes(b.log), blitOld: a.log.slice(a.log.indexOf('END')).filter((x) => x === 'B>S').length, blitNew: b.log.slice(b.log.indexOf('END')).filter((x) => x === 'B>S').length, clouds: gfx.cloudsOn(), taa: gfx.taaOn(), cinema: gfx.cinema, wcopy: p.wcopy.width > 4 };
});

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await boot(browser, 'q=high&norender&h=11&loc=bay&w=clear');
  await page.evaluate(() => { const g = RYBAK; g.world.setWeather({ cover: 0.55, rain: 0, fog: 0, storm: 0, wind: 0.3 }, 0); g.player.place(0, -24.5, 0); g.player.yaw = 0.3; g.player.pitch = 0.12; });
  await draw(page, 8);

  if (run(1)) {
    const k = await compare(page);
    assert.ok(k.taa && k.clouds && !k.cinema, `«Высокая» со сглаживанием во времени и облаками: ${JSON.stringify(k)}`);
    assert.equal(k.nan, 0, 'в буфере сцены нет «не чисел»');
    assert.ok(k.noise === 0, `кадр прежним путём повторяется точка в точку (иначе сравнивать нечего): ${k.noise} из ${k.px}`);
    assert.equal(k.diff, 0, `кадр новым путём — точка в точку как прежним: отличаются ${k.diff} из ${k.px}`);
    assert.ok(k.passesOld === 3 && k.blitOld === 1, `прежний путь: после сцены три прохода по её буферу (облака, копия, «поздние»): ${k.logOld}`);
    assert.ok(k.passesNew === 1 && k.blitNew === 0, `новый путь: один проход (копия квадратом и «поздние»): ${k.logNew}`);
    console.log(`ок: «Высокая» — кадр точка в точку как прежним путём (${k.px} точек); проходов по буферу сцены после неё 3 → 1 (было: ${k.logOld}; стало: ${k.logNew})`);
  }

  if (run(2)) {
    await page.evaluate(() => RYBAK.gfx.setCinema(true));
    await draw(page, 6);
    await page.evaluate(() => { const g = RYBAK; g.player.yaw += 0.02; }); // камера чуть повернулась — размытию в движении есть что делать
    const k = await page.evaluate(() => { const g = RYBAK.gfx; return { mb: g.post.mb.width, w: g.post.scene.width }; });
    assert.ok(k.mb === k.w, `«Кино»: буфер размытия в размер кадра: ${JSON.stringify(k)}`);
    const c = await compare(page);
    assert.ok(c.taa && c.cinema && c.clouds, `«Кино» с облаками: ${JSON.stringify(c)}`);
    assert.equal(c.nan, 0, '«Кино»: «не чисел» нет');
    assert.equal(c.diff, 0, `«Кино»: кадр новым путём — как прежним: отличаются ${c.diff} из ${c.px}`);
    assert.ok(c.passesNew === 1 && c.blitNew === 0, `«Кино»: один проход по буферу сцены после неё: ${c.logNew}`);
    await page.evaluate(() => RYBAK.gfx.setCinema(false));
    await draw(page, 4);
    console.log(`ок: «Кино» — кадр как прежним путём, проходов по буферу сцены после неё ${c.passesOld} → ${c.passesNew}`);
  }

  if (run(3)) {
    // цена кадра в песочнице, пачками попеременно: прежний путь / новый
    const t = await page.evaluate(() => {
      const g = RYBAK, gfx = g.gfx, gl = gfx.renderer.getContext();
      const px = new Uint8Array(4);
      const one = () => { const t0 = performance.now(); gfx.render(g.scene, g.camera, g.world.exposure); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return performance.now() - t0; };
      const old = [], neu = [];
      for (let k = 0; k < 4; k++) one();
      for (let round = 0; round < 6; round++) {
        gfx.putEarly = false; gfx.tCopy = false; one(); for (let i = 0; i < 3; i++) old.push(one());
        gfx.putEarly = true; gfx.tCopy = true; one(); for (let i = 0; i < 3; i++) neu.push(one());
      }
      const med = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1];
      return { old: med(old), neu: med(neu) };
    });
    assert.ok(t.neu < t.old * 1.15, `в песочнице новый путь не дороже прежнего заметно: ${JSON.stringify(t)}`);
    console.log(`ок: цена кадра в песочнице (программная видеокарта): прежний путь ${t.old.toFixed(0)} мс, новый ${t.neu.toFixed(0)} мс`);
  }

  assert.deepEqual(page.errors, [], 'ошибок на странице нет');
  await browser.close();
  console.log('taa64: всё прошло');
})().catch((e) => { console.error(e); process.exit(1); });
