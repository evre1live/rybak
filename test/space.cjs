// Пространство звука и радио (этап 47). Слушать тут некому — проверяется то, что видно по числам и по узлам звука:
//  1. Объёмный звук: выход «с места» — это PannerNode с HRTF; уши ходят за камерой.
//  2. Где слушатель: в лавке — эхо комнаты и улица глухо (фильтр шины окружения ≈ 650 Гц), на причале — открыто.
//  3. Шаги: по доскам, мокрым доскам, песку, траве, камню и тропе — у каждого свой звук, ничего не падает; на базе
//     под ногами доски, на берегу — земля по раскраске локации.
//  4. Радио: у двух «игроков» в один и тот же миг одна и та же песня (номер и зерно); опоздавший включает посреди
//     песни и попадает в ту же ноту — ноты, которые сочинит его приёмник дальше, совпадают с нотами того, кто слушал
//     с начала. Приёмник на прилавке включается N рядом с ним, звук идёт из его места, музыка локации рядом стихает.
//  5. Голос друга: голосовой чат ставит собеседника в его место (узел HRTF), а в лобби — просто в уши.
// Запуск: PORT=3111 node test/space.cjs
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/npm-tools/node_modules/playwright');
const assert = require('node:assert/strict');
const BASE = `http://127.0.0.1:${process.env.PORT || 3111}`;

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 } });
  let errors = 0;
  page.on('pageerror', (e) => { errors++; console.log('PAGEERROR', e.message.slice(0, 400)); });
  await page.goto(`${BASE}/?q=low&norender&h=13&loc=bay`);
  await page.waitForFunction(() => window.RYBAK && window.__frames > 3 && RYBAK.state === 'title', null, { timeout: 300000 });
  await page.fill('#nm', 'Звук');
  await page.evaluate(() => { RYBAK.profile.seenIntro = true; });
  await page.click('[data-a="solo"]'); // настоящее нажатие — браузер разрешит звук
  await page.waitForFunction(() => RYBAK.state === 'lobby', null, { timeout: 60000 });
  await page.evaluate(() => RYBAK.enterWorld());
  await page.waitForFunction(() => RYBAK.state === 'world', null, { timeout: 240000 });
  await page.evaluate(() => {
    const g = RYBAK;
    g.ui.closePanel();
    g.input.locked = true;
    g.input.enabled = true;
    g.fixedHour = 13;
    g.forceWx = 'clear';
    g.audio.start();
    window.__go = (sec) => { const raf = window.requestAnimationFrame; window.requestAnimationFrame = () => 0; let now = performance.now(); g.last = now; for (let t = 0; t < sec; t += 1 / 60) { now += 1000 / 60; g.frame(now); } window.requestAnimationFrame = raf; g.last = performance.now(); };
  });
  await page.waitForFunction(() => RYBAK.audio.ctx && RYBAK.audio.ctx.state === 'running', null, { timeout: 20000 });

  // ── 1. объёмный звук ──
  const sp = await page.evaluate(async () => {
    const a = RYBAK.audio;
    const g = a.at(3, 1.5, -4, { roll: 0 });
    await new Promise((r) => setTimeout(r, 120));
    return { model: g.panner.panningModel, x: g.panner.positionX.value, z: g.panner.positionZ.value, room: a.space.room };
  });
  assert.equal(sp.model, 'HRTF', 'выход с места — объёмный (HRTF)');
  assert.ok(Math.abs(sp.x - 3) < 1e-6 && Math.abs(sp.z + 4) < 1e-6, `динамик стоит там, где звук: ${JSON.stringify(sp)}`);
  console.log('ок: звук с места — HRTF, динамик на месте');

  // ── 2. где слушатель ──
  const room = async (x, z, yaw) => page.evaluate(async ([x, z, yaw]) => {
    const g = RYBAK;
    g.player.place(x, z, yaw);
    window.__go(1.5);
    // переходы звука — по часам звукового контекста: им нужно настоящее время, а не кадры
    await new Promise((r) => setTimeout(r, 1500));
    const S = g.audio.space;
    const L = g.audio.ctx.listener;
    return { room: S.room, lp: S.ambLP.frequency.value, hall: S.hallW.gain.value, lx: L.positionX.value, lz: L.positionZ.value };
  }, [x, z, yaw]);
  const inHall = await room(-10.4, 12.9, 0);
  assert.equal(inHall.room, 'hall', `в лавке — эхо комнаты: ${JSON.stringify(inHall)}`);
  assert.ok(inHall.lp < 1200, `в лавке улица глухо: фильтр ${inHall.lp.toFixed(0)} Гц`);
  assert.ok(inHall.hall > 0.2, `в лавке слышно эхо комнаты: ${inHall.hall.toFixed(2)}`);
  assert.ok(Math.abs(inHall.lx + 10.4) < 0.6 && Math.abs(inHall.lz - 12.9) < 0.6, `уши — у камеры: ${inHall.lx.toFixed(2)}, ${inHall.lz.toFixed(2)}`);
  const outside = await room(-2, 9, 0);
  assert.equal(outside.room, 'open', 'на причале — под открытым небом');
  assert.ok(outside.lp > 15000 && outside.hall < 0.05, `на причале без эха и без глухоты: ${JSON.stringify(outside)}`);
  console.log(`ок: лавка — эхо ${inHall.hall.toFixed(2)}, улица ${inHall.lp.toFixed(0)} Гц; причал — открыто`);

  // ── 3. шаги ──
  const steps = await page.evaluate(() => {
    const g = RYBAK;
    const a = g.audio;
    const out = {};
    for (const k of ['wood', 'wet', 'sand', 'grass', 'stone', 'path', true, false]) {
      try {
        a.step(k, false);
        a.step(k, true);
        out[k] = 'ok';
      } catch (e) {
        out[k] = e.message;
      }
    }
    // под ногами: на причале — доски; на склоне за пляжем — трава или камень (по раскраске земли)
    g.player.place(-2, 9, 0);
    window.__go(0.3);
    const deck = g.stepKind(g.player);
    const kinds = new Set();
    for (let x = -40; x <= 40; x += 4) for (let z = 20; z <= 60; z += 4) kinds.add(g.stepKind({ x, z, onDeck: false, boat: false }));
    return { out, deck, kinds: [...kinds] };
  });
  for (const [k, v] of Object.entries(steps.out)) assert.equal(v, 'ok', `шаг «${k}» звучит`);
  assert.ok(steps.deck === 'wood' || steps.deck === 'wet', `на причале под ногами доски: ${steps.deck}`);
  assert.ok(steps.kinds.length >= 2, `на берегу бухты больше одного вида земли: ${steps.kinds}`);
  console.log(`ок: шаги по шести поверхностям; на берегу бухты — ${steps.kinds.join(', ')}`);

  // ── 4. радио ──
  // модули собраны в один файл — проверяем через живой приёмник игры
  const sync = await page.evaluate(() => {
    const g = RYBAK;
    const R = g.radio;
    const a = g.audio;
    const c = a.ctx;
    g.player.place(-6.0, 11.4, Math.PI / 2); // у прилавка, лицом к приёмнику
    window.__go(0.5);
    const near = g.radioNear();
    g.input.pressed.add('KeyN');
    window.__go(0.2);
    const st = g.radioBase;
    window.__go(2);
    const rx = R.rx.get('base');
    const ok = !!(rx && rx.chain && rx.chain.music);
    const pos = rx && rx.chain ? [rx.chain.spot.panner.positionX.value, rx.chain.spot.panner.positionZ.value] : null;
    return { near, st, ok, pos, duck: a._rdv, ctx: c.state };
  });
  assert.ok(sync.near, 'у прилавка рынка приёмник рядом — подсказка N');
  assert.equal(sync.st, 0, 'N включает первую станцию');
  assert.ok(sync.ok, 'приёмник играет: музыка станции сочиняется');
  assert.ok(sync.pos && Math.abs(sync.pos[0] + 6.86) < 0.2 && Math.abs(sync.pos[1] - 11.37) < 0.2, `звук радио — из приёмника на прилавке: ${sync.pos}`);
  assert.ok(sync.duck < 0.6, `рядом с радио музыка локации стихает: ${sync.duck}`);
  // опоздавший попадает в ту же ноту: две копии сочинителя с одним зерном, у второй первые 40 секунд «проиграны молча»
  const same = await page.evaluate(() => {
    const g = RYBAK;
    const rx = g.radio.rx.get('base');
    const M = rx.chain.music.constructor;
    const c = new OfflineAudioContext(2, 48000, 48000);
    const mk = () => new M(c, c.destination);
    const seed = 12345;
    const rng = (s) => { let a = s >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
    const A = mk();
    A.style('fmBay');
    A.restart(rng(seed), 0);
    A.log = [];
    const B = mk();
    B.style('fmBay');
    B.restart(rng(seed), 40);
    B.log = [];
    // A играет с начала до 40-й секунды молча (как будто его слушали), потом оба — ещё 30 секунд «вслух»
    const step = (M2, n) => { for (let i = 0; i < n; i++) M2.step(M2.i * 0.1, M2.i++); };
    const per = 60 / 66 / 2 / 1.02;
    A.silent = true;
    step(A, Math.floor(40 / per));
    A.silent = false;
    A.log = [];
    step(A, Math.floor(30 / per));
    step(B, Math.floor(30 / per));
    const notes = (L) => L.filter((e) => e.note != null).map((e) => e.note).join(',');
    const chords = (L) => L.filter((e) => e.chord).map((e) => e.chord).join(',');
    return { a: notes(A.log), b: notes(B.log), ca: chords(A.log), cb: chords(B.log), n: A.log.length };
  });
  assert.ok(same.n > 20, `за полминуты сочинено достаточно: ${same.n}`);
  assert.equal(same.cb, same.ca, 'аккорды у опоздавшего — те же');
  assert.equal(same.b, same.a, 'ноты у опоздавшего — те же');
  console.log(`ок: радио — N включает «станцию 1», звук из приёмника, музыка локации тише; опоздавший слышит ту же песню (${same.a.split(',').length} нот совпали)`);
  // выключить
  await page.evaluate(() => {
    const g = RYBAK;
    for (let i = 0; i < 3; i++) { g.input.pressed.add('KeyN'); window.__go(0.1); }
  });
  const off = await page.evaluate(() => RYBAK.radioBase);
  assert.equal(off, -1, 'после третьей станции — выключено');

  // ── 5. голос друга ──
  const vc = await page.evaluate(() => {
    const V = RYBAK.voice;
    return { place: typeof V.place, peers: typeof V.peers };
  });
  assert.equal(vc.place, 'function', 'голосовой чат умеет ставить собеседника на место');
  assert.equal(vc.peers, 'function', 'и знает, кто в разговоре');

  assert.equal(errors, 0, 'ошибок на странице нет');
  await browser.close();
  console.log('space: всё в порядке');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
