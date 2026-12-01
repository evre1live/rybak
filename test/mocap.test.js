// Движения героев (этап 36): файл клипов цел, жесты ссылаются на существующие клипы.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { EMOTES, IDLES, emoteClip, emoteDur } from '../client/mocap.js';

const lib = JSON.parse(fs.readFileSync(new URL('../public/models/mocap.json', import.meta.url), 'utf8'));
const dec = (b64) => {
  const b = Buffer.from(b64, 'base64');
  return new Int16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
};

test('клипы движений: суставы, длина, повороты без скачков', () => {
  const K = lib.keys.length;
  assert.equal(K, 20, 'двадцать суставов');
  for (const k of ['hips', 'spine', 'head', 'aL', 'eL', 'hL', 'aR', 'eR', 'hR', 'lL', 'kL', 'fL', 'lR', 'kR', 'fR']) assert.ok(lib.keys.includes(k), `есть сустав ${k}`);
  assert.ok(lib.fps >= 15 && lib.fps <= 30);
  for (const [name, c] of Object.entries(lib.clips)) {
    const q = dec(c.q);
    const hip = dec(c.hip);
    assert.equal(q.length, c.n * K * 4, `${name}: повороты на все кадры`);
    assert.equal(hip.length, c.n * 3, `${name}: таз на все кадры`);
    // жесты и танцы (этап 36) — не короче 2,5 с; рыбацкие и бытовые движения Quaternius (этап 45, «u_») — от полсекунды:
    // бросок, рывок, подъём улова — быстрые движения
    const fast = name.startsWith('u_');
    assert.ok(c.n / lib.fps >= (fast ? 0.5 : 2.5) && c.n / lib.fps <= 9, `${name}: длина ${(c.n / lib.fps).toFixed(1)} с`);
    let worst = 1;
    for (let f = 0; f < c.n; f++)
      for (let j = 0; j < K; j++) {
        const o = (f * K + j) * 4;
        const len = Math.hypot(q[o], q[o + 1], q[o + 2], q[o + 3]) / 32767;
        assert.ok(len > 0.99 && len < 1.01, `${name}: поворот единичной длины (кадр ${f}, сустав ${lib.keys[j]}: ${len})`);
        if (f) {
          const p = o - K * 4;
          worst = Math.min(worst, (q[o] * q[p] + q[o + 1] * q[p + 1] + q[o + 2] * q[p + 2] + q[o + 3] * q[p + 3]) / 32767 / 32767);
        }
      }
    assert.ok(worst > (fast ? 0.4 : 0.75), `${name}: между соседними кадрами суставы не прыгают (${worst.toFixed(3)})`);
    for (let i = 0; i < hip.length; i++) assert.ok(Math.abs(hip[i]) < 12000, `${name}: таз не улетает (${hip[i] / 10000})`);
    if (c.loop) {
      // по кругу: последний кадр сходится с первым
      const last = (c.n - 1) * K * 4;
      for (let j = 0; j < K; j++) {
        const d = Math.abs(q[last + j * 4] * q[j * 4] + q[last + j * 4 + 1] * q[j * 4 + 1] + q[last + j * 4 + 2] * q[j * 4 + 2] + q[last + j * 4 + 3] * q[j * 4 + 3]) / 32767 / 32767;
        assert.ok(d > 0.97, `${name}: круг замкнут в суставе ${lib.keys[j]} (${d.toFixed(3)})`);
      }
    }
  }
});

test('жесты и «жизнь на месте» ссылаются на существующие клипы', () => {
  for (const k of Object.keys(EMOTES)) {
    for (let n = 0; n < 4; n++) assert.ok(lib.clips[emoteClip(k, n)], `жест ${k}: клип ${emoteClip(k, n)}`);
    assert.ok(emoteDur(k) >= 2.5 && emoteDur(k) <= 9);
  }
  assert.notEqual(emoteClip('dance', 0), emoteClip('dance', 1), 'танцы разные');
  for (const c of IDLES) assert.ok(lib.clips[c], `клип ${c}`);
  assert.equal(emoteClip('нет такого'), null);
  assert.equal(emoteDur('нет такого'), 2.6, 'у незнакомого жеста прежняя длина');
});
