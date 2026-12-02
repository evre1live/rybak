// Этап 49 «Кино»: 30 кадров в секунду при любой частоте экрана, и без пауз там, где браузер зовёт кадры по готовности.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { kinoSkip } from '../client/util.js';

// Экран зовёт кадры через step мс (с разбросом jit); idle — через сколько позовёт, если кадр пропущен (null — как обычно).
function run(step, sec, { jit = 0, idle = null, seed = 7 } = {}) {
  const st = {};
  let t = 1000;
  let drawn = 0;
  let longest = 0;
  let last = t;
  let r = seed;
  const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
  while (t < 1000 + sec * 1000) {
    const skip = kinoSkip(st, t);
    if (!skip) {
      drawn++;
      longest = Math.max(longest, t - last);
      last = t;
    }
    t += skip && idle ? idle : step + (rnd() * 2 - 1) * jit;
  }
  return { fps: drawn / sec, longest };
}

test('60 и 120 Гц: рисуется 30 кадров в секунду, ровно', () => {
  const a = run(1000 / 60, 10, { jit: 0.4 });
  assert.ok(a.fps > 29 && a.fps < 31, JSON.stringify(a));
  assert.ok(a.longest < 36, JSON.stringify(a));
  const b = run(1000 / 120, 10, { jit: 0.3 });
  assert.ok(b.fps > 28 && b.fps < 31, JSON.stringify(b));
  assert.ok(b.longest < 36, JSON.stringify(b));
});

test('экран 30 Гц или медленнее: рисуется каждый кадр', () => {
  const a = run(1000 / 30, 10, { jit: 6 });
  assert.ok(a.fps > 29.5, JSON.stringify(a));
  const b = run(45, 10);
  assert.ok(b.fps > 22, JSON.stringify(b));
});

test('браузер зовёт кадры по готовности (окно скрыто): пропусков с паузой в секунду нет', () => {
  // так шло во встроенном браузере при спящем экране: нарисовал — следующий через ~33 мс, пропустил — через секунду
  for (const seed of [1, 7, 42, 99, 1234]) {
    const a = run(33.3, 20, { jit: 9, idle: 1000, seed });
    assert.ok(a.longest < 60, `seed ${seed}: ${JSON.stringify(a)}`);
    assert.ok(a.fps > 29, `seed ${seed}: ${JSON.stringify(a)}`);
  }
});

test('после долгой паузы (вкладка была скрыта) на 60 Гц снова 30 кадров', () => {
  const st = {};
  let t = 0;
  for (let i = 0; i < 120; i++) kinoSkip(st, (t += 1000 / 60));
  t += 5000; // вкладку прятали
  let drawn = 0;
  for (let i = 0; i < 600; i++) if (!kinoSkip(st, (t += 1000 / 60))) drawn++;
  assert.ok(drawn > 298 && drawn < 315, `за 10 с нарисовано ${drawn}`);
});
