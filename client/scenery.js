// Всё, что стоит в бухте: причалы, лавка-рынок, маяк, водопады, арка, камни, деревья, лодка, буйки, чайки.
import * as THREE from 'three';
import { Batch, M, G, BATCH_MAT, BATCH_MAT_2S, syncThin } from './batch.js';
import { loadManifest } from './hero.js';
import { modelInfo, loadModels, spawn, loadModel, modelGeometry } from './models.js';
import { buildPlaces } from './places.js';
import { ENV, upgradeEnv, envNight, envState, addTorch, PERCHED } from './envmodels.js';
import { spot01 } from './scatter.js';
import { rng, rockGeo, canvasTex, shade, sstep, TAU, fbm2 } from './util.js';
import { DECKS, CIRCLES, DECK_Y, groundH, shoreZ, islandR, ISLAND, ARCH, ARCH_LEGS, REEF, CAPE, capeDist, FALLS, LIGHTHOUSE, COTTAGE, CAMPFIRE, cottageUV, BACKWATER, deckAt, SCHOOL_HOMES, SEA_HOMES, SKERRIES, BUOYS, MARKS, HAS, GULL_SPOTS, LH, CAVE, HUT, HUT_SPOTS } from './terrain.js';
import { Lighthouse, lhClear } from './lighthouse.js';
import { Cave } from './cave.js';
import { Room, roomDefs } from './rooms.js';
import { surfaceU } from './surface.js';
import { LOC_ID } from './loc/id.js';
import { buildLakeNature } from './loc/lake-nature.js';
import { buildKeysNature } from './loc/keys-nature.js';
import { buildBlueNature } from './loc/blue-nature.js';
import { buildCascadeNature } from './loc/cascade-nature.js';
import { buildMangroveNature } from './loc/mangrove-nature.js';
import { buildMarinaCity } from './loc/marina-city.js';
import { buildCurrent } from './loc/blue-sea.js';
import { pine, roundTree, bush, farPine, farCrown } from './flora.js';
import { waveH, swellMax } from './water.js';
import { FAR_ISLES, farTrees, farCliffs } from './farisles.js';
import { Fauna } from './fauna.js';
import { small, cullSmall, smallState } from './smalls.js';
import { buildCritters } from './critters.js';
import { RoamLights } from './lights.js';
import { ShopRoom } from './shop.js';
import { SHOP, VDOOR, shopRooms } from './shopplan.js';

const WOODS = ['#c58a4e', '#b97c42', '#d39a5d', '#a86f3a', '#c9945a'];
const PILE_H = 2.1; // высота готовой сваи (env-pile), м: низ с водорослями приходится на кромку воды
const DARK_WOOD = '#7a5230';
const ROPE = '#ead9a7';
// Столбы стоят на настиле у самого края (раньше — снаружи, у сваи: тонкому столбу это шло, а у готового
// с тумбой основание висело в воздухе). x, z, в какую сторону вынос с фонарём, без источника света.
// Первые пять — на базе (она одинакова на всех локациях); дальние причалы есть не везде — столб ставится,
// только если под ним есть настил.
export const LAMP_POSTS = [
  [1.32, -9, -1], [-5.72, -22.28, 1], [5.72, 4.28, -1], [-29.28, 12.22, -1], [-6.5, 9.7, 1],
  // на дальних причалах фонари только светятся сами: лишние источники света дорого стоят всей сцене
  [-19.72, -78.22, 1, true], [209.28, -194.22, 1, true],
  // мостки у избушки на Сосновом озере
  [-26.72, -96.78, 1, true],
  // Коралловые островки: мостки песчаного островка и пляжа под скалой
  [15.28, -94.22, 1, true], [-21.22, -89.72, 1, true]
].filter(([x, z]) => deckAt(x, z, -0.7));

/** Сваи, стоящие в воде: вокруг них пена и круги (water.js). */
export const FOAM_SPOTS = [];
/**
 * Настилы причалов: доски, обвязка, сваи. PF — запасные сваи из кода: они убираются, когда на их места встают готовые
 * модели свай (envmodels.js). Общий счётчик случайных чисел r тратится ровно как раньше — от него зависит весь мир,
 * поэтому всё новое (гвозди) берёт числа из своего счётчика.
 */
/** Точка (x, z) лежит на другом настиле, не на d. */
const inOtherDeck = (d, x, z) => DECKS.some((o) => o !== d && x > o.x0 && x < o.x1 && z > o.z0 && z < o.z1);
function buildDocks(B, r, late = false, PF = B) {
  const rn = rng(late ? 4243 : 4242);
  const NAIL = '#3b4048';
  for (const d of DECKS) {
    if (!!d.late !== late) continue;
    const across = d.along === 'z';
    const L = across ? d.z1 - d.z0 : d.x1 - d.x0;
    const W = across ? d.x1 - d.x0 : d.z1 - d.z0;
    const rows = Math.round(L / 0.27);
    const step = L / rows;
    for (let i = 0; i < rows; i++) {
      const a = (across ? d.z0 : d.x0) + (i + 0.5) * step;
      const cuts = [-0.07];
      if (W > 5) {
        let c = 1.8 + r() * 2.8;
        while (c < W - 1.5) {
          cuts.push(c);
          c += 2.4 + r() * 3;
        }
      }
      cuts.push(W + 0.07);
      // концы досок выходят за край настила на 7 см; там, где за краем — другой настил (стык пирса и площадки),
      // конец режется по краю: иначе две доски лежат одна на другой почти на одной высоте и мерцают полосами
      const ex = (w) => (across ? [d.x0 + w, a] : [a, d.z0 + w]);
      if (inOtherDeck(d, ...ex(-0.035))) cuts[0] = 0;
      if (inOtherDeck(d, ...ex(W + 0.035))) cuts[cuts.length - 1] = W;
      for (let s = 0; s < cuts.length - 1; s++) {
        const len = cuts[s + 1] - cuts[s] - 0.03;
        const mid = (across ? d.x0 : d.z0) + (cuts[s] + cuts[s + 1]) / 2;
        const color = shade(WOODS[Math.floor(r() * WOODS.length)], (r() - 0.5) * 0.18);
        const y = DECK_Y - 0.04 + (r() - 0.5) * 0.012;
        const ry = (r() - 0.5) * 0.012;
        // доска со стёсанной кромкой; у каждого конца — по две шляпки гвоздей
        if (across) B.add(G.plank('x'), color, M(mid, y, a, len, 0.08, step - 0.016, 0, ry, 0), { mat: 1 });
        else B.add(G.plank('z'), color, M(a, y, mid, step - 0.016, 0.08, len, 0, ry, 0), { mat: 1 });
        for (const e of [-1, 1]) {
          const along = mid + e * (len / 2 - 0.07 - rn() * 0.03);
          for (const w of [-0.26, 0.26]) {
            const side = a + (w + (rn() - 0.5) * 0.08) * step;
            B.add(G.nail(), NAIL, M(across ? along : side, y + 0.0412, across ? side : along, 0.026, 1, 0.026, 0, rn() * 3, 0), { mat: 0 });
          }
        }
      }
    }
    // обвязка и лаги
    const cx = (d.x0 + d.x1) / 2;
    const cz = (d.z0 + d.z1) / 2;
    const y = DECK_Y - 0.2;
    B.add(G.box(), '#2a1c10', M(cx, DECK_Y - 0.1, cz, d.x1 - d.x0 - 0.06, 0.03, d.z1 - d.z0 - 0.06));
    B.add(G.box(), DARK_WOOD, M(cx, y, d.z0 + 0.05, d.x1 - d.x0, 0.24, 0.12));
    B.add(G.box(), DARK_WOOD, M(cx, y, d.z1 - 0.05, d.x1 - d.x0, 0.24, 0.12));
    B.add(G.box(), DARK_WOOD, M(d.x0 + 0.05, y, cz, 0.12, 0.24, d.z1 - d.z0));
    B.add(G.box(), DARK_WOOD, M(d.x1 - 0.05, y, cz, 0.12, 0.24, d.z1 - d.z0));
    const nj = Math.max(1, Math.round(L / 2.4));
    for (let i = 1; i < nj; i++) {
      const a = (across ? d.z0 : d.x0) + (i / nj) * L;
      if (across) B.add(G.box(), shade(DARK_WOOD, -0.2), M(cx, y - 0.05, a, W, 0.2, 0.14));
      else B.add(G.box(), shade(DARK_WOOD, -0.2), M(a, y - 0.05, cz, 0.14, 0.2, W));
    }
    // сваи по периметру
    const pts = [];
    const along = (x0, z0, x1, z1) => {
      const len = Math.hypot(x1 - x0, z1 - z0);
      const n = Math.max(1, Math.round(len / 3.3));
      for (let i = 0; i <= n; i++) pts.push([x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n]);
    };
    const o = 0.15;
    along(d.x0 - o, d.z0 - o, d.x1 + o, d.z0 - o);
    along(d.x0 - o, d.z1 + o, d.x1 + o, d.z1 + o);
    along(d.x0 - o, d.z0 - o, d.x0 - o, d.z1 + o);
    along(d.x1 + o, d.z0 - o, d.x1 + o, d.z1 + o);
    const seen = new Set();
    for (const [px, pz] of pts) {
      const key = px.toFixed(1) + '|' + pz.toFixed(1);
      if (seen.has(key)) continue;
      seen.add(key);
      const other = DECKS.some((q) => q !== d && px > q.x0 - 0.4 && px < q.x1 + 0.4 && pz > q.z0 - 0.4 && pz < q.z1 + 0.4);
      if (other) continue;
      const gh = groundH(px, pz);
      if (gh > DECK_Y - 0.25) continue;
      const tall = r() < 0.62;
      const top = DECK_Y + (tall ? 0.62 + r() * 0.3 : 0.1);
      const bot = Math.min(gh - 0.6, -1.2);
      if (gh < -0.25) FOAM_SPOTS.push([px, pz, 0.2]);
      if (tall) ENV.piles.push([px, top + 0.03, pz]);
      // запасная свая из кода: бревно, срез с кольцами, у каждой второй высокой — канат
      const ry = r() * 3;
      const rz = (r() - 0.5) * 0.03;
      PF.add(G.cyl(9), shade('#8a5f3a', (r() - 0.5) * 0.14), M(px, (top + bot) / 2, pz, 0.34, top - bot, 0.34, 0, ry, rz), { grad: [0.5, 1.05] });
      PF.add(G.cyl(9), '#c79d6c', M(px, top + 0.012, pz, 0.3, 0.03, 0.3), { mat: 4 });
      if (tall && r() < 0.5) for (let k = 0; k < 3; k++) PF.add(G.torus(0.2, 12), ROPE, M(px, DECK_Y + 0.3 + k * 0.066, pz, 0.46, 0.46, 0.46, Math.PI / 2, r() * 3, 0));
      // Готовая свая (с канатом, обручем и обросшим низом) встаёт макушкой на ту же высоту; она короче, чем глубина
      // у дальних причалов, поэтому под водой её продолжает тёмное бревно до дна — оно остаётся и с моделью.
      ENV.docks.push({ x: px, y: top - PILE_H, z: pz, s: PILE_H, ry, rz: rz * 0.6 });
      if (bot < top - PILE_H + 0.3) B.add(G.cyl(8), '#4b4a33', M(px, (top - PILE_H + 0.3 + bot) / 2, pz, 0.4, top - PILE_H + 0.3 - bot, 0.4, 0, ry, 0), { grad: [0.45, 1.0], mat: 1 });
    }
  }
}

// ── Готовые модели предметов (Tripo) ──
// Процедурные ящики, бочки, товар в лавке остаются запасным вариантом: они собраны в отдельный меш,
// который прячется, когда все заменяющие его модели загрузились. Новые предметы (лодка, ловушки, якорь) просто добавляются.
const PLACES = [];
/** s — наибольший размер предмета в метрах; rep: заменяет процедурный предмет; e — прочее (rx, rz; on — номер места, на котором предмет стоит). Возвращает номер места. */
const place = (id, x, y, z, s, ry = 0, rep = false, e = null) => PLACES.push({ id, x, y, z, s, ry, rep, ...e }) - 1;

function crate(B, x, y, z, s, ry, color = '#c9975c') {
  B.add(G.box(), color, M(x, y + s / 2, z, s, s, s, 0, ry, 0), { grad: [0.82, 1.05] });
  for (const dy of [0.12, 0.88]) B.add(G.box(), shade(color, -0.22), M(x, y + s * dy, z, s * 1.04, s * 0.1, s * 1.04, 0, ry, 0));
}
function barrel(B, x, y, z, s = 1) {
  B.add(G.cyl(12), '#9b6b3e', M(x, y + 0.45 * s, z, 0.64 * s, 0.9 * s, 0.64 * s), { grad: [0.78, 1.06] });
  B.add(G.cyl(12), '#7d5330', M(x, y + 0.9 * s, z, 0.56 * s, 0.03, 0.56 * s), { mat: 4 });
  for (const h of [0.2, 0.7]) B.add(G.torus(0.1, 14), '#4a4f57', M(x, y + h * s, z, 0.67 * s, 0.67 * s, 0.67 * s, Math.PI / 2, 0, 0));
}
function cooler(B, x, y, z, ry, color = '#2f6fd6') {
  B.add(G.box(), color, M(x, y + 0.2, z, 0.78, 0.4, 0.46, 0, ry, 0), { grad: [0.82, 1.05] });
  B.add(G.box(), '#eef3f8', M(x, y + 0.45, z, 0.82, 0.1, 0.5, 0, ry, 0));
  B.add(G.box(), '#1f2937', M(x, y + 0.52, z, 0.3, 0.04, 0.08, 0, ry, 0));
}
function ropeCoil(B, x, y, z) {
  for (let k = 0; k < 3; k++) B.add(G.torus(0.22, 14), ROPE, M(x, y + 0.05 + k * 0.075, z, 0.6 - k * 0.04, 0.6 - k * 0.04, 0.5, Math.PI / 2, k, 0));
}

// Лавка-рынок у причала у каждой локации своя: в бухте — белёный домик под черепицей с синими рамами (юг),
// на озере — бревенчатый сруб под тёмной дранкой, на островках — бамбуковая хижина под соломой.
// teal — прежняя лавка из крашеных досок (запасная).
export const SHACK = {
  teal: { kind: 'boards', wall: '#3fb0a8', trim: '#f1efe6', roof: '#b5533c', roofMat: 7, ridge: '#8f3d2c', rib: '#9c4532', awn: ['#e2452f', '#f6f1e7'], glass: '#24405c' },
  bay: { kind: 'plaster', wall: '#efe7d6', trim: '#2f6fb0', roof: '#c8673f', roofMat: 7, ridge: '#a24a2e', rib: '#a85536', awn: ['#2f6fb0', '#f6f1e7'], glass: '#1f3550' },
  lake: { kind: 'logs', wall: '#94643a', trim: '#e8dcc0', roof: '#5a4d42', roofMat: 7, ridge: '#3e342c', rib: '#463b32', awn: ['#2f7a4f', '#efe6cf'], glass: '#22344a' },
  // Синий простор: белёный рыбацкий дом под тёмной черепицей, углы и рамы — чёрный базальт (как на Азорах)
  blue: { kind: 'plaster', wall: '#f2efe8', trim: '#3a3634', roof: '#7c3328', roofMat: 7, ridge: '#5a2219', rib: '#6a2a20', awn: ['#1f4fa0', '#f6f1e7'], glass: '#1c2c40' },
  keys: { kind: 'bamboo', wall: '#d2bf93', trim: '#a07a3c', roof: '#b99358', roofMat: 5, ridge: '#8a6a36', rib: '#9a7842', awn: ['#14a39a', '#f6f1e7'], glass: '#2a3a3a', thatch: true },
  // Водопадная чаша: хижина из тёмного бамбука под пальмовой соломой, маркиза — в цвет геликоний
  cascade: { kind: 'bamboo', wall: '#b39a68', trim: '#6e5228', roof: '#8f7a46', roofMat: 5, ridge: '#5f4a24', rib: '#6f5a2e', awn: ['#e8582a', '#f6f1e7'], glass: '#23332a', thatch: true },
  // Мангровая протока: крашенные бирюзой доски под пальмовой соломой — как хижина на сваях напротив
  mangrove: { kind: 'boards', wall: '#3f9e98', trim: '#e9dfc4', roof: '#a8874e', roofMat: 5, ridge: '#7a5f30', rib: '#8a6c38', awn: ['#e8582a', '#f6f1e7'], glass: '#22343a', thatch: true },
  // Пальмовая марина: розовая штукатурка с белой отделкой, как дома на набережной; маркиза — розово-белая
  marina: { kind: 'plaster', wall: '#f6c4d6', trim: '#ffffff', roof: '#e8e2d8', roofMat: 7, ridge: '#d8d0c4', rib: '#cfc6b8', awn: ['#ff5fa8', '#f6f1e7'], glass: '#1c2c40' }
};
export const SHACK_STYLE = LOC_ID in SHACK ? LOC_ID : 'teal';

function buildShack(B, P, scene, r, lights) {
  const x0 = -13;
  const x1 = -7.2;
  const z0 = 10.4;
  const z1 = 15.4;
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  const by = DECK_Y;
  const H = 2.7;
  const S = SHACK[SHACK_STYLE];
  const TEAL = S.wall;
  // стена от (ax, az) до (bx, bz) высотой от ya до yb; full — во всю высоту (у бревенчатой — торцы брёвен на углах)
  const wall = (ax, az, bx, bz, ya, yb, full = false) => {
    const len = Math.hypot(bx - ax, bz - az);
    const ry = Math.atan2(-(bz - az), bx - ax);
    const mx = (ax + bx) / 2;
    const mz = (az + bz) / 2;
    if (S.kind === 'boards') {
      B.add(G.box(), TEAL, M(mx, by + (ya + yb) / 2, mz, len, yb - ya, 0.12, 0, ry, 0), { grad: [0.85, 1.04], mat: 6 });
      const n = Math.max(1, Math.round(len / 0.42));
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        B.add(G.box(), shade(TEAL, -0.2), M(ax + (bx - ax) * t, by + (ya + yb) / 2, az + (bz - az) * t, 0.045, yb - ya, 0.17, 0, ry, 0));
      }
    } else if (S.kind === 'plaster') {
      // штукатурка: ровная белёная стена, внизу — тёмная полоса цоколя
      B.add(G.box(), TEAL, M(mx, by + (ya + yb) / 2, mz, len, yb - ya, 0.16, 0, ry, 0), { grad: [0.9, 1.03] });
      if (ya < 0.01) B.add(G.box(), '#b9ad97', M(mx, by + 0.14, mz, len + 0.02, 0.28, 0.18, 0, ry, 0), { grad: [0.9, 1.0] });
    } else if (S.kind === 'logs') {
      // сруб: брёвна лежат друг на друге; за ними — тёмная стенка, чтобы в щели не просвечивало. Стенка на сантиметр
      // короче брёвен с каждого конца: иначе её торец и торцы брёвен (у северной стены они выходят за угол) лежат в одной
      // плоскости и мерцают тёмной полосой (проверка мерцания граней, этап 52)
      B.add(G.box(), shade(TEAL, -0.45), M(mx, by + (ya + yb) / 2, mz, len - 0.02, yb - ya, 0.1, 0, ry, 0));
      const d = 0.27;
      const n = Math.max(1, Math.round((yb - ya) / d));
      const step = (yb - ya) / n;
      const over = full ? 0.32 : 0;
      for (let i = 0; i < n; i++) {
        const c = shade(TEAL, (spot01(mx + i, mz - i, 3) - 0.5) * 0.22);
        B.add(G.cyl(9), c, M(mx, by + ya + step * (i + 0.5), mz, step * 1.04, len + over, step * 1.04, 0, ry, Math.PI / 2), { grad: [0.8, 1.06], mat: 1 });
      }
    } else {
      // бамбук: плетёная циновка, по ней — стебли рамы (низ, верх, стойки)
      B.add(G.box(), TEAL, M(mx, by + (ya + yb) / 2, mz, len, yb - ya, 0.1, 0, ry, 0), { grad: [0.86, 1.05], mat: 5 });
      const pole = (px, pz, h0, h1) => B.add(G.cyl(7), S.trim, M(px, by + (h0 + h1) / 2, pz, 0.1, h1 - h0, 0.1), { grad: [0.85, 1.08], mat: 1 });
      const n = Math.max(1, Math.round(len / 0.95));
      const nx = Math.sin(ry) * 0.07;
      const nz = Math.cos(ry) * 0.07;
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        pole(ax + (bx - ax) * t + nx, az + (bz - az) * t + nz, ya, yb);
        pole(ax + (bx - ax) * t - nx, az + (bz - az) * t - nz, ya, yb);
      }
      for (const h of [ya + 0.08, yb - 0.08])
        for (const sgn of [-1, 1]) B.add(G.cyl(7), S.trim, M(mx + sgn * nx, by + h, mz + sgn * nz, 0.09, len, 0.09, 0, ry, Math.PI / 2), { grad: [0.85, 1.08], mat: 1 });
    }
  };
  // северная стена — с дверью в лавку (shopplan.js); у сруба брёвна выходят за угол только на углу, не в проём
  const D = SHOP.door;
  const ov = S.kind === 'logs' ? 0.16 : 0;
  wall(x0 - ov, z0, D.x0, z0, 0, H);
  wall(D.x1, z0, x1 + ov, z0, 0, H);
  wall(D.x0, z0, D.x1, z0, D.h, H);
  wall(x0, z1, x1, z1, 0, H, true);
  wall(x0, z0, x0, z1, 0, H, true);
  // восточная стена с окном прилавка
  wall(x1, z0, x1, z0 + 0.9, 0, H);
  wall(x1, z1 - 0.9, x1, z1, 0, H);
  wall(x1, z0 + 0.9, x1, z1 - 0.9, 0, 1.0);
  wall(x1, z0 + 0.9, x1, z1 - 0.9, 2.2, H);
  const post = S.kind === 'bamboo' ? (px, pz, w, h, y) => B.add(G.cyl(8), S.trim, M(px, y, pz, w * 0.8, h, w * 0.8), { grad: [0.85, 1.08], mat: 1 }) : (px, pz, w, h, y) => B.add(G.box(), S.trim, M(px, y, pz, w, h, w), S.kind === 'logs' ? { mat: 1 } : null);
  // стойки окна — на сантиметр выше стены и на 4 мм толще: их грани и грани стены не лежат в одной плоскости
  post(x1 + 0.02, z0 + 0.9, 0.164, H + 0.012, by + (H + 0.012) / 2);
  post(x1 + 0.02, z1 - 0.9, 0.164, H + 0.012, by + (H + 0.012) / 2);
  // углы: у сруба брёвна сами выходят за угол, столбы не нужны
  if (S.kind !== 'logs') for (const [px, pz] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) post(px, pz, 0.2, H + 0.04, by + H / 2);
  // закуток продавца: стол под окном, полки с товаром на перегородке (её и служебную дверь в ней строит магазин —
  // shop.js), тёплая лампа под потолком. Между столом и перегородкой — проход: продавец выходит в зал (vendor.js).
  B.add(G.box(), '#4a3320', M(x1 - 0.45, by + 0.95, cz, 0.9, 0.08, z1 - z0 - 1.9));
  B.add(G.box(), '#3a2818', M(x1 - 0.86, by + 0.47, cz, 0.05, 0.9, z1 - z0 - 2.0));
  B.add(G.cyl(8), '#2b2f36', M(x1 - 0.55, by + 2.42, cz, 0.02, 0.36, 0.02), { mat: 0 });
  B.add(G.cone(10), '#2f6f6a', M(x1 - 0.55, by + 2.22, cz, 0.34, 0.14, 0.34), { mat: 0 });
  // лампочка — ярче белого (в кадр с запасом яркости): горит и чуть светится, а не висит бледным шаром
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff1c4').multiplyScalar(2.2) }));
  bulb.position.set(x1 - 0.55, by + 2.14, cz);
  scene.add(bulb);
  // лампа в лавке: огонь для «кочующих» источников (lights.js); горит и днём. Стоит в лампочке, под абажуром: прежде
  // висел в 10 см под его краем, и абажур горел пересвеченным зелёным пятном с ореолом
  // Свет — в закутке продавца (lights.js, этап 58): наружу — в окно прилавка (оно открыто всегда) и в служебную дверь
  // к залу, насколько она открыта (её открывает продавец — shop.js)
  let shop = null;
  const glow = lights.add(x1 - 0.55, by + 2.17, cz, '#ffd9a3', 7.5, 1.7, 7, shopRooms(by, () => 0, () => (shop ? shop.vdoor.a : 0)).nook);
  // полки — по обе стороны служебной двери (VDOOR, с наличниками)
  const vz0 = VDOOR.z0 - 0.07;
  const vz1 = VDOOR.z1 + 0.07;
  for (const sy of [1.45, 1.85]) {
    for (const [a, b] of [
      [cz - 1.5, vz0],
      [vz1, cz + 1.5]
    ])
      B.add(G.box(), '#8a5f3a', M(x1 - 1.3, by + sy, (a + b) / 2, 0.34, 0.05, b - a));
    for (let i = 0; i < 7; i++) {
      const c = ['#ef4444', '#fbbf24', '#22d3ee', '#a3e635', '#f97316', '#e2e8f0'][Math.floor(r() * 6)];
      const h = 0.14 + r() * 0.14;
      const cyl = r() < 0.5;
      const z = cz - 1.3 + i * 0.43 + r() * 0.08;
      if (z > vz0 - 0.1 && z < vz1 + 0.1) continue; // у двери полок нет
      P.add(cyl ? G.cyl(8) : G.box(), c, M(x1 - 1.28, by + sy + 0.03 + h / 2, z, 0.15, h, 0.15));
    }
    for (const dz of [-0.98, 0.98]) place('prop-shelfgoods', x1 - 1.28, by + sy + 0.025, cz + dz, 0.84, Math.PI / 2, true, { ns: 1 });
  }
  // прилавок с уловом на льду
  B.add(G.box(), '#d9a066', M(x1 + 0.2, by + 1.04, cz, 0.78, 0.09, z1 - z0 - 1.5));
  B.add(G.box(), '#b97c42', M(x1 + 0.5, by + 0.5, cz, 0.08, 1.0, z1 - z0 - 1.7), { grad: [0.8, 1.05] });
  for (const dz of [-0.95, 0.45]) {
    P.add(G.box(), '#a86f3a', M(x1 + 0.22, by + 1.15, cz + dz, 0.55, 0.14, 0.7));
    P.add(G.box(), '#e8f6ff', M(x1 + 0.22, by + 1.21, cz + dz, 0.47, 0.06, 0.62));
    for (let i = 0; i < 4; i++) P.add(G.sph(8, 6), ['#b9c7d1', '#e8643a', '#9fb04a', '#cfd9de'][i], M(x1 + 0.14 + (i % 2) * 0.16, by + 1.27, cz + dz - 0.2 + i * 0.13, 0.13, 0.07, 0.36, 0, 0.3 * (i - 1.5), 0));
    place('prop-fishtray', x1 + 0.22, by + 1.085, cz + dz, 0.74, Math.PI / 2, true, { ns: 1 });
  }
  place('prop-lantern', x1 + 0.26, by + 1.085, cz - 1.82, 0.4, 0.4);
  B.add(G.box(), '#59636e', M(x1 + 0.25, by + 1.14, cz + 1.25, 0.3, 0.1, 0.3));
  B.add(G.cyl(12), '#cbd5e1', M(x1 + 0.25, by + 1.25, cz + 1.25, 0.36, 0.03, 0.36));
  // крыша
  const half = (x1 - x0) / 2 + 0.3;
  const rise = 1.45;
  const ang = Math.atan2(rise, half);
  const slab = Math.hypot(half, rise) + 0.35;
  // солома толще черепицы и свисает ниже; на ней не рёбра, а ряды пучков
  const thick = S.thatch ? 0.34 : 0.12;
  const eave = S.thatch ? 0.25 : 0;
  for (const s of [-1, 1]) {
    const rx = cx + s * (half / 2 + 0.1 + eave * 0.5);
    const ry = by + H + rise / 2 - 0.02 - eave * 0.35;
    // скаты на 4 мм разной длины: у конька они входят друг в друга, и торцы в одной плоскости мерцали бы
    B.add(G.box(), S.roof, M(rx, ry, cz, slab + eave, thick, z1 - z0 + 0.9 + eave - (s > 0 ? 0.008 : 0), 0, 0, -s * ang), { grad: [0.9, 1.05], mat: S.roofMat });
    if (S.thatch) {
      // бахрома соломы по нижнему краю ската: неровные пучки свисают
      const ex = rx + s * Math.cos(ang) * (slab + eave) * 0.5;
      const ey = ry - Math.sin(ang) * (slab + eave) * 0.5;
      const L = z1 - z0 + 0.9 + eave;
      for (let i = 0; i < 14; i++) {
        const zz = cz - L / 2 + (i + 0.5) * (L / 14);
        const h = 0.2 + spot01(i, s, 5) * 0.14;
        B.add(G.box(), shade(S.rib, (spot01(i, s, 6) - 0.5) * 0.2), M(ex, ey - h / 2 + 0.02, zz, 0.1, h, L / 14 + 0.02, 0, 0, -s * 0.15), { mat: 5 });
      }
    }
    for (let i = 1; i < 6; i++) B.add(G.box(), S.rib, M(cx + s * (half * (i / 6) + 0.05), by + H + rise * (1 - i / 6) + 0.05 + (thick - 0.12) / 2, cz, S.thatch ? 0.09 : 0.05, S.thatch ? 0.05 : 0.03, z1 - z0 + 0.92 + eave, 0, 0, -s * ang), S.thatch ? { mat: 5 } : null);
  }
  B.add(G.box(), S.ridge, M(cx, by + H + rise + 0.06 + (thick - 0.12), cz, S.thatch ? 0.42 : 0.22, S.thatch ? 0.22 : 0.14, z1 - z0 + 1 + eave), S.thatch ? { mat: 5 } : null);
  const gable = S.kind === 'logs' ? shade(TEAL, -0.12) : TEAL;
  for (const pz of [z0, z1]) B.add(G.prism(), gable, M(cx, by + H, pz, x1 - x0, rise, 0.12), { grad: [0.9, 1.02], mat: S.kind === 'boards' ? 6 : S.kind === 'logs' ? 1 : S.kind === 'bamboo' ? 5 : 0 });
  // у белёного домика — синие ставни у окна, у сруба — наличник; печная труба на скате
  if (S.kind === 'logs') {
    B.add(G.box(), '#7d7a76', M(x0 + 1.2, by + H + rise * 0.75, z1 - 1.2, 0.5, 1.5, 0.5), { mat: 2 });
    B.add(G.box(), '#5f5c59', M(x0 + 1.2, by + H + rise * 0.75 + 0.78, z1 - 1.2, 0.58, 0.08, 0.58));
  }
  // спасательный круг на северной стене — между дверью и окном
  const LR = (D.x1 + cx + 0.3) / 2;
  for (let i = 0; i < 8; i++) P.add(G.torus(0.3, 5, Math.PI / 4 + 0.02), i % 2 ? '#e2452f' : '#f8fafc', M(LR, by + 1.65, z0 - 0.1, 0.74, 0.74, 0.74, 0, 0, (i * Math.PI) / 4));
  place('prop-lifering', LR, by, z0 - 0.29, 0.8, Math.PI, true); // круг стоит на настиле, прислонённый к стене
  // окно на север с ящиком цветов
  const wz = z0 - (S.kind === 'logs' ? 0.12 : 0.04);
  B.add(G.box(), S.trim, M(cx + 0.9, by + 1.6, wz, 1.2, 0.95, 0.1));
  B.add(G.box(), S.glass, M(cx + 0.9, by + 1.6, wz - 0.04, 1.02, 0.78, 0.06));
  B.add(G.box(), S.trim, M(cx + 0.9, by + 1.6, wz - 0.06, 0.05, 0.78, 0.05));
  if (S.kind === 'plaster') for (const sx of [-1, 1]) B.add(G.box(), S.trim, M(cx + 0.9 + sx * 0.88, by + 1.6, wz - 0.05, 0.5, 0.95, 0.06), { grad: [0.85, 1.05], mat: 6 });
  // ящик цветов — на 3 см короче рамки окна: их торцы не лежат в одной плоскости (мерцали полоской на стыке, этап 52)
  B.add(G.box(), '#a86f3a', M(cx + 0.9, by + 1.05, z0 - 0.18, 1.17, 0.18, 0.24));
  for (let i = 0; i < 7; i++) B.add(G.ico(0), ['#f472b6', '#fde047', '#fb7185', '#ffffff'][i % 4], M(cx + 0.4 + i * 0.17, by + 1.22 + r() * 0.06, z0 - 0.2, 0.14, 0.14, 0.14), { flat: true });
  // навес в красно-белую полоску
  const stripes = canvasTex(256, 64, (g, w, h) => {
    for (let i = 0; i < 8; i++) {
      g.fillStyle = S.awn[i % 2 ? 1 : 0];
      g.fillRect((i * w) / 8, 0, w / 8 + 1, h);
    }
    const sh = g.createLinearGradient(0, 0, 0, h);
    sh.addColorStop(0, 'rgba(0,0,0,0.18)');
    sh.addColorStop(0.5, 'rgba(0,0,0,0)');
    g.fillStyle = sh;
    g.fillRect(0, 0, w, h);
  });
  const awnMat = new THREE.MeshStandardMaterial({ map: stripes, roughness: 0.9, side: THREE.DoubleSide });
  const aw = new THREE.Mesh(new THREE.PlaneGeometry(z1 - z0 - 0.6, 2.05), awnMat);
  aw.position.set(x1 + 0.98, by + 2.22, cz);
  aw.rotation.set(0, Math.PI / 2, 0);
  aw.rotateX(-Math.PI / 2 + 0.22);
  aw.castShadow = aw.receiveShadow = true;
  scene.add(aw);
  const val = new THREE.Mesh(new THREE.PlaneGeometry(z1 - z0 - 0.6, 0.24), awnMat);
  val.position.set(x1 + 1.98, by + 1.89, cz);
  val.rotation.y = Math.PI / 2;
  scene.add(val);
  for (const pz of [z0 + 0.36, z1 - 0.36]) B.add(G.cyl(8), S.kind === 'bamboo' || S.kind === 'logs' ? S.trim : '#f1efe6', M(x1 + 1.94, by + 1.0, pz, S.kind === 'bamboo' ? 0.1 : 0.07, 2.0, S.kind === 'bamboo' ? 0.1 : 0.07), S.kind === 'bamboo' ? { mat: 1 } : null);
  // вывеска
  const sign = canvasTex(512, 128, (g, w, h) => {
    g.fillStyle = '#7a4a26';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 3; i++) {
      g.fillStyle = ['#a86a3a', '#b5763f', '#9c6032'][i];
      g.fillRect(6, 6 + i * 39, w - 12, 36);
    }
    g.fillStyle = '#fff7df';
    g.font = 'italic 900 92px "Sofia Sans Extra Condensed", "Arial Narrow", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('РЫНОК', w / 2, h / 2 + 6);
  });
  const sg = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 0.62), new THREE.MeshStandardMaterial({ map: sign, roughness: 0.85 }));
  sg.position.set(x1 + 0.12, by + H + 0.42, cz);
  sg.rotation.y = Math.PI / 2;
  sg.castShadow = true;
  scene.add(sg);
  B.add(G.box(), '#5b3a1e', M(x1 + 0.07, by + H + 0.42, cz, 0.06, 0.7, 2.6));
  // грифельная доска «сегодня в цене»
  const bc = document.createElement('canvas');
  bc.width = 256;
  bc.height = 352;
  const btex = new THREE.CanvasTexture(bc);
  btex.colorSpace = THREE.SRGBColorSpace;
  const board = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 1.07), new THREE.MeshStandardMaterial({ map: btex, roughness: 0.95 }));
  board.position.set(-5.9, by + 0.62, 15.2);
  board.rotation.set(0, Math.PI / 2 - 0.55, 0);
  board.rotateX(-0.2);
  scene.add(board);
  B.add(G.box(), '#a86f3a', M(-5.93, by + 0.62, 15.22, 0.88, 1.17, 0.04, -0.2, Math.PI / 2 - 0.55, 0));
  B.add(G.box(), '#8a5f3a', M(-6.15, by + 0.55, 15.36, 0.8, 1.1, 0.04, 0.22, Math.PI / 2 - 0.55, 0));
  const setBoard = (lines) => {
    const g = bc.getContext('2d');
    g.fillStyle = '#1d2a26';
    g.fillRect(0, 0, 256, 352);
    g.fillStyle = 'rgba(255,255,255,0.05)';
    for (let i = 0; i < 40; i++) g.fillRect((i * 97) % 256, (i * 53) % 352, 30, 2);
    g.textAlign = 'center';
    g.fillStyle = '#fde68a';
    g.font = 'italic 900 40px "Sofia Sans Extra Condensed", "Arial Narrow", sans-serif';
    g.fillText('СЕГОДНЯ', 128, 50);
    g.fillText('В ЦЕНЕ', 128, 90);
    g.strokeStyle = '#fde68a';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(40, 106);
    g.lineTo(216, 106);
    g.stroke();
    g.fillStyle = '#f8fafc';
    g.font = 'italic 800 34px "Sofia Sans Extra Condensed", "Arial Narrow", sans-serif';
    lines.slice(0, 3).forEach((s, i) => g.fillText(s, 128, 158 + i * 54));
    g.fillStyle = '#7dd3fc';
    g.font = 'italic 900 38px "Sofia Sans Extra Condensed", "Arial Narrow", sans-serif';
    g.fillText('× 1,6', 128, 326);
    btex.needsUpdate = true;
  };
  setBoard(['…', '…', '…']);
  // зал магазина за дверью: обшивка, витрины, товар с ценниками (shop.js)
  shop = new ShopRoom(scene, S);
  shop.build(B, lights, r);
  return { setBoard, glow, shop };
}

function buildProps(B, P, r, X) {
  const y = DECK_Y;
  // ящики, бочки, холодильники, канаты, вёдра: процедурные — в запасной меш, на их места — готовые модели
  const crateAt = (x, yy, z, sz, ry, color, on) => {
    crate(P, x, yy, z, sz, ry, color);
    return place('prop-crate', x, yy, z, sz * 1.12, ry, true, on === undefined ? null : { on });
  };
  const barrelAt = (x, z, sz = 1) => {
    barrel(P, x, y, z, sz);
    place('prop-barrel', x, y, z, sz * 0.98, r() * 6, true);
  };
  const coolerAt = (x, yy, z, ry, color, on) => {
    cooler(P, x, yy, z, ry, color);
    return place('prop-cooler', x, yy, z, 0.84, ry, true, on === undefined ? null : { on });
  };
  const coilAt = (x, z) => {
    ropeCoil(P, x, y, z);
    place('prop-ropecoil', x, y, z, 0.7, r() * 6, true);
  };
  const bucketAt = (x, z, color) => {
    P.add(G.cyl(10, 1, 0.8), color, M(x, y + 0.17, z, 0.34, 0.34, 0.34), { grad: [0.8, 1.05] });
    place('prop-bucket', x, y, z, 0.46, r() * 6, true);
  };
  const c0 = crateAt(-12.6, y, 5.5, 0.82, 0.2);
  crateAt(-12.45, y + 0.82, 5.55, 0.62, 0.6, '#d3a56a', c0);
  crateAt(-11.9, y, 6.2, 0.55, 1.1, '#b9854e');
  barrelAt(-11.15, 5.15);
  const k0 = coolerAt(4.5, y, 14.9, 0.2);
  coolerAt(4.75, y + 0.5, 14.85, -0.15, '#3b82f6', k0);
  coolerAt(4.9, y, 14.1, 1.3, '#1e4fa8');
  // этап 50а: в юго-восточном углу настила теперь кухня (terrain.js, KITCHEN) — бочка и бухта каната стоят у ящиков
  barrelAt(-10.25, 5.05, 0.9);
  coilAt(-9.7, 5.75);
  crateAt(5.25, y, -26.3, 0.5, 0.4);
  bucketAt(4.55, -26.1, '#64748b');
  coilAt(-33.35, 5.65); // этап 50б: прежде лежала у южного края западных мостков — там теперь может стоять домик (house.js)
  crateAt(-34.3, y, 5.7, 0.6, 0.3);
  bucketAt(-2.6, 5.0, '#e2452f');
  // новое: ловушки, сети, якорь на песке, ящик со снастями на скамейке, фонари
  place('prop-trap', -5.0, y, -22.9, 0.95, 0.5);
  place('prop-trap', -29.8, y, 5.8, 0.9, 2.2);
  place('prop-netpile', 4.9, y, 7.5, 1.05, 0.8);
  place('prop-anchor', 7.7, groundH(7.7, 12.6) - 0.06, 12.6, 1.45, -0.7, false, { rz: 0.16 });
  place('prop-tacklebox', 1.95, y + 0.5, 15.33, 0.44, -0.35);
  place('prop-lantern', 5.65, y, -25.4, 0.46, 0.6);
  if (HAS.blue) {
    // Синий простор: мостки Маячной скалы (места — те же, что в CIRCLES локации)
    place('prop-crate', 38.6, y, -82.6, 0.62, 0.4);
    place('prop-netpile', 41.4, y, -89.6, 0.95, 2.1);
  } else if (HAS.lighthouse) {
    // причал у маяка в бухте (в других локациях маяк стоит в другом месте — там эти координаты в море)
    place('prop-crate', -19.2, y, -71.2, 0.62, 0.4);
    place('prop-barrel', -16.2, y, -77.6, 0.95, 1.2);
    place('prop-ropecoil', -15.9, y, -70.9, 0.7, 0.3);
    place('prop-trap', -19.3, y, -77.4, 0.9, 1.4);
  }
  if (HAS.cabin) {
    // мостки у избушки (Сосновое озеро)
    place('prop-crate', -17.9, y, -100.3, 0.62, 0.4);
    place('prop-ropecoil', -26.2, y, -100.2, 0.7, 0.3);
    place('prop-trap', -18.1, y, -97.4, 0.9, 1.4);
  }
  if (HAS.keys) {
    // Коралловые островки: мостки песчаного островка и пляжа под скалой
    place('prop-crate', 19.2, y, -86.3, 0.6, 0.3);
    place('prop-netpile', 15.9, y, -93.4, 0.95, 2.1);
    place('prop-lantern', 19.4, y, -93.9, 0.44, 0.9);
    place('prop-trap', -13.3, y, -86.4, 0.9, 1.4);
    place('prop-ropecoil', -20.7, y, -86.2, 0.7, 0.3);
  }
  if (HAS.palm) {
    // Пальмовый остров: мостки и пляж
    place('prop-crate', 213.2, y, -193.6, 0.6, 0.3);
    place('prop-netpile', 209.9, y, -186.6, 0.95, 2.1);
    place('prop-lantern', 213.5, y, -186.0, 0.44, 0.9);
    place('prop-anchor', 262.5, groundH(262.5, -176.5) - 0.05, -176.5, 1.4, 0.9, false, { rz: 0.2 });
    // у хижины: бочка и ящик со снастями сверху — в стороне от стен и крыльца
    place('prop-barrel', 257.9, groundH(257.9, -181.2), -181.2, 0.95, 0.5);
    const pc = place('prop-crate', 252.9, groundH(252.9, -180.4), -180.4, 0.7, 0.9);
    place('prop-tacklebox', 252.9, groundH(252.9, -180.4) + 0.62, -180.4, 0.44, 0.3, false, { on: pc });
    place('prop-buoy', 249.5, groundH(249.5, -198) - 0.1, -198, 1.5, 0.4, false, { rz: 0.5 });
  }
  // скамейка у берега
  const bx = 1.4;
  const bz = 15.35;
  X.bench.add(G.box(), '#c58a4e', M(bx, y + 0.46, bz, 1.9, 0.07, 0.42));
  X.bench.add(G.box(), '#c58a4e', M(bx, y + 0.86, bz + 0.2, 1.9, 0.4, 0.06, -0.15, 0, 0));
  for (const s of [-0.8, 0.8]) X.bench.add(G.box(), DARK_WOOD, M(bx + s, y + 0.23, bz + 0.02, 0.08, 0.46, 0.4));
  // масштаб такой, чтобы сиденье готовой скамейки было на высоте нарисованной (0,5 м): на нём стоит ящик со снастями
  ENV.singles.push({ id: 'env-bench', key: 'bench', x: bx, y, z: bz + 0.02, s: 1.62, ry: 0 });
  // кнехты
  for (const [cx2, cz2] of [[-1.3, -14], [1.3, -4], [-5.4, -26.6], [-34.6, 8.5], [5.6, 9]]) {
    B.add(G.cyl(8), '#3b424c', M(cx2, y + 0.08, cz2, 0.12, 0.16, 0.12));
    B.add(G.box(), '#3b424c', M(cx2, y + 0.17, cz2, 0.34, 0.06, 0.09, 0, r() * 3, 0));
  }
}

/** Когда модели загрузились: расставляет их, прячет процедурные двойники, меняет лодку и буйки. */
const propsDone = { placed: 0, floaters: 0 };
function upgradeProps(scene, fallback, floaters) {
  loadManifest().then(() => {
    const ids = [...new Set([...PLACES.map((p) => p.id), 'prop-boat', 'prop-buoy'])].filter((id) => modelInfo(id));
    if (!ids.length) return;
    loadModels(ids).then((got) => {
      const all = PLACES.filter((p) => p.rep).every((p) => got.has(p.id));
      if (all) fallback.visible = false;
      for (const p of PLACES) {
        const tpl = got.get(p.id);
        if (!tpl || (p.rep && !all)) continue;
        const o = spawn(tpl);
        o.scale.setScalar(p.s);
        // стоит на другом предмете — высоту берём у настоящей модели, а не у процедурного двойника
        const base = p.on === undefined ? null : PLACES[p.on];
        const bt = base && got.get(base.id);
        o.position.set(p.x, bt && bt.info.size ? base.y + bt.info.size[1] * base.s : p.y, p.z);
        o.rotation.set(p.rx || 0, p.ry, p.rz || 0, 'YXZ');
        if (p.ns) o.traverse((c) => (c.castShadow = false)); // под крышей лавки тень всё равно не видна
        small(o, p.x, p.z, tpl.info.size ? Math.max(...tpl.info.size) * p.s : 1);
        scene.add(o);
        propsDone.placed++;
      }
      for (const f of floaters) {
        const tpl = got.get(f.kind === 'boat' ? 'prop-boat' : 'prop-buoy');
        if (!tpl) continue;
        const o = spawn(tpl);
        if (f.kind === 'boat') {
          o.scale.setScalar(4.1);
          f.y = -0.26;
        } else {
          // веха в открытом море — буй покрупнее: его видно издалека
          o.scale.setScalar(f.big ? 2.7 : 1.85);
          f.y = f.big ? -0.6 : -0.42;
        }
        f.o.clear();
        f.o.add(o);
        propsDone.floaters++;
      }
    });
  });
}

function buildLamps(B, scene, nfx, lights) {
  const lamps = [];
  const glassMat = new THREE.MeshStandardMaterial({ color: '#ffe2a8', emissive: '#ffb347', emissiveIntensity: 0, roughness: 0.4 });
  for (const [x, z, side, dim] of LAMP_POSTS) {
    const y = DECK_Y;
    // wake — где горит фонарь (над водой): от него по воде идёт дорожка света; готовая модель столба его передвинет
    const rec = { x, y, z, side, glass: null, light: null, wake: { x: x + side * 0.6, y: y + 2.32, z } };
    ENV.lamps.push(rec);
    CIRCLES.push({ x, z, r: 0.2 });
    if (LOC_ID === 'keys' || LOC_ID === 'cascade') {
      // факел на бамбуковом шесте: чаша из плетёнки, пламя над ней; свет — там же
      const fy = y + 3.5;
      rec.wake = { x, y: fy, z };
      if (nfx) nfx.wake(rec.wake, '#ff9a48', dim ? 0.8 : 1);
      if (nfx) nfx.pool(rec.wake, y + 0.03, '#ff9a48', 3.6, dim ? 1.7 : 2.4); // круг света от факела на настиле
      B.add(G.cyl(8), '#c9a55a', M(x, y + 1.66, z, 0.11, 3.32, 0.11), { grad: [0.78, 1.08], mat: 1 });
      for (let k = 1; k < 6; k++) B.add(G.cyl(8), '#9c7a3e', M(x, y + k * 0.58, z, 0.125, 0.035, 0.125));
      B.add(G.cyl(9, 1, 0.55), '#6b4a2a', M(x, y + 3.36, z, 0.3, 0.26, 0.3), { mat: 5 });
      B.add(G.cyl(9), '#2b211a', M(x, y + 3.484, z, 0.24, 0.02, 0.24)); // угли — на 4 мм выше края чаши: не в одной плоскости с ним
      addTorch(scene, x, fy - 0.03, z, 1);
      if (dim) continue;
      const light = lights.add(x, fy + 0.15, z, '#ff9d52', 13, 1.5);
      lamps.push(light);
      rec.light = light;
      continue;
    }
    if (nfx) nfx.wake(rec.wake, '#ffb25e', dim ? 0.8 : 1);
    if (nfx) nfx.pool(rec.wake, y + 0.03, '#ffb25e', 3.4, dim ? 1.7 : 2.4); // круг света от фонаря на настиле
    B.add(G.cyl(8, 0.8, 1), '#5b3a1e', M(x, y + 1.55, z, 0.16, 3.3, 0.16), { grad: [0.8, 1.05] }); // высотой с готовый столб (3,3 м)
    B.add(G.box(), '#5b3a1e', M(x + side * 0.32, y + 2.7, z, 0.72, 0.07, 0.07));
    B.add(G.box(), '#5b3a1e', M(x + side * 0.2, y + 2.48, z, 0.5, 0.05, 0.05, 0, 0, side * 0.75));
    const lx = x + side * 0.6;
    B.add(G.cyl(6), '#2b2f36', M(lx, y + 2.6, z, 0.02, 0.18, 0.02));
    B.add(G.cone(6), '#2b2f36', M(lx, y + 2.5, z, 0.3, 0.12, 0.3));
    B.add(G.box(), '#2b2f36', M(lx, y + 2.18, z, 0.2, 0.04, 0.2));
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) B.add(G.box(), '#2b2f36', M(lx + dx * 0.09, y + 2.32, z + dz * 0.09, 0.02, 0.28, 0.02));
    const glass = new THREE.Mesh(G.box(), glassMat);
    glass.position.set(lx, y + 2.32, z);
    glass.scale.set(0.16, 0.24, 0.16);
    scene.add(glass);
    rec.glass = glass;
    if (dim) continue;
    const light = lights.add(lx, y + 2.3, z, '#ffc58a', 14, 1.5);
    lamps.push(light);
    rec.light = light;
  }
  // гирлянда флажков от лавки к фонарю на пирсе. У пирса она привязана к самой макушке столба и провисает
  // несильно: иначе флажки закрывают вывеску будки проката тому, кто идёт по пирсу
  const fb = new Batch();
  const a = new THREE.Vector3(-7.2, DECK_Y + 2.75, 10.4);
  const b = new THREE.Vector3(-6.5, DECK_Y + 2.72, 9.7);
  const c = new THREE.Vector3(LAMP_POSTS[0][0], DECK_Y + 3.2, LAMP_POSTS[0][1]);
  // Гирлянда у каждой базы своя (этап 37): флажки — в бухте, на островках и в марине; в чаше — лиана с листьями
  // и цветами; на озере — тёплые бумажные фонари, в океане — красные; в протоке — полоса сети со стеклянными
  // поплавками и фонарями.
  const STYLE = { cascade: 'vine', lake: 'lantern', blue: 'lantern', mangrove: 'net' }[LOC_ID] || 'flags';
  const flags = STYLE === 'vine' ? ['#3f8f3a', '#5aa845', '#2f7a36', '#6fb04a', '#3a8a40', '#4f9c3f'] : ['#fbbf24', '#22d3ee', '#ef4444', '#f8fafc', '#a3e635', '#f97316'];
  const LANT = LOC_ID === 'blue' ? ['#d8342c', '#e4503a', '#c92c2c'] : ['#f6dfae', '#f2c078', '#f7e9c8', '#eeb26a'];
  const FLOATS = ['#4f9a7a', '#3f7fa8', '#c98a3a', '#5fae8c'];
  const tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0, -1, 0], 3));
  tri.computeVertexNormals();
  // Лампочки: на гирлянде флажков — между флажками, на отдельном проводе — через каждые полметра. Днём это
  // матовые шарики, ночью над каждым горит огонёк (nightfx.js).
  const BULBS = ['#ffd49a', '#ffd49a', '#ffc27a', '#ffe0b0'];
  let bulbN = 0;
  const bulb = (x, y, z) => {
    fb.add(G.sph(6, 4), '#f3e6c8', M(x, y - 0.075, z, 0.085));
    fb.add(G.cyl(5), '#3b2a1a', M(x, y - 0.02, z, 0.03, 0.05, 0.03));
    if (nfx) nfx.bulb(x, y - 0.075, z, BULBS[bulbN++ % BULBS.length]);
  };
  // фонарь на шнурке: бумажный шар с тёмными донцами; ночью светится (nightfx.js)
  const lantern = (x, y, z, i) => {
    const tall = LOC_ID === 'blue' ? 0.36 : 0.3;
    const col = LANT[i % LANT.length];
    fb.add(G.box(), '#3b2a1a', M(x, y - 0.06, z, 0.01, 0.12, 0.01));
    fb.add(G.cyl(6), '#2b2f36', M(x, y - 0.125, z, 0.1, 0.03, 0.1));
    fb.add(G.sph(8, 5), col, M(x, y - 0.14 - tall / 2, z, tall * 0.78, tall, tall * 0.78));
    fb.add(G.cyl(6), '#2b2f36', M(x, y - 0.155 - tall, z, 0.09, 0.03, 0.09));
    if (nfx) nfx.bulb(x, y - 0.14 - tall / 2, z, LOC_ID === 'blue' ? '#ff8a5c' : '#ffcf8a', 0.85);
  };
  const span = (p0, p1, n, sag, flagged = true, lit = 1) => {
    const dir = Math.atan2(-(p1.z - p0.z), p1.x - p0.x);
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const x = p0.x + (p1.x - p0.x) * t;
      const z = p0.z + (p1.z - p0.z) * t;
      const y = p0.y + (p1.y - p0.y) * t - sag * Math.sin(Math.PI * t);
      if (lit && i > 0 && i < n && i % lit === 0) bulb(x, y, z);
      if (i < n) {
        const t2 = (i + 1) / n;
        const x2 = p0.x + (p1.x - p0.x) * t2;
        const z2 = p0.z + (p1.z - p0.z) * t2;
        const y2 = p0.y + (p1.y - p0.y) * t2 - sag * Math.sin(Math.PI * t2);
        const len = Math.hypot(x2 - x, y2 - y, z2 - z);
        fb.add(G.box(), '#3b2a1a', M((x + x2) / 2, (y + y2) / 2, (z + z2) / 2, len, 0.015, 0.015, 0, dir, Math.atan2(y2 - y, Math.hypot(x2 - x, z2 - z))));
        const mx = (x + x2) / 2;
        const my = (y + y2) / 2;
        const mz = (z + z2) / 2;
        if (!flagged) continue;
        if (STYLE === 'vine') {
          // листья лианы: по два на звено, разного размера, чуть развёрнуты; через три звена — цветок
          fb.add(tri, flags[i % flags.length], M(mx - 0.05, my - 0.01, mz, len * 0.5, 0.26 + (i % 3) * 0.07, 1, 0, dir + 0.5, 0));
          fb.add(tri, flags[(i + 3) % flags.length], M(mx + 0.06, my - 0.02, mz, len * 0.42, 0.2 + (i % 2) * 0.1, 1, 0, dir - 0.6, 0));
          if (i % 3 === 1) fb.add(G.sph(6, 4), i % 2 ? '#ff5a24' : '#ff3d6e', M(mx, my - 0.1, mz, 0.11, 0.09, 0.11));
        } else if (STYLE === 'flags') fb.add(tri, flags[i % flags.length], M(mx, my - 0.01, mz, len * 0.8, 0.34, 1, 0, dir, 0));
        else if (STYLE === 'lantern' ? i % 3 === 1 : STYLE === 'net' && i % 6 === 3) lantern(mx, my - (STYLE === 'net' ? 0.34 : 0), mz, i);
        if (STYLE === 'net') {
          // полоса сети: под проводом — второй шнур, между ними жилы крест-накрест; на узлах — стеклянные поплавки
          const drop = 0.34;
          const hl = Math.hypot(x2 - x, z2 - z);
          const cord = '#7a6a48';
          fb.add(G.box(), cord, M(mx, my - drop, mz, len, 0.012, 0.012, 0, dir, Math.atan2(y2 - y, hl)));
          fb.add(G.box(), cord, M(mx, my - drop / 2, mz, Math.hypot(hl, y2 - drop - y), 0.009, 0.009, 0, dir, Math.atan2(y2 - drop - y, hl)));
          fb.add(G.box(), cord, M(mx, my - drop / 2, mz, Math.hypot(hl, y2 + drop - y), 0.009, 0.009, 0, dir, Math.atan2(y2 + drop - y, hl)));
          if (i % 2 === 0 && i % 6 !== 3) fb.add(G.sph(6, 4), FLOATS[(i >> 1) % FLOATS.length], M(x2, y2 - drop - 0.08, z2, 0.15));
        }
      }
    }
  };
  span(a, b, 3, 0.05, true, 0);
  span(b, c, 34, 0.7, true, STYLE === 'lantern' ? 0 : STYLE === 'net' ? 3 : 2);
  // вторая гирлянда — одни лампочки: над площадкой у лавки, от столба к столбу
  const top = (i) => new THREE.Vector3(LAMP_POSTS[i][0], DECK_Y + 3.16, LAMP_POSTS[i][1]);
  span(top(4), top(2), 30, 0.62, false, 1);
  scene.add(fb.build(BATCH_MAT_2S, false));
  // гирлянды тоже отражаются в воде: по одной дорожке на несколько лампочек
  if (nfx) {
    for (const [p0, p1, k] of [[b, c, 0.3], [b, c, 0.62], [top(4), top(2), 0.5]])
      nfx.wake({ x: p0.x + (p1.x - p0.x) * k, y: p0.y + (p1.y - p0.y) * k - 0.5, z: p0.z + (p1.z - p0.z) * k }, '#ffc680', 0.55, 2.2);
  }
  return { lamps, glassMat };
}

function buildVegetation(scene, r) {
  const near = new Batch(); // цветы, забор, камыш — остаются процедурными
  const nearT = new Batch(); // деревья и кусты: запасные, пока не загрузились готовые модели
  const far = new Batch();
  const isl = new Batch();
  const ghost = new Batch(); // сюда уходят деревья, которым не нашлось места: в мир этот набор не попадает
  far.far = isl.far = ghost.far = ghost.ghost = true;
  // площадка домика смотрителя с запасом m метров (и полоса перед дверью — к калитке)
  const yard = (x, z, m) => {
    const [u, v] = cottageUV(x, z);
    return Math.abs(u) < 0.5 * COTTAGE.s + m && v > -(0.37 * COTTAGE.s + m + 2) && v < 0.37 * COTTAGE.s + m;
  };
  // остров
  let placed = 0;
  for (let i = 0; i < 400 && placed < 46; i++) {
    const a = r() * TAU;
    const R = islandR(a);
    const d = Math.sqrt(r()) * (R - 6);
    const x = ISLAND.x + Math.cos(a) * d;
    const z = ISLAND.z + Math.sin(a) * d;
    if (Math.hypot(x - LIGHTHOUSE.x, z - LIGHTHOUSE.z) < 5.5 || Math.hypot(x - LIGHTHOUSE.x + 7.5, z - LIGHTHOUSE.z - 2) < 5) continue;
    const y = groundH(x, z);
    if (y < 8) continue;
    const s = 0.85 + r() * 0.75;
    // на месте домика и на тропе к маяку (этап 57) деревья не растут; случайные числа при этом тратятся как обычно,
    // чтобы остальной лес не сдвинулся
    const B = yard(x, z, 2.4) || (LH && lhClear(x, z, 2.2)) ? ghost : isl;
    if (r() < 0.62) pine(B, x, y - 0.15, z, s, r);
    else roundTree(B, x, y - 0.15, z, s * 0.9, r);
    // по острову теперь ходят: сквозь ствол не пройти
    if (LH && B === isl) CIRCLES.push({ x, z, r: 0.42, tree: true });
    placed++;
  }
  for (let i = 0; i < 26; i++) {
    const a = r() * TAU;
    const d = Math.sqrt(r()) * (islandR(a) - 5);
    const x = ISLAND.x + Math.cos(a) * d;
    const z = ISLAND.z + Math.sin(a) * d;
    const y = groundH(x, z);
    if (y > 8) bush(yard(x, z, 1.2) || (LH && lhClear(x, z, 1.1)) ? ghost : isl, x, y, z, 0.7 + r() * 0.6, r);
  }
  // берег и холмы
  placed = 0;
  for (let i = 0; i < 3000 && placed < 230; i++) {
    const x = -165 + r() * 320;
    const z = -150 + r() * 235;
    const d = z - shoreZ(x);
    if (d < 6.5 || d > 78) continue;
    const walk = x > -56 && x < 49;
    if (walk && d < 15.5) continue;
    const y = groundH(x, z);
    if (y < 1) continue;
    const s = (0.9 + r() * 0.9) * (d > 30 ? 1.25 : 1);
    const B = d < 40 ? nearT : far;
    if (r() < 0.5) pine(B, x, y - 0.2, z, s, r);
    else roundTree(B, x, y - 0.2, z, s, r);
    placed++;
  }
  for (let i = 0; i < 400; i++) {
    const x = -56 + r() * 105;
    const d = 3.6 + r() * 16;
    const z = shoreZ(x) + d;
    if (d < 14 && r() < 0.8) continue;
    if (deckAt(x, z, -1.5)) continue;
    bush(nearT, x, groundH(x, z), z, 0.5 + r() * 0.6, r);
  }
  // цветы и трава у тропинки
  for (let i = 0; i < 260; i++) {
    const x = -52 + r() * 96;
    const d = 3.4 + r() * 10;
    const z = shoreZ(x) + d;
    const y = groundH(x, z);
    if (deckAt(x, z, -0.6) || y < 1) continue;
    if (r() < 0.45) continue;
    {
      near.add(G.cyl(4), '#3f9a3a', M(x, y + 0.12, z, 0.025, 0.26, 0.025));
      near.add(G.ico(0), ['#fde047', '#f8fafc', '#f472b6', '#fb923c'][Math.floor(r() * 4)], M(x, y + 0.27, z, 0.11, 0.08, 0.11), { flat: true });
    }
  }
  // забор вдоль тропы
  let prev = null;
  for (let x = -53.5; x <= 47; x += 2.3) {
    const z = shoreZ(x) + 14.1;
    const y = groundH(x, z);
    near.add(G.box(), '#b98a58', M(x, y + 0.45, z, 0.11, 1.0, 0.11), { grad: [0.8, 1.05] });
    if (prev) {
      const len = Math.hypot(x - prev[0], z - prev[2], y - prev[1]);
      const ry = Math.atan2(-(z - prev[2]), x - prev[0]);
      const rz = Math.atan2(y - prev[1], Math.hypot(x - prev[0], z - prev[2]));
      for (const h of [0.38, 0.75]) near.add(G.box(), '#c79d6c', M((x + prev[0]) / 2, (y + prev[1]) / 2 + h, (z + prev[2]) / 2, len, 0.07, 0.04, 0, ry, rz));
    }
    prev = [x, y, z];
  }
  // камыш и кувшинки в заводи
  let pads = 0; // листья кувшинок — каждый на свои 2 мм выше: где два листа лежат внахлёст, верх одного не мерцает сквозь другой
  for (let i = 0; i < 520; i++) {
    const x = BACKWATER.x - 17 + r() * 34;
    const z = BACKWATER.z - 14 + r() * 28;
    const dep = -groundH(x, z);
    if (deckAt(x, z, -0.8)) continue;
    if (dep > 0.05 && dep < 0.75 && r() < 0.75) {
      const h = 0.9 + r() * 0.9;
      const lean = (r() - 0.5) * 0.25;
      near.add(G.cyl(4, 0.5, 1), shade('#6fae3c', (r() - 0.5) * 0.2), M(x, h / 2 - 0.3, z, 0.035, h + 0.6, 0.035, lean, r() * 3, lean));
      if (r() < 0.55) near.add(G.cyl(6), '#6b4226', M(x + lean * 0.4, h - 0.02, z + lean * 0.4, 0.07, 0.24, 0.07, lean, 0, lean));
    } else if (dep > 0.6 && dep < 2.4 && r() < 0.16) {
      const s = 0.5 + r() * 0.5;
      near.add(G.cyl(9), shade('#3fa34d', (r() - 0.5) * 0.16), M(x, 0.07 + (pads++ % 6) * 0.002, z, s, 0.035, s, 0, r() * 6, 0));
      if (r() < 0.3) {
        near.add(G.cone(6), '#f9a8d4', M(x, 0.15, z, 0.2, 0.14, 0.2, Math.PI, 0, 0));
        near.add(G.ico(0), '#fde047', M(x, 0.16, z, 0.07, 0.07, 0.07));
      }
    }
  }
  // южный и восточный склоны большого острова видны только с лодки — там тоже лес
  const r2 = rng(777);
  let more = 0;
  for (let i = 0; i < 2600 && more < 150; i++) {
    const x = -160 + r2() * 320;
    const z = 20 + r2() * 125;
    const d = z - shoreZ(x);
    if (d <= 78 && x < 120) continue; // северный склон уже засажен
    const y = groundH(x, z);
    if (y < 1.2) continue;
    if (groundH(x + 1.5, z) - y > 1.6 || groundH(x, z + 1.5) - y > 1.6 || y - groundH(x, z + 1.5) > 1.6) continue; // на обрыве деревья не стоят
    const s = (1.0 + r2() * 0.9) * 1.2;
    if (r2() < 0.5) pine(far, x, y - 0.2, z, s, r2);
    else roundTree(far, x, y - 0.2, z, s, r2);
    more++;
  }
  const mNear = near.build();
  const mNearT = nearT.build();
  const mFar = far.build(BATCH_MAT, false);
  const mIsl = isl.build();
  scene.add(mNear, mNearT, mFar, mIsl);
  ENV.fallback.trees.push(mNearT, mFar, mIsl);
}

function buildRocks(scene, r) {
  const B = new Batch();
  B.mat = 2;
  const S = new Batch(); // отдельные камни и скалы, которые заменяются готовыми моделями
  S.mat = 2;
  let as = null; // какой моделью заменить следующие камни (null — остаются процедурными)
  const geos = [rockGeo(11), rockGeo(23), rockGeo(37), rockGeo(51), rockGeo(64, 2, 0.3)];
  const small = [rockGeo(11, 1), rockGeo(23, 1), rockGeo(37, 1)]; // мелким камням хватит и грубой сетки
  const GREYS = ['#8d95a1', '#7f8793', '#9aa2ad', '#868f9c', '#a3a9b3'];
  const GRASS = '#6dbd50';
  // у водопадов в скалах просвет: вода падает по обрыву самого острова
  const fallAngles = FALLS.map((f) => Math.atan2(f.nz, f.nx));
  const arcDist = (a, b) => {
    let d = Math.abs(a - b) % TAU;
    if (d > Math.PI) d = TAU - d;
    return d * islandR(b);
  };
  const nearFall = (a, m) => fallAngles.some((fa) => arcDist(a, fa) < m);
  /**
   * Кольцо утёсов вокруг острова с маяком — записи для готовых моделей: env-cliff1 (стена из пластов) и env-cliff2
   * (уступ из глыб). Утёс стоит в воде у подножия обрыва и поднимается чуть выше плато. У водопадов и там, где
   * к острову подходят мостки причала, — просветы: в них виден обрыв самого острова. Случайные числа свои.
   */
  const islandCliffs = () => {
    const rc = rng(9091);
    const at = (a, rad) => [ISLAND.x + Math.cos(a) * rad, ISLAND.z + Math.sin(a) * rad];
    // просветы: [угол, полуширина в метрах]
    const gaps = fallAngles.map((a) => [a, 3.1]);
    for (const d of DECKS) {
      // настил, дошедший до обрыва: его ближний к острову торец
      const cx = Math.abs(d.x0 - ISLAND.x) < Math.abs(d.x1 - ISLAND.x) ? d.x0 : d.x1;
      const cz = (d.z0 + d.z1) / 2;
      const a = Math.atan2(cz - ISLAND.z, cx - ISLAND.x);
      if (Math.hypot(cx - ISLAND.x, cz - ISLAND.z) < islandR(a) + 4) gaps.push([a, (d.z1 - d.z0) / 2 + 1.7]);
    }
    gaps.sort((p, q) => ((p[0] + TAU) % TAU) - ((q[0] + TAU) % TAU));
    gaps.forEach((gp) => (gp[0] = (gp[0] + TAU) % TAU));
    let n1 = 0;
    for (let i = 0; i < gaps.length; i++) {
      const [ga, gw] = gaps[i];
      const [hb, hw] = gaps[(i + 1) % gaps.length];
      const a0 = ga + gw / islandR(ga);
      const a1 = hb + (i + 1 === gaps.length ? TAU : 0) - hw / islandR(hb);
      if (a1 <= a0) continue;
      // длина дуги по кромке и таблица «длина → угол»
      const N = 96;
      const acc = [0];
      for (let k = 0; k < N; k++) acc.push(acc[k] + (islandR(a0 + ((k + 0.5) / N) * (a1 - a0)) * (a1 - a0)) / N);
      const len = acc[N];
      if (len < 3.5) continue;
      const n = Math.max(1, Math.round(len / 11.5));
      const narrow = len / n < 7.5; // в узкий промежуток встаёт скала-столб, а не широкий утёс
      for (let j = 0; j < n; j++) {
        const want = ((j + 0.5) / n) * len;
        let k = 0;
        while (k < N - 1 && acc[k + 1] < want) k++;
        const a = a0 + ((k + (want - acc[k]) / Math.max(1e-6, acc[k + 1] - acc[k])) / N) * (a1 - a0);
        const R = islandR(a);
        const [ax, az] = at(a - 0.03, islandR(a - 0.03));
        const [bx, bz] = at(a + 0.03, islandR(a + 0.03));
        const tl = Math.hypot(bx - ax, bz - az);
        // стена из пластов шире уступа из глыб; подряд одинаковые не ставим чаще двух раз
        const wall = n1 >= 2 ? false : n1 <= -2 ? true : rc() < 0.5;
        n1 = wall ? Math.max(1, n1 + 1) : Math.min(-1, n1 - 1);
        const depth = 7.2 + rc() * 1.6;
        const [x, z] = at(a, R - 1.7 + rc() * 0.8);
        const top = groundH(...at(a, R - 6.5)) + 0.5 + rc() * 1.1;
        // Чтобы кольцо не читалось как одна и та же пара камней: уступ из глыб через раз ставится боком — наружу смотрит
        // другая его грань (turn; встанет так, только если модель не придётся сильно растягивать — см. envmodels.js).
        // У стены из пластов бока гладкие, её боком не ставим. Каждый утёс ещё и чуть довёрнут.
        ENV.rocks[narrow ? 'env-rock2' : wall ? 'env-cliff1' : 'env-cliff2'].push({
          x, y: -1.3, z, w: (len / n) * (1.2 + rc() * 0.12), h: top + 1.3, d: narrow ? Math.min(depth, 6.4) : depth,
          ry: Math.atan2(-(bz - az) / tl, (bx - ax) / tl) + (rc() < 0.5 ? Math.PI : 0) + (narrow ? 0 : (rc() - 0.5) * 0.22), tilt: false,
          turn: !narrow && !wall && rc() < 0.5
        });
      }
    }
  };
  let own = true; // false — камень только запасной: готовая модель на его место не встаёт (там будет что-то другое)
  const rock = (x, y, z, sx, sy, sz, grass = false, tone = 0) => {
    const c = shade(GREYS[Math.floor(r() * GREYS.length)], tone + (r() - 0.5) * 0.1);
    const set = Math.max(sx, sy, sz) < 2.4 ? small : geos;
    (as ? S : B).add(set[Math.floor(r() * set.length)], c, M(x, y, z, sx, sy, sz, (r() - 0.5) * 0.5, r() * TAU, (r() - 0.5) * 0.5), grass ? { top: [shade(GRASS, (r() - 0.5) * 0.12), 0.72], grad: [0.72, 1.05], soft: true } : { grad: [0.72, 1.05], soft: true });
    // процедурный камень — приплюснутый шар радиуса 1: по его размерам и встанет готовая модель
    if (as && own) ENV.rocks[as].push({ x, y: y - 0.72 * sy, z, w: 2 * sx, h: 1.52 * sy, d: 2 * sz, ry: spot01(x, z, 4) * TAU, tilt: Math.max(sx, sz) < 4 });
  };
  // риф у причала
  as = 'env-rock1';
  for (let i = 0; i < 11; i++) {
    const a = r() * TAU;
    const d = r() * 6.5;
    const s = 0.7 + r() * 1.5;
    rock(REEF.x + Math.cos(a) * d, -0.35 + r() * 0.5 - d * 0.05, REEF.z + Math.sin(a) * d * 0.8, s * 1.2, s * 0.8, s);
  }
  // остров: у кромки воды — валуны
  as = 'env-rock1';
  for (let i = 0; i < 56; i++) {
    const a = r() * TAU;
    const R = islandR(a) + 0.5 + r() * 4.5;
    const s = 1 + r() * 2.4;
    rock(ISLAND.x + Math.cos(a) * R, -0.3 + r() * 0.7, ISLAND.z + Math.sin(a) * R, s * 1.2, s * 0.8, s, false, -0.06);
  }
  // Обрыв острова. Запасной вид — гладкие глыбы по верху обрыва; из готовых моделей вместо них встаёт кольцо
  // утёсов (islandCliffs), а из глыб остаётся каждая третья — валуном поменьше на кромке.
  own = false;
  for (let i = 0; i < 120; i++) {
    const a = r() * TAU;
    const R = islandR(a) - 0.4 - r() * 3.8;
    const x = ISLAND.x + Math.cos(a) * R;
    const z = ISLAND.z + Math.sin(a) * R;
    const h = groundH(x, z);
    const s = 2.3 + r() * 2.9;
    rock(x, h - s * 0.3, z, s, s * (0.8 + r() * 0.5), s, h > 7);
    if (i % 3 === 0 && !nearFall(a, 5)) ENV.rocks['env-rock1'].push({ x, y: h - 0.45 * s, z, w: s * 1.25, h: s * 1.05, d: s * 1.25, ry: spot01(x, z, 4) * TAU, tilt: true });
  }
  own = true;
  islandCliffs();
  // лестница маяка по скале (этап 57): утёсы и валуны, в которые она упёрлась бы, не ставим — там виден сам обрыв
  if (LH) {
    for (const k of ['env-cliff1', 'env-cliff2', 'env-rock1', 'env-rock2']) ENV.rocks[k] = ENV.rocks[k].filter((e) => !lhClear(e.x, e.z, Math.max(e.w, e.d) * 0.42));
    // а за лестницей — своя стена из пластов: лицом — в 35 см за перилами второго марша, ниже верхней площадки
    const S = LH.stairs;
    const z0 = S.mid - 0.2;
    const z1 = S.top - 0.6;
    ENV.rocks['env-cliff1'].push({ x: S.x2[1] + 0.35 + 3.8, y: -1.4, z: (z0 + z1) / 2, w: z1 - z0, h: 13.6, d: 7.6, ry: Math.PI / 2, tilt: false });
  }
  // мыс
  as = 'env-rock1';
  for (let i = 0; i < 34; i++) {
    const t = r();
    const x = CAPE.ax + (CAPE.bx - CAPE.ax) * t + (r() - 0.5) * 9.5;
    const z = CAPE.az + (CAPE.bz - CAPE.az) * t + (r() - 0.5) * 6;
    const dc = capeDist(x, z);
    if (dc < CAPE.r - 0.2 || dc > CAPE.r + 2.6) continue;
    const s = 0.9 + r() * 1.6;
    rock(x, groundH(x, z) - 0.1, z, s * 1.2, s * 0.8, s);
  }
  for (let i = 0; i < 5; i++) rock(CAPE.bx + (r() - 0.5) * 6, -0.2, CAPE.bz - 3 - r() * 4, 1.4 + r(), 1 + r(), 1.4 + r());
  // берег
  as = 'env-rock1';
  for (let i = 0; i < 70; i++) {
    const x = -60 + r() * 115;
    const z = shoreZ(x) - 1.5 + r() * 3.4;
    if (deckAt(x, z, -1.2)) continue;
    const s = 0.3 + r() * 0.75;
    rock(x, groundH(x, z) + s * 0.12, z, s * 1.3, s * 0.75, s, false, 0.05);
  }
  // западный мыс и скалы в море: большие глыбы — скальные уступы, поменьше — валуны
  for (let i = 0; i < 46; i++) {
    const x = -62 - r() * 80;
    const z = shoreZ(x) - 2 + r() * 5;
    const s = 2 + r() * 3.4;
    as = s > 3.7 ? 'env-cliff2' : 'env-rock1';
    rock(x, groundH(x, z) + r() * 2, z, s * 1.2, s, s, r() < 0.5);
  }
  let stack = 0;
  for (const [x, z, s, tall] of [[98, -72, 7, 2.6], [112, -40, 5, 2.2], [90, -104, 6, 3], [126, -98, 9, 2], [-58, -96, 5, 2.4], [-76, -122, 7, 2.2], [140, -20, 5, 2.4]]) {
    // высокие — островерхие скалы, приземистые — столбы с травой наверху
    as = tall > 2.3 && stack++ % 2 === 0 ? 'env-rock3' : 'env-rock2';
    rock(x, s * tall * 0.3, z, s, s * tall, s, true);
    as = 'env-rock1';
    for (let k = 0; k < 4; k++) rock(x + (r() - 0.5) * s * 2.2, -0.2, z + (r() - 0.5) * s * 2.2, 1.5 + r() * 2, 1 + r(), 1.5 + r() * 2);
  }
  // Скалы в открытом море (SKERRIES) — тем же способом: высокие — шпили, пониже — столбы и глыбы, вокруг валуны.
  // Случайные числа у них свои: общий счётчик r на время подменяется, и остальной мир не сдвигается.
  {
    const main = r;
    r = rng(8181);
    let n = 0;
    for (const sk of SKERRIES)
      for (const [ox, oz, w, tall] of sk.rocks) {
        const x = sk.x + ox;
        const z = sk.z + oz;
        as = tall > 2.3 ? 'env-rock3' : n++ % 2 ? 'env-cliff2' : 'env-rock2';
        rock(x, w * tall * 0.3, z, w, w * tall, w, true);
        as = 'env-rock1';
        for (let k = 0; k < 3; k++) rock(x + (r() - 0.5) * w * 2.4, -0.3, z + (r() - 0.5) * w * 2.4, 1.3 + r() * 1.7, 0.9 + r() * 0.9, 1.3 + r() * 1.7);
      }
    r = main;
  }
  as = null;
  // Арка. Запасной вид — половина тора, помятая шумом, тех же габаритов, что и готовая модель (envmodels.js).
  const AB = new Batch();
  AB.mat = 2;
  const tube = 2.5;
  const ag = new THREE.TorusGeometry(ARCH.leg, tube, 7, 13, Math.PI).toNonIndexed();
  const p = ag.attributes.position;
  const v = new THREE.Vector3();
  const ky = (ARCH.h + 0.2) / (ARCH.leg + tube);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = fbm2(v.x * 0.35 + 5 + v.z * 0.3, v.y * 0.35 + 9 - v.z * 0.2, 3);
    const k = 1 + (n - 0.5) * 0.45;
    const foot = 1 + 0.45 * sstep(4, 0, v.y);
    p.setXYZ(i, v.x * k * (0.94 + 0.06 * foot), v.y * ky * k, v.z * k * foot * 1.25);
  }
  ag.computeVertexNormals();
  AB.add(ag, '#8d95a1', M(ARCH.x, -1.4, ARCH.z, 1, 1, 1, 0, ARCH.ry, 0), { top: [GRASS, 0.8], grad: [0.72, 1.05] });
  const mA = AB.build();
  scene.add(mA);
  ENV.fallback.arch.push(mA);
  ENV.singles.push({ id: 'env-arch', key: 'arch', x: ARCH.x, y: -0.5, z: ARCH.z, s: 1, fit: [ARCH.w, ARCH.h, ARCH.d], ry: ARCH.ry, rock: true, gain: 1.15 });
  // под водой опоры арки стоят на каменных подошвах до самого дна (арка стоит на глубине)
  const ra = rng(5151);
  for (const [lx, lz] of ARCH_LEGS) {
    const bot = groundH(lx, lz);
    for (let k = 0; k < 2; k++) {
      const hh = (-1.2 - bot) / 1.46;
      B.add(geos[Math.floor(ra() * 4)], shade('#7f8793', -0.12 + (ra() - 0.5) * 0.08), M(lx + (ra() - 0.5) * 2.4, bot + hh * 0.72 - 0.4, lz + (ra() - 0.5) * 2.4, 4.6 + ra() * 1.4, hh, 4.2 + ra() * 1.2, 0, ra() * TAU, 0), { grad: [0.6, 1.0], soft: true });
    }
  }
  as = 'env-rock1';
  for (let i = 0; i < 9; i++) {
    const s = i < 5 ? -1 : 1;
    rock(ARCH.x + Math.cos(ARCH.ry) * s * (ARCH.leg + 0.8 + (r() - 0.5) * 4) + (r() - 0.5) * 3, -0.2, ARCH.z - Math.sin(ARCH.ry) * s * (ARCH.leg + 0.8 + (r() - 0.5) * 4) + (r() - 0.5) * 3, 1.6 + r() * 2.2, 1.2 + r() * 1.6, 1.6 + r() * 2.2, r() < 0.3);
  }
  as = null;
  // деревья на макушке арки
  const tb = new Batch();
  const ay = ARCH.h * 0.93 - 0.75;
  roundTree(tb, ARCH.x + 0.4, ay + 0.1, ARCH.z - 0.2, 0.8, r);
  pine(tb, ARCH.x - 1.6, ay - 0.1, ARCH.z + 0.9, 0.7, r);
  bush(tb, ARCH.x + 1.8, ay, ARCH.z + 0.4, 0.8, r);
  const mS = S.build();
  const mT = tb.build();
  scene.add(B.build(), mS, mT);
  ENV.fallback.rocks.push(mS);
  ENV.fallback.trees.push(mT);
  // Дальние острова за краем моря. Их рельеф кладёт world.js (farisles.js); здесь — лес и утёсы у воды.
  // Раньше на каждый из пяти островов-холмов тратилось по одному числу общего счётчика r — тратим так же,
  // чтобы остальной мир не сдвинулся.
  for (let i = 0; i < 5; i++) r();
  for (const I of FAR_ISLES) {
    const forest = new Batch();
    const fr = rng(I.seed * 31 + 3);
    for (const t of farTrees(I)) (t.pine ? farPine : farCrown)(forest, t, fr);
    if (!forest.empty) {
      const m = forest.build(BATCH_MAT, false);
      m.name = 'far-forest-' + I.id;
      scene.add(m);
    }
    // утёсы — места для готовых моделей; без моделей берег остаётся каменным склоном
    for (const c of farCliffs(I)) ENV.rocks[c.wall ? 'env-cliff1' : 'env-cliff2'].push({ x: c.x, y: -2.5, z: c.z, w: c.w, h: c.h + 2.5, d: c.d, ry: c.ry, tilt: false });
  }
}

function buildLighthouse(scene, r) {
  const H = new Batch(); // домик смотрителя и заборчик — остаются
  const B = new Batch(); // башня: запасная, пока не загрузилась готовая модель
  const { x, z } = LIGHTHOUSE;
  const y = groundH(x, z) - 0.3;
  B.add(G.cyl(16), '#a3a9b3', M(x, y + 0.5, z, 5.6, 1.2, 5.6), { grad: [0.8, 1.05] });
  // в бухте на галерею поднимаются (этап 57): у запасной башни она на той же высоте, что у готовой модели
  const hs = LH ? (LH.gal.y - 0.21 - y - 1.1) / 4 : 3.25;
  const rad = [2.35, 2.12, 1.9, 1.7, 1.52];
  for (let i = 0; i < 4; i++) {
    B.add(G.cyl(18, rad[i + 1] / rad[i], 1), i % 2 ? '#d8402f' : '#f6f2ea', M(x, y + 1.1 + hs * (i + 0.5), z, rad[i] * 2, hs, rad[i] * 2), { grad: [0.9, 1.04] });
  }
  const gy = y + 1.1 + hs * 4;
  B.add(G.cyl(18), '#4b5563', M(x, gy + 0.1, z, 4.5, 0.22, 4.5));
  B.add(G.torus(0.035, 22), '#f6f2ea', M(x, gy + 1.0, z, 4.3, 4.3, 4.3, Math.PI / 2, 0, 0));
  for (let i = 0; i < 12; i++) B.add(G.cyl(5), '#f6f2ea', M(x + Math.cos((i / 12) * TAU) * 2.15, gy + 0.6, z + Math.sin((i / 12) * TAU) * 2.15, 0.07, 0.85, 0.07));
  for (let i = 0; i < 8; i++) B.add(G.box(), '#374151', M(x + Math.cos((i / 8) * TAU) * 1.2, gy + 1.05, z + Math.sin((i / 8) * TAU) * 1.2, 0.09, 1.7, 0.09));
  B.add(G.cyl(16), '#374151', M(x, gy + 1.95, z, 2.7, 0.16, 2.7));
  B.add(G.cone(16), '#d8402f', M(x, gy + 2.7, z, 3.0, 1.4, 3.0), { grad: [0.85, 1.05] });
  B.add(G.sph(10, 8), '#fbbf24', M(x, gy + 3.5, z, 0.4, 0.4, 0.4));
  // дверь и окна — смотрят на причал
  const face = Math.atan2(-22 - x, 0 - z);
  const fx = Math.sin(face);
  const fz = Math.cos(face);
  B.add(G.box(), '#3b2a1a', M(x + fx * 2.28, y + 2.1, z + fz * 2.28, 1.0, 2.0, 0.2, 0, face, 0));
  for (const [h, rr] of [[6, 2.02], [9.6, 1.8]]) B.add(G.box(), '#1f3350', M(x + fx * rr, y + h, z + fz * rr, 0.55, 0.9, 0.2, 0, face, 0));
  // ── домик смотрителя: на площадке, срезанной в склоне под маяком (terrain.js) ──
  // Запасной вид, пока не загрузилась готовая модель (и в пробной версии одним файлом): те же размеры и поворот.
  const C = new Batch();
  const { x: hx, z: hz, y: hy, s: cs, ry: cr } = COTTAGE;
  const cc = Math.cos(cr);
  const sn = Math.sin(cr);
  // u — вдоль дома, v — поперёк (дверь на стороне −v), h — над полом
  const at = (u, v) => [hx + u * cc + v * sn, hz - u * sn + v * cc];
  const part = (Bt, geo, color, u, h, v, sx, sy, sz, opts, turn = 0) => {
    const [px, pz] = at(u, v);
    Bt.add(geo, color, M(px, hy + h, pz, sx, sy, sz, 0, cr + turn, 0), opts);
  };
  const wallH = 0.33 * cs;
  part(C, G.box(), '#f6f2ea', 0, wallH / 2, 0.02 * cs, 0.92 * cs, wallH, 0.6 * cs, { grad: [0.86, 1.04] });
  part(C, G.prism(), '#d8402f', 0, wallH, 0.02 * cs, 0.73 * cs, 0.27 * cs, cs, { grad: [0.9, 1.06] }, Math.PI / 2);
  part(C, G.box(), '#a3a9b3', 0.33 * cs, 0.61 * cs, -0.013 * cs, 0.12 * cs, 0.25 * cs, 0.13 * cs);
  part(C, G.box(), '#7a4a26', 0, 0.125 * cs, -0.285 * cs, 0.1 * cs, 0.2 * cs, 0.1);
  const winMat = new THREE.MeshStandardMaterial({ color: '#25405f', emissive: '#ffc56b', emissiveIntensity: 0, roughness: 0.4 });
  for (const [u, v, turn] of [[-0.245, -0.285, 0], [0.187, -0.285, 0], [-0.462, 0.02, Math.PI / 2]]) {
    const w = new THREE.Mesh(G.box(), winMat);
    const [px, pz] = at(u * cs, v * cs);
    w.position.set(px, hy + 0.19 * cs, pz);
    w.rotation.y = cr + turn;
    w.scale.set(0.09 * cs, 0.1 * cs, 0.08);
    scene.add(w);
    ENV.fallback.cottage.push(w);
  }
  const cottage = C.build();
  scene.add(cottage);
  ENV.fallback.cottage.push(cottage);
  // окна светятся ночью (lit), у фасада — тёплый ореол (glows: точка в долях размера модели и поперечник в метрах)
  ENV.singles.push({ id: 'env-cottage', key: 'cottage', x: hx, y: hy, z: hz, s: cs, ry: cr, lit: { color: '#ffc56b', k: 1.7 }, glows: [[-0.245, 0.19, -0.3, 2.6], [0.187, 0.19, -0.3, 2.6], [-0.49, 0.19, 0.02, 2.2]] });
  // каменный цоколь: на подсыпанной стороне площадки дом стоит на кладке, а не висит над откосом
  part(H, G.box(), '#8d95a1', 0, -1.72, 0.02 * cs, 0.93 * cs + 0.7, 3.5, 0.61 * cs + 0.7, { mat: 2, grad: [0.78, 1.0] });
  // ── белый штакетник вокруг двора: столбики и две жерди; напротив двери — калитка ──
  const FENCE = LH ? LH.fence : { x: x - 5.2, z: z + 2.4, rx: 14, rz: 10.8, a0: 0.3, a1: 4.15, n: 34 }; // в бухте — общий с правилами ходьбы (loc/bay.js)
  const step = (FENCE.a1 - FENCE.a0) / FENCE.n;
  // калитка — в том пролёте, куда смотрит дверь (дверь на стороне −v)
  const gi = Math.floor((Math.atan2((hz - cc * 9 - FENCE.z) / FENCE.rz, (hx - sn * 9 - FENCE.x) / FENCE.rx) - FENCE.a0) / step);
  const WHITE = '#f6f2ea';
  let prev = null;
  for (let i = 0; i <= FENCE.n; i++) {
    const a = FENCE.a0 + i * step;
    const px = FENCE.x + Math.cos(a) * FENCE.rx;
    const pz = FENCE.z + Math.sin(a) * FENCE.rz;
    const py = groundH(px, pz);
    if (py < 9) {
      prev = null;
      continue;
    }
    // столбики калитки выше и толще остальных
    const tall = i === gi || i === gi + 1;
    H.add(G.box(), WHITE, M(px, py + (tall ? 0.55 : 0.4), pz, tall ? 0.17 : 0.12, tall ? 1.2 : 0.9, tall ? 0.17 : 0.12, 0, -a, 0), { grad: [0.86, 1.03] });
    if (prev && i !== gi + 1) {
      const len = Math.hypot(px - prev.x, py - prev.y, pz - prev.z);
      const dir = Math.atan2(-(pz - prev.z), px - prev.x);
      const pitch = Math.atan2(py - prev.y, Math.hypot(px - prev.x, pz - prev.z));
      for (const h of [0.3, 0.64]) H.add(G.box(), WHITE, M((px + prev.x) / 2, (py + prev.y) / 2 + h, (pz + prev.z) / 2, len, 0.075, 0.045, 0, dir, pitch), { grad: [0.9, 1.02] });
    }
    prev = { x: px, y: py, z: pz };
  }
  const tower = B.build();
  scene.add(H.build(), tower);
  ENV.fallback.lighthouse.push(tower);
  // фонарь маяка и луч
  const lampMat = new THREE.MeshStandardMaterial({ color: '#fff3c4', emissive: '#ffd36b', emissiveIntensity: 0.25, roughness: 0.3, transparent: true, opacity: 0.92 });
  const lamp = new THREE.Mesh(G.cyl(14), lampMat);
  lamp.position.set(x, gy + 1.05, z);
  lamp.scale.set(2.2, 1.6, 2.2);
  scene.add(lamp);
  // луч: мягкий по краям и гаснет с расстоянием
  const beamMat = new THREE.ShaderMaterial({
    uniforms: { opacity: { value: 0 } },
    vertexShader: 'varying vec3 vN; varying vec3 vV; varying float vT; void main(){ vT = uv.y; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform float opacity; varying vec3 vN; varying vec3 vV; varying float vT; void main(){ float e = pow(abs(dot(normalize(vN), normalize(vV))), 2.2); gl_FragColor = vec4(vec3(1.0, 0.93, 0.7) * e * vT * vT * opacity, 1.0); }',
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false,
    userData: { gpu: 'beam' } // этап 65: перевод для WebGPU — client/gpu/mats.js
  });
  const beam = new THREE.Group();
  beam.position.set(x, gy + 1.05, z);
  for (const s of [-1, 1]) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(3.4, 90, 14, 1, true), beamMat);
    cone.rotation.z = (-s * Math.PI) / 2;
    cone.position.x = -s * 45;
    beam.add(cone);
  }
  scene.add(beam);
  ENV.fallback.lighthouse.push(lamp);
  ENV.lighthouse = { x, y, z, beam, face };
  return { lampMat, beamMat, beam, winMat };
}

const _v3 = new THREE.Vector3();
// ── Водопады ──
// Струя — две ленты: плотная (на ней пряди и сгустки, у кромки — белый перегиб) и лёгкая пелена поверх, чуть впереди.
// Профиль: по руслу над обрывом вода стелется по земле, с кромки летит дугой (свободное падение) и не уходит в скалу.
// Внизу — кипень с расходящимися кругами, клубы водяной пыли, брызги-капли и радуга в пыли, когда солнце за спиной.
const FALL_VERT = /* glsl */ `varying vec2 vUv; varying float vCyc; void main(){ vUv = uv; vCyc = 0.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
// клуб пыли: прямоугольник повёрнут к смотрящему; поднимается и тает, потом всё сначала (uPhase — свой у каждого).
// Середина клуба сбоку от камеры или за ней (этап 57: пещера за водопадом) — прямоугольник сжимается: иначе он
// ложился плоской пеленой во весь кадр прямо перед глазами, поверх стен.
const PUFF_VERT = /* glsl */ `uniform vec3 uAt; uniform vec2 uSize; uniform float uTime, uPhase, uRise; varying vec2 vUv; varying float vCyc;
void main(){ vUv = uv; vCyc = fract(uTime * 0.11 + uPhase);
  vec3 at = uAt + vec3(sin(uTime * 0.3 + uPhase * 9.0) * 0.6, vCyc * uRise, cos(uTime * 0.23 + uPhase * 7.0) * 0.6);
  vec4 mv = viewMatrix * vec4(at, 1.0); mv.xy += (uv - 0.5) * uSize * (0.75 + vCyc * 0.55) * smoothstep(1.0, 6.0, -mv.z); gl_Position = projectionMatrix * mv; }`;
const FALL_FRAG = /* glsl */ `
uniform float uTime, uLight, uMode, uStrand, uLip, uRain; uniform vec3 uDeep; varying vec2 vUv; varying float vCyc;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
vec3 hue(float x){ return clamp(abs(mod(x * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0); }
void main(){
  vec3 c = vec3(1.0); float a;
  if (uMode > 3.5) {
    // радуга: дуга в облаке пыли
    vec2 q = vUv * 2.0 - 1.0; float r = length(q - vec2(0.0, -0.75));
    float band = (r - 0.95) / 0.2;
    a = smoothstep(0.0, 0.2, band) * smoothstep(1.0, 0.8, band) * smoothstep(-0.55, 0.1, q.y) * uRain * 0.2;
    c = hue(1.0 - clamp(band, 0.0, 1.0)) * 0.85 + 0.15;
    gl_FragColor = vec4(c * uLight, a);
    return;
  } else if (uMode > 2.5) {
    // клуб водяной пыли
    vec2 q = vUv * 2.0 - 1.0; float r = length(q * vec2(1.0, 1.2));
    float s = n(q * 2.4 + vec2(vCyc * 3.0, -uTime * 0.4)) * 0.6 + n(q * 5.5 + vec2(uTime * 0.2, -uTime * 0.7)) * 0.4;
    a = (1.0 - smoothstep(0.1, 1.0, r)) * smoothstep(0.2, 0.75, s) * 0.5 * smoothstep(0.0, 0.2, vCyc) * smoothstep(1.0, 0.55, vCyc);
    c = vec3(0.94, 0.97, 1.0);
  } else if (uMode > 1.5) {
    // кипень под струёй и круги от неё по воде
    vec2 q = vUv * 2.0 - 1.0; float r = length(q); float an = atan(q.y, q.x);
    float s = n(vec2(an * 3.0, r * 5.0 - uTime * 1.7)) * 0.55 + n(q * 8.0 + uTime * 0.8) * 0.45;
    float core = (1.0 - smoothstep(0.18, 0.62, r)) * smoothstep(0.32, 0.7, s + (1.0 - r) * 0.45);
    float ring = 1.0 - smoothstep(0.0, 0.06, abs(fract(r * 2.4 - uTime * 0.32) - 0.5));
    float rings = ring * smoothstep(1.0, 0.45, r) * smoothstep(0.25, 0.4, r) * (0.35 + 0.65 * n(q * 6.0 - uTime * 0.4)) * 0.55;
    float lace = smoothstep(0.55, 0.8, n(q * 14.0 + vec2(uTime * 0.5, -uTime * 0.3))) * smoothstep(0.95, 0.4, r) * 0.6;
    a = max(max(core, rings), lace);
  } else {
    float fall = smoothstep(uLip - 0.02, 1.0, vUv.y); // 0 — по руслу над кромкой, 1 — у воды
    float sp = mix(0.8, 3.4, smoothstep(uLip - 0.04, uLip + 0.12, vUv.y));
    float yy = vUv.y * 5.0 - uTime * sp;
    float st = n(vec2(vUv.x * 24.0, yy * 0.55)) * 0.55 + n(vec2(vUv.x * 57.0, yy * 1.25)) * 0.45; // пряди
    float cl = n(vec2(vUv.x * 6.0, vUv.y * 8.0 - uTime * 4.4)); // сгустки
    float wob = n(vec2(vUv.y * 9.0 - uTime * 2.2, uMode * 3.0)) * 0.14;
    float edge = smoothstep(0.0, 0.14 + wob, vUv.x) * smoothstep(1.0, 0.86 - wob, vUv.x);
    if (uMode > 0.5) {
      // пелена: только белые прожилки и брызги, быстрее и реже
      float w = smoothstep(0.52, 0.85, n(vec2(vUv.x * 18.0, vUv.y * 4.0 - uTime * 4.8)) * 0.7 + cl * 0.4);
      a = edge * w * fall * 0.55 * smoothstep(1.0, 0.9, vUv.y);
    } else {
      float white = clamp(0.18 + fall * 0.5 + (st - 0.5) * 1.1 + smoothstep(0.55, 0.85, cl) * 0.35 * fall, 0.0, 1.0);
      white = max(white, (1.0 - smoothstep(0.0, 0.05, abs(vUv.y - uLip))) * 0.92); // белый перегиб на кромке
      c = mix(uDeep, vec3(1.0), white);
      a = edge * mix(0.55, 0.96, white) * smoothstep(1.0, 0.95, vUv.y) * smoothstep(0.0, 0.1, vUv.y);
      // широкая горная струя — не сплошная: между прядями просвечивает скала
      a *= mix(1.0, 0.42 + 0.58 * smoothstep(0.22, 0.6, n(vec2(vUv.x * 7.0, vUv.y * 2.2 - uTime * 1.5))), uStrand * fall);
    }
  }
  gl_FragColor = vec4(c * uLight, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
// брызги: капли летят из-под струи и падают обратно; каждая — своя точка со своим семенем, всё считает видеокарта
const DROP_VERT = /* glsl */ `uniform float uTime, uSize; uniform vec3 uAt, uOut; attribute vec3 aSeed; varying float vA;
void main(){
  float life = 0.9 + aSeed.z * 0.8;
  float tt = fract(uTime / life + aSeed.x) * life;
  float an = aSeed.y * 6.2832;
  vec3 dir = normalize(vec3(cos(an), 0.0, sin(an)) + uOut * 0.9);
  float sp = 1.6 + aSeed.z * 2.6;
  vec3 p = uAt + vec3(cos(an) * aSeed.x, 0.0, sin(an) * aSeed.x) * uSize * 0.5 + dir * sp * tt * 0.55;
  p.y += (2.4 + aSeed.x * 3.2) * tt - 4.9 * tt * tt;
  vA = smoothstep(0.0, 0.08, tt) * (1.0 - smoothstep(life * 0.6, life, tt)) * step(0.0, p.y);
  vec4 mv = viewMatrix * vec4(p, 1.0);
  gl_PointSize = (2.0 + aSeed.y * 3.0) * 180.0 / max(1.0, -mv.z);
  gl_Position = projectionMatrix * mv; }`;
const DROP_FRAG = /* glsl */ `uniform float uLight; varying float vA;
void main(){ vec2 q = gl_PointCoord * 2.0 - 1.0; float a = (1.0 - smoothstep(0.4, 1.0, dot(q, q))) * vA * 0.85; gl_FragColor = vec4(vec3(0.96, 0.99, 1.0) * uLight, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** Профиль струи: точки [r, y] — r вдоль n от кромки (к воде +), y — высота; сверху по руслу и до воды. */
function fallProfile(f) {
  const at = (r) => groundH(f.x + f.nx * r, f.z + f.nz * r);
  // кромка — там, где русло на уступе кончается и земля уходит вниз
  const top = at(-5.3);
  let r0 = -5.3;
  while (r0 < 0 && at(r0 + 0.1) > top - 0.5) r0 += 0.1;
  const H = Math.max(at(r0), 1);
  const pts = [];
  for (let r = -5.3; r < r0; r += 0.3) pts.push([r, at(r) + 0.22]);
  const v = 1.8; // с какой скоростью вода сходит с кромки, м/с
  for (let r = r0; r < 9; r += 0.03) {
    const tt = (r - r0) / v;
    const y = Math.max(H + 0.22 - 4.9 * tt * tt, at(r) + 0.34);
    pts.push([r, Math.max(0, y)]);
    if (y <= 0.04) break;
  }
  // равные шаги по длине: в отвесной части точек столько же, сколько на пологом русле
  const len = [0];
  for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const L = len[len.length - 1];
  const N = 30;
  const out = [];
  let j = 0;
  for (let k = 0; k <= N; k++) {
    const want = (L * k) / N;
    while (j < len.length - 2 && len[j + 1] < want) j++;
    const u = (want - len[j]) / Math.max(1e-6, len[j + 1] - len[j]);
    out.push([pts[j][0] + (pts[j + 1][0] - pts[j][0]) * u, pts[j][1] + (pts[j + 1][1] - pts[j][1]) * u, want / L]);
  }
  let lip = 0;
  for (let k = 0; k < out.length; k++) if (out[k][0] <= r0) lip = out[k][2];
  return { pts: out, lip, H, r0, end: out[out.length - 1][0] };
}

function buildFalls(scene) {
  const uTime = { value: 0 };
  const uLight = { value: 1 };
  const uRain = { value: 0 };
  const deep = new THREE.Color(HAS.blue ? '#3f8fbf' : HAS.keys ? '#3fb3c2' : FALLS.length && FALLS[0].w > 1.6 ? '#4f9e94' : '#4c9cc8');
  const list = [];
  const mat = (mode, extra = {}, vert = FALL_VERT, opts = {}) =>
    new THREE.ShaderMaterial({ uniforms: { uTime, uLight, uRain, uMode: { value: mode }, uStrand: { value: 0 }, uLip: { value: 0 }, uDeep: { value: deep }, ...extra }, vertexShader: vert, fragmentShader: FALL_FRAG, transparent: true, depthWrite: false, userData: { gpu: 'fall' }, ...opts }); // этап 65: перевод для WebGPU — client/gpu/mats.js
  for (const f of FALLS) {
    const tx = -f.nz;
    const tz = f.nx;
    const P = fallProfile(f);
    const W0 = f.w || 1.25;
    const wide = W0 > 1.6 ? 1 : 0;
    // две ленты: плотная и пелена (впереди по нормали профиля, шире)
    for (const layer of [0, 1]) {
      const pos = [];
      const uv = [];
      const idx = [];
      P.pts.forEach(([r, y, v], k) => {
        const a = P.pts[Math.max(0, k - 1)];
        const b = P.pts[Math.min(P.pts.length - 1, k + 1)];
        let dr = b[0] - a[0];
        let dy = b[1] - a[1];
        const dl = Math.hypot(dr, dy) || 1;
        dr /= dl;
        dy /= dl;
        const fall = Math.max(0, (v - P.lip) / (1 - P.lip));
        const off = layer ? 0.16 + 0.55 * fall : 0;
        const rr = r - dy * off; // нормаль к профилю — от скалы
        const yy = y + dr * off;
        const w = W0 * (1 + 0.42 * Math.pow(fall, 1.2)) * (layer ? 1.16 : 1);
        const px = f.x + f.nx * rr;
        const pz = f.z + f.nz * rr;
        pos.push(px - tx * w, yy, pz - tz * w, px + tx * w, yy, pz + tz * w);
        uv.push(0, v, 1, v);
        if (k < P.pts.length - 1) idx.push(k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 1, k * 2 + 3, k * 2 + 2);
      });
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      const m = new THREE.Mesh(g, mat(layer, { uStrand: { value: wide }, uLip: { value: P.lip } }, FALL_VERT, { side: THREE.DoubleSide }));
      m.renderOrder = 3 + layer;
      scene.add(m);
    }
    // подножие: где струя входит в воду
    const bx = f.x + f.nx * (P.end + 0.3);
    const bz = f.z + f.nz * (P.end + 0.3);
    const ds = 6.5 * Math.max(1, W0 / 1.25) ** 0.8;
    const d = new THREE.Mesh(new THREE.PlaneGeometry(ds, ds), mat(2));
    d.rotation.x = -Math.PI / 2;
    d.position.set(bx, 0.1, bz);
    d.renderOrder = 3;
    scene.add(d);
    // клубы водяной пыли: три-четыре, поднимаются и тают по очереди
    const spray = f.spray || Math.max(4, P.H * 0.55);
    const puffs = wide ? 4 : 3;
    for (let i = 0; i < puffs; i++) {
      const pm = mat(3, { uAt: { value: new THREE.Vector3(bx + f.nx * 0.6 + tx * (i - (puffs - 1) / 2) * W0 * 0.8, spray * 0.12, bz + f.nz * 0.6 + tz * (i - (puffs - 1) / 2) * W0 * 0.8) }, uSize: { value: new THREE.Vector2(spray * 1.1, spray * 0.85) }, uPhase: { value: i / puffs + 0.13 }, uRise: { value: spray * 0.45 } }, PUFF_VERT);
      const sp = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), pm);
      sp.frustumCulled = false;
      sp.renderOrder = 4;
      scene.add(sp);
    }
    // радуга в пыли
    const rb = mat(4, { uAt: { value: new THREE.Vector3(bx + f.nx * 1.5, spray * 0.32, bz + f.nz * 1.5) }, uSize: { value: new THREE.Vector2(spray * 1.6, spray * 1.6) }, uPhase: { value: 0 }, uRise: { value: 0 } }, PUFF_VERT, { blending: THREE.AdditiveBlending });
    const rain = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), rb);
    rain.frustumCulled = false;
    rain.renderOrder = 5;
    scene.add(rain);
    // брызги
    const NP = wide ? 110 : 70;
    const seeds = new Float32Array(NP * 3);
    for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random();
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(NP * 3), 3));
    pg.setAttribute('aSeed', new THREE.Float32BufferAttribute(seeds, 3));
    const drops = new THREE.Points(pg, new THREE.ShaderMaterial({ uniforms: { uTime, uLight, uAt: { value: new THREE.Vector3(bx, 0.05, bz) }, uOut: { value: new THREE.Vector3(f.nx, 0, f.nz) }, uSize: { value: W0 * 2 } }, vertexShader: DROP_VERT, fragmentShader: DROP_FRAG, transparent: true, depthWrite: false }));
    drops.frustumCulled = false;
    drops.renderOrder = 4;
    scene.add(drops);
    list.push({ x: bx, z: bz, rain, spray });
    // скала с промоиной за струёй (Tripo): мокрый тёмный жёлоб, по бокам — уступы с травой. У скалы бухты лицо смотрит
    // к −Z модели, у озёрной — к −X; ширина такая, чтобы струя целиком помещалась в жёлоб
    const lake = W0 > 1.6;
    const id = lake ? 'env-fallcliff-lake' : 'env-fallcliff-bay';
    const height = P.H + 1.8;
    const width = Math.max(lake ? 11 : 8.5, W0 * 7);
    const depth = lake ? 8 : 7;
    const c = P.r0 + 1.2 - depth / 2;
    ENV.singles.push({
      id, x: f.x + f.nx * c, y: -1.4, z: f.z + f.nz * c,
      ry: lake ? Math.atan2(f.nz, -f.nx) : Math.atan2(-f.nx, -f.nz),
      fit: lake ? [depth, height, width] : [width, height, depth], rock: true
    });
  }
  return { uTime, uLight, uRain, list };
}

function buildFloaters(scene) {
  const list = [];
  // лодка у западного мостка
  const boat = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: '#efe7d2', roughness: 0.8, side: THREE.DoubleSide });
  const hull = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 10, 0, TAU, Math.PI / 2, Math.PI / 2), hullMat);
  hull.scale.set(2.0, 0.62, 0.78);
  hull.castShadow = true;
  boat.add(hull);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1, 0.05, 6, 28), new THREE.MeshStandardMaterial({ color: '#d9463b', roughness: 0.7 }));
  rim.rotation.x = Math.PI / 2;
  rim.scale.set(2.0, 0.78, 1);
  boat.add(rim);
  const seatMat = new THREE.MeshStandardMaterial({ color: '#b97c42', roughness: 0.9 });
  for (const sx of [-0.7, 0.55]) {
    const s = new THREE.Mesh(G.box(), seatMat);
    s.scale.set(0.3, 0.05, 1.3);
    s.position.set(sx, -0.14, 0);
    boat.add(s);
  }
  boat.position.set(-32, 0, 3.3);
  boat.rotation.y = 0.25;
  scene.add(boat);
  list.push({ o: boat, y: 0.08, roll: 0.06, kind: 'boat' });
  // у главного пирса стоит прокатная лодка — её ведёт boat.js
  // буйки
  const red = new THREE.MeshStandardMaterial({ color: '#e2452f', roughness: 0.6 });
  const white = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.6 });
  // буйки в бухте и вехи в открытом море: у вех наверху огонь — ночью он мигает
  const lights = [];
  const lightTex = canvasTex(64, 64, (g) => {
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.18, 'rgba(255,214,190,0.6)');
    gr.addColorStop(0.5, 'rgba(255,120,80,0.16)');
    gr.addColorStop(1, 'rgba(255,90,60,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
  });
  for (const [i, [x, z]] of [...BUOYS, ...MARKS].entries()) {
    const mark = i >= BUOYS.length;
    const b = new THREE.Group();
    const body = new THREE.Mesh(G.sph(12, 8), red);
    body.scale.set(0.9, 0.7, 0.9);
    const band = new THREE.Mesh(G.cyl(12), white);
    band.scale.set(0.92, 0.16, 0.92);
    const top = new THREE.Mesh(G.cone(10), red);
    top.scale.set(0.5, 0.9, 0.5);
    top.position.y = 0.6;
    const pole = new THREE.Mesh(G.cyl(6), white);
    pole.scale.set(0.05, 0.7, 0.05);
    pole.position.y = 1.3;
    b.add(body, band, top, pole);
    b.position.set(x, 0, z);
    b.traverse((o) => (o.castShadow = true));
    scene.add(b);
    const f = { o: b, y: 0.05, roll: 0.12, kind: 'buoy', big: mark };
    list.push(f);
    if (mark) {
      // огонь стоит отдельно от буя (у готовой модели буй подменяется целиком) и качается вместе с ним
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: lightTex, color: '#ff7a5a', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      s.scale.setScalar(2.6);
      s.position.set(x, 2.4, z);
      s.visible = false;
      scene.add(s);
      lights.push({ s, f, ph: i * 1.9 });
    }
  }
  list.lights = lights;
  return list;
}

const FLOCKS = 2; // столько морских косяков — и стай над ними
const FLOCK = 7; // птиц в стае
// этап 46: ещё две стаи — над свежим уловом у причала и за кормой траулера (main.js: scenery.extraFlocks)
const EXTRA_FLOCKS = 2;
function buildGulls(scene) {
  // Все чайки — один меш с копиями: тело и два крыла слиты в одну геометрию, взмах считает шейдер
  // (aWing: −1 и +1 — левое и правое крыло, 0 — тело; aFlap — угол взмаха у каждой чайки свой).
  const pos = [], col = [], wing = [];
  const put = (g, c, w, m) => {
    const p = g.attributes.position, ix = g.index;
    const v = new THREE.Vector3();
    const one = (i) => {
      v.fromBufferAttribute(p, i).applyMatrix4(m);
      pos.push(v.x, v.y, v.z);
      col.push(c.r, c.g, c.b);
      wing.push(w);
    };
    if (ix) for (let i = 0; i < ix.count; i++) one(ix.getX(i));
    else for (let i = 0; i < p.count; i++) one(i);
  };
  const white = new THREE.Color('#f8fafc'), grey = new THREE.Color('#475569');
  const wingG = new THREE.BufferGeometry();
  wingG.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.16, 0, 0, 0.16, 0.75, 0, 0.1, 0, 0, -0.16, 0.75, 0, 0.1, 0.8, 0, -0.08], 3));
  const M4 = new THREE.Matrix4();
  put(G.sph(8, 6), white, 0, M4.makeScale(0.22, 0.2, 0.62));
  for (const s of [-1, 1]) {
    put(wingG, white, s, M4.makeScale(s, 1, 1));
    // тёмный кончик крыла: та же форма, вдвое короче, на конце
    put(wingG, grey, s, M4.makeScale(s, 1, 1).multiply(new THREE.Matrix4().makeTranslation(0.72, 0, 0)).multiply(new THREE.Matrix4().makeScale(0.5, 1, 0.7)));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('aWing', new THREE.Float32BufferAttribute(wing, 1));
  geo.computeVertexNormals();
  // где кружат чайки: [x, высота, z, радиус круга]. У локации может быть свой список (GULL_SPOTS); в бухте — над островом
  // с маяком, пирсом, аркой и площадкой
  const centers = GULL_SPOTS ? GULL_SPOTS.map((c) => [...c]) : [[20, 34, -98, 28], [0, 16, -20, 20], [-30, 22, -40, 30], [50, 26, -50, 24], [5, 13, 4, 14]];
  // на Чаячьем камне птицы живут: три кружат над скалой всегда
  const GR = SKERRIES.find((s) => s.id === 'gullrock');
  if (GR) centers.push([GR.x, 15, GR.z, 13], [GR.x + 3, 11, GR.z - 2, 8], [GR.x - 2, 19, GR.z + 3, 18]);
  // кроме них — стаи над морскими косяками (FLOCKS стай по FLOCK птиц): пока косяка нет, птицы спрятаны
  const PMAX = 10; // столько чаек со свай может разом подняться в воздух (этап 48: +2 у стола для разделки рыбы)
  const N = centers.length + (FLOCKS + EXTRA_FLOCKS) * FLOCK + PMAX;
  const flap = new THREE.InstancedBufferAttribute(new Float32Array(N), 1);
  geo.setAttribute('aFlap', flap);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aWing;\nattribute float aFlap;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n{ float a = aFlap * aWing; float c = cos(a), s = sin(a); transformed.xy = vec2(transformed.x * c - transformed.y * s, transformed.x * s + transformed.y * c); }');
  };
  mat.customProgramCacheKey = () => 'gull1';
  const mesh = new THREE.InstancedMesh(geo, mat, N);
  // готовая модель (Tripo): размах крыльев — вдоль X, голова — к −Z, середина тела — в начале координат; взмах — тот же шейдер
  const out = { ready: !!window.RYBAK_OFFLINE };
  if (!out.ready)
    loadManifest()
      .then(() => (modelInfo('env-gullfly') ? loadModel('env-gullfly') : Promise.reject(new Error('нет модели чайки'))))
      .then(
      (tpl) => {
        const m = modelGeometry(tpl);
        if (!m) return (out.ready = true);
        const g = m.g;
        const P = g.attributes.position;
        // крылья — главная ось в плане
        let sx = 0, sz = 0, sxx = 0, szz = 0, sxz = 0;
        for (let i = 0; i < P.count; i++) {
          const x = P.getX(i), z = P.getZ(i);
          sx += x; sz += z; sxx += x * x; szz += z * z; sxz += x * z;
        }
        const n = P.count;
        const cxx = sxx / n - (sx / n) ** 2, czz = szz / n - (sz / n) ** 2, cxz = sxz / n - (sx / n) * (sz / n);
        g.rotateY(0.5 * Math.atan2(2 * cxz, cxx - czz)); // ось крыльев → X
        g.computeBoundingBox();
        let b = g.boundingBox;
        const span = b.max.x - b.min.x;
        const mx = (b.max.x + b.min.x) / 2;
        // голова там, где тело вытянуто дальше от линии крыльев (клюв длиннее хвоста)
        let zmin = 0, zmax = 0, ys = 0, zs = 0, cn = 0;
        for (let i = 0; i < n; i++) {
          if (Math.abs(P.getX(i) - mx) > span * 0.12) continue;
          zmin = Math.min(zmin, P.getZ(i));
          zmax = Math.max(zmax, P.getZ(i));
          ys += P.getY(i);
          zs += P.getZ(i);
          cn++;
        }
        const zc = cn ? zs / cn : 0;
        g.translate(-mx, -(cn ? ys / cn : 0), -zc);
        if (zmax - zc > zc - zmin) g.rotateY(Math.PI); // голова была к +Z
        const k = 1.6 / span;
        g.scale(k, k, k);
        const w = new Float32Array(n);
        for (let i = 0; i < n; i++) {
          const x = P.getX(i);
          w[i] = Math.sign(x) * sstep(0.08, 0.55, Math.abs(x) / 0.8); // у тела крыло не гнётся, к концам — всё сильнее
        }
        g.setAttribute('aWing', new THREE.BufferAttribute(w, 1));
        g.setAttribute('aFlap', flap);
        const mm = m.material.clone();
        mm.side = THREE.DoubleSide;
        mm.metalness = 0;
        mm.roughness = 0.85;
        mm.onBeforeCompile = mat.onBeforeCompile;
        mm.customProgramCacheKey = () => 'gull2';
        mesh.geometry = g;
        mesh.material = mm;
        out.ready = true;
      },
      () => (out.ready = true)
    );
  mesh.frustumCulled = false; // чайки летают по всей бухте
  mesh.name = 'gulls';
  mesh.layers.set(1); // в отражении воды их нет
  scene.add(mesh);
  const o = new THREE.Object3D();
  const list = centers.map(([cx, cy, cz, rad], i) => ({ cx, cy, cz, rad, ph: i * 1.7, sp: 0.16 + i * 0.03, dir: i % 2 ? 1 : -1 }));
  const hide = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = centers.length; i < N; i++) mesh.setMatrixAt(i, hide);
  const BASE = centers.length + (FLOCKS + EXTRA_FLOCKS) * FLOCK;
  /** Путь чайки, вспугнутой со сваи: взлёт (3 с), круги над сваей, посадка (последние 4 с). u — секунды с взлёта. */
  const perchPath = (g, u, outV) => {
    const p0 = g.o.position;
    const away = g.ry; // улетает в сторону, куда смотрела
    const c = [p0.x + Math.sin(away) * 7, p0.y + 7, p0.z + Math.cos(away) * 7];
    const R = 7;
    const a0 = away + Math.PI;
    const circ = (a) => [c[0] + Math.sin(a) * R, c[1] + Math.sin(a * 2) * 0.6, c[2] + Math.cos(a) * R];
    const T = 32;
    if (u < 3) {
      const e = 1 - (1 - u / 3) ** 2;
      const q = circ(a0);
      return outV.set(p0.x + (q[0] - p0.x) * e, p0.y + 0.3 + (q[1] - p0.y) * Math.sqrt(e), p0.z + (q[2] - p0.z) * e);
    }
    const a = a0 + (Math.min(u, T - 4) - 3) * 0.5;
    if (u < T - 4) return outV.set(...circ(a));
    const e = Math.min(1, (u - (T - 4)) / 4);
    const q = circ(a);
    const ee = e * e * (3 - 2 * e);
    return outV.set(q[0] + (p0.x - q[0]) * ee, q[1] + (p0.y + 0.3 - q[1]) * ee, q[2] + (p0.z - q[2]) * ee);
  };
  const pA = new THREE.Vector3();
  const pB = new THREE.Vector3();
  return Object.assign(out, {
    mesh,
    /** Вспугнули чайку со сваи: (x, z) — откуда; сюда игра вешает крик. */
    onTakeoff: null,
    /**
     * flocks — морские косяки [{ x, z, on }]: над каждым кружит стая и по очереди ныряет к воде.
     * Издалека птицы рисуются крупнее настоящих — иначе стаю, по которой ищут косяк, с лодки не разглядеть.
     */
    update(t, flocks = [], camera = null) {
      o.scale.setScalar(1);
      list.forEach((b, i) => {
        const a = b.ph + t * b.sp * b.dir;
        o.position.set(b.cx + Math.cos(a) * b.rad, b.cy + Math.sin(t * 0.3 + b.ph) * 2.5, b.cz + Math.sin(a) * b.rad);
        o.rotation.set(0, -a + (b.dir > 0 ? Math.PI : 0), -b.dir * 0.25);
        o.updateMatrix();
        mesh.setMatrixAt(i, o.matrix);
        flap.setX(i, Math.sin(t * 5.5 + b.ph * 3) * 0.55 * (0.4 + 0.6 * Math.max(0, Math.sin(t * 0.4 + b.ph))));
      });
      for (let k = 0; k < FLOCKS + EXTRA_FLOCKS; k++) {
        const c = flocks[k];
        const far = c && camera ? Math.hypot(c.x - camera.position.x, c.z - camera.position.z) : 0;
        const big = 1.45 * Math.min(3.4, Math.max(1, far / 75));
        for (let j = 0; j < FLOCK; j++) {
          const i = centers.length + k * FLOCK + j;
          if (!c || !(c.on > 0.02)) {
            mesh.setMatrixAt(i, hide);
            continue;
          }
          // круг над косяком: у каждой птицы свой радиус, высота и скорость, половина кружит в другую сторону
          const dir = j % 2 ? 1 : -1;
          const ph = k * 2.3 + j * 1.31;
          const a = ph + t * (0.34 + j * 0.035) * dir;
          const rad = 4.5 + j * 1.5 + Math.sin(t * 0.23 + ph) * 1.2;
          // нырок: раз в четверть минуты птица падает к самой воде и уходит обратно вверх
          const dive = Math.max(0, Math.sin(t * 0.42 + ph * 1.7) - 0.82) / 0.18;
          const y = (c.y0 || 0) + (6.5 + j * 1.0 + Math.sin(t * 0.5 + ph) * 1.1) * (1 - 0.86 * dive * dive);
          o.position.set(c.x + Math.cos(a) * rad, y, c.z + Math.sin(a) * rad);
          o.rotation.set(dive * 0.5, -a + (dir > 0 ? Math.PI : 0), -dir * (0.3 + 0.2 * dive));
          if (j === 0 && c.snatch != null && c.snatch >= 0 && c.snatch < 1) {
            // этап 56: мелочь, брошенную чайкам, хватает одна — пикирует к воде посреди стаи и уходит вверх
            const sn = c.snatch;
            const e = (u) => u * u * (3 - 2 * u);
            const down = sn < 0.45 ? e(sn / 0.45) : 1 - e((sn - 0.45) / 0.55);
            const { x: px, y: py, z: pz } = o.position;
            o.position.set(px + (c.x - px) * down, py + (0.3 - py) * down, pz + (c.z - pz) * down);
            o.rotation.x = (sn < 0.45 ? 0.9 : -0.6) * down;
          }
          o.scale.setScalar(big * c.on);
          o.updateMatrix();
          mesh.setMatrixAt(i, o.matrix);
          flap.setX(i, Math.sin(t * 6.2 + ph * 3) * 0.6 * (0.5 + 0.5 * Math.max(dive, Math.max(0, Math.sin(t * 0.6 + ph)))));
        }
      }
      // чайки со свай: подошли ближе шести метров — взлетает, кружит полминуты и садится обратно
      for (let i = 0; i < PMAX; i++) {
        const g = PERCHED[i];
        const idx = BASE + i;
        if (!g) {
          mesh.setMatrixAt(idx, hide);
          continue;
        }
        if (!g.fly && camera && t > (g.back || 0) && Math.hypot(camera.position.x - g.o.position.x, camera.position.z - g.o.position.z) < 6) {
          g.fly = t;
          if (this.onTakeoff) this.onTakeoff(g.o.position.x, g.o.position.z);
        }
        const u = g.fly ? t - g.fly : -1;
        if (u < 0 || u > 32) {
          if (g.fly) {
            g.fly = 0;
            g.back = t + 10;
          }
          g.o.visible = true;
          mesh.setMatrixAt(idx, hide);
          continue;
        }
        g.o.visible = false;
        perchPath(g, u, pA);
        perchPath(g, u + 0.05, pB);
        o.position.copy(pA);
        o.rotation.set(0, Math.atan2(-(pB.x - pA.x), -(pB.z - pA.z)), u > 3 && u < 28 ? -0.28 : 0);
        o.scale.setScalar(0.62);
        o.updateMatrix();
        mesh.setMatrixAt(idx, o.matrix);
        // взлёт и посадка — частые взмахи, на кругу — редкие и планирование
        const busy = u < 3 || u > 28 ? 1 : 0.35 + 0.65 * Math.max(0, Math.sin(t * 0.5 + i));
        flap.setX(idx, Math.sin(t * (u < 3 ? 11 : 6) + i * 2) * 0.6 * busy);
      }
      mesh.instanceMatrix.needsUpdate = true;
      flap.needsUpdate = true;
    }
  });
}
function buildSchools(fauna) {
  const PER = 9;
  const N = 6; // обычные косяки: стоят где угодно — в бухте, у островов, в море
  const SEA_N = SEA_HOMES.length ? FLOCKS : 0; // морские: всегда в открытом море, над ними чайки (на озере моря нет)
  const centers = [];
  for (let i = 0; i < N + SEA_N; i++) centers.push({ x: 0, z: 0, on: 0, sea: i >= N });
  return {
    centers,
    sea: centers.slice(N),
    /** seed — число комнаты, t — секунды общих часов */
    update(seed, t) {
      const period = 240;
      const k = Math.floor(t / period);
      const ph = (t - k * period) / period;
      const fade = Math.min(1, ph * 12, (1 - ph) * 12);
      // морские косяки меняют место реже и не разом с остальными; второй никогда не встаёт туда же, где первый
      const periodS = 300;
      const kS = Math.floor((t + 150) / periodS);
      const phS = (t + 150 - kS * periodS) / periodS;
      const fadeS = Math.min(1, phS * 12, (1 - phS) * 12);
      const rs = rng((seed ^ Math.imul(kS + 3, 2246822519)) >>> 0);
      const first = Math.floor(rs() * SEA_HOMES.length);
      const seaHome = [first, (first + 1 + Math.floor(rs() * (SEA_HOMES.length - 1))) % SEA_HOMES.length];
      for (let i = 0; i < N + SEA_N; i++) {
        const sea = i >= N;
        const rr = rng((seed ^ Math.imul((sea ? kS : k) + 1, 2654435761) ^ Math.imul(i + 1, 40503)) >>> 0);
        const pick = rr();
        const home = sea ? SEA_HOMES[seaHome[i - N]] : SCHOOL_HOMES[Math.floor(pick * SCHOOL_HOMES.length)];
        const a = rr() * TAU;
        const c = centers[i];
        c.x = home[0] + Math.sin(t / 37 + a) * 4;
        c.z = home[1] + Math.cos(t / 43 + a * 2) * 4;
        c.on = sea ? fadeS : fade;
        for (let j = 0; j < PER; j++) {
          const sp = 0.5 + rr() * 0.35;
          const ang = (j / PER) * TAU + t * sp * (i % 2 ? 1 : -1) + rr() * 0.8;
          const rad = 1.1 + rr() * 1.6 + Math.sin(t * 0.7 + j) * 0.25;
          // в открытом море рыба ходит глубже — на высоту зыби: иначе во впадине волны спины торчали бы из воды
          const y = -0.32 - rr() * 0.25 - swellMax(c.x, c.z);
          const s = (0.8 + rr() * 0.7) * (0.001 + c.on) * (sea ? 1.25 : 1);
          // рыба идёт по кругу: нос — по ходу
          fauna.schoolFish(i * PER + j, c.x + Math.cos(ang) * rad, y, c.z + Math.sin(ang) * rad, ang + (i % 2 ? Math.PI / 2 : -Math.PI / 2), s);
        }
      }
    },
    isHot(x, z) {
      for (const c of centers) if (c.on > 0.5 && (x - c.x) ** 2 + (z - c.z) ** 2 < 22) return true;
      return false;
    }
  };
}

/** Дорожки света на воде от лавки, маяка, домика и костра (от фонарей и гирлянд их кладёт buildLamps). */
function buildNightLife(nfx, shack, lh) {
  nfx.wake(shack.glow.position, '#ffcf98', 0.8, 1.8);
  if (lh) nfx.wake(lh.beam.position, '#ffe6a8', 1.15, 3.2); // фонарь маяка: готовая башня поднимет его на свою высоту
  if (HAS.cottage) nfx.wake({ x: COTTAGE.x, y: COTTAGE.y + 2.2, z: COTTAGE.z }, '#ffc56b', 0.5, 2.6);
  nfx.wake({ x: CAMPFIRE.x, y: Math.max(0.6, groundH(CAMPFIRE.x, CAMPFIRE.z) + 0.5), z: CAMPFIRE.z }, '#ff9a3c', 0.9, 1.6);
}

export function buildScenery(scene, nfx = null) {
  const r = rng(20261111);
  const B = new Batch();
  B.auto = true;
  const P = new Batch(); // процедурные двойники предметов, у которых есть готовые модели
  P.auto = true;
  // то, что заменяется готовыми моделями локации, собирается в отдельные меши — их можно спрятать
  const X = { bench: new Batch(), lamps: new Batch(), piles: new Batch() };
  X.bench.auto = X.lamps.auto = X.piles.auto = true;
  buildDocks(B, r, false, X.piles);
  const lights = new RoamLights(scene); // свет фонарей и лампы в лавке — двумя «кочующими» источниками (lights.js)
  const shack = buildShack(B, P, scene, r, lights);
  buildProps(B, P, r, X);
  const lamps = buildLamps(X.lamps, scene, nfx, lights);
  buildDocks(B, rng(20261113), true, X.piles);
  scene.add(B.build());
  for (const k of ['bench', 'lamps', 'piles']) {
    const m = X[k].build();
    scene.add(m);
    ENV.fallback[k].push(m);
  }
  const fallback = P.build();
  scene.add(fallback);
  // природа и постройки — у каждой локации свои; база (причалы, лавка, фонари) общая
  let lh = null;
  let city = null; // город марины: неон, окна, огни у входа в гавань
  if (LOC_ID === 'lake') buildLakeNature(scene);
  else if (LOC_ID === 'keys') buildKeysNature(scene);
  else if (LOC_ID === 'cascade') buildCascadeNature(scene);
  // пещера за Большим каскадом (этап 57): стены, заводь, кристаллы, сундучок; проёмы в склоне — дырами в шейдере земли
  const cave = CAVE ? new Cave(scene) : null;
  if (CAVE) {
    const [a, b] = CAVE.holes;
    surfaceU.uHoleA.value.set(a[0], a[1], a[2]);
    surfaceU.uHoleRA.value.set(a[3], a[4], a[5]);
    surfaceU.uHoleB.value.set(b[0], b[1], b[2]);
    surfaceU.uHoleRB.value.set(b[3], b[4], b[5]);
  }
  else if (LOC_ID === 'mangrove') buildMangroveNature(scene);
  else if (LOC_ID === 'marina') city = buildMarinaCity(scene, nfx);
  else if (LOC_ID === 'blue') {
    // остров Маяка: обрывы, рощи, гортензии; маяк с домиком смотрителя — на Маячной скале (те же, что в бухте)
    buildBlueNature(scene);
    lh = buildLighthouse(scene, r);
  } else {
    buildVegetation(scene, r);
    buildRocks(scene, r);
    lh = buildLighthouse(scene, r);
  }
  // маяк, куда можно подняться (этап 57): лестница по скале, нутро башни, дверца фонаря и журнал на галерее
  const tower = LH ? new Lighthouse(scene) : null;
  // комнаты, куда входят через дверь (этап 62): избушка на озере, трюм корабля в бухте
  const rooms = roomDefs().map((d) => new Room(scene, d, lights));
  // хижина Ирмы: лампа на столе горит всегда (в хижине и днём сумрачно); свет — внутри, наружу только в дверь и окна
  if (HUT && HUT_SPOTS) {
    const F = HUT.floor;
    const xa = HUT.x - HUT.w / 2;
    const xb = HUT.x + HUT.w / 2;
    const zb = HUT.z + 0.4;
    const za = zb - HUT.d;
    const win = (x0, z0, x1, z1) => ({ box: [x0, F + 1.05, z0, x1, F + 1.95, z1] });
    lights.add(HUT_SPOTS.book.x + 0.62, F + 1.15, HUT_SPOTS.book.z - 0.05, '#ffc47a', 8, 1.6, 5, {
      box: [xa, F - 0.2, za, xb, F + 2.6, zb],
      holes: [{ box: [HUT.x - 0.6, F - 0.2, zb - 0.3, HUT.x + 0.6, F + 2.1, zb + 0.3] }, win(xa + 0.65, zb - 0.3, xa + 1.65, zb + 0.3), win(xb - 1.65, zb - 0.3, xb - 0.65, zb + 0.3)]
    });
  }
  const current = LOC_ID === 'blue' ? buildCurrent(scene) : null; // Течение: полоса плавучих водорослей
  const falls = buildFalls(scene);
  const sunAt = new THREE.Vector3(0, 1, 0);
  let sunK = 0;
  const floaters = buildFloaters(scene);
  let dark = 0; // насколько стемнело: по нему горят огни вех
  const gulls = HAS.gulls ? buildGulls(scene) : null;
  const fauna = new Fauna(scene, FOAM_SPOTS);
  const schools = buildSchools(fauna);
  buildPlaces(scene);
  upgradeProps(scene, fallback, floaters);
  if (nfx) buildNightLife(nfx, shack, lh);
  const env = upgradeEnv(scene);
  const critters = buildCritters(scene);
  return {
    /** Стаи над уловом и за траулером (этап 46; main.js ставит каждый кадр). */
    extraFlocks: [],
    /** Живность и суда этапа 30 (critters.js): сколько чего стоит; onSound — звуки от них. */
    critters,
    /** Для проверок: город марины (сколько домов, неона, яхт). */
    cityState: () => (city ? city.stats() : null),
    /** Для проверок: какие готовые модели локации уже стоят и сколько в них треугольников. */
    envState: () => ({ ...envState(), ...env.scatter.stats() }),
    env,
    setBoard: shack.setBoard,
    /** Магазин в лавке (shop.js): товар, ценники, дверь. */
    shop: shack.shop,
    /** Маяк в бухте, куда можно подняться (lighthouse.js; на других локациях — null). */
    tower,
    /** Пещера за Большим каскадом (cave.js; только в Водопадной чаше). */
    cave,
    /** Комнаты (rooms.js): избушка егеря на озере, трюм «Чайки» в бухте. */
    rooms,
    /** Ночные огни (nightfx.js): лампочки гирлянд и дорожки света на воде. */
    nightfx: nfx,
    schools,
    fauna,
    /** Огни фонарей (записи lights.js: position, power) и сами «кочующие» источники света. */
    lampLights: lamps.lamps,
    lights,
    /** Для проверок: мелочь мира — сколько её и сколько сейчас рисуется. */
    smallState,
    /** Для проверок: спрятан ли запасной меш и сколько готовых моделей расставлено. */
    propsState: () => ({ fallback: fallback.visible, ...propsDone }),
    /** Чайки готовы: модель стаи встала на место заготовки (заставка ждёт — шейдеры собираются за ней). */
    gullsReady: () => !gulls || gulls.ready,
    /** Вспугнули чайку со сваи (x, z): игра вешает сюда крик. */
    set onGull(fn) {
      if (gulls) gulls.onTakeoff = fn;
    },
    /** Для проверок: готовые модели, повисшие над водой — не на мостках, не на земле и не на другом предмете. */
    strayProps: () => PLACES.filter((p) => p.on == null && !deckAt(p.x, p.z, -0.3) && groundH(p.x, p.z) < p.y - 0.4).map((p) => [p.id, p.x, p.z]),
    /** night: 0 днём … 1 ночью; light — общая яркость дня */
    setNight(night, light) {
      dark = Math.max(0, night * 1.25 - 0.25);
      // Сила огней; сами источники света — два «кочующих» (lights.js): их число не меняется ни днём, ни ночью,
      // так что шейдеры сцены не пересобираются, а погашенные фонари ничего не стоят.
      for (const l of lamps.lamps) l.power = night * 9;
      shack.glow.power = 6 + night * 6;
      // лампа зала: свет продавца больше не заходит в зал сквозь перегородку (lights.js, этап 58) — ночью она чуть ярче,
      // и зал светел почти как прежде (замер: 56 → 46 без поправки, 54 с ней)
      if (shack.shop && shack.shop.lamp) shack.shop.lamp.power = 6.5 + night * 2;
      lamps.glassMat.emissiveIntensity = 0.05 + night * 1.9;
      if (lh) {
        lh.lampMat.emissiveIntensity = 0.25 + night * 2.4;
        lh.beamMat.uniforms.opacity.value = Math.max(0, night - 0.4) * 0.9;
        lh.winMat.emissiveIntensity = night * 1.6;
      }
      falls.uLight.value = 0.14 + 0.86 * light;
      envNight(night);
      critters.setNight(night);
      if (city) city.setNight(night);
    },
    /** Где солнце и видно ли его (0 — ночь, дождь или туман): для радуги в пыли водопадов. */
    setSun(dir, k) {
      sunAt.copy(dir);
      sunK = k;
    },
    update(dt, t, camera) {
      syncThin();
      if (camera) {
        env.update(camera, t);
        cullSmall(camera);
      }
      falls.uTime.value = t;
      // радуга видна, когда солнце за спиной у смотрящего, а пыль — перед ним
      if (camera && falls.list.length) {
        camera.getWorldDirection(_v3);
        falls.uRain.value = sunK * sstep(0.05, 0.45, -(_v3.x * sunAt.x + _v3.y * sunAt.y + _v3.z * sunAt.z));
      }
      if (lh) lh.beam.rotation.y = t * 0.45;
      if (tower) tower.update(dt);
      if (cave) cave.update(dt, camera);
      if (city) city.update(dt, t);
      if (current && camera) current.update(camera, t, waveH);
      for (const f of floaters) {
        const p = f.o.position;
        p.y = f.y + waveH(p.x, p.z, t);
        f.o.rotation.z = Math.sin(t * 0.9 + p.x) * f.roll;
        f.o.rotation.x = Math.cos(t * 0.7 + p.z) * f.roll * 0.7;
      }
      // огни вех: ночью мигают — короткая вспышка раз в две с половиной секунды, у каждой вехи в свой момент
      for (const l of floaters.lights) {
        const blink = Math.max(0, Math.sin(t * 2.5 + l.ph)) ** 6;
        const o = dark * (0.12 + 0.88 * blink);
        l.s.material.opacity = o;
        l.s.visible = o > 0.02;
        l.s.position.y = l.f.o.position.y + (l.f.y < -0.5 ? 2.95 : 2.3);
      }
      if (gulls) {
        // этап 46: к морским стаям — стаи над уловом и за траулером (их ставит main.js)
        const ex = this.extraFlocks;
        gulls.update(t, ex && ex.length ? [schools.sea[0], schools.sea[1], ex[0], ex[1]] : schools.sea, camera);
      }
      critters.update(dt, t, camera);
    }
  };
}
