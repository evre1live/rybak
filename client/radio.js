// Радио (этап 47). Приёмник стоит на прилавке рынка у каждой базы, свой — в каждой лодке. Станций три, музыку
// сочиняет та же игра (music.js) — в трёх своих манерах; между песнями — позывной станции и ведущий: который час,
// какая погода к вечеру, кто где берёт, кто из команды что поймал. Пока голос ведущего не записан, его слова — облачком
// над приёмником.
// У всей комнаты в эфире одно и то же: какая песня и с какого места, считается по часам комнаты (onAir), а сама
// песня — от зерна (номер станции и номер песни), поэтому опоздавший включает радио посреди песни и слышит то же,
// что остальные. Звук идёт от приёмника: объёмно, тише с расстоянием (space.js), и уплывает вместе с лодкой.
// Приёмник звучит как приёмник: узкая полоса, чуть «песка» на громком.
import * as THREE from 'three';
import { Music } from './music.js';
import { Batch, M, G, BATCH_MAT } from './batch.js';

export const STATIONS = [
  { id: 'bay', name: 'Бухта FM', style: 'fmBay', jingle: [62, 66, 69, 74], tag: 'музыка у воды' },
  { id: 'surf', name: 'Прибой', style: 'fmSurf', jingle: [64, 68, 71, 76], tag: 'бодро и с ветерком' },
  { id: 'night', name: 'Ночной лов', style: 'fmNight', jingle: [57, 60, 64, 67], tag: 'медленный джаз до утра' }
];
export const SONG = 150; // секунд песни
export const BREAK = 12; // секунд перерыва: позывной и ведущий
const OFFS = [0, 61, 113]; // станции уходят на перерыв в разное время
export const RADIO_FAR = 46; // дальше этого приёмник не слышно (и музыка для него не сочиняется)

/** Что в эфире станции st в момент T (часы комнаты, с): номер песни n, идёт ли песня (song) и сколько от её начала (at). */
export function onAir(st, T) {
  const cyc = SONG + BREAK;
  const t = T + OFFS[st % OFFS.length];
  const n = Math.floor(t / cyc);
  const in_ = t - n * cyc;
  return in_ < SONG ? { n, song: true, at: in_, left: SONG - in_ } : { n, song: false, at: in_ - SONG, left: cyc - in_ };
}

/** Случай с зерном (mulberry32): у всех в комнате одна и та же песня. */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** Зерно песни n станции st (и комнаты room — у разных комнат разный эфир). */
export function songSeed(st, n, room = 0) {
  let h = (Math.imul(st + 1, 0x9e3779b1) ^ Math.imul(n | 0, 0x85ebca6b) ^ Math.imul(room | 0, 0xc2b2ae35)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d) >>> 0;
  return (h ^ (h >>> 15)) >>> 0;
}

// названия песен: из двух половинок, по зерну
const T1 = ['Тихая', 'Утренняя', 'Последняя', 'Долгая', 'Солёная', 'Тёплая', 'Ночная', 'Ленивая', 'Золотая', 'Сонная', 'Северная', 'Южная'];
const T2 = ['заводь', 'волна', 'поклёвка', 'лодка', 'гавань', 'вода', 'зорька', 'отмель', 'катушка', 'пристань', 'луна', 'сеть'];
export function songTitle(st, n, room = 0) {
  const r = rng(songSeed(st, n, room) ^ 0x51ed);
  return `«${T1[Math.floor(r() * T1.length)]} ${T2[Math.floor(r() * T2.length)]}»`;
}

/** Приёмник: корпус цвета слоновой кости, решётка динамика, шкала (светится, когда играет), две ручки, ручка-скоба и антенна. */
export function buildRadio() {
  const g = new THREE.Group();
  const B = new Batch();
  const body = '#e8d9b5';
  B.add(G.box(), body, M(0, 0.1, 0, 0.34, 0.2, 0.12), { grad: [0.85, 1.05], mat: 1 });
  B.add(G.box(), '#7a2e22', M(0, 0.006, 0, 0.35, 0.012, 0.125)); // низ — полоска потемнее
  B.add(G.cyl(18), '#3a312a', M(-0.075, 0.1, 0.061, 0.135, 0.006, 0.135, Math.PI / 2, 0, 0), { mat: 5 }); // решётка динамика
  for (let i = -2; i <= 2; i++) B.add(G.box(), '#5b4c40', M(-0.075, 0.1 + i * 0.022, 0.0655, 0.12 - Math.abs(i) * 0.018, 0.005, 0.003));
  B.add(G.cyl(12), '#b88a3a', M(0.12, 0.06, 0.064, 0.034, 0.016, 0.034, Math.PI / 2, 0, 0), { mat: 2 }); // ручки
  B.add(G.cyl(12), '#b88a3a', M(0.065, 0.06, 0.064, 0.026, 0.014, 0.026, Math.PI / 2, 0, 0), { mat: 2 });
  B.add(G.box(), '#c7b48f', M(0, 0.215, -0.04, 0.2, 0.012, 0.018)); // скоба-ручка
  for (const sx of [-1, 1]) B.add(G.box(), '#c7b48f', M(sx * 0.095, 0.205, -0.04, 0.014, 0.03, 0.018));
  B.add(G.cyl(6), '#dfe5ee', M(0.15, 0.36, -0.045, 0.008, 0.34, 0.008, 0, 0, -0.32), { mat: 2 }); // антенна
  g.add(B.build(BATCH_MAT, true));
  // шкала: стекло с риской; светится тёплым, когда приёмник включён
  const dialMat = new THREE.MeshStandardMaterial({ color: '#f5e7c4', emissive: '#ffb347', emissiveIntensity: 0, roughness: 0.35 });
  const dial = new THREE.Mesh(G.box(), dialMat);
  dial.position.set(0.09, 0.135, 0.0615);
  dial.scale.set(0.12, 0.045, 0.004);
  g.add(dial);
  const needle = new THREE.Mesh(G.box(), new THREE.MeshBasicMaterial({ color: '#b42318' }));
  needle.position.set(0.05, 0.135, 0.0645);
  needle.scale.set(0.004, 0.038, 0.002);
  g.add(needle);
  g.userData.dial = dialMat;
  g.userData.needle = needle;
  return g;
}

/** Мягкое ограничение: громкое слегка «песочит», как у настоящего приёмника. */
function softClip(k = 1.8) {
  const n = 1024;
  const c = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    c[i] = Math.tanh(k * x) / Math.tanh(k);
  }
  return c;
}

export class Radio {
  /** audio — Audio2; room — число комнаты (у разных комнат разный эфир); say(rx, text) — показать слова ведущего. */
  constructor(audio, { room = 0, say = () => {} } = {}) {
    this.audio = audio;
    this.room = room;
    this.say = say;
    this.rx = new Map(); // id → { id, pos, st, obj, chain, music, n, song }
    this.near = 0; // насколько близко играющий приёмник (1 — рядом): на столько же стихает музыка локации
    this.news = () => ({}); // что рассказать (ставит игра): { time, wx, wxSoon, bite, catch }
  }
  /** Завести приёмник id (или обновить): pos — где он, st — станция (−1 — выключен), obj — его модель (шкала светится). */
  set(id, { pos, st, obj } = {}) {
    let r = this.rx.get(id);
    if (!r) this.rx.set(id, (r = { id, pos: new THREE.Vector3(), st: -1, obj: null, chain: null, n: -1, song: null, said: -1 }));
    if (pos) r.pos.copy(pos);
    if (obj !== undefined) r.obj = obj;
    if (st !== undefined && st !== r.st) {
      r.st = st;
      r.n = -1; // новая станция — с её песни, с того места, где она сейчас
      if (r.chain) this.tune(r);
    }
    if (r.obj) r.obj.userData.dial.emissiveIntensity = r.st >= 0 ? 1.4 : 0;
    if (r.obj) r.obj.userData.needle.position.x = 0.05 + (r.st >= 0 ? r.st : -0.6) * 0.03;
    return r;
  }
  drop(id) {
    const r = this.rx.get(id);
    if (!r) return;
    this.release(r);
    this.rx.delete(id);
  }
  /** Следующая станция: выкл → 1 → 2 → 3 → выкл. */
  static next(st) {
    return st + 1 >= STATIONS.length ? -1 : st + 1;
  }
  /** Звук приёмника: вход → полоса приёмника → «песок» → громкость → динамик на месте (space.js). */
  build(r) {
    const a = this.audio;
    const c = a.ctx;
    const ch = { in: c.createGain() };
    ch.in.gain.value = 0.5;
    const hp = c.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 170;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 4600;
    const pk = c.createBiquadFilter();
    pk.type = 'peaking';
    pk.frequency.value = 1700;
    pk.gain.value = 4;
    pk.Q.value = 0.9;
    const sh = c.createWaveShaper();
    sh.curve = softClip(1.8);
    ch.vol = c.createGain();
    ch.vol.gain.value = 0;
    // из-за стены (слушатель в лавке, приёмник на улице — или наоборот) радио глуше и тише
    ch.wall = c.createBiquadFilter();
    ch.wall.type = 'lowpass';
    ch.wall.frequency.value = 20000;
    ch.wallG = c.createGain();
    ch.spot = a.at(r.pos.x, r.pos.y, r.pos.z, { ref: 2.2, roll: 1.25, bus: 'mus' });
    ch.in.connect(hp);
    hp.connect(lp);
    lp.connect(pk);
    pk.connect(sh);
    sh.connect(ch.vol);
    ch.vol.connect(ch.wall);
    ch.wall.connect(ch.wallG);
    ch.wallG.connect(ch.spot);
    ch.music = new Music(c, ch.in, rng(1));
    r.chain = ch;
    this.tune(r);
  }
  release(r) {
    const ch = r.chain;
    if (!ch) return;
    r.chain = null;
    const t = this.audio.ctx.currentTime;
    ch.vol.gain.setTargetAtTime(0, t, 0.08);
    setTimeout(() => {
      try {
        ch.vol.disconnect();
        ch.music.out.disconnect();
      } catch {
        /* уже отключён */
      }
    }, 1500);
  }
  /** Переключили станцию: короткий шум настройки, музыка — с новой манерой. */
  tune(r) {
    const ch = r.chain;
    if (!ch) return;
    const a = this.audio;
    const t = a.ctx.currentTime;
    if (r.st < 0) {
      ch.vol.gain.setTargetAtTime(0, t, 0.06);
      return;
    }
    ch.music.style(STATIONS[r.st].style);
    a.burst(0.28, 'bandpass', 3200, 900, 0.05, 0.6, 0, ch.vol);
    r.n = -1;
  }
  /**
   * Каждый кадр: T — часы комнаты (с), ear — где слушатель, wall(pos) — за стеной ли от него приёмник. Приёмники
   * дальше RADIO_FAR молчат и музыку не сочиняют.
   */
  update(dt, T, ear, wall = () => false) {
    const a = this.audio;
    if (!a.ctx || a.ctx.state !== 'running') return;
    const c = a.ctx;
    let near = 0;
    for (const r of this.rx.values()) {
      const d = ear ? r.pos.distanceTo(ear) : 0;
      const on = r.st >= 0 && d < RADIO_FAR;
      if (!on) {
        if (r.chain) this.release(r);
        continue;
      }
      if (!r.chain) this.build(r);
      const ch = r.chain;
      ch.spot.move(r.pos.x, r.pos.y, r.pos.z);
      const w = wall(r.pos);
      if (w !== ch.walled) {
        ch.walled = w;
        ch.wall.frequency.setTargetAtTime(w ? 700 : 20000, c.currentTime, 0.15);
        ch.wallG.gain.setTargetAtTime(w ? 0.45 : 1, c.currentTime, 0.15);
      }
      near = Math.max(near, Math.max(0, 1 - d / 14));
      const air = onAir(r.st, T);
      if (air.n !== r.n || air.song !== r.song) {
        // новая песня (или включили посреди неё): у всех она одна — от зерна станции и номера, с того же места
        r.n = air.n;
        r.song = air.song;
        if (air.song) {
          ch.music.restart(rng(songSeed(r.st, air.n, this.room)), air.at);
          ch.vol.gain.setTargetAtTime(1, c.currentTime, air.at > 1 ? 0.25 : 1.2);
        } else {
          // перерыв: песня гаснет, звучит позывной, говорит ведущий
          ch.vol.gain.setTargetAtTime(0.9, c.currentTime, 0.4);
          if (air.at < 1.5) this.jingle(r);
          if (r.said !== air.n) {
            r.said = air.n;
            this.host(r, air);
          }
        }
      }
      if (air.song && air.left > 2.5) ch.music.plan(c.currentTime + 0.6);
      else if (air.song) ch.vol.gain.setTargetAtTime(0.0001, c.currentTime, 0.7); // конец песни — затихает
    }
    this.near = near;
  }
  /** Позывной станции: четыре ноты «колокольчиком». */
  jingle(r) {
    const a = this.audio;
    const S = STATIONS[r.st];
    const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
    S.jingle.forEach((m, i) => a.tone(hz(m + 12), 0.5, 'sine', 0.05, null, 0.15 + i * 0.16, r.chain.vol));
  }
  /** Ведущий: несколько фраз по делу — облачком над приёмником, по одной (голос — когда будет записан). */
  host(r, air) {
    const S = STATIONS[r.st];
    const nw = this.news() || {};
    const lines = [`Вы слушаете «${S.name}» — ${S.tag}.`];
    if (nw.time) lines.push(`На часах ${nw.time}.`);
    if (nw.wx) lines.push(nw.wxSoon && nw.wxSoon !== nw.wx ? `Сейчас ${nw.wx}, а к вечеру обещают: ${nw.wxSoon}.` : `Погода: ${nw.wx}.`);
    if (nw.storm) lines.push(nw.storm); // этап 51: гроза на подходе или уже над нами
    if (nw.run) lines.push(nw.run); // этап 51: косяк рыбы — идёт или скоро
    if (nw.glow) lines.push(nw.glow); // этап 63: ночь свечения
    if (nw.regatta) lines.push(nw.regatta); // этап 63: регата — скоро, идёт или кто выиграл
    if (nw.fiesta) lines.push(nw.fiesta); // этап 63: салют после турнира
    if (nw.bite) lines.push(`Совет рыбакам. ${nw.bite.replace(/[.!]?$/, '.')}`);
    if (nw.catch) lines.push(`Поздравляем: ${nw.catch}!`);
    lines.push(`А дальше — ${songTitle(r.st, air.n + 1, this.room)}.`);
    this.say(r, lines);
  }
}
