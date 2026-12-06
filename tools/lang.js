// Словарь английского (этап 59): какие русские куски кода ещё без перевода.
//   node tools/lang.js            — список кусков без пары в client/lang/en.json (по файлам)
//   node tools/lang.js --tsv > x  — то же строками «кусок<TAB>», чтобы дописать переводы и слить в словарь
// Куски — строки и шаблоны с кириллицей из client/, shared/, server/ и public/index.html; ${…} → {0}, {1}…;
// разметка HTML режет шаблон на куски. Шейдеры и CSS пропускаются. Разбор кода — acorn (в пакетах игры его нет:
// ACORN=/путь/к/node_modules или npm i --no-save acorn acorn-walk).
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const req = createRequire(process.env.ACORN ? path.join(process.env.ACORN, 'x.js') : import.meta.url);
let acorn, walk;
try {
  acorn = req('acorn');
  walk = req('acorn-walk');
} catch (e) {
  console.error('Нужен acorn: ACORN=/путь/к/node_modules node tools/lang.js  или  npm i --no-save acorn acorn-walk');
  process.exit(2);
}
const CYR = /[А-Яа-яЁё]/;
const frags = new Map();
const add = (s, f) => {
  s = s.replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
  if (!CYR.test(s)) return;
  let k = 0;
  s = s.replace(/\{\d+\}/g, () => `{${k++}}`);
  if (!frags.has(s)) frags.set(s, new Set());
  frags.get(s).add(f);
};
const pieces = (s, f) => s.split(/<[^>]*>/).forEach((p) => add(p, f));
const skip = (s) => /gl_FragColor|uniform |vec[234]\(|#include|precision |void main|smoothstep\(|^\s*\/\/|\{[a-z-]+:[^}]*\}|^#[a-z]+\{/.test(s);
// не для перевода: «г.» вырезается из даты, «Русский» — название языка (как он сам себя зовёт), «Язык{0}» — подпись
// со второй строкой «Language» только по-русски
const IGNORE = new Set(['г.', 'Русский', 'Язык{0}']);
const files = [];
for (const d of ['client', 'client/loc', 'shared', 'server']) for (const n of fs.readdirSync(path.join(root, d))) if (n.endsWith('.js')) files.push(path.join(d, n));
for (const f of files) {
  if (f === 'client/i18n.js' || f === 'client/keys.js') continue;
  const src = fs.readFileSync(path.join(root, f), 'utf8');
  let ast;
  try {
    ast = acorn.parse(src, { ecmaVersion: 'latest', sourceType: 'module', allowHashBang: true });
  } catch (e) {
    console.error('не разобрался:', f, e.message);
    continue;
  }
  walk.full(ast, (node, st, type) => {
    if (type === 'Literal' && typeof node.value === 'string') {
      if (!skip(node.value)) pieces(node.value, f);
    } else if (type === 'TemplateLiteral') {
      let s = '';
      node.quasis.forEach((q, i) => {
        s += q.value.cooked ?? q.value.raw;
        if (i < node.expressions.length) s += `{${i}}`;
      });
      if (!skip(s)) pieces(s, f);
    }
  });
}
{
  const html = fs.readFileSync(path.join(root, 'public/index.html'), 'utf8').replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '');
  for (const m of html.matchAll(/>([^<]+)</g)) add(m[1], 'public/index.html');
  for (const m of html.matchAll(/(?:title|placeholder|alt|aria-label)="([^"]*)"/g)) add(m[1], 'public/index.html');
}
const dict = JSON.parse(fs.readFileSync(path.join(root, 'client/lang/en.json'), 'utf8'));
const have = new Set(Object.keys(dict).map((k) => k.replace(/\s+/g, ' ').trim()));
const miss = [...frags].filter(([s]) => !have.has(s));
// журнал сервера и запросы к базе игрок не видит
const quiet = (s, fs) => [...fs].every((f) => f === 'server/index.js' || f === 'server/store.js') && !/[!?.]$/.test(s) && !/^(Комнаты с таким|Вы не в|Турнир запускает|Идёт бой|Неизвестная|В комнате уже|Что-то пошло)/.test(s);
const left = miss.filter(([s, fs]) => !quiet(s, fs) && !IGNORE.has(s));
if (process.argv.includes('--tsv')) for (const [s] of left) console.log(`${s}\t`);
else {
  for (const [s, fs] of left) console.log(`${[...fs].join(',')}: ${s}`);
  console.log(`кусков в коде ${frags.size}, без перевода ${left.length}`);
}
