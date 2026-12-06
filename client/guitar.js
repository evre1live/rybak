// Гитара у костра (этап 50в): аккорды — синтезом «щипковой струны» (Карплус — Стронг), без записей. Каждая нота
// считается один раз и хранится буфером; аккорд — шесть струн с задержкой в пару сотых секунды (бой сверху вниз
// или снизу вверх). Звучит с места игрока (dest — выход объёмного звука, audio.at), друзья слышат свою гитару там,
// где сидит её хозяин.

/** Аккорды: имя и ноты по струнам от шестой к первой (MIDI; null — струна не звучит). */
export const CHORDS = [
  { name: 'Am', notes: [null, 45, 52, 57, 60, 64] },
  { name: 'C', notes: [null, 48, 52, 55, 60, 64] },
  { name: 'D', notes: [null, null, 50, 57, 62, 66] },
  { name: 'Em', notes: [40, 47, 52, 55, 59, 64] },
  { name: 'G', notes: [43, 47, 50, 55, 59, 67] },
  { name: 'E', notes: [40, 47, 52, 56, 59, 64] },
  { name: 'Dm', notes: [null, null, 50, 57, 62, 65] },
  { name: 'A', notes: [null, 45, 52, 57, 61, 64] }
];
/** Песни «сами»: аккорды по тактам (индексы CHORDS) и бой — вниз (1) и вверх (−1) по восьмым. */
export const SONGS = [
  { name: 'Дворовая', bpm: 92, bars: [0, 6, 5, 0, 0, 6, 5, 0], pattern: [1, 0, 1, -1, 0, -1, 1, -1] },
  { name: 'Лето у воды', bpm: 104, bars: [4, 1, 2, 4, 4, 1, 2, 2], pattern: [1, 0, 1, -1, 1, -1, 1, -1] },
  { name: 'Вечер у костра', bpm: 84, bars: [3, 1, 4, 2, 3, 1, 4, 2], pattern: [1, 0, 0, -1, 1, 0, 1, -1] }
];

const cache = new Map();
/** Струна: буфер затухающего щипка нужной ноты (считается один раз). */
function pluck(ctx, midi) {
  const key = `${ctx.sampleRate}|${midi}`;
  if (cache.has(key)) return cache.get(key);
  const sr = ctx.sampleRate;
  const f = 440 * Math.pow(2, (midi - 69) / 12);
  const len = Math.floor(sr * 2.2);
  const buf = ctx.createBuffer(1, len, sr);
  const d = buf.getChannelData(0);
  const N = Math.max(2, Math.round(sr / f));
  const ring = new Float32Array(N);
  // щипок: шум, чуть сглаженный — у нейлоновых струн мягче атака
  let seed = midi * 7919;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  let prev = 0;
  for (let i = 0; i < N; i++) {
    const v = rnd();
    ring[i] = (v + prev) * 0.5;
    prev = v;
  }
  // низкие струны тянут дольше
  const decay = 0.9965 + Math.min(0.0028, (60 - Math.min(60, midi)) * 0.00012);
  let p = 0;
  for (let i = 0; i < len; i++) {
    const a = ring[p];
    const b = ring[(p + 1) % N];
    const out = (a + b) * 0.5 * decay;
    ring[p] = out;
    d[i] = a;
    p = (p + 1) % N;
  }
  // мягкий конец буфера
  for (let i = len - 2000; i < len; i++) d[i] *= (len - i) / 2000;
  cache.set(key, buf);
  return buf;
}

/**
 * Удар по струнам: chord — индекс CHORDS, up — снизу вверх, dest — куда (объёмный выход или общий), vol — громкость.
 * → длительность звучания, с.
 */
export function strum(audio, chord, up = false, dest = null, vol = 0.5) {
  const ctx = audio && audio.ctx;
  if (!ctx) return 0;
  const c = CHORDS[chord];
  if (!c) return 0;
  const notes = c.notes.map((n, i) => [n, i]).filter(([n]) => n != null);
  if (up) notes.reverse();
  const t0 = ctx.currentTime + 0.005;
  const out = dest || audio.sfx;
  const body = ctx.createBiquadFilter(); // корпус гитары: чуть приглушить верх
  body.type = 'lowpass';
  body.frequency.value = up ? 3200 : 2600;
  body.Q.value = 0.7;
  body.connect(out);
  notes.forEach(([n], k) => {
    const s = ctx.createBufferSource();
    s.buffer = pluck(ctx, n);
    const g = ctx.createGain();
    // вверх — бьют только по трём-четырём тонким струнам и тише
    const w = up && k > 3 ? 0 : (up ? 0.7 : 1) * (0.85 + 0.15 * Math.random());
    g.gain.value = (vol * w) / 3;
    s.connect(g);
    g.connect(body);
    s.start(t0 + k * (up ? 0.012 : 0.018));
  });
  return 2.2;
}
