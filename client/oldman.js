// Дед Матвей (этап 46) — без графики: где он бывает, его распорядок по часам игры, реплики и заходы рыбалки из часов
// комнаты. Отдельно от locals.js, чтобы проверять это без браузера (test/locals.test.js).
import { rollFish, biteDelay, kitStats, newProfile, mulberry32, hashStr } from '../shared/logic.js';
import { FISH_BY_ID, clockHours } from '../shared/data.js';
import { LOC } from './loc/id.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** Где дед бывает: точки на настилах базы (у бухты; у других локаций база та же, но деда пока нет). */
export const NODES = {
  home: [-2, 26], // тропа за площадкой: отсюда приходит и сюда уходит
  gate: [-2, 16.5], // край площадки со стороны суши
  deckN: [0, 4.6], // площадка у начала пирса
  mid: [-4, 9.6], // площадка у рынка
  // прилавок рынка с 3 декабря стоит снаружи окна (x −7,39…−6,61): дед стоит перед ним, а не в нём; подходит
  // с севера, между столбом навеса и углом прилавка (напрямик от «mid» шёл бы сквозь столб)
  vendN: [-6.1, 10.55],
  vend: [-6.3, 11.5], // перед прилавком скупщика
  shel: [-6.3, 15.05], // под навесом рынка (по прямой от прилавка — не задевая его угол)
  sit: [-0.95, -12], // край пирса: здесь сидит вечером
  pierN: [0, -21.6], // конец длинного пирса
  spot: [-5.0, -26.0], // западный угол головы пирса: здесь ловит
  tut: [-3.4, 6.6] // этап 53: учит новичка — у края настила, чуть впереди и левее места, где тот появляется
};
export const EDGES = [['home', 'gate'], ['gate', 'deckN'], ['gate', 'mid'], ['deckN', 'mid'], ['mid', 'vendN'], ['vendN', 'vend'], ['mid', 'shel'], ['vend', 'shel'], ['deckN', 'sit'], ['sit', 'pierN'], ['pierN', 'spot'], ['mid', 'tut'], ['tut', 'deckN']];
export const SPOT_YAW = 0.55; // ловит лицом на северо-запад: в открытую воду мимо головы пирса
export const SIT_YAW = Math.PI / 2; // вечером сидит лицом на запад, ноги над водой
export const BUCKET = [-4.25, -25.45];
export const WALK = 1.15; // м/с — неспешно

/**
 * Шаг собаки к цели (tx, tz) со скоростью v: не сквозь бочки, прилавок и столбы и не с края настила в воду. Где прямо
 * нельзя — скользит вдоль преграды по одной оси, иначе стоит. stand(x, z) — можно ли там стоять (terrain.canStand).
 * Если собака уже стоит, где нельзя (появилась у тропы за краем базы), идёт напрямик, пока не выйдет на своё место.
 */
export function dogStep(x, z, tx, tz, v, dt, stand) {
  const dx = tx - x;
  const dz = tz - z;
  const d = Math.hypot(dx, dz);
  if (d < 1e-6) return [x, z];
  const k = Math.min(d, v * dt) / d;
  const nx = x + dx * k;
  const nz = z + dz * k;
  if (!stand(x, z) || stand(nx, nz)) return [nx, nz];
  if (Math.abs(dx) > 1e-4 && stand(nx, z)) return [nx, z];
  if (Math.abs(dz) > 1e-4 && stand(x, nz)) return [x, nz];
  return [x, z];
}

/** Кратчайший путь по точкам базы (их десяток — хватает перебора). */
export function route(from, to) {
  if (from === to) return [to];
  const prev = { [from]: null };
  const q = [from];
  while (q.length) {
    const a = q.shift();
    for (const [u, v] of EDGES) {
      const b = u === a ? v : v === a ? u : null;
      if (!b || b in prev) continue;
      prev[b] = a;
      if (b === to) {
        const out = [b];
        for (let k = a; k !== from; k = prev[k]) out.unshift(k);
        return out;
      }
      q.push(b);
    }
  }
  return [to];
}

/**
 * Голоса жителей: id реплики (`oldman-<ключ>-<номер>`, у скупщика бухты — `vendor-bay-<номер>` и `vendor-bay-hi-<номер>`) →
 * [начало, длина] в общей записи audio/sfx-voices.webm. Опись делает tools/voices.py (client/voicetape.js); реплики без
 * записи идут только текстом над головой.
 */
export { VOICE_TAPE } from './voicetape.js';
/** Реплики деда (ключ → варианты). Голос реплики — VOICE_TAPE[`oldman-${ключ}-${номер}`]. */
export const OLDMAN_LINES = {
  hiMorning: ['Утро доброе! Клюёт сегодня, клюёт.', 'О, ещё один любитель ранней зорьки.'],
  hiDay: ['Здорово, рыбак! Подходи, место есть.', 'Тише ходи, рыбу распугаешь.'],
  hiEvening: ['Вечер добрый. Самое время на поплавок смотреть.'],
  caught: ['Есть! Не зря встал до зари.', 'Пошла рыбка!', 'Во какая! На уху хватит.'],
  small: ['Мелочь… отпущу, пусть подрастёт.'],
  lost: ['Эх, сошла…'],
  trophy: ['Ого! Вот это экземпляр!', 'Ну ты даёшь! Такую лет десять не видел.'],
  praise: ['С почином!', 'Неплохо, неплохо.'],
  rain: ['Дождь — рыбе праздник. А мне — под навес.'],
  noon: ['Пойду чайку попью, солнце печёт.'],
  sunset: ['Лодки вернулись — значит, вечер.'],
  night: ['Ну, на сегодня хватит. Доброй ночи!'],
  lore: ['Чайки кружат — значит, рыба рядом.', 'Ветер с моря — жди клёва.', 'В мои годы рыба крупнее была. Или руки меньше.']
};
/** Этап 56: что дед говорит, когда игрок погладил его собаку. Пока без записи голоса — только текстом над головой. */
export const OLDMAN_DOG = ['Признала тебя, гляди-ка!', 'Любит, когда за ухом чешут.'];

/** Что дед делает в час h: куда идёт и чем занят на месте. */
export function oldmanPlan(h, rain) {
  if (h >= 21 || h < 4.5) return { at: 'home', act: 'away' };
  if (h < 5) return { at: 'spot', act: 'come' };
  if (rain > 0.35) return { at: 'shel', act: 'shelter' };
  if (h < 11) return { at: 'spot', act: 'fish', sess: 0 };
  if (h < 12.7) return { at: 'vend', act: 'chat' };
  if (h < 19.6) return { at: 'spot', act: 'fish', sess: 1 };
  if (h < 20.85) return { at: 'sit', act: 'sit' };
  return { at: 'home', act: 'leave' };
}
export const SESSIONS = [[5, 11], [12.9, 19.6]];

/**
 * Рыбалка деда за одну сессию — список заходов от её начала. Каждый заход: наживить, замах, заброс, ждать, поклёвка,
 * вываживание и рыба в руке (или сошла, или мелочь — отпустил). Всё из числа комнаты, дня и номера захода.
 * Этап 56: тем же счётом ловят рыбаки в лодках (fishers.js) — o: { who — чьи заходы (своя доля случая у каждого),
 * spot — место, как у игрока (зона и глубина), bait — наживка, yaw — куда забрасывает, dist — [от, разброс] в метрах }.
 * Без o — дед у свай, на червя, как раньше.
 */
export function sessionCycles(seed, day, sess, start, end, loc, o = {}) {
  const kit = kitStats(newProfile());
  const spot = o.spot || { zone: 'pier', depth: 7, pier: true, hot: false };
  const who = o.who || 'oldman';
  const bait = o.bait || 'worm';
  const yaw0 = o.yaw ?? SPOT_YAW;
  const [d0, dk] = o.dist || [8.5, 3];
  const out = [];
  let t = start + 4;
  for (let i = 0; t < end && i < 400; i++) {
    const rng = mulberry32(hashStr(`${seed}:${who}:${day}:${sess}:${i}`));
    const h = clockHours(t, LOC.start ?? 8, LOC.dayShare);
    const wait = 6 + biteDelay(spot, bait, h, kit, rng).t * 1.6;
    let c = null;
    for (let k = 0; k < 4 && !(c && !c.junk); k++) c = rollFish(spot, bait, h, rng, loc, kit);
    const f = c && !c.junk ? FISH_BY_ID[c.sp] : null;
    const lost = !!f && rng() < 0.14;
    const small = !!f && !lost && (c.w - f.w[0]) / Math.max(1e-6, f.w[1] - f.w[0]) < 0.12;
    const fight = f ? clamp(2.6 + Math.sqrt(c.w) * 2.4 + rng() * 2, 2.8, 11) * (lost ? 0.6 : 1) : 0;
    const ang = yaw0 + (rng() - 0.5) * 0.7;
    const dist = d0 + rng() * dk;
    const cy = { i, c: f ? c : null, lost, small, ang, dist };
    // фазы — моменты начала: наживить, замах, заброс, леска в воде, поклёвка, вываживание, в руке, убрал
    const P = [];
    let u = t;
    const add = (k, len) => {
      P.push([k, u]);
      u += len;
    };
    add('bait', 2.6 + rng() * 2);
    add('charge', 0.9);
    add('cast', 0.26);
    add('fly', 0.95);
    add('wait', wait);
    if (f) {
      add('bite', 1.1);
      add('fight', fight);
      if (lost) add('lostT', 2.4);
      else add('landed', small ? 2.6 : 4.4);
    } else add('empty', 1.5);
    add('stow', 1.2);
    cy.P = P;
    cy.t0 = t;
    cy.t1 = u;
    out.push(cy);
    t = u;
  }
  return out;
}
