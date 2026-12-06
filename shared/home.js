// Свой домик и своя лодка (этап 50б): цены, краски, флаги, аквариум, находки. Только данные и правила — без картинки.
// Ими пользуются игра (client/house.js, client/boat.js, client/ui.js) и проверки; сервер чистит отсюда то, что игрок
// показывает друзьям (homeCard → cleanHomeCard).
import { FISH_BY_ID, JUNK_BY_ID } from './data.js';

const ownsBoat = (p) => !!(p.owned && p.owned.boat);

/** Цены, монет. Покраска и флаг — за каждую смену; имя на борту — бесплатно. */
export const HOME_PRICE = { house: 150000, aqua: 50000, paint: 8000, flag: 5000 };
/** Сколько рыбок живёт в аквариуме и какая рыба в него помещается (кг). */
export const TANK_MAX = 8;
export const TANK_W = 0.6;
/** Сколько находок помещается на полке: бутылок и сундучков (остальные — в счёте). */
export const SHELF_BOTTLES = 6;
export const SHELF_CHESTS = 3;
/** Имя лодки: до 14 знаков. */
export const BOAT_NAME_MAX = 14;

/** Краски борта: id, название, цвет. Первая — «как с завода» (краски нет). */
export const PAINTS = [
  { id: 'none', name: 'Как с завода', c: null },
  { id: 'navy', name: 'Морская синь', c: '#1f4e8c' },
  { id: 'red', name: 'Алая', c: '#c0392b' },
  { id: 'green', name: 'Изумрудная', c: '#1e7a52' },
  { id: 'sun', name: 'Солнечная', c: '#efb21e' },
  { id: 'teal', name: 'Бирюзовая', c: '#159e9a' },
  { id: 'orange', name: 'Оранжевая', c: '#ec6f1c' },
  { id: 'white', name: 'Белоснежная', c: '#f3f1ea' },
  { id: 'graphite', name: 'Графитовая', c: '#2e333b' }
];
export const PAINT_BY_ID = Object.fromEntries(PAINTS.map((p) => [p.id, p]));
/** Флаги на носу: рисунок полотнища строит client/flags.js (makeBoatFlag). Первый — прежний вымпел, он бесплатный. */
export const FLAGS = [
  { id: 'pennant', name: 'Вымпел вашего цвета' },
  { id: 'cross', name: 'Северный крест' },
  { id: 'saltire', name: 'Косой крест' },
  { id: 'check', name: 'Сигнальная шашечка' },
  { id: 'fish', name: 'Рыба' },
  { id: 'anchor', name: 'Якорь' },
  { id: 'pirate', name: 'Весёлый Роджер' }
];
export const FLAG_BY_ID = Object.fromEntries(FLAGS.map((f) => [f.id, f]));

/** Профиль: поля этапа 50б. Старые сохранения получают их в fixProfile (logic.js). */
export function newHome() {
  return { house: 0, aqua: 0, tank: [], finds: { bottle: 0, chest: 0 } };
}
export function newBoatLook() {
  return { paint: 'none', flag: 'pennant', name: '' };
}
/** Имя лодки: буквы, цифры, пробел, дефис, кавычки и точка; лишнее убирается. */
export function cleanBoatName(s) {
  return String(s == null ? '' : s)
    .replace(/[^0-9A-Za-zА-Яа-яЁё «»"'.\-]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, BOAT_NAME_MAX);
}
/** Подлатать поля из сохранения: только известные значения и разумные числа. */
export function fixHome(p) {
  const d = newHome();
  const h = p.home && typeof p.home === 'object' && !Array.isArray(p.home) ? p.home : {};
  const out = { house: h.house ? 1 : 0, aqua: h.aqua && h.house ? 1 : 0, tank: [], finds: { bottle: 0, chest: 0 } };
  if (Array.isArray(h.tank)) for (const f of h.tank) if (f && FISH_BY_ID[f.sp] && f.w > 0 && f.w <= TANK_W && out.tank.length < TANK_MAX) out.tank.push({ sp: f.sp, w: Math.round(f.w * 1000) / 1000 });
  const fd = h.finds && typeof h.finds === 'object' ? h.finds : d.finds;
  for (const k of ['bottle', 'chest']) out.finds[k] = Math.max(0, Math.min(1e6, Math.round(Number(fd[k]) || 0)));
  p.home = out;
  const b = p.boatLook && typeof p.boatLook === 'object' ? p.boatLook : {};
  p.boatLook = { paint: PAINT_BY_ID[b.paint] ? b.paint : 'none', flag: FLAG_BY_ID[b.flag] ? b.flag : 'pennant', name: cleanBoatName(b.name) };
}

export function buyHouse(p) {
  if (p.home.house) return { ok: false, error: 'Домик уже ваш' };
  if (p.coins < HOME_PRICE.house) return { ok: false, error: `Не хватает ${HOME_PRICE.house - p.coins} монет` };
  p.coins -= HOME_PRICE.house;
  p.home.house = 1;
  return { ok: true, price: HOME_PRICE.house };
}
export function buyAqua(p) {
  if (!p.home.house) return { ok: false, error: 'Сначала нужен домик' };
  if (p.home.aqua) return { ok: false, error: 'Аквариум уже стоит' };
  if (p.coins < HOME_PRICE.aqua) return { ok: false, error: `Не хватает ${HOME_PRICE.aqua - p.coins} монет` };
  p.coins -= HOME_PRICE.aqua;
  p.home.aqua = 1;
  return { ok: true, price: HOME_PRICE.aqua };
}
/** Мелочь из садка, которую можно пустить в аквариум: индексы садка. */
export function tankable(p) {
  const out = [];
  p.cooler.forEach((c, i) => {
    if (c && !c.junk && FISH_BY_ID[c.sp] && c.w <= TANK_W) out.push(i);
  });
  return out;
}
/** Пустить рыбку из садка (index) в аквариум. */
export function tankAdd(p, index) {
  if (!p.home.aqua) return { ok: false, error: 'Аквариума ещё нет' };
  if (p.home.tank.length >= TANK_MAX) return { ok: false, error: `В аквариуме уже ${TANK_MAX} рыбок — одну можно отпустить` };
  const c = p.cooler[index];
  if (!c || c.junk || !FISH_BY_ID[c.sp]) return { ok: false, error: 'Такой рыбы в садке нет' };
  if (c.w > TANK_W) return { ok: false, error: 'Слишком крупная для аквариума' };
  p.cooler.splice(index, 1);
  p.home.tank.push({ sp: c.sp, w: c.w });
  return { ok: true, sp: c.sp };
}
/** Отпустить рыбку из аквариума (в море за окном). */
export function tankRelease(p, index) {
  const f = p.home.tank[index];
  if (!f) return { ok: false, error: 'Этой рыбки уже нет' };
  p.home.tank.splice(index, 1);
  return { ok: true, sp: f.sp };
}
/** Находка: бутылка с запиской или сундучок (хлам с крючка). Возвращает номер находки этого вида — для записки. */
export function recordFind(p, id) {
  if (id !== 'bottle' && id !== 'chest') return 0;
  p.home.finds[id] = (p.home.finds[id] || 0) + 1;
  return p.home.finds[id];
}

/** Сколько стоит выбранный вид лодки против нынешнего: краска и флаг — за смену (вернуть вымпел и снять краску — бесплатно). */
export function boatLookPrice(p, look) {
  const cur = p.boatLook;
  let sum = 0;
  if (look.paint !== cur.paint && look.paint !== 'none') sum += HOME_PRICE.paint;
  if (look.flag !== cur.flag && look.flag !== 'pennant') sum += HOME_PRICE.flag;
  return sum;
}
export function setBoatLook(p, look) {
  if (!ownsBoat(p)) return { ok: false, error: 'Сначала купите свою лодку (лавка, «Разное»)' };
  const next = { paint: PAINT_BY_ID[look.paint] ? look.paint : p.boatLook.paint, flag: FLAG_BY_ID[look.flag] ? look.flag : p.boatLook.flag, name: cleanBoatName(look.name) };
  const price = boatLookPrice(p, next);
  if (p.coins < price) return { ok: false, error: `Не хватает ${price - p.coins} монет` };
  p.coins -= price;
  p.boatLook = next;
  return { ok: true, price };
}

/**
 * Что из дома видят друзья (уходит в карточке игрока): рекорд на щите, кубки, медали, рыбки в аквариуме, находки.
 * Нет домика — null.
 */
export function homeCard(p, best) {
  if (!p.home || !p.home.house) return null;
  return {
    b: best ? [best.sp, Math.round(best.w * 1000) / 1000] : null,
    cu: Math.min(99, p.stats.tours || 0),
    md: Math.min(99, p.stats.medals || 0),
    aq: p.home.aqua ? p.home.tank.map((f) => f.sp) : null,
    fd: [p.home.finds.bottle || 0, p.home.finds.chest || 0]
  };
}
/** Вид лодки в карточке: краска, флаг, имя. */
export function boatCard(p) {
  if (!ownsBoat(p)) return null;
  return { p: p.boatLook.paint, f: p.boatLook.flag, n: p.boatLook.name };
}
/** Сервер: карточка дома от игрока — только известные поля и разумные значения. */
export function cleanHomeCard(h) {
  if (!h || typeof h !== 'object') return null;
  const num = (v, max) => Math.max(0, Math.min(max, Math.round(Number(v) || 0)));
  const b = Array.isArray(h.b) && FISH_BY_ID[h.b[0]] && Number(h.b[1]) > 0 ? [h.b[0], Math.min(9999, Math.round(Number(h.b[1]) * 1000) / 1000)] : null;
  const aq = Array.isArray(h.aq) ? h.aq.filter((s) => FISH_BY_ID[s]).slice(0, TANK_MAX) : null;
  const fd = Array.isArray(h.fd) ? [num(h.fd[0], 1e6), num(h.fd[1], 1e6)] : [0, 0];
  return { b, cu: num(h.cu, 99), md: num(h.md, 99), aq, fd };
}
export function cleanBoatCard(b) {
  if (!b || typeof b !== 'object') return null;
  return { p: PAINT_BY_ID[b.p] ? b.p : 'none', f: FLAG_BY_ID[b.f] ? b.f : 'pennant', n: cleanBoatName(b.n) };
}
/** Хлам, который считается находкой. */
export const isFind = (id) => id === 'bottle' || id === 'chest';
export { JUNK_BY_ID };
