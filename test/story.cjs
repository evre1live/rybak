// Истории и события по часам (этап 51), в настоящем браузере:
//  1. Сосновое озеро, 4:55: игрок у Избушки, рядом в лодке егерь Савелий (этап 60; до него — Арчи). Через пару секунд после входа начинается история
//     «Пузыри над Ямой»: строка внизу (кто, что сказал, цель шага), облачко над Савелием, лента; в углу — «История · 1/6».
//     Два хариуса (один — настоящим путём улова, 'kept') — шаг готов: награда, следующая реплика, счётчик в углу.
//     Панель «Задания»: карточка истории (кто, шаг, цель, награда, шесть точек) и истории других мест.
//  2. Косяк: часы комнаты — в середину сегодняшнего косяка: сообщение «Пошёл косяк», рыба косяка в наборе снастей
//     (fishing.kit.run), ведущий радио говорит о нём. Гроза на подходе — предупреждение и строка для радио.
//  3. Последний шаг — чудище вдвоём: под кодом не в счёт, честно — история пройдена, строка «ИСТОРИЯ ПРОЙДЕНА».
//  4. Новичок в бухте: пока идёт «Первая рыбалка», история ждёт; обучение пропустили — история деда Матвея началась.
//  5. По-английски (?lang=en): строка внизу, угол экрана и карточка в «Заданиях» — без русских букв, словарь полон.
// Запуск: PORT=3111 node test/story.cjs [папка для снимков]
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/npm-tools/node_modules/playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const out = process.argv[2] || '/tmp/rybak-shots';
fs.mkdirSync(out, { recursive: true });
const BASE = `http://127.0.0.1:${process.env.PORT || 3111}`;
const ROOT = path.join(__dirname, '..');

async function open(browser, url, name, { veteran = true } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error' && !/429/.test(m.text())) console.log(`[${name}] console.error`, m.text().slice(0, 300)); });
  page.on('pageerror', (e) => { console.log(`[${name}] PAGEERROR`, e.message.slice(0, 500)); page.__err = (page.__err || 0) + 1; });
  await page.goto(url);
  await page.waitForFunction(() => window.RYBAK && window.__frames > 3 && !window.RYBAK.booting, null, { timeout: 180000 });
  await page.fill('#nm', 'Жамшид');
  // опытный рыбак: все локации открыты, обучение не начинается; новичок — как есть
  if (veteran) await page.evaluate(() => { RYBAK.profile.seenIntro = true; RYBAK.profile.xp = 900000; });
  await page.click('[data-a="create"]');
  await page.waitForFunction(() => RYBAK.state === 'lobby' && RYBAK.code.length === 4, null, { timeout: 60000 });
  await page.evaluate(() => RYBAK.enterWorld());
  await page.waitForFunction(() => RYBAK.state === 'world', null, { timeout: 240000 });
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
const tut = (page) => G(page, () => {
  const e = document.querySelector('#tut');
  return e ? { on: e.classList.contains('on'), story: e.classList.contains('story'), who: (e.querySelector('.th b') || {}).textContent || '', head: (e.querySelector('.th span') || {}).textContent || '', say: (e.querySelector('.ts') || {}).textContent || '', todo: (e.querySelector('.tt') || {}).textContent || '' } : null;
});
const corner = (page) => G(page, () => [...document.querySelectorAll('#quests .qh, #quests .q')].map((e) => [...e.children].map((c) => c.textContent.trim()).filter(Boolean).join(' ')).join(' '));
const toasts = (page) => G(page, () => [...document.querySelectorAll('#toasts .toast')].map((t) => t.textContent).join(' | '));
const feed = (page) => G(page, () => [...document.querySelectorAll('#feed div')].map((t) => t.textContent).join(' | '));
/** Строку жителя убрать сразу (ждать её 6–13 с — долго): следующая из очереди покажется на следующем тике. */
const nextCard = (page) => G(page, () => { if (RYBAK.story.card) RYBAK.story.card.until = 0; });

(async () => {
  const E = await import(path.join(ROOT, 'shared/events.js'));
  const L = await import(path.join(ROOT, 'shared/locations.js'));
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });

  // ── 1. Сосновое озеро: история егеря Савелия ──
  const a = await open(browser, `${BASE}/?q=low&norender&ts=1&h=4.9&loc=lake`, 'озеро');
  await G(a, () => { const g = RYBAK; g.story.wait = 1e9; g.ui.closePanel(); g.input.locked = true; g.input.enabled = true; g.fixedHour = 4.92; g.forceWx = 'clear'; });
  assert.deepEqual(await G(a, () => RYBAK.profile.story), {}, 'история ещё не начата');
  await a.waitForFunction(() => RYBAK.locals.fishers.length === 1 && RYBAK.locals.fishers[0].r.boat && RYBAK.locals.fishers[0].r.boat.model && RYBAK.locals.fishers[0].vis, null, { timeout: 90000 });
  // игрок на мостках Избушки, Савелий рядом в лодке; поздоровался — ждём, пока облачко погаснет
  await G(a, () => { const g = RYBAK; g.player.place(-17.6, -109.5, Math.PI * 0.82); g.player.pitch = -0.12; });
  await a.waitForTimeout(6500);
  const coins0 = await G(a, () => RYBAK.profile.coins);
  await G(a, () => { RYBAK.story.wait = 0; });
  await a.waitForFunction(() => RYBAK.profile.story.lake && document.querySelector('#tut.on.story'), null, { timeout: 15000 });
  let t = await tut(a);
  assert.equal(t.who, 'Егерь Савелий', 'рассказывает Савелий — сам, он рядом (не по рации)');
  assert.match(t.head, /НОВАЯ ИСТОРИЯ · Пузыри над Ямой/);
  assert.match(t.say, /^Сорок лет я егерем на этом озере/);
  assert.match(t.todo, /Поймать: хариус — 2 шт\. · 0 из 2/);
  const ranger = await G(a, () => { const f = RYBAK.locals.resident('savely'); return { say: f.sayT > 0 ? f.say : '' }; });
  assert.match(ranger.say, /^Сорок лет/, 'облачко над Савелием');
  assert.match(await corner(a), /История · 1\/6 Поймать: хариус — 2 шт\. 0 \/ 2/);
  assert.match(await feed(a), /Новая история: Пузыри над Ямой — Егерь Савелий/);
  assert.deepEqual(await G(a, () => RYBAK.profile.story.lake), { s: 0, c: 0 });
  await shot(a, 's01-lake-story-start');
  // хариус настоящим путём улова: карточка «в садок» → задания дня и история
  await G(a, () => RYBAK.onFish('kept', { c: { sp: 'harius', w: 0.62, len: 33, trophy: false, junk: false }, zone: 'falls', xp: 12, released: false }));
  assert.deepEqual(await G(a, () => RYBAK.profile.story.lake), { s: 0, c: 1 }, 'первый хариус засчитан');
  assert.match(await toasts(a), /История: 1 из 2/);
  // окунь — не в счёт; хариус «под кодом» — не в счёт
  await G(a, () => RYBAK.onFish('kept', { c: { sp: 'okun', w: 0.3, len: 25, trophy: false, junk: false }, zone: 'pier', xp: 5, released: false }));
  await G(a, () => RYBAK.onFish('kept', { c: { sp: 'harius', w: 0.6, len: 33, trophy: false, junk: false, cheat: true }, zone: 'falls', xp: 0, released: false, cheat: true }));
  assert.deepEqual(await G(a, () => RYBAK.profile.story.lake), { s: 0, c: 1 }, 'окунь и улов под кодом не в счёт');
  await G(a, () => RYBAK.onFish('kept', { c: { sp: 'harius', w: 0.7, len: 34, trophy: false, junk: false }, zone: 'falls', xp: 12, released: false }));
  assert.deepEqual(await G(a, () => RYBAK.profile.story.lake), { s: 1, c: 0 }, 'шаг 1 готов');
  assert.match(await toasts(a), /«Пузыри над Ямой»: шаг 1 из 6 — готово! \+150 монет, опыт \+100/);
  assert.equal(await G(a, () => RYBAK.profile.coins), coins0 + 150, '+150 монет (за рыбу в садок монет не дают)');
  assert.match(await corner(a), /История · 2\/6 Поймать: налим/);
  await nextCard(a);
  await a.waitForFunction(() => /ШАГ 2 ИЗ 6/.test((document.querySelector('#tut .th span') || {}).textContent || ''), null, { timeout: 8000 });
  t = await tut(a);
  assert.match(t.say, /^Налим выходит ночью/);
  assert.match(t.todo, /^Поймать: налим$/);
  // шаг записан в сохранение (оно пишется через 0,3 с после изменения)
  await a.waitForTimeout(600);
  assert.deepEqual(await G(a, () => JSON.parse(localStorage.getItem('rybak.profile.v1')).story), { lake: { s: 1, c: 0 } });
  // панель «Задания»: карточка истории сверху
  await G(a, () => RYBAK.ui.openPanel('quests'));
  const card = await G(a, () => {
    const c = document.querySelector('.qcard.story');
    return c && { title: c.querySelector('.qt b').textContent, dots: c.querySelectorAll('.dots i').length, ok: c.querySelectorAll('.dots i.ok').length, on: c.querySelectorAll('.dots i.on').length, say: c.querySelector('.say').textContent, goal: c.querySelector('.sg').textContent, qr: c.querySelector('.qr').textContent, other: document.querySelector('.qother').textContent, h1: document.querySelector('.questp h1').textContent, sec: document.querySelector('.qsec').textContent };
  });
  assert.ok(card, 'карточка истории есть');
  assert.deepEqual([card.title, card.dots, card.ok, card.on], ['Пузыри над Ямой', 6, 1, 1]);
  assert.match(card.say, /^Егерь Савелий: Налим выходит ночью/);
  assert.match(card.goal, /Поймать: налим/);
  assert.match(card.qr, /Шаг 2 из 6.*300.*ОПЫТ \+200/);
  assert.match(card.other, /Истории других мест: Солнечная бухта — не начата/);
  assert.deepEqual([card.h1, card.sec], ['ЗАДАНИЯ', 'ЗАДАНИЯ ДНЯ']);
  assert.equal(await G(a, () => !!document.querySelector('#tut.on')), false, 'открыли панель — строки внизу нет');
  await shot(a, 's02-lake-quests-panel');
  await G(a, () => RYBAK.ui.closePanel());

  // ── 2. Косяк и гроза ──
  const seed = await G(a, () => RYBAK.seed);
  const lake = L.LOCATIONS.find((l) => l.id === 'lake');
  const T0 = await G(a, () => RYBAK.nowSec());
  const day = Math.floor(T0 / 2880) + 2;
  const run = E.fishRun(seed, 'lake', day);
  const from = (await import(path.join(ROOT, 'shared/data.js'))).realAtHour(day, run.h0, lake.start ?? 8, lake.dayShare);
  const to = (await import(path.join(ROOT, 'shared/data.js'))).realAtHour(day, run.h1, lake.start ?? 8, lake.dayShare);
  const setT = (want) => G(a, (w) => { const g = RYBAK; g.t0 += (g.nowSec() - w) * 1000; }, want);
  await setT(from - 60); // за час игры (~140 с) до начала — «скоро»
  // ждём пересчёта на тике: сегодняшний косяк мог уже идти или быть «скоро» — нужен именно этот, через двое суток
  await a.waitForFunction((d) => RYBAK.story.run && RYBAK.story.run.soon && RYBAK.story.run.day === d, day, { timeout: 8000 });
  assert.match(await toasts(a), /пойдёт косяк/);
  assert.equal(await G(a, () => RYBAK.fishing.cheatKit().run), null, 'ещё не идёт — клёв как обычно');
  await setT((from + to) / 2);
  await a.waitForFunction((d) => RYBAK.story.run && RYBAK.story.run.on && RYBAK.story.run.day === d, day, { timeout: 8000 });
  const fname = (await import(path.join(ROOT, 'shared/data.js'))).FISH_BY_ID[run.sp].name;
  assert.match(await toasts(a), new RegExp(`Пошёл косяк: ${fname.toLowerCase()}`));
  assert.match(await feed(a), new RegExp(`Косяк: ${fname}`));
  assert.equal(await G(a, () => RYBAK.fishing.cheatKit().run), run.sp, 'рыба косяка — в наборе снастей');
  assert.equal(await G(a, () => RYBAK.fishing.kit.run), run.sp, 'и у донки');
  assert.match(await G(a, () => RYBAK.radioNews().run || ''), /идёт косяк/, 'ведущий радио знает');
  await shot(a, 's03-lake-run');
  await setT(to + 30);
  await a.waitForFunction(() => !RYBAK.story.run, null, { timeout: 8000 });
  assert.equal(await G(a, () => RYBAK.fishing.cheatKit().run), null, 'косяк ушёл');
  assert.match(await feed(a), /Косяк ушёл/);
  // гроза на подходе: следующая погода — гроза, до неё полторы минуты
  const storm = await G(a, () => {
    const g = RYBAK;
    g.weather = { ...g.weather, kind: 'clear', from: 'clear', to: 'storm', nextIn: 95 };
    g.story.events();
    return { radio: g.story.radio().storm || '' };
  });
  assert.match(await toasts(a), /Гроза на подходе/);
  assert.match(storm.radio, /Штормовое предупреждение/);

  // ── 3. Последний шаг: чудище вдвоём ──
  await G(a, () => { RYBAK.profile.story.lake = { s: 5, c: 0 }; RYBAK.ui.questTracker(); });
  assert.match(await corner(a), /История · 6\/6 Взять вдвоём: Несси \(Яма, на рассвете или в тумане\)/);
  await G(a, () => RYBAK.afterBeast({ id: 'nessie', name: 'Несси' }, true));
  assert.deepEqual(await G(a, () => RYBAK.profile.story.lake), { s: 5, c: 0 }, 'под кодом не в счёт');
  await G(a, () => RYBAK.afterBeast({ id: 'kraken', name: 'Кракен' }, false));
  assert.deepEqual(await G(a, () => RYBAK.profile.story.lake), { s: 5, c: 0 }, 'чужое чудище не в счёт');
  const c5 = await G(a, () => RYBAK.profile.coins);
  await G(a, () => RYBAK.afterBeast({ id: 'nessie', name: 'Несси' }, false));
  assert.deepEqual(await G(a, () => RYBAK.profile.story.lake), { s: 6, c: 0 }, 'история пройдена');
  assert.equal(await G(a, () => RYBAK.profile.coins), c5 + 5000);
  assert.match(await feed(a), /История Пузыри над Ямой пройдена — Егерь Савелий благодарит/);
  assert.doesNotMatch(await corner(a), /История ·/, 'в углу истории больше нет');
  for (let i = 0; i < 4; i++) {
    t = await tut(a);
    if (/ИСТОРИЯ ПРОЙДЕНА/.test(t.head)) break;
    await nextCard(a);
    await a.waitForTimeout(1300);
  }
  assert.match(t.head, /ИСТОРИЯ ПРОЙДЕНА · Пузыри над Ямой/);
  assert.match(t.say, /^Сорок лет я смотрел/);
  await G(a, () => RYBAK.ui.openPanel('quests'));
  assert.match(await G(a, () => document.querySelector('.qcard.story').className), /done/);
  assert.equal(a.__err || 0, 0, 'без ошибок на странице');
  await a.context().close();

  // ── 4. Новичок в бухте: история ждёт конца обучения ──
  const b = await open(browser, `${BASE}/?q=low&norender&ts=1&h=11&loc=bay`, 'бухта', { veteran: false });
  await b.waitForFunction(() => RYBAK.tut && RYBAK.tut.active(), null, { timeout: 30000 });
  await b.waitForTimeout(6000);
  assert.equal(await G(b, () => !!RYBAK.profile.story.bay), false, 'пока идёт обучение — история не начинается');
  assert.doesNotMatch(await G(b, () => (document.querySelector('#tut .th span') || {}).textContent || ''), /ИСТОРИЯ/, 'строка внизу — обучения');
  await G(b, () => { RYBAK.tut.skip(); RYBAK.ui.closePanel(); });
  await b.waitForFunction(() => RYBAK.profile.story.bay && document.querySelector('#tut.on.story'), null, { timeout: 20000 });
  t = await tut(b);
  assert.match(t.who, /^Дед Матвей/);
  assert.match(t.head, /НОВАЯ ИСТОРИЯ · Спина величиной с остров/);
  assert.match(t.todo, /Поймать: окунь — 3 шт\./);
  await shot(b, 's04-bay-story-after-tutorial');
  assert.equal(b.__err || 0, 0, 'без ошибок на странице');
  await b.context().close();

  // ── 5. По-английски ──
  const c = await open(browser, `${BASE}/?lang=en&q=low&norender&ts=1&h=12&loc=cascade`, 'english');
  await G(c, () => { RYBAK.ui.closePanel(); });
  await c.waitForFunction(() => RYBAK.profile.story.cascade && document.querySelector('#tut.on.story'), null, { timeout: 30000 });
  const cyr = /[А-Яа-яЁё]/;
  t = await tut(c);
  for (const k of ['who', 'head', 'say', 'todo']) assert.doesNotMatch(t[k], cyr, `строка внизу по-английски: ${k} = ${t[k]}`);
  assert.match(t.head, /NEW STORY · A Rainbow over the Cauldron/);
  assert.doesNotMatch(await corner(c), cyr, 'угол экрана по-английски');
  await shot(c, 's05-en-story');
  await G(c, () => RYBAK.ui.openPanel('quests'));
  const en = await G(c, () => document.querySelector('.questp').textContent.replace(/\s+/g, ' '));
  assert.doesNotMatch(en, cyr, `панель «Задания» по-английски: ${en.match(/.{0,40}[А-Яа-яЁё].{0,40}/) || ''}`);
  assert.match(en, /STORY/);
  assert.deepEqual(await G(c, () => [...RYBAK.lang.missing]), [], 'словарь полон');
  await shot(c, 's06-en-quests');
  assert.equal(c.__err || 0, 0, 'без ошибок на странице');
  await browser.close();
  console.log('ИСТОРИИ: ВСЁ ВЕРНО');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
