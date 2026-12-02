// Готовые модели снастей (Tripo, по картинкам рынка) вместо частей из кода: рукоять удочки, катушка с крутящейся
// ручкой, поплавки и приманки. Пока модель грузится (и в пробной версии без моделей) видна заготовка из кода.
//
// Модели снастей лежат в осях своей картинки-образца (tools/optimize.js, группа gear): X — вправо, Y — вверх,
// Z — к зрителю, середина — в начале координат, наибольший размер — 1. Здесь они перекладываются в оси удочки
// (gear3d.js): +Y — к кончику, катушка висит со стороны +Z, ручка катушки — в +X.
import { rodRS } from './rodspec.js';
import * as THREE from 'three';
import { loadModel, modelInfo, modelGeometry } from './models.js';
import { loadManifest } from './hero.js';
import { addEnvMat } from './env.js';

const usable = (id) => !window.RYBAK_OFFLINE && !!modelInfo(id);

const plain = (tpl) => modelGeometry(tpl);
/** Материал снасти: металл по карте Tripo и отражение неба (как у хрома из кода). Один на модель. */
function gearMat(tpl, m0) {
  if (tpl.gearMat) return tpl.gearMat;
  const m = m0.clone();
  if (m.roughnessMap) {
    m.metalnessMap = m.roughnessMap; // Tripo кладёт металл и шероховатость в одну текстуру
    m.metalness = 1;
  }
  m.side = THREE.FrontSide;
  addEnvMat(m, 0.7);
  tpl.gearMat = m;
  return m;
}
/**
 * Материал приманки: металл Tripo в полную силу отражает то, что вокруг (доски, тень под пирсом), и золотая блесна
 * выходит оливковой, а не золотой, как на картинке рынка. У маленькой приманки металла меньше — виден её цвет.
 */
function lureMat(tpl, m0) {
  if (tpl.lureMat) return tpl.lureMat;
  const m = gearMat(tpl, m0).clone();
  m.metalness = 0.4;
  addEnvMat(m, 1.1);
  tpl.lureMat = m;
  return m;
}
/** Строки — новые оси X, Y, Z, записанные в осях картинки. */
const basis = (rows) => new THREE.Matrix4().set(...rows[0], 0, ...rows[1], 0, ...rows[2], 0, 0, 0, 0, 1);
/** Сетка из части треугольников (по маске) с теми же вершинами. */
function subset(g, keep) {
  const idx = g.index.array;
  const out = [];
  for (let t = 0; t < idx.length; t += 3) if (keep[t / 3]) out.push(idx[t], idx[t + 1], idx[t + 2]);
  const h = new THREE.BufferGeometry();
  for (const k in g.attributes) h.setAttribute(k, g.attributes[k]);
  h.setIndex(out);
  h.computeBoundingSphere();
  return h;
}

// ── катушки ──
// rows — как повернуть из осей картинки в оси удочки; size — наибольший размер, м; cut — где кончается корпус и
// начинается ручка (доля размера модели по оси ручки); both — ручка сквозная (у модели ручки с обеих сторон: дальнюю убираем)
const SPIN = [[0, 0, 1], [-1, 0, 0], [0, -1, 0]]; // шпуля к −X картинки, лапка вверху, вал ручки вдоль Z
const MULT = [[-1, 0, 0], [0, 0, -1], [0, -1, 0]]; // мультипликатор: барабан вдоль X, ручка слева, лапка вверху
const REELS = {
  reel1: { rows: SPIN, size: 0.21, cut: 0.24, both: true },
  reel2: { rows: SPIN, size: 0.21, cut: 0.24, both: true },
  reel4: { rows: [[1, 0, 0], [0, 0, 1], [0, -1, 0]], size: 0.21, cut: 0.26, both: true },
  reel6: { rows: SPIN, size: 0.23, cut: 0.24, both: false },
  reel3: { rows: [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], size: 0.2, cut: 0.17, both: false },
  reel5: { rows: MULT, size: 0.23, cut: 0.2, both: false },
  reel7: { rows: MULT, size: 0.24, cut: 0.2, both: false }
};
const reelCache = new Map();
/**
 * Модель катушки, разобранная на корпус и ручку, в осях удочки: лапка прижата к катушкодержателю (y = 0,036,
 * z = seatZ), ручка — отдельной сеткой вокруг своего вала (вал вдоль X, ручка-«грибок» смотрит в +Y, как у ручки из кода).
 */
function reelParts(tpl, id, seatZ) {
  const key = id + '|' + seatZ.toFixed(4);
  if (reelCache.has(key)) return reelCache.get(key);
  const fit = REELS[id];
  const p = plain(tpl);
  if (!p) return null;
  const g = p.g;
  g.applyMatrix4(basis(fit.rows));
  g.computeBoundingBox();
  const bb = g.boundingBox;
  const k = fit.size / Math.max(bb.max.x - bb.min.x, bb.max.y - bb.min.y, bb.max.z - bb.min.z);
  g.scale(k, k, k);
  const pos = g.attributes.position;
  const N = pos.count;
  const cut = fit.cut * k;
  // треугольники: 0 — корпус, 1 — ручка (+X), 2 — дальняя ручка (убрать)
  const idx = g.index.array;
  const T = idx.length / 3;
  const kind = new Uint8Array(T);
  for (let t = 0; t < T; t++) {
    const cx = (pos.getX(idx[t * 3]) + pos.getX(idx[t * 3 + 1]) + pos.getX(idx[t * 3 + 2])) / 3;
    kind[t] = cx > cut ? 1 : fit.both && cx < -cut ? 2 : 0;
  }
  g.computeBoundingBox();
  const b = g.boundingBox;
  // лапка — самый верх корпуса (к удочке, −Z): её середина встаёт на катушкодержатель
  let fx = 0, fy = 0, fn = 0;
  for (let i = 0; i < N; i++)
    if (pos.getZ(i) < b.min.z + 0.012 && Math.abs(pos.getX(i)) < cut) {
      fx += pos.getX(i);
      fy += pos.getY(i);
      fn++;
    }
  fx = fn ? fx / fn : 0;
  fy = fn ? fy / fn : 0;
  g.translate(-fx, 0.036 - fy, seatZ - b.min.z);
  // вал ручки: середина сечения ручки у самого корпуса
  const inHandle = new Uint8Array(N);
  for (let t = 0; t < T; t++) if (kind[t] === 1) for (let j = 0; j < 3; j++) inHandle[idx[t * 3 + j]] = 1;
  const cutX = cut - fx;
  let sy = 0, sz = 0, sn = 0;
  let hmaxX = cutX;
  for (let i = 0; i < N; i++) {
    if (!inHandle[i]) continue;
    const x = pos.getX(i);
    if (x > hmaxX) hmaxX = x;
    if (x < cutX + 0.012) {
      sy += pos.getY(i);
      sz += pos.getZ(i);
      sn++;
    }
  }
  if (!sn) return null;
  const shaft = new THREE.Vector3(cutX, sy / sn, sz / sn);
  // ручка-«грибок»: самые далёкие от вала точки ручки
  let dmax = 0;
  for (let i = 0; i < N; i++) if (inHandle[i]) dmax = Math.max(dmax, Math.hypot(pos.getY(i) - shaft.y, pos.getZ(i) - shaft.z));
  let kx = 0, ky = 0, kz = 0, kn = 0;
  for (let i = 0; i < N; i++) {
    if (!inHandle[i]) continue;
    const dy = pos.getY(i) - shaft.y;
    const dz = pos.getZ(i) - shaft.z;
    if (Math.hypot(dy, dz) > dmax * 0.78) {
      kx += pos.getX(i);
      ky += dy;
      kz += dz;
      kn++;
    }
  }
  kx /= kn;
  ky /= kn;
  kz /= kn;
  // откуда сходит леска: передний край шпули (барабана), ближе к удочке
  let ymax = -Infinity;
  for (let i = 0; i < N; i++) if (!inHandle[i] && Math.abs(pos.getX(i)) < cutX) ymax = Math.max(ymax, pos.getY(i));
  let lx = 0, ln = 0, lz = Infinity;
  for (let i = 0; i < N; i++) {
    if (inHandle[i] || Math.abs(pos.getX(i)) >= cutX || pos.getY(i) < ymax - 0.02) continue;
    lx += pos.getX(i);
    ln++;
    lz = Math.min(lz, pos.getZ(i));
  }
  const lineOut = new THREE.Vector3(ln ? lx / ln : 0, ymax - 0.012, (lz === Infinity ? 0.08 : lz) + 0.006);
  const body = subset(g, Array.from(kind, (v) => v === 0));
  // ручка: в оси вала, «грибком» вверх (+Y) — как ручка из кода в покое
  const hg = subset(g, Array.from(kind, (v) => v === 1)).clone();
  hg.translate(-shaft.x, -shaft.y, -shaft.z);
  const a = Math.atan2(kz, ky);
  hg.rotateX(-a);
  hg.computeBoundingSphere();
  const knob = new THREE.Vector3(kx - shaft.x, Math.hypot(ky, kz), 0);
  const out = { body, handle: hg, shaft, knob, lineOut, material: gearMat(tpl, p.material) };
  reelCache.set(key, out);
  return out;
}

// ── рукояти удочек ──
// образец — рукоять сбоку, торец слева, кольца снизу: X картинки → +Y удочки, низ картинки → +Z (сторона катушки)
const HANDLE_ROWS = [[0, 0, -1], [1, 0, 0], [0, -1, 0]];
const handleCache = new Map();
function handleGeo(tpl, spec) {
  if (handleCache.has(tpl.id)) return handleCache.get(tpl.id);
  const p = plain(tpl);
  if (!p) return null;
  const g = p.g;
  g.applyMatrix4(basis(HANDLE_ROWS));
  g.computeBoundingBox();
  const b = g.boundingBox;
  const k = spec.hlen / (b.max.y - b.min.y);
  g.scale(k, k, k);
  // ось рукояти — середина её сечения (ручки круглые): по всем вершинам
  const pos = g.attributes.position;
  let mx = 0, mz = 0;
  for (let i = 0; i < pos.count; i++) {
    mx += pos.getX(i);
    mz += pos.getZ(i);
  }
  g.computeBoundingBox();
  g.translate(-mx / pos.count, spec.butt - g.boundingBox.min.y, -mz / pos.count);
  // рукоять тоньше картинки — в настоящую толщину (rodRS): длина прежняя
  const rs = rodRS(spec);
  g.scale(rs, 1, rs);
  g.computeBoundingSphere();
  const out = { geometry: g, material: gearMat(tpl, p.material) };
  handleCache.set(tpl.id, out);
  return out;
}

/** Поставить на удочку модели её рукояти и катушки (buildRod зовёт сам). */
export function mountRodModels(rod, rodId, reelId) {
  // сколько моделей ещё грузится: заставка ждёт, пока все встанут (шейдеры собираются за ней);
  // удочку собирают и до того, как пришёл список моделей, — тогда сначала ждём его
  if (window.RYBAK_OFFLINE) return;
  rod.pending = 1;
  loadManifest().then(
    () => {
      rod.pending--;
      mountNow(rod, rodId, reelId);
    },
    () => rod.pending--
  );
}
function mountNow(rod, rodId, reelId) {
  const spec = rod.spec;
  const hid = 'gear-' + rodId;
  const done = () => rod.pending--;
  if (spec && spec.hlen && usable(hid)) {
    rod.pending++;
    loadModel(hid).then(
      (tpl) => {
        done();
        const h = handleGeo(tpl, spec);
        if (!h || rod.gone) return;
        const m = new THREE.Mesh(h.geometry, h.material);
        m.name = 'handle-model';
        rod.group.add(m);
        rod.parts.handleProc.visible = false;
        rod.handleModel = m;
      },
      done
    );
  }
  const rid = 'gear-' + reelId;
  if (REELS[reelId] && usable(rid)) {
    rod.pending++;
    loadModel(rid).then(
      (tpl) => {
        done();
        if (rod.gone) return;
        const seatZ = spec && spec.seatR ? spec.seatR * 0.9 * rodRS(spec) : 0.018;
        const r = reelParts(tpl, reelId, seatZ);
        if (!r) return;
        const body = new THREE.Mesh(r.body, r.material);
        body.name = 'reel-model';
        rod.group.add(body);
        rod.parts.reelProc.visible = false;
        rod.parts.handleKnob.visible = false;
        const hm = new THREE.Mesh(r.handle, r.material);
        rod.handle.add(hm);
        rod.handle.position.copy(r.shaft);
        rod.knob.copy(r.knob);
        rod.lineOut.position.copy(r.lineOut);
        rod.reelModel = body;
      },
      done
    );
  }
}

// ── поплавки и приманки ──
/**
 * Модель поплавка или приманки встаёт в рамку заготовки из кода. Поплавок — стоймя (длинной осью вверх: перо у Tripo
 * вышло наискось), во всю высоту заготовки (FLOAT_TEMPLATE_H), и под водой у него доля fit.wl снизу; приманка — по
 * наибольшему размеру, середины совпадают.
 */
const UP = new THREE.Vector3(0, 1, 0);
/** Главная ось точек геометрии (куда она вытянута) — степенным методом по матрице разброса. */
function mainAxis(g) {
  const P = g.attributes.position;
  const n = P.count;
  let mx = 0, my = 0, mz = 0;
  for (let i = 0; i < n; i++) {
    mx += P.getX(i);
    my += P.getY(i);
    mz += P.getZ(i);
  }
  mx /= n;
  my /= n;
  mz /= n;
  let xx = 0, xy = 0, xz = 0, yy = 0, yz = 0, zz = 0;
  for (let i = 0; i < n; i++) {
    const x = P.getX(i) - mx, y = P.getY(i) - my, z = P.getZ(i) - mz;
    xx += x * x;
    xy += x * y;
    xz += x * z;
    yy += y * y;
    yz += y * z;
    zz += z * z;
  }
  const v = new THREE.Vector3(0, 1, 0);
  for (let k = 0; k < 40; k++) v.set(xx * v.x + xy * v.y + xz * v.z, xy * v.x + yy * v.y + yz * v.z, xz * v.x + yz * v.y + zz * v.z).normalize();
  return v.y < 0 ? v.negate() : v; // верх модели остаётся верхом
}
/** off — вещи собираются только из кода, без готовых моделей (лавка склеивает свои заготовки сама: shop.js). */
export const MOUNT = { off: false };
export function mountBobModel(group, id, float) {
  if (window.RYBAK_OFFLINE || MOUNT.off) return;
  group.userData.pending = 1;
  loadManifest().then(() => bobNow(group, id, float), () => (group.userData.pending = 0));
}
/**
 * Готовая модель вещи (катушка на витрине лавки) — в рамку её заготовки из кода (group), металл — по карте Tripo.
 * Рамка снимается сразу, в осях самой группы: модель приходит, когда группа уже стоит на полке.
 */
export function mountItemModel(group, id) {
  if (window.RYBAK_OFFLINE) return;
  const box = localBox(group);
  if (box.isEmpty()) return;
  group.userData.pending = 1;
  loadManifest().then(
    () => {
      const mid = 'gear-' + id;
      if (!usable(mid)) return (group.userData.pending = 0);
      return loadModel(mid).then((tpl) => {
        group.userData.pending = 0;
        if (group.userData.gone) return;
        const p = plain(tpl);
        if (!p) return;
        const m = new THREE.Mesh(fitTo(p.g, box), gearMat(tpl, p.material));
        m.castShadow = true;
        for (const ch of group.children) ch.visible = false;
        group.add(m);
        group.userData.model = m;
      });
    },
    () => (group.userData.pending = 0)
  ).catch(() => (group.userData.pending = 0));
}
/**
 * Рамка заготовки в осях самой группы — сколько бы группа ни стояла в мире (повёрнута, сдвинута, на полке или на
 * леске): модель потом кладётся в ту же группу, и её место считается в тех же осях.
 */
function localBox(group) {
  const box = new THREE.Box3();
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const rel = new THREE.Matrix4();
  group.traverse((o) => {
    if (!o.isMesh || o === group) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    box.union(_b.copy(o.geometry.boundingBox).applyMatrix4(rel.multiplyMatrices(inv, o.matrixWorld)));
  });
  return box;
}
const _b = new THREE.Box3();
/** Сетку модели — в рамку box: наибольший размер — как у рамки, середина — в её середине. */
function fitTo(g, box) {
  g.computeBoundingBox();
  const b = g.boundingBox;
  const s = box.getSize(new THREE.Vector3());
  const k = Math.max(s.x, s.y, s.z) / Math.max(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z);
  g.scale(k, k, k);
  g.computeBoundingBox();
  const c = g.boundingBox.getCenter(new THREE.Vector3());
  const want = box.getCenter(new THREE.Vector3());
  g.translate(want.x - c.x, want.y - c.y, want.z - c.z);
  g.computeBoundingSphere();
  return g;
}
function bobNow(group, id, float) {
  const mid = 'gear-' + id;
  if (!usable(mid)) return (group.userData.pending = 0);
  loadModel(mid).then(
    (tpl) => {
      group.userData.pending = 0;
      if (group.userData.gone) return;
      const p = plain(tpl);
      if (!p) return;
      const g = p.g;
      if (float) {
        const fit = group.userData.fit || { len: 0.6, wl: 0.45 };
        const H = fit.len / (group.userData.real || 1); // высота заготовки (FLOAT_TEMPLATE_H в gear3d.js)
        // стоймя: главная ось модели — вверх (если отклонилась больше чем на 5°)
        const ax = mainAxis(g);
        if (ax.angleTo(UP) > 0.09) g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(ax, UP));
        g.computeBoundingBox();
        const b2 = g.boundingBox;
        const k = H / (b2.max.y - b2.min.y);
        g.scale(k, k, k);
        g.computeBoundingBox();
        const c = g.boundingBox;
        g.translate(-(c.min.x + c.max.x) / 2, -fit.wl * H - c.min.y, -(c.min.z + c.max.z) / 2);
        group.userData.top = (1 - fit.wl) * H; // верх над водой, к нему идёт леска
      } else fitTo(g, localBox(group)); // приманка — в рамку заготовки (в осях группы: она уже может висеть на леске)
      g.computeBoundingSphere();
      const m = new THREE.Mesh(g, float ? gearMat(tpl, p.material) : lureMat(tpl, p.material));
      m.castShadow = true;
      for (const c of group.children) c.visible = false;
      group.add(m);
      group.userData.model = m;
    },
    () => (group.userData.pending = 0)
  );
}
