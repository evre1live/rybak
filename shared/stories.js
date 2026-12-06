// Истории (этап 51): у каждой локации своя история в шесть шагов. Рассказывает житель — дед Матвей в бухте, на
// остальных шести — рыбак в лодке (этап 56). Шаги ведут к легенде локации: где её искать, когда она выходит, кого
// она «уважает»; последний шаг — взять её чудище вдвоём (shared/beasts.js). Здесь — тексты, цели и награды, что
// записано в сохранении (на каком шаге и сколько сделано) и как события игры двигают историю. Без картинки: её
// показывают ui.js (панель «Задания», строка на экране) и main.js (реплики жителей, сообщения).
import { FISH_BY_ID } from './data.js';
import { BEASTS } from './beasts.js';

/**
 * Цель шага: k — что сделать: sp — поймать вид a; zone — поймать рыбу в зоне a; trophy — трофей; place — дойти до места
 * a (shared/places.js); beast — взять вдвоём чудище a. n — сколько раз. where — где (для подписи), when — когда:
 * { hours: [от, до) по часам игры (может переходить через полночь), wx: [погода] } — подходит любое из двух; wt — как
 * это назвать в подписи. say — что говорит житель, когда даёт шаг; end — что он скажет, когда история пройдена.
 */
export const STORIES = {
  bay: {
    who: 'Дед Матвей', resident: 'oldman', title: 'Спина величиной с остров', beast: 'chudo',
    end: 'Сорок лет ждал, чтобы кто-то взял Чудо-юдо. Спасибо, внучек. Теперь про тебя будут рассказывать на всём побережье.',
    steps: [
      { say: 'Видел Чудо-юдо? И я сорок лет не видел — только спину вдали. Начнём с малого: поймай мне трёх окуней. У свай их много.', goal: { k: 'sp', a: 'okun', n: 3 } },
      { say: 'Отец говорил: перед Чудо-юдом рыба прячется у затонувшего корабля. Сходи туда на лодке, лови у самого остова.', goal: { k: 'zone', a: 'wreck', n: 2, where: 'у затонувшего корабля' } },
      { say: 'Смотритель маяка всё записывал в журнал. Поднимись на маяк — может, он видел больше моего.', goal: { k: 'place', a: 'lh', where: 'маяк в бухте' } },
      { say: 'В журнале про то, как кипела вода у Зубов. Чудо-юдо выходит ночью или в дождь — порыбачь в это время.', goal: { k: 'zone', a: 'sea', n: 2, where: 'в открытом море', when: { hours: [21, 5], wx: ['rain', 'storm'] }, wt: 'ночью или в дождь' } },
      { say: 'Чудо-юдо любит крупную рыбу. Вытащи трофей — покажешь, на что способен.', goal: { k: 'trophy', n: 1 } },
      { say: 'Ну, теперь ты готов. Купи приманку для Чудо-юда, позови друга — и ночью или в дождь за островом бросайте вдвоём. Одному его не удержать.', goal: { k: 'beast', a: 'chudo' } }
    ]
  },
  lake: {
    who: 'Арчи', resident: 'archie', title: 'Пузыри над Ямой', beast: 'nessie',
    end: 'Шестьдесят лет я смотрел на эти пузыри. А ты взял и вытащил Несси. Снимаю шляпу, коллега.',
    steps: [
      { say: 'Шестьдесят лет здесь рыбачу. Начни с хариуса у водопадов: рыба строгая, но честная.', goal: { k: 'sp', a: 'harius', n: 2 } },
      { say: 'Налим выходит ночью из-под камней. Поймаешь — тогда поговорим о Яме.', goal: { k: 'sp', a: 'nalim', n: 1 } },
      { say: 'На рассвете над Ямой поднимаются пузыри. Порыбачь там на рассвете — и смотри на воду.', goal: { k: 'zone', a: 'pit', n: 2, where: 'над Ямой', when: { hours: [4, 8.5] }, wt: 'на рассвете' } },
      { say: 'Сом в Яме — сторож. Кто вытащил сома, того Несси уважает.', goal: { k: 'sp', a: 'som', n: 1 } },
      { say: 'Таймень — хозяин струи. Возьми его у водопадов, и тогда я расскажу, как звать Несси.', goal: { k: 'sp', a: 'taimen', n: 1 } },
      { say: 'Приманка для Несси — у скупщика. Вдвоём, на рассвете или в тумане, над Ямой. Я буду рядом на лодке — посмотрю.', goal: { k: 'beast', a: 'nessie' } }
    ]
  },
  keys: {
    who: 'Кай', resident: 'kai', title: 'Кольца у Арки', beast: 'serpent',
    end: 'Йо, это был лучший концерт лагуны! Змей, закат и ты на сцене. Про это я напишу песню.',
    steps: [
      { say: 'Йо! Лагуна — как большой концерт. Сначала разогрев: три рыбы в коралловом саду.', goal: { k: 'zone', a: 'garden', n: 3, where: 'в коралловом саду' } },
      { say: 'Кто первым чувствует змея? Мурены. Они выходят ночью — поймай одну.', goal: { k: 'sp', a: 'murena', n: 1 } },
      { say: 'На закате у Арки вода закручивается кольцами. Порыбачь там на закате.', goal: { k: 'zone', a: 'arch', n: 2, where: 'у Арки', when: { hours: [17, 21] }, wt: 'на закате' } },
      { say: 'Рыба-наполеон старая и помнит змея. Найди её у края рифа.', goal: { k: 'sp', a: 'napoleon', n: 1 } },
      { say: 'Змей охотится за рифом, в открытом море. Сходи туда и поймай двоих.', goal: { k: 'zone', a: 'sea', n: 2, where: 'в открытом море' } },
      { say: 'Пора. Приманка для змея — у скупщика. Вдвоём, на закате, у Арки. Я включу музыку погромче.', goal: { k: 'beast', a: 'serpent' } }
    ]
  },
  blue: {
    who: 'Бьорн', resident: 'bjorn', title: 'Щупальца в Синеве', beast: 'kraken',
    end: 'Кракен! Мой дед в это не верил. Теперь ты — викинг Синевы, и это не шутка.',
    steps: [
      { say: 'Хей! Синева большая. Начнём с корифены — она яркая, не пропустишь.', goal: { k: 'sp', a: 'korifena', n: 2 } },
      { say: 'На Банке стоит тунец. Принеси желтопёрого — посмотрю, как держишь удилище.', goal: { k: 'sp', a: 'zheltoper', n: 1 } },
      { say: 'У Тюленьих камней ходит белая акула. Не лови её — просто порыбачь рядом и не бойся.', goal: { k: 'zone', a: 'reef', n: 2, where: 'у Тюленьих камней' } },
      { say: 'Моряки видели щупальца ночью. Порыбачь в Синеве ночью или в дождь.', goal: { k: 'zone', a: 'sea', n: 2, where: 'в синеве', when: { hours: [21.5, 4.5], wx: ['rain', 'storm'] }, wt: 'ночью или в дождь' } },
      { say: 'Синий марлин — король Течения. Возьми его, и кракен тебя заметит.', goal: { k: 'sp', a: 'marlin', n: 1 } },
      { say: 'Ну что, викинг? Приманка для кракена — у скупщика. Вдвоём, ночью или в дождь, в Синеве. Тянуть будет, как якорь.', goal: { k: 'beast', a: 'kraken' } }
    ]
  },
  cascade: {
    who: 'Нори', resident: 'nori', title: 'Радуга над Котлом', beast: 'rainbow',
    end: 'Ладно, признаю: ты выиграл спор. Радужный змей! Я такое видела только во сне.',
    steps: [
      { say: 'Привет! Спорим, кто быстрее поймает павлиньего окуня у Каскада? Мне нужно два — тебе тоже.', goal: { k: 'sp', a: 'pavlin', n: 2 } },
      { say: 'За Большим каскадом есть пещера. Сходи — говорят, там тихая заводь.', goal: { k: 'place', a: 'cave', where: 'пещера за водопадом' } },
      { say: 'Арована выпрыгивает за жуками на рассвете и закате. Поймаешь — засчитаю.', goal: { k: 'sp', a: 'arovana', n: 1 } },
      { say: 'В Котле живёт электрический угорь. Осторожно: бьётся током!', goal: { k: 'sp', a: 'elugor', n: 1 } },
      { say: 'Под вечер над Котлом стоит радуга, а в дождь вода там светится. Порыбачь в Котле в это время.', goal: { k: 'zone', a: 'pit', n: 2, where: 'в Котле', when: { hours: [15, 18.5], wx: ['rain', 'storm'] }, wt: 'под вечер или в дождь' } },
      { say: 'Ладно, ты лучше всех. Приманка для радужного змея — у скупщика. Вдвоём, в Котле, под вечер или в дождь.', goal: { k: 'beast', a: 'rainbow' } }
    ]
  },
  mangrove: {
    who: 'Пип', resident: 'pip', title: 'Вздохи в Омуте', beast: 'hozyain',
    end: 'Хозяин протоки показался тебе! Уху сварю — на всю хижину. И светлячков позову.',
    steps: [
      { say: 'Привет из протоки! Сначала брызгун: он сбивает мошек струёй воды. Поймай пару.', goal: { k: 'sp', a: 'brizgun', n: 2 } },
      { say: 'Снук любит корни мангров. Найди его там.', goal: { k: 'sp', a: 'snuk', n: 1 } },
      { say: 'В Устье заходит морская рыба. Поймай там две — узнаешь, что приносит прилив.', goal: { k: 'zone', a: 'mouth', n: 2, where: 'в Устье' } },
      { say: 'Ночью в Омуте кто-то вздыхает так, что качает каноэ. Порыбачь там ночью или в туман.', goal: { k: 'zone', a: 'pit', n: 2, where: 'в Омуте', when: { hours: [20, 3], wx: ['fog'] }, wt: 'ночью или в туман' } },
      { say: 'Баррамунди — его любимая еда. Поймай одну, и он почует, что ты рядом.', goal: { k: 'sp', a: 'barramundi', n: 1 } },
      { say: 'Хозяин протоки старше самих мангров. Приманка — у скупщика. Вдвоём, ночью или в туман, в Омуте. Уху сварю я!', goal: { k: 'beast', a: 'hozyain' } }
    ]
  },
  marina: {
    who: 'Гоша', resident: 'gosha', title: 'Белая тень за молом', beast: 'luna',
    end: 'Я сфотографировал! Дома скажут — монтаж. Но мы-то знаем: Лунный призрак был.',
    steps: [
      { say: 'А я в отпуске и учусь рыбачить! Покажете, как ловят кефаль у пляжа?', goal: { k: 'sp', a: 'kefal', n: 3 } },
      { say: 'Говорят, ночью у огней ловится кальмар. Давайте вы первый?', goal: { k: 'sp', a: 'kalmar', n: 1 } },
      { say: 'Под мостом в канале живёт угорь. Местные говорят, он видел призрака.', goal: { k: 'sp', a: 'ugor', n: 1 } },
      { say: 'За молом — открытое море. Поймайте там двоих, а я посмотрю с катера.', goal: { k: 'zone', a: 'sea', n: 2, where: 'за молом' } },
      { say: 'Яхтсмены видели ночью белую тень, большую, как луна. Порыбачьте за молом ночью.', goal: { k: 'zone', a: 'sea', n: 1, where: 'за молом', when: { hours: [22, 4.5] }, wt: 'ночью' } },
      { say: 'Неужели правда? Приманка для призрака — у скупщика. Вдвоём, ночью, за молом. Сфотографирую — дома не поверят!', goal: { k: 'beast', a: 'luna' } }
    ]
  }
};
/** Награды за шаги: [монеты, опыт]. Последний шаг — чудище: за него и так дают много, здесь — за всю историю. */
export const STORY_REWARD = [
  [150, 100],
  [300, 200],
  [500, 350],
  [800, 500],
  [1200, 800],
  [5000, 2500]
];

export function newStories() {
  return {};
}
/** Подлатать из сохранения: только известные локации; s — шаг (0…6, 6 — пройдена), c — сделано в нём. */
export function fixStories(p) {
  const src = p.story && typeof p.story === 'object' && !Array.isArray(p.story) ? p.story : {};
  const out = {};
  for (const [loc, st] of Object.entries(STORIES)) {
    const v = src[loc];
    if (!v || typeof v !== 'object') continue;
    const s = Math.max(0, Math.min(st.steps.length, Math.round(Number(v.s) || 0)));
    const c = Math.max(0, Math.round(Number(v.c) || 0));
    out[loc] = { s, c: s < st.steps.length ? Math.min(c, st.steps[s].goal.n || 1) : 0 };
  }
  p.story = out;
  return p;
}
/** Где история локации: { st — она сама, s — шаг, c — сделано, step — шаг (или null, если пройдена), done }. */
export function storyAt(p, loc) {
  const st = STORIES[loc];
  if (!st) return null;
  const v = (p.story && p.story[loc]) || null;
  const s = v ? v.s : -1;
  return { st, s, c: v ? v.c : 0, step: s >= 0 && s < st.steps.length ? st.steps[s] : null, done: s >= st.steps.length, started: !!v };
}
/** Начать историю локации (первое прибытие). → true, если началась только что. */
export function storyStart(p, loc) {
  if (!STORIES[loc]) return false;
  if (!p.story || typeof p.story !== 'object') p.story = {};
  if (p.story[loc]) return false;
  p.story[loc] = { s: 0, c: 0 };
  return true;
}
const fishWord = (n) => (n % 10 === 1 && n % 100 !== 11 ? 'рыбу' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? 'рыбы' : 'рыб');
/** Подпись цели шага: «Поймать: хариус — 2 шт.», «Поймать 2 рыбы над Ямой на рассвете», «Взять вдвоём: Несси». */
export function storyGoalText(step) {
  const g = step.goal;
  const n = g.n || 1;
  const wt = g.wt ? ` ${g.wt}` : '';
  switch (g.k) {
    case 'sp': {
      const name = (FISH_BY_ID[g.a] || { name: '?' }).name.toLowerCase();
      return n > 1 ? `Поймать: ${name} — ${n} шт.${wt}` : `Поймать: ${name}${wt}`;
    }
    case 'zone': return `Поймать ${n} ${fishWord(n)} ${g.where || ''}${wt}`;
    case 'trophy': return n > 1 ? `Поймать ${n} трофейные рыбы` : 'Поймать трофейную рыбу';
    case 'place': return `Дойти: ${g.where || g.a}`;
    case 'beast': {
      const b = BEASTS[g.a];
      return b ? `Взять вдвоём: ${b.name} (${b.place}, ${b.whenText})` : 'Взять чудище вдвоём';
    }
    default: return '';
  }
}
/** Подходит ли время и погода цели: hours [от, до) или погода из списка (гроза считается дождём). */
export function storyWhenOk(when, h, wx) {
  if (!when) return true;
  if (when.wx && when.wx.includes(wx === 'storm' && !when.wx.includes('storm') ? 'rain' : wx)) return true;
  if (!when.hours) return false;
  const [a, z] = when.hours;
  return a < z ? h >= a && h < z : h >= a || h < z;
}
/**
 * Событие игры → история локации loc. ev: { t: 'catch', c, zone, h, wx } | { t: 'place', id } | { t: 'beast', id }.
 * Возвращает null (история не сдвинулась) или { progress: true } (засчитано, шаг не кончился) или
 * { done: шаг, i — его номер, coins, xp, next — следующий шаг или null, finished — история пройдена }.
 */
export function storyEvent(p, loc, ev) {
  const at = storyAt(p, loc);
  if (!at || !at.step) return null;
  const g = at.step.goal;
  const c = ev.c;
  const f = c && !c.junk ? FISH_BY_ID[c.sp] : null;
  let hit = false;
  if (ev.t === 'catch' && f && !c.cheat) {
    const when = storyWhenOk(g.when, ev.h, ev.wx);
    if (g.k === 'sp') hit = c.sp === g.a && when;
    else if (g.k === 'zone') hit = ev.zone === g.a && when;
    else if (g.k === 'trophy') hit = !!c.trophy && when;
  } else if (ev.t === 'place') hit = g.k === 'place' && ev.id === g.a;
  else if (ev.t === 'beast') hit = g.k === 'beast' && ev.id === g.a;
  if (!hit) return null;
  const v = p.story[loc];
  v.c++;
  if (v.c < (g.n || 1)) return { progress: true, c: v.c, n: g.n || 1 };
  const i = v.s;
  const [coins, xp] = STORY_REWARD[i] || STORY_REWARD[STORY_REWARD.length - 1];
  p.coins += coins;
  p.xp += xp;
  v.s++;
  v.c = 0;
  const next = v.s < at.st.steps.length ? at.st.steps[v.s] : null;
  return { done: at.step, i, coins, xp, next, finished: !next };
}
