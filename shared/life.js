// Дела помимо рыбалки (этап 50), часть «а»: готовка улова на кухне базы и заказы жителей в телефоне.
// Правила общие для игры и проверок: что из чего готовится и сколько, какие силы даёт блюдо и надолго ли,
// какие заказы пришли сегодня, что за них платят и как их отдают.
import { FISH_BY_ID, fishOf, zonesOf } from './data.js';
import { BUFF, fishValue, hashStr, mulberry32, levelInfo } from './logic.js';
import { DEFAULT_LOC } from './locations.js';

export { BUFF };

/**
 * Блюда. at — где готовится: мангал (grill) или коптильня (smoke); sec — сколько, секунд; buffs — какие силы;
 * min — на сколько минут (настоящих); need — что нужно, для подсказки.
 */
export const DISHES = {
  grill: { name: 'Рыба на углях', at: 'grill', sec: 20, buffs: ['power'], min: 10, need: 'одна любая рыба' },
  ukha: { name: 'Уха', at: 'grill', sec: 30, buffs: ['luck'], min: 10, need: 'три рыбы до килограмма' },
  smoked: { name: 'Копчёная рыба', at: 'smoke', sec: 180, buffs: ['power', 'luck'], min: 15, need: 'рыба от двух килограммов' }
};
export const DISH_MAX = 5; // столько каждого блюда можно держать с собой
export const BUFF_CAP = 30; // силы копятся, но не дольше получаса вперёд

/** Какие рыбы из садка пойдут в блюдо: самые дешёвые подходящие (номера в садке) или null, если не хватает. */
export function cookPick(cooler, dish) {
  const d = DISHES[dish];
  if (!d || !Array.isArray(cooler)) return null;
  const ok = (c) => c && !c.junk && FISH_BY_ID[c.sp] && (dish === 'ukha' ? c.w <= 1 : dish === 'smoked' ? c.w >= 2 : true);
  const n = dish === 'ukha' ? 3 : 1;
  const list = cooler.map((c, i) => ({ c, i })).filter((e) => ok(e.c));
  if (list.length < n) return null;
  list.sort((a, b) => fishValue(a.c, null) - fishValue(b.c, null) || a.i - b.i);
  return list.slice(0, n).map((e) => e.i);
}
const kitchenOf = (p) => (p.kitchen && typeof p.kitchen === 'object' ? p.kitchen : (p.kitchen = {}));
const dishesOf = (p) => (p.dishes && typeof p.dishes === 'object' ? p.dishes : (p.dishes = {}));

/**
 * Поставить блюдо на мангал или в коптильню: рыба уходит из садка. → { ok, used: [рыбы], done — когда будет готово }
 * или { ok: false, error }.
 */
export function cook(p, dish, now) {
  const d = DISHES[dish];
  if (!d) return { ok: false, error: 'Такого блюда нет' };
  const K = kitchenOf(p);
  if (K[d.at]) return { ok: false, error: d.at === 'smoke' ? 'Коптильня занята' : 'Мангал занят' };
  if ((dishesOf(p)[dish] || 0) >= DISH_MAX) return { ok: false, error: `Больше ${DISH_MAX} не унести` };
  const idx = cookPick(p.cooler, dish);
  if (!idx) return { ok: false, error: `Нужна ${d.need}` };
  const used = idx.map((i) => p.cooler[i]);
  for (const i of [...idx].sort((a, b) => b - a)) p.cooler.splice(i, 1);
  K[d.at] = { dish, done: now + d.sec * 1000, sp: used[0].sp }; // sp — какая рыба лежит на решётке
  return { ok: true, used, done: K[d.at].done };
}
/** Что дошло к этому времени: блюдо со станции — в запас. → [ключи готовых блюд]. */
export function kitchenStep(p, now) {
  const K = kitchenOf(p);
  const ready = [];
  for (const at of ['grill', 'smoke']) {
    const j = K[at];
    if (!j || !DISHES[j.dish]) {
      K[at] = null;
      continue;
    }
    if (now < j.done) continue;
    const D = dishesOf(p);
    D[j.dish] = Math.min(DISH_MAX, (D[j.dish] || 0) + 1);
    K[at] = null;
    ready.push(j.dish);
  }
  return ready;
}
/** Силы блюда — тому, кто его съел (себе или другу, которого угостили): продлеваются, но не дальше получаса вперёд. */
export function feed(p, dish, now) {
  const d = DISHES[dish];
  if (!d) return false;
  const B = p.buffs && typeof p.buffs === 'object' ? p.buffs : (p.buffs = {});
  for (const k of d.buffs) B[k] = Math.min(now + BUFF_CAP * 60000, Math.max(B[k] || 0, now) + d.min * 60000);
  return true;
}
/** Съесть блюдо из запаса (или отдать другу — eat(p, dish, now, false)). → удалось ли. */
export function eat(p, dish, now, self = true) {
  const D = dishesOf(p);
  if (!DISHES[dish] || !(D[dish] > 0)) return false;
  D[dish] -= 1;
  if (self) feed(p, dish, now);
  return true;
}
/** Сколько ещё действует каждая сила, мс (0 — не действует). */
export function buffLeft(p, now) {
  const B = p.buffs || {};
  return { power: Math.max(0, (B.power || 0) - now), luck: Math.max(0, (B.luck || 0) - now) };
}

// ───── заказы жителей ─────
/** Кто пишет заказы на каждой локации: первый — житель, второй — скупщик рынка. */
export const ORDER_FROM = {
  bay: ['Дед Матвей', 'Скупщик'],
  lake: ['Лесник', 'Скупщик'],
  keys: ['Хозяйка кафе', 'Скупщик'],
  blue: ['Смотритель маяка', 'Скупщик'],
  cascade: ['Проводник', 'Скупщик'],
  mangrove: ['Хозяин хижины', 'Скупщик'],
  marina: ['Шеф ресторана', 'Скупщик']
};
/**
 * Два заказа на день: житель просит три рыбы попроще к ужину, скупщик — одну покрупнее от n кг. Платят вдвое против
 * рынка и дают опыт. day — номер дня (questDay), lvl — уровень игрока (растут вес и награда).
 */
export function makeOrders(day, loc = DEFAULT_LOC, lvl = 1) {
  const rng = mulberry32(hashStr(`orders:${loc}:${day}`));
  const here = fishOf(loc);
  const from = ORDER_FROM[loc] || ORDER_FROM[DEFAULT_LOC];
  const pick = (rars) => {
    const pool = here.filter((f) => rars.includes(f.rar) && !f.giant);
    return pool[Math.floor(rng() * pool.length)];
  };
  const out = [];
  const a = pick([0]);
  if (a) {
    const avg = a.w[0] + (a.w[1] - a.w[0]) * 0.28;
    const coins = Math.max(20, Math.round((3 * fishValue({ sp: a.id, w: avg }, null) * 2) / 5) * 5);
    out.push({ id: `${day}a`, from: from[0], sp: a.id, n: 3, minW: 0, coins, xp: 30 });
  }
  const b = pick(lvl >= 6 ? [1, 2] : [1]);
  if (b) {
    const minW = Math.round((b.w[0] + (b.w[1] - b.w[0]) * (0.18 + Math.min(0.22, lvl * 0.01))) * 10) / 10;
    const coins = Math.max(40, Math.round((fishValue({ sp: b.id, w: minW }, null) * 2.2) / 5) * 5);
    out.push({ id: `${day}b`, from: from[1], sp: b.id, n: 1, minW, coins, xp: 80 });
  }
  return out;
}
/** Текст заказа — сообщение в телефоне. */
export function orderText(o) {
  const f = FISH_BY_ID[o.sp];
  if (!f) return '';
  const w = o.minW ? ` от ${String(o.minW).replace('.', ',')} кг` : '';
  // название — как в журнале, без склонения: «бычок — 3 шт.» (как в заданиях дня)
  if (o.n > 1) return `К ужину нужна рыба: ${f.name.toLowerCase()} — ${o.n} шт. Заплачу ${o.coins}.`;
  return `Ресторан просит: ${f.name.toLowerCase()}${w}. Плачу ${o.coins} — вдвое против рынка.`;
}
/** Какие рыбы из садка подходят к заказу (номера), самые лёгкие из подходящих; null — не хватает. */
export function orderPick(cooler, o) {
  if (!Array.isArray(cooler)) return null;
  const list = cooler.map((c, i) => ({ c, i })).filter((e) => e.c && !e.c.junk && !e.c.cheat && e.c.sp === o.sp && e.c.w >= o.minW);
  if (list.length < o.n) return null;
  list.sort((a, b) => a.c.w - b.c.w || a.i - b.i);
  return list.slice(0, o.n).map((e) => e.i);
}
/** Заказы на сегодня: новый день — новые заказы. Возвращает p.orders ({ day, loc, list, done: [id] }). */
export function syncOrders(p, day, loc = DEFAULT_LOC) {
  const o = p.orders;
  if (o && typeof o === 'object' && o.day === day && o.loc === loc && Array.isArray(o.list) && Array.isArray(o.done)) return o;
  p.orders = { day, loc, list: makeOrders(day, loc, levelInfo(p.xp).lvl), done: o && o.day === day && Array.isArray(o.done) ? o.done.filter((id) => typeof id === 'string') : [] };
  return p.orders;
}
/** Отдать заказ: рыба из садка — заказчику, монеты и опыт — нам. → { ok, coins, xp } или { ok: false, error }. */
export function orderGive(p, id) {
  const O = p.orders;
  const o = O && Array.isArray(O.list) ? O.list.find((q) => q.id === id) : null;
  if (!o) return { ok: false, error: 'Такого заказа нет' };
  if (O.done.includes(id)) return { ok: false, error: 'Заказ уже отдан' };
  const idx = orderPick(p.cooler, o);
  if (!idx) return { ok: false, error: 'В садке нет такой рыбы' };
  for (const i of [...idx].sort((a, b) => b - a)) p.cooler.splice(i, 1);
  O.done.push(id);
  p.coins += o.coins;
  p.xp += o.xp;
  p.stats.orders = (p.stats.orders || 0) + 1;
  return { ok: true, coins: o.coins, xp: o.xp };
}
/** Можно ли рыбу этого вида вообще поймать здесь (для подсказки «где искать»). */
export const orderHere = (o, loc) => !!FISH_BY_ID[o.sp] && Object.keys(zonesOf(FISH_BY_ID[o.sp], loc)).length > 0;
