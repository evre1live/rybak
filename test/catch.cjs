// Улов (этап 35).
//  1. Рыба из воды мокрая и живая: блестит (uWet), первые секунды бьётся сильнее, чем потом; показана боком.
//  2. На «высоком», пока рыба в руках, фон размыт (глубина резкости), после решения по улову — снова резкий;
//     на «среднем» размытия нет.
//  3. Карточка улова: вес и длина «набегают» и встают на свои значения; отметки на месте.
//  4. Вал от существа: встряска камеры, капли на «стекле», круги на воде — без ошибок.
// Запуск: PORT=3111 node test/catch.cjs
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/npm-tools/node_modules/playwright');
const assert = require('node:assert/strict');
const BASE = `http://127.0.0.1:${process.env.PORT || 3111}`;

async function open(browser, query) {
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 } });
  page.errors = [];
  page.on('pageerror', (e) => { page.errors.push(e.message); console.log('PAGEERROR', e.message.slice(0, 300)); });
  await page.goto(`${BASE}/?${query}`);
  await page.waitForFunction(() => window.RYBAK && window.__frames > 3 && RYBAK.state === 'title', null, { timeout: 300000 });
  await page.fill('#nm', 'Улов');
  await page.evaluate(() => { RYBAK.profile.seenIntro = true; });
  await page.click('[data-a="solo"]');
  await page.waitForFunction(() => RYBAK.state === 'lobby', null, { timeout: 60000 });
  await page.evaluate(() => RYBAK.enterWorld());
  await page.waitForFunction(() => RYBAK.state === 'world', null, { timeout: 180000 });
  await page.evaluate(() => {
    const g = RYBAK; g.ui.closePanel(); g.input.locked = true; g.input.enabled = true; g.fixedHour = 12; g.forceWx = 'clear'; g.player.place(0, -24.5, 0.32);
    // игра идёт по нашей команде: ровно столько кадров, сколько скажем (в окне без видеокарты по часам ждать нельзя)
    window.__go = (sec) => { const raf = window.requestAnimationFrame; window.requestAnimationFrame = () => 0; let now = performance.now(); g.last = now; for (let t = 0; t < sec; t += 1 / 60) { now += 1000 / 60; g.frame(now); } window.requestAnimationFrame = raf; g.last = performance.now(); };
  });
  return page;
}

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

  // ── «высокое» ──
  const page = await open(browser, 'q=high&norender&h=12&loc=bay');
  await page.waitForFunction(() => !!RYBAK.fishing.vm.rod, null, { timeout: 120000 });
  const st = await page.evaluate(async () => {
    const g = RYBAK, f = g.fishing;
    const draw = () => g.gfx.render(g.scene, g.camera, 1);
    draw(); draw();
    const dof0 = g.gfx.dofK || 0;
    f.startFight('shuka', 0.5, 9);
    f.land();
    window.__go(0.25);
    const flying = { fly: !!f.fly, dofT: g.gfx.dof };
    // ждём, пока модель рыбы загрузится: мокрый блеск и изгиб есть только у готовой модели
    for (let i = 0; i < 100 && !(f.fish.userData.wet && f.fish.userData.wet.length); i++) await new Promise((r) => setTimeout(r, 100));
    // пока грузилась модель, кадры шли сами (рыба уже «наигралась»): отсчёт — заново, с той доли взмахов хвостом, где
    // взмаха нет ни сейчас, ни через пять секунд (сравниваем только рывки первых секунд)
    f.heldT = 0;
    f.landT = 1.0;
    window.__go(0.5);
    const wet = f.fish.userData.wet ? f.fish.userData.wet.map((w) => [w.value.x, w.value.y]) : null;
    const early = { held: f.heldT, amp: f.fish.userData.wig ? f.fish.userData.wig[0].value.y : -1, flut: wet ? wet[0][1] : -1, spin: f.spin, parent: f.fish.parent === f.vm.fishSlot };
    for (let i = 0; i < 12; i++) draw();
    const dof1 = g.gfx.dofK;
    // битые точки в кадре с рыбой
    const rt = g.gfx.post.scene, w = rt.width, h = rt.height, buf = new Uint16Array(w * h * 4);
    g.gfx.renderer.readRenderTargetPixels(rt, 0, 0, w, h, buf);
    let bad = 0;
    for (let i = 0; i < w * h; i++) for (let c = 0; c < 3; c++) if (((buf[i * 4 + c] >> 10) & 31) === 31) { bad++; break; }
    window.__go(5);
    const late = { held: f.heldT, amp: f.fish.userData.wig ? f.fish.userData.wig[0].value.y : -1, flut: f.fish.userData.wet ? f.fish.userData.wet[0].value.y : -1, spin: f.spin, state: f.state };
    await new Promise((r) => setTimeout(r, 1000)); // карточка досчитывает по часам браузера
    const card = { w: document.querySelector('#catch .wl b').textContent, len: document.querySelectorAll('#catch .wl b')[1].textContent, bd: document.querySelector('#catch .badges').textContent, want: f.catch.w, wantLen: f.catch.len, hidden: document.querySelector('#catch').classList.contains('hidden') };
    f.finish(true);
    window.__go(0.2);
    const dofT2 = g.gfx.dof;
    for (let i = 0; i < 40; i++) { draw(); await new Promise((r) => setTimeout(r, 30)); }
    return { dof0, flying, wet, early, dof1, bad, late, card, dofT2, dof2: g.gfx.dofK, hidden2: document.querySelector('#catch').classList.contains('hidden') };
  });
  assert.ok(st.flying.fly && st.flying.dofT === 0, `пока рыба летит из воды, фон резкий: ${JSON.stringify(st.flying)}`);
  assert.ok(st.wet && st.wet.every((w) => w[0] === 1), `рыба в руках мокрая: ${JSON.stringify(st.wet)}`);
  assert.ok(st.early.parent, 'рыба висит на леске под кончиком удилища');
  assert.ok(st.early.amp > st.late.amp * 1.5 && st.early.amp > 1, `первые секунды рыба бьётся сильнее, чем потом: ${st.early.amp.toFixed(2)} → ${st.late.amp.toFixed(2)}`);
  assert.ok(st.early.flut > st.late.flut && st.late.flut > 0.3, `плавники дрожат и после: ${st.early.flut.toFixed(2)} → ${st.late.flut.toFixed(2)}`);
  for (const s of [st.early.spin, st.late.spin]) assert.ok(s > -1 && s < 1.25, `рыба показана боком, а не спиной или брюхом: поворот ${s.toFixed(2)}`);
  assert.ok(st.dof0 < 0.01 && st.dof1 > 0.5, `рыба в руках — фон размыт: ${st.dof0.toFixed(2)} → ${st.dof1.toFixed(2)}`);
  assert.equal(st.bad, 0, 'битых точек в кадре с рыбой нет');
  assert.equal(st.late.state, 'landed', 'через пять секунд рыба ещё в руках');
  assert.ok(!st.card.hidden && st.card.w.replace(',', '.').startsWith(st.card.want >= 10 ? st.card.want.toFixed(1) : st.card.want.toFixed(2)), `вес на карточке досчитан: «${st.card.w}» при ${st.card.want}`);
  assert.equal(st.card.len, `${st.card.wantLen} см`, 'длина на карточке досчитана');
  assert.match(st.card.bd, /НОВЫЙ ВИД/);
  assert.ok(st.dofT2 === 0 && st.dof2 < 0.1 && st.hidden2, `рыбу отпустили — фон снова резкий, карточка убрана: ${JSON.stringify([st.dofT2, st.dof2, st.hidden2])}`);
  console.log(`ок: «высокое» — рыба мокрая, бьётся ${st.early.amp.toFixed(2)} → ${st.late.amp.toFixed(2)}, размытие фона ${st.dof0.toFixed(2)} → ${st.dof1.toFixed(2)} → ${st.dof2.toFixed(2)}, карточка ${st.card.w} · ${st.card.len}`);

  // ── вал от существа ──
  const sg = await page.evaluate(() => {
    const g = RYBAK, pl = g.player;
    pl.shake = 0; g.gfx.lensK = 0;
    const yaw = pl.yaw;
    g.beasts.surge(pl.x - Math.sin(yaw) * 12, pl.z - Math.cos(yaw) * 12, 1, 8);
    const now = { shake: pl.shake, lens: g.gfx.lensK };
    window.__go(1.2);
    const R = g.ripples, n = R.n, buf = new Uint16Array(n * n * 4);
    g.gfx.renderer.readRenderTargetPixels(R.a, 0, 0, n, n, buf);
    let bad = 0, act = 0;
    for (let i = 0; i < n * n; i++) { const e = (buf[i * 4] >> 10) & 31; if (e === 31) bad++; else if (e > 4) act++; }
    return { ...now, bad, act };
  });
  assert.ok(sg.shake > 0.5 && sg.lens > 0.1, `вал встряхивает камеру и оставляет капли: ${JSON.stringify(sg)}`);
  assert.ok(sg.bad === 0 && sg.act > 200, `от существа по воде идёт волна, «не чисел» в поле нет: ${JSON.stringify(sg)}`);
  assert.equal(page.errors.length, 0, 'ошибок на странице нет');
  console.log(`ок: вал от существа — встряска ${sg.shake.toFixed(2)}, капли ${sg.lens.toFixed(2)}, волнуется ${sg.act} точек поля`);
  await page.close();

  // ── «среднее»: размытия нет, остальное — как на «высоком» ──
  const mp = await open(browser, 'q=medium&norender&h=12&loc=bay');
  await mp.waitForFunction(() => !!RYBAK.fishing.vm.rod, null, { timeout: 120000 });
  const md = await mp.evaluate(async () => {
    const g = RYBAK, f = g.fishing;
    f.startFight('okun', 0.5, 9);
    f.land();
    window.__go(0.25);
    for (let i = 0; i < 100 && !(f.fish.userData.wet && f.fish.userData.wet.length); i++) await new Promise((r) => setTimeout(r, 100));
    window.__go(1);
    for (let i = 0; i < 4; i++) g.gfx.render(g.scene, g.camera, 1);
    return { wet: f.fish.userData.wet ? f.fish.userData.wet[0].value.x : -1, dofK: g.gfx.dofK || 0, post: !!g.gfx.post, state: f.state };
  });
  assert.ok(md.wet === 1 && md.state === 'landed', `«среднее»: рыба мокрая и в руках: ${JSON.stringify(md)}`);
  assert.ok(md.dofK === 0, `«среднее»: размытия фона нет: ${JSON.stringify(md)}`);
  assert.equal(mp.errors.length, 0, '«среднее»: ошибок на странице нет');
  console.log('ок: «среднее» — рыба мокрая, размытия фона нет');
  await browser.close();
})().catch((e) => { console.error(e.message); process.exit(1); });
