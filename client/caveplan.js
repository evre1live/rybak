// Пещера за Большим каскадом (этап 57): форма пустоты пещеры — ход, зал, окно за струёй и чаша заводи. Отдельно от
// картинки (cave.js), чтобы проверки могли спросить «здесь пусто или скала» без браузера.
import { CAVE, caveFloorAt } from './loc/cascade.js'; // пещера есть только в Водопадной чаше
import { fbm2, clamp } from './util.js';

const smin = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
function capsule(x, y, z, a, b, r) {
  const px = x - a[0];
  const py = y - a[1];
  const pz = z - a[2];
  const bx = b[0] - a[0];
  const by = b[1] - a[1];
  const bz = b[2] - a[2];
  const h = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz), 0, 1);
  return Math.hypot(px - bx * h, py - by * h, pz - bz * h) - r;
}
// Пещера целиком — внутри этой рамки (с запасом на неровность стен): дальше точку не считаем, это скала.
const BOX = { x0: -8.6, x1: 9.4, y0: -3.4, y1: 8.8, z0: -105, z1: -89.2 };
/**
 * Сколько до пустоты пещеры (меньше нуля — внутри): ход, зал, окно, чаша заводи; стены неровные (шум ±0,6 м).
 * Шум и пол дорогие — их считаем только у самой стены: дальше 1,3 м от формы знак уже не поменяется.
 */
export function caveSd(x, y, z) {
  if (x < BOX.x0 || x > BOX.x1 || y < BOX.y0 || y > BOX.y1 || z < BOX.z0 || z > BOX.z1) return 2;
  const p = CAVE.path;
  let d = 1e9;
  for (let i = 1; i < p.length; i++) d = Math.min(d, capsule(x, y, z, [p[i - 1][0], p[i - 1][2] + 1.15, p[i - 1][1]], [p[i][0], p[i][2] + 1.15, p[i][1]], 1.55));
  const H = CAVE.hall;
  const qx = (x - H.x) / 5.2;
  const qy = (y - H.y - 1.6) / 4.6;
  const qz = (z - H.z) / 4.4;
  const dh = (Math.hypot(qx, qy, qz) - 1) * 4.4;
  d = smin(d, dh, 1.6);
  const W = CAVE.window;
  d = smin(d, capsule(x, y, z, [W.x, W.y + 0.9, W.z - 0.8], [W.ox, W.oy, W.oz + 1.4], 0.95), 0.9);
  const P = CAVE.pool;
  const rp = Math.hypot(x - P.x, z - P.z);
  // далеко от стен и от чаши заводи — шум знак не поменяет
  if (d > 1.3 && rp > P.r + 1.0) return d;
  // неровность стен: два слоя шума — крупные выступы и мелкие бугры
  const n = fbm2(x * 0.45 + z * 0.21, y * 0.52 + 3.1, 3) - 0.5 + 0.6 * (fbm2(z * 0.9 + 7.3, y * 0.8 - x * 0.37, 2) - 0.5);
  d += n * 0.7;
  // пол — ровный (по нему ходят), кроме чаши заводи
  const fy = caveFloorAt(x, z);
  d = Math.max(d, fy - y);
  const dp = Math.max(rp - (P.r + 0.2 + n * 0.25), -(y + P.depth * 0.85), y - fy - 0.4);
  return Math.min(d, dp);
}

