// Рельеф локации этой страницы: высота земли и дна, причалы, зоны ловли, где можно ходить и плыть.
//
// Сам рельеф живёт в модулях локаций (loc/bay.js — Солнечная бухта, loc/lake.js — Сосновое озеро,
// loc/keys.js — Коралловые островки, loc/blue.js — Синий простор, loc/cascade.js — Водопадная чаша, loc/mangrove.js — Мангровая протока,
// loc/marina.js — Пальмовая марина); здесь выбирается
// тот, что нужен странице (loc/id.js: ?loc= в адресе), и отдаётся под общими именами. Остальной игре всё равно,
// какая локация: она спрашивает groundH, canStand, spotAt… Чего на локации нет (маяк, арка, Пальмовый остров),
// стоит далеко за краем мира, а что на ней есть из необязательного — сказано в HAS.
import * as bay from './loc/bay.js';
import * as lake from './loc/lake.js';
import * as keys from './loc/keys.js';
import * as blue from './loc/blue.js';
import * as cascade from './loc/cascade.js';
import * as mangrove from './loc/mangrove.js';
import * as marina from './loc/marina.js';
import { LOC_ID } from './loc/id.js';
import { SHOP_BLOCKS, isShackBox } from './shopplan.js';

const T = { bay, lake, keys, blue, cascade, mangrove, marina }[LOC_ID] || bay;
// В лавку можно зайти (shopplan.js): сплошную коробку лавки заменяют стены с проёмом двери и мебель зала.
// Подменяем в самом массиве локации — по нему считают и её canStand, и blocksAt.
{
  const i = T.BOXES.findIndex(isShackBox);
  if (i >= 0) T.BOXES.splice(i, 1, ...SHOP_BLOCKS.map((b) => ({ ...b })));
}

// Кухня базы (этап 50а, kitchen.js): в юго-восточном углу настила, между указателем и фонарём (бочка и бухта каната,
// что стояли там, переехали к ящикам у лавки). Мангал вдоль восточного края, лицом на запад (столик — к югу), коптильня —
// в самом углу, дверцей на запад. База везде одна, место везде одно. Сквозь них не пройти.
export const KITCHEN = { grill: [4.0, 6.45, Math.PI / 2], smoke: [4.95, 5.15, Math.PI / 2], r: 2.2 };
T.BOXES.push({ x0: 3.74, x1: 4.26, z0: 5.47, z1: 6.96, kitchen: true });
T.CIRCLES.push({ x: KITCHEN.smoke[0], z: KITCHEN.smoke[1], r: 0.5, kitchen: true });

export const HAS = T.HAS;
export const DECK_Y = T.DECK_Y;
export const ISLAND = T.ISLAND;
export const ARCH = T.ARCH;
export const ARCH_LEGS = T.ARCH_LEGS;
export const BACKWATER = T.BACKWATER;
export const REEF = T.REEF;
export const CAPE = T.CAPE;
export const MARKET = T.MARKET;
export const SPAWN = T.SPAWN;
export const BOUNDS = T.BOUNDS;
export const WORLD = T.WORLD;
export const PALM = T.PALM;
export const WRECK = T.WRECK;
/** Избушка на Сосновом озере и хижина на сваях в Мангровой протоке — места, куда можно зайти (этап 62). */
export const CABIN = T.CABIN || null;
export const HUT = T.HUT || null;
/** Находки в хижине Ирмы (loc/mangrove.js): где стоят тетрадь и банка. */
export const HUT_SPOTS = T.HUT_SPOTS || null;
/** Внутри хижины Ирмы (по ней ходят сами — стены настоящие): здесь не забрасывают. */
export const hutInside = T.hutInside || (() => false);
/** Плот у борта затонувшего «Чайки» (loc/bay.js): где стоят, чтобы спуститься в трюм, и куда выходят. */
export const WRECK_RAFT = T.WRECK_RAFT || null;
export const onRaft = T.onRaft || (() => false);
export const SEA = T.SEA;
export const MAP_VIEW = T.MAP_VIEW;
export const SKERRIES = T.SKERRIES;
export const DECKS = T.DECKS;
export const BOXES = T.BOXES;
export const CIRCLES = T.CIRCLES;
export const shoreZ = T.shoreZ;
export const islandR = T.islandR;
export const COTTAGE = T.COTTAGE;
export const cottageUV = T.cottageUV;
export const capeDist = T.capeDist;
export const palmR = T.palmR;
export const groundH = T.groundH;
export const FALLS = T.FALLS;
export const LIGHTHOUSE = T.LIGHTHOUSE;
export const CAMPFIRE = T.CAMPFIRE;
export const deckAt = T.deckAt;
export const standY = T.standY;
export const WADE = T.WADE;
export const blocksAt = T.blocksAt;
export const canStand = T.canStand;
export const MOORINGS = T.MOORINGS;
export const RENT_DESK = T.RENT_DESK;
export const BUOYS = T.BUOYS;
export const MARKS = T.MARKS;
/** Суда, что стоят на воде (траулер, ялики у причалов — critters.js): круги { x, z, r }, через них лодке не пройти. */
export const SAIL_EXTRA = [];
/** Где можно плыть без подвижных преград (SAIL_EXTRA): у всех игроков одинаково — для общих путей (регата). */
export const canSailBase = T.canSail;
export const canSail = (x, z) => T.canSail(x, z) && (!SAIL_EXTRA.length || !SAIL_EXTRA.some((c) => (x - c.x) ** 2 + (z - c.z) ** 2 < c.r * c.r));
export const inRocks = T.inRocks;
export const spotAt = T.spotAt;
export const SCHOOL_HOMES = T.SCHOOL_HOMES;
export const SEA_HOMES = T.SEA_HOMES;
/** Дорога дельфинов: замкнутая петля по открытому морю (на озере — за краем мира). */
export const DOLPHIN_WAY = T.DOLPHIN_WAY;
/** Где кружат чайки: [x, высота, z, радиус] — если у локации свои места (иначе — как в бухте). */
export const GULL_SPOTS = T.GULL_SPOTS || null;
/** Дорога китов: петля по океану (только у локаций, где киты есть). */
export const WHALE_WAY = T.WHALE_WAY || null;
/** Части мира: подписи в углу экрана (ключ → [название, что там ловится]) и в какой из них точка. */
/** Маяк в бухте (этап 57): лестница по скале, тропа, галерея — loc/bay.js. На других локациях его нет. */
export const LH = T.LH || null;
export const onGallery = T.onGallery || (() => false);
export const onLhWood = T.onLhWood || (() => false);
/** Пещера за водопадом в Водопадной чаше (этап 57) — loc/cascade.js. На других локациях её нет. */
export const CAVE = T.CAVE || null;
export const caveFloorAt = T.caveFloorAt || (() => 0);
export const AREAS = T.AREAS;
export const areaAt = T.areaAt;
