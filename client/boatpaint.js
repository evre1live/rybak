// Краска и имя на борту своей лодки (этап 50б). Корпус — готовая модель локации; новых сеток не добавляем:
// у каждой точки корпуса считаем (один раз на модель), наружный ли это борт выше воды (aPaint) и где на нём имя
// (aName), а материал корпуса (surface.js: patchModel с paint) красит эти точки в цвет краски и кладёт имя с холста.
// Материалы у каждой лодки свои (цвет и имя у всех разные), шейдер — один на все.
import * as THREE from 'three';
import { patchModel } from './surface.js';

const _p = new THREE.Vector3();
const _n = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _r = new THREE.Matrix4();
const _nm = new THREE.Matrix3();
const sstep = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * Разметить корпус o (корень готовой модели, уже стоит в группе лодки) для краски. spec — HULLS[id] из boat.js:
 * rot, len — как повёрнута и растянута модель, draft — осадка (ватерлиния над килем). Геометрия общая у всех копий
 * модели — размечается один раз.
 */
export function markHull(o, spec) {
  const meshes = [];
  o.updateMatrixWorld(true);
  const rootInv = new THREE.Matrix4().copy(o.matrixWorld).invert();
  _r.compose(new THREE.Vector3(), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, spec.rot, 0)), new THREE.Vector3(spec.len, spec.len, spec.len));
  o.traverse((c) => {
    if (!c.isMesh || !c.geometry || !c.geometry.attributes.position) return;
    const mB = new THREE.Matrix4().multiplyMatrices(_r, _m.multiplyMatrices(rootInv, c.matrixWorld));
    meshes.push({ c, mB });
  });
  if (!meshes.length || meshes.every((x) => x.c.geometry.userData.painted)) return;
  // 1) ширина корпуса по длине и высоте: клетки 24 полосы от носа до кормы × по 8 см вверх. Борт — то, что
  // в своей клетке дальше всех от середины (у развала борта ширина растёт кверху), и не ближе 70 % ширины корпуса
  // в этой полосе — так рубка, консоль и банки внутри не красятся
  const NS = 24;
  const DY = 0.08;
  let z0 = Infinity;
  let z1 = -Infinity;
  let y1 = 0;
  for (const { c, mB } of meshes) {
    const pos = c.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      _p.fromBufferAttribute(pos, i).applyMatrix4(mB);
      z0 = Math.min(z0, _p.z);
      z1 = Math.max(z1, _p.z);
      y1 = Math.max(y1, _p.y);
    }
  }
  const span = Math.max(0.5, z1 - z0);
  const NY = Math.max(1, Math.ceil(y1 / DY) + 1);
  const slice = (z) => Math.max(0, Math.min(NS - 1, Math.floor(((z - z0) / span) * NS)));
  const row = (y) => Math.max(0, Math.min(NY - 1, Math.floor(y / DY)));
  const beam = new Float32Array(NS);
  const beamZY = new Float32Array(NS * NY);
  const sheer = new Float32Array(NS).fill(-1);
  for (const { c, mB } of meshes) {
    const pos = c.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      _p.fromBufferAttribute(pos, i).applyMatrix4(mB);
      const k = slice(_p.z);
      const ax = Math.abs(_p.x);
      beam[k] = Math.max(beam[k], ax);
      const j = k * NY + row(_p.y);
      beamZY[j] = Math.max(beamZY[j], ax);
    }
  }
  const skinOf = (p) => {
    const k = slice(p.z);
    const ax = Math.abs(p.x);
    return sstep(beamZY[k * NY + row(p.y)] - 0.12, beamZY[k * NY + row(p.y)] - 0.05, ax) * sstep(beam[k] * 0.62, beam[k] * 0.72, ax);
  };
  for (const { c, mB } of meshes) {
    const pos = c.geometry.attributes.position;
    const nor = c.geometry.attributes.normal;
    if (!nor) continue;
    _nm.getNormalMatrix(mB);
    for (let i = 0; i < pos.count; i++) {
      _p.fromBufferAttribute(pos, i).applyMatrix4(mB);
      _n.fromBufferAttribute(nor, i).applyMatrix3(_nm).normalize();
      const k = slice(_p.z);
      if (skinOf(_p) > 0.5 && _n.x * Math.sign(_p.x) > 0.3) sheer[k] = Math.max(sheer[k], _p.y);
    }
  }
  // где борта нет (нос, корма) — высота соседей
  for (let k = 0; k < NS; k++) if (sheer[k] < 0) sheer[k] = sheer[Math.max(0, k - 1)] > 0 ? sheer[Math.max(0, k - 1)] : spec.draft + 0.4;
  const wl = spec.draft + 0.03;
  const topAt = (z) => Math.min(spec.paintTop || 9, sheer[slice(z)] - 0.03);
  // 2) имя: на обоих бортах у носа (нос — −z), прямоугольник длиной в треть корпуса
  const bz0 = z0 + span * 0.14;
  const bz1 = bz0 + span * 0.3;
  const zc = (bz0 + bz1) / 2;
  const tc = topAt(zc);
  const nh = Math.max(0.1, Math.min(0.3, (tc - wl) * 0.5));
  const ny0 = (wl + tc) / 2 - nh / 2 + (tc - wl) * 0.08;
  for (const { c, mB } of meshes) {
    const geo = c.geometry;
    if (geo.userData.painted) continue;
    geo.userData.painted = true;
    const pos = geo.attributes.position;
    const nor = geo.attributes.normal;
    const paint = new Float32Array(pos.count);
    const name = new Float32Array(pos.count * 3);
    _nm.getNormalMatrix(mB);
    for (let i = 0; i < pos.count; i++) {
      _p.fromBufferAttribute(pos, i).applyMatrix4(mB);
      if (nor) _n.fromBufferAttribute(nor, i).applyMatrix3(_nm).normalize();
      else _n.set(Math.sign(_p.x), 0, 0);
      const side = _p.x >= 0 ? 1 : -1;
      const out = _n.x * side;
      const skin = skinOf(_p);
      const top = topAt(_p.z);
      paint[i] = sstep(0.18, 0.45, out) * skin * sstep(wl, wl + 0.04, _p.y) * (1 - sstep(top - 0.04, top + 0.01, _p.y));
      // правый борт (x > 0): смотрящему справа нос — буквы идут от кормы к носу; левый — наоборот
      const u = side > 0 ? (bz1 - _p.z) / (bz1 - bz0) : (_p.z - bz0) / (bz1 - bz0);
      name[i * 3] = u;
      name[i * 3 + 1] = (_p.y - ny0) / nh;
      name[i * 3 + 2] = out > 0.35 && skin > 0.5 ? 1 : 0;
    }
    geo.setAttribute('aPaint', new THREE.BufferAttribute(paint, 1));
    geo.setAttribute('aName', new THREE.BufferAttribute(name, 3));
  }
}

/** Свои материалы корпуса для этой лодки (с краской): у каждой меши — копия её материала. → список юниформ. */
export function paintMaterials(o, tex) {
  const list = [];
  o.traverse((c) => {
    if (!c.isMesh) return;
    const mats = Array.isArray(c.material) ? c.material : [c.material];
    const out = mats.map((m) => {
      const k = m.clone();
      k.userData.paintU = { uPaint: { value: new THREE.Vector4(1, 1, 1, 0) }, uName: { value: tex }, uNameOn: { value: 0 } };
      patchModel(k, { paint: true });
      list.push(k.userData.paintU);
      return k;
    });
    c.material = Array.isArray(c.material) ? out : out[0];
  });
  return list;
}

/** Холст с именем лодки: буквы цвета, что видно на краске (или на заводском борту). */
export function nameCanvas() {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 96;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return { cv, tex };
}
export function drawName(nc, name, paint) {
  const g = nc.cv.getContext('2d');
  g.clearRect(0, 0, 512, 96);
  if (!name) {
    nc.tex.needsUpdate = true;
    return;
  }
  const c = paint ? new THREE.Color(paint) : null;
  const light = c ? c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722 > 0.45 : true;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  let px = 76;
  const font = (n) => `italic 800 ${n}px "Fira Sans Condensed", "Arial Narrow", sans-serif`;
  g.font = font(px);
  while (px > 30 && g.measureText(name).width > 480) g.font = font((px -= 4));
  // тонкая обводка — буквы читаются и на пёстром рисунке корпуса
  g.lineWidth = 5;
  g.strokeStyle = light ? 'rgba(255,255,255,0.55)' : 'rgba(0,0,0,0.45)';
  g.strokeText(name, 256, 50);
  g.fillStyle = light ? '#14233a' : '#f7f2e6';
  g.fillText(name, 256, 50);
  nc.tex.needsUpdate = true;
}
