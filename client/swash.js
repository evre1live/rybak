// Накат волны на берег. Уровень воды у кромки «дышит»: волна быстро взбегает на песок, замирает и, ускоряясь, сходит,
// отступая чуть ниже среднего. Один и тот же ход — у воды (water.js: вода взбегает на песок, по краю — пена),
// у песка (surface.js: мокрая полоса, которая подсыхает до следующего наката) и в расчёте высоты воды (waveH).
// Все считают по часам мира — у всех игроков накат один и тот же.

export const SWASH_T = 8; // период наката, с
const UP = 0.3; // накат — первые 30 % периода, дальше откат
const LOW = 0.3; // откат уходит ниже среднего уровня на столько (в долях высоты наката)

// Фаза в точке: волны приходят вдоль берега не разом (соседний пляж в десяти метрах — на треть периода позже) и неровно.
const offset = (x, z) => x * 0.031 + z * 0.022 + 0.22 * Math.sin(x * 0.06 + z * 0.045) + 0.12 * Math.sin(z * 0.11 - x * 0.037);
const fract = (v) => v - Math.floor(v);
const hash = (n) => fract(Math.sin(n * 12.9898) * 43758.5453);
/** 0…1: подъём от нижней точки отката до верха наката в фазе ph. */
export const swashG = (ph) => (ph < UP ? Math.sin((ph / UP) * Math.PI * 0.5) : Math.cos(((ph - UP) / (1 - UP)) * Math.PI * 0.5));
/**
 * Уровень наката над средней водой, м: a — высота наката (sea.swash). Каждая волна своя: одна добегает на всю высоту,
 * другая на две трети.
 */
export function swashLevel(x, z, t, a) {
  const u = t / SWASH_T + offset(x, z);
  const kn = 0.65 + 0.35 * hash(Math.floor(u));
  return a * (-LOW + (1 + LOW) * kn * swashG(fract(u)));
}
/** Насколько точка у кромки: 1 — у самой воды и на песке, 0 — с глубины 0,8 м (sd — глубина, м; на суше — минус высота). */
export const swashNear = (sd) => {
  const t = Math.max(0, Math.min(1, (sd - 0.1) / 0.7));
  return 1 - t * t * (3 - 2 * t);
};

export const SWASH_GLSL = /* glsl */ `
uniform float uSwashA; // высота наката, м (ветер, гроза; в тихой заводи и на озере — едва-едва)
float swashU(vec2 p, float t) {
  return t / ${SWASH_T.toFixed(1)} + p.x * 0.031 + p.y * 0.022 + 0.22 * sin(p.x * 0.06 + p.y * 0.045) + 0.12 * sin(p.y * 0.11 - p.x * 0.037);
}
float swashKn(float u) { return 0.65 + 0.35 * fract(sin(floor(u) * 12.9898) * 43758.5453); }
float swashG(float ph) { return ph < ${UP.toFixed(2)} ? sin(ph / ${UP.toFixed(2)} * 1.5708) : cos((ph - ${UP.toFixed(2)}) / ${(1 - UP).toFixed(2)} * 1.5708); }
// уровень наката над средней водой, м (a — высота наката в этой точке)
float swashLevel(vec2 p, float t, float a) {
  float u = swashU(p, t);
  return a * (-${LOW.toFixed(2)} + ${(1 + LOW).toFixed(2)} * swashKn(u) * swashG(fract(u)));
}
// 1 — у самой воды и на песке, 0 — с глубины 0,8 м (sd — глубина, м; на суше — минус высота)
float swashNear(float sd) { return 1.0 - smoothstep(0.1, 0.8, sd); }
// идёт накат (1) или откат (0) — для пены: на накате вода несёт белую кромку, на откате пена рвётся в кружево
float swashRise(vec2 p, float t) { return 1.0 - smoothstep(${(UP - 0.06).toFixed(2)}, ${(UP + 0.08).toFixed(2)}, fract(swashU(p, t))); }
// Мокрота песка на высоте h над средней водой: под водой наката — 1; сошла вода — подсыхает, пока не придёт следующая.
// Ниже того, куда добегает каждая волна, песок не просыхает совсем.
float swashWet(vec2 p, float h, float t, float a) {
  a = max(a, 0.02);
  float u = swashU(p, t);
  float ph = fract(u);
  float kn = swashKn(u);
  float lv = a * (-${LOW.toFixed(2)} + ${(1 + LOW).toFixed(2)} * kn * swashG(ph));
  if (lv >= h) return 1.0;
  // когда вода сошла с этой высоты (в этой волне): на откате уровень — cos, обращаем его
  float x = (h / a + ${LOW.toFixed(2)}) / (${(1 + LOW).toFixed(2)} * kn);
  float damp = 0.55 * (1.0 - smoothstep(0.35, 1.0, (h / a + ${LOW.toFixed(2)}) / ${(1 + LOW).toFixed(2)}));
  if (x >= 1.0) return damp; // эта волна сюда не добежала
  float phH = ${UP.toFixed(2)} + ${(1 - UP).toFixed(2)} * acos(clamp(x, 0.0, 1.0)) / 1.5708;
  float since = fract(ph - phH) * ${SWASH_T.toFixed(1)};
  return max(exp(-since / 4.5), damp);
}
`;
