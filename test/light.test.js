// Этап 44 «Свет»: квадрат теней ходит целыми точками карты; ночной свет карты базы — пятна со спадом.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shadowSnap } from '../client/shadowfit.js';
import { glowSplat, lmApply, LM_PARS, blurN } from '../client/lightmap.js';

const norm = (x, y, z) => {
  const l = Math.hypot(x, y, z);
  return { x: x / l, y: y / l, z: z / l };
};
const axes = (L) => {
  let xx = L.z, xz = -L.x;
  const xl = Math.hypot(xx, xz);
  xx /= xl;
  xz /= xl;
  return { x: [xx, 0, xz], y: [L.y * xz, L.z * xx - L.x * xz, -L.y * xx] };
};
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

test('середина квадрата теней кратна точке карты в осях солнца и не дальше точки от желаемой', () => {
  for (const L of [norm(0.3, 0.9, 0.3), norm(-0.9, 0.12, 0.4), norm(0.1, 0.05, -1)]) {
    for (const S of [44, 76]) {
      const n = 2048;
      const tex = (2 * S) / n;
      const A = axes(L);
      for (let k = 0; k < 40; k++) {
        const cx = -30 + k * 1.37, cz = 12 - k * 0.83;
        const t = shadowSnap(cx, cz, L, S, n);
        for (const ax of [A.x, A.y]) {
          const q = dot(t, ax) / tex;
          assert.ok(Math.abs(q - Math.round(q)) < 1e-6, `кратно точке: ${q}`);
        }
        // вдоль лучей середина не сдвигается, поперёк — не больше чем на полточки по каждой оси
        const d = [t[0] - cx, t[1], t[2] - cz];
        assert.ok(Math.abs(dot(d, [L.x, L.y, L.z])) < 1e-6, 'вдоль лучей — на месте');
        assert.ok(Math.abs(dot(d, A.x)) <= tex / 2 + 1e-9 && Math.abs(dot(d, A.y)) <= tex / 2 + 1e-9, 'поперёк — в пределах точки');
      }
    }
  }
});

test('шаг игрока меньше точки карты: квадрат теней стоит или прыгает ровно на точку', () => {
  const L = norm(-0.7, 0.25, 0.5);
  const S = 60, n = 2048, tex = (2 * S) / n;
  const A = axes(L);
  let prev = shadowSnap(5, 5, L, S, n);
  for (let k = 1; k < 200; k++) {
    const t = shadowSnap(5 + k * 0.003, 5 - k * 0.002, L, S, n);
    for (const ax of [A.x, A.y]) {
      const jump = Math.abs(dot(t, ax) - dot(prev, ax)) / tex;
      assert.ok(jump < 1e-6 || Math.abs(jump - 1) < 1e-6, `скачок ${jump}`);
    }
    prev = t;
  }
});

test('ночной свет: ярче всего под огнём, спадает, вдали ноль; высота — высота огня', () => {
  const n = 64, cell = 1, x0 = -32, z1 = 32;
  const { B, Bw } = glowSplat([[0.5, 3, -0.5, 1, 0.8, 0.5, 0.5, 2.5]], x0, z1, cell, n);
  const at = (x, z) => {
    const i = Math.floor(x - x0), j = Math.floor(z1 - z);
    return (j * n + i) * 4;
  };
  const c = at(0.5, -0.5), m = at(4.5, -0.5), f = at(20.5, -0.5);
  assert.ok(B[c] > B[m] && B[m] > 0, 'спадает от середины');
  assert.equal(B[f], 0, 'вдали — ноль');
  assert.ok(Math.abs(B[c + 1] / B[c] - 0.8) < 1e-6, 'цвет огня сохранён');
  assert.ok(Math.abs(B[c + 3] / Bw[c >> 2] - 3) < 1e-6, 'средняя высота — высота огня');
  // симметрия
  assert.ok(Math.abs(B[at(3.5, -0.5)] - B[at(-2.5, -0.5)]) < 1e-6 && Math.abs(B[at(0.5, 2.5)] - B[at(0.5, -3.5)]) < 1e-6);
});

test('кусок шейдера карты света ссылается на свои числа и на положение точки', () => {
  const code = lmApply('vWp');
  for (const k of ['uLmA', 'uLmB', 'uLm.', 'uLmK', 'vWp.y', 'reflectedLight.indirectDiffuse', 'material.diffuseColor']) assert.ok(code.includes(k), k);
  for (const k of ['uLmA', 'uLmB', 'uLm,', 'uLmK']) assert.ok(LM_PARS.includes(k), k);
});

test('размытие карты: каналы не путаются, ровное остаётся ровным, пятно расплывается и сохраняет сумму', () => {
  const n = 32;
  const a = new Float32Array(n * n * 3);
  for (let i = 0; i < n * n; i++) {
    a[i * 3] = 10;
    a[i * 3 + 1] = 20;
    a[i * 3 + 2] = 0;
  }
  a[(16 * n + 16) * 3 + 2] = 900; // пятно в третьем канале
  blurN(a, n, 2, 3);
  for (let i = 0; i < n * n; i++) {
    assert.ok(Math.abs(a[i * 3] - 10) < 1e-4 && Math.abs(a[i * 3 + 1] - 20) < 1e-4, 'ровные каналы не тронуты');
  }
  let sum = 0;
  for (let i = 0; i < n * n; i++) sum += a[i * 3 + 2];
  assert.ok(Math.abs(sum - 900) < 1e-2, `сумма пятна ${sum}`);
  assert.ok(Math.abs(a[(16 * n + 16) * 3 + 2] - 36) < 1e-3 && Math.abs(a[(18 * n + 18) * 3 + 2] - 36) < 1e-3 && a[(19 * n + 16) * 3 + 2] === 0, 'квадрат 5×5');
});
