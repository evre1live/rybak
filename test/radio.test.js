// Этап 47: радио — эфир по часам комнаты, у всех одна песня; приёмник в каждой лодке; сервер передаёт станцию.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { onAir, songSeed, songTitle, rng, STATIONS, SONG, BREAK, Radio } from '../client/radio.js';
import { roomOf, impulse, ROOMS } from '../client/space.js';

test('эфир: песня и перерыв идут по часам комнаты, у станций перерывы в разное время', () => {
  const cyc = SONG + BREAK;
  for (let st = 0; st < STATIONS.length; st++) {
    let songs = 0;
    let breaks = 0;
    let prev = null;
    for (let T = 0; T < cyc * 6; T += 1) {
      const a = onAir(st, T);
      assert.ok(a.at >= 0 && a.left > 0, `станция ${st}, ${T} с: ${JSON.stringify(a)}`);
      if (a.song) songs++;
      else breaks++;
      if (prev && prev.n === a.n && prev.song === a.song) assert.ok(Math.abs(a.at - prev.at - 1) < 1e-9, 'внутри песни время идёт ровно');
      prev = a;
    }
    assert.ok(Math.abs(songs / (songs + breaks) - SONG / cyc) < 0.02, `доля песен у станции ${st}`);
  }
  // в один и тот же миг станции не уходят на перерыв все вместе
  let all = 0;
  for (let T = 0; T < cyc * 10; T += 1) if (STATIONS.every((_, st) => !onAir(st, T).song)) all++;
  assert.equal(all, 0, 'хоть одна станция всегда играет песню');
});

test('песня — от зерна: у двух игроков одной комнаты та же, у другой комнаты — другая', () => {
  const a = rng(songSeed(1, 42, 777));
  const b = rng(songSeed(1, 42, 777));
  for (let i = 0; i < 50; i++) assert.equal(a(), b());
  const seeds = new Set();
  for (let n = 0; n < 200; n++) seeds.add(songSeed(0, n, 777));
  assert.ok(seeds.size > 195, 'песни станции не повторяются');
  assert.notEqual(songSeed(0, 5, 1), songSeed(0, 5, 2), 'другая комната — другая песня');
  assert.equal(songTitle(2, 9, 3), songTitle(2, 9, 3), 'название песни — то же у всех');
  assert.match(songTitle(0, 1, 0), /^«[А-ЯЁ][а-яё]+ [а-яё]+»$/);
});

test('станции: выкл → 1 → 2 → 3 → выкл', () => {
  let st = -1;
  const seen = [];
  for (let i = 0; i < STATIONS.length + 1; i++) {
    st = Radio.next(st);
    seen.push(st);
  }
  assert.deepEqual(seen, [0, 1, 2, -1]);
});

test('пространство: лавка, под настилом, открыто; отклик комнаты не громче звука', () => {
  assert.equal(roomOf({ hall: true, deckY: null, y: 2.6 }), 'hall');
  assert.equal(roomOf({ hall: false, deckY: 1.7, y: 0.9 }), 'pier');
  assert.equal(roomOf({ hall: false, deckY: 1.7, y: 2.7 }), 'open');
  assert.equal(roomOf({ hall: false, deckY: null, y: 0.9 }), 'open');
  assert.ok(ROOMS.hall.lp < 1000 && ROOMS.open.lp > 15000, 'в лавке улица глухо, на открытом месте — нет');
  // отклик на «звуковой карте» без браузера: простая подмена буфера
  const ctx = { sampleRate: 8000, createBuffer: (ch, n, sr) => ({ numberOfChannels: ch, length: n, sampleRate: sr, d: [new Float32Array(n), new Float32Array(n)], getChannelData(c) { return this.d[c]; } }) };
  const b = impulse(ctx, { dur: 0.5, decay: 6, early: [[0.01, 0.5]] });
  let e = 0;
  let head = 0;
  let tail = 0;
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    for (let i = 0; i < d.length; i++) {
      e += d[i] * d[i];
      if (i < d.length / 4) head += Math.abs(d[i]);
      else if (i > (d.length * 3) / 4) tail += Math.abs(d[i]);
    }
  }
  assert.ok(Math.abs(e / 2 - 0.81) < 0.02, `энергия отклика ≈ 0,81: ${(e / 2).toFixed(3)}`);
  assert.ok(head > tail * 5, 'отклик затухает');
});
