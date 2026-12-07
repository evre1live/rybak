// Этап 64 «Доводка»: в «Кино» размываются и движущиеся предметы, а не только мир от движения камеры.
//  1. Лодка проходит перед неподвижной камерой (18 м/с — 0,6 м за кадр «Кино»): с размытием предметов она смазана вдоль пути — и по самой лодке, и за её
//     краем (смазывается поверх воды), без него — резкая (камера стоит — прежнее размытие её не трогало). В буфер
//     скоростей попадают её сетки; вдали от лодки кадр не меняется; «не чисел» нет.
//  2. Лодка стоит — с размытием предметов и без кадр один и тот же.
//  3. Лодка идёт вместе с камерой (как своя, в которой сидишь): лодка остаётся резкой — прежде её размывало как мир.
//  4. Список движущихся у игры: своя лодка в нём есть; не в «Кино» — список пуст.
// Запуск: PORT=3111 node test/oblur64.cjs [папка для снимков]
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/npm-tools/node_modules/playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const sharp = require('sharp');
const BASE = `http://127.0.0.1:${process.env.PORT || 3111}`;
const SHOTS = process.argv[2] || '';
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
  const errors = [];
  page.on('pageerror', (e) => { errors.push(e.message); console.log('PAGEERROR', e.message.slice(0, 300)); });
  await page.goto(`${BASE}/?q=high&norender&h=12&loc=bay&w=clear`);
  await page.waitForFunction(() => window.RYBAK && window.__frames > 3 && RYBAK.state === 'title', null, { timeout: 300000 });
  await page.fill('#nm', 'Размытие');
  await page.evaluate(() => { RYBAK.profile.seenIntro = true; RYBAK.profile.xp = 2000000; RYBAK.profile.flown = { bay: 1 }; });
  await page.click('[data-a="solo"]');
  await page.waitForFunction(() => RYBAK.state === 'lobby', null, { timeout: 60000 });
  await page.evaluate(() => RYBAK.enterWorld());
  await page.waitForFunction(() => RYBAK.state === 'world', null, { timeout: 180000 });
  await page.evaluate(() => {
    const g = RYBAK; g.ui.closePanel(); g.input.locked = true; g.input.enabled = true; g.fixedHour = 12; g.forceWx = 'clear';
    document.querySelector('#hud').style.opacity = '0';
    window.__go = (sec) => { const raf = window.requestAnimationFrame; window.requestAnimationFrame = () => 0; let now = performance.now(); g.last = now; for (let t = 0; t < sec; t += 1 / 60) { now += 1000 / 60; g.frame(now); } window.requestAnimationFrame = raf; g.last = performance.now(); };
    g.timeScale = 0.000001; const T0 = g.nowSec(); g.nowSec = () => T0;
    g.noRender = true; // кадры рисует сама проверка
    g.manual = true; // и мир между прогонами стоит: свой цикл игры не крутит
  });

  // ── 4. список движущихся ──
  const ml = await page.evaluate(() => {
    const g = RYBAK;
    const plain = g.gfx.movers.length;
    const list = g.moverList().map(([o, r]) => ({ own: o === g.boat.vis.group, r }));
    return { plain, own: list.some((x) => x.own), n: list.length };
  });
  assert.ok(ml.plain === 0 && ml.own && ml.n >= 1, `список движущихся: не в «Кино» пуст, своя лодка в нём есть: ${JSON.stringify(ml)}`);

  await page.evaluate(() => RYBAK.gfx.setCinema(true));
  // модели (своя лодка, скалы) догружаются уже в мире: ждём, пока лодка и кадр перестанут меняться
  await page.evaluate(async () => {
    const g = RYBAK;
    let prev = -1, same = 0;
    for (let i = 0; i < 120 && same < 6; i++) {
      await new Promise((r) => setTimeout(r, 500));
      let n = 0;
      g.boat.vis.group.traverse((o) => { if (o.isMesh) n++; });
      same = n === prev ? same + 1 : 0;
      prev = n;
    }
  });

  /**
   * Несколько кадров «Кино» подряд: лодка идёт вбок на step м за кадр (cam — камера идёт с ней); последний кадр —
   * в точках. blur — размывать ли предметы.
   */
  const run = (step, cam, blur) => page.evaluate(([step, cam, blur]) => {
    const g = RYBAK, gfx = g.gfx, gl = gfx.renderer.getContext(), B = g.boat.vis.group;
    const C = g.camera;
    gfx.oBlur = blur;
    gfx.mbK = 0.5;
    gfx.jitHold = false;
    // камера над водой у конца причала смотрит на юг; лодка — в 9 м перед ней
    const x0 = -1.5, z0 = -31, y0 = 1.9;
    B.visible = true;
    B.rotation.set(0, 0, 0);
    g.vm.setVisible(false); // руки с удочкой «дышат» между проходами — в сравнении они ни к чему
    gfx.ensurePost();
    gfx.post.taaFresh = true;
    gfx.prevOk = false;
    gfx.frame = 5000; // облака и сдвиги на долю точки — те же в каждом прогоне
    gfx.jitN = 0;
    gfx.adaptOff = true; // привыкание глаз не меняет яркость между прогонами
    let px = null;
    for (let i = 0; i < 9; i++) {
      const dx = (i - 8) * step;
      B.position.set(x0 + dx, 0.05, z0 - 9);
      C.position.set(x0 + (cam ? dx : 0), y0, z0);
      C.rotation.set(-0.12, 0, 0, 'YXZ');
      C.updateMatrixWorld(true);
      gfx.movers = [[B, 6]];
      gfx.render(g.scene, C, g.world.exposure);
    }
    const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
    px = new Uint8Array(W * H * 4);
    gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px);
    // где лодка на экране (рамка по её коробке)
    const v = new C.position.constructor();
    B.updateMatrixWorld(true);
    let x0s = 1, x1s = 0, y0s = 1, y1s = 0;
    for (const sx of [-1, 1]) for (const sy of [0, 1]) for (const sz of [-1, 1]) {
      v.set(sx * 1.6, sy * 1.2, sz * 3).applyMatrix4(B.matrixWorld).project(C);
      x0s = Math.min(x0s, v.x * 0.5 + 0.5); x1s = Math.max(x1s, v.x * 0.5 + 0.5); y0s = Math.min(y0s, v.y * 0.5 + 0.5); y1s = Math.max(y1s, v.y * 0.5 + 0.5);
    }
    return { W, H, px: Array.from(px), box: [x0s, y0s, x1s, y1s], velN: gfx.velN || 0, uObj: gfx.post.mbM.uniforms.uObj.value };
  }, [step, cam, blur]);

  const diff = (a, b, [x0, y0, x1, y1]) => {
    let s = 0, n = 0;
    for (let y = Math.floor(y0 * a.H); y < Math.floor(y1 * a.H); y++) for (let x = Math.floor(x0 * a.W); x < Math.floor(x1 * a.W); x++) {
      if (x < 0 || y < 0 || x >= a.W || y >= a.H) continue;
      const i = (y * a.W + x) * 4;
      s += Math.abs(a.px[i] - b.px[i]) + Math.abs(a.px[i + 1] - b.px[i + 1]) + Math.abs(a.px[i + 2] - b.px[i + 2]);
      n++;
    }
    return s / Math.max(1, n);
  };
  // резкость по ходу: перепады по горизонтали к перепадам по вертикали в рамке (размытие вбок гасит первые, а
  // зерно размытия добавляет поровну и тем и другим)
  const sharpness = (a, [x0, y0, x1, y1]) => {
    let sx = 0, sy = 0;
    const lum = (i) => a.px[i] * 0.3 + a.px[i + 1] * 0.5 + a.px[i + 2] * 0.2;
    for (let y = Math.max(1, Math.floor(y0 * a.H)); y < Math.min(a.H, Math.floor(y1 * a.H)); y++) for (let x = Math.max(1, Math.floor(x0 * a.W)); x < Math.min(a.W, Math.floor(x1 * a.W)); x++) {
      const i = (y * a.W + x) * 4;
      sx += Math.abs(lum(i) - lum(i - 4));
      sy += Math.abs(lum(i) - lum(i - a.W * 4));
    }
    return sx / Math.max(1e-3, sy);
  };
  const save = async (a, name) => {
    if (!SHOTS) return;
    const rgb = Buffer.alloc(a.W * a.H * 3);
    for (let y = 0; y < a.H; y++) for (let x = 0; x < a.W; x++) { const i = ((a.H - 1 - y) * a.W + x) * 4, o = (y * a.W + x) * 3; rgb[o] = a.px[i]; rgb[o + 1] = a.px[i + 1]; rgb[o + 2] = a.px[i + 2]; }
    await sharp(rgb, { raw: { width: a.W, height: a.H, channels: 3 } }).png().toFile(`${SHOTS}/${name}.png`);
  };
  const nan = (a) => { let n = 0; for (let i = 0; i < a.px.length; i += 4) if (a.px[i] === 0 && a.px[i + 1] === 0 && a.px[i + 2] === 0) n++; return n; };

  // ── 1. лодка идёт мимо неподвижной камеры ──
  await run(0.6, false, true); // первый проход — сборка шейдеров
  const on = await run(0.6, false, true);
  const off = await run(0.6, false, false);
  const on2 = await run(0.6, false, true);
  await save(on, 'oblur-on');
  await save(off, 'oblur-off');
  const [bx0, by0, bx1, by1] = on.box;
  const boat = [bx0, by0, bx1, by1];
  const wide = [bx0 - 0.06, by0, bx1 + 0.06, by1];
  const far = [0.0, 0.0, Math.max(0.02, bx0 - 0.12), 0.25];
  const dRep = diff(on, on2, wide);
  assert.ok(dRep < 1.0, `тот же кадр дважды — тот же (сцена за время проверки не менялась): ${dRep}`);
  assert.ok(on.velN > 0 && on.uObj === 1 && off.uObj === 0, `с размытием предметов лодка в буфере скоростей: ${JSON.stringify({ velN: on.velN, uObj: on.uObj, offObj: off.uObj })}`);
  const dBoat = diff(on, off, boat);
  const dWide = diff(on, off, wide);
  const dFar = diff(on, off, far);
  const sOn = sharpness(on, boat);
  const sOff = sharpness(off, boat);
  assert.ok(dBoat > 2 && dWide > 1.5, `лодка смазана: ${JSON.stringify({ dBoat, dWide, box: on.box })}`);
  assert.ok(sOn < sOff * 0.92, `смазанная лодка мягче по ходу, чем поперёк: ${sOn.toFixed(2)} против ${sOff.toFixed(2)}`);
  assert.ok(dFar < 0.6, `вдали от лодки кадр тот же: ${dFar}`);
  assert.equal(nan(on), 0, 'чёрных («битых») точек нет');
  console.log(`ок: лодка мимо камеры — смазана (разница по лодке ${dBoat.toFixed(1)}, с краями ${dWide.toFixed(1)}; перепады вдоль/поперёк ${sOff.toFixed(2)} → ${sOn.toFixed(2)}), вдали ${dFar.toFixed(2)}, сеток в буфере скоростей ${on.velN}`);

  // ── 2. лодка стоит ──
  const s1 = await run(0, false, true);
  const s2 = await run(0, false, false);
  const dStill = diff(s1, s2, wide);
  assert.ok(dStill < 0.6, `лодка стоит — кадр как без размытия предметов: ${dStill}`);
  console.log(`ок: лодка стоит — без изменений (${dStill.toFixed(2)})`);

  // ── 3. лодка идёт вместе с камерой ──
  const c1 = await run(0.6, true, true);
  const c2 = await run(0.6, true, false);
  await save(c1, 'oblur-ride-on');
  await save(c2, 'oblur-ride-off');
  // середина лодки (борт с надписью): вокруг — вода, её камера размывает в обоих случаях
  const inner = ([x0, y0, x1, y1]) => [x0 + (x1 - x0) * 0.22, y0 + (y1 - y0) * 0.25, x1 - (x1 - x0) * 0.22, y1 - (y1 - y0) * 0.3];
  const sh1 = sharpness(c1, inner(c1.box));
  const sh2 = sharpness(c2, inner(c2.box));
  assert.ok(sh1 > sh2 * 1.1, `своя лодка резче по ходу, чем когда её размывало как мир: ${sh1.toFixed(2)} против ${sh2.toFixed(2)}`);
  console.log(`ок: лодка вместе с камерой — резкая (перепады вдоль/поперёк ${sh2.toFixed(2)} → ${sh1.toFixed(2)})`);

  await page.evaluate(() => { const g = RYBAK; g.gfx.oBlur = true; g.gfx.setCinema(false); });
  assert.deepEqual(errors, [], 'ошибок на странице нет');
  await browser.close();
  console.log('oblur64: всё прошло');
})().catch((e) => { console.error(e); process.exit(1); });
