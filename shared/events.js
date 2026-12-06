// События по часам (этап 51). Раз в игровые сутки у каждой локации идёт косяк: одна обычная или необычная рыба
// полтора часа игры берёт в RUN_K раз чаще (shared/logic.js: speciesWeights, kit.run). Когда и какая — считается из
// зерна комнаты и номера суток, как погода: у всех в комнате косяк один и тот же, без сервера. Гроза на подходе видна
// из той же погоды (weatherAt: to и nextIn) — о ней говорит client/story.js.
import { fishOf, zonesOf, FISH_BY_ID, dayIndex, realAtHour } from './data.js';
import { mulberry32, hashStr, zoneWhere } from './logic.js';

/** Сколько часов игры идёт косяк. Игровой час днём — около 140 секунд, так что косяк — минуты три-четыре. */
export const RUN_HOURS = 1.5;
/** За сколько часов игры до начала о косяке говорят (ведущий радио, сообщение на экране). */
export const RUN_EARLY = 1;
/** Сверх обычных: ход тунца в Синем просторе — на Банке, только с лодки (так задумано в плане этапа 51). */
const RUN_EXTRA = { blue: ['zheltoper'] };
/** Какие рыбы ходят косяком: обычные и необычные, не гиганты, без большой глубины и не спят днём (и RUN_EXTRA). */
export function runFishOf(loc) {
  const extra = RUN_EXTRA[loc] || [];
  return fishOf(loc).filter((f) => extra.includes(f.id) || (f.rar <= 1 && !f.giant && !(f.minDepth > 6) && (f.time.day ?? 1) >= 0.6));
}
/** Косяк суток day на локации loc: { sp — вид, h0, h1 — с какого по какой час игры }; днём, с 7:00 до 18:00. */
export function fishRun(seed, loc, day) {
  const list = runFishOf(loc);
  if (!list.length) return null;
  const r = mulberry32(hashStr(`${seed}:run:${loc}:${day}`));
  const f = list[Math.floor(r() * list.length) % list.length];
  const h0 = 7 + Math.floor(r() * 19) / 2; // 7:00 … 16:00, через полчаса
  return { sp: f.id, h0, h1: h0 + RUN_HOURS };
}
/** Где косяк держится: самая «рыбная» для этой рыбы зона локации словами («у свай причала») или пусто. */
export function runWhere(sp, loc) {
  const f = FISH_BY_ID[sp];
  if (!f) return '';
  const zs = Object.entries(zonesOf(f, loc)).sort((a, b) => b[1] - a[1]);
  for (const [z] of zs) {
    const w = zoneWhere(z, loc);
    if (w) return w;
  }
  return '';
}
/**
 * Косяк в момент T (секунды комнаты) на локации: { sp, h0, h1, on — идёт ли, soon — скоро (за RUN_EARLY часов),
 * from, to — секунды комнаты, когда начнётся и кончится, day }; или null — ни сейчас, ни скоро.
 * startHour и share — часы локации (LOC.start, LOC.dayShare), как у clockHours.
 */
export function runAt(seed, loc, T, startHour = 8, share) {
  const dk = dayIndex(T, startHour, share);
  const r = fishRun(seed, loc, dk);
  if (!r) return null;
  const from = realAtHour(dk, r.h0, startHour, share);
  const to = realAtHour(dk, r.h1, startHour, share);
  const early = realAtHour(dk, r.h0 - RUN_EARLY, startHour, share);
  if (T >= to || T < early) return null;
  return { ...r, on: T >= from, soon: T < from, from, to, day: dk };
}
