// Магазин снастей в лавке: в лавку заходят через дверь в северной стене (план — shopplan.js). В зале на стенах,
// в витринах и в холодильнике лежит весь товар рынка — каждая вещь своей 3D-моделью, у каждой ценник. Посмотрел на
// вещь — подсказка с названием и ценой, E — «витрина в 3D» (inspect.js): вещь крупно перед глазами, её можно
// покрутить и тут же купить.
//
// Чтобы зал не стоил кадру сотни вызовов отрисовки, почти всё неподвижное — мебель, удочки на стойке, садки, леска,
// наживка, эхолоты — ложится в общую склейку лавки (B из scenery.js) и не стоит ничего сверх неё. Отдельно — ценники
// и вывески (одна текстура на все), стёкла витрин, дверь (она открывается) и поплавки, приманки и катушки: их готовые
// модели Tripo склеены в одну сетку с общей маленькой текстурой (грузятся по одной, когда игрок подходит к лавке;
// у каждой своя текстура в 1024 точки — двадцать таких заняли бы в видеокарте полторы сотни мегабайт), а пока не
// пришли — висят заготовки из кода.
import * as THREE from 'three';
import { Batch, G, M, BATCH_MAT_2S } from './batch.js';
import { ITEMS, CATS, fmtCoins } from '../shared/data.js';
import { owns, priceOf } from '../shared/logic.js';
import { BEASTS } from '../shared/beasts.js';
import { itemModel, rodDisplay } from './gear3d.js';
import { ROD_SPEC } from './rodspec.js';
import { MOUNT, mountItemModel } from './gearmodels.js';
import { modelInfo, modelGeometry } from './models.js';
import { loadManifest, gltfLoader } from './hero.js';
import { addEnvMat } from './env.js';
import { shade } from './util.js';
import { beastArt } from './ui.js';
import { DECK_Y } from './terrain.js';
import { SHOP, HALL, DOOR_C, VDOOR, inHall, shopRooms } from './shopplan.js';

const by = DECK_Y;
const FONT = '"Fira Sans Condensed", "Arial Narrow", sans-serif'; // шрифт заголовков игры (public/fonts)
// обшивка зала — под стать лавке снаружи: доски, белёная штукатурка, сруб, бамбук
const ROOM = {
  boards: { wall: '#b07d4f', trim: '#6b4529', ceil: '#9a6c43', mat: 1 },
  plaster: { wall: '#eee3cf', trim: '#7a5a3c', ceil: '#e3d7c2', mat: 0 },
  logs: { wall: '#a8733f', trim: '#5f3d20', ceil: '#8e5f36', mat: 1 },
  bamboo: { wall: '#cdac70', trim: '#7d5a2e', ceil: '#b8955c', mat: 5 }
};
// цвет зелья в банке приманки для чудища
export const BEAST_COL = {
  nessie: '#3fcf8a',
  kraken: '#a46bff',
  whale: '#4cc3ff',
  serpent: '#19c7b4',
  rainbow: '#ff7ac8',
  hozyain: '#d99a2b',
  luna: '#cfd8ff',
  chudo: '#ffb02e'
};
const CAT_NAME = Object.fromEntries(CATS.map((c) => [c.key, c.name]));

// направления лицевой стороны ценника: R — «вправо» для того, кто на него смотрит, вверх — +Y
const FACE = { px: [0, 0, -1], pz: [1, 0, 0], nz: [-1, 0, 0], nx: [0, 0, 1] };
// вещь в руке продавца — чуть крупнее, чем на витрине: её показывают покупателю
const HELD_SIZE = { lure: 0.15, float: 0.2, reel: 0.2, line: 0.14, hook: 0.1, bag: 0.4, tackle: 0.12, beast: 0.2, sonar: 0.24, sonar2: 0.28, lantern: 0.27, belt: 0.34, boat: 0.6 };

// ── текстура ценников и вывесок ──
const AW = 2048;
const AH = 1024;
const GK = 4; // свечение — в четверть размера: оно лишь чуть подсвечивает ценники, мелкие подробности ему не нужны
class Atlas {
  constructor() {
    this.c = document.createElement('canvas');
    this.c.width = AW;
    this.c.height = AH;
    this.g = this.c.getContext('2d');
    this.gc = document.createElement('canvas');
    this.gc.width = AW / GK;
    this.gc.height = AH / GK;
    this.x = 4;
    this.y = 4;
    this.row = 0;
    this.paints = []; // { r, fn } — чем рисуется каждое место (перерисовка, когда пришли шрифты и картинки)
    this.bright = []; // места, что светятся в полную силу (лампочка, свет холодильника, зелья)
    this.tex = new THREE.CanvasTexture(this.c);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.anisotropy = 8;
    this.glow = new THREE.CanvasTexture(this.gc);
    this.glow.colorSpace = THREE.SRGBColorSpace;
  }
  alloc(w, h) {
    if (this.x + w + 4 > AW) {
      this.x = 4;
      this.y += this.row + 4;
      this.row = 0;
    }
    const r = { x: this.x, y: this.y, w, h };
    this.x += w + 4;
    this.row = Math.max(this.row, h);
    if (this.y + h > AH) console.warn('shop atlas full');
    return r;
  }
  /** Место размером w×h, нарисованное fn(g, w, h) (в своих координатах). */
  add(w, h, fn, bright = false) {
    const r = this.alloc(w, h);
    const p = { r, fn };
    this.paints.push(p);
    if (bright) this.bright.push(r);
    this.paint(p);
    return r;
  }
  paint(p) {
    const { g } = this;
    const { r } = p;
    g.save();
    g.beginPath();
    g.rect(r.x, r.y, r.w, r.h);
    g.clip();
    g.clearRect(r.x, r.y, r.w, r.h);
    g.translate(r.x, r.y);
    p.fn(g, r.w, r.h);
    g.restore();
  }
  repaint(r) {
    const p = this.paints.find((q) => q.r === r);
    if (p) this.paint(p);
    this.dirty = true;
  }
  repaintAll() {
    for (const p of this.paints) this.paint(p);
    this.dirty = true;
  }
  /** Свечение: всё — тускло (ценники читаются и в тёмном зале), светящиеся места — в полную силу. */
  flush() {
    const gg = this.gc.getContext('2d');
    gg.clearRect(0, 0, this.gc.width, this.gc.height);
    gg.drawImage(this.c, 0, 0, this.gc.width, this.gc.height);
    gg.fillStyle = 'rgba(0,0,0,0.74)';
    gg.fillRect(0, 0, this.gc.width, this.gc.height);
    for (const r of this.bright) gg.drawImage(this.c, r.x, r.y, r.w, r.h, r.x / GK, r.y / GK, r.w / GK, r.h / GK);
    this.tex.needsUpdate = true;
    this.glow.needsUpdate = true;
    this.dirty = false;
  }
}
const uvOf = (r) => [r.x / AW, 1 - (r.y + r.h) / AH, (r.x + r.w) / AW, 1 - r.y / AH];

/** Плоские картинки (ценники, вывески) и светящиеся тела (лампочка, зелья) — одной сеткой с текстурой атласа. */
class Quads {
  constructor() {
    this.pos = [];
    this.nor = [];
    this.uv = [];
  }
  /** Прямоугольник w×h с серединой в (x, y, z): R — «вправо» (единичный), U — «вверх» (единичный). */
  quad(x, y, z, R, U, w, h, r) {
    const [u0, v0, u1, v1] = uvOf(r);
    const n = new THREE.Vector3(...R).cross(new THREE.Vector3(...U));
    const P = (a, b) => [x + R[0] * a * w + U[0] * b * h, y + R[1] * a * w + U[1] * b * h, z + R[2] * a * w + U[2] * b * h];
    const c = [P(-0.5, -0.5), P(0.5, -0.5), P(0.5, 0.5), P(-0.5, 0.5)];
    const t = [
      [u0, v0],
      [u1, v0],
      [u1, v1],
      [u0, v1]
    ];
    for (const i of [0, 1, 2, 0, 2, 3]) {
      this.pos.push(...c[i]);
      this.nor.push(n.x, n.y, n.z);
      this.uv.push(...t[i]);
    }
  }
  /** Тело (геометрия geo по matrix), целиком одного цвета — середины места r в атласе. */
  solid(geo, matrix, r) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const p = g.attributes.position;
    const nn = g.attributes.normal;
    const nm = new THREE.Matrix3().getNormalMatrix(matrix);
    const v = new THREE.Vector3();
    const [u0, v0, u1, v1] = uvOf(r);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(matrix);
      this.pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(nn, i).applyMatrix3(nm).normalize();
      this.nor.push(v.x, v.y, v.z);
      this.uv.push((u0 + u1) / 2, (v0 + v1) / 2);
    }
  }
  build(material) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.computeBoundingSphere();
    return new THREE.Mesh(g, material);
  }
}

/** Стёкла витрин, дверцы холодильника и банок — одной прозрачной сеткой. */
class Glass {
  constructor() {
    this.pos = [];
    this.nor = [];
  }
  add(geo, matrix) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const p = g.attributes.position;
    const nn = g.attributes.normal;
    const nm = new THREE.Matrix3().getNormalMatrix(matrix);
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(matrix);
      this.pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(nn, i).applyMatrix3(nm).normalize();
      this.nor.push(v.x, v.y, v.z);
    }
  }
  pane(x0, x1, y0, y1, z0, z1) {
    this.add(G.box(), M((x0 + x1) / 2, by + (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0));
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.computeBoundingSphere();
    const m = new THREE.MeshStandardMaterial({ color: '#dff2f6', roughness: 0.05, metalness: 0, transparent: true, opacity: 0.16, depthWrite: false });
    addEnvMat(m, 1.3);
    const mesh = new THREE.Mesh(g, m);
    mesh.renderOrder = 2;
    return mesh;
  }
}

// ── рисунки атласа ──
const font = (w, px, it = true) => `${it ? 'italic ' : ''}${w} ${px}px ${FONT}`;
function fitText(g, s, max, px, w = 800) {
  let k = px;
  g.font = font(w, k);
  while (k > 8 && g.measureText(s).width > max) g.font = font(w, (k -= 2));
  return k;
}
function coinAt(g, x, y, r) {
  g.fillStyle = '#b7862a';
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#f6cd55';
  g.beginPath();
  g.arc(x, y - r * 0.08, r * 0.82, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#fff1b0';
  g.beginPath();
  g.arc(x - r * 0.25, y - r * 0.32, r * 0.22, 0, Math.PI * 2);
  g.fill();
}
/** Что написано на ценнике вещи: цена (за пачку — с числом штук), «ЕСТЬ» / «ВЫБРАНО» или «ДАРОМ». */
function tagState(id, p) {
  const it = ITEMS[id];
  if (id === 'bread') return { k: 'free' };
  if (p && !it.count && owns(p, id)) return { k: it.slot && p.equip[it.slot] === id ? 'eq' : 'own' };
  return { k: 'price', price: priceOf(id), pack: it.cat === 'tackle' && it.pack > 1 ? it.pack : 0 };
}
const stateKey = (s) => s.k + (s.price || '');
function drawTag(g, w, h, s) {
  // бумажный ценник с дыркой под нитку
  const bg = s.k === 'own' ? '#d6f0cf' : s.k === 'eq' ? '#cfe8f8' : s.k === 'free' ? '#fde9b8' : '#fbf3dc';
  g.fillStyle = '#a58b5c';
  g.fillRect(0, 0, w, h);
  g.fillStyle = bg;
  g.fillRect(3, 3, w - 6, h - 6);
  g.fillStyle = 'rgba(60,40,10,0.55)';
  g.beginPath();
  g.arc(h * 0.34, h / 2, h * 0.11, 0, Math.PI * 2);
  g.fill();
  const x0 = h * 0.6;
  g.textBaseline = 'middle';
  g.textAlign = 'center';
  if (s.k === 'own' || s.k === 'eq' || s.k === 'free') {
    const t = s.k === 'own' ? '✓ ЕСТЬ' : s.k === 'eq' ? '✓ ВЫБРАНО' : 'ДАРОМ';
    fitText(g, t, w - x0 - 8, h * 0.7);
    g.fillStyle = s.k === 'own' ? '#256b33' : s.k === 'eq' ? '#1d5f8c' : '#8a5a12';
    g.fillText(t, (x0 + w) / 2, h / 2 + 2);
    return;
  }
  const t = fmtCoins(s.price);
  const pre = s.pack ? `×${s.pack} · ` : '';
  const px = fitText(g, pre + t, w - x0 - h * 0.62 - 10, h * 0.74);
  const tw = g.measureText(pre + t).width;
  const cr = h * 0.25;
  const total = tw + cr * 2 + 6;
  const sx = x0 + (w - x0 - total) / 2;
  g.textAlign = 'left';
  g.fillStyle = '#2a1d10';
  g.fillText(pre + t, sx, h / 2 + px * 0.06);
  coinAt(g, sx + tw + 6 + cr, h / 2, cr);
}
function drawSign(g, w, h, text, kind = 'wood') {
  if (kind === 'beast') {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#2b1446');
    gr.addColorStop(1, '#170a26');
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#c9a24a';
    g.lineWidth = 5;
    g.strokeRect(5, 5, w - 10, h - 10);
    fitText(g, text, w - 40, h * 0.66);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.shadowColor = '#c084fc';
    g.shadowBlur = 18;
    g.fillStyle = '#f3e8ff';
    g.fillText(text, w / 2, h / 2 + 3);
    g.shadowBlur = 0;
    return;
  }
  if (kind === 'fridge') {
    g.fillStyle = '#167a8a';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#1fa3b5';
    g.fillRect(0, 0, w, h * 0.18);
    fitText(g, text, w - 40, h * 0.62);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#f2fbff';
    g.fillText(text, w / 2, h / 2 + 4);
    return;
  }
  g.fillStyle = '#5b3a1e';
  g.fillRect(0, 0, w, h);
  const n = 3;
  for (let i = 0; i < n; i++) {
    g.fillStyle = ['#a86a3a', '#b5763f', '#9c6032'][i];
    g.fillRect(5, 5 + (i * (h - 10)) / n, w - 10, (h - 10) / n - 3);
  }
  fitText(g, text, w - 36, h * 0.7);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = 'rgba(40,20,5,0.55)';
  g.fillText(text, w / 2 + 2, h / 2 + 6);
  g.fillStyle = '#fff4d6';
  g.fillText(text, w / 2, h / 2 + 3);
}
/** Картонка, на которой висит приманка или поплавок: полоса с разделом, название, место под вещь, ценник. */
function drawCard(g, w, h, it, s, col) {
  g.fillStyle = '#e9e3d6';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#fbfaf6';
  g.fillRect(3, 3, w - 6, h - 6);
  g.fillStyle = col;
  g.fillRect(3, 3, w - 6, h * 0.2);
  g.fillStyle = 'rgba(0,0,0,0.6)';
  const hw = w * 0.22;
  g.beginPath();
  g.roundRect(w / 2 - hw / 2, h * 0.045, hw, h * 0.06, h * 0.03);
  g.fill();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  fitText(g, it.name.toUpperCase(), w - 16, h * 0.085, 800);
  g.fillStyle = '#ffffff';
  g.fillText(it.name.toUpperCase(), w / 2, h * 0.155);
  const gr = g.createRadialGradient(w / 2, h * 0.52, 4, w / 2, h * 0.52, w * 0.5);
  gr.addColorStop(0, '#ffffff');
  gr.addColorStop(1, '#eef2f5');
  g.fillStyle = gr;
  g.fillRect(8, h * 0.23, w - 16, h * 0.56);
  // ценник внизу
  g.save();
  g.translate(8, h * 0.81);
  drawTag(g, w - 16, h * 0.16, s);
  g.restore();
}
function drawPeg(g, w, h) {
  g.fillStyle = '#c7a477';
  g.fillRect(0, 0, w, h);
  const st = 12;
  for (let y = st / 2; y < h; y += st)
    for (let x = st / 2; x < w; x += st) {
      g.fillStyle = 'rgba(40,24,10,0.62)';
      g.beginPath();
      g.arc(x, y, 2.3, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = 'rgba(255,240,210,0.22)';
      g.fillRect(x - 2, y + 2.2, 4, 1);
    }
}

export class ShopRoom {
  constructor(scene, S) {
    this.scene = scene;
    this.S = S;
    this.slots = []; // { id, cat, box: Box3, c: Vector3 } — по ним ищем, на что смотрит игрок
    this.tags = []; // { id, r } — ценники в атласе (перерисовываются, когда вещь куплена или выбрана)
    this.lazy = []; // готовые модели: создаются, когда игрок подходит
    this.models = new THREE.Group(); // зал, стёкла и вещи: рисуются, когда в зал видно (update); при загрузке — видны, чтобы их шейдеры собрались за заставкой
    scene.add(this.models);
    this.loading = false;
    this.door = { a: 0, want: 0, open: false };
    this.vdoor = { a: 0, open: false }; // служебная дверь в перегородке: открывается перед продавцом
    this.vendorAt = null; // где продавец (main.js): подошёл к служебной двери — она открывается
    this.hiId = null;
    // Материал общей сетки готовых снастей (loadGear) — заранее, с текстурами-заглушками 1×1: невидимая заготовка с ним
    // лежит в зале, и его шейдер собирается за заставкой со всей сценой. Модели приходят позже и меняют только
    // картинки текстур — новой сборки шейдера (рывка) посреди игры нет.
    const blank = (col) => {
      const c = document.createElement('canvas');
      c.width = c.height = 1;
      const g = c.getContext('2d');
      g.fillStyle = col;
      g.fillRect(0, 0, 1, 1);
      return c;
    };
    const ct = new THREE.CanvasTexture(blank('#8a8a8a'));
    ct.colorSpace = THREE.SRGBColorSpace;
    ct.flipY = false;
    ct.anisotropy = 4;
    const mt = new THREE.CanvasTexture(blank('rgb(255,180,0)'));
    mt.flipY = false;
    this.gearMat = new THREE.MeshStandardMaterial({ map: ct, roughnessMap: mt, metalnessMap: mt, roughness: 1, metalness: 0.85 });
    addEnvMat(this.gearMat, 0.8);
    const pre = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, 0.01), this.gearMat);
    pre.receiveShadow = true;
    pre.visible = false;
    this.models.add(pre);
  }

  // ───── постройка ─────
  build(OUT, lights, r) {
    const S = this.S;
    const P = ROOM[S.kind] || ROOM.boards;
    const A = (this.atlas = new Atlas());
    const Q = (this.quads = new Quads());
    const GL = new Glass();
    // Зал — своей склейкой (B): её рисуем, только когда в зал видно (изнутри или в открытую дверь), и тени она не
    // отбрасывает — над ней крыша. В общую склейку лавки (OUT) — только то, что видно снаружи: дверная коробка, порог,
    // доска под вывеской, перегородка со стороны продавца (её видно в окно прилавка).
    const B = new Batch();
    B.auto = true;
    const box = (x0, x1, y0, y1, z0, z1, c, o = null) => B.add(G.box(), c, M((x0 + x1) / 2, by + (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0), o);
    const obox = (x0, x1, y0, y1, z0, z1, c, o = null) =>
      OUT.add(G.box(), c, M((x0 + x1) / 2, by + (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0), o);
    const wood = P.mat ? { mat: P.mat } : null;
    const Hc = HALL.h;
    const D = SHOP.door;
    // ── обшивка: доски на стенах зала, плинтус, потолок с балками ──
    const boardsZ = (x0, x1, z0, z1, y0, y1, c) => {
      if (!P.mat) return box(x0, x1, y0, y1, z0, z1, c);
      const n = Math.max(1, Math.round((z1 - z0) / 0.17));
      for (let i = 0; i < n; i++)
        box(x0, x1, y0, y1, z0 + ((z1 - z0) * i) / n + 0.004, z0 + ((z1 - z0) * (i + 1)) / n - 0.004, shade(c, (r() - 0.5) * 0.12), wood);
    };
    const boardsX = (x0, x1, z0, z1, y0, y1, c) => {
      if (!P.mat) return box(x0, x1, y0, y1, z0, z1, c);
      const n = Math.max(1, Math.round((x1 - x0) / 0.17));
      for (let i = 0; i < n; i++)
        box(x0 + ((x1 - x0) * i) / n + 0.004, x0 + ((x1 - x0) * (i + 1)) / n - 0.004, y0, y1, z0, z1, shade(c, (r() - 0.5) * 0.12), wood);
    };
    boardsZ(HALL.x0 - 0.03, HALL.x0, HALL.z0, HALL.z1, 0, Hc, P.wall); // запад
    boardsX(HALL.x0, HALL.x1, HALL.z1, HALL.z1 + 0.03, 0, Hc, P.wall); // юг
    boardsX(HALL.x0, D.x0 - 0.07, HALL.z0 - 0.03, HALL.z0, 0, Hc, P.wall); // север: у двери, над ней и восточнее
    boardsX(D.x0 - 0.07, D.x1 + 0.07, HALL.z0 - 0.03, HALL.z0, D.h + 0.08, Hc, P.wall);
    boardsX(D.x1 + 0.07, HALL.x1, HALL.z0 - 0.03, HALL.z0, 0, Hc, P.wall);
    // перегородка продавца: обшивка в зал, сердцевина и прежние доски со стороны продавца (их видно в окно прилавка);
    // в ней — служебная дверь (VDOOR): через неё продавец выходит в зал показать товар
    const V = VDOOR;
    const vo = 0.06; // ширина наличника
    boardsZ(HALL.x1, HALL.x1 + 0.03, HALL.z0, V.z0 - vo, 0, Hc, P.wall);
    boardsZ(HALL.x1, HALL.x1 + 0.03, V.z1 + vo, HALL.z1, 0, Hc, P.wall);
    boardsZ(HALL.x1, HALL.x1 + 0.03, V.z0 - vo, V.z1 + vo, V.h + 0.07, Hc, P.wall);
    for (const [z0, z1, y0] of [
      [SHOP.z0, V.z0, 0],
      [V.z1, SHOP.z1, 0],
      [V.z0, V.z1, V.h]
    ])
      obox(HALL.x1 + 0.03, HALL.x1 + 0.12, y0, Hc + 0.04, z0, z1, '#5a3c24');
    for (let i = 0; i < 14; i++) {
      const z0 = SHOP.z0 + 0.12 + i * 0.34;
      const z1 = z0 + 0.32;
      const c = shade('#7b5433', (r() - 0.5) * 0.16);
      if (z1 <= V.z0 - vo || z0 >= V.z1 + vo) obox(HALL.x1 + 0.12, HALL.x1 + 0.15, 0, Hc, z0, z1, c);
      else {
        // доска у проёма: обрезана наличником, над дверью — короткая
        if (z0 < V.z0 - vo) obox(HALL.x1 + 0.12, HALL.x1 + 0.15, 0, Hc, z0, V.z0 - vo, c);
        if (z1 > V.z1 + vo) obox(HALL.x1 + 0.12, HALL.x1 + 0.15, 0, Hc, V.z1 + vo, z1, c);
        obox(HALL.x1 + 0.12, HALL.x1 + 0.15, V.h + 0.07, Hc, Math.max(z0, V.z0 - vo), Math.min(z1, V.z1 + vo), c);
      }
    }
    // наличники с обеих сторон, порожек
    for (const [x0, x1, o] of [
      [HALL.x1 - 0.025, HALL.x1, box],
      [HALL.x1 + 0.15, HALL.x1 + 0.175, obox]
    ]) {
      o(x0, x1, 0, V.h + 0.07, V.z0 - vo, V.z0, P.trim, { mat: 1 });
      o(x0, x1, 0, V.h + 0.07, V.z1, V.z1 + vo, P.trim, { mat: 1 });
      o(x0, x1, V.h, V.h + 0.07, V.z0, V.z1, P.trim, { mat: 1 });
    }
    obox(HALL.x1 - 0.02, HALL.x1 + 0.17, 0, 0.02, V.z0, V.z1, '#4a3220', { mat: 1 });
    // откосы проёма
    obox(HALL.x1, HALL.x1 + 0.15, 0, V.h, V.z0, V.z0 + 0.01, '#5a3c24');
    obox(HALL.x1, HALL.x1 + 0.15, 0, V.h, V.z1 - 0.01, V.z1, '#5a3c24');
    obox(HALL.x1, HALL.x1 + 0.15, V.h - 0.01, V.h, V.z0, V.z1, '#5a3c24');
    this.buildVendorDoor(P);
    // плинтус
    box(HALL.x0, HALL.x0 + 0.02, 0, 0.1, HALL.z0, HALL.z1, P.trim);
    box(HALL.x0, HALL.x1, 0, 0.1, HALL.z1 - 0.02, HALL.z1, P.trim);
    box(HALL.x1 - 0.02, HALL.x1, 0, 0.1, HALL.z0, V.z0 - vo, P.trim);
    box(HALL.x1 - 0.02, HALL.x1, 0, 0.1, V.z1 + vo, HALL.z1, P.trim);
    // потолок: доски поперёк и две балки
    const nC = 18;
    for (let i = 0; i < nC; i++)
      box(
        HALL.x0,
        HALL.x1,
        Hc,
        Hc + 0.04,
        HALL.z0 + ((HALL.z1 - HALL.z0) * i) / nC,
        HALL.z0 + ((HALL.z1 - HALL.z0) * (i + 1)) / nC - 0.006,
        shade(P.ceil, (r() - 0.5) * 0.1),
        { mat: 1 }
      );
    for (const z of [11.95, 13.85]) box(HALL.x0, HALL.x1, Hc - 0.13, Hc, z - 0.07, z + 0.07, P.trim, { mat: 1 });
    // ── дверь: коробка, порог, полотно (открывается внутрь, к западной стене), колокольчик ──
    const of = { boards: 0.1, plaster: 0.1, logs: 0.17, bamboo: 0.14 }[S.kind] || 0.1;
    const frame = S.trim;
    // коробка заходит в проём на сантиметр: торцы стены (и низ стены над дверью) — внутри неё, а не в одной плоскости
    // с ней (там они мерцали полосами — стена сквозь синий косяк)
    obox(D.x0 - 0.08, D.x0 + 0.012, 0, D.h, SHOP.z0 - of - 0.01, HALL.z0 + 0.01, frame);
    obox(D.x1 - 0.012, D.x1 + 0.08, 0, D.h, SHOP.z0 - of - 0.01, HALL.z0 + 0.01, frame);
    obox(D.x0 - 0.08, D.x1 + 0.08, D.h - 0.012, D.h + 0.09, SHOP.z0 - of - 0.01, HALL.z0 + 0.01, frame);
    obox(D.x0, D.x1, 0, 0.025, SHOP.z0 - of - 0.03, HALL.z0, '#4a3220', { mat: 1 });
    this.buildDoor(S);
    B.add(G.cone(10), '#c9a24a', M(D.x0 + 0.3, by + D.h - 0.08, HALL.z0 + 0.06, 0.07, 0.08, 0.07));
    B.add(G.box(), '#2b2f36', M(D.x0 + 0.3, by + D.h - 0.01, HALL.z0 + 0.03, 0.012, 0.06, 0.03));
    // вывеска «СНАСТИ» над дверью снаружи
    const sR = A.add(512, 128, (g, w, h) => drawSign(g, w, h, 'СНАСТИ'));
    Q.quad((D.x0 + D.x1) / 2, by + D.h + 0.32, SHOP.z0 - of - 0.02, FACE.nz, [0, 1, 0], 1.25, 0.31, sR);
    obox(D.x0 - 0.04, D.x1 + 0.04, D.h + 0.15, D.h + 0.49, SHOP.z0 - of - 0.015, SHOP.z0 - of + 0.01, '#5b3a1e');
    // коврик у двери и половик посередине зала
    box(-12.15, -11.25, 0, 0.012, 10.62, 11.2, '#5d4a3a', { mat: 5 });
    box(-11.8, -10.05, 0, 0.01, 12.05, 13.95, '#7c2f2a', { mat: 5 });
    box(-11.68, -10.17, 0.0, 0.012, 12.17, 13.83, '#a8443a', { mat: 5 });
    // ── лампа под потолком ──
    const LX = -10.8;
    const LZ = 12.95;
    B.add(G.cyl(6), '#2b2f36', M(LX, by + Hc - 0.17, LZ, 0.012, 0.34, 0.012));
    B.add(G.cone(14), S.kind === 'plaster' ? S.trim : '#2f6f6a', M(LX, by + Hc - 0.4, LZ, 0.36, 0.16, 0.36));
    const bulbR = A.add(16, 16, (g, w, h) => ((g.fillStyle = '#fff1c4'), g.fillRect(0, 0, w, h)), true);
    Q.solid(G.sph(10, 8), M(LX, by + Hc - 0.49, LZ, 0.11, 0.11, 0.11), bulbR);
    // в лампочке, под абажуром (см. лампу продавца). Свет — в зале (lights.js, этап 58): наружу — только в дверь
    // и в служебную дверь к продавцу, насколько они открыты
    this.lamp = lights.add(LX, by + Hc - 0.46, LZ, '#ffd9a3', 7, 1.6, 6, shopRooms(by, () => this.door.a, () => this.vdoor.a).hall);

    // ── запад: щит с приманками и поплавками, под ним полка садков ──
    const pz0 = 11.85;
    const pz1 = 14.8;
    box(HALL.x0, HALL.x0 + 0.02, 0.85, 2.2, pz0, pz1, '#b8956a');
    for (const [y0, y1] of [
      [0.82, 0.86],
      [2.19, 2.23]
    ])
      box(HALL.x0, HALL.x0 + 0.045, y0, y1, pz0 - 0.03, pz1 + 0.03, P.trim);
    for (const z of [pz0 - 0.03, pz1]) box(HALL.x0, HALL.x0 + 0.045, 0.82, 2.23, z, z + 0.03, P.trim);
    const pegR = A.add(512, 236, drawPeg);
    Q.quad(HALL.x0 + 0.021, by + 1.525, (pz0 + pz1) / 2, FACE.px, [0, 1, 0], pz1 - pz0, 1.35, pegR);
    const hdr = A.add(512, 80, (g, w, h) => drawSign(g, w, h, 'ПРИМАНКИ · ПОПЛАВКИ'));
    Q.quad(HALL.x0 + 0.05, by + 2.36, (pz0 + pz1) / 2, FACE.px, [0, 1, 0], 2.0, 0.31, hdr);
    box(HALL.x0, HALL.x0 + 0.04, 2.19, 2.53, (pz0 + pz1) / 2 - 1.02, (pz0 + pz1) / 2 + 1.02, '#5b3a1e');
    const hang = (list, y, cw, ch, size, col) =>
      list.forEach((id, i) => {
        const z = pz1 - ((pz1 - pz0) * (i + 0.5)) / list.length; // дешёвое — слева
        const it = ITEMS[id];
        const s = tagState(id, null);
        const cr = A.add(120, Math.round((120 * ch) / cw), (g, w, h) => drawCard(g, w, h, it, s, col));
        Q.quad(HALL.x0 + 0.03, by + y, z, FACE.px, [0, 1, 0], cw, ch, cr);
        this.tags.push({ id, r: cr, card: { it, col } });
        B.add(G.cyl(6), '#cfd6de', M(HALL.x0 + 0.06, by + y + ch / 2 - 0.02, z, 0.008, 0.08, 0.008, 0, 0, Math.PI / 2));
        this.lazyItem(id, HALL.x0 + 0.1, by + y + 0.005, z, size, Math.PI / 2);
      });
    hang(
      CATS.find((c) => c.key === 'lure').items.map((i) => i.id),
      1.9,
      0.15,
      0.21,
      0.12,
      '#d1452f'
    );
    hang(
      CATS.find((c) => c.key === 'float').items.map((i) => i.id),
      1.31,
      0.15,
      0.27,
      0.16,
      '#2f6fb0'
    );
    // полка садков
    box(HALL.x0, HALL.x0 + 0.42, 0.28, 0.31, pz0, pz1, P.trim, { mat: 1 });
    box(HALL.x0 + 0.39, HALL.x0 + 0.42, 0.0, 0.28, pz0, pz1, shade(P.trim, -0.1), { mat: 1 });
    const bags = CATS.find((c) => c.key === 'bag').items.map((i) => i.id);
    bags.forEach((id, i) => {
      const z = pz1 - ((pz1 - pz0) * (i + 0.5)) / bags.length;
      this.bake(B, id, HALL.x0 + 0.2, by + 0.31, z, 0.34, Math.PI / 2, true);
      this.tag(id, HALL.x0 + 0.425, by + 0.19, z, FACE.px, 0.12, 0.052);
    });

    // ── юг: стойка с удочками ──
    const rods = CATS.find((c) => c.key === 'rod').items.map((i) => i.id);
    const rx0 = -12.4;
    const rx1 = -9.38;
    box(rx0, rx1, 0, 0.09, 14.85, 15.2, P.trim, { mat: 1 });
    box(rx0, rx1, 1.5, 1.58, 15.1, HALL.z1, P.trim, { mat: 1 });
    const sgR = A.add(400, 80, (g, w, h) => drawSign(g, w, h, 'УДОЧКИ'));
    Q.quad((rx0 + rx1) / 2, by + 2.42, HALL.z1 - 0.025, FACE.nz, [0, 1, 0], 1.2, 0.24, sgR);
    box((rx0 + rx1) / 2 - 0.62, (rx0 + rx1) / 2 + 0.62, 2.29, 2.55, HALL.z1 - 0.02, HALL.z1, '#5b3a1e');
    rods.forEach((id, i) => {
      const x = -9.46 - i * 0.31; // лицом к стойке дешёвые — слева
      const spec = ROD_SPEC[id] || null;
      const butt = spec ? spec.butt * 0.86 : -0.285;
      const y = by + 0.075 - butt;
      const mx = M(x, y, 14.99 + 0.053 * -butt, 1, 1, 1, -0.053, Math.PI, 0);
      rodDisplay(B, id, mx);
      B.add(G.cyl(10), '#1a120c', M(x, by + 0.092, 14.99, 0.07, 0.006, 0.07));
      B.add(G.box(), '#cfd6de', M(x, by + 1.54, 15.08, 0.035, 0.05, 0.03));
      this.tag(id, x - 0.085, by + 1.43, 15.085, FACE.nz, 0.12, 0.055);
      const tip = spec ? spec.tip : 1.98;
      this.slot(id, new THREE.Box3(new THREE.Vector3(x - 0.075, by + 0.25, 14.86), new THREE.Vector3(x + 0.075, Math.min(by + Hc - 0.05, y + tip), 15.2)));
    });

    // ── север: стеклянный прилавок с катушками и крючками, полки с леской и эхолотами ──
    const cx0 = -10.9;
    const cx1 = HALL.x1 - 0.03;
    const cz0 = HALL.z0;
    const cz1 = 11.12;
    box(cx0, cx1, 0, 0.5, cz0, cz1, P.trim, { mat: 1 });
    box(cx0 - 0.01, cx1, 0.0, 0.08, cz1 - 0.02, cz1 + 0.01, shade(P.trim, -0.25));
    box(cx0 + 0.02, cx1 - 0.02, 0.5, 0.52, cz0 + 0.02, cz1 - 0.02, '#22304c');
    const brass = '#c9a65a';
    for (const [x0, x1, y0, y1, z0, z1] of [
      [cx0, cx1, 0.94, 0.96, cz1 - 0.015, cz1 + 0.005],
      [cx0, cx1, 0.5, 0.52, cz1 - 0.015, cz1 + 0.005],
      [cx0, cx0 + 0.02, 0.5, 0.96, cz1 - 0.015, cz1 + 0.005],
      [cx1 - 0.02, cx1, 0.5, 0.96, cz1 - 0.015, cz1 + 0.005],
      [cx0, cx0 + 0.02, 0.94, 0.96, cz0, cz1],
      [cx1 - 0.02, cx1, 0.94, 0.96, cz0, cz1]
    ])
      box(x0, x1, y0, y1, z0, z1, brass);
    GL.pane(cx0 + 0.02, cx1 - 0.02, 0.52, 0.94, cz1 - 0.008, cz1 - 0.002);
    GL.pane(cx0 + 0.02, cx1 - 0.02, 0.945, 0.952, cz0 + 0.01, cz1 - 0.01);
    GL.pane(cx0 + 0.002, cx0 + 0.008, 0.52, 0.94, cz0 + 0.01, cz1 - 0.01);
    GL.pane(cx1 - 0.008, cx1 - 0.002, 0.52, 0.94, cz0 + 0.01, cz1 - 0.01);
    const reels = CATS.find((c) => c.key === 'reel').items.map((i) => i.id);
    reels.forEach((id, i) => {
      const x = -10.72 + i * 0.3;
      B.add(G.cyl(14), '#151b29', M(x, by + 0.535, 10.76, 0.09, 0.03, 0.09));
      this.lazyItem(id, x, by + 0.635, 10.76, 0.17, 0.25);
      this.tag(id, x, by + 0.535, 10.93, null, 0.11, 0.05, [
        [1, 0, 0],
        [0, 0.64, -0.77]
      ]);
    });
    const hooks = CATS.find((c) => c.key === 'hook').items.map((i) => i.id);
    hooks.forEach((id, i) => {
      const x = -10.57 + i * 0.3;
      B.add(G.box(), '#f1ece2', M(x, by + 0.56, 10.98, 0.1, 0.075, 0.005, -0.7, 0, 0));
      this.bake(B, id, x, by + 0.6, 11.0, 0.07, 0, false);
      this.tag(id, x, by + 0.525, 11.06, null, 0.1, 0.045, [
        [1, 0, 0],
        [0, 0.64, -0.77]
      ]);
    });
    // полки над прилавком
    const shelf = (y, d) => {
      box(cx0, cx1, y - 0.03, y, HALL.z0, HALL.z0 + d, P.trim, { mat: 1 });
      for (const x of [cx0 + 0.15, cx1 - 0.15]) box(x - 0.015, x + 0.015, y - 0.2, y - 0.03, HALL.z0, HALL.z0 + 0.03 + d * 0.6, shade(P.trim, -0.2));
    };
    shelf(1.41, 0.3);
    shelf(1.89, 0.36);
    const lines = CATS.find((c) => c.key === 'line').items.map((i) => i.id);
    lines.forEach((id, i) => {
      const x = -10.72 + i * 0.3;
      this.bake(B, id, x, by + 1.41, HALL.z0 + 0.15, 0.12, 0.2, true);
      this.tag(id, x, by + 1.345, HALL.z0 + 0.305, FACE.pz, 0.12, 0.05);
    });
    [
      ['sonar', -10.5, 0.2],
      ['sonar2', -9.85, 0.25],
      ['lantern', -9.18, 0.24]
    ].forEach(([id, x, s]) => {
      this.bake(B, id, x, by + 1.89, HALL.z0 + 0.18, s, 0.15, true);
      this.tag(id, x, by + 1.825, HALL.z0 + 0.365, FACE.pz, 0.12, 0.05);
    });
    const ktR = A.add(512, 80, (g, w, h) => drawSign(g, w, h, 'КАТУШКИ · ЛЕСКА · ЭХОЛОТЫ'));
    Q.quad((cx0 + cx1) / 2, by + 2.34, HALL.z0 + 0.025, FACE.pz, [0, 1, 0], 1.75, 0.27, ktR);
    box((cx0 + cx1) / 2 - 0.9, (cx0 + cx1) / 2 + 0.9, 2.19, 2.49, HALL.z0, HALL.z0 + 0.02, '#5b3a1e');

    // ── восток (перегородка): шкаф «для чудищ», бочка с подсачеками, холодильник с наживкой ──
    const X = HALL.x1;
    // шкаф
    const kz0 = 11.25;
    const kz1 = 12.45;
    const kx = X - 0.42;
    const dark = '#3a2418';
    box(kx, X, 0, 0.13, kz0, kz1, dark, { mat: 1 });
    box(kx, X, 1.97, 2.02, kz0, kz1, dark, { mat: 1 });
    // боковины — на 5 мм шире и выше остального: иначе торцы дна, крыши, задника и золотых планок в одной плоскости
    // с ними и мерцают
    for (const z of [kz0 - 0.005, kz1 - 0.03]) box(kx - 0.004, X, 0, 2.025, z, z + 0.035, dark, { mat: 1 });
    box(X - 0.02, X, 0.13, 1.97, kz0, kz1, '#2a1838');
    for (const y of [0.6, 1.1, 1.6]) box(kx + 0.02, X - 0.02, y, y + 0.03, kz0 + 0.03, kz1 - 0.03, dark, { mat: 1 });
    for (const [y0, y1] of [
      [0.13, 0.16],
      [1.94, 1.97]
    ])
      box(kx - 0.012, kx + 0.008, y0, y1, kz0, kz1, '#c9a24a');
    // стойки — между верхней и нижней планками, не заходя на них: на стыке их лицевые грани легли бы одна на другую
    // и мерцали бы уголком (проверка мерцания глубины, этап 52)
    for (const z of [kz0, (kz0 + kz1) / 2 - 0.012, kz1 - 0.024]) box(kx - 0.012, kx + 0.008, 0.16, 1.94, z, z + 0.024, '#c9a24a');
    GL.pane(kx - 0.006, kx, 0.16, 1.94, kz0 + 0.03, kz1 - 0.03);
    const bkR = A.add(420, 80, (g, w, h) => drawSign(g, w, h, 'ДЛЯ ЧУДИЩ', 'beast'), true);
    Q.quad(kx - 0.015, by + 2.13, (kz0 + kz1) / 2, FACE.nx, [0, 1, 0], 1.1, 0.21, bkR);
    const beasts = CATS.find((c) => c.key === 'beast').items.map((i) => i.id);
    const rows = [
      [1.63, 3],
      [1.13, 3],
      [0.63, 2]
    ];
    let bi = 0;
    for (const [y, n] of rows)
      for (let k = 0; k < n; k++) {
        const id = beasts[bi++];
        if (!id) continue;
        const z = n === 3 ? 11.5 + k * 0.35 : 11.65 + k * 0.4;
        this.jar(B, GL, id, X - 0.2, by + y, z);
      }
    // бочка с подсачеками и багром, над ней — пояс на крюке
    const bxc = X - 0.29;
    const bzc = 13.6; // между служебной дверью и холодильником
    B.add(G.cyl(16, 0.9, 0.9), '#8a5a32', M(bxc, by + 0.31, bzc, 0.5, 0.62, 0.5), { mat: 1, grad: [0.75, 1.05] });
    B.add(G.cyl(16), '#6e4426', M(bxc, by + 0.31, bzc, 0.47, 0.42, 0.47), { mat: 1 });
    for (const y of [0.08, 0.52]) B.add(G.torus(0.08, 18), '#3b3b40', M(bxc, by + y, bzc, 0.46, 0.46, 0.46, Math.PI / 2, 0, 0));
    B.add(G.cyl(16), '#24180e', M(bxc, by + 0.6, bzc, 0.42, 0.01, 0.42));
    this.standing(B, 'net', bxc - 0.06, bzc - 0.11, 0.16, -0.14, 1.25, '#22d3ee', 0.2);
    this.standing(B, 'bignet', bxc + 0.05, bzc + 0.02, -0.1, 0.06, 1.45, '#f6c54a', 0.26);
    this.standing(B, 'gaff', bxc - 0.03, bzc + 0.12, 0.12, 0.2, 1.42, null, 0);
    this.tag('net', bxc - 0.27, by + 0.68, bzc - 0.12, FACE.nx, 0.11, 0.05);
    this.tag('bignet', bxc - 0.25, by + 0.74, bzc + 0.02, FACE.nx, 0.11, 0.05);
    this.tag('gaff', bxc - 0.27, by + 0.68, bzc + 0.16, FACE.nx, 0.11, 0.05);
    // пояс — повыше, над обручами подсачеков (бочка теперь прямо под ним)
    B.add(G.cyl(6), '#cfd6de', M(X - 0.04, by + 2.08, 13.66, 0.012, 0.08, 0.012, 0, 0, Math.PI / 2));
    this.bake(B, 'belt', X - 0.12, by + 1.9, 13.66, 0.3, -Math.PI / 2, false);
    this.tag('belt', X - 0.06, by + 1.68, 13.66, FACE.nx, 0.11, 0.05);
    // холодильник с наживкой
    const fz0 = 13.9;
    const fz1 = 15.05;
    const fx = X - 0.6;
    const wht = '#e9eff2';
    box(fx, X, 0, 0.1, fz0, fz1, '#9aa6ae');
    box(fx, X, 1.7, 1.95, fz0, fz1, wht);
    for (const z of [fz0 - 0.005, fz1 - 0.041]) box(fx - 0.004, X, 0, 1.955, z, z + 0.046, wht); // боковины чуть шире: см. шкаф
    for (const y of [0.1, 0.44, 0.84, 1.24]) box(fx + 0.03, X - 0.03, y, y + 0.015, fz0 + 0.04, fz1 - 0.04, '#cdd6dc');
    for (const [y0, y1] of [
      [0.1, 0.14],
      [1.66, 1.7]
    ])
      box(fx - 0.015, fx + 0.01, y0, y1, fz0, fz1, wht);
    for (const z of [fz0, fz1 - 0.04]) box(fx - 0.015, fx + 0.01, 0.14, 1.66, z, z + 0.04, wht); // между планками, как у шкафа
    box(fx - 0.03, fx - 0.012, 0.7, 1.2, fz1 - 0.13, fz1 - 0.1, '#8b97a1');
    GL.pane(fx - 0.006, fx, 0.14, 1.66, fz0 + 0.04, fz1 - 0.04);
    const lightR = A.add(
      32,
      64,
      (g, w, h) => {
        const gr = g.createLinearGradient(0, 0, 0, h);
        gr.addColorStop(0, '#ffffff');
        gr.addColorStop(1, '#dff4ff');
        g.fillStyle = gr;
        g.fillRect(0, 0, w, h);
      },
      true
    );
    Q.quad(X - 0.022, by + 0.9, (fz0 + fz1) / 2, FACE.nx, [0, 1, 0], fz1 - fz0 - 0.09, 1.55, lightR);
    const frR = A.add(420, 90, (g, w, h) => drawSign(g, w, h, 'НАЖИВКА', 'fridge'), true);
    Q.quad(fx - 0.004, by + 1.825, (fz0 + fz1) / 2, FACE.nx, [0, 1, 0], fz1 - fz0 - 0.1, 0.22, frR);
    const baits = ['squid', 'crab', 'shrimp', 'live', 'corn', 'bloodworm', 'fly', 'bread', 'worm', 'maggot'];
    const lv = [
      [0.115, 2],
      [0.455, 2],
      [0.855, 3],
      [1.255, 3]
    ];
    let fi = 0;
    for (const [y, n] of lv)
      for (let k = 0; k < n; k++) {
        const id = baits[fi++];
        const z = n === 3 ? 14.13 + k * 0.345 : 14.3 + k * 0.45;
        this.bait(B, id, X - 0.3, by + y, z);
        this.tag(id, fx + 0.035, by + y - 0.012, z, FACE.nx, 0.11, 0.045);
      }
    // своя лодка — модель на холодильнике
    this.bake(B, 'boat', X - 0.3, by + 1.95, (fz0 + fz1) / 2, 0.62, -Math.PI / 2, true);
    this.tag('boat', fx - 0.005, by + 1.995, fz1 - 0.2, FACE.nx, 0.11, 0.05);

    // ── сетки ──
    this.buildFallback();
    this.interior = B.build(undefined, false); // зал под крышей: тени от него не видно
    this.models.add(this.interior);
    this.glass = GL.build();
    this.models.add(this.glass);
    const tm = new THREE.MeshStandardMaterial({ map: A.tex, emissiveMap: A.glow, emissive: '#ffffff', emissiveIntensity: 1, roughness: 0.82, metalness: 0 });
    this.tagMesh = Q.build(tm);
    this.tagMesh.receiveShadow = true;
    this.scene.add(this.tagMesh);
    A.flush();
    // шрифт вывесок и ценников приходит не сразу (холст сам его не грузит) — просим его и перерисовываем
    if (document.fonts && document.fonts.load)
      Promise.all(['800', '600'].map((w) => document.fonts.load(`italic ${w} 40px "Fira Sans Condensed"`, 'УДОЧКИ 0123456789 SNASTI')))
        .catch(() => null)
        .then(() => {
          A.repaintAll();
          A.flush();
        });
    this.hi = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.MeshBasicMaterial({ color: '#ffe8a3', transparent: true, opacity: 0.92, depthWrite: false })
    );
    this.hi.renderOrder = 7;
    this.hi.visible = false;
    this.scene.add(this.hi);
  }

  /** Дверь: полотно из досок с окошком, ручка; петли — у западного косяка, открывается внутрь. */
  buildDoor(S) {
    const D = SHOP.door;
    const w = D.x1 - D.x0 - 0.04;
    const h = D.h - 0.03;
    const col = S.kind === 'logs' ? '#7a4f2a' : S.kind === 'bamboo' ? shade(S.trim, -0.15) : S.awn[0];
    const piv = new THREE.Group();
    piv.position.set(D.x0 + 0.02, by + 0.012, SHOP.z0 + 0.02);
    const B = new Batch();
    B.auto = true;
    const n = 6;
    for (let i = 0; i < n; i++) {
      const x0 = (w * i) / n;
      const x1 = (w * (i + 1)) / n - 0.006;
      if (i >= 1 && i <= 4) {
        // окошко в верхней части: четыре стекла в переплёте
        B.add(G.box(), shade(col, i % 2 ? 0.04 : -0.04), M((x0 + x1) / 2, 0.62, 0, x1 - x0, 1.24, 0.05));
        B.add(G.box(), shade(col, i % 2 ? 0.04 : -0.04), M((x0 + x1) / 2, (1.9 + h) / 2, 0, x1 - x0, h - 1.9, 0.05));
      } else B.add(G.box(), shade(col, i % 2 ? 0.04 : -0.04), M((x0 + x1) / 2, h / 2, 0, x1 - x0, h, 0.05));
    }
    const wx0 = w / n;
    const wx1 = (w * 5) / n;
    B.add(G.box(), S.glass, M((wx0 + wx1) / 2, 1.57, 0, wx1 - wx0, 0.66, 0.02));
    B.add(G.box(), shade(col, -0.2), M((wx0 + wx1) / 2, 1.57, 0, 0.035, 0.66, 0.056));
    B.add(G.box(), shade(col, -0.2), M((wx0 + wx1) / 2, 1.57, 0, wx1 - wx0, 0.035, 0.056));
    // поперечины и раскос с внутренней стороны
    for (const y of [0.25, 1.15]) B.add(G.box(), shade(col, -0.18), M(w / 2, y, 0.04, w - 0.04, 0.12, 0.03));
    B.add(G.box(), shade(col, -0.18), M(w / 2, 0.7, 0.04, 0.1, 1.0, 0.03, 0, 0, -0.85));
    // ручки с двух сторон и замок
    for (const s of [-1, 1]) {
      B.add(G.box(), '#2b2f36', M(w - 0.12, 1.02, s * 0.035, 0.05, 0.16, 0.012));
      B.add(G.cyl(8), '#c9a24a', M(w - 0.12, 1.02, s * 0.07, 0.025, 0.07, 0.025, Math.PI / 2, 0, 0));
    }
    // петли
    for (const y of [0.3, 1.75]) B.add(G.box(), '#2b2f36', M(0.08, y, -0.03, 0.18, 0.05, 0.01));
    const m = B.build();
    piv.add(m);
    this.scene.add(piv);
    this.door.piv = piv;
  }

  /**
   * Служебная дверь в перегородке (VDOOR): доски на двух поперечинах, ручки с обеих сторон. Петли — у северного
   * косяка со стороны зала: открывается в зал, к шкафу «для чудищ».
   */
  buildVendorDoor(P) {
    const V = VDOOR;
    const w = V.z1 - V.z0 - 0.02;
    const h = V.h - 0.03;
    const piv = new THREE.Group();
    piv.position.set(HALL.x1 + 0.015, by + 0.02, V.z0 + 0.01);
    const B = new Batch();
    B.auto = true;
    const n = 5;
    for (let i = 0; i < n; i++) {
      const z0 = (w * i) / n;
      const z1 = (w * (i + 1)) / n - 0.006;
      B.add(G.box(), shade('#80583a', (i % 2 ? 0.05 : -0.04) + (i === 2 ? 0.03 : 0)), M(0.025, h / 2, (z0 + z1) / 2, 0.04, h, z1 - z0), { mat: P.mat ? 1 : 0 });
    }
    for (const sx of [-0.008, 0.058])
      for (const y of [0.28, h - 0.3]) B.add(G.box(), '#5a3c24', M(sx, y, w / 2, 0.018, 0.12, w - 0.06), { mat: 1 });
    for (const sx of [-0.03, 0.08]) {
      B.add(G.box(), '#2b2f36', M(sx * 0.75 + 0.004, 1.0, w - 0.1, 0.012, 0.15, 0.045));
      B.add(G.sph(8, 6), '#c9a24a', M(sx, 1.0, w - 0.1, 0.045, 0.045, 0.045));
    }
    for (const y of [0.32, h - 0.34]) B.add(G.box(), '#2b2f36', M(-0.006, y, 0.08, 0.012, 0.05, 0.17));
    piv.add(B.build());
    this.scene.add(piv);
    this.vdoor.piv = piv;
  }

  // ───── вещи ─────
  slot(id, box) {
    this.slots.push({ id, cat: ITEMS[id].cat, box, c: box.getCenter(new THREE.Vector3()) });
  }
  /** Ценник вещи: в атласе — место под текст (перерисовывается по покупке), в зале — прямоугольник w×h. */
  tag(id, x, y, z, face, w, h, axes = null) {
    const s = tagState(id, null);
    const r = this.atlas.add(128, Math.round((128 * h) / w), (g, ww, hh) => drawTag(g, ww, hh, s));
    const [R, U] = axes || [face, [0, 1, 0]];
    this.quads.quad(x, y, z, R, U, w, h, r);
    this.tags.push({ id, r, s });
  }
  /**
   * Вещь из кода (gear3d.js: itemModel) — в склейку лавки: size — её наибольший размер, м; yaw — поворот (лицом в зал);
   * bottom — ставится на (x, y, z) низом, иначе — серединой.
   */
  bake(B, id, x, y, z, size, yaw, bottom) {
    const g = itemModel(id);
    g.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(g);
    if (bb.isEmpty()) return null;
    const s = bb.getSize(new THREE.Vector3());
    const c = bb.getCenter(new THREE.Vector3());
    const k = size / Math.max(s.x, s.y, s.z);
    const mx = new THREE.Matrix4()
      .makeTranslation(x, y, z)
      .multiply(new THREE.Matrix4().makeRotationY(yaw))
      .multiply(new THREE.Matrix4().makeScale(k, k, k))
      .multiply(new THREE.Matrix4().makeTranslation(-c.x, bottom ? -bb.min.y : -c.y, -c.z));
    const out = new THREE.Box3();
    g.traverse((o) => {
      if (!o.isMesh || !o.visible) return;
      const m = new THREE.Matrix4().multiplyMatrices(mx, o.matrixWorld);
      // склейки из кода — без индексов и с цветом по вершинам; общие заготовки (огонёк поплавка) — нет: приводим
      let geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry;
      if (!geo.attributes.color) {
        if (geo === o.geometry) geo = geo.clone();
        const c = (o.material && o.material.color) || new THREE.Color(1, 1, 1);
        const n = geo.attributes.position.count;
        const a = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
        geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
      }
      B.addBuilt(geo, m);
      geo.computeBoundingBox();
      out.union(geo.boundingBox.clone().applyMatrix4(m));
      if (geo !== o.geometry) geo.dispose();
      if (!o.geometry.userData.shared) o.geometry.dispose();
    });
    if (!this.slots.some((q) => q.id === id)) this.slot(id, out.expandByScalar(0.025));
    return out;
  }
  /** Вещь с готовой моделью (поплавок, приманка, катушка): модель — когда игрок подойдёт (loadGear), пока — заготовка. */
  lazyItem(id, x, y, z, size, yaw) {
    const h = size / 2 + 0.02;
    this.slot(id, new THREE.Box3(new THREE.Vector3(x - h, y - h, z - h), new THREE.Vector3(x + h, y + h, z + h)));
    this.lazy.push({ id, x, y, z, size, yaw });
  }
  /** Наживка в баночке на полке холодильника (хлеб, краб и живец — сами по себе). */
  bait(B, id, x, y, z) {
    if (id === 'bread' || id === 'crab') return this.bake(B, id, x, y, z, id === 'crab' ? 0.12 : 0.11, -Math.PI / 2, true);
    const tub = id === 'live' ? '#cfe7f5' : '#f3f5f7';
    B.add(G.cyl(14), tub, M(x, y + 0.035, z, 0.12, 0.07, 0.12));
    B.add(G.cyl(14), shade(tub, -0.25), M(x, y + 0.068, z, 0.105, 0.006, 0.105));
    if (id === 'live') B.add(G.cyl(14), '#4f8fb8', M(x, y + 0.064, z, 0.104, 0.006, 0.104));
    this.bake(B, id, x, y + (id === 'live' ? 0.075 : 0.06), z, id === 'squid' ? 0.1 : 0.085, -Math.PI / 2, true);
  }
  /** Банка с зельем для чудища: крышка, светящееся зелье, стекло, наклейка с картинкой чудища и ценой. */
  jar(B, GL, id, x, y, z) {
    const it = ITEMS[id];
    const col = BEAST_COL[it.beast] || '#c084fc';
    const r = 0.065;
    const h = 0.17;
    const liq = this.atlas.add(16, 16, (g, w, hh) => ((g.fillStyle = col), g.fillRect(0, 0, w, hh)), true);
    this.quads.solid(new THREE.CylinderGeometry(r * 0.88, r * 0.88, h * 0.7, 14), M(x, y + 0.005 + h * 0.35, z), liq);
    GL.add(new THREE.CylinderGeometry(r, r, h, 16, 1, true), M(x, y + h / 2, z));
    B.add(G.cyl(16), '#3a3f47', M(x, y + h + 0.012, z, r * 2.1, 0.03, r * 2.1));
    B.add(G.cyl(16), '#c9a24a', M(x, y + h - 0.002, z, r * 2.05, 0.008, r * 2.05));
    const s = tagState(id, null);
    const name = (BEASTS[it.beast] && BEASTS[it.beast].name) || it.name;
    const draw = (g, w, hh, img) => {
      g.fillStyle = '#f6ecd2';
      g.fillRect(0, 0, w, hh);
      if (img) {
        const k = Math.max(w / img.width, (hh * 0.62) / img.height);
        g.drawImage(img, (w - img.width * k) / 2, 0, img.width * k, img.height * k);
      } else {
        g.fillStyle = col;
        g.fillRect(0, 0, w, hh * 0.62);
      }
      g.fillStyle = '#2a1d10';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      fitText(g, name.toUpperCase(), w - 10, hh * 0.13, 800);
      g.fillText(name.toUpperCase(), w / 2, hh * 0.7);
      g.save();
      g.translate(4, hh * 0.79);
      drawTag(g, w - 8, hh * 0.19, s);
      g.restore();
    };
    let img = null;
    const lr = this.atlas.add(128, 140, (g, w, hh) => draw(g, w, hh, img));
    this.quads.quad(x - r - 0.003, y + h * 0.48, z, FACE.nx, [0, 1, 0], 0.085, 0.093, lr);
    this.tags.push({ id, r: lr, s, jar: (st) => (g, w, hh) => draw(g, w, hh, img) });
    const url = beastArt(it.beast);
    if (url) {
      const im = new Image();
      im.onload = () => {
        img = im;
        this.atlas.repaint(lr);
      };
      im.src = url;
    }
    this.slot(id, new THREE.Box3(new THREE.Vector3(x - r - 0.03, y - 0.01, z - r - 0.03), new THREE.Vector3(x + r + 0.03, y + h + 0.05, z + r + 0.03)));
  }
  /**
   * Подсачек или багор стоймя в бочке: ручка в бочке, обруч с сеткой (или крюк) вверху; tx, tz — наклон. slot — место
   * на витрине (без него — модель в руку продавцу, heldModel).
   */
  standing(B, id, x, z, tx, tz, len, hoop, hr, slot = true) {
    (this.standSpec ||= {})[id] = { len, hoop, hr };
    const base = new THREE.Vector3(x, by + 0.1, z);
    const dir = new THREE.Vector3(tx, 1, tz).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    const at = (u, v = new THREE.Vector3()) => v.copy(dir).multiplyScalar(u).add(base);
    const mx = (p, sx, sy, sz, extra = null) => {
      const m = new THREE.Matrix4().compose(p, extra ? q.clone().multiply(extra) : q, new THREE.Vector3(sx, sy, sz));
      return m;
    };
    const pole = hoop ? len - hr * 2 : len;
    B.add(G.cyl(8), id === 'gaff' ? '#b7793d' : '#1f2937', mx(at(pole / 2), 0.032, pole, 0.032), id === 'gaff' ? { mat: 1 } : null);
    B.add(G.cyl(8), '#1f2937', mx(at(0.62), 0.04, 0.26, 0.04));
    let top;
    const ry90 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
    if (hoop) {
      // обруч смотрит в зал; сетка висит в нём мешком
      B.add(G.torus(0.09, 20), hoop, mx(at(pole + hr), hr * 2, hr * 2, hr * 2, ry90));
      // сетка — мешком вниз из обруча, к стене
      B.add(
        G.cone(12),
        '#c9d3d8',
        mx(
          at(pole + hr * 0.05).add(new THREE.Vector3(0.05, 0, 0)),
          hr * 1.5,
          hr * 1.9,
          hr * 1.5,
          new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI)
        )
      );
      top = at(pole + hr * 2);
    } else {
      // багор: стальной крюк дугой над концом древка, на конце — жало
      const t0 = at(pole);
      B.add(G.cyl(8), '#94a3b8', mx(at(pole - 0.06), 0.04, 0.12, 0.04));
      const hc = t0.clone().add(new THREE.Vector3(0, 0, 0.08));
      B.add(G.torus(0.16, 14, Math.PI * 1.2), '#cbd5e1', mx(hc, 0.16, 0.16, 0.16, ry90));
      B.add(
        G.cone(6),
        '#e2e8f0',
        mx(hc.clone().add(new THREE.Vector3(0, -0.05, 0.065)), 0.025, 0.07, 0.025, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI))
      );
      top = t0.clone().add(new THREE.Vector3(0, 0.1, 0));
    }
    const bb = new THREE.Box3().setFromPoints([base, top]).expandByScalar(hoop ? hr + 0.03 : 0.1);
    bb.min.y = Math.max(bb.min.y, by + 0.62);
    if (slot) this.slot(id, bb);
  }

  /**
   * Вещь в руку продавцу (vendor.js): своя небольшая модель, начало координат — там, где её держит кулак. kind: long —
   * удочка, подсачек, багор (стоймя, за ручку), bag — садок (висит под кулаком), small — остальное (на ладони).
   */
  heldModel(id) {
    const it = ITEMS[id];
    const root = new THREE.Group();
    let kind = 'small';
    let len = 0;
    if (it.cat === 'rod' || (this.standSpec && this.standSpec[id])) {
      const B = new Batch();
      B.auto = true;
      kind = 'long';
      if (it.cat === 'rod') {
        rodDisplay(B, id, new THREE.Matrix4()); // начало — катушкодержатель, +Y — к кончику
        len = (ROD_SPEC[id] && ROD_SPEC[id].tip) || 1.9;
        root.add(B.build());
      } else {
        const s = this.standSpec[id];
        this.standing(B, id, 0, 0, 0, 0, s.len, s.hoop, s.hr, false);
        const m = B.build();
        m.position.y = -(by + 0.1 + 0.62); // кулак — на обмотке ручки, в 0,62 м от низа
        len = s.len - 0.62;
        root.add(m);
      }
    } else {
      const g = itemModel(id);
      if (it.cat === 'reel') mountItemModel(g, id);
      g.updateMatrixWorld(true);
      const bb = new THREE.Box3().setFromObject(g);
      const sz = bb.getSize(new THREE.Vector3());
      const c = bb.getCenter(new THREE.Vector3());
      const size = HELD_SIZE[id] || HELD_SIZE[it.cat] || 0.16;
      const k = size / Math.max(sz.x, sz.y, sz.z, 1e-4);
      g.position.sub(c);
      const inner = new THREE.Group();
      inner.scale.setScalar(k);
      inner.add(g);
      if (it.cat === 'bag') {
        kind = 'bag';
        inner.position.y = -(sz.y * k) / 2 - 0.03;
      }
      len = sz.y * k;
      root.add(inner);
    }
    root.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = false;
      }
    });
    return { obj: root, kind, len };
  }

  // ───── каждый кадр ─────
  /**
   * cam — камера; people — где стоят игроки (свой и чужие): кто-то у двери — она открывается; onDoor(open, d, служебная)
   * — звук. Служебная дверь открывается перед продавцом (vendorAt — где он). Готовые модели вещей грузятся, когда
   * камера подходит к лавке, а рисуются, только когда в зал видно.
   */
  update(dt, cam, people, onDoor) {
    const p = cam.position;
    const near = Math.hypot(p.x - DOOR_C.x, p.z - DOOR_C.z);
    // модели снастей — когда игрок у лавки (и не в первые секунды: тогда грузится сама локация)
    this.t = (this.t || 0) + dt;
    if (!this.loading && near < 22 && this.t > 6) this.load();
    const inside = inHall(p.x, p.z);
    // служебная дверь: продавец в метре от неё (с любой стороны) — открыта
    const va = this.vendorAt;
    const vd = this.vdoor;
    const vwant = !!va && Math.abs(va.x - HALL.x1 - 0.07) < 1.05 && va.z > VDOOR.z0 - 0.3 && va.z < VDOOR.z1 + 0.3;
    if (vwant !== vd.open) {
      vd.open = vwant;
      if (onDoor) onDoor(vwant, Math.hypot(p.x - HALL.x1, p.z - (VDOOR.z0 + VDOOR.z1) / 2), true);
    }
    vd.a += ((vwant ? 1 : 0) - vd.a) * (1 - Math.exp(-dt * (vwant ? 5 : 3)));
    if (vd.piv) vd.piv.rotation.y = -1.5 * vd.a * (1 + 0.04 * Math.sin(vd.a * Math.PI));
    // зал рисуется, когда в него видно: изнутри или снаружи в открытую дверь (закрыта — окна в лавке глухие); из-за
    // прилавка рынка — и в открытую служебную дверь за спиной продавца
    this.models.visible = inside || near < 3 || (p.z < SHOP.z0 && near < 30 && this.door.a > 0.02) || (vd.a > 0.02 && p.x > HALL.x1 && p.x < 30 && Math.abs(p.z - 12.9) < 25);
    // дверь: кто-то в двух с половиной метрах от проёма (снаружи или изнутри) — открыта
    let want = false;
    for (const q of people) if (Math.hypot(q.x - DOOR_C.x, q.z - DOOR_C.z) < 2.4) want = true;
    const d = this.door;
    if (want !== d.open) {
      d.open = want;
      if (onDoor) onDoor(want, near);
    }
    d.a += ((want ? 1 : 0) - d.a) * (1 - Math.exp(-dt * (want ? 6 : 3.2)));
    if (d.piv) d.piv.rotation.y = -1.62 * d.a * (1 + 0.04 * Math.sin(d.a * Math.PI));
  }
  /** Заготовки поплавков, приманок и катушек из кода — одной склейкой, пока не пришли готовые модели. */
  buildFallback() {
    const FB = new Batch();
    MOUNT.off = true; // только код: готовые модели лавка склеит сама (loadGear)
    try {
      for (const L of this.lazy) this.bake(FB, L.id, L.x, L.y, L.z, L.size, L.yaw, false);
    } finally {
      MOUNT.off = false;
    }
    this.fallback = FB.build(BATCH_MAT_2S, false);
    this.models.add(this.fallback);
  }
  load() {
    this.loading = true;
    if (window.RYBAK_OFFLINE) return;
    this.loadGear().catch((e) => console.warn('лавка: модели снастей', e));
  }
  /**
   * Готовые модели поплавков, приманок и катушек — по одной (своим загрузчиком, мимо общего склада моделей: их
   * текстуры в 1024 точки видеокарте не нужны), и все — в одну сетку: картинки моделей уменьшаются в клетки общей
   * текстуры 1024×1024 (цвет) и 512×512 (металл и шероховатость), их точки текстуры — в свои клетки.
   */
  async loadGear() {
    await loadManifest();
    const list = this.lazy.filter((L) => modelInfo('gear-' + L.id));
    if (!list.length) return;
    const loader = await gltfLoader();
    const S = 1024;
    const cols = Math.ceil(Math.sqrt(list.length));
    const cell = Math.floor(S / cols);
    const pad = 4;
    const cc = document.createElement('canvas');
    cc.width = cc.height = S;
    const mc = document.createElement('canvas');
    mc.width = mc.height = S / 2;
    const cg = cc.getContext('2d');
    const mg = mc.getContext('2d');
    mg.fillStyle = 'rgb(255,180,0)'; // без карты: шероховато, не металл
    mg.fillRect(0, 0, S / 2, S / 2);
    const pos = [];
    const nor = [];
    const uv = [];
    const idx = [];
    const v = new THREE.Vector3();
    let base = 0;
    let n = 0;
    for (let k = 0; k < list.length; k++) {
      const L = list[k];
      const gltf = await new Promise((res) => loader.load(modelInfo('gear-' + L.id).file, res, undefined, () => res(null)));
      if (!gltf) continue;
      const pg = modelGeometry({ scene: gltf.scene });
      if (pg && pg.g.attributes.uv) {
        const mat = pg.material;
        const cx = (k % cols) * cell;
        const cy = Math.floor(k / cols) * cell;
        // клетка: картинка сперва во всю клетку (кромка — её же цвета, без чужих полос на мелких уровнях), потом с отступом
        const put = (g2, img, q) => {
          g2.drawImage(img, cx * q, cy * q, cell * q, cell * q);
          g2.drawImage(img, (cx + pad) * q, (cy + pad) * q, (cell - 2 * pad) * q, (cell - 2 * pad) * q);
        };
        if (mat.map && mat.map.image) put(cg, mat.map.image, 1);
        else {
          cg.fillStyle = '#' + mat.color.getHexString();
          cg.fillRect(cx, cy, cell, cell);
        }
        const mr = mat.roughnessMap || mat.metalnessMap;
        if (mr && mr.image) put(mg, mr.image, 0.5);
        // сетка: середина — в начало, наибольший размер — size; повернуть лицом в зал и поставить на место
        const g = pg.g;
        g.computeBoundingBox();
        const bb = g.boundingBox;
        const sz = bb.getSize(new THREE.Vector3());
        const c = bb.getCenter(new THREE.Vector3());
        const kk = L.size / Math.max(sz.x, sz.y, sz.z);
        const m = new THREE.Matrix4()
          .makeTranslation(L.x, L.y, L.z)
          .multiply(new THREE.Matrix4().makeRotationY(L.yaw))
          .multiply(new THREE.Matrix4().makeScale(kk, kk, kk))
          .multiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z));
        const nm = new THREE.Matrix3().getNormalMatrix(m);
        const P = g.attributes.position;
        const N = g.attributes.normal;
        const U = g.attributes.uv;
        for (let i = 0; i < P.count; i++) {
          v.fromBufferAttribute(P, i).applyMatrix4(m);
          pos.push(v.x, v.y, v.z);
          if (N) v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
          else v.set(0, 1, 0);
          nor.push(v.x, v.y, v.z);
          const u0 = Math.min(1, Math.max(0, U.getX(i)));
          const v0 = Math.min(1, Math.max(0, U.getY(i)));
          uv.push((cx + pad + u0 * (cell - 2 * pad)) / S, (cy + pad + v0 * (cell - 2 * pad)) / S);
        }
        const I = g.index;
        for (let i = 0; i < I.count; i++) idx.push(base + I.getX(i));
        base += P.count;
        n++;
        g.dispose();
      }
      // модель больше не нужна: текстуры её видеокарте так и не отдавались
      gltf.scene.traverse((o) => {
        if (!o.isMesh) return;
        o.geometry.dispose();
        for (const t of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap']) {
          const tx = o.material[t];
          if (!tx) continue;
          if (tx.image && tx.image.close) tx.image.close();
          tx.dispose();
        }
        o.material.dispose();
      });
    }
    if (!n) return;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(base > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
    geo.computeBoundingSphere();
    // материал — заготовленный (его шейдер собран за заставкой): меняем картинки текстур-заглушек на настоящие
    const mat = this.gearMat;
    for (const [t, c] of [
      [mat.map, cc],
      [mat.roughnessMap, mc]
    ]) {
      t.dispose(); // у видеокарты была заглушка 1×1 — текстуру нового размера она заводит заново
      t.image = c;
      t.needsUpdate = true;
    }
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    mesh.visible = false;
    this.models.add(mesh);
    // шейдер новой сетки собираем в фоне (compile ставит игра — main.js), и только потом она сменяет заготовки
    const show = () => {
      mesh.visible = true;
      this.gear = mesh;
      this.gearN = n;
      if (this.fallback) {
        // заготовки больше не нужны: убираем совсем (и из видеокарты, и из памяти страницы)
        this.models.remove(this.fallback);
        this.fallback.geometry.dispose();
        this.fallback = null;
      }
    };
    if (this.compile) Promise.resolve(this.compile(mesh)).then(show, show);
    else show();
  }
  /** На что смотрит камера (в зале, не дальше reach): вещь или null. */
  target(cam, reach = 2.6, occ = null) {
    const p = cam.position;
    if (!inHall(p.x, p.z)) return null;
    const dir = _d.set(0, 0, -1).applyQuaternion(cam.quaternion);
    let best = null;
    let bt = reach;
    // продавец в зале (occ — { x, z }): кто смотрит на него, смотрит не на витрину у него за спиной
    if (occ) {
      const t = rayPost(p, dir, occ.x, occ.z, 0.27, by, by + 1.85);
      if (t !== null) bt = Math.min(bt, t);
    }
    for (const s of this.slots) {
      const t = rayBox(p, dir, s.box);
      if (t !== null && t < bt) {
        bt = t;
        best = s;
      }
    }
    return best;
  }
  /** Уголки рамки вокруг вещи, на которую смотрят (null — убрать). */
  highlight(slot) {
    const id = slot ? slot.id : null;
    if (id === this.hiId) return;
    this.hiId = id;
    this.hi.visible = !!slot;
    if (!slot) return;
    const b = slot.box;
    const s = b.getSize(new THREE.Vector3());
    const pos = [];
    const t = 0.006;
    const addBox = (cx, cy, cz, sx, sy, sz) => {
      const g = new THREE.BoxGeometry(sx, sy, sz).toNonIndexed();
      g.translate(cx, cy, cz);
      pos.push(...g.attributes.position.array);
    };
    for (const ix of [0, 1])
      for (const iy of [0, 1])
        for (const iz of [0, 1]) {
          const x = ix ? b.max.x : b.min.x;
          const y = iy ? b.max.y : b.min.y;
          const z = iz ? b.max.z : b.min.z;
          const lx = Math.min(0.07, s.x * 0.3);
          const ly = Math.min(0.07, s.y * 0.3);
          const lz = Math.min(0.07, s.z * 0.3);
          addBox(x + (ix ? -lx / 2 : lx / 2), y, z, lx, t, t);
          addBox(x, y + (iy ? -ly / 2 : ly / 2), z, t, ly, t);
          addBox(x, y, z + (iz ? -lz / 2 : lz / 2), t, t, lz);
        }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    this.hi.geometry.dispose();
    this.hi.geometry = g;
  }
  /** Ценники — по профилю: купленное — «ЕСТЬ», выбранное — «ВЫБРАНО». */
  syncTags(p) {
    const A = this.atlas;
    for (const T of this.tags) {
      const s = tagState(T.id, p);
      const key = stateKey(s);
      if (T.key === key) continue;
      T.key = key;
      const P = A.paints.find((q) => q.r === T.r);
      if (!P) continue;
      if (T.card) P.fn = (g, w, h) => drawCard(g, w, h, T.card.it, s, T.card.col);
      else if (T.jar)
        continue; // у банок для чудищ ценник — цена всегда
      else P.fn = (g, w, h) => drawTag(g, w, h, s);
      A.repaint(T.r);
    }
    if (A.dirty) A.flush();
  }
  /** Для проверок: что есть в зале. */
  state() {
    let models = 0;
    this.models.traverse((o) => {
      if (o.isMesh && o.visible) models++;
    });
    return {
      slots: this.slots.length,
      ids: new Set(this.slots.map((s) => s.id)).size,
      tags: this.tags.length,
      lazy: this.lazy.length,
      gear: this.gearN || 0, // готовых моделей в общей сетке
      verts: this.gear ? this.gear.geometry.attributes.position.count : 0,
      fallback: !!(this.fallback && this.fallback.visible),
      models, // сеток вещей в зале, что рисуются
      door: +this.door.a.toFixed(2),
      open: this.door.open,
      visible: this.models.visible
    };
  }
}
const _d = new THREE.Vector3();
/** Луч (o, d) и коробка: на каком расстоянии входит (или null). */
/** Луч (из p по dir) и вертикальный столб радиуса r от y0 до y1: расстояние до него или null. */
function rayPost(p, dir, x, z, r, y0, y1) {
  const ox = p.x - x;
  const oz = p.z - z;
  const a = dir.x * dir.x + dir.z * dir.z;
  if (a < 1e-8) return null;
  const b = ox * dir.x + oz * dir.z;
  const c = ox * ox + oz * oz - r * r;
  const D = b * b - a * c;
  if (D < 0) return null;
  const t = (-b - Math.sqrt(D)) / a;
  if (t < 0) return null;
  const y = p.y + dir.y * t;
  return y >= y0 && y <= y1 ? t : null;
}
function rayBox(o, d, b) {
  let t0 = 0;
  let t1 = Infinity;
  for (const k of ['x', 'y', 'z']) {
    const inv = 1 / d[k];
    let a = (b.min[k] - o[k]) * inv;
    let c = (b.max[k] - o[k]) * inv;
    if (a > c) [a, c] = [c, a];
    t0 = Math.max(t0, a);
    t1 = Math.min(t1, c);
    if (t0 > t1) return null;
  }
  return t0;
}
