// Истории и события по часам (этап 51), в игре. История локации начинается при первом приезде (после обучения
// новичка): житель — дед Матвей в бухте, рыбаки в лодках на остальных шести (этап 56) — даёт шаг строкой внизу
// экрана (та же, что у «Первой рыбалки»), а рядом — и облачком над головой. Шаги двигают улов, места (маяк, пещера)
// и взятое вдвоём чудище; цель шага — в углу экрана под заданиями дня и в панели «Задания». События по часам: косяк
// рыбы раз в игровые сутки (shared/events.js) и гроза на подходе — сообщением на экране и словами ведущего радио.
import { STORIES, storyAt, storyStart, storyEvent, storyGoalText } from '../shared/stories.js';
import { runAt, runWhere, GLOW_FROM, REGATTA_HOUR } from '../shared/events.js';
import { levelInfo, RUN_K } from '../shared/logic.js';
import { FISH_BY_ID, fmtClock } from '../shared/data.js';
import { LOC_ID, LOC } from './loc/id.js';
import { saveProfile } from './profile.js';
import { esc, clamp } from './util.js';

const NEAR = 28; // ближе — житель говорит сам, облачком; дальше — «по рации», только строкой
const fishName = (sp) => (FISH_BY_ID[sp] ? FISH_BY_ID[sp].name : '');
const low = (s) => s.charAt(0).toLowerCase() + s.slice(1);

export class Story {
  constructor(g) {
    this.g = g;
    this.st = STORIES[LOC_ID] || null;
    this.card = null; // строка внизу: { until } — до какого времени (performance.now, мс) видна
    this.queue = []; // реплики, ждущие своей очереди: { who, head, say, todo, near }
    this.wait = 0; // секунды мира до начала истории (после входа — оглядеться)
    this.shown = false; // за этот заход в мир текущий шаг уже напомнили
    this.run = null; // косяк сейчас или скоро (runAt)
    this.runSaid = ''; // о чём уже сказали: «день:soon», «день:on»
    this.stormSaid = -1; // для какой смены погоды уже предупредили о грозе
    this.glowSaid = ''; // ночь свечения (этап 63): о каких сутках уже сказали
    this.regSaid = ''; // регата (этап 63)
  }
  /** Вошли в мир: через пару секунд — история (новая или напоминание о шаге). */
  enter() {
    this.wait = 3;
    this.shown = false;
  }
  /** Раз в секунду (main.js: lifeTick). */
  tick() {
    const g = this.g;
    if (g.state !== 'world') return;
    this.events();
    if (!this.st) return;
    const tutOn = g.tut && g.tut.active();
    // строка жителя гаснет сама; открыли панель — убираем сразу (шаг виден и в «Заданиях»)
    if (this.card && (performance.now() > this.card.until || g.ui.panel)) this.hide();
    if (tutOn || g.cut || g.ui.panel || g.photo) return; // обучение, облёт, открыта панель — потом
    if (this.wait > 0) {
      this.wait -= 1;
      return;
    }
    const p = g.profile;
    if (storyStart(p, LOC_ID)) {
      saveProfile(p);
      this.shown = true;
      this.beat(true);
      g.ui.questTracker();
    } else if (!this.shown) {
      this.shown = true;
      const at = storyAt(p, LOC_ID);
      if (at && at.step) this.beat(false);
    }
    if (!this.card && this.queue.length) this.show(this.queue.shift());
  }
  /** Житель истории этой локации: { x, z, vis, talk } или null (жители выключены, модель не загрузилась). */
  who() {
    const L = this.g.locals;
    return L && L.resident ? L.resident(this.st.resident) : null;
  }
  /** Реплика текущего шага: в очередь строки внизу и облачком над жителем, если он рядом. fresh — история только началась. */
  beat(fresh) {
    const at = storyAt(this.g.profile, LOC_ID);
    if (!at || !at.step) return;
    const head = fresh ? `НОВАЯ ИСТОРИЯ · ${this.st.title}` : `ИСТОРИЯ · ШАГ ${at.s + 1} ИЗ ${at.st.steps.length}`;
    this.say({ head, say: at.step.say, todo: this.todo(at) });
    if (fresh) this.g.ui.feed(`Новая история: <b>${esc(this.st.title)}</b> — ${esc(this.st.who)}. Цель шага — в углу экрана и в «Заданиях» (K)`);
  }
  /** Что делать сейчас — строкой: цель и сколько сделано. */
  todo(at) {
    const n = at.step.goal.n || 1;
    return `${esc(storyGoalText(at.step))}${n > 1 ? ` · ${at.c} из ${n}` : ''}`;
  }
  say(o) {
    this.queue.push(o);
    if (!this.card) this.show(this.queue.shift());
  }
  show(o) {
    const g = this.g;
    const r = this.who();
    const pl = g.player;
    const near = !!(r && r.vis && Math.hypot(r.x - pl.x, r.z - pl.z) < NEAR);
    const sec = clamp(3 + o.say.length * 0.065, 6, 13);
    if (near) r.talk(o.say, sec);
    g.ui.tutCard({ who: near ? this.st.who : `${this.st.who} · по рации`, head: o.head, say: o.say, todo: o.todo, story: true });
    this.card = { until: performance.now() + sec * 1000 };
  }
  hide() {
    this.card = null;
    if (!(this.g.tut && this.g.tut.active())) this.g.ui.tutCard(null);
  }
  /** Событие игры: { t: 'catch', c, zone, h, wx } | { t: 'place', id } | { t: 'beast', id }. */
  ev(ev) {
    const g = this.g;
    const p = g.profile;
    if (!this.st || !p.story || !p.story[LOC_ID]) return null;
    const lv0 = levelInfo(p.xp).lvl;
    const r = storyEvent(p, LOC_ID, ev);
    if (!r) return null;
    const ui = g.ui;
    if (r.progress) {
      ui.toast(`История: ${r.c} из ${r.n}`, 'good', 2200);
    } else {
      const at = storyAt(p, LOC_ID);
      ui.toast(`«${this.st.title}»: шаг ${r.i + 1} из ${at.st.steps.length} — готово! +${r.coins.toLocaleString('ru')} монет, опыт +${r.xp.toLocaleString('ru')}`, 'gold', 5200);
      g.audio.coin(3);
      g.audio.jingle();
      if (r.finished) {
        ui.feed(`История <b>${esc(this.st.title)}</b> пройдена — ${esc(this.st.who)} благодарит. <b class="y">+${r.coins.toLocaleString('ru')}</b> монет`);
        this.say({ head: `ИСТОРИЯ ПРОЙДЕНА · ${this.st.title}`, say: this.st.end, todo: '' });
        g.sendCard();
      } else {
        this.say({ head: `ИСТОРИЯ · ШАГ ${r.i + 2} ИЗ ${at.st.steps.length}`, say: r.next.say, todo: this.todo(at) });
      }
      const lv = levelInfo(p.xp).lvl;
      if (lv > lv0) {
        g.audio.level();
        ui.toast(`Уровень ${lv} — ${levelInfo(p.xp).title}!`, 'gold', 4000);
        ui.levelUp(lv, levelInfo(p.xp).title);
        g.sendCard();
      }
      ui.refreshHud();
      if (ui.panel === 'quests') ui.rerender();
    }
    saveProfile(p);
    ui.questTracker();
    return r;
  }
  /** Строка истории в углу экрана: { title, n — шаг, of, goal, count } или null (истории нет, не началась, пройдена). */
  hud() {
    if (!this.st) return null;
    const at = storyAt(this.g.profile, LOC_ID);
    if (!at || !at.step) return null;
    const n = at.step.goal.n || 1;
    return { title: this.st.title, n: at.s + 1, of: at.st.steps.length, goal: storyGoalText(at.step), count: n > 1 ? `${at.c} / ${n}` : '' };
  }

  // ───── события по часам ─────
  /** Косяк рыбы и гроза на подходе: сказать один раз — когда скоро и когда началось. */
  events() {
    const g = this.g;
    const T = g.nowSec();
    const ui = g.ui;
    const was = this.run;
    this.run = T > 0 ? runAt(g.seed, LOC_ID, T, LOC.start ?? 8, LOC.dayShare) : null;
    const r = this.run;
    if (g.fishing && g.fishing.kit) g.fishing.kit.run = this.runSp(); // и донке (она берёт набор снастей как есть)
    if (r) {
      const name = fishName(r.sp);
      const where = runWhere(r.sp, LOC_ID);
      const key = `${r.day}:${r.on ? 'on' : 'soon'}`;
      if (key !== this.runSaid) {
        this.runSaid = key;
        if (r.on) {
          ui.toast(`Пошёл косяк: ${low(name)}${where ? ` — ${where}` : ''}! Полтора часа клюёт в ${RUN_K} раза чаще`, 'gold', 5200);
          ui.feed(`Косяк: <b>${esc(name)}</b>${where ? ` ${esc(where)}` : ''} — до ${fmtClock(r.h1)} клюёт в ${RUN_K} раза чаще`);
          g.audio.jingle();
        } else {
          ui.toast(`В ${fmtClock(r.h0)} пойдёт косяк: ${low(name)}${where ? ` — ${where}` : ''}`, '', 4200);
          ui.feed(`Скоро косяк: <b>${esc(name)}</b>${where ? ` ${esc(where)}` : ''}, с ${fmtClock(r.h0)} до ${fmtClock(r.h1)}`);
        }
      }
    } else if (was && was.on) ui.feed(`Косяк ушёл: ${esc(low(fishName(was.sp)))} клюёт как обычно`);
    // ночь свечения (этап 63): мир светится, пока она идёт; сказать — когда скоро и когда началась
    const gl = g.glowNow ? g.glowNow(T) : null;
    if (g.world) g.world.glowK = gl && gl.on ? 1 : 0;
    if (gl) {
      const key = `${gl.day}:${gl.on ? 'on' : 'soon'}`;
      if (key !== this.glowSaid) {
        this.glowSaid = key;
        if (gl.on) {
          ui.toast('Море светится! Планктон поднялся — след лодки, прибой и всплески горят бирюзой до рассвета', 'gold', 5600);
          ui.feed('Ночь свечения: <b>море светится</b> до рассвета');
        } else {
          ui.toast(`Сегодня ночью море будет светиться: планктон поднимется к ${fmtClock(GLOW_FROM)}`, '', 4400);
          ui.feed(`Ночью — <b>свечение моря</b>, с ${fmtClock(GLOW_FROM)}`);
        }
      }
    }
    // регата (этап 63): за полтора часа игры до старта — кто хочет, к старту в своей лодке
    const rg = g.reg;
    if (rg && rg.soon && g.regatta && g.regatta.plan) {
      const key = `${rg.day}`;
      if (key !== this.regSaid) {
        this.regSaid = key;
        const laps = g.regatta.plan.laps;
        ui.toast(`В ${fmtClock(REGATTA_HOUR)} — регата: яхты жителей идут ${laps} ${laps === 1 ? 'круг' : laps < 5 ? 'круга' : 'кругов'} через буйки. Хотите с ними — к старту перед причалом в своей лодке`, 'gold', 6200);
        ui.feed(`Сегодня в ${fmtClock(REGATTA_HOUR)} — <b>регата</b>: старт перед причалом, призы за первые три места`);
      }
    }
    // гроза на подходе: следующая погода — гроза, до неё полторы-две минуты
    const wx = g.weather;
    if (wx && wx.to === 'storm' && wx.from !== 'storm' && wx.nextIn < 110) {
      const k = Math.floor((T + wx.nextIn) / 10);
      if (k !== this.stormSaid) {
        this.stormSaid = k;
        ui.toast('Гроза на подходе — через минуту-другую. Клюёт лучше, но ветер сильный: в лодке держитесь ближе к берегу', 'bad', 6200);
        ui.feed('Ветер крепчает: <b>гроза</b> на подходе');
      }
    }
  }
  /** Рыба косяка, пока он идёт (fishing.js: kit.run), — или null. */
  runSp() {
    return this.run && this.run.on ? this.run.sp : null;
  }
  /** Для ведущего радио: о косяке (идёт или скоро) и о грозе — строки или пусто. */
  radio() {
    const g = this.g;
    const out = {};
    const r = this.run;
    if (r) {
      const name = low(fishName(r.sp));
      const where = runWhere(r.sp, LOC_ID);
      out.run = r.on
        ? `Внимание рыбакам: идёт косяк — ${name}${where ? `, ${where}` : ''}. Торопитесь, до ${fmtClock(r.h1)} клюёт вчетверо чаще!`
        : `В ${fmtClock(r.h0)} ждём косяк: ${name}${where ? `, ${where}` : ''}. Готовьте снасти.`;
    }
    // этап 63: ночь свечения, регата, праздник после турнира
    const T = g.nowSec();
    const gl = g.glowNow ? g.glowNow(T) : null;
    if (gl) out.glow = gl.on ? 'Рыбаки, гляньте на воду: море светится! Планктон поднялся — каждый всплеск горит бирюзой.' : `Этой ночью ждём свечение моря — с ${fmtClock(GLOW_FROM)}. Выходите на лодках, такое бывает нечасто.`;
    const rg = g.reg;
    if (rg && rg.soon) out.regatta = `Сегодня в ${fmtClock(REGATTA_HOUR)} — регата! Старт перед причалом, призы за первые три места. Своя лодка — и вы в гонке.`;
    else if (rg && rg.on) out.regatta = 'Идёт регата: яхты огибают буйки. Болеем!';
    else if (g.regWinner && T - g.regWinner.at < 900) out.regatta = `Регату выиграла яхта «${g.regWinner.name}». Поздравляем экипаж!`;
    if (g.fiestaAt && T - g.fiestaAt.at < 600) out.fiesta = g.fiestaAt.who ? `Салют над причалом — в честь победителя турнира: ${g.fiestaAt.who}!` : 'Праздник на причале: салют в честь турнира!';
    const wx = g.weather;
    if (wx && wx.to === 'storm' && wx.from !== 'storm' && wx.nextIn < 240) out.storm = 'Штормовое предупреждение: идёт гроза. Клевать будет хорошо, но с лодки — поближе к берегу.';
    else if (wx && wx.kind === 'storm') out.storm = 'Над нами гроза. Держите удочки крепче и не заплывайте далеко.';
    return out;
  }
}
