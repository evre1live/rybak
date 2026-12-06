// Первая рыбалка (этап 53): обучение новичка — шаги, переходы и реплики деда. Без графики: test/tutorial.test.js.
//  - Полный вариант — у новичка в своей комнате (и в одиночной игре): в бухте его встречает дед Матвей и ведёт
//    от первого заброса до первой покупки: заброс → поклёвка → подсечка → вываживание → в садок → продать → купить.
//  - Короткий — у новичка, который зашёл к другу: заброс, поклёвка, вываживание и садок, подсказкой без деда;
//    продать и купить покажет друг.
//  - Опытных (старое сохранение: памятку видел, есть опыт или улов) обучение не трогает.
//  - Пропускается одной кнопкой в меню; пройти заново — из «Как играть».
// Голоса реплик — VOICE_TAPE[`oldman-${ключ}-0`] (tools/voices.json); пока записи нет, реплика идёт только текстом.

/** Шаги по порядку. hello — дед здоровается; bye — прощается; off — обучения нет (пройдено, пропущено, опытный). */
export const TUT_STEPS = ['hello', 'cast', 'wait', 'hook', 'fight', 'keep', 'sell', 'buy', 'bye', 'off'];
/** Чему учимся: по этим отметкам — «Первая рыбалка · 3/6». */
export const TUT_MARKS = ['cast', 'hook', 'fight', 'keep', 'sell', 'buy'];
export const TUT_MARKS_SHORT = ['cast', 'hook', 'fight', 'keep'];

/** Реплики деда: ключ → текст (в скобках — как сказать: для записи голоса, на экран не идёт). */
export const TUT_LINES = {
  tHello: '[warmly] Здорово, новенький! Я дед Матвей, тутошний. Пойдём, покажу, как у нас рыбу ловят.',
  tCast: 'Встань лицом к воде. Зажми кнопку — удочка уйдёт назад, отпустишь — полетит. Чем дольше держишь, тем дальше.',
  tCastAgain: '[chuckles] Ну, чего ждёшь? Подойди к краю, глянь на воду — и забрасывай.',
  tFar: 'Отсюда не добросишь — подойди ближе к краю.',
  tWait: 'Хорошо легла! Теперь гляди на поплавок. Задёргается — не спеши. Утянет под воду — тогда жми.',
  tNibble: '[whispers] Пробует… Не спеши, пусть возьмёт.',
  tEarly: 'Рано! Она только пробует. Жди, пока утянет.',
  tBite: '[excited] Клюёт! Жми, подсекай!',
  tMissed: '[sighs] Проспал! Ничего, рыба тут есть — жди следующую.',
  tFight: 'Сидит! Мотай — держи кнопку. Зазвенит леска — отпусти, пусть погуляет, потом снова мотай.',
  tTension: '[urgent] Звенит! Отпусти, а то порвёт!',
  tLost: '[sighs] Сошла… Бывает. Когда леска звенит — не тяни. Забрасывай снова.',
  tCaught: '[happy] С почином! Вот она, первая. Клади в садок — продадим.',
  tJunk: '[laughs] Ботинок? Тоже улов! Клади в садок — скупщик и такое берёт.',
  tReleased: 'Отпустил? Добрая душа. Поймай ещё одну — на продажу.',
  tSell: 'Пошли к рынку. Скупщик за прилавком — продай ему улов.',
  tSold: 'Вот и первые монеты! Купи себе наживки — тут же, в магазине снастей.',
  tBought: '[pleased] Дело! На хорошую наживку и рыба крупнее идёт.',
  tBye: 'Ну всё, рыбак, дальше сам. Задания дня — слева вверху. А я тут, на пирсе.'
};
/** Текст реплики для экрана — без пометок для записи. */
export const tutText = (key) => String(TUT_LINES[key] || '').replace(/\[[^\]]*\]\s*/g, '');

/** Новое обучение: short — короткий вариант (новичок зашёл к другу). */
export function newTut(short = false) {
  return { on: true, step: short ? 'cast' : 'hello', done: [], short: !!short };
}
/** Выключенное обучение (пройдено, пропущено, опытный игрок). */
export const offTut = (done = []) => ({ on: false, step: 'off', done: [...done], short: false });
export const tutMarks = (t) => (t && t.short ? TUT_MARKS_SHORT : TUT_MARKS);

/**
 * Обучение из сохранения: чинит поле tut. Сохранения до этапа 53 его не знают: кто уже играл (видел памятку, есть опыт или
 * улов) — без обучения, совсем новый профиль — с обучением. Вызывать до заполнения недостающих полей профиля.
 */
export function fixTut(p, raw) {
  const t = raw;
  if (!t || typeof t !== 'object' || Array.isArray(t)) {
    const old = !!p.seenIntro || (Number(p.xp) || 0) > 0 || (Number(p.stats && p.stats.caught) || 0) > 0;
    return old ? offTut() : newTut();
  }
  const on = !!t.on;
  const short = !!t.short;
  const done = Array.isArray(t.done) ? TUT_MARKS.filter((m) => t.done.includes(m)) : [];
  let step = TUT_STEPS.includes(t.step) ? t.step : 'cast';
  if (!on) step = 'off';
  else if (step === 'off') step = 'cast';
  if (short && (step === 'hello' || step === 'sell' || step === 'buy')) step = 'cast';
  const out = { on, step, done, short };
  if (on && t.begun) out.begun = true; // обучение уже шло (client/tutorial.js: start)
  return out;
}

/**
 * Обучение продолжилось в новой игре (вошли в мир): шаги, которые держатся на живой снасти (ждём, подсечка, бой, улов
 * в руках), начинаются заново с заброса; «продать» — если в садке есть что продать, иначе тоже с заброса.
 */
export function tutResume(t, coolerN = 0) {
  if (!t || !t.on) return t;
  if (t.step === 'wait' || t.step === 'hook' || t.step === 'fight') t.step = 'cast';
  else if (t.step === 'keep') t.step = !t.short && coolerN > 0 ? 'sell' : 'cast';
  else if (t.step === 'sell' && coolerN <= 0) t.step = 'cast';
  else if (t.step === 'bye') {
    t.on = false;
    t.step = 'off';
  }
  return t;
}

const learn = (t, m) => {
  if (!t.done.includes(m)) t.done.push(m);
};

/**
 * Событие игры → шаг обучения. Меняет t (шаг, выученное) и возвращает ключ реплики деда (TUT_LINES) или '' — если шаг
 * сменился без реплики; null — событие этому шагу не важно. Реплики полного варианта; в коротком реплик нет (только
 * подсказка) — тогда возвращается '' при смене шага.
 *  События: helloDone, far, idle, land, nibble, early, reelin, bite, missed, hook, warn, lost, caught (d.junk), kept
 *  (d.released), sold, bought, byeDone, skip.
 */
export function tutEvent(t, ev, d = {}) {
  if (!t || !t.on) return null;
  const s = t.step;
  const was = [...t.done];
  const knew = (m) => was.includes(m);
  const go = (step, say = '') => {
    t.step = step;
    if (step === 'off') {
      t.on = false;
      delete t.nibbled;
      delete t.warned;
    }
    return t.short ? '' : say;
  };
  switch (ev) {
    case 'skip':
      return go('off');
    case 'helloDone':
      return s === 'hello' ? go('cast', 'tCast') : null;
    case 'far':
      return s === 'cast' ? go('cast', 'tFar') : null;
    case 'idle':
      return s === 'cast' ? go('cast', 'tCastAgain') : null;
    case 'land':
      if (s !== 'cast') return null;
      learn(t, 'cast');
      // второй раз объяснять не нужно: пропало то, что уже умеет
      return go('wait', knew('cast') ? '' : 'tWait');
    case 'nibble':
      if (s !== 'wait' || t.nibbled) return null;
      t.nibbled = true;
      return go('wait', knew('hook') ? '' : 'tNibble');
    case 'early':
      return s === 'wait' ? go('wait', 'tEarly') : null;
    case 'reelin':
      return s === 'wait' ? go('cast') : null;
    case 'bite':
      return s === 'cast' || s === 'wait' ? go('hook', 'tBite') : null;
    case 'missed':
      return s === 'hook' ? go('wait', 'tMissed') : null;
    case 'hook':
      if (s !== 'cast' && s !== 'wait' && s !== 'hook') return null;
      learn(t, 'cast');
      learn(t, 'hook');
      t.warned = false;
      return go('fight', knew('hook') ? '' : 'tFight');
    case 'warn':
      if (s !== 'fight' || t.warned) return null;
      t.warned = true;
      return go('fight', 'tTension');
    case 'lost':
      return s === 'fight' ? go('cast', 'tLost') : null;
    case 'caught':
      if (s !== 'cast' && s !== 'wait' && s !== 'hook' && s !== 'fight') return null;
      learn(t, 'cast');
      learn(t, 'hook');
      learn(t, 'fight');
      return go('keep', d.junk ? 'tJunk' : 'tCaught');
    case 'kept':
      if (s !== 'keep') return null;
      if (d.released) return go('cast', 'tReleased');
      learn(t, 'keep');
      return t.short ? go('bye') : go('sell', 'tSell');
    case 'sold':
      if (t.short || (s !== 'sell' && s !== 'keep')) return null; // в коротком продавать учит друг
      learn(t, 'keep');
      learn(t, 'sell');
      return go('buy', 'tSold');
    case 'bought':
      if (s !== 'buy') return null;
      learn(t, 'buy');
      return go('bye', 'tBought');
    case 'byeDone':
      return s === 'bye' ? go('off') : null;
    default:
      return null;
  }
}
