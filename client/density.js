// Плотность мира (этап 48): мелочи, из-за которых в бухте живут люди.
//  • Стена трофеев на западной стене лавки: свои рекордные рыбы на деревянных щитах, под каждой — латунная табличка
//    с весом, датой и тем, кто помог подсачить. Пустые щиты ждут новых рекордов. Есть на каждой локации.
//  • На базе в бухте: стол для разделки рыбы у края настила (на нём — разделочная доска, нож, рыба и ведро, рядом —
//    чайки: подойдёшь — взлетят), велосипед у стены лавки, бельевая верёвка за рынком, рыболовная сеть сохнет на кольях
//    на пляже. Бельё и сеть колышутся по ветру — тому же, что гонит флаги.
//  • У кромки воды на пляжах: полоса выброшенных морем водорослей там, где кончается накат, ракушки на мокром песке,
//    выбеленные солнцем палки. Рисуется только то, что рядом с игроком: несколько вызовов отрисовки на весь берег.
import * as THREE from 'three';
import { Batch, G, M, BATCH_MAT } from './batch.js';
import { groundH, deckAt, DECK_Y, HAS, SPAWN } from './terrain.js';
import { LOC_ID } from './loc/id.js';
import { patchModel, detail } from './surface.js';
import { loadModel, modelInfo, spawn } from './models.js';
import { buildFish, wetFish } from './fish3d.js';
import { heroes, loadManifest } from './hero.js';
import { fmtW } from '../shared/data.js';
import { topTrophies } from '../shared/logic.js';
import { PERCHED } from './envmodels.js';
import { wind } from './flags.js';
import { rng, TAU } from './util.js';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();
const UP = new THREE.Vector3(0, 1, 0);

/** Трубка от a до b (цилиндр по оси Y, вытянутый между точками) — для рамы велосипеда, кольев, верёвок. */
function tube(add, a, b, r, color, seg = 6, opts = null) {
  _v.subVectors(b, a);
  const len = _v.length();
  _q.setFromUnitVectors(UP, _v.normalize());
  const m = new THREE.Matrix4().compose(new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5), _q, _s.set(r * 2, len, r * 2));
  add(G.cyl(seg), color, m, opts);
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// ── полотно на ветру: бельё и сеть ──
const CLOTH_U = {
  uT: { value: 0 },
  uWind: { value: 0.3 },
  uWindDir: { value: new THREE.Vector2(1, 0) }
};
/** Висит сверху, низ (aHang = 1) относит ветром и треплет; верх (0) держит верёвка. */
function clothMat(opts) {
  const m = new THREE.MeshStandardMaterial({
    roughness: 0.92,
    metalness: 0,
    side: THREE.DoubleSide,
    ...opts
  });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, CLOTH_U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uT, uWind;\nuniform vec2 uWindDir;\nattribute float aHang;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        {
          float k = aHang;
          float ph = uT * (1.6 + 3.2 * uWind) + position.x * 1.9 + position.z * 1.3;
          float push = (0.06 + 0.3 * uWind) * k + sin(ph) * (0.03 + 0.07 * uWind) * k + sin(ph * 2.3 + position.y * 5.0) * 0.02 * uWind * k;
          transformed.xz += uWindDir * push;
          transformed.y += push * push * 0.35;
        }`
      );
  };
  m.customProgramCacheKey = () => 'cloth48' + (opts && opts.map ? 'm' : '');
  return m;
}
/** Сетка полотна: ширина w (вдоль dir от a), высота h; nx × ny клеток; цвет по вершинам; aHang — доля от верха. */
class ClothBatch {
  constructor() {
    this.pos = [];
    this.col = [];
    this.uv = [];
    this.hang = [];
    this.idx = [];
  }
  /** Прямоугольник (или фигура по маске shape(u, v) → false — дырка) висит от точки a вдоль dir. */
  add(a, dir, w, h, color, { nx = 4, ny = 5, shape = null, sag = 0, slope = 0, uv = [0, 0, 1, 1], tint = null, fold = 0, drop = null } = {}) {
    const base = this.pos.length / 3;
    _c.set(color);
    for (let j = 0; j <= ny; j++)
      for (let i = 0; i <= nx; i++) {
        const u = i / nx;
        const v = j / ny;
        const top = a.y + slope * u - sag * 4 * u * (1 - u);
        // складки поперёк полотна (сеть висит волнами), низ — фестонами
        const f = fold * Math.sin(u * w * 4.2) * (0.25 + 0.75 * v);
        const hh = drop ? h * drop(u) : h;
        this.pos.push(a.x + dir.x * w * u - dir.z * f, top - hh * v, a.z + dir.z * w * u + dir.x * f);
        const k = tint ? tint(u, v) : 1;
        this.col.push(_c.r * k, _c.g * k, _c.b * k);
        this.uv.push(uv[0] + (uv[2] - uv[0]) * u, uv[3] - (uv[3] - uv[1]) * v);
        this.hang.push(v);
      }
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        if (shape && !shape((i + 0.5) / nx, (j + 0.5) / ny)) continue;
        const p = base + j * (nx + 1) + i;
        this.idx.push(p, p + nx + 1, p + 1, p + 1, p + nx + 1, p + nx + 2);
      }
  }
  build(mat) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('aHang', new THREE.Float32BufferAttribute(this.hang, 1));
    g.setIndex(this.idx);
    g.computeVertexNormals();
    g.computeBoundingSphere();
    g.boundingSphere.radius += 1; // ветер выносит полотно за исходные границы
    const m = new THREE.Mesh(g, mat);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }
}
/** Сеть: ромбическая ячейка с узлами; прозрачное — дыры. */
function netTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 128, 128);
  g.strokeStyle = '#fff';
  g.lineWidth = 5;
  for (let k = -128; k <= 256; k += 32) {
    g.beginPath();
    g.moveTo(k, 0);
    g.lineTo(k + 128, 128);
    g.stroke();
    g.beginPath();
    g.moveTo(k, 128);
    g.lineTo(k + 128, 0);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// ── стена трофеев ──
const WALL = { x: -13.0, z0: 10.75, z1: 15.05 }; // западная стена лавки (scenery.js: buildShack — x0, z0…z1)
const SLOT_Z = [11.45, 12.9, 14.35];
const SLOT_Y = [1.98, 1.33]; // над настилом
const SHIELD = { w: 1.3, h: 0.62 };
const PLATE = { w: 0.52, h: 0.12, dy: -0.22 };
class TrophyWall {
  constructor(scene, B) {
    const by = DECK_Y;
    const x = WALL.x - 0.17; // наружная сторона стены (у сруба брёвна выступают сильнее всех — ставим поверх)
    this.x = x;
    const zc = (WALL.z0 + WALL.z1) / 2;
    // доска из пяти тёмных досок под лаком, рамка посветлее
    const planks = 5;
    const y0 = by + 0.9;
    const y1 = by + 2.52;
    for (let i = 0; i < planks; i++) {
      const h = (y1 - y0) / planks;
      B.add(G.box(), i % 2 ? '#5a3a22' : '#4d311c', M(x, y0 + h * (i + 0.5), zc, 0.05, h * 0.97, WALL.z1 - WALL.z0), { mat: 1 });
    }
    for (const [yy, hh] of [
      [y0 - 0.03, 0.06],
      [y1 + 0.03, 0.06]
    ])
      B.add(G.box(), '#8a5a32', M(x - 0.01, yy, zc, 0.07, hh, WALL.z1 - WALL.z0 + 0.12), { mat: 1 });
    for (const zz of [WALL.z0 - 0.03, WALL.z1 + 0.03]) B.add(G.box(), '#8a5a32', M(x - 0.01, (y0 + y1) / 2, zz, 0.07, y1 - y0 + 0.12, 0.06), { mat: 1 });
    // щиты: тёмный овал на светлом ободе
    this.slots = [];
    for (const sy of SLOT_Y)
      for (const sz of SLOT_Z) {
        const y = by + sy;
        B.add(G.sph(20, 10), '#a2733f', M(x - 0.03, y, sz, 0.05, SHIELD.h + 0.06, SHIELD.w + 0.06), { mat: 1 });
        B.add(G.sph(20, 10), '#3e2414', M(x - 0.05, y, sz, 0.05, SHIELD.h, SHIELD.w), { mat: 1 });
        const g = new THREE.Group();
        g.position.set(x - 0.13, y + 0.06, sz);
        g.name = 'trophy-slot';
        scene.add(g);
        this.slots.push({ g, y, z: sz, fish: null, key: '' });
      }
    // латунные таблички и вывеска — одна текстура на всё
    const cv = (this.cv = document.createElement('canvas'));
    cv.width = 1024;
    cv.height = 512;
    this.tex = new THREE.CanvasTexture(cv);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.anisotropy = 8;
    const P = [];
    const U = [];
    const I = [];
    const quad = (y, z, w, h, u0, v0, u1, v1) => {
      const b = P.length / 3;
      const xx = x - 0.085;
      // смотрящий стоит западнее стены и смотрит на восток: +z у него справа
      P.push(xx, y - h / 2, z - w / 2, xx, y - h / 2, z + w / 2, xx, y + h / 2, z - w / 2, xx, y + h / 2, z + w / 2);
      U.push(u0, v0, u1, v0, u0, v1, u1, v1);
      I.push(b, b + 1, b + 2, b + 2, b + 1, b + 3);
    };
    this.slots.forEach((s, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      quad(s.y + PLATE.dy, s.z, PLATE.w, PLATE.h, col * 0.5, 1 - (row + 1) * 0.25, col * 0.5 + 0.5, 1 - row * 0.25);
    });
    quad(by + 2.405, zc, 1.5, 0.19, 0, 0, 1, 0.25); // вывеска «ТРОФЕИ» — нижняя полоса текстуры
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    g.setIndex(I);
    g.computeVertexNormals();
    const plates = new THREE.Mesh(
      g,
      new THREE.MeshStandardMaterial({
        map: this.tex,
        roughness: 0.42,
        metalness: 0.45
      })
    );
    plates.name = 'trophy-plates';
    plates.receiveShadow = true;
    scene.add(plates);
    this.plates = plates;
    this.sig = null;
    this.at = 0;
  }
  /** Сверить стену с профилем (раз в пару секунд): поменялись рекорды — перерисовать таблички и сменить рыб. */
  sync(p, now) {
    if (now - this.at < 1.5 || !heroes.ready) return; // до списка моделей рыба вышла бы самодельной
    this.at = now;
    const top = topTrophies(p);
    const name = (p && p.name) || '';
    const sig = top.map((t) => `${t.sp}:${t.e.best}:${t.e.at || 0}:${t.e.by || ''}`).join('|') + '#' + name;
    if (sig === this.sig) return;
    this.sig = sig;
    // шрифт вывесок подгружается: до него — запасной, после — перерисуем
    if (typeof document !== 'undefined' && document.fonts && document.fonts.status !== 'loaded') document.fonts.ready.then(() => (this.sig = null));
    this.draw(top, name);
    this.slots.forEach((s, i) => {
      const t = top[i];
      const key = t ? t.sp + ':' + t.rel.toFixed(2) : '';
      if (key === s.key) return;
      s.key = key;
      if (s.fish) {
        s.g.remove(s.fish);
        s.fish = null;
      }
      if (!t) return;
      // рыба на щите: боком к смотрящему, голова в одну сторону у всех; крупная — почти во весь щит
      const fish = buildFish(t.sp);
      const L = Math.min(1.08, 0.56 + 0.42 * t.rel + (t.f.rar >= 3 ? 0.08 : 0));
      fish.scale.setScalar(L);
      fish.rotation.set(0, -Math.PI / 2, 0);
      const holder = new THREE.Group();
      holder.rotation.x = (i % 2 ? -1 : 1) * 0.07; // чуть наискось — как прибивают трофеи
      holder.add(fish);
      fish.traverse((o) => {
        if (o.isMesh) o.castShadow = true;
      });
      wetFish(fish, 0.45, 0); // покрыта лаком: блестит, как мокрая
      s.fish = holder;
      s.g.add(holder);
    });
  }
  draw(top, name) {
    const g = this.cv.getContext('2d');
    const W = 512;
    const H = 128;
    const FONT = '"Sofia Sans Extra Condensed", "Arial Narrow", sans-serif';
    g.clearRect(0, 0, 1024, 512);
    for (let i = 0; i < 6; i++) {
      const x0 = (i % 2) * W;
      const y0 = Math.floor(i / 2) * H;
      const t = top[i];
      // латунь: полоса блика сверху, тёмная кромка, два шурупа
      const gr = g.createLinearGradient(0, y0, 0, y0 + H);
      gr.addColorStop(0, t ? '#e9c873' : '#c9b48a');
      gr.addColorStop(0.45, t ? '#c39a43' : '#a8936a');
      gr.addColorStop(1, t ? '#8c6826' : '#7d6a49');
      g.fillStyle = gr;
      g.fillRect(x0 + 4, y0 + 4, W - 8, H - 8);
      g.strokeStyle = 'rgba(60,36,8,0.8)';
      g.lineWidth = 5;
      g.strokeRect(x0 + 8, y0 + 8, W - 16, H - 16);
      for (const sx of [x0 + 26, x0 + W - 26]) {
        g.fillStyle = '#6b4c1c';
        g.beginPath();
        g.arc(sx, y0 + H / 2, 8, 0, TAU);
        g.fill();
        g.strokeStyle = '#f3dc9a';
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(sx - 5, y0 + H / 2);
        g.lineTo(sx + 5, y0 + H / 2);
        g.stroke();
      }
      g.textAlign = 'center';
      g.fillStyle = '#2b1a06';
      if (!t) {
        g.font = `italic 700 40px ${FONT}`;
        g.fillText('место для трофея', x0 + W / 2, y0 + H / 2 + 14);
        continue;
      }
      g.font = `italic 900 50px ${FONT}`;
      g.fillText(`${t.f.name} · ${fmtW(t.e.best)}`, x0 + W / 2, y0 + 56, W - 80);
      const when = t.e.at
        ? new Date(t.e.at)
            .toLocaleDateString('ru-RU', {
              day: 'numeric',
              month: 'long',
              year: 'numeric'
            })
            .replace(' г.', '')
        : '';
      const who = t.e.by ? `подсачил ${t.e.by}` : '';
      const line2 = [when, who].filter(Boolean).join(' · ') || (t.e.n > 1 ? `лучшая из ${t.e.n}` : 'первая пойманная');
      g.font = `italic 700 36px ${FONT}`;
      g.fillText(line2, x0 + W / 2, y0 + 100, W - 80);
    }
    // вывеска: тёмная доска с резной надписью
    const y0 = 384;
    g.fillStyle = '#3a2412';
    g.fillRect(0, y0, 1024, 128);
    g.fillStyle = '#6e4626';
    g.fillRect(0, y0 + 6, 1024, 6);
    g.fillRect(0, y0 + 116, 1024, 6);
    g.textAlign = 'center';
    g.font = `italic 900 92px ${FONT}`;
    g.fillStyle = '#f2d48a';
    const nm = name && name !== 'Рыбак' ? `ТРОФЕИ · ${name.toUpperCase()}` : 'ТРОФЕИ';
    g.fillText(nm, 512, y0 + 96, 980);
    this.tex.needsUpdate = true;
  }
}

// ── стол для разделки рыбы, велосипед, бельё, сеть: только на базе в бухте ──
function buildBase(scene, B, r) {
  const by = DECK_Y;
  const out = { gulls: [], cloth: null, net: null };
  // Стол у восточного края настила, над водой: обрезки — сразу в воду
  {
    const tx = 5.15;
    const tz = 11.2;
    const add = (geo, c, m, o) => B.add(geo, c, new THREE.Matrix4().makeTranslation(tx, by, tz).multiply(m), o);
    for (const [lx, lz] of [
      [-0.3, -0.72],
      [0.3, -0.72],
      [-0.3, 0.72],
      [0.3, 0.72]
    ])
      add(G.box(), '#6e4a2c', M(lx, 0.44, lz, 0.09, 0.88, 0.09), { mat: 1 });
    add(G.box(), '#6e4a2c', M(0, 0.18, 0, 0.62, 0.05, 1.46), { mat: 1 }); // полка
    for (let i = 0; i < 4; i++) add(G.box(), i % 2 ? '#9a6f45' : '#8b6340', M(-0.27 + i * 0.18, 0.9, 0, 0.17, 0.05, 1.7), { mat: 1 });
    add(G.box(), '#d8c3a0', M(-0.02, 0.935, -0.2, 0.42, 0.025, 0.62), {
      mat: 1
    }); // разделочная доска
    add(G.box(), '#b9c0c6', M(0.12, 0.952, 0.25, 0.03, 0.006, 0.2, 0, 0.3, 0)); // лезвие ножа
    add(G.box(), '#2b1c12', M(0.09, 0.955, 0.4, 0.035, 0.02, 0.11, 0, 0.3, 0));
    add(G.box(), '#3f7fbf', M(0.0, 0.26, 0.4, 0.42, 0.14, 0.5)); // таз под столом
    add(G.torus(0.22, 16), '#3c8a4a', M(-0.62, 0.05, -0.55, 0.5, 0.5, 0.5, Math.PI / 2, 0, 0)); // свёрнутый шланг
    add(G.torus(0.22, 16), '#3c8a4a', M(-0.62, 0.1, -0.55, 0.44, 0.44, 0.44, Math.PI / 2, 0, 0));
    add(G.box(), '#9b7448', M(-0.7, 0.22, 0.75, 0.5, 0.44, 0.4, 0, 0.25, 0), {
      mat: 1
    }); // ящик для улова
    add(G.box(), '#c9dde6', M(-0.7, 0.45, 0.75, 0.46, 0.04, 0.36, 0, 0.25, 0)); // лёд в ящике
    for (let i = 0; i < 5; i++)
      add(G.ico(0), ['#c86b5a', '#d9d4c8', '#b35848'][i % 3], M(-0.1 + r() * 0.2, 0.945, -0.32 + r() * 0.3, 0.05, 0.025, 0.07), { flat: true }); // обрезки
    // рыба на доске и ведро рядом
    const f = buildFish(LOC_ID === 'lake' ? 'okun' : 'skumbria');
    f.scale.setScalar(0.38);
    f.rotation.set(Math.PI / 2, 0.4, 0, 'YXZ');
    f.position.set(tx - 0.02, by + 0.975, tz - 0.18);
    scene.add(f);
    loadManifest().then(() => {
      if (modelInfo('prop-bucket'))
        loadModel('prop-bucket').then(
          (tpl) => {
            if (!tpl.patched) {
              tpl.patched = true;
              tpl.scene.traverse((o) => o.isMesh && patchModel(o.material));
            }
            const o = spawn(tpl);
            o.scale.setScalar(0.55);
            o.position.set(tx - 0.55, by, tz + 0.55);
            scene.add(o);
          },
          () => {}
        );
      // чайки: одна на краю стола, вторая — на настиле рядом. Подойдёшь ближе шести метров — взлетят (scenery.js)
      if (modelInfo('env-seagull'))
        loadModel('env-seagull').then(
          (tpl) => {
            if (!tpl.patched) {
              tpl.patched = true;
              tpl.scene.traverse((o) => o.isMesh && patchModel(o.material));
            }
            for (const [gx, gy, gz, ry] of [
              [tx + 0.18, by + 0.925, tz + 0.72, 2.6],
              [tx + 0.5, by, tz - 1.6, 1.2]
            ]) {
              if (PERCHED.length >= 10) break; // столько взлетающих чаек умеет scenery.js (PMAX)
              const o = spawn(tpl);
              o.scale.setScalar(0.5);
              o.position.set(gx, gy, gz);
              o.rotation.y = ry;
              scene.add(o);
              PERCHED.push({ o, ry, pile: null, ph: ry * 3, turn: 0 });
              out.gulls.push(o);
            }
          },
          () => {}
        );
    });
  }
  // Велосипед у южной стены лавки: прислонён к стене, в корзинке — свёрток
  {
    const base = new THREE.Matrix4().compose(V(-10.4, by, 15.95), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.17, 0.04, 0, 'YXZ')), V(1, 1, 1));
    const add = (geo, c, m, o) => B.add(geo, c, base.clone().multiply(m), o);
    const FR = '#2f9e8f';
    const R0 = V(-0.52, 0.34, 0);
    const F0 = V(0.53, 0.34, 0);
    const BB = V(-0.05, 0.3, 0);
    const S0 = V(-0.2, 0.84, 0);
    const H1 = V(0.36, 0.88, 0);
    const H2 = V(0.42, 0.7, 0);
    for (const c of [R0, F0]) {
      add(G.torus(0.07, 20), '#1d1d1f', M(c.x, c.y, 0, 0.68, 0.68, 0.68)); // шина
      add(G.torus(0.04, 20), '#c9ced3', M(c.x, c.y, 0, 0.6, 0.6, 0.6)); // обод
      for (let k = 0; k < 6; k++) add(G.box(), '#aeb4ba', M(c.x, c.y, 0, 0.006, 0.58, 0.006, 0, 0, (k * Math.PI) / 6));
      add(G.cyl(8), '#8d939a', M(c.x, c.y, 0, 0.05, 0.1, 0.05, Math.PI / 2, 0, 0));
    }
    tube(add, BB, S0, 0.018, FR);
    tube(add, S0, H1, 0.017, FR);
    tube(add, BB, H2, 0.02, FR);
    tube(add, H1, H2, 0.022, FR);
    for (const z of [-0.045, 0.045]) {
      tube(add, BB, V(R0.x, R0.y, z), 0.011, FR);
      tube(add, S0, V(R0.x, R0.y, z), 0.011, FR);
      tube(add, H2, V(F0.x, F0.y, z), 0.012, '#c9ced3');
    }
    tube(add, H1, V(0.33, 0.98, 0), 0.014, '#c9ced3');
    tube(add, V(0.31, 0.98, -0.27), V(0.31, 0.98, 0.27), 0.012, '#c9ced3');
    for (const z of [-0.25, 0.25]) tube(add, V(0.31, 0.98, z - 0.05), V(0.31, 0.98, z + 0.05), 0.018, '#2a2a2a');
    tube(add, S0, V(-0.23, 0.95, 0), 0.012, '#c9ced3');
    add(G.box(), '#5a3a26', M(-0.25, 0.97, 0, 0.26, 0.05, 0.13)); // седло
    add(G.box(), '#7a5a3a', M(-0.05, 0.3, 0.07, 0.16, 0.02, 0.05, 0, 0, 0.6)); // шатун с педалью
    add(G.box(), '#c49a5c', M(0.62, 0.9, 0, 0.3, 0.2, 0.34), { mat: 5 }); // плетёная корзинка
    add(G.box(), '#e8e2d2', M(0.62, 0.99, 0.03, 0.18, 0.06, 0.16)); // свёрток в газете
    add(G.box(), '#2f9e8f', M(0.58, 0.55, 0, 0.36, 0.02, 0.14, 0, 0, -0.35)); // щиток
  }
  // Бельё на верёвке за рынком: два столба, верёвка с провисом, рубашки, полотенца, брюки
  {
    const a = V(-5.2, groundH(-5.2, 18.7), 18.7);
    const b = V(0.8, groundH(0.8, 18.5), 18.5);
    const top = 1.9;
    for (const p of [a, b]) {
      B.add(G.cyl(7), '#7a5434', M(p.x, p.y + top / 2 + 0.05, p.z, 0.1, top + 0.1, 0.1), { mat: 1 });
      B.add(G.box(), '#7a5434', M(p.x, p.y + top - 0.04, p.z, 0.06, 0.06, 0.5), { mat: 1 });
    }
    const dir = V(b.x - a.x, 0, b.z - a.z);
    const len = dir.length();
    dir.normalize();
    const ya = a.y + top;
    const yb = b.y + top;
    const sag = 0.16;
    const lineY = (u) => ya + (yb - ya) * u - sag * 4 * u * (1 - u);
    // верёвка: короткие отрезки по провису
    for (let i = 0; i < 10; i++) {
      const u0 = i / 10;
      const u1 = (i + 1) / 10;
      tube(
        (g, c, m) => B.add(g, c, m),
        V(a.x + dir.x * len * u0, lineY(u0), a.z + dir.z * len * u0),
        V(a.x + dir.x * len * u1, lineY(u1), a.z + dir.z * len * u1),
        0.008,
        '#e8e2d2',
        4
      );
    }
    const C = new ClothBatch();
    const items = [
      ['shirt', 0.08, 0.62, 0.7, '#3d7cc9'],
      ['towel', 0.2, 0.5, 0.82, '#f2f0ea'],
      ['pants', 0.33, 0.45, 0.92, '#344a6b'],
      ['towel', 0.46, 0.55, 0.7, '#e0574a'],
      ['shirt', 0.6, 0.6, 0.66, '#f2d16b'],
      ['sheet', 0.74, 0.9, 1.05, '#eef3f8'],
      ['sock', 0.9, 0.1, 0.24, '#d23a3a'],
      ['sock', 0.93, 0.1, 0.24, '#d23a3a']
    ];
    for (const [kind, u, w, h, color] of items) {
      const p = V(a.x + dir.x * len * u, lineY(u + (w / len) * 0.5) + 0.02, a.z + dir.z * len * u);
      const shape = kind === 'shirt' ? (s, t) => t < 0.38 || (s > 0.26 && s < 0.74) : kind === 'pants' ? (s, t) => t < 0.3 || s < 0.42 || s > 0.58 : null;
      // полосы у полотенца, клетка у простыни — оттенком по вершинам
      const tint =
        kind === 'towel'
          ? (s, t) => ((t > 0.12 && t < 0.2) || (t > 0.8 && t < 0.88) ? 0.72 : 1)
          : kind === 'sheet'
            ? (s, t) => ((Math.floor(s * 6) + Math.floor(t * 6)) % 2 ? 0.93 : 1)
            : null;
      C.add(p, dir, w, h, color, {
        nx: kind === 'sock' ? 1 : 6,
        ny: kind === 'sock' ? 2 : 6,
        shape,
        sag: 0,
        tint
      });
      // прищепки
      for (const k of kind === 'sock' ? [0.5] : [0.08, 0.92])
        B.add(G.box(), ['#f2c14e', '#4cae6a', '#e05b8a'][Math.floor(u * 10) % 3], M(p.x + dir.x * w * k, p.y + 0.02, p.z + dir.z * w * k, 0.025, 0.07, 0.02));
    }
    out.cloth = C.build(clothMat({ vertexColors: true }));
    out.cloth.name = 'laundry';
    scene.add(out.cloth);
  }
  // Сеть сохнет на кольях на западном пляже; на верхней верёвке — пробковые поплавки
  {
    const a = V(-27.8, groundH(-27.8, 18), 18);
    const b = V(-24.2, groundH(-24.2, 19.2), 19.2);
    const top = 1.95;
    for (const p of [a, b])
      tube((g, c, m, o) => B.add(g, c, m, o), V(p.x, p.y - 0.2, p.z), V(p.x + 0.04, p.y + top + 0.1, p.z), 0.05, '#8a6a48', 7, { mat: 1 });
    const dir = V(b.x - a.x, 0, b.z - a.z);
    const len = dir.length();
    dir.normalize();
    const ya = a.y + top;
    const yb = b.y + top;
    const C = new ClothBatch();
    // сеть провисает между кольями; низ неровный — подхвачена в двух местах
    C.add(V(a.x, ya, a.z), dir, len, 1.25, '#5f8a7c', {
      nx: 24,
      ny: 7,
      sag: 0.2,
      slope: yb - ya,
      fold: 0.09,
      drop: (u) => 1 - 0.32 * Math.abs(Math.sin(u * 7.5)),
      uv: [0, 0, len * 3.2, 1.25 * 3.2],
      tint: (s, t) => 0.82 + 0.18 * Math.sin(s * 9 + t * 4)
    });
    for (let i = 1; i < 12; i++) {
      const u = i / 12;
      B.add(
        G.sph(8, 6),
        i % 2 ? '#c98f4a' : '#b87c3a',
        M(a.x + dir.x * len * u, ya + (yb - ya) * u - 0.2 * 4 * u * (1 - u) + 0.02, a.z + dir.z * len * u, 0.07, 0.05, 0.11, 0, Math.atan2(-dir.z, dir.x), 0)
      );
    }
    const map = netTexture();
    out.net = C.build(
      clothMat({
        vertexColors: true,
        map,
        alphaTest: 0.45,
        transparent: false
      })
    );
    out.net.castShadow = true;
    out.net.name = 'drying-net';
    scene.add(out.net);
    // у кольев — моток верёвки и ящик с поплавками
    B.add(G.torus(0.3, 14), '#d9c79a', M(a.x + 0.5, a.y + 0.05, a.z + 0.55, 0.45, 0.45, 0.45, Math.PI / 2, 0, 0), { mat: 5 });
    B.add(G.box(), '#7c5a3a', M(b.x - 0.45, b.y + 0.18, b.z + 0.6, 0.6, 0.36, 0.42, 0, 0.3, 0), { mat: 1 });
  }
  return out;
}

// ── мелочь у кромки воды ──
/** Пучок водорослей: несколько лент, лежащих на песке вразнобой. Ось — вокруг (0, 0, 0), всё в пределах 0,6 м. */
function wrackGeometry(r) {
  const P = [];
  const Cc = [];
  const I = [];
  const cols = ['#3f4c22', '#53462a', '#2f4426', '#5f5a2c', '#4a3d24'];
  for (let k = 0; k < 9; k++) {
    const len = 0.3 + r() * 0.5;
    const w = 0.025 + r() * 0.03;
    const a = r() * TAU;
    const x0 = (r() - 0.5) * 0.3;
    const z0 = (r() - 0.5) * 0.3;
    const y = 0.014 + k * 0.004;
    _c.set(cols[k % cols.length]);
    const n = 6;
    const b = P.length / 3;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const wave = Math.sin(t * 5 + k) * 0.06;
      const cx = x0 + Math.cos(a) * len * t - Math.sin(a) * wave;
      const cz = z0 + Math.sin(a) * len * t + Math.cos(a) * wave;
      const ww = w * (1 - t * 0.6);
      P.push(cx - Math.sin(a) * ww, y, cz + Math.cos(a) * ww, cx + Math.sin(a) * ww, y, cz - Math.cos(a) * ww);
      const sh = 0.85 + 0.3 * r();
      Cc.push(_c.r * sh, _c.g * sh, _c.b * sh, _c.r * sh, _c.g * sh, _c.b * sh);
      if (i < n) I.push(b + i * 2, b + i * 2 + 2, b + i * 2 + 1, b + i * 2 + 2, b + i * 2 + 3, b + i * 2 + 1); // лицом вверх
    }
  }
  // пузырьки фукуса — горошины на лентах
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(Cc, 3));
  geo.setIndex(I);
  const nrm = new Float32Array(P.length);
  for (let i = 1; i < nrm.length; i += 3) nrm[i] = 1;
  geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  return geo;
}
/** Ракушка-гребешок: веер из рёбер, чуть выпуклый. Радиус 0,5 — копия масштабирует. */
function shellGeometry() {
  const P = [];
  const I = [];
  const C = [];
  const n = 9;
  P.push(0, 0.12, 0);
  C.push(1, 1, 1);
  for (let i = 0; i <= n; i++) {
    const a = -1.25 + (2.5 * i) / n;
    const rib = i % 2 ? 0.92 : 1;
    P.push(Math.sin(a) * 0.5 * rib, 0.02, Math.cos(a) * 0.5 * rib);
    const k = i % 2 ? 0.86 : 1;
    C.push(k, k, k);
    if (i) I.push(0, i, i + 1);
  }
  // «ушки» у замка
  const b = P.length / 3;
  P.push(-0.16, 0.06, -0.05, 0.16, 0.06, -0.05, 0, 0.1, 0.06);
  C.push(0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9);
  I.push(b, b + 2, b + 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
}
const SHELL_COL = ['#f4efe4', '#f3d9c9', '#e8b9a8', '#efe2c4', '#d9cbb4', '#f6e7da', '#c9a58a', '#b8b0a6'];
class ShoreBits {
  constructor(scene, r) {
    this.r = r;
    this.items = { wrack: [], shell: [], conch: [], stick: [] };
    const mat = patchModel(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.85,
        metalness: 0
      })
    );
    const make = (geo, n, name) => {
      const m = new THREE.InstancedMesh(geo, mat, n);
      m.count = 0;
      m.frustumCulled = false;
      m.castShadow = false;
      m.receiveShadow = true;
      m.name = name;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      scene.add(m);
      return m;
    };
    this.cap = { wrack: 700, shell: 1400, conch: 400, stick: 160 };
    const conch = G.cone(6).clone();
    const cc = new Float32Array(conch.attributes.position.count * 3).fill(1);
    conch.setAttribute('color', new THREE.BufferAttribute(cc, 3));
    const stick = G.cyl(5).clone();
    const sc = new Float32Array(stick.attributes.position.count * 3).fill(1);
    stick.setAttribute('color', new THREE.BufferAttribute(sc, 3));
    this.mesh = {
      wrack: make(wrackGeometry(r), this.cap.wrack, 'shore-wrack'),
      shell: make(shellGeometry(), this.cap.shell, 'shore-shells'),
      conch: make(conch, this.cap.conch, 'shore-conch'),
      stick: make(stick, this.cap.stick, 'shore-sticks')
    };
    for (const k in this.mesh) this.mesh[k].setColorAt(0, _c.set('#ffffff')); // заводим цвета копий: шейдер — сразу с ними
    this.ready = false;
    this.at = new THREE.Vector3(1e9, 0, 1e9);
    this.n = 0;
  }
  /**
   * Найти кромку: грубая сетка по 3 м, у воды — по полтора десятка случайных точек в клетке. Считается понемногу,
   * по две миллисекунды за кадр (step), чтобы не было рывка: весь берег в радиусе 170 м — за пару десятков кадров.
   */
  step(budget = 2) {
    if (this.ready) return;
    const t0 = performance.now();
    const r = this.r;
    const R = 170;
    const sea = HAS.sea;
    const cx = SPAWN.x;
    const cz = SPAWN.z;
    if (this.gx == null) this.gx = cx - R;
    const put = (list, x, y, z, s, ry, col, tilt = 0) => {
      _q.setFromEuler(new THREE.Euler(tilt, ry, 0, 'YXZ'));
      _m.compose(_v.set(x, y, z), _q, _s.set(s[0], s[1], s[2]));
      list.push({ x, z, e: _m.elements.slice(), c: col });
    };
    for (; this.gx < cx + R && performance.now() - t0 < budget; this.gx += 3) {
      const gx = this.gx;
      for (let gz = cz - R; gz < cz + R; gz += 3) {
        const h0 = groundH(gx + 1.5, gz + 1.5);
        if (h0 < -1.2 || h0 > 1.6) continue;
        for (let k = 0; k < 16; k++) {
          const x = gx + r() * 3;
          const z = gz + r() * 3;
          const h = groundH(x, z);
          if (h < -0.35 || h > 0.75) continue;
          if (deckAt(x, z, -0.6)) continue;
          const sl = Math.abs(groundH(x + 0.6, z) - h) + Math.abs(groundH(x, z + 0.6) - h);
          if (sl > 0.32) continue; // круча и камни — не пляж
          const u = r();
          // полоса водорослей там, где кончается накат
          if (sea && h > 0.08 && h < 0.6 && u < 0.42) {
            const s = 0.9 + r() * 0.9;
            put(this.items.wrack, x, h - 0.004, z, [s, 1, s], r() * TAU, null);
          } else if (sea && u < 0.17) {
            const s = 0.05 + r() * 0.05;
            put(this.items.shell, x, h + 0.003, z, [s, s, s], r() * TAU, SHELL_COL[Math.floor(r() * SHELL_COL.length)], (r() - 0.5) * 0.3);
          } else if (sea && u < 0.19) {
            const s = 0.03 + r() * 0.025;
            put(this.items.conch, x, h + s * 0.35, z, [s, s * 2.2, s], r() * TAU, SHELL_COL[Math.floor(r() * SHELL_COL.length)], Math.PI / 2 - 0.15);
          } else if (h > 0.1 && u < 0.2) {
            const L = 0.35 + r() * 0.8;
            put(
              this.items.stick,
              x,
              h + 0.02,
              z,
              [0.04 + r() * 0.03, L, 0.04 + r() * 0.03],
              r() * TAU,
              ['#b8ab98', '#a89a86', '#c7bcaa'][Math.floor(r() * 3)],
              Math.PI / 2
            );
          }
        }
      }
    }
    if (this.gx >= cx + R) {
      this.ready = true;
      this.at.set(1e9, 0, 1e9);
    }
  }
  /** Ближние к камере — в копии (ближе 55 м); пересобираем, когда камера ушла на 5 м. */
  update(camera) {
    if (!this.ready) this.step();
    if (!this.ready || !camera) return;
    const p = camera.position;
    if (Math.hypot(p.x - this.at.x, p.z - this.at.z) < 5) return;
    this.at.copy(p);
    // радиус — по ступени качества: на «высоком» 55 м, на «среднем» около сорока, на «низком» мелочи у воды нет
    const R = detail.grass * 1.25;
    const R2 = R * R;
    let total = 0;
    for (const k in this.items) {
      const mesh = this.mesh[k];
      const arr = mesh.instanceMatrix.array;
      let n = 0;
      for (const it of this.items[k]) {
        if (n >= this.cap[k]) break;
        const dx = it.x - p.x;
        const dz = it.z - p.z;
        if (dx * dx + dz * dz > R2) continue;
        arr.set(it.e, n * 16);
        if (it.c) mesh.setColorAt(n, _c.set(it.c));
        else mesh.setColorAt(n, _c.setRGB(1, 1, 1));
        n++;
      }
      mesh.count = n;
      mesh.visible = n > 0;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      total += n;
    }
    this.n = total;
  }
}

/** Всё вместе: World строит после scenery и зовёт update каждый кадр, sync — с профилем игрока. */
export class Density {
  constructor(scene) {
    const r = rng(4848);
    const B = new Batch();
    this.trophies = new TrophyWall(scene, B);
    this.base = LOC_ID === 'bay' ? buildBase(scene, B, r) : null;
    const mesh = B.build(BATCH_MAT, true);
    mesh.name = 'density';
    scene.add(mesh);
    this.mesh = mesh;
    this.shore = new ShoreBits(scene, r);
  }
  update(dt, t, camera) {
    CLOTH_U.uT.value = t;
    CLOTH_U.uWind.value = wind.k;
    CLOTH_U.uWindDir.value.set(Math.cos(wind.dir), -Math.sin(wind.dir));
    this.shore.update(camera);
  }
  /** Сверить стену трофеев с профилем (дёшево: раз в полторы секунды и только если что-то поменялось). */
  sync(profile, now) {
    this.trophies.sync(profile, now);
  }
  state() {
    const t = this.trophies;
    return {
      trophies: t.slots.filter((s) => s.fish).length,
      shore: this.shore.n,
      shoreAll: Object.values(this.shore.items).reduce((s, l) => s + l.length, 0),
      gulls: this.base ? this.base.gulls.length : 0,
      laundry: !!(this.base && this.base.cloth),
      net: !!(this.base && this.base.net)
    };
  }
}
