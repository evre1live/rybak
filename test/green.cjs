// Заросли и передний план у баз (этап 37).
//  1. У базы каждой локации встала зелень (client/decor.js, раздел «у базы»): десятки растений, деревья у настила,
//     модели загрузились; ничего не стоит на настилах и мостках.
//  2. Мелочь у базы не лезет на тропу к лавке и не закрывает место, где игрок появляется.
//  3. Зелень раздвигается под ногами: тот же кадр с эффектом и без него отличается, а два кадра с эффектом — нет.
// Запуск: PORT=3111 node test/green.cjs
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/npm-tools/node_modules/playwright');
const assert = require('node:assert/strict');
const sharp = require('sharp');
const BASE = `http://127.0.0.1:${process.env.PORT || 3111}`;
const LOCS = (process.argv[2] || 'bay,lake,keys,blue,cascade,mangrove,marina').split(',');
// настилы базы (у всех локаций одни и те же): главный, пирс с площадкой, мостки на запад, площадка проката
const DECKS = [[-14, 6, 4, 16], [-1.6, 1.6, -22, 4], [-6, 6, -27, -22], [-29, -14, 7.5, 10.3], [-35, -29, 5, 12.5], [1.6, 5.6, -8.6, -4.2]];
const onDeck = (x, z, m) => DECKS.some(([x0, x1, z0, z1]) => x > x0 - m && x < x1 + m && z > z0 - m && z < z1 + m);

async function open(browser, loc) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.errors = [];
  page.on('pageerror', (e) => { page.errors.push(e.message); console.log('PAGEERROR', e.message.slice(0, 300)); });
  await page.goto(`${BASE}/?q=medium&norender&ts=3&h=12&loc=${loc}`);
  await page.waitForFunction(() => window.RYBAK && window.__frames > 3 && RYBAK.state === 'title', null, { timeout: 300000 });
  await page.fill('#nm', 'Зелень');
  await page.evaluate(() => { RYBAK.profile.seenIntro = true; RYBAK.profile.xp = 2000000; });
  await page.click('[data-a="solo"]');
  await page.waitForFunction(() => RYBAK.state === 'lobby', null, { timeout: 60000 });
  await page.evaluate(() => RYBAK.enterWorld());
  await page.waitForFunction(() => RYBAK.state === 'world', null, { timeout: 180000 });
  await page.evaluate(() => { const g = RYBAK; g.ui.closePanel(); g.input.locked = true; g.input.enabled = true; g.fixedHour = 12; g.forceWx = 'clear'; });
  await page.waitForFunction(() => { const e = RYBAK.world.scenery.envState(); return e.rocks && e.decor > 0; }, null, { timeout: 180000 });
  return page;
}
async function shot(page) {
  for (let i = 0; i < 3; i++) {
    const b = await page.evaluate(() => { window.__render = true; return window.__rendered || 0; });
    await page.waitForFunction((b) => (window.__rendered || 0) > b, b, { timeout: 120000 });
    await page.waitForTimeout(80);
  }
  return sharp(await page.screenshot()).resize(320, 180).removeAlpha().raw().toBuffer();
}
const differ = (a, b) => {
  let n = 0;
  for (let i = 0; i < a.length; i += 3) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 36) n++;
  return (n / (a.length / 3)) * 100;
};

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  for (const loc of LOCS) {
    const page = await open(browser, loc);
    const d = await page.evaluate(() => ({ ...RYBAK.world.decor, env: RYBAK.world.scenery.envState(), spawn: [RYBAK.player.x, RYBAK.player.z] }));
    // ── 1. зелень у базы есть ──
    assert.ok(d.lush >= 50, `${loc}: у базы десятки растений: ${d.lush}`);
    assert.ok(d.trees >= 3, `${loc}: деревья у настила: ${d.trees}`);
    assert.equal(d.base.length, d.lush + d.trees + d.drift, `${loc}: всё, что встало у базы, в списке`);
    const kinds = new Set(d.base.map((b) => b[0]));
    assert.ok(kinds.size >= 5 && kinds.size <= 14, `${loc}: набор моделей у базы — не один вид и не два десятка: ${[...kinds].join(', ')}`);
    assert.ok(d.env.decor >= d.base.length, `${loc}: модели мелочи загрузились и встали: ${d.env.decor}`);
    // ── ничего не стоит на настилах; над водой у пирса — только то, что растёт в воде ──
    const bad = d.base.filter(([id, x, z, y]) => onDeck(x, z, 0.3) && !(y < 0 && /reeds|coral/.test(id)));
    assert.equal(bad.length, 0, `${loc}: на настилах чисто: ${JSON.stringify(bad.slice(0, 4))}`);
    // ── 2. на месте появления игрока и на подходе к лавке (он на настиле) — ничего выше колена ──
    const near = d.base.filter(([, x, z]) => Math.hypot(x - d.spawn[0], z - d.spawn[1]) < 1.2);
    assert.equal(near.length, 0, `${loc}: на месте появления игрока чисто`);
    // в радиусе базы, но не дальше
    assert.ok(d.base.every(([, x, z]) => Math.hypot(x + 2, z - 9) < 29), `${loc}: зелень базы — только у базы`);
    assert.equal(page.errors.length, 0, `${loc}: без ошибок на странице`);
    console.log(`  ${loc}: растений ${d.lush}, деревьев ${d.trees}, коряг ${d.drift}, видов ${kinds.size}; подробных копий ${d.env.nHi}`);

    // ── 3. зелень раздвигается под ногами (на первой локации из списка) ──
    if (loc === LOCS[0]) {
      // встаём вплотную к растению у базы (не дерево, не в воде, не коряга), смотрим под ноги; время почти стоит
      const p = d.base.find(([id, x, z, y]) => /tallgrass|fern|lavender|lupine|hosta|agave|plant1/.test(id) && y > 0.5 && !onDeck(x, z, 1.2));
      assert.ok(p, `${loc}: есть растение, к которому можно подойти`);
      await page.evaluate(([x, z]) => { const g = RYBAK; g.vm.setVisible(false); document.querySelector('#hud').style.opacity = '0'; g.player.place(x + 0.22, z + 0.12, 3.14); g.player.pitch = -1.2; g.timeScale = 0.00001; const T0 = g.nowSec(); g.nowSec = () => T0; }, [p[1], p[2]]); // стоят и часы комнаты: по ним идут порывы ветра
      await page.waitForTimeout(1500);
      await page.evaluate(() => { RYBAK.noFoot = false; });
      const a = await shot(page);
      await page.evaluate(() => { RYBAK.noFoot = true; });
      const b = await shot(page);
      await page.evaluate(() => { RYBAK.noFoot = false; });
      const c = await shot(page);
      const ab = differ(a, b);
      const ac = differ(a, c);
      console.log(`  под ногами: с эффектом и без — ${ab.toFixed(2)} % точек, два кадра с эффектом — ${ac.toFixed(2)} %`);
      assert.ok(ab > 0.6 && ab > ac * 2.5, `зелень под ногами раздвигается: ${ab.toFixed(2)} % против ${ac.toFixed(2)} %`);
    }
    await page.close();
  }
  await browser.close();
  console.log('ЗЕЛЕНЬ У БАЗ: OK');
})().catch((e) => { console.error('ОШИБКА', e && e.message ? e.message.slice(0, 600) : e); process.exit(1); });
