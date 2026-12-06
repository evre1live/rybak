// Этап 59 «Для новых игроков»: английский язык (client/i18n.js, словарь client/lang/en.json) и свои клавиши (client/keys.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { initLang, tr, missing, addName } from '../client/i18n.js';
import { BINDABLE, bind, loadBindings, mapCode, physOf, keyLabel, remapped } from '../client/keys.js';

const DICT = JSON.parse(fs.readFileSync(new URL('../client/lang/en.json', import.meta.url), 'utf8'));
const CYR = /[А-Яа-яЁё]/;

test('словарь: перевод есть у каждого куска, без кириллицы, места под значения — из оригинала', () => {
  const keys = Object.keys(DICT);
  assert.ok(keys.length > 2000, `пар в словаре: ${keys.length}`);
  for (const k of keys) {
    const v = DICT[k];
    assert.equal(typeof v, 'string', k);
    assert.ok(v.trim(), `пустой перевод: «${k}»`);
    assert.ok(!CYR.test(v), `в переводе кириллица: «${k}» → «${v}»`);
    const have = new Set(k.match(/\{\d+\}/g) || []);
    for (const p of v.match(/\{\d+\}/g) || []) assert.ok(have.has(p), `в переводе лишнее место ${p}: «${k}» → «${v}»`);
  }
});

test('перевод: целые строки, регистр, числа, собранные из кусков', () => {
  initLang('en', DICT);
  addName('Джамшид');
  const cases = [
    ['Щука', 'Pike'],
    ['щука', 'pike'],
    ['ЩУКА', 'PIKE'],
    ['Пасмурно', 'Cloudy'],
    ['НАЧАТЬ РЫБАЛКУ', 'START FISHING'],
    ['Поймать 5 рыб у рифа', 'Catch 5 fish by the reef'],
    ['Поймать: бычок — 3 шт. (Сосновое озеро)', 'Catch goby ×3 (Pine Lake)'],
    ['Наловить 2,5 кг рыбы', 'Catch 2.5 kg of fish'],
    ['Ресторан просит: щука от 2,5 кг. Плачу 120 — вдвое против рынка.', 'The restaurant wants pike 2.5 kg or more. Paying 120 — double the market price.'],
    ['Джамшид угостил вас: уха — сила и удача на 10 минут', 'Джамшид treated you: fish soup — power and luck for 10 minutes'],
    ['{0} бросок · {1} хватит', '{0} throw · {1} stop'],
    ['Джамшид — {0}, 2,4 кг · трофей! · подсачили вы', 'Джамшид — {0}, 2.4 kg · trophy! · netted by you'],
    ['5 минут назад', '5 min ago'],
    ['Т20', 'T20'],
    ['Финиш!', 'Finish!'],
    ['Сосновое озеро: собираем мир…', 'Pine Lake: building the world…'],
    ['Леска лопнула: рыба завела её за камни — уводите против рывка. Приманка потеряна.', 'The line snapped: the fish dragged it behind the rocks — steer against the run. Lure lost.'],
    ['Сом · 12,4 кг', 'Catfish · 12.4 kg'],
    ['ПОДСАЧИЛ: Джамшид', 'NETTED BY: Джамшид'],
    ['2 РЫБАКА ГОТОВЫ', '2 ANGLERS READY'],
    ['  Задания дня ', '  Daily tasks ']
  ];
  for (const [ru, en] of cases) assert.equal(tr(ru), en, ru);
  assert.equal(missing.size, 0, `без перевода: ${[...missing].join(' | ')}`);
  // чего нет в словаре — остаётся как есть и запоминается
  assert.equal(tr('Совсем новая строка'), 'Совсем новая строка');
  assert.ok(missing.has('Совсем новая строка'));
  // по-английски написанное не трогаем
  assert.equal(tr('Rybak 2.0'), 'Rybak 2.0');
});

test('по-русски перевода нет', () => {
  initLang('ru', DICT);
  assert.equal(tr('Щука'), 'Щука');
  initLang('en', null); // словарь не приехал — тоже русский
  assert.equal(tr('Щука'), 'Щука');
});

test('свои клавиши: обмен, запрет на служебные, перевод нажатий', () => {
  assert.equal(keyLabel('KeyE'), 'E');
  assert.equal(keyLabel('Space'), 'ПРОБЕЛ');
  assert.equal(keyLabel('ShiftLeft'), 'SHIFT');
  // E → F: фоторежим (был на F) уходит на E
  const b1 = bind({}, 'KeyE', 'KeyF');
  assert.deepEqual(b1, { KeyE: 'KeyF', KeyF: 'KeyE' });
  loadBindings(b1);
  assert.equal(mapCode('KeyF'), 'KeyE');
  assert.equal(mapCode('KeyE'), 'KeyF');
  assert.equal(mapCode('KeyW'), 'KeyW');
  assert.equal(physOf('KeyE'), 'KeyF');
  assert.ok(remapped());
  // на свободную клавишу: прежняя больше ничего не делает
  const b2 = bind({}, 'KeyE', 'KeyZ');
  assert.deepEqual(b2, { KeyE: 'KeyZ' });
  loadBindings(b2);
  assert.equal(mapCode('KeyZ'), 'KeyE');
  assert.notEqual(mapCode('KeyE'), 'KeyE');
  // меню, чат и цифры занимать нельзя
  for (const c of ['Escape', 'Enter', 'Digit1', 'F3']) assert.equal(bind({}, 'KeyE', c), null, c);
  // вернуть как было
  const b3 = bind(b1, 'KeyE', 'KeyE');
  assert.deepEqual(b3, {});
  loadBindings({});
  assert.ok(!remapped());
  for (const [c] of BINDABLE) assert.equal(mapCode(c), c);
});
