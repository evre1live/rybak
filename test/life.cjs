// Дела помимо рыбалки, часть «а» (этап 50), в настоящем браузере:
//  1. Кухня на базе: мангал и коптильня стоят на настиле, сквозь них не пройти; у мангала — «КУХНЯ», панель с тремя
//     блюдами; рыба уходит из садка, огонь горит и рыба лежит на решётке, пока готовится; готово — в запас.
//  2. Силы от еды: съел уху — удача (редкая рыба охотнее), копчёную — сила и удача; плашки в углу с временем.
//  3. Телефон (O): заказы жителей — отдать можно только у рынка, монеты и опыт; прогноз погоды; альбом — открытка
//     ложится туда сама; рекорды.
//  4. Вдвоём: угостить друга блюдом — силы у него, блюдо ушло из запаса.
// Запуск: PORT=3111 node test/life.cjs [папка для снимков]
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

  // ── 1. кухня ──
  const k = await G(a, () => {
    const g = RYBAK;
    const K = g.kitchen;
    const gp = K.grill.position;
    const sp = K.smoke.position;
    return { g: [gp.x, gp.y, gp.z], s: [sp.x, sp.y, sp.z], inScene: g.scene.children.includes(K.grill) && g.scene.children.includes(K.smoke) };
  });
  assert.ok(k.inScene, 'мангал и коптильня в сцене');
  assert.ok(Math.abs(k.g[1] - k.s[1]) < 0.01 && k.g[1] > 0.3, `стоят на настиле: ${JSON.stringify(k)}`);
  // сквозь мангал не пройти: идём к нему с запада — упираемся
  const block = await G(a, () => new Promise((res) => {
    const g = RYBAK;
    // шагом и без ускорения времени: при ×3 и редких кадрах в песочнице шаг за кадр длиннее толщины мангала
    const ts = g.timeScale;
    g.timeScale = 1;
    g.player.place(2.4, 6.2, -Math.PI / 2); // смотрим на восток, мангал впереди
    g.input.keys.add('KeyW');
    setTimeout(() => { g.input.keys.delete('KeyW'); g.timeScale = ts; res({ x: g.player.x, z: g.player.z }); }, 2500);
  }));
  assert.ok(block.x < 3.74 + 0.05 && block.x > 3.0, `упёрлись в мангал: ${JSON.stringify(block)}`);
  await prompt(a, /КУХНЯ — ПРИГОТОВИТЬ УЛОВ/);
  await G(a, () => { const g = RYBAK; g.player.place(2.6, 6.9, -1.045); g.player.pitch = -0.42; g.profile.cooler = []; });
  await shot(a, 'l01-kitchen', 300);
  await G(a, () => RYBAK.input.pressed.add('KeyE'));
  await a.waitForFunction(() => RYBAK.ui.panel === 'kitchen' && document.querySelectorAll('.dcard').length === 3);
  assert.ok(await G(a, () => [...document.querySelectorAll('[data-a="cook"]')].every((b) => b.disabled)), 'садок пуст — готовить не из чего');
  // в садке рыба: уха из трёх самых дешёвых мелких
  await G(a, (f) => { const g = RYBAK; g.profile.cooler = f; g.ui.renderKitchen(); }, [fish('stavrida', 0.2), fish('stavrida', 0.3), fish('kefal', 0.6), fish('stavrida', 0.4), fish('tunec', 9.5)]);
  await a.click('[data-a="cook"][data-id="ukha"]');
  await toast(a, /Уха: готовится/);
  const c1 = await G(a, () => ({ cooler: RYBAK.profile.cooler.map((c) => c.sp + ':' + c.w), job: RYBAK.profile.kitchen.grill }));
  assert.equal(c1.cooler.length, 2, `три рыбы ушли: ${JSON.stringify(c1)}`);
  assert.ok(c1.cooler.includes('tunec:9.5'), 'тунец остался');
  assert.equal(c1.job.dish, 'ukha');
  await a.waitForTimeout(600);
  const fire = await G(a, () => ({ on: RYBAK.kitchen.grillFire.on, fish: !!RYBAK.kitchen.onGrill, busy: !!document.querySelector('.dcard.busy') }));
  assert.ok(fire.on > 0.3 && fire.fish && fire.busy, `огонь горит, рыба на решётке: ${JSON.stringify(fire)}`);
  assert.ok(await G(a, () => document.querySelector('[data-a="cook"][data-id="grill"]').disabled), 'мангал занят');
  // коптильня — отдельно: копчёный тунец
  await a.click('[data-a="cook"][data-id="smoked"]');
  await toast(a, /Копчёная рыба: коптится/);
  await G(a, () => RYBAK.ui.closePanel());
  await shot(a, 'l02-cooking', 300);
  // готово: время вышло
  await G(a, () => { const K = RYBAK.profile.kitchen; K.grill.done = Date.now(); K.smoke.done = Date.now(); });
  await toast(a, /Уха — готово/);
  await toast(a, /Копчёная рыба — готово/);
  const ready = await G(a, () => ({ d: RYBAK.profile.dishes, k: RYBAK.profile.kitchen, on: RYBAK.kitchen.grillFire.on }));
  assert.deepEqual([ready.d.ukha, ready.d.smoked], [1, 1], JSON.stringify(ready));
  assert.ok(!ready.k.grill && !ready.k.smoke, 'мангал и коптильня свободны');
  console.log('  кухня: на настиле, сквозь не пройти, уха и копчёный тунец из садка, огонь и рыба на решётке, готово — в запас');

  // ── 2. силы от еды ──
  const base = await G(a, () => ({ rare: RYBAK.fishing.kit.rare, reel: RYBAK.fishing.kit.reel }));
  await G(a, () => RYBAK.ui.openPanel('kitchen'));
  await a.click('[data-a="eat"][data-id="ukha"]');
  await toast(a, /Уха: удача на 10 минут/);
  await a.waitForFunction(() => /Удача \d\d:\d\d/.test(document.querySelector('.buffs').textContent), null, { timeout: 10000 });
  const k1 = await G(a, () => ({ rare: RYBAK.fishing.kit.rare, reel: RYBAK.fishing.kit.reel }));
  assert.ok(k1.rare > base.rare * 1.2 && k1.reel === base.reel, `удача: ${JSON.stringify([base, k1])}`);
  await a.click('[data-a="eat"][data-id="smoked"]');
  await a.waitForFunction(() => /Сила \d\d:\d\d/.test(document.querySelector('.buffs').textContent), null, { timeout: 10000 });
  const k2 = await G(a, () => ({ rare: RYBAK.fishing.kit.rare, reel: RYBAK.fishing.kit.reel }));
  assert.ok(k2.reel > base.reel * 1.1, `сила: ${JSON.stringify(k2)}`);
  await G(a, () => RYBAK.ui.closePanel());
  // кончилось — снасти как были, плашек нет
  await G(a, () => { RYBAK.profile.buffs = {}; });
  await toast(a, /Сила от еды кончилась/);
  await a.waitForFunction(() => document.querySelector('.buffs').textContent === '', null, { timeout: 10000 });
  assert.deepEqual(await G(a, () => ({ rare: RYBAK.fishing.kit.rare, reel: RYBAK.fishing.kit.reel })), base);
  console.log('  силы от еды: уха — удача, копчёная — сила, плашки с временем; кончились — снасти как были');

  // ── 3. телефон ──
  await G(a, () => { RYBAK.input.pressed.add('KeyO'); });
  await a.waitForFunction(() => RYBAK.ui.panel === 'phone' && document.querySelectorAll('.phone .msg').length === 2);
  const ord = await G(a, () => RYBAK.profile.orders.list.map((o) => ({ id: o.id, sp: o.sp, n: o.n, minW: o.minW, coins: o.coins, from: o.from })));
  assert.equal(ord[0].from, 'Дед Матвей');
  assert.ok(await G(a, () => [...document.querySelectorAll('[data-a="ogive"]')].every((b) => b.disabled)), 'рыбы нет — отдать нечего');
  await shot(a, 'l03-phone-orders', 200);
  // рыба для первого заказа в садке, но мы не у рынка — кнопка не горит, подсказка «отдать — у рынка»
  await G(a, (o) => { const g = RYBAK; for (let i = 0; i < o.n; i++) g.profile.cooler.push({ sp: o.sp, w: Math.max(o.minW, 0.3) + i * 0.01, len: 20, trophy: false, junk: false }); g.ui.renderPhone(); }, ord[0]);
  assert.match(await G(a, () => document.querySelector('.phone .msg').textContent), /отдать — у рынка/);
  await G(a, () => RYBAK.ui.closePanel());
  await G(a, () => { const g = RYBAK; g.player.place(-4.2, 12.6, Math.PI / 2); });
  await G(a, () => RYBAK.input.pressed.add('KeyO'));
  await a.waitForFunction(() => RYBAK.ui.panel === 'phone' && !document.querySelector('[data-a="ogive"]').disabled, null, { timeout: 10000 });
  const coins0 = await G(a, () => RYBAK.profile.coins);
  await a.click('[data-a="ogive"]');
  await toast(a, /Заказ отдан/);
  assert.equal(await G(a, () => RYBAK.profile.coins), coins0 + ord[0].coins);
  assert.match(await G(a, () => document.querySelector('.phone .msg').textContent), /ОТДАНО/);
  // погода: сейчас и четыре следующих перемены
  await a.click('[data-a="ptab"][data-id="wx"]');
  const wx = await G(a, () => [...document.querySelectorAll('.phone .wrow')].map((r) => r.textContent));
  assert.equal(wx.length, 5);
  assert.match(wx[0], /сейчас.*Ясно.*клёв/);
  await shot(a, 'l04-phone-weather', 200);
  // рекорды
  await G(a, () => { const g = RYBAK; g.profile.journal = { tunec: { n: 2, best: 31.4, at: Date.now() }, stavrida: { n: 9, best: 0.52, at: Date.now(), by: 'Нори' } }; });
  await a.click('[data-a="ptab"][data-id="top"]');
  const top = await G(a, () => [...document.querySelectorAll('.phone .trow')].map((r) => r.textContent));
  assert.equal(top.length, 2);
  assert.match(top[0], /Тунец.*31,4/);
  assert.match(top[1], /подсачил Нори/);
  await G(a, () => RYBAK.ui.closePanel());
  // открытка ложится в альбом
  await G(a, () => RYBAK.input.pressed.add('KeyP'));
  await a.waitForFunction(() => RYBAK.ui.panel === 'card', null, { timeout: 20000 });
  await G(a, () => RYBAK.ui.closePanel());
  await a.waitForTimeout(500);
  await G(a, () => { RYBAK.ui.phoneTab = 'photo'; RYBAK.ui.openPanel('phone'); });
  await a.waitForFunction(() => document.querySelectorAll('.phone .pth').length === 1, null, { timeout: 10000 });
  await a.click('.phone .pth');
  await a.waitForFunction(() => !!document.querySelector('.phone .pbig img'), null, { timeout: 10000 });
  const big = await G(a, () => { const i = document.querySelector('.phone .pbig img'); return { w: i.naturalWidth, h: i.naturalHeight, cap: document.querySelector('.phone .pbig .cap').textContent }; });
  assert.ok(big.w === 960 && big.h === 540 && /Синий простор|Солнечная бухта/.test(big.cap), JSON.stringify(big));
  await shot(a, 'l05-phone-photo', 200);
  await a.click('[data-a="pdel"]');
  await a.waitForFunction(() => /Альбом пуст/.test(document.querySelector('.phone .pbody').textContent), null, { timeout: 10000 });
  await G(a, () => RYBAK.ui.closePanel());
  console.log('  телефон: заказы (отдать — у рынка), прогноз, рекорды, открытка в альбоме');

  // ── 4. вдвоём: угостить друга ──
  const b = await open(browser, `${BASE}/?room=${code}&${Q}`, 'Б');
  await b.fill('#nm', 'Нори');
  await G(b, () => { RYBAK.profile.seenIntro = true; });
  await b.click('[data-a="join"]');
  await b.waitForFunction(() => RYBAK.state === 'lobby', null, { timeout: 60000 });
  await G(b, () => RYBAK.enterWorld());
  await b.waitForFunction(() => RYBAK.state === 'world', null, { timeout: 240000 });
  await G(b, () => { const g = RYBAK; g.ui.closePanel(); g.input.locked = true; g.input.enabled = true; g.player.place(2.0, 3.6, 0); });
  await G(a, () => { const g = RYBAK; g.player.place(2.4, 4.3, 0); g.profile.dishes = { grill: 1 }; });
  await a.waitForFunction(() => RYBAK.treatTargets().length === 1, null, { timeout: 20000 });
  await G(a, () => RYBAK.ui.openPanel('kitchen'));
  await a.click('[data-a="treat"][data-id="grill"]');
  await toast(a, /Вы угостили Нори/);
  await toast(b, /Жамшид угостил вас: рыба на углях — сила на 10 минут/);
  assert.equal(await G(a, () => RYBAK.profile.dishes.grill), 0);
  assert.ok(await G(b, () => RYBAK.profile.buffs.power > Date.now() + 9 * 60000), 'у друга — сила');
  await b.waitForFunction(() => /Сила/.test(document.querySelector('.buffs').textContent), null, { timeout: 10000 });
  console.log('  вдвоём: угостили друга — у него сила, у нас блюдо ушло из запаса');

  for (const p of [a, b]) assert.ok(!p.__err, 'ошибок на страницах не было');
  await browser.close();
  console.log('ДЕЛА ПОМИМО РЫБАЛКИ (А): всё в порядке');
})().catch((e) => { console.error('ПРОВАЛ:', e.message.split('\n').slice(0, 6).join('\n'), '\n', (e.stack || '').split('\n').filter((l) => l.includes('life.cjs')).slice(0, 2).join('\n')); process.exit(1); });
