// Свои клавиши (этап 59 «Для новых игроков»). Игра везде спрашивает «логическую» клавишу — ту, что стоит по
// умолчанию (KeyE — взаимодействие, Tab — снасти…). Игрок может посадить действие на другую клавишу: тогда нажатие
// переводится в логическую (mapCode) — в Input (player.js) и в обработчике клавиш игры (main.js), а подсказки на
// экране (<kbd>E</kbd>) показывают ту клавишу, что нажимать на самом деле. Назначение — обмен: если новая клавиша
// уже занята другим действием, тому достаётся прежняя. Мышь, Esc, Enter и цифры (жесты, аккорды) не меняются.

/** Действия, которые можно пересадить: логическая клавиша, подпись. Порядок — как в настройках. */
export const BINDABLE = [
  ['KeyW', 'Вперёд'],
  ['KeyS', 'Назад'],
  ['KeyA', 'Влево'],
  ['KeyD', 'Вправо'],
  ['ShiftLeft', 'Бег'],
  ['Space', 'Прыжок'],
  ['KeyX', 'Сесть'],
  ['KeyE', 'Взаимодействие'],
  ['KeyR', 'Смотать леску, отпустить рыбу'],
  ['KeyG', 'Мелочь — чайкам'], // этап 56
  ['Tab', 'Снасти'],
  ['KeyQ', 'Сменить наживку'],
  ['KeyJ', 'Журнал рыб'],
  ['KeyC', 'Персонаж'],
  ['KeyK', 'Задания дня'],
  ['KeyT', 'Турнир'],
  ['KeyO', 'Телефон'],
  ['KeyM', 'Микрофон вкл/выкл'],
  ['KeyV', 'Говорить по кнопке'],
  ['KeyP', 'Открытка'],
  ['KeyF', 'Фоторежим'],
  ['KeyN', 'Радио'],
  ['KeyL', 'Троллинг'],
  ['KeyH', 'Донка']
];
const LOGICAL = new Set(BINDABLE.map((b) => b[0]));
/** Клавиши, которые занимать нельзя: меню, чат, счётчик кадров, системные. */
export const RESERVED = new Set(['Escape', 'Enter', 'NumpadEnter', 'F3', 'MetaLeft', 'MetaRight', 'ContextMenu', 'CapsLock', 'F5', 'F11', 'F12']);
const isReserved = (c) => RESERVED.has(c) || /^Digit\d$|^Bracket(Left|Right)$/.test(c);

/** Подпись клавиши по коду: KeyE → «E», ShiftLeft → «SHIFT», Space → «ПРОБЕЛ». */
export function keyLabel(code) {
  if (!code) return '—';
  let m;
  if ((m = /^Key([A-Z])$/.exec(code))) return m[1];
  if ((m = /^Digit(\d)$/.exec(code))) return m[1];
  if ((m = /^Numpad(\d)$/.exec(code))) return `NUM ${m[1]}`;
  if ((m = /^F(\d+)$/.exec(code))) return code;
  const named = {
    Space: 'ПРОБЕЛ', Tab: 'TAB', ShiftLeft: 'SHIFT', ShiftRight: 'SHIFT', ControlLeft: 'CTRL', ControlRight: 'CTRL', AltLeft: 'ALT', AltRight: 'ALT',
    Backquote: '`', Minus: '-', Equal: '=', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\', IntlBackslash: '\\',
    ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Backspace: '⌫', Delete: 'DEL', Insert: 'INS', Home: 'HOME', End: 'END',
    PageUp: 'PGUP', PageDown: 'PGDN', NumpadAdd: 'NUM +', NumpadSubtract: 'NUM −', NumpadMultiply: 'NUM ×', NumpadDivide: 'NUM /', NumpadDecimal: 'NUM .'
  };
  return named[code] || code;
}
// подписи по умолчанию в подсказках (<kbd>E</kbd>, <kbd>TAB</kbd>…) → логическая клавиша
const BY_LABEL = new Map(BINDABLE.map(([c]) => [keyLabel(c), c]));
BY_LABEL.set('SPACE', 'Space');

let log2phys = new Map(); // логическая → физическая (только пересаженные)
let phys2log = new Map(); // физическая → логическая (и «никакая» для освобождённых)
/** Пересадки: { KeyE: 'KeyF', … } — логическая → физическая. */
export function loadBindings(obj) {
  log2phys = new Map();
  phys2log = new Map();
  for (const [l, p] of Object.entries(obj || {})) if (LOGICAL.has(l) && typeof p === 'string' && p && p !== l && !isReserved(p)) log2phys.set(l, p);
  // физическая клавиша действия, которое пересажено, сама по себе больше ничего не делает — если её не занял другой
  for (const [l, p] of log2phys) phys2log.set(p, l);
  for (const l of log2phys.keys()) if (!phys2log.has(l)) phys2log.set(l, '~' + l);
  if (typeof document !== 'undefined') refreshKbd();
}
/** Нажатая клавиша → та, что спрашивает игра. */
export const mapCode = (code) => phys2log.get(code) ?? code;
/** На какой клавише сейчас действие. */
export const physOf = (logical) => log2phys.get(logical) ?? logical;
export const remapped = () => log2phys.size > 0;
/**
 * Посадить действие на клавишу. Занята другим действием — обмен. Возвращает новые пересадки (для настроек) или
 * null, если клавишу занимать нельзя.
 */
export function bind(obj, logical, phys) {
  if (!LOGICAL.has(logical) || isReserved(phys)) return null;
  const cur = new Map(BINDABLE.map(([c]) => [c, (obj && obj[c]) || c]));
  const was = cur.get(logical);
  for (const [c, p] of cur) if (c !== logical && p === phys) cur.set(c, was);
  cur.set(logical, phys);
  const out = {};
  for (const [c, p] of cur) if (p !== c) out[c] = p;
  return out;
}

// ── подсказки на экране: <kbd>E</kbd> → клавиша, на которой «E» сейчас ──
function fixKbd(k) {
  const orig = k.dataset.k || k.textContent.trim().toUpperCase();
  const l = BY_LABEL.get(orig);
  if (!l) return;
  if (!k.dataset.k) k.dataset.k = orig;
  const want = log2phys.has(l) ? keyLabel(log2phys.get(l)) : orig;
  if (k.textContent !== want) k.textContent = want;
}
function scan(root) {
  if (!root || root.nodeType !== 1) return;
  if (root.tagName === 'KBD') return fixKbd(root);
  for (const k of root.querySelectorAll('kbd')) fixKbd(k);
}
let mo = null;
function refreshKbd() {
  if (!log2phys.size && !mo) return;
  scan(document.body);
  if (mo || typeof MutationObserver === 'undefined') return;
  mo = new MutationObserver((list) => {
    for (const m of list)
      if (m.type === 'childList') {
        for (const n of m.addedNodes) scan(n.nodeType === 3 ? n.parentElement : n);
        if (m.target.tagName === 'KBD') fixKbd(m.target);
      } else if (m.type === 'characterData' && m.target.parentElement && m.target.parentElement.tagName === 'KBD') fixKbd(m.target.parentElement);
  });
  mo.observe(document.body, { subtree: true, childList: true, characterData: true });
}
