// Ступени качества (этап 40): «среднее» со свечением и «ультра».
//  1. «Среднее» со свечением (лёгкая обработка кадра): кадр рисуется в буфер, свечение и тональная кривая — отдельным
//     проходом; вода отражает небо с облаками, но не мир (десяток вызовов отрисовки, а не вся сцена); затенения в углах,
//     воздуха, чтения кадра водой и размытия фона в нём нет; «не чисел» нет; ночью кадр светлее, чем без свечения.
//     Выключили — буферов снова нет.
//  2. Автоподбор: первая ступенька вниз на «среднем» со свечением — убрать свечение; ?glow=0 запрещает его совсем.
//  3. Подбор качества при загрузке (с подставной ценой кадра): «среднее» с запасом получает свечение, если с ним кадр
//     укладывается; не укладывается или запаса нет — остаётся без него. Если свечение пришлось убрать уже в игре,
//     при следующих загрузках его не пробуют (три дня), пока игрок не попросит подобрать заново. Кадр со свечением
//     сверяется с обычным: вышел чёрным — свечение выключается.
//  4. «Ультра» из настроек: это «высокое» со сглаживанием ×8, тенями 4096 и отражением в полный размер; выбор переживает
//     перезагрузку страницы; отражения, убавленные автоподбором, при выборе качества вручную возвращаются; обратно на
//     «высокое» и на «авто» — всё как было. ?q=ultra в адресе — то же самое.
//  7. «Кино» (этап 49): «ультра» с дрожанием камеры на долю точки и сглаживанием во времени (без проб на точку), два
//     буфера прошлого, объёмные облака на небе, свои руки с удочкой и дождь — отдельным проходом поверх (LATE_LAYER),
//     зерно; кадр без «не чисел»; со сглаживанием во времени соседние кадры на месте почти не отличаются, без него —
//     мерцают кромки; облака-картинки в кадре не рисуются, в отражении воды — да.
//  6. «Ультра» не запирает игрока: если она не отработала первые секунды (вкладка упала) — следующая загрузка идёт на
//     «высокой» и говорит об этом; если видеокарта сбросила картинку — «высокая» запоминается; картинка не вернулась за
//     три секунды — игрока просят обновить страницу; вернулась — игра идёт дальше (после «ультра» — на «высокой»).
// Запуск: PORT=3111 node test/tiers.cjs   (ONLY=1,4 — только эти части; SHOTS=папка — сохранить сравниваемые кадры)
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/npm-tools/node_modules/playwright');
const assert = require('node:assert/strict');
const sharp = require('sharp');
const BASE = `http://127.0.0.1:${process.env.PORT || 3111}`;
const ONLY = (process.env.ONLY || '').split(',').filter(Boolean).map(Number);
const run = (n) => !ONLY.length || ONLY.includes(n);
const SHOTS = process.env.SHOTS || '';

async function boot(browser, query, vp = { width: 800, height: 450 }, dpr = 1) {
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: dpr });
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => { page.errors.push(e.message); console.log('PAGEERROR', e.message.slice(0, 300)); });
  await page.goto(`${BASE}/?${query}`);
  await lobby(page);
  return page;
}
async function lobby(page) {
  await page.waitForFunction(() => window.RYBAK && window.__frames > 3 && RYBAK.state === 'title', null, { timeout: 300000 });
  await page.fill('#nm', 'Ступени');
  await page.evaluate(() => { RYBAK.profile.seenIntro = true; RYBAK.profile.xp = 2000000; });
  await page.click('[data-a="solo"]');
  await page.waitForFunction(() => RYBAK.state === 'lobby', null, { timeout: 60000 });
}
async function enter(page) {
  await page.evaluate(() => RYBAK.enterWorld());
  await page.waitForFunction(() => RYBAK.state === 'world', null, { timeout: 180000 });
  // на пирс, к воде и огням; время стоит (и игры, и комнаты) — кадры сравниваются между собой
  await page.evaluate(() => { const g = RYBAK; g.ui.closePanel(); g.input.locked = true; g.input.enabled = true; g.player.place(0, -24.5, 0.32); g.player.pitch = -0.08; g.vm.setVisible(false); document.querySelector('#hud').style.opacity = '0'; g.timeScale = 0.0001; const T0 = g.nowSec(); g.nowSec = () => T0; });
  // строка истории (этап 51: «Дед Матвей · по рации…») появляется через несколько секунд после входа — в одном кадре
  // она есть, в другом нет, и кадры различались ею, а не качеством
  await page.evaluate(() => document.head.insertAdjacentHTML('beforeend', '<style>#tut{display:none!important}</style>'));
}
async function frames(page, n) {
  const b = await page.evaluate(() => window.__frames);
  await page.waitForFunction(([b, n]) => window.__frames >= b + n, [b, n], { timeout: 240000 });
}
async function draw(page, n = 1) {
  for (let i = 0; i < n; i++) {
    const b = await page.evaluate(() => { window.__render = true; return window.__rendered || 0; });
    await page.waitForFunction((b) => (window.__rendered || 0) > b, b, { timeout: 400000 });
  }
}
const bad = (page) => page.evaluate(() => {
  const g = RYBAK; if (!g.gfx.post) return -1;
  const r = g.gfx.renderer, rt = g.gfx.post.scene, w = rt.width, h = rt.height;
  const buf = new Uint16Array(w * h * 4);
  r.readRenderTargetPixels(rt, 0, 0, w, h, buf);
  let n = 0;
  for (let i = 0; i < w * h; i++) for (let c = 0; c < 3; c++) if (((buf[i * 4 + c] >> 10) & 31) === 31) { n++; break; }
  return n;
});
const pix = async (page, name) => { const png = await page.screenshot(); if (SHOTS && name) require('node:fs').writeFileSync(`${SHOTS}/${name}.png`, png); return sharp(png).removeAlpha().resize(256, 144).raw().toBuffer(); };
const differ = (a, b, thr = 12) => {
  let n = 0;
  for (let i = 0; i < a.length; i += 3) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > thr) n++;
  return (n / (a.length / 3)) * 100;
};
/**
 * Ждём, пока кадр перестанет меняться (время в проверке стоит): часть моделей локации — траулер, ялики — подгружается
 * уже в игре, и кадр, снятый раньше, отличался бы от следующего ими, а не качеством.
 */
async function settle(page, name) {
  let prev = null;
  for (let i = 0, same = 0; i < 24; i++) {
    await draw(page, 1);
    const cur = await pix(page);
    same = prev && differ(cur, prev, 24) < 0.3 ? same + 1 : 0;
    prev = cur;
    if (same >= 2) return name ? pix(page, name) : cur;
  }
  throw new Error('кадр так и не успокоился');
}
const lum = (a) => { let s = 0; for (let i = 0; i < a.length; i += 3) s += a[i] * 0.3 + a[i + 1] * 0.5 + a[i + 2] * 0.2; return s / (a.length / 3); };
/** Состояние отрисовки: что включено и какие буферы заведены. */
const state = (page) => page.evaluate(() => {
  const g = RYBAK.gfx, p = g.post, W = g.water;
  return {
    q: g.quality, lite: g.lite, glow: g.glow, ultra: g.ultra, post: !!p, wscene: g.wsceneN || 0, reflK: W ? W.uReflK.value : -1, dofK: g.dofK || 0,
    ao: p ? p.final.uniforms.uAO.value : -1, atm: p ? p.final.uniforms.uAtm.value.toArray() : null, aoW: p ? p.ao.width : -1, reflW: p ? p.refl.width : -1, sceneW: p ? p.scene.width : -1, samples: p ? p.scene.samples : -1,
    shadow: RYBAK.world.sun.shadow.mapSize.x, line: RYBAK.perfLine().replace(/<br>/g, ' | ')
  };
});

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

  // ── 1. «среднее» со свечением; 2. ступенька автоподбора ──
  if (run(1)) {
    const page = await boot(browser, 'q=medium&norender&h=21.5&loc=marina&w=clear&cine=0');
    await enter(page);
    await frames(page, 3);
    await settle(page);
    const plain = await state(page);
    assert.ok(plain.q === 'medium' && !plain.lite && !plain.post, `обычное «среднее» рисуется прямо на экран: ${JSON.stringify(plain)}`);
    assert.equal(await page.evaluate(() => RYBAK.gfx.renderer.getContext().getContextAttributes().antialias), true, '«среднее» — холст со своими пробами');
    const B = await pix(page, 'medium-plain');
    assert.equal(await page.evaluate(() => RYBAK.gfx.setGlow(true)), true, 'свечение на «среднем» включается');
    await page.evaluate(() => RYBAK.gfx.shaders(RYBAK.scene, RYBAK.camera, 'medium')); // шейдеры «в буфер» — заранее, как делает игра
    await draw(page, 4);
    const lite = await state(page);
    assert.ok(lite.lite && lite.post, `со свечением кадр идёт через буфер: ${JSON.stringify(lite)}`);
    assert.ok(lite.ao === 0 && lite.atm.every((v) => v === 0) && lite.wscene === 0 && lite.dofK === 0, `без затенения, воздуха и чтения кадра водой: ${JSON.stringify(lite)}`);
    assert.ok(lite.aoW === 2 && lite.reflK === 1 && Math.abs(lite.reflW - lite.sceneW / 4) <= 1 && lite.samples === 4, `лишним буферам места не дано, отражение неба — в четверть кадра: ${JSON.stringify(lite)}`);
    // отражение неба — это купол неба и облака, а не весь мир: в кадре, где оно снимается, вызовов отрисовки чуть больше
    const sky = await page.evaluate(async () => {
      const g = RYBAK.gfx;
      const out = {};
      g.shadowsEvery = true; // тени рисуются через кадр — для сравнения двух кадров пусть будут в обоих
      for (const on of [false, true]) {
        g.skyRefl = on;
        g.reflOk = false;
        const b = window.__rendered || 0;
        window.__render = true;
        await new Promise((ok) => { const t = setInterval(() => { if ((window.__rendered || 0) > b) { clearInterval(t); ok(); } }, 30); });
        out[on ? 'on' : 'off'] = { calls: g.renderer.info.render.calls, tris: g.renderer.info.render.triangles, k: g.water.uReflK.value };
      }
      g.shadowsEvery = false;
      return out;
    });
    assert.ok(sky.off.k === 0 && sky.on.k === 1 && sky.on.calls > sky.off.calls && sky.on.calls - sky.off.calls <= 30 && sky.on.tris - sky.off.tris < 3000, `отражение неба стоит десяток вызовов, а не всю сцену: ${JSON.stringify(sky)}`);
    assert.match(lite.line, /среднее со свечением/);
    assert.equal(await bad(page), 0, 'в кадре «среднего» со свечением нет «не чисел»');
    const A = await pix(page, 'medium-glow');
    const d = differ(A, B);
    assert.ok(d > 1 && lum(A) > lum(B), `ночью огни светятся: отличается ${d.toFixed(2)} % точек, яркость ${lum(B).toFixed(1)} → ${lum(A).toFixed(1)}`);
    // рыба в руках: размытия фона на «среднем» нет и со свечением
    await page.evaluate(() => { const g = RYBAK; g.timeScale = 1; delete g.nowSec; g.fishing.startFight('shuka', 0.5, 9); g.fishing.land(); });
    await page.waitForFunction(() => RYBAK.fishing.state === 'landed' && !RYBAK.fishing.fly, null, { timeout: 60000 });
    await draw(page, 3);
    const fish = await state(page);
    assert.ok(fish.dofK === 0 && fish.lite, `с рыбой в руках размытия фона нет: ${JSON.stringify(fish)}`);
    assert.equal(await bad(page), 0, 'кадр с рыбой — без «не чисел»');
    await page.evaluate(() => { RYBAK.input.pressed.add('KeyE'); });
    await page.waitForFunction(() => RYBAK.fishing.state === 'idle', null, { timeout: 30000 });
    // автоподбор: первая ступенька вниз — убрать свечение
    // (шейдеры «прямо на экран» сначала собираются в фоне — переключение приходит чуть погодя)
    await page.evaluate(() => { const g = RYBAK; g.auto = true; g.applyTune({ refl: 0 }); });
    await page.waitForFunction(() => !RYBAK.gfx.glow && !RYBAK.tierBusy, null, { timeout: 120000 });
    const step = await page.evaluate(() => ({ glow: RYBAK.gfx.glow, post: !!RYBAK.gfx.post }));
    assert.ok(!step.glow && !step.post, `автоподбор убрал свечение: ${JSON.stringify(step)}`);
    await draw(page, 2);
    const off = await state(page);
    assert.ok(!off.lite && !off.post && off.q === 'medium', 'после этого «среднее» снова рисуется прямо на экран');
    assert.equal(page.errors.length, 0);
    console.log(`ок: «среднее» со свечением — ${d.toFixed(2)} % точек, яркость ${lum(B).toFixed(1)} → ${lum(A).toFixed(1)}; отражение неба: +${sky.on.calls - sky.off.calls} вызовов и +${sky.on.tris - sky.off.tris} треугольников; автоподбор убирает всё это первым`);
    await page.context().close();
  }
  if (run(2)) {
    const page = await boot(browser, 'q=medium&norender&h=12&loc=bay&glow=0');
    const no = await page.evaluate(() => ({ r: RYBAK.gfx.setGlow(true), lite: RYBAK.gfx.lite }));
    assert.ok(no.r === false && !no.lite, '?glow=0 — свечения на «среднем» нет');
    await page.context().close();
    const page2 = await boot(browser, 'q=medium&norender&h=12&loc=bay&glow=1');
    const yes = await page2.evaluate(() => ({ lite: RYBAK.gfx.lite, off: RYBAK.gfx.setGlow(false), still: RYBAK.gfx.lite, forced: RYBAK.gfx.glowForced }));
    assert.ok(yes.lite && yes.off === false && yes.still && yes.forced, `?glow=1 — свечение включено и не выключается: ${JSON.stringify(yes)}`);
    assert.equal(page2.errors.length, 0);
    console.log('ок: ?glow=0 и ?glow=1 работают');
    await page2.context().close();
  }

  // ── 3. подбор качества при загрузке: свечение — по замеру (цена кадра подставная) ──
  if (run(3)) {
    const page = await boot(browser, 'norender&h=12&loc=bay');
    const pick = (cost) => page.evaluate(async (cost) => {
      const g = RYBAK;
      g.perf.gpu = 'Проверочная видеокарта'; // не «программная»: иначе подбор не поднимется выше «низкого»
      g.frameCost = async () => cost[g.gfx.quality + (g.gfx.lite ? '+' : '')];
      const c = await g.calibrate(true);
      return { tier: c.tier, glow: c.glow, lite: g.gfx.lite, ms: c.ms, log: c.log.map((l) => l.join(' ')) };
    }, cost);
    const a = await pick({ high: 40, medium: 6, 'medium+': 9, low: 4 });
    assert.ok(a.tier === 'medium' && a.glow === true && a.lite && a.ms === 9, `«среднее» с запасом получает свечение: ${JSON.stringify(a)}`);
    const b = await pick({ high: 40, medium: 6, 'medium+': 14, low: 4 });
    assert.ok(b.tier === 'medium' && b.glow === false && !b.lite && b.ms === 6, `со свечением кадр не укладывается — остаёмся без него: ${JSON.stringify(b)}`);
    const c = await pick({ high: 40, medium: 10, 'medium+': 11, low: 4 });
    assert.ok(c.tier === 'medium' && c.glow === false && !c.log.some((l) => /свечением/.test(l)), `запаса нет — свечение и не пробуем: ${JSON.stringify(c)}`);
    const d = await pick({ high: 9, medium: 5, 'medium+': 6, low: 3 });
    assert.ok(d.tier === 'high' && d.glow === false && !d.lite, `«высокое» тянет — свечение «среднего» ни при чём: ${JSON.stringify(d)}`);
    // свечение пришлось убрать уже в игре (кадры просели там, а не на заставке): при следующей загрузке его не пробуем
    const e = await page.evaluate(async (cost) => {
      const g = RYBAK;
      g.frameCost = async () => cost[g.gfx.quality + (g.gfx.lite ? '+' : '')];
      const c0 = await g.calibrate(true); // «среднее» со свечением
      g.applyTune({ refl: 0 }); // автоподбор на ходу: кадры просели
      await new Promise((ok) => { const t = setInterval(() => { if (!g.tierBusy) { clearInterval(t); ok(); } }, 50); });
      const dropped = !g.gfx.glow;
      const c1 = await g.calibrate(); // следующая загрузка
      const c2 = await g.calibrate(true); // «подобрать заново»
      const line = (c) => c.log.map((l) => l.join(' ')).join('; ');
      return { was: c0.glow, dropped, again: c1.glow, log1: line(c1), forced: c2.glow, rest: !!c1.glowNoAt, clean: !c2.glowNoAt };
    }, { high: 40, medium: 6, 'medium+': 9, low: 4 });
    assert.ok(e.was === true && e.dropped && e.again === false && !/свечением/.test(e.log1) && e.rest, `убрали в игре — при загрузке не пробуем: ${JSON.stringify(e)}`);
    assert.ok(e.forced === true && e.clean, `«подобрать заново» пробует снова: ${JSON.stringify(e)}`);
    // самопроверка кадра: настоящая (два кадра лобби — обычный и со свечением) и с подставным чёрным кадром
    const f = await page.evaluate(async (cost) => {
      const g = RYBAK;
      g.frameCost = async () => cost[g.gfx.quality + (g.gfx.lite ? '+' : '')];
      g.gfx.setGlow(false);
      const plain = g.frameLook();
      g.gfx.setGlow(true);
      await g.gfx.shaders(g.scene, g.camera, 'medium');
      g.frameLook();
      const lite = g.frameLook();
      const real = g.frameLook;
      g.frameLook = function () { return this.gfx.lite ? { mean: 0, dev: 0 } : real.call(this); }; // «видеокарта» выдаёт чёрный кадр
      const c = await g.calibrate(true);
      g.frameLook = real;
      return { plain, lite, glow: c.glow, rest: !!c.glowNoAt, log: c.log.map((l) => l.join(' ')).join('; '), lite2: g.gfx.lite };
    }, { high: 40, medium: 6, 'medium+': 9, low: 4 });
    assert.ok(f.plain.mean > 20 && f.plain.dev > 8 && Math.abs(f.lite.mean - f.plain.mean) < f.plain.mean * 0.5 && f.lite.dev > f.plain.dev * 0.4, `настоящие кадры лобби, обычный и со свечением, похожи: ${JSON.stringify([f.plain, f.lite])}`);
    assert.ok(f.glow === false && !f.lite2 && f.rest && /кадр не сошёлся/.test(f.log), `чёрный кадр со свечением — остаёмся на обычном «среднем»: ${JSON.stringify(f)}`);
    assert.equal(page.errors.length, 0);
    console.log(`ок: подбор — ${a.log.join('; ')}; убранное в игре свечение при загрузке не пробуют; кадр лобби: яркость ${f.plain.mean.toFixed(0)} → ${f.lite.mean.toFixed(0)}, чёрный кадр свечение выключает`);
    await page.context().close();
  }

  // ── 4. «ультра» ──
  if (run(4)) {
    const page = await boot(browser, 'norender&h=12&loc=bay&cine=0');
    const note = () => page.evaluate(() => { const el = document.querySelector('#qnote'); return el ? el.textContent : null; });
    const pick = async (v) => { await page.evaluate(() => { if (RYBAK.ui.panel !== 'settings') RYBAK.ui.openPanel('settings'); }); await page.selectOption('select[data-set="quality"]', v); };
    await page.evaluate(() => { RYBAK.gfx.setRefl(1); RYBAK.ui.openPanel('settings'); }); // будто автоподбор убавил отражения
    const opts = await page.evaluate(() => [...document.querySelectorAll('select[data-set="quality"] option')].map((o) => o.value));
    assert.deepEqual(opts, ['auto', 'cinema', 'ultra', 'high', 'medium', 'low']);
    assert.match(await note(), /^сейчас: /, 'на «авто» под «Графикой» написано, что рисуется сейчас');
    await pick('ultra');
    await page.waitForFunction(() => RYBAK.gfx.ultra && RYBAK.gfx.quality === 'high', null, { timeout: 240000 });
    assert.match(await note(), /для мощных видеокарт/, 'подпись под «Графикой» сменилась сразу');
    assert.equal(await page.evaluate(() => RYBAK.gfx.reflLevel), 2, 'качество выбрано вручную — отражения полные, а не убавленные автоподбором');
    // пока «ультра» не отработала первые кадры и секунды, в браузере лежит отметка (см. часть 6); отработала — снята
    assert.equal(await page.evaluate(() => localStorage.getItem('rybak.ultra.try')), '1');
    await page.evaluate(() => RYBAK.ui.closePanel());
    await draw(page, 8);
    await page.waitForTimeout(3100);
    await draw(page, 1);
    assert.equal(await page.evaluate(() => localStorage.getItem('rybak.ultra.try')), null, '«ультра» отработала первые кадры — отметка снята');
    // выбор переживает перезагрузку страницы
    await page.reload();
    await lobby(page);
    const boot2 = await state(page);
    assert.ok(boot2.q === 'high' && boot2.ultra && boot2.shadow === 4096, `после перезагрузки «ультра» на месте: ${JSON.stringify(boot2)}`);
    await page.evaluate(() => RYBAK.gfx.shaders(RYBAK.scene, RYBAK.camera, 'high'));
    await enter(page);
    await page.waitForFunction(() => RYBAK.modelReady('boat-trawler'), null, { timeout: 180000 });
    const U = await settle(page, 'ultra');
    const u = await state(page);
    assert.ok(u.q === 'high' && u.ultra && u.shadow === 4096 && u.samples === 0 && u.reflW === u.sceneW && u.reflW > 4, `«ультра»: тени 4096, сглаживание во времени (этап 58; прежде — ×4), отражение в полный размер: ${JSON.stringify(u)}`);
    assert.match(u.line, /ультра/);
    assert.equal(await bad(page), 0, 'в кадре «ультра» нет «не чисел»');
    // обратно на «высокое»
    await pick('high');
    await page.waitForFunction(() => !RYBAK.gfx.ultra, null, { timeout: 60000 });
    assert.match(await note(), /сглаживание во времени/, 'у «Высокой» — подпись о сглаживании во времени (этап 58)');
    await page.evaluate(() => { RYBAK.ui.closePanel(); RYBAK.input.locked = true; });
    const H = await settle(page, 'high');
    const h = await state(page);
    // на «высоком» мир в воде отражается лучом по кадру, а зеркало снимает только небо — ему хватает четверти кадра
    assert.ok(h.q === 'high' && !h.ultra && h.shadow === 2048 && h.samples === 0 && Math.abs(h.reflW - h.sceneW / 4) <= 1 && h.wscene > 0, `обратно «высокое»: всё как было (сглаживание — во времени): ${JSON.stringify(h)}`);
    assert.equal(await bad(page), 0, 'в кадре «высокого» нет «не чисел»');
    const d = differ(U, H, 24);
    // на «высоком» мир в воде отражается лучом по кадру, на «ультра» — зеркалом: отражения чуть разные (нет водопада,
    // по-другому тают у краёв), отсюда до десятой части точек кадра с видом на воду
    assert.ok(d > 0.2 && d < 12, `«ультра» — тот же кадр, только чище: отличается ${d.toFixed(2)} % точек`);
    // с «ультра» на «авто»: добавки снимаются, ступень — та, что подобрана для этой видеокарты. Проверки идут без
    // подбора при загрузке (?norender), поэтому его итог ставим сами: «среднее» со свечением (цена кадра подставная).
    await page.evaluate(async () => {
      const g = RYBAK;
      g.perf.gpu = 'Проверочная видеокарта';
      const real = g.frameCost;
      g.frameCost = async () => ({ high: 40, medium: 6, 'medium+': 9, low: 4 })[g.gfx.quality + (g.gfx.lite ? '+' : '')];
      await g.calibrate(true);
      g.frameCost = real;
    });
    await pick('ultra');
    await page.waitForFunction(() => RYBAK.gfx.ultra && RYBAK.gfx.quality === 'high' && !RYBAK.gfx.glow, null, { timeout: 120000 });
    await pick('auto');
    await page.waitForFunction(() => !RYBAK.gfx.ultra && RYBAK.gfx.quality === 'medium', null, { timeout: 120000 });
    await page.evaluate(() => { RYBAK.ui.closePanel(); RYBAK.input.locked = true; });
    await draw(page, 3);
    const a = await state(page);
    assert.ok(a.shadow === 2048 && !a.ultra && a.lite && a.post && a.samples === 4, `на «авто» добавок «ультра» нет, а «среднее» снова со свечением: ${JSON.stringify(a)}`);
    assert.equal(await bad(page), 0, 'кадр после возврата на «авто» — без «не чисел»');
    await page.evaluate(() => RYBAK.ui.openPanel('settings'));
    assert.match(await note(), /^сейчас: средняя со свечением/, 'подпись под «Графикой» — что рисуется на «авто»');
    assert.equal(page.errors.length, 0);
    console.log(`ок: «ультра» — тени ${u.shadow}, сглаживание во времени, отражение ${u.reflW} из ${u.sceneW}; от «высокого» отличается ${d.toFixed(2)} % точек; перезагрузку переживает; на «авто» снимается`);
    await page.context().close();
  }
  if (run(5)) {
    const page = await boot(browser, 'q=ultra&norender&h=12&loc=bay');
    const st = await state(page);
    assert.ok(st.q === 'high' && st.ultra && st.shadow === 4096, `?q=ultra: ${JSON.stringify(st)}`);
    assert.match(st.line, /ультра/);
    // Точек на каждой ступени не больше потолка ступени: на экране 1920×1080 с двойной плотностью (8,3 млн точек)
    // «низкое» рисует 2,1 млн, «среднее» — 2,8, «высокое» — 3,4 (с большим запасом видеокарты — 5,6), «ультра» — все 8,3.
    const px = await page.evaluate(() => {
      Object.defineProperty(window, 'devicePixelRatio', { value: 2, configurable: true });
      const g = RYBAK.gfx;
      const q0 = g.quality;
      const m = (k) => (1920 * 1080 * k * k) / 1e6;
      const out = { u: g.pixelRatio(1920, 1080) };
      out.mu = m(out.u);
      g.ultra = false;
      out.mh = m(g.pixelRatio(1920, 1080));
      g.sharp = true;
      out.ms = m(g.pixelRatio(1920, 1080));
      g.sharp = false;
      g.quality = 'medium';
      out.mm = m(g.pixelRatio(1920, 1080));
      g.quality = 'low';
      out.ml = m(g.pixelRatio(1920, 1080));
      g.quality = q0;
      g.ultra = true;
      return out;
    });
    const near = (a, b) => Math.abs(a - b) < 0.02;
    assert.ok(px.u === 2 && near(px.mh, 3.4) && near(px.ms, 5.6) && px.mu > 8.2, `точек на «ультра» больше: ${JSON.stringify(px)}`);
    assert.ok(near(px.mm, 2.8) && near(px.ml, 2.0736), `«среднее» и «низкое» тоже под потолком (на «низком» плотность не выше 1): ${JSON.stringify(px)}`);
    assert.equal(page.errors.length, 0);
    console.log(`ок: ?q=ultra включает «ультра»; на экране 1920×1080 ×2 — низкое ${px.ml.toFixed(1)}, среднее ${px.mm.toFixed(1)}, высокое ${px.mh.toFixed(1)} (с запасом ${px.ms.toFixed(1)}), ультра ${px.mu.toFixed(1)} млн точек`);
    await page.context().close();
  }

  // ── 6. «ультра» не запирает игрока ──
  if (run(6)) {
    const page = await boot(browser, 'norender&h=12&loc=bay&cine=0');
    const saved = () => page.evaluate(() => ({ q: (JSON.parse(localStorage.getItem('rybak.settings.v1') || '{}')).quality, mark: localStorage.getItem('rybak.ultra.try'), ultra: RYBAK.gfx.ultra, tier: RYBAK.gfx.quality, toasts: document.querySelector('#toasts').textContent }));
    const ultra = async () => { await page.evaluate(() => RYBAK.ui.openPanel('settings')); await page.selectOption('select[data-set="quality"]', 'ultra'); await page.waitForFunction(() => RYBAK.gfx.ultra, null, { timeout: 240000 }); };
    // а) включили «ультра», и вкладка тут же «упала» (перезагрузка без единого кадра): дальше — «высокая»
    await ultra();
    const a0 = await saved();
    assert.ok(a0.q === 'ultra' && a0.mark === '1', `включили «ультра» — отметка поставлена: ${JSON.stringify(a0)}`);
    await page.reload();
    await page.waitForFunction(() => window.RYBAK && window.__frames > 3 && RYBAK.state === 'title', null, { timeout: 300000 });
    const a1 = await saved();
    assert.ok(a1.q === 'high' && a1.mark === null && !a1.ultra && a1.tier === 'high', `после падения — «высокая»: ${JSON.stringify(a1)}`);
    assert.match(a1.toasts, /в прошлый раз не запустилась/, 'и игроку об этом сказано');
    await lobby(page);
    // б) видеокарта сбросила картинку на «ультра»: «высокая» запомнена, игрока просят обновить страницу
    await ultra();
    await page.evaluate(() => RYBAK.ui.closePanel());
    await draw(page, 2);
    await page.evaluate(() => RYBAK.gfx.renderer.forceContextLoss());
    await page.waitForFunction(() => /Обновите страницу/.test(document.querySelector('#toasts').textContent), null, { timeout: 30000 });
    const b1 = await saved();
    assert.ok(b1.q === 'high' && b1.mark === null, `картинка пропала на «ультра» — запомнена «высокая»: ${JSON.stringify(b1)}`);
    assert.match(b1.toasts, /«Ультра» оказалась видеокарте не по силам/);
    assert.ok(await page.evaluate(() => !!document.querySelector('#toasts .keep button')), 'в сообщении есть кнопка «Обновить»');
    await draw(page, 2); // кадры, пока картинки нет, не рисуются и ничего не роняют
    // картинка вернулась: сообщение убрано, игра рисует дальше — уже на «высокой»
    await page.evaluate(() => RYBAK.gfx.renderer.forceContextRestore());
    await page.waitForFunction(() => RYBAK.lostCtx === false && !RYBAK.gfx.lost && !document.querySelector('#toasts .keep'), null, { timeout: 30000 });
    const said = await page.evaluate(() => document.querySelector('#toasts').textContent); // сообщение живёт семь секунд — читаем сразу
    await draw(page, 3);
    const back = await page.evaluate(() => ({ ultra: RYBAK.gfx.ultra, q: RYBAK.gfx.quality, shadow: RYBAK.world.sun.shadow.mapSize.x, look: RYBAK.frameLook() }));
    assert.ok(!back.ultra && back.q === 'high' && back.shadow === 2048 && /включена «Высокая»/.test(said), `картинка вернулась — играем на «высокой»: ${JSON.stringify(back)} «${said}»`);
    assert.ok(back.look.mean > 20 && back.look.dev > 5, `и на экране снова картинка, а не пустота: ${JSON.stringify(back.look)}`);
    await page.reload();
    await page.waitForFunction(() => window.RYBAK && window.__frames > 3 && RYBAK.state === 'title', null, { timeout: 300000 });
    const b2 = await saved();
    assert.ok(b2.q === 'high' && !b2.ultra && b2.tier === 'high' && !/не запустилась/.test(b2.toasts), `после обновления — «высокая», без лишних слов: ${JSON.stringify(b2)}`);
    // в) обычное дело: видеопроцесс браузера перезапустился, картинка пропала и через полсекунды вернулась сама —
    //    игра идёт дальше без сообщений (так было и до этой страховки: three.js всё отдаёт видеокарте заново)
    await lobby(page);
    await draw(page, 3);
    const was = await page.evaluate(() => RYBAK.frameLook());
    await page.evaluate(() => { const r = RYBAK.gfx.renderer; r.forceContextLoss(); setTimeout(() => r.forceContextRestore(), 500); });
    await page.waitForFunction(() => RYBAK.lostCtx === false && !RYBAK.gfx.lost, null, { timeout: 30000 });
    await page.waitForTimeout(3300);
    await draw(page, 3);
    const now = await page.evaluate(() => ({ look: RYBAK.frameLook(), keep: !!document.querySelector('#toasts .keep'), toasts: document.querySelector('#toasts').textContent, q: RYBAK.gfx.quality }));
    assert.ok(!now.keep && !/сбросила|не по силам/.test(now.toasts) && now.q === 'high', `картинка вернулась сама — сообщений нет: ${JSON.stringify(now)}`);
    assert.ok(Math.abs(now.look.mean - was.mean) < was.mean * 0.3 && now.look.dev > was.dev * 0.5, `и кадр тот же, что до пропажи: ${JSON.stringify([was, now.look])}`);
    assert.equal(page.errors.length, 0);
    console.log(`ок: «ультра» не запирает игрока — после падения и после пропажи картинки включается «высокая»; картинка вернулась сама — игра идёт дальше (яркость кадра ${was.mean.toFixed(0)} → ${now.look.mean.toFixed(0)})`);
    await page.context().close();
  }

  // ── 7. «Кино» ──
  if (run(7)) {
    const page = await boot(browser, 'q=cinema&norender&h=11&loc=bay&w=clear');
    await enter(page);
    await page.evaluate(() => { const g = RYBAK; g.world.setWeather({ cover: 0.35, rain: 0, fog: 0, storm: 0, wind: 0.3 }, 0); g.player.place(0, -24.5, 0); g.player.yaw = 0.3; g.player.pitch = 0.12; });
    await settle(page, 'cinema');
    const k = await page.evaluate(() => {
      const g = RYBAK.gfx, p = g.post, w = RYBAK.world;
      const late = [RYBAK.vm.root, RYBAK.fishing.line.line, w.rain.mesh];
      let notLate = 0;
      for (const o of late) o.traverse((c) => { if (c.isMesh || c.isLine) if (c.layers.mask !== 1 << 7) notLate++; });
      return { cinema: g.cinema, ultra: g.ultra, samples: p.scene.samples, taa: p.taa.map((t) => t.width), sceneW: p.scene.width, prevOk: g.prevOk, jit: g.jitN, notLate, cam7: RYBAK.camera.layers.isEnabled(7),
        clouds: !!g.cloudVol && g.cloudVol.rt.width, cards: w.clouds.visible, grain: p.final.uniforms.uGrain.value.x, aa: p.final.uniforms.uAA.value, line: RYBAK.perfLine().replace(/<br>/g, ' | ') };
    });
    assert.ok(k.cinema && k.ultra && k.samples === 0 && k.taa[0] === k.sceneW && k.taa[1] === k.sceneW && k.prevOk && k.jit > 0, `«Кино»: сглаживание во времени, буферы прошлого в размер кадра: ${JSON.stringify(k)}`);
    assert.ok(k.notLate === 0 && k.cam7, `руки с удочкой, леска и дождь — на слое «поздних», камера его видит: ${JSON.stringify(k)}`);
    assert.ok(k.clouds > 2 && k.cards && k.grain > 0 && k.aa === 1, `объёмные облака, облака-картинки вне прохода кадра видны (для зеркала), зерно, кромки рук сглаживает итоговый проход: ${JSON.stringify(k)}`);
    assert.match(k.line, /кино/);
    assert.equal(await bad(page), 0, 'в кадре «Кино» нет «не чисел»');
    // мерцание: камера стоит, время стоит — со сглаживанием во времени соседние кадры почти одинаковы, без накопления
    // (прошлое каждый кадр сброшено) кромки дрожат вместе со сдвигом камеры
    const flick = await page.evaluate(() => {
      const g = RYBAK, gfx = g.gfx, gl = gfx.renderer.getContext(), p = gfx.post;
      const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
      gfx.grainOff = true;
      const grab = () => { gfx.render(g.scene, g.camera, g.world.exposure); const px = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
      const run = (fresh) => { let prev = null, sum = 0, n = 0; for (let i = 0; i < 14; i++) { if (fresh) p.taaFresh = true; const f = grab(); if (prev && i >= 8) { let s = 0; for (let k = 0; k < f.length; k += 16) s += Math.abs(f[k] - prev[k]) + Math.abs(f[k + 1] - prev[k + 1]) + Math.abs(f[k + 2] - prev[k + 2]); sum += s / (f.length / 16); n++; } prev = f; } return sum / n; };
      const out = { fresh: run(true), taa: run(false) };
      gfx.grainOff = false;
      return out;
    });
    assert.ok(flick.taa < flick.fresh * 0.5 && flick.taa < 2.5, `сглаживание во времени гасит мерцание: ${JSON.stringify(flick)}`);
    // на «ультра» — без добавок «Кино»: ни размытия в движении, ни зерна; сглаживание во времени и объёмные облака —
    // как у «Высокой» (этап 58), облака — в шестую долю кадра
    await page.evaluate(() => { RYBAK.setCinema(false); });
    await draw(page, 3);
    const u = await page.evaluate(() => { const g = RYBAK.gfx, p = g.post; return { cinema: g.cinema, ultra: g.ultra, taa: p.taa[0].width, mb: p.mb.width, sceneW: p.scene.width, grain: p.final.uniforms.uGrain.value.x, cloudW: g.cloudVol ? g.cloudVol.rt.width : 0 }; });
    assert.ok(!u.cinema && u.ultra && u.taa === u.sceneW && u.mb <= 4 && u.grain === 0 && Math.abs(u.cloudW - Math.round(u.sceneW / 6)) <= 1, `«Кино» выключено — «ультра» со сглаживанием во времени, без размытия и зерна: ${JSON.stringify(u)}`);
    assert.equal(await bad(page), 0);
    assert.equal(page.errors.length, 0);
    console.log(`ок: «Кино» — сглаживание во времени (мерцание ${flick.fresh.toFixed(2)} → ${flick.taa.toFixed(2)}), облака ${k.clouds}×…, поздних на своём слое ${k.notLate === 0 ? 'все' : 'не все'}`);
    await page.context().close();
  }

  // ── 8. «Запас кадра»: кадр мельче экрана растягивает свой проход по кромкам (EASU), отскок света ──
  if (run(8)) {
    // экран 1920×1080 с двойной плотностью (как 4K): «высокое» рисует 3,4 млн точек, холст — 3840×2160. Без
    // сглаживания во времени (?htaa=0): оно копит кадры, и кромки зависели бы от того, сколько кадров успело накопиться
    const page = await boot(browser, 'q=high&norender&h=11&loc=bay&w=clear&htaa=0', { width: 1920, height: 1080 }, 2);
    await enter(page);
    await page.evaluate(() => { const g = RYBAK; g.player.place(0, -24.5, 3.03); g.player.yaw = 3.03; g.player.pitch = -0.05; });
    const up = await settle(page, 'up-easu');
    const s1 = await page.evaluate(() => {
      const g = RYBAK.gfx, r = g.renderer, p = g.post;
      return { upK: +g.upK.toFixed(3), rw: g.rw, rh: g.rh, cw: r.domElement.width, ch: r.domElement.height, fin: [p.fin.width, p.fin.height], scene: [p.scene.width, p.scene.height], bounce: [p.bounce.width, p.bounce.height], bK: p.final.uniforms.uBounce.value, sharp: p.final.uniforms.uSharp.value, line: RYBAK.perfLine().replace(/<br>/g, ' | '), aa: r.getContext().getContextAttributes().antialias, canvasAA: g.canvasAA };
    });
    assert.ok(s1.aa === false && s1.canvasAA === false, `?q=high — холст без своих проб (сглаживает итоговый проход): ${JSON.stringify(s1)}`);
    assert.ok(s1.upK > 1.4 && s1.cw === 3840 && s1.ch === 2160 && s1.rw * s1.rh < 3.5e6 && s1.fin[0] === s1.rw && s1.scene[0] === s1.rw, `кадр 3,4 млн точек, холст — во весь экран, растяжка своим проходом: ${JSON.stringify(s1)}`);
    assert.ok(s1.bK > 0 && s1.bounce[0] === Math.round(s1.rw / 8) && s1.sharp >= 0.25, `отскок света в восьмую долю кадра, резкость перед растяжкой: ${JSON.stringify(s1)}`);
    assert.match(s1.line, /→ 3840×2160/);
    assert.equal(await bad(page), 0, 'в кадре нет «не чисел»');
    // та же картинка, только растянутая браузером: яркость и цвет те же (тональная кривая и sRGB — и в буфер перед
    // растяжкой), а кромки у своего прохода чётче
    const full = async () => sharp(await page.screenshot()).removeAlpha().greyscale().raw().toBuffer({ resolveWithObject: true });
    const edge = ({ data, info }) => { let s = 0, n = 0; const W = info.width; for (let y = 200; y < info.height - 200; y += 2) for (let x = 200; x < W - 200; x += 2) { const i = y * W + x; s += Math.abs(4 * data[i] - data[i - 1] - data[i + 1] - data[i - W] - data[i + W]); n++; } return s / n; };
    const eUp = edge(await full());
    await page.evaluate(() => { const g = RYBAK.gfx; g.upOff = true; g.bounceOff = true; g.w = 0; g.resize(); });
    const plain = await settle(page, 'up-browser');
    const ePlain = edge(await full());
    const s2 = await page.evaluate(() => { const g = RYBAK.gfx, r = g.renderer; return { upK: g.upK, cw: r.domElement.width }; });
    assert.ok(s2.upK === 1 && s2.cw < 3840, `?up=0 — холст в размер кадра, растягивает браузер: ${JSON.stringify(s2)}`);
    const dl = Math.abs(lum(up) - lum(plain));
    assert.ok(dl < 4 && differ(up, plain, 40) < 6, `тот же кадр: яркость ${lum(up).toFixed(1)} и ${lum(plain).toFixed(1)}, отличий ${differ(up, plain, 40).toFixed(2)} %`);
    assert.ok(eUp > ePlain * 1.1, `кромки чётче, чем у растяжки браузером: ${eUp.toFixed(2)} против ${ePlain.toFixed(2)}`);
    // в «Кино» холст — в размер кадра (видео повтора пишется с него); растяжки нет
    await page.evaluate(() => { const g = RYBAK.gfx; g.upOff = false; g.bounceOff = false; RYBAK.setCinema(true); });
    await draw(page, 3);
    const s3 = await page.evaluate(() => { const g = RYBAK.gfx, r = g.renderer; return { cinema: g.cinema, upK: g.upK, cw: r.domElement.width, rw: g.rw }; });
    assert.ok(s3.cinema && s3.upK === 1 && s3.cw === s3.rw, `«Кино» без растяжки: ${JSON.stringify(s3)}`);
    assert.equal(await bad(page), 0);
    assert.equal(page.errors.length, 0);
    console.log(`ок: запас кадра — кадр ${s1.rw}×${s1.rh} → холст ${s1.cw}×${s1.ch}, кромки ${ePlain.toFixed(2)} → ${eUp.toFixed(2)}, яркость та же (±${dl.toFixed(1)}), отскок света ×${s1.bK}`);
    await page.context().close();
  }

  // ── 9. Своё тело от первого лица (заново после этапа 48): кости не сжимаются, голову, шею и руки прячет шейдер ──
  if (run(9)) {
    // без сглаживания во времени (?htaa=0, этап 58): тело то прячется, то видно — кадр со сглаживанием догонял бы это
    // несколько кадров, и счёт точек тела мерил бы прошлое, а не шейдер
    const page = await boot(browser, 'q=high&norender&h=11&loc=bay&w=clear&htaa=0', { width: 800, height: 450 });
    await enter(page);
    await page.waitForFunction(() => !!RYBAK.meChar.hero, null, { timeout: 120000 });
    await page.evaluate(() => { const g = RYBAK; g.player.place(-2, 9, 0.6); g.player.yaw = 0.6; g.player.pitch = -1.35; g.vm.setVisible(true); });
    const on = await settle(page, 'fp-body');
    const s1 = await page.evaluate(() => {
      const g = RYBAK, h = g.meChar.hero, B = h.bones;
      let layers = 0, shadow = 0, n = 0, cut = 0, legs = 0;
      g.meChar.group.traverse((o) => { if (o.isMesh) { n++; if (o.layers.mask === 2) layers++; if (o.castShadow) shadow++; } });
      h.model.traverse((o) => {
        if (!o.isMesh || !o.skeleton) return;
        const v = o.material.userData.fpMask.value, f = (b) => { const i = o.skeleton.bones.indexOf(b); return i < 0 ? -1 : v[i >> 2].getComponent(i & 3); };
        cut += f(B.aL) + f(B.aR) + f(B.head);
        legs += f(B.hips) + f(B.lL) + f(B.lR) + f(B.spine);
      });
      return { on: g.fpBodyOn, fp: h.fp ? h.fp.length : 0, w: h.fp ? h.fp.every((u) => u.w > 0) : false, scales: ['neck', 'head', 'aL', 'aR'].filter((k) => B[k]).map((k) => B[k].scale.x), layers, n, shadow, cut, legs };
    });
    assert.ok(s1.on && s1.fp > 0 && s1.w, `своё тело включено, у материалов героя свои числа: ${JSON.stringify(s1)}`);
    assert.ok(s1.scales.every((x) => x === 1), `кости шеи, головы и рук не сжаты: ${JSON.stringify(s1.scales)}`);
    assert.ok(s1.cut >= 3 && s1.legs === 0, `в шейдере прячутся руки и голова, но не таз, спина и ноги: ${JSON.stringify(s1)}`);
    assert.ok(s1.layers === s1.n && s1.shadow === 0, `тело только для своей камеры и без тени: ${JSON.stringify(s1)}`);
    assert.equal(await bad(page), 0, 'в кадре нет «не чисел»');
    // на бегу у глаз нет кусков тела (его жалобы 3 декабря). Меряем по пикселям: кадр с телом и тот же кадр без него
    // (время стоит). Счёт точек тела в кадре этих кусков не видел: это края треугольников у самых глаз, их углы — вне
    // кадра. Первая правка (корпус прямо, руки висят) помогла при угле обзора по умолчанию, но при широком (90°) и
    // взгляде чуть вниз у нижней кромки оставались рваные края ворота, плеч и бороды. Теперь тело видно, только когда
    // смотрят себе под ноги, и не на бегу
    // кадр с телом, без него и снова с ним: считаются точки, где кадр с телом стоит (вода и прочее живое — нет),
    // а без тела другой
    // ветер в одежде (этап 64) идёт по часам, как флаги, а не по времени игры, — на замер он стихает, иначе рябь
    // на ткани между кадрами A и C выкидывала бы точки тела из счёта
    const bodyPx = async () => {
      const grab = async () => (await sharp(await page.screenshot()).removeAlpha().raw().toBuffer({ resolveWithObject: true })).data;
      await page.evaluate(() => { RYBAK.timeScale = 0; RYBAK.__w0 = RYBAK.windDemo; RYBAK.windDemo = 0; });
      await draw(page, 3);
      const A = await grab();
      await page.evaluate(() => { RYBAK.meChar.hero.model.visible = false; });
      await draw(page, 3);
      const B = await grab();
      await page.evaluate(() => { RYBAK.meChar.hero.model.visible = true; });
      await draw(page, 3);
      const C = await grab();
      await page.evaluate(() => { RYBAK.timeScale = 1; RYBAK.windDemo = RYBAK.__w0; });
      const d = (P, Q, i) => Math.abs(P[i] - Q[i]) + Math.abs(P[i + 1] - Q[i + 1]) + Math.abs(P[i + 2] - Q[i + 2]);
      let n = 0;
      for (let i = 0; i < A.length; i += 3) if (d(A, B, i) > 60 && d(A, C, i) < 24) n++;
      return +((100 * n) / (A.length / 3)).toFixed(2); // доля кадра, %
    };
    // угол обзора — как ползунком в настройках
    const setFov = (v) =>
      page.evaluate((v) => {
        const el = document.createElement('input');
        el.type = 'range';
        el.min = '50';
        el.max = '90';
        el.value = String(v);
        el.dataset.set = 'fov';
        RYBAK.ui.screen.appendChild(el);
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.remove();
      }, v);
    const sprint = async (pitch) => {
      await page.evaluate((pitch) => { const g = RYBAK; g.timeScale = 1; g.player.place(0.4, -6, 0); g.player.yaw = 0; g.player.pitch = pitch; g.input.locked = true; g.input.enabled = true; g.input.keys.add('KeyW'); g.input.keys.add('ShiftLeft'); }, pitch);
      await frames(page, 30);
      await page.evaluate((pitch) => { RYBAK.player.pitch = pitch; }, pitch);
      const speed = await page.evaluate(() => RYBAK.player.speed);
      const px = await bodyPx();
      await page.evaluate(() => { const g = RYBAK; g.input.keys.delete('KeyW'); g.input.keys.delete('ShiftLeft'); });
      return { px, speed };
    };
    // как после входа в мир: вниз ещё не смотрели (в первой сборке с порогом тело тогда оставалось видно — visible
    // было undefined, а three.js прячет только при false)
    await page.evaluate(() => { delete RYBAK.fpSteep; });
    const r62 = await sprint(-0.1);
    assert.equal(await page.evaluate(() => RYBAK.meChar.group.visible), false, 'на бегу тело спрятано (visible === false)');
    assert.ok(r62.speed > 6 && r62.px < 0.2, `на бегу у глаз нет кусков тела: скорость ${r62.speed.toFixed(1)} м/с, тело — ${r62.px} % кадра`);
    await setFov(90);
    const r90 = [];
    for (const pitch of [-0.35, -0.6]) r90.push((await sprint(pitch)).px);
    assert.ok(Math.max(...r90) < 0.2, `угол обзора 90°, бег, взгляд чуть вниз — кусков тела в кадре нет: ${r90.join(', ')} % кадра`);
    // стоя и глядя не круто вниз — тоже (там от тела в кадр попадали только ворот и ремни у кромки)
    await page.evaluate(() => { const g = RYBAK; g.player.place(-2, 9, 0.6); g.player.yaw = 0.6; g.player.pitch = -0.4; g.player.speed = 0; });
    await draw(page, 3);
    const st = await bodyPx();
    assert.ok(st < 0.2, `угол обзора 90°, стоя, взгляд чуть вниз — кусков тела нет: ${st} % кадра`);
    // а глядя круто вниз тело на месте: ноги, грудь, плечи по краям
    await page.evaluate(() => { const g = RYBAK; g.player.pitch = -1.35; g.player.speed = 0; });
    await draw(page, 3);
    const down = await bodyPx();
    assert.ok(down > 3, `глядя круто вниз своё тело видно: ${down} % кадра`);
    await setFov(62);
    await page.evaluate(() => { RYBAK.timeScale = 0.0001; });
    console.log(`  своё тело: на бегу (угол 62°) — ${r62.px} % кадра, на бегу при 90° — ${r90.join(' / ')} %, стоя чуть вниз — ${st} %, круто вниз — ${down} %`);
    // в кадре «со стороны» (фото, кино) — тело целое: числа выключены
    await page.evaluate(() => { RYBAK.selfOn = true; });
    await draw(page, 2);
    const s2 = await page.evaluate(() => ({ on: RYBAK.fpBodyOn, w: RYBAK.meChar.hero.fp.some((u) => u.w !== 0) }));
    assert.ok(!s2.on && !s2.w, `со стороны своё тело не режется: ${JSON.stringify(s2)}`);
    assert.equal(page.errors.length, 0);
    await page.context().close();
    // тот же вид с ?body=0: глядя вниз, без своего тела низ кадра заметно другой
    const p0 = await boot(browser, 'q=high&norender&h=11&loc=bay&w=clear&body=0&htaa=0', { width: 800, height: 450 });
    await enter(p0);
    await p0.waitForFunction(() => !!RYBAK.meChar.hero, null, { timeout: 120000 });
    await p0.evaluate(() => { const g = RYBAK; g.player.place(-2, 9, 0.6); g.player.yaw = 0.6; g.player.pitch = -1.35; g.vm.setVisible(true); });
    const off = await settle(p0, 'fp-nobody');
    const s3 = await p0.evaluate(() => ({ on: RYBAK.fpBodyOn, vis: RYBAK.meChar.group.visible }));
    assert.ok(!s3.on && !s3.vis, `?body=0 — без своего тела: ${JSON.stringify(s3)}`);
    const d = differ(on, off, 30);
    assert.ok(d > 2, `глядя вниз, своё тело в кадре: отличий от кадра без него ${d.toFixed(1)} %`);
    await p0.context().close();
    console.log(`ок: своё тело — материалов героя со своими числами: ${s1.fp}, кости целые, руки и голова спрятаны шейдером; на бегу у глаз ни кусков плеч, ни рукавов; глядя вниз, тело в кадре (${d.toFixed(1)} % точек)`);
  }

  // ── 10. Магазин в лавке: дверь, зал с товаром, «витрина в 3D» ──
  if (run(10)) {
    const page = await boot(browser, 'q=medium&norender&h=12&loc=bay&w=clear', { width: 960, height: 540 });
    // в мир — со своим ходом времени (enter() его останавливает: там сравнивают кадры, а здесь игрок ходит)
    await page.evaluate(() => RYBAK.enterWorld());
    await page.waitForFunction(() => RYBAK.state === 'world', null, { timeout: 180000 });
    await page.evaluate(() => { const g = RYBAK; g.ui.closePanel(); g.input.locked = true; g.input.enabled = true; });
    // весь товар рынка — в зале, у каждой вещи ценник
    const s0 = await page.evaluate(() => {
      const sh = RYBAK.world.scenery.shop;
      return sh.state();
    });
    assert.ok(s0.slots === s0.ids && s0.ids >= 76 && s0.tags >= s0.ids, `в зале весь товар и ценники: ${JSON.stringify(s0)}`);
    // в дверь — шагом с причала: дверь открывается, игрок входит в зал
    await page.evaluate(() => { const g = RYBAK; g.player.place(-11.7, 7.6, Math.PI); g.player.yaw = Math.PI; g.player.pitch = -0.05; g.input.keys.add('KeyW'); });
    await page.waitForFunction(() => RYBAK.player.z > 12.4 || (window.__frames || 0) > 1e9, null, { timeout: 60000 }).catch(() => null);
    const walk = await page.evaluate(() => { const g = RYBAK; g.input.keys.delete('KeyW'); return { x: +g.player.x.toFixed(2), z: +g.player.z.toFixed(2), door: g.world.scenery.shop.door.open }; });
    assert.ok(walk.z > 12.4 && walk.door, `через дверь — в зал, дверь открыта: ${JSON.stringify(walk)}`);
    // в стены не пройти: идём на запад, в щит с приманками
    await page.evaluate(() => { const g = RYBAK; g.player.yaw = Math.PI / 2; g.input.keys.add('KeyW'); });
    await frames(page, 90);
    const wall = await page.evaluate(() => { const g = RYBAK; g.input.keys.delete('KeyW'); return +g.player.x.toFixed(2); });
    assert.ok(wall > -12.2 && wall < -11.9, `западная стена держит: x = ${wall}`);
    // смотрим на катушку на прилавке: подсказка с ценой; выстрел в лавке не забрасывает, а открывает «витрину»
    await page.evaluate(() => { const g = RYBAK; g.player.place(-10.4, 11.75, 0); g.player.yaw = 0; g.player.pitch = -0.85; });
    await draw(page, 3);
    // продавец ходит по залу и может встать между глазом и катушкой (он заслоняет вещи — так и задумано): ждём, пока
    // отойдёт. Прежде проверка здесь иногда падала — и на сборке этапа 63 (раз из трёх)
    await page.waitForFunction(() => RYBAK.shopLook && RYBAK.shopLook.id === 'reel2', null, { timeout: 20000 }).catch(() => null);
    await draw(page, 1);
    const look = await page.evaluate(() => { const g = RYBAK, v = g.vendorAI; return { id: g.shopLook && g.shopLook.id, prompt: document.querySelector('#prompt').textContent, stow: g.vm.p.oy, fish: g.fishing.state, vendor: v.mode + ' ' + v.x.toFixed(2) + ',' + v.z.toFixed(2) }; });
    assert.ok(look.id === 'reel2' && /380/.test(look.prompt) && look.stow < -0.3, `взгляд на катушку — подсказка с ценой, удочка опущена: ${JSON.stringify(look)}`);
    await page.evaluate(() => { const g = RYBAK; g.input.pressed.add('Primary'); g.input.primary = true; });
    await draw(page, 4);
    const ins = await page.evaluate(() => { const g = RYBAK; g.input.primary = false; return { panel: g.ui.panel, st: g.inspect.state(), fish: g.fishing.state }; });
    assert.ok(ins.panel === 'inspect' && ins.st && ins.st.id === 'reel2' && ins.st.meshes > 0 && ins.fish === 'idle', `«витрина в 3D» открыта, заброса нет: ${JSON.stringify(ins)}`);
    // купить из «витрины»: E; ценник в зале — «ЕСТЬ» или «ВЫБРАНО»
    await page.evaluate(() => { RYBAK.profile.coins = 5000; RYBAK.ui.inspAt = 0; });
    await page.keyboard.press('KeyE');
    await draw(page, 2);
    const buyR = await page.evaluate(() => { const g = RYBAK; const t = g.world.scenery.shop.tags.find((q) => q.id === 'reel2'); return { own: !!g.profile.owned.reel2, coins: g.profile.coins, tag: t && t.key }; });
    assert.ok(buyR.own && buyR.coins === 5000 - 380 && /^(own|eq)$/.test(buyR.tag), `куплено из «витрины», ценник сменился (купленное сразу берётся в руки): ${JSON.stringify(buyR)}`);
    // соседняя вещь стрелкой; Esc — обратно в игру
    await page.keyboard.press('ArrowRight');
    await draw(page, 2);
    const nx = await page.evaluate(() => RYBAK.inspect.state().id);
    assert.equal(nx, 'reel3', 'стрелка — следующая катушка');
    await page.keyboard.press('Escape');
    await draw(page, 2);
    const back = await page.evaluate(() => ({ panel: RYBAK.ui.panel, on: RYBAK.inspect.on }));
    assert.ok(!back.panel && !back.on, `Esc — в игру: ${JSON.stringify(back)}`);
    // окно рынка: у вещи кнопка «В 3D», из «витрины» Esc возвращает в окно на ту же вещь
    await page.evaluate(() => { RYBAK.player.place(-5.6, 12.8, Math.PI / 2); RYBAK.ui.openPanel('shop'); });
    await page.click('[data-a="cat"][data-id="lure"]');
    await page.click('[data-a="see3d"]');
    await draw(page, 3);
    const mk = await page.evaluate(() => ({ panel: RYBAK.ui.panel, back: RYBAK.ui.popts.back, st: RYBAK.inspect.state() }));
    assert.ok(mk.panel === 'inspect' && mk.back === 'shop' && mk.st && ['spoon', 'spinner', 'wobbler', 'jig', 'goldspoon', 'popper', 'legendlure'].includes(mk.st.id), `из окна рынка — «витрина в 3D»: ${JSON.stringify(mk)}`);
    await page.keyboard.press('Escape');
    const mk2 = await page.evaluate(() => [RYBAK.ui.panel, RYBAK.ui.tk.sel]);
    assert.ok(mk2[0] === 'shop' && mk2[1] === mk.st.id, `Esc — обратно в окно рынка на ту же вещь: ${JSON.stringify(mk2)}`);
    assert.equal(await page.evaluate(() => RYBAK.ui.closePanel() || 0), 0);
    assert.equal(page.errors.length, 0);
    await page.context().close();
    console.log(`ок: магазин — ${s0.ids} вещей в зале, через дверь в зал, стены держат; взгляд — цена, выстрел — «витрина в 3D», покупка из неё; из окна рынка — «В 3D»`);
  }

  // ── 11. Продавец выходит в зал: служебная дверь, показывает товар, возвращается за прилавок ──
  if (run(11)) {
    const page = await boot(browser, 'q=medium&norender&h=12&loc=bay&w=clear', { width: 960, height: 540 });
    await page.evaluate(() => RYBAK.enterWorld());
    await page.waitForFunction(() => RYBAK.state === 'world', null, { timeout: 180000 });
    await page.evaluate(() => { const g = RYBAK; g.ui.closePanel(); g.input.locked = true; g.input.enabled = true; g.profile.coins = 40; });
    const vs = () => page.evaluate(() => ({ ...RYBAK.vendorAI.state(), door: +RYBAK.world.scenery.shop.vdoor.a.toFixed(2) }));
    // пока зал пуст — у окна прилавка, служебная дверь закрыта
    const s0 = await vs();
    assert.ok(s0.mode === 'win' && s0.x === -8.35 && s0.door < 0.01, `у окна прилавка: ${JSON.stringify(s0)}`);
    // зашёл покупатель — продавец открывает дверь за спиной, выходит в зал и здоровается
    await page.evaluate(() => { const g = RYBAK; g.player.place(-11.2, 13.4, 0); g.player.yaw = Math.PI / 2; g.player.pitch = -0.1; });
    await page.waitForFunction(() => RYBAK.world.scenery.shop.vdoor.a > 0.8, null, { timeout: 60000 });
    await page.waitForFunction(() => RYBAK.vendorAI.mode === 'hall' && /Добро пожаловать/.test(RYBAK.vendorAI.say), null, { timeout: 60000 });
    await draw(page, 2);
    const s1 = await vs();
    const tag1 = await page.evaluate(() => [...document.querySelectorAll('#tags .tag')].map((e) => e.textContent).find((t) => /Торговец/.test(t)) || '');
    assert.ok(s1.x < -9.6 && /Добро пожаловать/.test(tag1), `вышел в зал, поздоровался (облачко над головой): ${JSON.stringify(s1)} · ${tag1}`);
    await page.waitForFunction(() => RYBAK.world.scenery.shop.vdoor.a < 0.05, null, { timeout: 30000 });
    // засмотрелся на удочку — продавец идёт к стойке, берёт её в руки и рассказывает: что это, чем хороша, почём
    await page.evaluate(() => { const g = RYBAK; g.player.place(-10.75, 13.55, Math.PI); g.player.yaw = Math.PI; g.player.pitch = -0.3; });
    await draw(page, 3);
    const want = await page.evaluate(() => RYBAK.shopLook && RYBAK.shopLook.id);
    assert.ok(/^rod\d+$/.test(want || ''), `смотрим на удочку: ${want}`);
    await page.waitForFunction((id) => { const s = RYBAK.vendorAI.state(); return s.show && s.show.id === id && s.show.phase === 'talk' && s.held && s.held.on; }, want, { timeout: 90000 });
    const s2 = await vs();
    const name = await page.evaluate((id) => RYBAK.vendorAI.sh.lines.join(' | ') + ' || ' + id, want);
    assert.ok(s2.held.kind === 'long' && s2.show.looked && /Приглянулось|Глаз намётан|Хороший выбор/.test(s2.say), `удочка в руках, рассказывает о ней: ${JSON.stringify(s2)}`);
    assert.ok(/монет/.test(name) && name.split(' | ').length === 3, `три реплики — название, описание, цена: ${name}`);
    // не загораживает: кто смотрит на продавца, смотрит на него, а не на витрину у него за спиной
    const occ = await page.evaluate(() => { const g = RYBAK; const va = g.vendorAI; const yaw = Math.atan2(-(va.x - g.player.x), -(va.z - g.player.z)); g.player.yaw = yaw; g.player.pitch = -0.05; return null; });
    await draw(page, 3);
    const behind = await page.evaluate(() => RYBAK.shopLook && RYBAK.shopLook.id);
    assert.ok(!behind, `взгляд на продавца — не на вещь за ним: ${behind} ${occ}`);
    // купил ту вещь, о которой рассказывали, — радуется
    await page.evaluate((id) => { const g = RYBAK; g.profile.coins = 2000000; g.buy(id); }, want);
    await page.waitForFunction(() => /Отличная покупка|Носи на здоровье|С обновкой/.test(RYBAK.vendorAI.say), null, { timeout: 15000 });
    // вернул вещь на место (в руке пусто), показывает дальше — сам советует
    await page.waitForFunction((id) => { const s = RYBAK.vendorAI.state(); return s.show && s.show.id !== id; }, want, { timeout: 90000 });
    const s3 = await vs();
    assert.ok(!s3.held || s3.held.id === s3.show.id, `вещь вернул на место: ${JSON.stringify(s3)}`);
    // покупатель ушёл — продавец возвращается за прилавок, дверь за ним закрывается
    await page.evaluate(() => { const g = RYBAK; g.player.place(-11.7, 8.6, 0); });
    await page.waitForFunction(() => RYBAK.vendorAI.mode === 'win' && RYBAK.world.scenery.shop.vdoor.a < 0.02, null, { timeout: 90000 });
    const s4 = await vs();
    const vpos = await page.evaluate(() => { const p = RYBAK.vendor.group.position; return [+p.x.toFixed(2), +p.z.toFixed(2), +RYBAK.vendor.group.rotation.y.toFixed(2)]; });
    assert.ok(s4.mode === 'win' && !s4.held && vpos[0] === -8.35 && vpos[1] === 12.9 && Math.abs(vpos[2] - Math.PI / 2) < 0.01, `снова у окна: ${JSON.stringify(s4)} ${vpos}`);
    // снова зашёл, а потом открыл рынок у окна прилавка — продавец спешит туда
    await page.evaluate(() => { const g = RYBAK; g.player.place(-11.2, 13.4, 0); });
    await page.waitForFunction(() => RYBAK.vendorAI.mode !== 'win' && RYBAK.vendorAI.x < -9.5, null, { timeout: 60000 });
    await page.evaluate(() => { const g = RYBAK; g.player.place(-5.6, 12.8, Math.PI / 2); g.ui.openPanel('sell'); });
    await page.waitForFunction(() => RYBAK.vendorAI.goal === 'win' || RYBAK.vendorAI.mode === 'win', null, { timeout: 15000 });
    const say5 = await page.evaluate(() => RYBAK.vendorAI.say);
    await page.waitForFunction(() => RYBAK.vendorAI.mode === 'win', null, { timeout: 60000 });
    await page.evaluate(() => RYBAK.ui.closePanel());
    // ушли в лобби посреди показа — продавец сразу за прилавком
    await page.evaluate(() => { const g = RYBAK; g.player.place(-11.2, 13.4, 0); });
    await page.waitForFunction(() => RYBAK.vendorAI.mode !== 'win' && RYBAK.vendorAI.x < -9.5, null, { timeout: 60000 });
    await page.evaluate(() => RYBAK.toLobby && RYBAK.toLobby());
    await frames(page, 5);
    const s6 = await page.evaluate(() => [RYBAK.state, RYBAK.vendorAI.mode, !!RYBAK.vendorAI.held]);
    assert.ok(s6[0] === 'lobby' && s6[1] === 'win' && !s6[2], `в лобби продавец за прилавком: ${s6}`);
    assert.ok(/Иду/.test(say5), `открыли рынок — спешит к окну: ${say5}`);
    assert.equal(page.errors.length, 0);
    await page.context().close();
    console.log(`ок: продавец — у окна, пока зал пуст; зашли — вышел через служебную дверь, поздоровался; засмотрелись на удочку — взял её со стойки и рассказал (${want}); взгляд на него — не на витрину; купили — обрадовался; ушли — вернулся, дверь закрыта; открыли рынок — «${say5}»; в лобби — за прилавком`);
  }

  await browser.close();
  console.log('СТУПЕНИ КАЧЕСТВА: OK');
})().catch((e) => { console.error('ПРОВАЛ:', e.message, '\n', (e.stack || '').split('\n').slice(1, 4).join('\n')); process.exit(1); });
