// Повтор улова (этап 49 «Кино»). Игра пишет не картинку, а то, что и так уходит друзьям по сети: положение героя,
// состояние снасти, поплавок и рыбу — двадцать раз в секунду, и события (заброс, поклёвка, подсечка, прыжки, улов).
// Последние 40 секунд хранятся всегда. Повтор проигрывает их на «кукле» героя (та же, что показывает друзей,
// remote.js) с постановочных камер: заброс из-за плеча, поплавок у самой воды и подсечка в замедлении, бой сбоку
// и у рыбы (прыжки — тоже в замедлении), улов — облёт героя. Живой мир вокруг идёт своим чередом.
// Повтор можно записать видео (средствами браузера: MediaRecorder) и сохранить файлом.
import * as THREE from 'three';
import { S, FS } from './proto.js';
import { clamp, lerp } from './util.js';

const KEEP = 150; // секунд в памяти: хватает и на долгий бой, и на повтор через минуту после улова
const RATE = 1 / 20; // как часто пишем состояние

export class ReplayRec {
  constructor() {
    this.st = []; // { t, s }
    this.ev = []; // { t, k, d }
    this.lastT = -1;
  }
  /** Состояние героя (массив как в сети, proto.js S) — не чаще RATE. */
  state(t, s) {
    if (t - this.lastT < RATE) return;
    this.lastT = t;
    this.st.push({ t, s: s.slice() });
    while (this.st.length && this.st[0].t < t - KEEP) this.st.shift();
  }
  event(t, k, d) {
    this.ev.push({ t, k, d: d ? JSON.parse(JSON.stringify(d)) : {} });
    while (this.ev.length && this.ev[0].t < t - KEEP) this.ev.shift();
  }
  /** Последний улов с подсечкой, который есть в памяти целиком (или null). */
  lastCatch(now) {
    for (let i = this.ev.length - 1; i >= 0; i--) {
      const e = this.ev[i];
      if (e.k !== 'catch') continue;
      if (now - e.t > 90) return null; // повтор — у свежего улова (полторы минуты)
      let hook = null;
      for (let j = i - 1; j >= 0; j--) if (this.ev[j].k === 'hook') {
        hook = this.ev[j];
        break;
      }
      if (!hook || !this.st.length || this.st[0].t > hook.t - 1) return null;
      return { catch: e, hook };
    }
    return null;
  }
  /** Состояние в момент t (без сглаживания: ближайшее записанное не позже t). */
  at(t) {
    let best = this.st[0];
    for (const r of this.st) {
      if (r.t > t) break;
      best = r;
    }
    return best ? best.s : null;
  }
}

/**
 * План повтора: куски записанного времени, скорость показа и камера каждого куска.
 * shot: 'cast' — из-за плеча на место заброса; 'float' — у воды на поплавок; 'side' — сбоку на героя;
 * 'fish' — у рыбы, на неё и героя за ней; 'orbit' — облёт героя с уловом.
 */
export function planReplay(rec, last) {
  const E = rec.ev;
  const tC = last.catch.t;
  const tH = last.hook.t;
  const before = (k, t) => {
    let r = null;
    for (const e of E) if (e.k === k && e.t <= t) r = e;
    return r;
  };
  const bite = before('bite', tH);
  const land = before('land', tH);
  const cast = before('cast', tH);
  const tB = bite && tH - bite.t < 12 ? bite.t : tH - 0.4;
  const tL = land && tB - land.t < 60 ? land.t : null;
  const tK = cast && tL && tL - cast.t < 6 ? cast.t : null;
  const t0 = rec.st.length ? rec.st[0].t : tH - 1;
  const segs = [];
  const add = (a, b, speed, shot) => {
    a = Math.max(a, t0);
    if (b - a > 0.05) segs.push({ a, b, speed, shot });
  };
  // заброс и приводнение
  if (tK != null && tK - 1 >= t0) {
    add(tK - 1.1, tL + 1.2, 1, 'cast');
    // ожидание короткое — показываем целиком, длинное — только последние секунды перед поклёвкой
    if (tB - (tL + 1.2) > 4.5) add(tB - 2.6, tB, 1, 'float');
    else add(tL + 1.2, tB, 1, 'float');
  } else add(tB - 2.6, tB, 1, 'float');
  // поклёвка и подсечка — в замедлении
  add(tB, tH + 0.9, 0.35, 'float');
  // бой: прыжки — у рыбы и в замедлении, между ними — сбоку; долгий бой сокращаем
  const jumps = E.filter((e) => e.k === 'jump' && e.t > tH + 0.9 && e.t < tC - 1.4).map((e) => e.t);
  let t = tH + 0.9;
  const fightEnd = tC - 1.6;
  let shown = 0;
  let side = true;
  const fightCap = 11; // секунд боя в повторе, не больше
  for (const tj of jumps) {
    if (tj - 0.5 > t && shown < fightCap) {
      const b = Math.min(tj - 0.5, t + Math.max(1.5, fightCap - shown));
      add(t, b, 1, side ? 'side' : 'fish');
      shown += b - t;
      side = !side;
    }
    add(Math.max(t, tj - 0.5), tj + 1.1, 0.4, 'fish');
    t = tj + 1.1;
  }
  if (fightEnd > t) {
    if (fightEnd - t > fightCap - shown && fightCap - shown > 3) {
      // середину боя пропускаем: начало и конец
      const half = (fightCap - shown) / 2;
      add(t, t + half, 1, side ? 'side' : 'fish');
      add(fightEnd - half, fightEnd, 1, side ? 'fish' : 'side');
    } else add(t, fightEnd, 1, side ? 'side' : 'fish');
  }
  // улов: выход рыбы и облёт
  add(fightEnd, tC + 0.5, 0.55, 'fish');
  add(tC + 0.5, tC + 4.2, 1, 'orbit');
  // время показа каждого куска
  let at = 0;
  for (const s of segs) {
    s.at = at;
    s.dur = (s.b - s.a) / s.speed;
    at += s.dur;
  }
  return { segs, dur: at, tC, tH, tB };
}

/** Где кусок плана на часах показа: {seg, rt} — rt — записанное время, которое сейчас на экране. */
export function replayAt(plan, show) {
  for (const s of plan.segs) if (show < s.at + s.dur) return { seg: s, rt: s.a + (show - s.at) * s.speed, k: (show - s.at) / s.dur };
  const s = plan.segs[plan.segs.length - 1];
  return { seg: s, rt: s.b, k: 1 };
}

const _to = new THREE.Vector3();
/**
 * Камера куска: hero — {x, y, z, yaw} героя в записанный миг, bob — поплавок или рыба {x, y, z}, k — доля куска
 * (0…1), ground(x, z) — высота земли. Возвращает {pos, look, fov}.
 */
export function replayCam(shot, hero, bob, k, ground, seed = 0) {
  const fx = -Math.sin(hero.yaw);
  const fz = -Math.cos(hero.yaw);
  const rx = Math.cos(hero.yaw);
  const rz = -Math.sin(hero.yaw);
  const s = k * k * (3 - 2 * k);
  let px, py, pz, lx, ly, lz, fov;
  if (shot === 'cast') {
    // из-за правого плеча, чуть сверху; смотрим туда, куда летит снасть
    px = hero.x - fx * 2.6 + rx * 0.9;
    pz = hero.z - fz * 2.6 + rz * 0.9;
    py = hero.y + 1.9 + 0.25 * s;
    const far = bob && Math.hypot(bob.x - hero.x, bob.z - hero.z) > 2 ? bob : { x: hero.x + fx * 14, y: 0, z: hero.z + fz * 14 };
    lx = lerp(hero.x + fx * 6, far.x, s);
    ly = lerp(hero.y + 1.2, 0.2, s);
    lz = lerp(hero.z + fz * 6, far.z, s);
    fov = 50;
  } else if (shot === 'float' || shot === 'fish') {
    // У воды, за поплавком (рыбой) со стороны моря и чуть вбок: поплавок — на переднем плане, герой на причале —
    // за ним. С этой стороны камера и не уходит под настил, когда рыба у самых свай.
    const b = bob || { x: hero.x + fx * 8, y: 0, z: hero.z + fz * 8 };
    const dx = b.x - hero.x;
    const dz = b.z - hero.z;
    const dl = Math.hypot(dx, dz) || 1;
    const side = (seed & 1 ? 1 : -1) * (shot === 'fish' ? 1.6 : 0.9);
    const back = (shot === 'fish' ? 3.2 : 2.2) - 0.35 * s; // камера чуть наезжает
    px = b.x + (dx / dl) * back + (-dz / dl) * side;
    pz = b.z + (dz / dl) * back + (dx / dl) * side;
    py = shot === 'fish' ? 1.05 + Math.max(0, b.y || 0) * 0.5 : 0.34;
    // смотрим на поплавок, но так, чтобы и герой был в кадре: точка между ними, ближе к поплавку
    lx = lerp(b.x, hero.x, 0.2);
    ly = lerp(Math.max(0, b.y || 0) + 0.05, hero.y + 1.3, 0.2);
    lz = lerp(b.z, hero.z, 0.2);
    fov = shot === 'fish' ? 46 : 42;
  } else if (shot === 'side') {
    // сбоку от героя, чуть спереди, на уровне груди: виден изгиб удилища и леска в воду
    const sd = seed & 1 ? 1 : -1;
    const a = lerp(1.15, 1.0, s) * sd;
    const r = 3.8;
    px = hero.x + (fx * Math.cos(a) + rx * Math.sin(a)) * r;
    pz = hero.z + (fz * Math.cos(a) + rz * Math.sin(a)) * r;
    py = hero.y + 1.45;
    // смотрим на героя, чуть в сторону рыбы: герой у края кадра, леска уходит через кадр в воду
    const b = bob || { x: hero.x + fx * 8, z: hero.z + fz * 8 };
    lx = lerp(hero.x, b.x, 0.1);
    ly = hero.y + 1.15;
    lz = lerp(hero.z, b.z, 0.1);
    fov = 46;
  } else {
    // Облёт: камера обходит героя справа налево, улов в поднятой руке. bob здесь — верх улова (его рамка в мире):
    // в кадре всё от колен до макушки рыбы, крупную камера берёт дальше.
    fov = 44;
    const top = Math.max(bob ? bob.y + 0.12 : 0, hero.y + 2.3);
    const bot = hero.y + 0.7;
    const need = ((top - bot) / 2 / Math.tan((fov * Math.PI) / 360)) * 1.12;
    const a = lerp(0.75, -0.35, s);
    const r = clamp(Math.max(need, lerp(3.3, 2.8, s)), 2.6, 4.8);
    px = hero.x + (fx * Math.cos(a) + rx * Math.sin(a)) * r;
    pz = hero.z + (fz * Math.cos(a) + rz * Math.sin(a)) * r;
    lx = hero.x;
    ly = (top + bot) / 2 + 0.08;
    lz = hero.z;
    py = ly + lerp(0.3, 0.05, s);
  }
  // в землю и в скалу камера не уходит
  const gy = ground ? ground(px, pz) : -9;
  py = Math.max(py, gy + 0.35, 0.18);
  return { pos: _to.set(px, py, pz), look: { x: lx, y: ly, z: lz }, fov };
}

/** Запись повтора в видео (MediaRecorder). Звук — из звуковой цепочки игры, если она есть. */
export class ReplayVideo {
  constructor(canvas, audio) {
    this.canvas = canvas;
    this.audio = audio;
    this.rec = null;
    this.chunks = [];
    this.blob = null;
  }
  static ok() {
    return typeof MediaRecorder !== 'undefined' && !!HTMLCanvasElement.prototype.captureStream;
  }
  /** Какой формат умеет браузер: mp4 (Safari, новый Chrome — кодирует видеокарта) или webm. */
  static type() {
    for (const t of ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'])
      if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) return t;
    return '';
  }
  /**
   * Видео пишется не с холста игры, а с его копии не больше 1920×1080: холст бывает в разрешении экрана (на 5K —
   * 5120×2880, см. outRatio в gfx.js), такое видео тяжело и кодировать, и смотреть. Копию снимает grab() — сразу после
   * отрисовки кадра (main.js); не вышло завести копию — пишем сам холст, как раньше.
   */
  start(fps = 30) {
    if (!ReplayVideo.ok()) return false;
    try {
      const W = this.canvas.width;
      const H = this.canvas.height;
      const k = Math.min(1, 1920 / Math.max(1, W), 1080 / Math.max(1, H));
      this.copy = null;
      if (k < 0.999) {
        const cv = document.createElement('canvas');
        cv.width = Math.max(2, Math.round((W * k) / 2) * 2);
        cv.height = Math.max(2, Math.round((H * k) / 2) * 2);
        const cx = cv.getContext('2d', { alpha: false });
        if (cx && cv.captureStream) this.copy = { cv, cx };
      }
      const src = this.copy ? this.copy.cv : this.canvas;
      if (this.copy) this.grab();
      const v = src.captureStream(fps);
      const tracks = [...v.getVideoTracks()];
      const A = this.audio;
      if (A && A.ctx && A.master) {
        this.dest = A.ctx.createMediaStreamDestination();
        A.master.connect(this.dest);
        tracks.push(...this.dest.stream.getAudioTracks());
      }
      const type = ReplayVideo.type();
      const px = src.width * src.height;
      this.stream = new MediaStream(tracks);
      this.rec = new MediaRecorder(this.stream, { mimeType: type || undefined, videoBitsPerSecond: clamp(px * 3, 4e6, 16e6) });
      this.chunks = [];
      this.blob = null;
      this.rec.ondataavailable = (e) => e.data && e.data.size && this.chunks.push(e.data);
      this.rec.start(500);
      this.type = this.rec.mimeType || type || 'video/webm';
      return true;
    } catch (e) {
      this.rec = null;
      return false;
    }
  }
  /** Кадр в копию для видео (только пока идёт запись с копии). Звать сразу после отрисовки кадра. */
  grab() {
    const c = this.copy;
    if (!c) return;
    try {
      c.cx.drawImage(this.canvas, 0, 0, c.cv.width, c.cv.height);
    } catch (e) {
      /* холст недоступен (сброс видеокарты) — кадр пропускаем */
    }
  }
  /** Остановить; обещание — готовый файл (Blob) или null. Захват кадров и звука гасим: иначе холст снимался бы и дальше. */
  stop() {
    const r = this.rec;
    this.rec = null;
    this.copy = null;
    if (this.dest && this.audio && this.audio.master) {
      try {
        this.audio.master.disconnect(this.dest);
      } catch (e) {
        /* уже отключено */
      }
    }
    this.dest = null;
    const end = () => {
      if (this.stream) for (const t of this.stream.getTracks()) t.stop();
      this.stream = null;
    };
    if (!r) {
      end();
      return Promise.resolve(null);
    }
    return new Promise((ok) => {
      r.onstop = () => {
        end();
        this.blob = this.chunks.length ? new Blob(this.chunks, { type: this.type }) : null;
        this.chunks = [];
        ok(this.blob);
      };
      try {
        r.stop();
      } catch (e) {
        end();
        ok(null);
      }
    });
  }
  /** Сохранить файлом (скачивание). */
  save(name) {
    if (!this.blob) return false;
    const ext = /mp4/.test(this.type) ? 'mp4' : 'webm';
    const a = document.createElement('a');
    a.href = URL.createObjectURL(this.blob);
    a.download = `${name}.${ext}`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, 4000);
    return true;
  }
}

export { FS };
