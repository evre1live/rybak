// Вечер на базе (этап 50в): костёр в жаровне с чурбаками и гитарой, мишень для дартса на стене лавки, стол
// для домино. Места — eveningplan.js. Огонь в жаровне горит с вечера до утра и пока кто-то играет на гитаре.
// Дротики в мишени — свои и друзей (у каждого игрока — до девяти, новая игра снимает его прежние).
import * as THREE from 'three';
import { Batch, G, M, BATCH_MAT } from './batch.js';
import { addTorch } from './envmodels.js';
import { DECK_Y, CIRCLES } from './terrain.js';
import { FIRE, STUMPS, DART, OCHE, TABLE, EVE_CIRCLES } from './eveningplan.js';
import { DART_SECTORS, DART_R } from '../shared/evening.js';

const by = DECK_Y;
const FONT = '"Fira Sans Condensed", "Arial Narrow", sans-serif';

/** Рисунок мишени на холсте 1024 × 1024: сектора, кольца удвоения и утроения, «яблочко», числа по кругу. */
function boardTexture() {
  const S = 1024;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const g = cv.getContext('2d');
  const c = S / 2;
  const k = c / DART_R.board; // точек на метр
  g.fillStyle = '#1b1b1d';
  g.beginPath();
  g.arc(c, c, c, 0, Math.PI * 2);
  g.fill();
  const ring = (r0, r1, colA, colB) => {
    for (let i = 0; i < 20; i++) {
      // сектор i — от −9° + 18°·i от верха по часовой стрелке; на холсте угол 0 — вправо, по часовой — вниз
      const a0 = ((-9 + 18 * i - 90) * Math.PI) / 180;
      const a1 = a0 + (18 * Math.PI) / 180;
      g.fillStyle = i % 2 ? colB : colA;
      g.beginPath();
      g.arc(c, c, r1 * k, a0, a1);
      g.arc(c, c, r0 * k, a1, a0, true);
      g.closePath();
      g.fill();
    }
  };
  ring(DART_R.outer, DART_R.doubleOut, '#1c1c1c', '#efe3c4');
  ring(DART_R.doubleIn, DART_R.doubleOut, '#c62828', '#1f7a3a');
  ring(DART_R.trebleIn, DART_R.trebleOut, '#c62828', '#1f7a3a');
  // проволока колец
  g.strokeStyle = 'rgba(210,210,215,0.85)';
  g.lineWidth = 2;
  for (const r of [DART_R.outer, DART_R.trebleIn, DART_R.trebleOut, DART_R.doubleIn, DART_R.doubleOut]) {
    g.beginPath();
    g.arc(c, c, r * k, 0, Math.PI * 2);
    g.stroke();
  }
  g.fillStyle = '#1f7a3a';
  g.beginPath();
  g.arc(c, c, DART_R.outer * k, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#c62828';
  g.beginPath();
  g.arc(c, c, DART_R.bull * k, 0, Math.PI * 2);
  g.fill();
  // числа
  g.fillStyle = '#f4f1e6';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `italic 800 ${Math.round(0.034 * k)}px ${FONT}`;
  DART_SECTORS.forEach((n, i) => {
    const a = ((18 * i - 90) * Math.PI) / 180;
    const r = ((DART_R.doubleOut + DART_R.board) / 2) * k;
    g.fillText(String(n), c + Math.cos(a) * r, c + Math.sin(a) * r);
  });
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Дротик: латунный ствол, хвостовик и оперение; нос — в начале координат, смотрит в −Z. */
function dartMesh() {
  const B = new Batch();
  B.add(G.cone(8), '#c9c9cf', M(0, 0, -0.012, 0.006, 0.024, 0.006, -Math.PI / 2, 0, 0), { mat: 2 });
  B.add(G.cyl(10), '#c79a3c', M(0, 0, 0.03, 0.014, 0.05, 0.014, Math.PI / 2, 0, 0), { mat: 2 });
  B.add(G.cyl(6), '#2b2f36', M(0, 0, 0.075, 0.007, 0.045, 0.007, Math.PI / 2, 0, 0));
  B.add(G.box(), '#d6263b', M(0, 0, 0.105, 0.05, 0.002, 0.035));
  B.add(G.box(), '#f2f2f2', M(0, 0, 0.105, 0.002, 0.05, 0.035));
  return B.build(BATCH_MAT, false);
}

export class Evening {
  constructor(scene) {
    this.scene = scene;
    const B = new Batch();
    // ── жаровня: чаша на трёх ножках, камни-угли; чурбаки вокруг ──
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.3;
      B.add(G.box(), '#2b2f36', M(FIRE.x + Math.cos(a) * 0.3, by + 0.2, FIRE.z + Math.sin(a) * 0.3, 0.04, 0.42, 0.04, Math.sin(a) * 0.25, 0, -Math.cos(a) * 0.25), { mat: 0 });
    }
    B.add(G.cyl(18, 1, 0.55), '#3a3f46', M(FIRE.x, by + 0.47, FIRE.z, 0.84, 0.2, 0.84), { grad: [0.7, 1.05], mat: 0 });
    B.add(G.torus(0.08, 24), '#4a4f56', M(FIRE.x, by + 0.57, FIRE.z, 0.86, 0.86, 0.86, Math.PI / 2, 0, 0), { mat: 0 });
    for (let i = 0; i < 9; i++) {
      const a = i * 2.39;
      const r = 0.08 + (i % 3) * 0.08;
      B.add(G.ico(0), i % 3 ? '#2a2422' : '#7a2c18', M(FIRE.x + Math.cos(a) * r, by + 0.55, FIRE.z + Math.sin(a) * r, 0.11, 0.07, 0.11, 0, i, 0), { mat: 0 });
    }
    // поленья крест-накрест
    for (const a of [0.4, 2.0, 3.4]) B.add(G.cyl(7), '#5b3b22', M(FIRE.x, by + 0.6, FIRE.z, 0.07, 0.5, 0.07, Math.PI / 2, a, 0.35), { mat: 1 });
    for (const [x, z] of STUMPS) {
      B.add(G.cyl(12), '#7a5230', M(x, by + 0.22, z, 0.38, 0.44, 0.38), { grad: [0.8, 1.05], mat: 1 });
      B.add(G.cyl(12), '#c9a46c', M(x, by + 0.442, z, 0.33, 0.006, 0.33), { mat: 1 }); // спил
    }
    // ── мишень на стене лавки: шкафчик-подложка, сама мишень (картинкой), черта на настиле ──
    B.add(G.box(), '#3a2818', M(DART.x, by + DART.y, DART.z + 0.065, 0.62, 0.62, 0.05), { mat: 1 });
    for (const dx of [-0.36, 0.36]) B.add(G.box(), '#2c1d10', M(DART.x + dx, by + DART.y, DART.z + 0.06, 0.08, 0.66, 0.06), { mat: 1 }); // створки
    B.add(G.cyl(32), '#141416', M(DART.x, by + DART.y, DART.z + 0.02, 0.47, 0.035, 0.47, Math.PI / 2, 0, 0));
    B.add(G.box(), '#e8e2d2', M(OCHE.x, by + 0.003, OCHE.z, 0.6, 0.006, 0.04));
    // ── стол для домино: столешница, ножки, два табурета; на столе — кости и мелок ──
    const T = TABLE;
    B.add(G.box(), '#8a5a32', M(T.x, by + 0.72, T.z, 0.78, 0.045, 0.62), { grad: [0.85, 1.05], mat: 1 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.add(G.box(), '#6b4a2c', M(T.x + sx * 0.33, by + 0.35, T.z + sz * 0.25, 0.05, 0.7, 0.05), { mat: 1 });
    for (const sx of [-1, 1]) {
      B.add(G.cyl(12), '#7a5230', M(T.x + sx * 0.62, by + 0.44, T.z, 0.34, 0.04, 0.34), { mat: 1 });
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        B.add(G.cyl(6), '#5b3b22', M(T.x + sx * 0.62 + Math.cos(a) * 0.11, by + 0.21, T.z + Math.sin(a) * 0.11, 0.03, 0.44, 0.03), { mat: 1 });
      }
    }
    // кости: «змейка» посреди стола и две стопки у игроков (белые с чёрными точками — точки рисуем кружками)
    const tile = (x, z, ry, a, b) => {
      B.add(G.box(), '#f3efe4', M(x, by + 0.755, z, 0.05, 0.016, 0.1, 0, ry, 0), { mat: 2 });
      B.add(G.box(), '#1d1d1f', M(x, by + 0.764, z, 0.044, 0.002, 0.004, 0, ry, 0));
      const dot = (u, v) => {
        const c = Math.cos(ry);
        const s = Math.sin(ry);
        B.add(G.cyl(6), '#1d1d1f', M(x + u * c + v * s, by + 0.764, z - u * s + v * c, 0.009, 0.002, 0.009));
      };
      const P = { 0: [], 1: [[0, 0]], 2: [[-0.012, -0.012], [0.012, 0.012]], 3: [[-0.012, -0.012], [0, 0], [0.012, 0.012]], 4: [[-0.012, -0.012], [0.012, 0.012], [-0.012, 0.012], [0.012, -0.012]], 5: [[-0.012, -0.012], [0.012, 0.012], [-0.012, 0.012], [0.012, -0.012], [0, 0]], 6: [[-0.012, -0.014], [-0.012, 0], [-0.012, 0.014], [0.012, -0.014], [0.012, 0], [0.012, 0.014]] };
      for (const [u, v] of P[a]) dot(u, v - 0.025);
      for (const [u, v] of P[b]) dot(u, v + 0.025);
    };
    [[6, 6], [6, 3], [3, 5], [5, 1], [1, 1]].forEach(([a, b], i) => tile(T.x - 0.18 + i * 0.105, T.z + (i % 2 ? 0.03 : -0.03), Math.PI / 2, a, b));
    for (let i = 0; i < 4; i++) B.add(G.box(), '#f3efe4', M(T.x - 0.3, by + 0.755 + i * 0.017, T.z + 0.2, 0.05, 0.016, 0.1, 0, 0.2, 0), { mat: 2 });
    B.add(G.box(), '#f3efe4', M(T.x + 0.28, by + 0.75, T.z - 0.22, 0.012, 0.012, 0.06, 0, 0.6, 0)); // мелок
    const mesh = B.build(BATCH_MAT, true);
    mesh.name = 'evening';
    mesh.receiveShadow = true;
    scene.add(mesh);
    this.mesh = mesh;
    // мишень картинкой
    const bm = new THREE.Mesh(new THREE.CircleGeometry(DART_R.board, 64), new THREE.MeshStandardMaterial({ map: boardTexture(), roughness: 0.85, metalness: 0 }));
    bm.position.set(DART.x, by + DART.y, DART.z);
    bm.rotation.y = Math.PI; // лицом на север (−z), правая сторона картинки — справа у смотрящего
    bm.receiveShadow = true;
    bm.name = 'dartboard';
    scene.add(bm);
    this.board = bm;
    // гитара у первого чурбака: корпус «восьмёркой», гриф, колки
    const gb = new Batch();
    gb.add(G.cyl(20), '#b8742f', M(0, 0.22, 0, 0.36, 0.09, 0.36, Math.PI / 2, 0, 0), { grad: [0.8, 1.05], mat: 1 });
    gb.add(G.cyl(20), '#b8742f', M(0, 0.47, 0, 0.27, 0.09, 0.27, Math.PI / 2, 0, 0), { grad: [0.8, 1.05], mat: 1 });
    gb.add(G.cyl(16), '#1e140b', M(0, 0.34, -0.046, 0.09, 0.004, 0.09, Math.PI / 2, 0, 0));
    gb.add(G.box(), '#3a2414', M(0, 0.82, -0.01, 0.055, 0.56, 0.035), { mat: 1 });
    gb.add(G.box(), '#2a1a0e', M(0, 1.15, -0.01, 0.08, 0.16, 0.03), { mat: 1 });
    for (let i = 0; i < 6; i++) gb.add(G.box(), '#e8e2d2', M(-0.015 + (i % 3) * 0.015, 0.68, -0.033, 0.002, 0.82, 0.002));
    const guitar = (this.guitar = gb.build(BATCH_MAT, true));
    const [gx, gz] = STUMPS[0];
    guitar.position.set(gx - 0.28, by, gz + 0.02);
    guitar.rotation.set(0, Math.PI / 2 - 0.3, -0.22);
    guitar.name = 'guitar';
    scene.add(guitar);
    // огонь — как у факелов (envmodels.js), с силой «on»
    this.fire = addTorch(scene, FIRE.x, by + 0.6, FIRE.z, 0.8);
    this.fire.on = 0;
    this.dartGeo = dartMesh();
    this.darts = new Map(); // id игрока → [меши]
    this.fly = []; // летящие дротики
    for (const c of EVE_CIRCLES) CIRCLES.push({ ...c });
  }
  /** night — 0 днём … 1 ночью; play — кто-то играет у костра. */
  update(dt, night, play) {
    const want = Math.max(Math.min(1, Math.max(0, night - 0.15) * 2.2), play ? 1 : 0);
    this.fire.on += (want - this.fire.on) * Math.min(1, dt * 1.5);
    this.guitar.visible = !play;
    for (let i = this.fly.length - 1; i >= 0; i--) {
      const f = this.fly[i];
      f.t += dt;
      const k = Math.min(1, f.t / f.dur);
      f.o.position.lerpVectors(f.a, f.b, k);
      f.o.position.y += Math.sin(k * Math.PI) * 0.12;
      if (k >= 1) {
        this.fly.splice(i, 1);
        f.o.position.copy(f.b);
        if (f.done) f.done();
      }
    }
  }
  /** Точка мишени (bx — вправо у смотрящего, by — вверх, м) → место в мире. */
  boardPoint(bx, byy, out = new THREE.Vector3()) {
    return out.set(DART.x - bx, by + DART.y + byy, DART.z - 0.004);
  }
  /** Дротик игрока id: из точки from летит в (bx, by) мишени; промах (за мишенью) — падает к стене. done — долетел. */
  throwDart(id, from, bx, byy, done) {
    const list = this.darts.get(id) || [];
    this.darts.set(id, list);
    if (list.length >= 9) {
      for (const o of list) this.scene.remove(o);
      list.length = 0;
    }
    const o = this.dartGeo.clone();
    const r = Math.hypot(bx, byy);
    const b = r <= DART_R.board ? this.boardPoint(bx, byy) : this.boardPoint(bx, byy).setY(by + 0.02); // мимо — у стены на настиле
    o.position.copy(from);
    // нос дротика — в −Z меша; мишень смотрит на −Z, дротик летит на +Z: разворачиваем
    o.rotation.set(0.08 + (Math.random() - 0.5) * 0.12, Math.PI + (Math.random() - 0.5) * 0.12, 0);
    this.scene.add(o);
    list.push(o);
    this.fly.push({ o, a: from.clone(), b, t: 0, dur: Math.max(0.12, from.distanceTo(b) / 11), done });
  }
  /** Снять дротики игрока id (новая игра). */
  clearDarts(id) {
    const list = this.darts.get(id);
    if (!list) return;
    for (const o of list) this.scene.remove(o);
    list.length = 0;
  }
  state() {
    let n = 0;
    for (const l of this.darts.values()) n += l.length;
    return { fire: this.fire.on, guitar: this.guitar.visible, darts: n };
  }
}
export { OCHE, DART, FIRE, TABLE };
