// Места, куда можно зайти (этап 57): маяк в бухте и пещера за Большим каскадом. В каждом — находки: вахтенный журнал,
// снимок с галереи, сундучок, тихая заводь в пещере. Здесь — что за места и находки, что записано в сохранении
// (когда пришёл впервые, что нашёл) и что дают находки. Без картинки: ею заняты client/lighthouse.js и client/cave.js.
import { recordFind } from './home.js';

/** Места: где (локация), как называется, какие в нём находки. */
export const PLACES = {
  lh: { loc: 'bay', name: 'Маяк', where: 'Солнечная бухта, остров с маяком', finds: ['log', 'photo'] },
  cave: { loc: 'cascade', name: 'Пещера за водопадом', where: 'Водопадная чаша, за Большим каскадом', finds: ['chest', 'pool'] }
};
/** Названия находок — для подсказок и телефона. */
export const FIND_NAMES = { log: 'вахтенный журнал', photo: 'снимок с галереи', chest: 'сундучок', pool: 'тихая заводь' };
/** Сундучок в пещере: монет — один раз (и сундучок встаёт на полку в домике, как пойманный). */
export const CAVE_CHEST_COINS = 2500;

/** Вахтенный журнал смотрителя маяка: что в нём записано. Последняя запись ведёт в пещеру за водопадом. */
export const LOG_TITLE = 'Вахтенный журнал маяка';
export const LOG_TEXT = [
  '3 августа. Ветер северо-западный, четыре балла. Огонь зажёг в 20:41, погасил на рассвете.',
  '5 августа. Штиль. Матвей опять рыбачил у моих мостков, вытащил окуня на кило и ругал чаек.',
  '9 августа. Туман. У Зубов на рассвете кипела вода — косяк шёл к северу.',
  '12 августа. Письмо от брата из Водопадной чаши. Пишет: за Большим каскадом, прямо за струёй, есть пещера. Вода там тихая, а рыба — каких он не видел. Будет отпуск — проверю.'
];
/** Записка в пещере — ответ на последнюю запись журнала. */
export const CAVE_NOTE = 'Кто дошёл сюда — значит, читал журнал на маяке. Брат так и не приехал. Сундучок — тебе, а заводь — нам обоим: у неё не торопись.';

export function newPlaces() {
  return {};
}
/** Подлатать из сохранения: только известные места и находки, числа — время (мс), когда найдено. */
export function fixPlaces(p) {
  const src = p.places && typeof p.places === 'object' && !Array.isArray(p.places) ? p.places : {};
  const out = {};
  for (const [id, P] of Object.entries(PLACES)) {
    const v = src[id];
    if (!v || typeof v !== 'object') continue;
    const o = {};
    for (const k of ['at', ...P.finds]) {
      const n = Math.round(Number(v[k]) || 0);
      if (n > 0) o[k] = n;
    }
    if (Object.keys(o).length) out[id] = o;
  }
  p.places = out;
  return p;
}
/**
 * Отметить: пришёл в место (what = 'at') или нашёл находку. Возвращает { fresh, coins } — впервые ли и сколько
 * монет дала находка (сундучок — один раз; его же — на полку в домике).
 */
export function markPlace(p, id, what = 'at', when = Date.now()) {
  const P = PLACES[id];
  if (!P || (what !== 'at' && !P.finds.includes(what))) return { fresh: false, coins: 0 };
  if (!p.places || typeof p.places !== 'object') p.places = {};
  const o = (p.places[id] ||= {});
  if (!o.at) o.at = when;
  if (what === 'at') return { fresh: o.at === when, coins: 0 };
  if (o[what]) return { fresh: false, coins: 0 };
  o[what] = when;
  let coins = 0;
  if (what === 'chest') {
    coins = CAVE_CHEST_COINS;
    p.coins += coins;
    recordFind(p, 'chest');
  }
  return { fresh: true, coins };
}
/** Сколько находок найдено и сколько их всего (для телефона). */
export function placesCount(p) {
  let got = 0;
  let all = 0;
  for (const [id, P] of Object.entries(PLACES)) {
    all += P.finds.length;
    const o = p.places && p.places[id];
    if (o) for (const k of P.finds) if (o[k]) got++;
  }
  return { got, all };
}
