// Небо и погода (этап 38).
//  1. Гроза: вид погоды «storm» — ливень со шквалом; молния по общему расписанию комнаты (shared/logic.js: boltAt):
//     небо и мир вспыхивают, виден разряд, гром заказан с задержкой; вспышка гаснет, свет возвращается к прежнему.
//     Струи дождя в грозу косые, на досках — брызги. В кадре со вспышкой нет «не чисел».
//  2. Радуга: после дождя, при открытом небе и невысоком солнце; ночью и под дождём её нет. Кадр с радугой
//     отличается от кадра без неё.
//  3. Ночное небо (Млечный Путь, падающие звёзды) и облака рисуются без «не чисел».
//  4. Тропическая ночь: потревоженная вода светится (островки), в бухте — нет.
// Запуск: PORT=3111 node test/sky.cjs
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/npm-tools/node_modules/playwright');
const assert = require('node:assert/strict');
const sharp = require('sharp');
const BASE = `http://127.0.0.1:${process.env.PORT || 3111}`;

async function open(browser, query) {
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 } });
  page.errors = [];
  page.on('pageerror', (e) => { page.errors.push(e.message); console.log('PAGEERROR', e.message.slice(0, 300)); });
  await page.goto(`${BASE}/?${query}`);
  await page.waitForFunction(() => window.RYBAK && window.__frames > 3 && RYBAK.state === 'title', null, { timeout: 300000 });
  await page.fill('#nm', 'Небо');
  await page.evaluate(() => { RYBAK.profile.seenIntro = true; RYBAK.profile.xp = 2000000; });
  await page.click('[data-a="solo"]');
  await page.waitForFunction(() => RYBAK.state === 'lobby', null, { timeout: 60000 });
  await page.evaluate(() => RYBAK.enterWorld());
  await page.waitForFunction(() => RYBAK.state === 'world', null, { timeout: 180000 });
  await page.evaluate(() => { const g = RYBAK; g.ui.closePanel(); g.input.locked = true; g.input.enabled = true; g.player.place(0, -24.5, 0.32); g.player.pitch = 0.25; });
  await frames(page, 6);
  return page;
}
/** Ждём, пока игра отсчитает n своих кадров (в окне без видеокарты они идут медленно — по часам ждать нельзя). */
async function frames(page, n) {
  const b = await page.evaluate(() => window.__frames);
  await page.waitForFunction(([b, n]) => window.__frames >= b + n, [b, n], { timeout: 240000 });
}
/** Нарисовать кадр и вернуть его точки (уменьшенные) и число «не чисел» в буфере кадра (на «высоком»). */
async function shot(page) {
  for (let i = 0; i < 2; i++) {
    const b = await page.evaluate(() => { window.__render = true; return window.__rendered || 0; });
    await page.waitForFunction((b) => (window.__rendered || 0) > b, b, { timeout: 120000 });
  }
  const bad = await page.evaluate(() => {
    const g = RYBAK; if (!g.gfx.post) return 0;
    const r = g.gfx.renderer, rt = g.gfx.post.scene, w = rt.width, h = rt.height;
    const buf = new Uint16Array(w * h * 4);
    r.readRenderTargetPixels(rt, 0, 0, w, h, buf);
    let n = 0;
    for (let i = 0; i < w * h; i++) for (let c = 0; c < 3; c++) if (((buf[i * 4 + c] >> 10) & 31) === 31) { n++; break; }
    return n;
  });
  const px = await sharp(await page.screenshot()).resize(256, 144).removeAlpha().raw().toBuffer();
  return { px, bad };
}
const differ = (a, b, thr = 30) => {
  let n = 0;
  for (let i = 0; i < a.length; i += 3) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > thr) n++;
  return (n / (a.length / 3)) * 100;
};
const lum = (a) => { let s = 0; for (let i = 0; i < a.length; i += 3) s += a[i] * 0.3 + a[i + 1] * 0.5 + a[i + 2] * 0.2; return s / (a.length / 3); };

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

  // ── 1. гроза ──
  {
    const page = await open(browser, 'q=high&norender&ts=3&h=14&loc=bay&w=storm');
    const w = await page.evaluate(() => ({ kind: RYBAK.weather.kind, name: document.querySelector('#wxName').textContent, storm: RYBAK.world.wx.storm, rain: RYBAK.world.wx.rain, slant: RYBAK.world.rain.uniforms.uWind.value.x, splash: RYBAK.world.splash.mesh.visible, hemi: RYBAK.world.hemiI0 }));
    assert.equal(w.kind, 'storm');
    assert.match(w.name, /Гроза/);
    assert.ok(w.storm > 0.9 && w.rain > 0.9, `гроза — ливень в полную силу: ${JSON.stringify(w)}`);
    assert.ok(w.slant > 7.5, `струи в грозу косые: снос ${w.slant.toFixed(1)} м/с`);
    assert.ok(w.splash, 'на досках — брызги дождя');
    const calm = await shot(page);
    assert.equal(calm.bad, 0, 'гроза: в кадре нет «не чисел»');
    // молния по расписанию комнаты приходит сама (время комнаты идёт втрое быстрее)
    await page.waitForFunction(() => RYBAK.lastBolt, null, { timeout: 240000 });
    const sched = await page.evaluate(() => ({ b: RYBAK.lastBolt, thunders: RYBAK.audio.thunders || 0, ctx: !!RYBAK.audio.ctx }));
    assert.ok(sched.b.dist >= 320 && sched.b.az >= 0, `молния из расписания: ${JSON.stringify(sched.b)}`);
    if (sched.ctx) assert.ok(sched.thunders >= 1, 'за молнией заказан гром');
    // своя молния прямо перед глазами: вспышка, разряд, потом всё гаснет
    await frames(page, 30);
    // (удар и замер — одним вызовом: между двумя вызовами успевает пройти кадр, и вспышка уже не «только что началась»)
    const lit = await page.evaluate(() => { const g = RYBAK, W = g.world; g.timeScale = 0.0001; g.strike({ az: g.player.yaw + Math.PI, dist: 420, k: 0.37 }); return { power: W.flash.power, t: W.flash.t, dir: W.skyU.uFlash.value.toArray() }; });
    assert.ok(lit.power > 0.8 && lit.t === 0, `вспышка началась: ${JSON.stringify(lit)}`);
    // вспышка в разгаре (для снимка её держим: world.flashHold)
    await page.evaluate(() => { RYBAK.world.flashHold = true; });
    const flash = await shot(page);
    const during = await page.evaluate(() => { const W = RYBAK.world; return { k: W.flash.k, sky: W.skyU.uFlash.value.w, cloud: W.cloudU.uFlashK.value, bolt: W.bolt.mesh.visible, op: W.bolt.mat.opacity, hemi: W.hemi.intensity, hemi0: W.hemiI0, exp: W.exposure, exp0: W.exp0 }; });
    assert.equal(flash.bad, 0, 'кадр со вспышкой — без «не чисел»');
    assert.ok(during.k > 0.8 && during.sky > 0.8 && during.cloud > 0.3 && during.bolt && during.op > 0.9, `вспышка в разгаре, разряд виден: ${JSON.stringify(during)}`);
    assert.ok(during.hemi > during.hemi0 * 1.8 && during.exp > during.exp0 * 1.1, 'мир на миг светлее');
    assert.ok(lum(flash.px) > lum(calm.px) * 1.06, `кадр со вспышкой светлее: ${lum(calm.px).toFixed(1)} → ${lum(flash.px).toFixed(1)}`);
    await page.evaluate(() => { RYBAK.world.flashHold = false; RYBAK.timeScale = 3; });
    // вспышка длится доли секунды: ждём миг между молниями, когда всё погасло и свет вернулся к прежнему
    await page.waitForFunction(() => { const W = RYBAK.world; return W.flash.k === 0 && !W.bolt.mesh.visible && Math.abs(W.hemi.intensity - W.hemiI0) < 1e-6 && Math.abs(W.exposure - W.exp0) < 1e-6 && W.skyU.uFlash.value.w === 0; }, null, { timeout: 120000 });
    assert.equal(page.errors.length, 0);
    console.log(`ок: гроза — снос струй ${w.slant.toFixed(1)} м/с, молния по расписанию в ${Math.round(sched.b.dist)} м, вспышка ${lum(calm.px).toFixed(1)} → ${lum(flash.px).toFixed(1)}`);
    await page.close();
  }

  // ── 2. радуга ──
  {
    const page = await open(browser, 'q=high&norender&ts=3&h=17&loc=bay&w=clear');
    // смотрим от солнца, чуть вверх
    await page.evaluate(() => { const g = RYBAK, s = g.world.sunDir; g.player.yaw = Math.atan2(s.x, s.z); g.player.pitch = 0.42; g.vm.setVisible(false); document.querySelector('#hud').style.opacity = '0'; g.timeScale = 0.0001; });
    await frames(page, 3);
    const no = await shot(page);
    const b0 = await page.evaluate(() => RYBAK.world.skyU.uBow.value);
    assert.ok(b0 < 0.01, `без дождя радуги нет: ${b0}`);
    await page.evaluate(() => { RYBAK.world.rainMem = 1; });
    await frames(page, 3);
    const yes = await shot(page);
    const b1 = await page.evaluate(() => RYBAK.world.skyU.uBow.value);
    assert.ok(b1 > 0.6, `дождь только что прошёл — радуга стоит: ${b1}`);
    const d = differ(no.px, yes.px, 16);
    assert.ok(d > 0.8, `радугу видно в кадре: отличается ${d.toFixed(2)} % точек`);
    assert.equal(yes.bad, 0, 'кадр с радугой — без «не чисел»');
    // ночью и под дождём её нет
    const night = await page.evaluate(async () => { const g = RYBAK; g.fixedHour = 23.5; await new Promise((r) => setTimeout(r, 400)); return null; });
    await frames(page, 3);
    const b2 = await page.evaluate(() => { RYBAK.world.rainMem = 1; return RYBAK.world.skyU.uBow.value; });
    await frames(page, 2);
    const b2b = await page.evaluate(() => RYBAK.world.skyU.uBow.value);
    assert.ok(b2b < 0.01, `ночью радуги нет: ${b2b}`);
    // ── 3. ночное небо: Млечный Путь и звёзды — без «не чисел» ──
    await page.evaluate(() => { const g = RYBAK; g.fixedHour = 1; g.player.pitch = 0.9; });
    await frames(page, 4);
    const sky = await shot(page);
    const st = await page.evaluate(() => RYBAK.world.skyU.uStars.value);
    assert.ok(st > 0.6, `ночь ясная, звёзды горят: ${st}`);
    assert.equal(sky.bad, 0, 'ночное небо — без «не чисел»');
    assert.equal(page.errors.length, 0);
    console.log(`ок: радуга ${b1.toFixed(2)} (кадр отличается на ${d.toFixed(2)} %), ночью ${b2b.toFixed(2)}; ночное небо чистое`);
    await page.close();
  }

  // ── 4. тропическая ночь: вода светится там, где её потревожили ──
  {
    const page = await open(browser, 'q=medium&norender&ts=1&h=0.5&loc=keys&w=clear');
    await page.evaluate(() => { const g = RYBAK; g.player.pitch = -0.45; g.vm.setVisible(false); document.querySelector('#hud').style.opacity = '0'; });
    await frames(page, 4);
    const bio = await page.evaluate(() => RYBAK.world.water.uniforms.uBio.value);
    assert.ok(bio > 0.6, `островки: ночью вода готова светиться: ${bio}`);
    // один и тот же всплеск со свечением и без него (world.bioOff): считаем точки, которые стали ярче и зеленее
    const count = async (off) => {
      await page.evaluate((off) => { RYBAK.world.bioOff = off; }, off);
      await frames(page, 50); // прежние круги успевают разойтись
      const a = await shot(page);
      await page.evaluate(() => { const g = RYBAK; g.fx.splash(g.player.x - Math.sin(g.player.yaw) * 5, g.player.z - Math.cos(g.player.yaw) * 5, 1); });
      await frames(page, 7);
      const b = await shot(page);
      let n = 0;
      for (let i = 0; i < a.px.length; i += 3) {
        const dr = b.px[i] - a.px[i], dg = b.px[i + 1] - a.px[i + 1], db = b.px[i + 2] - a.px[i + 2];
        if (dg > 22 && dg > db + 4 && dg > dr + 12) n++;
      }
      return n;
    };
    const on = await count(false);
    const off = await count(true);
    assert.ok(on > 40 && on > off * 2.5 + 20, `всплеск светится бирюзой: ${on} точек со свечением против ${off} без него`);
    assert.equal(page.errors.length, 0);
    console.log(`ок: островки — свечение воды ${bio.toFixed(2)}, после всплеска бирюзовых точек ${on} (без свечения — ${off})`);
    await page.close();
  }
  {
    // в бухте (не тропики) вода не светится
    const page = await open(browser, 'q=medium&norender&ts=1&h=0.5&loc=bay&w=clear');
    await frames(page, 4);
    assert.equal(await page.evaluate(() => RYBAK.world.water.uniforms.uBio.value), 0, 'бухта: вода не светится');
    await page.close();
  }

  await browser.close();
  console.log('НЕБО И ПОГОДА: OK');
})().catch((e) => { console.error('ОШИБКА', e && e.message ? e.message.slice(0, 700) : e); process.exit(1); });
