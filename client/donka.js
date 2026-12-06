// Донка с колокольчиком (этап 54). Для ночи и для берега: забросил донку с наживкой, поставил удилище на рогульку
// у края причала или берега — и свободен: лови другой удочкой, гуляй по базе. Клюнуло — на кончике звякает
// колокольчик (слышно с той стороны, где донка), кончик дёргается. Успел подойти и нажать H — подсечка и бой,
// как у обычной удочки. Не успел — рыба объела наживку и ушла, донка ждёт следующую. Ночью клюёт чаще.
import * as THREE from 'three';
import { Batch, M, G, BATCH_MAT } from './batch.js';
import { biteDelay } from '../shared/logic.js';
import { isLure, ITEMS } from '../shared/data.js';
import { waveH } from './water.js';
import { spotAt, standY } from './terrain.js';
import { FishLine } from './line.js';

const ROD_TILT = 0.654; // комель на земле в 0,9 м за рогулькой, бланк — в её развилке на высоте 0,74 м
export const DONKA = {
  cast: 16, // на сколько забрасывается, м (ищет воду ближе, если там берег)
  ring: 11, // сколько секунд звенит колокольчик — за это время надо подойти и подсечь
  reach: 2.8, // с какого расстояния можно подсечь или снять, м
  far: 45 // дальше этого колокольчик не слышно
};

/** Рогулька с удилищем и колокольчиком на кончике. tip — точка кончика (к ней крепится леска), bell — колокольчик. */
export function buildDonka() {
  const g = new THREE.Group();
  const B = new Batch();
  // рогулька: кол в землю и развилка
  B.add(G.cyl(6), '#6b4a2a', M(0, 0.3, 0, 0.035, 0.6, 0.035), { mat: 1 });
  for (const s of [-1, 1]) B.add(G.cyl(5), '#6b4a2a', M(s * 0.05, 0.66, 0, 0.022, 0.16, 0.022, 0, 0, -s * 0.5), { mat: 1 });
  g.add(B.build(BATCH_MAT, true));
  // удилище: комель упирается в землю за рогулькой, бланк лежит в развилке и смотрит на воду (−z), кончик поднят
  const rod = new THREE.Group();
  rod.position.set(0, 0.06, 0.9);
  rod.rotation.x = ROD_TILT;
  const R = new Batch();
  R.add(G.cyl(8), '#2a2f3a', M(0, 0, -0.18, 0.03, 0.36, 0.03, Math.PI / 2, 0, 0), { mat: 5 }); // рукоять
  R.add(G.cyl(6), '#1f3f8f', M(0, 0, -1.2, 0.016, 1.7, 0.016, Math.PI / 2, 0, 0), { mat: 1 }); // бланк
  R.add(G.cyl(10), '#c9a24a', M(0, -0.05, -0.32, 0.07, 0.05, 0.07, Math.PI / 2, 0, 0), { mat: 0 }); // катушка
  rod.add(R.build(BATCH_MAT, true));
  const tip = new THREE.Object3D();
  tip.position.set(0, 0, -2.06);
  rod.add(tip);
  // колокольчик на кончике: латунный, висит отвесно (наклон удилища снят)
  const bell = new THREE.Group();
  bell.position.set(0, -0.03, -2.0);
  bell.rotation.x = -ROD_TILT;
  // тем же материалом, что и всё собранное из деталей: новый шейдер посреди игры собирался бы с заминкой
  const C = new Batch();
  C.add(G.cone(12), '#d9b04a', M(0, -0.03, 0, 0.045, 0.05, 0.045), { mat: 0 });
  C.add(G.sph(6, 4), '#8a6a2a', M(0, -0.058, 0, 0.012, 0.012, 0.012), { mat: 0 }); // язычок
  bell.add(C.build(BATCH_MAT, true));
  rod.add(bell);
  g.add(rod);
  g.userData = { rod, tip, bell };
  g.traverse((o) => o.isMesh && (o.castShadow = true));
  return g;
}

export class Donka {
  /** scene, audio (Audio2), profile, kit() — набор снастей, hour() — час игры, wx() — клёв по погоде, emit(type, data). */
  constructor({ scene, audio, profile, kit, hour, wx = () => 1, emit = () => {} }) {
    Object.assign(this, { scene, audio, profile, kit, hour, wx, emit });
    this.on = false;
    this.obj = null;
    this.line = null;
    this.ringT = 0; // сколько ещё звенит (0 — тихо)
    this.dingT = 0;
  }
  /**
   * Поставить донку у ног рыбака (x, z), забросив её туда, куда он смотрит (yaw). → удалось ли (иначе подсказка).
   */
  place(x, z, yaw) {
    if (this.on) return false;
    const tk = this.profile.equip.tackle;
    if (isLure(tk)) return this.emit('toast', 'На донку нужна наживка, а не приманка: смените снасть (Q)'), false;
    if (!this.hasBait(tk)) return this.emit('toast', 'Нет наживки для донки'), false;
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    // ищем воду по взгляду: от дальнего к ближнему
    let spot = null;
    let d = DONKA.cast;
    for (; d >= 6; d -= 1) {
      spot = spotAt(x + fx * d, z + fz * d);
      if (spot) break;
    }
    if (!spot) return this.emit('toast', 'Донку ставят у воды: встаньте у края причала или у берега, лицом к воде'), false;
    this.on = true;
    this.cx = x + fx * d;
    this.cz = z + fz * d;
    this.spot = spot;
    this.tackle = tk;
    const g = (this.obj = buildDonka());
    const hx = x + fx * 0.5;
    const hz = z + fz * 0.5;
    g.position.set(hx, standY(hx, hz), hz);
    g.rotation.y = yaw;
    this.scene.add(g);
    // леска — та же, что у удочки в руках: от кончика с провисом к месту заброса
    this.line = new FishLine(this.scene, (ITEMS[this.profile.equip.line] || {}).col || '#e8f4ff');
    if (this.size) this.line.resize(this.size.w, this.size.h);
    this.audio.splash && this.audio.splash(0.35, 0.6, this.audio.at ? this.audio.at(this.cx, 0, this.cz, { roll: 0 }) : null);
    this.bait();
    this.wait();
    this.emit('donka', { on: true });
    return true;
  }
  hasBait(id) {
    return id === 'bread' || (this.profile.tackle[id] || 0) > 0;
  }
  /** Насадить наживку: одна штука из запаса (хлеб — бесплатно). → удалось ли. */
  bait() {
    const p = this.profile;
    const id = this.tackle;
    if (id === 'bread') return (this.baited = true);
    if (!((p.tackle[id] || 0) > 0)) return (this.baited = false);
    p.tackle[id] -= 1;
    if (p.tackle[id] <= 0) {
      delete p.tackle[id];
      // кончилась та же наживка, что на удочке в руках, — в руках остаётся хлеб, как при обычной ловле (spendTackle)
      if (p.equip.tackle === id) p.equip.tackle = 'bread';
    }
    this.emit('donkaBait', { id, left: p.tackle[id] || 0 });
    return (this.baited = true);
  }
  /** Удилище с донки в руках (бой) или снова на рогульке. */
  hold(on) {
    if (!this.on) return;
    this.inHand = on;
    this.obj.userData.rod.visible = !on;
    if (on) this.line.hide();
  }
  /** Снять донку. silent — без подсказки (уходим с локации). */
  pick(silent = false) {
    if (!this.on) return false;
    this.on = false;
    this.inHand = false;
    this.ringT = 0;
    this.scene.remove(this.obj);
    this.line.hide();
    this.scene.remove(this.line.line);
    this.line.line.geometry.dispose();
    this.line.mat.dispose();
    this.obj = this.line = null;
    if (!silent) this.emit('donka', { on: false });
    return true;
  }
  /** Новое ожидание: столько же, сколько у поплавка, но дольше — наживка лежит на дне. */
  wait() {
    const s = { ...this.spot, wx: this.wx() };
    this.left = biteDelay(s, this.tackle, this.hour(), this.kit(), Math.random).t * 1.5;
    this.ringT = 0;
  }
  /** Рыба съела наживку (взяли её или она ушла): насадить новую и ждать дальше. Наживки нет — донка молчит. */
  rebait() {
    if (this.bait()) this.wait();
    else {
      this.ringT = 0;
      this.left = Infinity;
      this.emit('donkaEmpty');
    }
  }
  near(x, z) {
    return this.on && Math.hypot(this.obj.position.x - x, this.obj.position.z - z) < DONKA.reach;
  }
  get ringing() {
    return this.on && this.ringT > 0;
  }
  /** Подсечь: рыба на крючке — куда заброшено и что там за место (для боя), иначе null. */
  strike() {
    if (!this.ringing) return null;
    const r = { x: this.cx, z: this.cz, spot: { ...this.spot, wx: this.wx() }, tackle: this.tackle };
    this.rebait();
    return r;
  }
  /** Каждый кадр. ear — где уши (камера). */
  update(dt, t, ear) {
    if (!this.on || this.inHand) return;
    const h = this.hour();
    const night = h < 5 || h > 21;
    const U = this.obj.userData;
    if (this.ringT > 0) {
      this.ringT -= dt;
      // кончик дёргается, колокольчик звякает
      U.rod.rotation.x = ROD_TILT + Math.sin(t * 38) * 0.03 * Math.min(1, this.ringT);
      U.bell.rotation.z = Math.sin(t * 30) * 0.5;
      this.dingT -= dt;
      if (this.dingT <= 0) {
        this.dingT = 0.42 + Math.random() * 0.35;
        this.ding(ear);
      }
      if (this.ringT <= 0) {
        // не успели: рыба объела наживку и ушла
        U.rod.rotation.x = ROD_TILT;
        this.emit('donkaGone');
        this.rebait();
      }
    } else {
      this.left -= dt * (night ? 1.6 : 1);
      if (this.left <= 0) {
        this.ringT = DONKA.ring;
        this.dingT = 0;
        const far = ear ? Math.hypot(ear.x - this.obj.position.x, ear.z - this.obj.position.z) : 0;
        this.emit('donkaBite', { far });
      }
    }
    // леска с провисом; на поклёвке натягивается
    const a = U.tip.getWorldPosition(this._a || (this._a = new THREE.Vector3()));
    const b = this._e || (this._e = new THREE.Vector3());
    b.set(this.cx, waveH(this.cx, this.cz, t) - 0.02, this.cz);
    this.line.set(a, b, this.ringT > 0 ? 0.12 : 0.6, -5);
  }
  /** Размер кадра — для толщины лески (как у лески удочки, line.js). */
  resize(w, h) {
    this.size = { w, h };
    if (this.line) this.line.resize(w, h);
  }
  /** Звон колокольчика — с того места, где донка; дальше DONKA.far не слышно. */
  ding(ear) {
    const A = this.audio;
    if (!A || !A.ctx) return;
    const p = this.obj.userData.tip.getWorldPosition(this._b || (this._b = new THREE.Vector3()));
    if (ear && Math.hypot(ear.x - p.x, ear.z - p.z) > DONKA.far) return;
    const dest = A.at ? A.at(p.x, p.y, p.z, { ref: 3, roll: 1.1 }) : null;
    A.tone(2637, 0.45, 'sine', 0.06, null, 0, dest);
    A.tone(3951, 0.3, 'sine', 0.03, null, 0.01, dest);
    A.tone(2637, 0.4, 'sine', 0.045, null, 0.13, dest);
  }
}
