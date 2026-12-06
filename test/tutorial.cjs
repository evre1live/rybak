// Первая рыбалка (этап 53) — в настоящем браузере.
//  1. Новичок в одиночной игре: памятки нет — дед Матвей встаёт рядом и здоровается; строка внизу экрана.
//     Заброс (сначала недоброс — дед подсказывает), поклёвка (первую проспал — «Проспал!»), подсечка, бой, улов в садок,
//     дед идёт к рынку — стрелка к рынку, продать (кнопка подсвечена), магазин снастей → наживка → купить, прощание.
//  2. Пропуск одной кнопкой в меню; «пройти заново» — из «Как играть».
//  3. Опытный игрок (памятку видел) — без обучения.
//  4. Новичок у друга — короткий вариант подсказкой: без деда и без рынка.
// Запуск: PORT=3111 node test/tutorial.cjs [папка для снимков]
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/npm-tools/node_modules/playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const out = process.argv[2] || '/tmp/rybak-shots';
fs.mkdirSync(out, { recursive: true });
const BASE = `http://127.0.0.1:${process.env.PORT || 3111}`;
const Q = 'q=low&norender&ts=3&h=12';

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
const card = (page) => G(page, () => {
  const b = document.querySelector('#tut');
  const q = (s) => (b && b.querySelector(s) ? b.querySelector(s).textContent : '');
  return { on: !!b && b.classList.contains('on'), up: !!b && b.classList.contains('up'), who: q('.th b'), n: q('.th span'), say: q('.ts'), todo: q('.tt'), skip: q('.tk'), html: b ? b.querySelector('.tt') && b.querySelector('.tt').innerHTML : '' };
});
const step = (page, s, timeout = 60000) => page.waitForFunction((s) => RYBAK.profile.tut.step === s, s, { timeout });
const said = (page, key, timeout = 60000) => page.waitForFunction((k) => RYBAK.tut.said.includes(k), key, { timeout });
const says = (page, re, timeout = 30000) => page.waitForFunction((src) => new RegExp(src).test(document.querySelector('#tut .ts') ? document.querySelector('#tut .ts').textContent : ''), re.source, { timeout });
// бот у снасти: забрасывает (если window.__cast), подсекает (если не window.__noHook), вываживает, кладёт в садок (window.__keep)
const bot = (page) => G(page, () => {
  const g = RYBAK;
  clearInterval(window.__bot);
  window.__bot = setInterval(() => {
    const f = g.fishing;
    const i = g.input;
    if (f.state === 'idle') {
      if (window.__cast) {
        i.primary = true;
        i.pressed.add('Primary');
      }
    } else if (f.state === 'charge') {
      if (f.power > 0.7) i.primary = false;
    } else if (f.state === 'bite') {
      if (!window.__noHook) i.pressed.add('Primary');
    } else if (f.state === 'fight') {
      const s = f.fight;
      const run = s.phase === 'run';
      i.primary = s.T < (s.jumpT > 0 ? 0.45 : s.stuck ? 0.72 : run ? 0.5 : s.warned ? 0.42 : 0.64);
      i.keys.delete('KeyA');
      i.keys.delete('KeyD');
      if (run && s.dir) i.keys.add(s.dir > 0 ? 'KeyA' : 'KeyD');
    } else if (f.state === 'landed') {
      i.primary = false;
      if (f.landT > 1.2 && window.__keep) i.pressed.add('Primary');
    } else i.primary = false;
  }, 30);
});
const stopBot = (page) => G(page, () => { clearInterval(window.__bot); const i = RYBAK.input; i.primary = false; i.keys.clear(); });
// ловим до улова в руках (или до схода) — бот подсекает и вываживает
const landOne = async (page) => {
  await G(page, () => { window.__cast = true; window.__noHook = false; window.__keep = false; });
  await page.waitForFunction(() => RYBAK.fishing.state === 'fight', null, { timeout: 90000 });
  await page.waitForFunction(() => RYBAK.fishing.state === 'landed' || RYBAK.fishing.state === 'idle', null, { timeout: 240000 });
  return G(page, () => RYBAK.fishing.state);
};

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });

  // ── 1. новичок в одиночной игре ──
  const a = await open(browser, `${BASE}/?${Q}`, 'А');
  assert.deepEqual(await G(a, () => [RYBAK.profile.tut.on, RYBAK.profile.tut.step, RYBAK.profile.seenIntro]), [true, 'hello', false], 'новый профиль — с обучением');
  await a.fill('#nm', 'Новичок');
  await a.click('[data-a="solo"]');
  await a.waitForFunction(() => RYBAK.state === 'lobby', null, { timeout: 60000 });
  await G(a, () => RYBAK.enterWorld());
  await a.waitForFunction(() => RYBAK.state === 'world', null, { timeout: 240000 });
  await G(a, () => { RYBAK.input.locked = true; RYBAK.input.enabled = true; RYBAK.forceWx = 'clear'; });
  // памятки нет: дед встал рядом, на «своём» месте у края настила, и здоровается
  await says(a, /Здорово, новенький! Я дед Матвей/);
  const hello = await G(a, () => {
    const g = RYBAK;
    const om = g.locals.om;
    return { panel: g.ui.panel, act: g.tut.active(), seen: g.profile.seenIntro, om: [om.x, om.z], vis: om.vis, bubble: om.sayT > 0 ? om.say : '', d: Math.hypot(om.x - g.player.x, om.z - g.player.z), plan: g.locals.plan.act };
  });
  assert.ok(hello.panel === null && hello.act && hello.seen && hello.vis && hello.plan === 'tutor', `вместо памятки — дед: ${JSON.stringify(hello)}`);
  assert.ok(Math.hypot(hello.om[0] + 3.4, hello.om[1] - 6.6) < 0.2 && hello.d < 4, `дед рядом с новичком: ${JSON.stringify(hello)}`);
  assert.match(hello.bubble, /^Здорово, новенький/, 'облачко над дедом');
  let c = await card(a);
  assert.ok(c.on && c.who === 'Дед Матвей' && /ПЕРВАЯ РЫБАЛКА · 0\/6/.test(c.n) && /Пропустить/.test(c.skip), `строка деда внизу: ${JSON.stringify(c)}`);
  await shot(a, 't01-hello');
  // к делу: заброс; сначала — спиной к воде, недоброс: дед подсказывает подойти к краю
  await step(a, 'cast');
  await says(a, /Встань лицом к воде/);
  c = await card(a);
  assert.match(c.todo, /ЛКМ.*Удерживайте — заброс/);
  await G(a, () => { const g = RYBAK; g.player.place(-2, 9, Math.PI); g.player.pitch = -0.2; });
  await a.waitForFunction(() => RYBAK.fishing.aim && !RYBAK.fishing.aim.ok, null, { timeout: 10000 });
  await G(a, () => { const i = RYBAK.input; i.primary = true; i.pressed.add('Primary'); });
  await says(a, /Отсюда не добросишь/);
  c = await card(a);
  assert.match(c.todo, /подойдите к краю, лицом к воде/, 'в строке — что делать');
  await G(a, () => { const g = RYBAK; g.input.primary = false; g.player.place(-2, 9, 0); g.player.pitch = -0.2; });
  await a.waitForFunction(() => RYBAK.fishing.aim && RYBAK.fishing.aim.ok, null, { timeout: 10000 });
  console.log('  встреча: памятки нет — дед встал рядом и поздоровался; недоброс — подсказал подойти к краю');
  // заброс; первую поклёвку «просыпаем», вторую подсекаем
  await bot(a);
  await G(a, () => { window.__cast = true; window.__noHook = true; });
  await step(a, 'wait');
  await said(a, 'tWait');
  assert.equal(await G(a, () => RYBAK.fishing.tutFast), true, 'у новичка поклёвка скоро');
  await G(a, () => { window.__cast = false; });
  await step(a, 'hook', 40000);
  await said(a, 'tBite');
  await shot(a, 't02-bite');
  await step(a, 'wait', 30000);
  await said(a, 'tMissed');
  await G(a, () => { window.__noHook = false; });
  await step(a, 'fight', 40000);
  await said(a, 'tFight');
  await shot(a, 't03-fight');
  await a.waitForFunction(() => RYBAK.fishing.state === 'landed' || RYBAK.fishing.state === 'idle', null, { timeout: 240000 });
  if ((await G(a, () => RYBAK.fishing.state)) !== 'landed') {
    // сошла — дед утешает, ловим ещё
    await said(a, 'tLost');
    assert.equal(await landOne(a), 'landed');
  }
  await step(a, 'keep');
  await a.waitForFunction(() => RYBAK.tut.said.includes('tCaught') || RYBAK.tut.said.includes('tJunk'), null, { timeout: 10000 });
  c = await card(a);
  assert.ok(/ЛКМ.*В садок/.test(c.todo) && /3\/6/.test(c.n), `улов в руках: ${JSON.stringify(c)}`);
  assert.ok(await G(a, () => RYBAK.locals.om.say !== 'С почином!' && !/Неплохо/.test(RYBAK.locals.om.say)), 'своё «молодец» дед не вставляет поверх обучения');
  await shot(a, 't04-caught');
  await G(a, () => { window.__keep = true; });
  await step(a, 'sell');
  await stopBot(a);
  await said(a, 'tSell');
  // дед идёт к прилавку; строка показывает стрелку к рынку и сколько идти
  await a.waitForFunction(() => { const om = RYBAK.locals.om; return Math.hypot(om.x + 6.3, om.z - 11.5) < 0.3; }, null, { timeout: 30000 });
  const arrow = await G(a, () => {
    const g = RYBAK;
    const M = { x: -5.6, z: 12.8 };
    g.player.place(-1, 4.8, Math.atan2(-(M.x + 1), -(M.z - 4.8))); // лицом к рынку
    return new Promise((ok) => setTimeout(() => {
      const i = document.querySelector('#tut .tt .arrow');
      ok({ t: document.querySelector('#tut .tt').textContent, rot: i ? parseFloat(i.style.transform.replace('rotate(', '')) : null });
    }, 300));
  });
  assert.ok(/К рынку/.test(arrow.t) && /\d+ м/.test(arrow.t) && Math.abs(arrow.rot + Math.PI / 2) < 0.08, `стрелка к рынку смотрит вверх — прямо по курсу: ${JSON.stringify(arrow)}`);
  await shot(a, 't05-to-market');
  await G(a, () => { const g = RYBAK; g.player.place(-5.2, 11.4, Math.atan2(-(-6.9 + 5.2), -(12.5 - 11.4))); });
  await a.waitForFunction(() => /Рынок — продать улов/.test(document.querySelector('#tut .tt').textContent), null, { timeout: 10000 });
  await G(a, () => RYBAK.input.pressed.add('KeyE'));
  await a.waitForFunction(() => RYBAK.ui.panel === 'sell', null, { timeout: 10000 });
  await a.waitForFunction(() => document.querySelector('[data-a="sellall"].tutpulse'), null, { timeout: 10000 });
  c = await card(a);
  assert.ok(c.on && c.up && /Продать всё/.test(c.todo), `в панели рынка — строка вверху: ${JSON.stringify(c)}`);
  await shot(a, 't06-sell');
  await a.click('[data-a="sellall"]');
  await step(a, 'buy');
  await a.waitForFunction(() => document.querySelector('[data-a="open"][data-p="shop"].tutpulse'), null, { timeout: 10000 });
  await said(a, 'tSold');
  await a.click('[data-a="open"][data-p="shop"]');
  await a.waitForFunction(() => document.querySelector('[data-a="cat"][data-id="tackle"].tutpulse') || (RYBAK.ui.tk.cat === 'tackle' && document.querySelector('[data-a="buy"].tutpulse')), null, { timeout: 10000 });
  if (await G(a, () => RYBAK.ui.tk.cat !== 'tackle')) await a.click('[data-a="cat"][data-id="tackle"]');
  await a.waitForFunction(() => document.querySelector('[data-a="buy"].tutpulse'), null, { timeout: 10000 });
  // подсветка ставится при отрисовке панели, а строка подсказки — на следующем шаге обучения (в кадре игры)
  await a.waitForFunction(() => /наживку и купите/.test((document.querySelector('#tut .tt') || {}).textContent || ''), null, { timeout: 10000 }).catch(() => {});
  c = await card(a);
  assert.ok(c.on && c.up && /наживку и купите/.test(c.todo), `в магазине — что делать: ${JSON.stringify(c)}`);
  await shot(a, 't07-shop');
  const coins = await G(a, () => RYBAK.profile.coins);
  await a.click('[data-a="buy"]');
  await step(a, 'bye');
  assert.ok((await G(a, () => RYBAK.profile.coins)) < coins, 'купили');
  await G(a, () => RYBAK.ui.closePanel());
  await said(a, 'tBought');
  await said(a, 'tBye');
  await shot(a, 't08-bye');
  await a.waitForFunction(() => !RYBAK.profile.tut.on, null, { timeout: 40000 });
  await toast(a, /Первая рыбалка пройдена!/);
  await a.waitForFunction(() => RYBAK.locals.plan.act !== 'tutor', null, { timeout: 10000 });
  // строка обучения убрана (через пару секунд той же строкой начнёт рассказывать историю — это уже не обучение, этап 51)
  const end = await G(a, () => ({ tut: RYBAK.profile.tut, act: RYBAK.tut.active(), card: !!document.querySelector('#tut.on:not(.story)'), plan: RYBAK.locals.plan.act, fast: RYBAK.fishing.tutFast }));
  assert.deepEqual(end.tut.done, ['cast', 'hook', 'fight', 'keep', 'sell', 'buy'], 'выучено всё');
  assert.ok(!end.act && !end.card && end.plan !== 'tutor' && !end.fast, `обучение кончилось — дед живёт по распорядку: ${JSON.stringify(end)}`);
  console.log('  новичок: заброс, «проспал», подсечка, бой, садок, к рынку со стрелкой, продать, магазин → наживка → купить, прощание');

  // ── 2. пропуск и «заново» ──
  {
    await G(a, () => RYBAK.tut.again());
    await a.waitForFunction(() => RYBAK.tut.active() && RYBAK.profile.tut.step === 'hello', null, { timeout: 10000 });
    await a.waitForFunction(() => RYBAK.tut.said.filter((k) => k === 'tHello').length === 2, null, { timeout: 40000 });
    await G(a, () => RYBAK.ui.openPanel('pause'));
    await a.click('[data-a="tutskip"]');
    await toast(a, /Обучение пропущено/);
    const sk = await G(a, () => ({ act: RYBAK.tut.active(), tut: RYBAK.profile.tut, card: !!document.querySelector('#tut.on:not(.story)'), panel: RYBAK.ui.panel }));
    assert.ok(!sk.act && !sk.tut.on && sk.tut.step === 'off' && !sk.card && sk.panel === null, `пропущено одной кнопкой: ${JSON.stringify(sk)}`);
    await G(a, () => RYBAK.ui.openPanel('pause'));
    assert.equal(await G(a, () => !!document.querySelector('[data-a="tutskip"]')), false, 'в меню кнопки больше нет');
    await G(a, () => RYBAK.ui.openPanel('help'));
    await a.click('[data-a="tutagain"]');
    await a.waitForFunction(() => RYBAK.tut.active() && RYBAK.ui.panel === null, null, { timeout: 10000 });
    await G(a, () => RYBAK.tut.skip());
    console.log('  пропуск — кнопкой в меню; «пройти заново» — из «Как играть»');
  }
  assert.ok(!a.__err, 'ошибок на странице не было');
  await a.context().close(); // три мира сразу программной видеокарте тяжело — первая страница больше не нужна

  // ── 3. опытный игрок — без обучения ──
  const b = await open(browser, `${BASE}/?${Q}`, 'Б');
  await b.fill('#nm', 'Старожил');
  await G(b, () => { RYBAK.profile.seenIntro = true; RYBAK.profile.xp = 4000; });
  await b.click('[data-a="create"]');
  await b.waitForFunction(() => RYBAK.state === 'lobby' && RYBAK.code.length === 4, null, { timeout: 60000 });
  const code = await G(b, () => RYBAK.code);
  await G(b, () => RYBAK.enterWorld());
  await b.waitForFunction(() => RYBAK.state === 'world', null, { timeout: 240000 });
  await b.waitForTimeout(1500);
  const vet = await G(b, () => ({ act: RYBAK.tut.active(), tut: RYBAK.profile.tut, card: !!document.querySelector('#tut.on:not(.story)'), plan: RYBAK.locals.plan && RYBAK.locals.plan.act }));
  assert.ok(!vet.act && !vet.tut.on && !vet.card && vet.plan !== 'tutor', `опытного обучение не трогает: ${JSON.stringify(vet)}`);
  console.log('  опытный игрок: без обучения, дед по своему распорядку');

  // ── 4. новичок у друга — короткий вариант ──
  const n = await open(browser, `${BASE}/?room=${code}&${Q}`, 'Н');
  await n.fill('#nm', 'Гость');
  await n.click('[data-a="join"]');
  await n.waitForFunction(() => RYBAK.state === 'lobby', null, { timeout: 60000 });
  await G(n, () => RYBAK.enterWorld());
  await n.waitForFunction(() => RYBAK.state === 'world', null, { timeout: 240000 });
  await G(n, () => { RYBAK.input.locked = true; RYBAK.input.enabled = true; });
  await step(n, 'cast');
  await n.waitForFunction(() => document.querySelector('#tut.on'), null, { timeout: 10000 });
  c = await card(n);
  const gst = await G(n, () => ({ tut: RYBAK.profile.tut, plan: RYBAK.locals.plan && RYBAK.locals.plan.act, panel: RYBAK.ui.panel }));
  assert.ok(gst.tut.short && gst.plan !== 'tutor' && gst.panel === null, `у друга — короткий вариант, дед не учит: ${JSON.stringify(gst)}`);
  assert.ok(c.on && c.who === 'Подсказка' && !c.say && /0\/4/.test(c.n) && /Удерживайте — заброс/.test(c.todo), `строка-подсказка: ${JSON.stringify(c)}`);
  await G(n, () => { const g = RYBAK; g.player.place(-2, 9.4, 0); g.player.pitch = -0.2; });
  await bot(n);
  assert.equal(await landOne(n), 'landed');
  await step(n, 'keep');
  await G(n, () => { window.__keep = true; });
  await step(n, 'bye');
  c = await card(n);
  assert.match(c.todo, /Остальное покажет друг/);
  await shot(n, 't09-guest-bye');
  await n.waitForFunction(() => !RYBAK.profile.tut.on, null, { timeout: 30000 });
  assert.deepEqual(await G(n, () => RYBAK.profile.tut.done), ['cast', 'hook', 'fight', 'keep']);
  await stopBot(n);
  console.log('  новичок у друга: короткий вариант подсказкой — заброс, поклёвка, бой, садок; дальше покажет друг');

  for (const p of [b, n]) assert.ok(!p.__err, 'ошибок на страницах не было');
  await browser.close();
  console.log('ПЕРВАЯ РЫБАЛКА: всё в порядке');
})().catch((e) => { console.error('ПРОВАЛ:', e.message.split('\n').slice(0, 6).join('\n'), '\n', (e.stack || '').split('\n').filter((l) => l.includes('tutorial.cjs')).slice(0, 2).join('\n')); process.exit(1); });
