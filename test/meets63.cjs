// Этап 63 «Истории: сцены и встречи» — в настоящем браузере.
//  1. Бухта, ночь свечения: искры на воде, вода светится (uGlow, uBio), снимок.
//  2. Регата: до старта яхты у линии, в лодке у старта — отсчёт «РЕГАТА»; выстрел — игрок в регате; ворота по кругам,
//     финиш — место и приз; яхты на воде посреди гонки (снимок), на финише — в ленте победитель.
//  3. Салют после турнира — ночью над водой (снимок).
//  4. Бутылка с картой: в свои сутки качается у мостков, E — карта с крестом (картинка), крест на мини-карте;
//     поплавок у креста — клюёт сундучок, на берегу — монеты клада.
//  5. Пеликан: рыба в руках, не убрали — он уносит её (в садке пусто, опыт есть).
//  6. Знакомство с бухтой: облёт мест при первом приезде (кадры — снимки).
//  7. Озеро: егерь со сломанным веслом машет и просит; на буксир, к его дому — спасибо и монеты.
// Запуск: PORT=3151 node test/meets63.cjs [папка для снимков]
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/npm-tools/node_modules/playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const out = process.argv[2] || '/tmp/rybak-shots';
fs.mkdirSync(out, { recursive: true });
const BASE = `http://127.0.0.1:${process.env.PORT || 3111}`;
const ROOT = path.resolve(__dirname, '..');
const G = (p, fn, a) => p.evaluate(fn, a);

async function open(browser, loc, name, extra = '') {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error' && !/429|favicon/.test(m.text())) console.log(`[${name}] console.error`, m.text().slice(0, 300)); });
  page.on('pageerror', (e) => { console.log(`[${name}] PAGEERROR`, e.message.slice(0, 300), (e.stack || '').split('\n').slice(0, 6).join(' | ')); page.__err = (page.__err || 0) + 1; });
  await page.goto(`${BASE}/?q=high&norender&loc=${loc}${extra}`);
  await page.waitForFunction(() => window.RYBAK && window.__frames > 3 && !window.RYBAK.booting, null, { timeout: 240000 });
  await page.fill('#nm', 'Яхтсмен');
  await G(page, () => { RYBAK.profile.seenIntro = true; RYBAK.profile.xp = 400000; RYBAK.profile.coins = 20000; });
  await page.click('[data-a="solo"]');
  await page.waitForFunction(() => RYBAK.state === 'lobby', null, { timeout: 60000 });
  await G(page, () => { RYBAK.forceWx = 'clear'; RYBAK.enterWorld(); });
  await page.waitForFunction(() => RYBAK.state === 'world', null, { timeout: 240000 });
  await G(page, () => {
    const g = RYBAK;
    g.ui.closePanel();
    g.input.locked = true;
    g.input.enabled = true;
    window.__go = (sec) => { const raf = window.requestAnimationFrame; window.requestAnimationFrame = () => 0; let now = performance.now(); g.last = now; for (let t = 0; t < sec; t += 1 / 60) { now += 1000 / 60; g.frame(now); } window.requestAnimationFrame = raf; g.last = performance.now(); };
    // часы комнаты: T секунд от начала (сутки и часы — из них), час не закреплён
    window.__T = (T) => { g.t0 = Date.now() - T * 1000; g.fixedHour = null; };
  });
  return page;
}
async function shot(page, name, hideVm = true) {
  if (hideVm) await G(page, () => { RYBAK.vm.root.visible = false; });
  for (let i = 0; i < 2; i++) {
    const b = await G(page, () => { window.__render = true; return window.__rendered || 0; });
    await page.waitForFunction((b) => (window.__rendered || 0) > b, b, { timeout: 240000, polling: 200 });
  }
  await page.screenshot({ path: `${out}/${name}.png` });
  if (hideVm) await G(page, () => { RYBAK.vm.root.visible = true; });
  console.log('  снимок', name);
}
const toast = (page, re, t = 15000) => page.waitForFunction((s) => new RegExp(s).test(document.querySelector('#toasts').textContent), re.source, { timeout: t, polling: 100 });

(async () => {
  const E = await import(path.join(ROOT, 'shared/events.js'));
  const D = await import(path.join(ROOT, 'shared/data.js'));
  const LOCS = (await import(path.join(ROOT, 'shared/locations.js'))).LOCATIONS;
  const clock = (id) => { const L = LOCS.find((l) => l.id === id); return [L.start ?? 8, L.dayShare]; };
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const only = (process.env.ONLY || '').split(',').filter(Boolean);
  const want = (k) => !only.length || only.includes(k);

  if (want('bay')) {
    const page = await open(browser, 'bay', 'bay');
    const seed = await G(page, () => RYBAK.seed);
    const [st0, share] = clock('bay');
    const T0 = await G(page, () => RYBAK.nowSec());
    const dk0 = D.dayIndex(T0, st0, share) + 1;

    // ── 1. ночь свечения ──
    let gd = dk0;
    while (!E.glowNight(seed, 'bay', gd)) gd++;
    await G(page, (T) => window.__T(T), D.realAtHour(gd, 23, st0, share));
    await G(page, () => window.__go(1.3));
    const glow = await G(page, () => { const g = RYBAK; const k = g.glowNow(); g.world.glowS = 1; window.__go(0.2); return { k, glowK: g.world.glowK, uGlow: g.world.water.uniforms.uGlow.value, uBio: g.world.water.uniforms.uBio.value, sparks: g.glowFx.mesh.visible, night: g.world.night, toast: document.querySelector('#toasts').textContent }; });
    assert.ok(glow.k && glow.k.on && glow.glowK === 1, `ночь свечения по расписанию: ${JSON.stringify(glow)}`);
    assert.ok(glow.uGlow > 0.5 && glow.uBio > 0.5 && glow.sparks, `вода светится, искры видны: ${JSON.stringify(glow)}`);
    assert.match(glow.toast, /Море светится/);
    // на лодке полным ходом: след за кормой горит бирюзой, по воде — искры (снимок — назад, на след)
    await G(page, () => { const g = RYBAK; g.player.place(0.95, -12, -Math.PI / 2); g.rentBoat(); });
    await page.waitForFunction(() => RYBAK.boat.rented, null, { timeout: 10000 });
    await G(page, () => RYBAK.boardBoat());
    await page.waitForFunction(() => RYBAK.boat.active, null, { timeout: 10000 });
    await G(page, () => { const g = RYBAK; g.input.keys.add('KeyW'); window.__go(1.5); g.input.keys.add('KeyA'); window.__go(1.2); g.input.keys.delete('KeyA'); window.__go(1.5); });
    await G(page, () => { const g = RYBAK; g.player.yaw = g.boat.yaw + 2.75; g.player.pitch = -0.2; });
    await shot(page, 'glow-wake');
    await G(page, () => { const g = RYBAK; g.input.keys.delete('KeyW'); g.boat.v = 0; g.goHome(); });
    await page.waitForFunction(() => !RYBAK.boat.active && !RYBAK.boat.rented, null, { timeout: 10000 });
    console.log('  ночь свечения: по расписанию, вода и искры светятся');

    // ── 2. регата ──
    const r0 = E.regattaOf('bay', dk0 + 1, st0, share);
    await G(page, () => { const g = RYBAK; g.world.glowK = 0; g.world.glowS = 0; });
    await G(page, (T) => window.__T(T), r0.at - 70);
    await G(page, () => { const g = RYBAK; g.player.place(0.95, -12, -Math.PI / 2); g.rentBoat(); });
    await page.waitForFunction(() => RYBAK.boat.rented, null, { timeout: 10000 });
    await G(page, () => RYBAK.boardBoat());
    await page.waitForFunction(() => RYBAK.boat.active, null, { timeout: 10000 });
    const pre = await G(page, () => {
      const g = RYBAK;
      window.__go(0.3);
      const st = g.regatta.plan.start;
      const o = g.regatta.plan.out;
      g.boat.x = st.x + o.x * 2;
      g.boat.z = st.z + o.z * 2;
      g.boat.yaw = Math.atan2(-o.x, -o.z);
      g.boat.v = 0;
      window.__go(1.2);
      const box = document.querySelector('#evehud');
      return { reg: g.reg, stats: g.regatta.stats(), hud: box ? box.textContent : '', cls: box ? box.className : '', toasts: document.querySelector('#toasts').textContent, feed: document.querySelector('#feed').textContent };
    });
    assert.ok(pre.reg && pre.reg.soon, `регата скоро: ${JSON.stringify(pre.reg)}`);
    assert.ok(pre.stats.visible === 4 && pre.stats.laps >= 2, `яхты у старта: ${JSON.stringify(pre.stats)}`);
    assert.match(pre.hud, /РЕГАТА/, `отсчёт до старта в лодке у линии: ${pre.hud}`);
    assert.match(pre.feed, /регата/i, 'о регате сказано заранее');
    await G(page, () => { const g = RYBAK; g.player.yaw = g.boat.yaw + 2.6; g.player.pitch = -0.08; });
    await shot(page, 'regatta-start');
    // выстрел: часы комнаты переходят через старт
    await G(page, (T) => window.__T(T), r0.at - 0.3);
    await G(page, () => window.__go(0.1));
    await G(page, (T) => window.__T(T), r0.at + 0.2);
    await G(page, () => window.__go(0.3));
    const inRace = await G(page, () => ({ race: !!RYBAK.race, reg: !!(RYBAK.race && RYBAK.race.regatta), gates: RYBAK.race ? RYBAK.race.c.length : 0 }));
    assert.ok(inRace.reg && inRace.gates >= 5, `выстрел — игрок в регате: ${JSON.stringify(inRace)}`);
    // яхты пошли: через 20 с они на круге (снимок со стороны), место считается
    const mid = await G(page, () => {
      const g = RYBAK;
      const R = g.race;
      window.__go(0.2);
      const hud = document.querySelector('#evehud').textContent;
      return { hud, place: g.regattaPlace(R) };
    });
    assert.match(mid.hud, /круг 1 из \d.*место \d из 5/, `в гонке видно круг и место: ${mid.hud}`);
    // проходим ворота: ставим лодку у каждого буйка по очереди
    const coinsR = await G(page, () => RYBAK.profile.coins);
    const gates = await G(page, () => RYBAK.race.c.map((q) => ({ x: q.x, z: q.z, finish: !!q.finish })));
    for (const cp of gates) {
      await G(page, (cp) => { const b = RYBAK.boat; b.x = cp.x + (cp.finish ? 0 : 1.5); b.z = cp.z + (cp.finish ? 0 : 1.5); b.v = 0; window.__go(0.1); }, cp);
    }
    await toast(page, /Финиш регаты: вы первые!/);
    const fin = await G(page, () => ({ coins: RYBAK.profile.coins, meets: RYBAK.profile.meets, race: RYBAK.race }));
    assert.equal(fin.coins - coinsR, 3000, `приз за первое место: ${fin.coins - coinsR}`);
    assert.ok(fin.meets.regWins === 1 && !fin.race, JSON.stringify(fin.meets));
    // яхты на круге — снимок с пирса
    await G(page, (T) => window.__T(T), r0.at + 22);
    await G(page, () => { const g = RYBAK; g.goHome(); });
    await page.waitForFunction(() => !RYBAK.boat.active, null, { timeout: 10000 });
    const view = await G(page, () => {
      const g = RYBAK;
      window.__go(0.3);
      const b = g.regatta.boats.find((q) => q.group.visible);
      const p = b.group.position;
      g.player.place(3, -22, Math.atan2(-(p.x - 3), -(p.z + 22)));
      g.player.pitch = -0.05;
      window.__go(0.2);
      return { boat: [p.x, p.z], stats: g.regatta.stats(), wakes: g.fx.trails.stats() };
    });
    assert.ok(view.wakes.length >= 3, `за яхтами пенный след: ${JSON.stringify(view)}`);
    await shot(page, 'regatta-race');
    // финиш яхт: победитель — в ленте
    await G(page, (T) => window.__T(T), r0.at + 46);
    await G(page, () => window.__go(0.4));
    for (let i = 0; i < 40; i++) {
      const f = await G(page, (T) => { window.__go(0.25); return document.querySelector('#feed').textContent; });
      if (/первой финишировала/.test(f)) break;
      await G(page, (T) => window.__T((RYBAK.nowSec()) + 1.2));
    }
    assert.match(await G(page, () => document.querySelector('#feed').textContent), /первой финишировала яхта/);
    console.log('  регата: яхты у старта, отсчёт, выстрел, круги и место, финиш первым — приз, победитель яхт в ленте');

    // ── 3. салют ──
    await G(page, (T) => window.__T(T), D.realAtHour(dk0 + 2, 22, st0, share));
    await G(page, () => { const g = RYBAK; window.__go(0.5); g.fiestaStart({ solo: false, medal: 0, table: [{ id: g.me.id }] }, null); g.player.place(0.95, -12, -0.6); g.player.pitch = 0.42; window.__go(5); });
    const fw = await G(page, () => ({ on: RYBAK.fiesta.on, n: RYBAK.fiesta.n, vis: RYBAK.fiesta.mesh.visible, feed: document.querySelector('#feed').textContent }));
    assert.ok(fw.on && fw.n > 100 && fw.vis, `салют идёт: ${JSON.stringify(fw)}`);
    assert.match(fw.feed, /салют/i);
    await shot(page, 'fireworks');
    await G(page, () => RYBAK.fiesta.stop());
    console.log('  салют: искры над водой, в ленте — праздник');

    // ── 4. бутылка с картой ──
    let bd = dk0 + 3;
    let bo;
    while (!(bo = E.bottleOf(seed, 'bay', bd))) bd++;
    await G(page, (T) => window.__T(T), D.realAtHour(bd, bo.h1 + 0.4, st0, share));
    const bp = await G(page, () => { window.__go(0.3); const b = RYBAK.meets.bP; return b ? { x: b.x, z: b.z, at: b.at, vis: RYBAK.meets.bottle && RYBAK.meets.bottle.visible } : null; });
    assert.ok(bp && bp.at && bp.vis, `бутылка у мостков: ${JSON.stringify(bp)}`);
    // встаём на край мостков рядом с ней
    const stand = await G(page, (bp) => {
      const g = RYBAK;
      for (let r = 1.2; r < 2.45; r += 0.05)
        for (let a = 0; a < 48; a++) {
          const x = bp.x + Math.cos((a / 48) * 6.283) * r;
          const z = bp.z + Math.sin((a / 48) * 6.283) * r;
          if (g.terrain.deckAt(x, z, 0.1) && g.terrain.canStand(x, z)) {
            g.player.place(x, z, Math.atan2(-(bp.x - x), -(bp.z - z)));
            g.player.pitch = -0.95; // бутылка — у самых мостков: смотрим вниз
            return [x, z];
          }
        }
      return null;
    }, bp);
    if (!stand) console.log('  бутылка:', JSON.stringify(bp), JSON.stringify(await G(page, (bp) => { const g = RYBAK; const out = []; for (const [dx, dz] of [[1.8, 0], [-1.8, 0], [0, 1.8], [0, -1.8]]) out.push([dx, dz, !!g.terrain.deckAt(bp.x + dx, bp.z + dz, 0.1), g.terrain.canStand(bp.x + dx, bp.z + dz)]); return out; }, bp)));
    assert.ok(stand, 'край мостков рядом с бутылкой');
    await page.waitForFunction(() => /БУТЫЛКА У МОСТКОВ/.test(document.querySelector('#prompt').textContent), null, { timeout: 10000 });
    await shot(page, 'bottle');
    await G(page, () => RYBAK.input.pressed.add('KeyE'));
    await page.waitForFunction(() => RYBAK.ui.panel === 'note' && !!document.querySelector('.notemap'), null, { timeout: 10000 });
    const map = await G(page, () => ({ map: RYBAK.profile.meets.map, marks: RYBAK.mapMarks(), bottle: RYBAK.meets.bP, title: document.querySelector('.notep h1').textContent }));
    assert.ok(map.map && map.map.loc === 'bay' && !map.bottle, `карта в профиле, бутылки больше нет: ${JSON.stringify(map)}`);
    assert.ok(map.marks.some((m) => m.kind === 'x'), 'крест на мини-карте');
    await shot(page, 'bottle-map', false);
    await G(page, () => RYBAK.ui.closePanel());
    // клад: поплавок у креста — клюёт сундучок
    const tr = await G(page, () => {
      const g = RYBAK;
      const f = g.fishing;
      const m = g.profile.meets.map;
      f.state = 'wait';
      f.bx = m.x + 2;
      f.bz = m.z;
      f.biteLeft = 30;
      f.nibbles = [];
      f.spot = { zone: 'mid', depth: 5 };
      window.__go(0.05);
      const ro = f.rollOnce ? { ...f.rollOnce } : null;
      const coins = g.profile.coins;
      f.hook(9);
      f.land();
      window.__go(0.5);
      return { ro, coins, after: g.profile.coins, map: g.profile.meets.map, catch: f.catch && f.catch.sp };
    });
    assert.ok(tr.ro && tr.ro.treasure, `у креста клюёт сундучок: ${JSON.stringify(tr)}`);
    assert.equal(tr.after - tr.coins, E.TREASURE_COINS, 'монеты клада');
    assert.ok(!tr.map, 'карта больше не нужна');
    await toast(page, /Клад по карте/);
    await G(page, () => RYBAK.fishing.finish(false));
    console.log('  бутылка: у мостков в свои сутки, E — карта с крестом, у креста клюёт сундучок — монеты клада');

    // ── 5. пеликан ──
    await G(page, (T) => window.__T(T), D.realAtHour(dk0 + 4, 11, st0, share));
    await page.waitForFunction(() => RYBAK.meets.bird && RYBAK.meets.bird.mesh, null, { timeout: 60000 });
    const th = await G(page, () => {
      const g = RYBAK;
      const f = g.fishing;
      g.thiefK = 1;
      g.player.place(2.5, -16, -0.6);
      g.player.pitch = -0.1;
      window.__go(0.2);
      const cool = g.profile.cooler.length;
      f.startFight('bychok', 0.2, 8);
      f.land();
      window.__go(0.3);
      return { cool, thief: !!g.meets.thief, toast: document.querySelector('#toasts').textContent };
    });
    assert.ok(th.thief, `пеликан нацелился: ${JSON.stringify(th)}`);
    assert.match(th.toast, /Пеликан нацелился/);
    await G(page, () => window.__go(1.6));
    await shot(page, 'pelican', false);
    const stole = await G(page, () => { window.__go(1.4); return { state: RYBAK.fishing.state, cool: RYBAK.profile.cooler.length, toast: document.querySelector('#toasts').textContent }; });
    assert.equal(stole.cool, th.cool, 'в садке рыбы не прибавилось');
    assert.match(stole.toast, /Пеликан утащил/);
    console.log('  пеликан: налёт на мелкую рыбу в руках, не убрали — унёс (опыт есть, в садке нет)');
    assert.ok(!page.__err, 'ошибок на странице нет');
    await page.context().close();
  }

  if (want('fly')) {
    // ── 6. знакомство с бухтой ──
    const page = await open(browser, 'bay', 'fly', '&cine=1&h=11');
    const c = await G(page, () => (RYBAK.cut ? { kind: RYBAK.cut.kind, fly: !!RYBAK.cut.fly, n: RYBAK.cut.fly ? RYBAK.cut.fly.length : 0, flown: RYBAK.profile.flown } : null));
    assert.ok(c && c.fly && c.n >= 2 && c.flown.bay, `облёт мест при первом приезде: ${JSON.stringify(c)}`);
    for (let i = 0; i < c.n; i++) {
      await G(page, (i) => { const g = RYBAK; g.cut.t = i * 3.6 + 1.7; window.__go(0.05); }, i);
      const cap = await G(page, () => document.querySelector('#cine i').textContent);
      assert.ok(cap.length > 3, `подпись места: ${cap}`);
      await shot(page, `fly-${i}`, false);
    }
    // дальше — обычный облёт к герою, в конце — вид из глаз
    await G(page, () => { const g = RYBAK; g.cut.t = g.cut.flyT + 0.5; window.__go(0.1); });
    assert.ok(await G(page, () => document.querySelector('#cine').className !== 'fly' && RYBAK.cut && RYBAK.cut.shot === 99), 'после мест — облёт к герою');
    await G(page, () => window.__go(6));
    assert.ok(await G(page, () => !RYBAK.cut), 'облёт кончился');
    assert.ok(!page.__err, 'ошибок на странице нет');
    await page.context().close();
    console.log('  знакомство: облёт мест бухты с подписями, потом облёт к герою — один раз');
  }

  if (want('lake')) {
    // ── 7. озеро: сломанное весло ──
    const page = await open(browser, 'lake', 'lake');
    const seed = await G(page, () => RYBAK.seed);
    const [st0, share] = clock('lake');
    const T0 = await G(page, () => RYBAK.nowSec());
    let dk = D.dayIndex(T0, st0, share) + 1;
    while (!E.towDay(seed, 'lake', dk, 'savely')) dk++;
    await G(page, (T) => window.__T(T), D.realAtHour(dk, 16.6, st0, share));
    await page.waitForFunction(() => RYBAK.locals.fishers.length && RYBAK.locals.fishers[0].r, null, { timeout: 60000 });
    const sv = await G(page, () => { window.__go(0.5); const f = RYBAK.locals.fishers[0]; return { st: f.tow.state, x: f.cx, z: f.cz, show: f.show, plan: f.plan.act }; });
    assert.equal(sv.st, 'stuck', `егерь застрял: ${JSON.stringify(sv)}`);
    await G(page, () => { const g = RYBAK; g.player.place(0.95, -12, -Math.PI / 2); g.rentBoat(); });
    await page.waitForFunction(() => RYBAK.boat.rented, null, { timeout: 10000 });
    await G(page, () => RYBAK.boardBoat());
    await page.waitForFunction(() => RYBAK.boat.active, null, { timeout: 10000 });
    await G(page, (sv) => { const b = RYBAK.boat; b.x = sv.x + 7; b.z = sv.z + 2; b.v = 0; b.yaw = Math.atan2(-(sv.x - b.x), -(sv.z - b.z)); window.__go(1.5); }, sv);
    await page.waitForFunction(() => /ВЗЯТЬ НА БУКСИР/.test(document.querySelector('#prompt').textContent), null, { timeout: 10000 });
    const asked = await G(page, () => { const f = RYBAK.locals.fishers[0]; return { say: f.say, emote: f.r.emote }; });
    assert.ok(/весл/i.test(asked.say) || asked.emote === 'wave', `машет и просит: ${JSON.stringify(asked)}`);
    await G(page, () => RYBAK.input.pressed.add('KeyE'));
    await page.waitForFunction(() => RYBAK.locals.fishers[0].tow.state === 'towed', null, { timeout: 10000 });
    assert.ok(await G(page, () => RYBAK.boat.towK < 1 && RYBAK.mapMarks().some((m) => m.kind === 'home')), 'на буксире тише, дом рыбака на карте');
    // тянем к дому: лодка — шагами, рыбак — следом на тросе
    const home = await G(page, () => RYBAK.locals.fishers[0].def.home);
    const coins0 = await G(page, () => RYBAK.profile.coins);
    for (let i = 0; i < 80; i++) {
      const d = await G(page, (home) => {
        const g = RYBAK;
        const b = g.boat;
        const dx = home[0] - b.x;
        const dz = home[1] - b.z;
        const L = Math.hypot(dx, dz);
        const s = Math.min(2.5, L);
        b.yaw = Math.atan2(-dx, -dz);
        b.x += (dx / L) * s;
        b.z += (dz / L) * s;
        b.v = 3;
        window.__go(0.12);
        return { L, st: g.locals.fishers[0].tow.state };
      }, home);
      if (i === 6) {
        await G(page, () => { const g = RYBAK; g.player.yaw = g.boat.yaw + Math.PI; g.player.pitch = -0.12; });
        await shot(page, 'tow');
      }
      if (d.st === 'done') break;
    }
    const done = await G(page, () => ({ st: RYBAK.locals.fishers[0].tow.state, coins: RYBAK.profile.coins, say: RYBAK.locals.fishers[0].say }));
    assert.equal(done.st, 'done', JSON.stringify(done));
    assert.equal(done.coins - coins0, E.TOW_COINS, 'монеты за буксир');
    await toast(page, /спасибо за буксир/);
    assert.ok(!page.__err, 'ошибок на странице нет');
    await page.context().close();
    console.log('  озеро: егерь со сломанным веслом машет и просит, буксир до дома — спасибо и монеты');
  }
  await browser.close();
  console.log('meets63: всё прошло');
})().catch((e) => {
  console.error('ОШИБКА', e && e.stack ? e.stack : e);
  process.exit(1);
});
