// Комнаты, куда входят через дверь (этап 62): избушка егеря на Сосновом озере и трюм затонувшего корабля в бухте.
//
// Снаружи у них готовые модели — цельные оболочки без нутра. Поэтому комната — своя постройка на том же месте,
// внутри оболочки: у двери «Войти» — короткое затемнение, и игрок уже внутри. Пока он внутри, у него на экране
// оболочка спрятана (сквозь окна видно озеро), снаружи комнату не видно. Друг, который снаружи, видит дом как обычно.
// Пол и стены комнаты знает сама комната (can, y): пока игрок внутри, ходит он по ним (player.js: room), а не по земле.
// Числа (где комната, где мебель, находки, выход) — здесь же, от места дома (loc/lake.js: CABIN, loc/bay.js: WRECK).
import * as THREE from 'three';
import { Batch, M, G } from './batch.js';
import { CABIN, WRECK, WRECK_RAFT, groundH } from './terrain.js';
import { LOC_ID } from './loc/id.js';
import { shade, rng } from './util.js';

const LOG = ['#9a6a3e', '#8d5f36', '#a5733f', '#93633a'];
const BOARD = ['#b07c48', '#a8733f', '#bb874f', '#9c6b3b'];
const HULL = ['#6e5236', '#64492f', '#775a3a', '#5d432b'];

/**
 * Описания комнат этой локации. Оси комнаты: u — вдоль длинной стены (вправо, если смотреть на дверь снаружи),
 * v — к двери (наружу). w, d — размер по u и v, h — высота, y — пол. Мебель (blocks) — прямоугольники [u0, v0, u1, v1],
 * сквозь них не пройти; spots — где находки и выход (u, v, радиус).
 */
export function roomDefs() {
  const out = [];
  if (LOC_ID === 'lake' && CABIN) {
    const cr = CABIN.ry;
    const y = groundH(CABIN.x, CABIN.z) + 0.5;
    out.push({
      id: 'cabin',
      place: 'cabin',
      name: 'Избушка егеря',
      x: CABIN.x,
      z: CABIN.z,
      // v — к фасаду (дверь и окна смотрят на озеро), u — вдоль дома
      fu: [Math.cos(cr), -Math.sin(cr)],
      fv: [-Math.sin(cr), -Math.cos(cr)],
      w: 6.8,
      d: 4.1,
      h: 2.45,
      y,
      kind: 'logs',
      hide: ['cottage'],
      // снаружи: где встаёт игрок, выйдя (в двух шагах от двери), и откуда можно войти
      outside: 4.55,
      door: [0.2, 2.05],
      start: [0.2, 1.5],
      look: [0, -1],
      blocks: [[-3.4, -2.05, -2.0, -0.75], [-0.7, -0.6, 0.9, 0.55], [1.9, -2.05, 3.4, -1.05], [2.35, 0.55, 3.4, 2.05], [-3.4, 1.35, -2.6, 2.05]],
      spots: { diary: [0.1, 0.0, 1.15], box: [2.85, -1.55, 1.0], exit: [0.2, 1.55, 0.85] },
      lamp: [0.1, 1.1, 0.0]
    });
  }
  if (LOC_ID === 'bay' && WRECK && WRECK.x > -1000 && WRECK_RAFT) {
    // трюм «Чайки»: под палубой, над водой. Оси — вдоль корпуса (u) и поперёк (v, к плоту); выход — трап к люку
    const A = WRECK_RAFT.ax;
    out.push({
      id: 'hold',
      place: 'wreck',
      name: 'Трюм «Чайки»',
      x: WRECK_RAFT.hull[0],
      z: WRECK_RAFT.hull[1],
      fu: [-A[0], -A[1]],
      fv: [...WRECK_RAFT.px],
      w: 7.6,
      d: 3.7,
      h: 2.25,
      y: 0.42,
      kind: 'hold',
      hide: ['wreck'],
      door: [-2.9, 0.0],
      start: [-2.45, 0.0],
      look: [1, 0],
      blocks: [[-3.8, -1.85, -3.1, 1.85], [2.7, -1.85, 3.8, -0.6], [2.9, 0.75, 3.8, 1.85], [0.4, 1.15, 1.5, 1.85], [-1.3, -1.85, -0.3, -1.2]],
      spots: { bell: [1.0, -1.25, 1.0], captain: [3.25, 0.05, 1.05], exit: [-2.6, 0.0, 0.9] },
      lamp: [0.2, 1.75, 0.1]
    });
  }
  return out;
}

export class Room {
  constructor(scene, def, lights = null) {
    this.def = def;
    this.id = def.id;
    this.y = def.y;
    this.group = new THREE.Group();
    this.group.visible = false;
    scene.add(this.group);
    this.inside = false;
    this.hidden = [];
    this.build();
    // свет лампы — только в комнате (lights.js: коробка без проёмов)
    if (lights) {
      const [lu, ly, lv] = def.lamp;
      const [lx, lz] = this.world(lu, lv);
      const c = [this.world(-def.w / 2, -def.d / 2), this.world(def.w / 2, def.d / 2), this.world(-def.w / 2, def.d / 2), this.world(def.w / 2, -def.d / 2)];
      const xs = c.map((p) => p[0]);
      const zs = c.map((p) => p[1]);
      const box = { box: [Math.min(...xs), def.y - 0.1, Math.min(...zs), Math.max(...xs), def.y + def.h + 0.1, Math.max(...zs)], holes: [] };
      this.lamp = lights.add(lx, def.y + ly + 0.25, lz, def.kind === 'hold' ? '#ffcf8a' : '#ffc47a', 7.5, 1.6, 0, box);
    }
  }
  /** Точка комнаты (u, v) → мир (x, z). */
  world(u, v) {
    const { x, z, fu, fv } = this.def;
    return [x + fu[0] * u + fv[0] * v, z + fu[1] * u + fv[1] * v];
  }
  /** Мир → (u, v). */
  local(x, z) {
    const { fu, fv } = this.def;
    const dx = x - this.def.x;
    const dz = z - this.def.z;
    return [dx * fu[0] + dz * fu[1], dx * fv[0] + dz * fv[1]];
  }
  /** Можно ли стоять: внутри стен (до стены не ближе 0,28 м) и не в мебели. */
  can(x, z) {
    const [u, v] = this.local(x, z);
    const { w, d, blocks } = this.def;
    const m = 0.28;
    if (Math.abs(u) > w / 2 - m || Math.abs(v) > d / 2 - m) return false;
    for (const [u0, v0, u1, v1] of blocks) if (u > u0 - 0.22 && u < u1 + 0.22 && v > v0 - 0.22 && v < v1 + 0.22) return false;
    return true;
  }
  /** Рядом ли игрок с местом key (находка, выход). */
  near(key, x, z) {
    const s = this.def.spots[key];
    if (!s) return false;
    const [u, v] = this.local(x, z);
    return Math.hypot(u - s[0], v - s[1]) < s[2];
  }
  /** Где встать внутри, войдя: у двери (у трапа), лицом в комнату. */
  enterAt() {
    const [u, v] = this.def.start;
    const [x, z] = this.world(u, v);
    return { x, z, yaw: this.yaw(this.def.look) };
  }
  /** Поворот игрока, чтобы смотреть по направлению (du, dv) в осях комнаты: вперёд у игрока — (−sin, −cos). */
  yaw([du, dv]) {
    const { fu, fv } = this.def;
    const dx = fu[0] * du + fv[0] * dv;
    const dz = fu[1] * du + fv[1] * dv;
    return Math.atan2(-dx, -dz);
  }
  /** Крыша комнаты для дождя (weather.js): прямоугольник x0, z0, x1, z1 вокруг неё и высота потолка. */
  cover() {
    const { w, d, h } = this.def;
    const c = [this.world(-w / 2, -d / 2), this.world(w / 2, d / 2), this.world(-w / 2, d / 2), this.world(w / 2, -d / 2)];
    return [Math.min(...c.map((q) => q[0])), Math.min(...c.map((q) => q[1])), Math.max(...c.map((q) => q[0])), Math.max(...c.map((q) => q[1])), this.y + h + 0.2];
  }
  /** Где встать снаружи, выйдя (только у комнат с дверью наружу — у избушки). */
  outAt() {
    const [u] = this.def.door;
    const [x, z] = this.world(u, this.def.outside || this.def.d / 2 + 1.6);
    return { x, z, yaw: this.yaw([0, 1]) };
  }
  /** Войти (on) или выйти: комната видна только тому, кто внутри; оболочку дома у себя на экране — прячем. */
  show(on, env) {
    this.inside = on;
    this.group.visible = on;
    for (const o of this.hidden) o.visible = true;
    this.hidden = [];
    this.unmute();
    this.muteT = 0;
    if (on) this.mute();
    if (on && env) this.hideShell(env);
    if (this.lamp) this.lamp.power = on ? 6 : 0;
  }

  /**
   * Россыпь по миру (камни, кусты, трубы и прочие копии одной модели) ставится без оглядки на комнату: что из неё
   * оказалось внутри стен — пока игрок внутри, сжимается в точку (и встаёт на место, когда он выйдет).
   */
  mute() {
    const scene = this.group.parent;
    if (!scene) return;
    const m = new THREE.Matrix4();
    const p = new THREE.Vector3();
    const { w, d, h } = this.def;
    this.muted = this.muted || [];
    scene.traverse((o) => {
      if (!o.isInstancedMesh || !o.visible) return;
      o.updateMatrixWorld();
      let any = false;
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, m);
        p.setFromMatrixPosition(m).applyMatrix4(o.matrixWorld);
        if (p.y < this.y - 0.5 || p.y > this.y + h + 0.6) continue;
        const [u, v] = this.local(p.x, p.z);
        if (Math.abs(u) > w / 2 + 0.6 || Math.abs(v) > d / 2 + 0.6) continue;
        this.muted.push([o, i, m.clone()]);
        o.setMatrixAt(i, m.makeScale(0, 0, 0));
        any = true;
      }
      if (any) o.instanceMatrix.needsUpdate = true;
    });
    // склеенные постройки и камни (не далёкий фон): если заходят внутрь стен — пока внутри, не рисуются
    const c = [this.world(-w / 2, -d / 2), this.world(w / 2, d / 2), this.world(-w / 2, d / 2), this.world(w / 2, -d / 2)];
    const room = new THREE.Box3(new THREE.Vector3(Math.min(...c.map((q) => q[0])), this.y - 0.3, Math.min(...c.map((q) => q[1]))), new THREE.Vector3(Math.max(...c.map((q) => q[0])), this.y + h + 0.3, Math.max(...c.map((q) => q[1]))));
    const bb = new THREE.Box3();
    const test = (o) => {
      if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || !o.visible || !o.geometry) return;
      const g = o.geometry;
      if (!g.boundingSphere) g.computeBoundingSphere();
      if (g.boundingSphere.radius * o.matrixWorld.getMaxScaleOnAxis() > 12) return; // большие куски (земля, лес) не трогаем: их видно в окно
      if (!g.boundingBox) g.computeBoundingBox();
      bb.copy(g.boundingBox).applyMatrix4(o.matrixWorld);
      if (!bb.intersectsBox(room)) return;
      o.visible = false;
      this.muted.push([o]);
    };
    for (const k of scene.children) {
      if (k === this.group || k.isCamera || k.isLight) continue;
      test(k);
      if (k.isGroup) for (const q of k.children) test(q);
    }
  }
  unmute() {
    for (const [o, i, mm] of this.muted || []) {
      if (i === undefined) {
        o.visible = true;
        continue;
      }
      o.setMatrixAt(i, mm);
      o.instanceMatrix.needsUpdate = true;
    }
    this.muted = [];
  }
  /** Пока внутри: оболочка дома, догрузившаяся уже после входа, тоже прячется (main.js — каждый кадр). */
  keepHidden(env) {
    if (!this.inside || !env) return;
    // россыпь, догрузившаяся уже внутри, — ещё три раза в первые секунды
    this.muteT = (this.muteT || 0) + 1;
    if (this.muteT === 60 || this.muteT === 180 || this.muteT === 420) {
      this.unmute();
      this.mute();
    }
    this.hideShell(env);
  }
  /** Оболочка этого дома (готовая модель и запасной вид) — только та, что стоит здесь, а не одноимённая где-то ещё. */
  hideShell(env) {
    for (const k of this.def.hide)
      for (const o of [...((env.objs && env.objs[k]) || []), ...((env.fallback && env.fallback[k]) || [])]) {
        if (!o || !o.visible) continue;
        if (o.isMesh && o.geometry) {
          if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
          const c = o.geometry.boundingSphere.center.clone().applyMatrix4(o.matrixWorld);
          if (Math.hypot(c.x - this.def.x, c.z - this.def.z) > 30) continue;
        } else if (Math.hypot(o.position.x - this.def.x, o.position.z - this.def.z) > 30) continue;
        o.visible = false;
        this.hidden.push(o);
      }
  }

  build() {
    const d = this.def;
    const r = rng(d.id === 'cabin' ? 62031 : 62077);
    const B = new Batch();
    B.mat = 1;
    const at = (u, v) => this.world(u, v);
    const ry = Math.atan2(d.fu[1], d.fu[0]) * -1; // поворот оси u
    const put = (geo, color, u, y, v, sx, sy, sz, rx = 0, rot = 0, rz = 0, opts = null) => {
      const [x, z] = at(u, v);
      B.add(geo, color, M(x, y, z, sx, sy, sz, rx, ry + rot, rz), opts);
    };
    const Y = d.y;
    const W = d.w / 2;
    const D = d.d / 2;
    const H = d.h;
    if (d.kind === 'logs') this.buildCabin(B, put, r, Y, W, D, H);
    else this.buildHold(B, put, r, Y, W, D, H);
    const m = B.build();
    m.castShadow = true;
    m.receiveShadow = true;
    this.group.add(m);
    // огонь в печи и стекло лампы — светятся сами
    const glow = new THREE.MeshBasicMaterial({ color: '#ffb35c', toneMapped: false });
    for (const [u, y, v, s] of this.glows || []) {
      const [x, z] = at(u, v);
      const g = new THREE.Mesh(G.sph(10, 8), glow);
      g.position.set(x, y, z);
      g.scale.setScalar(s);
      this.group.add(g);
    }
  }

  /** Избушка: стены из брёвен, дощатый пол и потолок с балками, два окна на озеро, печь, стол, лавки, полки, кровать. */
  buildCabin(B, put, r, Y, W, D, H) {
    const log = () => shade(LOG[Math.floor(r() * LOG.length)], (r() - 0.5) * 0.12);
    // пол и потолок
    const n = Math.round((2 * W) / 0.32);
    for (let i = 0; i < n; i++) put(G.plank('z'), shade(BOARD[i % 4], (r() - 0.5) * 0.1), -W + ((i + 0.5) * 2 * W) / n, Y - 0.04, 0, (2 * W) / n - 0.012, 0.08, 2 * D);
    put(G.box(), '#6f4c2c', 0, Y + H + 0.04, 0, 2 * W + 0.4, 0.08, 2 * D + 0.4);
    for (let u = -W + 0.6; u < W; u += 1.3) put(G.box(), '#5e3f24', u, Y + H - 0.1, 0, 0.16, 0.2, 2 * D, 0, 0, 0, { mat: 1 });
    // стены: брёвна по 0,26 м; в фасаде (v = D) — дверь и два окна, в торце — окно
    const LOGH = 0.26;
    const du = this.def.door[0];
    const holes = { front: [[du - 0.5, du + 0.5, 0, 2.0], [-2.6, -1.6, 0.95, 1.75], [1.4, 2.4, 0.95, 1.75]], side: [[-0.55, 0.55, 0.95, 1.75]] };
    const wall = (len, place, cut) => {
      for (let y = 0; y < H; y += LOGH) {
        const yc = y + LOGH / 2;
        // кусками между проёмами
        let segs = [[-len / 2, len / 2]];
        for (const [a, b, y0, y1] of cut) {
          if (yc < y0 || yc > y1) continue;
          segs = segs.flatMap(([s0, s1]) => [[s0, Math.min(s1, a)], [Math.max(s0, b), s1]]).filter(([s0, s1]) => s1 - s0 > 0.05);
        }
        for (const [s0, s1] of segs) place((s0 + s1) / 2, Y + yc, s1 - s0, log());
      }
      // наличники проёмов: заходят в проём на 4 мм — иначе их бок и торец бревна лежат в одной плоскости и мерцают
      for (const [a, b, y0, y1] of cut) {
        for (const e of [a - 0.046, b + 0.046]) place(e, Y + (y0 + y1) / 2, 0.1, '#c9a26b', y1 - y0 + 0.1, 0.06);
        place((a + b) / 2, Y + y1 + 0.05, b - a + 0.2, '#c9a26b', 0.1, 0.06);
        if (y0 > 0) place((a + b) / 2, Y + y0 - 0.05, b - a + 0.2, '#c9a26b', 0.1, 0.06);
      }
    };
    const logGeo = G.cyl(10);
    // фасад и задняя стена: брёвна вдоль u; торцы — вдоль v
    wall(2 * W, (c, y, len, col, hh = 0, th = 0) => (hh ? put(G.box(), col, c, y, D - 0.02, len, hh, 0.2) : put(logGeo, col, c, y, D, LOGH, len, LOGH, 0, 0, Math.PI / 2)), holes.front);
    wall(2 * W, (c, y, len, col, hh = 0) => (hh ? put(G.box(), col, c, y, -D + 0.02, len, hh, 0.2) : put(logGeo, col, c, y, -D, LOGH, len, LOGH, 0, 0, Math.PI / 2)), []);
    wall(2 * D, (c, y, len, col, hh = 0) => (hh ? put(G.box(), col, -W + 0.02, y, c, 0.2, hh, len) : put(logGeo, col, -W, y, c, LOGH, len, LOGH, Math.PI / 2, 0, 0)), holes.side);
    wall(2 * D, (c, y, len, col, hh = 0) => (hh ? put(G.box(), col, W - 0.02, y, c, 0.2, hh, len) : put(logGeo, col, W, y, c, LOGH, len, LOGH, Math.PI / 2, 0, 0)), []);
    // дверь изнутри: тёмные доски на петлях, закрыта
    put(G.box(), '#5b3a22', this.def.door[0], Y + 1.0, D - 0.05, 0.96, 2.0, 0.06);
    put(G.cyl(8), '#2c2c2c', this.def.door[0] + 0.36, Y + 1.0, D - 0.11, 0.05, 0.12, 0.05, Math.PI / 2);
    // печь: кирпичная, с чугунной плитой и трубой в потолок; в топке — огонь
    put(G.box(), '#b5543a', -2.7, Y + 0.6, -1.4, 1.35, 1.2, 1.25, 0, 0, 0, { mat: 2, grad: [0.85, 1.05] });
    put(G.box(), '#2f3136', -2.7, Y + 1.23, -1.4, 1.38, 0.06, 1.28);
    put(G.cyl(12), '#3a3d42', -3.05, Y + 1.85, -1.7, 0.26, 1.25, 0.26);
    put(G.box(), '#1e1b19', -2.7, Y + 0.42, -0.76, 0.5, 0.4, 0.04);
    this.glows = [[-2.7, Y + 0.42, -0.72, 0.16]];
    // чайник на плите
    put(G.sph(12, 8), '#566573', -2.45, Y + 1.36, -1.25, 0.32, 0.24, 0.32);
    // стол у окна, на нём лампа и дневник (находка)
    put(G.box(), '#9b6b3d', 0.1, Y + 0.76, 0, 1.6, 0.07, 1.15);
    for (const [su, sv] of [[-0.68, -0.48], [0.88, -0.48], [-0.68, 0.48], [0.88, 0.48]]) put(G.box(), '#7c5330', 0.1 + su, Y + 0.37, sv, 0.08, 0.74, 0.08);
    put(G.box(), '#8a5e36', 0.1, Y + 0.44, 0.95, 1.4, 0.06, 0.32); // лавка у стола
    put(G.box(), '#7c5330', 0.1, Y + 0.22, 0.95, 1.2, 0.42, 0.06);
    put(G.cyl(10), '#c98b3c', 0.45, Y + 0.84, -0.2, 0.16, 0.12, 0.16); // лампа: основание и стекло
    put(G.cyl(10, 0.8, 1), '#f3e6c4', 0.45, Y + 0.99, -0.2, 0.14, 0.2, 0.14);
    this.glows.push([0.45, Y + 0.99, -0.2, 0.07]);
    put(G.box(), '#5a2c22', -0.1, Y + 0.815, 0.05, 0.34, 0.04, 0.26); // дневник: бордовая обложка
    put(G.box(), '#efe6cf', -0.1, Y + 0.84, 0.05, 0.3, 0.012, 0.22);
    // полки у торца: банки, коробка с блёснами (находка), свёрток сети
    for (const h of [1.0, 1.45]) put(G.box(), '#8a5e36', 2.85, Y + h, -1.55, 1.1, 0.05, 0.36);
    for (let i = 0; i < 4; i++) put(G.cyl(10), ['#c9d8c0', '#e3c48c', '#b8cfd9', '#d9b38c'][i], 2.45 + i * 0.25, Y + 1.13, -1.6, 0.13, 0.22, 0.13);
    put(G.box(), '#b8402e', 2.85, Y + 1.53, -1.55, 0.36, 0.12, 0.24); // жестяная коробка с блёснами
    put(G.box(), '#d9c27a', 2.85, Y + 1.6, -1.55, 0.3, 0.02, 0.18);
    // кровать в углу: рама, матрас, клетчатое одеяло, подушка
    put(G.box(), '#7c5330', 2.88, Y + 0.25, 1.3, 1.05, 0.5, 1.5);
    put(G.box(), '#d8cbb0', 2.88, Y + 0.55, 1.3, 0.95, 0.12, 1.4);
    put(G.box(), '#9c3b30', 2.88, Y + 0.62, 1.15, 0.97, 0.05, 1.0);
    put(G.box(), '#efe8da', 2.88, Y + 0.66, 1.85, 0.6, 0.1, 0.3);
    // бочка с водой у двери и вешалка с ватником
    put(G.cyl(12, 0.92, 1), '#7a5232', -3.0, Y + 0.38, 1.7, 0.6, 0.76, 0.6, 0, 0, 0, { grad: [0.85, 1.05] });
    put(G.box(), '#5b3a22', -1.5, Y + 1.65, D - 0.08, 0.9, 0.06, 0.06);
    put(G.box(), '#4e5d3a', -1.6, Y + 1.25, D - 0.14, 0.5, 0.75, 0.12);
    // на стенах: удочки, рога, лыжи, ружьё на гвоздях нет — только снасти
    for (let i = 0; i < 3; i++) put(G.cyl(6), '#3a2a1c', -2.2 + i * 0.12, Y + 1.55, -D + 0.1, 0.03, 2.1, 0.03, 0, 0, Math.PI / 2 - 0.08);
    put(G.torus(0.25, 12), '#d8d2c4', 1.2, Y + 1.85, -D + 0.08, 0.5, 0.4, 0.5, 0, 0, 0);
    // половик
    put(G.box(), '#6a4f8a', 0.1, Y + 0.005, 0.15, 2.4, 0.01, 1.6, 0, 0, 0, { mat: 0 });
  }

  /** Трюм «Чайки»: рёбра шпангоутов, обшивка, вода по щиколотку, бочки, ящики, колокол на боку, сундук капитана. */
  buildHold(B, put, r, Y, W, D, H) {
    const hull = () => shade(HULL[Math.floor(r() * HULL.length)], (r() - 0.5) * 0.1);
    // пол — доски вдоль корпуса, по краям выгнутая обшивка (стены сходятся к килю)
    const n = Math.round((2 * D) / 0.3);
    for (let i = 0; i < n; i++) put(G.plank('x'), shade(BOARD[i % 4], -0.25 + (r() - 0.5) * 0.1), 0, Y - 0.04, -D + ((i + 0.5) * 2 * D) / n, 2 * W, 0.08, (2 * D) / n - 0.012);
    // борта: доски обшивки, чуть наклонены внутрь; шпангоуты — дугами через 0,9 м
    for (const s of [-1, 1]) {
      for (let y = 0.15; y < H; y += 0.28) put(G.box(), hull(), 0, Y + y, s * (D + 0.05 - (y / H) * 0.25), 2 * W + 0.2, 0.26, 0.08, s * 0.12);
    }
    for (let u = -W + 0.4; u < W; u += 0.9)
      for (const s of [-1, 1]) {
        put(G.box(), '#4a3523', u, Y + H / 2, s * (D - 0.08), 0.16, H, 0.16, s * 0.12);
        put(G.box(), '#4a3523', u, Y + H - 0.08, 0, 0.16, 0.16, 2 * D);
      }
    // палуба над головой — щели, сквозь них свет
    const m = Math.round((2 * W) / 0.34);
    for (let i = 0; i < m; i++) if (i % 7 !== 3) put(G.box(), shade('#5a4330', (r() - 0.5) * 0.1), -W + ((i + 0.5) * 2 * W) / m, Y + H + 0.05, 0, (2 * W) / m - 0.03, 0.08, 2 * D + 0.3);
    // торцы: переборки
    for (const s of [-1, 1]) for (let y = 0.15; y < H; y += 0.28) put(G.box(), hull(), s * (W + 0.05), Y + y, 0, 0.08, 0.26, 2 * D + 0.2);
    // трап к люку (выход) и сам люк над ним
    for (let k = 0; k < 6; k++) put(G.box(), '#7a5a3a', this.def.door[0] - 0.55 + k * 0.03, Y + 0.25 + k * 0.33, this.def.door[1], 0.06, 0.04, 0.6);
    for (const e of [-0.32, 0.32]) put(G.box(), '#6b4a2e', -3.35, Y + 1.0, this.def.door[1] + e, 0.07, 2.1, 0.07, 0, 0, -0.38);
    // бочки и ящики у бортов
    const barrel = (u, v, tip = 0) => {
      put(G.cyl(12, 0.88, 0.88), shade('#7a5232', (r() - 0.5) * 0.12), u, Y + (tip ? 0.32 : 0.42), v, 0.62, 0.84, 0.62, tip ? Math.PI / 2 : 0, r(), 0, { grad: [0.8, 1.05] });
      for (const k of [-0.28, 0.28]) put(G.cyl(12), '#3a3a3a', u, Y + (tip ? 0.32 : 0.42 + k), v + (tip ? k : 0), 0.64, 0.04, 0.64, tip ? Math.PI / 2 : 0, 0, 0);
    };
    barrel(3.0, -1.5);
    barrel(3.4, -0.95);
    barrel(1.0, 1.5, 1);
    for (const [u, v, s] of [[3.2, 1.3, 0.7], [3.35, 1.25, 0.5], [-0.8, -1.55, 0.6]]) put(G.box(), shade('#9a7448', (r() - 0.5) * 0.12), u, Y + s / 2 + (s < 0.6 ? 0.7 : 0), v, s, s, s, 0, r() * 0.4, 0);
    // судовой колокол — упал и лежит на боку у борта (находка)
    put(G.cyl(16, 0.55, 1), '#b8862f', 1.0, Y + 0.26, -1.35, 0.5, 0.48, 0.5, Math.PI / 2 - 0.25, 0.5, 0);
    put(G.torus(0.3, 10), '#8a6424', 1.0, Y + 0.48, -1.2, 0.18, 0.18, 0.18, 0, 0.5, 0);
    // сундук капитана у дальней переборки (находка): окован железом
    put(G.box(), '#5e3a20', 3.25, Y + 0.3, 0.05, 0.7, 0.6, 1.0);
    put(G.cyl(16, 1, 1), '#6a4226', 3.25, Y + 0.6, 0.05, 0.7, 1.0, 0.7, 0, 0, Math.PI / 2);
    for (const e of [-0.32, 0.32]) put(G.box(), '#2f2f33', 3.25, Y + 0.45, 0.05 + e, 0.74, 0.8, 0.05);
    put(G.box(), '#c9a03a', 2.88, Y + 0.48, 0.05, 0.04, 0.12, 0.1);
    // фонарь на крюке под палубой
    put(G.box(), '#2f2f33', 0.2, Y + 1.95, 0.1, 0.03, 0.3, 0.03);
    put(G.cyl(8), '#3c3c40', 0.2, Y + 1.72, 0.1, 0.2, 0.26, 0.2);
    this.glows = [[0.2, Y + 1.72, 0.1, 0.1]];
    // вода по щиколотку: тёмная гладь
    const water = new THREE.Mesh(new THREE.PlaneGeometry(2 * W - 0.3, 2 * D - 0.4), new THREE.MeshStandardMaterial({ color: '#1e3a3c', roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.72 }));
    water.rotation.x = -Math.PI / 2;
    const wg = new THREE.Group();
    const [x, z] = this.world(0, 0);
    wg.position.set(x, Y + 0.06, z);
    wg.rotation.y = -Math.atan2(this.def.fu[1], this.def.fu[0]);
    wg.add(water);
    this.group.add(wg);
  }
}
