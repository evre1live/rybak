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

// ───── ночь свечения (этап 63) ─────
// В тропиках потревоженная вода светится каждую ночь понемногу (client/world.js: BIO). Раз в несколько ночей у моря
// поднимается планктон: свечение во всю силу — след за лодкой горит бирюзой, по воде вспыхивают искры. Какая ночь —
// из зерна комнаты и номера суток, как косяк: у всех в комнате одна и та же.
/** Где бывает ночь свечения: у моря (в пресной воде озера, водопадов и протоки её нет — там своё). */
export const GLOW_LOCS = ['bay', 'blue', 'keys', 'marina'];
/** Часы свечения (с вечера суток до рассвета следующих) и с какого часа о нём говорят. */
export const GLOW_FROM = 21.5;
export const GLOW_TO = 4.5;
export const GLOW_SAY = 19.5;
/** Ночь свечения после суток day: примерно каждая третья. */
export function glowNight(seed, loc, day) {
  if (!GLOW_LOCS.includes(loc)) return false;
  return mulberry32(hashStr(`${seed}:glow:${loc}:${day}`))() < 0.34;
}
/** Свечение в момент T (секунды комнаты): { on, soon, from, to, day } или null — ни сейчас, ни скоро. */
export function glowAt(seed, loc, T, startHour = 8, share) {
  const dk = dayIndex(T, startHour, share);
  if (!glowNight(seed, loc, dk)) return null;
  const from = realAtHour(dk, GLOW_FROM, startHour, share);
  const to = realAtHour(dk, GLOW_TO, startHour, share);
  const early = realAtHour(dk, GLOW_SAY, startHour, share);
  if (T < early || T >= to) return null;
  return { on: T >= from, soon: T < from, from, to, day: dk };
}

// ───── ветер ─────
/**
 * Куда дует ветер в момент T (секунды комнаты): угол, как у флагов (client/flags.js) — полотнище вдоль своей оси x,
 * то есть ветер несёт к (cos d, −sin d). Гуляет медленно, у всех в комнате одинаково.
 */
export const windDir = (T) => 0.9 + Math.sin(T * 0.021) * 0.5 + Math.sin(T * 0.13) * 0.08;

// ───── регата (этап 63) ─────
// Раз в игровые сутки на открытой воде — регата швертботов жителей: несколько кругов через буйки, тот же круг, что у
// гонки на лодках (shared/evening.js: raceCourse), старт перед домашним причалом. Яхты идут сами, каждая своим ходом —
// у всех игроков одинаково (по часам комнаты). Кто в своей лодке у старта к выстрелу — тоже в регате.
export const REGATTA_LOCS = ['bay', 'blue', 'keys', 'marina', 'lake'];
/** Час старта (днём) и с какого часа о регате говорят и яхты подходят к старту. */
export const REGATTA_HOUR = 15;
export const REGATTA_SAY = 13.5;
/**
 * Яхты регаты: имя, цвет паруса, номер и ход — доля полного хода лодки игрока на этой локации (у моторки 12,5 м/с,
 * у вёсельной 7,5): кто идёт без ошибок, обходит вторую-третью; первую — только чисто срезая буйки.
 */
export const REGATTA_BOATS = [
  { id: 'r1', name: 'Альбатрос', sail: '#e2412f', num: 7, k: 0.84 },
  { id: 'r2', name: 'Бриз', sail: '#2f7fd6', num: 12, k: 0.81 },
  { id: 'r3', name: 'Ласточка', sail: '#f2b52c', num: 3, k: 0.775 },
  { id: 'r4', name: 'Корюшка', sail: '#2fae7a', num: 21, k: 0.74 }
];
/** Призы за место среди всех участников (игрок против яхт). */
export const REGATTA_PRIZE = [3000, 1600, 900];
/** Регата суток day: { at — секунды комнаты, когда старт, say — когда о ней говорить } или null (нет на этой локации). */
export function regattaOf(loc, day, startHour = 8, share) {
  if (!REGATTA_LOCS.includes(loc)) return null;
  return { at: realAtHour(day, REGATTA_HOUR, startHour, share), say: realAtHour(day, REGATTA_SAY, startHour, share), day };
}
/**
 * Регата около момента T: { at, say, day, soon — до старта, on — после выстрела } или null. len — сколько после старта
 * она ещё «идёт» (до ухода последней яхты: regattaPlan.end).
 */
export function regattaAt(loc, T, startHour = 8, share, len = 240) {
  const dk = dayIndex(T, startHour, share);
  for (const d of [dk, dk - 1]) {
    const r = regattaOf(loc, d, startHour, share);
    if (!r) return null;
    if (T >= r.say && T < r.at + len) return { ...r, soon: T < r.at, on: T >= r.at };
  }
  return null;
}
/** Сколько кругов в регате: всего около 600 м (один круг гонки — 130–280 м). */
export const regattaLaps = (lapLen) => Math.max(1, Math.min(4, Math.round(600 / Math.max(1, lapLen))));
/** Длины по точкам пути: path.acc[i] — сколько метров от начала до точки i. */
function measure(out) {
  out.acc = [0];
  for (let i = 1; i < out.length; i++) out.acc.push(out.acc[i - 1] + Math.hypot(out[i].x - out[i - 1].x, out[i].z - out[i - 1].z));
  return out;
}
/**
 * Где на пути отметка s метров: { x, z, dx, dz — направление пути (единичное) }. Вне пути — у конца, направление
 * последнего отрезка.
 */
export function alongPath(path, s) {
  const acc = path.acc;
  const n = path.length;
  const L = acc[n - 1];
  let i = 1;
  if (s >= L) i = n - 1;
  else if (s > 0) {
    // путь длинный (сотни точек): ищем отрезок делением пополам
    let lo = 1;
    let hi = n - 1;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (acc[m] < s) lo = m + 1;
      else hi = m;
    }
    i = lo;
  }
  const a = path[i - 1];
  const b = path[i];
  const l = Math.max(1e-6, acc[i] - acc[i - 1]);
  const t = Math.max(0, Math.min(1, (s - acc[i - 1]) / l));
  return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, dx: (b.x - a.x) / l, dz: (b.z - a.z) / l };
}
/**
 * Путь регаты: от старта вокруг буйков (каждый обходят снаружи на round метров) и обратно, laps кругов — точками через
 * step метров, повороты сглажены. Против ветра (курс ближе 48° к ветру, wind — как windDir) яхты идут галсами:
 * лесенкой по tack метров в сторону. canSail(x, z) — где можно плыть: не проходит — обход и галсы ближе.
 */
export function regattaPath(start, course, { round = 6, step = 2, laps = 1, canSail = null, wind = null, tack = 9 } = {}) {
  const marks = course.filter((c) => !c.finish);
  const cx = (start.x + marks.reduce((s, c) => s + c.x, 0)) / (marks.length + 1);
  const cz = (start.z + marks.reduce((s, c) => s + c.z, 0)) / (marks.length + 1);
  // у буйков (ближе 4 м) плыть нельзя — их окрестность не проверяем, как и гонка. Яхта шире линии: проверяем и борта
  // (полтора метра в стороны от пути)
  const ok = (p, i, out) => {
    if (!canSail || marks.some((c) => Math.hypot(p.x - c.x, p.z - c.z) < 4.5)) return true;
    const a = out[Math.max(0, i - 1)];
    const b = out[Math.min(out.length - 1, i + 1)];
    const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const nx = -(b.z - a.z) / l;
    const nz = (b.x - a.x) / l;
    return canSail(p.x, p.z) && canSail(p.x + nx * 1.5, p.z + nz * 1.5) && canSail(p.x - nx * 1.5, p.z - nz * 1.5);
  };
  const fromX = wind == null ? 0 : -Math.cos(wind); // откуда дует
  const fromZ = wind == null ? 0 : Math.sin(wind);
  const build = (rd, amp) => {
    const key = [{ x: start.x, z: start.z }];
    for (let l = 0; l < laps; l++) {
      for (const c of marks) {
        const dx = c.x - cx;
        const dz = c.z - cz;
        const d = Math.hypot(dx, dz) || 1;
        key.push({ x: c.x + (dx / d) * rd, z: c.z + (dz / d) * rd });
      }
      key.push({ x: start.x, z: start.z, lap: l + 1 });
    }
    // галсы: отрезок против ветра — лесенкой
    const pts = [key[0]];
    for (let i = 1; i < key.length; i++) {
      const a = key[i - 1];
      const b = key[i];
      const L = Math.hypot(b.x - a.x, b.z - a.z);
      const ux = (b.x - a.x) / (L || 1);
      const uz = (b.z - a.z) / (L || 1);
      if (amp > 0 && wind != null && L > 50 && ux * fromX + uz * fromZ > Math.cos((48 * Math.PI) / 180)) {
        const n = Math.max(2, Math.round(L / 42));
        for (let k = 1; k < n; k++) {
          const side = k % 2 ? 1 : -1;
          pts.push({ x: a.x + ux * ((L * k) / n) - uz * amp * side, z: a.z + uz * ((L * k) / n) + ux * amp * side });
        }
      }
      pts.push(b);
    }
    // точки через step метров; laps[l] — номер точки, где кончается круг l (путь снова у старта)
    let out = [];
    const ends = [0];
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / step));
      for (let k = 0; k < n; k++) out.push({ x: a.x + ((b.x - a.x) * k) / n, z: a.z + ((b.z - a.z) * k) / n });
      if (b.lap) ends[b.lap] = out.length;
    }
    out.push({ x: start.x, z: start.z });
    ends[laps] = out.length - 1;
    // сглаживание поворотов: несколько проходов «1-2-1» (концы на месте) — радиус поворота метра три-четыре
    for (let pass = 0; pass < 6; pass++) {
      const nx = out.map((p, i) => (i === 0 || i === out.length - 1 ? p : { x: (out[i - 1].x + 2 * p.x + out[i + 1].x) / 4, z: (out[i - 1].z + 2 * p.z + out[i + 1].z) / 4 }));
      out = nx;
    }
    out.ends = ends;
    return out;
  };
  // точка задевает камень или берег — сдвигаем её вбок (до четырёх метров), куда свободно; потом снова сглаживаем
  const relax = (out) => {
    for (let pass = 0; pass < 3; pass++) {
      let moved = false;
      for (let i = 1; i < out.length - 1; i++) {
        if (ok(out[i], i, out)) continue;
        const a = out[i - 1];
        const b = out[i + 1];
        const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
        const nx = -(b.z - a.z) / l;
        const nz = (b.x - a.x) / l;
        for (const d of [0.7, -0.7, 1.4, -1.4, 2.1, -2.1, 2.8, -2.8, 3.5, -3.5, 4.2, -4.2]) {
          const q = { x: out[i].x + nx * d, z: out[i].z + nz * d };
          if (ok(q, i, out)) {
            out[i] = q;
            moved = true;
            break;
          }
        }
      }
      if (!moved) break;
      const ends = out.ends;
      for (let k = 0; k < 2; k++) out = out.map((p, i) => (i === 0 || i === out.length - 1 ? p : { x: (out[i - 1].x + 2 * p.x + out[i + 1].x) / 4, z: (out[i - 1].z + 2 * p.z + out[i + 1].z) / 4 }));
      out.ends = ends;
    }
    return out;
  };
  let out = null;
  for (const [rd, amp] of [[round, tack], [round, tack * 0.5], [round, 0], [round * 0.6, 0], [round * 0.3, 0]]) {
    out = relax(build(rd, amp));
    if (out.every(ok)) break;
  }
  measure(out);
  out.lapAt = out.ends.map((i) => out.acc[i]); // на какой отметке пути кончается каждый круг
  // сколько воды по бокам пути: лево (+n, n — курс, повёрнутый на четверть оборота против часовой) и право — до
  // шести метров, с запасом на полкорпуса; по окну в ±3 точки — меньшее (без рывков)
  const raw = out.map((p, i) => {
    const a = out[Math.max(0, i - 1)];
    const b = out[Math.min(out.length - 1, i + 1)];
    const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const nx = -(b.z - a.z) / l;
    const nz = (b.x - a.x) / l;
    const room = (sg) => {
      if (!canSail) return 6;
      for (let d = 0.5; d <= 6; d += 0.5) if (!canSail(p.x + nx * sg * (d + 1.4), p.z + nz * sg * (d + 1.4))) return d - 0.5;
      return 6;
    };
    return [room(1), room(-1)];
  });
  out.room = raw.map((_, i) => {
    let l = 6;
    let r = 6;
    for (let k = Math.max(0, i - 3); k <= Math.min(raw.length - 1, i + 3); k++) {
      l = Math.min(l, raw[k][0]);
      r = Math.min(r, raw[k][1]);
    }
    return [l, r];
  });
  return out;
}
/** Сколько воды по бокам пути на отметке s: [влево, вправо], м. */
function roomAt(path, s) {
  const acc = path.acc;
  let lo = 0;
  let hi = acc.length - 1;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (acc[m] < s) lo = m + 1;
    else hi = m;
  }
  return path.room[lo];
}
/**
 * Полоса яхты на отметке s: сдвиг вбок от пути (+ — влево). Четыре полосы занимают ±4,8 м; где воды меньше — полосы
 * сдвигаются к свободной стороне и сжимаются все вместе, порядок их не меняется.
 */
const LANE_W = 4.8;
function laneAt(path, lane, s) {
  const [L, R] = roomAt(path, s);
  const f = Math.min(1, (L + R) / (2 * LANE_W));
  const c = Math.max(-R + LANE_W * f, Math.min(L - LANE_W * f, 0));
  return c + lane * f;
}
/**
 * План регаты (одинаковый у всех): путь, старт и яхты. start — { x, z } (raceStart), out — { x, z }: куда от старта
 * открытая вода (нос лодки у причала), vmax — полный ход лодки игрока, T0 — секунды комнаты старта (ветер),
 * pre — за сколько секунд до старта яхты появляются (они подходят к старту из открытой воды).
 * Яхта i в момент t (секунды от старта) — regattaBoat(plan, i, t).
 */
export function regattaPlan(start, course, { canSail = null, out, vmax = 10, T0 = 0, pre = 200 } = {}) {
  const P1 = regattaPath(start, course, { canSail });
  const laps = regattaLaps(P1.acc[P1.acc.length - 1]);
  const wind = windDir(T0);
  // путь — на круг длиннее: после финиша яхты не встают, а уходят по началу следующего круга и гаснут вдали
  const path = regattaPath(start, course, { canSail, laps: laps + 1, wind });
  const L = path.lapAt[laps];
  const ol = Math.hypot(out.x, out.z) || 1;
  const ox = out.x / ol;
  const oz = out.z / ol;
  // места до старта: в ряд поперёк линии, со стороны открытой воды. Яхта у места ходит восьмёркой (±3,2 м вдоль,
  // ±1,6 поперёк) — вся эта площадка с корпусом должна быть на воде: иначе место дальше от старта, ряд теснее
  const n = REGATTA_BOATS.length;
  const room = (x, z) => {
    if (!canSail) return true;
    for (const a of [-5.6, 0, 5.6]) for (const c of [-2.6, 0, 2.6]) if (!canSail(x + ox * a - oz * c, z + oz * a + ox * c)) return false;
    return true;
  };
  const slots = [];
  for (const [far0, gap] of [[8, 5.5], [8, 4.6], [12, 5.5], [12, 4.6], [16, 4.6], [20, 4.6], [26, 4.6]]) {
    slots.length = 0;
    for (let i = 0; i < n; i++) {
      const c = (i - (n - 1) / 2) * gap;
      slots.push({ x: start.x + ox * far0 - oz * c, z: start.z + oz * far0 + ox * c });
    }
    if (slots.every((q) => room(q.x, q.z))) break;
  }
  const slot = (i) => slots[i];
  // откуда подходят: по пути первого круга — с отметки, где он дальше всего от старта, и ещё в сторону
  let far = 0;
  for (let i = 0; i < P1.length; i++) if (Math.hypot(P1[i].x - start.x, P1[i].z - start.z) > Math.hypot(P1[far].x - start.x, P1[far].z - start.z)) far = i;
  // прямая a → b для яхты: каждые полтора метра середина и борта (±1,6 м) на воде
  const lineOk = (a, b) => {
    if (!canSail) return true;
    const l = Math.hypot(b.x - a.x, b.z - a.z);
    const n = Math.max(1, Math.ceil(l / 1.5));
    const nx = -(b.z - a.z) / (l || 1);
    const nz = (b.x - a.x) / (l || 1);
    for (let k = 0; k <= n; k++) {
      const x = a.x + ((b.x - a.x) * k) / n;
      const z = a.z + ((b.z - a.z) * k) / n;
      if (!canSail(x, z) || !canSail(x + nx * 1.6, z + nz * 1.6) || !canSail(x - nx * 1.6, z - nz * 1.6)) return false;
    }
    return true;
  };
  // откуда яхта i приходит к старту и куда уходит после финиша: точка у дальней части круга, прямые до неё — по воде
  const fromOf = (i) => {
    for (const dk of [0, -10, 10, -20, 20, -35, 35, -50]) {
      const j = Math.max(0, Math.min(P1.length - 1, far - i * 6 + dk));
      for (const lat of [(i - 1.5) * 6, (i - 1.5) * 3, 0]) {
        const q = { x: P1[j].x - oz * lat, z: P1[j].z + ox * lat };
        if (lineOk(q, slot(i)) && lineOk(start, q)) return q;
      }
    }
    const q = P1[Math.max(0, far - i * 6)];
    return { x: q.x, z: q.z };
  };
  const boats = REGATTA_BOATS.map((b, i) => {
    const r = mulberry32(hashStr(`regatta:${b.id}:${Math.round(T0)}`));
    const v = vmax * b.k;
    // ход неровный: то прибавит, то отстанет — места меняются по ходу. A — на сколько метров, w — как часто
    const w = 0.05 + r() * 0.04;
    const A = Math.min(5, (v * 0.12) / w);
    const ph = r() * Math.PI * 2;
    const s = (t) => v * t + A * (Math.sin(w * t + ph) - Math.sin(ph));
    // финиш: s(t) = L (s растёт: A·w < v)
    let lo = L / (v * 1.3);
    let hi = L / (v * 0.7);
    for (let k = 0; k < 40; k++) {
      const m = (lo + hi) / 2;
      if (s(m) < L) lo = m;
      else hi = m;
    }
    return { ...b, v, A, w, ph, fin: hi, slot: slot(i) };
  });
  const last = Math.max(...boats.map((b) => b.fin));
  // докуда уходят по лишнему кругу после финиша: дальняя от старта точка его
  let away = L;
  let ad = 0;
  for (let i = path.ends[laps]; i < path.length; i++) {
    const d = Math.hypot(path[i].x - start.x, path[i].z - start.z);
    if (d > ad) {
      ad = d;
      away = path.acc[i];
    }
  }
  // оттуда — прочь в открытую воду, сколько позволяет вода (до 170 м), каждая яхта своей полосой: там и гаснут.
  // К старту они приходят тем же путём наоборот: из дали — к дальней точке круга — к своему месту у линии
  const A0 = alongPath(path, away);
  const lane = (i) => (i - (n - 1) / 2) * 5;
  let exit = null;
  for (const len of [170, 130, 95, 65, 40]) {
    for (const ang of [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2]) {
      const dx = ox * Math.cos(ang) - oz * Math.sin(ang);
      const dz = ox * Math.sin(ang) + oz * Math.cos(ang);
      const ok = boats.every((_, i) => {
        const a = { x: A0.x - dz * lane(i) * 0.7, z: A0.z + dx * lane(i) * 0.7 };
        const e = { x: A0.x + dx * len - dz * lane(i), z: A0.z + dz * len + dx * lane(i) };
        return lineOk(A0, a) && lineOk(a, e);
      });
      if (ok) {
        exit = { dx, dz, len };
        break;
      }
    }
    if (exit) break;
  }
  if (!exit) exit = { dx: ox, dz: oz, len: 0 };
  // полосы гонки: в том же порядке, в каком яхты стоят у линии (поперёк первого отрезка), — со старта никто никому не
  // пересекает дорогу; дальше каждая идёт своей полосой, яхты не проходят одна сквозь другую
  {
    const d0 = alongPath(path, 6);
    const order = boats.map((b, i) => ({ i, k: (b.slot.x - start.x) * -d0.dz + (b.slot.z - start.z) * d0.dx })).sort((a, b) => b.k - a.k);
    order.forEach((o, j) => (boats[o.i].race = ((n - 1) / 2 - j) * ((2 * LANE_W) / (n - 1))));
  }
  // полосы ухода — в том же порядке, что полосы гонки у дальней точки круга: к ней яхты подходят каждая своей
  // полосой и уходят, не пересекая друг другу дорогу
  {
    const A = alongPath(path, away);
    const same = -A.dz * -exit.dz + A.dx * exit.dx >= 0; // нормаль пути и поперечник полосы ухода смотрят в одну сторону
    const byRace = boats.map((b, i) => i).sort((a, c) => boats[c].race - boats[a].race);
    byRace.forEach((bi, j) => (boats[bi].laneJ = same ? j : n - 1 - j));
  }
  for (let i = 0; i < boats.length; i++) {
    const b = boats[i];
    b.lane = lane(n - 1 - b.laneJ);
    b.a = { x: A0.x - exit.dz * b.lane * 0.7, z: A0.z + exit.dx * b.lane * 0.7 }; // у дальней точки круга
    b.e = { x: A0.x + exit.dx * exit.len - exit.dz * b.lane, z: A0.z + exit.dz * exit.len + exit.dx * b.lane }; // вдали
  }
  // подход к старту — строем, друг за другом по одному пути: из дали к дальней точке круга, оттуда к «развилке»
  // в нескольких метрах за линией мест (со стороны открытой воды); с развилки каждая — к своему месту. Так яхты не
  // идут бок о бок и не пересекают друг другу дорогу.
  const mx = slots.reduce((q, p) => q + p.x, 0) / n;
  const mz = slots.reduce((q, p) => q + p.z, 0) / n;
  let G = null;
  for (const g of [10, 16, 6, 22, 30]) {
    const q = { x: mx + ox * g, z: mz + oz * g };
    if (slots.every((sl) => lineOk(q, sl))) {
      G = q;
      break;
    }
  }
  if (!G) G = { x: mx + ox * 8, z: mz + oz * 8 };
  let Q = null;
  if (exit.len > 0) {
    const E0 = { x: A0.x + exit.dx * exit.len, z: A0.z + exit.dz * exit.len };
    if (lineOk(A0, G)) Q = [E0, { x: A0.x, z: A0.z }, G];
    else if (lineOk(E0, G)) Q = [E0, G];
  }
  if (!Q) {
    for (let i = 0; i < n && !Q; i++) {
      const f = fromOf(i);
      if (lineOk(f, G)) Q = [f, G];
    }
    if (!Q) Q = [fromOf(1), G];
  }
  const QL = [0];
  for (let k = 1; k < Q.length; k++) QL.push(QL[k - 1] + Math.hypot(Q[k].x - Q[k - 1].x, Q[k].z - Q[k - 1].z));
  const gapT = 8; // через сколько секунд выходит следующая
  const Tp = 14; // с развилки до места
  const Tq = Math.max(20, pre - 70 - (n - 1) * gapT - Tp - 4); // по пути строя
  const app = { Q, QL, G, gapT, Tp, Tq };
  for (const b of boats) b.from = Q[0];
  return { path, laps, L, away, exit, app, wind, start: { x: start.x, z: start.z }, out: { x: ox, z: oz }, boats, pre, end: last + 75 };
}
/** Отметка пути яхты b через t секунд после старта (до старта — 0). */
export const regattaS = (b, t) => (t <= 0 ? 0 : b.v * t + b.A * (Math.sin(b.w * t + b.ph) - Math.sin(b.ph)));
const sm = (k) => k * k * (3 - 2 * k);
/**
 * Где яхта i через t секунд после старта (t < 0 — до старта): { x, z, hx, hz — куда смотрит нос (единичный), v — ход,
 * s — отметка пути, act: 'in' | 'wait' | 'race' | 'out', show — видна ли }. Повороты на пути гладкие: курс берём по
 * отрезку в четыре метра вокруг яхты.
 */
export function regattaBoat(plan, i, t) {
  const b = plan.boats[i];
  const S = plan.start;
  if (t < -plan.pre || t > b.fin + 75) return { x: b.from.x, z: b.from.z, hx: 0, hz: 1, v: 0, s: 0, act: 'out', show: false, fade: 0 };
  if (t < -70) {
    // подходят к старту строем (plan.app): яхта i выходит через i·gapT секунд после первой, идёт по пути строя
    // ровным ходом (разгон — первые пять секунд), с развилки — к своему месту; пришла раньше других — стоит на месте
    const A = plan.app;
    const t0 = -plan.pre + i * A.gapT;
    if (t < t0) return { x: b.from.x, z: b.from.z, hx: 0, hz: 1, v: 0, s: 0, act: 'in', show: false, fade: 0 };
    const tq = t - t0;
    const fade = Math.min(1, tq / 5);
    const LQ = A.QL[A.QL.length - 1];
    const vq = LQ / Math.max(1, A.Tq - 2.5); // с учётом разгона
    if (tq < A.Tq) {
      const d = Math.min(LQ, vq * (tq < 5 ? (tq * tq) / 10 : tq - 2.5));
      let j = 1;
      while (j < A.Q.length - 1 && A.QL[j] < d) j++;
      const a = A.Q[j - 1];
      const c = A.Q[j];
      const l = Math.max(1e-6, A.QL[j] - A.QL[j - 1]);
      const q = Math.max(0, Math.min(1, (d - A.QL[j - 1]) / l));
      let hx = (c.x - a.x) / l;
      let hz = (c.z - a.z) / l;
      if (j < A.Q.length - 1) {
        // на изломе пути строя курс поворачивает заранее, за шесть метров
        const n2 = A.Q[j + 1];
        const l2 = Math.hypot(n2.x - c.x, n2.z - c.z) || 1;
        const g = sm(Math.max(0, Math.min(1, 1 - (A.QL[j] - d) / 6)));
        hx = hx * (1 - g) + ((n2.x - c.x) / l2) * g;
        hz = hz * (1 - g) + ((n2.z - c.z) / l2) * g;
        const hl = Math.hypot(hx, hz) || 1;
        hx /= hl;
        hz /= hl;
      }
      return { x: a.x + (c.x - a.x) * q, z: a.z + (c.z - a.z) * q, hx, hz, v: tq < 5 ? (vq * tq) / 5 : vq, s: 0, act: 'in', show: true, fade };
    }
    // с развилки — к своему месту; курс — с пути строя на место за первые три секунды
    const G = A.G;
    const dx = b.slot.x - G.x;
    const dz = b.slot.z - G.z;
    const l = Math.hypot(dx, dz) || 1;
    const u = Math.min(1, (tq - A.Tq) / A.Tp);
    const k = sm(u);
    const qa = A.Q[A.Q.length - 2];
    const ql = Math.hypot(G.x - qa.x, G.z - qa.z) || 1;
    const g = sm(Math.min(1, (tq - A.Tq) / 3));
    let hx = ((G.x - qa.x) / ql) * (1 - g) + (dx / l) * g;
    let hz = ((G.z - qa.z) / ql) * (1 - g) + (dz / l) * g;
    const hl = Math.hypot(hx, hz) || 1;
    return { x: G.x + dx * k, z: G.z + dz * k, hx: hx / hl, hz: hz / hl, v: u < 1 ? Math.max(0.4, (l * 6 * u * (1 - u)) / A.Tp) : 0.3, s: 0, act: 'in', show: true, fade };
  }
  if (t < 0) {
    // ждут выстрела: ходят малыми восьмёрками у своего места, к старту — носом на линию
    const ph = i * 1.7;
    const g = (1 - sm(Math.min(1, Math.max(0, (t + 12) / 10)))) * sm(Math.min(1, Math.max(0, (t + 70) / 10)));
    const ox = plan.out.x;
    const oz = plan.out.z;
    const a = Math.sin(t * 0.11 + ph) * 3.2 * g;
    const c = Math.sin(t * 0.22 + ph) * 1.6 * g;
    const x = b.slot.x + ox * a - oz * c;
    const z = b.slot.z + oz * a + ox * c;
    // курс — производная восьмёрки; к старту — к первой отметке пути
    const da = Math.cos(t * 0.11 + ph) * 0.352 * g;
    const dc = Math.cos(t * 0.22 + ph) * 0.352 * g;
    let hx = ox * da - oz * dc;
    let hz = oz * da + ox * dc;
    const p = alongPath(plan.path, 12);
    const tx = p.x - x;
    const tz = p.z - z;
    const tl = Math.hypot(tx, tz) || 1;
    // в начале ожидания — курс, с которым пришла с развилки; к выстрелу — на первую отметку пути
    const late = sm(Math.min(1, Math.max(0, (t + 12) / 10)));
    const A = plan.app;
    const dl = Math.hypot(b.slot.x - A.G.x, b.slot.z - A.G.z) || 1;
    const ax = (b.slot.x - A.G.x) / dl;
    const az = (b.slot.z - A.G.z) / dl;
    const early = 1 - sm(Math.min(1, Math.max(0, (t + 70) / 10)));
    hx = hx * g + (tx / tl) * late + ax * early * (1 - late);
    hz = hz * g + (tz / tl) * late + az * early * (1 - late);
    const hl = Math.hypot(hx, hz) || 1;
    return { x, z, hx: hx / hl, hz: hz / hl, v: Math.hypot(da, dc) + 0.4, s: 0, act: 'wait', show: true, fade: 1 };
  }
  if (t <= b.fin) {
    const s = Math.min(plan.L, regattaS(b, t));
    const p = alongPath(plan.path, s);
    // каждая яхта — своей полосой сбоку от пути (где тесно — ближе к нему); со старта — со своего места у линии:
    // первые 25 м место сменяется полосой
    const k = Math.max(0, 1 - s / 25);
    const p0 = alongPath(plan.path, s - 2);
    const p1 = alongPath(plan.path, s + 2);
    let hx = p1.x - p0.x;
    let hz = p1.z - p0.z;
    const hl = Math.hypot(hx, hz) || 1;
    const ln = laneAt(plan.path, b.race, s) * (1 - k);
    const x = p.x - (hz / hl) * ln + (b.slot.x - S.x) * k;
    const z = p.z + (hx / hl) * ln + (b.slot.z - S.z) * k;
    const v = b.v + b.A * b.w * Math.cos(b.w * t + b.ph);
    return { x, z, hx: hx / hl, hz: hz / hl, v, s, act: 'race', show: true, fade: 1 };
  }
  // финиш: ход сбавляют до трёх метров в секунду, по началу следующего круга — до дальней его точки, оттуда своей
  // полосой прочь в открытую воду; там, вдали, гаснут
  const u = t - b.fin;
  const tau = 4;
  const s = plan.L + 3 * u + (b.v - 3) * tau * (1 - Math.exp(-u / tau));
  const v = 3 + (b.v - 3) * Math.exp(-u / tau);
  const fade = Math.max(0, Math.min(1, (b.fin + 75 - t) / 5));
  if (s <= plan.away) {
    const p = alongPath(plan.path, s);
    const p0 = alongPath(plan.path, s - 2);
    const p1 = alongPath(plan.path, s + 2);
    const hx = p1.x - p0.x;
    const hz = p1.z - p0.z;
    const hl = Math.hypot(hx, hz) || 1;
    // своей полосой гонки — до дальней точки круга; дальше — своей полосой ухода (b.a, b.e)
    const ln = laneAt(plan.path, b.race, s);
    return { x: p.x - (hz / hl) * ln, z: p.z + (hx / hl) * ln, hx: hx / hl, hz: hz / hl, v, s, act: 'out', show: true, fade };
  }
  // от своей полосы у дальней точки круга — к началу полосы ухода (b.a) и по ней вдаль (b.e)
  const A0 = alongPath(plan.path, plan.away);
  const l0 = laneAt(plan.path, b.race, plan.away);
  const P = [{ x: A0.x - A0.dz * l0, z: A0.z + A0.dx * l0 }, b.a, b.e];
  let d = s - plan.away;
  let k = 1;
  let seg = Math.hypot(P[1].x - P[0].x, P[1].z - P[0].z);
  if (d > seg) {
    d -= seg;
    k = 2;
    seg = Math.hypot(P[2].x - P[1].x, P[2].z - P[1].z);
  }
  const a = P[k - 1];
  const c = P[k];
  const l = Math.max(1e-6, seg);
  const q = Math.min(1, d / l);
  // курс: с пути круга — на полосу (поворот за первые шесть метров)
  const g = sm(Math.min(1, (s - plan.away) / 6));
  let hx = A0.dx * (1 - g) + plan.exit.dx * g;
  let hz = A0.dz * (1 - g) + plan.exit.dz * g;
  const hl = Math.hypot(hx, hz) || 1;
  const stop = k === 2 && q >= 1; // дальше полосы не идут: стоят и гаснут
  return { x: a.x + (c.x - a.x) * q, z: a.z + (c.z - a.z) * q, hx: hx / hl, hz: hz / hl, v: stop ? 0.3 : v, s, act: 'out', show: true, fade };
}
/** Места на финише: яхты и игроки — [{ id, t }], у игрока t — его время (нет — не доплыл). → по возрастанию времени. */
export function regattaPlaces(plan, extra = []) {
  return [...plan.boats.map((b) => ({ id: b.id, name: b.name, t: b.fin, boat: true })), ...extra.filter((e) => e.t > 0)].sort((a, b) => a.t - b.t);
}

// ───── встречи на воде (этап 63) ─────
/**
 * Бутылка с картой: в иные сутки (примерно каждые вторые) к базе прибивает бутылку. Когда — из зерна комнаты:
 * { h0 — с какого часа она плывёт к причалу (из открытой воды), h1 — когда уже у причала, h2 — когда её уносит }.
 */
export function bottleOf(seed, loc, day) {
  const r = mulberry32(hashStr(`${seed}:bottle:${loc}:${day}`));
  if (r() > 0.5) return null;
  const h0 = 8 + Math.floor(r() * 16) / 2; // 8:00 … 15:30
  return { h0, h1: h0 + 1.5, h2: h0 + 5, k: r(), side: r() < 0.5 ? -1 : 1 };
}
/**
 * Клад по карте из бутылки: точка на воде — из зерна комнаты, суток и номера попытки. pick(r) — функция места
 * (локация знает свою воду): получает генератор r и возвращает { x, z } или null.
 */
export function treasureOf(seed, loc, day, pick) {
  const r = mulberry32(hashStr(`${seed}:treasure:${loc}:${day}`));
  for (let i = 0; i < 40; i++) {
    const p = pick(r);
    if (p) return p;
  }
  return null;
}
/** Сколько монет в кладе по карте (сам сундучок — сверх того, его можно продать). */
export const TREASURE_COINS = 2500;
/**
 * Сломанное весло: в иные сутки (примерно каждые третьи) рыбак-житель (client/fishers.js) после обеда застревает на
 * дневном месте — весло сломалось — и машет проплывающим: «Дотянете до дома?». С TOW_H0 до TOW_H1 часа игры.
 */
export const TOW_H0 = 16.25;
export const TOW_H1 = 18.75;
export const TOW_COINS = 1200;
export function towDay(seed, loc, day, who = '') {
  return mulberry32(hashStr(`${seed}:tow:${loc}:${who}:${day}`))() < 0.34;
}
