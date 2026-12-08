// Этап 65: пробная отрисовка на WebGPU (?gpu=webgpu; client/gpu/, public/gpu.js).
//  1. Без ?gpu=webgpu файл WebGPU не грузится вовсе — игра рисует по-старому (WebGL).
//  2. С ?gpu=webgpu там, где WebGPU есть, игра идёт на нём: кадр не чёрный, небо голубое, вода синяя; перенесены
//     небо, облака, вода, пена у свай, водопад, леска, руки от первого лица, проёмы в склоне; при угле обзора 90°
//     справа нет тёмного клина (туловища героя); на странице нет ошибок шейдеров.
//  3. Дождь (штрихи и брызги на настилах) и ночь (лампочки гирлянд, пятна света, луч маяка) — тоже перенесены.
//  4. Там, где WebGPU нет, с ?gpu=webgpu игра идёт по-старому.
// В песочнице WebGPU даёт только программная видеокарта (SwiftShader через Vulkan); кадр снимается сразу после
// отрисовки (toDataURL): снимок страницы холст WebGPU здесь не видит.
// Запуск: PORT=3151 node test/gpu65.cjs
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/npm-tools/node_modules/playwright');
const sharp = require(process.env.SHARP || '/opt/npm-tools/node_modules/sharp');

const BASE = `http://127.0.0.1:${process.env.PORT || 3111}`;
const GPU_ARGS = ['--no-sandbox', '--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-vulkan=swiftshader', '--use-webgpu-adapter=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const GL_ARGS = ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const MUTE = () => {
  try {
    localStorage.setItem('rybak.settings.v1', JSON.stringify({ master: 0, music: 0, sfx: 0, amb: 0, voiceVol: 0, cine: false }));
  } catch (e) {}
};

async function open(browser, query, hero = '') {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  const errs = [];
  page.on('pageerror', (e) => errs.push('ошибка страницы: ' + String(e).slice(0, 300)));
  page.on('console', (m) => {
    const t = m.text();
    if (m.type() === 'error' || /not compatible|WGSL|Invalid|Device Lost/i.test(t)) errs.push(t.slice(0, 300));
  });
  await page.addInitScript(MUTE);
  // свой герой (в его снимке — Блэк в чёрном пальто: туловище у края кадра у него тёмное и большое)
  if (hero) await page.addInitScript((h) => localStorage.setItem('rybak.profile.v1', JSON.stringify({ look: { hero: h } })), hero);
  await page.goto(`${BASE}/?norender&${query}`);
  await page.waitForFunction(() => window.RYBAK && RYBAK.enterWorld, null, { timeout: 180000 });
  await page.evaluate(() => RYBAK.enterWorld());
  await page.waitForFunction(() => RYBAK.state === 'world' && !RYBAK.booting, null, { timeout: 300000 });
  return { page, errs };
}
// кадр с причала: время стоит, кадр снимается сразу после отрисовки
async function frame(page, place = [-2, 9, 0.6, -0.08]) {
  const url = await page.evaluate(async (P) => {
    const g = RYBAK;
    g.player.place(P[0], P[1], P[2]);
    g.player.yaw = P[2];
    g.player.pitch = P[3];
    g.timeScale = 0;
    const step = () =>
      new Promise((ok) => {
        window.__render = true;
        const b = window.__rendered || 0;
        const f = () => ((window.__rendered || 0) > b ? ok() : setTimeout(f, 20));
        f();
      });
    for (let i = 0; i < 6; i++) await step();
    g.gfx.render(g.scene, g.camera, g.world.exposure || 1);
    return g.gfx.renderer.domElement.toDataURL('image/png');
  }, place);
  const { data, info } = await sharp(Buffer.from(url.split(',')[1], 'base64')).removeAlpha().resize(320, 180).raw().toBuffer({ resolveWithObject: true });
  const W = info.width;
  const box = (x0, y0, x1, y1) => {
    const s = [0, 0, 0];
    let n = 0;
    for (let y = Math.floor(y0 * info.height); y < y1 * info.height; y++)
      for (let x = Math.floor(x0 * W); x < x1 * W; x++) {
        const i = (y * W + x) * 3;
        s[0] += data[i];
        s[1] += data[i + 1];
        s[2] += data[i + 2];
        n++;
      }
    return s.map((v) => +(v / n).toFixed(1));
  };
  let sum = 0;
  let sq = 0;
  for (let i = 0; i < data.length; i++) {
    sum += data[i];
    sq += data[i] * data[i];
  }
  const mean = sum / data.length;
  return { mean: +mean.toFixed(1), sd: +Math.sqrt(sq / data.length - mean * mean).toFixed(1), box };
}

(async () => {
  // ── 1. без ?gpu=webgpu — по-старому, gpu.js не грузится ──
  {
    const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: GL_ARGS });
    const { page, errs } = await open(browser, 'q=high&loc=bay&h=13&w=clear');
    const s = await page.evaluate(() => ({ gpu: !!(RYBAK.gfx && RYBAK.gfx.isGPU), lib: !!window.RYBAK_GPU, file: performance.getEntriesByType('resource').some((e) => /\/gpu\.js/.test(e.name)), three: !!window.__THREE }));
    assert.ok(!s.gpu && !s.lib && !s.file, `без ?gpu=webgpu WebGPU не трогаем: ${JSON.stringify(s)}`);
    const f = await frame(page);
    assert.ok(f.mean > 40 && f.sd > 15, `прежняя отрисовка рисует: ${JSON.stringify(f)}`);
    assert.equal(errs.length, 0, `ошибок нет: ${errs.join(' | ')}`);
    console.log(`ок: без ?gpu=webgpu — прежняя отрисовка, файл WebGPU не грузится (кадр: яркость ${f.mean}, разброс ${f.sd})`);
    await browser.close();
  }

  const gpu = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: GPU_ARGS });
  // ── 2. день в бухте на WebGPU ──
  {
    const { page, errs } = await open(gpu, 'gpu=webgpu&q=high&loc=bay&h=13&w=clear', 'hero-black');
    const s = await page.evaluate(() => ({ gpu: !!RYBAK.gfx.isGPU, name: RYBAK.perf.gpu, backend: RYBAK.gfx.renderer.backend.isWebGPUBackend, body: !!RYBAK.fpBodyOn, hero: RYBAK.profile.look.hero }));
    assert.ok(s.gpu && s.backend && /^WebGPU/.test(s.name) && !s.body, `игра на WebGPU: ${JSON.stringify(s)}`);
    const f = await frame(page);
    const sky = f.box(0.05, 0.0, 0.95, 0.12);
    const sea = f.box(0.28, 0.46, 0.44, 0.54);
    assert.ok(f.mean > 60 && f.sd > 20, `кадр не чёрный и не пустой: ${JSON.stringify({ mean: f.mean, sd: f.sd })}`);
    assert.ok(sky[2] > sky[0] + 20 && sky[2] > 120, `небо голубое: ${sky}`);
    assert.ok(sea[2] > sea[0] + 15, `вода синяя: ${sea}`);
    const rep = await page.evaluate(() => RYBAK_GPU.report());
    for (const k of ['sky', 'cloud', 'water', 'foamring', 'fall', 'line', 'fparms', 'terrain']) assert.ok(rep.ported[k] > 0, `перенесено «${k}»: ${JSON.stringify(rep.ported)}`);
    // руки от первого лица: от модели героя видны только руки. Без этого справа у края кадра стояло туловище —
    // чёрный клин (его снимок из Safari, 8 декабря); при угле обзора 90° он заходил в кадр
    await page.evaluate(() => {
      const el = document.createElement('input');
      el.type = 'range';
      el.min = '50';
      el.max = '90';
      el.value = '90';
      el.dataset.set = 'fov';
      RYBAK.ui.screen.appendChild(el);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.remove();
    });
    const wide = await frame(page);
    // полоса у правого края, от верха до середины: на сборке 88fcc3e с Блэком она почти чёрная (яркость ~15), сейчас ~170
    const edge = wide.box(0.975, 0.05, 1.0, 0.6);
    assert.ok(s.hero === 'hero-black' && edge[0] + edge[1] + edge[2] > 240, `угол обзора 90°, Блэк: у правого края нет тёмного клина — ${edge}`);
    assert.equal(errs.length, 0, `ошибок нет: ${errs.join(' | ')}`);
    const miss = Object.values(rep.missing).reduce((a, b) => a + b, 0);
    console.log(`ок: WebGPU днём — небо ${sky}, вода ${sea}; перенесено: ${Object.keys(rep.ported).join(', ')}; без перевода шейдеров: ${miss}`);
    await page.close();
  }
  // ── 3. дождь и ночь ──
  {
    const { page, errs } = await open(gpu, 'gpu=webgpu&q=high&loc=bay&h=13&w=rain');
    await frame(page);
    const rep = await page.evaluate(() => RYBAK_GPU.report());
    assert.ok(rep.ported.rain > 0 && rep.ported.rainsplash > 0, `дождь и брызги перенесены: ${JSON.stringify(rep.ported)}`);
    assert.equal(errs.length, 0, `ошибок нет: ${errs.join(' | ')}`);
    await page.close();
    const n = await open(gpu, 'gpu=webgpu&q=high&loc=bay&h=22&w=clear');
    const f = await frame(n.page);
    const rep2 = await n.page.evaluate(() => RYBAK_GPU.report());
    assert.ok(rep2.ported.nightdot > 0 && rep2.ported.nightpool > 0 && rep2.ported.beam > 0, `ночные огни и луч маяка перенесены: ${JSON.stringify(rep2.ported)}`);
    assert.ok(f.mean > 8 && f.mean < 70, `ночь тёмная, но не чёрная: ${f.mean}`);
    assert.equal(n.errs.length, 0, `ошибок нет: ${n.errs.join(' | ')}`);
    console.log(`ок: дождь (штрихи, брызги на настиле) и ночь (лампочки, пятна света, луч маяка) на WebGPU; ночью яркость ${f.mean}`);
    await n.page.close();
  }
  await gpu.close();
  // ── 4. WebGPU нет — по-старому ──
  {
    const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: [...GL_ARGS, '--disable-features=WebGPU'] });
    const { page } = await open(browser, 'gpu=webgpu&q=high&loc=bay&h=13&w=clear');
    const s = await page.evaluate(() => ({ gpu: !!RYBAK.gfx.isGPU, has: !!navigator.gpu }));
    const f = await frame(page);
    assert.ok(!s.gpu && f.mean > 40, `без WebGPU игра идёт по-старому: ${JSON.stringify({ ...s, mean: f.mean })}`);
    console.log(`ок: браузер без WebGPU (navigator.gpu: ${s.has ? 'есть, но видеокарты нет' : 'нет'}) — по-старому, кадр есть`);
    await browser.close();
  }
  console.log('gpu65: всё прошло');
})().catch((e) => {
  console.log('ПРОВАЛ: ' + (e && e.message ? e.message : e));
  process.exit(1);
});
