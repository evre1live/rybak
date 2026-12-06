// Этап 51: истории локаций (шесть шагов к легенде) и события по часам — косяк рыбы раз в игровые сутки.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STORIES, STORY_REWARD, newStories, fixStories, storyAt, storyStart, storyEvent, storyGoalText, storyWhenOk } from '../shared/stories.js';
import { fishRun, runAt, runFishOf, runWhere, RUN_HOURS, RUN_EARLY } from '../shared/events.js';
import { newProfile, fixProfile, speciesWeights, zoneWhere, RUN_K } from '../shared/logic.js';
import { FISH_BY_ID, zonesOf, fishOf, dayIndex, realAtHour, clockHours } from '../shared/data.js';
import { LOCATIONS } from '../shared/locations.js';
import { BEASTS } from '../shared/beasts.js';
import { PLACES } from '../shared/places.js';
import { FISHERS } from '../client/fishers.js';

const zonesHere = (loc) => new Set(fishOf(loc).flatMap((f) => Object.keys(zonesOf(f, loc))));

test('у каждой из семи локаций — своя история в шесть шагов, рассказывает её житель этих мест', () => {
  assert.deepEqual(Object.keys(STORIES).sort(), LOCATIONS.map((l) => l.id).sort());
  for (const [loc, st] of Object.entries(STORIES)) {
    assert.equal(st.steps.length, 6, loc);
    assert.ok(st.title && st.who && st.end, `${loc}: название, житель и последние слова`);
    if (loc === 'bay') assert.equal(st.resident, 'oldman', 'в бухте — дед Матвей');
    else {
      const f = (FISHERS[loc] || [])[0];
      assert.ok(f, `${loc}: есть рыбак`);
      assert.deepEqual([st.resident, st.who], [f.id, f.name], `${loc}: рассказывает рыбак этой локации`);
    }
    // последний шаг — чудище этой локации, вдвоём
    const last = st.steps[5].goal;
    assert.equal(last.k, 'beast');
    assert.equal(last.a, st.beast);
    assert.equal(BEASTS[st.beast].loc, loc, `${loc}: своё чудище`);
    for (const [i, s] of st.steps.entries()) {
      const g = s.goal;
      assert.ok(s.say.length > 20 && s.say.length < 200, `${loc} ${i + 1}: реплика по длине для строки внизу`);
      assert.ok(storyGoalText(s).length > 5, `${loc} ${i + 1}: подпись цели`);
      if (g.k === 'sp') {
        const f = FISH_BY_ID[g.a];
        assert.ok(f, `${loc} ${i + 1}: вид ${g.a}`);
        assert.ok(Object.keys(zonesOf(f, loc)).length, `${loc} ${i + 1}: ${g.a} водится здесь`);
        assert.ok(!f.giant || loc === 'blue', 'гигант — только в Синем просторе, где есть морская удочка');
      } else if (g.k === 'zone') {
        assert.ok(zonesHere(loc).has(g.a), `${loc} ${i + 1}: в зоне ${g.a} есть рыба`);
        assert.ok(g.where, `${loc} ${i + 1}: где — словами`);
      } else if (g.k === 'place') {
        assert.ok(PLACES[g.a], `${loc} ${i + 1}: место ${g.a}`);
        assert.equal({ lh: 'bay', cave: 'cascade' }[g.a], loc, `${loc}: место на своей локации`);
      } else assert.ok(['trophy', 'beast'].includes(g.k), `${loc} ${i + 1}: вид цели ${g.k}`);
      if (g.when) {
        assert.ok(g.wt, `${loc} ${i + 1}: когда — словами`);
        if (g.when.hours) assert.ok(g.when.hours.every((h) => h >= 0 && h < 24));
      }
    }
  }
  assert.equal(STORY_REWARD.length, 6);
});

test('подписи целей: вид, зона со временем, место, чудище', () => {
  assert.equal(storyGoalText(STORIES.bay.steps[0]), 'Поймать: окунь — 3 шт.');
  assert.equal(storyGoalText(STORIES.lake.steps[2]), 'Поймать 2 рыбы над Ямой на рассвете');
  assert.equal(storyGoalText(STORIES.bay.steps[2]), 'Дойти: маяк в бухте');
  assert.equal(storyGoalText(STORIES.bay.steps[4]), 'Поймать трофейную рыбу');
  assert.match(storyGoalText(STORIES.lake.steps[5]), /^Взять вдвоём: Несси \(Яма, на рассвете или в тумане\)$/);
  assert.equal(storyGoalText(STORIES.marina.steps[4]), 'Поймать 1 рыбу за молом ночью');
});

test('время цели: часы через полночь, погода, гроза считается дождём', () => {
  const w = { hours: [21, 5], wx: ['rain'] };
  assert.ok(storyWhenOk(w, 23, 'clear'));
  assert.ok(storyWhenOk(w, 3, 'clear'));
  assert.ok(!storyWhenOk(w, 12, 'clear'));
  assert.ok(storyWhenOk(w, 12, 'rain'));
  assert.ok(storyWhenOk(w, 12, 'storm'), 'гроза — тоже дождь');
  assert.ok(!storyWhenOk({ hours: [4, 8.5] }, 12, 'rain'), 'только рассвет');
  assert.ok(storyWhenOk({ hours: [4, 8.5] }, 4, 'clear'));
  assert.ok(!storyWhenOk({ hours: [4, 8.5] }, 8.5, 'clear'), 'до — не включительно');
  assert.ok(storyWhenOk(null, 0, 'fog'));
  assert.ok(storyWhenOk({ wx: ['fog'] }, 12, 'fog') && !storyWhenOk({ wx: ['fog'] }, 12, 'rain'));
});

test('история идёт от начала до конца: улов, место, чудище; чужое не засчитывается; награды', () => {
  const p = newProfile('Тест');
  assert.deepEqual(p.story, {});
  assert.equal(storyAt(p, 'bay').started, false);
  assert.equal(storyEvent(p, 'bay', { t: 'catch', c: { sp: 'okun', w: 0.3 } }), null, 'не начата — не идёт');
  assert.ok(storyStart(p, 'bay'));
  assert.ok(!storyStart(p, 'bay'), 'второй раз не начинается');
  const coins0 = p.coins;
  const xp0 = p.xp;
  const catchOf = (sp, more = {}) => ({ t: 'catch', c: { sp, w: 1, ...more.c }, zone: more.zone || 'pier', h: more.h ?? 12, wx: more.wx || 'clear' });
  // шаг 1: три окуня; плотва и окунь «под кодом» не в счёт
  assert.equal(storyEvent(p, 'bay', catchOf('plotva')), null);
  assert.equal(storyEvent(p, 'bay', catchOf('okun', { c: { cheat: true } })), null);
  assert.deepEqual(storyEvent(p, 'bay', catchOf('okun')), { progress: true, c: 1, n: 3 });
  storyEvent(p, 'bay', catchOf('okun'));
  let r = storyEvent(p, 'bay', catchOf('okun'));
  assert.deepEqual([r.i, r.coins, r.xp, r.finished], [0, 150, 100, false]);
  assert.equal(r.next, STORIES.bay.steps[1]);
  assert.deepEqual(p.story.bay, { s: 1, c: 0 });
  // шаг 2: у затонувшего корабля, два раза
  assert.equal(storyEvent(p, 'bay', catchOf('okun', { zone: 'reef' })), null);
  storyEvent(p, 'bay', catchOf('morokun', { zone: 'wreck' }));
  r = storyEvent(p, 'bay', catchOf('morokun', { zone: 'wreck' }));
  assert.equal(r.i, 1);
  // шаг 3: маяк — пещера не подходит
  assert.equal(storyEvent(p, 'bay', { t: 'place', id: 'cave' }), null);
  assert.equal(storyEvent(p, 'bay', { t: 'place', id: 'lh' }).i, 2);
  // шаг 4: открытое море ночью или в дождь — днём в ясно не в счёт
  assert.equal(storyEvent(p, 'bay', catchOf('skumbria', { zone: 'sea', h: 12 })), null);
  storyEvent(p, 'bay', catchOf('skumbria', { zone: 'sea', h: 23 }));
  assert.equal(storyEvent(p, 'bay', catchOf('skumbria', { zone: 'sea', h: 13, wx: 'storm' })).i, 3);
  // шаг 5: трофей; хлам не в счёт
  assert.equal(storyEvent(p, 'bay', { t: 'catch', c: { sp: 'boot', junk: true, trophy: true }, zone: 'pier', h: 12, wx: 'clear' }), null);
  assert.equal(storyEvent(p, 'bay', catchOf('okun', { c: { trophy: true } })).i, 4);
  // шаг 6: Чудо-юдо; чужое чудище не в счёт
  assert.equal(storyEvent(p, 'bay', { t: 'beast', id: 'nessie' }), null);
  r = storyEvent(p, 'bay', { t: 'beast', id: 'chudo' });
  assert.deepEqual([r.i, r.finished, r.next], [5, true, null]);
  assert.ok(storyAt(p, 'bay').done);
  assert.equal(storyEvent(p, 'bay', { t: 'beast', id: 'chudo' }), null, 'пройдена — больше ничего не даёт');
  const sum = STORY_REWARD.reduce((a, [c, x]) => [a[0] + c, a[1] + x], [0, 0]);
  assert.deepEqual([p.coins - coins0, p.xp - xp0], sum);
  // другая локация — своя история, своя
  assert.equal(storyAt(p, 'lake').started, false);
});

test('сохранение: истории подлатываются, мусор отбрасывается, старые профили получают пустые истории', () => {
  const p = newProfile('Тест');
  p.story = { bay: { s: 2, c: 7 }, lake: { s: 99, c: 5 }, keys: 'x', nowhere: { s: 1, c: 0 }, cascade: { s: -3, c: 'a' } };
  fixStories(p);
  assert.deepEqual(p.story, { bay: { s: 2, c: 1 }, lake: { s: 6, c: 0 }, cascade: { s: 0, c: 0 } });
  for (const bad of [null, 5, 'abc', [1, 2]]) {
    const q = newProfile('Т');
    q.story = bad;
    fixStories(q);
    assert.deepEqual(q.story, {});
  }
  const old = newProfile('Т');
  delete old.story;
  fixProfile(old);
  assert.deepEqual(old.story, {});
  assert.deepEqual(newStories(), {});
});

test('косяк: раз в сутки днём, у всех в комнате один и тот же, рыба этой локации', () => {
  for (const l of LOCATIONS) {
    const list = runFishOf(l.id);
    assert.ok(list.length >= 5, `${l.id}: есть кому идти косяком (${list.length})`);
    for (const f of list) {
      assert.ok((f.rar <= 1 || f.id === 'zheltoper') && !f.giant, `${l.id}: ${f.id} — обычная или необычная (тунец — особо)`);
      assert.ok(runWhere(f.id, l.id), `${l.id}: где держится ${f.id}`);
    }
    const seen = new Set();
    for (let d = 0; d < 40; d++) {
      const r = fishRun('комната', l.id, d);
      assert.deepEqual(r, fishRun('комната', l.id, d), 'одно и то же у всех');
      assert.ok(r.h0 >= 7 && r.h1 <= 18 && r.h1 - r.h0 === RUN_HOURS, `${l.id} сутки ${d}: ${r.h0}–${r.h1}`);
      assert.ok(Object.keys(zonesOf(FISH_BY_ID[r.sp], l.id)).length, 'рыба водится здесь');
      seen.add(r.sp);
    }
    assert.ok(seen.size >= 3, `${l.id}: косяки разные (${[...seen].join(', ')})`);
  }
  assert.notDeepEqual([0, 1, 2, 3].map((d) => fishRun('a', 'bay', d)), [0, 1, 2, 3].map((d) => fishRun('b', 'bay', d)), 'у другой комнаты — другие');
  // ход тунца в Синем просторе: желтопёрый на Банке (с лодки)
  assert.ok(runFishOf('blue').some((f) => f.id === 'zheltoper'));
  assert.equal(runWhere('zheltoper', 'blue'), 'на Банке');
  assert.ok([...Array(60).keys()].some((d) => fishRun('room', 'blue', d).sp === 'zheltoper'), 'за два месяца тунец ходит хотя бы раз');
});

test('косяк по часам комнаты: за час говорят «скоро», полтора часа идёт, потом ушёл', () => {
  const loc = LOCATIONS.find((l) => l.id === 'lake');
  const start = loc.start ?? 8;
  const share = loc.dayShare;
  for (let d = 1; d < 4; d++) {
    const r = fishRun('s', 'lake', d);
    const from = realAtHour(d, r.h0, start, share);
    const to = realAtHour(d, r.h1, start, share);
    const early = realAtHour(d, r.h0 - RUN_EARLY, start, share);
    assert.equal(runAt('s', 'lake', early - 1, start, share), null, 'до объявления — ничего');
    const soon = runAt('s', 'lake', early + 1, start, share);
    assert.deepEqual([soon.sp, soon.soon, soon.on, soon.day], [r.sp, true, false, d]);
    const on = runAt('s', 'lake', (from + to) / 2, start, share);
    assert.deepEqual([on.on, on.soon], [true, false]);
    assert.ok(Math.abs(clockHours((from + to) / 2, start, share) - (r.h0 + r.h1) / 2) < 0.01, 'середина косяка — середина его часов');
    assert.equal(runAt('s', 'lake', to + 1, start, share), null, 'кончился');
    assert.equal(dayIndex(from, start, share), d);
  }
});

test('рыба косяка берёт в RUN_K раз чаще — только она и только там, где водится', () => {
  const spot = { zone: 'pier', depth: 3 };
  const base = speciesWeights(spot, 'worm', 12, 'bay', { rare: 1 });
  const run = speciesWeights(spot, 'worm', 12, 'bay', { rare: 1, run: 'okun' });
  const w = (list, id) => (list.find((e) => e.f.id === id) || { w: 0 }).w;
  assert.ok(w(base, 'okun') > 0);
  assert.ok(Math.abs(w(run, 'okun') / w(base, 'okun') - RUN_K) < 1e-9, 'окунь — вчетверо');
  for (const e of base) if (e.f.id !== 'okun') assert.equal(w(run, e.f.id), e.w, `${e.f.id} — как было`);
  // в открытом море окуня нет — косяк окуня там ничего не меняет
  const sea = { zone: 'sea', depth: 20 };
  assert.deepEqual(speciesWeights(sea, 'worm', 12, 'bay', { rare: 1, run: 'okun' }).map((e) => e.w), speciesWeights(sea, 'worm', 12, 'bay', { rare: 1 }).map((e) => e.w));
});

test('зона словами — со своими названиями у локаций', () => {
  assert.equal(zoneWhere('pier', 'bay'), 'у свай причала');
  assert.equal(zoneWhere('pit', 'cascade'), 'в Котле');
  assert.equal(zoneWhere('sea', 'marina'), 'за молом');
  assert.equal(zoneWhere('sea', 'blue'), 'в синеве');
  assert.equal(zoneWhere('nowhere', 'bay'), '');
});
