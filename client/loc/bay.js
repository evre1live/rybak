// Рельеф «Солнечной бухты»: высота земли и дна, причалы, зоны ловли, где можно ходить.
// Это модуль локации: игра берёт его через terrain.js (там выбирается локация страницы). У каждой локации — тот же
// набор имён; чего на локации нет, стоит далеко за краем мира (см. loc/lake.js).
import { clamp, lerp, sstep, fbm2 } from '../util.js';

/** Что есть на этой локации из того, что умеет строить мир (world.js, scenery.js и др.). */
export const HAS = { island: true, lighthouse: true, cottage: true, arch: true, reef: true, cape: true, palm: true, wreck: true, skerries: true, sea: true, farIsles: true, mountains: false, cabin: false, islet: false, gulls: true };

export const DECK_Y = 1.1;
export const ISLAND = { x: 22, z: -100 };
// Каменная арка: ry — куда повёрнута (опоры стоят вдоль этой оси), leg — от середины до середины опоры,
// block — радиус опоры для лодки (между опорами остаётся проход), w, h, d — габариты арки в метрах.
export const ARCH = { x: 66, z: -50, ry: 1.92, leg: 6.9, block: 4.2, w: 22, h: 15.5, d: 13 };
export const ARCH_LEGS = [-1, 1].map((k) => [ARCH.x + Math.cos(ARCH.ry) * ARCH.leg * k, ARCH.z - Math.sin(ARCH.ry) * ARCH.leg * k]);
export const BACKWATER = { x: -40, z: 13, r: 14 };
export const REEF = { x: 21, z: -15 };
export const CAPE = { ax: 32, az: 13, bx: 41, bz: -9, r: 3.6 };
export const MARKET = { x: -5.6, z: 12.8, r: 3.2 }; // где стоять, чтобы говорить с торговцем
export const SPAWN = { x: -2, z: 9 };
export const BOUNDS = { x0: -170, x1: 170, z0: -190, z1: 150 }; // большой остров с бухтой: здесь подробный рельеф
export const WORLD = { x0: -330, x1: 420, z0: -440, z1: 185 }; // куда можно доплыть на лодке
export const PALM = { x: 270, z: -190, rx: 36, rz: 25 }; // Пальмовый остров: полуоси по кромке воды
export const WRECK = { x: -135, z: -235, r: 24 }; // затонувший корабль на отмели
// корпус «Чайки» (готовая модель; середина и оси — по замеру её треугольников): середина, ось вдоль корпуса и поперёк — к базе
const WC = [-135.5, -234];
const WA = [-0.588, 0.809];
const WP = [0.809, 0.588];
const wpt = (s, o) => [WC[0] + WA[0] * s + WP[0] * o, WC[1] + WA[1] * s + WP[1] * o];
/**
 * Плот у борта «Чайки» (этап 62): к нему причаливает лодка, с него по верёвочному трапу — на палубу и в трюм.
 * x, z — середина плота (w — вдоль борта, d — поперёк), y — его настил; l — где стоят у трапа, h и ty — куда трап
 * выводит (через фальшборт на палубу); s — где встают, вернувшись из трюма; ax и px — оси корпуса.
 */
export const WRECK_RAFT = (() => {
  const [x, z] = wpt(-2.5, 5.65);
  const [lx, lz] = wpt(-2.5, 4.85);
  const [hx, hz] = wpt(-2.5, 3.5);
  const [fx, fz] = wpt(-2.5, 4.35);
  return { x, z, w: 2.9, d: 2.1, y: 0.38, lx, lz, fx, fz, hx, hz, ty: 2.35, sx: x, sz: z, syaw: Math.atan2(WP[0], WP[1]), ax: WA, px: WP, hull: wpt(0, 0.5) };
})();
/** На плоту (с запасом от края). */
export function onRaft(x, z) {
  const dx = x - WRECK_RAFT.x;
  const dz = z - WRECK_RAFT.z;
  return Math.abs(dx * WA[0] + dz * WA[1]) < WRECK_RAFT.w / 2 - 0.12 && Math.abs(dx * WP[0] + dz * WP[1]) < WRECK_RAFT.d / 2 - 0.12;
}
export const SEA = { x: 20, z: -60, r: 115 }; // дальше этого круга от бухты — открытое море
// что видно на мини-карте в бухте: широкий прямоугольник (как сама карта на экране — 512 × 276), по высоте — вся бухта
export const MAP_VIEW = { x0: -154, x1: 176, z0: -142, z1: 36 };
/**
 * Скалы в открытом море: ориентиры на пути и места ловли. Под каждой группой — отмель (на карте моря она светлее),
 * у камней держится рифовая рыба, вокруг ходит морская. r — радиус отмели;
 * rocks: [вправо, вниз по карте от середины, поперечник скалы, во сколько раз она выше поперечника].
 */
export const SKERRIES = [
  { id: 'teeth', x: 96, z: -348, r: 26, rocks: [[0, 0, 6.5, 3.1], [10, 5, 4.6, 2.5], [-8, 8, 4, 2.1], [4, -11, 3.4, 1.5]] },
  { id: 'gullrock', x: 338, z: 22, r: 24, rocks: [[0, 0, 8.5, 1.1], [11, -6, 4.4, 1.9], [-10, 5, 3.6, 1.2]] },
  { id: 'westrocks', x: -262, z: -52, r: 24, rocks: [[0, 0, 6, 2.5], [9, -8, 4.8, 1.7], [-8, -5, 3.3, 1.3]] }
];

// настилы: по ним ходят, с них ловят
export const DECKS = [
  { id: 'deck', x0: -14, x1: 6, z0: 4, z1: 16, along: 'z' },
  { id: 'pier', x0: -1.6, x1: 1.6, z0: -22, z1: 4, along: 'z' },
  { id: 'head', x0: -6, x1: 6, z0: -27, z1: -22, along: 'x' },
  { id: 'walk', x0: -29, x1: -14, z0: 7.5, z1: 10.3, along: 'x' },
  { id: 'west', x0: -35, x1: -29, z0: 5, z1: 12.5, along: 'x' },
  // причал у маяка: мостки от скалы и площадка на конце
  { id: 'lightwalk', x0: -15, x1: -3.2, z0: -75.4, z1: -72.8, along: 'x' },
  { id: 'light', x0: -20, x1: -15, z0: -78.5, z1: -70, along: 'x' },
  // Пальмовый остров: мостки с пляжа и площадка на конце
  { id: 'palmwalk', x0: 214, x1: 245, z0: -191.3, z1: -188.7, along: 'x' },
  { id: 'palm', x0: 209, x1: 214, z0: -194.5, z1: -185.5, along: 'x' },
  // площадка проката у главного пирса: на ней стоит будка. late — доски кладутся отдельным проходом,
  // чтобы случайная расстановка остального мира (она идёт следом за настилами) не сдвинулась
  { id: 'rental', x0: 1.6, x1: 5.6, z0: -8.6, z1: -4.2, along: 'z', late: true }
];
// препятствия: лавка, ящики, бочки (круги и прямоугольники)
export const BOXES = [{ x0: -13.4, x1: -6.9, z0: 10.0, z1: 15.7 }];
export const CIRCLES = [
  { x: -12.4, z: 5.6, r: 0.75 }, { x: -11.2, z: 5.3, r: 0.6 }, { x: 4.6, z: 14.6, r: 0.8 }, { x: 4.9, z: 5.2, r: 0.55 },
  { x: -5.9, z: 15.2, r: 0.55 }, { x: 5.2, z: -26.2, r: 0.45 },
  // ловушки, сети, якорь
  { x: -5.0, z: -22.9, r: 0.5 }, { x: -29.8, z: 5.8, r: 0.5 }, { x: 4.9, z: 7.5, r: 0.55 }, { x: 7.7, z: 12.6, r: 0.5 },
  // причал у маяка и Пальмовый остров
  { x: -19.2, z: -71.2, r: 0.42 }, { x: -16.2, z: -77.6, r: 0.5 }, { x: -19.3, z: -77.4, r: 0.5 },
  { x: 213.2, z: -193.6, r: 0.42 }, { x: 209.9, z: -186.6, r: 0.5 }, { x: 262.5, z: -176.5, r: 0.5 }, { x: 257.9, z: -181.2, r: 0.5 }, { x: 252.9, z: -180.4, r: 0.45 }
];

export function shoreZ(x) {
  let s = 13 + 1.8 * Math.sin((x + 4) * 0.045) * sstep(8, 30, Math.abs(x + 4));
  const t = (x - BACKWATER.x) / 13;
  s += 11 * Math.exp(-t * t);
  s -= 95 * sstep(-58, -115, x);
  s += 6 * sstep(40, 110, x);
  return s;
}
function mainH(x, z) {
  const d = z - shoreZ(x);
  const cliff = sstep(-60, -92, x); // западный мыс — скалистый
  let h = -14 * Math.pow(sstep(0, -75, d), 0.9);
  if (d > -1.6) {
    h += (1.12 + 5.5 * cliff) * sstep(-1.5, 3, d);
    if (d > 3) {
      h += 0.035 * Math.min(d - 3, 30);
      h += 9 * sstep(9, 46, d) * (0.45 + 0.55 * fbm2(x * 0.035, z * 0.035, 3));
      h += 20 * sstep(42, 85, d);
    }
  } else h += (fbm2(x * 0.09, z * 0.09, 3) - 0.5) * 1.1 * sstep(-6, -30, d);
  return h;
}
export function islandR(th) {
  return 30 + 4.5 * Math.sin(3 * th + 1.0) + 2.5 * Math.sin(5 * th + 2.2) + 1.5 * Math.sin(9 * th);
}
const islandTop = (x, z) => 10.5 + 3 * fbm2(x * 0.06 + 7, z * 0.06 + 3, 3) + 8 * Math.exp(-((x - ISLAND.x - 8) ** 2 + (z - ISLAND.z + 3) ** 2) / 110);
/**
 * Домик смотрителя на склоне холма под маяком: s — длина дома в метрах, ry — поворот (дверь смотрит на юго-запад,
 * к бухте), y — уровень пола. Склон там крутой, поэтому под дом в холме срезана ровная площадка: с одной стороны
 * она врезана в склон, с другой — подсыпана (pad — её полуразмеры вдоль и поперёк дома и ширина откоса).
 */
export const COTTAGE = { x: 21.5, z: -100, s: 8.5, ry: (2 * Math.PI) / 3, y: 0, pad: [5.4, 3.6, 2.4] };
COTTAGE.y = +(islandTop(COTTAGE.x, COTTAGE.z) + 0.6).toFixed(2);
const PAD_C = Math.cos(COTTAGE.ry);
const PAD_S = Math.sin(COTTAGE.ry);
/** Точка в осях домика: u — вдоль дома, v — поперёк (дверь на стороне −v). */
export const cottageUV = (x, z) => [(x - COTTAGE.x) * PAD_C - (z - COTTAGE.z) * PAD_S, (x - COTTAGE.x) * PAD_S + (z - COTTAGE.z) * PAD_C];
function islandH(x, z) {
  const dx = x - ISLAND.x;
  const dz = z - ISLAND.z;
  const r = Math.hypot(dx, dz);
  if (r > 64) return -99;
  const R = islandR(Math.atan2(dz, dx));
  let top = islandTop(x, z);
  if (Math.abs(x - COTTAGE.x) < 14 && Math.abs(z - COTTAGE.z) < 14) {
    const [u, v] = cottageUV(x, z);
    const d = Math.hypot(Math.max(Math.abs(u) - COTTAGE.pad[0], 0), Math.max(Math.abs(v) - COTTAGE.pad[1], 0));
    if (d < COTTAGE.pad[2]) top = lerp(top, COTTAGE.y, sstep(COTTAGE.pad[2], 0, d));
  }
  const c = sstep(R + 1.5, R - 4.5, r);
  const shelf = -0.9 - 13 * sstep(R, R + 24, r);
  return shelf * (1 - c) + top * Math.pow(c, 0.7);
}
export function capeDist(x, z) {
  const vx = CAPE.bx - CAPE.ax;
  const vz = CAPE.bz - CAPE.az;
  const t = clamp(((x - CAPE.ax) * vx + (z - CAPE.az) * vz) / (vx * vx + vz * vz), 0, 1);
  return Math.hypot(x - CAPE.ax - vx * t, z - CAPE.az - vz * t);
}
/** Расстояние до Пальмового острова в «радиусах»: 1 — кромка воды, около 2 — край отмели. */
export function palmR(x, z) {
  const dx = (x - PALM.x) / PALM.rx;
  const dz = (z - PALM.z) / PALM.rz;
  const q = Math.hypot(dx, dz);
  if (q > 4) return q;
  const a = Math.atan2(dz, dx);
  return q / (1 + 0.1 * Math.sin(3 * a + 0.7) + 0.06 * Math.sin(5 * a + 2));
}
function palmH(x, z) {
  const r = palmR(x, z);
  if (r > 3.4) return -99;
  // песчаный купол до 2,6 м; вокруг — бирюзовая отмель до трёх метров глубины, дальше склон в море
  if (r < 1) return 2.6 * Math.pow(1 - r * r, 0.85) + 0.3 * (fbm2(x * 0.08, z * 0.08, 2) - 0.5) * (1 - r);
  const lagoon = -0.04 - 3.1 * Math.pow(sstep(1, 2.15, r), 0.8) + 0.5 * (fbm2(x * 0.07 + 3, z * 0.07, 2) - 0.5) * sstep(1.1, 1.6, r);
  return lerp(lagoon, -14, sstep(2.1, 3.3, r));
}
function wreckH(x, z) {
  const r2 = (x - WRECK.x) ** 2 + (z - WRECK.z) ** 2;
  if (r2 > 4900) return -99;
  return -14 + 12.5 * Math.exp(-r2 / 380) + 0.8 * (fbm2(x * 0.12, z * 0.12, 2) - 0.5) * Math.exp(-r2 / 900);
}
function skerryH(x, z) {
  let h = -99;
  for (const s of SKERRIES) {
    const dx = x - s.x;
    const dz = z - s.z;
    const d2 = dx * dx + dz * dz;
    if (d2 > s.r * s.r * 9) continue;
    // отмель: в середине два с половиной метра, в двадцати метрах от неё — семь, дальше дно уходит на глубину моря
    h = Math.max(h, -14 + 11.6 * Math.exp(-d2 / (s.r * s.r * 1.1)) + 0.8 * (fbm2(x * 0.11 + 5, z * 0.11, 2) - 0.5) * Math.exp(-d2 / (s.r * s.r)));
    // под каждой скалой дно поднимается к самой воде: вокруг камня — мелкая кромка, на ней пена
    for (const [ox, oz, w] of s.rocks) {
      const q = ((dx - ox) ** 2 + (dz - oz) ** 2) / (w * w * 1.17);
      if (q < 3) h = Math.max(h, 1.2 * (1 - q));
    }
  }
  return h;
}
const EDGE_DEPTH = -9;
/**
 * У краёв подробного рельефа земля уходит под воду: большой остров можно обойти на лодке кругом.
 * Край — не прямоугольник, а скруглённый овал с неровной кромкой: с моря и на карте берег выглядит живым.
 * Возвращает «радиус»: меньше 0,76 — рельеф как есть, около 1 — край, дальше — открытое море.
 */
function edgeR(x, z) {
  const { x0, x1, z0, z1 } = BOUNDS;
  const u = Math.abs((x - (x0 + x1) / 2) / ((x1 - x0) / 2));
  const v = Math.abs((z - (z0 + z1) / 2) / ((z1 - z0) / 2));
  if (u < 0.55 && v < 0.55) return 0;
  return Math.pow(u ** 3.4 + v ** 3.4, 1 / 3.4) + 0.11 * (fbm2(x * 0.013 + 5, z * 0.013 + 9, 3) - 0.5);
}
export function groundH(x, z) {
  let h = bayH(x, z);
  const r = edgeR(x, z);
  if (r > 0.76) {
    // вокруг острова — отмель на девяти метрах, дальше дно плавно уходит на глубину открытого моря
    const shelf = lerp(-14, EDGE_DEPTH, sstep(1.32, 1.0, r));
    if (h > shelf) h = lerp(shelf, h, sstep(0.985, 0.76, r));
  }
  const hp = palmH(x, z);
  if (hp > h) h = hp;
  const hw = wreckH(x, z);
  if (hw > h) h = hw;
  const hk = skerryH(x, z);
  if (hk > h) h = hk;
  return h;
}
function bayH(x, z) {
  let h = mainH(x, z);
  const hi = islandH(x, z);
  if (hi > h) h = hi;
  const dr = (x - REEF.x) ** 2 + (z - REEF.z) ** 2;
  if (dr < 600) h = Math.max(h, -9 + 8.2 * Math.exp(-dr / 40));
  const dc = capeDist(x, z);
  if (dc < CAPE.r + 4) h = Math.max(h, -6 + 7.25 * sstep(CAPE.r + 3, CAPE.r - 0.8, dc));
  return h;
}

// водопады: две точки на обрыве острова, обращённые к причалу
export const FALLS = [Math.PI / 2 + 0.5, Math.PI / 2 - 0.42].map((th) => {
  const R = islandR(th);
  const nx = Math.cos(th);
  const nz = Math.sin(th);
  return { x: ISLAND.x + nx * (R - 0.6), z: ISLAND.z + nz * (R - 0.6), nx, nz, bx: ISLAND.x + nx * (R + 2.2), bz: ISLAND.z + nz * (R + 2.2), top: groundH(ISLAND.x + nx * (R - 5.5), ISLAND.z + nz * (R - 5.5)) };
});
export const LIGHTHOUSE = { x: ISLAND.x + 8, z: ISLAND.z - 3 };
// костёр на Пальмовом острове (его ставит places.js; здесь — чтобы звук знал, где он трещит)
export const CAMPFIRE = { x: 262.6, z: -187.4 };

// ── Маяк (этап 57): на остров можно подняться ──
// От мостков «Причала у маяка» по скале идёт деревянная лестница в два марша с площадкой посередине. С верхней
// площадки — тропа через остров к калитке двора и к двери маяка. Внутри башни — винтовая лестница: по ней игрок
// идёт сам, по пути (client/lighthouse.js); по галерее вокруг фонаря ходит как обычно. Здесь — числа и где по ним
// можно стоять; картинку строит client/lighthouse.js.
const LH_ROT = Math.atan2(-22 - LIGHTHOUSE.x, 0 - LIGHTHOUSE.z); // поворот башни (так её ставит scenery.js)
const TOWER_H = 17; // высота готовой модели башни, м (envmodels.js: TOWER.h)
const TOWER_Y = groundH(LIGHTHOUSE.x, LIGHTHOUSE.z) - 0.55; // её низ (envmodels.js: на 0,25 ниже запасной)
// Ось башни у модели сдвинута от середины её рамки на 0,012 высоты по оси x модели, дверь — со стороны −x
// (замеры: tools/dev — срезы модели и цвет текстуры у основания).
const TAX = LIGHTHOUSE.x + 0.012 * TOWER_H * Math.cos(LH_ROT);
const TAZ = LIGHTHOUSE.z - 0.012 * TOWER_H * Math.sin(LH_ROT);
const DOOR_NX = -Math.cos(LH_ROT);
const DOOR_NZ = Math.sin(LH_ROT);
// лестница: первый марш от мостков на север вдоль скалы, площадка, второй марш обратно на юг — над первым по высоте,
// рядом с ним; с верхней площадки мостик уходит на восток, на остров. x — края маршей, z — где они начинаются и кончаются.
const ST = { x1: [-8.3, -7.1], x2: [-6.8, -5.6], foot: -75.4, turn: -86.0, mid: -87.4, top: -77.6, topS: -76.2, end: -2.4, endZ: -76.9 };
const ST_TOP = groundH(ST.end, ST.endZ); // верхняя площадка — вровень с землёй, где она кончается
const ST_K = (ST_TOP - DECK_Y) / (ST.foot - ST.turn + (ST.top - ST.turn)); // подъём на метр пути (≈ 0,6 — 31°)
const ST_MID = DECK_Y + (ST.foot - ST.turn) * ST_K;
const IN = 0.18; // от перил до точки, где стоит игрок
/** Забор двора смотрителя (scenery.js ставит по нему столбики): эллипс, дуга a0…a1, n пролётов; gate — пролёт калитки. */
const FENCE = { x: LIGHTHOUSE.x - 5.2, z: LIGHTHOUSE.z + 2.4, rx: 14, rz: 10.8, a0: 0.3, a1: 4.15, n: 34, gate: 0 };
FENCE.gate = Math.floor(
  (Math.atan2((COTTAGE.z - Math.cos(COTTAGE.ry) * 9 - FENCE.z) / FENCE.rz, (COTTAGE.x - Math.sin(COTTAGE.ry) * 9 - FENCE.x) / FENCE.rx) - FENCE.a0) / ((FENCE.a1 - FENCE.a0) / FENCE.n)
);
const GATE_A = FENCE.a0 + (FENCE.gate + 0.5) * ((FENCE.a1 - FENCE.a0) / FENCE.n);
const EXIT_A = Math.atan2(-TAZ, -TAX); // на галерею выходят лицом к базе
export const LH = {
  place: 'lh', // запись в местах (shared/places.js)
  rot: LH_ROT,
  /** Башня: ось, низ модели, высота; ближе r к оси не подойти (каменный цоколь). */
  tower: { x: TAX, z: TAZ, y: TOWER_Y, h: TOWER_H, r: 4.3 },
  /** Дверь: точка на стене, наружу — (nx, nz); подходят к ней на 1,6 м. */
  door: { x: TAX + DOOR_NX * 2.72, z: TAZ + DOOR_NZ * 2.72, nx: DOOR_NX, nz: DOOR_NZ, y: groundH(TAX + DOOR_NX * 2.72, TAZ + DOOR_NZ * 2.72) },
  /** Галерея вокруг фонаря: пол (y) и кольцо, по которому ходят (r0…r1 от оси); a — где на неё выходят из фонаря. */
  gal: { y: TOWER_Y + 0.71 * TOWER_H, r0: 1.73, r1: 2.26, a: EXIT_A, x: TAX + Math.cos(EXIT_A) * 1.98, z: TAZ + Math.sin(EXIT_A) * 1.98 },
  /** Лестница по скале: края маршей, высоты площадок, подъём на метр. */
  stairs: { ...ST, y0: DECK_Y, yMid: ST_MID, yTop: ST_TOP, k: ST_K },
  /** Тропа: от верхней площадки лестницы к калитке и к двери маяка (по ней — дорожка на земле, деревья не растут). */
  route: [[ST.end, ST.endZ], [1.4, -79.8], [7.5, -86.5], [FENCE.x + Math.cos(GATE_A) * (FENCE.rx + 2.2), FENCE.z + Math.sin(GATE_A) * (FENCE.rz + 2.2)], [FENCE.x + Math.cos(GATE_A) * FENCE.rx, FENCE.z + Math.sin(GATE_A) * FENCE.rz], [FENCE.x + Math.cos(GATE_A) * (FENCE.rx - 1.8), FENCE.z + Math.sin(GATE_A) * (FENCE.rz - 1.8)], [12.6, -101.5], [14.6, -106.2], [19.4, -109.4], [24.5, -108.3], [TAX + DOOR_NX * 4.6, TAZ + DOOR_NZ * 4.6]],
  fence: FENCE,
  gateA: GATE_A
};
const LH_STEP = (FENCE.a1 - FENCE.a0) / FENCE.n;
/** Расстояние от точки до отрезка AB (в плане). */
function segDist(x, z, ax, az, bx, bz) {
  const vx = bx - ax;
  const vz = bz - az;
  const t = clamp(((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz), 0, 1);
  return Math.hypot(x - ax - vx * t, z - az - vz * t);
}
/**
 * Деревянная лестница по скале: высота, на которой стоит игрок (y), или null — точка не на ней. wood — доски (шаги
 * по дереву), flight — номер марша (1, 2; 0 — площадка).
 */
export function lhStairsAt(x, z) {
  const S = LH.stairs;
  // первый марш: от мостков (foot) на север до площадки
  // (низ заходит на мостки на 15 см: с мостков на ступень — без щели между ними)
  if (x > S.x1[0] + IN && x < S.x1[1] - IN && z <= S.foot + 0.15 && z >= S.turn) return S.y0 + Math.max(0, S.foot - z) * S.k;
  // площадка посередине
  if (x > S.x1[0] + IN && x < S.x2[1] - IN && z < S.turn && z > S.mid + IN) return S.yMid;
  // второй марш: от площадки на юг, к верхней площадке
  if (x > S.x2[0] + IN && x < S.x2[1] - IN && z >= S.turn && z <= S.top) return S.yMid + (z - S.turn) * S.k;
  // верхняя площадка и мостик на остров
  if (x > S.x2[0] + IN && x <= S.end && z > S.top && z < S.topS - IN) return S.yTop;
  return null;
}
/** На каменном цоколе маяка и на полу галереи: расстояние до оси башни. */
const towerR = (x, z) => Math.hypot(x - LH.tower.x, z - LH.tower.z);
/** Галерея вокруг фонаря: кольцо, по которому ходят (попасть на неё можно только изнутри башни). */
export const onGallery = (x, z) => {
  const r = towerR(x, z);
  return r > LH.gal.r0 && r < LH.gal.r1;
};
/** Можно ли ходить по острову с маяком: плато внутри кольца утёсов и тропа от лестницы; без преград. */
function islandWalk(x, z) {
  const dx = x - ISLAND.x;
  const dz = z - ISLAND.z;
  const r = Math.hypot(dx, dz);
  if (r > 44) return false;
  const nearStairs = segDist(x, z, LH.route[0][0], LH.route[0][1], LH.route[1][0], LH.route[1][1]) < 0.75;
  if (!nearStairs && (r > islandR(Math.atan2(dz, dx)) - 6.2 || groundH(x, z) < 9.5)) return false;
  // башня с цоколем, домик смотрителя, забор (кроме калитки)
  if (towerR(x, z) < LH.tower.r) return false;
  const [u, v] = cottageUV(x, z);
  if (Math.abs(u) < 0.46 * COTTAGE.s + 0.4 && v > -0.28 * COTTAGE.s - 0.4 && v < 0.32 * COTTAGE.s + 0.4) return false;
  const fu = (x - FENCE.x) / FENCE.rx;
  const fv = (z - FENCE.z) / FENCE.rz;
  const rho = Math.hypot(fu, fv);
  if (Math.abs(rho - 1) < 0.06) {
    let a = Math.atan2(fv, fu);
    while (a < FENCE.a0) a += Math.PI * 2;
    // насколько близко к столбикам и жердям в метрах
    const R = Math.hypot(FENCE.rx * Math.cos(a), FENCE.rz * Math.sin(a));
    if (a <= FENCE.a1 && Math.abs(rho - 1) * R < 0.3) {
      const g0 = FENCE.a0 + FENCE.gate * LH_STEP;
      const inGate = a > g0 + 0.2 / R && a < g0 + LH_STEP - 0.2 / R;
      if (!inGate) return false;
    }
  }
  return true;
}
/** Где на острове с маяком стоит игрок: лестница, галерея, земля острова. null — не здесь. */
function lhStandY(x, z) {
  if (x < -9 || x > 60 || z > -74 || z < -140) return null;
  const s = lhStairsAt(x, z);
  if (s !== null) return s;
  if (onGallery(x, z)) return LH.gal.y;
  return islandWalk(x, z) ? groundH(x, z) : null;
}
/** Под ногами доски лестницы (а не земля острова): шаги по дереву, без следов. */
export const onLhWood = (x, z) => lhStairsAt(x, z) !== null;

export function deckAt(x, z, m = 0) {
  for (const d of DECKS) if (x >= d.x0 + m && x <= d.x1 - m && z >= d.z0 + m && z <= d.z1 - m) return d;
  return null;
}
function deckDist(x, z) {
  let best = 99;
  for (const d of DECKS) {
    const dx = Math.max(d.x0 - x, 0, x - d.x1);
    const dz = Math.max(d.z0 - z, 0, z - d.z1);
    best = Math.min(best, Math.hypot(dx, dz));
  }
  return best;
}
export function standY(x, z) {
  if (deckAt(x, z, -0.05)) return DECK_Y;
  if (onRaft(x, z)) return WRECK_RAFT.y;
  const l = lhStandY(x, z);
  return l !== null ? l : groundH(x, z);
}
const EDGE = 0.1; // настолько не доходим до края настила
export const WADE = 0.62; // на такую глубину можно зайти в воду с берега
/** Точка на настилах: все четыре угла «подошвы» лежат хоть на каком-то из них — на стыках настилов щелей нет. */
function onDecks(x, z) {
  return !!(deckAt(x - EDGE, z - EDGE) && deckAt(x + EDGE, z - EDGE) && deckAt(x - EDGE, z + EDGE) && deckAt(x + EDGE, z + EDGE));
}
/** Преграды (прямоугольники и круги), внутри которых оказалась точка. Обычно ни одной — тогда null. */
export function blocksAt(x, z) {
  let out = null;
  for (const b of BOXES) if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) (out ||= []).push(b);
  for (const c of CIRCLES) if ((x - c.x) ** 2 + (z - c.z) ** 2 < c.r * c.r) (out ||= []).push(c);
  return out;
}
/** Можно ли стоять в точке. skip — преграды, которые не считаются (из них игрок как раз выходит). */
export function canStand(x, z, skip = null) {
  for (const b of BOXES) if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && !(skip && skip.includes(b))) return false;
  for (const c of CIRCLES) if ((x - c.x) ** 2 + (z - c.z) ** 2 < c.r * c.r && !(skip && skip.includes(c))) return false;
  if (onDecks(x, z)) return true;
  if (onRaft(x, z)) return true;
  // остров с маяком: лестница по скале, плато с тропой, галерея (этап 57)
  if (lhStandY(x, z) !== null) return true;
  // Пальмовый остров: весь песок и вода по колено вокруг
  if (palmR(x, z) < 1.5) return groundH(x, z) >= -WADE;
  if (x < -54 || x > 47 || z < -12.6) return false;
  if (groundH(x, z) < -WADE) return false;
  return z - shoreZ(x) < 13.5;
}

// ── лодка ──
/** Где можно причалить. x, z, yaw — как встаёт лодка; sx, sz, syaw — куда и лицом куда выходит рыбак. rent — здесь лодку берут и сдают. */
// Домашняя лодка стоит носом от пирса, на северо-восток: прямо по курсу — проход между головой пирса и рифом.
export const MOORINGS = [
  { id: 'home', name: 'Солнечная бухта', rent: true, x: 4.0, z: -12, yaw: -0.6, sx: 0.95, sz: -12, syaw: -Math.PI / 2 },
  { id: 'light', name: 'Причал у маяка', x: -17.5, z: -68.2, yaw: Math.PI / 2, sx: -17.5, sz: -70.7, syaw: Math.PI },
  { id: 'palm', name: 'Пальмовый остров', x: 211.5, z: -183.7, yaw: Math.PI / 2, sx: 211.5, sz: -186.2, syaw: Math.PI },
  // плот у затонувшего корабля (этап 62): лодка встаёт вдоль плота, рыбак выходит лицом к борту
  (() => {
    const [x, z] = wpt(-2.5, 8.15);
    return { id: 'wreck', name: 'Затонувший корабль', x, z, yaw: Math.atan2(-WA[0], -WA[1]), sx: WRECK_RAFT.x, sz: WRECK_RAFT.z, syaw: Math.atan2(WP[0], WP[1]) };
  })()
];
/** Прилавок будки проката на площадке у главного пирса: стоя перед ним, лодку тоже можно взять. */
export const RENT_DESK = { x: 2.3, z: -6.4, r: 2.0 };
/** Буйки в бухте. */
export const BUOYS = [[-12, -43], [15, -37], [45, -31], [-27, -12]];
/**
 * Вехи в открытом море — буи с огнём, по которым находят дорогу: к Пальмовому острову, к затонувшему кораблю,
 * к скалам на севере. Ночью огонь мигает.
 */
export const MARKS = [[150, -148], [196, -166], [-62, -158], [-108, -204], [62, -238]];
// во что лодка упирается помимо берега и причалов: риф, опоры арки, скалы в море, корабль, буйки и вехи
const SAIL_BLOCKS = [
  { x: REEF.x, z: REEF.z, r: 7.6 },
  ...ARCH_LEGS.map(([x, z]) => ({ x, z, r: ARCH.block })),
  ...[[98, -72, 7], [112, -40, 5], [90, -104, 6], [126, -98, 9], [-58, -96, 5], [-76, -122, 7], [140, -20, 5]].map(([x, z, s]) => ({ x, z, r: s * 1.25 })),
  ...SKERRIES.flatMap((s) => s.rocks.map(([ox, oz, w]) => ({ x: s.x + ox, z: s.z + oz, r: w * 1.15 }))),
  // корпус «Чайки» — четыре круга вдоль оси (прежний один большой не подпускал к борту), плот у борта
  ...[-4.5, -1.5, 1.5, 4.5].map((sa) => {
    const [x, z] = wpt(sa, 0.5);
    return { x, z, r: 4.3 };
  }),
  { x: WRECK_RAFT.x, z: WRECK_RAFT.z, r: 1.6 },
  ...[...BUOYS, ...MARKS].map(([x, z]) => ({ x, z, r: 1.2 }))
];
/** Может ли здесь быть лодка: глубина под килем, не причал, не скала. */
export function canSail(x, z) {
  if (x < WORLD.x0 || x > WORLD.x1 || z < WORLD.z0 || z > WORLD.z1) return false;
  if (groundH(x, z) > -0.6) return false;
  for (const d of DECKS) if (x > d.x0 - 0.7 && x < d.x1 + 0.7 && z > d.z0 - 0.7 && z < d.z1 + 0.7) return false;
  return !inRocks(x, z);
}
/** Камни в воде: риф, опоры арки, скалы в море, корабль, валуны у берегов. Лодке туда нельзя, рыбе там негде плавать. */
export function inRocks(x, z) {
  for (const c of SAIL_BLOCKS) if ((x - c.x) ** 2 + (z - c.z) ** 2 < c.r * c.r) return true;
  // камни у берега острова с маяком, на мысу и вдоль западного берега торчат дальше кромки воды
  const dx = x - ISLAND.x;
  const dz = z - ISLAND.z;
  const ri = Math.hypot(dx, dz);
  if (ri < 46 && ri - islandR(Math.atan2(dz, dx)) < 6.5) return true;
  if (capeDist(x, z) < CAPE.r + 3.6) return true;
  const dw = z - shoreZ(x);
  if (x < -60 && x > BOUNDS.x0 + 20 && dw > -7.5 && dw < 6) return true;
  return false;
}

/** Что за место в воде: глубина и зона ловли. null — не вода. */
export function spotAt(x, z) {
  const depth = -groundH(x, z);
  if (depth < 0.25) return null;
  const pier = deckDist(x, z) < 2.4;
  let zone;
  const fall = FALLS.some((f) => (x - f.bx) ** 2 + (z - f.bz) ** 2 < 100);
  const dx = x - ISLAND.x;
  const dz = z - ISLAND.z;
  if (Math.hypot(x - BACKWATER.x, z - BACKWATER.z) < BACKWATER.r && x < -25) zone = 'backwater';
  else if (fall) zone = 'falls';
  else if (Math.hypot(x - ARCH.x, z - ARCH.z) < 14) zone = 'arch';
  else if (Math.hypot(x - WRECK.x, z - WRECK.z) < WRECK.r) zone = 'wreck';
  else if (palmR(x, z) < 2.35) zone = 'lagoon';
  else if (Math.hypot(dx, dz) - islandR(Math.atan2(dz, dx)) < 13 || Math.hypot(x - REEF.x, z - REEF.z) < 9.5 || (capeDist(x, z) < CAPE.r + 7 && depth < 7)) zone = 'reef';
  else if (SKERRIES.some((s) => Math.hypot(x - s.x, z - s.z) < s.r * 0.85)) zone = 'reef'; // скалы в открытом море: у камней рифовая рыба
  else if (pier && depth < 3.8) zone = 'pier';
  else if (depth > 8 && Math.hypot(x - SEA.x, z - SEA.z) > SEA.r) zone = 'sea';
  else zone = depth < 2.5 ? 'shallow' : depth < 6 ? 'mid' : 'deep';
  return { depth, zone, pier };
}

// косяки рыбы: где они могут стоять (точка, зона для подписи на карте)
export const SCHOOL_HOMES = [
  [-8, -9], [9, -7], [13, -31], [-14, -39], [1, -45], [22, -23], [-39, 11], [8, -66], [33, -66], [60, -42], [14, -52], [-24, -19], [42, -27], [-33, 2], [-4, -33],
  // новые места: у корабля, в лагуне, в открытом море
  [-124, -224], [-146, -246], [228, -160], [246, -226], [150, -215], [60, -255], [-40, -205], [330, -120]
];
/**
 * Морские косяки: два косяка всегда стоят где-то в открытом море — над ними кружат чайки, по птицам их и находят.
 * Места — на просторе и у скал.
 */
export const SEA_HOMES = [
  [150, -215], [60, -255], [-40, -205], [330, -120], [250, -330], [-190, -330], [300, 96], [-284, -176],
  // у скал: рядом с отмелью, но на глубине
  [122, -332], [316, 2], [-240, -32]
];

/** Дорога дельфинов: точки замкнутой петли по глубокой воде, в стороне от островов, скал, корабля и вех. */
export const DOLPHIN_WAY = [
  [382, -40], [395, -150], [378, -262], [250, -345], [165, -300], [40, -285], [-60, -275], [-190, -335], [-290, -250], [-300, -140],
  [-225, -130], [-150, -150], [-85, -181], [-30, -212], [40, -205], [150, -213], [173, -157], [215, -95], [300, -70]
];

// части мира: что написать в углу экрана и чем место интересно рыбаку
export const AREAS = {
  bay: ['БУХТА', ''],
  light: ['ОСТРОВ С МАЯКОМ', 'Остров с маяком: у водопадов берут форель и лосось, а с причала — глубина: судак, скумбрия, скат'],
  palm: ['ПАЛЬМОВЫЙ ОСТРОВ', 'Пальмовый остров: в бирюзовой лагуне ходят дорада, кефаль и сарган'],
  wreck: ['ЗАТОНУВШИЙ КОРАБЛЬ', 'Затонувший корабль: морской окунь, угорь — а в трюме, говорят, живёт Старик'],
  sea: ['ОТКРЫТОЕ МОРЕ', 'Открытое море: скумбрия, тунец, а если повезёт — рыба-меч. Косяк ищите по чайкам: где кружит стая — там рыба'],
  // скалы в открытом море (SKERRIES)
  teeth: ['СКАЛЫ ЗУБЬЯ', 'Зубья: под скалами отмель — у камней держится рифовая рыба, а вокруг ходит морская'],
  gullrock: ['ЧАЯЧИЙ КАМЕНЬ', 'Чаячий камень: отмель на востоке — у камней рифовая рыба, вокруг морская'],
  westrocks: ['ЗАПАДНЫЕ КАМНИ', 'Западные камни: отмель у самого края моря — сюда редко кто доходит']
};
/** В какой части мира точка (ключ AREAS). */
export function areaAt(x, z) {
  if (palmR(x, z) < 2.6) return 'palm';
  if (Math.hypot(x - WRECK.x, z - WRECK.z) < WRECK.r + 14) return 'wreck';
  // остров с маяком и его причал
  if (Math.hypot(x - ISLAND.x, z - ISLAND.z) < 44 || (x > -24 && x < -2 && z > -82 && z < -62)) return 'light';
  for (const s of SKERRIES) if (Math.hypot(x - s.x, z - s.z) < s.r + 24) return s.id;
  return Math.hypot(x - SEA.x, z - SEA.z) > SEA.r ? 'sea' : 'bay';
}
