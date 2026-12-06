// Свой домик рыбака (этап 50б): на западных мостках базы (план — houseplan.js). Покупается у таблички «Продаётся»
// на тех же мостках; пока его ни у кого в комнате нет, мостки свободны — с них ловят в заводи.
//
// Домик видят все, кто в комнате, если он есть хоть у одного: у себя — свой, в гостях — домик друга (что внутри —
// по его карточке: рекорд на щите, кубки, медали, рыбки в аквариуме, находки). Фотографии на доске — из своего
// телефона: альбом живёт только на этом устройстве (photos.js).
//
// Всё строится один раз при загрузке и прячется: шейдеры те же, что у лавки и трофеев (новых сборок нет). Когда домик
// появляется или пропадает, игра переснимает карту света базы (lightmap.js): внутри — тень от крыши.
import * as THREE from 'three';
import { Batch, G, M, BATCH_MAT, BATCH_MAT_2S } from './batch.js';
import { DECK_Y, BOXES, CIRCLES } from './terrain.js';
import { SHACK, SHACK_STYLE } from './scenery.js';
import { HOUSE, ROOM, HDOOR_C, BED, AQUA, TABLE, SHELF, BOARD, HOUSE_BLOCKS, HOUSE_CIRCLES, SIGN, SPOTS, inHouse, WIN_N, WIN_S, houseRoom } from './houseplan.js';
import { buildFish, wetFish, wiggleFish } from './fish3d.js';
import { itemModel } from './gear3d.js';
import { FISH_BY_ID, fmtW, fmtCoins } from '../shared/data.js';
import { HOME_PRICE, SHELF_BOTTLES, SHELF_CHESTS, TANK_MAX } from '../shared/home.js';
import { addEnvMat } from './env.js';
import { shade, TAU } from './util.js';

const by = DECK_Y;
const S = SHACK[SHACK_STYLE];
const LINING = '#c49a6c'; // обшивка изнутри — тёплое дерево
const FONT = '"Fira Sans Condensed", "Arial Narrow", sans-serif';
const hash = (a, b, c = 0) => {
  const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453;
  return s - Math.floor(s);
};

/** Прямоугольники стены от a0 до a1 высотой h за вычетом проёмов [{ u0, u1, y0, y1 }]: [u0, u1, y0, y1]. */
function wallRects(a0, a1, h, holes) {
  const out = [];
  let u = a0;
  for (const o of holes.slice().sort((p, q) => p.u0 - q.u0)) {
    if (o.u0 > u) out.push([u, o.u0, 0, h]);
    if (o.y0 > 0) out.push([o.u0, o.u1, 0, o.y0]);
    if (o.y1 < h) out.push([o.u0, o.u1, o.y1, h]);
    u = o.u1;
  }
  if (u < a1) out.push([u, a1, 0, h]);
  return out;
}

/** Стекло окон и аквариума — как у витрин лавки (та же программа шейдера). */
function glassMat(color = '#dff2f6', opacity = 0.16) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.05, metalness: 0, transparent: true, opacity, depthWrite: false });
  addEnvMat(m, 1.3);
  return m;
}
/** Табличка с картинкой с холста (латунь, вывеска) — как таблички на стене трофеев. */
function plateMat(tex, metal = 0.45) {
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.42, metalness: metal });
}
function canvas(w, h) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return { cv, g: cv.getContext('2d'), tex };
}
/** Плоскость w × h в точке, повёрнутая лицом по yaw (0 — на +z, π/2 — на +x, −π/2 — на −x). */
function plane(w, h, mat, x, y, z, yaw) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.set(x, y, z);
  m.rotation.y = yaw;
  m.receiveShadow = true;
  return m;
}

export class House {
  /** lights — «кочующие» огни базы (lights.js): лампа под потолком добавляется к ним, пока домик стоит. */
  constructor(scene, lights) {
    this.scene = scene;
    this.lights = lights;
    const g = (this.group = new THREE.Group());
    g.name = 'house';
    g.visible = false;
    scene.add(g);
    this.inner = new THREE.Group(); // всё, что внутри: рисуется, только когда камера рядом
    this.inner.name = 'house-inner';
    g.add(this.inner);
    this.shown = false;
    this.night = 0;
    this.content = null;
    this.sig = '';
    this.photoSig = '';
    this.t = 0;
    this.buildShell();
    this.buildInside();
    this.buildSign();
    this.door = { a: 0, open: false, piv: this.doorPiv };
    // свет лампы — в комнате (lights.js, этап 58): наружу — в дверь (насколько открыта) и в два окна
    this.lamp = { position: new THREE.Vector3(-32.55, by + 2.05, 10.25), color: new THREE.Color('#ffd9a3'), range: 6.5, decay: 1.7, power: 0, room: houseRoom(by, () => this.door.a) };
  }

  // ───── стены, крыша, дверь, окна ─────
  buildShell() {
    const B = new Batch();
    const { x0, x1, z0, z1, H } = HOUSE;
    const cx = (x0 + x1) / 2;
    const cz = (z0 + z1) / 2;
    const t = S.kind === 'plaster' ? 0.14 : 0.12;
    const D = HOUSE.door;
    // окна: на север (к морю) — у восточного угла, над кроватью на юг, в западном фронтоне — круглое не делаем
    this.winN = WIN_N; // северная стена (z0), по x
    this.winS = WIN_S; // южная стена (z1), над изголовьем
    const doorHole = { u0: D.z0, u1: D.z1, y0: 0, y1: D.h };
    // стена вдоль x (z = c) или вдоль z (x = c); inward — в какую сторону комната (+1 или −1)
    const wall = (axis, c, a0, a1, holes, inward) => {
      for (const [u0, u1, y0, y1] of wallRects(a0, a1, H, holes)) {
        const len = u1 - u0;
        const hh = y1 - y0;
        const mu = (u0 + u1) / 2;
        const my = by + (y0 + y1) / 2;
        const put = (color, thick, d, opts = null, l = len, yy = my, h2 = hh) => {
          if (axis === 'x') B.add(G.box(), color, M(mu, yy, c + d, l, h2, thick), opts);
          else B.add(G.box(), color, M(c + d, yy, mu, thick, h2, l), opts);
        };
        const out = -inward; // наружу
        if (S.kind === 'boards') {
          put(S.wall, t, (inward * t) / 2, { grad: [0.85, 1.04], mat: 6 });
          const n = Math.max(1, Math.round(len / 0.42));
          for (let i = 0; i <= n; i++) {
            const u = u0 + (len * i) / n;
            if (axis === 'x') B.add(G.box(), shade(S.wall, -0.2), M(u, my, c + out * 0.02, 0.045, hh, 0.05));
            else B.add(G.box(), shade(S.wall, -0.2), M(c + out * 0.02, my, u, 0.05, hh, 0.045));
          }
        } else if (S.kind === 'plaster') {
          put(S.wall, t, (inward * t) / 2, { grad: [0.9, 1.03] });
          if (y0 < 0.01) put('#b9ad97', t + 0.04, (inward * t) / 2, { grad: [0.9, 1.0] }, len + 0.02, by + 0.14, 0.28);
        } else if (S.kind === 'logs') {
          put(shade(S.wall, -0.45), t - 0.02, (inward * t) / 2);
          const n = Math.max(1, Math.round(hh / 0.27));
          const step = hh / n;
          for (let i = 0; i < n; i++) {
            const c2 = shade(S.wall, (hash(mu + i, c - i, 3) - 0.5) * 0.22);
            const yy = by + y0 + step * (i + 0.5);
            if (axis === 'x') B.add(G.cyl(9), c2, M(mu, yy, c + out * 0.04, step * 1.04, len, step * 1.04, 0, 0, Math.PI / 2), { grad: [0.8, 1.06], mat: 1 });
            else B.add(G.cyl(9), c2, M(c + out * 0.04, yy, mu, step * 1.04, len, step * 1.04, Math.PI / 2, 0, 0), { grad: [0.8, 1.06], mat: 1 });
          }
        } else {
          put(S.wall, t, (inward * t) / 2, { grad: [0.86, 1.05], mat: 5 });
          const n = Math.max(1, Math.round(len / 0.95));
          for (let i = 0; i <= n; i++) {
            const u = u0 + (len * i) / n;
            if (axis === 'x') B.add(G.cyl(7), S.trim, M(u, my, c + out * 0.07, 0.1, hh, 0.1), { grad: [0.85, 1.08], mat: 1 });
            else B.add(G.cyl(7), S.trim, M(c + out * 0.07, my, u, 0.1, hh, 0.1), { grad: [0.85, 1.08], mat: 1 });
          }
        }
        // изнутри — обшивка из досок
        put(LINING, 0.02, inward * (t + 0.01), { grad: [0.88, 1.04], mat: 1 });
      }
    };
    wall('x', z0, x0, x1, [this.winN], 1); // север, к морю
    wall('x', z1, x0, x1, [this.winS], -1); // юг, к берегу
    wall('z', x0, z0, z1, [], 1); // запад
    wall('z', x1, z0, z1, [doorHole], -1); // восток, дверь
    // углы — столбы (у сруба брёвна сами сходятся)
    if (S.kind !== 'logs') for (const [px, pz] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) B.add(G.box(), S.trim, M(px, by + H / 2, pz, 0.18, H + 0.04, 0.18), S.kind === 'bamboo' ? { mat: 1 } : null);
    else for (const [px, pz] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) B.add(G.cyl(9), shade(S.wall, -0.1), M(px, by + H / 2, pz, 0.3, H, 0.3), { grad: [0.8, 1.06], mat: 1 });
    // фронтоны (запад и восток) и крыша: конёк вдоль x
    const rise = HOUSE.ridge - H;
    const gable = S.kind === 'logs' ? shade(S.wall, -0.12) : S.wall;
    for (const px of [x0, x1]) B.add(G.prism(), gable, M(px + (px === x0 ? t / 2 : -t / 2), by + H, cz, z1 - z0, rise, t, 0, Math.PI / 2, 0), { grad: [0.9, 1.02], mat: S.kind === 'boards' ? 6 : S.kind === 'logs' ? 1 : S.kind === 'bamboo' ? 5 : 0 });
    for (const px of [x0, x1]) B.add(G.prism(), LINING, M(px + (px === x0 ? t + 0.01 : -t - 0.01), by + H, cz, z1 - z0 - 0.3, rise - 0.12, 0.02, 0, Math.PI / 2, 0), { mat: 1 });
    const half = (z1 - z0) / 2 + 0.3;
    const ang = Math.atan2(rise, half);
    const slab = Math.hypot(half, rise) + 0.3;
    const thick = S.thatch ? 0.3 : 0.12;
    const eave = S.thatch ? 0.22 : 0;
    const L = x1 - x0 + 0.8 + eave;
    for (const s of [-1, 1]) {
      const rz = cz + s * (half / 2 + 0.08 + eave * 0.5);
      const ry = by + H + rise / 2 - 0.02 - eave * 0.35;
      B.add(G.box(), S.roof, M(cx, ry, rz, L - (s > 0 ? 0.008 : 0), thick, slab + eave, s * ang, 0, 0), { grad: [0.9, 1.05], mat: S.roofMat });
      // рёбра черепицы (или ряды соломы) вдоль конька
      for (let i = 1; i < 6; i++) B.add(G.box(), S.rib, M(cx, by + H + rise * (1 - i / 6) + 0.05 + (thick - 0.12) / 2, cz + s * (half * (i / 6) + 0.04), L + 0.02, S.thatch ? 0.05 : 0.03, S.thatch ? 0.09 : 0.05, s * ang, 0, 0), S.thatch ? { mat: 5 } : null);
      // изнутри — дощатый потолок по скату
      B.add(G.box(), LINING, M(cx, by + H + rise / 2 - 0.1, cz + s * (half / 2 - 0.12), x1 - x0 - 0.3, 0.02, Math.hypot(half - 0.3, rise) - 0.05, s * ang, 0, 0), { grad: [0.85, 1.0], mat: 1 });
    }
    B.add(G.box(), S.ridge, M(cx, by + HOUSE.ridge + 0.06 + (thick - 0.12), cz, L + 0.1, S.thatch ? 0.22 : 0.14, S.thatch ? 0.42 : 0.22), S.thatch ? { mat: 5 } : null);
    // балки под потолком и конёк изнутри
    for (const bx of [-33.6, -31.4]) B.add(G.box(), '#7a5230', M(bx, by + H - 0.07, cz, 0.12, 0.14, z1 - z0 - 0.26), { mat: 1 });
    B.add(G.box(), '#7a5230', M(cx, by + HOUSE.ridge - 0.22, cz, x1 - x0 - 0.26, 0.14, 0.12), { mat: 1 });
    // наличники окон и двери, переплёты
    const frame = (axis, c, o, out) => {
      const w = o.u1 - o.u0;
      const h = o.y1 - o.y0;
      const mu = (o.u0 + o.u1) / 2;
      const my = by + (o.y0 + o.y1) / 2;
      const bar = (du, dy, sw, sh, d = 0.04) => {
        if (axis === 'x') B.add(G.box(), S.trim, M(mu + du, my + dy, c + out * d, sw, sh, 0.06));
        else B.add(G.box(), S.trim, M(c + out * d, my + dy, mu + du, 0.06, sh, sw));
      };
      bar(0, h / 2 + 0.04, w + 0.2, 0.08);
      bar(0, -h / 2 - 0.05, w + 0.24, 0.1);
      bar(-w / 2 - 0.04, 0, 0.08, h + 0.1);
      bar(w / 2 + 0.04, 0, 0.08, h + 0.1);
    };
    frame('x', z0 - 0.0, this.winN, -1);
    frame('x', z1, this.winS, 1);
    // переплёт окон — крестом
    for (const [c, o] of [[z0, this.winN], [z1, this.winS]]) {
      const mu = (o.u0 + o.u1) / 2;
      const my = by + (o.y0 + o.y1) / 2;
      B.add(G.box(), S.trim, M(mu, my, c, 0.04, o.y1 - o.y0, 0.05));
      B.add(G.box(), S.trim, M(mu, my, c, o.u1 - o.u0, 0.04, 0.05));
    }
    // дверная коробка
    for (const zz of [D.z0 - 0.04, D.z1 + 0.04]) B.add(G.box(), S.trim, M(x1 + 0.02, by + D.h / 2, zz, 0.16, D.h, 0.08));
    B.add(G.box(), S.trim, M(x1 + 0.02, by + D.h + 0.05, (D.z0 + D.z1) / 2, 0.16, 0.1, D.z1 - D.z0 + 0.16));
    // ступенька-порожек и коврик у двери снаружи
    B.add(G.box(), '#6b4a2c', M(x1 + 0.32, by + 0.03, (D.z0 + D.z1) / 2, 0.5, 0.06, D.z1 - D.z0 + 0.1), { mat: 1 });
    B.add(G.box(), '#8b6b3e', M(x1 + 0.38, by + 0.065, (D.z0 + D.z1) / 2, 0.4, 0.012, 0.7), { mat: 5 });
    // пол внутри: доски потемнее настила
    const fl = ROOM;
    const nb = 9;
    for (let i = 0; i < nb; i++) {
      const zz = fl.z0 + ((fl.z1 - fl.z0) * (i + 0.5)) / nb;
      B.add(G.box(), shade('#9a6b43', (hash(i, 3) - 0.5) * 0.16), M((fl.x0 + fl.x1) / 2, by + 0.012, zz, fl.x1 - fl.x0, 0.024, (fl.z1 - fl.z0) / nb - 0.006), { mat: 1 });
    }
    // ящики с цветами под окном на север (снаружи)
    B.add(G.box(), '#a86f3a', M((this.winN.u0 + this.winN.u1) / 2, by + this.winN.y0 - 0.2, z0 - 0.16, this.winN.u1 - this.winN.u0 + 0.1, 0.18, 0.24));
    for (let i = 0; i < 6; i++) B.add(G.ico(0), ['#f472b6', '#fde047', '#fb7185', '#ffffff'][i % 4], M(this.winN.u0 + 0.12 + i * 0.18, by + this.winN.y0 - 0.05 + hash(i, 1) * 0.05, z0 - 0.18, 0.14, 0.14, 0.14), { flat: true });
    const shell = B.build(BATCH_MAT, true);
    shell.name = 'house-shell';
    shell.receiveShadow = true;
    this.group.add(shell);
    // стёкла окон
    const GL = glassMat();
    for (const [c, o] of [[z0, this.winN], [z1, this.winS]]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(o.u1 - o.u0, o.y1 - o.y0, 0.02), GL);
      m.position.set((o.u0 + o.u1) / 2, by + (o.y0 + o.y1) / 2, c);
      m.renderOrder = 2;
      this.group.add(m);
    }
    // дверь: петли у северного косяка, открывается внутрь
    const piv = (this.doorPiv = new THREE.Group());
    piv.position.set(x1 - 0.04, by, D.z0);
    const DB = new Batch();
    const dw = D.z1 - D.z0 - 0.02;
    const dc = S.kind === 'plaster' ? S.trim : '#7a5230';
    DB.add(G.box(), dc, M(0, D.h / 2, dw / 2, 0.05, D.h - 0.02, dw), { grad: [0.85, 1.04], mat: 1 });
    for (const yy of [0.45, 1.05, 1.65]) DB.add(G.box(), shade(dc, -0.18), M(0.03, yy, dw / 2, 0.02, 0.06, dw - 0.06), { mat: 1 });
    DB.add(G.sph(8, 6), '#d6b45a', M(0.06, 1.0, dw - 0.1, 0.06, 0.06, 0.06), { mat: 2 });
    DB.add(G.sph(8, 6), '#d6b45a', M(-0.06, 1.0, dw - 0.1, 0.06, 0.06, 0.06), { mat: 2 });
    piv.add(DB.build(BATCH_MAT, true));
    this.group.add(piv);
    // табличка над дверью: «ДОМ РЫБАКА» и имя хозяина
    const np = (this.namePlate = canvas(512, 128));
    const pm = plane(1.0, 0.25, plateMat(np.tex, 0.3), x1 + 0.075, by + 2.27, (D.z0 + D.z1) / 2, Math.PI / 2);
    this.group.add(pm);
    this.owner = null;
    this.drawNamePlate('');
  }
  drawNamePlate(name) {
    const { g, tex } = this.namePlate;
    g.clearRect(0, 0, 512, 128);
    const gr = g.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0, '#2c4a6e');
    gr.addColorStop(1, '#1d3350');
    g.fillStyle = gr;
    g.fillRect(0, 0, 512, 128);
    g.strokeStyle = '#e9d8a6';
    g.lineWidth = 6;
    g.strokeRect(8, 8, 496, 112);
    g.fillStyle = '#f6ecd0';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `italic 800 ${name ? 44 : 58}px ${FONT}`;
    g.fillText('ДОМ РЫБАКА', 256, name ? 46 : 66);
    if (name) {
      g.font = `italic 600 34px ${FONT}`;
      g.fillStyle = '#f3c969';
      g.fillText(name, 256, 92, 460);
    }
    tex.needsUpdate = true;
  }

  // ───── что внутри ─────
  buildInside() {
    const B = new Batch();
    const P = this.inner;
    // кровать у южной стены: изголовье на западе
    const bh = 0.38;
    B.add(G.box(), '#8a5a32', M((BED.x0 + BED.x1) / 2, by + 0.24, (BED.z0 + BED.z1) / 2, BED.x1 - BED.x0, 0.28, BED.z1 - BED.z0), { grad: [0.8, 1.05], mat: 1 });
    B.add(G.box(), '#7a4e2a', M(BED.x0 + 0.03, by + 0.5, (BED.z0 + BED.z1) / 2, 0.06, 0.9, BED.z1 - BED.z0 + 0.04), { mat: 1 });
    B.add(G.box(), '#7a4e2a', M(BED.x1 - 0.03, by + 0.36, (BED.z0 + BED.z1) / 2, 0.06, 0.6, BED.z1 - BED.z0 + 0.04), { mat: 1 });
    B.add(G.box(), '#efe9dc', M((BED.x0 + BED.x1) / 2, by + bh + 0.07, (BED.z0 + BED.z1) / 2, BED.x1 - BED.x0 - 0.12, 0.14, BED.z1 - BED.z0 - 0.06), { mat: 5 });
    // одеяло в клетку: полосы двух цветов
    const bx0 = BED.x0 + 0.55;
    const bl = BED.x1 - 0.06 - bx0;
    for (let i = 0; i < 6; i++) B.add(G.box(), i % 2 ? '#2f5d8a' : '#3f77ad', M(bx0 + (bl * (i + 0.5)) / 6, by + bh + 0.155, (BED.z0 + BED.z1) / 2, bl / 6, 0.035, BED.z1 - BED.z0 - 0.02), { mat: 5 });
    B.add(G.box(), '#d8c9a8', M(bx0 + bl * 0.35, by + bh + 0.176, (BED.z0 + BED.z1) / 2, 0.06, 0.01, BED.z1 - BED.z0 - 0.01), { mat: 5 });
    B.add(G.sph(12, 8), '#f7f3ea', M(BED.x0 + 0.3, by + bh + 0.2, (BED.z0 + BED.z1) / 2, 0.36, 0.14, 0.6), { mat: 5 });
    // тумба под аквариум
    const ax = (AQUA.x0 + AQUA.x1) / 2;
    const az = (AQUA.z0 + AQUA.z1) / 2;
    B.add(G.box(), '#5a3a22', M(ax, by + AQUA.stand / 2, az, AQUA.x1 - AQUA.x0, AQUA.stand, AQUA.z1 - AQUA.z0), { grad: [0.8, 1.04], mat: 1 });
    for (const dx of [-0.36, 0.36]) B.add(G.box(), '#4a2f1b', M(ax + dx, by + AQUA.stand / 2, AQUA.z0 - 0.005, 0.66, AQUA.stand - 0.12, 0.012), { mat: 1 });
    for (const dx of [-0.08, 0.08]) B.add(G.sph(6, 5), '#d6b45a', M(ax + dx, by + 0.45, AQUA.z0 - 0.02, 0.035, 0.035, 0.035), { mat: 2 });
    // стол и два стула, коврик
    const T = TABLE;
    B.add(G.box(), '#9a6b43', M(T.x, by + 0.74, T.z, T.w, 0.045, T.d), { grad: [0.85, 1.05], mat: 1 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.add(G.box(), '#7a5230', M(T.x + sx * (T.w / 2 - 0.06), by + 0.36, T.z + sz * (T.d / 2 - 0.06), 0.05, 0.72, 0.05), { mat: 1 });
    for (const sx of [-1, 1]) {
      const cxx = T.x + sx * 0.62;
      B.add(G.box(), '#8a5a32', M(cxx, by + 0.45, T.z, 0.4, 0.04, 0.4), { mat: 1 });
      for (const a of [-1, 1]) for (const b of [-1, 1]) B.add(G.box(), '#6b4a2c', M(cxx + a * 0.16, by + 0.22, T.z + b * 0.16, 0.035, 0.44, 0.035), { mat: 1 });
      B.add(G.box(), '#8a5a32', M(cxx + sx * 0.18, by + 0.75, T.z, 0.04, 0.56, 0.38), { mat: 1 });
    }
    // на столе: кружка, тарелка с рыбой-сушёнкой, лампа-фонарь
    B.add(G.cyl(12), '#e8e2d2', M(T.x + 0.2, by + 0.81, T.z - 0.1, 0.09, 0.1, 0.09), { mat: 2 });
    B.add(G.cyl(16), '#f1ece0', M(T.x - 0.15, by + 0.77, T.z + 0.06, 0.26, 0.015, 0.26), { mat: 2 });
    for (let i = 0; i < 7; i++) B.add(G.box(), i % 2 ? '#c4302b' : '#f6f1e7', M(T.x, by + 0.026, T.z + (i - 3) * 0.19, 1.9, 0.01, 0.19), { mat: 5 });
    // полка находок у северной стены: три доски (сундучки — на нижней)
    const sx0 = SHELF.x0;
    const sx1 = SHELF.x1;
    const sz = SHELF.z + 0.14;
    for (const yy of [0.5, 1.05, 1.5]) B.add(G.box(), '#8a5f3a', M((sx0 + sx1) / 2, by + yy, sz, sx1 - sx0, 0.035, 0.28), { mat: 1 });
    for (const xx of [sx0 - 0.02, sx1 + 0.02]) B.add(G.box(), '#7a5230', M(xx, by + 0.85, sz, 0.035, 1.7, 0.29), { mat: 1 });
    // доска с фотографиями у восточной стены: пробка в рамке (снимки — отдельной картинкой)
    const bz = (BOARD.z0 + BOARD.z1) / 2;
    const bw = BOARD.z1 - BOARD.z0;
    B.add(G.box(), '#6b4a2c', M(BOARD.x - 0.035, by + 1.45, bz, 0.03, 0.96, bw + 0.08), { mat: 1 });
    // стена трофеев (запад): щит под рекорд, полка с кубками и медалями
    const wx = ROOM.x0 + 0.02;
    B.add(G.sph(20, 10), '#a2733f', M(wx + 0.02, by + 1.78, 10.25, 0.04, 0.62, 1.22), { mat: 1 });
    B.add(G.sph(20, 10), '#3e2414', M(wx + 0.04, by + 1.78, 10.25, 0.04, 0.56, 1.14), { mat: 1 });
    B.add(G.box(), '#8a5f3a', M(wx + 0.14, by + 1.08, 10.05, 0.26, 0.035, 1.9), { mat: 1 });
    for (const zz of [9.15, 10.95]) B.add(G.box(), '#7a5230', M(wx + 0.1, by + 0.98, zz, 0.18, 0.18, 0.035), { mat: 1 });
    // лампа под потолком: абажур на шнуре
    B.add(G.cyl(6), '#2b2f36', M(-32.55, by + 2.27, 10.25, 0.015, 0.3, 0.015), { mat: 0 });
    B.add(G.cone(12), '#2f6f6a', M(-32.55, by + 2.12, 10.25, 0.34, 0.14, 0.34), { mat: 0 });
    // крючки у двери: шляпа и куртка рыбака
    B.add(G.box(), '#7a5230', M(HOUSE.x1 - 0.15, by + 1.62, 8.78, 0.04, 0.08, 0.6), { mat: 1 });
    B.add(G.cyl(14), '#c9a96e', M(HOUSE.x1 - 0.22, by + 1.56, 8.62, 0.34, 0.03, 0.34), { mat: 5 });
    B.add(G.cyl(14), '#c9a96e', M(HOUSE.x1 - 0.22, by + 1.62, 8.62, 0.2, 0.1, 0.2), { mat: 5 });
    B.add(G.box(), '#e1a330', M(HOUSE.x1 - 0.24, by + 1.3, 8.95, 0.12, 0.6, 0.34), { grad: [0.8, 1.05], mat: 5 });
    const room = B.build(BATCH_MAT, true);
    room.name = 'house-room';
    room.receiveShadow = true;
    P.add(room);
    // лампочка
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff1c4').multiplyScalar(2.2) }));
    bulb.position.set(-32.55, by + 2.05, 10.25);
    P.add(bulb);
    this.buildTank();
    this.buildTrophies();
    this.buildFinds();
    this.buildBoard();
  }
  /** Аквариум: стекло, вода, грунт, растения, крышка с лампой; рыбки — по списку (setContent). */
  buildTank() {
    const g = (this.tank = new THREE.Group());
    g.name = 'house-tank';
    const x0 = AQUA.x0 + 0.05;
    const x1 = AQUA.x1 - 0.05;
    const z0 = AQUA.z0 + 0.03;
    const z1 = AQUA.z1 - 0.03;
    const y0 = by + AQUA.stand + 0.02;
    const y1 = y0 + 0.55;
    this.tankBox = { x0: x0 + 0.08, x1: x1 - 0.08, z0: z0 + 0.06, z1: z1 - 0.06, y0: y0 + 0.12, y1: y1 - 0.1 };
    const B = new Batch();
    const cx = (x0 + x1) / 2;
    const cz = (z0 + z1) / 2;
    B.add(G.box(), '#d9c08a', M(cx, y0 + 0.04, cz, x1 - x0 - 0.02, 0.08, z1 - z0 - 0.02), { grad: [0.85, 1.05] });
    for (let i = 0; i < 14; i++) B.add(G.ico(0), ['#8a8f96', '#b9a07a', '#6f747a', '#d8d2c2'][i % 4], M(x0 + 0.06 + hash(i, 1) * (x1 - x0 - 0.12), y0 + 0.085, z0 + 0.05 + hash(i, 2) * (z1 - z0 - 0.1), 0.05, 0.035, 0.05), { flat: true });
    B.add(G.ico(1), '#7d7f83', M(x0 + 0.3, y0 + 0.14, cz + 0.05, 0.22, 0.14, 0.16), { flat: true });
    for (let i = 0; i < 7; i++) {
      const px = x0 + 0.12 + hash(i, 5) * (x1 - x0 - 0.24);
      const pz = z1 - 0.05 - hash(i, 6) * 0.12;
      const h = 0.18 + hash(i, 7) * 0.22;
      B.add(G.cone(5), i % 3 ? '#3f9a4a' : '#5fb04a', M(px, y0 + 0.08 + h / 2, pz, 0.05, h, 0.05, (hash(i, 8) - 0.5) * 0.3, 0, (hash(i, 9) - 0.5) * 0.3));
    }
    // рамка и крышка с лампой
    for (const yy of [y0, y1]) {
      B.add(G.box(), '#1f2328', M(cx, yy, z0, x1 - x0 + 0.02, 0.025, 0.02), { mat: 2 });
      B.add(G.box(), '#1f2328', M(cx, yy, z1, x1 - x0 + 0.02, 0.025, 0.02), { mat: 2 });
      B.add(G.box(), '#1f2328', M(x0, yy, cz, 0.02, 0.025, z1 - z0), { mat: 2 });
      B.add(G.box(), '#1f2328', M(x1, yy, cz, 0.02, 0.025, z1 - z0), { mat: 2 });
    }
    B.add(G.box(), '#2a2f36', M(cx, y1 + 0.03, cz, x1 - x0 + 0.04, 0.05, z1 - z0 + 0.04), { mat: 2 });
    B.add(G.box(), '#e8f6ff', M(cx, y1 + 0.004, cz, x1 - x0 - 0.2, 0.006, 0.05));
    g.add(B.build(BATCH_MAT, true));
    const water = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0 - 0.02, y1 - y0 - 0.06, z1 - z0 - 0.02), glassMat('#5fbfd0', 0.2));
    water.position.set(cx, (y0 + y1) / 2 - 0.02, cz);
    water.renderOrder = 1;
    g.add(water);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), glassMat());
    glass.position.set(cx, (y0 + y1) / 2, cz);
    glass.renderOrder = 2;
    g.add(glass);
    this.fishes = [];
    this.fishWrap = new THREE.Group();
    g.add(this.fishWrap);
    g.visible = false;
    this.inner.add(g);
  }
  /** Щит с рекордом и латунной табличкой, кубки и медали на полке. */
  buildTrophies() {
    const wx = ROOM.x0 + 0.02;
    this.shield = new THREE.Group();
    this.shield.position.set(wx + 0.12, by + 1.82, 10.25);
    this.inner.add(this.shield);
    const pl = (this.plate = canvas(512, 128));
    this.plateMesh = plane(0.5, 0.125, plateMat(pl.tex), wx + 0.07, by + 1.5, 10.25, Math.PI / 2);
    this.inner.add(this.plateMesh);
    // кубок: чаша, ножка, подставка, ручки
    const CB = new Batch();
    const GOLD = '#d29a24';
    CB.add(G.cyl(14, 1, 0.55), GOLD, M(0, 0.17, 0, 0.13, 0.13, 0.13), { grad: [0.75, 1.15] });
    CB.add(G.sph(14, 8), GOLD, M(0, 0.1, 0, 0.1, 0.06, 0.1));
    CB.add(G.cyl(8), GOLD, M(0, 0.06, 0, 0.025, 0.06, 0.025));
    CB.add(G.box(), '#3a2a1c', M(0, 0.018, 0, 0.09, 0.036, 0.09), { mat: 1 });
    for (const s of [-1, 1]) CB.add(G.torus(0.25, 10, Math.PI), GOLD, M(0, 0.18, s * 0.065, 0.08, 0.08, 0.08, 0, Math.PI / 2, s > 0 ? -Math.PI / 2 : Math.PI / 2));
    const cupMesh = CB.build(BATCH_MAT, true);
    this.cups = [];
    for (let i = 0; i < 5; i++) {
      const m = cupMesh.clone();
      m.position.set(wx + 0.14, by + 1.1, 9.25 + i * 0.2);
      m.visible = false;
      this.inner.add(m);
      this.cups.push(m);
    }
    // медаль на подставке: диск и лента
    const MB = new Batch();
    MB.add(G.cyl(16), '#d9a52e', M(0, 0.12, 0, 0.09, 0.012, 0.09, 0, 0, Math.PI / 2));
    MB.add(G.box(), '#c4302b', M(0, 0.2, -0.018, 0.006, 0.12, 0.03, 0.25, 0, 0));
    MB.add(G.box(), '#2f5d8a', M(0, 0.2, 0.018, 0.006, 0.12, 0.03, -0.25, 0, 0));
    MB.add(G.box(), '#3a2a1c', M(0.03, 0.03, 0, 0.06, 0.06, 0.07), { mat: 1 });
    const medMesh = MB.build(BATCH_MAT, true);
    this.medals = [];
    for (let i = 0; i < 6; i++) {
      const m = medMesh.clone();
      m.position.set(wx + 0.12, by + 1.1, 10.3 + i * 0.12);
      m.visible = false;
      this.inner.add(m);
      this.medals.push(m);
    }
  }
  /** Полка находок: бутылки (с запиской) и сундучки — по счёту находок. */
  buildFinds() {
    const sz = SHELF.z + 0.14;
    this.bottles = [];
    for (let i = 0; i < SHELF_BOTTLES; i++) {
      const m = itemModel('bottle');
      m.scale.setScalar(0.3);
      m.rotation.set(0, 0, 0.08 * (i % 2 ? 1 : -1));
      const row = i < 3 ? 1.05 : 1.5;
      m.position.set(SHELF.x0 + 0.22 + (i % 3) * 0.38, by + row + 0.12, sz);
      m.visible = false;
      this.inner.add(m);
      this.bottles.push(m);
    }
    this.chests = [];
    for (let i = 0; i < SHELF_CHESTS; i++) {
      const m = itemModel('chest');
      m.scale.setScalar(0.32);
      m.rotation.set(0, (i - 1) * 0.15, 0);
      m.position.set(SHELF.x0 + 0.2 + i * 0.4, by + 0.5 + 0.1, sz);
      m.visible = false;
      this.inner.add(m);
      this.chests.push(m);
    }
  }
  /** Доска с фотографиями: пробка и снимки — одной картинкой. */
  buildBoard() {
    const c = (this.board = canvas(1024, 640));
    const bw = BOARD.z1 - BOARD.z0;
    this.boardMesh = plane(bw, 0.9, plateMat(c.tex, 0), BOARD.x - 0.052, by + 1.45, (BOARD.z0 + BOARD.z1) / 2, -Math.PI / 2);
    this.inner.add(this.boardMesh);
    this.drawBoard([]);
  }
  /** Табличка «Продаётся»: столбик и щит лицом к дорожке. */
  buildSign() {
    const g = (this.sign = new THREE.Group());
    g.name = 'house-sign';
    const B = new Batch();
    B.add(G.box(), '#7a5230', M(SIGN.x, by + 0.65, SIGN.z, 0.08, 1.3, 0.08), { mat: 1 });
    B.add(G.box(), '#6b4a2c', M(SIGN.x - 0.02, by + 1.35, SIGN.z, 0.04, 0.62, 1.06), { mat: 1 });
    g.add(B.build(BATCH_MAT, true));
    const c = (this.signC = canvas(512, 288));
    g.add(plane(1.0, 0.5625, plateMat(c.tex, 0), SIGN.x + 0.005, by + 1.35, SIGN.z, Math.PI / 2));
    this.drawSign();
    this.scene.add(g);
  }
  drawSign() {
    const { g, tex } = this.signC;
    g.fillStyle = '#f3ead2';
    g.fillRect(0, 0, 512, 288);
    g.strokeStyle = '#7a5230';
    g.lineWidth = 10;
    g.strokeRect(5, 5, 502, 278);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#b42318';
    g.font = `italic 800 64px ${FONT}`;
    g.fillText('ПРОДАЁТСЯ', 256, 70);
    g.fillStyle = '#2b2118';
    g.font = `italic 600 44px ${FONT}`;
    g.fillText('домик рыбака', 256, 138, 470);
    g.font = `italic 800 48px ${FONT}`;
    g.fillText(`${fmtCoins(HOME_PRICE.house)} монет`, 256, 212, 460);
    tex.needsUpdate = true;
    if (typeof document !== 'undefined' && document.fonts && document.fonts.status !== 'loaded' && !this.fontWait) {
      this.fontWait = true;
      document.fonts.ready.then(() => {
        this.drawSign();
        this.drawNamePlate(this.owner || '');
        this.sig = '';
      });
    }
  }

  // ───── состояние ─────
  /** Показать домик (у кого-то в комнате он есть) или спрятать. → поменялось ли (тогда переснять карту света). */
  setShown(on) {
    on = !!on;
    if (on === this.shown) return false;
    this.shown = on;
    this.group.visible = on;
    this.sign.visible = !on;
    // столкновения: стены и мебель — только у стоящего домика
    for (let i = BOXES.length - 1; i >= 0; i--) if (BOXES[i].house) BOXES.splice(i, 1);
    for (let i = CIRCLES.length - 1; i >= 0; i--) if (CIRCLES[i].house) CIRCLES.splice(i, 1);
    if (on) {
      for (const b of HOUSE_BLOCKS) BOXES.push({ ...b });
      for (const c of HOUSE_CIRCLES) CIRCLES.push({ ...c });
    }
    // лампа — среди «кочующих» огней, пока домик стоит (и на карте ночного света)
    const sp = this.lights ? this.lights.spots : null;
    if (sp) {
      const i = sp.indexOf(this.lamp);
      if (on && i < 0) sp.push(this.lamp);
      if (!on && i >= 0) sp.splice(i, 1);
    }
    this.lamp.power = on ? 5 + this.night * 6 : 0;
    return true;
  }
  setNight(night) {
    this.night = night;
    this.lamp.power = this.shown ? 5 + night * 6 : 0;
  }
  /**
   * Что показать внутри. src — { name, b: [sp, w] | null, cu, md, aq: [sp] | null, fd: [бутылок, сундучков] }:
   * свой дом — из профиля, дом друга — из его карточки (shared/home.js: homeCard).
   */
  setContent(src) {
    const sig = src ? JSON.stringify([src.name, src.b, src.cu, src.md, src.aq, src.fd]) : '';
    if (sig === this.sig) return;
    this.sig = sig;
    this.content = src;
    if (!src) return;
    if ((src.name || '') !== this.owner) {
      this.owner = src.name || '';
      this.drawNamePlate(this.owner);
    }
    // рекорд на щите
    if (this.shieldFish) {
      this.shield.remove(this.shieldFish);
      this.shieldFish = null;
    }
    const b = src.b && FISH_BY_ID[src.b[0]] ? src.b : null;
    if (b) {
      const f = FISH_BY_ID[b[0]];
      const rel = Math.max(0, Math.min(1, (b[1] - f.w[0]) / Math.max(1e-6, f.w[1] - f.w[0])));
      const fish = buildFish(b[0]);
      fish.scale.setScalar(Math.min(1.02, 0.52 + 0.4 * rel + (f.rar >= 3 ? 0.08 : 0)));
      fish.rotation.set(0, Math.PI / 2, 0);
      fish.traverse((o) => o.isMesh && (o.castShadow = true));
      wetFish(fish, 0.45, 0);
      const h = new THREE.Group();
      h.rotation.x = -0.06;
      h.add(fish);
      this.shield.add(h);
      this.shieldFish = h;
    }
    this.drawPlate(b);
    this.cups.forEach((m, i) => (m.visible = i < (src.cu || 0)));
    this.medals.forEach((m, i) => (m.visible = i < (src.md || 0)));
    // находки
    const [nb, nc] = src.fd || [0, 0];
    this.bottles.forEach((m, i) => (m.visible = i < nb));
    this.chests.forEach((m, i) => (m.visible = i < nc));
    // аквариум
    this.tank.visible = !!src.aq;
    this.setFish(src.aq || []);
  }
  drawPlate(b) {
    const { g, tex } = this.plate;
    const gr = g.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0, b ? '#e9c873' : '#c9b48a');
    gr.addColorStop(0.45, b ? '#c39a43' : '#a8936a');
    gr.addColorStop(1, b ? '#8c6826' : '#7d6a49');
    g.fillStyle = gr;
    g.fillRect(0, 0, 512, 128);
    g.strokeStyle = 'rgba(60,36,8,0.8)';
    g.lineWidth = 5;
    g.strokeRect(8, 8, 496, 112);
    g.fillStyle = '#3a2508';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    if (b) {
      g.font = `italic 800 46px ${FONT}`;
      g.fillText(FISH_BY_ID[b[0]].name.toUpperCase(), 256, 46, 470);
      g.font = `italic 600 36px ${FONT}`;
      g.fillText(`рекорд дома · ${fmtW(b[1])}`, 256, 92, 470);
    } else {
      g.font = `italic 600 38px ${FONT}`;
      g.fillText('здесь будет рекорд', 256, 64, 470);
    }
    tex.needsUpdate = true;
  }
  /** Рыбки в аквариуме: каждая плавает к своей точке и поворачивает плавно. */
  setFish(list) {
    const key = list.join(',');
    if (key === this.fishKey) return;
    this.fishKey = key;
    for (const f of this.fishes) this.fishWrap.remove(f.o);
    this.fishes = [];
    const T = this.tankBox;
    list.slice(0, TANK_MAX).forEach((sp, i) => {
      if (!FISH_BY_ID[sp]) return;
      const o = buildFish(sp);
      const s = 0.16 + hash(i, 4) * 0.06;
      o.scale.setScalar(s);
      wetFish(o, 0.6, 0.5);
      const x = T.x0 + hash(i, 1) * (T.x1 - T.x0);
      const y = T.y0 + hash(i, 2) * (T.y1 - T.y0);
      const z = T.z0 + hash(i, 3) * (T.z1 - T.z0);
      o.position.set(x, y, z);
      this.fishWrap.add(o);
      this.fishes.push({ o, yaw: hash(i, 5) * TAU, to: new THREE.Vector3(x, y, z), wait: 0, ph: hash(i, 6) * 10, v: 0.06 + hash(i, 7) * 0.05 });
    });
  }
  /** Снимки на доску: [{ url }] — новые первыми, до шести. */
  setPhotos(list) {
    const pick = (list || []).slice(0, 6);
    const sig = pick.map((p) => p.id || p.at).join(',');
    if (sig === this.photoSig) return;
    this.photoSig = sig;
    const imgs = [];
    let left = pick.length;
    if (!left) return this.drawBoard([]);
    pick.forEach((p, i) => {
      const im = new Image();
      im.onload = im.onerror = () => {
        imgs[i] = im.naturalWidth ? im : null;
        if (--left === 0 && this.photoSig === sig) this.drawBoard(imgs);
      };
      im.src = p.url;
    });
  }
  drawBoard(imgs) {
    const { g, tex } = this.board;
    // пробка: тёплый фон с крапинками
    g.fillStyle = '#b98a55';
    g.fillRect(0, 0, 1024, 640);
    for (let i = 0; i < 1800; i++) {
      g.fillStyle = hash(i, 1) < 0.5 ? 'rgba(90,55,25,0.35)' : 'rgba(235,200,150,0.3)';
      g.fillRect(hash(i, 2) * 1024, hash(i, 3) * 640, 2 + hash(i, 4) * 4, 2 + hash(i, 5) * 3);
    }
    const real = imgs.filter(Boolean);
    if (!real.length) {
      g.save();
      g.translate(512, 320);
      g.rotate(-0.03);
      g.fillStyle = '#fbf6e8';
      g.fillRect(-250, -90, 500, 180);
      g.fillStyle = '#2b2118';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = `italic 600 40px ${FONT}`;
      g.fillText('Снимки (F) и открытки (P)', 0, -24, 470);
      g.fillText('появятся здесь', 0, 28, 470);
      g.restore();
    }
    real.forEach((im, i) => {
      const col = i % 3;
      const row = Math.floor(i / 3);
      const cx = 180 + col * 332;
      const cy = 165 + row * 305;
      const w = 290;
      const h = Math.round((w * im.naturalHeight) / im.naturalWidth);
      g.save();
      g.translate(cx, cy);
      g.rotate((hash(i, 9) - 0.5) * 0.12);
      g.fillStyle = 'rgba(0,0,0,0.25)';
      g.fillRect(-w / 2 - 10, -h / 2 - 8, w + 24, h + 46);
      g.fillStyle = '#fbf8f0';
      g.fillRect(-w / 2 - 14, -h / 2 - 12, w + 28, h + 50);
      g.drawImage(im, -w / 2, -h / 2, w, h);
      g.fillStyle = ['#c4302b', '#2f5d8a', '#e3b341'][i % 3];
      g.beginPath();
      g.arc(0, -h / 2 - 2, 9, 0, TAU);
      g.fill();
      g.restore();
    });
    tex.needsUpdate = true;
  }

  // ───── каждый кадр ─────
  /** cam — камера; people — [{ x, z }] всех на базе (дверь открывается перед любым); onDoor(open, dist) — звук. */
  update(dt, t, cam, people, onDoor) {
    if (!this.shown) return;
    const p = cam.position;
    const near = Math.hypot(p.x - HDOOR_C.x, p.z - HDOOR_C.z);
    this.inner.visible = near < 16;
    let want = false;
    for (const q of people) if (Math.hypot(q.x - HDOOR_C.x, q.z - HDOOR_C.z) < 2.2) want = true;
    const d = this.door;
    if (want !== d.open) {
      d.open = want;
      if (onDoor) onDoor(want, near);
    }
    d.a += ((want ? 1 : 0) - d.a) * (1 - Math.exp(-dt * (want ? 6 : 3.2)));
    if (this.doorPiv) this.doorPiv.rotation.y = -1.5 * d.a * (1 + 0.04 * Math.sin(d.a * Math.PI));
    if (!this.inner.visible || !this.tank.visible) return;
    const T = this.tankBox;
    for (const f of this.fishes) {
      const o = f.o;
      const dx = f.to.x - o.position.x;
      const dy = f.to.y - o.position.y;
      const dz = f.to.z - o.position.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist < 0.04) {
        f.wait -= dt;
        if (f.wait <= 0) {
          f.to.set(T.x0 + Math.random() * (T.x1 - T.x0), T.y0 + Math.random() * (T.y1 - T.y0), T.z0 + Math.random() * (T.z1 - T.z0));
          f.wait = 0.5 + Math.random() * 2.5;
        }
      } else {
        const want = Math.atan2(dx, dz) - Math.PI / 2;
        let da = want - f.yaw;
        da = Math.atan2(Math.sin(da), Math.cos(da));
        f.yaw += da * Math.min(1, dt * 2.5);
        const k = Math.min(1, (f.v * dt) / dist) * Math.max(0, Math.cos(da));
        o.position.x += dx * k;
        o.position.y += dy * k;
        o.position.z += dz * k;
      }
      o.rotation.set(0, f.yaw, 0);
      wiggleFish(o, t * 0.7 + f.ph, dist < 0.04 ? 0.25 : 0.6);
    }
  }
  /** На что смотрит игрок в домике (для подсказки «E»): 'shelf' | 'aqua' | 'board' | 'trophy' | null. */
  target(cam, maxD = 2.2) {
    if (!this.shown) return null;
    const p = cam.position;
    if (!inHouse(p.x, p.z)) return null;
    const dir = cam.getWorldDirection(new THREE.Vector3());
    let best = null;
    let bd = 0.82;
    for (const [k, s] of Object.entries(SPOTS)) {
      const dx = s.x - p.x;
      const dy = by + s.y - p.y;
      const dz = s.z - p.z;
      const l = Math.hypot(dx, dy, dz);
      if (l > maxD) continue;
      const dot = (dx * dir.x + dy * dir.y + dz * dir.z) / l;
      if (dot > bd) {
        bd = dot;
        best = k;
      }
    }
    return best;
  }
  /** Табличка «Продаётся» рядом (пока домика нет). */
  nearSign(x, z) {
    return !this.shown && Math.hypot(x - SIGN.x, z - SIGN.z) < 2.0;
  }
  state() {
    return { shown: this.shown, door: this.door.a, owner: this.owner, fish: this.fishes.length, cups: this.cups.filter((m) => m.visible).length, medals: this.medals.filter((m) => m.visible).length, bottles: this.bottles.filter((m) => m.visible).length, chests: this.chests.filter((m) => m.visible).length, tank: this.tank.visible, record: this.content && this.content.b ? this.content.b[0] : null, photos: this.photoSig ? this.photoSig.split(',').length : 0, inner: this.inner.visible, blocks: BOXES.filter((b) => b.house).length };
  }
}
