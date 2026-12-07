// Интерфейс: экран игры (HUD) по макетам этапа 19 — стеклянные панели, команда с фигурками, мини-карта с маршрутом;
// лобби, снасти и магазин, рынок, журнал, выбор героя, настройки.
import { BEASTS, BEAST_LIST } from '../shared/beasts.js';
import { CATS, ITEMS, FISH, FISH_BY_ID, FIGHT_STYLES, JUNK_BY_ID, RARITY, zoneInfo, zonesOf, locsOf, fishOf, DAY_PARTS, RODS, MAX_PLAYERS, fmtW, fmtCoins, fmtClock, dayPart } from '../shared/data.js';
import { LOCATIONS, locOf } from '../shared/locations.js';
import { LOC_ID, LOC } from './loc/id.js';
import {
  kitStats, rodBars, rodPerks, mastery, MASTERY_PRIZE, owns, tackleCount, priceOf, fishValue, coolerValue, levelInfo, fightGrade, T_LOW, T_DANGER, T_TIGHT, dangerAt, liftNeed, assistAt,
  WEATHER, questText, questCount, questReward, QUEST_BONUS, TOURS, TOUR_LENS, tourTable, tourScoreText, tourTargets, tourPrize, medalPrize, MEDALS,
  weatherAt, WEATHER_PERIOD
} from '../shared/logic.js';
import { DISHES, BUFF, cookPick, buffLeft, orderText, orderPick, orderHere } from '../shared/life.js';
import { listPhotos, delPhoto } from './photos.js';
import { HOME_PRICE, PAINTS, FLAGS, TANK_MAX, TANK_W, BOAT_NAME_MAX, tankable, boatLookPrice, cleanBoatName } from '../shared/home.js';
import { PLACES, FIND_NAMES, placesCount } from '../shared/places.js';
import { STORIES, STORY_REWARD, storyAt, storyGoalText } from '../shared/stories.js';
import { noteOf } from './houseplan.js';
import { fits, canMove, domPips, raceTime } from '../shared/evening.js';
import { itemIcon, fishIcon, faceIcon } from './icons.js';
import { heroes, heroOf, heroTemplate } from './hero.js';
import { MARKS, markSvg } from './proto.js';
import { MAP_VIEW, MARKET, MOORINGS, WRECK, HAS } from './terrain.js';
import { settings, saveSettings } from './profile.js';
import { LANG, setLang } from './i18n.js';
import { BINDABLE, keyLabel, physOf, bind } from './keys.js';
import { showCode, saveSummary, agoText, plural } from '../shared/cloud.js';
import { $, $$, el, esc, clamp } from './util.js';

// Значки: линейные — толщиной 2, со скруглёнными концами (L); остальные залиты. Все в один цвет (currentColor), монеты — янтарные.
const L = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const SVG = {
  // телефон рыбака и огонь кухни (этап 50)
  phone: L('<rect x="6.5" y="2.5" width="11" height="19" rx="2.2"/><path d="M10.5 18.5h3"/>'),
  // свой домик (этап 50б)
  house: L('<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 9.8V20h13V9.8"/><path d="M10 20v-5.5h4V20"/>'),
  // вечер на базе (этап 50в): домино, гонка, плавание
  domino: L('<rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M7 12h10"/><circle cx="12" cy="7" r=".9" fill="currentColor"/><circle cx="10" cy="15.5" r=".9" fill="currentColor"/><circle cx="14" cy="18" r=".9" fill="currentColor"/>'),
  race: L('<path d="M5 21V3"/><path d="M5 4h12l-2.5 4L17 12H5"/>'),
  sail: L('<path d="M12 3v14"/><path d="M12 4l7 11h-7"/><path d="M10 6 5 15h5"/><path d="M3 18c2.5 2 5 2 9 0s6.5-2 9 0"/>'),
  fire: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.5c.6 3.4 4.8 5.6 4.8 10.4A4.8 4.8 0 0 1 12 17.7a4.8 4.8 0 0 1-4.8-4.8c0-2 1-3.4 2-4.6.1 1.4.7 2.6 1.9 3.2C11 8.8 11.2 5.4 12 2.5z"/><path d="M6 19.5h12v2H6z"/></svg>',
  // кубик: «покрутить в 3D»
  cube: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 2.5 20.5 7v10L12 21.5 3.5 17V7z"/><path d="M3.5 7 12 11.5 20.5 7M12 11.5v10"/></svg>',
  pin: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a7 7 0 0 0-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 0 0-7-7zm0 9.6A2.6 2.6 0 1 1 12 6.4a2.6 2.6 0 0 1 0 5.2z"/></svg>',
  sun: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="12" r="5"/><path d="M12 1v3M12 20v3M1 12h3M20 12h3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
  moon: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/></svg>',
  users: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="8" cy="8" r="3.6"/><circle cx="16.8" cy="8.6" r="3"/><path d="M1.5 20c0-4 2.9-6.4 6.5-6.4s6.5 2.4 6.5 6.4zM15.6 20c0-2-.6-3.8-1.7-5.1a6 6 0 0 1 2.9-.7c3.1 0 5.7 2 5.7 5.8z"/></svg>',
  lock: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M17 9V7A5 5 0 0 0 7 7v2H5v12h14V9zm-8-2a3 3 0 0 1 6 0v2H9zm3 9.5a1.6 1.6 0 1 1 0-3.2 1.6 1.6 0 0 1 0 3.2z"/></svg>',
  // стопка монет
  coin: '<svg viewBox="0 0 24 24"><g fill="currentColor"><ellipse cx="12" cy="17.2" rx="8.6" ry="3.7"/><rect x="3.4" y="13.2" width="17.2" height="4"/><ellipse cx="12" cy="13.2" rx="8.6" ry="3.7"/><rect x="3.4" y="9" width="17.2" height="4.2"/><ellipse cx="12" cy="9" rx="8.6" ry="3.7"/></g><g fill="none" stroke="#8a5a08" stroke-opacity=".6" stroke-width="1.1"><path d="M3.4 13.2c0 2 3.9 3.7 8.6 3.7s8.6-1.7 8.6-3.7M3.4 9c0 2 3.9 3.7 8.6 3.7s8.6-1.7 8.6-3.7"/><ellipse cx="12" cy="9" rx="5.2" ry="1.9"/></g></svg>',
  fish: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 12c4-6 11-7 16-3l3-2-1 5 1 5-3-2c-5 4-12 3-16-3zm5.5-1.4a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4z"/></svg>',
  mic: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4M8 22h8" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg>',
  micoff: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4M8 22h8" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M3 3l18 18" stroke="#f04438" stroke-width="2.6" stroke-linecap="round"/></svg>',
  warn: '<svg viewBox="0 0 24 24"><path d="M12 2L1 21h22z" fill="currentColor"/><path d="M12 9v6M12 17.5v1" stroke="#0a1a33" stroke-width="2.4" stroke-linecap="round"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12.5l5.5 5.5L20 6.5"/></svg>',
  crown: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M2 8l5 4 5-7 5 7 5-4-2 11H4z"/></svg>',
  link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>',
  cloud: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 19a5 5 0 0 1-.6-9.96A6.5 6.5 0 0 1 19 10.2 4.4 4.4 0 0 1 18.5 19z"/></svg>',
  rain: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 15a4.5 4.5 0 0 1-.5-8.97A6 6 0 0 1 18 7.2 4 4 0 0 1 17.6 15z"/><path d="M8 18l-1.2 3M12.5 18l-1.2 3M17 18l-1.2 3" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/></svg>',
  fog: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M4 8h12M8 12h13M3 16h14M9 20h9"/></svg>',
  storm: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 14a4.5 4.5 0 0 1-.5-8.97A6 6 0 0 1 18 6.2 4 4 0 0 1 17.6 14h-3.1l1-3h-4.2l-1.7 3z"/><path d="M12.6 12.2h3.6l-2.3 3.6h2.6L11 23l1.4-5H9.8z"/></svg>',
  cup: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 3h10v2h4v3a5 5 0 0 1-4.4 4.96A5.5 5.5 0 0 1 13 15.9V18h3.5v3h-9v-3H11v-2.1a5.5 5.5 0 0 1-3.6-2.94A5 5 0 0 1 3 8V5h4zm10 4v3.7A3 3 0 0 0 19 8V7zM5 7v1a3 3 0 0 0 2 2.7V7z"/></svg>',
  list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 6.5l1.6 1.6L8 5M3.5 12.5l1.6 1.6L8 11M3.5 18.5l1.6 1.6L8 17M11.5 7h9M11.5 13h9M11.5 19h9"/></svg>',
  star: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z"/></svg>',
  play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.5v15a1 1 0 0 0 1.5.9l12.5-7.5a1 1 0 0 0 0-1.8L8.5 3.6A1 1 0 0 0 7 4.5z"/></svg>',
  dots: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2.2"/><circle cx="12" cy="12" r="2.2"/><circle cx="19" cy="12" r="2.2"/></svg>',
  rod: L('<path d="M3.5 20.5L20 4M20 4v8.5"/><circle cx="8.2" cy="15.8" r="2.3" fill="currentColor" stroke="none"/><path d="M6.5 14l-2-2"/>'),
  hook: L('<path d="M14.5 5.5v8a4.5 4.5 0 0 1-9 0v-2l2.6 2.6"/><circle cx="14.5" cy="3.7" r="1.7"/>'),
  lure: L('<path d="M3 13.5c2.5-5.5 8-8.5 15.5-8-.5 7.5-3.5 13-9 15.5l-1.5-5z"/><path d="M8 15.5l6.5-6.5M3 21l3.5-3.5"/>'),
  reel: L('<circle cx="10.5" cy="12.5" r="6.5"/><circle cx="10.5" cy="12.5" r="2.2"/><path d="M15.5 8l4-3.5M19.5 4.5l1.5 2"/>'),
  spool: L('<ellipse cx="12" cy="6.5" rx="7.5" ry="3"/><path d="M4.5 6.5v11c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3v-11M4.5 12c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3"/>'),
  float: L('<path d="M12 2v4.5M12 17.5V22"/><ellipse cx="12" cy="12" rx="4.2" ry="5.5"/><path d="M7.9 11h8.2"/>'),
  basket: L('<path d="M4.5 8.5h15l-1.8 11.5H6.3z"/><path d="M3 8.5h18M9.5 8.5l.8 11.5M14.5 8.5l-.8 11.5M5.3 14h13.4M8 8.5l2.5-5M16 8.5l-2.5-5"/>'),
  arrow: L('<path d="M4 12h15M13 6l6 6-6 6"/>'),
  gear: L('<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v2.7M12 18.5v2.7M2.8 12h2.7M18.5 12h2.7M5.5 5.5l1.9 1.9M16.6 16.6l1.9 1.9M5.5 18.5l1.9-1.9M16.6 7.4l1.9-1.9"/><circle cx="12" cy="12" r="6.6"/>'),
  exit: L('<path d="M10 4H5.5v16H10M14 8l4 4-4 4M9.5 12H18"/>'),
  user: L('<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>'),
  help: L('<circle cx="12" cy="12" r="9.3"/><path d="M9.2 9.4a2.9 2.9 0 1 1 4.4 2.5c-.9.6-1.6 1.2-1.6 2.4M12 17.5v.3"/>'),
  wave: L('<path d="M3 9c2-2 4-2 6 0s4 2 6 0 4-2 6 0M3 15c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/>'),
  image: L('<rect x="3" y="5" width="18" height="14" rx="2.2"/><circle cx="8.8" cy="10" r="1.5"/><path d="M4 17l5-4 3 2.5 4-4 4 4.5"/>'),
  share: L('<circle cx="6" cy="12" r="2.6"/><circle cx="17.5" cy="6" r="2.6"/><circle cx="17.5" cy="18" r="2.6"/><path d="M8.3 10.8l6.9-3.6M8.3 13.2l6.9 3.6"/>'),
  download: L('<path d="M12 3.5v11M7 10l5 5 5-5M4.5 20h15"/>'),
  cart: L('<path d="M3 4h2.5l2.2 11h10.6l2.2-8H6.5"/><circle cx="9.5" cy="19" r="1.5"/><circle cx="17" cy="19" r="1.5"/>'),
  mouse: L('<rect x="6.5" y="2.5" width="11" height="19" rx="5.5"/><path d="M12 6.5v4"/>'),
  keys: L('<rect x="2.5" y="6" width="19" height="12" rx="2.2"/><path d="M6 10h.01M9.5 10h.01M13 10h.01M16.5 10h.01M6 14h.01M18 14h.01M9 14h6"/>'),
  timer: L('<circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4l2.5 2M9.5 2.5h5M12 2.5V6"/>'),
  anchor: L('<circle cx="12" cy="5" r="2.2"/><path d="M12 7.2V21M5 13c0 4.4 3.1 8 7 8s7-3.6 7-8M8.5 10.5h7"/>'),
  book: L('<path d="M12 6.2C9.6 4.7 6.6 4.4 3.5 5.3v13.4c3.1-.9 6.1-.6 8.5.9 2.4-1.5 5.4-1.8 8.5-.9V5.3c-3.1-.9-6.1-.6-8.5.9zM12 6.2v13.4"/>'),
  bait: L('<path d="M3.5 15.5c0-4.5 3-6.5 5.2-4.5s1.8 6 4.8 5 2.2-7.5 6.5-7.5"/><circle cx="20.5" cy="8.5" r=".9" fill="currentColor" stroke="none"/><path d="M6 19.5c1.2.6 2.5.6 3.7 0"/>')
};
SVG.bag = SVG.fish; // улов в садке — та же рыбка
// значок раздела снастей
const CAT_ICON = { rod: 'rod', tackle: 'bait', lure: 'lure', reel: 'reel', line: 'spool', hook: 'hook', float: 'float', bag: 'basket', extra: 'dots', beast: 'star' };
const WX_ICON = { clear: 'sun', cloudy: 'cloud', rain: 'rain', storm: 'storm', fog: 'fog' };
const TIER = ['ЛЁГКОЕ', 'СРЕДНЕЕ', 'ТРУДНОЕ'];
const mmss = (sec) => `${String(Math.floor(Math.max(0, sec) / 60)).padStart(2, '0')}:${String(Math.max(0, sec) % 60).padStart(2, '0')}`;
const ic = (n, cls = '') => `<span class="ic ${cls}">${SVG[n] || ''}</span>`;
const coin = (n) => `${ic('coin', 'coin')}${fmtCoins(n)}`;
// логотип: пальма, название, подпись (пальма нарисована в стилях — маской)
const LOGO = '<div class="logo"><span class="palm"></span>РЫБАК<small>РЫБАЛКА С ДРУЗЬЯМИ</small></div>';
// место рыбалки на карточке в лобби: вид сверху запечён заранее (tools/bake-place.cjs), pin — где на нём причал, в процентах
const PLACE = { name: LOC.name, img: LOC.img, pin: LOC.pin }; // место на карточке лобби — локация этой страницы
// в пробной версии одним файлом картинки лежат внутри страницы (tools/artifact.js)
const imgUrl = (f) => (window.RYBAK_IMG && window.RYBAK_IMG[f]) || f;
// цвет редкости для подписи на светлом стекле: тот же тон, но светлее — читается на любом фоне
const rarTint = (rar) => `color-mix(in srgb, ${RARITY[rar].color} 58%, #fff)`;
// картинки этапа 30 (GPT Image): в пробной версии одним файлом их нет, если она их не вложила — тогда без картинки
const art = (f) => (window.RYBAK_OFFLINE && !(window.RYBAK_IMG && window.RYBAK_IMG[f]) ? '' : imgUrl(f));
// значок звания: у каждого звания — своя медаль (public/img/ranks)
const RANK_IMG = {
  Новичок: 'novichok', Любитель: 'lyubitel', Рыбак: 'rybak', Бывалый: 'byvaly', Знаток: 'znatok', Мастер: 'master', Капитан: 'kapitan', 'Морской волк': 'volk',
  'Легенда бухты': 'legenda', 'Гроза глубин': 'groza', 'Хозяин вод': 'hozyain', 'Повелитель приливов': 'povelitel', 'Морской царь': 'tsar', 'Живая легенда': 'zhivaya'
};
const rankImg = (title, cls = 'rk') => {
  const u = RANK_IMG[title] && art(`img/ranks/rank-${RANK_IMG[title]}.webp`);
  return u ? `<img class="${cls}" src="${u}" alt="" title="${esc(title)}">` : '';
};
// значок вида задания (public/img/quests): поймать, продать, отпустить… и премия за все три
const questImg = (k) => {
  const u = art(`img/quests/q-${k}.webp`);
  return u ? `<img class="qi" src="${u}" alt="">` : '';
};
/** Открытка чудища (public/img/beasts) — адрес или пусто. */
export const beastArt = (id) => art(`img/beasts/${id}.webp`);

export class UI {
  constructor(game) {
    this.g = game;
    this.panel = null;
    this.screen = $('#screen');
    this.hud = $('#hud');
    for (const e of $$('[data-ic]')) e.innerHTML = SVG[e.dataset.ic] || '';
    $('#placeName').textContent = LOC.place; // название локации этой страницы — в углу экрана игры
    this.cmp = $('#compass').getContext('2d');
    this.map = $('#minimap').getContext('2d');
    this.mapBase = null;
    this.tags = new Map();
    this.plates = new Map();
    this.hintKey = '';
    this.lastClock = '';
    this.screen.addEventListener('click', (e) => this.onClick(e));
    this.screen.addEventListener('input', (e) => this.onInput(e));
    $('#voiceChip').addEventListener('click', () => game.toggleVoice());
    $('#chat').addEventListener('submit', (e) => {
      e.preventDefault();
      const v = $('#chatIn').value.trim();
      if (v) game.sendChat(v);
      this.chat(false);
    });
  }
  // подпись клавиши под текущее устройство
  key(a) {
    const pad = this.g.input.device === 'pad';
    const m = {
      primary: pad ? ['RT', ''] : ['ЛКМ', ''], back: pad ? ['B', 'b'] : ['ПКМ', 'x'], use: pad ? ['A', ''] : ['E', ''], tackle: pad ? ['X', 'x'] : ['TAB', 'x'],
      release: pad ? ['B', 'b'] : ['R', 'b'], esc: pad ? ['B', 'b'] : ['ESC', 'b'], left: pad ? ['LS', 'g'] : ['A', 'g'], right: pad ? ['LS', 'g'] : ['D', 'g'], run: pad ? ['L3', 'g'] : ['SHIFT', 'g']
    }[a] || [a, 'g'];
    // кнопки геймпада — не клавиши: свои клавиши (keys.js) их не трогают
    return `<kbd class="${m[1]}"${pad ? ' data-k="pad"' : ''}>${m[0]}</kbd>`;
  }

  // ───── HUD ─────
  hudShow(v) {
    this.hud.classList.toggle('hidden', !v);
    if (!v) this.clearTags();
  }
  refreshHud() {
    const p = this.g.profile;
    const kit = kitStats(p);
    const lv = levelInfo(p.xp);
    this.coinsTo(p.coins);
    $('#lvl').textContent = lv.lvl;
    // включены коды — рядом с монетами розовая отметка: улов сейчас вне зачёта (client/cheats.js)
    const cheat = this.g.cheats && this.g.cheats.on.size > 0;
    const purse = $('.purse');
    if (purse.classList.contains('cheat') !== cheat) {
      purse.classList.toggle('cheat', cheat);
      purse.title = cheat ? 'Включены коды: улов вне зачёта — без опыта, рекордов и турниров' : '';
    }
    $('#bagN').textContent = `${p.cooler.length} / ${kit.bagCap}`;
    $('.tally .bag').classList.toggle('full', p.cooler.length >= kit.bagCap);
    const rod = ITEMS[p.equip.rod] || RODS[0];
    // наживка или приманка на крючке и сколько её осталось — в плашке под картой; удочка — отдельным чипом справа
    const tk = p.equip.tackle;
    const n = tackleCount(p, tk);
    $('#baitIcon').src = itemIcon(tk);
    $('#baitN').textContent = n === Infinity ? '∞' : n;
    $('#hotbar').innerHTML = `<div class="slot rodchip sel" data-k="rod"><img src="${itemIcon(rod.id)}" alt=""><b id="rodName">${esc(rod.name)}</b></div>`;
  }
  setCrew(list) {
    const key = JSON.stringify(list.map((p) => [p.id, p.name, p.slot, p.voice, p.muted, p.mode]));
    if (key !== this.crewKey) {
      this.crewKey = key;
      // у каждого своя фигурка и цвет — те же, что над головой в мире и на карте; огонёк горит, когда человек говорит
      const mic = (p) => (p.voice && !p.muted ? ic('mic', 'mic') : ic('micoff', 'mic off'));
      $('#crew').innerHTML = list.filter((p) => !p.me).map((p) => `<div class="crow${p.mode === 'lobby' ? ' away' : ''}" data-id="${p.id}">${markSvg(p.slot, 22)}<b translate="no">${esc(p.name)}</b>${p.mode === 'lobby' ? '<span class="st">в лобби</span>' : ''}<i class="dot"></i>${mic(p)}</div>`).join('');
      $('#onlineN').textContent = this.g.solo ? 'Одиночная рыбалка' : `Команда ${list.length}/${MAX_PLAYERS}`;
      $('.crewbox').classList.toggle('solo', !!this.g.solo);
    }
    for (const p of list) {
      const row = $(`.crow[data-id="${p.id}"]`);
      if (row) row.classList.toggle('talk', !!p.talk);
    }
  }
  setHints(html) {
    if (html === this.hintKey) return;
    this.hintKey = html;
    $('#hints').innerHTML = settings.hints ? html : '';
  }
  toast(text, cls = '', ms = 2600) {
    const t = el('div', 'toast ' + cls, text);
    const box = $('#toasts');
    box.append(t);
    const old = () => [...box.children].filter((c) => !c.classList.contains('keep'));
    while (old().length > 3) old()[0].remove();
    setTimeout(() => t.classList.add('out'), ms);
    setTimeout(() => t.remove(), ms + 450);
  }
  /** Сообщение, которое не гаснет само, с кнопкой (картинка пропала — обновите страницу). */
  sticky(text, btn, act, kind = 'bad') {
    const t = el('div', `toast ${kind} keep`);
    t.append(el('span', '', text));
    if (btn) {
      const b = el('button', 'btn', btn);
      b.addEventListener('click', act);
      t.append(b);
    }
    this.unstick();
    $('#toasts').prepend(t);
  }
  /** Убрать такое сообщение (картинка вернулась). */
  unstick() {
    for (const t of $$('#toasts .keep')) t.remove();
  }
  feed(html, cls = '') {
    const d = el('div', cls, html);
    if (cls === 'chat') d.setAttribute('translate', 'no'); // что написали игроки — как есть (i18n.js)
    const box = $('#feed');
    box.append(d);
    while (box.children.length > 5) box.firstChild.remove();
    setTimeout(() => d.classList.add('out'), 9000);
    setTimeout(() => d.remove(), 9700);
  }
  banner(text, cls = '', ms = 0) {
    const b = $('#banner');
    clearTimeout(this.bannerT);
    if (!text) return b.classList.add('hidden');
    b.className = cls;
    b.textContent = text;
    if (ms) this.bannerT = setTimeout(() => b.classList.add('hidden'), ms);
  }
  alert(text, sub = '') {
    const a = $('#alert');
    a.classList.toggle('hidden', !text);
    if (text) a.innerHTML = `${esc(text)}${sub ? `<small>${sub}</small>` : ''}`;
  }
  prompt(html) {
    const p = $('#prompt');
    if (html === this.promptKey) return;
    this.promptKey = html;
    p.classList.toggle('hidden', !html);
    p.innerHTML = html ? `<div class="hintp gl">${html}</div>` : '';
  }
  /** Погода рядом с часами: значок и название, а в непогоду — ещё и прибавка к клёву. Ясной ночью вместо солнца — месяц. */
  weather(wx) {
    const add = Math.round((wx.bite - 1) * 100);
    const night = this.g.world.night > 0.6;
    // у локации бывает свой утренний туман (над озером он стоит до девятого часа): в ясную погоду так и пишем
    const mist = wx.kind === 'clear' && this.g.world.mistAt(this.g.hours) > 0.12;
    const key = wx.kind + '|' + add + '|' + night + '|' + mist;
    if (key === this.wxKey) return;
    this.wxKey = key;
    $('#wxIc').innerHTML = SVG[mist ? WX_ICON.fog : wx.kind === 'clear' && night ? 'moon' : WX_ICON[wx.kind]];
    $('#wxName').innerHTML = `${mist ? 'Утренний туман' : WEATHER[wx.kind].name}${add > 0 ? `<em>клёв +${add}%</em>` : ''}`;
  }
  /** Задания дня в углу экрана: что осталось и сколько сделано. Над ними — шаг истории локации (этап 51). */
  questTracker() {
    const qs = this.g.profile.quests;
    const box = $('#quests');
    const left = qs ? qs.list.filter((q) => !q.done).length : 0;
    const sl = this.g.story ? this.g.story.hud() : null;
    box.classList.toggle('hidden', !qs && !sl);
    if (!qs && !sl) return;
    const story = sl ? `<div class="qh"><span class="cap">История · ${sl.n}/${sl.of}</span></div><div class="q story">${ic('book')}<span>${esc(sl.goal)}</span><b>${esc(sl.count)}</b></div>` : '';
    const html = story + (qs ? `<div class="qh"><span class="cap">Задания дня</span><kbd class="g">K</kbd>${left ? '' : '<span class="ok">все выполнены</span>'}</div>` +
      qs.list.filter((q) => !q.done).map((q) => `<div class="q">${questImg(q.k)}<span>${esc(questText(q, LOC_ID))}</span><b>${esc(questCount(q))}</b></div>`).join('') : '');
    if (html !== this.questKey) {
      this.questKey = html;
      box.innerHTML = html;
    }
  }
  /** Табло турнира под компасом: отсчёт до старта, время, первые места и своя строка. t = null — убрать. */
  tourHud(t, now = 0, me = 0) {
    const box = $('#tour');
    box.classList.toggle('hidden', !t);
    if (!t) return;
    const name = TOURS[t.kind].name;
    if (now < t.start) {
      box.innerHTML = `<div class="th">${ic('cup')}${t.solo ? 'ЗАПЛЫВ' : 'ТУРНИР'} · ${name}<span class="t">СТАРТ ЧЕРЕЗ ${Math.ceil((t.start - now) / 1000)}</span></div><div class="tn">${esc(TOURS[t.kind].hint)}</div>`;
      return;
    }
    const table = tourTable(t.kind, [...t.scores.values()]);
    const rows = table.filter((r, i) => r.place && (i < 3 || r.id === me));
    let foot = '';
    if (t.solo) {
      const tg = tourTargets(t.kind, t.len, this.g.fishing.kit);
      const unit = t.kind === 'count' ? '' : ' кг';
      foot = `<div class="tn">бронза ${String(tg[0]).replace('.', ',')} · серебро ${String(tg[1]).replace('.', ',')} · золото ${String(tg[2]).replace('.', ',')}${unit}</div>`;
    } else if (!rows.length) foot = '<div class="tn">Пока никто ничего не поймал</div>';
    box.innerHTML = `<div class="th">${ic('cup')}${t.solo ? 'ЗАПЛЫВ' : 'ТУРНИР'} · ${name}<span class="t">${mmss(Math.ceil((t.end - now) / 1000))}</span></div>` +
      rows.map((r) => `<div class="tr ${r.id === me ? 'me' : ''}"><i>${r.place}</i><span>${esc(r.id === me ? 'Вы' : r.name)}</span><b>${tourScoreText(t.kind, r.s)}</b></div>`).join('') + foot;
  }
  chat(open) {
    $('#chat').classList.toggle('hidden', !open);
    if (open) {
      $('#chatIn').value = '';
      $('#chatIn').focus();
    } else $('#chatIn').blur();
    this.chatOpen = open;
  }
  /**
   * Карточка улова оживает: вес и длина «набегают» от нуля, а отметки — новый вид, рекорд, трофей — ставятся штампом
   * одна за другой (сам штамп — в style.css, .bd; здесь его стук).
   */
  cardRun(box, c) {
    cancelAnimationFrame(this.cardRaf);
    clearTimeout(this.cardTo);
    clearTimeout(this.cardEnd);
    if (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const bs = box.querySelectorAll('.wl b');
    const t0 = performance.now();
    const step = (now) => {
      const k = Math.min(1, (now - t0) / 700);
      const e = 1 - (1 - k) ** 3;
      if (bs[0]) bs[0].textContent = fmtW(k < 1 ? c.w * e : c.w);
      if (bs[1]) bs[1].textContent = `${k < 1 ? Math.round(c.len * e) : c.len} см`;
      if (k < 1 && !box.classList.contains('hidden')) this.cardRaf = requestAnimationFrame(step);
    };
    step(t0);
    this.cardRaf = requestAnimationFrame(step);
    // если кадры браузера встали (вкладка в фоне) — итог всё равно будет на месте
    clearTimeout(this.cardEnd);
    this.cardEnd = setTimeout(() => step(t0 + 1000), 800);
    const n = box.querySelectorAll('.badges .bd').length;
    let i = 0;
    const knock = () => {
      if (box.classList.contains('hidden') || i >= n) return;
      this.g.audio.thud(0.35, { vol: 0.45 });
      if (++i < n) this.cardTo = setTimeout(knock, 200);
    };
    if (n) this.cardTo = setTimeout(knock, 620);
  }
  catchCard(d) {
    const box = $('#catch');
    if (!d) {
      cancelAnimationFrame(this.cardRaf);
      clearTimeout(this.cardTo);
      clearTimeout(this.cardEnd);
      return box.classList.add('hidden');
    }
    const c = d.c;
    const f = FISH_BY_ID[c.sp];
    const j = JUNK_BY_ID[c.sp];
    const rar = f ? RARITY[f.rar] : { name: 'Находка', color: '#cbd5e1' };
    const val = fishValue(c, this.g.market());
    const bd = [];
    const jn = this.g.profile.journal[c.sp];
    if (c.cheat) bd.push('<span class="bd pk">ПОД КОДОМ · ВНЕ ЗАЧЁТА</span>'); // ни журнала, ни рекордов (client/cheats.js)
    else if (f && (!jn || jn.n === 0)) bd.push('<span class="bd cy">НОВЫЙ ВИД</span>');
    else if (f && jn && c.w > jn.best) bd.push('<span class="bd gr">ЛИЧНЫЙ РЕКОРД</span>');
    if (c.trophy) bd.push('<span class="bd">ТРОФЕЙ</span>');
    if (c.stalked) bd.push('<span class="bd gr">ВЫСЛЕЖЕНА</span>');
    if (c.help) bd.push(`<span class="bd cy">ПОДСАЧИЛ: ${esc(String(c.help).toUpperCase())}</span>`);
    if (f && this.g.market().hot.includes(c.sp)) bd.push('<span class="bd">В ЦЕНЕ ×1,6</span>');
    box.style.setProperty('--rc', rar.color);
    // кнопки карточки — те же действия, что на клавишах; на телефоне их дублируют кнопки под пальцем, клавиши там не пишем
    const touch = this.g.input.touch.on;
    const key = (a) => (touch ? '' : this.key(a));
    const cb = (cls, k, icon, text, tail = '') => `<div class="cb ${cls}">${k}${icon ? ic(icon) : ''}<span>${text}</span>${tail}</div>`;
    // в нижнем ряду тесно: где есть клавиша, значок не рисуем
    const small = (k, icon, text) => cb('', k, k ? '' : icon, text);
    const card = small(touch || this.g.input.device === 'pad' ? '' : '<kbd class="g">P</kbd>', 'image', 'ОТКРЫТКА');
    // повтор улова с постановочных камер (этап 49, replay.js)
    // на телефоне — кнопка «ПОВТОР» под пальцем (#tRp), на геймпаде — крестовина вниз (этап 64)
    const replay = touch ? '' : small(this.g.input.device === 'pad' ? '<kbd class="g">▼</kbd>' : '<kbd class="g">R</kbd>', 'play', 'ПОВТОР');
    // мелочь — чайкам (этап 56): если рыба подходит и чайки здесь есть (main.js: gullsOk); на геймпаде такой кнопки нет
    const gull = !d.full && this.g.gullsOk && this.g.gullsOk(c) && this.g.input.device !== 'pad' ? small(touch ? '' : '<kbd class="g">G</kbd>', 'fish', 'ЧАЙКАМ') : '';
    box.innerHTML = `<div class="rar">${rar.name}</div><h2>${esc((f || j).name)}</h2>
      <div class="wl"><div><b>${fmtW(c.w)}</b><small>ВЕС</small></div>${c.len ? `<i class="sep"></i><div><b>${c.len} см</b><small>ДЛИНА</small></div>` : ''}</div>
      <div class="badges">${bd.join('')}</div>
      <p>${esc((f || j).desc)}</p>
      <div class="val">${coin(val)}<small>НА РЫНКЕ</small></div>
      <div class="acts">${d.full
        ? `${cb('full', '', 'warn', 'САДОК ПОЛОН')}<div class="row">${small(key('primary'), 'wave', 'ОТПУСТИТЬ')}${card}${replay}</div>`
        : `${cb('pri', key('primary'), 'basket', 'В САДОК', ic('arrow'))}<div class="row">${small(key('release'), 'wave', 'ОТПУСТИТЬ')}${gull}${card}${replay}</div>`}</div>`;
    box.classList.remove('hidden');
    this.cardRun(box, c);
  }
  /** Счётчики вываживания. f — состояние боя или null. */
  fight(f, steer) {
    const box = $('#fight');
    box.classList.toggle('hidden', !f);
    if (!f) {
      this.fNow = null;
      return;
    }
    // «Бог Улова» (client/cheats.js): рыба не сходит, тащим кликами; бой с чудищем ведёт сервер — там как обычно
    const god = this.g.cheats.has('god') && f !== this.g.beastFight;
    // что за бой не меняется — манера рыбы и отметки легенды — пишем один раз, в его начале
    if (this.fNow !== f || this.fGod !== god) {
      this.fNow = f;
      this.fGod = god;
      this.fMode = this.fBoss = this.fHelp = null;
      const S = FIGHT_STYLES[f.style] || FIGHT_STYLES.plain;
      $('#ftip').innerHTML = god ? '<b>БОГ УЛОВА</b>Кликайте: каждый клик подтягивает рыбу, сойти она не может' : f.junk ? '' : `<b>${esc(S.name.toUpperCase())}</b>${esc(S.tip)}`;
      $('#tok').textContent = f.style === 'bulldog' ? 'ВНАТЯГ' : 'НОРМА';
      $('#pbar').classList.toggle('boss', f.bossMax > 0);
      $('#fboss').classList.toggle('on', f.bossMax > 0);
      // у гиганта одно «второе дыхание» — у самого борта (80 %), и друг берёт его багром позже
      $$('#pbar .pm')[0].style.display = f.bossMax === 1 ? 'none' : '';
      $('#pbar .pn').style.left = Math.round(assistAt(f) * 100) + '%';
    }
    // стрелка и полоса двигаются сдвигом и растяжением (transform): страница при этом не пересчитывается
    $('#tptr').style.transform = `translateX(${(clamp(f.T, 0, 1) * 100).toFixed(2)}%)`;
    $('#pfill').style.transform = `scaleX(${clamp(f.p, 0, 1).toFixed(4)})`;
    const pct = Math.round(f.p * 100) + '%';
    if (this.pctShown !== pct) $('#ppct').textContent = this.pctShown = pct;
    // особые зоны шкалы: свеча, залёгшая рыба, тяжеловес — классы меняем только при смене режима
    const air = f.jumpT > 0;
    const mode = (air ? 'air ' : '') + (f.stuck ? 'stuck ' : '') + (f.style === 'bulldog' ? 'bull' : '');
    if (this.fMode !== mode) {
      this.fMode = mode;
      $('#tbar').className = 'tbar ' + mode;
    }
    // друг рядом с подсаком — на полосе пути видно, откуда он возьмёт рыбу
    const help = !!this.g.helperNear;
    if (this.fHelp !== help) $('#pbar').classList.toggle('help', (this.fHelp = help));
    if (f.stuck) $('#tzLiftK').style.transform = `scaleX(${clamp(f.lift / liftNeed(f), 0, 1).toFixed(3)})`;
    if (f.bossMax && this.fBoss !== f.boss) {
      this.fBoss = f.boss;
      const used = f.bossMax - f.boss;
      $('#fboss').innerHTML = Array.from({ length: f.bossMax }, (_, i) => `<i${i < f.boss ? '' : ' class="used"'}></i>`).join('');
      $$('#pbar .pm').forEach((m, i) => m.classList.toggle('used', i < used + (2 - f.bossMax)));
    }
    const st = $('#fstate');
    const run = f.phase === 'run';
    const danger = dangerAt(f);
    let txt = 'РОВНО';
    let cls = '';
    if (f.T > danger) {
      txt = air ? 'ОТПУСТИ!' : 'ОПАСНО!';
      cls = 'bad';
    } else if (air) {
      txt = 'СВЕЧА — ОСЛАБЬ!';
      cls = 'warn';
    } else if (f.T < T_LOW) {
      txt = 'СЛАБИНА!';
      cls = 'warn';
    } else if (f.stuck) {
      txt = 'ЗАЛЕГЛА — ПОДОРВИ!';
      cls = 'warn';
    } else if (f.wrapped) {
      txt = 'ЗА КАМНЯМИ!';
      cls = 'bad';
    } else if (run && f.style === 'snag' && steer !== -f.dir) {
      txt = 'УВОДИ ОТ КАМНЕЙ!';
      cls = 'warn';
    } else if (run) {
      txt = 'РЫВОК!';
      cls = 'warn';
    } else if (f.warned) {
      txt = 'ГОТОВИТСЯ…';
      cls = 'warn';
    } else if (f.style === 'bulldog' && f.T < T_TIGHT) {
      txt = 'ТЯНИ ВНАТЯГ';
    }
    if (god) {
      txt = 'КЛИКАЙ!';
      cls = '';
    }
    if (this.fTxt !== txt) st.textContent = this.fTxt = txt;
    if (st.className !== cls) st.className = cls;
    $('.fpanel').classList.toggle('shake', f.T > danger);
    // куда вести: против рывка
    const need = run ? -f.dir : 0;
    const L = $('#steer .l');
    const Rr = $('#steer .r');
    L.className = 'st l' + (need < 0 ? (steer < 0 ? ' hit' : ' on') : '');
    Rr.className = 'st r' + (need > 0 ? (steer > 0 ? ' hit' : ' on') : '');
  }
  power(v, need) {
    const box = $('#power');
    box.classList.toggle('hidden', v == null);
    if (v == null) return;
    $('#pwfill').style.width = v * 100 + '%';
    $('#pwneed').style.left = clamp(need, 0, 1) * 100 + '%';
  }
  /** Метка «заброс сюда»: экранные координаты и подпись. */
  castMark(m) {
    const e = $('#castMark');
    e.classList.toggle('hidden', !m);
    if (!m) return;
    e.style.transform = `translate(${m.x}px,${m.y}px) translate(-50%,-2.6em)`;
    e.classList.toggle('bad', !m.ok);
    e.classList.toggle('hot', !!m.hot);
    // подпись видна всегда и меняется на ходу: куда упадёт поплавок, добросим ли, есть ли здесь косяк
    const lbl = m.ok ? (m.hot ? 'Косяк рыбы!' : m.clamped ? 'Дальше не добросить' : 'Заброс сюда') : 'Тут не вода';
    const l = e.querySelector('.lbl');
    if (l.textContent !== lbl) l.textContent = lbl;
    const sub = m.ok ? `${m.zone} · ${m.dist.toFixed(0)} м от вас · дно ${m.depth.toFixed(1).replace('.', ',')} м${m.act ? ` · клёв ${'●'.repeat(Math.max(1, Math.round(m.act * 5)))}` : ''}` : '';
    const s = e.querySelector('.sub');
    if (s.textContent !== sub) s.textContent = sub;
    // эхолот-профи: кто здесь сейчас клюёт
    const who = m.ok && m.who ? `Берёт: ${m.who}` : '';
    const w = e.querySelector('.who');
    if (w.textContent !== who) w.textContent = who;
  }
  clock(h) {
    const s = fmtClock(h);
    if (s === this.lastClock) return;
    this.lastClock = s;
    $('#clock').textContent = s;
  }
  /** Лента компаса вверху экрана: стороны света и градусы. В настройках её можно убрать. */
  compass(yaw) {
    const on = !!settings.compass;
    if (on !== this.cmpOn) $('#compass').classList.toggle('hidden', !(this.cmpOn = on));
    if (!on) return;
    const g = this.cmp;
    const W = 760;
    const H = 64;
    const head = (((-yaw * 180) / Math.PI) % 360 + 360) % 360;
    if (Math.abs(head - (this.lastHead ?? -99)) < 0.15) return;
    this.lastHead = head;
    g.clearRect(0, 0, W, H);
    const span = 150;
    g.textAlign = 'center';
    g.lineCap = 'round';
    for (let a = Math.floor((head - span / 2) / 15) * 15; a <= head + span / 2; a += 15) {
      const x = W / 2 + ((a - head) / span) * W;
      const d = ((a % 360) + 360) % 360;
      const fade = clamp(1.25 - Math.abs(a - head) / (span / 2), 0, 1);
      g.globalAlpha = fade;
      g.strokeStyle = '#fff';
      g.fillStyle = '#fff';
      const major = d % 45 === 0;
      g.lineWidth = major ? 4 : 3;
      g.beginPath();
      g.moveTo(x, 20);
      g.lineTo(x, major ? 32 : 29);
      g.stroke();
      const lab = { 0: 'С', 90: 'В', 180: 'Ю', 270: 'З' }[d];
      g.font = lab ? '700 34px "Onest", sans-serif' : '500 19px "Onest", sans-serif';
      g.fillText(lab || String(d), x, lab ? 62 : 56);
    }
    g.globalAlpha = 1;
    g.fillStyle = '#2ef2de';
    g.beginPath();
    g.moveTo(W / 2 - 11, 2);
    g.lineTo(W / 2 + 11, 2);
    g.lineTo(W / 2, 17);
    g.fill();
  }
  /**
   * Мини-карта. view — какой прямоугольник мира на ней: бухта или всё море; boat — где ждёт своя лодка (если мы не в ней);
   * nav — маршрут до цели: { pts: [[x, z], …], len, sail } (sail — по воде, сплошной линией; пешком — пунктиром) или null.
   */
  minimap(me, others, schools, view = MAP_VIEW, boat = null, nav = null, marks = null) {
    const g = this.map;
    const W = 512;
    const H = 276;
    const sea = view !== MAP_VIEW;
    const base = sea ? this.g.seaMap() : this.mapBase;
    if (!base) return;
    g.drawImage(base, 0, 0);
    const X = (x) => ((x - view.x0) / (view.x1 - view.x0)) * W;
    const Z = (z) => ((z - view.z0) / (view.z1 - view.z0)) * H;
    // что за краем карты — прижимается к рамке: видно, в какой оно стороне
    const inX = (v) => Math.max(11, Math.min(W - 11, v));
    const inZ = (v) => Math.max(11, Math.min(H - 11, v));
    const INK = '#12233f';
    if (schools) {
      const k = sea ? 0.7 : 1.1;
      g.fillStyle = 'rgba(18,35,63,.72)';
      for (const s of schools) {
        if (s.on < 0.5) continue;
        g.beginPath();
        g.ellipse(X(s.x), Z(s.z), 7 * k, 4 * k, 0, 0, 7);
        g.fill();
        g.beginPath();
        g.moveTo(X(s.x) + 6 * k, Z(s.z));
        g.lineTo(X(s.x) + 12 * k, Z(s.z) - 4 * k);
        g.lineTo(X(s.x) + 12 * k, Z(s.z) + 4 * k);
        g.fill();
      }
    }
    // маршрут: розовая линия от нас до цели, цель — точка в белом кольце
    if (nav && nav.pts.length > 1) {
      g.lineCap = g.lineJoin = 'round';
      g.beginPath();
      nav.pts.forEach(([x, z], i) => (i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z))));
      if (!nav.sail) g.setLineDash([1, 13]);
      g.strokeStyle = 'rgba(18,35,63,.3)';
      g.lineWidth = 10;
      g.stroke();
      g.strokeStyle = '#ff2e93';
      g.lineWidth = 6;
      g.stroke();
      g.setLineDash([]);
      const [tx, tz] = nav.pts[nav.pts.length - 1];
      g.fillStyle = '#ff2e93';
      g.strokeStyle = '#fff';
      g.lineWidth = 3.5;
      g.beginPath();
      g.arc(inX(X(tx)), inZ(Z(tz)), 8.5, 0, 7);
      g.fill();
      g.stroke();
    }
    const txt = nav ? (nav.len >= 995 ? `${(nav.len / 1000).toFixed(1).replace('.', ',')} км` : `${Math.max(5, Math.round(nav.len / 5) * 5)} м`) : '';
    if (txt !== this.distTxt) {
      this.distTxt = txt;
      const e = $('#mapDist');
      e.textContent = txt;
      e.classList.toggle('hidden', !txt);
    }
    g.strokeStyle = INK;
    g.lineWidth = 2.5;
    if (!sea) {
      // торговец — золотая точка
      g.fillStyle = '#ffd166';
      g.beginPath();
      g.arc(X(MARKET.x - 4), Z(MARKET.z), 6, 0, 7);
      g.fill();
      g.stroke();
      // куда можно доплыть: причалы и корабль за краем карты — белые стрелки у рамки
      for (const m of [...MOORINGS, ...(HAS.wreck ? [WRECK] : [])]) {
        const mx = X(m.x);
        const mz = Z(m.z);
        if (mx > 0 && mx < W && mz > 0 && mz < H) continue;
        const a = Math.atan2(mz - H / 2, mx - W / 2);
        g.save();
        g.translate(inX(mx), inZ(mz));
        g.rotate(a);
        g.fillStyle = '#fff';
        g.beginPath();
        g.moveTo(9, 0);
        g.lineTo(-6, -7);
        g.lineTo(-6, 7);
        g.closePath();
        g.stroke();
        g.fill();
        g.restore();
      }
    }
    if (boat) {
      // своя лодка ждёт у причала
      g.save();
      g.translate(X(boat.x), Z(boat.z));
      g.rotate(-boat.yaw);
      g.fillStyle = '#fff';
      g.lineWidth = 2;
      g.beginPath();
      g.ellipse(0, 0, sea ? 3.4 : 4.4, sea ? 6.5 : 9, 0, 0, 7);
      g.fill();
      g.stroke();
      g.restore();
    }
    const shape = (x, y, m, r) => {
      g.fillStyle = m.color;
      g.strokeStyle = INK;
      g.lineWidth = 3;
      g.beginPath();
      if (m.shape === 'tri') {
        g.moveTo(x, y - r);
        g.lineTo(x + r, y + r * 0.8);
        g.lineTo(x - r, y + r * 0.8);
      } else if (m.shape === 'diamond') {
        g.moveTo(x, y - r);
        g.lineTo(x + r, y);
        g.lineTo(x, y + r);
        g.lineTo(x - r, y);
      } else if (m.shape === 'circle') g.arc(x, y, r * 0.9, 0, 7);
      else g.rect(x - r * 0.8, y - r * 0.8, r * 1.6, r * 1.6);
      g.closePath();
      g.stroke();
      g.fill();
    };
    // этап 63: крест клада (красный), бутылка у причала, «на помощь!» — рыбак со сломанным веслом, его дом — куда тянуть
    if (marks)
      for (const m of marks) {
        const x = inX(X(m.x));
        const y = inZ(Z(m.z));
        g.lineCap = 'round';
        if (m.kind === 'x') {
          g.strokeStyle = '#fff';
          g.lineWidth = 9;
          g.beginPath();
          g.moveTo(x - 9, y - 9);
          g.lineTo(x + 9, y + 9);
          g.moveTo(x + 9, y - 9);
          g.lineTo(x - 9, y + 9);
          g.stroke();
          g.strokeStyle = '#d4231a';
          g.lineWidth = 5;
          g.stroke();
        } else if (m.kind === 'bottle') {
          g.fillStyle = '#3e8a5a';
          g.strokeStyle = '#fff';
          g.lineWidth = 2.5;
          g.beginPath();
          g.ellipse(x, y, 4.5, 9, 0.6, 0, 7);
          g.fill();
          g.stroke();
        } else {
          g.fillStyle = m.kind === 'help' ? '#ff8a1a' : '#ffd166';
          g.strokeStyle = INK;
          g.lineWidth = 3;
          g.beginPath();
          g.arc(x, y, 10, 0, 7);
          g.fill();
          g.stroke();
          g.fillStyle = INK;
          g.font = 'bold 15px sans-serif';
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillText(m.kind === 'help' ? '!' : '⌂', x, y + 1);
        }
      }
    for (const o of others) shape(inX(X(o.x)), inZ(Z(o.z)), MARKS[o.slot % 8], sea ? 11 : 12.5);
    // я — белая стрелка в тёмном круге, смотрит туда же, куда я
    g.save();
    g.translate(inX(X(me.x)), inZ(Z(me.z)));
    g.fillStyle = INK;
    g.beginPath();
    g.arc(0, 0, 16.5, 0, 7);
    g.fill();
    g.rotate(-me.yaw);
    g.fillStyle = '#fff';
    g.beginPath();
    g.moveTo(0, -11);
    g.lineTo(8, 8);
    g.lineTo(0, 3.8);
    g.lineTo(-8, 8);
    g.closePath();
    g.fill();
    g.restore();
  }
  /** Метки над головами друзей — фигурка и имя: [{id, x, y, name, slot, talk, say, vis, far}]; у далёких — только фигурка. */
  setTags(list) {
    const box = $('#tags');
    const seen = new Set();
    for (const t of list) {
      seen.add(t.id);
      let e = this.tags.get(t.id);
      if (!e) {
        e = el('div', 'tag');
        box.append(e);
        this.tags.set(t.id, e);
      }
      const key = t.name + '|' + t.slot + '|' + (t.say || '');
      if (e.dataset.k !== key) {
        e.dataset.k = key;
        // этап 46: у жителей (дед Матвей) — без фигурки игрока, только имя
        e.innerHTML = `${t.say ? `<div class="say"${t.raw ? ' translate="no"' : ''}>${t.say}</div>` : ''}<div class="nm${t.npc ? ' npc' : ''}">${t.npc ? '' : markSvg(t.slot, 30, true)}<span${t.npc ? '' : ' translate="no"'}>${esc(t.name)}</span></div>`;
      }
      e.style.display = t.vis ? '' : 'none';
      e.classList.toggle('npc', !!t.npc); // житель, а не игрок (этап 46)
      e.classList.toggle('pet', !!t.pet); // сердечко над собакой, которую гладят (этап 56)
      e.style.transform = `translate(${t.x.toFixed(1)}px,${t.y.toFixed(1)}px) translate(-50%,-100%) scale(${t.scale.toFixed(2)})`;
      e.classList.toggle('talk', !!t.talk);
      e.classList.toggle('far', !!t.far);
    }
    for (const [id, e] of this.tags) if (!seen.has(id)) {
      e.remove();
      this.tags.delete(id);
    }
  }
  clearTags() {
    for (const e of this.tags.values()) e.remove();
    this.tags.clear();
  }
  setPlates(list) {
    const box = $('#plates');
    const seen = new Set();
    for (const t of list) {
      seen.add(t.id);
      let e = this.plates.get(t.id);
      if (!e) {
        e = el('div', 'plate');
        box.append(e);
        this.plates.set(t.id, e);
      }
      const key = [t.name, t.slot, t.host, t.me, t.mode].join('|');
      if (e.dataset.k !== key) {
        e.dataset.k = key;
        e.style.borderLeftColor = MARKS[t.slot % 8].color;
        e.innerHTML = `<div class="n">${t.me ? ic('crown') : markSvg(t.slot, 20)}${t.me ? 'ТЫ' : esc(t.name)}${t.host ? '<span class="host">ХОЗЯИН</span>' : ''}</div><div class="s ${t.mode === 'world' ? 'fish' : ''}">${t.mode === 'world' ? ic('bag') + 'РЫБАЧИТ' : ic('check') + 'ГОТОВ'}</div>`;
      }
      e.style.transform = `translate(${t.x.toFixed(1)}px,${t.y.toFixed(1)}px) translate(-50%,0)`;
      e.classList.toggle('talk', !!t.talk);
    }
    for (const [id, e] of this.plates) if (!seen.has(id)) {
      e.remove();
      this.plates.delete(id);
    }
  }

  // ───── экраны ─────
  hideScreen() {
    this.screen.innerHTML = '';
    this.panel = null;
    this.view = null;
    this.shown = null;
  }
  /** Экран сменился (а не перерисовался) — панели всплывают: на полсекунды ставим класс enter (см. стили). key — что показываем. */
  enter(key) {
    if (key === this.shown) return;
    this.shown = key;
    const s = this.screen;
    s.classList.remove('enter');
    void s.offsetWidth; // чтобы движение началось заново
    s.classList.add('enter');
    clearTimeout(this.enterT);
    this.enterT = setTimeout(() => s.classList.remove('enter'), 520);
  }
  showTitle(err = '') {
    this.view = 'title';
    this.panel = null;
    this.enter('title');
    const p = this.g.profile;
    const code = this.g.urlCode || '';
    const go = (a, text, cls = 'pri') => `<button class="btn ${cls}" data-a="${a}"><span>${text}</span>${cls === 'pri' ? ic('arrow') : ''}</button>`;
    // где рыбачим: карточки локаций. Выбор действует на «создать комнату» и «в одиночку»; по коду комната сама
    // знает свою локацию. Закрытая локация видна, но открыть рыбалку на ней нельзя, пока не дорос уровень.
    if (!this.pickLoc) this.pickLoc = LOC_ID;
    const lvl = levelInfo(p.xp).lvl;
    const locs = this.g.offline ? '' : `<label>Где рыбачим</label><div class="locs${LOCATIONS.length > 4 ? ' many' : ''}${LOCATIONS.length > 6 ? ' lots' : ''}">${LOCATIONS.map((l) => {
      const lock = lvl < l.level;
      const st = mastery(p, l.id).stars; // звёзды мастерства — на карточке, если уже есть хоть одна
      return `<button class="loc${l.id === this.pickLoc ? ' on' : ''}${lock ? ' lock' : ''}" data-a="loc" data-id="${l.id}" title="${esc(l.about)}"><img src="${imgUrl(l.img)}" alt="">${lock ? `<em class="lk">${ic('lock')}С ${l.level} УРОВНЯ</em>` : st ? `<em class="lk st">${'★'.repeat(st)}</em>` : ''}<b>${esc(l.name)}</b><i>${esc(l.sub)}</i></button>`;
    }).join('')}</div>`;
    this.screen.innerHTML = `<div class="title">
      ${LOGO}
      <div class="tcard">
        <div class="tca">
        <label for="nm">Как вас зовут</label>
        <input class="in" id="nm" maxlength="16" placeholder="Имя" value="${esc(p.name || '')}" autocomplete="off">
        <div class="err" id="terr">${esc(err)}</div>
        ${locs}
        </div><div class="tcb">
        ${this.g.offline ? `${go('solo', 'НАЧАТЬ РЫБАЛКУ')}
        <div class="note">Пробная версия для одного. Комнаты для друзей и голосовой чат работают в полной игре на сервере.</div>` : `${code ? go('join', `ВОЙТИ В КОМНАТУ ${esc(code)}`) : go('create', 'СОЗДАТЬ КОМНАТУ ДЛЯ ДРУЗЕЙ')}
        <div class="row"><input class="in code" id="code" maxlength="4" placeholder="КОД" value="${esc(code)}" autocomplete="off">${go('joincode', 'ВОЙТИ ПО КОДУ', 'cy')}</div>
        <div class="or">или</div>
        ${go('solo', 'РЫБАЧИТЬ В ОДИНОЧКУ', 'ghost')}`}
        </div>
      </div>
      <div class="tnote${this.g.serverUp === false ? '' : ' hidden'}" id="srvNote">Сервер просыпается — комнаты заработают через минуту. В одиночку можно рыбачить уже сейчас.</div>
      <div class="tfoot">${this.g.offline ? 'Прогресс хранится в этом браузере' : `Голосовой чат включается в комнате · <span id="saveNote">${this.saveNote()}</span>`}<br><a data-a="help">Как играть</a>${this.g.offline ? '' : ' · <a data-a="open" data-p="top">Рекорды</a>'} · <a data-a="settings">Настройки</a> · <a data-a="lang" translate="no">${LANG === 'en' ? 'Русский' : 'English'}</a></div>
    </div>`;
    setTimeout(() => {
      const n = $('#nm');
      if (n && !n.value) n.focus();
    }, 50);
  }
  /** Одна строка на заставке: где сейчас лежит прогресс. */
  saveNote() {
    const st = this.g.cloud.state;
    if (st === 'clash') return '<a data-a="open" data-p="save" class="warnlink">сохранения разошлись — выберите, какое оставить</a>';
    if (st === 'ok' || st === 'pending') return 'прогресс хранится в браузере и на сервере';
    return 'прогресс хранится в этом браузере';
  }
  /** Лобби: вверху логотип, разделы и монеты; справа карточка места с видом сверху; внизу слева — игрок и его команда. */
  showLobby() {
    this.view = 'lobby';
    this.panel = null;
    this.enter('lobby');
    const g = this.g;
    const p = g.profile;
    const crew = g.roster();
    const n = crew.length;
    const word = (k) => (k % 10 === 1 && k % 100 !== 11 ? 'РЫБАК ГОТОВ' : k % 10 >= 2 && k % 10 <= 4 && (k % 100 < 10 || k % 100 >= 20) ? 'РЫБАКА ГОТОВЫ' : 'РЫБАКОВ ГОТОВЫ');
    const v = g.voiceState();
    const lv = levelInfo(p.xp);
    const left = p.quests ? p.quests.list.filter((q) => !q.done).length : 0;
    const tab = (panel, name, extra = '') => `<button class="tab" data-a="open" data-p="${panel}">${name}${extra}</button>`;
    const round = (panel, icon, title) => `<button class="rbtn" data-a="open" data-p="${panel}" title="${title}" aria-label="${title}">${ic(icon)}</button>`;
    const friend = (r) => `<div class="ava sm${r.mode === 'world' ? ' away' : ''}" title="${esc(r.name)}${r.mode === 'world' ? ' — уже рыбачит' : ''}"><img src="${faceIcon(r.look)}" alt="${esc(r.name)}"></div>`;
    this.screen.innerHTML = `
      <div class="lob-top">${LOGO}<span class="sp"></span>
        <div class="nav"><button class="tab on" data-a="lobby">ИГРА</button>${tab('tackle', 'СНАСТИ')}${tab('editor', 'ПЕРСОНАЖ')}${tab('journal', 'ЖУРНАЛ')}${tab('quests', 'ЗАДАНИЯ', left ? `<em class="dot">${left}</em>` : '')}</div>
        <span class="sp"></span><div class="coinbox">${coin(p.coins)}</div></div>
      <div class="lcard">
        <h2>${ic('pin')}${PLACE.name}</h2>
        <div class="mode">СВОБОДНАЯ РЫБАЛКА</div>
        <div class="shotbox" style="--px:${PLACE.pin[0]}%;--py:${PLACE.pin[1]}%"><img class="shot" src="${imgUrl(PLACE.img)}" alt="${PLACE.name}: вид сверху"><i class="ring"></i>${ic('pin', 'pinm')}</div>
        ${g.solo ? '' : `<div class="ready">${ic('users')}${n} ${word(n)}</div>`}
        <button class="btn pri big" data-a="start"><span>НАЧАТЬ РЫБАЛКУ</span>${ic('arrow')}</button>
        ${g.solo ? '' : `<div class="sub"><button class="btn ${v.on && !v.muted ? 'cy' : 'ghost'}" data-a="voice">${ic(v.on && !v.muted ? 'mic' : 'micoff')}<span>${v.joining ? 'ПОДКЛЮЧАЮ…' : v.on ? (v.muted ? 'МИКРОФОН ВЫКЛ' : 'ГОЛОС ВКЛЮЧЁН') : 'ВКЛЮЧИТЬ ГОЛОС'}</span></button></div>
        <div class="hint">${v.on ? 'Друзья вас слышат. Клавиша M — выключить и включить микрофон.' : 'Нажмите «Включить голос» и разрешите микрофон — будете слышать друг друга прямо в игре.'}</div>`}
      </div>
      <div class="lob-bl">
        <div class="mechip"><div class="ava"><img src="${faceIcon(p.look)}" alt=""><i class="on"></i>${rankImg(lv.title)}</div><div><div class="nm">${esc(p.name || 'Рыбак')}</div><div class="lv">Уровень ${lv.lvl} · ${esc(lv.title)}<div class="pbar"><i style="width:${Math.round((lv.cur / lv.need) * 100)}%"></i></div></div></div></div>
        ${g.solo ? '' : `<div class="crewrow">${crew.filter((r) => !r.me).map(friend).join('')}<button class="plus" data-a="copy" title="Позвать друзей — скопировать ссылку" aria-label="Позвать друзей">+</button><button class="codepill" data-a="copy" title="Скопировать ссылку для друзей">${ic('link')}<span>КОД ${esc(g.code)}</span><i class="sep"></i><span>${n}/${MAX_PLAYERS}</span></button></div>`}
      </div>
      <div class="lob-br">${g.offline ? '' : round('top', 'cup', LOC.say.top)}${round('help', 'help', 'Как играть')}${round('settings', 'gear', 'Настройки')}<button class="btn sm ghost" data-a="leave"><kbd class="b">ESC</kbd><span>${g.solo ? 'В МЕНЮ' : 'ВЫЙТИ ИЗ КОМНАТЫ'}</span></button></div>`;
  }

  openPanel(name, opts = {}) {
    const prev = this.panel;
    this.stopCapture();
    if (name !== 'sell') this.closeCheat();
    this.panel = name;
    this.popts = opts;
    this.enter('p:' + name);
    if (this.g.story && this.g.story.card) this.g.story.hide(); // строка жителя (этап 51) не лезет поверх панели
    if (name === 'tackle' || name === 'shop') {
      this.tk = this.tk || { cat: 'rod', sel: null };
      this.tk.shop = name === 'shop';
      this.renderTackle();
    } else if (name === 'sell') this.renderSell();
    else if (name === 'journal') this.renderJournal();
    else if (name === 'editor') this.renderEditor(true);
    else if (name === 'settings') this.renderSettings();
    else if (name === 'keys') this.renderKeys();
    else if (name === 'pause') this.renderPause();
    else if (name === 'help') this.renderHelp();
    else if (name === 'quests') this.renderQuests();
    else if (name === 'tour') this.renderTour();
    else if (name === 'bench') this.renderBench();
    else if (name === 'card') this.renderCard();
    else if (name === 'top') this.openTop();
    else if (name === 'save') this.renderSave();
    else if (name === 'inspect') this.renderInspect();
    else if (name === 'kitchen') this.renderKitchen();
    else if (name === 'phone') this.renderPhone();
    else if (name === 'domino') this.renderDomino();
    else if (name === 'voyage') this.renderVoyage();
    else if (name === 'note') this.renderNote();
    else if (name === 'home') {
      if (opts.tab) this.homeTab = opts.tab;
      this.bl = null;
      this.renderHome();
    }
    this.g.onPanel(name, prev);
  }
  /**
   * Коды (client/cheats.js): десять нажатий подряд на «ТОРГОВЕЦ» на рынке (не дольше полутора секунд между
   * нажатиями) открывают окошко ввода. Шесть цифр — и код срабатывает: включает свою хитрость или, если уже
   * включена, выключает.
   */
  vendorTap() {
    const now = performance.now();
    this.taps = now - (this.tapAt || 0) < 1500 ? (this.taps || 0) + 1 : 1;
    this.tapAt = now;
    if (this.taps >= 10) {
      this.taps = 0;
      this.cheatBox();
    }
  }
  cheatBox() {
    const g = this.g;
    let box = $('#cheat');
    if (!box) {
      box = document.createElement('div');
      box.id = 'cheat';
      box.setAttribute('role', 'dialog');
      box.setAttribute('aria-label', 'Ввод кода');
      box.innerHTML = `<div class="ch-h"><b>КОД</b><span class="sp"></span><button class="xbtn" data-c="x" aria-label="Закрыть">×</button></div>
        <input id="cheatIn" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="off" spellcheck="false" placeholder="······" aria-label="Шесть цифр">
        <div class="ch-msg" aria-live="polite"></div><div class="ch-on"></div>`;
      $('#ui').appendChild(box);
      const inp = box.querySelector('#cheatIn');
      const msg = box.querySelector('.ch-msg');
      const submit = () => {
        const code = inp.value;
        inp.value = '';
        if (code.length !== 6) return;
        const r = g.cheats.enter(code);
        box.classList.remove('bad', 'ok');
        void box.offsetWidth; // перезапуск встряски
        if (!r.ok) {
          box.classList.add('bad');
          msg.textContent = 'Такого кода нет';
          g.audio.error();
        } else {
          box.classList.add('ok');
          msg.innerHTML = r.on ? `<b>«${esc(r.name)}»</b> включён: ${esc(r.about)}` : `<b>«${esc(r.name)}»</b> выключен`;
          g.audio.ui();
          g.fishing.whoKey = null; // эхолот-профи пересчитает, кто клюёт
          this.rerender(); // монеты в шапке рынка
          this.refreshHud(); // и на экране игры
        }
        this.cheatList();
      };
      inp.addEventListener('input', () => {
        inp.value = inp.value.replace(/\D/g, '').slice(0, 6);
        if (inp.value.length === 6) submit();
      });
      inp.addEventListener('keydown', (e) => {
        if (e.code === 'Escape') {
          e.stopPropagation(); // Esc закрывает только окошко, рынок остаётся
          this.closeCheat();
        } else if (e.code === 'Enter' || e.code === 'NumpadEnter') {
          e.stopPropagation();
          submit();
        }
      });
      box.querySelector('[data-c="x"]').addEventListener('click', () => this.closeCheat());
    }
    box.classList.remove('bad', 'ok');
    box.querySelector('.ch-msg').textContent = 'Шесть цифр. Коды действуют, пока не выйдете из игры';
    this.cheatList();
    box.querySelector('#cheatIn').focus();
  }
  cheatList() {
    const box = $('#cheat');
    if (!box) return;
    const on = this.g.cheats.list();
    box.querySelector('.ch-on').innerHTML = on.length ? `Включены: ${on.map((n) => `<em>${esc(n)}</em>`).join('')}<span class="ch-note">Пока включён хоть один код, улов вне зачёта: без опыта, рекордов, заданий и турниров</span>` : '';
  }
  closeCheat() {
    const box = $('#cheat');
    if (box) box.remove();
  }
  closePanel() {
    if (!this.panel) return;
    this.stopCapture();
    this.closeCheat();
    const was = this.panel;
    this.panel = null;
    this.g.onPanel(null, was);
  }
  footKeys(act) {
    return `<span class="sp"></span><div class="keys">${act ? `<span>${this.key('use')} ${act}</span>` : ''}<span>${this.key('esc')} НАЗАД</span></div>`;
  }
  /** Шапка панели: заголовок с росчерком, монеты и крестик; extra — кнопка рядом с заголовком. */
  panelHead(title, extra = '') {
    return `<div class="ptitle"><h1>${title}</h1>${extra}<span class="sp"></span><div class="coinbox">${coin(this.g.profile.coins)}</div><button class="xbtn" data-a="close" aria-label="Закрыть">×</button></div>`;
  }

  renderTackle() {
    const p = this.g.profile;
    const t = this.tk;
    const cat = CATS.find((c) => c.key === t.cat) || CATS[0];
    if (!t.sel || !cat.items.some((i) => i.id === t.sel)) t.sel = (cat.items.find((i) => p.equip[cat.slot] === i.id) || cat.items[0]).id;
    const it = ITEMS[t.sel];
    const tiles = cat.items.map((i) => {
      const own = owns(p, i.id);
      const eq = i.cat !== 'extra' && p.equip[ITEMS[i.id].slot] === i.id;
      const cnt = ITEMS[i.id].count ? tackleCount(p, i.id) : 0;
      let tag = '';
      if (eq) tag = `<span class="tg">${ic('check')}ВЫБРАНО</span>`;
      if (ITEMS[i.id].count && cnt > 0) tag += `<span class="tg cnt">${cnt === Infinity ? '∞' : '×' + cnt}</span>`;
      else if (!own) tag += `<span class="tg price">${coin(priceOf(i.id))}</span>`;
      else if (i.cat === 'extra' || (own && !eq && !ITEMS[i.id].slot)) tag += `<span class="tg">${ic('check')}ЕСТЬ</span>`;
      return `<div class="tile ${i.id === t.sel ? 'sel' : ''} ${own ? '' : 'lock'}" data-a="pick" data-id="${i.id}">${tag}<img src="${itemIcon(i.id)}" alt=""><div class="nm">${esc(i.name)}</div></div>`;
    }).join('');
    const kit = kitStats(p);
    const left = tackleCount(p, p.equip.tackle);
    this.screen.innerHTML = `<div class="dim"></div><div class="panel">
      ${this.panelHead(t.shop ? 'МАГАЗИН' : 'СНАСТИ', t.shop ? `<button class="btn sm cy" data-a="open" data-p="sell">${ic('fish')}<span>ПРОДАТЬ УЛОВ</span></button>` : '')}
      <div class="tabs2${CATS.length > 8 ? ' tight' : ''}">${CATS.map((c) => `<button class="tab ${c.key === cat.key ? 'on' : ''}" data-a="cat" data-id="${c.key}">${ic(CAT_ICON[c.key])}${c.name}</button>`).join('')}</div>
      <div class="grid${cat.items.length > 9 ? ' g4' : ''}">${tiles}</div>
      <div class="detail">${this.itemDetail(it)}</div>
      <div class="loadout"><span class="hd">ТЕКУЩИЙ НАБОР</span>
        <div class="it"><img src="${itemIcon(p.equip.rod)}" alt="">${esc(ITEMS[p.equip.rod].name)}</div>
        <div class="it"><img src="${itemIcon(p.equip.tackle)}" alt="">${esc(ITEMS[p.equip.tackle].name)} <span class="y">${left === Infinity ? '∞' : '×' + left}</span></div>
        <div class="it">Заброс <span class="y">${kit.cast} м</span></div><div class="it">Леска <span class="y">${kit.lineKg.toFixed(1).replace('.', ',')} кг</span></div><div class="it">Садок <span class="y">${p.cooler.length}/${kit.bagCap}</span></div>
        ${this.footKeys(this.actionOf(it).label)}</div></div>`;
    // выбранная снасть всегда на виду: в длинном разделе плитки прокручиваются
    const cur = this.screen.querySelector('.grid .tile.sel');
    if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: 'nearest' });
    if (this.g.tut) this.g.tut.mark(this.screen); // первая рыбалка: что здесь нажать
  }
  actionOf(it) {
    const p = this.g.profile;
    const own = owns(p, it.id);
    const eq = it.slot && p.equip[it.slot] === it.id;
    const price = priceOf(it.id);
    if (it.count) {
      if (this.tk.shop && it.id !== 'bread') return { a: 'buy', label: `КУПИТЬ ${it.cat === 'tackle' ? '×' + it.pack : ''} ЗА ${fmtCoins(price)}`, dis: p.coins < price, also: own && !eq ? 'equip' : null };
      if (own && !eq) return { a: 'equip', label: 'ВЗЯТЬ' };
      return { a: null, label: '' };
    }
    if (own) return eq || !it.slot ? { a: null, label: '' } : { a: 'equip', label: 'ВЗЯТЬ' };
    if (this.tk.shop) return { a: 'buy', label: `КУПИТЬ ЗА ${fmtCoins(price)}`, dis: p.coins < price };
    return { a: null, label: '' };
  }
  /** Карточка выбранной снасти: картинка, название с росчерком, что она даёт, и что с ней можно сделать. */
  itemDetail(it, { withPic = true } = {}) {
    const p = this.g.profile;
    const own = owns(p, it.id);
    const eq = it.slot && p.equip[it.slot] === it.id;
    const act = this.actionOf(it);
    let body = '';
    if (it.cat === 'rod') {
      const b = rodBars(it);
      const row = (name, v, txt) => `<div class="stat"><span>${name}<em>${txt}</em></span><div class="bar"><i style="width:${Math.round(clamp(v, 0.04, 1) * 100)}%"></i></div></div>`;
      const perks = rodPerks(it);
      // особенности дорогих удочек — плашками под полосками (полный текст — по наведению)
      body = `<div class="stats">${row('Дальность', b.cast, it.cast + ' м')}${row('Прочность', b.line, String(it.line).replace('.', ',') + ' кг')}${row('Скорость', b.reel, '×' + it.reel.toFixed(2).replace('.', ','))}</div>${perks.length ? `<div class="chips perks">${perks.map((k) => `<span class="chipf pk" title="${esc(k.text)}">${esc(k.short)}</span>`).join('')}</div>` : ''}`;
    } else {
      const fx = [];
      let chips = '';
      if (it.cat === 'tackle' || it.cat === 'lure') {
        // кто на это клюёт — плашками с рыбкой
        const likes = FISH.filter((f) => (it.cat === 'lure' ? f.lure >= 1.2 : (f.baits[it.id] || 0) >= 1.25)).sort((a, b) => b.rar - a.rar).slice(0, it.cat === 'lure' ? 4 : 6);
        if (likes.length) chips = `<div class="chips">${likes.map((f) => `<span class="chipf">${ic('fish')}${esc(f.name)}</span>`).join('')}</div>`;
        if (it.rare > 1) fx.push(`Редкая рыба клюёт охотнее: ×${String(it.rare).replace('.', ',')}`);
        if (it.size > 1) fx.push('Рыба попадается крупнее');
        if (it.cat === 'lure') fx.push('Не расходуется, но теряется при обрыве лески', 'Ведите подмоткой: после заброса держите кнопку');
        else if (it.id !== 'bread') fx.push('Расходуется при каждой поклёвке');
      }
      if (it.cat === 'bag') fx.push(`Вместимость: ${it.cap} рыб`);
      // приманка для чудища: вместо рыбок — открытка самого существа
      if (it.beast && beastArt(it.beast)) chips = `<img class="bart" src="${beastArt(it.beast)}" alt="">`;
      body = `<div class="more">${chips}${fx.length ? `<ul class="fx">${fx.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>` : ''}</div>`;
    }
    const price = (note = '') => `<div class="price">${coin(priceOf(it.id))}${note ? `<small>${note}</small>` : ''}</div>`;
    let actHtml = '';
    if (act.a === 'buy') {
      actHtml = `${price(it.cat === 'tackle' ? `ЗА ${it.pack} ШТ.` : '')}<button class="btn pri" data-a="buy" data-id="${it.id}" ${act.dis ? 'disabled' : ''}><span>КУПИТЬ</span>${ic('arrow')}</button>${act.also ? `<button class="btn cy" data-a="equip" data-id="${it.id}"><span>ВЗЯТЬ</span></button>` : ''}${act.dis ? `<small class="need">Не хватает ${fmtCoins(priceOf(it.id) - p.coins)} монет — продайте улов</small>` : ''}`;
    } else if (act.a === 'equip') actHtml = `<button class="btn pri" data-a="equip" data-id="${it.id}"><span>ВЗЯТЬ</span>${ic('arrow')}</button>`;
    else if (eq) actHtml = `<div class="state">${ic('check')}ВЫБРАНО</div>`;
    else if (own) actHtml = `<div class="state">${ic('check')}КУПЛЕНО</div>`;
    else actHtml = `${price('НА РЫНКЕ')}<div class="note">Купить можно в лавке у берега —<br>под полосатым навесом.</div>`;
    // длинное название («Морской мультипликатор») — шрифтом помельче, иначе не помещается в карточку
    const long = it.name.length > 15 ? ' class="xl"' : it.name.length > 10 ? ' class="lg"' : '';
    // витрина: вещь плавно покачивается, по ней пробегает блик (маска — сама картинка), под ней — пятно света
    const pic = itemIcon(it.id);
    // «В 3D» — та же вещь крупно перед глазами, её можно покрутить (inspect.js)
    const show = withPic ? `<div class="show${it.cat === 'rod' ? ' rodpic' : ''}" style="--pic:url('${pic}')"><img class="big" src="${pic}" alt=""><button class="btn sm cy see3d" data-a="see3d" data-id="${it.id}" title="Покрутить в 3D">${ic('cube')}<span>В 3D</span></button></div>` : '';
    return `${show}<h2${long}>${esc(it.name)}</h2><p class="desc">${esc(it.desc)}</p>${body}<div class="act">${actHtml}</div>`;
  }
  /**
   * «Витрина в 3D»: вещь (popts.id) — крупно слева (рисует inspect.js поверх кадра), справа — её карточка с ценой;
   * ← → — соседние вещи того же раздела, потянуть — повернуть. popts.back — в какое окно вернуться (рынок).
   */
  renderInspect() {
    const o = this.popts;
    const it = ITEMS[o.id];
    if (!it) return this.closePanel();
    this.tk = this.tk || { cat: 'rod', sel: null };
    this.tk.shop = o.back !== 'tackle'; // в лавке и из окна рынка — можно купить; из своих снастей — только посмотреть
    const cat = CATS.find((c) => c.key === it.cat) || CATS[0];
    const list = cat.items.map((i) => i.id);
    const n = list.indexOf(it.id);
    this.ins = { list, n };
    this.inspAt = performance.now();
    const act = this.actionOf(it);
    this.screen.innerHTML = `<div class="dim clear idim"></div><div class="ispin" aria-hidden="true"></div>
      <div class="itop"><span class="icat">${ic(CAT_ICON[cat.key])}${esc(cat.name.toUpperCase())}<em>${n + 1} / ${list.length}</em></span><span class="sp"></span><div class="coinbox">${coin(this.g.profile.coins)}</div><button class="xbtn" data-a="iback" aria-label="Назад">×</button></div>
      <button class="inav prev" data-a="iprev" aria-label="Предыдущая вещь"><span>‹</span></button><button class="inav next" data-a="inext" aria-label="Следующая вещь"><span>›</span></button>
      <div class="detail icard">${this.itemDetail(it, { withPic: false })}</div>
      <div class="ifoot">${act.label ? `<span>${this.key('use')} ${act.label}</span>` : ''}<span><kbd>←</kbd><kbd>→</kbd> СОСЕДНЯЯ ВЕЩЬ</span><span>ПОТЯНИТЕ — ПОВЕРНУТЬ</span><span>${this.key('esc')} НАЗАД</span></div>`;
    // крутить вещь: мышью или пальцем по свободной части экрана
    const pad = this.screen.querySelector('.ispin');
    let last = null;
    pad.addEventListener('pointerdown', (e) => {
      last = [e.clientX, e.clientY];
      pad.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    pad.addEventListener('pointermove', (e) => {
      if (!last) return;
      this.g.inspect.drag(e.clientX - last[0], e.clientY - last[1]);
      last = [e.clientX, e.clientY];
    });
    const up = () => (last = null);
    pad.addEventListener('pointerup', up);
    pad.addEventListener('pointercancel', up);
  }
  /** Соседняя вещь в «витрине в 3D»: d = −1 / +1. */
  inspectStep(d) {
    if (this.panel !== 'inspect' || !this.ins) return;
    const { list, n } = this.ins;
    const id = list[(n + d + list.length) % list.length];
    this.popts.id = id;
    this.g.audio.tick();
    this.g.inspect.open(id, this.g.profile);
    this.renderInspect();
  }
  /** Из «витрины в 3D» — назад: в окно рынка (на ту же вещь) или в игру. */
  inspectBack() {
    const o = this.popts || {};
    if (o.back === 'shop' || o.back === 'tackle') {
      const it = ITEMS[o.id];
      this.tk = { cat: it ? it.cat : 'rod', sel: o.id, shop: o.back === 'shop' };
      return this.openPanel(o.back);
    }
    this.closePanel();
  }

  renderSell() {
    const g = this.g;
    const p = g.profile;
    const m = g.market();
    const kit = kitStats(p);
    const tiles = p.cooler.map((c, i) => {
      const f = FISH_BY_ID[c.sp];
      const v = fishValue(c, m);
      const k = f ? m.mult[c.sp] : 1;
      return `<div class="tile" data-a="sell1" data-id="${i}" title="Продать"><span class="pr ${k >= 1.15 ? 'up' : k <= 0.92 ? 'dn' : ''}">${coin(v)}</span>${c.cheat ? '<span class="tg cheat" title="Поймано под кодом: продаётся, но в задания не идёт">КОД</span>' : c.trophy ? '<span class="tg">ТРОФЕЙ</span>' : ''}<img src="${f ? fishIcon(c.sp) : itemIcon(c.sp)}" alt=""><div class="nm" style="color:${f ? rarTint(f.rar) : '#fff'}">${esc((f || JUNK_BY_ID[c.sp]).name)}</div><div class="wt">${fmtW(c.w)}</div></div>`;
    }).join('');
    const total = coolerValue(p, m);
    const mins = Math.max(1, Math.ceil(m.nextIn / 60));
    this.screen.innerHTML = `<div class="dim"></div><div class="panel">
      ${this.panelHead('РЫНОК', `<button class="btn sm cy" data-a="open" data-p="shop">${ic('cart')}<span>МАГАЗИН СНАСТЕЙ</span></button>`)}
      <div class="tabs2"><button class="tab on">${ic('basket')}Твой улов · ${p.cooler.length}/${kit.bagCap}</button></div>
      <div class="grid">${tiles || '<div class="empty">Садок пуст.<br>Поймайте что-нибудь — торговец купит всё, даже старый ботинок.</div>'}</div>
      <div class="sellside">
        <h2>Сегодня в цене</h2>
        <div class="hotlist">${m.hot.map((id) => `<div><img src="${fishIcon(id)}" alt="">${esc(FISH_BY_ID[id].name)}<em>×1,6</em></div>`).join('')}</div>
        <p>Цены меняются каждые 10 минут — следующая смена через ${mins} мин. Стрелка у цены показывает, дороже рыба обычного или дешевле. Нажмите на рыбу, чтобы продать только её.</p>
        <div class="total"><span>За весь улов</span><b>${coin(total)}</b></div>
        <button class="btn pri big" data-a="sellall" ${p.cooler.length ? '' : 'disabled'}><span>ПРОДАТЬ ВСЁ</span>${ic('arrow')}</button>
      </div>
      <div class="loadout"><span class="hd" data-a="vendor">ТОРГОВЕЦ</span><div class="it say">«${esc(g.vendorLine())}»</div>${this.footKeys(p.cooler.length ? 'ПРОДАТЬ ВСЁ' : '')}</div></div>`;
    if (g.tut) g.tut.mark(this.screen); // первая рыбалка: что здесь нажать
  }

  /** Вкладки журнала: локации, вся рыба и чудища. */
  journalTabs(jl) {
    const p = this.g.profile;
    const stars = (n) => `<i class="stars">${'★'.repeat(n)}<s>${'★'.repeat(3 - n)}</s></i>`;
    const nb = BEAST_LIST.filter((b) => p.beasts && p.beasts[b.id]).length;
    return [...LOCATIONS.map((l) => [l.id, l.name, fishOf(l.id)]), ['all', 'Вся рыба', FISH]]
      .map(([id, name, fs]) => `<button class="tab${id === jl ? ' on' : ''}" data-a="jloc" data-id="${id}">${id === 'all' ? '' : ic('pin')}${esc(name)} · ${fs.filter((x) => p.journal[x.id]).length}/${fs.length}${id === 'all' ? '' : stars(mastery(p, id).stars)}</button>`).join('') +
      `<button class="tab${jl === 'beasts' ? ' on' : ''}" data-a="jloc" data-id="beasts">${ic('star')}Чудища · ${nb}/${BEAST_LIST.length}</button>`;
  }
  /** Журнал: чудища — открытки всех восьми, где и когда их искать, сколько раз взяты. */
  renderBeasts() {
    const p = this.g.profile;
    const lv = levelInfo(p.xp);
    const cards = BEAST_LIST.map((b) => {
      const n = (p.beasts && p.beasts[b.id]) || 0;
      const u = beastArt(b.id);
      return `<div class="bcard ${n ? 'got' : ''}">${u ? `<img src="${u}" alt="" loading="lazy">` : '<i class="noart"></i>'}${n ? `<span class="tg">ВЗЯТ ×${n}</span>` : ''}
        <div class="bi"><h3>${esc(b.name)}</h3><div class="bw">${ic('pin')}${esc(b.place)} · ${esc(locOf(b.loc).name)}</div><div class="bw">${esc(b.whenText.charAt(0).toUpperCase() + b.whenText.slice(1))}</div><p>${esc(b.clue)}</p></div></div>`;
    }).join('');
    this.screen.innerHTML = `<div class="dim"></div><div class="panel jbeasts">
      ${this.panelHead('ЖУРНАЛ')}
      <div class="jtop"><div class="jstats"><div class="jrank">${rankImg(lv.title)}<span><b>${lv.lvl}</b>уровень · ${esc(lv.title)}</span></div><div><b>${(p.stats && p.stats.beasts) || 0}</b>чудищ взято вместе</div></div>
        <div class="tabs2 jtabs">${this.journalTabs('beasts')}<span class="jmast">Чудищ ловят только вдвоём и больше: особую приманку продают на рынке, бросают в логово в его время.</span></div></div>
      <div class="bgrid">${cards}</div>
      <div class="loadout"><span class="hd">ДО УРОВНЯ ${lv.lvl + 1}</span><div class="it bar"><div class="pbar"><i style="width:${Math.round((lv.cur / lv.need) * 100)}%"></i></div>${lv.cur} / ${lv.need}</div>${this.footKeys('')}</div></div>`;
  }
  /** Чудище взято вместе: открытка на пару секунд поверх игры. mine — трофей и наш (с монетами и опытом). */
  beastWin(def, names, mine) {
    let box = $('#bwin');
    if (!box) {
      box = document.createElement('div');
      box.id = 'bwin';
      $('#hud').appendChild(box);
    }
    const u = beastArt(def.id);
    box.innerHTML = `${u ? `<img src="${u}" alt="">` : ''}<div class="bw"><div class="rib">ОБЩИЙ ТРОФЕЙ</div><h2>${esc(def.name)}</h2><p>${esc(names)}</p>${mine ? `<div class="rw">${coin(def.coins)}<i class="sep"></i>ОПЫТ +${def.xp.toLocaleString('ru')}</div>` : ''}</div>`;
    box.classList.toggle('noimg', !u);
    box.classList.remove('hidden');
    clearTimeout(this.bwinT);
    this.bwinT = setTimeout(() => box.classList.add('hidden'), 9000);
  }

  renderJournal() {
    const p = this.g.profile;
    // рыба — по локациям: сначала здешняя (что можно поймать, не уезжая), рядом — другие места и общий список
    const jl = (this.jloc = this.jloc || LOC_ID);
    if (jl === 'beasts') return this.renderBeasts();
    const list = jl === 'all' ? FISH : fishOf(jl);
    if (!this.js || !list.some((x) => x.id === this.js)) this.js = list[0].id;
    const f = FISH_BY_ID[this.js];
    const j = p.journal[f.id];
    const got = Object.keys(p.journal).length;
    const stars = (n) => `<i class="stars">${'★'.repeat(n)}<s>${'★'.repeat(3 - n)}</s></i>`;
    const tabs = this.journalTabs(jl);
    // мастерство на выбранной локации: сколько звёзд и что осталось до следующей
    const ms = jl === 'all' ? null : mastery(p, jl);
    const mline = !ms ? '' : `<span class="jmast">${ms.stars < 3 ? `До ${'★'.repeat(ms.stars + 1)}: ${esc(ms.next)} — награда ${fmtCoins(MASTERY_PRIZE[ms.stars + 1])} монет` : 'Все виды и крупный экземпляр каждого — вы мастер этой локации'}</span>`;
    const tiles = list.map((x) => {
      const jj = p.journal[x.id];
      return `<div class="tile ${x.id === this.js ? 'sel' : ''} ${jj ? '' : 'unk lock'}" data-a="jpick" data-id="${x.id}">${jj ? `<span class="tg cnt">×${jj.n}</span>` : ''}<img src="${fishIcon(x.id)}" alt=""><div class="nm" style="color:${jj ? rarTint(x.rar) : 'rgba(255,255,255,.7)'}">${jj ? esc(x.name) : '???'}</div></div>`;
    }).join('');
    // где ловится: на этой локации — зоны; если рыба живёт не здесь — на какой локации её искать
    const here = Object.keys(zonesOf(f, LOC_ID)).length > 0;
    const home = here ? LOC_ID : locsOf(f)[0];
    const zlist = Object.entries(zonesOf(f, home)).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([z]) => zoneInfo(z, home).name.toLowerCase()).join(', ');
    const zones = here ? zlist : `${locOf(home).name} — ${zlist}`;
    const baits = [...Object.entries(f.baits).filter(([, v]) => v >= 1).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([b]) => ITEMS[b].name.toLowerCase()), ...(f.lure >= 1 ? ['блёсны и воблеры'] : [])].join(', ');
    const times = Object.entries(f.time).filter(([, v]) => v > 1.1).map(([t]) => DAY_PARTS[t].toLowerCase()).join(', ') || 'в любое время';
    const lv = levelInfo(p.xp);
    const s = p.stats;
    this.screen.innerHTML = `<div class="dim"></div><div class="panel">
      ${this.panelHead('ЖУРНАЛ')}
      <div class="jtop"><div class="jstats"><div class="jrank">${rankImg(lv.title)}<span><b>${lv.lvl}</b>уровень · ${esc(lv.title)}</span></div><div><b>${got}/${FISH.length}</b>видов открыто</div><div><b>${s.caught}</b>поймано</div><div><b>${fmtCoins(s.earned)}</b>заработано</div><div><b>${s.best ? fmtW(s.best.w) : '—'}</b>${s.best ? esc(FISH_BY_ID[s.best.sp].name) + ' — рекорд' : 'самый тяжёлый улов'}</div><div><b>${s.snaps}</b>обрывов лески</div>${s.stalked ? `<div><b>${s.stalked}</b>выслежено</div>` : ''}${s.assists ? `<div><b>${s.assists}</b>подсачено друзьям</div>` : ''}${s.beasts ? `<div><b>${s.beasts}</b>${esc(Object.entries(p.beasts || {}).map(([id, n]) => `${BEASTS[id] ? BEASTS[id].name : id} ×${n}`).join(', '))}</div>` : ''}</div>
        <div class="tabs2 jtabs">${tabs}${mline}</div></div>
      <div class="grid g5">${tiles}</div>
      <div class="detail jdetail">
        <img class="big ${j ? '' : 'unk'}" src="${fishIcon(f.id)}" alt="">
        <div class="rarc" style="color:${rarTint(f.rar)}">${RARITY[f.rar].name}</div>
        <h2>${j ? esc(f.name) : '???'}</h2>
        <p class="desc">${j ? esc(f.desc) : 'Эту рыбу вы ещё не ловили. Подсказки ниже помогут её найти.'}</p>
        <div class="kv"><span>Где</span><span>${zones}</span><span>На что</span><span>${baits || '—'}</span><span>Когда</span><span>${times}</span>
          <span>Манера</span><span>${esc(FIGHT_STYLES[f.style].name)}: ${esc(FIGHT_STYLES[f.style].tip.charAt(0).toLowerCase() + FIGHT_STYLES[f.style].tip.slice(1))}${f.rar >= 4 ? '. Легенда: дважды собирается с силами' : f.giant ? '. Гигант: у самого борта собирается с силами' : ''}</span>${f.giant ? '<span>Снасть</span><span class="y">Гигант: берёт только на морскую удочку, в подсак не влезает — берут багром</span>' : ''}
          <span>Вес</span><span>${fmtW(f.w[0])} – ${fmtW(f.w[1])}</span>${j ? `<span>Поймано</span><span>${j.n}</span><span>Рекорд</span><span class="y">${fmtW(j.best)}</span>` : ''}</div>
      </div>
      <div class="loadout"><span class="hd">ДО УРОВНЯ ${lv.lvl + 1}</span><div class="it bar"><div class="pbar"><i style="width:${Math.round((lv.cur / lv.need) * 100)}%"></i></div>${lv.cur} / ${lv.need}</div>${this.footKeys('')}</div></div>`;
  }

  /** Экран «Персонаж»: выбор героя. Других персонажей в игре нет — собрать своего из частей больше нельзя. */
  renderEditor(first) {
    const g = this.g;
    if (first) {
      this.ed = { look: { hero: heroOf(g.profile.look) } };
      g.editLook(this.ed.look);
    }
    const hs = heroes.list;
    const cur = heroes.byId.get(heroOf(this.ed.look));
    const list = hs.length
      ? `<div class="hlist">${hs.map((h) => `<button class="${cur && cur.id === h.id ? 'on' : ''}" data-a="hero" data-id="${h.id}"><img src="${faceIcon({ hero: h.id })}" alt=""><span>${esc(h.name)}</span></button>`).join('')}</div>`
      : `<p class="ednote">${heroes.ready ? 'В этой версии игры готовых героев нет.' : 'Герои загружаются…'}</p>`;
    this.screen.innerHTML = `<div class="editor">
      <div class="ptitle"><h1>ПЕРСОНАЖ</h1></div>
      <div class="hinfo">${cur ? `<h2>${esc(cur.name)}</h2>${cur.tag ? `<div class="htag">${esc(cur.tag)}</div>` : ''}<i class="hsw"></i>${cur.about ? `<p>${esc(cur.about)}</p>` : ''}${heroTemplate(cur.id) ? '' : '<p class="load">Модель загружается…</p>'}` : ''}</div>
      <div class="opts"><h3>Выберите героя</h3>${list}</div>
      <div class="edfoot"><button class="btn ghost" data-a="edcancel"><kbd class="b">ESC</kbd><span>ОТМЕНА</span></button><span class="sp"></span><span class="edhint">${this.g.input.touch.on ? 'Ведите пальцем — герой повернётся' : 'Зажмите мышь и ведите — герой повернётся'}</span><span class="sp"></span><button class="btn pri big" data-a="edsave"><span>ГОТОВО</span>${ic('arrow')}</button></div></div>`;
  }

  /** Подпись под «Графикой» в настройках: что рисуется на самом деле. */
  qualityNote() {
    const g = this.g.gfx;
    if (settings.quality === 'auto') return `сейчас: ${{ low: 'низкая', medium: 'средняя', high: 'высокая' }[g.quality]}${g.lite ? ' со свечением' : ''}${g.scale < 0.99 ? `, разрешение ${Math.round(g.scale * 100)}%` : ''}`;
    // «ультра» ещё не включилась — значит, шейдеры «высокого» собираются в фоне (switchTier в main.js) или ей не на чем работать
    if (settings.quality === 'ultra') return g.ultra ? 'для мощных видеокарт: тени, отражения и сглаживание подробнее' : this.g.params.get('q') ? 'качество задано адресом страницы' : g.canPost ? 'переключаем…' : 'эта видеокарта рисует её как «Высокую»';
    if (settings.quality === 'cinema') return g.cinema ? '30 кадров в секунду, как в кино: «Ультра», сглаживание во времени, размытие в движении, зерно' : this.g.params.get('q') ? 'качество задано адресом страницы' : g.canPost ? 'переключаем…' : 'эта видеокарта рисует его как «Высокую»';
    if (settings.quality === 'high' && g.quality === 'high' && g.taaOn()) return `60 кадров: сглаживание во времени (без мерцания ряби и листвы)${g.cloudTier() ? ', объёмные облака и их тени' : ''}`;
    return '';
  }
  /** Подпись меняем на месте: перерисовка всей панели сбила бы ползунок, который игрок сейчас тянет. */
  refreshQualityNote() {
    const note = this.panel === 'settings' && this.screen.querySelector('#qnote');
    if (note) note.textContent = this.qualityNote();
  }
  renderSettings() {
    const s = settings;
    const rng = (k, min, max, step) => `<input type="range" min="${min}" max="${max}" step="${step}" value="${s[k]}" data-set="${k}">`;
    const tog = (k) => `<span class="tog ${s[k] ? 'on' : ''} click" data-a="tog" data-id="${k}"></span>`;
    this.screen.innerHTML = `<div class="dim"></div><div class="center wide">
      <h1>НАСТРОЙКИ</h1>
      <div class="cbody">
      <div class="set">
        <span>Язык${LANG === 'en' ? '' : '<small class="sub" translate="no">Language</small>'}</span><select data-set="lang" translate="no">${[['ru', 'Русский'], ['en', 'English']].map(([v, n]) => `<option value="${v}" ${LANG === v ? 'selected' : ''}>${n}</option>`).join('')}</select>
        <span>Чувствительность мыши</span>${rng('sens', 0.3, 3, 0.05)}
        <span>Перевернуть мышь по вертикали</span>${tog('invertY')}
        <span>Угол обзора</span>${rng('fov', 50, 90, 1)}
        <span>Взгляд сам держится на рыбе<small class="sub">при вываживании, пока вы не ведёте мышью</small></span>${tog('follow')}
        <span>Кино<small class="sub">облёт при входе на локацию и кадр со стороны, когда пойман трофей</small></span>${tog('cine')}
        <span>Графика<small class="sub" id="qnote">${this.qualityNote()}</small></span><select data-set="quality">${[['auto', 'Авто'], ['cinema', 'Кино'], ['ultra', 'Ультра'], ['high', 'Высокая'], ['medium', 'Средняя'], ['low', 'Низкая']].map(([v, n]) => `<option value="${v}" ${s.quality === v ? 'selected' : ''}>${n}</option>`).join('')}</select>
        <span>Плавное разрешение<small class="sub">кадры проседают — картинка чуть мельче</small></span>${tog('drs')}
        <span>Счётчик кадров (F3)</span>${tog('fps')}
        <span>Компас вверху экрана<small class="sub">лента со сторонами света и градусами</small></span>${tog('compass')}
        <span>Общая громкость</span>${rng('master', 0, 1, 0.02)}
        <span>Море, чайки, ветер</span>${rng('amb', 0, 1, 0.02)}
        <span>Звуки рыбалки</span>${rng('sfx', 0, 1, 0.02)}
        <span>Музыка<small class="sub">её сочиняет сама игра; на нуле — выключена</small></span>${rng('music', 0, 1, 0.02)}
        <span>Громкость голосов друзей</span>${rng('voiceVol', 0, 1, 0.02)}
        <span>Говорить только с зажатой V</span>${tog('ptt')}
        <span>Голос тише с расстоянием</span>${tog('near')}
        <span>Подсказки клавиш внизу</span>${tog('hints')}
        <span>Крупные подсказки<small class="sub">подсказки, сообщения и клавиши на экране — крупнее</small></span>${tog('bigHints')}
      </div>
      ${this.g.cache && this.g.cache.on ? `<div class="hint cachenote">Игра сохранена на этом устройстве${this.g.cache.total ? `: ${this.g.cache.done} из ${this.g.cache.total} файлов` : ''} — открывается сразу и не ждёт сервер.</div>` : ''}
      <div class="row2">${this.g.installPrompt ? '<button class="btn sm" data-a="install"><span>УСТАНОВИТЬ КАК ПРИЛОЖЕНИЕ</span></button>' : ''}${this.g.input.touch.on ? '' : '<button class="btn sm" data-a="open" data-p="keys"><span>КЛАВИШИ</span></button>'}<button class="btn sm" data-a="bench"><span>ПРОВЕРКА КОМПЬЮТЕРА</span></button><button class="btn sm ${this.g.cloud.clash ? 'red' : ''}" data-a="open" data-p="save"><span>СОХРАНЕНИЕ И ПЕРЕНОС</span></button></div>
      <div class="hint savenote" id="saveLine">${this.saveLine()}</div>
      <button class="btn pri" data-a="close"><span>ГОТОВО</span>${ic('arrow')}</button></div></div>`;
  }
  /** Свои клавиши (этап 59): действие → клавиша; нажали на действие — ждём новую клавишу (startCapture). */
  renderKeys() {
    const rows = BINDABLE.map(([c, name]) => {
      const cap = this.capture === c;
      // data-k="raw": это настоящая клавиша, keys.js её не переподписывает
      return `<span>${name}</span><button class="btn sm keyb${cap ? ' cy' : ''}${physOf(c) !== c ? ' moved' : ''}" data-a="keybind" data-id="${c}">${cap ? '<span>НАЖМИТЕ КЛАВИШУ…</span>' : `<kbd data-k="raw">${keyLabel(physOf(c))}</kbd>`}</button>`;
    }).join('');
    this.screen.innerHTML = `<div class="dim"></div><div class="center wide">
      <h1>КЛАВИШИ</h1>
      <div class="cbody">
      <div class="set keys">${rows}</div>
      <div class="hint">Нажмите на действие, потом — новую клавишу. Если она уже занята, действия поменяются клавишами. Esc — отмена. Мышь, Esc, Enter и цифры не меняются.</div>
      <div class="row2"><button class="btn" data-a="keyreset" title="Все клавиши — как было"><span>КАК БЫЛО</span></button><button class="btn pri" data-a="open" data-p="settings"><span>ГОТОВО</span>${ic('arrow')}</button></div></div></div>`;
  }
  /** Ждём новую клавишу для действия c: перехватываем нажатие раньше игры (до Input и main.js). */
  startCapture(c) {
    this.stopCapture();
    this.capture = c;
    this.renderKeys();
    this._capH = (e) => {
      if (!this.capture) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.repeat) return;
      if (e.code !== 'Escape') {
        const nb = bind(settings.keys, this.capture, e.code);
        if (!nb) return this.toast('Эту клавишу занять нельзя — выберите другую', '', 2200);
        settings.keys = nb;
        saveSettings();
        this.g.applySettings();
      }
      this.stopCapture();
      if (this.panel === 'keys') this.renderKeys();
    };
    addEventListener('keydown', this._capH, true);
  }
  stopCapture() {
    if (this._capH) removeEventListener('keydown', this._capH, true);
    this._capH = null;
    this.capture = null;
  }
  /** Одна строка: где сейчас лежит прогресс и когда он в последний раз ушёл на сервер. */
  saveLine() {
    const c = this.g.cloud;
    return {
      none: 'Прогресс хранится в этом браузере.',
      off: 'Прогресс хранится только в этом браузере: сохранение на сервере выключено.',
      wake: 'Прогресс хранится в этом браузере. Сервер просыпается…',
      nodb: 'Прогресс хранится в этом браузере: сервер сейчас сохранений не принимает.',
      net: 'Прогресс хранится в этом браузере. С сервером нет связи — отправим, как появится.',
      busy: 'Прогресс хранится в этом браузере. Сервер занят — отправим чуть позже.',
      clash: 'Сохранения на сервере и на этом устройстве разошлись — выберите, какое оставить.',
      empty: 'Прогресс хранится в этом браузере, а после первого улова — ещё и на сервере.',
      pending: `Прогресс хранится в браузере и на сервере: сохранено ${agoText(c.s.at)}, новое уйдёт через несколько секунд.`,
      ok: `Прогресс хранится в браузере и на сервере: сохранено ${agoText(c.s.at)}.`
    }[c.state];
  }
  /** От чего зависит устройство панели «Сохранение» (а не только подписи в ней). */
  saveShape() {
    const c = this.g.cloud;
    return `${c.state === 'none'}|${!!c.clash}|${c.s.on}|${c.s.listed}|${c.code}`;
  }
  /** Сохранение и перенос: сервер (код сохранения, вход по коду, выбор при расхождении), файл, сброс. */
  renderSave() {
    const g = this.g;
    this.saveKey = this.saveShape();
    const typed = (this.screen.querySelector('#cloudcode') || {}).value || '';
    this.screen.innerHTML = `<div class="dim"></div><div class="center wide savep">
      <h1>СОХРАНЕНИЕ</h1>
      <div class="cbody">
      <div class="hint savenote" id="saveLine">${this.saveLine()}</div>
      ${this.cloudBlock()}
      <h3>ФАЙЛ СОХРАНЕНИЯ</h3>
      <div class="hint savenote">Запасная копия прогресса одним файлом: её можно убрать в надёжное место или открыть на другом устройстве.</div>
      <div class="row2"><button class="btn sm" data-a="savefile"><span>СОХРАНИТЬ В ФАЙЛ</span></button><button class="btn sm" data-a="loadfile"><span>ЗАГРУЗИТЬ ИЗ ФАЙЛА</span></button><button class="btn ghost sm" data-a="reset"><span>НАЧАТЬ ЗАНОВО — СТЕРЕТЬ ПРОГРЕСС</span></button></div>
      <input type="file" id="savein" accept=".json,application/json" hidden>
      <button class="btn pri" data-a="open" data-p="settings"><span>ГОТОВО</span>${ic('arrow')}</button></div></div>`;
    const inp0 = this.screen.querySelector('#cloudcode');
    if (inp0 && typed) inp0.value = typed;
    const found = g.pendingCode;
    if (found) {
      // под кодом нашлось сохранение: показываем чьё и спрашиваем, заменить ли нынешний прогресс
      const b = this.screen.querySelector('[data-a="cloudlink"]');
      if (b) {
        b.dataset.sure = '1';
        b.classList.add('red');
        b.innerHTML = `<span>ЗАМЕНИТЬ ПРОГРЕСС: ${esc(found.sum.name.toUpperCase())}, УРОВЕНЬ ${found.sum.lvl}? НАЖМИТЕ ЕЩЁ РАЗ</span>`;
        const inp = this.screen.querySelector('#cloudcode');
        if (inp) inp.value = showCode(found.code);
      }
    }
    const pick = this.g.pendingSave;
    if (pick) {
      // файл выбран: показываем, что в нём, и спрашиваем, заменить ли нынешний прогресс
      const b = this.screen.querySelector('[data-a="loadfile"]');
      b.dataset.sure = '1';
      b.classList.add('red');
      b.innerHTML = `<span>ЗАМЕНИТЬ ПРОГРЕСС: ${esc((pick.name || 'РЫБАК').toUpperCase())}, УРОВЕНЬ ${pick.lvl}? НАЖМИТЕ ЕЩЁ РАЗ</span>`;
    }
    this.screen.querySelector('#savein').addEventListener('change', (e) => {
      const f = e.target.files && e.target.files[0];
      if (f) this.g.loadFromFile(f);
    });
  }
  /** Подпись под переключателем «Хранить прогресс на сервере». */
  cloudNote() {
    const c = this.g.cloud;
    return {
      off: 'выключено',
      wake: 'сервер просыпается…',
      nodb: 'сервер сейчас сохранений не принимает',
      net: 'нет связи с сервером — отправим позже',
      busy: 'сервер занят — отправим чуть позже',
      clash: 'сохранения разошлись — выберите ниже',
      empty: 'появится на сервере после первого улова',
      pending: `сохранено ${agoText(c.s.at)}`,
      ok: `сохранено ${agoText(c.s.at)}`
    }[c.state] || '';
  }
  /** Панель «Сохранение»: сервер — состояние, код, вход по коду с другого устройства, выбор при расхождении. */
  cloudBlock() {
    const c = this.g.cloud;
    const st = c.state;
    if (st === 'none') return '';
    const tog = (a, on) => `<span class="tog ${on ? 'on' : ''} click" data-a="${a}"></span>`;
    const me = saveSummary(this.g.profile);
    const what = (m) => `уровень ${m.lvl}, ${m.species} ${plural(m.species, 'вид', 'вида', 'видов')} рыб, поймано ${m.caught}`;
    const note = this.cloudNote();
    const clash = c.clash
      ? `<div class="clash"><b>Сохранения разошлись.</b> На сервере — ${esc(c.clash.sum.name)}: ${what(c.clash.sum)}; сохранено ${agoText(c.clash.at)} с другого устройства. На этом устройстве — ${what(me)}.
        <div class="row2"><button class="btn sm" data-a="cloudserver"><span>ВЗЯТЬ С СЕРВЕРА</span></button><button class="btn sm" data-a="cloudmine"><span>ОСТАВИТЬ С ЭТОГО УСТРОЙСТВА</span></button></div>
        <small>Второе сохранение при этом пропадёт. Не уверены — сначала «Сохранить в файл».</small></div>`
      : '';
    const shown = this.codeShown;
    const code = showCode(c.code);
    return `<div class="cloudbox">
      <h3>СОХРАНЕНИЕ НА СЕРВЕРЕ</h3>
      <div class="set">
        <span>Хранить прогресс на сервере<small class="sub" id="cloudNote">${note}</small></span>${tog('cloudtog', c.s.on)}
        <span>Показывать меня в таблице рекордов<small class="sub">имя, уровень и лучший улов видят все игроки</small></span>${tog('cloudlisted', c.s.on && c.s.listed)}
      </div>
      ${clash}
      ${c.s.on ? `<div class="codebox"><span>Код сохранения</span><code id="cloudmy">${shown ? code : code.slice(0, 4) + '-••••-••••-' + code.slice(-4)}</code><button class="btn sm ghost" data-a="cloudshow"><span>${shown ? 'СКРЫТЬ' : 'ПОКАЗАТЬ'}</span></button><button class="btn sm" data-a="cloudcopy"><span>СКОПИРОВАТЬ</span></button></div>
      <div class="hint savenote">С этим кодом прогресс откроется на любом устройстве — даже если очистить браузер. Запишите его и никому не показывайте: кто знает код, тот распоряжается сохранением.</div>
      <div class="codebox"><span>Есть код с другого устройства?</span><input class="in" id="cloudcode" maxlength="24" placeholder="XXXX-XXXX-XXXX-XXXX" autocomplete="off" autocapitalize="characters" spellcheck="false"><button class="btn sm" data-a="cloudlink"><span>ЗАГРУЗИТЬ ПО КОДУ</span></button></div>` : ''}
    </div>`;
  }
  // ───── таблица рекордов ─────
  openTop() {
    this.top = { tab: (this.top && this.top.tab) || 'anglers', data: null, why: '' };
    this.renderTop();
    const run = this.top;
    // своё последнее — сначала на сервер, чтобы увидеть себя в таблице с только что пойманным
    Promise.resolve(this.g.cloud.s.dirty ? this.g.cloud.push() : null)
      .then(() => this.g.cloud.top())
      .then((r) => {
        if (this.top !== run) return;
        if (r.ok) run.data = r;
        else run.why = r.why || 'NET';
        if (this.panel === 'top') this.renderTop();
      });
  }
  renderTop() {
    const g = this.g;
    const t = this.top;
    const d = t.data;
    const mine = g.cloud.s.on ? g.cloud.s.pub : '';
    const p = g.profile;
    // первые три места — в кружках: золото, серебро, бронза
    const place = (i) => (i < 3 ? `<i class="r${i + 1}">${i + 1}</i>` : `<i>${i + 1}</i>`);
    let body = '';
    if (!d) {
      body = `<p class="topnote">${t.why ? ({ NO_DB: 'Сервер сейчас не ведёт таблицу рекордов.', SLOW_DOWN: 'Слишком часто — подождите несколько секунд и откройте снова.' }[t.why] || 'Сервер не отвечает: он просыпается или нет связи. Попробуйте через минуту.') : 'Загружаю таблицу…'}</p>`;
    } else if (t.tab === 'anglers') {
      const rows = d.anglers.map((r, i) => {
        const lv = levelInfo(r.xp);
        return `<div class="trow ${r.pub === mine ? 'me' : ''}">${place(i)}<span class="nm"><bdi translate="no">${esc(r.name)}</bdi>${r.pub === mine ? ' <em>вы</em>' : ''}</span><span class="lv">${rankImg(lv.title) || ic('star')}<b>${lv.lvl}</b> ${esc(lv.title)}</span><span>${r.species}/${FISH.length}</span><span>${r.legends || '—'}</span><span>${r.medals || '—'}</span><span>${r.caught}</span></div>`;
      }).join('');
      const out = d.me && !d.anglers.some((r) => r.pub === mine);
      body = d.anglers.length
        ? `<div class="ttable"><div class="trow hd"><i>Место</i><span class="nm">Рыбак</span><span class="lv">Уровень</span><span>Видов</span><span>Легенд</span><span>Медалей</span><span>Улов</span></div>${rows}</div>
          ${out ? `<p class="topnote">Ваше место — <b class="y">${d.me.place}</b> из ${d.total}.</p>` : ''}`
        : '<p class="topnote">Таблица пока пуста. Поймайте первую рыбу — и откроете её собой.</p>';
    } else {
      const rec = new Map(d.records.map((r) => [r.sp, r]));
      const rows = FISH.map((f) => {
        const r = rec.get(f.id);
        const j = p.journal[f.id];
        const hold = r && r.pub === mine;
        return `<div class="trow ${hold ? 'me' : ''}"><img class="${j ? '' : 'unk'}" src="${fishIcon(f.id)}" alt=""><span class="nm" style="color:${j ? rarTint(f.rar) : 'rgba(255,255,255,.7)'}">${j ? esc(f.name) : '???'}</span><span class="w">${r ? fmtW(r.w) : '—'}</span><span class="who">${r ? `${esc(r.name)}${hold ? ' <em>вы</em>' : ''}` : 'ещё никто не поймал'}</span><span class="my">${j ? fmtW(j.best) : '—'}</span></div>`;
      }).join('');
      body = `<div class="ttable rec"><div class="trow hd"><i></i><span class="nm">Рыба</span><span class="w">Рекорд</span><span class="who">Чей</span><span class="my">Ваш вес</span></div>${rows}</div>`;
    }
    const c = g.cloud;
    const foot = c.state === 'off' ? 'Вас в таблице нет: сохранение на сервере выключено (Настройки → Сохранение и перенос).' : !c.s.listed ? 'Вас в таблице нет: вы скрыли себя (Настройки → Сохранение и перенос).' : c.s.rev > 0 ? 'Таблицу видят все игроки. Скрыть себя можно в настройках: «Сохранение и перенос».' : 'Вы появитесь в таблице после первого улова. Таблицу видят все игроки.';
    const seg = (id, icon, name) => `<button class="btn sm ${t.tab === id ? 'cy' : ''}" data-a="toptab" data-id="${id}">${ic(icon)}<span>${name}</span></button>`;
    this.screen.innerHTML = `<div class="dim"></div><div class="center toppanel">
      <div class="tophead"><h1>РЕКОРДЫ БУХТЫ</h1><span class="sp"></span>${d ? `<span class="cnt">${ic('users')}${d.total} ${plural(d.total, 'рыбак', 'рыбака', 'рыбаков')}</span>` : ''}</div>
      <div class="cbody">
      <div class="seg">${seg('anglers', 'fish', 'РЫБАКИ')}${seg('records', 'cup', 'РЕКОРДЫ ПО ВИДАМ')}</div>
      ${body}
      <div class="hint savenote">${foot}</div>
      <button class="btn ghost" data-a="${g.inWorld ? 'back' : 'close'}">${this.key('esc')}<span>НАЗАД</span></button></div></div>`;
  }
  /** Открытка с уловом (или с видом бухты): картинка и что с ней сделать. */
  renderCard() {
    const k = this.g.pcard;
    if (!k) return this.closePanel();
    const share = typeof navigator.share === 'function' && typeof navigator.canShare === 'function';
    this.screen.innerHTML = `<div class="dim"></div><div class="center cardview">
      <h1>ОТКРЫТКА</h1>
      <div class="cbody">
      <img class="cardimg" src="${k.url}" alt="Открытка: ${esc(k.t.head)}${k.t.sub ? ', ' + esc(k.t.sub) : ''}">
      <div class="row2">${share ? `<button class="btn sq" data-a="cardshare" title="Поделиться" aria-label="Поделиться">${ic('share')}</button>` : ''}<button class="btn pri" data-a="cardsave">${ic('download')}<span>СКАЧАТЬ</span></button><button class="btn ghost" data-a="close"><span>НАЗАД</span></button></div>
      <div class="hint">Отправьте друзьям — пусть завидуют.${this.g.fishing.state === 'landed' ? ' Рыба подождёт: решить, в садок её или отпустить, можно после.' : ''}</div></div></div>`;
  }
  /** Проверка компьютера: идёт замер — полоса, кончился — итог, который можно скопировать и прислать. */
  renderBench() {
    const r = this.g.lastBench;
    const run = this.benchRun;
    this.screen.innerHTML = `<div class="dim${run ? ' clear' : ''}"></div><div class="center bench${run ? ' run' : ''}">
      <h1>ПРОВЕРКА КОМПЬЮТЕРА</h1>
      <div class="cbody">
      ${run ? `<div class="hint">Смотрим четыре вида: ${esc(run.name || '…')}</div><div class="bbar"><i style="transform:scaleX(${(run.k || 0).toFixed(2)})"></i></div>`
        : r ? `<div class="verdict">${esc(r.verdict)}</div><pre class="report">${esc(r.text)}</pre>
      <div class="hint">Если игра тормозит — отправьте отчёт разработчику (имени и сохранения в нём нет) или скопируйте текст и пришлите: по нему видно, что именно мешает.</div>
      ${this.g.offline ? '' : `<button class="btn pri" data-a="benchsend"${r.sent ? ' disabled' : ''}><span>${r.sent ? 'ОТПРАВЛЕНО' : 'ОТПРАВИТЬ РАЗРАБОТЧИКУ'}</span></button>`}
      <button class="btn${this.g.offline ? ' pri' : ''}" data-a="benchcopy"><span>СКОПИРОВАТЬ</span></button>
      ${settings.quality === 'auto' ? '<button class="btn sm" data-a="recalib"><span>ПОДОБРАТЬ КАЧЕСТВО ЗАНОВО</span></button>' : ''}` : ''}
      ${run ? '' : '<button class="btn ghost sm" data-a="open" data-p="settings"><span>НАЗАД</span></button>'}</div></div>`;
  }
  async runBench(recalib = false) {
    if (this.benchRun) return;
    this.benchRun = { k: 0, name: '' };
    this.openPanel('bench');
    if (recalib) {
      this.benchRun.name = 'подбираем качество';
      this.renderBench();
      await this.g.recalibrate();
    }
    await this.g.bench((k, name) => {
      this.benchRun = { k, name };
      if (this.panel === 'bench') this.renderBench();
    });
    this.benchRun = null;
    if (this.panel === 'bench') this.renderBench();
  }
  /** Окошко со счётчиком кадров (F3): html — что показать, null — убрать. */
  perfBox(html) {
    let el = $('#perfBox');
    if (html == null) return el && el.remove();
    if (!el) {
      el = document.createElement('div');
      el.id = 'perfBox';
      document.body.appendChild(el);
    }
    el.innerHTML = html;
  }
  /** Пауза: список слева, бухта за ним видна целиком. Первой строкой — вернуться в игру. */
  renderPause() {
    const g = this.g;
    const item = (attrs, icon, text, cls = '') => `<button class="pi ${cls}" ${attrs}>${ic(icon)}<span>${text}</span></button>`;
    const open = (panel, icon, text) => item(`data-a="open" data-p="${panel}"`, icon, text);
    const home = g.ride ? 'СОЙТИ И ВЕРНУТЬСЯ В БУХТУ' : g.ownBoat() ? (g.boat.active || g.boat.moor !== 0 ? 'В БУХТУ ВМЕСТЕ С ЛОДКОЙ' : '') : g.boat.rented ? 'В БУХТУ · СДАТЬ ЛОДКУ' : '';
    this.screen.innerHTML = `<div class="dim"></div><div class="center pausep">
      <h1>ПАУЗА</h1>
      <div class="cbody plist">
      ${item('data-a="close"', 'play', 'ВЕРНУТЬСЯ В ИГРУ', 'pri')}
      ${g.tut && g.tut.active() ? item('data-a="tutskip"', 'exit', 'ПРОПУСТИТЬ ОБУЧЕНИЕ') : ''}
      ${open('tackle', 'rod', 'СНАСТИ')}
      ${open('journal', 'fish', 'ЖУРНАЛ РЫБ')}
      ${open('quests', 'list', 'ЗАДАНИЯ ДНЯ')}
      ${open('phone', 'phone', 'ТЕЛЕФОН')}
      ${open('home', 'house', 'ДОМИК И ЛОДКА')}
      ${g.boat.active ? item('data-a="race"', 'race', 'ГОНКА МЕЖДУ БУЯМИ') : ''}
      ${g.boat.active ? open('voyage', 'sail', 'ПЛЫТЬ ВСЕЙ КОМАНДОЙ…') : ''}
      ${open('tour', 'timer', g.solo ? 'ЗАПЛЫВ НА ВРЕМЯ' : 'ТУРНИР')}
      ${g.offline ? '' : open('top', 'cup', 'РЕКОРДЫ')}
      ${open('editor', 'user', 'ПЕРСОНАЖ')}
      ${open('help', 'help', 'КАК ИГРАТЬ')}
      ${open('settings', 'gear', 'НАСТРОЙКИ')}
      ${g.solo ? '' : item('data-a="copy"', 'link', `ПОЗВАТЬ ДРУЗЕЙ · ${esc(g.code)}`)}
      ${home ? item('data-a="home"', 'anchor', home) : ''}
      ${item('data-a="tolobby"', 'exit', g.solo ? 'В ЛОББИ' : 'В ЛОББИ К КОМАНДЕ')}
      </div>
      <div class="pfoot">${this.key('esc')}<span>НАЗАД</span></div></div>`;
  }
  /**
   * Первая рыбалка (этап 53): строка внизу экрана — кто говорит, что сказал и что сейчас делать. o = null — убрать.
   * o: { who, say, todo (html), n, of — сколько выучено из скольких, up — открыта панель: строка над ней, вверху }.
   * Истории (этап 51) говорят той же строкой: o.story — без «Пропустить», o.head — заголовок справа.
   */
  tutCard(o) {
    let box = this._tutBox;
    if (!o) {
      if (box && box.className !== 'tut') box.className = 'tut';
      return;
    }
    if (!box) {
      box = this._tutBox = el('div', 'tut');
      box.id = 'tut';
      $('#ui').appendChild(box);
    }
    const pad = this.g.input.device === 'pad';
    const skip = this.g.input.touch.on ? 'Пропустить — в меню' : `Пропустить — ${pad ? '<kbd class="g">☰</kbd>' : this.key('esc')} и «Пропустить обучение»`;
    const head = o.head ? esc(o.head) : `ПЕРВАЯ РЫБАЛКА · ${o.n}/${o.of}`;
    const html = `<div class="th"><b>${esc(o.who)}</b><span>${head}</span></div>${o.say ? `<div class="ts">${esc(o.say)}</div>` : ''}${o.todo ? `<div class="tt">${o.story ? ic('book') : ''}${o.todo}</div>` : ''}${o.up || o.story ? '' : `<div class="tk">${skip}</div>`}`;
    if (html !== this._tutHtml) {
      this._tutHtml = html;
      box.innerHTML = html;
    }
    const cls = `tut on${o.up ? ' up' : ''}${o.say ? ' talk' : ''}${o.story ? ' story' : ''}`;
    if (box.className !== cls) box.className = cls;
  }
  /** Стрелка на точку (x, z) по взгляду игрока: вверх — прямо, вправо — направо. */
  arrowTo(x, z) {
    const pl = this.g.player;
    const dx = x - pl.x;
    const dz = z - pl.z;
    const y = pl.yaw;
    const ang = Math.atan2(dx * Math.cos(y) - dz * Math.sin(y), -dx * Math.sin(y) - dz * Math.cos(y));
    return `<i class="arrow" style="transform:rotate(${(ang - Math.PI / 2).toFixed(2)}rad)">➤</i>`;
  }
  /** Силы от еды в углу экрана (этап 50а): «Сила 9:41», «Удача 3:05». left — buffLeft. */
  buffs(left) {
    let box = this._buffBox;
    if (!box) {
      box = this._buffBox = el('div', 'buffs');
      const tl = $('.hud-tl');
      if (tl) tl.append(box);
    }
    const html = ['power', 'luck'].filter((k) => left[k] > 0).map((k) => `<span class="bf ${k}">${ic('fire')}${BUFF[k].name} ${mmss(Math.ceil(left[k] / 1000))}</span>`).join('');
    if (html !== this._buffHtml) {
      this._buffHtml = html;
      box.innerHTML = html;
    }
  }
  // ───── кухня базы (этап 50а) ─────
  renderKitchen() {
    const g = this.g;
    const p = g.profile;
    const now = Date.now();
    const K = p.kitchen || {};
    const left = buffLeft(p, now);
    const near = g.treatTargets ? g.treatTargets() : [];
    const mins = (ms) => mmss(Math.ceil(ms / 1000));
    const cards = Object.entries(DISHES).map(([id, d]) => {
      const job = K[d.at];
      const cooking = job && job.dish === id;
      const busy = !!job && !cooking;
      const have = (p.dishes && p.dishes[id]) || 0;
      const pick = cookPick(p.cooler, id);
      const used = pick ? pick.map((i) => p.cooler[i]) : [];
      const what = d.buffs.map((b) => (b === 'power' ? `сила +${Math.round((BUFF.power.reel - 1) * 100)} %` : `удача +${Math.round((BUFF.luck.rare - 1) * 100)} %`)).join(' и ');
      const status = cooking
        ? `<span class="st">${d.at === 'smoke' ? 'Коптится' : 'Готовится'} — ещё ${mins(job.done - now)}</span>`
        : busy
          ? `<span class="st dim">${d.at === 'smoke' ? 'Коптильня' : 'Мангал'} занят</span>`
          : pick
            ? `<span class="st">Пойдёт: ${used.map((c) => `${esc(FISH_BY_ID[c.sp].name.toLowerCase())} ${fmtW(c.w)}`).join(', ')}</span>`
            : `<span class="st dim">Нужна ${esc(d.need)}</span>`;
      const treat = near.map((f) => `<button class="btn sm" data-a="treat" data-id="${id}" data-to="${f.id}" ${have ? '' : 'disabled'}><span>УГОСТИТЬ ${esc(f.name.toUpperCase())}</span></button>`).join('');
      return `<div class="dcard ${cooking ? 'busy' : ''}"><div class="dt">${ic('fire')}<b>${esc(d.name)}</b><span class="dq">с собой: ${have}</span></div>
        <div class="dw">${esc(d.need[0].toUpperCase() + d.need.slice(1))} · ${d.at === 'smoke' ? 'в коптильне' : 'на мангале'} ${d.sec >= 60 ? `${Math.round(d.sec / 60)} мин` : `${d.sec} с`} · ${what} на ${d.min} мин</div>
        ${status}
        <div class="row2"><button class="btn sm pri" data-a="cook" data-id="${id}" ${pick && !job ? '' : 'disabled'}><span>${d.at === 'smoke' ? 'КОПТИТЬ' : 'ГОТОВИТЬ'}</span></button><button class="btn sm" data-a="eat" data-id="${id}" ${have ? '' : 'disabled'}><span>СЪЕСТЬ</span></button>${treat}</div></div>`;
    }).join('');
    const on = (k) => (left[k] > 0 ? `<b>${BUFF[k].name}</b> — ещё ${mins(left[k])}` : `${BUFF[k].name} — нет`);
    this.screen.innerHTML = `<div class="dim"></div><div class="center kitp">
      <h1>КУХНЯ</h1>
      <div class="cbody">
      <p class="hint">Из улова — блюда в дорогу. Съел — на время сила на вываживание или удача. Рыба берётся из садка: самая дешёвая из подходящих. Блюдо можно отдать другу, если он рядом.</p>
      ${cards}
      <p class="hint">Сейчас: ${on('power')} · ${on('luck')}</p>
      <button class="btn pri" data-a="close"><span>ГОТОВО</span>${ic('arrow')}</button></div></div>`;
  }

  // ───── вечер на базе (этап 50в) ─────
  /** Плашка вверху экрана: дартс, гитара или гонка (одна на всех). */
  eveBox() {
    let b = this._eveBox;
    if (!b) {
      b = this._eveBox = document.createElement('div');
      b.id = 'evehud';
      document.body.appendChild(b);
    }
    return b;
  }
  dartsHud(s) {
    const b = this.eveBox();
    if (!s) return void (b.className = '');
    b.className = 'on darts';
    b.innerHTML = `<b>ДАРТС</b><span>дротик ${Math.min(s.n + 1, 9)} из 9</span><span class="sum">${s.sum}</span>${s.hit ? `<i>${esc(s.hit)}</i>` : ''}<em>${this.key('primary')} бросок · ${this.key('use')} хватит</em>`;
  }
  guitarHud(s) {
    const b = this.eveBox();
    if (!s) return void (b.className = '');
    b.className = 'on guitar';
    const ch = s.chords.map((n, k) => `<span class="${s.on === k ? 'hot' : ''}"><kbd>${k + 1}</kbd>${esc(n)}</span>`).join('');
    b.innerHTML = `<b>ГИТАРА</b><div class="chords">${ch}</div><em><kbd>9</kbd> ${s.song != null ? `играет «${esc(s.songs[s.song])}» — 9 дальше` : 'песня сама'} · Shift — бой вверх · ${this.key('use')} встать</em>`;
  }
  raceHud(s) {
    const b = this.eveBox();
    if (!s) return void (b.className = '');
    b.className = 'on race';
    const title = s.title || 'ГОНКА';
    if (s.count != null) {
      b.innerHTML = `<b>${esc(title)}</b><span class="big">${s.count > 0 ? s.count : 'СТАРТ!'}</span><em>${esc(s.sub || 'к старту — перед причалом, потом буйки по порядку')}</em>`;
      return;
    }
    const pl = this.g.player;
    const dx = s.next.x - s.x;
    const dz = s.next.z - s.z;
    const y = pl.yaw;
    const ang = Math.atan2(dx * Math.cos(y) - dz * Math.sin(y), -dx * Math.sin(y) - dz * Math.cos(y));
    const d = Math.hypot(dx, dz);
    // «➤» смотрит вправо: прямо по курсу — четверть оборота назад, вверх
    // регата (этап 63): круг, буёк на круге и место среди яхт
    const where = s.finish ? 'финиш — у причала' : s.laps ? `круг ${s.lap} из ${s.laps}, буёк ${s.mark} из ${s.marks}` : `буёк ${s.i + 1} из ${s.n - 1}`;
    b.innerHTML = `<b>${esc(title)}</b><span class="sum">${raceTime(s.t)}</span><i class="arrow" style="transform:rotate(${(ang - Math.PI / 2).toFixed(3)}rad)">➤</i><span>${where} · ${Math.round(d)} м${s.place ? ` · место ${s.place} из ${s.of}` : ''}</span>`;
  }
  /** Заставка общего плавания: море, надпись — до перезагрузки страницы. */
  voyage(name, by) {
    let v = $('#voyage');
    if (!v) {
      v = document.createElement('div');
      v.id = 'voyage';
      document.body.appendChild(v);
    }
    v.innerHTML = `<div class="vw"><i></i><i></i><i></i></div><div class="vt"><small>${by ? `${esc(by)} ведёт лодку` : 'Команда отправляется'}</small><b>${esc(name)}</b><span>плывём всей командой…</span></div>`;
    requestAnimationFrame(() => v.classList.add('on'));
  }
  /** Кость домино рисунком: a, b — точки половинок; horiz — лёжа. */
  domSvg(a, b, horiz = false, cls = '') {
    const P = { 0: [], 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
    const W = horiz ? 64 : 34;
    const H = horiz ? 34 : 64;
    const half = (n, ox, oy) => P[n].map((i) => `<circle cx="${ox + 6 + (i % 3) * 8.5}" cy="${oy + 6 + Math.floor(i / 3) * 8.5}" r="2.6"/>`).join('');
    const dots = horiz ? half(a, 2, 2) + half(b, 32, 2) : half(a, 2, 2) + half(b, 2, 32);
    const line = horiz ? '<path d="M32 4v26"/>' : '<path d="M4 32h26"/>';
    return `<svg class="dom ${cls}" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="5"/>${line}<g>${dots}</g></svg>`;
  }
  renderDomino() {
    const g = this.g;
    const D = g.dom;
    let body = '';
    if (!D) {
      const foes = g.domFoes();
      const ask = g.domAsk ? g.players.get(g.domAsk.from) : null;
      body = `<p class="hint">Двойная шестёрка: по семь костей, кладут к концам цепочки; нечем ходить — берут из «базара». Выложил все — победа и очки по точкам соперника; ходить некому — «рыба», выигрывает тот, у кого точек меньше.</p>
        ${ask ? `<div class="hcard"><div class="dt">${ic('domino')}<b>${esc(ask.card.name)} зовёт сыграть</b></div><div class="row2"><button class="btn sm pri" data-a="dacc"><span>СЕСТЬ ЗА СТОЛ</span></button></div></div>` : ''}
        <div class="hcard"><div class="dt">${ic('domino')}<b>С кем играть</b><span class="dq">побед: ${g.profile.stats.domino || 0}</span></div>
        <div class="row2 wrap">${foes.map((f) => `<button class="btn sm ${f.bot ? '' : 'pri'}" data-a="dstart" data-id="${f.id}"><span>${f.bot ? 'С ЖИТЕЛЕМ' : 'С ДРУГОМ'} — ${esc(f.name.toUpperCase())}</span></button>`).join('')}</div>
        ${foes.length < 2 && !g.solo ? '<p class="hint">Друг тоже может сесть за стол: позовите его подойти поближе.</p>' : ''}</div>`;
    } else {
      const G0 = D.g;
      const mine = G0.hands[D.me];
      const myTurn = !G0.over && G0.turn === D.me;
      const can = canMove(G0, D.me);
      const line = G0.line.length ? G0.line.map(([a, b]) => this.domSvg(a, b, a !== b, a === b ? 'dbl' : '')).join('') : '<span class="hint">Стол пуст — первый ход ставит любую кость</span>';
      const hand = mine
        .map((t, i) => {
          const ok = myTurn && fits(G0, t).length > 0;
          const pick = this.domPickI === i;
          return `<button class="dt ${ok ? 'ok' : ''} ${pick ? 'pick' : ''}" data-a="dtile" data-id="${i}" ${ok ? '' : 'disabled'}>${this.domSvg(t[0], t[1])}</button>`;
        })
        .join('');
      const pickRow = this.domPickI != null && myTurn ? `<div class="row2"><button class="btn sm" data-a="dend" data-id="L"><span>◀ К ЛЕВОМУ КОНЦУ</span></button><button class="btn sm" data-a="dend" data-id="R"><span>К ПРАВОМУ КОНЦУ ▶</span></button></div>` : '';
      const status = G0.over
        ? G0.over.winner < 0
          ? 'Ничья'
          : G0.over.winner === D.me
            ? `Победа! +${G0.over.pts} очков${G0.over.why === 'fish' ? ' («рыба»)' : ''}`
            : `Выиграл ${esc(D.foe)}${G0.over.why === 'fish' ? ' («рыба»)' : ''}`
        : myTurn
          ? can
            ? 'Ваш ход: нажмите на кость'
            : G0.pool.length
              ? 'Ходить нечем — возьмите из базара'
              : 'Ходить нечем, базар пуст — пропустите ход'
          : `Ходит ${esc(D.foe)}…`;
      body = `<div class="domhead"><span>${esc(D.foe)}: ${G0.hands[1 - D.me].length} ${G0.hands[1 - D.me].length === 1 ? 'кость' : 'костей'}</span><span>базар: ${G0.pool.length}</span><span>у вас точек: ${domPips(mine)}</span></div>
        <div class="domline">${line}</div>
        <p class="domst ${G0.over ? 'over' : myTurn ? 'my' : ''}">${status}</p>
        <div class="domhand">${hand}</div>${pickRow}
        <div class="row2">${G0.over ? '<button class="btn sm pri" data-a="dnew"><span>ЕЩЁ ПАРТИЮ</span></button>' : `<button class="btn sm" data-a="ddraw" ${myTurn && !can && G0.pool.length ? '' : 'disabled'}><span>ВЗЯТЬ ИЗ БАЗАРА</span></button><button class="btn sm" data-a="dpass" ${myTurn && !can && !G0.pool.length ? '' : 'disabled'}><span>ПРОПУСТИТЬ</span></button>`}</div>`;
    }
    this.screen.innerHTML = `<div class="dim"></div><div class="center kitp domp">
      <h1>ДОМИНО</h1>
      <div class="cbody">${body}
      <button class="btn pri" data-a="close"><span>${D && !D.g.over ? 'ОТЛОЖИТЬ' : 'ГОТОВО'}</span>${ic('arrow')}</button></div></div>`;
  }
  /** Морская карта: куда плыть всей командой. */
  renderVoyage() {
    const g = this.g;
    const lvl = levelInfo(g.profile.xp).lvl;
    const cards = LOCATIONS.map((L) => {
      const here = L.id === LOC_ID;
      const lock = lvl < L.level;
      return `<button class="vcard ${here ? 'here' : ''}" data-a="vgo" data-id="${L.id}" ${here || lock ? 'disabled' : ''}><img src="${L.img}" alt=""><b>${esc(L.name)}</b><span>${here ? 'вы здесь' : lock ? `с ${L.level}-го уровня` : esc(L.sub || '')}</span></button>`;
    }).join('');
    const n = g.solo ? 1 : 1 + [...g.players.values()].length;
    this.screen.innerHTML = `<div class="dim"></div><div class="center kitp voyp">
      <h1>КУДА ПЛЫВЁМ</h1>
      <div class="cbody"><p class="hint">${n > 1 ? `Плывёт вся команда — ${n} человек: все окажутся на новой локации вместе, на причале у лодок.` : 'Лодка уходит на другую локацию — вы окажетесь на её причале.'}</p>
      <div class="vgrid">${cards}</div>
      <button class="btn" data-a="close"><span>ОСТАТЬСЯ</span></button></div></div>`;
  }

  /** Записка или журнал, найденные в месте (этап 57): заголовок, строки, внизу — что это за находка. */
  renderNote() {
    const o = this.popts || {};
    const lines = (o.lines || []).map((t) => `<p>${esc(t)}</p>`).join('');
    // карта из бутылки (этап 63) — картинкой над текстом
    const img = o.img && /^data:image\/(jpeg|png);base64,/.test(o.img) ? `<img class="notemap" src="${o.img}" alt="">` : '';
    this.screen.innerHTML = `<div class="dim"></div><div class="center kitp notep">
      <h1>${esc(o.title || 'ЗАПИСКА')}</h1>
      <div class="cbody"><div class="paper">${img}${lines}</div>${o.foot ? `<p class="hint gold">${esc(o.foot)}</p>` : ''}
      <button class="btn" data-a="close"><span>ЗАКРЫТЬ</span></button></div></div>`;
  }

  // ───── домик и лодка (этап 50б) ─────
  renderHome() {
    const g = this.g;
    const p = g.profile;
    const h = p.home;
    const tab = this.homeTab || 'house';
    const seg = (id, icon, name) => `<button class="btn sm ${tab === id ? 'cy' : ''}" data-a="htab" data-id="${id}">${ic(icon)}<span>${name}</span></button>`;
    const price = (n) => `${ic('coin')}<span>${fmtCoins(n)}</span>`;
    const coins = p.coins;
    const host = g.houseHost ? g.houseHost() : null;
    let body = '';
    if (tab === 'house') {
      if (!h.house) {
        const guest = host && !host.me ? `<p class="hint">Сейчас на мостках — домик <b>${esc(host.name)}</b>: в гости можно заходить, дверь открывается сама.</p>` : '';
        body = `<div class="hcard"><div class="dt">${ic('house')}<b>Домик рыбака</b><span class="dq">${price(HOME_PRICE.house)}</span></div>
          <div class="dw">На западных мостках базы, в конце дорожки от лавки. Внутри: стена трофеев (рекорд, кубки турниров, медали заплывов), полка находок — бутылки с записками и сундучки, доска с вашими снимками, кровать, стол и место под аквариум. Друзья в комнате видят ваш домик и заходят в гости.</div>
          <div class="row2"><button class="btn sm pri" data-a="hbuy" ${coins >= HOME_PRICE.house ? '' : 'disabled'}><span>КУПИТЬ — ${fmtCoins(HOME_PRICE.house)}</span></button>${coins >= HOME_PRICE.house ? '' : `<span class="st dim">не хватает ${fmtCoins(HOME_PRICE.house - coins)}</span>`}</div></div>${guest}`;
      } else {
        const best = g.homeBest ? g.homeBest() : null;
        const row = (k, v) => `<div class="hrow"><span>${k}</span><b>${v}</b></div>`;
        body = `<div class="hcard"><div class="dt">${ic('house')}<b>Ваш домик</b><span class="dq">на западных мостках</span></div>
          ${row('Рекорд на щите', best ? `${esc(FISH_BY_ID[best.sp].name)} · ${fmtW(best.w)}` : 'пока нет')}
          ${row('Кубки турниров', Math.min(5, p.stats.tours || 0) + ((p.stats.tours || 0) > 5 ? ` (всего ${p.stats.tours})` : ''))}
          ${row('Медали заплывов', Math.min(6, p.stats.medals || 0) + ((p.stats.medals || 0) > 6 ? ` (всего ${p.stats.medals})` : ''))}
          ${row('Находки на полке', `бутылок ${h.finds.bottle}, сундучков ${h.finds.chest}`)}
          ${row('Аквариум', h.aqua ? `рыбок ${h.tank.length} из ${TANK_MAX}` : 'нет')}
          <p class="hint">На доске у двери — шесть последних снимков из телефона (фоторежим — F, открытка с уловом — P).</p></div>`;
      }
    } else if (tab === 'aqua') {
      if (!h.house) body = '<p class="hint">Аквариум ставят в домике — сначала нужен домик.</p>';
      else if (!h.aqua) {
        body = `<div class="hcard"><div class="dt">${ic('fish')}<b>Аквариум</b><span class="dq">${price(HOME_PRICE.aqua)}</span></div>
          <div class="dw">Стеклянный, с подсветкой, грунтом и водорослями — на тумбе у южной стены. В нём живёт пойманная мелочь — до ${TANK_MAX} рыбок не тяжелее ${fmtW(TANK_W)}: принесите их домой в садке.</div>
          <div class="row2"><button class="btn sm pri" data-a="abuy" ${coins >= HOME_PRICE.aqua ? '' : 'disabled'}><span>КУПИТЬ — ${fmtCoins(HOME_PRICE.aqua)}</span></button></div></div>`;
      } else {
        const inside = g.inHouseNow ? g.inHouseNow() : false;
        const tank = h.tank.length
          ? h.tank.map((f, i) => `<div class="hrow"><span>${esc(FISH_BY_ID[f.sp].name)} · ${fmtW(f.w)}</span><button class="btn sm" data-a="trel" data-id="${i}"><span>ОТПУСТИТЬ</span></button></div>`).join('')
          : '<p class="hint">В аквариуме пока пусто.</p>';
        const can = tankable(p);
        const add = !inside
          ? '<p class="hint">Рыбку пускают дома, у аквариума: зайдите в домик с уловом в садке.</p>'
          : can.length
            ? can.map((i) => `<div class="hrow"><span>${esc(FISH_BY_ID[p.cooler[i].sp].name)} · ${fmtW(p.cooler[i].w)}</span><button class="btn sm pri" data-a="tadd" data-id="${i}" ${h.tank.length < TANK_MAX ? '' : 'disabled'}><span>В АКВАРИУМ</span></button></div>`).join('')
            : `<p class="hint">В садке нет мелочи до ${fmtW(TANK_W)}.</p>`;
        body = `<div class="hcard"><div class="dt">${ic('fish')}<b>В аквариуме</b><span class="dq">${h.tank.length} из ${TANK_MAX}</span></div>${tank}</div>
          <div class="hcard"><div class="dt">${ic('fish')}<b>Из садка</b></div>${add}</div>`;
      }
    } else if (tab === 'finds') {
      const nb = h.finds.bottle || 0;
      const nc = h.finds.chest || 0;
      const notes = [];
      for (let k = nb; k >= 1 && notes.length < 12; k--) notes.push(`<div class="note"><span>№ ${k}</span><p>${esc(noteOf(k))}</p></div>`);
      body = `<p class="hint">Бутылки с записками и сундучки попадаются на крючок вместо рыбы. Каждая находка ложится на полку в домике (там помещается ${6} бутылок и ${3} сундучка), а записку можно прочитать здесь.</p>
        <div class="hcard"><div class="dt">${ic('list')}<b>Находки</b><span class="dq">бутылок ${nb} · сундучков ${nc}</span></div>${notes.length ? notes.join('') : '<p class="hint">Пока ни одной бутылки с запиской.</p>'}</div>`;
    } else {
      if (!g.ownBoat()) body = `<p class="hint">Своя лодка продаётся в лавке, раздел «Разное» — ${fmtCoins(ITEMS.boat.price)} монет. Её можно покрасить, назвать и поднять на ней свой флаг.</p>`;
      else {
        const bl = this.bl || p.boatLook;
        const cost = boatLookPrice(p, bl);
        const sw = PAINTS.map((c) => `<button class="sw ${bl.paint === c.id ? 'on' : ''}" data-a="bpaint" data-id="${c.id}" title="${esc(c.name)}"><i style="background:${c.c || 'linear-gradient(135deg,#f3f1ea 50%,#b9b2a2 50%)'}"></i><span>${esc(c.name)}</span></button>`).join('');
        const fl = FLAGS.map((f) => `<button class="btn sm ${bl.flag === f.id ? 'cy' : ''}" data-a="bflag" data-id="${f.id}"><span>${esc(f.name)}</span></button>`).join('');
        const sonar = g.fishing && g.fishing.kit && g.fishing.kit.sonar ? 'есть — у руля, рядом с вами' : 'нет: купите эхолот в лавке («Разное»), и экран встанет у руля';
        body = `<div class="hcard"><div class="dt">${ic('anchor')}<b>Имя на борту</b><span class="dq">бесплатно</span></div>
          <input id="bname" class="tinp" maxlength="${BOAT_NAME_MAX}" value="${esc(cleanBoatName(bl.name))}" placeholder="Например, «Чайка»"></div>
          <div class="hcard"><div class="dt">${ic('anchor')}<b>Краска борта</b><span class="dq">${fmtCoins(HOME_PRICE.paint)} за смену</span></div><div class="swatches">${sw}</div></div>
          <div class="hcard"><div class="dt">${ic('anchor')}<b>Флаг на носу</b><span class="dq">${fmtCoins(HOME_PRICE.flag)} за смену · вымпел бесплатно</span></div><div class="row2 wrap">${fl}</div></div>
          <p class="hint">Экран эхолота в лодке: ${sonar}.</p>
          <div class="row2"><button class="btn sm pri" data-a="bapply" ${coins >= cost ? '' : 'disabled'}><span>${cost ? `ПРИМЕНИТЬ — ${fmtCoins(cost)}` : 'СОХРАНИТЬ'}</span></button></div>`;
      }
    }
    this.screen.innerHTML = `<div class="dim"></div><div class="center kitp homep">
      <h1>ДОМИК И ЛОДКА</h1>
      <div class="seg">${seg('house', 'house', 'ДОМИК')}${seg('aqua', 'fish', 'АКВАРИУМ')}${seg('finds', 'list', 'НАХОДКИ')}${seg('boat', 'anchor', 'ЛОДКА')}</div>
      <div class="cbody">${body}
      <p class="hint">Монет: ${fmtCoins(coins)}</p>
      <button class="btn pri" data-a="close"><span>ГОТОВО</span>${ic('arrow')}</button></div></div>`;
  }

  // ───── телефон рыбака (этап 50а) ─────
  renderPhone() {
    const g = this.g;
    const p = g.profile;
    const tab = this.phoneTab || 'msg';
    const seg = (id, icon, name) => `<button class="btn sm ${tab === id ? 'cy' : ''}" data-a="ptab" data-id="${id}">${ic(icon)}<span>${name}</span></button>`;
    let body = '';
    if (tab === 'photo') {
      body = '<div class="palbum"><p class="hint">Загружаю снимки…</p></div>';
      const v = this.photoView;
      listPhotos().then((list) => {
        if (this.panel !== 'phone' || (this.phoneTab || 'msg') !== 'photo') return;
        const box = this.screen.querySelector('.palbum');
        if (!box) return;
        const big = v != null ? list.find((x) => x.id === v) : null;
        if (big) {
          box.innerHTML = `<div class="pbig"><img src="${big.url}" alt=""><div class="cap"><b>${esc(big.head)}</b><span>${esc(big.when)}</span></div>
            <div class="row2"><button class="btn sm" data-a="pview" data-id=""><span>НАЗАД</span></button><button class="btn sm" data-a="pdl" data-id="${big.id}">${ic('download')}<span>СКАЧАТЬ</span></button><button class="btn sm" data-a="pdel" data-id="${big.id}"><span>УДАЛИТЬ</span></button></div></div>`;
          return;
        }
        box.innerHTML = list.length
          ? `<div class="pgrid">${list.map((x) => `<button class="pth" data-a="pview" data-id="${x.id}"><img src="${x.url}" alt=""><span>${esc(x.head)}</span></button>`).join('')}</div>`
          : '<p class="hint">Альбом пуст. Открытки — с уловом в руках (P) или из фоторежима (F) — лягут сюда сами.</p>';
      });
    } else if (tab === 'wx') {
      const T = g.nowSec ? g.nowSec() : 0;
      const seed = g.seed || '';
      const icon = { clear: 'sun', cloudy: 'cloud', rain: 'rain', storm: 'storm', fog: 'fog' };
      const PART = { dawn: 1.2, day: 1, dusk: 1.2, night: 0.85 };
      const rows = [0, 1, 2, 3, 4].map((i) => {
        const t = T + i * WEATHER_PERIOD;
        const w = weatherAt(seed, t, g.forceWx || null);
        const hour = g.hourAt ? g.hourAt(t) : 12;
        const part = dayPart(hour);
        const k = w.bite * (PART[part] || 1);
        const bite = k > 1.35 ? ['отличный', 'ok'] : k > 1.12 ? ['хороший', 'ok'] : k >= 0.95 ? ['обычный', ''] : ['слабый', 'bad'];
        return `<div class="wrow">${ic(icon[w.kind] || 'sun')}<span class="when">${i ? `через ${i * Math.round(WEATHER_PERIOD / 60)} мин` : 'сейчас'}<em>${fmtClock(hour)}</em></span><b>${esc(WEATHER[w.kind].name)}</b><span class="bite ${bite[1]}">клёв ${bite[0]}</span></div>`;
      }).join('');
      body = `${rows}<p class="hint">В дождь, грозу и туман рыба берёт охотнее, на заре и в сумерках — тоже. Прогноз — для всей комнаты: погода у всех одна.</p>`;
    } else if (tab === 'top') {
      const recs = Object.entries(p.journal || {})
        .filter(([sp, j]) => FISH_BY_ID[sp] && j && j.best > 0)
        .sort((a, b) => b[1].best - a[1].best)
        .slice(0, 10);
      const day = g.roomBest;
      body = `${day ? `<div class="rbest">${ic('crown')}<span>Лучшая рыба комнаты сегодня: <b>${esc(day.name)}</b> — ${esc(FISH_BY_ID[day.sp] ? FISH_BY_ID[day.sp].name.toLowerCase() : '')}, ${fmtW(day.w)}</span></div>` : ''}
        ${recs.length ? recs.map(([sp, j], i) => `<div class="trow"><i>${i + 1}</i><img src="${fishIcon(sp)}" alt=""><span class="nm" style="color:${rarTint(FISH_BY_ID[sp].rar)}">${esc(FISH_BY_ID[sp].name)}</span><span class="w">${fmtW(j.best)}</span><span class="who">${j.at ? new Date(j.at).toLocaleDateString('ru-RU') : ''}${j.by ? ` · подсачил ${esc(j.by)}` : ''}</span></div>`).join('') : '<p class="hint">Рекордов пока нет — первая рыба станет первым рекордом.</p>'}`;
      // места, куда можно зайти (этап 57): где был и что нашёл; где не был — только где искать
      const pc = placesCount(p);
      body += `<p class="hint plh">Места: найдено ${pc.got} из ${pc.all}</p>` + Object.entries(PLACES).map(([id, P]) => {
        const o = (p.places && p.places[id]) || {};
        const what = o.at ? P.finds.map((k) => `${o[k] ? '✓' : '—'} ${FIND_NAMES[k]}`).join(' · ') : P.where;
        return `<div class="plrow"><i>${o.at ? '✓' : '?'}</i><span class="nm">${esc(P.name)}</span><span class="who">${esc(what)}</span></div>`;
      }).join('');
    } else {
      const O = g.ordersNow ? g.ordersNow() : null;
      const atMarket = g.atMarket ? g.atMarket() : false;
      const list = O ? O.list : [];
      body = list.map((o) => {
        const f = FISH_BY_ID[o.sp];
        const done = O.done.includes(o.id);
        const pick = orderPick(p.cooler, o);
        const have = p.cooler.filter((c) => c && !c.junk && !c.cheat && c.sp === o.sp && c.w >= o.minW).length;
        const btn = done ? `<span class="ok">${ic('check')}ОТДАНО</span>` : `<button class="btn sm pri" data-a="ogive" data-id="${o.id}" ${pick && atMarket ? '' : 'disabled'}><span>ОТДАТЬ</span></button>`;
        return `<div class="msg ${done ? 'done' : ''}"><div class="mh"><b>${esc(o.from)}</b><span>${coin(o.coins)} · опыт +${o.xp}</span></div>
          <p>${esc(orderText(o))}</p>
          <div class="mf"><img src="${fishIcon(o.sp)}" alt=""><span>${done ? 'Спасибо!' : `в садке ${Math.min(have, o.n)} из ${o.n}${!orderHere(o, LOC_ID) ? ' · здесь не ловится' : ''}${pick && !atMarket ? ' · отдать — у рынка' : ''}`}</span>${btn}</div></div>`;
      }).join('') || '<p class="hint">Сообщений пока нет.</p>';
      body += '<p class="hint">Заказы новые каждый день. Платят вдвое против рынка; рыбу отдают у рынка на базе — скупщик передаст.</p>';
    }
    const clock = fmtClock(g.hours || 12);
    this.screen.innerHTML = `<div class="dim"></div><div class="center phonep"><div class="phone">
      <div class="phead"><span>${clock}</span><b>ТЕЛЕФОН</b><span>${esc(LOC.place || '')}</span></div>
      <div class="seg">${seg('msg', 'list', 'ЗАКАЗЫ')}${seg('wx', 'sun', 'ПОГОДА')}${seg('photo', 'image', 'ФОТО')}${seg('top', 'cup', 'РЕКОРДЫ')}</div>
      <div class="pbody">${body}</div>
      <button class="btn pri" data-a="close"><span>УБРАТЬ</span>${ic('arrow')}</button></div></div>`;
  }
  renderQuests() {
    const g = this.g;
    const p = g.profile;
    const lv = levelInfo(p.xp).lvl;
    const qs = p.quests;
    const cards = (qs ? qs.list : []).map((q) => {
      const r = questReward(q, lv);
      const k = q.done ? 1 : clamp(q.c / q.n, 0, 1);
      return `<div class="qcard ${q.done ? 'done' : ''}"><div class="qt">${questImg(q.k)}<span class="tier t${q.tier}">${TIER[q.tier] || ''}</span><b>${esc(questText(q, LOC_ID))}</b>${q.done ? ic('check') : ''}</div>
        <div class="pbar"><i style="width:${Math.round(k * 100)}%"></i></div>
        <div class="qr"><span>${esc(questCount(q)) || (q.done ? 'готово' : 'ещё не сделано')}</span><span class="rw">${coin(r.coins)}<i class="sep"></i>ОПЫТ +${r.xp}</span></div></div>`;
    }).join('');
    const all = qs && qs.list.every((q) => q.done);
    this.screen.innerHTML = `<div class="dim"></div><div class="center questp">
      <h1>ЗАДАНИЯ</h1>
      <div class="cbody">
      ${this.storyCard()}
      <h3 class="qsec">ЗАДАНИЯ ДНЯ</h3>
      ${cards || '<p>Задания появятся, как только вы выйдете на рыбалку.</p>'}
      <p class="qbonus">${questImg('bonus')}<span>${all ? 'Все три выполнены — премия получена. ' : `За все три — премия: <b class="y">${fmtCoins(Math.round((QUEST_BONUS * Math.min(6, 1 + 0.15 * (lv - 1))) / 5) * 5)} монет</b>. `}Задания у всех рыбаков в этот день одинаковые — их удобно делать вместе. Новые появятся в полночь.</span></p>
      <button class="btn pri" data-a="close"><span>ПОНЯТНО</span>${ic('arrow')}</button></div></div>`;
  }
  /** История локации в панели «Задания» (этап 51): кто рассказывает, шаг, цель и награда; ниже — как дела в других местах. */
  storyCard() {
    const p = this.g.profile;
    const st = STORIES[LOC_ID];
    let html = '';
    if (st) {
      const at = storyAt(p, LOC_ID);
      const dots = st.steps.map((_, i) => `<i class="${at.done || i < at.s ? 'ok' : i === at.s ? 'on' : ''}"></i>`).join('');
      let body;
      if (!at.started) body = `<p class="say">${this.g.state === 'world' ? 'История начнётся, как только закроете панель: её расскажет житель этих мест.' : 'История начнётся, когда выйдете на рыбалку: её расскажет житель этих мест.'}</p>`;
      else if (at.done) body = `<p class="say"><b>${esc(st.who)}:</b> <span class="q">${esc(st.end)}</span></p><div class="qr"><span>История пройдена</span></div>`;
      else {
        const n = at.step.goal.n || 1;
        const [coins, xp] = STORY_REWARD[at.s] || STORY_REWARD[STORY_REWARD.length - 1];
        body = `<p class="say"><b>${esc(st.who)}:</b> <span class="q">${esc(at.step.say)}</span></p>
          <div class="sg">${ic('book')}<b>${esc(storyGoalText(at.step))}</b></div>
          <div class="pbar"><i style="width:${Math.round(clamp(at.c / n, 0, 1) * 100)}%"></i></div>
          <div class="qr"><span>Шаг ${at.s + 1} из ${st.steps.length}${n > 1 ? ` · сделано ${at.c} из ${n}` : ''}</span><span class="rw">${coin(coins)}<i class="sep"></i>ОПЫТ +${xp}</span></div>`;
      }
      html += `<div class="qcard story ${at.done ? 'done' : ''}"><div class="qt"><span class="tier ts">ИСТОРИЯ</span><b>${esc(st.title)}</b>${at.done ? ic('check') : ''}<span class="dots">${dots}</span></div>${body}</div>`;
    }
    const others = Object.keys(STORIES).filter((id) => id !== LOC_ID).map((id) => {
      const a = storyAt(p, id);
      return `<span class="${a.done ? 'ok' : a.started ? 'on' : ''}">${esc(locOf(id).name)} — ${a.done ? 'пройдена' : a.started ? `шаг ${a.s + 1} из ${a.st.steps.length}` : 'не начата'}</span>`;
    }).join('');
    return `${html}<p class="qother"><b>Истории других мест:</b> ${others}</p>`;
  }
  renderTour() {
    const g = this.g;
    const t = g.tour;
    const sel = (this.tr = this.tr || { kind: 'big', len: 300 });
    const res = g.lastTour;
    const unit = (kind) => (kind === 'count' ? '' : ' кг');
    const n1 = (v) => String(v).replace('.', ',');
    const rowsOf = (kind, table, me) => table.map((r) => `<div class="tr ${r.id === me ? 'me' : ''}"><i>${r.place || '—'}</i><span>${esc(r.name)}${r.id === me ? ' (вы)' : ''}</span><b>${r.place ? tourScoreText(kind, r.s) : 'без улова'}</b></div>`).join('');
    let body = '';
    if (res && (this.popts.result || !t)) {
      body += `<div class="tres"><h2>${res.solo ? 'ИТОГИ ЗАПЛЫВА' : 'ИТОГИ ТУРНИРА'} · ${TOURS[res.kind].name}</h2>
        ${rowsOf(res.kind, res.table, res.me) || '<p>Никто ничего не поймал.</p>'}
        ${res.place ? `<div class="tprize">${res.solo ? (res.medal ? `МЕДАЛЬ: ${MEDALS[res.medal].toUpperCase()}` : 'БЕЗ МЕДАЛИ') : `ВАШЕ МЕСТО: ${res.place}`}${res.prize ? `<i class="sep"></i>ПРИЗ ${coin(res.prize)}` : ''}</div>` : ''}</div>`;
    }
    if (t) {
      const now = g.tourNow();
      const table = tourTable(t.kind, [...t.scores.values()]);
      const mine = t.solo || t.by === g.me.id;
      body += `<h3>${now < t.start ? 'СТАРТ ЧЕРЕЗ НЕСКОЛЬКО СЕКУНД' : `ИДЁТ · ОСТАЛОСЬ ${mmss(Math.ceil((t.end - now) / 1000))}`}</h3>
        <p><b>${TOURS[t.kind].name}.</b> ${TOURS[t.kind].hint}.</p>
        ${rowsOf(t.kind, table, g.me.id) || '<p>Пока никто ничего не поймал.</p>'}
        ${mine ? '<button class="btn" data-a="tstop"><span>ЗАВЕРШИТЬ ДОСРОЧНО</span></button>' : ''}`;
    } else if (!this.popts.result) {
      const host = g.solo || g.me.id === g.hostId;
      const hostName = host ? '' : (g.players.get(g.hostId) || { card: { name: 'хозяин комнаты' } }).card.name;
      const tg = tourTargets(sel.kind, sel.len, g.fishing.kit);
      const n = Math.max(2, g.roster().length);
      // выбранное — бирюзовое, как всюду в меню
      body += `<p>${g.solo ? 'Заплыв на время: наловите на медаль, пока идут часы. Пороги зависят от вашей снасти.' : 'Соревнование для всей комнаты: кто больше наловит за отведённое время. Очки считаются сами, по улову.'}</p>
        <h3>ВО ЧТО ИГРАЕМ</h3>
        <div class="opt3">${Object.keys(TOURS).map((k) => `<button class="btn sm ${k === sel.kind ? 'cy' : 'ghost'}" data-a="tkind" data-id="${k}"><span>${TOURS[k].name}</span></button>`).join('')}</div>
        <p>${TOURS[sel.kind].hint}. Хлам не считается.</p>
        <h3>СКОЛЬКО ВРЕМЕНИ</h3>
        <div class="opt3">${TOUR_LENS.map((l) => `<button class="btn sm ${l === sel.len ? 'cy' : 'ghost'}" data-a="tlen" data-id="${l}"><span>${l / 60} МИН</span></button>`).join('')}</div>
        <p>${g.solo ? `Медали: бронза — ${n1(tg[0])}${unit(sel.kind)}, серебро — ${n1(tg[1])}${unit(sel.kind)}, золото — ${n1(tg[2])}${unit(sel.kind)}. Призы: ${[1, 2, 3].map((m) => medalPrize(m, sel.len)).join(', ')} монет.` : `Призы на ${n} рыбаков: первое место — ${tourPrize(1, n, sel.len)} монет, второе — ${tourPrize(2, n, sel.len)}${n > 2 ? `, третье — ${tourPrize(3, n, sel.len)}` : ''}. Остальным, кто что-то поймал, — по 10.`}</p>
        ${g.state !== 'world' ? '<p class="y">Турнир запускается на рыбалке: начните её и откройте это меню клавишей T.</p>' : host ? `<button class="btn pri" data-a="tstart">${ic('cup')}<span>${g.solo ? 'НАЧАТЬ ЗАПЛЫВ' : 'ОБЪЯВИТЬ ТУРНИР'}</span>${ic('arrow')}</button>` : `<p class="y">Турнир запускает хозяин комнаты — ${esc(hostName)}.</p>`}`;
    }
    this.screen.innerHTML = `<div class="dim"></div><div class="center tourp">
      <h1>${g.solo ? 'ЗАПЛЫВ НА ВРЕМЯ' : 'ТУРНИР'}</h1>
      <div class="cbody">${body}
      <button class="btn ${t || this.popts.result ? 'pri' : 'ghost'}" data-a="close"><span>${t ? 'К РЫБАЛКЕ' : this.popts.result ? 'ПОНЯТНО' : 'НАЗАД'}</span></button></div></div>`;
  }
  /** Как играть: «Основы» — четыре шага рыбалки карточками, «Управление» — все клавиши списком. */
  renderHelp() {
    const g = this.g;
    const touch = g.input.touch.on;
    const tab = this.helpTab === 'keys' ? 'keys' : 'basics';
    const k = (s, c = '') => `<kbd class="${c}">${s}</kbd>`;
    const seg = (id, icon, name) => `<button class="btn sm ${tab === id ? 'cy' : ''}" data-a="helptab" data-id="${id}">${ic(icon)}<span>${name}</span></button>`;
    const lmb = k('ЛКМ');
    let body = '';
    if (tab === 'basics') {
      const card = (n, title, text, img) => `<div class="hcard"><img src="${img}" alt=""><div><h2><em>${n}</em>${title}</h2><p>${text}</p></div></div>`;
      body = `<div class="hcards">
        ${card('01', 'ЗАБРОС', touch ? 'Зажми жёлтую кнопку и отпусти.' : `Зажми ${lmb} и отпусти.`, itemIcon('rod1'))}
        ${card('02', 'ПОДСЕЧКА', touch ? 'Клюёт? Жми кнопку.' : `Клюёт? Нажми ${lmb}.`, itemIcon('float1'))}
        ${card('03', 'ВЫВАЖИВАНИЕ', touch ? 'Держи кнопку, следи за леской.' : `Держи ${lmb}, следи за леской.`, itemIcon('reel1'))}
        ${card('04', 'УЛОВ', 'В садок или на волю.', fishIcon('shuka'))}
      </div>
      <div class="hkeys">${touch
        ? `<span>${k('ДЖОЙСТИК', 'g')} Ходьба и бег</span><i></i><span>${k('ПАЛЕЦ ПО ЭКРАНУ', 'g')} Осмотреться</span><i></i><span>${k('☰', 'g')} Меню</span>`
        : `<span>${k('W')}${k('A')}${k('S')}${k('D')} Ходьба</span><i></i><span>${k('SHIFT')} Бег</span><i></i><span>${k('E')} Взаимодействие</span><i></i><span>${k('TAB')} Снасти</span>`}</div>
      <p>Чем лучше удочка — тем дальше заброс: до рифа, водопада и арки стартовой не достать. Тёмные тени под водой — косяки: там клюёт чаще и крупнее. В непогоду, особенно в дождь, рыба берёт охотнее.</p>`;
    } else if (touch) {
      body = `<div class="help">
        <span>${k('ДЖОЙСТИК', 'g')}</span><span>Слева — ходить; отведите до упора — бег. Палец по экрану — смотреть по сторонам.</span>
        <span>${k('ЗАБРОС')}</span><span>Наведите прицел на воду, зажмите жёлтую кнопку — шкала силы растёт — и отпустите. Белая риска показывает, сколько силы нужно до метки.</span>
        <span>${k('ПОДСЕКАЙ')}</span><span>Поплавок нырнул и кнопка замигала — жмите сразу.</span>
        <span>${k('МОТАЙ')}</span><span><b>Вываживание:</b> держите кнопку — мотаете, отпускаете — леска слабеет. Стрелка натяжения должна быть в бирюзовой зоне. Рыба рванула вбок — ведите джойстик в другую сторону. У каждой рыбы своя манера — подсказка под шкалой: прыгнула свечой — отпустите кнопку, залегла на дно — держите стрелку в рамке.</span>
        <span>${k('СМОТАТЬ', 'g')}</span><span>Вернуть снасть. После улова рядом появится «ОТПУСТИТЬ» — за это дают больше опыта.</span>
        <span>${k('РЫНОК')}</span><span>Кнопка появляется у лавки на берегу: продать улов, купить удочки, леску, наживку.</span>
        <span>${k('ЛОДКА')}</span><span>Подойдите к лодке у пирса — её дают напрокат. Джойстик вперёд — ход, в стороны — руль. Рыбачить можно прямо с борта: в открытом море, у затонувшего корабля, в лагуне Пальмового острова. К другу в лодку можно сесть пассажиром.</span>
        <span>${k('СНАСТИ', 'x')}</span><span>Панель внизу экрана: нажмите на наживку — сменить её, на удочку — открыть все снасти.</span>
        <span>${k('☰', 'g')}</span><span>Меню: журнал рыб, задания дня, турнир, персонаж, настройки. Плашка «ГОЛОС» справа сверху включает и выключает микрофон.</span>
        <span>${k('ЖЕСТ', 'g')}</span><span>Привет, браво, ура или танец — друзья рядом увидят.</span>
        <span>${k('ОТКРЫТКА', 'g')}</span><span>Появляется с уловом в руках: кадр с подписью, который можно сохранить и отправить друзьям.</span>
        <span>${k('ПОДСАК')}</span><span>Друг рядом вываживает рыбу — подойдите: когда она пройдёт 70 % пути, кнопка даст взять её подсаком. Рыбаку — улов, вам — четверть опыта.</span>
        <span>${k('ТРОЛЛИНГ', 'g')}</span><span>В «Синем просторе», в катере над глубиной: приманка уходит за корму. Держите малый ход — удар будет сам.</span>
        <span>${k('ВЕЧЕР', 'g')}</span><span>У жаровни на базе — гитара, у лавки — дартс, на настиле — домино; в лодке через меню — гонка между буями и плавание всей командой.</span>
        <span>${k('КУХНЯ', 'g')}</span><span>У мангала на базе: блюда из улова дают на время силу или удачу. Телефон — в меню (${k('☰', 'g')}): заказы жителей, погода, альбом, рекорды.</span>
        <span>${k('МЕСТА', 'g')}</span><span>В бухте от причала у маяка — лестница на остров и подъём на галерею маяка; в «Водопадной чаше» — пещера за водопадом (на лодке к мосткам у Каскада). В них — находки.</span>
      </div>`;
    } else {
      body = `<div class="help">
        <span>${k('W')}${k('A')}${k('S')}${k('D')}</span><span>Ходить. ${k('SHIFT', 'g')} — бег, ${k('ПРОБЕЛ', 'g')} — прыжок, ${k('X', 'g')} — сесть (на краю причала ноги свесятся).</span>
        <span>${lmb}</span><span><b>Заброс:</b> наведите прицел на воду, зажмите кнопку — шкала силы растёт — и отпустите. Белая риска на шкале показывает, сколько силы нужно до метки.</span>
        <span>${lmb}</span><span><b>Подсечка:</b> поплавок нырнул и появилось «КЛЮЁТ!» — жмите сразу.</span>
        <span>${lmb}${k('A', 'g')}${k('D', 'g')}</span><span><b>Вываживание:</b> держите кнопку — мотаете, отпускаете — леска слабеет. Стрелка натяжения должна быть в бирюзовой зоне. В красной леска рвётся, в жёлтой рыба сходит. Рванула вбок — ведите удочку в другую сторону. У каждой рыбы своя манера — подсказка под шкалой: прыгнула свечой — отпустите кнопку, залегла на дно — держите стрелку в рамке.</span>
        <span>${k('ПКМ', 'x')} / ${k('R', 'b')}</span><span>Смотать леску. После улова ${k('R', 'b')} — отпустить рыбу (за это дают больше опыта).</span>
        <span>${k('E')}</span><span>Говорить с торговцем у лавки «Рынок»: продать улов, купить удочки, леску, наживку.</span>
        <span>${k('E')}</span><span><b>Лодка:</b> подойдите к лодке у пирса — её дают напрокат (а в лавке, в «Разном», продаётся своя). ${k('W', 'g')}${k('S', 'g')} — ход, ${k('A', 'g')}${k('D', 'g')} — руль. Рыбачить можно прямо с борта: в открытом море, у затонувшего корабля, в лагуне Пальмового острова. Причалить можно у маяка и на острове. В лодку друга тоже можно сесть — в ней два места для пассажиров.</span>
        <span>${k('TAB', 'x')} ${k('Q', 'x')}</span><span>Снасти и набор. ${k('Q', 'x')} — быстро сменить наживку.</span>
        <span>${k('J', 'g')} ${k('C', 'g')} ${k('K', 'g')} ${k('T', 'g')}</span><span>Журнал рыб, выбор героя, задания дня (за них дают монеты и опыт) и турнир — в одиночку это заплыв на медаль.</span>
        <span>${k('M', 'g')} ${k('V', 'g')} ${k('ENTER', 'g')}</span><span>Микрофон вкл/выкл, говорить по кнопке, написать в чат.</span>
        <span>${k('1', 'g')}${k('2', 'g')}${k('3', 'g')}${k('4', 'g')}</span><span>Жесты: привет, класс, ура, танец.</span>
        <span>${k('P', 'g')}</span><span><b>Открытка:</b> кадр с подписью — с уловом в руках на ней будут вид, вес и ваше имя.</span>
        <span>${k('F', 'g')}</span><span><b>Фоторежим:</b> камера летает вокруг героя; час, размытие фона, жест — и ${k('ENTER', 'g')}: открытка.</span>
        <span>${k('N', 'g')}</span><span><b>Радио:</b> у прилавка рынка — общее для всей комнаты, в лодке — своё. Нажатие — следующая станция, после последней — выключить.</span>
        <span>${k('L', 'g')}</span><span><b>Троллинг</b> (в «Синем просторе»): в катере над глубиной приманка уходит за корму. Держите малый ход, 2–6 м/с, — удар будет сам. В бою на ходу катер, уходящий от рыбы, натягивает леску: сбавьте ход и доверните.</span>
        <span>${k('H', 'g')}</span><span><b>Донка с колокольчиком:</b> с берега или причала, на наживку — поставить у воды. Звякнул колокольчик — подойдите и нажмите ${k('H', 'g')} или ${k('E')}. У тихой донки ${k('H', 'g')} — снять.</span>
        <span>${k('O', 'g')}</span><span><b>Телефон:</b> заказы жителей (рыбу отдают у рынка), прогноз погоды и клёва, альбом открыток, рекорды.</span>
        <span>${k('E')}</span><span><b>Домик и лодка:</b> домик рыбака продаётся на западных мостках; своей лодке можно дать имя, краску и флаг — меню, «Домик и лодка».</span>
        <span>${k('E')}</span><span><b>Вечер на базе:</b> у жаровни — гитара (${k('1', 'g')}–${k('8', 'g')} аккорды, ${k('9', 'g')} — песня сама), у лавки — дартс, на настиле — стол для домино. В своей лодке через меню — гонка между буями и плавание всей командой на другую локацию.</span>
        <span>${k('E')}</span><span><b>Кухня</b> на базе, у мангала и коптильни: блюда из улова дают на время силу на вываживание или удачу. Блюдо можно отдать другу.</span>
        <span>${k('E')}</span><span><b>Вдвоём:</b> друг рядом вываживает рыбу — подойдите: когда она пройдёт 70 % пути, её можно взять подсаком. Рыбаку — улов, вам — четверть опыта.</span>
        <span>${k('E')}</span><span><b>Места, куда можно зайти:</b> в бухте от причала у маяка — лестница по скале на остров, тропа к маяку и подъём на галерею; в «Водопадной чаше» — пещера за водопадом (на лодке к мосткам у Каскада). В них — журнал смотрителя, вид на всю бухту, сундучок и тихая заводь с редкой рыбой. Что нашли — в телефоне, «Рекорды».</span>
        <span>${k('K', 'g')}</span><span><b>Истории:</b> у каждой локации своя — её рассказывает житель (в бухте дед Матвей, на остальных — рыбак в лодке). Шесть шагов: поймать, сходить, порыбачить в нужное время; последний — чудище этого места, вдвоём. Шаг — в углу экрана и в «Заданиях». Раз в игровые сутки у берега идёт косяк: полтора часа его рыба клюёт вчетверо чаще; о нём, как и о грозе, предупреждают заранее.</span>
      </div>`;
    }
    this.screen.innerHTML = `<div class="dim"></div><div class="center helpp">
      <div class="helphead"><h1>КАК ИГРАТЬ</h1><span class="sp"></span><div class="seg">${seg('basics', touch ? 'rod' : 'mouse', 'ОСНОВЫ')}${seg('keys', 'keys', touch ? 'КНОПКИ' : 'УПРАВЛЕНИЕ')}</div></div>
      <div class="cbody">${body}
      ${g.offline || tab === 'basics' ? '' : '<p>Прогресс сохраняется сам — в этом браузере и на сервере игры. Чтобы открыть его на другом устройстве, возьмите код в «Настройках → Сохранение и перенос».</p>'}
      ${tab === 'basics' ? '' : '<p class="credits">Благодарности: деревья, камни, цветы и постройки локаций, записанные движения героев и собака на базе — из бесплатных наборов Quaternius (quaternius.com, лицензия CC0).</p>'}</div>
      <div class="cfoot">${g.state === 'world' && g.tut && !g.tut.active() && !(this.popts && this.popts.first) ? `<button class="btn sm ghost" data-a="tutagain">${ic('fish')}<span>ПРОЙТИ «ПЕРВУЮ РЫБАЛКУ» ЗАНОВО</span></button>` : ''}<button class="btn pri big" data-a="${this.popts && this.popts.first ? 'close' : 'back'}"><span>ПОНЯТНО</span>${ic('arrow')}</button></div></div>`;
  }

  // ───── обработка нажатий ─────
  onClick(e) {
    const t = e.target.closest('[data-a]');
    if (!t) return;
    const a = t.dataset.a;
    const id = t.dataset.id;
    const g = this.g;
    if (a === 'vendor') return this.vendorTap(); // тайная дверь — без щелчка интерфейса
    g.audio.ui();
    switch (a) {
      case 'create': case 'join': case 'joincode': case 'solo': {
        const name = ($('#nm').value || '').trim();
        const code = (($('#code') || {}).value || '').trim().toUpperCase();
        if (!name) {
          $('#terr').textContent = 'Сначала представьтесь — друзья увидят это имя';
          $('#nm').focus();
          return;
        }
        if (a === 'joincode' && code.length !== 4) {
          $('#terr').textContent = 'В коде комнаты четыре символа';
          $('#code').focus();
          return;
        }
        g.setName(name);
        if (a === 'solo') g.startSolo(this.pickLoc || LOC_ID);
        else if (a === 'create') g.createRoom(this.pickLoc || LOC_ID);
        else g.joinRoom(a === 'join' ? g.urlCode : code);
        return;
      }
      case 'loc': {
        // выбор локации на заставке: поля ввода не трогаем — меняем только подсветку карточек
        this.pickLoc = t.dataset.id;
        for (const e of $$('.locs .loc')) e.classList.toggle('on', e.dataset.id === this.pickLoc);
        const L = locOf(this.pickLoc);
        $('#terr').textContent = g.canOpen(this.pickLoc) ? '' : `${L.name} открывается с ${L.level}-го уровня — пока можно зайти в гости к другу`;
        return;
      }
      case 'help': return this.openPanel('help');
      case 'settings': return this.openPanel('settings');
      case 'lang': return setLang(LANG === 'en' ? 'ru' : 'en');
      case 'keybind': return this.startCapture(id);
      case 'keyreset':
        settings.keys = {};
        saveSettings();
        g.applySettings();
        return this.renderKeys();
      case 'open': return this.openPanel(t.dataset.p);
      case 'close': return this.closePanel();
      case 'back': return g.inWorld ? this.openPanel('pause') : this.closePanel();
      case 'lobby': return;
      case 'start': return g.enterWorld();
      case 'leave': return g.leaveRoom();
      case 'tolobby': return g.toLobby();
      case 'home': return g.goHome();
      case 'voice': return g.toggleVoice();
      case 'copy': return g.copyLink();
      case 'cat':
        this.tk.cat = id;
        this.tk.sel = null;
        return this.renderTackle();
      case 'pick':
        if (this.tk.sel === id) return this.doAction();
        this.tk.sel = id;
        return this.renderTackle();
      case 'buy': return g.buy(id);
      case 'see3d': return g.openInspect(id, this.panel);
      case 'iprev': return this.inspectStep(-1);
      case 'inext': return this.inspectStep(1);
      case 'iback': return this.inspectBack();
      case 'equip': return g.equip(id);
      case 'sell1': return g.sell(Number(id));
      case 'sellall': return g.sell(null);
      case 'jpick':
        this.js = id;
        return this.renderJournal();
      case 'jloc':
        this.jloc = id;
        return this.renderJournal();
      case 'tkind':
        this.tr.kind = id;
        return this.renderTour();
      case 'tlen':
        this.tr.len = Number(id);
        return this.renderTour();
      case 'tstart': return g.startTour(this.tr.kind, this.tr.len);
      case 'tstop': return g.stopTour();
      case 'race':
        this.closePanel();
        return g.raceCall();
      case 'tutskip':
        this.closePanel();
        return g.tut.skip();
      case 'tutagain':
        this.closePanel();
        return g.tut.again();
      case 'vgo': return g.voyage(id);
      case 'dstart': return g.domStart(Number(id));
      case 'dacc': return g.domAccept();
      case 'dnew':
        g.dom = null;
        return this.renderDomino();
      case 'dtile': {
        const D = g.dom;
        if (!D) return;
        const t = D.g.hands[D.me][Number(id)];
        if (!t) return;
        const ends = fits(D.g, t);
        if (!ends.length) return this.toast('Эта кость сюда не подходит', '', 1600);
        if (ends.length === 1 || (D.g.ends && D.g.ends[0] === D.g.ends[1])) return g.domMove(t, ends[0]);
        this.domPickI = Number(id);
        return this.renderDomino();
      }
      case 'dend': {
        const D = g.dom;
        const t = D && D.g.hands[D.me][this.domPickI];
        this.domPickI = null;
        if (t) g.domMove(t, id === 'L' ? 'L' : 'R');
        return;
      }
      case 'ddraw': return g.domDraw();
      case 'dpass': return g.domPass();
      case 'htab':
        this.homeTab = id;
        return this.renderHome();
      case 'hbuy': return g.buyHouse();
      case 'abuy': return g.buyAqua();
      case 'tadd': return g.tankAdd(Number(id));
      case 'trel': return g.tankRelease(Number(id));
      case 'bpaint':
      case 'bflag': {
        const inp = this.screen.querySelector('#bname');
        this.bl = { ...(this.bl || g.profile.boatLook), name: inp ? inp.value : (this.bl || g.profile.boatLook).name };
        this.bl[a === 'bpaint' ? 'paint' : 'flag'] = id;
        return this.renderHome();
      }
      case 'bapply': {
        const inp = this.screen.querySelector('#bname');
        const look = { ...(this.bl || g.profile.boatLook), name: inp ? inp.value : '' };
        if (g.setBoatLook(look)) this.bl = null;
        return this.renderHome();
      }
      case 'cook': return g.cook(id);
      case 'eat': return g.eatDish(id);
      case 'treat': return g.treat(id, Number(t.dataset.to));
      case 'ogive': return g.giveOrder(id);
      case 'ptab':
        this.phoneTab = id;
        this.photoView = null;
        return this.renderPhone();
      case 'pview':
        this.photoView = id ? Number(id) : null;
        return this.renderPhone();
      case 'pdel':
        return delPhoto(Number(id)).then(() => {
          this.photoView = null;
          this.renderPhone();
        });
      case 'pdl': {
        const img = this.screen.querySelector('.pbig img');
        if (!img) return;
        const a = document.createElement('a');
        a.href = img.src;
        a.download = `rybak-snimok-${id}.jpg`;
        a.click();
        return;
      }
      case 'helptab':
        this.helpTab = id;
        return this.renderHelp();
      case 'hero':
        this.ed.look = { hero: id };
        g.editLook(this.ed.look);
        return this.renderEditor();
      case 'edsave':
        g.saveLook({ hero: this.ed.look.hero });
        return this.closePanel();
      case 'edcancel': return this.closePanel();
      case 'install': {
        const pr = g.installPrompt;
        if (!pr) return;
        g.installPrompt = null;
        pr.prompt();
        return this.renderSettings();
      }
      case 'bench': return this.runBench();
      case 'recalib': return this.runBench(true);
      case 'benchsend': {
        // отчёт уходит только по этой кнопке; в нём машина и цена кадра, без имени и кода сохранения
        const r = g.lastBench;
        if (!r || r.sent || r.sending) return;
        r.sending = true;
        const report = { v: '', loc: LOC_ID, gpu: r.gpu, ua: r.ua, quality: r.quality, ultra: r.ultra, cinema: !!(g.gfx && g.gfx.cinema), revz: !!(g.gfx && g.gfx.revZ), auto: r.auto, glow: r.glow, scale: r.scale, dpr: r.dpr, screen: r.screen, buf: r.buf, fps: r.fps, med: r.med, p99: r.p99, max: r.max, hitches: r.hitches, refl: r.refl, cores: r.cores, mem: r.mem, verdict: r.verdict, rows: r.rows };
        // версия сборки — из кэша игры (public/sw.js): по ней видно, с какой выкладки отчёт
        fetch('/sw.js', { cache: 'no-store' })
          .then((res) => res.text())
          .then((t) => (report.v = (t.match(/VERSION = "([0-9a-f]+)"/) || [])[1] || ''), () => {})
          .then(() => fetch('/api/bench', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ report }), cache: 'no-store' }))
          .then((res) => res.json().catch(() => ({})).then((d) => ({ http: res.status, ...d })))
          .catch(() => ({ http: 0 }))
          .then((d) => {
            r.sending = false;
            if (d.ok) {
              r.sent = true;
              this.toast('Отчёт отправлен — спасибо!', 'good', 2600);
            } else this.toast(d.http === 429 ? 'Отчётов уже много — попробуйте через час' : 'Не вышло отправить — скопируйте текст и пришлите', 'bad', 3200);
            if (this.panel === 'bench') this.renderBench();
          });
        return;
      }
      case 'benchcopy': {
        const r = g.lastBench;
        if (!r) return;
        const done = () => this.toast('Отчёт скопирован — вставьте его в сообщение', 'good', 2600);
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(r.text).then(done, () => this.toast('Не вышло скопировать — выделите текст мышью', '', 3000));
        else this.toast('Выделите текст мышью и скопируйте', '', 3000);
        return;
      }
      case 'tog':
        settings[id] = !settings[id];
        saveSettings();
        g.applySettings();
        return this.renderSettings();
      case 'cardsave': return g.saveCard();
      case 'cardshare': return g.shareCard();
      case 'toptab':
        this.top.tab = id;
        return this.renderTop();
      case 'cloudshow':
        this.codeShown = !this.codeShown;
        return this.renderSave();
      case 'cloudcopy': {
        const text = showCode(g.cloud.code);
        const done = () => this.toast('Код сохранения скопирован. Храните его там, где не потеряете', 'good', 3600);
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, () => ((this.codeShown = true), this.renderSave(), this.toast('Не вышло скопировать — перепишите код с экрана', '', 3600)));
        else {
          this.codeShown = true;
          this.renderSave();
          this.toast('Перепишите код с экрана', '', 3000);
        }
        return;
      }
      case 'cloudlink': {
        if (t.dataset.sure) return g.cloudAdopt();
        const inp = this.screen.querySelector('#cloudcode');
        return g.cloudLookup(inp ? inp.value : '');
      }
      case 'cloudserver':
        return g.cloud.keepServer().then((ok) => ok || this.toast('Сервер не отвечает — попробуйте чуть позже', 'bad', 4000));
      case 'cloudmine':
        return g.cloud.keepMine().then((ok) => this.toast(ok ? 'На сервере теперь сохранение с этого устройства' : 'Сервер не отвечает — попробуйте чуть позже', ok ? 'good' : 'bad', 4000));
      case 'cloudlisted':
        if (!g.cloud.s.on) return;
        return g.cloud.setListed(!g.cloud.s.listed);
      case 'cloudtog':
        if (!g.cloud.s.on) return g.cloud.setOn(true);
        if (!t.dataset.sure && g.cloud.s.rev > 0) {
          // выключение стирает сохранение с сервера — спрашиваем
          t.dataset.sure = '1';
          const n = this.screen.querySelector('#cloudNote');
          if (n) {
            n.classList.add('warn');
            n.textContent = 'Выключить и стереть сохранение с сервера? Нажмите переключатель ещё раз';
          }
          return;
        }
        return g.cloud.setOn(false).then((ok) => ok || this.toast('Нет связи с сервером — стереть сохранение не получилось, попробуйте позже', 'bad', 5000));
      case 'savefile': return g.saveToFile();
      case 'loadfile':
        if (t.dataset.sure) return g.applySave();
        return this.screen.querySelector('#savein').click();
      case 'reset':
        if (t.dataset.sure) return g.resetProgress();
        t.dataset.sure = '1';
        t.classList.add('red');
        t.innerHTML = '<span>ТОЧНО СТЕРЕТЬ? НАЖМИТЕ ЕЩЁ РАЗ</span>';
        return;
      default:
    }
  }
  onInput(e) {
    const t = e.target;
    if (t.dataset.set === 'lang') return setLang(t.value); // язык — свой ключ в браузере (i18n.js), страница откроется заново
    if (t.dataset.set) {
      settings[t.dataset.set] = t.type === 'range' ? Number(t.value) : t.value;
      saveSettings();
      this.g.applySettings();
      if (t.dataset.set === 'quality') this.refreshQualityNote();
    }
  }
  /** Главное действие панели по клавише E / Enter. */
  doAction() {
    const g = this.g;
    if (this.panel === 'tackle' || this.panel === 'shop' || this.panel === 'inspect') {
      const it = ITEMS[this.panel === 'inspect' ? this.popts.id : this.tk.sel];
      const act = this.actionOf(it);
      if (act.a === 'buy' && !act.dis) g.buy(it.id);
      else if (act.a === 'equip' || act.also === 'equip') g.equip(it.id);
    } else if (this.panel === 'sell') g.sell(null);
    else if (this.panel === 'editor') {
      g.saveLook({ hero: this.ed.look.hero });
      this.closePanel();
    } else if (this.panel === 'card') g.saveCard();
    else if (this.panel === 'help' || this.panel === 'settings' || this.panel === 'quests' || this.panel === 'top') this.closePanel();
    else if (this.panel === 'save' || this.panel === 'keys') this.openPanel('settings');
    else if (this.panel === 'tour') {
      if (!this.g.tour && !this.popts.result && this.g.state === 'world' && (this.g.solo || this.g.me.id === this.g.hostId)) this.g.startTour(this.tr.kind, this.tr.len);
      else this.closePanel();
    }
  }
  /** Короткая цветная вспышка по экрану — редкий улов. */
  /**
   * Счётчик монет набегает к новому числу, а не перескакивает. Само число в тексте — сразу настоящее. Под открытой
   * панелью (и пока экран игры скрыт) бега никто не увидит — он случится, когда счётчик снова на виду.
   */
  coinsTo(v) {
    const box = $('#coins');
    const from = this.coinsShown;
    box.textContent = fmtCoins(v);
    if (from == null || this.panel || this.hud.classList.contains('hidden') || document.hidden) {
      if (from == null) this.coinsShown = v;
      return;
    }
    if (from === v) return;
    this.coinsShown = v;
    cancelAnimationFrame(this.coinsRaf);
    const t0 = performance.now();
    box.classList.add('rolling');
    box.classList.remove('bump');
    void box.offsetWidth; // «толчок» запускаем заново
    box.classList.add('bump');
    const step = (now) => {
      const k = Math.min(1, Math.max(0, (now - t0) / 560));
      box.dataset.roll = fmtCoins(Math.round(from + (v - from) * (1 - (1 - k) ** 3)));
      if (k < 1) this.coinsRaf = requestAnimationFrame(step);
      else box.classList.remove('rolling');
    };
    step(t0);
  }
  /** Монеты летят в кошелёк: n кружков от места последнего нажатия (или от середины экрана) к счётчику монет — в шапке панели или на экране игры. */
  coinsFly(n = 6) {
    const to = ($('.ptitle .coinbox') || $('#coins')).getBoundingClientRect();
    if (!to.width) return 0;
    const [x, y] = this.tap || [innerWidth * 0.5, innerHeight * 0.62];
    const k = Math.max(3, Math.min(12, n));
    for (let i = 0; i < k; i++) {
      const c = el('i', 'coinfly');
      const sx = x + (Math.random() - 0.5) * 90;
      const sy = y + (Math.random() - 0.5) * 60;
      c.style.left = `${sx}px`;
      c.style.top = `${sy}px`;
      c.style.setProperty('--dx', `${to.left + to.width / 2 - sx}px`);
      c.style.setProperty('--dy', `${to.top + to.height / 2 - sy}px`);
      c.style.animationDelay = `${i * 45}ms`;
      $('#ui').appendChild(c);
      setTimeout(() => c.remove(), 950 + i * 45);
    }
    return k;
  }
  /** Новый уровень: лучи, крупная цифра и звание — на пару секунд. */
  levelUp(lvl, title) {
    for (const old of $$('.lvlup')) old.remove();
    const d = el('div', 'lvlup', `<i></i><div><small>НОВЫЙ УРОВЕНЬ</small><b>${lvl}</b><span>${esc(title)}</span></div>`);
    $('#ui').appendChild(d);
    setTimeout(() => d.classList.add('out'), 2300);
    setTimeout(() => d.remove(), 2950);
  }
  /** Полоса «кино» внизу кадра: крупная надпись, строка под ней и подсказка справа (облёт при входе, фоторежим); null — убрать. */
  cine(title, sub = '', hint = '', cls = '') {
    const box = $('#cine');
    if (title == null) return box.classList.add('hidden');
    box.className = cls;
    box.querySelector('b').textContent = title;
    box.querySelector('i').textContent = sub;
    box.querySelector('span').innerHTML = hint;
  }
  flash(color) {
    const d = document.createElement('div');
    d.className = 'flash';
    d.style.background = `radial-gradient(circle at 38% 56%, ${color}88, ${color}22 45%, transparent 72%)`;
    $('#ui').appendChild(d);
    setTimeout(() => d.remove(), 800);
  }
  /** Короткое затемнение: экран на миг гаснет и проявляется — так прячется смена камеры и света при входе в бухту. */
  dip() {
    const d = document.createElement('div');
    d.className = 'dip';
    $('#ui').appendChild(d);
    this.dips = (this.dips || 0) + 1;
    setTimeout(() => d.remove(), 700);
  }
  /** Перерисовать открытую панель после покупки, продажи и т. п. */
  rerender() {
    if (this.panel === 'tackle' || this.panel === 'shop') this.renderTackle();
    else if (this.panel === 'inspect') this.renderInspect();
    else if (this.panel === 'sell') this.renderSell();
    else if (this.panel === 'journal') this.renderJournal();
    else if (this.panel === 'editor') this.renderEditor();
    else if (this.panel === 'quests') this.renderQuests();
    else if (this.panel === 'tour') this.renderTour();
    else if (this.view === 'lobby' && !this.panel) this.showLobby();
  }
}
