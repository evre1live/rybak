// Жители шести локаций (этап 56), в настоящем браузере:
//  1. Сосновое озеро: егерь Савелий (этап 60; до него — герой Арчи). В 4:55 сидит в лодке у Избушки — подошёл игрок,
//     Савелий здоровается, над ним имя.
//     В 5:30 идёт на утреннее место и гребёт; в 8:00 стоит на якоре и ловит: забрасывает, ждёт, тянет рыбу. Ночью
//     лодка у Избушки пустая. Лодка на якоре — преграда для лодки игрока. Снимки «было ↔ стало» с воды.
//  2. Солнечная бухта: собаку деда можно погладить — подсказка, герой присел (жест виден друзьям), сердечко над собакой,
//     потом полминуты ходит следом. Кот Боцман (этап 60): по часам на своих местах (все четыре достижимы), погладить —
//     сердечко и ходит следом, ночью спит на боку под навесом рынка.
//  3. Там же мелочь — чайкам: на карточке улова «ЧАЙКАМ», G — рыбка летит в воду, одна чайка пикирует; в садок не идёт,
//     опыт как за обычную рыбу, задание «отпустить» не засчитано.
// Запуск: PORT=3111 node test/folk.cjs [папка для снимков]
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/npm-tools/node_modules/playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const out = process.argv[2] || '/tmp/rybak-shots';
fs.mkdirSync(out, { recursive: true });
const BASE = `http://127.0.0.1:${process.env.PORT || 3111}`;

async function open(browser, url, name) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error' && !/429/.test(m.text())) console.log(`[${name}] console.error`, m.text().slice(0, 300)); });
  page.on('pageerror', (e) => { console.log(`[${name}] PAGEERROR`, e.message.slice(0, 500)); page.__err = (page.__err || 0) + 1; });
  await page.goto(url);
  await page.waitForFunction(() => window.RYBAK && window.__frames > 3 && !window.RYBAK.booting, null, { timeout: 180000 });
  await page.fill('#nm', 'Жамшид');
  // опытный рыбак: все локации открыты, обучение не начинается
  await page.evaluate(() => { RYBAK.profile.seenIntro = true; RYBAK.profile.xp = 900000; });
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
const setHour = (page, h) => G(page, (x) => { RYBAK.fixedHour = x; }, h);
const fisher = (page) => G(page, () => {
  const f = RYBAK.locals.fishers[0];
  return { name: f.def.name, x: f.x, z: f.z, cx: f.cx, cz: f.cz, act: f.plan.act, leg: f.plan.leg, vis: f.vis, show: f.show, fs: f.st[6], v: f.v, say: f.sayT > 0 ? f.say : '', boat: !!(f.r.boat && f.r.boat.group.visible), model: f.r.boat && f.r.boat.model, man: f.r.char.group.visible, rowing: !!f.r.char.rowing, extra: f.extra.r, legs: !!f.legs };
});

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });

  // ── 1. Сосновое озеро: егерь Савелий ──
  const a = await open(browser, `${BASE}/?q=low&norender&ts=1&h=4.9&loc=lake`, 'озеро');
  await G(a, () => { const g = RYBAK; g.ui.closePanel(); g.input.locked = true; g.input.enabled = true; g.fixedHour = 4.92; g.forceWx = 'clear'; });
  await a.waitForFunction(() => RYBAK.locals.fishers.length === 1 && RYBAK.locals.fishers[0].legs && RYBAK.locals.fishers[0].r.boat && RYBAK.locals.fishers[0].r.boat.model, null, { timeout: 90000 });
  let f = await fisher(a);
  assert.equal(f.name, 'Егерь Савелий');
  assert.equal(f.act, 'ready', 'в 4:55 сидит в лодке у дома');
  assert.equal(f.model, 'boat-row', 'лодка — местная вёсельная');
  assert.ok(f.man && f.boat, 'рыбак в лодке виден');
  assert.ok(Math.hypot(f.cx + 15.5, f.cz + 104) < 0.5, `лодка у Избушки: ${f.cx.toFixed(1)}, ${f.cz.toFixed(1)}`);
  // игрок подошёл по мосткам Избушки — Савелий здоровается, над ним имя
  await G(a, () => { const g = RYBAK; g.player.place(-17.6, -109.5, Math.PI); g.player.pitch = -0.15; });
  await a.waitForFunction(() => RYBAK.locals.fishers[0].sayT > 0, null, { timeout: 20000 });
  f = await fisher(a);
  assert.match(f.say, /Доброе утро|Здравствуй|Привет/, `поздоровался: ${f.say}`);
  await a.waitForFunction(() => [...document.querySelectorAll('#tags .tag.npc')].some((e) => e.style.display !== 'none' && /Егерь Савелий/.test(e.textContent)), null, { timeout: 15000 });
  await shot(a, 'f01-lake-hello');
  // 5:30 — идёт на утреннее место, гребёт
  await setHour(a, 5.45);
  await a.waitForTimeout(2500);
  f = await fisher(a);
  assert.deepEqual([f.act, f.leg], ['go', 0], 'на рассвете выходит');
  assert.ok(f.v > 0.2 && f.rowing, `гребёт: ход ${f.v.toFixed(2)} м/с`);
  assert.equal(f.extra, 0, 'на ходу лодка — не преграда (как траулер)');
  // 8:00 — на якоре у струи водопадов, ловит
  await setHour(a, 8);
  await a.waitForTimeout(1500);
  f = await fisher(a);
  assert.deepEqual([f.act, Math.hypot(f.cx - 30, f.cz + 95) < 0.6], ['fish', true], `на утреннем месте: ${f.cx.toFixed(1)}, ${f.cz.toFixed(1)}`);
  assert.ok(f.extra > 1.5, 'лодка на якоре — преграда для лодки игрока');
  // ловит по часам комнаты: переводим часы комнаты в середину фаз одного захода с рыбой — состояние снасти то, что
  // в расписании захода (у всех игроков одно и то же)
  const at = (k) => G(a, (ph) => {
    const g = RYBAK;
    const q = g.locals.fishers[0];
    // заход с рыбой — после начала комнаты (часы комнаты меньше нуля не бывают: заходы раньше её начала не годятся)
    const cy = q.cycles.find((c) => c.c && !c.lost && !c.small && c.t0 > 5);
    const i = cy.P.findIndex(([n]) => n === ph);
    const want = (cy.P[i][1] + (i + 1 < cy.P.length ? cy.P[i + 1][1] : cy.t1)) / 2;
    g.t0 += (g.nowSec() - want) * 1000; // часы комнаты: nowSec = (сейчас − t0) / 1000
    return cy.c.sp;
  }, k);
  const fsNow = () => a.waitForTimeout(700).then(() => G(a, () => { const q = RYBAK.locals.fishers[0]; return { fs: q.st[6], held: !!q.r.held, fish: !!(q.r.fish && q.r.fish.visible), bob: q.r.bob.visible }; }));
  await at('wait');
  let st = await fsNow();
  assert.ok(st.fs === 3 && st.bob, `ждёт поклёвку, поплавок в воде: ${JSON.stringify(st)}`);
  await at('fight');
  st = await fsNow();
  assert.ok(st.fs === 5 && st.fish, `тянет рыбу: ${JSON.stringify(st)}`);
  const sp = await at('landed');
  st = await fsNow();
  assert.ok(st.fs === 6 && st.held, `рыба (${sp}) в руке: ${JSON.stringify(st)}`);
  // снимки с воды: тот же вид «до этапа» (жителей нет) и сейчас
  await G(a, () => { const g = RYBAK; g.vm.setVisible(false); g.camOverride = { p: [17.5, 1.7, -86.5], t: [29.5, 0.9, -95] }; g.fixedHour = 8; });
  await G(a, () => { RYBAK.locals.off = true; });
  await shot(a, 'f02-lake-before', 1200);
  await G(a, () => { RYBAK.locals.off = false; });
  await shot(a, 'f03-lake-after', 1500);
  // ночью лодка у Избушки пустая
  await G(a, () => { const g = RYBAK; g.camOverride = null; g.vm.setVisible(true); g.fixedHour = 22; });
  await a.waitForTimeout(2000);
  f = await fisher(a);
  assert.equal(f.act, 'away');
  assert.ok(f.boat && !f.man, 'ночью лодка стоит, рыбака нет');
  assert.ok(Math.hypot(f.cx + 15.5, f.cz + 104) < 0.5, 'лодка дома');
  assert.equal(a.__err || 0, 0, 'без ошибок на странице (озеро)');
  await a.context().close();

  // ── 2–3. Солнечная бухта: собака и чайки ──
  const b = await open(browser, `${BASE}/?q=low&norender&ts=1&h=8`, 'бухта');
  await G(b, () => { const g = RYBAK; g.ui.closePanel(); g.input.locked = true; g.input.enabled = true; g.fixedHour = 8; g.forceWx = 'clear'; });
  await b.waitForFunction(() => RYBAK.locals.dog && RYBAK.locals.dog.ready && RYBAK.locals.om && RYBAK.locals.om.vis, null, { timeout: 90000 });
  assert.equal(await G(b, () => RYBAK.locals.fishers.length), 0, 'в бухте рыбака в лодке нет — там дед');
  await b.waitForTimeout(2500);
  const dog = await G(b, () => ({ x: RYBAK.locals.dog.x, z: RYBAK.locals.dog.z }));
  await G(b, (d) => { const g = RYBAK; g.player.place(d.x + 1.5, d.z + 0.5, Math.atan2(1.5, 0.5)); }, dog);
  await b.waitForFunction(() => /ПОГЛАДИТЬ СОБАКУ/.test(document.querySelector('#prompt').textContent), null, { timeout: 20000 });
  await G(b, () => { const g = RYBAK; g._evs = []; const ev = g.ev.bind(g); g.ev = (k, d) => { g._evs.push([k, d]); return ev(k, d); }; g.input.pressed.add('KeyE'); });
  await b.waitForTimeout(500);
  const pet = await G(b, () => { const g = RYBAK; const T = g.nowSec(); return { petting: g.locals.dog.petting(T), crouch: g.player.crouch, emote: g.emote, evs: g._evs.filter(([k]) => k === 'emote').map(([, d]) => d.k), heart: [...document.querySelectorAll('#tags .tag.pet')].some((e) => e.style.display !== 'none' && /♥/.test(e.textContent)) }; });
  assert.ok(pet.petting, 'собаку гладят');
  assert.ok(pet.crouch > 0 && pet.emote === 'pet', 'герой присел');
  assert.deepEqual(pet.evs, ['pet'], 'друзья видят жест');
  assert.ok(pet.heart, 'над собакой сердечко');
  await shot(b, 'f04-dog');
  // полминуты ходит следом: отошли на шесть метров — догнала
  await b.waitForTimeout(2600);
  await G(b, () => { const g = RYBAK; g.player.place(g.player.x + 0.4, g.player.z + 6, 0); });
  await b.waitForTimeout(6000);
  const fol = await G(b, () => Math.hypot(RYBAK.player.x - RYBAK.locals.dog.x, RYBAK.player.z - RYBAK.locals.dog.z));
  assert.ok(fol < 2.5, `собака рядом: ${fol.toFixed(2)} м`);

  // кот базы (этап 60): все четыре места по часам достижимы — поставленный в метре от места кот доходит и не упирается
  await b.waitForFunction(() => RYBAK.locals.cat && RYBAK.locals.cat.ready, null, { timeout: 60000 });
  const spots = await G(b, async () => {
    const c = RYBAK.locals.cat;
    const out = {};
    const S = { shade: [-5.2, 14.6, 23], sun: [1.7, 6.2, 8], table: [3.85, 10.5, 14], pier: [-0.3, -10.8, 18] };
    RYBAK.player.place(-8, 2, 0);
    for (const [k, [x, z, h]] of Object.entries(S)) {
      RYBAK.fixedHour = h;
      c.fondUntil = 0;
      c.x = x + 0.8;
      c.z = z + 0.6;
      c.lie = 0;
      c.stuck = 0;
      await new Promise((r) => setTimeout(r, 2500));
      out[k] = +Math.hypot(c.x - x, c.z - z).toFixed(2);
    }
    return out;
  });
  for (const [k, d] of Object.entries(spots)) assert.ok(d < 0.45, `кот дошёл до места «${k}»: ${d} м`);
  // днём у стола: погладить — сердечко, герой присел, потом ходит следом
  await G(b, () => { const g = RYBAK; g.fixedHour = 14; const c = g.locals.cat; g.player.place(c.x + 1.1, c.z + 0.4, Math.atan2(1.1, 0.4)); });
  await b.waitForFunction(() => /ПОГЛАДИТЬ КОТА/.test(document.querySelector('#prompt').textContent), null, { timeout: 20000 });
  await G(b, () => RYBAK.input.pressed.add('KeyE'));
  await b.waitForTimeout(400);
  const cp = await G(b, () => { const g = RYBAK; const T = g.nowSec(); return { petting: g.locals.cat.petting(T), crouch: g.player.crouch, heart: [...document.querySelectorAll('#tags .tag.pet')].some((e) => e.style.display !== 'none' && /♥/.test(e.textContent)) }; });
  assert.ok(cp.petting && cp.crouch > 0 && cp.heart, `кота гладят: ${JSON.stringify(cp)}`);
  await shot(b, 'f05-cat-pet');
  await b.waitForTimeout(2600);
  await G(b, () => { const g = RYBAK; g.player.place(g.player.x - 3.5, g.player.z + 1, 0); });
  await b.waitForTimeout(6000);
  const cf = await G(b, () => Math.hypot(RYBAK.player.x - RYBAK.locals.cat.x, RYBAK.player.z - RYBAK.locals.cat.z));
  assert.ok(cf < 2.2, `кот идёт следом: ${cf.toFixed(2)} м`);
  // ночью спит на боку под навесом рынка, вблизи — «мур»
  await G(b, () => { const g = RYBAK; const c = g.locals.cat; c.fondUntil = 0; g.fixedHour = 23; c.x = -5.0; c.z = 14.9; g.player.place(-3.6, 13.2, Math.atan2(1.4, -1.7)); });
  await b.waitForFunction(() => RYBAK.locals.cat.lie > 0.95, null, { timeout: 15000 });
  await b.waitForFunction(() => [...document.querySelectorAll('#tags .tag.npc')].some((e) => e.style.display !== 'none' && /Мур/.test(e.textContent)), null, { timeout: 8000 });
  await shot(b, 'f06-cat-sleep');
  await G(b, () => { RYBAK.fixedHour = 8; });

  // мелочь — чайкам
  await G(b, () => { const g = RYBAK; g.player.place(-2.2, -22, 0); g.player.pitch = -0.1; g.profile.cooler = []; });
  const xp0 = await G(b, () => RYBAK.profile.xp);
  await G(b, () => RYBAK.fishing.showCatch('stavrida', 0.05));
  await b.waitForFunction(() => /ЧАЙКАМ/.test(document.querySelector('#catch').textContent), null, { timeout: 20000 });
  assert.match(await b.textContent('#catch'), /GЧАЙКАМ/, 'на карточке — клавиша G');
  await b.waitForFunction(() => RYBAK.fishing.landT > 0.6, null, { timeout: 20000 }); // решать об улове можно не сразу
  // задания видят улов как «не отпущена»
  await G(b, () => { const g = RYBAK; g._q = []; const q = g.questEv.bind(g); g.questEv = (e) => { g._q.push(e); return q(e); }; g.input.pressed.add('KeyG'); });
  await b.waitForFunction(() => /Чайкам! Опыт \+\d+/.test(document.querySelector('#toasts').textContent), null, { timeout: 20000 });
  const g1 = await G(b, () => { const g = RYBAK; return { toss: !!g.gullToss, ca: g.locals.catchAt, cooler: g.profile.cooler.length, state: g.fishing.state, xp: g.profile.xp, rel: g._q.map((e) => e.released) }; });
  assert.ok(g1.toss, 'рыбка летит');
  assert.ok(g1.ca && g1.ca.snatch != null && Math.hypot(g1.ca.x + 2.2, g1.ca.z + 30.5) < 0.5, `чайки слетаются к месту, куда упадёт: ${JSON.stringify(g1.ca)}`);
  assert.equal(g1.cooler, 0, 'в садок не пошла');
  assert.deepEqual(g1.rel, [false], 'для заданий — не отпущена');
  const xp = g1.xp - xp0;
  await b.waitForTimeout(1500);
  const g2 = await G(b, () => ({ toss: !!RYBAK.gullToss, flock: RYBAK.world.scenery.extraFlocks[0] }));
  assert.ok(!g2.toss && g2.flock && g2.flock.on > 0.5 && g2.flock.snatch > 0.5, `упала, чайка пикирует: ${JSON.stringify(g2.flock)}`);
  // опыт — как за обычную рыбу в садок (а не ×1,3, как за отпущенную)
  await G(b, () => { RYBAK.fishing.showCatch('stavrida', 0.05); });
  await b.waitForFunction(() => /ЧАЙКАМ/.test(document.querySelector('#catch').textContent), null, { timeout: 20000 });
  const xp1 = await G(b, () => RYBAK.profile.xp);
  await b.waitForFunction(() => RYBAK.fishing.landT > 0.6, null, { timeout: 20000 });
  await G(b, () => RYBAK.input.pressed.add('KeyE'));
  await b.waitForFunction(() => RYBAK.fishing.state === 'idle', null, { timeout: 20000 });
  const kept = (await G(b, () => RYBAK.profile.xp)) - xp1;
  assert.ok(Math.abs(kept - xp) <= 1, `опыт чайкам ${xp} = в садок ${kept}`);
  // трофей и редкую чайкам не бросить
  const ok = await G(b, () => ({ trophy: RYBAK.gullsOk({ sp: 'stavrida', w: 0.3, trophy: true }), big: RYBAK.gullsOk({ sp: 'kefal', w: 2.4, trophy: false }), small: RYBAK.gullsOk({ sp: 'stavrida', w: 0.2, trophy: false }) }));
  assert.deepEqual(ok, { trophy: false, big: false, small: true });
  assert.equal(b.__err || 0, 0, 'без ошибок на странице (бухта)');
  await browser.close();
  console.log('ЖИТЕЛИ: всё в порядке');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
