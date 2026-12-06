// Продавец выходит в зал лавки. Пока в зале никого — он у окна прилавка, лицом к рынку (там им правит main.js, как
// раньше). Зашёл покупатель — продавец открывает служебную дверь за спиной, выходит в зал, здоровается и показывает
// товар: подходит к витрине, берёт вещь с открытой полки (удочку со стойки, приманку со щита, садок, леску, эхолот,
// подсачек из бочки) и, повернувшись к покупателю, рассказывает о ней — что это, чем хороша, почём; то, что за
// стеклом (катушки, крючки, банки «для чудищ», наживка в холодильнике), показывает рукой. Засмотрелся покупатель на
// вещь — продавец идёт рассказать о ней; ни на что не смотрит — советует сам: чего у игрока нет, лучше того, что
// стоит сейчас, и по карману. Купили — радуется. Зал опустел или покупатель открыл рынок у окна — возвращается за
// прилавок. Где встать, что показать и что сказать — vendorplan.js; дверь открывает лавка (shop.js), когда продавец
// подходит к ней.
//
// У каждого игрока продавец свой (как и дед Матвей — житель для красоты): он подходит к своему игроку, а если в зале
// только друзья — к ближнему из них. Для своего игрока продавец твёрдый: сквозь него не пройти (круг в CIRCLES).
import * as THREE from 'three';
import { ITEMS } from '../shared/data.js';
import { VENDOR_SPOT, inHall } from './shopplan.js';
import {
  DOOR_Z,
  HUB,
  hallSide,
  standFor,
  pickItem,
  pitch,
  sayDur,
  route,
  takes,
  yawTo,
  waitSpot,
  HELLO,
  IDLE_SAY,
  BACK_SAY,
  BOUGHT_SAY
} from './vendorplan.js';
import { LIFT, emoteDur, wantMocap } from './mocap.js';
import { clamp, angDiff } from './util.js';
import { CIRCLES, DECK_Y } from './terrain.js';

const WALK = 1.2; // м/с — неспешно, как дед Матвей
const TURN = 4.2; // рад/с — разворот
const REACH = 0.55; // с — протянуть руку к вещи (и вернуть её на место)
const LIFT_T = 0.5; // с — поднести вещь к покупателю
const LOW = DECK_Y + 0.75; // ниже — за вещью нагибаются (клип «поднять»)
const ROOM = { x0: -12.1, x1: -9.55, z0: 11.4, z1: 14.48 }; // куда можно ступить в зале (кроме прохода у служебной двери)
// поза левой руки с вещью перед покупателем: удочку и подсачек держат стоймя, мелочь — на ладони, садок — за ручку
const PRESENT = {
  long: { aLx: -0.42, aLz: 0.22, eL: -1.6, trx: 0.02 },
  small: { aLx: -0.8, aLz: 0.1, eL: -1.3, trx: 0.04 },
  bag: { aLx: -0.3, aLz: 0.16, eL: -0.35, trx: 0 }
};
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _qy = new THREE.Quaternion();
const _qt = new THREE.Quaternion();
const _y = new THREE.Vector3(0, 1, 0);
const _x = new THREE.Vector3(1, 0, 0);
const smooth = (t) => t * t * (3 - 2 * t);

export class ShopVendor {
  /** char — Character продавца (main.js), scene — куда класть вещь у него в руке. */
  constructor(char, scene) {
    this.c = char;
    this.scene = scene;
    this.mode = 'win'; // win — у окна прилавка; walk — идёт; hall — ждёт в зале; show — показывает вещь
    this.x = VENDOR_SPOT.x;
    this.z = VENDOR_SPOT.z;
    this.yaw = VENDOR_SPOT.yaw;
    this.wantYaw = null; // куда повернуться стоя
    this.v = 0;
    this.path = [];
    this.goal = null; // что делать, дойдя: enter — поздороваться, show — показать вещь, wait — ждать, win — к окну
    this.block = { x: this.x, z: this.z, r: 0.4, vendor: true };
    CIRCLES.push(this.block);
    this.inT = 0; // сколько свой игрок в зале
    this.othersT = 0; // сколько в зале только друзья
    this.emptyT = 0; // сколько зал пуст
    this.cool = 0; // после возвращения к окну — передышка
    this.say = '';
    this.sayT = 0;
    this.queue = [];
    this.sh = null; // показ: { slot, id, take, stand, phase, t, looked, lines }
    this.held = null; // вещь в руке: { obj, kind, len, id, on }
    this.next = null; // что показать следом (покупатель засмотрелся во время рассказа)
    this.recent = [];
    this.recN = 0; // советов подряд, пока покупатель ни на что не смотрит
    this.look = { id: null, t: 0, slot: null };
    this.k = 0; // счётчик фраз (чтобы не повторяться)
    this.hiAt = -99;
    this.idleT = 0;
    this.idleSaid = 0;
    this.blockT = 0;
    this.emote = null;
    this.emoteAge = 0;
    this.armL = 0; // вес позы левой руки (0 — висит, 1 — тянется к вещи или держит её)
    this.armR = 0; // правая — показывает на вещь
    this.aimL = { aLx: 0, aLz: 0, eL: 0 };
    this.aimR = { aRx: 0, aRz: 0, eR: 0 };
    this.talkT = 0;
    this.t = 0;
    this.buyer = null;
    this.st = { speed: 0, mode: 'idle', act: false, P: {}, clip: null, headYaw: 0, pitch: 0 };
  }

  // ───── речь ─────
  /** Сказать по очереди (облачко над головой): lines — строки (HTML для облачка), каждая — по длине. */
  speak(lines, now = false) {
    if (now) {
      this.queue = [];
      this.sayT = 0;
    }
    for (const s of lines) this.queue.push(s);
    if (this.sayT <= 0) this.nextSay();
  }
  nextSay() {
    const s = this.queue.shift();
    this.say = s || '';
    this.sayT = s ? sayDur(s) : 0;
  }
  get talking() {
    return this.sayT > 0 || this.queue.length > 0;
  }

  // ───── ходьба ─────
  go(path, goal) {
    this.path = path;
    this.goal = goal;
    this.mode = 'walk';
    this.blockT = 0;
  }
  /** Шаг по пути: обходит игроков, в зале — только по свободному полу. → true, когда дошёл. */
  walk(dt, people) {
    const wp = this.path[0];
    if (!wp) return true;
    let dx = wp.x - this.x;
    let dz = wp.z - this.z;
    const d = Math.hypot(dx, dz);
    const last = this.path.length === 1;
    if (d < (last ? 0.05 : 0.16)) {
      this.path.shift();
      if (!this.path.length) {
        this.v = 0;
        return true;
      }
      return false;
    }
    dx /= d;
    dz /= d;
    // игроки на пути: обойти стороной, а вплотную — подождать
    let sx = 0;
    let sz = 0;
    let stop = false;
    for (const q of people) {
      const qx = q.x - this.x;
      const qz = q.z - this.z;
      const qd = Math.hypot(qx, qz);
      if (qd > 1.4 || qd < 1e-3) continue;
      const ahead = (qx * dx + qz * dz) / qd;
      if (ahead < 0.15) continue;
      if (qd < 0.66 && ahead > 0.55 && Math.hypot(q.x - wp.x, q.z - wp.z) < d + 0.3) stop = true;
      const lx = -dz;
      const lz = dx;
      const s = qx * lx + qz * lz > 0 ? -1 : 1; // игрок слева — уходим вправо
      const w = (1.4 - qd) * ahead * 1.4;
      sx += lx * s * w;
      sz += lz * s * w;
    }
    if (stop && this.blockT < 2.5) {
      this.blockT += dt;
      this.v = Math.max(0, this.v - dt * 4);
      // игрок встал на пути: промежуточную точку пропускаем, у цели — останавливаемся, где стоим
      const fin = this.path[this.path.length - 1];
      if (this.blockT > 0.6 && this.path.length > 1) {
        this.path.shift();
        this.blockT = 0;
      } else if (this.blockT > 1.2 && this.goal !== 'win' && (this.goal !== 'show' || Math.hypot(fin.x - this.x, fin.z - this.z) < 0.9)) {
        this.path = [];
        this.v = 0;
        return true;
      }
    } else {
      if (!stop) this.blockT = 0;
      dx += sx;
      dz += sz;
      const n = Math.hypot(dx, dz) || 1;
      dx /= n;
      dz /= n;
      const err = Math.abs(angDiff(this.yaw, Math.atan2(dx, dz)));
      const want = (last ? Math.min(WALK, d * 1.8 + 0.25) : WALK) * clamp(Math.cos(err) * 1.4 - 0.2, 0, 1); // крутой поворот — сперва развернуться
      this.v += clamp(want - this.v, -dt * 3, dt * 2.5);
      let nx = this.x + dx * this.v * dt;
      let nz = this.z + dz * this.v * dt;
      if (hallSide(nx) && Math.abs(nz - DOOR_Z) > 0.24) {
        nx = clamp(nx, ROOM.x0, ROOM.x1);
        nz = clamp(nz, ROOM.z0, ROOM.z1);
      }
      this.x = nx;
      this.z = nz;
      this.turn(dt, Math.atan2(dx, dz));
    }
    return false;
  }
  turn(dt, to) {
    const e = angDiff(this.yaw, to);
    this.yaw = angDiff(0, this.yaw + clamp(e, -TURN * dt, TURN * dt));
    return Math.abs(e);
  }

  // ───── что делать ─────
  /** К кому продавец сейчас: свой игрок в зале, иначе ближний друг в зале. */
  pickBuyer(me, people) {
    if (me.in) return me;
    let best = null;
    let bd = Infinity;
    for (const q of people) {
      if (!inHall(q.x, q.z)) continue;
      const d = Math.hypot(q.x - this.x, q.z - this.z);
      if (d < bd) {
        bd = d;
        best = q;
      }
    }
    return best;
  }
  /** Показать вещь (место на витрине): идёт к ней. looked — покупатель сам на неё засмотрелся. */
  showItem(slot, looked, ctx) {
    const id = slot.id;
    const me = this.buyer || ctx.me;
    const st = standFor(slot.c, takes(id), me, ctx.people);
    const take = takes(id) && Math.hypot(st.x - slot.c.x, st.z - slot.c.z) < 0.9; // дальше — рука не дотянется: показывает
    this.sh = { slot, id, take, stand: st, phase: 'go', t: 0, looked, lines: pitch(id, ctx.p, looked, this.k++), low: slot.c.y < LOW };
    if (this.look.id === id) this.look.used = true;
    this.recent.push(id);
    if (this.recent.length > 8) this.recent.shift();
    this.dropHeld();
    if (take && ctx.shop && ctx.shop.heldModel) {
      // модель заранее (и её шейдеры — в фоне): пока продавец идёт, всё готово
      const h = ctx.shop.heldModel(id);
      h.id = id;
      h.obj.visible = false;
      this.scene.add(h.obj);
      if (ctx.shop.compile) ctx.shop.compile(h.obj);
      this.held = h;
    }
    this.go(route(this, st), 'show');
  }
  dropHeld() {
    const h = this.held;
    if (!h) return;
    if (h.obj.parent) h.obj.parent.remove(h.obj);
    h.obj.traverse((o) => {
      if (o.isMesh && o.geometry && !o.geometry.userData.shared) o.geometry.dispose();
    });
    this.held = null;
  }
  /** Вернуться за прилавок (к окну). */
  goBack(say = null) {
    if (say) this.speak([say], true);
    this.dropHeld();
    this.sh = null;
    this.next = null;
    this.emote = null;
    this.go(route(this, VENDOR_SPOT), 'win');
  }
  /** Ждать в зале рядом с покупателем. */
  goWait(ctx) {
    const me = this.buyer || ctx.me;
    const w = waitSpot(me, this, ctx.people);
    if (Math.hypot(w.x - this.x, w.z - this.z) < 0.25) {
      this.mode = 'hall';
      this.idleT = 0;
      return;
    }
    this.go(route(this, w), 'wait');
  }
  /** Сразу за прилавок, без хода (игрок ушёл из мира — в лобби, на заставку). */
  reset() {
    this.dropHeld();
    this.sh = null;
    this.next = null;
    this.emote = null;
    this.path = [];
    this.goal = null;
    this.mode = 'win';
    this.v = 0;
    this.queue = [];
    this.sayT = 0;
    this.say = '';
    this.armL = this.armR = 0;
    this.x = VENDOR_SPOT.x;
    this.z = VENDOR_SPOT.z;
    this.yaw = VENDOR_SPOT.yaw;
    this.block.x = this.x;
    this.block.z = this.z;
  }
  /** Покупатель что-то купил (main.js): то, что продавец показывал, — радуется. */
  bought(id) {
    if (this.mode === 'win' || !this.buyer) return;
    this.speak([BOUGHT_SAY[this.k++ % BOUGHT_SAY.length]], !this.sh || this.sh.id === id);
    if (!this.held) {
      this.emote = 'thumb';
      this.emoteAge = 0;
      wantMocap();
    }
  }
  /** После показа: следующая вещь, совет или ждать. */
  afterShow(ctx) {
    this.sh = null;
    const L = this.look;
    if (this.next) {
      const s = this.next;
      this.next = null;
      return this.showItem(s, true, ctx);
    }
    if (L.slot && L.t > 0.8 && !L.used) {
      this.recN = 0;
      return this.showItem(L.slot, true, ctx);
    }
    if (this.recN < 2) {
      const s = pickItem(ctx.shop.slots, ctx.p, this.buyer || ctx.me, this.recent);
      if (s) {
        this.recN++;
        return this.showItem(s, false, ctx);
      }
    }
    this.goWait(ctx);
  }

  /**
   * Каждый кадр, пока игрок в мире. ctx: { me: { x, z, fx, fz, in } — свой игрок (in — в зале), people — все игроки
   * в мире ({ x, z }), look — вещь, на которую смотрит свой игрок (место из shop.slots), market — открыт рынок,
   * nearMarket — свой игрок у рынка, p — профиль, shop — ShopRoom, hi() — поздороваться голосом }.
   * → состояние для Character.update; null — продавец у окна прилавка (им, как раньше, правит main.js).
   */
  update(dt, ctx) {
    this.t += dt;
    const { me, people } = ctx;
    if (this.sayT > 0 && (this.sayT -= dt) <= 0) this.nextSay();
    if (this.cool > 0) this.cool -= dt;
    // на что засмотрелся свой игрок
    const lid = ctx.look ? ctx.look.id : null;
    if (lid !== this.look.id) {
      this.look.id = lid;
      this.look.t = 0;
      this.look.slot = ctx.look;
      this.look.used = false; // о ней ещё не рассказывал
    } else this.look.t += dt;
    const others = people.some((q) => q !== me && inHall(q.x, q.z));
    this.inT = me.in ? this.inT + dt : 0;
    this.othersT = others && !me.in ? this.othersT + dt : 0;
    this.emptyT = me.in || others ? 0 : this.emptyT + dt;

    if (this.mode === 'win') {
      // у окна: зашёл покупатель — выходим к нему (не сразу: вдруг он только заглянул)
      const go = !ctx.market && this.cool <= 0 && (this.inT > 0.8 || (this.othersT > 1.5 && !ctx.nearMarket));
      if (!go) {
        this.x = VENDOR_SPOT.x;
        this.z = VENDOR_SPOT.z;
        this.yaw = VENDOR_SPOT.yaw;
        this.block.x = this.x;
        this.block.z = this.z;
        return null;
      }
      this.buyer = this.pickBuyer(me, people);
      this.go(route(this, HUB), 'enter');
    }
    this.buyer = this.pickBuyer(me, people) || this.buyer;
    // шёл за прилавок, а в зал кто-то вернулся — разворачивается к нему (если ещё в зале)
    if (this.mode === 'walk' && this.goal === 'win' && !ctx.market && (me.in || others) && hallSide(this.x)) {
      this.path = [];
      this.goal = null;
      this.mode = 'hall';
      this.idleT = 0;
    }
    // покупатель открыл рынок у окна — спешим за прилавок; зал опустел — возвращаемся
    if (this.goal !== 'win' || this.mode !== 'walk') {
      if (ctx.market) this.goBack(BACK_SAY);
      else if (this.emptyT > 2) {
        const s = this.sh;
        if (s && this.held && this.held.on) {
          // сперва вернуть вещь на место
          if (!s.leaving) {
            s.leaving = true;
            this.queue = [];
            this.sayT = Math.min(this.sayT, 0.5);
            if (s.phase === 'talk' || s.phase === 'lift' || s.phase === 'reach' || s.phase === 'stoop') {
              s.phase = 'put';
              s.t = 0;
            }
          }
        } else this.goBack();
      }
    }
    const st = this.st;
    st.act = false;
    st.clip = null;
    st.emote = null;
    st.P = {};
    st.pitch = 0;
    let face = this.buyer; // куда смотреть головой
    if (this.emote) {
      this.emoteAge += dt;
      if (this.emoteAge > emoteDur(this.emote)) this.emote = null;
    }

    if (this.mode === 'walk') {
      const done = this.walk(dt, people);
      if (done) {
        const g = this.goal;
        this.goal = null;
        if (g === 'win') {
          this.mode = 'win';
          this.cool = 1.5;
          this.x = VENDOR_SPOT.x;
          this.z = VENDOR_SPOT.z;
          this.wantYaw = VENDOR_SPOT.yaw;
          this.yaw = VENDOR_SPOT.yaw;
          this.buyer = null;
          this.recN = 0;
          this.block.x = this.x;
          this.block.z = this.z;
          return null;
        }
        if (g === 'enter') {
          this.mode = 'hall';
          this.idleT = 0;
          if (this.t - this.hiAt > 45) {
            // вышел в зал — поздоровался: помахал и сказал (на бухте — голосом)
            this.hiAt = this.t;
            this.emote = 'wave';
            this.emoteAge = 0;
            wantMocap();
            this.speak([HELLO], true);
            if (ctx.hi) ctx.hi();
          }
        } else if (g === 'show' && this.sh) {
          this.mode = 'show';
          this.sh.phase = 'face';
          this.sh.t = 0;
        } else {
          this.mode = 'hall';
          this.idleT = 0;
        }
      } else if (this.goal === 'show' && this.sh && this.look.slot && this.look.t > 1.2 && this.look.id !== this.sh.id && !this.look.used) {
        // по пути покупатель засмотрелся на другое — идём к нему
        this.showItem(this.look.slot, true, ctx);
      }
    }

    if (this.mode === 'hall') {
      // ждём рядом с покупателем: засмотрелся на вещь — идём рассказать; надолго затих — подскажем сами
      this.idleT += dt;
      if (this.buyer) this.wantYaw = yawTo(this.x, this.z, this.buyer.x, this.buyer.z);
      const greeting = this.emote === 'wave';
      if (!greeting && !this.talking) {
        if (this.look.slot && this.look.t > 1.0 && !this.look.used) {
          this.recN = 0;
          this.showItem(this.look.slot, true, ctx);
        } else if (this.idleT > (this.recN < 2 ? 1.2 : 40)) {
          if (this.recN >= 2) this.recN = 0;
          this.afterShow(ctx);
        } else if (this.recN >= 2 && this.idleT > 14 && this.idleSaid < 2 && this.t - (this.idleSayAt || 0) > 20) {
          this.idleSayAt = this.t;
          this.speak([IDLE_SAY[this.idleSaid++ % IDLE_SAY.length]]);
        }
      }
      if (this.buyer && this.mode === 'hall' && Math.hypot(this.buyer.x - this.x, this.buyer.z - this.z) > 3.2 && !greeting) this.goWait(ctx);
    }

    if (this.mode === 'show') face = this.stepShow(dt, ctx) || face;
    else {
      this.armL = Math.max(0, this.armL - dt * 3);
      this.armR = Math.max(0, this.armR - dt * 3);
    }
    const pointing = this.mode === 'show' && !!this.sh && !this.sh.take;
    if (this.mode !== 'walk' && this.wantYaw !== null) this.turn(dt, this.wantYaw);

    // поза: руки — к вещи или с вещью, голова — на покупателя (или на вещь)
    const P = st.P;
    if (this.armL > 0.001) {
      st.act = true;
      const k = this.armL;
      P.aLx = 0.06 + (this.aimL.aLx - 0.06) * k;
      P.aLz = 0.14 + (this.aimL.aLz - 0.14) * k;
      P.eL = -0.22 + (this.aimL.eL + 0.22) * k;
      if (this.aimL.trx) P.trx = this.aimL.trx * k;
      if (this.aimL.try) P.try = this.aimL.try * k;
    }
    if (this.armR > 0.001) {
      st.act = true;
      const k = this.armR;
      P.aRx = 0.06 + (this.aimR.aRx - 0.06) * k;
      P.aRz = -0.14 + (this.aimR.aRz + 0.14) * k;
      P.eR = -0.22 + (this.aimR.eR + 0.22) * k;
    }
    // руки свободны и продавец говорит — разговор с жестами (записанный клип); с вещью в левой — жестикулирует правой
    if (this.talking && this.mode !== 'walk' && !this.emote && this.armR < 0.05 && (!this.sh || this.sh.phase === 'talk')) {
      this.talkT += dt;
      const hold = this.armL > 0.5 || (pointing && this.armL > 0.05);
      st.clip = {
        clip: 'u_talk',
        t: this.talkT,
        w: clamp((this.talkW = Math.min(1, (this.talkW || 0) + dt * 2.5)), 0, 1) * (hold ? 0.55 : 0.75),
        arm: true,
        keepL: hold
      };
      st.act = st.act || hold;
    } else this.talkW = 0;
    if (this.emote) {
      st.emote = this.emote;
      st.emoteAge = this.emoteAge;
      st.emoteN = 0;
    }
    st.speed = this.v;
    const fy = face ? yawTo(this.x, this.z, face.x, face.z) : this.yaw;
    st.headYaw = clamp(angDiff(this.yaw, fy), -1.1, 1.1);
    if (face && face.y !== undefined) st.pitch = clamp(Math.atan2(face.y - DECK_Y - 1.6, Math.hypot(face.x - this.x, face.z - this.z)), -0.9, 0.5);
    this.block.x = this.x;
    this.block.z = this.z;
    return st;
  }

  /** Показ вещи по шагам. → на что смотреть головой ({ x, z, y? }) или null — на покупателя. */
  stepShow(dt, ctx) {
    const s = this.sh;
    const c = s.slot.c;
    const B = this.buyer || ctx.me;
    s.t += dt;
    const itemYaw = yawTo(this.x, this.z, c.x, c.z);
    const buyerYaw = yawTo(this.x, this.z, B.x, B.z);
    let face = null;
    const H = this.held;
    switch (s.phase) {
      case 'face': {
        // лицом к витрине (показывая рукой — вполоборота: между вещью и покупателем)
        this.wantYaw = s.take ? itemYaw : itemYaw + clamp(angDiff(itemYaw, buyerYaw), -0.9, 0.9) * 0.55;
        face = c;
        if (Math.abs(angDiff(this.yaw, this.wantYaw)) < 0.12 || s.t > 1) {
          s.phase = s.take ? (s.low ? 'stoop' : 'reach') : 'point';
          s.t = 0;
          if (s.low) wantMocap();
          s.side = angDiff(this.yaw, itemYaw) > 0 ? 'L' : 'R'; // показывает той рукой, с чьей стороны вещь
        }
        break;
      }
      case 'reach': {
        // тянется левой рукой к вещи, чуть подавшись вперёд
        face = c;
        this.aimArm('L', c, s.t / REACH);
        this.armL = Math.min(1, smooth(Math.min(1, s.t / REACH)));
        if (s.t >= REACH) {
          if (H) H.on = true;
          s.phase = 'lift';
          s.t = 0;
          s.from = { ...this.aimL };
        }
        break;
      }
      case 'stoop': {
        // за низкой вещью — нагнулся и поднял (записанный клип), на середине клипа вещь уже в руке
        face = c;
        this.st.clip = { clip: LIFT.clip, t: s.t, w: clamp(s.t / 0.12, 0, 1) * clamp((LIFT.len + 0.1 - s.t) / 0.25, 0, 1), arm: true };
        if (s.t > LIFT.len * 0.45 && H) H.on = true;
        if (s.t >= LIFT.len) {
          if (H) H.on = true;
          s.phase = 'lift';
          s.t = 0;
          s.from = { aLx: -2.2, aLz: 0.25, eL: -0.3 };
          this.aimL = { ...s.from };
          this.armL = 1;
        }
        break;
      }
      case 'lift': {
        // повернулся к покупателю и поднёс вещь
        this.wantYaw = buyerYaw;
        const k = smooth(Math.min(1, s.t / LIFT_T));
        const to = PRESENT[(H && H.kind) || 'small'];
        for (const key of ['aLx', 'aLz', 'eL', 'trx']) this.aimL[key] = (s.from[key] || 0) + ((to[key] || 0) - (s.from[key] || 0)) * k;
        this.aimL.try = (s.from.try || 0) * (1 - k);
        this.armL = 1;
        if (s.t >= LIFT_T) {
          s.phase = 'talk';
          s.t = 0;
          this.talkT = 0;
          this.speak(s.lines, true);
        }
        break;
      }
      case 'point': {
        // показывает рукой на вещь
        face = c;
        this.aimArm(s.side, c, 0);
        const k = smooth(Math.min(1, s.t / 0.45));
        if (s.side === 'L') this.armL = k;
        else this.armR = k;
        if (s.t >= 0.45) {
          s.phase = 'talk';
          s.t = 0;
          this.talkT = 0;
          this.speak(s.lines, true);
        }
        break;
      }
      case 'talk': {
        // рассказывает: с вещью в руке — лицом к покупателю, показывая рукой — вполоборота, первую фразу не опуская руки
        if (s.take) {
          this.wantYaw = buyerYaw;
          this.armL = 1;
        } else {
          if (this.queue.length >= s.lines.length - 1 && s.t < 3.2) {
            this.aimArm(s.side, c, 0);
            if (s.side === 'L') this.armL = 1;
            else this.armR = 1;
            face = s.t < 0.8 ? c : null;
          } else {
            this.armL = Math.max(0, this.armL - dt * 2.5);
            this.armR = Math.max(0, this.armR - dt * 2.5);
          }
          if (this.armR < 0.3 && this.armL < 0.3) this.wantYaw = buyerYaw;
        }
        // покупатель засмотрелся на другую вещь — договорим коротко и пойдём к ней
        const L = this.look;
        if (L.slot && L.id !== s.id && L.t > 1.6 && !L.used) {
          this.next = L.slot;
          this.queue = [];
          this.sayT = Math.min(this.sayT, 0.6);
        }
        if (!this.talking) {
          s.phase = s.take ? 'put' : 'done';
          s.t = 0;
        }
        break;
      }
      case 'put': {
        // вернуть вещь на место: повернуться к витрине, протянуть руку, оставить
        this.wantYaw = itemYaw;
        face = c;
        if (s.t > 0.35 && (Math.abs(angDiff(this.yaw, itemYaw)) < 0.15 || s.t > 1.1)) {
          s.phase = s.low ? 'unstoop' : 'reach2';
          s.t = 0;
          s.from = { ...this.aimL };
        }
        break;
      }
      case 'reach2': {
        face = c;
        const k = smooth(Math.min(1, s.t / REACH));
        const from = s.from;
        this.aimArm('L', c, 1);
        const to = { ...this.aimL };
        for (const key of ['aLx', 'aLz', 'eL', 'trx', 'try']) this.aimL[key] = (from[key] || 0) + ((to[key] || 0) - (from[key] || 0)) * k;
        if (s.t >= REACH) {
          this.dropHeld();
          s.phase = 'lower';
          s.t = 0;
        }
        break;
      }
      case 'unstoop': {
        face = c;
        this.armL = Math.max(0, 1 - s.t / 0.2);
        const tt = LIFT.len * 0.45 * Math.min(1, s.t / 0.5);
        this.st.clip = { clip: LIFT.clip, t: tt, w: clamp(s.t / 0.15, 0, 1) * clamp((0.95 - s.t) / 0.3, 0, 1), arm: true };
        if (s.t > 0.5) this.dropHeld();
        if (s.t >= 0.95) {
          s.phase = 'done';
          s.t = 0;
        }
        break;
      }
      case 'lower': {
        this.armL = Math.max(0, 1 - s.t / 0.4);
        if (s.t >= 0.4) {
          s.phase = 'done';
          s.t = 0;
        }
        break;
      }
      case 'done': {
        this.armL = Math.max(0, this.armL - dt * 3);
        this.armR = Math.max(0, this.armR - dt * 3);
        if (this.emptyT > 0) return (this.goBack(), null);
        this.afterShow(ctx);
        break;
      }
    }
    return face;
  }

  /**
   * Рука к точке c: поворот плеча так, чтобы рука смотрела на неё (по суставам куклы — в осях корпуса). Дальше вытянутой
   * руки — подаётся вперёд корпусом; ближе — сгибает локоть.
   */
  aimArm(side, c, k) {
    const J = this.c.j;
    const sh = side === 'L' ? J.aL : J.aR;
    this.c.group.updateMatrixWorld(true);
    sh.getWorldPosition(_a);
    _b.set(c.x, c.y, c.z).sub(_a);
    const dist = _b.length();
    J.torso.getWorldQuaternion(_q).invert();
    _b.applyQuaternion(_q).normalize();
    const len = 0.56 * this.c.root.scale.x;
    const bend = clamp((len - dist) / len, 0, 0.9) * 1.6; // ближе вытянутой руки — сгибаем локоть
    const az = Math.asin(clamp(_b.x, -1, 1));
    const ax = Math.atan2(-_b.z, -_b.y) + bend / 2;
    const lean = clamp((dist - len) * 1.2, 0, 0.32) * clamp(k, 0, 1);
    if (side === 'L') {
      this.aimL = { aLx: ax, aLz: az, eL: -0.12 - bend, trx: lean, try: clamp(az * 0.3, -0.25, 0.25) };
    } else this.aimR = { aRx: ax, aRz: az, eR: -0.1 - bend * 0.5 };
  }

  /** После Character.update: вещь — в кулаке левой руки (у героя — точно в кулаке, у куклы — у кисти). */
  post(dt) {
    const H = this.held;
    if (!H) return;
    H.obj.visible = !!H.on;
    if (!H.on) return;
    const hero = this.c.hero;
    if (hero && hero.gripL) hero.gripL.getWorldPosition(_a);
    else this.c.j.eL.localToWorld(_a.set(0, -0.28, 0.03));
    const o = H.obj;
    o.position.copy(_a);
    const B = this.buyer;
    const toB = B ? yawTo(_a.x, _a.z, B.x, B.z) : this.yaw;
    if (H.kind === 'long') {
      // стоймя, кольцами к покупателю, кончик чуть назад — над головой продавца
      _qy.setFromAxisAngle(_y, toB);
      _qt.setFromAxisAngle(_x, -0.14);
      o.quaternion.copy(_qy).multiply(_qt);
    } else if (H.kind === 'bag') {
      _qy.setFromAxisAngle(_y, this.yaw + 0.4);
      o.quaternion.copy(_qy);
    } else {
      // на ладони: медленно поворачивает, показывая со всех сторон
      o.position.y += 0.04 + Math.min(0.12, H.len * 0.35);
      _qy.setFromAxisAngle(_y, toB + Math.sin(this.t * 0.9) * 0.9);
      o.quaternion.copy(_qy);
    }
  }

  /** Имя и реплика над головой (как у деда Матвея). cam — камера; camHall — камера в зале. */
  tag(cam, w, h, camHall, v3) {
    const g = this.c.group;
    if (!g.visible || this.mode === 'win') return null;
    const inH = hallSide(this.x);
    // сквозь перегородку не видно. camHall — комната камеры (main.js, roomAt: 1 — зал лавки, 2 — домик, 0 — снаружи);
    // с этапа 50б это число, а не «да/нет», и сравнение с hallSide прятало продавца и в зале
    if ((camHall === 1) !== inH) return null;
    v3.set(this.x, DECK_Y + this.c.root.scale.x * 1.95, this.z);
    const d = v3.distanceTo(cam.position);
    v3.project(cam);
    const vis = (cam.reversedDepth ? v3.z > 0 : v3.z < 1) && Math.abs(v3.x) < 1.1 && Math.abs(v3.y) < 1.1 && (d < 6 || this.sayT > 0);
    return {
      id: 'npc-vendor',
      npc: true,
      x: (v3.x * 0.5 + 0.5) * w,
      y: (-v3.y * 0.5 + 0.5) * h,
      name: 'Торговец',
      slot: 0,
      talk: false,
      say: this.sayT > 0 ? this.say : '',
      vis,
      far: false,
      scale: clamp(1.25 - d / 14, 0.75, 1.05)
    };
  }
  /** Место вещи, которую он сейчас показывает рукой (подсветить, если игрок ни на что не смотрит). */
  pointSlot() {
    const s = this.sh;
    return s && !s.take && (s.phase === 'point' || s.phase === 'talk') ? s.slot : null;
  }
  /** Для проверок. */
  state() {
    const s = this.sh;
    return {
      mode: this.mode,
      goal: this.goal,
      x: +this.x.toFixed(2),
      z: +this.z.toFixed(2),
      yaw: +this.yaw.toFixed(2),
      say: this.say,
      show: s ? { id: s.id, take: s.take, phase: s.phase, looked: !!s.looked } : null,
      held: this.held ? { id: this.held.id, on: !!this.held.on, kind: this.held.kind } : null,
      recent: this.recent.slice()
    };
  }
}
