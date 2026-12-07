// Камера, кадр и интерфейс (этап 39).
//  1. Облёт при входе на локацию: камера идёт издалека к герою, интерфейс убран, внизу — название места; нажатия
//     до игры не доходят; в конце — вид из глаз, интерфейс и управление на месте. Второй вход — уже без облёта.
//  2. Облёт пропускается любой клавишей; новичку после него открывается памятка.
//  3. В автопроверке «кино» выключено; в обычном браузере его включает и выключает настройка «Кино».
//  4. Кадр с трофеем: герой с уловом в руке виден со стороны, на экране остаётся карточка улова; после кадра рыба
//     по-прежнему в руках; клавиша «в садок» работает и во время кадра; обычная рыба кадра не даёт; любая кнопка
//     геймпада кадр пропускает (этап 64).
//  5. Фоторежим (F): свободная камера, герой на месте, час, приближение, резкость, жест, открытка, выход.
//  6. Блики объектива и резкость после растяжения — без «не чисел»; блик виден, когда солнце в кадре, и гаснет,
//     когда оно за спиной или зашло.
//  7. Интерфейс в движении: счётчик монет набегает (число в тексте — сразу настоящее), монеты летят, новый уровень.
//  8. Телефон: облёт пропускается касанием; кнопка «ЖЕСТ» открывает четыре жеста.
// Запуск: PORT=3111 node test/cine.cjs
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/npm-tools/node_modules/playwright');
const assert = require('node:assert/strict');
const sharp = require('sharp');
const BASE = `http://127.0.0.1:${process.env.PORT || 3111}`;

/** Заставка → лобби. Дальше — enter(page). */
async function boot(browser, query, opt = {}) {
  const ctx = await browser.newContext(opt.ctx || { viewport: { width: 1024, height: 576 } });
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => { page.errors.push(e.message); console.log('PAGEERROR', e.message.slice(0, 300)); });
  await page.goto(`${BASE}/?${query}`);
  await page.waitForFunction(() => window.RYBAK && window.__frames > 3 && RYBAK.state === 'title', null, { timeout: 300000 });
  await page.fill('#nm', 'Кино');
  // локации уже знакомы: облёт мест при первом приезде (этап 63) проверяет test/meets63.cjs, здесь — обычный облёт к герою
  await page.evaluate((seen) => { RYBAK.profile.seenIntro = seen; RYBAK.profile.flown = { bay: 1, lake: 1, keys: 1, blue: 1, cascade: 1, mangrove: 1, marina: 1 }; }, !opt.newbie);
  await (opt.tap ? page.tap('[data-a="solo"]') : page.click('[data-a="solo"]'));
  await page.waitForFunction(() => RYBAK.state === 'lobby', null, { timeout: 60000 });
  return page;
}
async function enter(page) {
  await page.evaluate(() => RYBAK.enterWorld());
  await page.waitForFunction(() => RYBAK.state === 'world', null, { timeout: 180000 });
}
/** На пирс, лицом к воде; мышь «захвачена». */
const ready = (page) => page.evaluate(() => { const g = RYBAK; g.ui.closePanel(); g.input.locked = true; g.input.enabled = true; g.player.place(0, -24.5, 0.32); g.player.pitch = 0; });
/** Ждём, пока игра отсчитает n своих кадров. */
async function frames(page, n) {
  const b = await page.evaluate(() => window.__frames);
  await page.waitForFunction(([b, n]) => window.__frames >= b + n, [b, n], { timeout: 240000 });
}
/** Нарисовать n кадров (страница открыта с ?norender: рисует только по просьбе). */
async function draw(page, n = 1) {
  for (let i = 0; i < n; i++) {
    const b = await page.evaluate(() => { window.__render = true; return window.__rendered || 0; });
    await page.waitForFunction((b) => (window.__rendered || 0) > b, b, { timeout: 120000 });
  }
}
/** Число «не чисел» в буфере кадра (на «высоком»). */
const bad = (page) => page.evaluate(() => {
  const g = RYBAK; if (!g.gfx.post) return 0;
  const r = g.gfx.renderer, rt = g.gfx.post.scene, w = rt.width, h = rt.height;
  const buf = new Uint16Array(w * h * 4);
  r.readRenderTargetPixels(rt, 0, 0, w, h, buf);
  let n = 0;
  for (let i = 0; i < w * h; i++) for (let c = 0; c < 3; c++) if (((buf[i * 4 + c] >> 10) & 31) === 31) { n++; break; }
  return n;
});
/** Точки кадра: уменьшенные (сравнить два кадра) или как есть (мерить резкость). */
const pix = async (page, full) => {
  const s = sharp(await page.screenshot()).removeAlpha();
  const { data, info } = await (full ? s : s.resize(256, 144)).raw().toBuffer({ resolveWithObject: true });
  return { px: data, w: info.width, h: info.height };
};
const differ = (a, b, thr = 30) => {
  let n = 0;
  for (let i = 0; i < a.length; i += 3) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > thr) n++;
  return (n / (a.length / 3)) * 100;
};
const lum = (a) => { let s = 0; for (let i = 0; i < a.length; i += 3) s += a[i] * 0.3 + a[i + 1] * 0.5 + a[i + 2] * 0.2; return s / (a.length / 3); };
/** Резкость кадра: средняя разница точки с четырьмя соседями. */
const edge = ({ px, w, h }) => {
  let s = 0, n = 0;
  const L = (x, y) => { const i = (y * w + x) * 3; return px[i] * 0.3 + px[i + 1] * 0.5 + px[i + 2] * 0.2; };
  for (let y = 1; y < h - 1; y += 2) for (let x = 1; x < w - 1; x += 2) { s += Math.abs(4 * L(x, y) - L(x - 1, y) - L(x + 1, y) - L(x, y - 1) - L(x, y + 1)); n++; }
  return s / n;
};
/** Что сейчас в кадре: где камера относительно героя, виден ли он, что с интерфейсом. */
const look = (page) => page.evaluate(() => {
  const g = RYBAK, c = g.camera.position, p = g.player;
  const v = c.clone().set(p.x, p.y + 1.2, p.z).project(g.camera);
  const m = g.meChar.group.position;
  return {
    cut: g.cut ? g.cut.kind : null, t: g.cut ? g.cut.t : 0, photo: !!g.photo, dist: Math.hypot(c.x - p.x, c.z - p.z), up: c.y - p.y, fov: g.camera.fov,
    hero: [v.x, v.y, v.z], me: g.meChar.group.visible, meAt: Math.hypot(m.x - p.x, m.z - p.z), vm: g.vm.root.visible,
    hud: !g.ui.hud.classList.contains('hidden'), bar: !document.querySelector('#cine').classList.contains('hidden'), barCls: document.querySelector('#cine').className,
    title: document.querySelector('#cine b').textContent, sub: document.querySelector('#cine i').textContent, hint: document.querySelector('#cine span').textContent,
    panel: g.ui.panel, st: g.fishing.state, sit: !!g.player.sit, enabled: g.input.enabled, cinema: document.body.classList.contains('cinema'),
    cross: document.querySelector('#cross').className, held: !!g.selfHeld, yaw: g.player.yaw, px: p.x, pz: p.z
  };
});

// ONLY=4,6 — прогнать только названные части (4 — заодно фоторежим и интерфейс)
const want = (n) => !process.env.ONLY || process.env.ONLY.split(',').includes(n);

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

  // ── 1. облёт при входе ──
  if (want('1')) {
    const page = await boot(browser, 'q=medium&norender&h=12&loc=bay&cine=1');
    await enter(page);
    await page.waitForFunction(() => RYBAK.cut && RYBAK.cut.t > 0.05, null, { timeout: 60000 });
    const a = await look(page);
    assert.equal(a.cut, 'intro');
    assert.ok(!a.hud && a.bar, `интерфейс убран, внизу полоса с названием: ${JSON.stringify(a)}`);
    assert.equal(a.title, 'Солнечная бухта');
    assert.ok(a.sub.length > 5 && /пропустить/.test(a.hint), `подпись и подсказка: «${a.sub}», «${a.hint}»`);
    assert.ok(a.me && a.meAt < 0.01 && !a.vm, 'герой в кадре, рук с удочкой нет');
    assert.ok(a.dist > 40 && a.up > 6, `камера далеко и высоко: ${a.dist.toFixed(1)} м, выше героя на ${a.up.toFixed(1)} м`);
    assert.ok(Math.abs(a.hero[0]) < 0.35 && Math.abs(a.hero[1]) < 0.5 && a.hero[2] < 1, `герой — в середине кадра: ${a.hero.map((v) => v.toFixed(2))}`);
    // нажатия во время облёта до игры не доходят
    await page.evaluate(() => { RYBAK.input.pressed.add('KeyX'); RYBAK.input.pressed.add('Primary'); });
    await frames(page, 3);
    const mid0 = await look(page);
    assert.ok(mid0.cut === 'intro' && !mid0.sit && mid0.st === 'idle', 'во время облёта герой не садится и не забрасывает');
    await page.waitForFunction(() => RYBAK.cut && RYBAK.cut.t > 3, null, { timeout: 120000 });
    const mid = await look(page);
    assert.ok(mid.dist < a.dist - 15 && mid.up < a.up, `камера подлетает: ${a.dist.toFixed(1)} → ${mid.dist.toFixed(1)} м`);
    assert.ok(Math.abs(mid.hero[0]) < 0.35 && Math.abs(mid.hero[1]) < 0.5, 'герой всё ещё в середине кадра');
    assert.ok(Math.abs(mid.yaw - a.yaw) < 1e-6 && Math.abs(mid.px - a.px) < 1e-6, 'сам герой стоит на месте');
    // конец: вид из глаз, интерфейс, управление
    await page.waitForFunction(() => !RYBAK.cut, null, { timeout: 120000 });
    await frames(page, 30);
    const z = await look(page);
    assert.ok(z.hud && !z.bar && !z.me && z.vm, `после облёта — обычный экран игры: ${JSON.stringify(z)}`);
    assert.ok(z.dist < 0.3 && z.fov > 50 && z.enabled && !z.panel, `камера — в глазах героя: ${z.dist.toFixed(2)} м, поле ${z.fov.toFixed(0)}°`);
    await page.evaluate(() => { RYBAK.input.pressed.add('KeyX'); });
    await frames(page, 3);
    assert.ok((await look(page)).sit, 'после облёта клавиши работают (сел)');
    // второй вход — без облёта
    await page.evaluate(() => { RYBAK.player.sit = false; RYBAK.toLobby(); });
    await page.waitForFunction(() => RYBAK.state === 'lobby', null, { timeout: 30000 });
    await frames(page, 3);
    const lb = await page.evaluate(() => ({ me: RYBAK.meChar.group.visible, vm: RYBAK.vm.root.visible, cut: !!RYBAK.cut }));
    assert.ok(lb.me && !lb.vm && !lb.cut, 'в лобби герой стоит в строю, как раньше');
    await enter(page);
    await frames(page, 4);
    const again = await look(page);
    assert.ok(!again.cut && again.hud && again.vm && !again.me, 'второй вход — сразу в игру');
    assert.equal(page.errors.length, 0);
    console.log(`ок: облёт — ${a.dist.toFixed(0)} → ${mid.dist.toFixed(0)} м → вид из глаз; второй вход без него`);
    await page.context().close();
  }

  // ── 2. пропуск клавишей; новичку — памятка ──
  if (want('2')) {
    const page = await boot(browser, 'q=medium&norender&h=12&loc=bay&cine=1', { newbie: true });
    await enter(page);
    await page.waitForFunction(() => RYBAK.cut && RYBAK.cut.t > 0.6, null, { timeout: 60000 });
    const t0 = (await look(page)).t;
    await page.keyboard.press('Space');
    await page.waitForFunction(() => !RYBAK.cut, null, { timeout: 15000 });
    await frames(page, 4);
    const z = await look(page);
    const seen = await page.evaluate(() => RYBAK.profile.seenIntro);
    const tut = await page.evaluate(() => RYBAK.tut.active());
    assert.ok(t0 < 4, 'облёт ещё шёл');
    // этап 53: памятки больше нет — новичка встречает дед Матвей («Первая рыбалка»)
    assert.ok(z.panel === null && seen && tut && !z.bar && !z.me, `облёт пропущен, новичка встречает дед: ${JSON.stringify({ ...z, tut })}`);
    assert.equal(page.errors.length, 0);
    console.log('ок: облёт пропускается клавишей, новичка после него встречает дед');
    await page.context().close();
  }

  // ── 3. выключатель ──
  if (want('3')) {
    const page = await boot(browser, 'q=medium&norender&h=12&loc=bay');
    const g0 = await page.evaluate(() => ({ cine: RYBAK.cine, auto: RYBAK.cineAuto }));
    assert.ok(!g0.cine && !g0.auto, 'в автопроверке «кино» выключено');
    // как в обычном браузере: решает настройка
    const on = await page.evaluate(() => { RYBAK.cineAuto = true; return RYBAK.cine; });
    assert.equal(on, true, 'в обычном браузере «кино» включено');
    await page.evaluate(() => RYBAK.ui.openPanel('settings'));
    await page.click('[data-a="tog"][data-id="cine"]');
    assert.equal(await page.evaluate(() => RYBAK.cine), false, 'настройка «Кино» выключает облёт и кадр с трофеем');
    await page.click('[data-a="tog"][data-id="cine"]');
    assert.equal(await page.evaluate(() => RYBAK.cine), true, 'и включает обратно');
    assert.equal(await page.evaluate(() => { RYBAK.cineUrl = '0'; return RYBAK.cine; }), false, '?cine=0 выключает');
    // выключено — вход сразу в игру
    await page.evaluate(() => RYBAK.ui.closePanel());
    await enter(page);
    await frames(page, 4);
    const z = await look(page);
    assert.ok(!z.cut && z.hud && z.vm, 'без «кино» вход — сразу в игру');
    assert.equal(page.errors.length, 0);
    console.log('ок: «кино» включается настройкой, в автопроверке его нет');
    await page.context().close();
  }

  // ── 4. кадр с трофеем; 5. фоторежим; 7. интерфейс в движении ──
  if (want('4')) {
    const page = await boot(browser, 'q=medium&norender&h=12&loc=bay&cine=0');
    await enter(page);
    await ready(page);
    await page.waitForFunction(() => !!RYBAK.fishing.vm.rod, null, { timeout: 120000 });
    await frames(page, 4);
    // обычная рыба: кадра нет (а «кино» включаем, как будто оно включено у игрока)
    await page.evaluate(() => { const g = RYBAK; g.cineUrl = '1'; g.fishing.startFight('shuka', 0.3, 9); g.fishing.land(); });
    await page.waitForFunction(() => RYBAK.fishing.state === 'landed' && !RYBAK.fishing.fly, null, { timeout: 60000 });
    await page.waitForTimeout(2200);
    const plain = await look(page);
    assert.ok(!plain.cut && plain.vm && plain.st === 'landed', 'обычная рыба — без кадра со стороны');
    await page.evaluate(() => RYBAK.input.pressed.add('KeyE'));
    await page.waitForFunction(() => RYBAK.fishing.state === 'idle', null, { timeout: 30000 });
    // трофей
    await page.evaluate(() => { const f = RYBAK.fishing; f.startFight('shuka', 0.95, 9); f.land(); });
    await page.waitForFunction(() => RYBAK.cut && RYBAK.cut.kind === 'shot' && RYBAK.cut.t > 0.5, null, { timeout: 60000 });
    await frames(page, 3);
    const s = await look(page);
    const more = await page.evaluate(() => { const g = RYBAK, f = g.fishing; return { trophy: f.catch.trophy, landT: f.landT, card: !document.querySelector('#catch').classList.contains('hidden'), rest: getComputedStyle(document.querySelector('.hud-br')).opacity, cardOp: getComputedStyle(document.querySelector('#catch')).opacity, inHand: !!g.selfHeld && (g.selfHeld.parent === g.meChar.j.eL || (!!g.meChar.hero && g.selfHeld.parent === g.meChar.hero.gripL)), mine: f.fish.parent === f.vm.fishSlot || f.fish.parent === f.vm.netSlot }; });
    assert.ok(more.trophy, 'улов — трофей');
    // с этапа 45 улов — в кулаке модели героя (gripL), а не на локте куклы
    assert.ok(s.me && s.meAt < 0.01 && !s.vm && s.held && more.inHand, `герой с уловом в руке виден со стороны: ${JSON.stringify(s)}`);
    assert.ok(s.dist > 2.2 && s.dist < 3.8 && s.up > 0.8 && s.up < 2.2, `камера рядом, на уровне груди: ${s.dist.toFixed(2)} м, ${s.up.toFixed(2)} м`);
    assert.ok(s.hero[0] < -0.05 && s.hero[0] > -0.75 && Math.abs(s.hero[1]) < 0.6, `герой — левее середины кадра (справа карточка): ${s.hero.map((v) => v.toFixed(2))}`);
    assert.ok(s.cinema && more.card && more.cardOp === '1' && s.cross === 'off', `на экране — карточка улова, прицела нет: ${JSON.stringify(more)}`);
    await page.waitForTimeout(500);
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.hud-br')).opacity), '0', 'остальной интерфейс на время кадра убран');
    assert.ok(more.landT <= 1.7, `пока идёт кадр, улов сам в садок не уходит: ${more.landT}`);
    // кадр кончился: рыба по-прежнему в руках
    await page.waitForFunction(() => !RYBAK.cut, null, { timeout: 60000 });
    await frames(page, 30);
    const e = await look(page);
    const still = await page.evaluate(() => { const f = RYBAK.fishing; return { mine: f.fish && (f.fish.parent === f.vm.fishSlot || f.fish.parent === f.vm.netSlot), landT: f.landT, rest: getComputedStyle(document.querySelector('.hud-br')).opacity }; });
    assert.ok(e.st === 'landed' && e.vm && !e.me && !e.held && !e.cinema && e.dist < 0.3 && still.mine, `после кадра — снова вид из глаз, рыба в руках: ${JSON.stringify(e)} ${JSON.stringify(still)}`);
    assert.ok(still.landT < 4, 'время на решение — как после обычного улова');
    await page.evaluate(() => RYBAK.input.pressed.add('KeyE'));
    await page.waitForFunction(() => RYBAK.fishing.state === 'idle', null, { timeout: 30000 });
    // «в садок» прямо во время кадра: кадр обрывается, рыба уходит в садок
    await page.evaluate(() => { const f = RYBAK.fishing; f.startFight('shuka', 0.97, 9); f.land(); });
    await page.waitForFunction(() => RYBAK.cut && RYBAK.cut.kind === 'shot' && RYBAK.cut.t > 0.6, null, { timeout: 60000 });
    await page.keyboard.press('KeyE');
    await page.waitForFunction(() => !RYBAK.cut && RYBAK.fishing.state === 'idle', null, { timeout: 30000 });
    await frames(page, 4);
    const k = await look(page);
    assert.ok(k.vm && !k.me && !k.cinema && k.hud, 'клавиша «в садок» работает и во время кадра');
    // открытка во время кадра — с героем в кадре; кадр она не обрывает, а меню — обрывает
    await page.evaluate(() => { const f = RYBAK.fishing; f.startFight('shuka', 0.97, 9); f.land(); });
    await page.waitForFunction(() => RYBAK.cut && RYBAK.cut.kind === 'shot' && RYBAK.cut.t > 0.6, null, { timeout: 60000 });
    await page.keyboard.press('KeyP');
    await page.waitForFunction(() => RYBAK.ui.panel === 'card' && !RYBAK.cut, null, { timeout: 60000 });
    const card = await page.evaluate(() => ({ url: (RYBAK.pcard.url || '').length, head: RYBAK.pcard.t.head }));
    assert.ok(card.url > 5000, `открытка из кадра с трофеем: ${card.head}`);
    await page.evaluate(() => { RYBAK.ui.closePanel(); RYBAK.input.locked = true; });
    await frames(page, 3);
    await page.evaluate(() => RYBAK.input.pressed.add('KeyE'));
    await page.waitForFunction(() => RYBAK.fishing.state === 'idle', null, { timeout: 30000 });
    // этап 64: с геймпада кадр пропускает любая его кнопка (клавиш у него нет — прежде такой кадр с геймпада не пропускался)
    await page.evaluate(() => { const f = RYBAK.fishing; f.startFight('shuka', 0.97, 9); f.land(); });
    await page.waitForFunction(() => RYBAK.cut && RYBAK.cut.kind === 'shot' && RYBAK.cut.t > 0.6, null, { timeout: 60000 });
    await page.evaluate(() => { RYBAK.input.pad.any = true; });
    await page.waitForFunction(() => !RYBAK.cut, null, { timeout: 15000 });
    assert.equal(await page.evaluate(() => RYBAK.fishing.state), 'landed', 'кнопка геймпада обрывает только кадр — рыба в руках');
    await page.evaluate(() => { RYBAK.cineUrl = '0'; RYBAK.input.pressed.add('KeyE'); });
    await page.waitForFunction(() => RYBAK.fishing.state === 'idle', null, { timeout: 30000 });
    console.log(`ок: кадр с трофеем — камера в ${s.dist.toFixed(1)} м, герой с уловом, карточка на экране; «в садок», открытка и кнопка геймпада работают`);

    // ── 5. фоторежим ──
    await frames(page, 3);
    const before = await look(page);
    await page.keyboard.press('KeyF');
    await page.waitForFunction(() => RYBAK.photo, null, { timeout: 15000 });
    await frames(page, 3);
    const p0 = await look(page);
    assert.ok(p0.photo && !p0.hud && p0.bar && /photo/.test(p0.barCls) && p0.title === 'Фоторежим', `фоторежим: интерфейс убран, внизу подсказки: ${JSON.stringify(p0)}`);
    assert.ok(/открытка/.test(p0.hint) && /выйти/.test(p0.hint), `подсказки: ${p0.hint}`);
    assert.ok(p0.me && p0.meAt < 0.01 && !p0.vm, 'герой в кадре');
    assert.ok(p0.dist > 2.5 && p0.dist < 4 && Math.abs(p0.hero[0]) < 0.3 && Math.abs(p0.hero[1]) < 0.5 && p0.hero[2] < 1, `камера смотрит на героя с трёх метров: ${p0.dist.toFixed(2)} м, ${p0.hero.map((v) => v.toFixed(2))}`);
    const tip = await page.evaluate(() => { const g = RYBAK, f = g.fishing, a = g.camera.position.clone(); g.meChar.rod.tip.getWorldPosition(a); return { bob: f.bob.visible, d: a.distanceTo(f.bob.position), from: !!f.tipFrom }; });
    assert.ok(tip.from && tip.bob && tip.d < 1.2, `снасть висит под кончиком удочки героя: ${JSON.stringify(tip)}`);
    // полёт: вперёд — к герою; сам герой стоит
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(350);
    await page.keyboard.up('KeyW');
    await frames(page, 2);
    const p1 = await look(page);
    assert.ok(p1.dist < p0.dist - 0.4, `W — камера летит вперёд: ${p0.dist.toFixed(2)} → ${p1.dist.toFixed(2)} м`);
    assert.ok(Math.abs(p1.px - before.px) < 1e-6 && Math.abs(p1.pz - before.pz) < 1e-6 && Math.abs(p1.yaw - before.yaw) < 1e-6, 'герой стоит на месте');
    await page.keyboard.down('KeyE');
    await page.waitForTimeout(300);
    await page.keyboard.up('KeyE');
    await frames(page, 2);
    const p2 = await look(page);
    assert.ok(p2.up > p1.up + 0.4, `E — выше: ${p1.up.toFixed(2)} → ${p2.up.toFixed(2)} м`);
    // взгляд мышью крутит камеру, а не героя
    const y0 = await page.evaluate(() => { const y = RYBAK.photo.yaw; RYBAK.input.lookDX += 120; return y; });
    await frames(page, 3);
    const y1 = await page.evaluate(() => ({ y: RYBAK.photo.yaw, pl: RYBAK.player.yaw }));
    assert.ok(Math.abs(y1.y - y0) > 0.15 && Math.abs(y1.pl - before.yaw) < 1e-6, 'мышь поворачивает камеру, герой не поворачивается');
    // час, приближение, размытие, резкость
    const h0 = await page.evaluate(() => RYBAK.fixedHour);
    await page.keyboard.press('BracketRight');
    await frames(page, 2);
    await page.keyboard.press('BracketRight');
    await frames(page, 2);
    const h1 = await page.evaluate(() => ({ h: RYBAK.fixedHour, ph: RYBAK.photo.hour, hint: document.querySelector('#cine span').textContent }));
    assert.ok(h0 === 12 && h1.h === 13 && h1.ph === 13 && /13:00/.test(h1.hint), `] — час вперёд: ${h0} → ${h1.h}; «${h1.hint.slice(0, 120)}»`);
    await page.mouse.move(500, 300);
    await page.mouse.wheel(0, 120);
    await frames(page, 2);
    const fov = await page.evaluate(() => [RYBAK.photo.fov, RYBAK.camera.fov]);
    assert.ok(fov[0] === 49 && Math.abs(fov[1] - 49) < 0.01, `колесо — поле зрения: ${fov}`);
    await page.keyboard.press('KeyG');
    await frames(page, 2);
    assert.equal(await page.evaluate(() => RYBAK.gfx.dof), 0, 'G — размытие фона выключено');
    await page.keyboard.press('KeyG');
    await frames(page, 2);
    const dof = await page.evaluate(() => ({ dof: RYBAK.gfx.dof, near: RYBAK.gfx.dofNear, far: RYBAK.gfx.dofFar, focus: RYBAK.photo.focus }));
    assert.ok(dof.dof === 1 && Math.abs(dof.near - dof.focus * 1.25) < 1e-6 && dof.far > dof.near, `G — размытие включено, резкость по расстоянию: ${JSON.stringify(dof)}`);
    await page.keyboard.down('KeyT');
    await page.waitForTimeout(300);
    await page.keyboard.up('KeyT');
    await frames(page, 2);
    assert.ok((await page.evaluate(() => RYBAK.photo.focus)) > dof.focus * 1.1, 'T — резкость дальше');
    // жест героя — для снимка
    await page.keyboard.press('Digit4');
    await frames(page, 2);
    assert.equal(await page.evaluate(() => RYBAK.emoteT > 0 && RYBAK.emote), 'dance', 'в фоторежиме герой танцует по клавише 4');
    // открытка: Enter — снимок с героем, фоторежим кончается, час возвращается
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => RYBAK.ui.panel === 'card' && !RYBAK.photo, null, { timeout: 60000 });
    const after = await page.evaluate(() => ({ h: RYBAK.fixedHour, url: (RYBAK.pcard.url || '').length, near: RYBAK.gfx.dofNear }));
    assert.ok(after.h === 12 && after.url > 5000 && after.near === 1.6, `открытка сделана, час и резкость вернулись: ${JSON.stringify(after)}`);
    await page.evaluate(() => { RYBAK.ui.closePanel(); RYBAK.input.locked = true; });
    await frames(page, 4);
    const back = await look(page);
    assert.ok(back.hud && back.vm && !back.me && !back.bar && back.dist < 0.3, `после фоторежима — обычный экран игры: ${JSON.stringify(back)}`);
    // выход клавишей F и Esc; в бою фоторежима нет
    await page.keyboard.press('KeyF');
    await page.waitForFunction(() => RYBAK.photo, null, { timeout: 15000 });
    await frames(page, 2);
    await page.keyboard.press('KeyF');
    await page.waitForFunction(() => !RYBAK.photo, null, { timeout: 15000 });
    await frames(page, 3);
    const out = await look(page);
    assert.ok(out.hud && out.vm && !out.me && !out.panel, 'F — выйти из фоторежима');
    await page.evaluate(() => RYBAK.fishing.startFight('shuka', 0.5, 9));
    await frames(page, 2);
    await page.keyboard.press('KeyF');
    await frames(page, 4);
    assert.ok(!(await look(page)).photo, 'во время вываживания фоторежим не включается');
    // с уловом в руках: герой держит рыбу, улов сам в садок не уходит; Esc — выйти (без паузы)
    await page.evaluate(() => RYBAK.fishing.land());
    await page.waitForFunction(() => RYBAK.fishing.state === 'landed' && !RYBAK.fishing.fly, null, { timeout: 60000 });
    await frames(page, 30);
    await page.keyboard.press('KeyF');
    await page.waitForFunction(() => RYBAK.photo, null, { timeout: 15000 });
    await page.waitForTimeout(2500);
    const fishy = await page.evaluate(() => ({ held: !!RYBAK.selfHeld, landT: RYBAK.fishing.landT, st: RYBAK.fishing.state }));
    assert.ok(fishy.held && fishy.st === 'landed' && fishy.landT <= 1.7, `в фоторежиме с уловом герой держит рыбу, время стоит: ${JSON.stringify(fishy)}`);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !RYBAK.photo, null, { timeout: 15000 });
    await frames(page, 3);
    const esc = await look(page);
    assert.ok(!esc.panel && esc.st === 'landed' && esc.vm && !esc.held, `Esc — выйти из фоторежима, без паузы: ${JSON.stringify(esc)}`);
    await page.evaluate(() => RYBAK.input.pressed.add('KeyE'));
    await page.waitForFunction(() => RYBAK.fishing.state === 'idle', null, { timeout: 30000 });
    console.log(`ок: фоторежим — полёт, час ${h0} → ${h1.h}, поле ${fov[0]}°, резкость, жест, открытка, выход`);

    // ── 7. интерфейс в движении ──
    await frames(page, 3);
    const roll = await page.evaluate(() => { const g = RYBAK, box = document.querySelector('#coins'); const was = g.profile.coins; g.profile.coins = was + 12345; g.ui.refreshHud(); return { was, now: g.profile.coins, text: box.textContent.replace(/\D/g, ''), rolling: box.classList.contains('rolling'), roll: (box.dataset.roll || '').replace(/\D/g, '') }; });
    assert.equal(roll.text, String(roll.now), 'число монет в тексте — сразу настоящее');
    assert.ok(roll.rolling && Number(roll.roll) < roll.now, `а на экране оно набегает: ${roll.roll} → ${roll.now}`);
    await page.waitForFunction(() => !document.querySelector('#coins').classList.contains('rolling'), null, { timeout: 15000 });
    // под панелью — без бега; бег — когда панель закрылась
    const under = await page.evaluate(() => { const g = RYBAK, box = document.querySelector('#coins'); g.ui.openPanel('pause'); g.profile.coins += 500; g.ui.refreshHud(); return { text: box.textContent.replace(/\D/g, ''), now: g.profile.coins, rolling: box.classList.contains('rolling') }; });
    assert.ok(under.text === String(under.now) && !under.rolling, 'под открытой панелью счётчик просто меняется');
    const shown = await page.evaluate(() => { RYBAK.ui.closePanel(); RYBAK.input.locked = true; return document.querySelector('#coins').classList.contains('rolling'); });
    assert.ok(shown, 'панель закрылась — монеты набегают на глазах');
    const fly = await page.evaluate(() => { const n = RYBAK.ui.coinsFly(5); return { n, els: document.querySelectorAll('.coinfly').length }; });
    assert.ok(fly.n === 5 && fly.els === 5, `монеты летят в кошелёк: ${JSON.stringify(fly)}`);
    await page.evaluate(() => RYBAK.ui.levelUp(7, 'Знаток'));
    const lv = await page.evaluate(() => ({ n: document.querySelectorAll('.lvlup').length, b: document.querySelector('.lvlup b').textContent, t: document.querySelector('.lvlup span').textContent }));
    assert.ok(lv.n === 1 && lv.b === '7' && lv.t === 'Знаток', `новый уровень — крупно: ${JSON.stringify(lv)}`);
    await page.waitForFunction(() => !document.querySelector('.lvlup') && !document.querySelector('.coinfly'), null, { timeout: 15000 });
    // панель открывается пружиной
    const spring = await page.evaluate(() => { RYBAK.ui.openPanel('tackle'); const p = document.querySelector('#screen .panel'); return p ? getComputedStyle(p).animationName : ''; });
    assert.ok(/spring/.test(spring), `панель открывается пружиной: ${spring}`);
    await page.evaluate(() => RYBAK.ui.closePanel());
    assert.equal(page.errors.length, 0);
    console.log(`ок: интерфейс — счётчик монет набегает (${roll.roll} → ${roll.now}), монеты летят, новый уровень, пружина панели`);
    await page.context().close();
  }

  // ── 6. блики объектива и резкость ──
  if (want('6')) {
    const page = await boot(browser, 'q=high&norender&h=8&loc=bay&w=clear&cine=0', { ctx: { viewport: { width: 640, height: 360 } } }); // кадр поменьше: без видеокарты каждый рисуется секунду
    await enter(page);
    await ready(page);
    // смотрим прямо на солнце
    const sun = await page.evaluate(() => { const g = RYBAK, s = g.world.sunDir; g.player.yaw = Math.atan2(-s.x, -s.z); g.player.pitch = Math.min(1.4, Math.asin(s.y)); g.vm.setVisible(false); document.querySelector('#hud').style.opacity = '0'; return { y: s.y, flare: g.world.atmo.flare }; });
    assert.ok(sun.flare > 0.5, `ясное утро: солнце даёт блик (${sun.flare.toFixed(2)})`);
    await frames(page, 3);
    // время стоит (и игры, и комнаты — по её часам идут волны и облака): два кадра для сравнения должны отличаться
    // только бликом. Сорок кадров — чтобы и блик, и лучи солнца подтянулись до своей силы.
    await page.evaluate(() => { const g = RYBAK; g.timeScale = 0.0001; const T0 = g.nowSec(); g.nowSec = () => T0; });
    await draw(page, 40);
    const on = await page.evaluate(() => { const g = RYBAK, b = new Uint8Array(4); g.gfx.renderer.readRenderTargetPixels(g.gfx.post.sunVis, 0, 0, 1, 1, b); const u = g.gfx.post.final.uniforms.uFlare.value; return { k: u.z, x: u.x, y: u.y, vis: b[0] }; });
    assert.ok(on.k > 0.4 && Math.abs(on.x - 0.5) < 0.1 && Math.abs(on.y - 0.5) < 0.15, `солнце в середине кадра, блик включён: ${JSON.stringify(on)}`);
    assert.ok(on.vis > 180, `небо вокруг солнца открыто: ${on.vis} из 255`);
    const A = await pix(page);
    assert.equal(await bad(page), 0, 'кадр с бликом — без «не чисел»');
    await page.evaluate(() => { RYBAK.gfx.flareOff = true; });
    await draw(page, 28);
    const B = await pix(page);
    const offK = await page.evaluate(() => RYBAK.gfx.post.final.uniforms.uFlare.value.z);
    const d = differ(A.px, B.px, 10);
    assert.ok(offK < 0.004, `блик выключен: ${offK}`);
    assert.ok(d > 1 && lum(A.px) > lum(B.px), `блик виден в кадре: отличается ${d.toFixed(2)} % точек, яркость ${lum(B.px).toFixed(1)} → ${lum(A.px).toFixed(1)}`);
    // солнце за спиной — блика нет; ночью — тоже
    await page.evaluate(() => { RYBAK.gfx.flareOff = false; });
    await draw(page, 10);
    assert.ok((await page.evaluate(() => RYBAK.gfx.post.final.uniforms.uFlare.value.z)) > 0.3, 'блик вернулся');
    await page.evaluate(() => { RYBAK.player.yaw += Math.PI; });
    await frames(page, 3);
    await draw(page, 30);
    const away = await page.evaluate(() => RYBAK.gfx.post.final.uniforms.uFlare.value.z);
    assert.ok(away < 0.004, `солнце за спиной — блика нет: ${away}`);
    await page.evaluate(() => { RYBAK.player.yaw -= Math.PI; RYBAK.fixedHour = 23.5; });
    await frames(page, 3);
    await draw(page, 30);
    const night = await page.evaluate(() => ({ k: RYBAK.gfx.post.final.uniforms.uFlare.value.z, a: RYBAK.world.atmo.flare }));
    assert.ok(night.a === 0 && night.k < 0.004, `ночью блика нет: ${JSON.stringify(night)}`);
    // резкость после растяжения: кадр мельче экрана — контуры возвращаются
    await page.evaluate(() => { const g = RYBAK; g.fixedHour = 12; g.player.yaw = 0.32; g.player.pitch = -0.05; g.player.place(-2, 9, 0); });
    await frames(page, 3);
    await draw(page, 3);
    const full = await page.evaluate(() => ({ k: RYBAK.gfx.post.final.uniforms.uSharp.value, taa: RYBAK.gfx.taaOn() }));
    // в полном разрешении резкость не трогаем — кроме небольшой поправки сглаживания во времени: оно чуть мылит, а с
    // этапа 58 идёт и на «Высокой»
    assert.equal(full.k, full.taa ? 0.3 : 0, `в полном разрешении резкость — только поправка сглаживания во времени: ${JSON.stringify(full)}`);
    await page.evaluate(() => { RYBAK.gfx.setScale(0.7); });
    await draw(page, 3);
    const sh = await page.evaluate(() => ({ k: RYBAK.gfx.post.final.uniforms.uSharp.value, scale: RYBAK.gfx.scale }));
    assert.ok(sh.scale < 0.75 && sh.k > 0.4, `кадр мельче экрана — резкость включена: ${JSON.stringify(sh)}`);
    const S1 = await pix(page, true);
    assert.equal(await bad(page), 0, 'кадр с возвращённой резкостью — без «не чисел»');
    await page.evaluate(() => { RYBAK.gfx.sharpOff = true; });
    await draw(page, 2);
    const S0 = await pix(page, true);
    assert.ok(edge(S1) > edge(S0) * 1.03, `контуры резче: ${edge(S0).toFixed(2)} → ${edge(S1).toFixed(2)}`);
    await page.evaluate(() => { RYBAK.gfx.sharpOff = false; RYBAK.gfx.setScale(1); });
    // кадр с трофеем на «высоком»: фон размыт, «не чисел» нет
    await page.evaluate(() => { const g = RYBAK; g.timeScale = 1; delete g.nowSec; g.vm.setVisible(true); g.player.place(0, -24.5, 0.32); g.cineUrl = '1'; g.fishing.startFight('shuka', 0.95, 9); g.fishing.land(); });
    await page.waitForFunction(() => RYBAK.cut && RYBAK.cut.kind === 'shot', null, { timeout: 120000 });
    await draw(page, 8);
    const shot = await page.evaluate(() => ({ cut: RYBAK.cut && RYBAK.cut.kind, near: RYBAK.gfx.dofNear, far: RYBAK.gfx.dofFar, k: RYBAK.gfx.dofK, held: !!RYBAK.selfHeld }));
    if (shot.cut) {
      assert.ok(shot.near === 4.2 && shot.far === 13 && shot.k > 0.5 && shot.held, `кадр с трофеем: герой резкий, фон размыт: ${JSON.stringify(shot)}`);
      assert.equal(await bad(page), 0, 'кадр с трофеем — без «не чисел»');
    } else console.log('  (кадр с трофеем успел кончиться, пока рисовались кадры: медленная машина)');
    assert.equal(page.errors.length, 0);
    console.log(`ок: блик объектива — ${d.toFixed(2)} % точек кадра, за спиной и ночью гаснет; резкость ${edge(S0).toFixed(2)} → ${edge(S1).toFixed(2)}`);
    await page.context().close();
  }

  // ── 8. телефон ──
  if (want('8')) {
    const page = await boot(browser, 'q=low&norender&h=12&loc=bay&cine=1', { tap: true, ctx: { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } });
    await page.tap('[data-a="start"]');
    await page.waitForFunction(() => RYBAK.state === 'world' && RYBAK.cut && RYBAK.cut.t > 0.6, null, { timeout: 180000 });
    const a = await page.evaluate(() => ({ touch: document.querySelector('#touch').classList.contains('hidden'), hint: document.querySelector('#cine span').textContent }));
    assert.ok(a.touch && /Коснитесь/.test(a.hint), `во время облёта кнопок под пальцами нет: ${JSON.stringify(a)}`);
    await page.touchscreen.tap(420, 150);
    await page.waitForFunction(() => !RYBAK.cut, null, { timeout: 15000 });
    await frames(page, 30);
    const b = await page.evaluate(() => ({ touch: !document.querySelector('#touch').classList.contains('hidden'), em: !document.querySelector('#tEm').classList.contains('hidden'), menu: !document.querySelector('#tEmMenu').classList.contains('hidden'), st: RYBAK.fishing.state, panel: RYBAK.ui.panel }));
    assert.ok(b.touch && b.em && !b.menu && b.st === 'idle' && !b.panel, `облёт пропущен касанием, кнопки на месте, заброса не случилось: ${JSON.stringify(b)}`);
    await page.tap('#tEm');
    await page.waitForFunction(() => !document.querySelector('#tEmMenu').classList.contains('hidden'), null, { timeout: 15000 });
    const box = await page.evaluate(() => { const r = document.querySelector('#tEmMenu').getBoundingClientRect(), a = document.querySelector('#tAct').getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, actL: a.left }; });
    assert.ok(box.l >= 0 && box.t >= 0 && box.r <= box.actL + 4, `выбор жестов помещается на экране и не лезет на главную кнопку: ${JSON.stringify(box)}`);
    await page.tap('#tEmMenu [data-k="Digit4"]');
    await page.waitForFunction(() => RYBAK.emote === 'dance' && RYBAK.emoteT > 0, null, { timeout: 15000 });
    assert.ok(await page.evaluate(() => document.querySelector('#tEmMenu').classList.contains('hidden')), 'после выбора меню жестов закрывается');
    assert.equal(page.errors.length, 0);
    console.log('ок: телефон — облёт пропускается касанием, «ЖЕСТ» открывает четыре жеста');
    await page.context().close();
  }

  await browser.close();
  console.log('ГОТОВО');
})().catch((e) => { console.error('ПРОВАЛ:', e.message, '\n', (e.stack || '').split('\n').slice(1, 4).join('\n')); process.exit(1); });
