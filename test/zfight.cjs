// Мерцание граней (этап 52 «Чистка»). Две поверхности почти в одной плоскости спорят за точку кадра: то одна видна,
// то другая — при каждом движении камеры, а в «Кино» (сдвиг на долю точки каждый кадр) и стоя на месте.
// Проверка: тот же кадр (время остановлено, руки с удочкой спрятаны) снимается трижды — с ближней плоскостью камеры
// 0,07, 0,0723 и 0,0741 м. Картинка от неё не зависит; меняется только то, что глубина различает на грани точности.
//  1. На этой видеокарте глубина «обратная» и в плавающей точке (gfx.js, revZ): с ней вдали спорить нечему.
//  2. Четыре вида, где мерцало до этапа 52: склон с утёсами за западным настилом, маяк с причала у мыса, угол
//     золотой рамки шкафа «для чудищ» в лавке, остров с пирса. Пятен ≥ 10 точек нет.
//  3. Небо остаётся небом, а берег — берегом: купол неба лежит на дальней плоскости и при «обратной» глубине.
// Запуск: PORT=3111 node test/zfight.cjs
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/npm-tools/node_modules/playwright');
const assert = require('node:assert/strict');
const sharp = require('sharp');
const BASE = `http://127.0.0.1:${process.env.PORT || 3111}`;
const W = 1280;
const H = 720;
// [имя, x, z, поворот, наклон]
const VIEWS = [
  ['склон за западным настилом', -32, 8.75, 1.5625, -0.1],
  ['маяк с причала у мыса', 0, -24.5, 6.2236, -0.1],
  ['шкаф «для чудищ» в лавке', -10.4, 12.9, 0, 0.04],
  ['остров с пирса', -2, 9, Math.PI / 4, -0.08]
];

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  let errors = 0;
  page.on('pageerror', (e) => { errors++; console.log('PAGEERROR', e.message.slice(0, 300)); });
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) { errors++; console.log('CONSOLE', m.text().slice(0, 300)); } });
  // без сглаживания во времени (?htaa=0, этап 58): оно сдвигает кадр на долю точки и копит прошлое, а объёмные облака
  // шумят от кадра к кадру — снимки различались бы и без спора глубины
  await page.goto(`${BASE}/?q=high&norender&h=12&loc=bay&htaa=0`);
  await page.waitForFunction(() => window.RYBAK && window.__frames > 3 && RYBAK.state === 'title', null, { timeout: 300000 });
  await page.fill('#nm', 'Грани');
  await page.evaluate(() => { RYBAK.profile.seenIntro = true; RYBAK.profile.xp = 2000000; });
  await page.click('[data-a="solo"]');
  await page.waitForFunction(() => RYBAK.state === 'lobby', null, { timeout: 60000 });
  await page.evaluate(() => RYBAK.enterWorld());
  await page.waitForFunction(() => RYBAK.state === 'world', null, { timeout: 240000 });
  // привыкание глаз выключено: оно сходится секундами, и в первых кадрах вида весь кадр чуть светлеет — это не мерцание
  await page.evaluate(() => { const g = RYBAK; g.ui.closePanel(); g.input.locked = true; g.input.enabled = true; g.fixedHour = 12; g.forceWx = 'clear'; g.gfx.adaptOff = true; });
  const render = async (n = 1) => {
    for (let i = 0; i < n; i++) {
      const b = await page.evaluate(() => { window.__render = true; return window.__rendered || 0; });
      await page.waitForFunction((b) => (window.__rendered || 0) > b, b, { timeout: 240000, polling: 200 });
    }
  };
  // всё, что видно на снимках, должно успеть загрузиться: деревья, скалы, маяк, лавка, фонари (lightModelsReady)
  await page.waitForFunction(() => { window.__render = true; return RYBAK.lightModelsReady && RYBAK.lightModelsReady(); }, null, { timeout: 300000, polling: 1000 });
  await render(30);

  // ── 1. глубина «обратная» и в плавающей точке ──
  const dz = await page.evaluate(() => {
    const g = RYBAK.gfx;
    return { rev: g.revZ, cam: RYBAK.camera.reversedDepth, type: g.post && g.post.scene.depthTexture.type, float: 1015 };
  });
  assert.equal(dz.rev, true, 'видеокарта умеет EXT_clip_control — глубина «обратная»');
  assert.equal(dz.cam, true, 'матрица камеры — «обратная»');
  assert.equal(dz.type, dz.float, 'глубина буфера сцены — в плавающей точке');
  console.log('ок: глубина «обратная», в плавающей точке');

  // ── 2. виды, где мерцало ──
  const grab = async () => sharp(await page.screenshot()).removeAlpha().raw().toBuffer();
  let last = null;
  for (const [name, x, z, yaw, pitch] of VIEWS) {
    await page.evaluate(([x, z, yaw, pitch]) => {
      const g = RYBAK;
      g.timeScale = 1;
      if (g.__ns) g.nowSec = g.__ns;
      g.player.place(x, z, yaw);
      g.player.yaw = yaw;
      g.player.pitch = pitch;
    }, [x, z, yaw, pitch]);
    // руки с удочкой, леска и поплавок качаются от кадра к кадру — это не мерцание глубины
    await page.evaluate(() => { const g = RYBAK; for (const o of [g.vm && g.vm.root, g.fishing && g.fishing.line && g.fishing.line.line, g.fishing && g.fishing.bob]) if (o) o.visible = false; });
    await render(3);
    await page.evaluate(([yaw, pitch]) => {
      const g = RYBAK;
      g.player.yaw = yaw;
      g.player.pitch = pitch;
      g.timeScale = 0;
      if (!g.__ns) g.__ns = g.nowSec;
      const T0 = g.__ns.call(g);
      g.nowSec = () => T0;
      // квадрат теней идёт за взглядом сглаженно (world.js, placeShadow) и сходится за десятки кадров: пока он едет,
      // тени между снимками сдвигаются и на склонах вдали меняются точки — это не мерцание граней. Ставим сразу туда,
      // куда он придёт.
      const e = g.camera.matrixWorld.elements;
      const l = Math.hypot(e[8], e[10]) || 1;
      g.world._shF.set(-e[8] / l, -e[10] / l);
    }, [yaw, pitch]);
    await render(2);
    // снимки; если между ними что-то догрузилось (число объектов в сцене изменилось) — ещё раз
    let shots = [];
    for (let tryN = 0; tryN < 3; tryN++) {
      const n0 = await page.evaluate(() => { let n = 0; RYBAK.scene.traverse(() => n++); return n; });
      shots = [];
      for (const n of [0.07, 0.0723, 0.0741]) {
        await page.evaluate((n) => { const c = RYBAK.camera; c.near = n; c.updateProjectionMatrix(); }, n);
        await render(1);
        shots.push(await grab());
      }
      const n1 = await page.evaluate(() => { let n = 0; RYBAK.scene.traverse(() => n++); return n; });
      if (n1 === n0) break;
      await render(10);
    }
    await page.evaluate(() => { const c = RYBAK.camera; c.near = 0.07; c.updateProjectionMatrix(); });
    const [A, B, C] = shots;
    last = A;
    const mask = new Uint8Array(W * H);
    let cnt = 0;
    for (let p = 0, i = 0; p < W * H; p++, i += 3) {
      const d1 = Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2]);
      const d2 = Math.abs(A[i] - C[i]) + Math.abs(A[i + 1] - C[i + 1]) + Math.abs(A[i + 2] - C[i + 2]);
      if (Math.max(d1, d2) > 36) { mask[p] = 1; cnt++; }
    }
    // пятна — связные (8 соседей)
    const seen = new Uint8Array(W * H);
    const big = [];
    for (let p = 0; p < W * H; p++) {
      if (!mask[p] || seen[p]) continue;
      const st = [p];
      seen[p] = 1;
      let n = 0;
      const px = p % W;
      const py = (p / W) | 0;
      while (st.length) {
        const q = st.pop();
        n++;
        const qx = q % W;
        const qy = (q / W) | 0;
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const nx = qx + dx;
            const ny = qy + dy;
            if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
            const r = ny * W + nx;
            if (mask[r] && !seen[r]) { seen[r] = 1; st.push(r); }
          }
      }
      if (n >= 10) big.push(`${n} точек у (${px}, ${py})`);
    }
    assert.equal(big.length, 0, `${name}: пятен мерцания нет: ${big.slice(0, 6).join('; ')}`);
    console.log(`ок: ${name} — мерцающих точек ${cnt}, пятен нет`);
  }
  // ── 3. небо — на своём месте: в последнем виде (остров с пирса) вверху небо, внизу настил ──
  const mean = (buf, x0, x1, y0, y1) => {
    const m = [0, 0, 0];
    let n = 0;
    for (let y = y0; y < y1; y++)
      for (let x = x0; x < x1; x++) {
        const i = (y * W + x) * 3;
        m[0] += buf[i];
        m[1] += buf[i + 1];
        m[2] += buf[i + 2];
        n++;
      }
    return m.map((v) => Math.round(v / n));
  };
  const top = mean(last, 420, 860, 110, 170);
  const low = mean(last, 420, 860, 640, 700);
  assert.ok(top[2] > top[0] + 20, `вверху кадра — небо (голубое): ${top}`);
  assert.ok(low[0] > low[2] + 20, `внизу кадра — настил (тёплый), а не небо поверх него: ${low}`);
  console.log(`ок: небо вверху ${top}, настил внизу ${low}`);
  assert.equal(errors, 0, 'ошибок на странице нет');
  await browser.close();
  console.log('zfight: всё в порядке');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
