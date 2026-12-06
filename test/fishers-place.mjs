// Этап 56: места рыбака одной локации — для test/fishers.test.js (у каждой локации свой рельеф, а terrain.js и route.js
// берут локацию один раз при загрузке, поэтому каждая проверяется в отдельном процессе).
//   node test/fishers-place.mjs <локация>  → JSON с замерами
import { readFileSync } from 'node:fs';

const loc = process.argv[2];
globalThis.RYBAK_LOC = loc;
globalThis.performance ??= { now: () => Date.now() };
const L = await import(`../client/loc/${loc}.js`);
const R = await import('../client/route.js');
const { FISHERS, FISHER_DAY, legEnds } = await import('../client/fishers.js');
const G = await import('../shared/logic.js');
const { LOC_BY_ID } = await import('../shared/locations.js');

// корпус лодки локации: какой (OWN_HULL) и его размеры (half — от середины до носа, beam — до борта) — из boat.js
const src = readFileSync(new URL('../client/boat.js', import.meta.url), 'utf8');
const hull = new Function(`return ${/export const OWN_HULL = (\{[^}]*\})/.exec(src)[1]}`)()[loc];
const spec = new RegExp(`'${hull}': \\{[^\\n]*half: ([\\d.]+), beam: ([\\d.]+)`).exec(src);
const half = +spec[1];
const beam = +spec[2];
const vmax = { 'boat-canoe': 9, 'boat-row': 7.5, 'boat-kayak': 8.5, 'boat-pirogue': 8.5 }[hull] || 12.5;

/** Лодка с носом yaw помещается: нос, корма, оба борта и середина на воде, где лодка проходит. */
const fits = (x, z, yaw) => {
  const sn = Math.sin(yaw);
  const cs = Math.cos(yaw);
  const ok = (a, b) => L.canSail(a, b);
  return ok(x, z) && ok(x - sn * half, z - cs * half) && ok(x + sn * half, z + cs * half) && ok(x - cs * beam, z + sn * beam) && ok(x + cs * beam, z - sn * beam);
};
const W = L.WORLD;
const decks = [];
for (let x = W.x0; x < W.x1; x += 1.5) for (let z = W.z0; z < W.z1; z += 1.5) if (L.deckAt(x, z)) decks.push([x, z]);
const toMoor = (x, z) => Math.min(...L.MOORINGS.map((m) => Math.hypot(m.x - x, m.z - z)));
const toDeck = (x, z) => Math.min(...decks.map(([a, b]) => Math.hypot(a - x, b - z)));

R.routeReady();
const share = LOC_BY_ID[loc].dayShare ?? 0.78;
const secPerHour = (48 * 60 * share) / 16; // светлые 16 часов игры — доля share от 48 минут
const kit = G.kitStats(G.newProfile());
const out = [];
for (const d of FISHERS[loc]) {
  const r = { id: d.id, hull, home: {}, spots: [], legs: [] };
  const [hx, hz, hy] = d.home;
  r.home = { fits: fits(hx, hz, hy), moor: toMoor(hx, hz), deck: toDeck(hx, hz) };
  for (const [x, z, cast] of d.spots) {
    const yaw = cast - Math.PI / 2;
    // на якоре лодку водит на четверть метра и на несколько градусов — помещаться должна при любом отклонении
    let fitAll = true;
    for (const [dx, dz, dy] of [[0, 0, 0], [0.25, 0.25, 0.08], [-0.25, -0.25, -0.08], [0.25, -0.25, 0.08], [-0.25, 0.25, -0.08]]) fitAll &&= fits(x + dx, z + dz, yaw + dy);
    // куда ложится поплавок: 9–13,5 м в сторону заброса, ±0,35 рад
    let shallow = 0;
    for (const da of [-0.35, 0, 0.35])
      for (const dist of [9, 11, 13.5]) {
        const sp = L.spotAt(x - Math.sin(cast + da) * dist, z - Math.cos(cast + da) * dist);
        if (!sp || sp.depth < 1) shallow++;
      }
    const where = L.spotAt(x - Math.sin(cast) * 11, z - Math.cos(cast) * 11);
    let junk = 0;
    const kinds = new Set();
    const rng = G.mulberry32(56);
    for (let i = 0; i < 300; i++) {
      const c = G.rollFish({ zone: where.zone, depth: where.depth, pier: false, hot: false }, d.bait, 6 + (i % 13), rng, loc, kit);
      if (c.junk) junk++;
      else kinds.add(c.sp);
    }
    r.spots.push({ fits: fitAll, moor: toMoor(x, z), deck: toDeck(x, z), shallow, zone: where.zone, junk: junk / 300, kinds: kinds.size });
  }
  for (let k = 0; k < 3; k++) {
    const [a, b] = legEnds(d, k);
    const p = R.route(a[0], a[1], b[0], b[1]);
    if (!p) {
      r.legs.push({ ok: false });
      continue;
    }
    // путь — по воде: каждый метр, кроме шести метров у концов (там лодка стоит у берега или на месте)
    let dry = 0;
    for (let i = 1; i < p.pts.length; i++) {
      const [x0, z0] = p.pts[i - 1];
      const [x1, z1] = p.pts[i];
      const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0));
      for (let j = 0; j <= n; j++) {
        const x = x0 + ((x1 - x0) * j) / n;
        const z = z0 + ((z1 - z0) * j) / n;
        if (Math.hypot(x - a[0], z - a[1]) < 6 || Math.hypot(x - b[0], z - b[1]) < 6) continue;
        if (!L.canSail(x, z)) dry++;
      }
    }
    const i0 = FISHER_DAY.findIndex(([, act, n]) => act === 'go' && n === k);
    const sec = (FISHER_DAY[i0 + 1][0] - FISHER_DAY[i0][0]) * secPerHour;
    r.legs.push({ ok: true, len: p.len, dry, peak: (p.len / sec) * 1.5, vmax });
  }
  out.push(r);
}
console.log(JSON.stringify(out));
