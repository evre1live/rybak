// Вечер на базе (этап 50в): где что стоит — только числа (их берут и сцена, и проверки). База везде одна.
//  - костёр в жаровне и три чурбака вокруг — у кухни, в восточной части настила; к чурбаку прислонена гитара;
//  - мишень для дартса — на северной стене лавки, восточнее окна; черта для броска — в 2,37 м от мишени;
//  - стол для домино с двумя табуретами — в южной части настила, восточнее рынка.
import { SHOP } from './shopplan.js';

export const FIRE = { x: 1.45, z: 6.55, r: 0.42 };
/** Чурбаки вокруг жаровни: x, z. На первом стоит гитара. */
export const STUMPS = [[0.35, 6.3], [1.2, 7.65], [2.5, 7.1]];
/** Центр мишени (на высоте 1,73 м над настилом, как положено) — смотрит на север (−z). */
export const DART = { x: -7.66, y: 1.73, z: SHOP.z0 - 0.235 };
/** Черта для броска. */
export const OCHE = { x: DART.x, z: DART.z - 2.37 };
/** Стол для домино и табуреты по бокам (x ± 0.62). */
export const TABLE = { x: 0.0, z: 14.2 };

export const EVE_CIRCLES = [
  { x: FIRE.x, z: FIRE.z, r: FIRE.r + 0.12, eve: true },
  ...STUMPS.map(([x, z]) => ({ x, z, r: 0.26, eve: true })),
  { x: TABLE.x, z: TABLE.z, r: 0.5, eve: true },
  { x: TABLE.x - 0.62, z: TABLE.z, r: 0.22, eve: true },
  { x: TABLE.x + 0.62, z: TABLE.z, r: 0.22, eve: true }
];
/** У костра (можно взять гитару), у черты (дартс), у стола (домино). */
export const nearFire = (x, z) => Math.hypot(x - FIRE.x, z - FIRE.z) < 2.1;
export const nearOche = (x, z) => Math.abs(x - OCHE.x) < 1.0 && Math.abs(z - OCHE.z) < 0.9;
export const nearTable = (x, z) => Math.hypot(x - TABLE.x, z - TABLE.z) < 1.9;
