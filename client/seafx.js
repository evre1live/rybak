// Шторм у свай: когда гребень ветровой волны налетает на сваю, вода взлетает веером брызг и облачком водяной пыли.
// Гребень узнаём по высоте воды у сваи (waveH — та же волна, что на экране): она резко пошла вверх и уже выше середины.
import { waveH, sea } from './water.js';

const NEAR = 70; // дальше стольких метров от камеры сваи не смотрим
const PER_FRAME = 2; // не больше стольких всплесков за кадр

export class SeaFx {
  /** spots — сваи и камни в воде: [x, z, радиус] (FOAM_SPOTS из scenery.js; список может пополняться, пока строится мир). */
  constructor(spots) {
    this.src = spots;
    this.spots = [];
    this.count = 0; // для проверок: сколько всплесков было
    this.fx = null;
    this.onHit = null;
  }
  sync() {
    for (let i = this.spots.length; i < this.src.length; i++) {
      const [x, z, r] = this.src[i];
      this.spots.push({ x, z, r: r || 0.2, h: null, cool: Math.random() });
    }
  }
  /** fx — частицы (fx.js), cam — положение камеры, onHit(x, z, сила) — звук и капли на «стекле». */
  update(dt, t, cam, fx, onHit) {
    this.fx = fx;
    this.onHit = onHit;
    if (this.spots.length !== this.src.length) this.sync();
    if (!fx || sea.chop < 0.25 || dt <= 0) {
      for (const s of this.spots) s.h = null;
      return;
    }
    let left = PER_FRAME;
    const need = 0.32 + (1 - sea.chop) * 0.45; // как быстро должна подняться вода, м/с: в грозу — чаще
    for (const s of this.spots) {
      const dx = s.x - cam.x;
      const dz = s.z - cam.z;
      if (dx * dx + dz * dz > NEAR * NEAR) {
        s.h = null;
        continue;
      }
      const h = waveH(s.x, s.z, t);
      const rise = s.h == null ? 0 : (h - s.h) / dt;
      s.h = h;
      s.cool = Math.max(0, s.cool - dt);
      if (left <= 0 || s.cool > 0 || rise < need || h < 0.06) continue;
      left--;
      this.burst(s, h, Math.min(1, sea.chop * (0.45 + (rise - need) * 0.9)));
    }
  }
  /** Волна бьёт в сваю s на высоте воды h с силой pw (0…1). */
  burst(s, h, pw) {
    const fx = this.fx;
    if (!fx) return;
    s.cool = 1.1 + Math.random() * 1.4;
    this.count++;
    const n = Math.round(7 + 16 * pw);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const out = 0.5 + Math.random() * 1.7 * (0.5 + pw);
      fx.drop(s.x + Math.cos(a) * s.r, h + 0.12, s.z + Math.sin(a) * s.r, Math.cos(a) * out, (1.4 + Math.random() * 2.8) * (0.6 + pw), Math.sin(a) * out, 0.035 + Math.random() * 0.05, 0.9);
    }
    fx.puff(s.x, h + 0.45, s.z, 0.45 + pw * 0.6, 0.55 + pw * 0.3);
    if (fx.field) fx.field.drop(s.x, s.z, 0.6, 0.02 + 0.03 * pw);
    if (this.onHit) this.onHit(s.x, s.z, pw);
  }
}
