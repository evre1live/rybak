// Вечер на базе (этап 50в): правила дартса, домино и гонки между буями. Только числа и правила — без картинки;
// ими пользуются игра (client/evening.js, client/main.js) и проверки.

// ───── дартс ─────
// Мишень настоящих размеров (метры): «яблочко» 12,7 мм, внешний круг 31,8 мм, утроение 97–107 мм, удвоение
// 160–170 мм от центра; дальше — промах по очкам (но в мишень). Сектора по часовой стрелке от верхнего.
export const DART_SECTORS = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
export const DART_R = { bull: 0.00635, outer: 0.0159, trebleIn: 0.097, trebleOut: 0.107, doubleIn: 0.16, doubleOut: 0.17, board: 0.2255 };
/** Сколько дротиков в игре и в подходе. */
export const DARTS_PER_TURN = 3;
export const DARTS_GAME = 9;
/** Куда пришёлся дротик: (x, y) — от центра мишени, м (y — вверх). → { pts, mult, sector, ring } */
export function dartScore(x, y) {
  const r = Math.hypot(x, y);
  if (r <= DART_R.bull) return { pts: 50, mult: 2, sector: 25, ring: 'bull' };
  if (r <= DART_R.outer) return { pts: 25, mult: 1, sector: 25, ring: 'outer' };
  if (r > DART_R.board) return { pts: 0, mult: 0, sector: 0, ring: 'miss' };
  if (r > DART_R.doubleOut) return { pts: 0, mult: 0, sector: 0, ring: 'out' };
  // угол от верха по часовой стрелке; сектор — 18°, двадцатка — от −9° до +9°
  const a = (Math.atan2(x, y) * 180) / Math.PI;
  const i = Math.floor((((a + 9) % 360) + 360) % 360 / 18);
  const sector = DART_SECTORS[i];
  const mult = r >= DART_R.doubleIn ? 2 : r >= DART_R.trebleIn && r <= DART_R.trebleOut ? 3 : 1;
  return { pts: sector * mult, mult, sector, ring: mult === 2 ? 'double' : mult === 3 ? 'treble' : 'single' };
}
/** Подпись попадания: «Т20», «Д16», «Яблочко», «Мимо». */
export function dartText(s) {
  if (s.ring === 'bull') return 'Яблочко!';
  if (s.ring === 'outer') return '25';
  if (!s.pts) return 'Мимо';
  return (s.mult === 3 ? 'Т' : s.mult === 2 ? 'Д' : '') + s.sector;
}
/** Разброс броска, м (одна сигма у мишени): спокойная рука — меньше, бросок на бегу или с поворота — больше. */
export const dartSpread = (shake = 0) => 0.018 + Math.min(1, shake) * 0.05;

// ───── домино ─────
// Двойная шестёрка: 28 костей, по 7 на руки, остальные — «базар». Ход: положить кость к одному из концов цепочки;
// нечем — брать из базара, пока не найдётся; базар пуст — пропуск. Кто первым выложил все кости — выиграл
// и получает очки по сумме точек на костях соперника; «рыба» (ходить некому) — выигрывает тот, у кого точек меньше.
export function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function dominoSet() {
  const out = [];
  for (let a = 0; a <= 6; a++) for (let b = a; b <= 6; b++) out.push([a, b]);
  return out;
}
const pips = (h) => h.reduce((s, t) => s + t[0] + t[1], 0);
const same = (x, y) => (x[0] === y[0] && x[1] === y[1]) || (x[0] === y[1] && x[1] === y[0]);
/**
 * Новая партия на двоих: seed — общий для обоих игроков (вдвоём партия у всех одинаковая). Первым ходит тот,
 * у кого старший дубль (нет дублей — старшая кость).
 */
export function newDomino(seed) {
  const r = mulberry(seed);
  const set = dominoSet();
  for (let i = set.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [set[i], set[j]] = [set[j], set[i]];
  }
  const hands = [set.slice(0, 7), set.slice(7, 14)];
  const best = (h) => {
    let v = -1;
    for (const t of h) v = Math.max(v, t[0] === t[1] ? 100 + t[0] : t[0] + t[1]);
    return v;
  };
  return { hands, pool: set.slice(14), line: [], ends: null, turn: best(hands[0]) >= best(hands[1]) ? 0 : 1, passes: 0, over: null, log: [] };
}
/** Можно ли положить кость t: к какому концу ('L' или 'R'), [] — нельзя. Первая кость — куда угодно. */
export function fits(g, t) {
  if (!g.ends) return ['R'];
  const out = [];
  if (t[0] === g.ends[0] || t[1] === g.ends[0]) out.push('L');
  if (t[0] === g.ends[1] || t[1] === g.ends[1]) out.push('R');
  return out;
}
export const canMove = (g, who) => g.hands[who].some((t) => fits(g, t).length > 0);
/** Ход игрока who: кость t к концу end. → { ok } (или ошибка — не его ход, нет такой кости, не подходит). */
export function domPlay(g, who, t, end) {
  if (g.over) return { ok: false, error: 'Партия окончена' };
  if (g.turn !== who) return { ok: false, error: 'Сейчас не ваш ход' };
  const i = g.hands[who].findIndex((x) => same(x, t));
  if (i < 0) return { ok: false, error: 'Такой кости нет' };
  const tile = g.hands[who][i];
  if (!fits(g, tile).includes(end)) return { ok: false, error: 'Сюда не подходит' };
  g.hands[who].splice(i, 1);
  if (!g.ends) {
    g.line.push([tile[0], tile[1]]);
    g.ends = [tile[0], tile[1]];
  } else if (end === 'L') {
    const v = tile[1] === g.ends[0] ? tile[0] : tile[1];
    g.line.unshift(tile[1] === g.ends[0] ? [tile[0], tile[1]] : [tile[1], tile[0]]);
    g.ends[0] = v;
  } else {
    const v = tile[0] === g.ends[1] ? tile[1] : tile[0];
    g.line.push(tile[0] === g.ends[1] ? [tile[0], tile[1]] : [tile[1], tile[0]]);
    g.ends[1] = v;
  }
  g.passes = 0;
  g.log.push({ who, op: 'play', t: [tile[0], tile[1]], end });
  if (!g.hands[who].length) return finish(g, who, 'out');
  g.turn = 1 - who;
  return { ok: true };
}
/** Взять кость из базара (только когда ходить нечем). */
export function domDraw(g, who) {
  if (g.over || g.turn !== who) return { ok: false, error: 'Сейчас не ваш ход' };
  if (canMove(g, who)) return { ok: false, error: 'Есть чем ходить' };
  if (!g.pool.length) return { ok: false, error: 'Базар пуст' };
  const t = g.pool.shift();
  g.hands[who].push(t);
  g.log.push({ who, op: 'draw' });
  return { ok: true, t };
}
/** Пропустить ход (ходить нечем, базар пуст). Оба пропустили — «рыба». */
export function domPass(g, who) {
  if (g.over || g.turn !== who) return { ok: false, error: 'Сейчас не ваш ход' };
  if (canMove(g, who) || g.pool.length) return { ok: false, error: 'Пропускать нельзя' };
  g.passes++;
  g.log.push({ who, op: 'pass' });
  if (g.passes >= 2) {
    const a = pips(g.hands[0]);
    const b = pips(g.hands[1]);
    return finish(g, a === b ? -1 : a < b ? 0 : 1, 'fish');
  }
  g.turn = 1 - who;
  return { ok: true };
}
function finish(g, winner, why) {
  const a = pips(g.hands[0]);
  const b = pips(g.hands[1]);
  const pts = winner < 0 ? 0 : why === 'out' ? (winner === 0 ? b : a) : Math.abs(a - b);
  g.over = { winner, why, pts };
  return { ok: true, over: g.over };
}
/**
 * Ход соперника-жителя: кладёт самую «тяжёлую» подходящую кость (дубли — охотнее), чтобы не остаться с очками;
 * нечем — берёт из базара, базар пуст — пропускает. Возвращает, что сделал.
 */
export function domBot(g, who) {
  if (g.over || g.turn !== who) return null;
  let best = null;
  for (const t of g.hands[who])
    for (const end of fits(g, t)) {
      const v = t[0] + t[1] + (t[0] === t[1] ? 4 : 0);
      if (!best || v > best.v) best = { t, end, v };
    }
  if (best) return { op: 'play', t: best.t, end: best.end, r: domPlay(g, who, best.t, best.end) };
  if (g.pool.length) return { op: 'draw', r: domDraw(g, who) };
  return { op: 'pass', r: domPass(g, who) };
}
export const domPips = pips;

// ───── гонка на лодках между буями ─────
/**
 * Круг гонки: старт у домашнего причала (start — { x, z }: на воде перед ним), дальше — буйки (buoys — [[x, z]])
 * по кругу вокруг их середины, и обратно к старту. Берём не больше четырёх ближних буйков (дальние вехи на краю
 * локации делают круг на полчаса), и только такие, к которым лодка идёт по прямой: canSail(x, z) — где можно плыть
 * (через пирс и камни прямой путь не годится). → [{ x, z, r }]: r — насколько близко пройти.
 */
export function raceCourse(start, buoys, canSail = () => true, max = 4, reach = 220) {
  const clear = (a, b) => {
    const d = Math.hypot(b.x - a.x, b.z - a.z);
    const n = Math.max(1, Math.ceil(d / 2));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const x = a.x + (b.x - a.x) * t;
      const z = a.z + (b.z - a.z) * t;
      // у самого буйка плыть нельзя (это преграда) — его окрестность в 4 м не проверяем
      if (Math.hypot(x - a.x, z - a.z) < 4 || Math.hypot(x - b.x, z - b.z) < 4) continue;
      if (!canSail(x, z)) return false;
    }
    return true;
  };
  const near = buoys
    .map(([x, z]) => ({ x, z, d: Math.hypot(x - start.x, z - start.z) }))
    .filter((b) => b.d > 8 && b.d < reach)
    .sort((a, b) => a.d - b.d)
    .slice(0, max);
  for (let n = near.length; n >= 2; n--) {
    const pick = near.slice(0, n);
    const cx = (start.x + pick.reduce((s, b) => s + b.x, 0)) / (n + 1);
    const cz = (start.z + pick.reduce((s, b) => s + b.z, 0)) / (n + 1);
    const a0 = Math.atan2(start.z - cz, start.x - cx);
    const ang = (b) => (((Math.atan2(b.z - cz, b.x - cx) - a0) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    for (const dir of [1, -1]) {
      const order = pick.slice().sort((a, b) => dir * (ang(a) - ang(b)));
      const pts = [start, ...order, start];
      let ok = true;
      for (let i = 1; i < pts.length && ok; i++) ok = clear(pts[i - 1], pts[i]);
      if (ok) return [...order.map((b) => ({ x: b.x, z: b.z, r: 7 })), { x: start.x, z: start.z, r: 9, finish: true }];
    }
    // не вышло — без самого дальнего буйка; и ещё раз — без каждого по очереди
    for (let k = 0; k < n; k++) {
      const alt = near.slice(0, n + 1).filter((_, j) => j !== k).slice(0, n);
      if (alt.length < 2) continue;
      const pts2 = alt;
      const cx2 = (start.x + pts2.reduce((s, b) => s + b.x, 0)) / (pts2.length + 1);
      const cz2 = (start.z + pts2.reduce((s, b) => s + b.z, 0)) / (pts2.length + 1);
      const a2 = Math.atan2(start.z - cz2, start.x - cx2);
      const ang2 = (b) => (((Math.atan2(b.z - cz2, b.x - cx2) - a2) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
      for (const dir of [1, -1]) {
        const order = pts2.slice().sort((a, b) => dir * (ang2(a) - ang2(b)));
        const pts = [start, ...order, start];
        let ok = true;
        for (let i = 1; i < pts.length && ok; i++) ok = clear(pts[i - 1], pts[i]);
        if (ok) return [...order.map((b) => ({ x: b.x, z: b.z, r: 7 })), { x: start.x, z: start.z, r: 9, finish: true }];
      }
    }
  }
  return null;
}
/** Старт гонки: на воде в 16 м перед носом лодки у домашнего причала (m — MOORINGS[0]: x, z, yaw). */
export const raceStart = (m, k = 16) => ({ x: m.x - Math.sin(m.yaw) * k, z: m.z - Math.cos(m.yaw) * k });
/** Время гонки: «1:07,4». */
export function raceTime(sec) {
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(1).replace('.', ',')}`;
}
