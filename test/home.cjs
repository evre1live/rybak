// Дела помимо рыбалки, часть «б» (этап 50): свой домик и своя лодка — в настоящем браузере.
//  1. Табличка «Продаётся» на западных мостках: подсказка с ценой, панель, без монет — нельзя; купили — домик стоит,
//     сквозь стены не пройти, в дверь — можно; внутри удочка не забрасывает.
//  2. В домике: полка находок (записки), аквариум (купить, пустить мелочь из садка — только дома), рекорд и кубки.
//  3. Находка с крючка: записка из бутылки читается сразу, бутылка встаёт на полку.
//  4. Своя лодка: имя, краска и флаг (с ценой), экран эхолота у руля.
//  5. Вдвоём: друг видит домик хозяина (с его рекордом и рыбками) и его лодку (краска, флаг, имя); хозяин ушёл —
//     домик пропал.
// Запуск: PORT=3111 node test/home.cjs [папка для снимков]
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/npm-tools/node_modules/playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const out = process.argv[2] || '/tmp/rybak-shots';
fs.mkdirSync(out, { recursive: true });
const BASE = `http://127.0.0.1:${process.env.PORT || 3111}`;
const Q = 'q=low&norender&ts=3&h=13';

async function open(browser, url, name) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error' && !/429/.test(m.text())) console.log(`[${name}] console.error`, m.text().slice(0, 300)); });
  page.on('pageerror', (e) => { console.log(`[${name}] PAGEERROR`, e.message.slice(0, 500)); page.__err = (page.__err || 0) + 1; });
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
const fish = (sp, w) => ({ sp, w, len: 20, trophy: false, junk: false });
// идти вперёд шагом 2,5 с (без ускорения времени: при ×3 шаг за кадр длиннее толщины стены)
const walk = (page, x, z, yaw, ms = 2500) => G(page, ([x, z, yaw, ms]) => new Promise((res) => {
  const g = RYBAK;
  const ts = g.timeScale;
  g.timeScale = 1;
  g.player.place(x, z, yaw);
  g.input.keys.add('KeyW');
  setTimeout(() => { g.input.keys.delete('KeyW'); g.timeScale = ts; res({ x: g.player.x, z: g.player.z }); }, ms);
}), [x, z, yaw, ms]);

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const a = await open(browser, `${BASE}/?${Q}`, 'А');
  await a.fill('#nm', 'Жамшид');
  await G(a, () => { RYBAK.profile.seenIntro = true; });
  await a.click('[data-a="create"]');
  await a.waitForFunction(() => RYBAK.state === 'lobby' && RYBAK.code.length === 4, null, { timeout: 60000 });
  const code = await G(a, () => RYBAK.code);
  await G(a, () => RYBAK.enterWorld());
  await a.waitForFunction(() => RYBAK.state === 'world', null, { timeout: 240000 });
  await G(a, () => { const g = RYBAK; g.ui.closePanel(); g.input.locked = true; g.input.enabled = true; g.fixedHour = 13; g.forceWx = 'clear'; });

  // ── 1. табличка и покупка ──
  assert.deepEqual(await G(a, () => ({ shown: RYBAK.house.shown, sign: RYBAK.house.sign.visible, blocks: RYBAK.house.state().blocks })), { shown: false, sign: true, blocks: 0 });
  // пока домика нет, мостки свободны: идём на запад сквозь место будущего домика
  const free = await walk(a, -29.6, 10.6, Math.PI / 2, 2200);
  assert.ok(free.x < -32.5, `мостки свободны: ${JSON.stringify(free)}`);
  await G(a, () => { const g = RYBAK; g.player.place(-29.4, 11.0, Math.PI / 2); });
  await prompt(a, /ДОМИК РЫБАКА — 150 000 МОНЕТ/);
  await shot(a, 'h01-sign', 300);
  await G(a, () => RYBAK.input.pressed.add('KeyE'));
  await a.waitForFunction(() => RYBAK.ui.panel === 'home' && !!document.querySelector('[data-a="hbuy"]'));
  assert.ok(await G(a, () => document.querySelector('[data-a="hbuy"]').disabled), 'монет не хватает — кнопка не горит');
  await G(a, () => { const g = RYBAK; g.profile.coins = 260000; g.ui.renderHome(); });
  await a.click('[data-a="hbuy"]');
  await toast(a, /Домик ваш/);
  await a.waitForFunction(() => RYBAK.house.shown, null, { timeout: 10000 });
  const h1 = await G(a, () => ({ coins: RYBAK.profile.coins, st: RYBAK.house.state(), sign: RYBAK.house.sign.visible }));
  assert.equal(h1.coins, 260000 - 150000);
  assert.ok(h1.st.shown && !h1.sign && h1.st.blocks === 8 && h1.st.owner === 'Жамшид', JSON.stringify(h1));
  await G(a, () => RYBAK.ui.closePanel());
  // сквозь стену не пройти (южнее двери), в дверь — можно
  const wall = await walk(a, -28.8, 11.4, Math.PI / 2);
  assert.ok(wall.x > -30.62, `упёрлись в стену: ${JSON.stringify(wall)}`);
  const door = await walk(a, -28.8, 9.8, Math.PI / 2, 1800);
  assert.ok(door.x < -30.6, `прошли в дверь: ${JSON.stringify(door)}`);
  assert.ok(await G(a, () => RYBAK.inHouseNow() && RYBAK.house.door.a > 0.5), 'внутри, дверь открыта');
  // в домике не забрасывают
  await G(a, () => { const g = RYBAK; g.player.place(-31.4, 9.8, Math.PI / 2); g.input.pressed.add('Primary'); });
  await toast(a, /В домике не забросить/);
  assert.equal(await G(a, () => RYBAK.fishing.state), 'idle');
  console.log('  табличка: цена, без монет — нельзя; купили — домик стоит, сквозь стену не пройти, в дверь — можно, внутри не забросить');

  // ── 2. внутри: полка, аквариум, трофеи ──
  await G(a, () => { const g = RYBAK; const p = g.profile; p.stats.tours = 2; p.stats.medals = 3; p.journal.tunec = { n: 1, best: 52.3, at: Date.now() }; g.houseTick(); });
  const tr = await G(a, () => RYBAK.house.state());
  assert.ok(tr.cups === 2 && tr.medals === 3 && tr.record === 'tunec', `кубки, медали, рекорд: ${JSON.stringify(tr)}`);
  // смотрим на полку находок — подсказка, E — панель «Находки»
  await G(a, () => { const g = RYBAK; g.player.place(-33.7, 9.05, 0); g.player.pitch = -0.1; });
  await prompt(a, /ПОЛКА НАХОДОК/);
  await G(a, () => RYBAK.input.pressed.add('KeyE'));
  await a.waitForFunction(() => RYBAK.ui.panel === 'home' && RYBAK.ui.homeTab === 'finds');
  await G(a, () => RYBAK.ui.closePanel());
  // аквариум: место под него, покупка
  await G(a, () => { const g = RYBAK; g.player.place(-31.7, 10.9, Math.PI); g.player.pitch = -0.25; });
  await prompt(a, /МЕСТО ПОД АКВАРИУМ — 50 000 МОНЕТ/);
  await G(a, () => RYBAK.input.pressed.add('KeyE'));
  await a.waitForFunction(() => RYBAK.ui.panel === 'home' && !!document.querySelector('[data-a="abuy"]'));
  await a.click('[data-a="abuy"]');
  await toast(a, /Аквариум стоит на тумбе/);
  assert.ok(await G(a, () => RYBAK.house.tank.visible), 'аквариум на тумбе');
  // мелочь из садка — в аквариум (крупная — нет)
  await G(a, (f) => { const g = RYBAK; g.profile.cooler = f; g.ui.renderHome(); }, [fish('stavrida', 0.25), fish('tunec', 9), fish('kefal', 0.4)]);
  assert.equal(await G(a, () => document.querySelectorAll('[data-a="tadd"]').length), 2, 'в аквариум просятся только двое мелких');
  await a.click('[data-a="tadd"]');
  await toast(a, /в аквариуме/);
  await a.waitForFunction(() => RYBAK.house.state().fish === 1, null, { timeout: 10000 });
  assert.equal(await G(a, () => RYBAK.profile.cooler.length), 2);
  await G(a, () => RYBAK.ui.closePanel());
  await G(a, () => { const g = RYBAK; g.player.place(-31.25, 9.6, Math.PI * 0.92); g.player.pitch = -0.2; });
  await shot(a, 'h02-inside', 400);
  // снаружи рыбку не пустить
  await G(a, () => { const g = RYBAK; g.player.place(-26, 9.8, Math.PI / 2); g.profile.cooler.push({ sp: 'stavrida', w: 0.2, len: 20, trophy: false, junk: false }); g.ui.openPanel('home', { tab: 'aqua' }); });
  assert.match(await G(a, () => document.querySelector('.homep').textContent), /Рыбку пускают дома/);
  await G(a, () => RYBAK.ui.closePanel());
  console.log('  внутри: рекорд, кубки и медали, полка находок, аквариум (покупка, мелочь из садка — только дома)');

  // ── 3. находка с крючка ──
  await G(a, () => { const g = RYBAK; g.onFish('kept', { c: { sp: 'bottle', w: 0.4, len: 0, junk: true }, released: false, xp: 2, find: 1 }); });
  await toast(a, /Записка в бутылке: «.+» — бутылка встанет на полку/);
  await G(a, () => { const g = RYBAK; g.profile.home.finds.bottle = 1; g.houseTick(); });
  assert.equal(await G(a, () => RYBAK.house.state().bottles), 1);
  await G(a, () => RYBAK.ui.openPanel('home', { tab: 'finds' }));
  assert.equal(await G(a, () => document.querySelectorAll('.homep .note').length), 1);
  await G(a, () => RYBAK.ui.closePanel());
  console.log('  находка: записка читается сразу, бутылка на полке, записка — в «Находках»');

  // ── 4. своя лодка: имя, краска, флаг; экран эхолота ──
  await G(a, () => { const g = RYBAK; g.profile.owned.boat = 1; g.profile.owned.sonar = 1; g.fishing.refreshGear(); g.dressBoat(); g.ui.openPanel('home', { tab: 'boat' }); });
  await a.fill('#bname', 'Нерпа');
  await a.click('[data-a="bpaint"][data-id="navy"]');
  await a.click('[data-a="bflag"][data-id="fish"]');
  assert.equal(await G(a, () => document.querySelector('#bname').value), 'Нерпа', 'имя не стёрлось при выборе краски');
  assert.match(await G(a, () => document.querySelector('[data-a="bapply"]').textContent), /ПРИМЕНИТЬ — 13 000/);
  const c0 = await G(a, () => RYBAK.profile.coins);
  await a.click('[data-a="bapply"]');
  await toast(a, /Лодка готова: −13 000/);
  const bl = await G(a, () => { const v = RYBAK.boat.vis; return { look: RYBAK.profile.boatLook, coins: RYBAK.profile.coins, key: v.lookKey, paint: v.paintU.map((u) => u.uPaint.value.w), name: v.paintU.map((u) => u.uNameOn.value) }; });
  assert.deepEqual(bl.look, { paint: 'navy', flag: 'fish', name: 'Нерпа' });
  assert.equal(bl.coins, c0 - 13000);
  assert.equal(bl.key, 'navy|fish|Нерпа');
  if (bl.paint.length) assert.ok(bl.paint.every((w) => w === 1) && bl.name.every((w) => w === 1), `краска и имя на корпусе: ${JSON.stringify(bl)}`);
  await G(a, () => RYBAK.ui.closePanel());
  await a.waitForFunction(() => RYBAK.boat.vis.sonar && RYBAK.boat.vis.sonar.group.visible, null, { timeout: 10000 });
  console.log('  лодка: имя, краска и флаг за 13 000, на корпусе — краска и имя, экран эхолота у руля');

  // ── 5. вдвоём ──
  const b = await open(browser, `${BASE}/?room=${code}&${Q}`, 'Б');
  await b.fill('#nm', 'Нори');
  await G(b, () => { RYBAK.profile.seenIntro = true; });
  await b.click('[data-a="join"]');
  await b.waitForFunction(() => RYBAK.state === 'lobby', null, { timeout: 60000 });
  await G(b, () => RYBAK.enterWorld());
  await b.waitForFunction(() => RYBAK.state === 'world', null, { timeout: 240000 });
  await G(b, () => { const g = RYBAK; g.ui.closePanel(); g.input.locked = true; g.input.enabled = true; g.player.place(-28.5, 9.8, Math.PI / 2); });
  await b.waitForFunction(() => RYBAK.house.shown && RYBAK.house.state().owner === 'Жамшид', null, { timeout: 20000 });
  const hb = await G(b, () => RYBAK.house.state());
  assert.ok(hb.record === 'tunec' && hb.cups === 2 && hb.fish === 1 && hb.tank && hb.bottles === 1, `у друга — домик хозяина: ${JSON.stringify(hb)}`);
  assert.equal(await G(b, () => RYBAK.profile.home.house), 0, 'у самого друга домика нет');
  // лодка хозяина у причала — с краской, флагом и именем
  await b.waitForFunction(() => { for (const p of RYBAK.players.values()) if (p.remote && p.remote.boat && p.remote.boat.lookKey === 'navy|fish|Нерпа') return true; return false; }, null, { timeout: 20000 });
  // друг заходит в гости: у аквариума — «АКВАРИУМ ДРУГА»
  const inB = await walk(b, -28.8, 9.8, Math.PI / 2, 1800);
  assert.ok(inB.x < -30.6, `друг вошёл в дверь: ${JSON.stringify(inB)}`);
  await G(b, () => { const g = RYBAK; g.player.place(-31.7, 10.9, Math.PI); g.player.pitch = -0.25; });
  await prompt(b, /АКВАРИУМ ДРУГА/);
  await shot(b, 'h03-guest', 300);
  // хозяин ушёл — домик пропал
  await G(b, () => { RYBAK.player.place(-26, 9.8, Math.PI / 2); });
  await a.close();
  await b.waitForFunction(() => !RYBAK.house.shown, null, { timeout: 60000 });
  assert.equal(await G(b, () => RYBAK.house.state().blocks), 0, 'стены убраны');
  console.log('  вдвоём: друг видит домик хозяина с рекордом и рыбками и его лодку; хозяин ушёл — домик пропал');

  for (const p of [a, b]) assert.ok(!p.__err, 'ошибок на страницах не было');
  await browser.close();
  console.log('ДЕЛА ПОМИМО РЫБАЛКИ (Б): всё в порядке');
})().catch((e) => { console.error('ПРОВАЛ:', e.message.split('\n').slice(0, 6).join('\n'), '\n', (e.stack || '').split('\n').filter((l) => l.includes('home.cjs')).slice(0, 2).join('\n')); process.exit(1); });
