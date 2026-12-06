// Этап 55 «Вываживание всем телом»: поза героя без записанных движений — по натяжению лески, по тому, где рыба,
// и по ходу лодки. Только числа (без графики): character.js кладёт их в позу куклы, test/body.test.js проверяет.
//  - Бой: откидывается назад тем сильнее, чем туже леска; держит рыбу — удилище вверх («качает»), мотает — опускает,
//    левая рука крутит катушку; корпус, таз и голова — к рыбе; упор: левая нога вперёд, правая назад, колени согнуты.
//  - Подсечка: первые 0,45 с боя — рывок всем корпусом и удилищем вверх.
//  - Рывок рыбы (натяжение подскочило или почти у красного) — переступает: одна нога шагает и встаёт обратно.
//  - Ноги ставит на землю сам (legIK): на склоне, у ступени — каждая стопа на своей высоте.
//  - В лодке: сидит, стопы на дне (без болтания), а на ходу без мотора гребёт — вёслами всей спиной или веслом с
//    поворотом корпуса.

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** Ноги куклы (character.js): бедро и голень до подошвы, м; сустав бедра ниже таза на HIP_DROP. */
export const THIGH = 0.4;
export const SHIN = 0.43;
export const HIP_DROP = 0.03;
/**
 * Мерки ноги для поз: H — от сустава бедра до точки, которая встаёт на землю (у куклы — подошва, у героя — щиколотка над
 * землёй, как в его исходной стойке), по вертикали; a, b — бедро и голень до этой точки; k — во сколько раз сдвиг таза
 * героя больше сдвига таза куклы (hero.js: hipK). Ноги куклы — PUPPET_LEG; у героя свои (character.js: legDims).
 */
export const PUPPET_LEG = { H: THIGH + SHIN, a: THIGH, b: SHIN, k: 1, side: 0.1 };
/** Подсечка — столько секунд рывок. */
export const HOOK_JERK = 0.45;
/** Шаг под рывком рыбы: длительность и пауза до следующего, с. */
export const STEP_LEN = 0.5;
export const STEP_CD = 1.6;

/**
 * Две кости ноги в плоскости шага: стопа должна встать на f м вперёд (минус — назад) и на d м ниже сустава бедра.
 * → { thigh, knee }: наклон бедра вперёд от вертикали (рад) и сгиб колена назад (рад, ≥ 0). Колено смотрит вперёд.
 * Дальше длины ноги не тянется: тогда нога прямая и смотрит на цель.
 */
export function legIK(f, d, a = THIGH, b = SHIN) {
  const r = clamp(Math.hypot(f, d), 0.05, a + b - 1e-4);
  const aim = Math.atan2(f, d); // куда смотреть от сустава бедра (от вертикали вниз, вперёд — плюс)
  const inner = Math.acos(clamp((a * a + r * r - b * b) / (2 * a * r), -1, 1)); // угол между бедром и линией на стопу
  const kneeIn = Math.acos(clamp((a * a + b * b - r * r) / (2 * a * b), -1, 1)); // угол в колене
  return { thigh: aim + inner, knee: Math.PI - kneeIn };
}
/** Где окажется подошва при таком бедре и колене (проверка legIK): { f, d } в тех же осях. */
export function legFK(thigh, knee, a = THIGH, b = SHIN) {
  const s = thigh - knee;
  return { f: a * Math.sin(thigh) + b * Math.sin(s), d: a * Math.cos(thigh) + b * Math.cos(s) };
}

/** Состояние позы одного героя между кадрами. */
export function newBody() {
  return { mode: '', age: 0, slowT: 0, stepT: 0, stepCD: 0, stepSide: 0, rowPh: 0, rowSide: 1 };
}

/**
 * Бой с рыбой: поза куклы P (character.js) по натяжению st.tens, где рыба st.fishYaw (рад от взгляда, плюс — слева),
 * мотает ли st.reel, ведёт ли рыбу вбок st.steer. B — newBody() этого героя. t — время для покачиваний.
 * leg — мерки ноги (PUPPET_LEG или героя), ground — { l, r }: на сколько земля под левой и правой стопой выше, чем под
 * героем (м, в мерах ноги), или null.
 */
export function fightPose(P, st, B, dt, t, leg = PUPPET_LEG, ground = null) {
  const T = clamp(st.tens || 0, 0, 1);
  const reel = !!st.reel;
  const rel = clamp(st.fishYaw || 0, -1.3, 1.3);
  const steer = clamp(st.steer || 0, -1, 1);
  B.age += dt;
  // подсечка: рывок всем корпусом — пружиной вверх и обратно
  const hk = B.age < HOOK_JERK ? Math.sin((B.age / HOOK_JERK) * Math.PI) : 0;
  // рыба рванула: натяжение заметно выше, чем только что (средняя за полсекунды), или почти у красного — переступить
  // (не чаще раза в STEP_CD)
  B.slowT += (T - B.slowT) * Math.min(1, dt * 2);
  B.stepCD -= dt;
  if (B.stepT > 0) B.stepT -= dt;
  else if (B.age > HOOK_JERK && B.stepCD <= 0 && (T - B.slowT > 0.16 || (T > 0.9 && B.slowT < 0.85))) {
    B.stepT = STEP_LEN;
    B.stepCD = STEP_CD;
    B.stepSide = 1 - B.stepSide;
  }
  const sw = B.stepT > 0 ? Math.sin((1 - B.stepT / STEP_LEN) * Math.PI) : 0;
  // держит рыбу под натяжением — удилище вверх; мотает — опускает
  const up = (reel ? 0.18 : 0.6 + 0.4 * T) * T;
  const lean = 0.1 + 0.3 * T + 0.32 * hk;
  P.trx = -lean + Math.sin(t * 1.7) * 0.01;
  P.hrx = -0.04 - 0.1 * T - 0.08 * hk;
  P.try = rel * 0.5 - steer * 0.25;
  P.hry = rel * 0.18;
  P.headY = rel * 0.35;
  // кулак с удилищем — у пояса и груди: корпус откинулся, а рука остаётся впереди (наклон руки гасит наклон корпуса);
  // вершина вверх — за счёт самого удилища, а не руки над головой; на подсечке рука вверх
  P.aRx = -0.48 - 0.1 * up - 0.9 * hk + 0.6 * lean;
  P.aRz = 0.04 + rel * 0.08;
  P.eR = -1.15 + 0.05 * up;
  P.rod = 0.6 - 0.66 * up - 0.4 * hk;
  P.aLx = -0.45 - 0.06 * up + 0.55 * lean + (reel ? Math.sin(t * 14) * 0.09 : 0);
  P.aLz = -0.42;
  P.eL = -1.5 + (reel ? Math.cos(t * 14) * 0.12 : 0);
  // упор: присел, левая стопа впереди, правая сзади; колени — по ноге до земли (земля ниже под стопой — таз ниже)
  const gl = ground ? ground.l : 0;
  const gr = ground ? ground.r : 0;
  const crouch = 0.03 + 0.08 * T + 0.03 * hk + clamp(-Math.min(gl, gr), 0, 0.25);
  P.hy = -crouch / leg.k;
  const d0 = leg.H - crouch;
  const fwd = 0.16 + 0.06 * T;
  const back = -(0.14 + 0.05 * T);
  // шагающая нога поднимается и чуть уходит вперёд
  const L = legIK(fwd + (B.stepSide === 0 ? 0.08 * sw : 0), d0 - gl - (B.stepSide === 0 ? 0.07 * sw : 0), leg.a, leg.b);
  const R = legIK(back + (B.stepSide === 1 ? 0.06 * sw : 0), d0 - gr - (B.stepSide === 1 ? 0.07 * sw : 0), leg.a, leg.b);
  P.lLx = -L.thigh;
  P.kL = L.knee;
  P.lRx = -R.thigh;
  P.kR = R.knee;
  return P;
}

/**
 * Стоя на неровном (склон, ступень): ноги до земли. ground — { l, r } как в fightPose, leg — мерки ноги. Таз опускается
 * настолько, чтобы дотянулась нижняя стопа. → true, если поправка нужна (земля под стопами не ровная).
 */
export function standFeet(P, leg, ground) {
  if (!ground) return false;
  const lo = Math.min(ground.l, ground.r, 0);
  if (Math.abs(ground.l - ground.r) < 0.03 && Math.abs(lo) < 0.03) return false;
  const drop = clamp(-lo, 0, 0.3);
  P.hy = (P.hy || 0) - drop / leg.k;
  const d0 = leg.H - drop;
  const L = legIK(0.02, d0 - ground.l, leg.a, leg.b);
  const R = legIK(0.02, d0 - ground.r, leg.a, leg.b);
  P.lLx = -L.thigh;
  P.kL = L.knee;
  P.lRx = -R.thigh;
  P.kR = R.knee;
  return true;
}

/** В лодке: сидит на банке, бёдра почти горизонтально, голени вниз — стопы на дне, без болтания. */
export function boatSit(P, hipY) {
  P.hy = -hipY + 0.12;
  P.lRx = P.lLx = -1.42;
  P.kR = P.kL = 1.3;
  P.lRz = -0.1;
  P.lLz = 0.1;
  return P;
}

/**
 * Гребля без мотора: k — ход (0…1), kind — 'oars' (вёсла, гребёт спиной: наклон к ногам — «захват», откинулся с
 * руками к груди — «проводка») или 'paddle' (весло: поворот корпуса и руки поочерёдно с каждого борта).
 * Фаза — гребков в секунду 0,5 + 0,55·k (как звук гребков в main.js). → { ph, side, blade } для вёсел/весла: фаза
 * 0…1, борт (±1) и насколько лопасть в воде (0…1).
 */
export function rowPose(P, k, kind, B, dt) {
  B.rowPh += dt * (0.5 + 0.55 * k);
  if (B.rowPh >= 1) {
    B.rowPh -= 1;
    B.rowSide = -B.rowSide;
  }
  const ph = B.rowPh;
  const c = Math.cos(ph * Math.PI * 2);
  const blade = clamp(Math.sin(ph * Math.PI * 2) * 1.6, 0, 1); // вторая… первая половина круга: лопасть в воде
  if (kind === 'oars') {
    // захват (c = 1): к ногам, руки вперёд и вниз к рукоятям у колен; проводка: откидывается назад, локти назад
    P.trx = 0.06 + 0.3 * c;
    P.hrx = 0.04 * c;
    P.aRx = P.aLx = -0.5 - 0.35 * c;
    P.aRz = -0.28;
    P.aLz = 0.28;
    P.eR = P.eL = -0.3 - 0.55 * (1 - c) * 0.5;
    P.headX = -0.1 * c;
  } else {
    // весло: корпус поворачивается к борту, где гребок; руки перед грудью — одна выше, другая ниже
    const s = B.rowSide * (0.35 + 0.25 * blade);
    P.try = s;
    P.trx = 0.1 + 0.08 * blade;
    P.aRx = -0.8 - 0.25 * (B.rowSide > 0 ? 1 : 0.2);
    P.aLx = -0.8 - 0.25 * (B.rowSide < 0 ? 1 : 0.2);
    P.aRz = -0.15;
    P.aLz = 0.15;
    P.eR = P.eL = -0.6;
  }
  return { ph, side: B.rowSide, blade, c };
}
