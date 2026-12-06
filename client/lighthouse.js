// Маяк в бухте (этап 57): куда можно зайти. Деревянная лестница по скале от «Причала у маяка» на остров; нутро
// башни с винтовой лестницей — его видно, только пока по ней идёшь (снаружи его закрывает башня); на галерее —
// дверца фонаря, через которую на неё выходят, и ящик с вахтенным журналом. Числа (где лестница, где галерея, где
// дверь) — в loc/bay.js (LH): по ним же считается, где можно стоять. Подъём и спуск по винтовой лестнице игрок
// проходит сам, по пути (player.js: follow), — путь даёт climbPath.
import * as THREE from 'three';
import { Batch, M, G } from './batch.js';
import { patchSurface } from './surface.js';
import { LH, groundH } from './terrain.js';
import { shade, rng } from './util.js';

const WOODS = ['#c58a4e', '#b97c42', '#d39a5d', '#a86f3a', '#c9945a'];
const DARK = '#7a5230';
const RAIL = '#8f6238';
const IRON = '#3c434c';
const STONE = '#7d776f';

/**
 * Мешает ли круг (x, z, rad) лестнице или тропе к маяку: так scenery.js решает, где не ставить дерево, утёс или валун.
 * Лестница — прямоугольник маршей и площадок с запасом; тропа — полоса по 1 м в обе стороны.
 */
export function lhClear(x, z, rad) {
  if (!LH) return false;
  const S = LH.stairs;
  const dx = Math.max(S.x1[0] - 0.5 - x, 0, x - (S.end + 0.3));
  const dz = Math.max(S.mid - 0.5 - z, 0, z - (S.foot + 0.5));
  if (Math.hypot(dx, dz) < rad) return true;
  const R = LH.route;
  for (let i = 1; i < R.length; i++) {
    const [ax, az] = R[i - 1];
    const [bx, bz] = R[i];
    const vx = bx - ax;
    const vz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz)));
    if (Math.hypot(x - ax - vx * t, z - az - vz * t) < rad + 1.0) return true;
  }
  return false;
}
/** Ступени: высота подъёма одной (м) и сколько их в марше. */
export function stairSteps(rise, run) {
  const n = Math.max(1, Math.round(rise / 0.18));
  return { n, rise: rise / n, run: run / n };
}

// ── нутро башни ──
// Внутренний радиус стены по высоте (доля высоты модели → м): меньше наружного по замерам модели (срезы:
// наименьший радиус вершин) на 0,25–0,3 м — стена нутра нигде не выходит наружу сквозь башню.
const R_IN = [[0.06, 2.2], [0.17, 2.12], [0.26, 1.98], [0.31, 1.78], [0.42, 1.68], [0.47, 1.46], [0.55, 1.42], [0.62, 1.34], [0.71, 1.34]];
export function innerR(y) {
  const h = (y - LH.tower.y) / LH.tower.h;
  if (h <= R_IN[0][0]) return R_IN[0][1];
  for (let i = 1; i < R_IN.length; i++) {
    if (h <= R_IN[i][0]) {
      const [h0, r0] = R_IN[i - 1];
      const [h1, r1] = R_IN[i];
      return r0 + ((r1 - r0) * (h - h0)) / (h1 - h0);
    }
  }
  return R_IN[R_IN.length - 1][1];
}
/** Винтовая лестница: пол нутра, верхняя площадка под люком, сколько витков, радиус пути и угол, с которого она начинается. */
export function spiral() {
  const T = LH.tower;
  const floor = T.y + 1.12; // пол — вровень с верхом цоколя
  const top = LH.gal.y - 2.0; // верхняя площадка: отсюда лесенка через люк в фонарь
  const doorA = Math.atan2(LH.door.nz, LH.door.nx);
  return { floor, top, turns: 3, r: 0.86, a0: doorA + 1.2, ...stairSteps(top - floor, 1) };
}
/**
 * Путь по башне: up — снизу вверх (от порога до люка в фонарь), иначе обратно. Точки [x, y, z] — где ноги.
 * Снаружи путь не начинается: к порогу ведёт отдельный короткий путь (approach), а дальше — затемнение.
 */
export function climbPath(up = true) {
  const T = LH.tower;
  const S = spiral();
  const doorA = Math.atan2(LH.door.nz, LH.door.nx);
  const at = (a, r, y) => [T.x + Math.cos(a) * r, y, T.z + Math.sin(a) * r];
  const pts = [];
  // от порога внутрь, к первой ступени
  pts.push(at(doorA, 1.55, S.floor), at(doorA + 0.5, 1.05, S.floor), at(S.a0, S.r, S.floor));
  // по винтовой — против часовой стрелки, если смотреть сверху (угол растёт)
  const N = 96;
  for (let i = 1; i <= N; i++) {
    const t = i / N;
    pts.push(at(S.a0 + t * S.turns * Math.PI * 2, S.r, S.floor + t * (S.top - S.floor)));
  }
  // с верхней площадки — к лесенке посередине и вверх, пока голова не у самого люка (дальше — затемнение)
  const aEnd = S.a0 + S.turns * Math.PI * 2;
  pts.push(at(aEnd + 0.35, 0.45, S.top), at(aEnd + 0.35, 0.12, S.top), at(aEnd + 0.35, 0.1, S.top + 0.3));
  return up ? pts : pts.reverse();
}
/** Снаружи к двери (и от неё): от места перед дверью до порога. */
export function doorPath(fromX, fromZ, fromY, out = false) {
  const D = LH.door;
  const S = spiral();
  const far = [D.x + D.nx * 1.9, Math.max(fromY, groundH(D.x + D.nx * 1.9, D.z + D.nz * 1.9)), D.z + D.nz * 1.9];
  const sill = [D.x + D.nx * 0.25, S.floor, D.z + D.nz * 0.25];
  const pts = [[fromX, fromY, fromZ], far, sill];
  return out ? pts.reverse() : pts;
}
/** Дверца фонаря на галерее: точка на стене фонаря и место перед ней (там же появляются, поднявшись). */
export function lampDoor() {
  const T = LH.tower;
  const a = LH.gal.a;
  return { a, x: T.x + Math.cos(a) * 1.56, z: T.z + Math.sin(a) * 1.56, y: LH.gal.y, sx: LH.gal.x, sz: LH.gal.z, yaw: Math.atan2(-Math.cos(a), -Math.sin(a)) };
}
/** Ящик с вахтенным журналом: на стене фонаря, правее дверцы (в двух шагах от неё по галерее). */
export function logBox() {
  const T = LH.tower;
  const a = LH.gal.a + 1.0;
  return { a, x: T.x + Math.cos(a) * 1.6, z: T.z + Math.sin(a) * 1.6, y: LH.gal.y + 0.95 };
}

export class Lighthouse {
  constructor(scene) {
    this.scene = scene;
    this.stairs = this.buildStairs();
    scene.add(this.stairs);
    this.inside = this.buildInside();
    this.inside.visible = false;
    scene.add(this.inside);
    this.gallery = this.buildGallery();
    scene.add(this.gallery);
    this.doorOpen = 0; // дверца фонаря: 0 — закрыта, 1 — открыта
    this.doorWant = 0;
  }
  /** Лестница по скале: два марша, площадки, перила, столбы до воды и камня. */
  buildStairs() {
    const B = new Batch();
    B.mat = 1;
    const S = LH.stairs;
    const r = rng(5757);
    const wood = () => shade(WOODS[Math.floor(r() * WOODS.length)], (r() - 0.5) * 0.16);
    const post = (x, z, top) => {
      const bot = Math.min(groundH(x, z) - 0.3, -1.4);
      B.add(G.box(), shade(DARK, (r() - 0.5) * 0.1), M(x, (top + bot) / 2, z, 0.15, top - bot, 0.15, 0, (r() - 0.5) * 0.06, 0), { grad: [0.55, 1.0] });
    };
    // перила: столбики, поручень и средняя жердь между точками a и b (высоты — пола)
    const rail = (ax, ay, az, bx, by, bz, posts = true) => {
      const L = Math.hypot(bx - ax, by - ay, bz - az);
      const len = Math.hypot(bx - ax, bz - az);
      const ry = Math.atan2(-(bz - az), bx - ax);
      const pitch = Math.atan2(by - ay, len);
      for (const h of [0.95, 0.5]) B.add(G.box(), RAIL, M((ax + bx) / 2, (ay + by) / 2 + h, (az + bz) / 2, L + (h > 0.9 ? 0.06 : 0), h > 0.9 ? 0.065 : 0.045, h > 0.9 ? 0.075 : 0.04, 0, ry, pitch));
      if (!posts) return;
      const n = Math.max(1, Math.round(len / 1.3));
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        B.add(G.box(), DARK, M(ax + (bx - ax) * t, ay + (by - ay) * t + 0.48, az + (bz - az) * t, 0.07, 0.98, 0.07));
      }
    };
    // марш: ступени поперёк, тетивы по бокам, столбы снизу. dir: −1 — вверх на север (z убывает), +1 — на юг
    const flight = (x0, x1, zLow, zHigh, yLow, yHigh, dir) => {
      const run = Math.abs(zHigh - zLow);
      const st = stairSteps(yHigh - yLow, run);
      const xc = (x0 + x1) / 2;
      const w = x1 - x0;
      for (let i = 0; i < st.n; i++) {
        const zc = zLow + dir * (i + 0.5) * st.run;
        const y = yLow + (i + 0.5) * st.rise; // путь проходит через середину каждой ступени (loc/bay.js: lhStairsAt)
        B.add(G.plank('x'), wood(), M(xc, y - 0.025, zc, w - 0.12, 0.05, st.run + 0.03, 0, (r() - 0.5) * 0.01, 0));
        B.add(G.box(), shade(DARK, -0.15), M(xc, y - 0.05 - st.rise / 2, zc - dir * st.run * 0.42, w - 0.2, st.rise - 0.04, 0.025)); // подступенок
      }
      const L = Math.hypot(run, yHigh - yLow);
      const pitch = Math.atan2(yHigh - yLow, run) * -dir;
      for (const x of [x0 + 0.05, x1 - 0.05]) B.add(G.box(), DARK, M(x, (yLow + yHigh) / 2 - 0.12, (zLow + zHigh) / 2, 0.08, 0.3, L + 0.1, pitch, 0, 0));
      // столбы под тетивами: через 2,6 м по маршу, до воды или камня
      const np = Math.max(1, Math.round(run / 2.6));
      for (let i = 0; i <= np; i++) {
        const t = i / np;
        const z = zLow + (zHigh - zLow) * t;
        const y = yLow + (yHigh - yLow) * t - 0.25;
        for (const x of [x0 + 0.08, x1 - 0.08]) if (y - groundH(x, z) > 0.35) post(x, z, y);
      }
    };
    flight(S.x1[0], S.x1[1], S.foot, S.turn, S.y0, S.yMid, -1);
    flight(S.x2[0], S.x2[1], S.turn, S.top, S.yMid, S.yTop, 1);
    // площадка посередине и верхняя площадка с мостиком на остров: доски поперёк, обвязка, столбы
    const landing = (x0, x1, z0, z1, y) => {
      const n = Math.round((x1 - x0) / 0.3);
      for (let i = 0; i < n; i++) B.add(G.plank('z'), wood(), M(x0 + ((i + 0.5) * (x1 - x0)) / n, y - 0.03, (z0 + z1) / 2, (x1 - x0) / n - 0.015, 0.06, z1 - z0, 0, (r() - 0.5) * 0.01, 0));
      for (const z of [z0 + 0.05, z1 - 0.05]) B.add(G.box(), DARK, M((x0 + x1) / 2, y - 0.17, z, x1 - x0, 0.22, 0.1));
      for (const x of [x0 + 0.05, x1 - 0.05]) B.add(G.box(), DARK, M(x, y - 0.17, (z0 + z1) / 2, 0.1, 0.22, z1 - z0));
      const nx = Math.max(1, Math.round((x1 - x0) / 2.4));
      for (let i = 0; i <= nx; i++) {
        const x = x0 + 0.1 + ((x1 - x0 - 0.2) * i) / nx;
        for (const z of [z0 + 0.1, z1 - 0.1]) if (y - 0.25 - groundH(x, z) > 0.35) post(x, z, y - 0.25);
      }
    };
    landing(S.x1[0], S.x2[1], S.mid, S.turn, S.yMid);
    landing(S.x2[0], S.end + 0.25, S.top, S.topS, S.yTop);
    // перила: у первого марша — с обеих сторон, у второго — с обеих, у площадок — по открытым краям
    rail(S.x1[0], S.y0, S.foot, S.x1[0], S.yMid, S.turn);
    rail(S.x1[1], S.y0, S.foot, S.x1[1], S.yMid, S.turn);
    rail(S.x2[0], S.yMid, S.turn, S.x2[0], S.yTop, S.top);
    rail(S.x2[1], S.yMid, S.turn, S.x2[1], S.yTop, S.top);
    rail(S.x1[0], S.yMid, S.mid, S.x2[1], S.yMid, S.mid);
    rail(S.x1[0], S.yMid, S.mid, S.x1[0], S.yMid, S.turn, false);
    rail(S.x2[1], S.yMid, S.mid, S.x2[1], S.yMid, S.turn, false);
    rail(S.x1[1], S.yMid, S.turn, S.x2[0], S.yMid, S.turn, false);
    rail(S.x2[0], S.yTop, S.topS, S.end + 0.2, S.yTop, S.topS);
    rail(S.x2[1], S.yTop, S.top, S.end - 0.6, S.yTop, S.top);
    rail(S.x2[0], S.yTop, S.top, S.x2[0], S.yTop, S.topS, false);
    const m = B.build();
    m.name = 'lh-stairs';
    return m;
  }
  /** Нутро башни: стена, пол, столб, ступени винтовой лестницы, перила, окошки, верхняя площадка, лесенка и люк. */
  buildInside() {
    const g = new THREE.Group();
    g.name = 'lh-inside';
    const B = new Batch();
    const T = LH.tower;
    const S = spiral();
    const r = rng(5858);
    // стена: усечённые конусы без донышек (их рисуем изнутри — материал двусторонний)
    const ys = [S.floor - 0.2];
    for (let y = S.floor + 1.2; y < LH.gal.y; y += 1.2) ys.push(y);
    ys.push(LH.gal.y + 0.05);
    for (let i = 1; i < ys.length; i++) {
      const y0 = ys[i - 1];
      const y1 = ys[i];
      const r0 = innerR(y0);
      const r1 = innerR(y1);
      const geo = new THREE.CylinderGeometry(r1, r0, y1 - y0, 28, 1, true);
      B.add(geo, shade(STONE, -0.05 + 0.1 * ((y0 - S.floor) / (LH.gal.y - S.floor))), M(T.x, (y0 + y1) / 2, T.z), { mat: 2, grad: [0.9, 1.04] });
    }
    // пол и потолок с круглым люком посередине
    B.add(new THREE.CircleGeometry(innerR(S.floor) + 0.05, 28), '#6b655d', M(T.x, S.floor, T.z, 1, 1, 1, -Math.PI / 2, 0, 0), { mat: 2 });
    B.add(new THREE.RingGeometry(0.46, innerR(LH.gal.y) + 0.05, 28), '#5b4630', M(T.x, LH.gal.y - 0.08, T.z, 1, 1, 1, Math.PI / 2, 0, 0), { mat: 1 });
    // столб посередине — до верхней площадки
    B.add(G.cyl(12), '#8a6a48', M(T.x, (S.floor + S.top) / 2, T.z, 0.3, S.top - S.floor, 0.3), { mat: 1, grad: [0.7, 1.05] });
    // ступени: от столба до стены, каждая повёрнута на свой угол
    const steps = Math.round((S.top - S.floor) / 0.19);
    for (let i = 0; i < steps; i++) {
      const t = (i + 0.5) / steps;
      const a = S.a0 + t * S.turns * Math.PI * 2;
      const y = S.floor + t * (S.top - S.floor);
      const ro = innerR(y) - 0.04;
      const len = ro - 0.15;
      const mid = 0.15 + len / 2;
      const w = (((S.turns * Math.PI * 2) / steps) * (0.15 + ro)) / 2 + 0.06;
      B.add(G.plank('x'), shade(WOODS[i % WOODS.length], (r() - 0.5) * 0.14), M(T.x + Math.cos(a) * mid, y - 0.03, T.z + Math.sin(a) * mid, len, 0.06, w, 0, -a, 0), { mat: 1 });
      B.add(G.box(), shade(DARK, -0.2), M(T.x + Math.cos(a) * mid, y - 0.16, T.z + Math.sin(a) * mid, len, 0.2, 0.05, 0, -a, 0), { mat: 1 });
    }
    // поручень вдоль стены: отрезки по винтовой линии
    const NR = 72;
    let prev = null;
    for (let i = 0; i <= NR; i++) {
      const t = i / NR;
      const a = S.a0 + t * S.turns * Math.PI * 2;
      const y = S.floor + t * (S.top - S.floor) + 0.92;
      const rr = innerR(y) - 0.12;
      const p = [T.x + Math.cos(a) * rr, y, T.z + Math.sin(a) * rr];
      if (prev) {
        const len = Math.hypot(p[0] - prev[0], p[1] - prev[1], p[2] - prev[2]);
        const ry = Math.atan2(-(p[2] - prev[2]), p[0] - prev[0]);
        const pitch = Math.atan2(p[1] - prev[1], Math.hypot(p[0] - prev[0], p[2] - prev[2]));
        B.add(G.box(), RAIL, M((p[0] + prev[0]) / 2, (p[1] + prev[1]) / 2, (p[2] + prev[2]) / 2, len + 0.02, 0.05, 0.05, 0, ry, pitch), { mat: 1 });
      }
      if (i % 6 === 0) B.add(G.box(), IRON, M(T.x + Math.cos(a) * (rr + 0.07), y - 0.02, T.z + Math.sin(a) * (rr + 0.07), 0.14, 0.03, 0.03, 0, -a, 0));
      prev = p;
    }
    // верхняя площадка и лесенка к люку
    B.add(G.cyl(20), '#6e5236', M(T.x, S.top - 0.04, T.z, 2.0, 0.08, 2.0), { mat: 1 });
    const aEnd = S.a0 + S.turns * Math.PI * 2 + 0.35;
    const lx = T.x + Math.cos(aEnd) * 0.1;
    const lz = T.z + Math.sin(aEnd) * 0.1;
    const side = [-Math.sin(aEnd), Math.cos(aEnd)];
    for (const s of [-1, 1]) B.add(G.box(), DARK, M(lx + side[0] * s * 0.24, (S.top + LH.gal.y) / 2, lz + side[1] * s * 0.24, 0.05, LH.gal.y - S.top + 0.1, 0.07, 0, -aEnd, 0), { mat: 1 });
    for (let y = S.top + 0.3; y < LH.gal.y - 0.1; y += 0.3) B.add(G.box(), RAIL, M(lx, y, lz, 0.5, 0.035, 0.035, 0, Math.PI / 2 - aEnd, 0), { mat: 1 });
    // крышка люка — откинута
    B.add(G.box(), '#6b4a2c', M(T.x + Math.cos(aEnd + Math.PI) * 0.45, LH.gal.y + 0.2, T.z + Math.sin(aEnd + Math.PI) * 0.45, 0.85, 0.05, 0.85, 0, -aEnd, Math.PI / 2 - 0.25), { mat: 1 });
    // Нутро светит само чуть-чуть (тёплый свет ламп и окошек): солнце сюда не попадает, а без него стены были бы
    // чёрными. Материал — свой: двусторонний, с той же фактурой камня и дерева (surface.js).
    const mat = patchSurface(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, side: THREE.DoubleSide, emissive: '#6b5236', emissiveIntensity: 0.55 }));
    const wall = B.build(mat, false);
    wall.receiveShadow = false; // нутро освещено окошками, а не солнцем сквозь стену
    g.add(wall);
    // окошки: светлые проёмы по винтовой лестнице; по ним видно, как высоко поднялся
    const glass = new THREE.MeshBasicMaterial({ color: '#fff1cf', toneMapped: false });
    const geo = new THREE.PlaneGeometry(0.42, 0.62);
    for (let i = 0; i < 5; i++) {
      const t = (i + 0.6) / 5.3;
      const a = S.a0 + t * S.turns * Math.PI * 2 + 1.9;
      const y = S.floor + t * (S.top - S.floor) + 1.4;
      const rr = innerR(y) - 0.02;
      const w = new THREE.Mesh(geo, glass);
      w.position.set(T.x + Math.cos(a) * rr, y, T.z + Math.sin(a) * rr);
      w.lookAt(T.x, y, T.z);
      g.add(w);
    }
    // лампа над дверью — тёплое пятно у порога
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), new THREE.MeshBasicMaterial({ color: '#ffd08a', toneMapped: false }));
    const da = Math.atan2(LH.door.nz, LH.door.nx);
    lamp.position.set(T.x + Math.cos(da) * (innerR(S.floor + 2.3) - 0.15), S.floor + 2.3, T.z + Math.sin(da) * (innerR(S.floor + 2.3) - 0.15));
    g.add(lamp);
    return g;
  }
  /** Галерея: дверца фонаря (открывается, когда через неё проходят) и ящик с вахтенным журналом. */
  buildGallery() {
    const g = new THREE.Group();
    g.name = 'lh-gallery';
    const D = lampDoor();
    const yaw = -D.a - Math.PI / 2; // ось x дверцы — по касательной к стене фонаря, в сторону роста угла
    // дверца на петлях: петли — с левого края, если смотреть снаружи
    const hinge = new THREE.Group();
    const left = D.a - 0.24;
    hinge.position.set(LH.tower.x + Math.cos(left) * 1.58, D.y, LH.tower.z + Math.sin(left) * 1.58);
    hinge.rotation.y = yaw;
    const B = new Batch();
    B.add(G.box(), '#2f3a45', M(0.29, 0.56, 0, 0.58, 1.1, 0.05), { mat: 0 });
    B.add(G.box(), '#c9a227', M(0.5, 0.58, 0.04, 0.05, 0.12, 0.03), { mat: 0 }); // ручка
    for (const y of [0.18, 0.94]) B.add(G.box(), '#20272f', M(0.03, y, 0.03, 0.07, 0.1, 0.03), { mat: 0 }); // петли
    const door = B.build(undefined, false);
    hinge.add(door);
    g.add(hinge);
    this.hinge = hinge;
    this.hingeYaw = yaw;
    // косяк вокруг проёма
    const F = new Batch();
    const at = (a, rr) => [LH.tower.x + Math.cos(a) * rr, LH.tower.z + Math.sin(a) * rr];
    for (const s of [-1, 1]) {
      const [x, z] = at(D.a + s * 0.25, 1.55);
      F.add(G.box(), '#20272f', M(x, D.y + 0.58, z, 0.07, 1.16, 0.09, 0, yaw, 0), { mat: 0 });
    }
    const [tx, tz] = at(D.a, 1.55);
    F.add(G.box(), '#20272f', M(tx, D.y + 1.17, tz, 0.84, 0.07, 0.09, 0, yaw, 0), { mat: 0 });
    // ящик с журналом: деревянный, с покатой крышкой, на кронштейнах
    const L = logBox();
    const ly = -L.a + Math.PI / 2;
    F.add(G.box(), '#7b5532', M(L.x, L.y, L.z, 0.36, 0.42, 0.16, 0, ly, 0), { mat: 1 });
    F.add(G.box(), '#8f6640', M(L.x + Math.cos(L.a) * 0.03, L.y + 0.24, L.z + Math.sin(L.a) * 0.03, 0.4, 0.04, 0.22, 0.35, ly, 0), { mat: 1 });
    F.add(G.box(), '#e8dcc0', M(L.x + Math.cos(L.a) * 0.085, L.y + 0.02, L.z + Math.sin(L.a) * 0.085, 0.2, 0.13, 0.01, 0, ly, 0), { mat: 0 }); // табличка
    const fr = F.build(undefined, false);
    g.add(fr);
    return g;
  }
  /** Показать нутро башни (на время подъёма и спуска). */
  showInside(on) {
    this.inside.visible = !!on;
  }
  /** Дверца фонаря: открыть или закрыть (плавно). */
  openDoor(on) {
    this.doorWant = on ? 1 : 0;
  }
  update(dt) {
    const k = 1 - Math.exp(-dt * 5);
    this.doorOpen += (this.doorWant - this.doorOpen) * k;
    if (this.hinge) this.hinge.rotation.y = this.hingeYaw + this.doorOpen * 1.7;
  }
}
