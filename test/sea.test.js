// Море: волна Герстнера и ветровая волна — waveH должен находить ту же воду, что рисует шейдер.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { waveH, waterPoint, sea, seaK, swellMax } from '../client/water.js';

const rnd = (() => {
  let s = 12345;
  return () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
})();

test('waveH находит воду, которую волна привела в точку (Герстнер: вода сдвинута вбок)', () => {
  for (const [k, chop] of [[0.75, 0], [1.35, 0.41], [1.55, 1]]) {
    sea.k = k;
    sea.chop = chop;
    let worst = 0;
    let moved = 0;
    for (let i = 0; i < 600; i++) {
      const x0 = -300 + rnd() * 700;
      const z0 = -420 + rnd() * 560;
      const t = rnd() * 300;
      const P = waterPoint(x0, z0, t);
      moved = Math.max(moved, Math.hypot(P.x - x0, P.z - z0));
      worst = Math.max(worst, Math.abs(waveH(P.x, P.z, t) - P.y));
    }
    assert.ok(worst < 0.02, `сила моря ${k}, ветровая волна ${chop}: расхождение до ${worst.toFixed(3)} м`);
    if (chop > 0.5) assert.ok(moved > 0.5, `в грозу вода заметно сдвигается вбок: до ${moved.toFixed(2)} м`);
  }
  sea.k = 0.75;
  sea.chop = 0;
});

test('гребень острее ложбины, а в грозу волна и в бухте', () => {
  // в бухте (зыби нет) в ясный день волна — сантиметры, в грозу — десятки сантиметров
  sea.k = 0.75;
  sea.chop = 0;
  let calm = 0;
  for (let i = 0; i < 400; i++) calm = Math.max(calm, Math.abs(waveH(0, -24.5, i * 0.37)));
  sea.k = 1.55;
  sea.chop = 1;
  let storm = 0;
  let hi = 0;
  let lo = 0;
  const hs = [];
  for (let i = 0; i < 2000; i++) {
    const h = waveH(20, -60, i * 0.11);
    hs.push(h);
    storm = Math.max(storm, Math.abs(h));
  }
  // у Герстнера вода у гребня собрана, в ложбине растянута: над точкой гребень проходит быстрее ложбины —
  // время выше середины короче времени ниже неё
  const mid = (Math.max(...hs) + Math.min(...hs)) / 2;
  for (const h of hs) if (h > mid) hi++;
  else lo++;
  assert.ok(seaK(20, -60) === 0, 'точка — в бухте');
  assert.ok(calm < 0.2 && storm > calm * 1.6 && storm > 0.25, `в бухте: ясно — до ${calm.toFixed(2)} м, гроза — до ${storm.toFixed(2)} м`);
  assert.ok(hi < lo, `гребень проходит быстрее ложбины: выше середины ${hi}, ниже ${lo}`);
  assert.ok(swellMax(20, -60) > 0.4, 'наибольшая высота учитывает ветровую волну');
  sea.k = 0.75;
  sea.chop = 0;
});

import { swashG, swashLevel, SWASH_T } from '../client/swash.js';
import { groundH } from '../client/terrain.js';

test('накат: быстро взбегает, медленно сходит, у каждой волны своя высота', () => {
  assert.equal(swashG(0), 0);
  assert.ok(Math.abs(swashG(0.3) - 1) < 1e-9 && swashG(0.999) < 0.01, 'вверх к 30 % периода, к концу — снова внизу');
  // подъём быстрее спуска: на четверти подъёма вода выше, чем на четверти спуска от верха
  assert.ok(swashG(0.3 * 0.25) > 1 - swashG(0.3 + 0.7 * 0.25), 'накат резче отката');
  let lo = 1, hi = -1;
  const tops = new Set();
  for (let i = 0; i < 4000; i++) {
    const t = i * 0.05;
    const v = swashLevel(3, -40, t, 0.2);
    lo = Math.min(lo, v);
    hi = Math.max(hi, v);
    if (i % Math.round(SWASH_T / 0.05) === 0) tops.add(Math.round(swashLevel(3, -40, t + SWASH_T * 0.3, 0.2) * 1000));
  }
  assert.ok(lo >= -0.0601 && hi <= 0.2001 && hi > 0.18, `уровень от −0,06 до 0,2 м: ${lo.toFixed(3)}…${hi.toFixed(3)}`);
  assert.ok(tops.size > 3, 'волны добегают на разную высоту');
});

test('накат поднимает воду у кромки и не трогает глубину', () => {
  // точка у самой кромки: идём от середины бухты к берегу, пока дно не выйдет к воде
  let shore = null;
  for (let a = 0; a < 6.28 && !shore; a += 0.05)
    for (let r = 5; r < 200; r += 0.25) {
      const x = 5 + Math.cos(a) * r, z = -40 + Math.sin(a) * r;
      const g = groundH(x, z);
      if (g > -0.03 && g < 0.03) {
        shore = [x, z];
        break;
      }
      if (g > 0.5) break;
    }
  assert.ok(shore, 'нашлась кромка воды');
  const at = (x, z, sw) => {
    sea.swash = sw;
    const hs = [];
    for (let i = 0; i < 200; i++) hs.push(waveH(x, z, i * 0.2));
    return Math.max(...hs) - Math.min(...hs);
  };
  const calm = at(shore[0], shore[1], 0);
  const surf = at(shore[0], shore[1], 0.25);
  assert.ok(surf > calm + 0.2, `у кромки вода ходит вверх-вниз: без наката ${calm.toFixed(3)} м, с накатом ${surf.toFixed(3)} м`);
  // на глубине накат ничего не меняет
  let deep = null;
  for (let r = 5; r < 200 && !deep; r += 1) if (groundH(5 + r, -40) < -3) deep = [5 + r, -40];
  if (deep) {
    sea.swash = 0;
    const a = waveH(deep[0], deep[1], 12.3);
    sea.swash = 0.3;
    assert.equal(waveH(deep[0], deep[1], 12.3), a, 'на глубине накат не прибавляет');
  }
  sea.swash = 0.08;
});
