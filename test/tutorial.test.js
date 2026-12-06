// Первая рыбалка (этап 53): шаги обучения, реплики, сохранение — без браузера.
import test from 'node:test';
import assert from 'node:assert/strict';
import { TUT_LINES, TUT_MARKS, tutText, newTut, fixTut, tutResume, tutEvent, tutMarks } from '../shared/tutorial.js';
import { newProfile, fixProfile, exportSave, importSave } from '../shared/logic.js';

test('обучение: новичку — с приветствия деда; старому сохранению — нет', () => {
  const p = newProfile();
  assert.deepEqual([p.tut.on, p.tut.step, p.tut.short], [true, 'hello', false]);
  assert.equal(fixProfile(p).tut.step, 'hello', 'новый профиль проходит починку без потерь');
  // сохранения до этапа 53: поля нет — кто уже играл, тому обучение не нужно
  const old = (o) => {
    const q = newProfile();
    delete q.tut;
    return fixProfile(Object.assign(q, o)).tut;
  };
  assert.equal(old({ seenIntro: true }).on, false, 'видел памятку');
  assert.equal(old({ xp: 120 }).on, false, 'есть опыт');
  assert.equal(old({ stats: { ...newProfile().stats, caught: 3 } }).on, false, 'есть улов');
  assert.deepEqual([old({}).on, old({}).step], [true, 'hello'], 'профиль ещё не играл — с обучением');
  // испорченное поле чинится, лишнее выбрасывается
  assert.deepEqual(fixTut({}, { on: true, step: 'jump', done: ['cast', 'fly', 'hook'], short: 0 }), { on: true, step: 'cast', done: ['cast', 'hook'], short: false });
  assert.deepEqual(fixTut({}, { on: false, step: 'fight', done: [] }), { on: false, step: 'off', done: [], short: false });
  assert.equal(fixTut({}, { on: true, step: 'sell', short: true }).step, 'cast', 'в коротком продавать не учат');
  assert.equal(fixTut({}, { on: true, step: 'cast', begun: 1 }).begun, true, 'начатое обучение помнится');
  assert.equal(fixTut({}, { on: false, step: 'off', begun: true }).begun, undefined);
  // переносится файлом сохранения
  const q = newProfile();
  q.tut.step = 'sell';
  q.tut.done = ['cast', 'hook', 'fight', 'keep'];
  const back = importSave(exportSave(q)).profile.tut;
  assert.deepEqual([back.step, back.done.length], ['sell', 4]);
});

test('обучение: полный вариант — от приветствия до первой покупки, с ошибками новичка', () => {
  const t = newTut();
  const ev = (e, d) => tutEvent(t, e, d);
  assert.equal(ev('land'), null, 'пока дед здоровается, заброс шаг не меняет');
  assert.equal(ev('helloDone'), 'tCast');
  assert.equal(t.step, 'cast');
  assert.equal(ev('far'), 'tFar', 'недоброс: подойти к краю');
  assert.equal(ev('idle'), 'tCastAgain');
  assert.equal(ev('land'), 'tWait');
  assert.equal(t.step, 'wait');
  assert.equal(ev('nibble'), 'tNibble');
  assert.equal(ev('nibble'), null, 'про пробу — один раз');
  assert.equal(ev('early'), 'tEarly');
  assert.equal(ev('bite'), 'tBite');
  assert.equal(ev('missed'), 'tMissed', 'проспал — снова ждать');
  assert.equal(t.step, 'wait');
  ev('bite');
  assert.equal(ev('hook'), 'tFight');
  assert.equal(ev('warn'), 'tTension');
  assert.equal(ev('warn'), null, 'про звон лески — раз за бой');
  assert.equal(ev('lost'), 'tLost');
  assert.equal(t.step, 'cast');
  // второй раз то, что уже умеет, не объясняется: реплики нет, шаг идёт
  assert.equal(ev('land'), '');
  assert.equal(ev('reelin'), '', 'смотал до поклёвки — снова заброс');
  assert.equal(t.step, 'cast');
  ev('land');
  ev('bite');
  assert.equal(ev('hook'), '');
  assert.equal(ev('caught', { junk: true }), 'tJunk');
  assert.equal(t.step, 'keep');
  assert.equal(ev('kept', { released: true }), 'tReleased', 'отпустил — поймать ещё на продажу');
  assert.equal(t.step, 'cast');
  ev('land');
  ev('bite');
  ev('hook');
  assert.equal(ev('caught'), 'tCaught');
  assert.equal(ev('bought'), null, 'покупка до продажи шаг не меняет');
  assert.equal(ev('kept'), 'tSell');
  assert.equal(ev('sold'), 'tSold');
  assert.equal(ev('bought'), 'tBought');
  assert.equal(t.step, 'bye');
  assert.equal(ev('byeDone'), '');
  assert.deepEqual([t.on, t.step], [false, 'off']);
  assert.deepEqual(t.done, TUT_MARKS, 'выучено всё');
  assert.equal(ev('land'), null, 'пройдено — события больше не важны');
});

test('обучение: короткий вариант у друга — без деда и без рынка; пропуск — одной кнопкой', () => {
  const t = newTut(true);
  assert.equal(t.step, 'cast');
  assert.deepEqual(tutMarks(t), ['cast', 'hook', 'fight', 'keep']);
  for (const e of ['land', 'bite', 'hook', 'caught']) assert.equal(tutEvent(t, e), '', `${e}: шаг без реплики`);
  assert.equal(tutEvent(t, 'sold'), null, 'продавать учит друг');
  assert.equal(tutEvent(t, 'kept'), '');
  assert.equal(t.step, 'bye');
  tutEvent(t, 'byeDone');
  assert.equal(t.on, false);
  // пропуск — с любого шага
  for (const step of ['hello', 'cast', 'fight', 'sell', 'buy']) {
    const u = newTut();
    u.step = step;
    assert.equal(tutEvent(u, 'skip'), '');
    assert.deepEqual([u.on, u.step], [false, 'off']);
  }
});

test('обучение: продолжение в новой игре — с заброса, к рынку — если есть что продать', () => {
  const at = (step, n = 0, short = false) => tutResume({ ...newTut(short), step }, n).step;
  assert.equal(at('hello'), 'hello');
  for (const s of ['wait', 'hook', 'fight']) assert.equal(at(s), 'cast');
  assert.equal(at('keep', 1), 'sell');
  assert.equal(at('keep', 0), 'cast');
  assert.equal(at('keep', 1, true), 'cast', 'в коротком к рынку не ведём');
  assert.equal(at('sell', 0), 'cast', 'садок пуст — сначала поймать');
  assert.equal(at('buy', 0), 'buy');
  const bye = tutResume({ ...newTut(), step: 'bye' });
  assert.deepEqual([bye.on, bye.step], [false, 'off']);
});

test('обучение: реплики деда — для экрана без пометок, для записи голоса — не длиннее 140 знаков', () => {
  assert.ok(Object.keys(TUT_LINES).length >= 18);
  for (const k of Object.keys(TUT_LINES)) {
    const s = tutText(k);
    assert.ok(s && !/[[\]]/.test(s), `${k}: ${s}`);
    assert.ok(s.length <= 140, `${k}: длинно для облачка (${s.length})`);
    assert.match(k, /^t[A-Z]/);
  }
  assert.equal(tutText('tBite'), 'Клюёт! Жми, подсекай!');
  assert.equal(tutText('nope'), '');
});
