// Вываживание всем телом (этап 55): поза по натяжению, подсечка, шаг, стопы по земле, гребля — без браузера.
import test from 'node:test';
import assert from 'node:assert/strict';
import { legIK, legFK, THIGH, SHIN, newBody, fightPose, standFeet, boatSit, rowPose, HOOK_JERK, STEP_CD, PUPPET_LEG } from '../client/bodypose.js';

const HIP = THIGH + SHIN; // сустав бедра над землёй стоя: нога прямая — подошва на земле (как HIP_LEG в character.js)
const near = (a, b, e = 1e-3) => Math.abs(a - b) <= e;
// где подошва относительно земли под ней: сустав бедра на высоте HIP + hy, нога по углам куклы (бедро вперёд — минус)
const footY = (P, side, g = 0) => HIP + (P.hy || 0) - legFK(-P[side === 'l' ? 'lLx' : 'lRx'], P[side === 'l' ? 'kL' : 'kR']).d - g;

test('нога: две кости доходят до стопы, колено гнётся только назад', () => {
  for (const [f, d] of [[0, 0.8], [0.2, 0.75], [-0.18, 0.7], [0.1, 0.55], [0.3, 0.6]]) {
    const k = legIK(f, d);
    const p = legFK(k.thigh, k.knee);
    assert.ok(near(p.f, f) && near(p.d, d), `стопа на месте: ${JSON.stringify({ f, d, p })}`);
    assert.ok(k.knee >= 0 && k.knee < Math.PI, 'колено назад');
  }
  // дальше длины ноги — прямая нога на цель
  const s = legIK(0, THIGH + SHIN + 0.2);
  assert.ok(near(s.knee, 0, 0.05) && near(s.thigh, 0, 0.05), JSON.stringify(s));
});

test('бой: чем туже леска, тем сильнее откинулся; держит — удилище вверх, мотает — ниже; корпус — к рыбе', () => {
  const pose = (st, age = 2) => {
    const B = newBody();
    B.age = age;
    B.stepCD = 99; // без шагов
    return fightPose({}, st, B, 1 / 60, 0, PUPPET_LEG);
  };
  const lo = pose({ tens: 0.15 });
  const hi = pose({ tens: 0.9 });
  assert.ok(hi.trx < lo.trx - 0.2, `туже — дальше назад: ${lo.trx} → ${hi.trx}`);
  assert.ok(hi.hy < lo.hy, 'и ниже присел');
  const hold = pose({ tens: 0.7, reel: false });
  const reel = pose({ tens: 0.7, reel: true });
  assert.ok(hold.rod < reel.rod - 0.1 && hold.aRx < reel.aRx, `держит — удилище выше: ${hold.rod} / ${reel.rod}`);
  assert.ok(pose({ tens: 0.5, fishYaw: 0.8 }).try > 0.3 && pose({ tens: 0.5, fishYaw: -0.8 }).try < -0.3, 'корпус поворачивается к рыбе');
  // упор: левая стопа впереди, правая сзади, обе на земле
  for (const P of [lo, hi, hold]) {
    assert.ok(legFK(-P.lLx, P.kL).f > 0.1 && legFK(-P.lRx, P.kR).f < -0.1, 'левая стопа впереди, правая сзади');
    assert.ok(near(footY(P, 'l'), 0, 0.003) && near(footY(P, 'r'), 0, 0.003), `стопы на земле: ${footY(P, 'l')}, ${footY(P, 'r')}`);
  }
  // на склоне: под левой стопой земля выше — она и стоит выше
  const B = newBody();
  B.age = 2;
  B.stepCD = 99;
  const sl = fightPose({}, { tens: 0.5 }, B, 1 / 60, 0, PUPPET_LEG, { l: 0.08, r: -0.05 });
  assert.ok(near(footY(sl, 'l', 0.08), 0, 0.003) && near(footY(sl, 'r', -0.05), 0, 0.003), 'на склоне стопы — на своей высоте');
});

test('подсечка: первые доли секунды — рывок всем корпусом и удилищем, потом поза боя', () => {
  const at = (age) => {
    const B = newBody();
    B.age = age - 1 / 60;
    B.stepCD = 99;
    return fightPose({}, { tens: 0.4 }, B, 1 / 60, 0, PUPPET_LEG);
  };
  const jerk = at(HOOK_JERK / 2);
  const calm = at(1.5);
  assert.ok(jerk.trx < calm.trx - 0.25 && jerk.rod < calm.rod - 0.35 && jerk.aRx < calm.aRx - 0.5, `рывок: ${JSON.stringify([jerk.trx, calm.trx, jerk.rod, calm.rod])}`);
  assert.ok(near(at(HOOK_JERK + 0.01).trx, calm.trx, 0.02), 'рывок кончился');
});

test('рывок рыбы: натяжение подскочило — переступает, по очереди ногами и не чаще раза в полторы секунды', () => {
  const B = newBody();
  const st = { tens: 0.3 };
  const dt = 1 / 60;
  let t = 0;
  const run = (sec, tens) => {
    st.tens = tens;
    const P = {};
    for (let i = 0; i < sec / dt; i++, t += dt) fightPose(P, st, B, dt, t, PUPPET_LEG);
    return P;
  };
  run(2, 0.3); // успокоилось, рывок подсечки кончился
  assert.equal(B.stepT <= 0, true, 'ровное натяжение — стоит');
  const side0 = B.stepSide;
  run(0.05, 0.72); // рыба рванула
  assert.ok(B.stepT > 0 && B.stepSide !== side0, 'шагнул');
  const lift = run(0.2, 0.72);
  assert.ok(footY(lift, B.stepSide === 0 ? 'l' : 'r') > 0.05, 'шагающая стопа над землёй');
  run(0.4, 0.3);
  run(0.05, 0.75);
  assert.ok(B.stepT <= 0, `сразу второй раз не шагает (пауза ${STEP_CD} с)`);
  run(1.2, 0.3);
  run(0.05, 0.8);
  assert.ok(B.stepT > 0 && B.stepSide === side0, 'потом шагает другой ногой');
});

test('мерки героя: длинные ноги и свой сдвиг таза — стопы всё равно на земле', () => {
  const leg = { H: 0.96, a: 0.47, b: 0.5, k: 1.15, side: 0.15 };
  const B = newBody();
  B.age = 2;
  B.stepCD = 99;
  const P = fightPose({}, { tens: 0.8 }, B, 1 / 60, 0, leg, { l: 0.05, r: -0.04 });
  const foot = (side, g) => leg.H + P.hy * leg.k - legFK(-P[side === 'l' ? 'lLx' : 'lRx'], P[side === 'l' ? 'kL' : 'kR'], leg.a, leg.b).d - g;
  assert.ok(near(foot('l', 0.05), 0, 0.003) && near(foot('r', -0.04), 0, 0.003), `${foot('l', 0.05)} ${foot('r', -0.04)}`);
  const Q = { hy: 0 };
  standFeet(Q, leg, { l: 0.09, r: -0.05 });
  const foot2 = (side, g) => leg.H + Q.hy * leg.k - legFK(-Q[side === 'l' ? 'lLx' : 'lRx'], Q[side === 'l' ? 'kL' : 'kR'], leg.a, leg.b).d - g;
  assert.ok(near(foot2('l', 0.09), 0, 0.003) && near(foot2('r', -0.05), 0, 0.003));
});

test('стопы на неровном: на ровном поправки нет, на склоне таз ниже и каждая стопа на своей высоте', () => {
  assert.equal(standFeet({}, PUPPET_LEG, { l: 0.01, r: 0 }), false);
  assert.equal(standFeet({}, PUPPET_LEG, null), false);
  const P = { hy: 0 };
  assert.equal(standFeet(P, PUPPET_LEG, { l: 0.1, r: -0.06 }), true);
  assert.ok(near(P.hy, -0.06), 'таз опущен до нижней стопы');
  assert.ok(near(footY(P, 'l', 0.1), 0, 0.003) && near(footY(P, 'r', -0.06), 0, 0.003), 'обе стопы на земле');
});

test('лодка: стопы на дне без болтания; гребля — вёслами спиной, веслом с поворотом корпуса, чаще на ходу', () => {
  const a = boatSit({}, 0.84);
  const b = boatSit({}, 0.84);
  assert.deepEqual(a, b, 'поза одна и та же — ноги не качаются');
  assert.ok(a.kR > 1 && a.kL > 1 && a.lRx < -1.2, 'колени согнуты, бёдра вперёд');
  // вёсла: за круг корпус уходит к ногам и откидывается
  const P0 = {};
  rowPose(P0, 1, 'oars', newBody(), 0);
  const B2 = newBody();
  B2.rowPh = 0.5;
  const P1 = {};
  rowPose(P1, 1, 'oars', B2, 0);
  assert.ok(P0.trx > P1.trx + 0.4, `захват — к ногам, проводка — назад: ${P0.trx} / ${P1.trx}`);
  // весло: каждый гребок — другой борт
  const C = newBody();
  const sides = new Set();
  for (let i = 0; i < 240; i++) sides.add(rowPose({}, 1, 'paddle', C, 1 / 60).side);
  assert.deepEqual([...sides].sort(), [-1, 1]);
  // на полном ходу гребков больше
  const slow = newBody();
  const fast = newBody();
  rowPose({}, 0.1, 'oars', slow, 1);
  rowPose({}, 1, 'oars', fast, 1);
  assert.ok(fast.rowPh + (fast.rowSide !== 1 ? 1 : 0) > slow.rowPh + (slow.rowSide !== 1 ? 1 : 0));
});
