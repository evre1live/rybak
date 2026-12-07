// Мир «Солнечной бухты»: рельеф, небо, облака, свет по времени суток — и сборка всего остального.
import * as THREE from 'three';
import { clamp, lerp, sstep, damp, fbm2, canvasTex, rng, TAU, isTouch } from './util.js';
import { groundH, shoreZ, BOUNDS, WORLD, PALM, WRECK, palmR, capeDist, CAPE, ISLAND, islandR, MAP_VIEW, DECKS, DECK_Y, LIGHTHOUSE, ARCH, MOORINGS, SKERRIES, HAS, deckAt, LH, HUT } from './terrain.js';
import { LOC_ID, LOC } from './loc/id.js';
import { lakeTint, buildLakeTerrain } from './loc/lake-world.js';
import { keysTint, buildKeysTerrain } from './loc/keys-world.js';
import { blueTint, buildBlueTerrain } from './loc/blue-world.js';
import { cascadeTint, buildCascadeTerrain } from './loc/cascade-world.js';
import { mangroveTint, buildMangroveTerrain } from './loc/mangrove-world.js';
import { marinaTint, buildMarinaTerrain } from './loc/marina-world.js';
import { buildFireflies } from './loc/mangrove-nature.js';
import { buildReef } from './loc/keys-reef.js';
import { buildMist } from './loc/lake-nature.js';
import { createWater, createFoamRings, sea } from './water.js';
import { FAR_ISLES, farH, farWood } from './farisles.js';
import { buildScenery, FOAM_SPOTS } from './scenery.js';
import { collectDecor } from './decor.js';
import { patchSurface, surfaceU, detailTexture, loadPaint, detail, SKY_LAYER } from './surface.js';
import { ENV } from './envmodels.js';
import { GrassField } from './grass.js';
import { Seabed } from './seabed.js';
import { Flags, SunRays, wind } from './flags.js';
import { Rain, Bolt, DeckSplash } from './weather.js';
import { PAL } from './palette.js';
import { NightFx } from './nightfx.js';
import { Vista } from './vista.js';
import { Density } from './density.js';
import { skyU } from './skylight.js';
import { lmU } from './lightmap.js';
import { shadowSnap } from './shadowfit.js';

// Выключатели этапа 42 в адресе: ?chop=0 — без ветровой волны, ?swash=0 — без наката на берег
const SEA_Q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new Map();
const NO_CHOP = SEA_Q.get('chop') === '0';
const NO_SWASH = SEA_Q.get('swash') === '0';
// этап 44: ?longsh=0 — квадрат теней всегда ±44 м (как до этапа)
const LONG_SH = SEA_Q.get('longsh') !== '0';

// Привыкание глаз (этап 44, gfx.js): во сколько раз обычный вид (море, берег, настил с причала) темнее неба в этот
// час. Обычный вид при таком соотношении остаётся каким был задуман; темнее его — глаз привыкает и кадр светлеет,
// светлее — темнеет. Снято по кадрам бухты в ясный день (час → отношение).
const ADAPT_F = [
  [0, 1.0], [0.5, 1.08], [3, 0.93], [4.8, 0.35], [5.4, 0.165], [6, 0.2], [6.6, 0.23], [7.5, 0.27], [9, 0.35], [12, 0.5],
  [15, 0.42], [17, 0.36], [18.5, 0.26], [19.5, 0.24], [20.2, 0.27], [20.8, 0.21], [21.3, 0.41], [22, 0.75], [23, 0.79], [24, 1.0]
];
const adaptF = (h) => {
  h = ((h % 24) + 24) % 24;
  let i = 0;
  while (i < ADAPT_F.length - 2 && ADAPT_F[i + 1][0] <= h) i++;
  const [ha, a] = ADAPT_F[i];
  const [hb, b] = ADAPT_F[i + 1];
  return a + (b - a) * clamp((h - ha) / (hb - ha), 0, 1);
};

// ключевые часы суток (цвета неба, солнца, воды) — в палитре: palette.js
const cur = { h: 0, sunI: 0, hemiI: 0, stars: 0, glit: 0, exp: 1 };
for (const k of ['zen', 'hor', 'sun', 'hemiS', 'hemiG', 'fog', 'wS', 'wD', 'cloud']) cur[k] = new THREE.Color();
const _ov = new THREE.Color();
const _v2 = new THREE.Vector2();
const _c1 = new THREE.Color();
function sampleKeys(h) {
  h = ((h % 24) + 24) % 24;
  const KEYS = PAL.keys;
  let i = 0;
  while (i < KEYS.length - 2 && KEYS[i + 1].h <= h) i++;
  const a = KEYS[i];
  const b = KEYS[i + 1];
  const t = clamp((h - a.h) / (b.h - a.h), 0, 1);
  for (const k of ['zen', 'hor', 'sun', 'hemiS', 'hemiG', 'fog', 'wS', 'wD', 'cloud']) cur[k].lerpColors(a[k], b[k], t);
  for (const k of ['sunI', 'hemiI', 'stars', 'glit', 'exp']) cur[k] = lerp(a[k], b[k], t);
  return cur;
}
/**
 * Где солнце в час h: встаёт в 5:00, садится в 21:00. У горизонта оно идёт медленнее, чем в зените (SUN_SLOW): низкий
 * боковой свет с длинными тенями держится дольше — в 19:00 солнце на 14° над горизонтом, а не на 21°, как при ровном ходе.
 */
const SUN_SLOW = 0.35;
export function sunDirection(h, out) {
  const u = (h - 5) / 16;
  const phi = (u - (SUN_SLOW / TAU) * Math.sin(TAU * u)) * Math.PI;
  return out.set(Math.cos(phi), Math.sin(phi) * 0.95, 0.42 * Math.sin(phi) + 0.28).normalize();
}
// Луна встаёт на востоке, когда садится солнце (21:00), идёт невысоко над морем на севере и к рассвету (5:00) садится
// на западе: с причала она видна над водой, и лунная дорожка тянется к ногам. Днём её не видно — она ждёт у горизонта.
const MOON = new THREE.Vector3(0, 0.29, -0.96).normalize();
export function moonDirection(h, out) {
  const hh = ((h % 24) + 24) % 24;
  const u = hh >= 21 ? (hh - 21) / 8 : hh < 5 ? (hh + 3) / 8 : hh < 13 ? 1 : 0;
  const phi = u * Math.PI;
  const [low, arc] = LOC.moon || [0.11, 0.13]; // над морем луна идёт низко; в горах — выше хребта
  return out.set(Math.cos(phi) * 0.82, low + arc * Math.sin(phi), -(0.38 + 0.42 * Math.sin(phi))).normalize();
}

const TERRAIN_MAT = patchSurface(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96 }), { terrain: true });
const C = (hex) => new THREE.Color(hex);
const sand = C('#f2e2b3');
const sandWet = C('#e6d6a6');
const sandWhite = C('#fbf3d6');
const seabed = C('#9db9ad');
// трава — жёлто-зелёная, в тон кронам и мху моделей (раньше была чисто зелёной и рядом с ними смотрелась кислотной);
// с 14 ноября бухта — южное море: трава суше, пятнами выгоревшая до соломы (у озера и островков — своя)
const grassA = C('#9aae55');
const grassB = C('#7f9d48');
const grassC = C('#c7bd70');
const dune = C('#b9d27a');
// камень рельефа — в тон утёсам-моделям: тёплый серый
const rockA = C('#827f79');
const rockB = C('#9a968e');
const path = C('#dccb93');
/**
 * Цвет земли в точке: песок, трава, камень, дно. ny — насколько склон пологий (1 — ровно).
 * w — что это за поверхность, для рисованных текстур (surface.js): [трава, камень, песок, тропа].
 */
function bayTint(c, x, y, z, ny, w) {
  const nz1 = fbm2(x * 0.11, z * 0.11, 3);
  const nz2 = fbm2(x * 0.5 + 9, z * 0.5 + 4, 2);
  const pr = palmR(x, z);
  w[0] = w[1] = w[3] = 0;
  w[2] = 1;
  if (pr < 3.4) {
    // Пальмовый остров: белый песок, в середине — редкая трава на дюне; под водой песок светлый — отмель бирюзовая
    if (y < -0.1) c.lerpColors(sandWhite, seabed, sstep(-2.5, -11, y)).multiplyScalar(0.95 + nz2 * 0.1);
    else {
      c.lerpColors(sandWet, sandWhite, sstep(-0.1, 0.5, y)).multiplyScalar(0.95 + nz2 * 0.08);
      const g = sstep(1.25, 2.2, y + (nz1 - 0.5) * 0.9) * 0.8;
      c.lerp(dune, g);
      w[0] = g;
      w[2] = 1 - g;
    }
    return;
  }
  const d = z - shoreZ(x);
  const isl = Math.hypot(x - ISLAND.x, z - ISLAND.z) < 40;
  const inBay = x > BOUNDS.x0 && x < BOUNDS.x1 && z > BOUNDS.z0 && z < BOUNDS.z1;
  if (y < -0.12 || !inBay) {
    c.lerpColors(sandWet, seabed, sstep(-0.3, -8, y));
    if (ny < 0.8) {
      const k = clamp((0.8 - ny) * 2.2, 0, 0.8);
      c.lerp(rockA, k);
      w[1] = k;
      w[2] = 1 - k;
    }
    c.multiplyScalar(0.93 + nz2 * 0.12);
  } else if (capeDist(x, z) < CAPE.r + 3.2 && d < 1) {
    c.lerpColors(rockA, rockB, nz2).multiplyScalar(0.92 + nz1 * 0.14);
    w[1] = 1;
    w[2] = 0;
  } else if (ny < (isl ? 0.74 : 0.5)) {
    c.lerpColors(rockA, rockB, nz2).multiplyScalar((0.84 + nz1 * 0.22) * (0.94 + 0.08 * Math.sin(y * 2.4 + nz1 * 5)));
    w[1] = 1;
    w[2] = 0;
  } else if (y < 0.85 + nz1 * 0.5 && !isl) {
    c.lerpColors(sand, sandWet, sstep(0.5, -0.1, y)).multiplyScalar(0.95 + nz2 * 0.08);
  } else {
    c.lerpColors(grassA, grassB, sstep(0.3, 0.7, nz1));
    c.lerp(grassC, sstep(0.5, 0.85, nz2) * 0.62);
    w[0] = 1;
    w[2] = 0;
    // на склонах камень проступает уже в шейдере — по каждой точке, с рваной границей; здесь цвет травы не трогаем
    if (x > -56 && x < 49 && d > 2.2 && d < 14) {
      const k = 0.8 * Math.exp(-(((d - 7.6) / 1.5) ** 2)) * (0.75 + 0.25 * nz2);
      c.lerp(path, k);
      w[3] = k;
      w[0] = 1 - k;
    }
    if (d > 0 && d < 4.2) {
      const k = sstep(4.2, 2.2, d) * 0.85;
      c.lerp(sand, k);
      w[2] = k;
      w[0] *= 1 - k;
      w[3] *= 1 - k;
    }
    // тропа к маяку (этап 57): от лестницы по скале через остров к калитке и к двери башни
    if (isl && LH) {
      const rd = routeDist(x, z);
      if (rd < 1.9) {
        const k = 0.85 * sstep(1.9, 0.5, rd) * (0.8 + 0.2 * nz2);
        c.lerp(path, k);
        w[3] = Math.max(w[3], k);
        w[0] = Math.min(w[0], 1 - k);
      }
    }
  }
}
/** Расстояние до тропы к маяку (LH.route), м. */
function routeDist(x, z) {
  let best = 99;
  const R = LH.route;
  for (let i = 1; i < R.length; i++) {
    const [ax, az] = R[i - 1];
    const [bx, bz] = R[i];
    const vx = bx - ax;
    const vz = bz - az;
    const t = clamp(((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz), 0, 1);
    best = Math.min(best, Math.hypot(x - ax - vx * t, z - az - vz * t));
  }
  return best;
}
/** Краски земли — у каждой локации свои. */
const groundTint = { lake: lakeTint, keys: keysTint, blue: blueTint, cascade: cascadeTint, mangrove: mangroveTint, marina: marinaTint }[LOC_ID] || bayTint;
const _w = [0, 0, 1, 0];
/** Цвет земли в точке и сколько там травы (0…1) — для пучков травы (grass.js). На склонах, где проступает камень, травы нет. */
function grassTint(x, z, c) {
  const e = 0.7;
  const dx = groundH(x + e, z) - groundH(x - e, z);
  const dz = groundH(x, z + e) - groundH(x, z - e);
  const ny = (2 * e) / Math.hypot(dx, 2 * e, dz);
  if (ny < 0.78) return 0;
  groundTint(c, x, groundH(x, z), z, ny, _w);
  return _w[0];
}
const BIO = LOC_ID === 'keys' || LOC_ID === 'mangrove' || LOC_ID === 'marina'; // тропики: ночью вода светится
const _gc = new THREE.Color();
/** Что за земля в точке: высота, уклон (ny) и доли травы, камня, песка и тропы — для зелени у базы (decor.js). */
function groundAt(x, z) {
  const e = 0.7;
  const y = groundH(x, z);
  const dx = groundH(x + e, z) - groundH(x - e, z);
  const dz = groundH(x, z + e) - groundH(x, z - e);
  const ny = (2 * e) / Math.hypot(dx, 2 * e, dz);
  groundTint(_gc, x, y, z, ny, _w);
  return { y, ny, wg: _w[0], wr: _w[1], ws: _w[2], wp: _w[3] };
}
/** Кусок рельефа: сетка по groundH с цветом по вершинам. */
function buildGround(x0, x1, z0, z1, nx, nz) {
  const geo = new THREE.PlaneGeometry(x1 - x0, z1 - z0, nx, nz);
  geo.rotateX(-Math.PI / 2);
  geo.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, groundH(p.getX(i), p.getZ(i)));
  geo.deleteAttribute('uv');
  geo.computeVertexNormals();
  const n = geo.attributes.normal;
  const colors = new Float32Array(p.count * 3);
  const ground = new Float32Array(p.count * 4);
  const c = new THREE.Color();
  const w = [0, 0, 1, 0];
  for (let i = 0; i < p.count; i++) {
    groundTint(c, p.getX(i), p.getY(i), p.getZ(i), n.getY(i), w);
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
    ground.set(w, i * 4);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('aGround', new THREE.BufferAttribute(ground, 4));
  const m = new THREE.Mesh(geo, TERRAIN_MAT);
  m.receiveShadow = true;
  m.userData.grid = { x0, x1, z0, z1, nx, nz };
  return m;
}
/**
 * Тень-пятно под каждым деревом и кустом — прямо в цвете земли. У дальних деревьев настоящей тени нет,
 * и без пятна они «висят» над лугом, как наклейки; с пятном стоят на земле, а трава под кронами темнее, как и должна.
 */
function shadeUnderTrees(terrain) {
  const CROWN = { 'env-pine': 0.25, 'env-oak': 0.42, 'env-birch': 0.3, 'env-bush': 0.6, 'env-palm': 0.3 }; // радиус кроны в долях высоты
  for (const m of terrain.children) {
    const g = m.userData.grid;
    if (!g) continue;
    const col = m.geometry.attributes.color;
    const k = new Float32Array(col.count).fill(1);
    const dx = (g.x1 - g.x0) / g.nx;
    const dz = (g.z1 - g.z0) / g.nz;
    for (const id in CROWN)
      for (const t of ENV.flora[id] || []) {
        if (t.x < g.x0 || t.x > g.x1 || t.z < g.z0 || t.z > g.z1) continue;
        const R = Math.max(1.6, CROWN[id] * t.s * 1.3);
        const i0 = Math.max(0, Math.floor((t.x - R - g.x0) / dx));
        const i1 = Math.min(g.nx, Math.ceil((t.x + R - g.x0) / dx));
        const j0 = Math.max(0, Math.floor((t.z - R - g.z0) / dz));
        const j1 = Math.min(g.nz, Math.ceil((t.z + R - g.z0) / dz));
        for (let j = j0; j <= j1; j++)
          for (let i = i0; i <= i1; i++) {
            const d = Math.hypot(g.x0 + i * dx - t.x, g.z0 + j * dz - t.z) / R;
            if (d >= 1) continue;
            const v = 1 - (id === 'env-bush' ? 0.2 : 0.3) * (1 - d * d) ** 1.5;
            const n = j * (g.nx + 1) + i;
            if (v < k[n]) k[n] = v;
          }
      }
    for (let i = 0; i < col.count; i++) if (k[i] < 1) col.setXYZ(i, col.getX(i) * k[i], col.getY(i) * k[i], col.getZ(i) * k[i]);
    col.needsUpdate = true;
  }
}
const forestFloor = C('#5f9440');
/**
 * Дальний остров (farisles.js) тем же материалом, что и большой: трава, камень на крутых склонах, песок у воды.
 * Сетка — квадрат вокруг острова; то, что целиком под водой глубже двух метров, не рисуется: вдали вода непрозрачна.
 */
function buildFarIsle(I) {
  const R = I.R * 1.38;
  const n = Math.ceil((2 * R) / I.cell);
  const geo = new THREE.PlaneGeometry(2 * R, 2 * R, n, n);
  geo.rotateX(-Math.PI / 2);
  geo.translate(I.x, 0, I.z);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, Math.max(-5, farH(p.getX(i), p.getZ(i))));
  geo.deleteAttribute('uv');
  geo.computeVertexNormals();
  const nor = geo.attributes.normal;
  const colors = new Float32Array(p.count * 3);
  const ground = new Float32Array(p.count * 4);
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), ny = nor.getY(i);
    // пятна крупнее, чем на большом острове: сетка здесь в шесть–восемь метров, мелкий шум на ней рябит
    const n1 = fbm2(x * 0.021 + I.seed, z * 0.021, 3);
    const n2 = fbm2(x * 0.06 + 9, z * 0.06 + 4 + I.seed, 2);
    let w0 = 0, w1 = 0, w2 = 1;
    if (y < -0.1) c.lerpColors(sandWet, seabed, sstep(-0.3, -4.5, y)).multiplyScalar(0.94 + n2 * 0.1);
    else if (ny < 0.62) {
      c.lerpColors(rockA, rockB, n2).multiplyScalar(0.86 + n1 * 0.22);
      w1 = 1;
      w2 = 0;
    } else if (y < 0.9 + n1 * 0.9 && ny > 0.84) c.lerpColors(sandWet, sandWhite, sstep(-0.1, 0.6, y)).multiplyScalar(0.95 + n2 * 0.08);
    else {
      // луга дальних островов чуть темнее и спокойнее, чем у большого: издали сплошной яркий луг смотрелся кислотным
      c.lerpColors(grassA, grassB, sstep(0.25, 0.65, n1)).multiplyScalar(0.9);
      c.lerp(grassC, sstep(0.6, 0.9, n2) * 0.3);
      // под лесом трава темнее: кроны стоят не на ярком лугу, а на своей тени
      c.lerp(forestFloor, 0.2 + farWood(I, x, z) * 0.6);
      w0 = 1;
      w2 = 0;
    }
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
    ground[i * 4] = w0;
    ground[i * 4 + 1] = w1;
    ground[i * 4 + 2] = w2;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('aGround', new THREE.BufferAttribute(ground, 4));
  const idx = geo.index.array;
  const keep = [];
  for (let t = 0; t < idx.length; t += 3) if (p.getY(idx[t]) > -2 || p.getY(idx[t + 1]) > -2 || p.getY(idx[t + 2]) > -2) keep.push(idx[t], idx[t + 1], idx[t + 2]);
  geo.setIndex(keep);
  geo.computeBoundingSphere();
  const m = new THREE.Mesh(geo, TERRAIN_MAT);
  m.name = 'far-' + I.id;
  return m;
}
function buildTerrain() {
  const { x0, x1, z0, z1 } = BOUNDS;
  const g = new THREE.Group();
  // большой остров с бухтой — подробно
  g.add(buildGround(x0, x1, z0, z1, 230, 230));
  // Пальмовый остров с отмелью и отмель с кораблём — отдельными кусками (без нахлёста на большой остров)
  g.add(buildGround(BOUNDS.x1, PALM.x + 126, PALM.z - 90, PALM.z + 90, 142, 112));
  g.add(buildGround(WRECK.x - 60, WRECK.x + 60, WRECK.z - 60, BOUNDS.z0, 50, 44));
  // отмели под скалами в открытом море
  for (const s of SKERRIES) g.add(buildGround(s.x - s.r * 2.3, s.x + s.r * 2.3, s.z - s.r * 2.3, s.z + s.r * 2.3, 44, 44));
  // ровное дно под всем остальным морем: без него сквозь воду за краем подробного рельефа просвечивает пустота
  const far = new THREE.PlaneGeometry(4000, 4000);
  far.rotateX(-Math.PI / 2);
  far.translate(0, -14.75, 0);
  const col = new Float32Array(12);
  const c = new THREE.Color().copy(seabed).multiplyScalar(0.98);
  for (let i = 0; i < 4; i++) col.set([c.r, c.g, c.b], i * 3);
  far.setAttribute('color', new THREE.BufferAttribute(col, 3));
  far.setAttribute('aGround', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0]), 4));
  far.deleteAttribute('uv');
  g.add(new THREE.Mesh(far, TERRAIN_MAT));
  // дальние острова за краем моря
  for (const I of FAR_ISLES) g.add(buildFarIsle(I));
  return g;
}

// купол — на дальней плоскости: z = w (глубина 1), а при «обратной» глубине (gfx.js, этап 52) дальняя — z = 0
const SKY_VERT = /* glsl */ `varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
#ifdef USE_REVERSED_DEPTH_BUFFER
  gl_Position = vec4(p.xy, 0.0, p.w);
#else
  gl_Position = p.xyww;
#endif
}`;
const SKY_FRAG = /* glsl */ `
uniform vec3 uZen, uHor, uSunDir, uSunCol, uMoonDir, uFogC; uniform float uStars, uTime, uCover, uFogK, uBow; uniform vec4 uFlash; uniform sampler2D uDet; varying vec3 vDir;
float hash(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
void main(){
  vec3 d = normalize(vDir);
  float y = max(d.y, 0.0);
  vec3 c = mix(uHor, uZen, pow(y, 0.5));
  c = mix(c, uHor * 1.06, exp(-y * 11.0) * 0.6);
  float sd = max(dot(d, uSunDir), 0.0);
  float up = smoothstep(-0.06, 0.03, uSunDir.y);
  // за сплошными облаками диска не видно — только светлое пятно там, где солнце
  c += uSunCol * ((smoothstep(0.9994, 0.9997, sd) * 9.0 + pow(sd, 220.0) * 0.9) * (1.0 - uCover) * (1.0 - uCover) + pow(sd, 9.0) * 0.16 * (1.0 - 0.6 * uCover)) * up;
  // перистые облака высоко в небе: тонкие вытянутые полосы, подсвеченные у солнца
  if (d.y > 0.02) {
    vec2 cu = d.xz / (d.y + 0.18);
    float w1 = texture2D(uDet, cu * vec2(0.05, 0.11) + uTime * vec2(0.0011, 0.0004)).r;
    float w2 = texture2D(uDet, cu * vec2(0.13, 0.31) - uTime * vec2(0.0007, 0.0002)).a;
    float cir = smoothstep(0.5, 0.78, w1 * 0.62 + w2 * 0.5) * smoothstep(0.02, 0.3, d.y) * (0.5 + 0.5 * w2);
    vec3 cc = mix(uHor, vec3(1.0), 0.75) + uSunCol * pow(sd, 6.0) * 0.5 * up;
    c = mix(c, cc, cir * 0.42 * (1.0 - 0.75 * uStars) * (1.0 - uCover));
    // пасмурно: небо затянуто — серый слой с тёмными и светлыми разводами, которые медленно плывут
    if (uCover > 0.002) {
      float l1 = texture2D(uDet, cu * 0.021 + uTime * vec2(0.0019, 0.0008)).r;
      float l2 = texture2D(uDet, cu * 0.058 - uTime * vec2(0.0013, 0.0005)).a;
      float lay = 0.74 + 0.5 * (l1 * 0.62 + l2 * 0.38);
      c *= mix(1.0, lay, uCover * smoothstep(0.02, 0.22, d.y));
    }
  }
  // месяц: диск с тенью сбоку, тесный ореол и широкое мягкое свечение вокруг
  float md = max(dot(d, uMoonDir), 0.0);
  float moon = pow(md, 900.0) * 0.3 + pow(md, 70.0) * 0.13;
  if (md > 0.995) {
    vec3 mr = normalize(cross(vec3(0.0, 1.0, 0.0), uMoonDir));
    vec2 q = vec2(dot(d, mr), dot(d, cross(uMoonDir, mr))) / 0.046;
    float disc = 1.0 - smoothstep(0.9, 1.0, length(q));
    moon += disc * mix(0.06, 1.0, smoothstep(0.84, 0.97, length(q - vec2(0.44, 0.2)))) * 2.1;
  }
  c += vec3(0.86, 0.92, 1.0) * moon * uStars * (1.0 - uCover);
  // звёзды: мелкие — россыпью, крупные — редкие, мерцают каждая в своём ритме
  vec3 gp = d * 330.0; vec3 g = floor(gp);
  float sh = hash(g);
  float st = step(0.9945, sh) * smoothstep(0.42, 0.08, length(fract(gp) - 0.5)) * (0.6 + 0.4 * sin(uTime * 2.0 + hash(g + 3.0) * 30.0)) * (0.7 + 260.0 * max(sh - 0.9965, 0.0));
  c += mix(vec3(0.82, 0.88, 1.0), vec3(1.0, 0.93, 0.82), hash(g + 7.0)) * st * uStars * smoothstep(0.02, 0.25, d.y) * (1.0 - uCover);
  // Млечный Путь: светлая полоса через всё небо с тёмной прожилкой посередине; виден в ясную ночь
  if (uStars > 0.02 && d.y > 0.0) {
    vec3 mwN = normalize(vec3(0.37, 0.52, -0.77));
    float lat = dot(d, mwN);
    vec3 mwA = normalize(cross(mwN, vec3(0.0, 1.0, 0.0)));
    vec3 mwB = cross(mwN, mwA);
    float lon = atan(dot(d, mwA), dot(d, mwB)) * 0.31831; // −1…1 по кругу: множители ниже целые — шва нет
    float n1 = texture2D(uDet, vec2(lon * 3.0, lat * 2.2 + 0.31)).r;
    float n2 = texture2D(uDet, vec2(lon * 9.0, lat * 6.4 + 0.67)).a;
    float rift = smoothstep(0.45, 0.66, texture2D(uDet, vec2(lon * 5.0 + 0.2, lat * 5.2 + 0.5)).r) * exp(-lat * lat * 130.0);
    float mw = exp(-lat * lat * 21.0) * (0.22 + 1.05 * smoothstep(0.18, 0.72, n1 * 0.62 + n2 * 0.38)) * (1.0 - 0.72 * rift);
    c += mix(vec3(0.5, 0.63, 1.0), vec3(1.0, 0.86, 0.74), smoothstep(0.4, 0.8, n2) * exp(-lat * lat * 70.0)) * mw * 0.085 * uStars * smoothstep(0.02, 0.3, d.y) * (1.0 - uCover);
    // падающая звезда: раз в несколько секунд — короткий росчерк
    float slot = floor(uTime / 6.0);
    float pS = (uTime / 6.0 - slot) * 6.0 / 0.7;
    if (pS < 1.0 && hash(vec3(slot, 3.7, 9.1)) > 0.45) {
      float a0 = hash(vec3(slot, 1.3, 2.9)) * 6.2832;
      float e0 = 0.35 + 0.5 * hash(vec3(slot, 5.1, 0.7));
      vec3 s0 = vec3(cos(a0) * cos(e0), sin(e0), sin(a0) * cos(e0));
      vec3 tg = normalize(cross(s0, vec3(sin(a0 * 3.0), 0.35, cos(a0 * 3.0))));
      vec3 rel = d - normalize(s0 + tg * (pS * 0.22));
      float along = clamp(-dot(rel, tg), 0.0, 0.07 * (0.3 + pS));
      vec3 off = rel + tg * along;
      c += vec3(0.9, 0.95, 1.0) * exp(-dot(off, off) / 0.0000024) * (1.0 - pS) * (1.0 - along / 0.095) * 1.7 * uStars * (1.0 - uCover);
    }
  }
  // радуга: после дождя, напротив солнца — дуга в 42° от точки, противоположной солнцу (снаружи красная),
  // и бледная вторая в 51° с цветами наоборот
  if (uBow > 0.003 && d.y > 0.0) {
    float ang = acos(clamp(-dot(d, uSunDir), -1.0, 1.0));
    float x1 = (ang - 0.733) / 0.03;
    float x2 = (ang - 0.89) / 0.045;
    vec3 sp1 = clamp(vec3(1.5 - abs(x1 * 1.5 - 1.2), 1.5 - abs(x1 * 1.5), 1.5 - abs(x1 * 1.5 + 1.2)), 0.0, 1.0);
    vec3 sp2 = clamp(vec3(1.5 - abs(x2 * 1.5 + 1.2), 1.5 - abs(x2 * 1.5), 1.5 - abs(x2 * 1.5 - 1.2)), 0.0, 1.0);
    c += (sp1 * exp(-x1 * x1 * 0.9) + sp2 * exp(-x2 * x2 * 0.9) * 0.28) * uBow * 0.3 * smoothstep(0.0, 0.1, d.y) * (0.5 + 0.5 * dot(uHor, vec3(0.3, 0.5, 0.2)));
  }
  // молния: всё небо вспыхивает, ярче всего — в стороне удара
  float fl = max(dot(d, uFlash.xyz), 0.0);
  c += vec3(0.72, 0.8, 1.0) * uFlash.w * (0.07 + 0.3 * pow(fl, 4.0) + 0.5 * pow(fl, 28.0));
  if (d.y < 0.0) c = mix(c, uHor * 0.9, min(1.0, -d.y * 6.0));
  // туман: у горизонта небо тонет в нём целиком, над головой — наполовину
  c = mix(c, uFogC, uFogK * mix(0.96, 0.5, smoothstep(0.0, 0.75, max(d.y, 0.0))));
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/**
 * Кучевое облако с объёмом: купол из шаров, свет слева-сверху, холодная тень снизу, плоское дно.
 * Высота купола считается в массив, из неё — нормали и свет; так облако выглядит лепным, а не плоским пятном.
 */
function cloudTexture(seed) {
  const W = 512;
  const H = 256;
  return canvasTex(W, H, (g) => {
    const r = rng(seed);
    const base = H - 52;
    const puffs = [];
    const n = 15 + Math.floor(r() * 9);
    for (let i = 0; i < n; i++) {
      const t = r();
      const k = Math.sin(t * Math.PI);
      const rad = 22 + k * (28 + r() * 36) + r() * 10;
      puffs.push([70 + t * (W - 140), base - rad * (0.3 + r() * 0.5) - k * r() * 50, rad]);
    }
    const hf = new Float32Array(W * H);
    for (const [px, py, pr] of puffs) {
      const x0 = Math.max(0, Math.floor(px - pr));
      const x1 = Math.min(W - 1, Math.ceil(px + pr));
      const y0 = Math.max(0, Math.floor(py - pr));
      const y1 = Math.min(base, Math.ceil(py + pr));
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) {
          const q = pr * pr - (x - px) * (x - px) - (y - py) * (y - py);
          if (q <= 0) continue;
          const v = Math.sqrt(q) * (0.9 + 0.2 * fbm2(x * 0.045 + seed, y * 0.045, 2));
          if (v > hf[y * W + x]) hf[y * W + x] = v;
        }
    }
    const img = g.createImageData(W, H);
    const d = img.data;
    for (let y = 2; y < H - 2; y++)
      for (let x = 2; x < W - 2; x++) {
        const h = hf[y * W + x];
        if (h <= 0) continue;
        let nx = -(hf[y * W + x + 2] - hf[y * W + x - 2]) / 4;
        let ny = -(hf[(y + 2) * W + x] - hf[(y - 2) * W + x]) / 4;
        const l = Math.hypot(nx, ny, 1);
        nx /= l;
        ny /= l;
        const lit = clamp(nx * -0.5 + ny * -0.66 + 0.56 / l, 0, 1);
        const up = clamp((base - y) / 80, 0, 1);
        const k4 = (y * W + x) * 4;
        // не готовый цвет, а данные для шейдера облаков (CLOUD_FRAG): свет, высота над дном, толщина — цвет
        // солнечного бока, тени и каймы шейдер берёт у неба этого часа
        d[k4] = 255 * lit;
        d[k4 + 1] = 255 * up;
        d[k4 + 2] = 255 * clamp(h / 44, 0, 1);
        d[k4 + 3] = 255 * clamp(h / 9, 0, 1) * clamp((base - y) / 6, 0, 1);
      }
    g.putImageData(img, 0, 0);
    // лёгкая дымка по краям: тот же рисунок, размытый, под низ
    g.globalCompositeOperation = 'destination-over';
    g.globalAlpha = 0.55;
    g.filter = 'blur(7px)';
    g.drawImage(g.canvas, 0, 0);
    g.filter = 'none';
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
  }, { data: true });
}
// Облако: солнечный бок — цвета солнца (на закате горит), тень — цвета неба, низ темнее; тонкий край светится,
// когда облако между глазом и солнцем; рисунок медленно плывёт, края то тают, то нарастают; молния подсвечивает.
const CLOUD_VERT = /* glsl */ `varying vec2 vUv; varying vec3 vWp; void main(){ vUv = uv; vec4 wp = modelMatrix * vec4(position, 1.0); vWp = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`;
const CLOUD_FRAG = /* glsl */ `
uniform sampler2D map, uDet; uniform vec3 uCol, uSunCol, uSky, uSunDir; uniform float uOp, uFlip, uTime, uLow, uDay, uFlashK, uSeed;
varying vec2 vUv; varying vec3 vWp;
void main(){
  vec2 uv = vUv + (texture2D(uDet, vUv * 1.1 + uSeed + uTime * 0.0035).rg - 0.5) * 0.014;
  if (uFlip > 0.5) uv.x = 1.0 - uv.x;
  vec4 t = texture2D(map, uv);
  float er = texture2D(uDet, vUv * 2.3 - uSeed + uTime * vec2(0.0055, 0.0021)).a;
  float a = t.a * smoothstep(0.0, 0.5, t.a + (er - 0.5) * 0.7 * (1.0 - t.b));
  if (a < 0.004) discard;
  float lit = t.r; float up = t.g; float thin = (1.0 - t.b) * (1.0 - t.b);
  float toSun = max(dot(normalize(vWp - cameraPosition), uSunDir), 0.0);
  vec3 sunC = mix(vec3(1.0), uSunCol / max(max(uSunCol.r, uSunCol.g), max(uSunCol.b, 0.001)), 0.1 + 0.36 * uLow);
  vec3 shade = mix(vec3(0.7, 0.76, 0.87), uSky * 0.8 + 0.3, 0.22 + 0.2 * uLow) * (0.8 + 0.2 * up);
  vec3 col = mix(shade, sunC * (0.9 + 0.1 * up), lit);
  col += sunC * (1.0 - up) * (1.0 - lit) * uLow * 0.14;
  col *= uCol;
  col += uSunCol * pow(toSun, 9.0) * thin * 1.35 * uDay;
  col += vec3(0.8, 0.86, 1.0) * uFlashK * (0.45 + 0.55 * up);
  gl_FragColor = vec4(col, a * uOp);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class World {
  constructor() {
    const scene = (this.scene = new THREE.Scene());
    scene.fog = new THREE.Fog('#a9dcff', 170, 1700);
    this.terrain = LOC_ID === 'lake' ? buildLakeTerrain(buildGround) : LOC_ID === 'keys' ? buildKeysTerrain(buildGround) : LOC_ID === 'blue' ? buildBlueTerrain(buildGround) : LOC_ID === 'cascade' ? buildCascadeTerrain(buildGround) : LOC_ID === 'mangrove' ? buildMangroveTerrain(buildGround) : LOC_ID === 'marina' ? buildMarinaTerrain(buildGround) : buildTerrain();
    scene.add(this.terrain);
    this.water = createWater();
    scene.add(this.water.mesh);
    // фактура поверхностей и свет на дне — общие для рельефа и всех построек
    surfaceU.uDet.value = detailTexture(isTouch() ? 512 : 1024);
    this.paint = loadPaint({ lite: isTouch(), offline: !!window.RYBAK_OFFLINE });
    surfaceU.uCaust.value = this.water.uniforms.uCaustic.value;

    this.skyU = {
      uZen: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color() },
      uMoonDir: { value: MOON.clone() }, uStars: { value: 0 }, uTime: { value: 0 }, uDet: surfaceU.uDet,
      uCover: { value: 0 }, uFogK: { value: 0 }, uFogC: { value: new THREE.Color() },
      uBow: { value: 0 }, uFlash: { value: new THREE.Vector4(0, 1, 0, 0) }
    };
    const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), new THREE.ShaderMaterial({ uniforms: this.skyU, vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false, userData: { gpu: 'sky' } }));
    sky.frustumCulled = false;
    // Купол неба рисуется последним из непрозрачного и только там, где его ничто не закрыло (он лежит на дальней
    // плоскости: SKY_VERT, p.xyww). Раньше он шёл первым и на весь экран: шейдер неба со звёздами и радугой считался
    // и под водой, и под берегом. Облака и вода прозрачные — они по-прежнему ложатся поверх.
    sky.renderOrder = 1000;
    sky.layers.enable(SKY_LAYER);
    scene.add(sky);
    this.sky = sky;

    // облака в два кольца: ближние крупные и дальние у горизонта, плывут с разной скоростью
    this.clouds = new THREE.Group();
    this.cloudsFar = new THREE.Group();
    this.cloudMat = [];
    this.cloudList = [];
    // общее для всех облаков: цвет облаков этого часа, цвет и сторона солнца, цвет неба, вспышка молнии
    this.cloudU = {
      uDet: surfaceU.uDet, uCol: { value: new THREE.Color(1, 1, 1) }, uSunCol: { value: new THREE.Color(1, 1, 1) }, uSky: { value: new THREE.Color(0.4, 0.6, 0.9) },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uTime: { value: 0 }, uLow: { value: 0 }, uDay: { value: 1 }, uFlashK: { value: 0 }
    };
    const cr = rng(77);
    const texs = [1, 2, 3, 4, 5].map((n) => cloudTexture(n));
    const N1 = 9;
    const N2 = 12;
    for (let i = 0; i < N1 + N2; i++) {
      const far = i >= N1;
      // у каждого облака свой разворот рисунка (uFlip): свет — со стороны солнца
      const mat = new THREE.ShaderMaterial({
        uniforms: { ...this.cloudU, map: { value: texs[i % texs.length] }, uOp: { value: far ? 0.9 : 0.97 }, uFlip: { value: 0 }, uSeed: { value: cr() * 7 } },
        vertexShader: CLOUD_VERT, fragmentShader: CLOUD_FRAG, transparent: true, depthWrite: false, fog: false,
        userData: { gpu: 'cloud' } // этап 65: для рендерера WebGPU — свой перевод (client/gpu/mats.js)
      });
      mat.userData.op = far ? 0.9 : 0.97;
      const a = (i / (far ? N2 : N1)) * TAU + cr() * 0.4;
      const dist = far ? 1500 + cr() * 300 : 820 + cr() * 420;
      const w = far ? 300 + cr() * 260 : 400 + cr() * 380;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 0.5), mat);
      m.position.set(Math.cos(a) * dist, far ? 100 + cr() * 110 : 200 + cr() * 330, Math.sin(a) * dist);
      m.lookAt(0, m.position.y * 0.35, 0);
      m.renderOrder = far ? -6 : -5;
      m.layers.enable(SKY_LAYER);
      (far ? this.cloudsFar : this.clouds).add(m);
      this.cloudMat.push(mat);
      this.cloudList.push(m);
    }
    scene.add(this.cloudsFar, this.clouds);

    this.hemi = new THREE.HemisphereLight('#d6ecff', '#c4a873', 1);
    scene.add(this.hemi);
    const sun = (this.sun = new THREE.DirectionalLight('#fff6e6', 3));
    // Источники света видны камере любого прохода (и зеркалу неба, которое смотрит только на небо). three.js берёт число
    // источников для шейдеров теней из прошлого прохода той же сцены: зеркало без источников давало теням «ноль
    // источников», обычный кадр — четыре, и одни и те же шейдеры теней собирались дважды — второй раз уже в игре.
    this.hemi.layers.enableAll();
    sun.layers.enableAll();
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera;
    sc.left = sc.bottom = -44;
    sc.right = sc.top = 44;
    sc.near = 1;
    sc.far = 260;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.05;
    sun.shadow.radius = 1.6; // край тени мягче: полутень шириной в ладонь, а не в палец
    scene.add(sun, sun.target);

    // ночные огни: лампочки гирлянд, светлячки, дорожки света на воде — их расставляет окружение
    this.nightfx = new NightFx(scene, this.water.uniforms);
    this.scenery = buildScenery(scene, this.nightfx);
    // дальние виды (этап 48): самолёт со следом, корабли на горизонте, деревни на дальних островах, стаи, стена дождя
    this.vista = new Vista(scene);
    // мелочи базы и берега (этап 48): стена трофеев, стол для разделки рыбы, бельё, сеть, водоросли и ракушки у воды
    this.density = new Density(scene);
    // глыбы на каменных склонах и мелочь природы — по готовой сетке рельефа; встают вместе с камнями (envmodels.js)
    this.decor = collectDecor(this.terrain, groundAt);
    this.groundAt = groundAt; // что за земля под ногами (этап 45: следы — только на песке)
    this.nightfx.build();
    shadeUnderTrees(this.terrain);
    this.grass = new GrassField(scene, grassTint, isTouch() ? { max: 3000, maxFlowers: 500 } : {});
    // дно, флаги на шестах (показывают ветер) и лучи низкого солнца
    this.seabed = new Seabed(scene);
    // коралловые сады на дне лагуны (Коралловые островки)
    this.reef = HAS.keys ? buildReef(scene) : null;
    const STRIPES = (a, b) => [a, b, a, b, a];
    this.flags = new Flags(scene, [
      { x: -5.4, z: -26.4, y: DECK_Y, h: 3.4, len: 1.5, wide: 0.9, cols: ['#f04438', '#ffffff', '#f04438'], pennant: true }, // вымпел на конце главного пирса
      { x: -12.6, z: 5.0, y: DECK_Y, h: 3.8, len: 1.7, wide: 1.05, cols: STRIPES('#22d3ee', '#ffffff') }, // у лавки на берегу
      { x: -19.4, z: -77.6, y: DECK_Y, h: 3.2, len: 1.3, wide: 0.8, cols: ['#ffd60a', '#0e2140'], pennant: true }, // причал у маяка
      { x: 209.8, z: -193.6, y: DECK_Y, h: 3.2, len: 1.3, wide: 0.8, cols: ['#ff8a3d', '#ffffff', '#ff8a3d'], pennant: true } // Пальмовый остров
    ].filter((f) => deckAt(f.x, f.z, -0.8))); // флаг стоит только там, где на этой локации есть причал
    this.rays = new SunRays(scene);
    // утренний туман над водой — там, где он бывает (озеро)
    this.mist = LOC.wx && LOC.wx.mist ? buildMist(scene, surfaceU.uDet, HAS.cabin ? {} : { smoke: false, area: { x: (MAP_VIEW.x0 + MAP_VIEW.x1) / 2, z: (MAP_VIEW.z0 + MAP_VIEW.z1) / 2, a: (MAP_VIEW.x1 - MAP_VIEW.x0) / 2.4, b: (MAP_VIEW.z1 - MAP_VIEW.z0) / 2.6 } }) : null;
    this.fireflies = HAS.mangrove ? buildFireflies(scene) : null; // светлячки над протокой: с вечера до рассвета
    this.rings = FOAM_SPOTS.length ? createFoamRings(FOAM_SPOTS, this.water.uniforms) : null;
    if (this.rings) scene.add(this.rings);
    this.sunDir = new THREE.Vector3(0, 1, 0);
    this.rim = new THREE.Color(0, 0, 0); // кромочный свет героев: цвет и сила на этот час (hero.js)
    this.night = 0;
    this.glowK = 0; // ночь свечения: 1 — идёт (ставит игра), glowS — плавно к ней
    this.glowS = 0;
    this.hours = 12;
    this.exposure = 1;
    // погода: насколько затянуто небо, дождь, туман, ветер (0…1) — меняются плавно
    this.wx = { cover: 0, rain: 0, fog: 0, wind: 0.2, storm: 0 };
    this.rainMem = 0;
    this.flash = { t: 9, power: 0, k: 0 }; // вспышка молнии: сколько секунд назад, сила, яркость сейчас
    this.wet = 0;
    this.rain = new Rain(scene);
    this.bolt = new Bolt(scene);
    this.splash = new DeckSplash(scene);
    // Воздух и лучи солнца для итогового прохода «высокого» качества (gfx.js): свечение воздуха в сторону солнца,
    // дымка над водой, лучи из-за скал и крон. postRays — лучи считает итоговый проход (ставит игра).
    this.atmo = { sunDir: new THREE.Vector3(0, 1, 0), rayCol: new THREE.Color(), rays: 0, haze: new THREE.Color(), mist: new THREE.Color(), mistK: 0, hazeL: 1 / 650, mistH: 1 / 7, mistL: 1 / 900 };
    this.postRays = false;
    this.setClock(12);
  }

  /** Погода: w — { cover, rain, fog, wind } от 0 до 1. Значения подтягиваются плавно; dt = 0 — поставить сразу. */
  setWeather(w, dt = 0) {
    const c = this.wx;
    for (const k of ['cover', 'rain', 'fog', 'wind', 'storm']) c[k] = dt > 0 ? damp(c[k], w[k] || 0, 0.9, dt) : w[k] || 0;
    // память о дожде — для радуги: пока льёт, полная; кончился — тает за пару минут
    this.rainMem = c.rain > 0.3 ? 1 : Math.max(0, (this.rainMem || 0) - dt / 150);
    // доски и камни намокают за четверть минуты, а сохнут больше минуты
    this.wet = dt > 0 ? damp(this.wet, c.rain, c.rain > this.wet ? 0.07 : 0.014, dt) : c.rain;
  }

  /** Утренняя дымка локации в этот час: 0…k (LOC.wx.mist в shared/locations.js). */
  mistAt(h) {
    const m = LOC.wx && LOC.wx.mist;
    if (!m) return 0;
    return m.k * sstep(m.from, m.from + 1, h) * (1 - sstep(m.to - 1.4, m.to, h));
  }
  /** Освещение на заданный час суток. */
  setClock(h) {
    this.hours = h;
    const k = sampleKeys(h);
    const kStars = k.stars; // «ночь» — по часам, а не по тому, видны ли звёзды сквозь облака
    const dayLight = h >= 5 && h < 21;
    sunDirection(h, this.sunDir);
    moonDirection(h, MOON);
    const dir = dayLight ? this.sunDir : MOON;
    // низкое светило светит слабее: солнце у горизонта, луна — пока не поднялась над островами
    const fadeLow = dayLight ? sstep(0.0, 0.12, this.sunDir.y) : sstep(0.03, 0.2, MOON.y);
    // Погода. Пасмурное небо — серое с синевой, яркость берём от неба этого часа; солнце за облаками светит вполсилы,
    // блики на воде и сетка света на дне гаснут; туман и дождь съедают даль.
    const W = this.wx;
    const cov = W.cover;
    // утренняя дымка локации складывается с погодой: над озером до девятого часа стоит туман
    const mist = this.mistAt(h);
    const fogK = Math.max(W.fog, mist);
    const lum = k.hor.r * 0.3 + k.hor.g * 0.5 + k.hor.b * 0.2;
    _ov.setRGB(lum * 0.72, lum * 0.77, lum * 0.84);
    if (cov > 0.001 || fogK > 0.001) {
      k.zen.lerp(_c1.copy(_ov).multiplyScalar(0.66), cov * 0.93);
      k.hor.lerp(_ov, cov * 0.88);
      k.fog.lerp(_c1.copy(_ov).multiplyScalar(1 + 0.12 * fogK), Math.max(cov * 0.88, fogK));
      k.sun.lerp(_c1.copy(_ov).multiplyScalar(1.25), cov * 0.55);
      k.hemiS.lerp(_ov, cov * 0.6);
      k.cloud.lerp(_c1.copy(_ov).multiplyScalar(0.92), cov * 0.85);
      _c1.setRGB(lum * 0.42, lum * 0.52, lum * 0.56);
      // вода под серым небом и в тумане теряет бирюзу
      const wk = Math.min(0.78, cov * 0.62 + fogK * 0.3);
      k.wS.lerp(_c1, wk);
      k.wD.lerp(_c1.multiplyScalar(0.62), wk * 0.9);
      k.sunI *= 1 - 0.62 * cov;
      k.hemiI *= 1 - 0.1 * cov + 0.06 * fogK;
      k.glit *= 1 - 0.86 * cov;
      k.stars *= 1 - 0.95 * Math.max(cov, fogK);
      k.exp *= 1 - 0.07 * W.rain;
    }
    // гроза: небо и вода темнее обычного дождя, туча — свинцовая
    const storm = W.storm || 0;
    if (storm > 0.001) {
      k.zen.multiplyScalar(1 - 0.42 * storm);
      k.hor.multiplyScalar(1 - 0.32 * storm);
      k.fog.multiplyScalar(1 - 0.3 * storm);
      k.cloud.multiplyScalar(1 - 0.36 * storm);
      k.wS.multiplyScalar(1 - 0.24 * storm);
      k.wD.multiplyScalar(1 - 0.24 * storm);
      k.sunI *= 1 - 0.35 * storm;
      k.hemiI *= 1 - 0.2 * storm;
    }
    this.sun.color.copy(k.sun);
    this.sun.intensity = k.sunI * (0.25 + 0.75 * fadeLow);
    this.lightDir = dir;
    // кромочный свет героев: в полдень едва заметен, при низком солнце — тёплая кайма, ночью — холодная от луны
    const lowSun = dayLight ? 1 - sstep(0.22, 0.6, this.sunDir.y) : 1;
    this.rim.copy(k.sun).multiplyScalar((dayLight ? 0.3 + 0.42 * lowSun : 0.44) * (1 - 0.6 * cov) * (1 - 0.7 * fogK) * (0.3 + 0.7 * fadeLow));
    this.hemi.color.copy(k.hemiS);
    this.hemi.groundColor.copy(k.hemiG);
    this.hemi.intensity = this.hemiI0 = k.hemiI;
    this.scene.fog.color.copy(k.fog);
    // даль: ясно — 1,7 км; пасмурно чуть ближе; дождь — полкилометра; туман — полторы сотни метров
    const fk = fogK * fogK * (3 - 2 * fogK);
    this.scene.fog.near = lerp(lerp(PAL.fog.near, 30, W.rain), 3, fk);
    this.scene.fog.far = lerp(lerp(PAL.fog.far - 350 * cov, 560, W.rain), 150, fk);
    const s = this.skyU;
    s.uZen.value.copy(k.zen);
    s.uHor.value.copy(k.hor);
    s.uSunDir.value.copy(this.sunDir);
    s.uSunCol.value.copy(k.sun);
    s.uMoonDir.value.copy(MOON);
    s.uStars.value = k.stars;
    s.uCover.value = cov;
    s.uFogK.value = fogK;
    s.uFogC.value.copy(k.fog);
    {
      // свет неба на предметах (skylight.js): то же небо, что над головой, — в отражениях рыбы, героев и мокрых досок.
      // Снизу отражается вода пополам с землёй; зарево вокруг солнца тем сильнее, чем оно ниже.
      const lit = clamp(0.2 + k.sunI / 3.6, 0, 1);
      skyU.uSkyZen.value.copy(k.zen).lerp(k.fog, fogK * 0.5);
      skyU.uSkyHor.value.copy(k.hor).lerp(k.fog, fogK * 0.9);
      skyU.uSkyGnd.value.copy(k.wS).lerp(k.hemiG, 0.35).multiplyScalar(0.42 * lit);
      skyU.uSkySun.value.copy(dir);
      skyU.uSkyGlow.value.copy(k.sun).multiplyScalar((dayLight ? 0.3 + 0.9 * lowSun : 0.2) * (1 - 0.8 * cov) * (1 - 0.7 * fogK) * (0.3 + 0.7 * fadeLow));
    }
    const w = this.water.uniforms;
    w.uRain.value = W.rain;
    w.uLight.value = clamp(k.sunI / 2.7, 0, 1);
    w.uShallow.value.copy(k.wS);
    w.uDeep.value.copy(k.wD);
    w.uSkyZen.value.copy(k.zen);
    w.uSkyHor.value.copy(k.hor);
    w.uSunDir.value.copy(dir);
    w.uSunCol.value.copy(k.sun);
    w.uFogCol.value.copy(k.fog);
    w.uGlitter.value = k.glit;
    {
      // лунная дорожка ярче, чем дал бы ночной свет сам по себе: и блики, и мягкая полоса света под луной до горизонта
      const nk = clamp(kStars * 1.15, 0, 1);
      const [sharp, soft] = PAL.water.moonPath || [4, 42];
      w.uPath.value.set(lerp(1, sharp, nk), lerp(1, soft, nk));
    }
    const PW = PAL.water;
    w.uWat.value.set(PW.clear, PW.pathMin, PW.fres, PW.net);
    w.uWat2.value.set(PW.deepAt, PW.netDeep, PW.netTint, PW.seaDeep);
    w.uSurfD.value.set(...(PW.surf || [1.0, 2.3]));
    w.uEdge.value = PW.edge ?? 1;
    surfaceU.uBed.value.set(PW.bedNet, PW.bedTint, PW.bedFog, PW.bedDeep);
    surfaceU.uSunC.value.copy(k.sun);
    surfaceU.uWaterS.value.copy(k.wS);
    surfaceU.uWaterD.value.copy(k.wD);
    // сетку света на дне рисует высокое солнце: к закату она гаснет вместе с ним (ночью — слабая, от луны)
    surfaceU.uCaustK.value = k.glit * (dayLight ? Math.max(0.1, sstep(0.05, 0.32, this.sunDir.y)) : 0.35);
    surfaceU.uLeaf.value = clamp(k.sunI / 3, 0, 1) * (0.1 + 0.16 * lowSun) * (1 - 0.5 * cov) * (dayLight ? 1 : 0.4);
    surfaceU.uWet.value = this.wet;
    surfaceU.uWetSky.value.copy(k.hor);
    w.uFogNear.value = this.scene.fog.near;
    w.uFogFar.value = this.scene.fog.far;
    // зыбь в открытом море — по ветру: в ясный день пологая, в дождь лодку качает всерьёз. Одно число и для картинки,
    // и для лодки с поплавком (waveH)
    sea.k = 0.55 + W.wind;
    w.uSwell.value = sea.k;
    w.uWind.value = W.wind;
    // Ветровая волна: в пасмурный день её почти нет, в дождь с ветром — заметная, в грозу — во всю силу, и в бухте тоже
    // (короткие крутые волны с барашками; лодку и поплавок качает). То же число — для waveH.
    const wk = clamp((W.wind - 0.45) / 0.55, 0, 1);
    sea.chop = NO_CHOP ? 0 : clamp(Math.pow(wk, 1.2) * 0.7 + (W.storm || 0) * 0.3, 0, 1);
    w.uChop.value = sea.chop;
    w.uWindDir.value.set(Math.cos(wind.dir), -Math.sin(wind.dir)); // флаги смотрят по ветру: полотнище — вдоль своей оси x
    // накат на берег (swash.js): в ясный день вода взбегает на песок сантиметров на восемь (на пологом пляже — на метр),
    // в грозу — на треть метра; на озере — едва-едва
    sea.swash = NO_SWASH ? 0 : HAS.sea ? 0.08 + 0.12 * wk + 0.14 * (W.storm || 0) : 0.03 + 0.03 * wk;
    w.uSwashA.value = surfaceU.uSwashA.value = sea.swash;
    surfaceU.uGust.value = 0.8 + 1.7 * W.wind; // кроны и трава: в тихую погоду едва качаются, в дождь гнутся порывами
    {
      const U = this.cloudU;
      U.uCol.value.copy(k.cloud);
      U.uSunCol.value.copy(k.sun);
      U.uSky.value.copy(k.zen);
      U.uSunDir.value.copy(dir);
      U.uLow.value = lowSun * (dayLight ? 1 : 0.3) * (1 - cov);
      U.uDay.value = (dayLight ? 0.35 + 0.65 * lowSun : 0.12) * (1 - cov) * (1 - fogK) * fadeLow;
    }
    for (const m of this.cloudMat) m.uniforms.uOp.value = m.userData.op * (1 - 0.45 * cov) * (1 - fogK);
    // рисунок облака отражаем так, чтобы светлый бок смотрел на солнце (или луну)
    for (const c of this.cloudList) {
      c.updateWorldMatrix(true, false);
      const e = c.matrixWorld.elements; // первый столбец — «вправо» у облака
      c.material.uniforms.uFlip.value = e[0] * dir.x + e[2] * dir.z > 0 ? 1 : 0;
    }
    // радуга: дождь только что кончился (rainMem), небо открылось, солнце не выше сорока градусов
    s.uBow.value = this.rainMem * (1 - W.rain) * clamp(1 - cov * 1.15, 0, 1) * (1 - fogK) * (dayLight ? sstep(0.03, 0.14, this.sunDir.y) * (1 - sstep(0.5, 0.64, this.sunDir.y)) : 0);
    // тропики: ночью вода светится там, где её потревожили, — у поплавка, в следе лодки, от всплеска
    // ночь свечения (этап 63, glowK ставит игра по расписанию shared/events.js: glowAt) — у моря свечение во всю силу:
    // и в тропиках ярче обычного, и в бухте, и в Синем просторе, где обычной ночью вода не светится
    {
      const now = performance.now();
      const dt = Math.min(0.5, Math.max(0, (now - (this.glowAt || now)) / 1000));
      this.glowAt = now;
      this.glowS += ((this.glowK || 0) - this.glowS) * Math.min(1, dt * 0.25);
    }
    {
      const nk = this.bioOff ? 0 : this.night * (1 - 0.6 * W.rain) * (1 - 0.5 * fogK); // bioOff — для проверок
      w.uBio.value = nk * ((BIO ? 1 : 0) + this.glowS * (BIO ? 0.9 : 1.5));
      w.uGlow.value = nk * this.glowS;
    }
    surfaceU.uCloudK.value = (dayLight ? 1 : 0.35) * (1 - cov); // под сплошными облаками отдельных теней нет
    this.night = clamp(kStars * 1.15, 0, 1);
    // карта света базы (lightmap.js): ночью светят гирлянды и фонари; отскок от земли днём сильнее
    lmU.uLmK.value.x = 0.4 * this.night;
    // привыкание глаз: мерка обычного вида на этот час. Под тучами днём вид темнее неба сильнее, чем в ясную погоду
    // (солнца нет, а небо светлое) — мерка ниже, иначе пасмурный полдень вышел бы светлее задуманного; на закате
    // погода почти не меняет соотношения. Ночью — чуть светлее задуманного: глаз видит больше.
    const fogC = Math.max(cov, 0.5 * fogK);
    this.adaptK = adaptF(h) * (1 - 0.38 * fogC * (dayLight ? sstep(0.1, 0.6, this.sunDir.y) : 0)) * (1 + 0.3 * this.night);
    lmU.uLmK.value.y = 0.6 - 0.25 * this.night;
    this.exposure = this.exp0 = k.exp;
    this.scenery.setNight(this.night, 1 - this.night);
    if (this.vista) this.vista.sky(this.sunDir, this.night, W, fogK, k);
    this.scenery.setSun(this.sunDir, dayLight ? (1 - W.rain) * (1 - fogK) * sstep(0.05, 0.3, this.sunDir.y) : 0);
    if (this.mist) this.mist.set(Math.min(1, mist * 3.8 + W.fog * 0.6) * (1 - 0.5 * W.rain), _c1.copy(k.fog).lerp(_ov.setRGB(1, 1, 1), 0.5));
    this.nightfx.setNight(this.night * (1 - 0.7 * fogK)); // в тумане огни тонут
    {
      // воздух: к солнцу он светится тем сильнее, чем оно ниже; дымка над водой гуще утром и под вечер, в туман
      // и в дождь даль и так закрыта — там её почти нет
      const A = this.atmo;
      A.sunDir.copy(dir);
      // блики объектива — только от солнца (не от луны), в ясную погоду; у горизонта гаснут; цвет — как у солнца в этот час
      A.flare = dayLight ? (1 - cov) * (1 - cov) * (1 - fogK) * sstep(0.02, 0.16, this.sunDir.y) : 0;
      // сила тени «впритык» (gfx.js): есть, пока солнце даёт тени
      A.sunK = dayLight ? (1 - 0.85 * cov) * (1 - fogK) * sstep(0.03, 0.14, this.sunDir.y) : 0;
      (A.flareCol || (A.flareCol = new THREE.Color())).copy(k.sun).multiplyScalar(1 / Math.max(0.001, k.sun.r, k.sun.g, k.sun.b));
      A.haze.copy(k.sun).multiplyScalar((dayLight ? 0.03 + 0.17 * lowSun : 0.02) * (1 - 0.7 * cov) * (1 - fogK) * (0.25 + 0.75 * fadeLow));
      A.mist.copy(k.fog).lerp(_c1.copy(k.hor), 0.35);
      const edge = dayLight ? Math.max(1 - sstep(6.5, 10, h), sstep(16.5, 19.5, h)) : 0.55;
      A.mistK = (0.05 + 0.11 * edge + 0.3 * mist) * (1 - 0.6 * W.rain) * (1 - fk);
      // объёмные облака «Кино» (cloudvol.js): небо этого часа, укрытие, гроза, сила солнца (вспышку молнии и время
      // ставит update)
      const C = (A.cloud ||= { zen: new THREE.Color(), hor: new THREE.Color(), sun: new THREE.Color(), cover: 0, storm: 0, fog: 0, sunK: 1, night: 0, flash: 0, t: 0 });
      C.zen.copy(k.zen);
      C.hor.copy(k.hor);
      C.sun.copy(k.sun);
      C.cover = cov;
      C.storm = storm;
      C.fog = fogK;
      C.sunK = (dayLight ? 1 : 0.22) * clamp(k.sunI / 2.6, 0, 1.4) * (0.3 + 0.7 * fadeLow);
      C.night = this.night;
    }
  }

  /** Размер карты теней: 2048 — обычный, 4096 — «ультра» (полутень почти той же ширины, но из вдвое более мелких точек: край ровнее). */
  shadowRes(n) {
    const s = this.sun.shadow;
    if (s.mapSize.x === n) return false;
    s.mapSize.set(n, n);
    s.radius = n > 2048 ? 2.6 : 1.6;
    if (s.map) {
      s.map.dispose();
      s.map = null;
    }
    return true;
  }

  /**
   * Снимок мира сверху для карты света (lightmap.js): ровный белый свет без солнца, ламп, облаков, дождя и отражений
   * неба — получается цвет вещей, а не их освещение. lmRestore() возвращает всё как было.
   */
  lmPrep() {
    const L = this.scenery.lights ? this.scenery.lights.lights : [];
    const sv = (this._lm = {
      sun: this.sun.intensity,
      hemi: [this.hemi.intensity, this.hemi.color.clone(), this.hemi.groundColor.clone()],
      roam: L.map((l) => l.intensity),
      surf: ['uCloudK', 'uWet', 'uLeaf', 'uCaustK'].map((k) => surfaceU[k].value),
      sky: ['uSkyZen', 'uSkyHor', 'uSkyGnd', 'uSkyGlow'].map((k) => skyU[k].value.clone()),
      lm: lmU.uLm.value.w
    });
    this.sun.intensity = 0;
    this.hemi.color.setRGB(1, 1, 1);
    this.hemi.groundColor.setRGB(1, 1, 1);
    this.hemi.intensity = Math.PI; // рассеянный свет π · белый: точка выходит ровно своего цвета
    for (const l of L) l.intensity = 0;
    for (const k of ['uCloudK', 'uWet', 'uLeaf', 'uCaustK']) surfaceU[k].value = 0;
    for (const k of ['uSkyZen', 'uSkyHor', 'uSkyGnd', 'uSkyGlow']) skyU[k].value.setRGB(0, 0, 0);
    lmU.uLm.value.w = 0;
    return sv;
  }
  lmRestore() {
    const sv = this._lm;
    if (!sv) return;
    const L = this.scenery.lights ? this.scenery.lights.lights : [];
    this.sun.intensity = sv.sun;
    this.hemi.intensity = sv.hemi[0];
    this.hemi.color.copy(sv.hemi[1]);
    this.hemi.groundColor.copy(sv.hemi[2]);
    L.forEach((l, i) => (l.intensity = sv.roam[i]));
    ['uCloudK', 'uWet', 'uLeaf', 'uCaustK'].forEach((k, i) => (surfaceU[k].value = sv.surf[i]));
    ['uSkyZen', 'uSkyHor', 'uSkyGnd', 'uSkyGlow'].forEach((k, i) => skyU[k].value.copy(sv.sky[i]));
    lmU.uLm.value.w = sv.lm;
    this._lm = null;
  }

  /**
   * Квадрат, в котором считаются тени солнца (этап 44). Днём — ±44 м вокруг игрока; чем ниже солнце, тем он больше
   * (до ±76 м): на закате тени пальм и скал тянутся через полбухты, а не обрываются у края квадрата. Квадрат сдвинут
   * туда, куда смотрит камера (за спиной теней не видно). Двигается он целыми точками карты теней в осях солнца:
   * края теней не «ползут» и не дрожат, когда игрок идёт (раньше — шагом в 2 метра по земле, и на каждом шаге тени
   * перерисовывались со сдвигом на долю точки).
   */
  placeShadow(camera) {
    const sun = this.sun;
    const sc = sun.shadow.camera;
    const y = this.lightDir.y;
    const low = LONG_SH && !this.shortSh ? 1 - sstep(0.12, 0.5, y) : 0; // shortSh — для проверок
    const S = Math.round((44 + 32 * low) / 4) * 4;
    if (sc.right !== S) {
      sc.left = sc.bottom = -S;
      sc.right = sc.top = S;
      sc.far = 260 + S;
      sc.updateProjectionMatrix();
    }
    // куда смотрит камера (по земле), сглаженно — поворот головы не дёргает квадрат
    const e = camera.matrixWorld.elements;
    const fx = -e[8], fz = -e[10];
    const fl = Math.hypot(fx, fz) || 1;
    const f = this._shF || (this._shF = new THREE.Vector2(0, -1));
    f.lerp(_v2.set(fx / fl, fz / fl), 0.08);
    const off = S * 0.3;
    const cx = camera.position.x + f.x * off;
    const cz = camera.position.z + f.y * off;
    const L = this.lightDir;
    const [tx, ty, tz] = shadowSnap(cx, cz, L, S, sun.shadow.mapSize.x);
    sun.target.position.set(tx, ty, tz);
    sun.position.set(tx + L.x * (120 + S * 0.5), ty + L.y * (120 + S * 0.5), tz + L.z * (120 + S * 0.5));
  }

  update(dt, t, camera, dt0 = dt) {
    this.grass.setRange(detail.grass);
    this.grass.update(camera);
    if (this.kelpK !== detail.kelp) {
      this.seabed.setDetail((this.kelpK = detail.kelp));
      if (this.reef) this.reef.setDetail(detail.kelp);
    }
    this.flags.update(t, this.wx.wind);
    {
      // лучи — только когда солнце низко: на рассвете и на закате; в пасмурную погоду и в тумане их нет
      const y = this.sunDir.y;
      const day = this.hours >= 5 && this.hours < 21;
      const low = day ? sstep(0.005, 0.07, y) * (1 - sstep(0.2, 0.42, y)) : 0;
      const rk = low * 0.55 * (1 - this.wx.cover * 0.85) * (1 - this.wx.fog);
      this.rays.on = detail.rays;
      // на «высоком» лучи считает итоговый проход — по тому, что на самом деле заслоняет солнце; нарисованный веер
      // (он расходится от солнца, даже когда оно целиком за холмом) там не нужен, он остаётся «среднему»
      // (вполсилы: с этапа 33 солнце дольше стоит низко, и веер в полную силу закрывал бы полкадра по полчаса)
      this.rays.update(camera, this.sunDir, this.sun.color, this.postRays ? 0 : rk * 0.45, t);
      this.atmo.rays = rk * 2.6;
      this.atmo.rayCol.copy(this.sun.color);
    }
    this.water.uniforms.uTime.value = t;
    this.water.follow(camera);
    this.nightfx.update();
    if (this.mist) this.mist.update(t);
    if (this.fireflies) this.fireflies.update(t, this.night, this.hours, camera);
    surfaceU.uTimeS.value = t;
    this.skyU.uTime.value = t;
    if (this.atmo.cloud) this.atmo.cloud.t = t; // объёмные облака плывут по ветру (cloudvol.js)
    this.sky.position.copy(camera.position);
    this.sky.scale.setScalar(2500);
    this.clouds.rotation.y = t * 0.0019;
    this.clouds.position.set(camera.position.x, 0, camera.position.z);
    this.cloudsFar.rotation.y = t * 0.0008;
    this.cloudsFar.position.set(camera.position.x, 0, camera.position.z);
    this.placeShadow(camera);
    this.scenery.update(dt, t, camera);
    this.vista.update(dt, t, camera);
    this.density.update(dt, t, camera);
    // под крышей комнаты, где сейчас игрок (избушка, трюм), и под соломой хижины Ирмы не льёт (этап 62)
    const room = this.scenery.rooms && this.scenery.rooms.find((q) => q.inside);
    const cov = room ? room.cover() : HUT ? [HUT.x - HUT.w / 2 - 1.2, HUT.z + 0.4 - HUT.d - 1.1, HUT.x + HUT.w / 2 + 1.2, HUT.z + 1.5, HUT.floor + 2.6] : null;
    this.rain.cover(cov);
    this.splash.cover(cov);
    this.rain.update(t, camera, this.wx.rain, this.wx.wind, 1 - this.night, this.wx.storm);
    this.splash.update(t, camera, this.wx.rain, 1 - this.night);
    this.cloudU.uTime.value = t;
    {
      // вспышка молнии: резкий всплеск, спад и второй, слабее, — небо, облака и весь мир на миг светлеют
      const f = this.flash;
      f.t += dt0;
      if (this.flashHold) f.t = this.bolt.t = 0.02; // для снимков и проверок: вспышка стоит в разгаре
      f.k = f.t > 0.7 ? 0 : f.power * Math.max(f.t < 0.05 ? 1 : Math.exp(-(f.t - 0.05) / 0.08), f.t > 0.15 && f.t < 0.24 ? 0.62 : 0, 0.2 * Math.exp(-f.t / 0.22));
      this.skyU.uFlash.value.w = f.k;
      this.cloudU.uFlashK.value = f.k * 0.5;
      if (this.atmo.cloud) this.atmo.cloud.flash = f.k;
      this.hemi.intensity = this.hemiI0 * (1 + 1.5 * f.k);
      this.exposure = this.exp0 * (1 + 0.16 * f.k);
      this.bolt.update(dt0);
    }
  }
  /**
   * Удар молнии: b — { az — в какой стороне, dist — как далеко, м, k — 0…1 для рисунка } (boltAt в shared/logic.js),
   * from — откуда смотрим. Небо вспыхивает, в стороне удара на долю секунды виден разряд.
   */
  strike(b, from) {
    const f = this.flash;
    f.t = 0;
    f.power = 0.5 + 0.5 * clamp(1 - b.dist / 3000, 0, 1);
    this.skyU.uFlash.value.set(Math.sin(b.az) * 0.94, 0.34, Math.cos(b.az) * 0.94, 0);
    this.bolt.fire(b, from);
  }
}

/**
 * Прямоугольник той же формы, что карта бухты, в который помещается всё море: для карты, когда игрок в лодке.
 * Юг большого острова (куда лодке не доплыть) в него не входит — так море на карте крупнее.
 */
export const SEA_VIEW = (() => {
  if (!HAS.sea) return MAP_VIEW; // моря нет — карта одна
  const k = (MAP_VIEW.x1 - MAP_VIEW.x0) / (MAP_VIEW.z1 - MAP_VIEW.z0);
  const z0 = WORLD.z0 - 20;
  const z1 = 130;
  const w = Math.max((z1 - z0) * k, WORLD.x1 - WORLD.x0 + 40);
  const cx = (WORLD.x0 + WORLD.x1) / 2;
  const cz = (z0 + z1) / 2;
  return { x0: cx - w / 2, x1: cx + w / 2, z0: cz - w / k / 2, z1: cz + w / k / 2 };
})();
/**
 * Мини-карта: вид сверху, рисуется один раз. view — какой прямоугольник мира показать (по умолчанию бухта).
 * Краски мягкие, как на макетах: светлая бирюза на мели, синева на глубине, песок, зелень.
 */
export function drawMinimap(w = 512, h = 276, view = MAP_VIEW) {
  const sea = view !== MAP_VIEW;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  const img = g.createImageData(w, h);
  const { x0, x1, z0, z1 } = view;
  const px = (x1 - x0) / w; // метров в точке
  const col = (r, gg, b, i) => {
    img.data[i] = r;
    img.data[i + 1] = gg;
    img.data[i + 2] = b;
    img.data[i + 3] = 255;
  };
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const x = x0 + ((i + 0.5) / w) * (x1 - x0);
      const z = z0 + ((j + 0.5) / h) * (z1 - z0);
      // за краем моря — дальние острова: на карте моря они видны у рамки
      const far = sea && (x < WORLD.x0 || x > WORLD.x1 || z < WORLD.z0);
      const hh = far ? Math.max(groundH(x, z), farH(x, z)) : groundH(x, z);
      const k = (j * w + i) * 4;
      const n = fbm2(x * 0.2, z * 0.2, 2);
      if (hh < -0.1) {
        const t = sstep(-0.1, -11, hh);
        col(lerp(160, 70, t), lerp(228, 166, t), lerp(224, 198, t), k);
      } else if (hh < 0.8) col(245, 236, 208, k);
      else if (far) col(140 + n * 22, 198 + n * 16, 132 + n * 12, k);
      else if (palmR(x, z) < 1) col(240 - n * 14, 232 - n * 10, 196, k);
      else {
        const e = Math.max(1.2, px);
        const hx = groundH(x + e, z) - hh;
        const hz = groundH(x, z + e) - hh;
        const steep = Math.hypot(hx, hz) / e;
        if (steep > 1.08) col(178 + n * 16, 186 + n * 16, 194 + n * 16, k);
        else col(130 + n * 26 + (hx / e) * 26, 198 + n * 20 + (hx / e) * 26, 122 + n * 16, k);
      }
    }
  g.putImageData(img, 0, 0);
  const X = (x) => ((x - x0) / (x1 - x0)) * w;
  const Z = (z) => ((z - z0) / (z1 - z0)) * h;
  g.fillStyle = '#d9b48a';
  g.strokeStyle = '#8a6a4a';
  g.lineWidth = 1;
  for (const d of DECKS) {
    g.fillRect(X(d.x0), Z(d.z0), Math.max(1.5, X(d.x1) - X(d.x0)), Math.max(1.5, Z(d.z1) - Z(d.z0)));
    if (!sea) g.strokeRect(X(d.x0), Z(d.z0), X(d.x1) - X(d.x0), Z(d.z1) - Z(d.z0));
  }
  if (!sea) {
    g.fillStyle = '#e07a5f';
    g.fillRect(X(-13), Z(10.4), X(-7.2) - X(-13), Z(15.4) - Z(10.4));
  }
  if (HAS.lighthouse) {
    g.fillStyle = '#fff';
    g.strokeStyle = '#e05a4a';
    g.lineWidth = sea ? 1.6 : 2.5;
    g.beginPath();
    g.arc(X(LIGHTHOUSE.x), Z(LIGHTHOUSE.z), sea ? 2.6 : 4.5, 0, TAU);
    g.fill();
    g.stroke();
  }
  if (HAS.arch) {
    g.fillStyle = '#9aa3ae';
    g.beginPath();
    const ak = sea ? 0.45 : 1;
    g.ellipse(X(ARCH.x), Z(ARCH.z), 4 * ak, 9 * ak, Math.PI / 2 - ARCH.ry, 0, TAU); // вытянута вдоль опор
    g.fill();
  }
  if (sea && HAS.wreck) {
    // затонувший корабль: тёмный корпус с мачтой
    const wx = X(WRECK.x);
    const wz = Z(WRECK.z);
    g.fillStyle = '#5b4330';
    g.strokeStyle = '#f6efdc';
    g.lineWidth = 1.2;
    g.beginPath();
    g.ellipse(wx, wz, 6, 2.6, -0.5, 0, TAU);
    g.fill();
    g.stroke();
  }
  // причалы для лодки — белые точки с тёмной каймой
  for (const m of MOORINGS) {
    g.fillStyle = '#fff';
    g.strokeStyle = '#16284a';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(X(m.x), Z(m.z), sea ? 3.6 : 4.4, 0, TAU);
    g.fill();
    g.stroke();
  }
  return c;
}
