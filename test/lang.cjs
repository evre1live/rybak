// Этап 59 «Для новых игроков» — в браузере.
//  1. ?lang=en: заставка, лобби, рыбалка и все панели (настройки, клавиши, снасти, лавка, рынок, журнал, задания,
//     «Как играть» — обе вкладки, телефон, пауза, турнир, кухня) — на экране ни одной русской буквы (что написали
//     игроки — чат и имена — не в счёт: translate="no"); подсказки и надписи, нарисованные в картинку (вывески,
//     таблички), тоже переведены — RYBAK.lang.missing пуст. Подпись к забросу, ленты и сообщения — тоже.
//  2. Язык меняется в настройках: «English» → страница открывается заново по-английски, на заставке ссылка
//     «Русский» → снова по-русски (перевода нет, страница как раньше).
//  3. Свои клавиши: «Взаимодействие» на F (фоторежим — на E, обмен); нажатие F — это E для игры; подсказки на
//     экране показывают F; «Как было» — всё на местах. Esc во время ожидания клавиши — отмена.
//  4. Крупные подсказки: переключатель в настройках — подсказки и сообщения крупнее.
// Запуск: PORT=3111 node test/lang.cjs [папка для снимков]
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/npm-tools/node_modules/playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const BASE = `http://127.0.0.1:${process.env.PORT || 3111}`;
const SHOTS = process.argv[2] || '';
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const ONLY = (process.env.ONLY || '').split(',').filter(Boolean).map(Number);
const run = (n) => !ONLY.length || ONLY.includes(n);

async function open(browser, query, store = null) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  ctx.on('page', (p) => p.on('crash', () => console.log('СТРАНИЦА УПАЛА')));
  if (store) await ctx.addInitScript((s) => { for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); }, store);
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => { page.errors.push(e.message); console.log('PAGEERROR', e.message.slice(0, 300)); });
  await page.goto(`${BASE}/?${query}`);
  await page.waitForFunction(() => window.RYBAK && window.__frames > 3 && RYBAK.state === 'title', null, { timeout: 300000 });
  return page;
}
/** Нарисовать кадр (игра открыта с ?norender) — для снимков. */
const draw = async (page) => {
  const b = await page.evaluate(() => { window.__render = true; return window.__rendered || 0; });
  await page.waitForFunction((b) => (window.__rendered || 0) > b, b, { timeout: 240000, polling: 300 });
};
const snap = async (page, name) => { if (!SHOTS) return; await draw(page); await page.screenshot({ path: `${SHOTS}/${name}.png` }); };
const frames = async (page, n) => {
  const b = await page.evaluate(() => window.__frames);
  await page.waitForFunction(([b, n]) => window.__frames >= b + n, [b, n], { timeout: 240000 });
};
/** Видимые русские буквы на странице (и в подписях), кроме того, что написали игроки (translate="no"). */
const leftovers = (page) => page.evaluate(() => {
  const CYR = /[А-Яа-яЁё]/;
  const out = new Set();
  const vis = (el) => {
    if (!el || el.closest('[translate="no"],script,style,.hidden')) return false;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return false;
    for (let e = el; e && e !== document.body; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
    }
    return true;
  };
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) if (CYR.test(n.nodeValue) && vis(n.parentElement)) out.add(n.nodeValue.trim());
  for (const e of document.querySelectorAll('[title],[placeholder],[aria-label]'))
    for (const a of ['title', 'placeholder', 'aria-label']) {
      const v = e.getAttribute(a);
      if (v && CYR.test(v) && !e.closest('[translate="no"]')) out.add(`@${a}: ${v}`);
    }
  if (CYR.test(document.title)) out.add(`title: ${document.title}`);
  return [...out];
});
const missing = (page) => page.evaluate(() => [...RYBAK.lang.missing]);

(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const bad = [];
  const note = (where, list) => { for (const s of list) bad.push(`${where}: ${s}`); };

  if (run(1)) {
    // ?norender — игра рисует кадр, только когда попросят: программная видеокарта рисует 1280×720 по нескольку
    // секунд, а этой проверке нужен текст страницы (вывески и таблички рисуются в картинку при постройке мира)
    const page = await open(browser, 'lang=en&q=low&norender&h=11&loc=bay&w=clear');
    assert.equal(await page.evaluate(() => RYBAK.lang.id), 'en', 'язык этой загрузки — английский');
    assert.equal(await page.evaluate(() => document.documentElement.lang), 'en');
    note('заставка', await leftovers(page));
    console.log('  заставка — снято');
    await snap(page, `en-title`);
    await page.fill('#nm', 'Tester');
    await page.evaluate(() => { RYBAK.profile.seenIntro = true; RYBAK.profile.xp = 40000; RYBAK.profile.coins = 5000; });
    await page.click('[data-a="solo"]');
    await page.waitForFunction(() => RYBAK.state === 'lobby', null, { timeout: 60000 });
    await frames(page, 4);
    note('лобби', await leftovers(page));
    console.log('  лобби — снято');
    await snap(page, `en-lobby`);
    // панели лобби
    for (const p of ['tackle', 'journal', 'quests', 'editor']) {
      await page.evaluate((p) => RYBAK.ui.openPanel(p), p);
      await frames(page, 2);
      note(`лобби/${p}`, await leftovers(page));
      await page.evaluate(() => RYBAK.ui.closePanel());
    }
    await page.evaluate(() => RYBAK.enterWorld());
    await page.waitForFunction(() => RYBAK.state === 'world', null, { timeout: 180000 });
    await page.evaluate(() => { const g = RYBAK; g.ui.closePanel(); g.input.locked = true; g.input.enabled = true; });
    await frames(page, 30);
    // подпись к забросу и лента — как в игре
    await page.evaluate(() => {
      const g = RYBAK;
      g.ui.castMark({ x: 400, y: 300, ok: true, hot: true, zone: 'Мелководье', dist: 12, depth: 1.5, act: 0.6, who: 'Окунь, Бычок' });
      g.ui.feed('<b>Tester</b> берётся за удочку');
      g.ui.toast('Задание выполнено: Поймать 5 рыб', 'good', 5000);
    });
    await frames(page, 3);
    note('рыбалка', await leftovers(page));
    console.log('  рыбалка — снято');
    await snap(page, `en-world`);
    await page.evaluate(() => RYBAK.ui.castMark(null));
    const panels = ['pause', 'settings', 'keys', 'tackle', 'shop', 'sell', 'journal', 'quests', 'phone', 'tour', 'kitchen', 'top', 'bench'];
    for (const p of panels) {
      const ok = await page.evaluate((p) => { try { RYBAK.ui.openPanel(p); return true; } catch (e) { return String(e); } }, p);
      if (ok !== true) { bad.push(`панель ${p} не открылась: ${ok}`); continue; }
      await frames(page, 3);
      note(`панель ${p}`, await leftovers(page));
      console.log(`  панель ${p} — снято`);
      if (['settings', 'keys', 'shop', 'journal', 'phone'].includes(p)) await snap(page, `en-${p}`);
      await page.evaluate(() => RYBAK.ui.closePanel());
    }
    for (const tab of ['basics', 'keys']) {
      await page.evaluate((tab) => { RYBAK.ui.helpTab = tab; RYBAK.ui.openPanel('help'); }, tab);
      await frames(page, 2);
      note(`как играть/${tab}`, await leftovers(page));
      await snap(page, `en-help-${tab}`);
      await page.evaluate(() => RYBAK.ui.closePanel());
    }
    // вывески и таблички: всё нарисованное в картинку переведено
    const miss = await missing(page);
    note('нарисованное и собранное', miss);
    assert.equal(page.errors.length, 0, `ошибок на странице нет: ${page.errors.join(' | ')}`);
    await page.close();
    if (bad.length) {
      console.log(`ПРОВАЛ: русских кусков на экране — ${bad.length}:\n  ${bad.slice(0, 120).join('\n  ')}`);
      process.exitCode = 1;
    } else console.log(`ок: по-английски — заставка, лобби, рыбалка, ${panels.length} панелей, «Как играть»; без перевода ничего (кроме имён)`);
  }

  if (run(2)) {
    // по-русски: выбор языка в настройках → заново по-английски → ссылка на заставке → снова по-русски
    const page = await open(browser, 'q=low&norender&h=11&loc=bay&w=clear');
    assert.equal(await page.evaluate(() => RYBAK.lang.id), 'ru');
    const ruText = await page.evaluate(() => document.querySelector('[data-a="solo"]').textContent.trim());
    await snap(page, `ru-title`);
    await page.evaluate(() => RYBAK.ui.openPanel('settings'));
    await frames(page, 2);
    await snap(page, `ru-settings`);
    await frames(page, 2);
    await Promise.all([page.waitForNavigation({ timeout: 120000 }), page.selectOption('select[data-set="lang"]', 'en')]);
    await page.waitForFunction(() => window.RYBAK && RYBAK.state === 'title', null, { timeout: 300000 });
    assert.equal(await page.evaluate(() => RYBAK.lang.id), 'en', 'после выбора — английский');
    const enText = await page.evaluate(() => document.querySelector('[data-a="solo"]').textContent.trim());
    assert.ok(!/[А-Яа-яЁё]/.test(enText) && enText !== ruText, `кнопка по-английски: «${ruText}» → «${enText}»`);
    assert.equal(await page.evaluate(() => localStorage.getItem('rybak.lang')), 'en', 'выбор запомнен');
    await snap(page, `en-title2`);
    await Promise.all([page.waitForNavigation({ timeout: 120000 }), page.click('[data-a="lang"]')]);
    await page.waitForFunction(() => window.RYBAK && RYBAK.state === 'title', null, { timeout: 300000 });
    assert.equal(await page.evaluate(() => RYBAK.lang.id), 'ru', 'ссылка на заставке — обратно по-русски');
    assert.equal(await page.evaluate(() => document.querySelector('[data-a="solo"]').textContent.trim()), ruText);
    console.log(`ок: язык меняется в настройках и ссылкой на заставке: «${ruText}» ↔ «${enText}»`);
    await page.close();
  }

  if (run(3) || run(4)) {
    const page = await open(browser, 'q=low&norender&h=11&loc=bay&w=clear');
    await page.fill('#nm', 'Клавиши');
    await page.evaluate(() => { RYBAK.profile.seenIntro = true; });
    await page.click('[data-a="solo"]');
    await page.waitForFunction(() => RYBAK.state === 'lobby', null, { timeout: 60000 });
    await page.evaluate(() => RYBAK.enterWorld());
    await page.waitForFunction(() => RYBAK.state === 'world', null, { timeout: 180000 });
    await page.evaluate(() => { const g = RYBAK; g.ui.closePanel(); });
    await frames(page, 10);
    if (run(3)) {
      await page.evaluate(() => RYBAK.ui.openPanel('settings'));
      await page.click('[data-a="open"][data-p="keys"]');
      await page.click('[data-a="keybind"][data-id="KeyE"]');
      assert.ok(await page.evaluate(() => RYBAK.ui.capture === 'KeyE'), 'ждём клавишу для «Взаимодействия»');
      await page.keyboard.press('Escape');
      assert.ok(await page.evaluate(() => !RYBAK.ui.capture && RYBAK.ui.panel === 'keys'), 'Esc — отмена, панель на месте');
      await page.click('[data-a="keybind"][data-id="KeyE"]');
      await page.keyboard.press('Digit1');
      assert.ok(await page.evaluate(() => RYBAK.ui.capture === 'KeyE'), 'цифры занимать нельзя — ждём дальше');
      await page.keyboard.press('KeyF');
      const keys = await page.evaluate(() => JSON.parse(localStorage.getItem('rybak.settings.v1')).keys);
      assert.deepEqual(keys, { KeyE: 'KeyF', KeyF: 'KeyE' }, 'E → F, фоторежим → E (обмен), и это запомнено');
      const shown = await page.evaluate(() => document.querySelector('[data-a="keybind"][data-id="KeyE"] kbd').textContent);
      assert.equal(shown, 'F', 'в списке у «Взаимодействия» — F');
      await page.evaluate(() => RYBAK.ui.closePanel());
      await page.evaluate(() => { const g = RYBAK; g.input.locked = true; g.input.enabled = true; });
      // нажатие F — для игры это E; подсказки с «E» показывают F
      await page.keyboard.down('KeyF');
      const held = await page.evaluate(() => [RYBAK.input.keys.has('KeyE'), RYBAK.input.keys.has('KeyF')]);
      await page.keyboard.up('KeyF');
      assert.deepEqual(held, [true, false], 'F держат — игра видит E');
      await page.evaluate(() => RYBAK.ui.feed('<kbd>E</kbd> Взаимодействие · <kbd>F</kbd> Фоторежим · <kbd>W</kbd> вперёд'));
      await frames(page, 2);
      const kb = await page.evaluate(() => [...document.querySelectorAll('#feed kbd')].slice(-3).map((k) => k.textContent));
      assert.deepEqual(kb, ['F', 'E', 'W'], `подсказки показывают клавиши игрока: ${kb}`);
      // как было
      await page.evaluate(() => { RYBAK.ui.openPanel('keys'); });
      await page.click('[data-a="keyreset"]');
      const k2 = await page.evaluate(() => JSON.parse(localStorage.getItem('rybak.settings.v1')).keys);
      assert.deepEqual(k2, {}, '«Как было» — пересадок нет');
      await page.evaluate(() => RYBAK.ui.closePanel());
      await page.evaluate(() => RYBAK.ui.feed('<kbd>E</kbd> снова E'));
      await frames(page, 2);
      assert.equal(await page.evaluate(() => [...document.querySelectorAll('#feed kbd')].pop().textContent), 'E');
      console.log('ок: свои клавиши — обмен E↔F, нажатие F = E для игры, подсказки с F, Esc — отмена, цифры не занять, «Как было»');
    }
    if (run(4)) {
      const before = await page.evaluate(() => { RYBAK.ui.toast('Проверка', '', 9000); return document.querySelector('.toast').getBoundingClientRect().height; });
      await page.evaluate(() => RYBAK.ui.openPanel('settings'));
      await page.click('[data-a="tog"][data-id="bigHints"]');
      const st = await page.evaluate(() => [document.body.classList.contains('big'), JSON.parse(localStorage.getItem('rybak.settings.v1')).bigHints]);
      assert.deepEqual(st, [true, true], 'крупные подсказки включены и запомнены');
      await page.evaluate(() => RYBAK.ui.closePanel());
      await frames(page, 2);
      const after = await page.evaluate(() => { RYBAK.ui.toast('Проверка 2', '', 9000); const t = [...document.querySelectorAll('.toast')].pop(); return t.getBoundingClientRect().height; });
      assert.ok(after > before * 1.15, `сообщение крупнее: ${before.toFixed(1)} → ${after.toFixed(1)} точек`);
      await snap(page, `big-hints`);
      console.log(`ок: крупные подсказки — сообщение ${before.toFixed(1)} → ${after.toFixed(1)} точек`);
    }
    assert.equal(page.errors.length, 0, `ошибок на странице нет: ${page.errors.join(' | ')}`);
    await page.close();
  }
  await browser.close();
})().catch((e) => { console.error('ПРОВАЛ:', e.message); process.exit(1); });
