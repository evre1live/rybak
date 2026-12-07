// Встречи на воде (этап 63).
//
// Бутылка с картой: в иные сутки (shared/events.js: bottleOf) к домашнему причалу прибивает бутылку — она плывёт из
// открытой воды и полдня качается у края мостков. Достать её можно рукой с мостков, из лодки или зацепить поплавком.
// В бутылке — карта с крестом: точка на воде (treasureOf), где на дне лежит сундучок. Забросить туда — и он клюнет.
// У всех в комнате бутылка одна: кто достал первым, у того и карта (у остальных она пропадает — событие meet).
//
// Пеликан (в бухте и на островках) или чайка (в Синем просторе и в марине) иногда нацеливается на только что
// пойманную мелкую рыбу: пока он летит — успеть убрать её в садок. Не успели — уносит (опыт за рыбу остаётся).
//
// Буксир: рыбак-житель со сломанным веслом (client/locals.js: Fisher.tow) — здесь только трос между лодками.
import * as THREE from 'three';
import { bottleOf, treasureOf } from '../shared/events.js';
import { dayIndex, clockHours } from '../shared/data.js';
import { MOORINGS, canSailBase, groundH, deckAt, canStand, MAP_VIEW } from './terrain.js';
import { LOC_ID, LOC } from './loc/id.js';
import { waveH } from './water.js';
import { loadModel, modelInfo, modelGeometry, spawn } from './models.js';
import { loadManifest } from './hero.js';
import { buildFish } from './fish3d.js';
import { sstep } from './util.js';

const sm = (k) => k * k * (3 - 2 * k);
const START = () => LOC.start ?? 8;

// ───── бутылка ─────
/** Где бутылка встаёт у причала: вода (глубже 0,8 м) в полутора-двух метрах от края мостков, не у самой лодки. */
function bottleSpots() {
  const m = MOORINGS[0];
  const out = [];
  for (let dx = -28; dx <= 28; dx += 0.5)
    for (let dz = -28; dz <= 28; dz += 0.5) {
      const x = m.x + dx;
      const z = m.z + dz;
      if (Math.hypot(dx, dz) < 6 || MOORINGS.some((q) => Math.hypot(q.x - x, q.z - z) < 5)) continue;
      if (!canSailBase(x, z) || groundH(x, z) > -0.8) continue;
      // с мостков рукой: край настила дальше 1,2 м (не под самыми досками), но ближе 1,9 м
      let close = false;
      let near = false;
      for (let a = 0; a < 16; a++) {
        const c = Math.cos((a / 16) * Math.PI * 2);
        const s = Math.sin((a / 16) * Math.PI * 2);
        if (deckAt(x + c * 1.25, z + s * 1.25, 0.15)) close = true;
        // на краю настила можно встать (будка проката, бочки, ящики — нет); край — с запасом 10 см, а не 15: у самой
        // кромки, на полоске в несколько сантиметров, встать удавалось не всегда (этап 64)
        for (const r of [1.6, 1.85]) if (deckAt(x + c * r, z + s * r, 0.1) && canStand(x + c * r, z + s * r)) near = true;
      }
      if (near && !close) out.push({ x, z });
    }
  return out;
}
let SPOTS = null;
/** Куда бутылку прибьёт в эти сутки (side — с какой стороны от лодки) и откуда она плывёт. */
function bottlePath(b) {
  SPOTS ||= bottleSpots();
  if (!SPOTS.length) return null;
  const m = MOORINGS[0];
  const ox = -Math.sin(m.yaw);
  const oz = -Math.cos(m.yaw);
  // ближайшее к точке в восьми метрах сбоку от лодки, к которому из открытой воды можно приплыть по прямой
  const tx = m.x - oz * b.side * 8;
  const tz = m.z + ox * b.side * 8;
  const list = SPOTS.slice().sort((p, q) => Math.hypot(p.x - tx, p.z - tz) - Math.hypot(q.x - tx, q.z - tz));
  for (const n of list.slice(0, 60))
    for (const far of [60, 45, 30])
      for (const ang of [0, 0.35, -0.35, 0.7, -0.7]) {
        const dx = ox * Math.cos(ang) - oz * Math.sin(ang);
        const dz = ox * Math.sin(ang) + oz * Math.cos(ang);
        const fx = n.x + dx * far;
        const fz = n.z + dz * far;
        let ok = true;
        for (let k = 2; k <= 40 && ok; k++) ok = canSailBase(n.x + ((fx - n.x) * k) / 40, n.z + ((fz - n.z) * k) / 40);
        if (ok) return { n, f: { x: fx, z: fz } };
      }
  return null;
}
/** Клад по карте: вода в 2–10 м глубиной, в пределах карты, в 60–240 м от причала, где можно ловить. */
export function treasurePick(spotAt) {
  const m = MOORINGS[0];
  const V = MAP_VIEW;
  return (r) => {
    const x = V.x0 + 12 + r() * (V.x1 - V.x0 - 24);
    const z = V.z0 + 12 + r() * (V.z1 - V.z0 - 24);
    const d = Math.hypot(x - m.x, z - m.z);
    if (d < 60 || d > 240) return null;
    const h = -groundH(x, z);
    if (h < 2 || h > 10 || !canSailBase(x, z) || !spotAt(x, z)) return null;
    // вокруг тоже вода: лодке есть где встать
    for (let a = 0; a < 8; a++) if (!canSailBase(x + Math.cos(a * 0.785) * 7, z + Math.sin(a * 0.785) * 7)) return null;
    return { x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10 };
  };
}

// ───── птица-воришка ─────
/** Сетка птицы в полёте с крыльями для взмаха (как у чаек в scenery.js): размах — вдоль X, голова — к −Z. */
function birdGeometry(tpl, span) {
  const m = modelGeometry(tpl);
  if (!m) return null;
  const g = m.g;
  const P = g.attributes.position;
  let sx = 0, sz = 0, sxx = 0, szz = 0, sxz = 0;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), z = P.getZ(i);
    sx += x; sz += z; sxx += x * x; szz += z * z; sxz += x * z;
  }
  const n = P.count;
  const cxx = sxx / n - (sx / n) ** 2, czz = szz / n - (sz / n) ** 2, cxz = sxz / n - (sx / n) * (sz / n);
  g.rotateY(0.5 * Math.atan2(2 * cxz, cxx - czz));
  g.computeBoundingBox();
  const b = g.boundingBox;
  const w = b.max.x - b.min.x;
  const mx = (b.max.x + b.min.x) / 2;
  let zmin = 0, zmax = 0, ys = 0, zs = 0, cn = 0;
  for (let i = 0; i < n; i++) {
    if (Math.abs(P.getX(i) - mx) > w * 0.12) continue;
    zmin = Math.min(zmin, P.getZ(i));
    zmax = Math.max(zmax, P.getZ(i));
    ys += P.getY(i);
    zs += P.getZ(i);
    cn++;
  }
  const zc = cn ? zs / cn : 0;
  g.translate(-mx, -(cn ? ys / cn : 0), -zc);
  if (zmax - zc > zc - zmin) g.rotateY(Math.PI); // голова (клюв длиннее хвоста) — к −Z
  const k = span / w;
  g.scale(k, k, k);
  const wing = new Float32Array(n);
  for (let i = 0; i < n; i++) wing[i] = Math.sign(P.getX(i)) * sstep(0.08, 0.55, Math.abs(P.getX(i)) / (span / 2));
  g.setAttribute('aWing', new THREE.BufferAttribute(wing, 1));
  const mat = m.material.clone();
  mat.side = THREE.DoubleSide;
  mat.metalness = 0;
  mat.roughness = 0.85;
  const U = { uFlap: { value: 0 } };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uFlap = U.uFlap;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aWing;\nuniform float uFlap;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n{ float a = uFlap * aWing; float c = cos(a), s = sin(a); transformed.xy = vec2(transformed.x * c - transformed.y * s, transformed.x * s + transformed.y * c); }');
  };
  mat.customProgramCacheKey = () => 'thief-bird';
  return { g, mat, U };
}
/** Кто ворует улов: в бухте и на островках — пеликан, в Синем просторе и в марине — чайка. */
export const THIEF = { bay: 'pelican', keys: 'pelican', blue: 'gull', marina: 'gull' }[LOC_ID] || null;

export class Meets {
  /** g — игра (main.js): мир, камера, профиль, интерфейс. */
  constructor(g) {
    this.g = g;
    this.scene = g.scene;
    this.bottle = null; // меш бутылки
    this.bottleDay = -1;
    this.bottleTaken = new Set(); // сутки, в которые бутылку уже достали (мы или друг)
    this.bP = null; // где она сейчас: { x, z, phase }
    this.hooked = false; // зацепили поплавком — тянется на леске
    this.bird = null; // { mesh, U, fish }
    this.birdDone = !THIEF; // этап 64: модель птицы пришла (или её нет) — заставка ждёт её, чтобы шейдер собрался за ней
    this.thief = null; // налёт: { t, from, to, phase, sp }
    this.rope = null;
    this.saidBottle = -1;
    if (!window.RYBAK_OFFLINE)
      loadManifest()
        .then(() => (modelInfo('junk-bottle') ? loadModel('junk-bottle') : null))
        .then((tpl) => (this.bottleTpl = tpl), () => {});
  }
  // ── бутылка ──
  /** Где бутылка в момент T: { x, z, day, at — уже у причала, ...} или null (сегодня нет, уплыла или её достали). */
  bottleAt(T) {
    const share = LOC.dayShare;
    const dk = dayIndex(T, START(), share);
    const h = clockHours(T, START(), share);
    const b = bottleOf(this.g.seed, LOC_ID, dk);
    if (!b || this.bottleTaken.has(dk) || h < b.h0 || h >= b.h2) return null;
    if (this.bPathDay !== dk) {
      this.bPath = bottlePath(b);
      this.bPathDay = dk;
    }
    const P = this.bPath;
    if (!P) return null;
    const p = this.g.profile;
    if (p.meets && p.meets.bottle === `${LOC_ID}:${dk}:${this.g.seed}`) return null; // эту мы уже достали (до перезагрузки)
    const k = sm(Math.min(1, (h - b.h0) / (b.h1 - b.h0)));
    // у причала её чуть водит волной по кругу в полметра
    const w = (h - b.h0) * 9;
    const x = P.f.x + (P.n.x - P.f.x) * k + Math.sin(w) * 0.35 * k;
    const z = P.f.z + (P.n.z - P.f.z) * k + Math.cos(w * 0.8) * 0.35 * k;
    return { x, z, day: dk, at: k > 0.98, h, b };
  }
  /** Бутылку достали (мы или друг): у всех пропадает. */
  takeBottle(day) {
    this.bottleTaken.add(day);
    if (this.bottle) this.bottle.visible = false;
  }
  ensureBottle() {
    if (this.bottle) return this.bottle;
    // модель лежит вдоль X (длина 1, поперечник 0,34) и стоит на y = 0: середина — на высоте радиуса
    let o;
    const hold = new THREE.Group();
    if (this.bottleTpl) {
      o = spawn(this.bottleTpl);
      o.scale.setScalar(0.46);
      o.position.set(0, -0.078, 0); // середина модели по X и Z — в нуле
    } else {
      // нет модели — бутылка из кода: зелёное стекло, пробка, свёрнутая бумажка внутри
      o = new THREE.Group();
      const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.26, 12), new THREE.MeshStandardMaterial({ color: '#2f6b45', roughness: 0.15, metalness: 0, transparent: true, opacity: 0.7 }));
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.05, 0.1, 10), glass.material);
      neck.position.y = 0.18;
      const cork = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.04, 8), new THREE.MeshStandardMaterial({ color: '#9b7347', roughness: 0.9 }));
      cork.position.y = 0.24;
      const paper = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.18, 8), new THREE.MeshStandardMaterial({ color: '#efe2c0', roughness: 0.9 }));
      o.add(glass, neck, cork, paper);
      o.rotation.z = -Math.PI / 2; // своя бутылка из кода стоит — кладём на бок горлышком к +X
    }
    hold.add(o);
    hold.name = 'meet-bottle';
    hold.rotation.order = 'YXZ';
    this.scene.add(hold);
    this.bottle = hold;
    return hold;
  }
  // ── птица ──
  ensureBird() {
    if (this.bird !== null || !THIEF) return this.bird;
    this.bird = false;
    const id = THIEF === 'pelican' ? 'env-pelicanfly' : 'env-gullfly';
    loadManifest()
      .then(() => (modelInfo(id) ? loadModel(id) : Promise.reject(new Error('нет модели'))))
      .then((tpl) => {
        const w = birdGeometry(tpl, THIEF === 'pelican' ? 2.1 : 1.35);
        this.birdDone = true;
        if (!w) return;
        const mesh = new THREE.Mesh(w.g, w.mat);
        mesh.name = 'meet-thief';
        mesh.rotation.order = 'YXZ';
        mesh.visible = false;
        mesh.castShadow = true;
        this.scene.add(mesh);
        this.bird = { mesh, U: w.U, fish: null };
        // шейдер — сразу (за заставкой, если модель пришла до неё; иначе в фоне), а не в миг первого налёта (рывок; этап 64)
        if (this.g.gfx && this.g.camera) this.g.gfx.precompile(mesh, this.g.camera, this.scene);
      }, () => (this.birdDone = true));
    return null;
  }
  /**
   * Налёт на улов: рыба в руках (sp), камера cam. Птица появляется впереди-сбоку и летит к рукам — 2,6 с.
   * → начался ли налёт.
   */
  startThief(sp, cam) {
    if (!this.bird || this.thief) return false;
    const fx = -Math.sin(this.g.player.yaw);
    const fz = -Math.cos(this.g.player.yaw);
    const side = Math.random() < 0.5 ? -1 : 1;
    // заходит спереди-сбоку и чуть сверху — так, чтобы его было видно на подлёте
    const a = side * (0.32 + Math.random() * 0.2);
    const dx = fx * Math.cos(a) - fz * Math.sin(a);
    const dz = fx * Math.sin(a) + fz * Math.cos(a);
    const from = new THREE.Vector3(cam.position.x + dx * 30, cam.position.y + 6.5, cam.position.z + dz * 30);
    this.thief = { t: 0, phase: 'come', sp, from, side, dur: 2.7, got: false };
    this.bird.mesh.visible = true;
    this.bird.mesh.position.copy(from);
    if (THIEF === 'gull' && this.g.audio.gullAt) this.g.audio.gullAt(0.5, side * 0.5);
    return true;
  }
  /** Налёт сорвался: рыбу убрали в садок (или отпустили) — птица отворачивает. */
  thiefMiss() {
    const T = this.thief;
    if (!T || T.phase !== 'come') return;
    T.phase = 'away';
    T.t = 0;
    T.away0 = this.bird.mesh.position.clone();
    T.awayV = new THREE.Vector3(T.side * 9, 7, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.g.player.yaw);
  }
  /** Где руки с уловом: чуть ниже и впереди камеры. */
  hands(cam, out) {
    const fx = -Math.sin(this.g.player.yaw);
    const fz = -Math.cos(this.g.player.yaw);
    return out.set(cam.position.x + fx * 0.75, cam.position.y - 0.35, cam.position.z + fz * 0.75);
  }
  /** Кадр налёта. → 'grab' — птица схватила рыбу (игра забирает её из рук), иначе null. */
  thiefStep(dt, cam) {
    const T = this.thief;
    const B = this.bird;
    if (!T || !B) return null;
    T.t += dt;
    const m = B.mesh;
    const prev = m.position.clone();
    let out = null;
    if (T.phase === 'come') {
      const to = this.hands(cam, new THREE.Vector3());
      const k = Math.min(1, T.t / T.dur);
      // дуга: сперва планирует, в конце — пике к рукам; середина пути выше прямой
      const e = k * k * (3 - 2 * k) * 0.35 + k * 0.65;
      const mid = new THREE.Vector3().lerpVectors(T.from, to, 0.5);
      mid.y += 1.2;
      const a = new THREE.Vector3().lerpVectors(T.from, mid, e);
      const b = new THREE.Vector3().lerpVectors(mid, to, e);
      m.position.lerpVectors(a, b, e);
      B.U.uFlap.value = k < 0.55 ? Math.sin(T.t * 11) * 0.55 : 0.2 + Math.sin(T.t * 20) * 0.25 * (k > 0.85 ? 1 : 0);
      if (k >= 1) {
        T.phase = 'away';
        T.t = 0;
        T.got = true;
        T.away0 = m.position.clone();
        T.awayV = new THREE.Vector3(T.side * 6, 9, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.g.player.yaw + Math.PI);
        out = 'grab';
        // рыба — в клюве
        const f = buildFish(T.sp);
        f.scale.setScalar(0.32);
        f.rotation.set(0, Math.PI / 2, Math.PI / 2);
        f.position.set(0, -0.12, -0.55 * (THIEF === 'pelican' ? 1 : 0.7));
        m.add(f);
        B.fish = f;
        this.g.audio.burst(0.35, 'bandpass', 500, 1400, 0.22, 1.2);
      }
    } else {
      // улетает: вверх и прочь, машет часто; через пять секунд пропадает
      const u = T.t;
      m.position.set(T.away0.x + T.awayV.x * u, T.away0.y + T.awayV.y * u * (1 - Math.min(0.5, u * 0.08)), T.away0.z + T.awayV.z * u);
      B.U.uFlap.value = Math.sin(u * 13) * 0.7;
      if (u > 5.5) {
        m.visible = false;
        if (B.fish) {
          m.remove(B.fish);
          B.fish = null;
        }
        this.thief = null;
      }
    }
    // нос — по ходу, тангаж — по наклону пути
    const v = m.position.clone().sub(prev);
    if (v.lengthSq() > 1e-8) {
      m.rotation.y = Math.atan2(-v.x, -v.z);
      m.rotation.x = Math.atan2(v.y, Math.hypot(v.x, v.z)) * 0.8;
      m.rotation.z = T.side * 0.25 * (T.phase === 'come' ? 1 : -1);
    }
    return out;
  }
  // ── трос буксира ──
  /** Трос от кормы a к носу b (провисает), или скрыть (a = null). */
  ropeAt(a, b) {
    if (!a) {
      if (this.rope) this.rope.visible = false;
      return;
    }
    const N = 14;
    if (!this.rope) {
      const g = new THREE.CylinderGeometry(0.022, 0.022, 1, 5, 1);
      g.translate(0, 0.5, 0);
      this.rope = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: '#d9c38e', roughness: 0.9 }), N);
      this.rope.name = 'tow-rope';
      this.rope.frustumCulled = false;
      this.scene.add(this.rope);
      this._o = new THREE.Object3D();
    }
    this.rope.visible = true;
    const L = a.distanceTo(b);
    const sag = Math.max(0.05, 7.6 - L) * 0.25 + 0.1; // натянут — почти прямой
    const pts = [];
    for (let i = 0; i <= N; i++) {
      const k = i / N;
      const p = new THREE.Vector3().lerpVectors(a, b, k);
      p.y -= sag * 4 * k * (1 - k);
      pts.push(p);
    }
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < N; i++) {
      const o = this._o;
      const d = new THREE.Vector3().subVectors(pts[i + 1], pts[i]);
      o.position.copy(pts[i]);
      o.quaternion.setFromUnitVectors(up, d.clone().normalize());
      o.scale.set(1, d.length(), 1);
      o.updateMatrix();
      this.rope.setMatrixAt(i, o.matrix);
    }
    this.rope.instanceMatrix.needsUpdate = true;
  }
  /** Кадр: бутылка качается на воде (или пропала). t — время воды. */
  update(dt, T, t, cam) {
    const b = T > 0 ? this.bottleAt(T) : null;
    this.bP = b;
    if (b && !this.hooked) {
      const o = this.ensureBottle();
      o.visible = !!cam && Math.hypot(b.x - cam.position.x, b.z - cam.position.z) < 160;
      const h = waveH(b.x, b.z, t);
      o.position.set(b.x, h + 0.01, b.z);
      // лежит на боку наполовину в воде, горлышко чуть вверх; на волне покачивается
      o.rotation.set(Math.sin(t * 1.7) * 0.12, b.b.k * 6.28 + Math.sin(t * 0.3) * 0.3, 0.16 + Math.sin(t * 1.3 + 1) * 0.08);
    } else if (this.bottle) this.bottle.visible = false;
    if (THIEF && this.bird === null) this.ensureBird();
  }
}
