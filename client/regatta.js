// Регата (этап 63): раз в игровые сутки на открытой воде — гонка швертботов жителей вокруг буйков (shared/events.js:
// regattaPlan, regattaBoat). Где какая яхта — считается из часов комнаты, у всех игроков одинаково; здесь — картинка:
// корпус с полосой цвета паруса, мачта, гик с гротом (номер на парусе), стаксель, двое в спасжилетах на наветренном
// борту. Парус стоит по ветру (флаги, client/flags.js: wind), лодку кренит под ветер, экипаж откренивает; на галсе гик
// перелетает на другой борт, экипаж перебирается следом. За кормой — пенный след (wakes.js), как у лодок игроков.
import * as THREE from 'three';
import { regattaPlan, regattaBoat, regattaAt, REGATTA_BOATS } from '../shared/events.js';
import { raceCourse, raceStart } from '../shared/evening.js';
import { MOORINGS, BUOYS, canSailBase } from './terrain.js';
import { LOC_ID, LOC } from './loc/id.js';
import { waveH } from './water.js';
import { wind } from './flags.js';
import { VMAX } from './boat.js';
import { canvasTex } from './util.js';

const LEN = 4.7; // длина корпуса, м (как у «470»)
const HALF = LEN / 2;
const MAST_Z = -HALF + 0.3 * LEN; // мачта — на трети длины от носа
const sstep = (a, b, x) => {
  const k = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
/** Обводы: u — от носа (0) к корме (1): полуширина, высота борта (седловатость) и киль. */
function lines(u) {
  const w = u < 0.58 ? 0.84 * Math.pow(Math.sin((u / 0.58) * Math.PI * 0.5), 0.62) : 0.84 - 0.2 * Math.pow((u - 0.58) / 0.42, 1.5);
  const ys = 0.36 + 0.16 * (1 - u) * (1 - u);
  const yk = -0.2 + 0.34 * Math.pow(Math.max(0, 0.24 - u) / 0.24, 1.6);
  return { w, ys, yk };
}
/** Вершины с цветом в общий список. */
function push(P, C, x, y, z, c) {
  P.push(x, y, z);
  C.push(c.r, c.g, c.b);
  return P.length / 3 - 1;
}
/** Корпус с палубой и кокпитом, мачта — одна сетка с цветом вершин. stripe — полоса по борту. */
function hullGeometry(stripe) {
  const P = [];
  const C = [];
  const I = [];
  const white = new THREE.Color('#f3f1ea');
  const bottom = new THREE.Color('#25303d');
  const st = new THREE.Color(stripe);
  const deckC = new THREE.Color('#dedad0');
  const pit = new THREE.Color('#9da3a8');
  const NZ = 22;
  const NS = 9;
  // борт: от борта по левому борту к килю и обратно к борту по правому — 2·NS+1 точек на шпангоут
  const ring = [];
  for (let i = 0; i <= NZ; i++) {
    const u = i / NZ;
    const z = -HALF + u * LEN;
    const { w, ys, yk } = lines(u);
    const row = [];
    for (let s = -NS; s <= NS; s++) {
      const th = (Math.abs(s) / NS) * Math.PI * 0.5;
      const x = Math.sign(-s) * w * Math.pow(Math.cos(th), 2 / 3) * (s === 0 ? 0 : 1);
      const y = ys - (ys - yk) * Math.pow(Math.sin(th), 2 / 3);
      const c = y > ys - 0.11 ? st : y < 0.03 ? bottom : white;
      row.push(push(P, C, x, y, z, c));
    }
    ring.push(row);
  }
  for (let i = 0; i < NZ; i++)
    for (let k = 0; k < 2 * NS; k++) {
      const a = ring[i][k];
      const b = ring[i][k + 1];
      const c = ring[i + 1][k];
      const d = ring[i + 1][k + 1];
      I.push(a, c, b, b, c, d);
    }
  // транец: веер от середины
  {
    const { ys, yk } = lines(1);
    const m = push(P, C, 0, (ys + yk) / 2, HALF, white);
    const r = ring[NZ];
    for (let k = 0; k < 2 * NS; k++) I.push(m, r[k + 1], r[k]);
  }
  // палуба: три точки на шпангоут — борт, середина, борт; в кокпите середина утоплена (открытый «колодец»)
  const deck = [];
  for (let i = 0; i <= NZ; i++) {
    const u = i / NZ;
    const z = -HALF + u * LEN;
    const { w, ys } = lines(u);
    const ck = sstep(0.3, 0.4, u) * (1 - sstep(0.86, 0.95, u)); // где кокпит
    const l = push(P, C, w, ys + 0.004, z, deckC);
    const m = push(P, C, 0, ys + 0.035 - 0.27 * ck, z, ck > 0.5 ? pit : deckC);
    const r = push(P, C, -w, ys + 0.004, z, deckC);
    deck.push([l, m, r]);
  }
  for (let i = 0; i < NZ; i++) {
    const [a0, b0, c0] = deck[i];
    const [a1, b1, c1] = deck[i + 1];
    I.push(a0, b0, a1, b0, b1, a1, b0, c0, b1, c0, c1, b1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setIndex(I);
  g.computeVertexNormals();
  // мачта и шверт (под водой он не виден — только мачта) с растяжками-«вантами» не делаем: на воде их не видно
  const mast = new THREE.CylinderGeometry(0.028, 0.045, 6.4, 8, 1);
  mast.translate(0, lines(0.3).ys + 3.2, MAST_Z);
  const mc = new Float32Array(mast.attributes.position.count * 3);
  const al = new THREE.Color('#c9ccd0');
  for (let i = 0; i < mc.length; i += 3) mc.set([al.r, al.g, al.b], i);
  mast.setAttribute('color', new THREE.BufferAttribute(mc, 3));
  return merge([g, mast]);
}
/** Склеить сетки с цветом вершин (у всех — position, normal, color; индексы — есть или нет). */
function merge(list) {
  const geos = list.map((g) => (g.index ? g.toNonIndexed() : g));
  for (const g of geos) if (!g.attributes.normal) g.computeVertexNormals();
  let n = 0;
  for (const g of geos) n += g.attributes.position.count;
  const P = new Float32Array(n * 3);
  const N = new Float32Array(n * 3);
  const C = new Float32Array(n * 3);
  let o = 0;
  for (const g of geos) {
    P.set(g.attributes.position.array, o * 3);
    N.set(g.attributes.normal.array, o * 3);
    C.set(g.attributes.color.array, o * 3);
    o += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(P, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  out.setAttribute('color', new THREE.BufferAttribute(C, 3));
  return out;
}
/** Цилиндр (или капсула) с цветом между точками a и b. */
function limb(a, b, r, color, capsule = true) {
  const d = new THREE.Vector3().subVectors(b, a);
  const L = d.length();
  const g = capsule ? new THREE.CapsuleGeometry(r, Math.max(0.01, L), 4, 8) : new THREE.CylinderGeometry(r, r, L, 8);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  const c = new THREE.Color(color);
  const col = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < col.length; i += 3) col.set([c.r, c.g, c.b], i);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
function ball(p, r, color, sy = 1) {
  const g = new THREE.SphereGeometry(r, 12, 9);
  g.scale(1, sy, 1);
  g.translate(p.x, p.y, p.z);
  const c = new THREE.Color(color);
  const col = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < col.length; i += 3) col.set([c.r, c.g, c.b], i);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);
/**
 * Яхтсмен, сидящий на борту лицом внутрь лодки: начало — где он сидит, +X — за борт. Ноги — к середине лодки (под
 * откренивающие ремни), верх — отдельной сеткой: он откидывается за борт (поворот вокруг оси лодки). Лица нет — на
 * воде видна спина и шлем-кепка.
 */
function sailor(vest, cap, skin = '#c99673') {
  const legs = merge([limb(V(0, 0.02, -0.12), V(-0.62, -0.06, -0.12), 0.075, '#1e2a3a'), limb(V(0, 0.02, 0.12), V(-0.62, -0.06, 0.12), 0.075, '#1e2a3a'), ball(V(-0.66, -0.08, -0.12), 0.07, '#e8e6e0', 0.7), ball(V(-0.66, -0.08, 0.12), 0.07, '#e8e6e0', 0.7)]);
  const top = merge([
    limb(V(0, 0.08, 0), V(0, 0.52, 0), 0.165, vest),
    ball(V(0, 0.8, 0), 0.105, skin),
    ball(V(0.0, 0.86, 0), 0.112, cap, 0.62),
    limb(V(-0.02, 0.86, 0), V(-0.15, 0.84, 0), 0.03, cap, false), // козырёк — к середине лодки
    limb(V(0, 0.6, -0.17), V(-0.34, 0.36, -0.22), 0.05, '#1e2a3a'),
    limb(V(0, 0.6, 0.17), V(-0.36, 0.4, 0.2), 0.05, '#1e2a3a'),
    ball(V(-0.37, 0.35, -0.23), 0.045, skin),
    ball(V(-0.39, 0.39, 0.21), 0.045, skin)
  ]);
  return { legs, top };
}
/** Парус: цветное полотнище со швами, номер в белом круге — на холсте (u — вдоль гика, v — вверх по мачте). */
function sailTexture(color, num) {
  return canvasTex(256, 512, (g, w, h) => {
    g.fillStyle = color;
    g.fillRect(0, 0, w, h);
    // полотнища: чуть разные по тону, швы — тонкие светлые линии поперёк
    for (let i = 0; i < 9; i++) {
      g.fillStyle = `rgba(255,255,255,${i % 2 ? 0.05 : 0})`;
      g.fillRect(0, (i * h) / 9, w, h / 9);
      g.fillStyle = 'rgba(255,255,255,.28)';
      g.fillRect(0, (i * h) / 9, w, 2);
    }
    // латы
    g.fillStyle = 'rgba(0,0,0,.12)';
    for (const y of [0.3, 0.5, 0.68, 0.82]) g.fillRect(w * 0.55 * (1 - y) + 10, h * (1 - y), w * 0.4 * (1 - y), 5);
    // номер
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(w * 0.3, h * 0.42, 44, 0, 7);
    g.fill();
    g.fillStyle = color;
    g.font = 'bold 52px Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(String(num), w * 0.3, h * 0.42 + 2);
    // шкаторина у мачты темнее (ликтрос)
    g.fillStyle = 'rgba(0,0,0,.25)';
    g.fillRect(0, 0, 4, h);
  });
}
/**
 * Треугольный парус сеткой: luff — передняя шкаторина (вдоль своей оси Y, от 0 до hy), chord(f) — длина полотнища на
 * высоте f (доля), вдоль +Z. Пузо — к +X: на треть хорды, тем глубже, чем ниже.
 */
function sailGeometry(hy, chord, depth) {
  const NU = 8;
  const NV = 12;
  const P = [];
  const UV = [];
  const I = [];
  for (let j = 0; j <= NV; j++) {
    const f = j / NV;
    const c = chord(f);
    for (let i = 0; i <= NU; i++) {
      const q = i / NU;
      // профиль: самое глубокое место ближе к мачте
      const prof = Math.sin(Math.PI * Math.pow(q, 0.75));
      P.push(prof * c * depth * (1 - 0.45 * f), f * hy, q * c);
      UV.push(q * (c / chord(0)), f);
    }
  }
  for (let j = 0; j < NV; j++)
    for (let i = 0; i < NU; i++) {
      const a = j * (NU + 1) + i;
      const b = a + 1;
      const c = a + NU + 1;
      const d = c + 1;
      I.push(a, b, c, b, d, c);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
}

/** Одна яхта: группа на воде, внутри — корпус, гик с гротом, стаксель, двое экипажа. */
class Dinghy {
  constructor(def) {
    this.def = def;
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.05, side: THREE.DoubleSide, transparent: true, depthWrite: true });
    const sailMat = new THREE.MeshStandardMaterial({ map: sailTexture(def.sail, def.num), roughness: 0.82, metalness: 0, side: THREE.DoubleSide, transparent: true, depthWrite: true });
    const jibMat = new THREE.MeshStandardMaterial({ color: '#f4f1e8', roughness: 0.85, side: THREE.DoubleSide, transparent: true, depthWrite: true });
    this.mats = [mat, sailMat, jibMat];
    const g = (this.group = new THREE.Group());
    g.name = `regatta-${def.id}`;
    g.rotation.order = 'YXZ';
    const hull = new THREE.Mesh(hullGeometry(def.sail), mat);
    hull.castShadow = true;
    g.add(hull);
    // гик с гротом: поворачиваются вокруг мачты
    const ys = lines(0.3).ys;
    const boom = (this.boom = new THREE.Group());
    boom.position.set(0, ys + 0.72, MAST_Z);
    const spar = limb(V(0, 0, 0), V(0, 0, 2.55), 0.032, '#c9ccd0', false);
    boom.add(new THREE.Mesh(spar, mat));
    const main = (this.main = new THREE.Mesh(
      sailGeometry(5.35, (f) => 2.55 * Math.pow(1 - f, 0.92) + 0.18 * Math.sin(Math.PI * f) * (1 - f), 0.13),
      sailMat
    ));
    main.position.y = 0.05;
    main.castShadow = true;
    boom.add(main);
    g.add(boom);
    // стаксель: передняя шкаторина — по штагу от носа к мачте, поворачивается вокруг штага
    const tack = V(0, lines(0.03).ys + 0.06, -HALF + 0.16);
    const head = V(0, ys + 4.55, MAST_Z - 0.03);
    const stay = new THREE.Vector3().subVectors(head, tack);
    const sl = stay.length();
    const jg = (this.jibFrame = new THREE.Group());
    jg.position.copy(tack);
    jg.quaternion.setFromUnitVectors(V(0, 1, 0), stay.clone().normalize());
    const pivot = (this.jib = new THREE.Group());
    jg.add(pivot);
    // шкотовый угол: на высоте палубы, чуть за мачтой — в своей системе штага
    const clew = V(0, ys + 0.3, MAST_Z + 0.75).sub(tack).applyQuaternion(jg.quaternion.clone().invert());
    const jibGeo = sailGeometry(sl, (f) => Math.max(0, 1 - f) * Math.hypot(clew.z, 0) * 1.0, 0.1);
    // нижняя шкаторина идёт не перпендикулярно штагу, а к шкотовому углу: сдвигаем низ сетки по высоте
    const jp = jibGeo.attributes.position;
    for (let i = 0; i < jp.count; i++) {
      const y = jp.getY(i);
      const z = jp.getZ(i);
      const q = clew.z > 1e-3 ? z / clew.z : 0;
      jp.setY(i, y + q * clew.y * (1 - y / sl));
    }
    jibGeo.computeVertexNormals();
    const jib = new THREE.Mesh(jibGeo, jibMat);
    jib.castShadow = true;
    pivot.add(jib);
    g.add(jg);
    // экипаж: рулевой на корме, матрос ближе к мачте; сидят на наветренном борту
    this.crew = [];
    const vest = ['#ff7a1a', '#ffd21a'];
    for (const [k, z] of [
      [0, 1.15],
      [1, 0.15]
    ]) {
      const s = sailor(vest[k], k ? def.sail : '#ffffff');
      const o = new THREE.Group();
      o.position.set(0, lines((z + HALF) / LEN).ys + 0.04, z);
      o.add(new THREE.Mesh(s.legs, mat));
      const top = new THREE.Group();
      top.add(new THREE.Mesh(s.top, mat));
      o.add(top);
      o.userData = { z, top };
      g.add(o);
      this.crew.push(o);
    }
    g.visible = false;
    this.side = 1; // гик — на правом (+X) борту
    this.boomA = 0.3;
    this.heel = 0;
    this.crewX = -1; // экипаж — на левом
    this.fadeK = -1;
    this.hx = 0;
    this.hz = -1;
    this.wake = {}; // ключ следа в wakes.js
  }
  setFade(k) {
    if (Math.abs(k - this.fadeK) < 0.004) return;
    this.fadeK = k;
    for (const m of this.mats) m.opacity = k;
  }
  /** Поставить яхту: p — из regattaBoat, t — время, dt — шаг кадра. */
  place(p, t, dt) {
    const g = this.group;
    // курс: нос смотрит туда же, куда идёт, — без рывков (не быстрее 1,4 рад/с)
    const want = Math.atan2(-p.hx, -p.hz);
    if (!g.visible) this.yaw = want;
    let d = want - this.yaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    this.yaw += Math.sign(d) * Math.min(Math.abs(d), dt * 1.4);
    const yaw = this.yaw;
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    // ветер: куда дует (флаги) и откуда; угол к ветру — 0 носом на ветер, π — ветер в корму
    const wx = Math.cos(wind.dir);
    const wz = -Math.sin(wind.dir);
    const alpha = Math.acos(Math.max(-1, Math.min(1, -(fx * wx + fz * wz))));
    // гик — под ветер: на ту сторону, куда дует (правая — +X в системе лодки)
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);
    const leeward = rx * wx + rz * wz;
    if (Math.abs(leeward) > 0.08 || alpha > 0.5) this.side = leeward >= 0 ? 1 : -1;
    // угол гика: бейдевинд — почти по оси, галфвинд — сорок градусов, фордевинд — почти поперёк
    const want0 = Math.max(0.07, Math.min(1.35, 0.08 + (alpha - 0.75) * 0.62));
    const inIrons = alpha < 0.62; // на галсе нос проходит линию ветра: парус полощет
    const flap = inIrons ? Math.sin(t * 9 + this.def.num) * 0.12 : 0;
    const target = this.side * (inIrons ? 0.05 : want0) + flap;
    this.boomA += (target - this.boomA) * Math.min(1, dt * (inIrons ? 2.2 : 3.2));
    this.boom.rotation.y = this.boomA;
    this.main.scale.x = this.boomA >= 0 ? 1 : -1; // пузо паруса — под ветер
    this.jib.rotation.y = this.boomA * 0.55;
    this.jib.scale.x = this.boomA >= 0 ? 1 : -1;
    // крен: под ветер, сильнее на острых курсах и в свежий ветер; на ходу против волны — меньше
    const k = wind.k;
    const heel = (0.07 + 0.2 * k) * sstep(0.55, 1.0, alpha) * (1 - 0.65 * sstep(2.1, 2.9, alpha)) * Math.min(1, p.v / 3);
    this.heel += (heel * this.side - this.heel) * Math.min(1, dt * 1.6);
    // экипаж — на наветренном борту, откренивает тем сильнее, чем больше крен
    const cx = -this.side;
    this.crewX += (cx - this.crewX) * Math.min(1, dt * 2.2);
    for (const o of this.crew) {
      const u = (o.userData.z + HALF) / LEN;
      const w = lines(u).w - 0.1;
      o.position.x = this.crewX * w;
      o.scale.x = this.crewX >= 0 ? 1 : -1;
      o.userData.top.rotation.z = -(0.18 + 1.6 * Math.abs(this.heel)) * Math.min(1, Math.abs(this.crewX) * 1.5);
    }
    // на волне: высота воды под серединой, тангаж — по носу и корме
    const hm = waveH(p.x, p.z, t);
    const hb = waveH(p.x + fx * 1.9, p.z + fz * 1.9, t);
    const hs = waveH(p.x - fx * 1.9, p.z - fz * 1.9, t);
    g.position.set(p.x, hm - 0.06, p.z);
    g.rotation.y = yaw;
    g.rotation.x = Math.atan2(hb - hs, 3.8) * 0.75;
    g.rotation.z = -this.heel + Math.sin(t * 1.3 + this.def.num) * 0.015;
    return { sx: p.x - fx * 2.2, sz: p.z - fz * 2.2 };
  }
}

/**
 * Регата локации: яхты, выстрел на старте, кто финишировал. update — каждый кадр; on* — что сказать игре.
 * Нет круга для гонки или регаты на этой локации — ничего не строит.
 */
export class Regatta {
  constructor(scene, fx, audio) {
    this.scene = scene;
    this.fx = fx;
    this.audio = audio;
    this.boats = null;
    this.plan = null;
    this.planAt = -1;
    this.course = undefined;
    this.prevT = -1;
    this.fin = new Set(); // какие яхты уже финишировали (на этот старт)
    this.onGun = null; // (r) — выстрел
    this.onFinish = null; // (def, place, t) — яхта финишировала
  }
  /** Круг гонки (как у гонки на лодках, но по воде без подвижных преград — одинаковый у всех). */
  courseNow() {
    if (this.course === undefined) this.course = raceCourse(raceStart(MOORINGS[0]), BUOYS, canSailBase) || null;
    return this.course;
  }
  /** Регата сейчас или скоро: { at, say, day, soon, on } или null. */
  now(T) {
    if (!this.courseNow()) return null;
    const share = LOC.dayShare;
    const r = regattaAt(LOC_ID, T, LOC.start ?? 8, share, this.plan && this.planAt > 0 ? this.plan.end : 240);
    if (!r) return null;
    this.ensurePlan(r);
    return T < r.at + this.plan.end ? r : null;
  }
  ensurePlan(r) {
    if (this.planAt === r.at) return this.plan;
    const m = MOORINGS[0];
    this.plan = regattaPlan(raceStart(m), this.courseNow(), { canSail: canSailBase, out: { x: -Math.sin(m.yaw), z: -Math.cos(m.yaw) }, vmax: VMAX, T0: r.at, pre: r.at - r.say });
    this.planAt = r.at;
    this.fin.clear();
    return this.plan;
  }
  /**
   * За заставкой (main.js, перед «первым показом»): яхты строятся заранее и прячутся — их шейдеры и тени собираются
   * вместе со всей сценой, а не в тот миг, когда они впервые подходят к старту (рывок; этап 64).
   */
  prewarm() {
    if (!this.courseNow()) return;
    if (!this.boats) this.build();
    for (const b of this.boats) b.group.visible = false;
  }
  build() {
    this.boats = REGATTA_BOATS.map((d) => {
      const b = new Dinghy(d);
      this.scene.add(b.group);
      return b;
    });
  }
  /** Где яхта i сейчас (для проверок и камеры): из плана — { x, z, … } или null. */
  boatAt(i, T) {
    const r = this.now(T);
    return r ? regattaBoat(this.plan, i, T - r.at) : null;
  }
  /**
   * Кадр: T — секунды комнаты, t — время воды (waveH), cam — камера. → регата (как now) или null.
   */
  update(dt, T, t, cam) {
    const r = this.now(T);
    if (!r) {
      if (this.boats) for (const b of this.boats) b.group.visible = false;
      this.prevT = T;
      return null;
    }
    if (!this.boats) this.build();
    const plan = this.plan;
    const tt = T - r.at;
    if (this.prevT < r.at && T >= r.at && T - r.at < 3 && this.onGun) this.onGun(r);
    for (let i = 0; i < this.boats.length; i++) {
      const b = this.boats[i];
      const p = regattaBoat(plan, i, tt);
      const far = cam ? Math.hypot(p.x - cam.position.x, p.z - cam.position.z) : 0;
      const vis = p.show && p.fade > 0.01 && far < 520;
      if (!vis) {
        b.group.visible = false;
        continue;
      }
      const st = b.place(p, t, dt);
      b.group.visible = true;
      b.setFade(p.fade);
      if (this.fx.trails && far < 300 && p.v > 1) this.fx.trails.track(b.wake, st.sx, st.sz, p.v, this.fx.time, 0.75);
      // финиш яхты — место среди яхт по времени финиша (игроки — в main.js)
      const d = plan.boats[i];
      if (tt >= d.fin && !this.fin.has(d.id)) {
        this.fin.add(d.id);
        if (tt - d.fin < 4 && this.onFinish) this.onFinish(d, [...plan.boats].sort((a, c) => a.fin - c.fin).indexOf(d) + 1, d.fin);
      }
    }
    this.prevT = T;
    return r;
  }
  /** Для проверок: сколько яхт видно и где первая. */
  stats() {
    if (!this.boats) return { built: false };
    const vis = this.boats.filter((b) => b.group.visible);
    return { built: true, visible: vis.length, at: this.planAt, laps: this.plan ? this.plan.laps : 0, L: this.plan ? Math.round(this.plan.L) : 0, first: vis[0] ? [+vis[0].group.position.x.toFixed(1), +vis[0].group.position.z.toFixed(1)] : null };
  }
}
