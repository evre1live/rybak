// Этап 54 «Морская охота»: троллинг — кто и когда бьёт на ходу, натяжение на ходу лодки; донка — наживка и звон.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { trollRate, TROLL_K, TROLL_FISH, speciesWeights, rollFish, fightInit, fightStep, botFight, BOAT_K, kitStats, newProfile } from '../shared/logic.js';
import { FISH_BY_ID } from '../shared/data.js';

const seeded = (n) => () => ((n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296);
const kitOf = (rod, lure) => {
  const p = newProfile();
  p.equip.rod = rod;
  p.equip.tackle = lure;
  p.owned.gaff = true;
  return kitStats(p);
};

test('троллинг: удара ждут только на ходу и над глубиной; у косяка — быстрее', () => {
  assert.equal(trollRate(0, 30, false), 0, 'лодка стоит — приманка тонет и не играет');
  assert.equal(trollRate(TROLL_K.min - 0.1, 30, false), 0, 'слишком тихо');
  assert.equal(trollRate(TROLL_K.max + 0.1, 30, false), 0, 'слишком быстро — приманка выскакивает');
  assert.equal(trollRate(4, TROLL_K.deep - 0.5, false), 0, 'мелко');
  assert.equal(trollRate(4, 30, false), 1, 'лучший ход');
  assert.equal(trollRate(-4, 30, false), 1, 'задний ход — та же скорость');
  assert.equal(trollRate(1.5, 30, false), TROLL_K.slow, 'малый ход — хуже');
  assert.equal(trollRate(7, 30, false), TROLL_K.slow, 'почти полный — хуже');
  assert.equal(trollRate(4, 30, true), TROLL_K.hot, 'у косяка');
});

test('троллинг: на ходу берёт рыба толщи воды, донная и рифовая — почти никогда', () => {
  const kit = kitOf('rod8', 'wobbler');
  for (const zone of ['current', 'bank', 'sea', 'deep']) {
    const spot = { zone, depth: 30, pier: false, hot: false };
    const cast = speciesWeights(spot, 'wobbler', 12, 'blue', kit);
    const troll = speciesWeights({ ...spot, troll: true }, 'wobbler', 12, 'blue', kit);
    const sum = (l, f) => l.filter(f).reduce((a, e) => a + e.w, 0);
    const pel = (e) => e.f.id in TROLL_FISH;
    const share = sum(troll, pel) / sum(troll, () => true);
    assert.ok(share > 0.95, `${zone}: доля рыбы толщи воды на троллинге ${share.toFixed(3)}`);
    // то же, что и на заброс, — только перевешено: новых видов троллинг не приносит
    for (const e of troll) assert.ok(cast.some((c) => c.f.id === e.f.id), `${zone}: ${e.f.id} есть и на заброс`);
  }
  // рыба, взятая на троллинге, — с этой локации и на эту приманку
  const rng = seeded(54);
  const spot = { zone: 'current', depth: 40, pier: false, hot: true, troll: true };
  const seen = {};
  for (let i = 0; i < 4000; i++) {
    const c = rollFish(spot, 'wobbler', 9, rng, 'blue', kit);
    seen[c.sp] = (seen[c.sp] || 0) + 1;
    if (!c.junk) assert.ok(FISH_BY_ID[c.sp].at && FISH_BY_ID[c.sp].at.blue, c.sp);
  }
  for (const id of ['korifena', 'parusnik', 'marlin']) assert.ok(seen[id] > 0, `на троллинге у Течения попадается ${id}: ${JSON.stringify(seen)}`);
  assert.ok(!seen.bychok, 'бычок по воблеру на ходу не бьёт');
});

test('бой на ходу: лодка уходит от рыбы — леска туже и сматывается; к рыбе — подмотка быстрее', () => {
  const kit = kitOf('rod8', 'wobbler');
  const c = { sp: 'korifena', w: 12, len: 100, junk: false };
  const run = (boat, reel, secs = 6) => {
    const s = fightInit(c, kit, seeded(7));
    const r = seeded(11);
    let Tsum = 0;
    let n = 0;
    for (let i = 0; i < secs * 30 && !s.result; i++) {
      fightStep(s, { reel, steer: 0, boat }, 1 / 30, kit, r);
      Tsum += s.T;
      n++;
    }
    return { T: Tsum / n, p: s.p, result: s.result };
  };
  const still = run(0, false);
  const away = run(5, false);
  assert.ok(away.T > still.T + 0.05, `уходим от рыбы — туже: ${away.T.toFixed(3)} против ${still.T.toFixed(3)}`);
  assert.ok(away.p < still.p, `леска сматывается с катушки: путь ${away.p.toFixed(3)} против ${still.p.toFixed(3)}`);
  const reelStill = run(0, true, 3);
  const reelTo = run(-2, true, 3);
  assert.ok(reelTo.p > reelStill.p, `идём к рыбе — подмотка быстрее: ${reelTo.p.toFixed(3)} против ${reelStill.p.toFixed(3)}`);
  assert.ok(BOAT_K.tension > 0 && BOAT_K.peel > 0 && BOAT_K.gain > 0);
});

test('бой на ходу: рулевой, который сбавил ход, помогает; кто гонит катер от рыбы — теряет её', () => {
  const kit = kitOf('rod8', 'wobbler');
  const res = (boat) => {
    let ok = 0;
    for (let i = 0; i < 60; i++) {
      const rng = seeded(1000 + i);
      const c = rollFish({ zone: 'current', depth: 40, pier: false, hot: false, troll: true }, 'wobbler', 10, rng, 'blue', kit);
      if (c.junk) continue;
      if (botFight(c, kit, rng, 0.85, 400, boat).result === 'landed') ok++;
    }
    return ok;
  };
  // хороший рулевой: удар на ходу 4 м/с, за три секунды сбавляет и идёт за рыбой малым ходом
  const helm = (s) => (s.t < 3 ? 4 * (1 - s.t / 3) : -0.6);
  const flee = () => 6; // гонит катер дальше, не глядя назад
  const a = res(helm);
  const b = res(flee);
  assert.ok(a > b + 10, `с рулевым вытащили ${a}, без — ${b}`);
});
