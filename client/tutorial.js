// Первая рыбалка (этап 53): обучение новичка в игре. Правила шагов — shared/tutorial.js; здесь — кто говорит, что
// показать на экране и куда идёт дед Матвей.
//  - Полный вариант (своя комната или одиночная игра, бухта): дед встаёт рядом на настиле, здоровается и ведёт
//    голосом — облачком над головой и строкой внизу экрана; к рынку идёт вместе с игроком. Голос реплики звучит, если
//    записан (VOICE_TAPE `oldman-<ключ>-0`), иначе только текст.
//  - Короткий (новичок у друга, или деда здесь нет): та же строка внизу, подсказкой, без деда.
//  - Первая поклёвка у новичка приходит быстро, на подсечку времени больше (fishing.tutFast).
//  - Пропустить — кнопкой в меню (Esc); пройти заново — кнопкой в «Как играть».
import { tutEvent, tutText, tutMarks, tutResume, newTut, offTut } from '../shared/tutorial.js';
import { MARKET } from './terrain.js';
import { LOC_ID } from './loc/id.js';
import { saveProfile } from './profile.js';
import { clamp } from './util.js';

/** Дед стоит здесь, пока учит (NODES.tut в oldman.js), а пока продают и покупают — у прилавка (NODES.vend). */
const TUTOR_AT = { tut: 'tut', vend: 'vend' };
/** Продолжили обучение в новой игре — с какой реплики. */
const RESUME = { cast: 'tCast', sell: 'tSell', buy: 'tSold' };
/** Сколько секунд держится реплика: по длине текста. */
export const lineSec = (text) => clamp(1.4 + String(text).length * 0.062, 2.6, 8.5);

export class Tutorial {
  constructor(g) {
    this.g = g;
    this.line = null; // { key, text, until } — что сейчас говорит дед (или подсказка)
    this.said = []; // какие реплики уже прозвучали (ключи) — для проверок
    this.t = 0;
    this.idleT = 0;
    this.idleN = 0;
    this.farAt = -99;
    this.helloAt = 0;
    this.byeAt = 0;
    this.byeSaid = false;
    this.started = false;
  }
  get st() {
    return this.g.profile.tut;
  }
  /** Идёт ли обучение. */
  active() {
    const t = this.st;
    return !!(t && t.on && this.started);
  }
  /** Короткий вариант — без деда. */
  short() {
    return !!(this.st && this.st.short);
  }
  /** Дед здесь и может учить (бухта, жители включены, модель загружена). */
  om() {
    const L = this.g.locals;
    return !this.short() && L && !L.off && L.om ? L.om : null;
  }
  /**
   * Вход в мир: продолжить обучение, если оно идёт. Новичок, который зашёл к другу (не своя комната), или там, где деда нет,
   * получает короткий вариант. → началось ли.
   */
  start() {
    const g = this.g;
    const t = this.st;
    this.started = false;
    if (!t || !t.on) return false;
    // памятку видел, а обучение ещё не начиналось — игрок не новый (так входят и проверки): без обучения
    if (!t.begun && g.profile.seenIntro) {
      g.profile.tut = offTut(t.done);
      return false;
    }
    const guest = !g.solo && g.hostId !== g.me.id;
    if (!t.short && (guest || LOC_ID !== 'bay' || (g.locals && !g.locals.on)) && t.step === 'hello') g.profile.tut = newTut(true);
    tutResume(this.st, g.profile.cooler.length);
    if (!this.st.on) return false;
    this.st.begun = true;
    this.started = true;
    this.t = 0;
    this.idleT = 0;
    this.idleN = 0;
    this.line = null;
    this.helloAt = 0;
    this.byeAt = 0;
    this.byeSaid = false;
    saveProfile(g.profile);
    // продолжаем с середины — дед напоминает, на чём остановились
    if (!this.short()) this.say(RESUME[this.st.step] || '');
    this.card(); // строка — сразу, не дожидаясь кадра
    return true;
  }
  /** Событие игры (shared/tutorial.js: tutEvent). */
  ev(name, d) {
    if (!this.active()) return;
    const was = this.st.step;
    const say = tutEvent(this.st, name, d);
    if (say == null) return;
    if (this.st.step !== was || name === 'skip') {
      saveProfile(this.g.profile);
      this.idleT = 0;
      if (this.st.step === 'bye') this.byeAt = this.t;
    }
    if (say) this.say(say);
    if (!this.st.on) this.finish(name === 'skip');
    this.g.ui.rerender(); // подсветка в открытой панели (рынок, магазин) — по новому шагу
  }
  /** События ловли (main.js: onFish) → события обучения. */
  fish(type, d = {}) {
    if (!this.active()) return;
    if (type === 'toast') {
      // недоброс: дед подсказывает подойти к краю — не чаще раза в 12 с
      if (typeof d === 'string' && /добросить/.test(d) && this.t - this.farAt > 12) {
        this.farAt = this.t;
        this.ev('far');
      }
      return;
    }
    if (type === 'caught') return this.ev('caught', { junk: !!(d.c && d.c.junk) });
    if (type === 'kept') return this.ev('kept', { released: !!d.released });
    if (['land', 'nibble', 'early', 'reelin', 'bite', 'missed', 'hook', 'warn', 'lost'].includes(type)) this.ev(type);
  }
  /** Реплика деда: облачко над ним и голос, если записан; на экране — строка внизу. key '' — убрать строку. */
  say(key, quiet = false) {
    if (!key) {
      this.line = null;
      return;
    }
    const text = tutText(key);
    const sec = lineSec(text);
    this.line = { key, text, until: this.t + sec };
    this.said.push(key);
    const om = this.om();
    if (om && !quiet) {
      om.talk(text, sec);
      this.g.locals.voice(`oldman-${key}-0`, om.x, om.z);
    }
  }
  /** Пропустить (кнопка в меню). */
  skip() {
    if (!this.active()) return;
    this.ev('skip');
  }
  /** Пройти заново (кнопка в «Как играть»): полный вариант — в своей комнате в бухте, иначе короткий. */
  again() {
    const g = this.g;
    g.profile.tut = { ...newTut(), begun: true }; // начато самим игроком: памятку он видел, но учиться хочет
    saveProfile(g.profile);
    if (g.state === 'world') this.start();
  }
  /** Ушли из мира (лобби): строку убрать; обучение продолжится при следующем входе. */
  stop() {
    this.started = false;
    this.line = null;
    if (this.g.fishing) this.g.fishing.tutFast = false;
    this.g.ui.tutCard(null);
  }
  finish(skipped) {
    const g = this.g;
    this.started = false;
    this.line = null;
    if (g.fishing) g.fishing.tutFast = false;
    g.ui.tutCard(null);
    if (skipped) g.ui.toast('Обучение пропущено. Пройти заново — в «Как играть»', '', 3600);
    else g.ui.toast('Первая рыбалка пройдена! Дальше — задания дня (K)', 'gold', 4200);
    saveProfile(g.profile);
  }
  /** Куда идти деду (locals.js: ctx.tutor) или null — живёт по своему распорядку. */
  tutor() {
    if (!this.active() || this.short()) return null;
    const s = this.st.step;
    const pl = this.g.player;
    return { at: s === 'sell' || s === 'buy' || s === 'bye' ? TUTOR_AT.vend : TUTOR_AT.tut, x: pl.x, z: pl.z };
  }
  /** Каждый кадр в мире. */
  update(dt) {
    const g = this.g;
    if (!this.active()) {
      if (g.fishing) g.fishing.tutFast = false;
      return;
    }
    this.t += dt;
    const t = this.st;
    const f = g.fishing;
    // первая поклёвка — скоро, на подсечку времени больше
    f.tutFast = t.step === 'cast' || t.step === 'wait' || t.step === 'hook';
    if (this.line && this.t > this.line.until) this.line = null;
    if (t.step === 'hello') {
      // дед подошёл (или его нет) — здоровается; договорил — к делу
      const om = this.om();
      const near = om && Math.hypot(om.x - g.player.x, om.z - g.player.z) < 7;
      if (!this.helloAt && ((near && this.t > 1.2) || (!om && this.t > 4) || this.t > 12)) {
        this.helloAt = this.t;
        if (this.short()) this.ev('helloDone');
        else this.say('tHello');
      } else if (this.helloAt && this.t - this.helloAt > lineSec(tutText('tHello')) - 0.4) this.ev('helloDone');
    } else if (t.step === 'cast' && f.state === 'idle' && !g.ui.panel) {
      // долго не забрасывает — подсказать ещё раз (не больше трёх раз)
      this.idleT += dt;
      if (this.idleT > (this.idleN ? 45 : 30) && this.idleN < 3) {
        this.idleT = 0;
        this.idleN++;
        this.ev('idle');
      }
    } else if (t.step === 'bye') {
      // попрощался после последней реплики; потом — конец
      if (!this.short() && !this.byeSaid && !this.line) {
        this.byeSaid = true;
        this.say('tBye');
      }
      if ((this.short() || this.byeSaid) && !this.line && this.t - this.byeAt > (this.short() ? 7 : 2.5)) {
        this.byeSaid = false;
        this.ev('byeDone');
        return;
      }
    }
    this.card();
  }
  /** Строка внизу экрана: кто говорит, что сказал и что сейчас делать. */
  card() {
    const g = this.g;
    const ui = g.ui;
    const t = this.st;
    // на телефоне клавиш нет — подписи кнопок на экране: «ЗАБРОС», «ПОДСЕКАЙ», «МОТАЙ», «В САДОК», «РЫНОК»
    const touch = g.input.touch.on;
    const k = (a) => (touch ? `<kbd class="g">${a === 'primary' ? { hook: 'ПОДСЕКАЙ', fight: 'МОТАЙ', keep: 'В САДОК' }[t.step] || 'ЗАБРОС' : a === 'use' ? 'РЫНОК' : a.toUpperCase()}</kbd>` : ui.key(a));
    const f = g.fishing;
    const pl = g.player;
    const panel = ui.panel;
    let todo = '';
    switch (t.step) {
      case 'hello':
        todo = this.om() ? 'Дед Матвей рядом — послушайте его' : '';
        break;
      case 'cast':
        if (f.state === 'charge') todo = 'Отпустите — заброс. До белой риски — точно в метку';
        else if (f.state === 'cast') todo = 'Летит…';
        else todo = `${k('primary')} Удерживайте — заброс${f.aim && !f.aim.ok && !pl.boat ? ' · подойдите к краю, лицом к воде' : ''}`;
        break;
      case 'wait':
        todo = 'Ждите: поплавок уйдёт под воду — тогда подсекайте';
        break;
      case 'hook':
        todo = `${k('primary')} Подсекайте!`;
        break;
      case 'fight':
        todo = `${k('primary')} Держите — мотать · леска звенит — отпустите`;
        break;
      case 'keep':
        todo = f.state === 'landed' ? `${k('primary')} В садок` : 'Рыба ваша!';
        break;
      case 'sell': {
        if (panel === 'sell') todo = 'Нажмите «Продать всё»';
        else {
          const d = Math.hypot(MARKET.x - pl.x, MARKET.z - pl.z);
          todo = d < MARKET.r ? `${k('use')} Рынок — продать улов` : `К рынку ${ui.arrowTo(MARKET.x, MARKET.z)} ${Math.round(d)} м`;
        }
        break;
      }
      case 'buy':
        if (panel === 'shop' || (panel === 'tackle' && ui.tk && ui.tk.shop)) todo = ui.tk && ui.tk.cat === 'tackle' ? 'Выберите наживку и купите' : 'Откройте вкладку «Наживка»';
        else if (panel === 'sell') todo = 'Нажмите «Магазин снастей»';
        else todo = `${k('use')} Рынок → «Магазин снастей» → «Наживка»`;
        break;
      case 'bye':
        todo = this.short() ? 'Продать улов и купить снасти — у рынка. Остальное покажет друг' : 'Первая рыбалка пройдена!';
        break;
      default:
    }
    const marks = tutMarks(t);
    const n = marks.filter((m) => t.done.includes(m)).length;
    // в панелях строка видна только там, где по ней действуют (рынок и магазин)
    const show = !panel || (panel === 'sell' && (t.step === 'sell' || t.step === 'buy')) || (t.step === 'buy' && (panel === 'shop' || panel === 'tackle'));
    ui.tutCard(show && g.state === 'world' && !g.photo ? { who: this.om() ? 'Дед Матвей' : 'Подсказка', say: this.line ? this.line.text : '', todo, n, of: marks.length, up: !!panel } : null);
  }
  /** Подсветка в открытой панели: что нажать на этом шаге (ui.js после отрисовки панели). */
  mark(root) {
    if (!this.active() || !root) return;
    const s = this.st.step;
    const ui = this.g.ui;
    const sel = [];
    if (ui.panel === 'sell') {
      if (s === 'sell') sel.push('[data-a="sellall"]');
      if (s === 'buy') sel.push('[data-a="open"][data-p="shop"]');
    } else if (s === 'buy' && ui.tk && ui.tk.shop) {
      if (ui.tk.cat !== 'tackle') sel.push('[data-a="cat"][data-id="tackle"]');
      else sel.push('[data-a="buy"]');
    }
    for (const q of sel) for (const el of root.querySelectorAll(q)) el.classList.add('tutpulse');
  }
}
