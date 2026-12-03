// Продавец в зале лавки (vendor.js): куда встать у витрины, что показать покупателю и что о вещи сказать. Здесь
// только числа и слова, без сцены — их проверяют модульные тесты (test/vendor.test.js).
import { ITEMS, fmtCoins } from '../shared/data.js';
import { owns, priceOf } from '../shared/logic.js';
import { HALL, FLOOR, VDOOR, VENDOR_SPOT } from './shopplan.js';

/** Середина служебной двери по z. */
export const DOOR_Z = (VDOOR.z0 + VDOOR.z1) / 2;
/** Путь через служебную дверь: у двери в закутке, сразу за ней в зале, шаг в зал. */
export const DOOR_NOOK = { x: VENDOR_SPOT.x - 0.08, z: DOOR_Z };
export const DOOR_HALL = { x: HALL.x1 - 0.68, z: DOOR_Z };
export const HUB = { x: HALL.x1 - 1.2, z: DOOR_Z };
/** Продавец по эту сторону перегородки — в зале. */
export const hallSide = (x) => x < HALL.x1 - 0.05;

/**
 * Витрина вещи по её месту (c — середина места): куда она смотрит (n — нормаль в зал) и на какой линии перед ней
 * встать (line: z — для севера и юга, x — для запада и востока). Линии — в полушаге от витрины: рука дотянется.
 */
export function faceOf(x, z) {
  if (z < 11.3) return { nx: 0, nz: 1, line: 11.42 }; // прилавок и полки над ним (север)
  if (x > -9.3) return { nx: -1, nz: 0, line: -9.72 }; // перегородка: шкаф, бочка, холодильник, лодка (восток)
  if (x < -12.3 && z < 14.7) return { nx: 1, nz: 0, line: -12.08 }; // щит с приманками и поплавками, полка садков (запад)
  return { nx: 0, nz: -1, line: 14.45 }; // стойка с удочками (юг)
}

/**
 * Вещь на открытой витрине продавец берёт в руки: удочки, приманки, поплавки, садки, леску, эхолоты, фонарь,
 * подсачеки и багор. За стеклом (катушки и крючки в прилавке, банки в шкафу, наживка в холодильнике), лодку на
 * холодильнике и пояс над бочкой — показывает рукой.
 */
export function takes(id) {
  const it = ITEMS[id];
  if (!it) return false;
  if (it.cat === 'extra') return id !== 'boat' && id !== 'belt';
  return it.cat === 'rod' || it.cat === 'lure' || it.cat === 'float' || it.cat === 'bag' || it.cat === 'line';
}

/** Направление «лицом к точке»: поворот y, при котором персонаж смотрит из (x, z) на (tx, tz). */
export const yawTo = (x, z, tx, tz) => Math.atan2(tx - x, tz - z);

const segDist = (px, pz, ax, az, bx, bz) => {
  const dx = bx - ax;
  const dz = bz - az;
  const L = dx * dx + dz * dz || 1e-9;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / L));
  return Math.hypot(px - ax - dx * t, pz - az - dz * t);
};
const clampFloor = (x, z) => ({ x: Math.max(FLOOR.x0, Math.min(FLOOR.x1, x)), z: Math.max(FLOOR.z0, Math.min(FLOOR.z1, z)) });

/**
 * Где встать, чтобы показать вещь (c — середина её места): на линии перед витриной, на шаг в сторону — чтобы вещь была
 * под левой рукой (берёт её левой), а показывая рукой — под правой. me — покупатель: его взгляд на вещь не загораживать;
 * people — где стоят игроки: в них не встаём. → { x, z, yaw } (yaw — лицом к вещи).
 */
export function standFor(c, take, me, people = []) {
  const f = faceOf(c.x, c.z);
  // вдоль линии: смотришь на витрину (против нормали) — справа от вещи стоять, чтобы она была под левой рукой
  const rx = f.nz;
  const rz = -f.nx;
  const pref = take ? 0.3 : -0.32;
  const onLine = f.nx ? { x: f.line, z: c.z } : { x: c.x, z: f.line };
  let best = null;
  let bs = Infinity;
  for (const s of [pref, -pref, pref * 1.9, -pref * 1.9, 0]) {
    const p = clampFloor(onLine.x + rx * s, onLine.z + rz * s);
    if (f.nz > 0) p.z = f.line; // у прилавка — вплотную, за линией свободного пола
    if (f.nz < 0) p.z = f.line;
    if (f.nx < 0) p.x = f.line;
    if (f.nx > 0) p.x = f.line;
    let sc = Math.abs(s - pref) * 2;
    for (const q of people) {
      const d = Math.hypot(q.x - p.x, q.z - p.z);
      if (d < 0.75) sc += 20;
      else if (d < 1.05) sc += 3;
    }
    if (me && segDist(p.x, p.z, me.x, me.z, c.x, c.z) < 0.4) sc += 2.5; // загородил бы вещь
    sc += Math.max(0, Math.hypot(p.x - c.x, p.z - c.z) - 0.75) * 3; // рука не дотянется
    if (sc < bs) {
      bs = sc;
      best = p;
    }
  }
  best.yaw = yawTo(best.x, best.z, c.x, c.z);
  return best;
}

/**
 * Что показать, если покупатель ни на что не засмотрелся: то, чего у него нет, лучше того, что стоит сейчас, и по
 * карману (дороже — тоже, но реже), поближе к нему и на глазах. slots — места вещей в зале ({ id, c }); me — где
 * покупатель и куда смотрит ({ x, z, fx, fz }); recent — что уже показывал.
 */
export function pickItem(slots, p, me, recent = [], rnd = Math.random) {
  let best = null;
  let bs = -Infinity;
  for (const s of slots) {
    const id = s.id;
    const it = ITEMS[id];
    if (!it || id === 'bread' || recent.includes(id)) continue;
    if (!it.count && owns(p, id)) continue;
    const price = priceOf(id);
    let sc = 0;
    if (price <= p.coins) sc += 2;
    else if (price > p.coins * 4 + 500) sc -= 1.5;
    const cur = it.slot && p.equip ? ITEMS[p.equip[it.slot]] : null;
    if (cur && cur.cat === it.cat && priceOf(cur.id) < price) sc += 1; // лучше того, что сейчас в руках
    if (it.cat === 'tackle' || it.cat === 'beast') sc -= 0.6; // наживку покупают и так
    const dx = s.c.x - me.x;
    const dz = s.c.z - me.z;
    const d = Math.hypot(dx, dz);
    sc -= d * 0.35;
    if (me.fx !== undefined && (dx * me.fx + dz * me.fz) / Math.max(0.01, d) > 0.5) sc += 1; // на глазах
    sc += rnd() * 0.9;
    if (sc > bs) {
      bs = sc;
      best = s;
    }
  }
  return best;
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** «1 монета», «3 монеты», «12 монет». */
export function coinsWord(n) {
  const a = Math.abs(Math.round(n)) % 100;
  const b = a % 10;
  if (a > 10 && a < 20) return 'монет';
  if (b === 1) return 'монета';
  if (b >= 2 && b <= 4) return 'монеты';
  return 'монет';
}
const pick = (a, k) => a[((k % a.length) + a.length) % a.length];

/**
 * Что сказать о вещи: три коротких реплики (облачко над головой, по очереди) — что это, чем хороша (описание из
 * магазина) и почём. looked — покупатель сам на неё засмотрелся; k — какая из похожих фраз (чтобы не повторяться).
 * Текст — для облачка (HTML): название жирным.
 */
export function pitch(id, p, looked, k = 0) {
  const it = ITEMS[id];
  const nm = `<b>${esc(it.name)}</b>`;
  const out = [];
  out.push(
    looked
      ? pick([`Приглянулось? Это ${nm}.`, `Глаз намётан! Это ${nm}.`, `Хороший выбор — ${nm}.`], k)
      : pick([`Гляди-ка: ${nm}.`, `Вот, смотри: ${nm}.`, `Рекомендую — ${nm}.`, `А это видел? ${nm}.`], k)
  );
  out.push(esc(it.desc));
  const price = priceOf(id);
  if (id === 'bread' || price <= 0) out.push('Даром — бери сколько надо.');
  else if (!it.count && owns(p, id)) out.push(pick(['Это у тебя уже есть.', 'Это у тебя уже есть — с ним не прогадаешь.'], k));
  else {
    const pr = `${fmtCoins(price)} ${coinsWord(price)}`;
    const ok = price <= p.coins;
    if (it.cat === 'tackle' && it.pack > 1) out.push(`${it.pack} штук — ${pr}.${ok ? ' Бери!' : ' Подкопишь — заходи.'}`);
    else if (ok) out.push(pick([`${pr} — тебе по карману.`, `${pr}. Бери, не пожалеешь!`, `Всего ${pr}.`], k));
    else out.push(pick([`${pr}. Подкопишь — заходи.`, `${pr}. Половишь ещё — и по карману будет.`], k));
  }
  return out;
}
/** Сколько держать реплику в облачке, с: по длине текста. */
export const sayDur = (s) => Math.max(2.1, Math.min(5.5, 0.9 + String(s).replace(/<[^>]+>/g, '').length * 0.055));

/** Вышел в зал — здоровается (так же звучит запись vendor-<локация>-hi-0). */
export const HELLO = 'Добро пожаловать! Заходи, погляди товар.';
/** Постоял без дела рядом с покупателем. */
export const IDLE_SAY = ['Если что приглянется — спрашивай.', 'Смотри, не торопись.', 'Всё свежее, с завоза.'];
/** Покупатель открыл рынок у окна прилавка — продавец спешит туда. */
export const BACK_SAY = 'Иду, иду!';
/** Купили то, что он показывал. */
export const BOUGHT_SAY = ['Отличная покупка!', 'Носи на здоровье!', 'С обновкой!'];

/**
 * Путь из a в b ({ x, z }): через служебную дверь, если они по разные стороны перегородки. Последняя точка — b.
 */
export function route(a, b) {
  const ah = hallSide(a.x);
  const bh = hallSide(b.x);
  const out = [];
  if (!ah && bh) out.push(DOOR_NOOK, DOOR_HALL, HUB);
  else if (ah && !bh) {
    if (Math.hypot(a.x - HUB.x, a.z - HUB.z) > 0.3) out.push(HUB);
    out.push(DOOR_HALL, DOOR_NOOK);
  }
  const l = out[out.length - 1];
  if (!l || Math.hypot(l.x - b.x, l.z - b.z) > 0.05) out.push(b);
  return out.map((q) => ({ x: q.x, z: q.z }));
}

/**
 * Где подождать покупателя в зале: не вплотную и не на проходе, лицом к нему. near — где продавец сейчас.
 */
const WAIT_SPOTS = [
  { x: -9.95, z: 12.2 },
  { x: -9.95, z: 13.6 },
  { x: -10.6, z: 11.75 },
  { x: -11.5, z: 12.1 },
  { x: -11.5, z: 13.8 },
  { x: -10.6, z: 14.15 }
];
export function waitSpot(me, near, people = []) {
  let best = WAIT_SPOTS[0];
  let bs = Infinity;
  for (const s of WAIT_SPOTS) {
    const d = Math.hypot(s.x - me.x, s.z - me.z);
    let sc = Math.abs(d - 1.7) + Math.hypot(s.x - near.x, s.z - near.z) * 0.25;
    for (const q of people) if (Math.hypot(q.x - s.x, q.z - s.z) < 0.9) sc += 10;
    if (sc < bs) {
      bs = sc;
      best = s;
    }
  }
  return { x: best.x, z: best.z };
}
