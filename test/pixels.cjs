// Битые точки. На «высоком» кадр рисуется в буфер с запасом яркости; если шейдер выдаёт «не число» (NaN) или
// бесконечность, такая точка выходит на экран чёрной, а свечение размазывает её по соседям белым ореолом.
// Так было с рыбой у поверхности (этап 33): степень от числа, которое под сглаживанием уходило чуть ниже нуля.
// Здесь на каждой локации смотрим буфер кадра по четырём сторонам света, днём и ночью, в ясную погоду и в дождь:
// ни одной битой точки быть не должно.
// Запуск: PORT=3111 node test/pixels.cjs [локации через запятую]
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/npm-tools/node_modules/playwright');
const assert = require('node:assert/strict');
const BASE = `http://127.0.0.1:${process.env.PORT || 3111}`;
const LOCS = (process.argv[2] || 'bay,lake,keys,blue,cascade,mangrove,marina').split(',');
const VIEWS = [[13, 'clear'], [19.8, 'clear'], [23, 'clear'], [14, 'rain']];

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  let errors = 0, total = 0;
  for (const loc of LOCS) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on('pageerror', (e) => { errors++; console.log('PAGEERROR', loc, e.message.slice(0, 300)); });
    await page.goto(`${BASE}/?q=high&norender&ts=3&h=13&loc=${loc}`);
    await page.waitForFunction(() => window.RYBAK && window.__frames > 3 && RYBAK.state === 'title', null, { timeout: 300000 });
    await page.fill('#nm', 'Кадр');
    await page.evaluate(() => { RYBAK.profile.seenIntro = true; RYBAK.profile.xp = 2000000; });
    await page.click('[data-a="solo"]');
    await page.waitForFunction(() => RYBAK.state === 'lobby', null, { timeout: 60000 });
    await page.evaluate(() => RYBAK.enterWorld());
    await page.waitForFunction(() => RYBAK.state === 'world', null, { timeout: 180000 });
    await page.evaluate(() => { const g = RYBAK; g.ui.closePanel(); g.input.locked = true; g.input.enabled = true; });
    assert.ok(await page.evaluate(() => !!RYBAK.gfx.post || RYBAK.gfx.canPost), `${loc}: «высокое» качество без буфера кадра — проверять нечего`);
    const out = [];
    for (const [hour, wx] of VIEWS) {
      await page.evaluate(([h, w]) => { RYBAK.fixedHour = h; RYBAK.forceWx = w; }, [hour, wx]);
      await page.waitForTimeout(1500);
      for (let k = 0; k < 4; k++) {
        // наклон разный: в воду у ног, прямо в горизонт (дальний край воды) и между ними
        await page.evaluate((k) => { RYBAK.player.yaw = (k / 4) * Math.PI * 2 + 0.3; RYBAK.player.pitch = [-0.1, -0.45, 0, -0.25][k]; }, k);
        await page.waitForTimeout(200);
        const b = await page.evaluate(() => { window.__render = true; return window.__rendered || 0; });
        await page.waitForFunction((b) => (window.__rendered || 0) > b, b, { timeout: 240000 });
        const bad = await page.evaluate(() => {
          const g = RYBAK, r = g.gfx.renderer, rt = g.gfx.post.scene, w = rt.width, h = rt.height;
          const buf = new Uint16Array(w * h * 4);
          r.readRenderTargetPixels(rt, 0, 0, w, h, buf);
          let n = 0;
          // у чисел половинной точности порядок из одних единиц — это бесконечность или «не число»
          for (let i = 0; i < w * h; i++) for (let c = 0; c < 3; c++) if (((buf[i * 4 + c] >> 10) & 31) === 31) { n++; break; }
          return n;
        });
        out.push(bad);
        total += bad;
      }
    }
    console.log(`${loc}: битых точек по кадрам — ${out.join(' ')}`);
    await page.close();
  }
  await browser.close();
  assert.equal(errors, 0, 'ошибки на странице');
  assert.equal(total, 0, `в буфере кадра есть битые точки: ${total}`);
  console.log('ок: битых точек нет');
})().catch((e) => { console.error(e.message); process.exit(1); });
