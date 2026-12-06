// Вода (этап 34).
//  1. Живая рябь: поле волн вокруг игрока (client/ripples.js). От всплеска по воде идёт круг и гаснет; под дождём
//     рябит всё поле; при переходе на другое место поле едет за игроком; «не чисел» в поле нет никогда.
//  2. На «высоком» вода читает кадр под собой (gfx.waterScene): копия кадра снимается перед водой без ошибок,
//     на «среднем» и с ?wscene=0 этого нет.
//  3. Битая точка в кадре (если шейдер какого-нибудь материала выдал «не число») не выходит на экран ни чёрной
//     точкой, ни белым ореолом свечения: итоговый проход берёт цвет соседей, свечение её пропускает.
// Запуск: PORT=3111 node test/water.cjs
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/npm-tools/node_modules/playwright');
const assert = require('node:assert/strict');
const BASE = `http://127.0.0.1:${process.env.PORT || 3111}`;

async function open(browser, query) {
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 } });
  page.errors = [];
  page.on('pageerror', (e) => { page.errors.push(e.message); console.log('PAGEERROR', e.message.slice(0, 300)); });
  await page.goto(`${BASE}/?${query}`);
  await page.waitForFunction(() => window.RYBAK && window.__frames > 3 && RYBAK.state === 'title', null, { timeout: 300000 });
  await page.fill('#nm', 'Вода');
  await page.evaluate(() => { RYBAK.profile.seenIntro = true; });
  await page.click('[data-a="solo"]');
  await page.waitForFunction(() => RYBAK.state === 'lobby', null, { timeout: 60000 });
  await page.evaluate(() => RYBAK.enterWorld());
  await page.waitForFunction(() => RYBAK.state === 'world', null, { timeout: 180000 });
  await page.evaluate(() => { const g = RYBAK; g.ui.closePanel(); g.input.locked = true; g.input.enabled = true; g.fixedHour = 12; g.forceWx = 'clear'; g.player.place(0, -24.5, 0.32); g.player.pitch = -0.3; });
  await frames(page, 6);
  return page;
}
/** Ждём, пока игра отсчитает n своих кадров (в окне без видеокарты они идут медленно — по часам ждать нельзя). */
async function frames(page, n) {
  const b = await page.evaluate(() => window.__frames);
  await page.waitForFunction(([b, n]) => window.__frames >= b + n, [b, n], { timeout: 240000 });
}
/** Поле ряби: наибольшая высота, сколько точек волнуется, есть ли «не числа». */
const field = (page) => page.evaluate(() => {
  const g = RYBAK, R = g.ripples, n = R.n, buf = new Uint16Array(n * n * 4);
  g.gfx.renderer.readRenderTargetPixels(R.a, 0, 0, n, n, buf);
  const hf = (v) => { const s = v & 0x8000 ? -1 : 1, e = (v >> 10) & 31, f = v & 1023; return e === 0 ? s * f * 2 ** -24 : e === 31 ? NaN : s * (1 + f / 1024) * 2 ** (e - 15); };
  let max = 0, active = 0, bad = 0;
  for (let i = 0; i < n * n; i++) { const h = Math.abs(hf(buf[i * 4])); if (!(h >= 0)) bad++; else { if (h > max) max = h; if (h > 0.0008) active++; } }
  const U = g.world.water.uniforms;
  return { ok: R.ok, n, max, active, bad, k: U.uRipK.value, x0: U.uRipO.value.x, z0: U.uRipO.value.y };
});

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

  // ── 1. рябь ──
  const page = await open(browser, 'q=high&norender&ts=1&h=12&loc=bay');
  const f0 = await field(page);
  assert.ok(f0.ok && f0.k > 0, `поле ряби работает и подключено к воде: ${JSON.stringify(f0)}`);
  assert.equal(f0.bad, 0, 'в поле ряби нет «не чисел»');
  assert.ok(f0.max < 0.02, `тихая вода до всплеска: ${f0.max}`);
  await page.evaluate(() => { const g = RYBAK; g.fx.splash(g.player.x - Math.sin(g.player.yaw) * 6, g.player.z - Math.cos(g.player.yaw) * 6, 1); });
  await frames(page, 4);
  const f1 = await field(page);
  assert.ok(f1.max > 0.02 && f1.active > 20, `от всплеска пошёл круг: ${JSON.stringify(f1)}`);
  assert.equal(f1.bad, 0, 'после всплеска в поле нет «не чисел»');
  await frames(page, 40);
  const f2 = await field(page);
  assert.ok(f2.active > f1.active, `круг расходится: волнуется ${f1.active} → ${f2.active} точек`);
  assert.ok(f2.max < f1.max, `и слабеет: ${f1.max.toFixed(4)} → ${f2.max.toFixed(4)}`);
  // дождь: капли по всему полю
  await page.evaluate(() => { RYBAK.forceWx = 'rain'; });
  await page.waitForFunction(() => RYBAK.world.water.uniforms.uRain.value > 0.5, null, { timeout: 120000 });
  await frames(page, 30);
  const f3 = await field(page);
  assert.ok(f3.active > f3.n * f3.n * 0.05, `под дождём рябь по всему полю: ${f3.active} из ${f3.n * f3.n}`);
  assert.equal(f3.bad, 0, 'под дождём в поле нет «не чисел»');
  assert.ok(f3.max <= 0.5, `высота ряби в пределах: ${f3.max}`);
  // поле едет за игроком
  await page.evaluate(() => { RYBAK.forceWx = 'clear'; RYBAK.player.place(-30, 9, 0); });
  await frames(page, 8);
  const f4 = await field(page);
  assert.ok(Math.abs(f4.x0 - f3.x0) > 20, `поле переехало за игроком: ${f3.x0.toFixed(1)} → ${f4.x0.toFixed(1)}`);
  assert.equal(f4.bad, 0, 'после переезда в поле нет «не чисел»');
  // сотня всплесков разом (косяк, лодка, дождь — всё вместе): поле не «взрывается»
  await page.evaluate(() => { const g = RYBAK; for (let i = 0; i < 100; i++) g.fx.splash(g.player.x + (Math.random() - 0.5) * 40, g.player.z + (Math.random() - 0.5) * 40, 1.5); });
  await frames(page, 30);
  const f5 = await field(page);
  assert.equal(f5.bad, 0, 'после сотни всплесков в поле нет «не чисел»');
  assert.ok(f5.max <= 0.5, `и высота в пределах: ${f5.max}`);
  console.log(`ок: рябь — круг от всплеска ${f1.max.toFixed(3)} → ${f2.max.toFixed(3)} м, под дождём волнуется ${Math.round((f3.active / f3.n / f3.n) * 100)}% поля`);

  // ── 2. вода читает кадр («высокое») ──
  const drawScan = () => page.evaluate(() => {
    const g = RYBAK, r = g.gfx.renderer;
    g.gfx.render(g.scene, g.camera, 1);
    const rt = g.gfx.post.scene, w = rt.width, h = rt.height, buf = new Uint16Array(w * h * 4);
    r.readRenderTargetPixels(rt, 0, 0, w, h, buf);
    let bad = 0;
    for (let i = 0; i < w * h; i++) for (let c = 0; c < 3; c++) if (((buf[i * 4 + c] >> 10) & 31) === 31) { bad++; break; }
    const U = g.world.water.uniforms;
    return { bad, ok: g.gfx.wsceneOk, n: g.gfx.wsceneN || 0, k: U.uSceneK.value, err: r.getContext().getError() };
  });
  await page.evaluate(() => { RYBAK.player.place(0, -24.5, 0.32); RYBAK.player.pitch = -0.3; });
  await frames(page, 4);
  const s1 = await drawScan();
  const s2 = await drawScan();
  assert.equal(s1.ok, true, `копия кадра перед водой снялась без ошибки: ${JSON.stringify(s1)}`);
  assert.ok(s2.n > s1.n && s2.k === 1, `вода читает кадр в каждом кадре: ${JSON.stringify(s2)}`);
  assert.equal(s2.err, 0, 'ошибок отрисовки нет');
  assert.equal(s1.bad + s2.bad, 0, 'битых точек в кадре нет');
  // взгляд на горизонт и вниз: у дальнего края воды глубина точки выходит за дальнюю плоскость — раньше там получалось «не число»
  let far = 0;
  for (const [yaw, pitch] of [[0.3, 0], [1.9, -0.05], [3.4, 0.05], [5.0, -0.02], [0.3, -0.9], [2.6, -0.5]]) {
    await page.evaluate(([y, p]) => { RYBAK.player.yaw = y; RYBAK.player.pitch = p; }, [yaw, pitch]);
    await frames(page, 2);
    far += (await drawScan()).bad;
  }
  assert.equal(far, 0, 'битых точек нет и у горизонта');

  // ── 3. битая точка не выходит на экран ── без сглаживания во времени (как до этапа 58) и с ним (теперь «Высокая»)
  const nanCheck = (taa) => page.evaluate(async (taa) => {
    const g = RYBAK, r = g.gfx.renderer;
    g.player.yaw = 0.32; g.player.pitch = -0.3;
    g.gfx.lensK = 0; // капли на «стекле» от недавних всплесков сохнут от кадра к кадру — сравнению они мешают
    g.gfx.setTaa(taa);
    await new Promise((res) => setTimeout(res, 300));
    const cv = r.domElement, W = cv.width, H = cv.height;
    const snap = () => { g.gfx.render(g.scene, g.camera, 1); const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.drawImage(cv, 0, 0); return x.getImageData(0, 0, W, H).data; };
    // со сглаживанием во времени сдвиг на долю точки замирает, и прошлое успевает сойтись: иначе соседние кадры
    // отличались бы по всем кромкам. Без него отражение в воде снимается через кадр: два кадра вхолостую
    g.gfx.jitHold = taa;
    for (let i = 0; i < (taa ? 14 : 2); i++) snap();
    const a = snap();
    // крошечный квадрат прямо перед камерой, материал которого выдаёт «не число» (0 / 0)
    const M = g.gfx.nanProbe(g.camera);
    g.scene.add(M);
    const scanRT = (rt) => { const w = rt.width, h = rt.height, buf = new Uint16Array(w * h * 4); r.readRenderTargetPixels(rt, 0, 0, w, h, buf); let n = 0; for (let i = 0; i < w * h; i++) for (let c = 0; c < 3; c++) if (((buf[i * 4 + c] >> 10) & 31) === 31) { n++; break; } return n; };
    // со сглаживанием буфер сцены после него — уже готовый цвет: битые точки считаем до него
    let inBuf = 0;
    const kr = g.gfx.kinoResolve;
    if (taa) g.gfx.kinoResolve = function (...args) { inBuf = scanRT(g.gfx.post.scene); return kr.apply(this, args); };
    const b = snap();
    if (taa) delete g.gfx.kinoResolve;
    else inBuf = scanRT(g.gfx.post.scene);
    g.scene.remove(M);
    g.gfx.jitHold = false;
    let worst = 0, changed = 0, black = 0;
    for (let i = 0; i < W * H; i++) {
      const d = Math.max(Math.abs(a[i * 4] - b[i * 4]), Math.abs(a[i * 4 + 1] - b[i * 4 + 1]), Math.abs(a[i * 4 + 2] - b[i * 4 + 2]));
      if (d > worst) worst = d;
      if (d > 24) changed++;
      if (b[i * 4] + b[i * 4 + 1] + b[i * 4 + 2] < 6 && a[i * 4] + a[i * 4 + 1] + a[i * 4 + 2] > 60) black++;
    }
    return { taa: g.gfx.taaOn(), inBuf, worst, changed, black, W, H };
  }, taa);
  const msg = [];
  for (const taa of [false, true]) {
    const nan = await nanCheck(taa);
    assert.equal(nan.taa, taa, `сглаживание во времени ${taa ? 'включено' : 'выключено'}: ${JSON.stringify(nan)}`);
    assert.ok(nan.inBuf > 0, `проба и правда пишет в кадр «не число»: ${JSON.stringify(nan)}`);
    assert.equal(nan.black, 0, `чёрных точек на экране нет: ${JSON.stringify(nan)}`);
    assert.ok(nan.changed <= nan.inBuf * 2 + 8, `ореола нет — кадр отличается только в самих битых точках: ${JSON.stringify(nan)}`);
    msg.push(`${taa ? 'со сглаживанием во времени' : 'без него'} — битых ${nan.inBuf}, заметно изменилось ${nan.changed} точек`);
  }
  console.log(`ок: вода читает кадр (копий ${s2.n}), битая точка на экран не вышла: ${msg.join('; ')}`);
  assert.equal(page.errors.length, 0, 'ошибок на странице нет');
  await page.close();

  // ── «среднее» и ?wscene=0: вода кадр не читает ──
  for (const [q, label] of [['q=medium&norender&ts=1&h=12&loc=bay', 'среднее'], ['q=high&norender&ts=1&h=12&loc=bay&wscene=0', 'высокое с ?wscene=0']]) {
    const p = await open(browser, q);
    const st = await p.evaluate(() => { const g = RYBAK; g.gfx.render(g.scene, g.camera, 1); g.gfx.render(g.scene, g.camera, 1); return { k: g.world.water.uniforms.uSceneK.value, n: g.gfx.wsceneN || 0, rip: g.ripples.ok, ripK: g.world.water.uniforms.uRipK.value, q: g.gfx.quality }; });
    assert.equal(st.k, 0, `${label}: вода кадр не читает: ${JSON.stringify(st)}`);
    assert.equal(st.n, 0, `${label}: копий кадра не было`);
    assert.ok(!st.rip || st.ripK > 0, `${label}: рябь, если она есть, подключена`);
    assert.equal(p.errors.length, 0, `${label}: ошибок на странице нет`);
    await p.close();
    console.log(`ок: ${label} — вода кадр не читает, рябь ${st.rip ? 'есть' : 'выключена'}`);
  }
  await browser.close();
})().catch((e) => { console.error(e.message); process.exit(1); });
