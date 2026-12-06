// Дела помимо рыбалки, часть «в» (этап 50): вечер на базе — в настоящем браузере.
//  1. Дартс у лавки: подсказка у черты, девять дротиков в мишень, очки и рекорд; друг видит дротики.
//  2. Гитара у костра: сесть, аккорды клавишами, песня сама; друг слышит (событие strum), огонь горит.
//  3. Домино с жителем: партия до конца по правилам; с другом — приглашение, общая партия у обоих.
//  4. Гонка между буями: позвал — друг в своей лодке едет тоже; круг по отметкам, финиш, время.
//  5. Общее плавание: из лодки — на другую локацию всей командой; оба в мире новой локации, в той же комнате.
// Запуск: PORT=3111 node test/evening.cjs [папка для снимков]
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/npm-tools/node_modules/playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const out = process.argv[2] || '/tmp/rybak-shots';
fs.mkdirSync(out, { recursive: true });
const BASE = `http://127.0.0.1:${process.env.PORT || 3111}`;
const Q = 'q=low&norender&ts=3&h=19';

async function open(browser, url, name) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error' && !/429/.test(m.text())) console.log(`[${name}] console.error`, m.text().slice(0, 300)); });
  page.on('pageerror', (e) => { if (!page.__err) console.log(`[${name}] PAGEERROR`, e.message.slice(0, 300), (e.stack || '').split('\n').slice(0, 6).join(' | ')); page.__err = (page.__err || 0) + 1; });
  await page.goto(url);
  await page.waitForFunction(() => window.RYBAK && window.__frames > 3 && !window.RYBAK.booting, null, { timeout: 180000 });
  return page;
}
async function shot(page, file, wait = 0) {
  if (wait) await page.waitForTimeout(wait);
  const before = await page.evaluate(() => { window.__render = true; return window.__rendered || 0; });
  await page.waitForFunction((b) => (window.__rendered || 0) > b, before, { timeout: 120000 });
  await page.screenshot({ path: `${out}/${file}.png` });
  console.log('  снимок', file);
}
const G = (page, fn, arg) => page.evaluate(fn, arg);
const toast = (page, re, timeout = 20000) => page.waitForFunction((src) => new RegExp(src).test(document.querySelector('#toasts').textContent), re.source, { timeout });
const prompt = (page, re, timeout = 20000) => page.waitForFunction((src) => new RegExp(src).test(document.querySelector('#prompt').textContent), re.source, { timeout });
const ready = async (page) => {
  await page.waitForFunction(() => RYBAK.state === 'world', null, { timeout: 240000 });
  await G(page, () => { const g = RYBAK; g.ui.closePanel(); g.input.locked = true; g.input.enabled = true; g.fixedHour = 19; g.forceWx = 'clear'; });
};
// партия домино на этой странице: сделать свой ход, если сейчас он наш
const domTurn = (page) => G(page, () => {
  const g = RYBAK;
  const D = g.dom;
  if (!D || D.g.over || D.g.turn !== D.me) return false;
  const h = D.g.hands[D.me];
  for (const t of h) {
    const ends = [];
    if (!D.g.ends) ends.push('R');
    else {
      if (t[0] === D.g.ends[0] || t[1] === D.g.ends[0]) ends.push('L');
      if (t[0] === D.g.ends[1] || t[1] === D.g.ends[1]) ends.push('R');
    }
    if (ends.length) {
      g.domMove(t, ends[0]);
      return true;
    }
  }
  if (D.g.pool.length) g.domDraw();
  else g.domPass();
  return true;
});

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const a = await open(browser, `${BASE}/?${Q}`, 'А');
  await a.fill('#nm', 'Жамшид');
  await G(a, () => { RYBAK.profile.seenIntro = true; RYBAK.profile.xp = 400000; });
  await a.click('[data-a="create"]');
  await a.waitForFunction(() => RYBAK.state === 'lobby' && RYBAK.code.length === 4, null, { timeout: 60000 });
  const code = await G(a, () => RYBAK.code);
  await G(a, () => RYBAK.enterWorld());
  await ready(a);
  const b = await open(browser, `${BASE}/?room=${code}&${Q}`, 'Б');
  await b.fill('#nm', 'Нори');
  await G(b, () => { RYBAK.profile.seenIntro = true; RYBAK.profile.xp = 400000; });
  await b.click('[data-a="join"]');
  await b.waitForFunction(() => RYBAK.state === 'lobby', null, { timeout: 60000 });
  await G(b, () => RYBAK.enterWorld());
  await ready(b);

  // ── 1. дартс ──
  const oche = await G(a, () => { const g = RYBAK; return { x: g.evening ? -7.66 : 0 }; });
  assert.ok(oche.x < 0);
  await G(a, () => { const g = RYBAK; g.player.place(-7.66, 7.85, Math.PI); });
  await prompt(a, /ДАРТС — 9 ДРОТИКОВ/);
  await G(a, () => RYBAK.input.pressed.add('KeyE'));
  await a.waitForFunction(() => RYBAK.dartsOn && document.querySelector('#evehud.on.darts'), null, { timeout: 10000 });
  assert.equal(await G(a, () => RYBAK.fishing.state), 'idle');
  for (let k = 0; k < 9; k++) {
    await G(a, () => RYBAK.input.pressed.add('Primary'));
    await a.waitForFunction((k) => RYBAK.dartN === k + 1, k, { timeout: 15000 });
  }
  const dr = await G(a, () => ({ on: RYBAK.dartsOn, sum: RYBAK.dartSum, best: RYBAK.profile.stats.darts, st: RYBAK.evening.state(), cast: RYBAK.fishing.state }));
  assert.ok(!dr.on && dr.sum > 30 && dr.best === dr.sum && dr.st.darts === 9 && dr.cast === 'idle', `девять дротиков в мишени: ${JSON.stringify(dr)}`);
  await toast(a, /Дартс: \d+ очков/);
  await b.waitForFunction(() => RYBAK.evening.state().darts === 9, null, { timeout: 15000 });
  await G(a, () => { const g = RYBAK; g.player.place(-7.2, 8.4, Math.PI + 0.25); g.player.pitch = 0.05; });
  await shot(a, 'e01-darts', 400);
  console.log(`  дартс: девять дротиков, ${dr.sum} очков, рекорд записан; друг видит дротики в мишени`);

  // ── 2. гитара у костра ──
  // между мангалом и костром круги «подойти» заходят друг на друга: выбирается то, на что смотрим
  await G(a, () => RYBAK.player.place(2.95, 6.0, -Math.PI / 2)); // лицом на восток, к мангалу
  await prompt(a, /КУХНЯ — ПРИГОТОВИТЬ УЛОВ/);
  await G(a, () => RYBAK.player.place(2.95, 6.0, Math.PI / 2)); // лицом на запад, к костру
  await prompt(a, /ГИТАРА — СЫГРАТЬ У КОСТРА/);
  console.log('  у мангала и костра: подсказка — того, на что смотрим (кухня или гитара)');
  await G(a, () => { const g = RYBAK; g.player.place(0.3, 5.5, 0); });
  await prompt(a, /ГИТАРА — СЫГРАТЬ У КОСТРА/);
  await G(a, () => RYBAK.input.pressed.add('KeyE'));
  await a.waitForFunction(() => RYBAK.guitarOn && RYBAK.player.sit && document.querySelector('#evehud.on.guitar'), null, { timeout: 10000 });
  await G(b, () => { const g = RYBAK; g.player.place(2.3, 5.4, 0.4); g.strumAt = 0; });
  await G(a, () => RYBAK.input.pressed.add('Digit1'));
  await b.waitForFunction(() => RYBAK.strumAt > 0, null, { timeout: 10000 });
  // песня сама: аккорды идут без нажатий
  await G(a, () => { RYBAK.strumN = 0; const ev = RYBAK.ev.bind(RYBAK); RYBAK.ev = (k, d) => { if (k === 'strum') RYBAK.strumN++; return ev(k, d); }; RYBAK.input.pressed.add('Digit9'); });
  await a.waitForFunction(() => RYBAK.strumN >= 6, null, { timeout: 20000 });
  const gt = await G(a, () => ({ song: RYBAK.song && RYBAK.song.i, fire: RYBAK.evening.state() }));
  assert.equal(gt.song, 0);
  assert.ok(gt.fire.fire > 0.3 && !gt.fire.guitar, `огонь горит, гитара в руках: ${JSON.stringify(gt)}`);
  await G(a, () => { const g = RYBAK; g.player.yaw = Math.atan2(-(1.45 - g.player.x), -(6.55 - g.player.z)) + 0.3; g.player.pitch = -0.3; });
  await shot(a, 'e02-guitar', 300);
  await G(a, () => RYBAK.input.pressed.add('KeyE'));
  await a.waitForFunction(() => !RYBAK.guitarOn && !RYBAK.player.sit, null, { timeout: 10000 });
  console.log('  гитара: сели у жаровни, аккорд слышит друг, песня играет сама, огонь горит');

  // ── 3. домино ──
  await G(a, () => { const g = RYBAK; g.player.place(-1.0, 13.0, Math.PI * 0.75); });
  await prompt(a, /ДОМИНО — СЫГРАТЬ/);
  await G(a, () => RYBAK.input.pressed.add('KeyE'));
  await a.waitForFunction(() => RYBAK.ui.panel === 'domino' && document.querySelector('[data-a="dstart"][data-id="0"]'));
  await a.click('[data-a="dstart"][data-id="0"]');
  await a.waitForFunction(() => RYBAK.dom && document.querySelector('.domhand'), null, { timeout: 10000 });
  await shot(a, 'e03-domino', 200);
  for (let n = 0; n < 200; n++) {
    const over = await G(a, () => !!(RYBAK.dom && RYBAK.dom.g.over));
    if (over) break;
    await domTurn(a);
    await a.waitForTimeout(250);
  }
  const dm = await G(a, () => ({ over: RYBAK.dom.g.over, line: RYBAK.dom.g.line.length, txt: document.querySelector('.domst').textContent }));
  assert.ok(dm.over && dm.line > 0, `партия с жителем доиграна: ${JSON.stringify(dm)}`);
  await toast(a, /Домино: (победа|проигрыш|ничья)/);
  await a.click('[data-a="dnew"]');
  await G(a, () => RYBAK.ui.closePanel());
  // с другом: позвать, он садится, партия одна на двоих
  await G(b, () => { const g = RYBAK; g.player.place(1.0, 13.0, -Math.PI * 0.75); });
  await a.waitForFunction(() => RYBAK.domFoes().length === 2, null, { timeout: 15000 });
  await G(a, () => RYBAK.ui.openPanel('domino'));
  await a.click('[data-a="dstart"]:not([data-id="0"])');
  await toast(b, /зовёт сыграть в домино/);
  await G(b, () => RYBAK.ui.openPanel('domino'));
  await b.click('[data-a="dacc"]');
  await a.waitForFunction(() => RYBAK.dom && RYBAK.dom.vs === 'friend', null, { timeout: 15000 });
  for (let n = 0; n < 300; n++) {
    const o = await G(a, () => !!RYBAK.dom.g.over);
    if (o) break;
    (await domTurn(a)) || (await domTurn(b));
    await a.waitForTimeout(120);
  }
  await b.waitForFunction(() => RYBAK.dom && RYBAK.dom.g.over, null, { timeout: 15000 });
  const sa = await G(a, () => JSON.stringify([RYBAK.dom.g.line, RYBAK.dom.g.over]));
  const sb = await G(b, () => JSON.stringify([RYBAK.dom.g.line, RYBAK.dom.g.over]));
  assert.equal(sa, sb, 'у обоих одна и та же партия и один итог');
  await G(a, () => RYBAK.ui.closePanel());
  await G(b, () => RYBAK.ui.closePanel());
  console.log('  домино: партия с жителем до конца; с другом — приглашение, общая партия, один итог у обоих');

  // ── 4. гонка между буями ──
  for (const p of [a, b]) {
    await G(p, () => { const g = RYBAK; g.profile.coins = 5000; g.player.place(0.95, -12, -Math.PI / 2); });
    await G(p, () => RYBAK.rentBoat());
    await p.waitForFunction(() => RYBAK.boat.rented, null, { timeout: 10000 });
    await G(p, () => RYBAK.boardBoat());
    await p.waitForFunction(() => RYBAK.boat.active, null, { timeout: 10000 });
  }
  const course = await G(a, () => RYBAK.raceCourseNow());
  assert.ok(course && course.length >= 3, JSON.stringify(course));
  await G(a, () => RYBAK.raceCall());
  await b.waitForFunction(() => !!RYBAK.race, null, { timeout: 15000 });
  await a.waitForFunction(() => RYBAK.race && RYBAK.race.go, null, { timeout: 20000 });
  // проходим отметки: ставим лодку у каждой (с той стороны, что ближе к середине круга)
  for (const cp of course) {
    await G(a, (cp) => {
      const g = RYBAK;
      const b = g.boat;
      const k = cp.finish ? 0 : 4;
      const cx = cp.x + (Math.random() < 2 ? -Math.sign(cp.x) * k : 0);
      b.x = cx;
      b.z = cp.z + (cp.finish ? 0 : 1);
      b.v = 0;
    }, cp);
    await a.waitForTimeout(400);
  }
  await toast(a, /Финиш! \d+:\d\d,\d/);
  await b.waitForFunction(() => /финиш гонки/.test(document.querySelector('#feed') ? document.querySelector('#feed').textContent : ''), null, { timeout: 15000 });
  assert.ok(await G(a, () => RYBAK.profile.stats.raceBest.bay > 0), 'время гонки записано');
  await G(b, () => { RYBAK.race = null; RYBAK.ui.raceHud(null); });
  console.log('  гонка: позвал — друг в своей лодке поехал тоже; отметки по кругу, финиш, время у друга в ленте');

  // ── 5. общее плавание ──
  await G(a, () => { RYBAK.ui.openPanel('voyage'); });
  assert.ok(await G(a, () => document.querySelector('[data-a="vgo"][data-id="bay"]').disabled), 'здесь — «вы здесь»');
  await a.click('[data-a="vgo"][data-id="lake"]');
  await Promise.all([a.waitForURL(/loc=lake/, { timeout: 60000 }), b.waitForURL(/loc=lake/, { timeout: 60000 })]);
  for (const [p, nm] of [[a, 'А'], [b, 'Б']]) {
    for (let k = 0; ; k++) {
      const st = await p.evaluate(() => (window.RYBAK ? { state: RYBAK.state, booting: RYBAK.booting, code: RYBAK.code, frames: window.__frames, toasts: document.querySelector('#toasts') ? document.querySelector('#toasts').textContent.slice(0, 120) : '' } : null)).catch((e) => ({ err: e.message.slice(0, 60) }));
      if (st && st.state === 'world' && st.frames > 3) break;
      if (k % 5 === 4) console.log(`  [${nm}] ждём мир озера: ${JSON.stringify(st)}`);
      assert.ok(k < 60, `${nm}: в мир озера не вошли: ${JSON.stringify(st)}`);
      await p.waitForTimeout(5000);
    }
  }
  const va = await G(a, () => ({ code: RYBAK.code, x: RYBAK.player.x, z: RYBAK.player.z, n: RYBAK.players.size }));
  const vb = await G(b, () => ({ code: RYBAK.code }));
  assert.equal(va.code, code, 'та же комната');
  assert.equal(vb.code, code);
  assert.ok(Math.hypot(va.x - 0.95, va.z + 12) < 1.5, `на причале у лодки: ${JSON.stringify(va)}`);
  await a.waitForFunction(() => RYBAK.players.size === 1, null, { timeout: 30000 });
  assert.deepEqual(await G(a, () => RYBAK.arrived), 'lake', 'вошли как приплывшие');
  assert.deepEqual(await G(b, () => RYBAK.arrived), 'lake');
  await shot(a, 'e04-voyage', 500);
  console.log('  плавание: из лодки — на озеро всей командой, оба в мире озера, в той же комнате, на причале');

  for (const p of [a, b]) assert.ok(!p.__err, 'ошибок на страницах не было');
  await browser.close();
  console.log('ДЕЛА ПОМИМО РЫБАЛКИ (В): всё в порядке');
})().catch((e) => { console.error('ПРОВАЛ:', e.message.split('\n').slice(0, 6).join('\n'), '\n', (e.stack || '').split('\n').filter((l) => l.includes('evening.cjs')).slice(0, 2).join('\n')); process.exit(1); });
