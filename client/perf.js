// Счётчик кадров и сведения о машине: для автоподбора качества, окошка F3 и отчёта «Проверка компьютера».

/** Название видеокарты, как его отдаёт браузер (может быть обезличенным). */
export function gpuName(renderer) {
  if (renderer.isWebGPURenderer) return 'WebGPU: ' + (renderer.gpuName || ''); // этап 65: пробная отрисовка
  try {
    const gl = renderer.getContext();
    const e = gl.getExtension('WEBGL_debug_renderer_info');
    const s = e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    return String(s || '').replace(/^ANGLE \((.*)\)$/, '$1').slice(0, 140);
  } catch {
    return '';
  }
}
/** Программная отрисовка: видеокарты нет или браузер ею не пользуется. */
export const isSoftware = (gpu) => /swiftshader|llvmpipe|software|basic render/i.test(gpu);

export class Perf {
  constructor(renderer) {
    this.gpu = gpuName(renderer);
    this.buf = new Float32Array(600); // длительности последних кадров, мс
    this.reset();
  }
  reset() {
    this.n = this.i = 0;
    this.hitches = 0;
  }
  /** Длительность кадра, мс. Кадр дольше секунды — вкладка была в фоне, не считаем. */
  push(ms) {
    if (!(ms > 0) || ms > 1000) return;
    this.buf[this.i] = ms;
    this.i = (this.i + 1) % this.buf.length;
    this.n = Math.min(this.n + 1, this.buf.length);
    if (ms > 50) this.hitches++;
  }
  /** Среднее, худший 1 % и самый долгий кадр из последних; hitches — сколько кадров шло дольше 50 мс; long — доля кадров, пропустивших обновление экрана. */
  stats() {
    const a = Array.from(this.buf.subarray(0, this.n)).sort((x, y) => x - y);
    if (!a.length) return { fps: 0, avg: 0, p99: 0, max: 0, n: 0, hitches: 0, long: 0 };
    const avg = a.reduce((s, v) => s + v, 0) / a.length;
    return { fps: 1000 / avg, avg, p99: a[Math.min(a.length - 1, Math.floor(a.length * 0.99))], max: a[a.length - 1], n: a.length, hitches: this.hitches, long: longShare(a) };
  }
}

/**
 * Доля «долгих» кадров в окне — тех, что шли заметно дольше обычного, то есть пропустили обновление экрана.
 * Средняя длительность этого не показывает: если каждый пятый кадр идёт вдвое дольше, в среднем выходит 50 кадров
 * в секунду, а на глаз игра дёргается — особенно стрелка натяжения, которая едет с постоянной скоростью.
 * Обычный кадр — срединный в окне, поэтому счёт не зависит от частоты экрана (60, 120, 144 Гц).
 */
export function longShare(ms) {
  const n = ms.length;
  if (n < 8) return 0;
  const a = Array.from(ms).sort((x, y) => x - y);
  const med = a[n >> 1];
  const lim = Math.max(med * 1.45, med + 5);
  let k = 0;
  for (let i = n - 1; i >= 0 && a[i] > lim; i--) k++;
  return k / n;
}
export const JIT_BAD = 0.085; // три долгих кадра из тридцати за полсекунды — уже рывки
export const JIT_OK = 0.04; // один из тридцати — случайность

/**
 * Автоподбор на ходу. Раз в полсекунды получает среднюю длительность кадра и долю долгих кадров и решает, что делать:
 * кадры долгие или идут неровно — уменьшить разрешение; оно уже на нижней границе — упростить картинку; идёт ровно — вернуть.
 * Чистая логика без отрисовки: её проверяет npm test.
 */
// Держим 60 кадров в секунду. Раньше цель была 53, а «плохо» начиналось с 45: на экране 60 Гц кадр в 18 мс не
// успевает к обновлению, и игра шла вперемешку 60 и 30 кадров — в среднем те самые 45, рывками (замер на Apple M4).
export const TARGET_MS = 17.2;
export const BAD_K = 1.1; // «плохо» — средний кадр дольше 18,9 мс (меньше 53 кадров в секунду)
// Поднимать разрешение можно, только если кадр на деле стоит меньше этого (с ожиданием видеокарты): иначе подъём
// тут же роняет частоту вдвое, и автоподбор ходит по кругу — вверх, рывок, вниз.
export const UP_WORK_MS = 12.5;
/**
 * Шаг вниз подтверждён замером: кадр на деле дорогой — и темп задаёт именно он. Браузер может давать кадры реже, чем мы
 * их рисуем: в экономии энергии на ноутбуке — 30 в секунду, в скрытом окне — один-два. Тогда кадр на деле вдвое-втрое
 * дешевле промежутка между кадрами, и убавлять качество незачем: кадров от этого не прибавится.
 *   work — цена кадра по замеру (большая из цен процессора и видеокарты), avg — средний промежуток между кадрами, мс.
 */
export const dropReal = (work, avg) => work > TARGET_MS * 0.6 && work > (avg || 0) * 0.55;
// Ход чуть хуже ровного — в окне два пропущенных кадра из тридцати или средний кадр немного длиннее цели — по
// отдельности не «плохо», но если так идёт секунды подряд, это те же рывки: 55–58 кадров с подёргиванием. Копим
// такие окна (ровное окно снимает два) и после MEH_N действуем, как при плохом ходе, — только мягкими мерами.
export const MEH_N = 8;
// wait — сколько ровных окон нужно, чтобы снова попробовать разрешение повыше; since — окон с последнего подъёма;
// top — потолок разрешения из замера при загрузке: его мерили на тяжёлом виде, и поднимать выше в лёгком месте
// значит получить рывки, как только игрок снова повернётся к базе.
export const newTuner = (top = 1) => ({ bad: 0, good: 0, low: 0, hold: 0, ceil: top, top, wait: 30, since: 99, meh: 0 });
/**
 *   st — состояние (создаёт newTuner), avg — средний кадр за окно, мс;
 *   q — { scale, floor, canDrop — можно ли опустить ступень качества, drs — разрешено ли менять разрешение,
 *       refl — уровень отражений в воде (2 — мир и небо, 1 — только небо, 0 — нет; 0, если ими распоряжается игрок),
 *       reflFirst — отражение мира рисуется вторым проходом сцены (зеркало): тогда первым делом убавляем его;
 *                   иначе (отражение лучом по кадру) оно дёшево, и сначала уменьшается разрешение,
 *       jit — доля долгих кадров в окне (longShare; нет — считаем, что ход ровный),
 *       busy — игрок занят (заброс, поклёвка, вываживание): в это время картинку вверх не меняем — смена разрешения сама даёт рывок }.
 * Возвращает null, { refl }, { scale } или { drop: true }.
 */
export function tuneStep(st, avg, q) {
  st.since++;
  if (st.hold > 0) {
    st.hold--; // только что меняли — пусть устоится
    return null;
  }
  const jit = q.jit || 0;
  const top = st.top ?? 1;
  if (avg > TARGET_MS * BAD_K || jit > JIT_BAD) {
    st.bad++;
    st.good = 0;
    st.meh = (st.meh || 0) + 1;
  } else if (avg < TARGET_MS && jit <= JIT_OK) {
    st.good++;
    st.bad = 0;
    st.meh = Math.max(0, (st.meh || 0) - 2);
  } else {
    st.bad = st.good = 0;
    st.meh = (st.meh || 0) + 1;
  }
  const canScale = q.drs && q.scale > q.floor + 0.02;
  // долго «почти ровно»: отражения или разрешение — да, ступень качества из-за этого не меняем
  const slow = (st.meh || 0) >= MEH_N && (q.refl > 0 || canScale);
  if (st.bad >= (q.drs || q.refl > 0 ? 2 : 8) || slow) {
    st.bad = 0;
    st.meh = 0;
    const lessRefl = () => {
      st.hold = 2;
      return { refl: q.refl - 1 };
    };
    // зеркало — второй проход сцены, тяжёлые кадры идут через раз: его убавляем первым
    if (q.refl > 0 && q.reflFirst) return lessRefl();
    if (canScale) {
      st.ceil = Math.max(q.floor, q.scale * 0.97); // выше того, на чём просело, пока не поднимаемся
      // просело сразу после подъёма — значит, выше этой машине не по силам: следующую попытку откладываем вдвое
      st.wait = st.since < 20 ? Math.min(240, st.wait * 2) : 30;
      st.hold = 2;
      st.low = 0;
      return { scale: Math.max(q.floor, q.scale * Math.max(0.75, Math.min(0.9, TARGET_MS / avg))) };
    }
    if (q.refl > 0) return lessRefl();
    if (slow) return null;
    if (q.canDrop && (!q.drs || ++st.low >= 3)) {
      st.low = 0;
      st.hold = 6;
      st.ceil = 1;
      return { drop: true };
    }
    return null;
  }
  if (q.busy) return null;
  if (q.drs && st.good >= 16 && q.scale < Math.min(top, st.ceil) - 0.04) {
    st.good = 0;
    st.hold = 2;
    st.since = 0;
    return { scale: Math.min(top, st.ceil, q.scale * 1.1) };
  }
  if (st.good >= st.wait && st.ceil < top) {
    // четверть минуты ровно (после неудачной попытки — дольше) — можно попробовать разрешение повыше
    st.ceil = Math.min(top, st.ceil * 1.12);
    st.good = 0;
  }
  return null;
}
/**
 * Замер перед игрой: цена кадра (мс, с ожиданием видеокарты) → ступень качества и разрешение.
 * Цена кадра здесь — цена тяжёлых кадров (верхняя четверть замера): на ровность хода влияют именно они. Чтобы
 * успевать к обновлению экрана 60 раз в секунду, кадр должен стоить меньше 16,7 мс; целимся в BUDGET_MS — запас
 * остаётся на то, чего в замере нет: дождь, брызги, друзей в кадре.
 */
export const BUDGET_MS = 12;
export const FIT_K = 1.12; // кадр «укладывается», если не дороже BUDGET_MS × FIT_K (13,4 мс)
// Ниже этой доли разрешение ступени не опускаем: дальше картинка разваливается, и честнее взять ступень попроще.
export const FLOOR = { low: 0.5, medium: 0.62, high: 0.62 };
// На нижней границе разрешения кадр всё ещё дороже этого — ступень машине не по силам.
export const HARD_MS = 15.5;
// Запас при полном разрешении ступени, с которым стоит попробовать ступень выше.
export const UP_MS = { low: 9, medium: BUDGET_MS };
// Прежние пороги (до этапа 41 ступень мерили только при полном разрешении); остались для отчёта и проверок.
export const FIT_MS = 16.2;
export const DROP_MS = { high: 18, medium: BUDGET_MS * 2.2 };
export const needDrop = (ms, tier) => tier !== 'low' && ms > DROP_MS[tier];
// «Среднее» со свечением (лёгкая обработка кадра, gfx.js: setGlow). Пробуем, только когда простое «среднее» стоит мало,
// и оставляем, если со свечением кадр всё ещё укладывается с запасом — иначе телефон грелся бы ради мягкого света.
export const GLOW_TRY_MS = 8.5;
export const glowTry = (tier, ms) => tier === 'medium' && ms < GLOW_TRY_MS;
export const glowFits = (ms) => ms <= BUDGET_MS;
// Самопроверка: кадр со свечением должен быть похож на обычный (plain, lite — { mean, dev }: средняя яркость и разброс
// по сетке точек кадра, 0…255). Эта обработка включается сама на устройствах, которых никто не видел: если на какой-то
// видеокарте буфер кадра выходит чёрным, белым или ровной заливкой — остаёмся на обычном «среднем».
export const glowLooksOk = (plain, lite) =>
  Number.isFinite(lite.mean) && lite.mean > plain.mean * 0.6 - 4 && lite.mean < plain.mean * 1.9 + 24 && (plain.dev < 4 || lite.dev > plain.dev * 0.3);
const ORDER = ['low', 'medium', 'high'];
const REFL_NAME = [' без отражений', ' с небом в воде', ''];
const r2 = (v) => Math.round(v * 100) / 100;
/** Разрешение по цене кадра: во сколько раз кадр дороже бюджета, во столько (по площади) меньше точек. */
export const scaleFor = (ms, tier) => {
  const s = Math.max(FLOOR[tier] || 0.62, Math.min(1, Math.sqrt(BUDGET_MS / Math.max(ms, 0.1))));
  return s > 0.95 ? 1 : r2(s);
};
/**
 * Разрешение ступени подбирается замерами, а не одной формулой: сколько в кадре зависит от числа точек, у каждой
 * видеокарты своё (на Apple M4 половина цены «высокого» от разрешения не зависит вовсе). Шаг — по формуле scaleFor,
 * следом замер на новом разрешении; не уложились — ещё шаг. Не больше четырёх замеров.
 *   at(tier, refl, scale) — обещание цены кадра; s0 — с какого разрешения начать (подобранное в прошлый раз).
 * → { scale, ms, fits } — fits: кадр укладывается (или почти — дальше дотянет автоподбор на ходу).
 */
async function fitScale(at, tier, refl, s0 = 1) {
  const floor = FLOOR[tier];
  let s = Math.max(floor, Math.min(1, r2(s0 || 1)));
  let ms = await at(tier, refl, s);
  // начали с прошлого разрешения, а запас большой — пробуем выше (один раз)
  if (s < 0.97 && ms < BUDGET_MS * 0.8) {
    const up = Math.min(1, r2(s * Math.sqrt(BUDGET_MS / Math.max(ms, 0.1))));
    const s2 = up > 0.95 ? 1 : up;
    const m2 = await at(tier, refl, s2);
    if (m2 <= BUDGET_MS * FIT_K) return { scale: s2, ms: m2, fits: true };
  }
  for (let i = 0; i < 3 && ms > BUDGET_MS * FIT_K && s > floor + 0.005; i++) {
    // даже если бы вся цена кадра зависела от числа точек, на нижней границе он не уложится — не тратим время
    if (ms * (floor / s) ** 2 > HARD_MS) return { scale: s, ms, fits: false };
    const prev = ms;
    s = Math.max(floor, r2(s * Math.sqrt(BUDGET_MS / ms)));
    ms = await at(tier, refl, s);
    // меньше точек, а кадр не дешевле — значит, замеру помешало что-то со стороны: меряем ещё раз
    if (ms >= prev * 0.97) ms = Math.min(ms, await at(tier, refl, s, true));
  }
  return { scale: s, ms, fits: ms <= HARD_MS };
}
/**
 * Подбор ступени качества и разрешения замерами — при каждой загрузке, в обе стороны.
 *   start — с чего начать: { tier, refl, scale } — что подобрано в прошлый раз (слабой машине незачем начинать с «высокого»);
 *   top — выше какой ступени не подниматься; refl — наибольший разрешённый уровень отражений (2, 1 или 0);
 *   tryUp — пробовать ли ступень выше, если на нынешней запас (нет — если недавно уже пробовали и не вышло);
 *   cost(tier, refl, scale) — обещание цены кадра, мс (тот, кто зовёт, сам переключает качество и собирает шейдеры).
 * Вниз: разрешение ступени → на «высоком» без отражений → ступень ниже, пока кадр не укладывается.
 * Вверх: если начали не с верхней ступени, а на полном разрешении запас, — пробуем ступень выше; не потянула — остаёмся.
 * Так неудачный замер (машина была занята) не закрепляется: следующий запуск всё перепроверит.
 * → { tier, refl, scale, ms, upFail — ступень выше пробовали, не потянула, log }
 */
export async function pickQuality({ start, top, refl = 2, tryUp = true, cost }) {
  const log = [];
  const done = new Map(); // что уже мерили в этот раз — второй раз не меряем
  const at = async (tier, r, s, again = false) => {
    const key = tier + r + '@' + s;
    if (done.has(key) && !again) return done.get(key);
    const ms = await cost(tier, r, s);
    done.set(key, again ? Math.min(ms, done.get(key) ?? ms) : ms);
    log.push([tier + (tier === 'high' ? REFL_NAME[r] : '') + (s < 0.995 ? `, ${Math.round(s * 100)} %` : ''), +ms.toFixed(1)]);
    return ms;
  };
  const idx = (t) => ORDER.indexOf(t);
  let tier = ORDER.includes(start.tier) && idx(start.tier) <= idx(top) ? start.tier : top;
  let r = tier === 'high' ? Math.min(refl, start.refl == null ? refl : +start.refl) : 0;
  let res = await fitScale(at, tier, r, tier === start.tier ? start.scale : 1);
  while (!res.fits && tier !== 'low') {
    if (tier === 'high' && r > 0) {
      // без отражений в воде — последняя попытка остаться на «высоком»
      const res0 = await fitScale(at, 'high', 0, res.scale);
      if (res0.fits) {
        r = 0;
        res = res0;
        break;
      }
    }
    tier = ORDER[idx(tier) - 1];
    r = 0;
    res = await fitScale(at, tier, 0, 1);
  }
  // Не укладывается и «низкое» на нижней границе разрешения: 60 кадров этой машине не видать, но меньше точек — всё
  // равно больше кадров. Ставим нижнюю границу; цену там не меряем (каждый такой замер — секунды), а прикидываем.
  if (!res.fits && tier === 'low' && res.scale > FLOOR.low) res = { scale: FLOOR.low, ms: res.ms * (FLOOR.low / res.scale) ** 2, fits: false };
  let upFail = false;
  for (let i = 0; i < 2 && tryUp; i++) {
    const next = ORDER[idx(tier) + 1];
    if (!next || idx(next) > idx(top) || res.scale < 0.995 || res.ms >= UP_MS[tier]) break;
    const rn = next === 'high' ? refl : 0;
    const res2 = await fitScale(at, next, rn, 1);
    if (!res2.fits) {
      upFail = true;
      break; // не потянула — остаёмся на прежней
    }
    tier = next;
    r = rn;
    res = res2;
  }
  // на «высоком» с запасом возвращаем отражения
  if (tier === 'high' && r < refl && res.ms < BUDGET_MS * 0.9) {
    const res2 = await fitScale(at, 'high', refl, res.scale);
    if (res2.fits && res2.scale >= res.scale - 0.12) {
      r = refl;
      res = res2;
    }
  }
  return { tier, refl: tier === 'high' ? r : refl, scale: res.scale, ms: res.ms, upFail, log };
}

/** Уступить очередь странице, не дожидаясь часов: в фоновой вкладке setTimeout срабатывает раз в секунду, а это — сразу. */
export const yieldNow = () =>
  new Promise((ok) => {
    const c = new MessageChannel();
    c.port1.onmessage = () => ok();
    c.port2.postMessage(0);
  });
