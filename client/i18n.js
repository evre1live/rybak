// Язык игры (этап 59 «Для новых игроков»). Русский — как написано в коде; английский — по словарю (client/lang/en.json,
// в игру он едет файлом public/lang/en.js и грузится, только если выбран английский).
//
// Строки в коде не обёрнуты: перевод идёт «на выходе». Всё, что игра выводит в страницу (панели, подсказки, сообщения),
// проходит через наблюдатель за страницей: текст и подписи (title, placeholder…) свежих и изменённых узлов переводятся
// до того, как страница нарисуется, — русский на экран не попадает ни на кадр. Надписи, нарисованные в картинку
// (вывески, таблички, облачка над головой), переводятся там, где рисуются: подменены fillText и measureText.
//
// Словарь — русский кусок → английский. В куске бывают места под значения: {0}, {1}… (числа, имена, названия) —
// такой кусок сверяется образцом, а значения переводятся сами (название рыбы, место) или остаются как есть (числа,
// имена). Строка, собранная из кусков (лента событий, подсказка с клавишами), переводится по частям: самые длинные
// известные куски — подряд. Строка с разметкой переводится по строкам целиком: <kbd>, <b>, значки — места {0}, {1}…
// Чего в словаре нет, остаётся по-русски и запоминается (missing) — проверки ищут такие куски.
//
// Язык выбирают на заставке и в настройках; ?lang=en|ru в адресе — для проверок и ссылок. Без выбора — русский.
// Что не переводится: то, что пишут сами игроки (чат, имена) — узлы с translate="no".

const KEY = 'rybak.lang';
const CYR = /[А-Яа-яЁё]/;
const W = typeof window !== 'undefined' ? window : null;

/** Язык, выбранный в браузере или адресом: 'ru' | 'en' (так же решает страница — public/index.html). */
export function chosenLang() {
  try {
    const q = new URLSearchParams(location.search).get('lang');
    if (q === 'en' || q === 'ru') return q;
    return localStorage.getItem(KEY) === 'en' ? 'en' : 'ru';
  } catch (e) {
    return 'ru';
  }
}
/** Язык этой загрузки. Английский — только если словарь приехал (в пробной версии одним файлом его нет). */
export let LANG = 'ru';
export let isEn = false;
/** Сменить язык: запоминается, страница перезагружается (вёрстка, вывески и надписи — заново). */
export function setLang(l) {
  try {
    localStorage.setItem(KEY, l === 'en' ? 'en' : 'ru');
  } catch (e) {
    /* не запомнится — останется на эту загрузку */
  }
  if (typeof location !== 'undefined') {
    const u = new URL(location.href);
    u.searchParams.delete('lang');
    location.replace(u.toString());
  }
}

// ── словарь ──
const exact = new Map();
const lower = new Map(); // нижний регистр → [ключ, перевод]: «БЫЧОК», «бычок» → Бычок
const pats = [];
const names = new Set(); // имена игроков в комнате: в переводе остаются как есть
const cache = new Map();
/** Куски без перевода (для проверок): что попалось на экран по-русски. */
export const missing = new Set();
const norm = (s) => s.replace(/\s+/g, ' ').trim();
const SEP_HEAD = /^[·—,:]\s+/;
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function compile(k, v) {
  // Пробел у места под значение принадлежит месту: значение пустое (значок-элемент, «нет рекорда») — пробела тоже
  // нет. Поэтому «подсачил {0}» не примет «подсачили вы», а «Финиш! {0}{1}» примет «Финиш!».
  const parts = k.split(/\{(\d+)\}/);
  const order = [];
  let re = '^';
  let lit = 0;
  let anchor = '';
  let wsL = false;
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (i % 2 === 0) {
      const t = p.trim();
      if (t) {
        re += t.split(/\s+/).map(esc).join('\\s+');
        lit += t.length;
        if (t.length > anchor.length) anchor = t;
      }
      wsL = !!t && /\s$/.test(p) && i + 1 < parts.length;
      continue;
    }
    order.push(Number(p));
    const next = parts[i + 1] || '';
    const wsR = /^\s/.test(next) && (next.trim() !== '' || i + 2 < parts.length);
    const keep = wsL && wsR && next.trim() ? '\\s+' : wsL || wsR ? '\\s*' : '';
    // два места подряд («{0}{1}»): сначала пробуем пустое первое — значение целиком у второго (value() разрежет)
    const full = `${wsL ? '\\s+' : ''}(.+?)${wsR ? '\\s+' : ''}`;
    re += next === '' && i + 2 < parts.length ? `(?:${keep}|${full})` : `(?:${full}|${keep})`;
    wsL = false;
  }
  re += '$';
  const used = new Set((v.match(/\{\d+\}/g) || []).map((x) => Number(x.slice(1, -1))));
  // соседние места только через пробел (или вплотную): между ними граница значений не видна
  const adj = [];
  for (let i = 2; i < parts.length - 1; i += 2) adj.push(!parts[i].trim());
  return { key: k, to: v, order, used, adj, lit, anchor, anchorL: anchor.toLowerCase(), reCS: new RegExp(re, 's'), re: new RegExp(re, 'si') };
}
/** Загрузить словарь и включить язык (в игре — сама, при загрузке; в проверках — руками). */
export function initLang(lang, dict) {
  exact.clear();
  lower.clear();
  pats.length = 0;
  cache.clear();
  missing.clear();
  LANG = lang === 'en' && dict ? 'en' : 'ru';
  isEn = LANG === 'en';
  if (!isEn) return;
  const add = (k, v) => {
    if (/\{\d+\}/.test(k)) pats.push(compile(k, v));
    else {
      if (!exact.has(k)) exact.set(k, v);
      if (k.length >= 3 && !lower.has(k.toLowerCase())) lower.set(k.toLowerCase(), [k, v]);
    }
  };
  const all = Object.entries(dict).map(([k, v]) => [norm(k), v]).filter(([k]) => k);
  for (const [k, v] of all) add(k, v);
  // кусок с разделителем впереди («· трофей!», «— рекорд») годится и без него — внутри строки, разрезанной по ним
  const keys = new Set(all.map(([k]) => k));
  for (const [k, v] of all) {
    const m = SEP_HEAD.exec(k);
    const n = SEP_HEAD.exec(v);
    if (m && n && CYR.test(k.slice(m[0].length)) && !keys.has(k.slice(m[0].length))) add(k.slice(m[0].length), v.slice(n[0].length));
  }
  pats.sort((a, b) => b.lit - a.lit || a.order.length - b.order.length);
}
/** Имя игрока: в переводе остаётся как есть (лента: «Джамшид вытащил: щука…» → «Джамшид landed pike…»). */
export function addName(n) {
  if (typeof n === 'string' && n.trim()) names.add(norm(n));
}

// числа по-русски → по-английски: «2,4» → «2.4», «1 200» → «1,200»
const fmtNum = (s) => s.replace(/(\d),(\d)/g, '$1.$2').replace(/(\d)[\u00a0\u202f](?=\d{3}(\D|$))/g, '$1,');
// пробелы перед знаками и после скобок; подряд — один
const tidy = (s) =>
  s
    .replace(/\s+/g, ' ')
    .replace(/\s+([.,!?;:)»”%])/g, '$1')
    .replace(/([(«“])\s+/g, '$1')
    .trim();

/** Регистр перевода — как у строки: «ЩУКА» → «PIKE», «щука» → «pike» (ключ в словаре — «Щука»). */
const CL = (x) => x.replace(/[^А-Яа-яЁё]/g, '');
const isUp = (x) => x.length > 1 && x === x.toUpperCase();
const isLow = (c) => c !== c.toUpperCase();
function caseLike(s, k, v) {
  if (s === k || !v) return v;
  const sl = CL(s);
  const kl = CL(k.replace(/\{\d+\}/g, ''));
  if (isUp(sl) && !isUp(kl)) return v.toUpperCase();
  // в словаре — надпись на кнопке («ТРОФЕЙ»), а здесь то же слово в строке
  if (isUp(kl) && !isUp(sl)) {
    const w = v.toLowerCase();
    return /^[А-ЯЁ]/.test(s) ? w.replace(/[a-z]/, (c) => c.toUpperCase()) : w;
  }
  // первая буква — если строка и ключ начинаются с букв (а не с места под значение)
  if (!/^[А-Яа-яЁё]/.test(s) || !/^[А-Яа-яЁё]/.test(k)) return v;
  const i = v.search(/[A-Za-z]/);
  if (i < 0) return v;
  if (isLow(s[0]) && !isLow(k[0]) && !/[A-Z]/.test(v[i + 1] || '')) return v.slice(0, i) + v[i].toLowerCase() + v.slice(i + 1);
  if (!isLow(s[0]) && isLow(k[0])) return v.slice(0, i) + v[i].toUpperCase() + v.slice(i + 1);
  return v;
}
/** Точное совпадение, без оглядки на регистр (длинное): «ЩУКА», «щука» → «PIKE», «pike». */
function lookup(s) {
  const hit = exact.get(s);
  if (hit !== undefined) return hit;
  if (s.length < 3) return null;
  const e = lower.get(s.toLowerCase());
  return e ? caseLike(s, e[0], e[1]) : null;
}
// значение в образце: перевод, имя игрока или похожее на имя (одно-два слова с большой буквы)
const NAMELIKE = /^[А-ЯЁA-Z][\p{L}\p{M}\d'’_.-]*( [А-ЯЁA-Z][\p{L}\p{M}\d'’_.-]*)?$/u;
function value(v, depth) {
  if (!CYR.test(v)) return fmtNum(v);
  const t = core(v, depth + 1);
  if (t != null) return t;
  if (names.has(v) || NAMELIKE.test(v)) return v;
  // два значения подряд без разделителя («щука от 2,5 кг»): пополам по пробелу, если обе половины переводятся
  if (depth < 2)
    for (let i = v.indexOf(' '); i > 0; i = v.indexOf(' ', i + 1)) {
      const a = core(v.slice(0, i), depth + 2);
      if (a == null) continue;
      const b = core(v.slice(i + 1), depth + 2);
      if (b != null) return `${a} ${b}`;
    }
  return null;
}
/**
 * Значения мест образца: перевод тех, что попадут в перевод. Два места через пробел («{1} {2}»): если граница между
 * ними легла не туда («на» | «мангале 20 с»), пробуем сдвинуть её по словам («на мангале» | «20 с»).
 */
function values(p, raw, depth, shift = true) {
  const out = new Map();
  for (let i = 0; i < p.order.length; i++) {
    const n = p.order[i];
    if (out.has(n)) continue;
    if (!p.used.has(n)) {
      out.set(n, '');
      continue;
    }
    const t = value(raw[i], depth);
    if (t != null) {
      out.set(n, t);
      continue;
    }
    if (!shift) return null;
    for (const lo of [i, i - 1]) {
      if (lo < 0 || lo + 1 >= raw.length || !p.adj[lo]) continue;
      const words = `${raw[lo]} ${raw[lo + 1]}`.trim().split(' ');
      for (let k = 1; k < words.length; k++) {
        const r2 = raw.slice();
        r2[lo] = words.slice(0, k).join(' ');
        r2[lo + 1] = words.slice(k).join(' ');
        if (r2[lo] === raw[lo]) continue;
        const res = values(p, r2, depth, false);
        if (res) return res;
      }
    }
    return null;
  }
  return out;
}
function byPattern(s, depth) {
  const sl = s.toLowerCase();
  // сначала — образцы, совпавшие и по регистру («{0} НАЗАД» раньше, чем «{0} {1} назад»), потом — без оглядки на него
  for (const cs of [true, false])
    for (const p of pats) {
      if (p.anchor && !(cs ? s.includes(p.anchor) : sl.includes(p.anchorL))) continue;
      const r = byOne(p, cs ? p.reCS : p.re, s, depth);
      if (r != null) return r;
    }
  return null;
}
function byOne(p, re, s, depth) {
  {
    const m = re.exec(s);
    if (!m) return null;
    // пробелы по краям значения — как в строке («м{3}» с « · клёв» → «m · bites»)
    const raw = p.order.map((_, i) => (m[i + 1] || '').trim());
    const vals = values(p, raw, depth);
    if (!vals) return null;
    for (let i = 0; i < p.order.length; i++) {
      const v = m[i + 1] || '';
      const n = p.order[i];
      if (v && vals.get(n) && raw[i] === v.trim()) vals.set(n, (/^\s/.test(v) ? ' ' : '') + vals.get(n) + (/\s$/.test(v) ? ' ' : ''));
    }
    // регистр — по постоянной части строки (без значений: имя «Джамшид» в «ПОДСАЧИЛ: Джамшид» не в счёт)
    let lits = s;
    for (let i = 1; i < m.length; i++) if (m[i]) lits = lits.replace(m[i], ' ');
    return tidy(caseLike(lits, p.key, p.to).replace(/\{(\d+)\}/g, (a, n) => vals.get(Number(n)) ?? ''));
  }
}
// по частям: на каждом месте — самый длинный известный кусок (до 12 слов); числа и знаки — как есть
const TOK = /[\p{L}\p{M}][\p{L}\p{M}'’-]*|\d[\d\u00a0\u202f.,:]*\d|\d|\s+|./gsu;
function byParts(s) {
  const t = s.match(TOK) || [];
  const out = [];
  for (let i = 0; i < t.length; ) {
    if (/^\s+$/.test(t[i])) {
      out.push(' ');
      i++;
      continue;
    }
    let done = false;
    for (let j = Math.min(t.length - 1, i + 24); j >= i; j--) {
      if (/^\s+$/.test(t[j])) continue;
      const span = t.slice(i, j + 1).join('');
      if (!CYR.test(span)) continue;
      const n = norm(span);
      const tr1 = lookup(n);
      const hit = tr1 != null ? tr1 : names.has(n) ? n : null;
      if (hit != null) {
        out.push(hit);
        i = j + 1;
        done = true;
        break;
      }
    }
    if (done) continue;
    if (CYR.test(t[i])) return null;
    out.push(/^\d/.test(t[i]) ? fmtNum(t[i]) : t[i]);
    i++;
  }
  return tidy(out.join(''));
}
// по отрезкам: строка из нескольких сообщений через « · », « — », «, », «: », «. » — каждый отрезок сам
const SEP = /(\s[·—|]\s|[,:;]\s|[.!?…]\s)/;
function bySegments(s, depth) {
  const parts = s.split(SEP);
  if (parts.length < 3) return null;
  const out = [];
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (i % 2 || !CYR.test(p)) {
      out.push(i % 2 ? p : fmtNum(p));
      continue;
    }
    const q = p.trim();
    const t = core(q, depth + 1) ?? (names.has(q) || NAMELIKE.test(q) ? q : null);
    if (t == null) return null;
    out.push(t);
  }
  return tidy(out.join(''));
}
function core(s, depth = 0) {
  if (depth > 3) return null;
  const hit = lookup(s);
  if (hit != null) return hit;
  return byPattern(s, depth) ?? byParts(s) ?? bySegments(s, depth);
}
/** Перевести строку (по-русски — как есть). Пробелы по краям сохраняются, строки (\n) — каждая сама. */
export function tr(s) {
  if (!isEn || typeof s !== 'string' || !CYR.test(s)) return s;
  const c = cache.get(s);
  if (c !== undefined) return c;
  let out;
  if (s.includes('\n')) out = s.split('\n').map(tr).join('\n');
  else {
    const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s);
    const k = norm(m[2]);
    const t = core(k);
    if (t == null) {
      if (!names.has(k)) missing.add(k); // имя игрока и есть имя — не пропуск
      out = s;
    } else out = m[1] + t + m[3];
  }
  if (cache.size > 8000) cache.clear();
  cache.set(s, out);
  return out;
}

// ── страница ──
const ATTRS = ['title', 'placeholder', 'aria-label', 'alt'];
const skipEl = (el) => !el || el.closest('script,style,textarea,[translate="no"]');
function fixText(n) {
  const v = n.nodeValue;
  if (!v || !CYR.test(v) || skipEl(n.parentElement)) return;
  const t = tr(v);
  if (t !== v) n.nodeValue = t;
}
function fixAttrs(el) {
  if (!el.getAttribute || el.closest('[translate="no"]')) return;
  for (const a of ATTRS) {
    const v = el.getAttribute(a);
    if (v && CYR.test(v)) {
      const t = tr(v);
      if (t !== v) el.setAttribute(a, t);
    }
  }
}
/**
 * Строка вперемешку с элементами (<kbd>ЛКМ</kbd> бросок · <kbd>E</kbd> хватит) переводится целиком: элементы — места
 * {0}, {1}…, перевод раскладывается обратно по тем же узлам (элементы не пересоздаются — обработчики на них живы).
 */
function fixLine(nodes, end, parent) {
  const els = [];
  const texts = [];
  let key = '';
  for (const n of nodes) {
    if (n.nodeType === 3) {
      key += n.nodeValue;
      texts.push(n);
    } else if (n.nodeType === 1) {
      key += `{${els.length}}`;
      els.push(n);
    }
  }
  if (!els.length || !CYR.test(key)) return false;
  const k = norm(key);
  let t = core(k);
  if (t == null) {
    // подпись-элемент в начале строки («<b>Лодка:</b> подойдите…») или значок в конце: в словаре кусок без них
    const e = /^((?:\{\d+\}\s*)*)([\s\S]*?)((?:\s*\{\d+\})*)$/.exec(k);
    if (e && (e[1] || e[3]) && CYR.test(e[2])) {
      const mid = core(e[2].trim());
      if (mid != null) t = e[1] + mid + e[3];
    }
  }
  if (t == null || t === k) return false;
  const seq = t.split(/\{(\d+)\}/);
  const order = [];
  for (let i = 1; i < seq.length; i += 2) order.push(Number(seq[i]));
  if (order.some((x) => !(x < els.length)) || new Set(order).size !== order.length) return false;
  // пробел между элементом и текстом из ключа пропал при сжатии — вернём его так, как было в узлах
  const inPlace = order.length === els.length && order.every((x, i) => x === i);
  if (inPlace) {
    // текст между элементами — в те же текстовые узлы, по промежуткам
    let g = 0;
    const gaps = [[]];
    for (const n of nodes) {
      if (n.nodeType === 3) gaps[g].push(n);
      else if (n.nodeType === 1) gaps[++g] = [];
    }
    for (let i = 0; i <= els.length; i++) {
      let txt = seq[i * 2];
      // по краям строки — пробелы как были (между словом и <kbd> — пробел)
      const old = gaps[i].map((x) => x.nodeValue).join('');
      if (/^\s/.test(old) && i > 0 && txt && !/^\s/.test(txt)) txt = ' ' + txt;
      if (/\s$/.test(old) && i < els.length && txt && !/\s$/.test(txt)) txt += ' ';
      if (gaps[i].length) {
        gaps[i][0].nodeValue = txt;
        for (const x of gaps[i].slice(1)) x.remove();
      } else if (txt) parent.insertBefore(document.createTextNode(txt), i < els.length ? els[i] : end);
    }
    return true;
  }
  for (const x of texts) x.remove();
  for (let i = 0; i < seq.length; i++) {
    if (i % 2) parent.insertBefore(els[Number(seq[i])], end);
    else if (seq[i]) parent.insertBefore(document.createTextNode(seq[i]), end);
  }
  for (let i = 0; i < els.length; i++) if (!order.includes(i)) parent.insertBefore(els[i], end);
  return true;
}
function fixEl(el) {
  if (skipEl(el)) return;
  fixAttrs(el);
  const kids = Array.from(el.childNodes);
  const mixed = kids.some((n) => n.nodeType === 1 && n.tagName !== 'BR') && kids.some((n) => n.nodeType === 3 && CYR.test(n.nodeValue));
  if (mixed) {
    // по строкам (<br> — граница): строка целиком, а не вышло — по узлам
    let line = [];
    const flush = (end) => {
      if (line.length && !fixLine(line, end, el)) for (const n of line) if (n.nodeType === 3) fixText(n);
      line = [];
    };
    for (const n of kids) {
      if (n.nodeType === 1 && n.tagName === 'BR') flush(n);
      else line.push(n);
    }
    flush(null);
  } else for (const n of kids) if (n.nodeType === 3) fixText(n);
  for (const n of Array.from(el.children)) fixEl(n);
}
/** Перевести узел со всем, что внутри. */
export function trTree(root) {
  if (!isEn || !root) return;
  if (root.nodeType === 3) {
    // текст внутри строки с элементами — всю строку заново
    const p = root.parentElement;
    if (p && Array.from(p.childNodes).some((n) => n.nodeType === 1 && n.tagName !== 'BR')) fixEl(p);
    else fixText(root);
    return;
  }
  if (root.nodeType === 11) for (const n of Array.from(root.childNodes)) trTree(n);
  else if (root.nodeType === 1) fixEl(root);
}
let mo = null;
/** Следить за страницей: всё новое и изменённое — сразу по-английски. Звать один раз, при запуске. */
export function watchPage() {
  if (!isEn || mo || typeof MutationObserver === 'undefined') return;
  document.documentElement.lang = 'en';
  document.title = tr(document.title);
  trTree(document.body);
  mo = new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'characterData') fixText(m.target);
      else if (m.type === 'attributes') fixAttrs(m.target);
      else for (const n of m.addedNodes) if (n.isConnected) trTree(n);
    }
  });
  mo.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
}
/** Нарисованное в картинку (вывески, таблички, облачка): fillText, strokeText и measureText — по-английски. */
function patchCanvas() {
  for (const P of [W && W.CanvasRenderingContext2D, W && W.OffscreenCanvasRenderingContext2D]) {
    if (!P || P.prototype.__rybakTr) continue;
    P.prototype.__rybakTr = true;
    for (const f of ['fillText', 'strokeText', 'measureText']) {
      const o = P.prototype[f];
      P.prototype[f] = function (t, ...a) {
        return o.call(this, typeof t === 'string' && !noTr && CYR.test(t) ? tr(t) : t, ...a);
      };
    }
  }
}
let noTr = 0;
/** Нарисовать без перевода (то, что написал игрок: чат над головой, имя). */
export function raw(fn) {
  noTr++;
  try {
    return fn();
  } finally {
    noTr--;
  }
}

if (W) {
  initLang(W.RYBAK_LANG || chosenLang(), W.RYBAK_EN || null);
  if (isEn) {
    patchCanvas();
    // игра подключается в конце страницы: всё, что в ней написано, — уже на месте
    if (typeof document !== 'undefined' && document.body) watchPage();
  }
}
