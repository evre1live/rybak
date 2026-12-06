// Этап 58 «Запас „Высокой“».
//  1. «Высокая» (60 кадров) — со сглаживанием во времени, как «Кино»: буфер сцены без проб, два буфера прошлого
//     в размер кадра, буфера размытия в движении и зерна нет; руки с удочкой, леска и дождь — на слое «поздних», в кадр
//     ложатся после сглаживания (в проход сцены не попадают, а поверх — да); соседние кадры на месте почти одинаковы
//     (мерцание гаснет); «не чисел» нет; в окошке F3 — «TAA · облака».
//  2. Объёмные облака на «Высокой» — в буфере в шестую долю кадра по стороне; облака-картинки не рисуются ни в кадре,
//     ни в зеркале воды — там те же объёмные облака. Тени облаков: карта над землёй вокруг камеры, с тенью и солнцем; материалы её читают —
//     сплошная тень на карте темнит причал и воду, чистая карта — нет; ?cloudsh=0 — прежний рисунок шума.
//  3. ?htaa=0 — «Высокая» как до этапа: без сглаживания во времени, облака-картинки, тени облаков — рисунок шума.
//  4. Свет ламп лавки ночью: оба «кочующих» источника у ламп лавки, у каждого — своя комната; настил у северной стены
//     снаружи темнее, чем без комнат (свет больше не проходит сквозь стену), а в зале светло почти как прежде (свет
//     продавца больше не заходит сквозь перегородку — лампа зала ночью чуть ярче; если бы комнаты перепутались — зал
//     был бы тёмным).
// Запуск: PORT=3111 node test/high.cjs [папка для снимков]   (ONLY=1,4 — только эти части)
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/npm-tools/node_modules/playwright');
const assert = require('node:assert/strict');
const sharp = require('sharp');
const fs = require('node:fs');
const BASE = `http://127.0.0.1:${process.env.PORT || 3111}`;
const ONLY = (process.env.ONLY || '').split(',').filter(Boolean).map(Number);
const run = (n) => !ONLY.length || ONLY.includes(n);
const SHOTS = process.argv[2] || '';
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

async function boot(browser, query, vp = { width: 960, height: 540 }) {
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => { page.errors.push(e.message); console.log('PAGEERROR', e.message.slice(0, 300)); });
  await page.goto(`${BASE}/?${query}`);
  await page.waitForFunction(() => window.RYBAK && window.__frames > 3 && RYBAK.state === 'title', null, { timeout: 300000 });
  await page.fill('#nm', 'Высокая');
  await page.evaluate(() => { RYBAK.profile.seenIntro = true; RYBAK.profile.xp = 2000000; });
  await page.click('[data-a="solo"]');
  await page.waitForFunction(() => RYBAK.state === 'lobby', null, { timeout: 60000 });
  await page.evaluate(() => RYBAK.enterWorld());
  await page.waitForFunction(() => RYBAK.state === 'world', null, { timeout: 180000 });
  // время стоит (и игры, и комнаты) — кадры сравниваются между собой
  await page.evaluate(() => { const g = RYBAK; g.ui.closePanel(); g.input.locked = true; g.input.enabled = true; document.querySelector('#hud').style.opacity = '0'; g.timeScale = 0.0001; const T0 = g.nowSec(); g.nowSec = () => T0; });
  return page;
}
async function draw(page, n = 1) {
  for (let i = 0; i < n; i++) {
    const b = await page.evaluate(() => { window.__render = true; return window.__rendered || 0; });
    await page.waitForFunction((b) => (window.__rendered || 0) > b, b, { timeout: 400000 });
  }
}
const bad = (page) => page.evaluate(() => {
  const g = RYBAK; if (!g.gfx.post) return -1;
  const r = g.gfx.renderer, rt = g.gfx.post.scene, w = rt.width, h = rt.height;
  const buf = new Uint16Array(w * h * 4);
  r.readRenderTargetPixels(rt, 0, 0, w, h, buf);
  let n = 0;
  for (let i = 0; i < w * h; i++) for (let c = 0; c < 3; c++) if (((buf[i * 4 + c] >> 10) & 31) === 31) { n++; break; }
  return n;
});
/** Снимок экрана: точки (rgb) и размер; name — сохранить в папку снимков. */
const shot = async (page, name) => {
  const png = await page.screenshot();
  if (SHOTS && name) fs.writeFileSync(`${SHOTS}/${name}.png`, png);
  const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { px: data, w: info.width, h: info.height };
};
/** Средняя яркость прямоугольника (доли экрана: x0, y0, x1, y1). */
const lumIn = ({ px, w, h }, [a, b, c, d]) => {
  let s = 0, n = 0;
  for (let y = Math.floor(b * h); y < Math.floor(d * h); y += 2) for (let x = Math.floor(a * w); x < Math.floor(c * w); x += 2) { const i = (y * w + x) * 3; s += px[i] * 0.3 + px[i + 1] * 0.5 + px[i + 2] * 0.2; n++; }
  return s / n;
};
/** Кадр перестал меняться (часть моделей подгружается уже в игре). */
async function settle(page) {
  let prev = null;
  for (let i = 0, same = 0; i < 30; i++) {
    await draw(page, 1);
    const cur = (await shot(page)).px;
    let n = 0;
    if (prev) for (let k = 0; k < cur.length; k += 3 * 7) if (Math.abs(cur[k] - prev[k]) + Math.abs(cur[k + 1] - prev[k + 1]) + Math.abs(cur[k + 2] - prev[k + 2]) > 24) n++;
    same = prev && n / (cur.length / 21) < 0.004 ? same + 1 : 0;
    prev = cur;
    if (same >= 2) return;
  }
  throw new Error('кадр так и не успокоился');
}

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

  // ── 1–2. «Высокая»: сглаживание во времени, объёмные облака и их тени ──
  if (run(1) || run(2)) {
    const page = await boot(browser, 'q=high&norender&h=11&loc=bay&w=clear');
    await page.evaluate(() => { const g = RYBAK; g.world.setWeather({ cover: 0.4, rain: 0, fog: 0, storm: 0, wind: 0.3 }, 0); g.player.place(0, -24.5, 0); g.player.yaw = 0.3; g.player.pitch = -0.02; });
    await settle(page);
    const k = await page.evaluate(() => {
      const g = RYBAK.gfx, p = g.post, w = RYBAK.world;
      const late = [RYBAK.vm.root, RYBAK.fishing.line.line, w.rain.mesh];
      let notLate = 0, meshes = 0;
      for (const o of late) o.traverse((c) => { if (c.isMesh || c.isLine) { meshes++; if (c.layers.mask !== 1 << 7) notLate++; } });
      return {
        q: g.quality, cinema: g.cinema, ultra: g.ultra, taa: g.taaOn(), samples: p.scene.samples, hist: p.taa.map((t) => t.width), mb: p.mb.width, sceneW: p.scene.width, prevOk: g.prevOk, jit: g.jitN,
        notLate, meshes, cam7: RYBAK.camera.layers.isEnabled(7), clouds: g.cloudsOn(), cloudW: g.cloudVol ? g.cloudVol.rt.width : 0, cards: w.clouds.visible,
        grain: p.final.uniforms.uGrain.value.x, sharp: p.final.uniforms.uSharp.value, aa: p.final.uniforms.uAA.value, line: RYBAK.perfLine().replace(/<br>/g, ' | ')
      };
    });
    assert.ok(k.q === 'high' && !k.cinema && !k.ultra && k.taa && k.samples === 0 && k.hist[0] === k.sceneW && k.hist[1] === k.sceneW && k.mb <= 4 && k.prevOk && k.jit > 0, `«Высокая»: сглаживание во времени, буферы прошлого в размер кадра, размытия нет: ${JSON.stringify(k)}`);
    assert.ok(k.notLate === 0 && k.cam7 && k.meshes > 0, `руки, леска, дождь — на слое «поздних», камера его видит: ${JSON.stringify(k)}`);
    assert.ok(k.grain === 0 && k.sharp >= 0.3 && k.aa === 1, `без зерна, резкость обратно, кромки рук — итоговым проходом: ${JSON.stringify(k)}`);
    assert.match(k.line, /высокое.*TAA · облака/);
    assert.equal(await bad(page), 0, 'в кадре «Высокой» нет «не чисел»');
    if (run(1)) {
      // мерцание: камера и время стоят — со сглаживанием во времени соседние кадры почти одинаковы
      const flick = await page.evaluate(() => {
        const g = RYBAK, gfx = g.gfx, gl = gfx.renderer.getContext(), p = gfx.post;
        const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
        const grab = () => { gfx.render(g.scene, g.camera, g.world.exposure); const px = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
        const run = (fresh) => { let prev = null, sum = 0, n = 0; for (let i = 0; i < 14; i++) { if (fresh) p.taaFresh = true; const f = grab(); if (prev && i >= 8) { let s = 0; for (let k = 0; k < f.length; k += 16) s += Math.abs(f[k] - prev[k]) + Math.abs(f[k + 1] - prev[k + 1]) + Math.abs(f[k + 2] - prev[k + 2]); sum += s / (f.length / 16); n++; } prev = f; } return sum / n; };
        return { fresh: run(true), taa: run(false) };
      });
      assert.ok(flick.taa < flick.fresh * 0.5 && flick.taa < 2.5, `сглаживание во времени гасит мерцание: ${JSON.stringify(flick)}`);
      // «поздние» — в кадр поверх, после сглаживания: в проходе сцены их нет, а в своём — есть
      const lt = await page.evaluate(() => {
        const g = RYBAK, gfx = g.gfx;
        let inScene = 0, onTop = 0;
        const undo = [];
        g.vm.root.traverse((c) => {
          if (!c.isMesh) return;
          const b = c.onBeforeRender;
          c.onBeforeRender = function (r, s, cam, ...x) { if (cam.layers.isEnabled(7) && (cam.layers.mask & 1)) inScene++; else onTop++; return b.call(this, r, s, cam, ...x); };
          undo.push(() => { c.onBeforeRender = b; });
        });
        for (let i = 0; i < 2; i++) gfx.render(g.scene, g.camera, g.world.exposure);
        for (const u of undo) u();
        return { inScene, onTop };
      });
      assert.ok(lt.inScene === 0 && lt.onTop > 0, `руки с удочкой — только поверх готового кадра: ${JSON.stringify(lt)}`);
      console.log(`ок: «Высокая» — сглаживание во времени (мерцание ${flick.fresh.toFixed(2)} → ${flick.taa.toFixed(2)}), поздних ${k.meshes} (все на своём слое, рисуются поверх: ${lt.onTop})`);
    }
    if (run(2)) {
      // облака: шестая доля кадра; картинки в проходе кадра не рисуются (после кадра — снова видимы, для зеркала воды)
      assert.ok(k.clouds && Math.abs(k.cloudW - Math.round(k.sceneW / 6)) <= 1 && k.cards, `объёмные облака в шестую долю кадра: ${JSON.stringify(k)}`);
      // в зеркале воды — объёмные облака: картинки на время его снимка спрятаны, облака кладутся своим проходом
      const mr = await page.evaluate(() => {
        const g = RYBAK, gfx = g.gfx, cards = g.world.clouds;
        let seen = 0, put = 0;
        const o = cards.children[0];
        const b = o.onBeforeRender;
        o.onBeforeRender = function (...x) { seen++; return b.apply(this, x); };
        const m = gfx.cloudVol.refl;
        const ob = m.onBeforeRender;
        m.onBeforeRender = function (...x) { put++; return ob.apply(this, x); };
        gfx.reflOk = false; // снять зеркало в этом же кадре
        gfx.render(g.scene, g.camera, g.world.exposure);
        o.onBeforeRender = b;
        m.onBeforeRender = ob;
        return { seen, put, ok: gfx.cloudVPOk, cards: cards.visible };
      });
      assert.ok(mr.seen === 0 && mr.put > 0 && mr.ok && mr.cards, `в зеркале воды — объёмные облака, а не картинки: ${JSON.stringify(mr)}`);
      // карта теней облаков: есть, с тенью и с солнцем
      const m = await page.evaluate(() => {
        const g = RYBAK.gfx, V = g.cloudVol, M = g.cloudVol && RYBAK.gfx.renderer && V.sh;
        const r = g.renderer, n = V.sh.width, px = new Uint8Array(n * n * 4);
        r.readRenderTargetPixels(V.sh, 0, 0, n, n, px);
        let lo = 255, hi = 0, dark = 0;
        for (let i = 0; i < n * n; i++) { lo = Math.min(lo, px[i * 4]); hi = Math.max(hi, px[i * 4]); if (px[i * 4] < 128) dark++; }
        const U = RYBAK.gfx.cloudShK;
        const cu = RYBAK.world.water.uniforms.uCloudShM.value;
        return { n, lo, hi, dark: dark / (n * n), k: U, w: cu.w, at: [cu.x, cu.y], cam: [RYBAK.camera.position.x, RYBAK.camera.position.z], N: g.cloudShN };
      });
      assert.ok(m.w === 1 && m.k > 0.4 && m.lo < 100 && m.hi > 240 && m.dark > 0.03 && m.dark < 0.8 && m.N > 0, `карта теней облаков: ${JSON.stringify(m)}`);
      assert.ok(Math.abs(m.at[0] - m.cam[0]) < 12 && Math.abs(m.at[1] - m.cam[1]) < 12, `карта — у камеры: ${JSON.stringify(m)}`);
      // материалы читают карту: сплошная тень темнит причал и воду, чистое небо — нет
      const fill = (v) => page.evaluate((v) => {
        const g = RYBAK.gfx, V = g.cloudVol, r = g.renderer;
        const c = r.getClearColor(RYBAK.world.sun.color.clone()), a = r.getClearAlpha();
        V.shAt = 1e12; // не переснимать, пока проверяем
        r.setRenderTarget(V.sh);
        r.setClearColor(v ? 0xffffff : 0x000000, 1);
        r.clear(true, false, false);
        r.setRenderTarget(null);
        r.setClearColor(c, a);
      }, v);
      const near = [0.2, 0.62, 0.8, 1.0]; // причал и вода у ног
      await page.evaluate(() => { RYBAK.player.pitch = -0.35; });
      await draw(page, 3);
      await fill(1);
      await draw(page, 3);
      const sun = lumIn(await shot(page, 'cloudsh-clear'), near);
      await fill(0);
      await draw(page, 3);
      const shade = lumIn(await shot(page, 'cloudsh-dark'), near);
      await page.evaluate(() => { RYBAK.gfx.cloudShOff = true; });
      await draw(page, 4);
      const off = await page.evaluate(() => RYBAK.world.water.uniforms.uCloudShM.value.w);
      const plain = lumIn(await shot(page, 'cloudsh-off'), near);
      await page.evaluate(() => { const g = RYBAK.gfx; g.cloudShOff = false; if (g.cloudVol) g.cloudVol.shAt = -1e9; });
      await draw(page, 2);
      assert.ok(shade < sun * 0.85, `тень облака темнит причал и воду: солнце ${sun.toFixed(1)}, тень ${shade.toFixed(1)}`);
      assert.ok(off === 0 && Math.abs(plain - sun) < sun * 0.12, `без карты — прежний рисунок шума, яркость та же: ${plain.toFixed(1)} и ${sun.toFixed(1)}`);
      assert.equal(await bad(page), 0);
      console.log(`ок: объёмные облака ${k.cloudW}×… на «Высокой»; карта теней ${m.n}×${m.n}, в тени ${(m.dark * 100).toFixed(0)} %, сила ${m.k.toFixed(2)}; причал в тени ${shade.toFixed(1)} против ${sun.toFixed(1)} на солнце`);
    }
    assert.equal(page.errors.length, 0);
    await page.context().close();
  }

  // ── 3. ?htaa=0: «Высокая» как до этапа ──
  if (run(3)) {
    const page = await boot(browser, 'q=high&norender&h=11&loc=bay&w=clear&htaa=0');
    await page.evaluate(() => { const g = RYBAK; g.world.setWeather({ cover: 0.4, rain: 0, fog: 0, storm: 0, wind: 0.3 }, 0); g.player.place(0, -24.5, 0); g.player.yaw = 0.3; });
    await draw(page, 4);
    const s = await page.evaluate(() => {
      const g = RYBAK.gfx, p = g.post;
      return { taa: g.taaOn(), hist: p.taa[0].width, clouds: g.cloudsOn(), vol: g.cloudVol ? g.cloudVol.rt.width : 0, cards: RYBAK.world.clouds.visible, sh: RYBAK.world.water.uniforms.uCloudShM.value.w, sharp: p.final.uniforms.uSharp.value, line: RYBAK.perfLine().replace(/<br>/g, ' | ') };
    });
    assert.ok(!s.taa && s.hist <= 4 && !s.clouds && s.vol <= 8 && s.cards && s.sh === 0, `?htaa=0 — без сглаживания во времени, облака-картинки, тени — рисунок шума: ${JSON.stringify(s)}`);
    assert.doesNotMatch(s.line, /TAA/);
    assert.equal(await bad(page), 0);
    assert.equal(page.errors.length, 0);
    console.log(`ок: ?htaa=0 — «Высокая» как до этапа (${s.line.split(' | ')[1]})`);
    await page.context().close();
  }

  // ── 4. Свет ламп лавки ночью — в своей комнате ──
  if (run(4)) {
    const page = await boot(browser, 'q=high&norender&h=22&loc=bay&w=clear&body=0');
    // игрок — в зале у южной стены (огни «кочуют» за ним: оба источника встают к лампам лавки; до двери больше 2,4 м —
    // она закрыта; своё тело выключено — его не видно в кадре), камера — у северной стены лавки снаружи, смотрит на настил
    // огни разгораются за пятую долю секунды игрового времени: на это время часы идут, потом снова стоят
    await page.evaluate(() => { const g = RYBAK; g.player.place(-10.5, 14.4, 0); g.vm.setVisible(false); g.camOverride = { p: [-9.4, 2.6, 7.4], t: [-9.6, 0.6, 10.2] }; g.timeScale = 1; });
    await draw(page, 30);
    await page.evaluate(() => { RYBAK.timeScale = 0.0001; });
    await draw(page, 2);
    const L = await page.evaluate(() => {
      const R = RYBAK.world.scenery.lights;
      return { st: R.state(), rooms: R.lights.map((l) => !!(l.userData.spot && l.userData.spot.room)), door: RYBAK.world.scenery.shop.door.a };
    });
    assert.ok(L.rooms[0] && L.rooms[1] && L.st.every((s) => s.i > 1) && L.door < 0.02, `оба источника — у ламп лавки, у каждой своя комната, дверь закрыта: ${JSON.stringify(L)}`);
    const deck = [0.25, 0.55, 0.75, 0.95]; // настил у стены снаружи
    const wall = await shot(page, 'lamp-outside');
    const masked = lumIn(wall, deck);
    // без комнат — как до этапа: свет проходит сквозь стену
    await page.evaluate(() => { for (const s of RYBAK.world.scenery.lights.spots) if (s.room) { s.roomWas = s.room; s.room = null; } });
    await draw(page, 3);
    const leak = lumIn(await shot(page, 'lamp-outside-before'), deck);
    assert.ok(masked < leak * 0.85 && leak - masked > 4, `настил у стены снаружи — без света ламп из-за стены: ${masked.toFixed(1)} (было ${leak.toFixed(1)})`);
    // в зале: лампа зала в своей комнате светит как без неё (комната лампы продавца — в обоих замерах: без неё свет
    // продавца заходил в зал сквозь перегородку). Перепутай шейдер комнаты двух источников — зал потемнел бы.
    await page.evaluate(() => { RYBAK.camOverride = { p: [-12.2, 2.4, 11.2], t: [-10.0, 1.0, 14.0] }; });
    await draw(page, 6);
    const leakIn = lumIn(await shot(page, 'lamp-inside-before'), [0.1, 0.3, 0.9, 0.95]);
    await page.evaluate(() => { for (const s of RYBAK.world.scenery.lights.spots) if (s.roomWas && s !== RYBAK.world.scenery.shop.lamp) s.room = s.roomWas; });
    await draw(page, 3);
    const hallFree = lumIn(await shot(page), [0.1, 0.3, 0.9, 0.95]);
    await page.evaluate(() => { for (const s of RYBAK.world.scenery.lights.spots) if (s.roomWas) s.room = s.roomWas; });
    await draw(page, 3);
    const inNew = lumIn(await shot(page, 'lamp-inside'), [0.1, 0.3, 0.9, 0.95]);
    assert.ok(Math.abs(inNew - hallFree) < Math.max(1.5, hallFree * 0.03), `лампа зала в своей комнате светит в зале как без неё: ${inNew.toFixed(1)} и ${hallFree.toFixed(1)}`);
    assert.ok(inNew < leakIn && inNew > leakIn * 0.75, `свет продавца в зал сквозь перегородку больше не заходит: ${leakIn.toFixed(1)} → ${inNew.toFixed(1)}`);
    assert.equal(await bad(page), 0);
    assert.equal(page.errors.length, 0);
    console.log(`ок: свет ламп лавки — в своей комнате: настил у стены снаружи ${leak.toFixed(1)} → ${masked.toFixed(1)}; зал: лампа зала ${hallFree.toFixed(1)} = ${inNew.toFixed(1)}, без света продавца сквозь перегородку ${leakIn.toFixed(1)} → ${inNew.toFixed(1)}`);
    await page.context().close();
  }

  await browser.close();
  console.log('ЗАПАС «ВЫСОКОЙ»: всё в порядке');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
