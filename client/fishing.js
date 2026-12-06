// Рыбалка игрока: прицел и заброс, поплавок, поклёвка, подсечка, вываживание, улов.
import * as THREE from 'three';
import { ITEMS, FISH_BY_ID, JUNK_BY_ID, RARITY, isLure, dayPart } from '../shared/data.js';
import { kitStats, biteDelay, rollFish, speciesWeights, fightInit, fightStep, fightAssist, dangerAt, spendTackle, addCatch, recordCatch, activity, trollRate, TROLL_K, T_DANGER, T_LOW } from '../shared/logic.js';
import { spotAt } from './terrain.js';
import { LOC_ID } from './loc/id.js';
import { waveH } from './water.js';
import { buildFloat, buildLure, LURE_SIDEWAYS, LURE_FLOATS, poseLure, floatScale } from './gear3d.js';
import { buildFish, wiggleFish, wetFish } from './fish3d.js';
import { FishLine, Dangle } from './line.js';
import { HANG_K } from './viewmodel.js';
import { clamp, damp, lerp, angDiff } from './util.js';
import { FS, FLAG } from './proto.js';

const tip = new THREE.Vector3();
const NO_GUIDES = []; // «колец нет»: леска идёт сразу от кончика (герой виден со стороны)
const end = new THREE.Vector3();
const dir = new THREE.Vector3();
const CHARGE_TIME = 0.85;
// Троллинг (этап 54): приманка идёт за кормой на этом расстоянии; правила хода и глубины — общие (shared/logic.js)
export const TROLL = { dist: 24, ...TROLL_K };
// где троллинг уже есть: сначала — только «Синий простор» (катер и океанская рыба)
export const TROLL_LOCS = new Set(['blue']);

export class Fishing {
  constructor({ scene, camera, vm, fx, schools, profile, hour, emit, wx = () => 1, cheats = null }) {
    Object.assign(this, { scene, camera, vm, fx, schools, profile, hour, emit, wx, cheats });
    this.state = 'idle';
    this.kit = kitStats(profile);
    this.line = new FishLine(scene, '#e8f4ff', () => this.vm.rod && this.vm.rod.path()); // леска идёт от катушки через кольца
    this.hanger = new Dangle();
    this.flying = false;
    this.bob = null;
    this.bobId = null;
    this.fish = null;
    this.aim = { ok: false, x: 0, z: 0, dist: 0, spot: null, clamped: false, act: 0 };
    this.power = 0;
    this.t = 0;
    this.castK = 0;
    this.target = { x: 0, z: 0 };
    this.bx = this.by = this.bz = 0;
    this.dip = 0;
    this.fight = null;
    this.catch = null;
    this.landT = 0;
    this.reeling = false;
    this.minD = 2.2; // ближе этого поплавок не кладём; из лодки — дальше, чтобы не упал на нос
    this.troll = false; // троллинг: приманка за кормой идущей лодки (этап 54)
    this.trollSide = 0; // на сколько метров вбок от кильватера — у каждого рыбака в лодке своя линия
    this.refreshGear();
  }

  /** Сменили снасти — пересобрать поплавок, леску, пересчитать набор. */
  refreshGear() {
    const p = this.profile;
    this.kit = kitStats(p);
    this.whoKey = ''; // подсказка эхолота «кто клюёт» зависит от снастей
    const lure = isLure(p.equip.tackle);
    const id = lure ? p.equip.tackle : p.equip.float;
    if (id !== this.bobId) {
      if (this.bob) this.scene.remove(this.bob);
      this.bob = lure ? buildLure(id) : buildFloat(id);
      this.bobScale = this.bob.userData.real; // настоящий размер: приманка 7–10 см, поплавок 6–18 см (gear3d.js)
      this.bob.scale.setScalar(this.bobScale);
      this.bob.visible = false;
      this.scene.add(this.bob);
      this.bobId = id;
    }
    this.lure = lure;
    this.line.setColor((ITEMS[p.equip.line] || {}).col || '#e8f4ff');
    this.vm.setRod(p.equip.rod, p.equip.reel, p.equip.line);
    if (this.vm.net && this.vm.net.setStyle) this.vm.net.setStyle(p.owned && p.owned.bignet ? 'bignet' : 'net');
  }
  get busy() {
    return this.state !== 'idle';
  }
  get lineOut() {
    return this.state !== 'idle' && this.state !== 'charge';
  }

  /** Куда смотрит прицел: точка на воде в пределах заброса. */
  updateAim(player) {
    const a = this.aim;
    // направление взгляда — прямо из углов игрока, без ожидания отрисовки кадра
    const cp = Math.cos(player.pitch);
    dir.set(-Math.sin(player.yaw) * cp, Math.sin(player.pitch), -Math.cos(player.yaw) * cp);
    const max = this.kit.cast;
    let d;
    if (dir.y < -0.03) {
      const tt = -this.camera.position.y / dir.y;
      d = Math.hypot(dir.x * tt, dir.z * tt);
    } else d = 999;
    const hx = dir.x / (Math.hypot(dir.x, dir.z) || 1);
    const hz = dir.z / (Math.hypot(dir.x, dir.z) || 1);
    a.clamped = d > max;
    d = clamp(d, this.minD, max);
    // если под прицелом берег или настил — отступаем дальше по лучу до воды
    let spot = null;
    for (let i = 0; i < 14 && !spot; i++) {
      const dd = d + i * 0.6;
      if (dd > max + 0.01) break;
      spot = spotAt(player.x + hx * dd, player.z + hz * dd);
      if (spot) d = dd;
    }
    a.ok = !!spot;
    a.dist = d;
    a.x = player.x + hx * d;
    a.z = player.z + hz * d;
    a.spot = spot;
    if (spot) {
      spot.hot = this.schools.isHot(a.x, a.z);
      spot.wx = this.wx();
      a.act = this.kit.sonar ? activity(spot, this.profile.equip.tackle, this.hour(), this.kit) : 0;
      a.who = this.kit.sonar2 ? this.whoBites(spot) : '';
    }
    return a;
  }

  /**
   * Эхолот-профи: кто сейчас клюёт в этом месте — три самых вероятных вида. Пересчитывается, только когда
   * меняется место, наживка или время суток, а не каждый кадр.
   */
  whoBites(spot) {
    const tk = this.profile.equip.tackle;
    const kit = this.cheatKit();
    const key = `${spot.zone}|${spot.pier ? 1 : 0}|${Math.round(spot.depth)}|${tk}|${dayPart(this.hour())}|${spot.hot ? 1 : 0}|${kit.moby ? 1 : 0}`;
    if (key !== this.whoKey) {
      this.whoKey = key;
      this.who = speciesWeights(spot, tk, this.hour(), LOC_ID, kit).sort((x, y) => y.w - x.w).slice(0, 3).map((e) => e.f.name.toLowerCase()).join(', ');
    }
    return this.who;
  }

  /** Включён ли сейчас хоть один код: улов, при котором он был включён, — вне зачёта (c.cheat). */
  cheatNow() {
    return !!(this.cheats && this.cheats.on.size);
  }
  /** Набор снастей с кодами (client/cheats.js): moby — клюёт только крупное, god — рыба не сходит. */
  cheatKit() {
    const c = this.cheats;
    this.kit.moby = !!(c && c.has('moby'));
    this.kit.god = !!(c && c.has('god'));
    this.kit.run = this.runSp ? this.runSp() : null; // этап 51: идёт косяк — его рыба берёт чаще (speciesWeights)
    return this.kit;
  }
  startBite() {
    this.spot.wx = this.wx(); // погода: в дождь и туман ждать поклёвку меньше
    const d = biteDelay(this.spot, this.profile.equip.tackle, this.hour(), this.kit, Math.random);
    // обучение новичка (этап 53): первая поклёвка — через 5–9 с, с одной пробой поплавка перед ней
    if (this.tutFast) {
      d.t = Math.min(d.t, 5 + Math.random() * 4);
      d.nibbles = Math.max(1, Math.min(d.nibbles, 2));
    }
    this.biteLeft = d.t;
    this.nibbles = [];
    let at = d.t;
    for (let i = 0; i < d.nibbles; i++) {
      at -= 0.7 + Math.random() * 1.1;
      if (at > 1) this.nibbles.push(at);
    }
  }
  toIdle() {
    this.state = 'idle';
    this.troll = false;
    this.trollFight = false;
    this.cheated = false;
    this.flying = false;
    this.bob.visible = false;
    this.line.hide();
    this.fight = null;
    this.reeling = false;
    if (this.fish) {
      this.fish.parent && this.fish.parent.remove(this.fish);
      this.fish = null;
    }
    this.fly = null;
    this.shown = null;
    this.drip = 0;
    this.kick = 0;
    this.big = 0;
    this.vm.setAura(null);
    this.vm.present(null);
  }
  /** Шум у самой наживки (рядом плюхнулась чужая снасть): выслеженная рыба уходит, клюнет теперь нескоро и кто придётся. */
  spook() {
    if (this.state !== 'wait' || !this.big) return false;
    this.big = 0;
    this.spot.big = 0;
    this.biteLeft += 3 + Math.random() * 3;
    return true;
  }
  /** Смотать леску (отмена). */
  reelIn(silent) {
    if (this.state === 'fight' || this.state === 'landed') return false;
    if (this.state !== 'idle' && !silent) this.emit('reelin');
    this.toIdle();
    return true;
  }

  /**
   * Троллинг (этап 54): в лодке, с приманкой, — пустить её за корму. Лодка идёт — приманка играет в кильватере,
   * а морская рыба бьёт по ней сама: удар — катушка визжит, рыба на крючке. Работает и у пассажира: лодку ведёт
   * хозяин. → удалось ли (иначе — подсказка, почему нет).
   */
  startTroll(player, side = 0) {
    if (this.state !== 'idle') return false;
    const b = player.boat;
    if (!TROLL_LOCS.has(LOC_ID)) return this.emit('toast', 'Троллинг — пока в «Синем просторе»'), false;
    if (!b) return this.emit('toast', 'Троллинг — с лодки: приманка идёт за кормой на ходу'), false;
    if (!isLure(this.profile.equip.tackle)) return this.emit('toast', 'Для троллинга нужна приманка — воблер или блесна (Снасти → Приманки)'), false;
    const s = this.trollSpot(b);
    if (!s || s.depth < TROLL.deep) return this.emit('toast', 'Здесь мелко — троллинг идёт на открытой воде, глубже 5 м'), false;
    this.troll = true;
    this.trollSide = side;
    this.trollSpd = 0;
    this.trollMsg = 0;
    this.trollT = 0.5;
    this.trollDepth = s.depth;
    this.state = 'wait';
    this.spot = s;
    this.spot.wx = this.wx();
    // приманка идёт к своему месту за кормой — от самой кормы
    const g = b.vis.group.position;
    this.bx = g.x;
    this.bz = g.z;
    this.by = 0;
    this.bob.visible = true;
    this.bob.scale.setScalar(this.bobScale);
    this.hanger.reset();
    this.big = 0;
    const d = biteDelay(s, this.profile.equip.tackle, this.hour(), this.kit, Math.random);
    this.biteLeft = d.t * TROLL.wait; // на ходу считается только время, когда лодка идёт как надо (trollRate)
    this.nibbles = [];
    this.emit('troll', { on: true, depth: s.depth, zone: s.zone });
    return true;
  }
  /** Где сейчас должна идти приманка: за кормой лодки b, чуть вбок от кильватера. */
  trollTarget(b, out) {
    const g = b.vis.group.position;
    const yaw = b.yaw;
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    const half = (b.vis.spec && b.vis.spec.half) || 2.2;
    const back = half + TROLL.dist;
    out.x = g.x - fx * back + fz * this.trollSide;
    out.z = g.z - fz * back - fx * this.trollSide;
    return out;
  }
  trollSpot(b) {
    const T = this.trollTarget(b, { x: 0, z: 0 });
    const s = spotAt(T.x, T.z);
    if (s) {
      s.hot = this.schools.isHot(T.x, T.z);
      s.troll = true; // кто берёт на ходу — своя таблица (TROLL_FISH)
    }
    return s;
  }
  /** Скорость лодки «от рыбы» во время боя, м/с (минус — лодка идёт к рыбе): по ней натяжение (shared/logic.js). */
  boatAway(player) {
    const b = player.boat;
    if (!b || !b.v) return 0;
    const vx = -Math.sin(b.yaw) * b.v;
    const vz = -Math.cos(b.yaw) * b.v;
    return -(vx * this.hx + vz * this.hz);
  }
  /**
   * Донка (этап 54): звякнул колокольчик — рыбак подошёл и подсёк. x, z — куда заброшена донка, spot — что там
   * за место. Бой — как у обычной удочки, с того места, где стоит рыбак.
   */
  strikeAt(x, z, spot) {
    if (this.state !== 'idle') this.toIdle();
    this.bx = x;
    this.bz = z;
    this.spot = spot;
    this.spot.hot = this.schools.isHot(x, z);
    const d = Math.hypot(x - this.camera.position.x, z - this.camera.position.z);
    this.hook(d);
    return this.fight;
  }

  update(dt, t, input, player) {
    const p = this.profile;
    this.t += dt;
    this.reeling = false;
    // из лодки — дальше, чтобы снасть не упала на нос; у катера нос с рубкой дальше от рыбака
    const hull = player.boat && player.boat.vis && player.boat.vis.spec;
    this.minD = player.boat ? (hull && hull.half ? hull.half + hull.seatZ + 0.8 : 3.4) : 2.2;
    this.inBoat = !!player.boat;
    const st = this.state;
    if (st === 'idle' || st === 'charge') this.updateAim(player);
    if ((st === 'fight' || st === 'beast') && this.cheatNow()) this.cheated = true; // код включили посреди боя

    if (st === 'idle') {
      if (input.hit('Primary') && input.enabled) {
        if (!this.aim.ok) this.emit('toast', 'Отсюда до воды не добросить — подойдите к краю');
        else if (player.sit && !player.dangle) this.emit('toast', 'Сидя на земле не забросить — встаньте или сядьте на край причала');
        else if (player.boat && player.boat.rider && Math.abs(player.boat.v) > 2.5) this.emit('toast', 'На ходу не забросить — попросите остановить лодку');
        else {
          this.state = 'charge';
          this.power = 0;
        }
      }
    } else if (st === 'charge') {
      this.power = Math.min(1, this.power + dt / CHARGE_TIME);
      if (!input.hold) {
        if (!this.aim.ok) this.toIdle();
        else {
          const need = this.aim.dist / this.kit.cast;
          const d = Math.max(this.minD, Math.min(this.aim.dist, Math.max(this.power, 0.12) * this.kit.cast));
          const k = d / this.aim.dist;
          this.target.x = player.x + (this.aim.x - player.x) * k;
          this.target.z = player.z + (this.aim.z - player.z) * k;
          let spot = spotAt(this.target.x, this.target.z);
          if (!spot) {
            this.target.x = this.aim.x;
            this.target.z = this.aim.z;
            spot = this.aim.spot;
          }
          spot.hot = this.schools.isHot(this.target.x, this.target.z);
          this.spot = spot;
          this.short = this.power < need - 0.04;
          this.state = 'cast';
          this.flying = false;
          this.castK = 0;
          this.castT = 0;
          this.flyT = 0.45 + d / 46;
          this.castDist = d;
          p.stats.casts++;
          this.emit('cast', { x: this.target.x, z: this.target.z, d, fly: this.flyT });
        }
      }
    } else if (st === 'cast') {
      this.castT += dt;
      this.castK = Math.min(1, this.castT / 0.26);
      const u = clamp((this.castT - 0.16) / this.flyT, 0, 1);
      this.vm.tipWorld(tip);
      if (this.castT > 0.16) {
        if (!this.flying) {
          // снасть срывается с того места, где висела под кончиком
          this.flying = true;
          this.bob.visible = true;
          this.from = this.hanger.on ? this.bob.position.clone() : tip.clone();
          this.bob.scale.setScalar(this.bobScale);
          this.hanger.reset();
        }
        const h = 1.1 + this.castDist * 0.11;
        this.bx = lerp(this.from.x, this.target.x, u);
        this.bz = lerp(this.from.z, this.target.z, u);
        this.by = lerp(this.from.y, 0, u) + Math.sin(Math.PI * u) * h;
        this.bob.position.set(this.bx, this.by, this.bz);
        if (!this.lure) this.bob.scale.setScalar(floatScale(this.bob, this.bx, this.bz)); // вдали поплавок не мельче точки
        this.bob.rotation.set(u * 9, 0, u * 5);
        this.line.set(tip, this.bob.position, 0.35 + Math.sin(Math.PI * u) * 1.2, -5);
      }
      if (u >= 1) {
        this.state = 'wait';
        this.bob.rotation.set(0, 0, 0);
        this.dip = -0.35;
        this.fx.splash(this.bx, this.bz, 0.45);
        // Рядом ходит крупная рыба (тень в воде)? Заметит наживку — дальше подойдёт и клюнет именно она, скоро и не мелкая.
        // Плюхнули прямо на неё — испугается и уйдёт.
        const seen = this.stalk ? this.stalk(this.bx, this.bz) : null;
        this.big = seen && !seen.spooked ? Math.max(0.05, seen.big) : 0;
        this.spot.big = this.big;
        this.startBite();
        // особая приманка в логове или заброс рядом с чудищем, которое уже взяло, — обычной поклёвки не будет (beast.js)
        if (this.onBeastLand && this.onBeastLand(this.bx, this.bz, this.spot)) this.biteLeft = Infinity;
        if (this.big) this.biteLeft = Math.min(this.biteLeft, 3.2 + Math.random() * 3);
        this.emit('land', { x: this.bx, z: this.bz, zone: this.spot.zone, hot: this.spot.hot, short: this.short, big: this.big, spooked: !!(seen && seen.spooked) });
      }
    } else if (st === 'wait' && this.troll) {
      this.trollStep(dt, t, input, player);
    } else if (st === 'wait' || st === 'bite') {
      const dx = this.bx - player.x;
      const dz = this.bz - player.z;
      const dist = Math.hypot(dx, dz);
      // смотать: правая кнопка или R; приманку ведут подмоткой
      if (input.hit('Secondary') || input.hit('KeyR')) {
        this.reelIn();
        return;
      }
      let reel = false;
      if (st === 'wait') {
        if (this.lure && input.hold) {
          reel = true;
          const sp = 1.7 * dt;
          this.bx -= (dx / dist) * sp;
          this.bz -= (dz / dist) * sp;
          const s = spotAt(this.bx, this.bz);
          if (dist < this.minD + 0.6 || !s) {
            this.emit('toast', 'Приманка у ног — забрасывайте снова');
            this.reelIn(true);
            return;
          }
          s.hot = this.schools.isHot(this.bx, this.bz);
          // блесна прошла мимо крупной рыбы — та бросается следом
          this.stalkT = (this.stalkT || 0) - dt;
          if (!this.big && this.stalk && this.stalkT <= 0) {
            this.stalkT = 0.25;
            const seen = this.stalk(this.bx, this.bz, 2.6, true);
            if (seen) {
              this.big = Math.max(0.05, seen.big);
              this.biteLeft = Math.min(this.biteLeft, 0.9 + Math.random() * 1.2);
              this.emit('stalk', { big: this.big });
            }
          }
          s.big = this.big;
          this.spot = s;
          if (Math.random() < dt * 5) this.fx.ripple(this.bx, this.bz, 0.35, 0.7);
        }
        if (!this.lure || reel) this.biteLeft -= dt;
        while (this.nibbles.length && this.biteLeft <= this.nibbles[0]) {
          this.nibbles.shift();
          this.dip = -0.09;
          this.fx.ripple(this.bx, this.bz, 0.45, 0.8);
          this.emit('nibble');
        }
        if (input.hit('Primary') && !this.lure && this.t - (this.lastEarly || 0) > 0.6) {
          this.lastEarly = this.t;
          this.emit('early');
        }
        if (this.biteLeft <= 0) {
          this.state = 'bite';
          this.biteT = this.kit.hookWin * (this.lure ? 1.5 : 1) * (this.tutFast ? 2 : 1); // новичку — вдвое дольше на подсечку
          this.dip = -0.42;
          this.fx.splash(this.bx, this.bz, 0.55);
          this.emit('bite', { win: this.biteT });
        }
      } else {
        if (!this.cheatKit().god) this.biteT -= dt; // «Бог Улова»: клюнувшая рыба ждёт подсечки сколько угодно
        if (input.hit('Primary')) {
          this.hook(dist);
          return;
        }
        if (this.biteT <= 0) {
          if (!this.lure) {
            const r = spendTackle(p);
            this.emit('missed', r);
            if (r.switched) this.refreshGear();
          } else this.emit('missed', { left: 1 });
          this.state = 'wait';
          this.startBite();
        }
      }
      this.reeling = reel;
      this.dip = damp(this.dip, st === 'bite' ? -0.4 + Math.sin(this.t * 30) * 0.05 : 0, st === 'bite' ? 20 : 5, dt);
      // поплавок настоящего размера (вдали — не мельче точки); его кивки и уход под воду — в долях заготовки
      const fs = this.lure ? 1 : floatScale(this.bob, this.bx, this.bz);
      if (!this.lure) this.bob.scale.setScalar(fs);
      // поппер и воблер держатся на поверхности, остальные приманки чуть притоплены; поплавок — на воде
      this.by = waveH(this.bx, this.bz, t) + this.dip * fs + (this.lure ? (LURE_FLOATS.has(this.bobId) ? -0.005 : -0.05) : 0);
      // приманку издалека не видно: где она, подсказывают круги от лески на воде
      if (this.lure && st === 'wait' && !reel && Math.random() < dt * 0.7) this.fx.ripple(this.bx, this.bz, 0.22, 0.5);
      this.bob.position.set(this.bx, this.by, this.bz);
      if (this.lure) poseLure(this.bob, this.bobId, dx, dz, t, st === 'bite' ? 0.5 : 0);
      else this.bob.rotation.set(Math.sin(t * 1.7 + this.bx) * 0.12, 0, Math.cos(t * 1.3) * 0.12 + (st === 'bite' ? 0.5 : 0));
      this.vm.tipWorld(tip);
      end.copy(this.bob.position);
      if (!this.lure) end.y += this.bob.userData.top * fs * 0.95; // леска — к верху поплавка
      this.line.set(tip, end, reel || st === 'bite' ? 0.08 : Math.min(1.2, 0.25 + dist * 0.03));
    } else if (st === 'fight') {
      const f = this.fight;
      const kit = this.cheatKit();
      // «Бог Улова»: каждый клик подтягивает рыбу (shared/logic.js, GOD_CLICK); держать кнопку тоже можно
      const evs = fightStep(f, { reel: input.hold, steer: input.steer, click: kit.god && input.hit('Primary'), boat: this.boatAway(player) }, dt, kit, Math.random);
      this.reeling = input.hold;
      const sty = f.style;
      const run = f.phase === 'run';
      const wide = sty === 'runner' || sty === 'snag';
      // Рыба ходит под водой: ближе по мере вываживания, в рывке уходит вбок. Путь для картинки сглажен:
      // когда легенда собралась с силами и забрала часть лески, она уносится назад броском, а не перескакивает.
      this.fp = damp(this.fp, f.p, 5, dt);
      const near = this.minD + 0.2;
      const d = near + (this.startDist - near) * (1 - this.fp);
      // вбок: бегун и хитрец уходят дальше и быстрее, тяжеловес ходит медленными дугами, залёгшая стоит на месте
      const sway = f.stuck ? this.side : run ? f.dir * Math.min(wide ? 6 : 4, d * (wide ? 0.55 : 0.4)) : Math.sin(this.t * (sty === 'bulldog' ? 0.5 : 0.9)) * (sty === 'bulldog' ? 1.1 : 0.6);
      this.side = damp(this.side, sway, wide && run ? 3 : 2.2, dt);
      const jit = sty === 'thrash' ? Math.sin(this.t * 21) * 0.06 * (run ? 1.6 : 1) : 0; // трясун мотает головой
      const fx = player.x + this.hx * d - this.hz * (this.side + jit);
      const fz = player.z + this.hz * d + this.hx * (this.side + jit);
      // глубина: залёгшая лежит на дне, тяжеловес ходит низом, в рывке рыба идёт под самой поверхностью
      this.deep = damp(this.deep, f.stuck ? -0.8 : sty === 'bulldog' && !run ? -0.5 : run ? -0.18 : -0.28, 4, dt);
      let fy = this.deep;
      const air = this.jumpT > 0;
      if (air) {
        this.jumpT -= dt;
        const u = 1 - this.jumpT / 0.75;
        fy = this.deep + Math.sin(Math.PI * u) * (0.75 + this.fishLen * 0.35) * (sty === 'jumper' ? 1.3 : 1);
        this.fish.rotation.z = Math.cos(Math.PI * u) * 0.9;
        this.fish.rotation.x = sty === 'jumper' ? Math.sin(Math.PI * u) * 1.2 : 0; // прыгун в воздухе ложится на бок
        if (Math.random() < dt * 40) this.fx.drip(fx, fy + waveH(fx, fz, t), fz, 1, 0.1 + this.fishLen * 0.15);
        if (this.jumpT <= 0) {
          this.fish.rotation.x = 0;
          this.fx.splash(fx, fz, 0.9 + Math.min(1.6, this.fishLen * 0.45));
        }
      } else this.fish.rotation.z = damp(this.fish.rotation.z, 0, 6, dt);
      const pxp = this.bx;
      const pzp = this.bz;
      this.bx = fx;
      this.bz = fz;
      this.by = fy + waveH(fx, fz, t);
      this.fish.position.set(fx, this.by, fz);
      // голова модели смотрит в −X: поворачиваем по ходу движения
      const step = Math.hypot(fx - pxp, fz - pzp);
      if (step > 0.002) this.fish.rotation.y += angDiff(this.fish.rotation.y, Math.atan2(fz - pzp, -(fx - pxp))) * (1 - Math.exp(-6 * dt));
      wiggleFish(this.fish, this.t, f.stuck ? 0.25 : run ? 1.6 : sty === 'thrash' ? 1.3 : 0.9);
      this.vm.tipWorld(tip);
      if (!air) {
        this.wakeT -= dt;
        if (this.wakeT <= 0) {
          this.wakeT = run ? 0.1 : f.stuck ? 0.8 : 0.4;
          this.fx.ripple(fx, fz, run ? 0.7 : f.stuck ? 0.22 : 0.4, 0.9);
          // в рывке рыба идёт под самой поверхностью — за ней остаётся пенный след
          if (run) this.fx.wake(fx, fz, 0.2 + this.fishLen * 0.2, 1.3);
        }
        // леска режет воду: у точки входа летят брызги, назад по ходу рыбы
        if (run && step > 0.004 && Math.random() < dt * 34) {
          const k = Math.min(3, step / Math.max(dt, 0.004)) * 0.35;
          this.fx.drop(fx, 0.04, fz, (-(fx - pxp) / step) * k + (Math.random() - 0.5) * 0.5, 0.7 + Math.random() * 0.9, (-(fz - pzp) / step) * k + (Math.random() - 0.5) * 0.5, 0.028 + Math.random() * 0.02, 0.6);
        }
      }
      const hot = f.T > dangerAt(f);
      // леска на пределе: с неё срывает капли
      if (hot && Math.random() < dt * 26) {
        const u = 0.25 + Math.random() * 0.7;
        this.fx.drop(lerp(tip.x, fx, u), lerp(tip.y, 0.05, u), lerp(tip.z, fz, u), (Math.random() - 0.5) * 0.9, 0.3 + Math.random() * 0.8, (Math.random() - 0.5) * 0.9, 0.018 + Math.random() * 0.014, 0.5);
      }
      this.kick -= Math.sign(this.kick) * Math.min(Math.abs(this.kick), dt * 3.2);
      // Чем крупнее рыба, тем выше всплески: окунь плещет, тунец и акула поднимают столб воды
      const bigK = Math.min(1.3, Math.log10(1 + (this.catch.w || 0)) / 1.5);
      for (const e of evs) {
        if (e === 'jump') {
          this.jumpT = 0.75;
          this.fx.splash(fx, fz, 0.8 + bigK * 1.3);
          this.emit('jump', { x: fx, z: fz });
        } else if (e === 'run') {
          this.fx.splash(fx, fz, 0.5 + bigK * 0.8);
          this.kick = Math.max(this.kick, 0.55);
          this.emit('run', { dir: f.dir });
        } else if (e === 'warn') this.emit('warn');
        else if (e === 'calm') this.emit('calm');
        else if (e === 'rage') {
          // легенда собралась с силами: вода вскипает, леска уходит обратно
          this.fx.splash(fx, fz, 1.6 + bigK);
          this.fx.ripple(fx, fz, 3.4, 2.2, 0.25);
          this.fx.ripple(fx, fz, 4.6, 2.8, 0.5);
          this.kick = 1;
          this.emit('rage', { left: f.boss, x: fx, z: fz });
        } else if (e === 'stuck') {
          this.fx.ripple(fx, fz, 0.9, 1.6);
          this.emit('stuck');
        } else if (e === 'unstuck') {
          this.fx.splash(fx, fz, 0.7);
          this.kick = Math.max(this.kick, 0.4);
          this.emit('unstuck');
        } else if (e === 'wrap') {
          this.fx.splash(fx, fz, 0.5);
          this.kick = Math.max(this.kick, 0.8);
          this.emit('wrap');
        } else if (e === 'landed') return this.land();
        else if (e === 'snap' || e === 'escape') {
          if (e === 'snap') p.stats.snaps++;
          else p.stats.escapes++;
          let lostLure = false;
          if (e === 'snap' && this.lure) {
            const r = spendTackle(p);
            lostLure = true;
            if (r.switched) this.bobId = null;
          }
          this.fx.splash(fx, fz, 0.8);
          this.emit('lost', { why: e, sp: this.catch.sp, w: this.catch.w, lostLure, style: sty, air: f.jumpT > 0, wrapped: f.wrapped });
          this.toIdle();
          this.refreshGear();
          return;
        }
      }
      end.set(fx, Math.max(this.by + 0.05, -0.05), fz);
      this.line.set(tip, end, f.T < T_LOW ? 0.5 : 0.02, -5, hot ? 0.014 : sty === 'thrash' ? 0.007 : 0, this.t);
    } else if (st === 'beast') {
      // Общий бой с чудищем: своя леска — натяжение и рывки как у гиганта; общий ход ведёт сервер (beast.js).
      // Подмотка без опасного натяжения копится и уходит серверу; вытащить существо одному нельзя.
      const f = this.fight;
      const p0 = f.p;
      // «Бог Улова» бережёт свою леску (не рвётся), но общий ход боя с чудищем ведёт сервер — кликами его не ускорить
      const evs = fightStep(f, { reel: input.hold, steer: input.steer }, dt, this.cheatKit(), Math.random);
      this.reeling = input.hold;
      if (f.p > p0 && f.T < dangerAt(f)) this.beastGain += f.p - p0;
      f.p = 0.4; // путь здесь не копится: держим середину, чтобы рыба не «вышла» сама
      for (const e of evs) {
        // ослабла леска — существо с крючка не сходит (его держат и другие); рвётся — да
        if (e === 'escape') {
          f.result = null;
          f.slack = 0;
          continue;
        }
        if (e === 'snap') {
          p.stats.snaps++;
          this.emit('beastLost', { why: e });
          this.beastSrc = null;
          this.toIdle();
          return;
        }
        if (e === 'run' || e === 'rage') this.kick = Math.max(this.kick, 0.7);
      }
      this.kick -= Math.sign(this.kick) * Math.min(Math.abs(this.kick), dt * 3.2);
      this.vm.tipWorld(tip);
      if (this.beastSrc) this.beastSrc.lineEnd(end);
      this.bx = end.x;
      this.by = end.y;
      this.bz = end.z;
      const hot = f.T > dangerAt(f);
      this.line.set(tip, end, f.T < T_LOW ? 0.6 : 0.02, -5, hot ? 0.016 : 0, this.t);
    } else if (st === 'landed') {
      this.landT += dt;
      const sh = this.shown;
      const fish = this.fish;
      if (this.fly) {
        const fl = this.fly;
        fl.t += dt;
        const pos = fish.position;
        this.vm.tipWorld(tip);
        if (sh.net) {
          // С подсаком: последняя подмотка — рыба скользит по воде к ногам, там её подхватывают сеткой.
          const e = Math.min(1, fl.t / 0.34);
          const k = e * e;
          const tx = player.x + this.hx * 1.1;
          const tz = player.z + this.hz * 1.1;
          pos.set(lerp(fl.from.x, tx, k), 0, lerp(fl.from.z, tz, k));
          pos.y = waveH(pos.x, pos.z, t) - 0.07;
          fish.rotation.set(0, Math.atan2(-this.hz, this.hx), 0); // головой к рыбаку
          wiggleFish(fish, this.t, 1.8);
          this.fx.drop(pos.x, 0.05, pos.z, this.hx * 1.2 + (Math.random() - 0.5), 0.8 + Math.random(), this.hz * 1.2 + (Math.random() - 0.5), 0.03 + Math.random() * 0.02, 0.6);
          if (Math.random() < dt * 22) this.fx.wake(pos.x, pos.z, 0.2 + this.fishLen * 0.2, 1.1);
          end.set(pos.x, 0, pos.z);
          this.line.set(tip, end, 0.02, -5);
          if (e >= 1) {
            this.fx.splash(tx, tz, 0.9);
            this.present();
          }
        } else {
          // Без подсака: рыбу выдёргивают из воды, она по дуге прилетает под кончик удилища и повисает на леске.
          const e = Math.min(1, fl.t / 0.5);
          const k = e * e * (3 - 2 * e);
          this.vm.fishSlot.getWorldPosition(end);
          end.y -= fl.s1 * 0.5; // в гнезде — рот рыбы, сама она на полдлины ниже
          pos.lerpVectors(fl.from, end, k);
          pos.y += Math.sin(e * Math.PI) * (0.5 + fl.from.distanceTo(end) * 0.05);
          const s = fl.s0 + (fl.s1 - fl.s0) * k;
          fish.scale.setScalar(s);
          fish.rotation.set(0, this.camera.rotation.y + (1 - k) * 2.2, -Math.PI / 2 * Math.min(1, e * 1.6)); // голова — вверх, к леске
          this.fx.drip(pos.x, pos.y, pos.z, 2, 0.08);
          wiggleFish(fish, this.t, 1.6);
          end.set(pos.x, pos.y + s * 0.5 * Math.min(1, e * 1.6), pos.z);
          this.line.set(tip, end, 0.01, -5);
          if (e >= 1) this.present();
        }
      } else {
        // Рыба в руках. Первые секунды бьётся всем телом — часто и сильно, леска с ней ходит ходуном; потом обмякает
        // и только изредка взмахивает хвостом. Мокрая: блестит и переливается, плавники дрожат; первое время с неё течёт.
        this.heldT += dt;
        const flap = Math.max(0, Math.sin(this.landT * 2.3 + 1)) ** 6; // раз в пару секунд — взмах хвостом
        const thrash = sh.junk ? 0 : Math.exp(-this.heldT * 0.8) * (0.55 + 0.45 * Math.sin(this.heldT * 7.3) ** 2); // рывками, а не ровно
        this.wigT += dt * (1 + 1.5 * thrash);
        wetFish(fish, 1, 0.45 + 1.6 * thrash + flap);
        if (sh.net) {
          // в сетке рыба лежит на боку, спиной от ручки; бьётся — подпрыгивает и перекатывается
          const hop = Math.abs(Math.sin(this.wigT * 9)) * thrash;
          fish.position.y = sh.dy + hop * sh.s * 0.07;
          fish.rotation.set(-Math.PI / 2 + flap * 0.1 + Math.sin(this.wigT * 9 + 0.7) * 0.22 * thrash, Math.sin(this.t * 1.1) * 0.03, 0.05 + Math.sin(this.wigT * 4.5) * 0.12 * thrash);
          wiggleFish(fish, this.wigT, 0.2 + flap * 1.6 + thrash * 2.1);
        } else {
          // как на витрине: рыба медленно поворачивается то одной стороной бока, то другой, но спиной к рыбаку не встаёт
          this.spin = 0.15 + 0.75 * Math.sin(this.heldT * 0.5 + 0.3) + Math.sin(this.wigT * 4.5) * 0.3 * thrash;
          fish.rotation.set(Math.sin(this.wigT * 9 + 0.4) * 0.2 * thrash, this.spin, -Math.PI / 2 + Math.sin(this.wigT * 4.5) * 0.14 * thrash);
          wiggleFish(fish, this.wigT, 0.2 + flap * 1.3 + thrash * 2.0);
          this.vm.swV += Math.sin(this.wigT * 9) * thrash * dt * 5.5; // рывки рыбы раскачивают её на леске
        }
        if (this.drip > 0) {
          this.drip -= dt;
          if (Math.random() < dt * 30 * this.drip * this.drip) {
            if (this.dripFrom) {
              // герой виден со стороны: капает с рыбы в его руке (место даёт игра), а не перед камерой
              this.dripFrom(tip);
              this.fx.drip(tip.x, tip.y - 0.15, tip.z, 1, 0.05);
            } else {
              (sh.net ? this.vm.netSlot : fish).getWorldPosition(tip);
              this.fx.drip(tip.x, tip.y - (sh.net ? 0.1 : sh.s * 0.45), tip.z, 1, sh.net ? sh.hoop * 0.4 : 0.05);
            }
          }
        }
      }
      if (this.landT > 0.4 && (input.hit('Primary') || input.hit('KeyE'))) return this.finish(false);
      if (this.landT > 0.4 && input.hit('KeyR')) return this.finish(true);
      // этап 56: мелочь — чайкам (где они есть; решает игра — gullsOk)
      if (this.landT > 0.4 && input.hit('KeyG') && this.gullsOk && this.gullsOk(this.catch)) return this.finish('gulls');
      if (this.landT > 9) return this.finish(false);
    }
    if (this.state === 'idle' || this.state === 'charge' || (this.state === 'cast' && !this.flying)) this.hangTackle(dt);
  }

  /** Без заброса снасть висит под кончиком: леска от катушки через кольца, из последнего — вниз к поплавку или приманке. */
  /** Троллинг, каждый кадр: приманка идёт за кормой; клюёт, только пока лодка идёт как надо и под ней глубоко. */
  trollStep(dt, t, input, player) {
    const b = player.boat;
    if (!b || input.hit('Secondary') || input.hit('KeyR')) {
      this.reelIn(!b);
      return;
    }
    const T = this.trollTarget(b, (this._tt ||= { x: 0, z: 0 }));
    // приманка тянется за лодкой с запаздыванием: на повороте она описывает дугу
    const k = 1 - Math.exp(-dt * 1.6);
    this.bx += (T.x - this.bx) * k;
    this.bz += (T.z - this.bz) * k;
    this.by = waveH(this.bx, this.bz, t) + 0.02;
    this.bob.position.set(this.bx, this.by, this.bz);
    poseLure(this.bob, this.bobId, player.x - this.bx, player.z - this.bz, t, 0); // ушком — к рыбаку, как при подмотке
    this.vm.tipWorld(tip);
    this.line.set(tip, this.bob.position, 0.2, -5);
    // за приманкой — бурунчик
    this.trollFx = (this.trollFx || 0) - dt;
    const sp = Math.abs(b.v);
    if (this.trollFx <= 0 && sp > 0.8) {
      this.trollFx = 0.12;
      this.fx.ripple(this.bx, this.bz, 0.3, 0.6);
    }
    // где идёт приманка: раз в полсекунды
    this.trollT = (this.trollT || 0) - dt;
    if (this.trollT <= 0) {
      this.trollT = 0.5;
      const s = spotAt(this.bx, this.bz);
      if (s) {
        s.hot = this.schools.isHot(this.bx, this.bz);
        s.wx = this.wx();
        s.troll = true;
        this.spot = s;
      }
      this.trollDepth = s ? s.depth : 0;
    }
    const rate = trollRate(sp, this.trollDepth || 0, !!this.spot.hot);
    const good = rate > 0;
    this.trollSpd = sp;
    this.trollGood = good;
    // слишком быстро — приманка выпрыгивает из воды; стоим — она тонет и не играет
    this.trollMsg -= dt;
    if (sp > TROLL.max + 1 && this.trollMsg <= 0) {
      this.trollMsg = 6;
      this.emit('toast', 'Слишком быстро — приманка выскакивает из воды. На троллинге — малый ход');
    }
    this.biteLeft -= dt * rate;
    if (this.biteLeft <= 0) {
      // удар: рыба взяла сама — катушка визжит, рыба на крючке
      this.trollFight = true;
      const d = Math.hypot(this.bx - player.x, this.bz - player.z);
      this.emit('strike', { x: this.bx, z: this.bz, hot: !!this.spot.hot });
      this.troll = false;
      this.hook(d);
    }
  }
  hangTackle(dt) {
    const bob = this.bob;
    // герой виден со стороны (кадр «кино», фоторежим): снасть висит под кончиком его удочки — её даёт игра (tipFrom)
    const ext = this.tipFrom;
    if ((!ext && !this.vm.root.visible) || !this.vm.rod || !bob) {
      if (bob) bob.visible = false;
      this.line.hide();
      this.hanger.reset();
      return;
    }
    if (ext) ext(tip);
    else this.vm.tipWorld(tip);
    const guides = ext ? NO_GUIDES : null; // по кольцам своей удочки (перед глазами) леску ведём только в виде из глаз
    // под кончиком — настоящего размера, как и на воде вблизи
    const h = this.hanger.step(tip, this.lure ? 0.22 : 0.3, Math.min(dt, 0.05));
    bob.scale.setScalar(this.bobScale);
    bob.visible = true;
    this.hanger.place(bob, tip, (this.lure ? 0.29 : bob.userData.top) * this.bobScale, this.lure && LURE_SIDEWAYS.has(this.bobId));
    this.line.set(tip, h, 0, -99, 0, 0, guides);
  }

  /** Рыба долетела: теперь она в кадре у рыбака — висит на леске под кончиком удилища или лежит в подсаке. */
  present() {
    const sh = this.shown;
    const fish = this.fish;
    this.scene.remove(fish);
    this.line.hide();
    fish.scale.setScalar(sh.s);
    if (sh.net) {
      fish.position.set(0, sh.dy, 0);
      fish.rotation.set(-Math.PI / 2, 0, 0.05);
      this.vm.netSlot.add(fish);
    } else {
      fish.position.set(0, -sh.s * 0.5, 0);
      this.spin = 0.37;
      fish.rotation.set(0, this.spin, -Math.PI / 2);
      this.vm.fishSlot.add(fish);
    }
    this.vm.present(sh);
    if (sh.rar >= 0) this.vm.setAura(RARITY[sh.rar].color, sh.rar);
    this.drip = 2.4;
    this.fly = null;
    this.heldT = 0; // сколько рыба в руках: первые секунды она бьётся
    this.wigT = this.t;
    wetFish(fish, 1, 1);
    // вода стекает с неё разом — и дальше струйками
    fish.getWorldPosition(tip);
    this.fx.drip(tip.x, tip.y, tip.z, 16, sh.s * 0.3);
  }

  hook(dist) {
    const p = this.profile;
    const c = this.rollOnce || rollFish(this.spot, p.equip.tackle, this.hour(), Math.random, LOC_ID, this.cheatKit());
    const forced = !!this.rollOnce; // проверки и снимки: рыба задана заранее, наживка не тратится
    this.rollOnce = null;
    if (!this.lure && !forced) {
      const r = spendTackle(p);
      if (r.switched) this.pendingGear = true;
      this.emit('bait', r);
    }
    this.catch = c;
    this.cheated = this.cheatNow(); // код включён при подсечке (или включится до конца боя) — улов вне зачёта
    this.catchAt = { zone: this.spot.zone, boat: !!this.inBoat }; // где поймано — для заданий
    this.fight = fightInit(c, this.kit, Math.random);
    this.state = 'fight';
    this.startDist = Math.max(this.minD + 0.8, dist);
    const dx = this.bx - this.camera.position.x;
    const dz = this.bz - this.camera.position.z;
    const l = Math.hypot(dx, dz) || 1;
    this.hx = dx / l;
    this.hz = dz / l;
    this.side = 0;
    this.jumpT = 0;
    this.wakeT = 0;
    this.fp = this.fight.p;
    this.deep = -0.3;
    this.kick = -1; // подсечка: удилище рывком идёт вверх
    this.bob.visible = false;
    const f = FISH_BY_ID[c.sp];
    this.fishLen = c.junk ? 0.3 : clamp(c.len / 100, 0.16, 2.6);
    this.fish = c.junk ? new THREE.Group() : buildFish(c.sp);
    this.fish.scale.setScalar(this.fishLen);
    this.fish.position.set(this.bx, -0.3, this.bz);
    this.scene.add(this.fish);
    this.fx.splash(this.bx, this.bz, 0.8);
    this.emit('hook', { rho: this.fight.rho, rar: f ? f.rar : 0, style: this.fight.style, boss: this.fight.boss, giant: this.fight.giant, legend: !!(f && f.rar >= 4) });
  }

  land() {
    const c = this.catch;
    this.state = 'landed';
    this.landT = 0;
    if (c.junk) {
      this.scene.remove(this.fish);
      this.fish = this.junkModel(c.sp);
      this.scene.add(this.fish);
    }
    const f0 = FISH_BY_ID[c.sp];
    const rar = f0 ? f0.rar : c.sp === 'chest' ? 4 : -1;
    // Как показываем улов. Без подсака рыба висит на леске под кончиком удилища — в двух метрах от глаз, поэтому крупнее.
    // С подсаком — лежит в сетке, которую держит левая рука; длинная рыба стоит в ней наискось, головой над обручем.
    const net = !!this.kit.net && !(this.fight && this.fight.giant); // гигант в подсак не влезает: висит на багре у борта
    const base = c.junk ? 0.3 : clamp(0.2 + this.fishLen * 0.22, 0.24, 0.62);
    const s = base * (net ? 1.08 : HANG_K);
    const hoop = clamp(s * 1.02, 0.38, 0.6); // поперечник обруча: под рыбу
    const over = clamp((s - hoop * 0.92) / (hoop * 0.3), 0, 1); // рыба длиннее сетки — лежит поверх обруча, а не в мешке
    this.shown = {
      net, s, rar, junk: !!c.junk, hoop,
      heavy: c.junk ? 0.3 : clamp(Math.log10(1 + c.w * 3) / 2.2, 0.12, 1), // насколько гнёт удилище
      dy: -0.07 * hoop / 0.45 + over * 0.09 // середина рыбы относительно плоскости обруча
    };
    this.fly = { t: 0, from: new THREE.Vector3(this.bx, -0.1, this.bz), s0: c.junk ? 0.3 : this.fishLen, s1: s, rar };
    this.fish.position.copy(this.fly.from);
    this.fish.rotation.x = 0;
    wetFish(this.fish, 1, 1); // из воды — мокрая
    this.fx.splash(this.bx, this.bz, 1.2 + Math.max(0, rar) * 0.15);
    const full = this.profile.cooler.length >= this.kit.bagCap;
    if (this.cheated || this.cheatNow()) c.cheat = true;
    this.emit('caught', { c, full });
  }
  /** Друг рядом подсачил рыбу (правила — assistBlock в logic.js). name — кто помог. → взята ли рыба */
  assist(name) {
    if (this.state !== 'fight' || !fightAssist(this.fight)) return false;
    this.catch.help = String(name || 'друг');
    this.land();
    return true;
  }
  /**
   * Решение по улову: в садок или отпустить. release === 'gulls' — мелочь бросили чайкам (этап 56): в садок она не идёт,
   * но и отпущенной не считается — опыт как за обычную рыбу, задание «отпустить» её не засчитывает.
   */
  finish(release) {
    if (this.state !== 'landed') return;
    const p = this.profile;
    const c = this.catch;
    const gulls = release === 'gulls';
    let released = !!release;
    if (!released) {
      const r = addCatch(p, c, this.kit);
      if (!r.ok) released = true;
    }
    const rec = recordCatch(p, c, released && !gulls);
    this.emit('kept', { c, released, gulls, forced: released && !release, ...(this.catchAt || {}), ...rec });
    this.toIdle();
    if (this.pendingGear) {
      this.pendingGear = false;
      this.refreshGear();
    }
  }
  /** Для проверок: что за место в точке (x, z) и кто там клюнет — по тем же правилам, что и при настоящем забросе. */
  probe(x, z, hour = this.hour()) {
    const spot = spotAt(x, z);
    return spot ? { spot, c: rollFish(spot, this.profile.equip.tackle, hour, Math.random, LOC_ID, this.cheatKit()) } : null;
  }
  /** Для проверок и снимков: сразу начать вываживание рыбы sp (u — размер от 0 до 1) в dist метрах перед собой. */
  startFight(sp, u = 0.5, dist = 9) {
    if (this.fish) (this.fish.parent || this.scene).remove(this.fish);
    this.vm.setAura(null);
    this.vm.present(null);
    const f = FISH_BY_ID[sp];
    const w = Math.round((f.w[0] + (f.w[1] - f.w[0]) * u) * 1000) / 1000;
    const yaw = this.camera.rotation.y;
    this.bx = this.camera.position.x - Math.sin(yaw) * dist;
    this.bz = this.camera.position.z - Math.cos(yaw) * dist;
    this.spot = spotAt(this.bx, this.bz) || { zone: 'bay', depth: 4 };
    const roll = { sp, w, len: Math.round(f.look.lenK * Math.cbrt(w)), trophy: u > 0.8, junk: false };
    this.rollOnce = roll;
    this.hook(dist);
    return this.fight;
  }
  /** Для проверок и снимков: сразу показать улов в руках, минуя заброс и вываживание. u — размер от 0 до 1. */
  showCatch(sp, u = 0.5) {
    const f = FISH_BY_ID[sp];
    const j = f || JUNK_BY_ID[sp];
    if (!j) return;
    if (this.fish) (this.fish.parent || this.scene).remove(this.fish);
    this.vm.setAura(null);
    this.vm.present(null);
    const w = Math.round((j.w[0] + (j.w[1] - j.w[0]) * u) * 1000) / 1000;
    const c = (this.catch = { sp, w, len: f ? Math.round(f.look.lenK * Math.cbrt(w)) : 0, trophy: u > 0.8, junk: !f });
    this.fishLen = c.junk ? 0.3 : clamp(c.len / 100, 0.16, 2.6);
    this.fish = c.junk ? new THREE.Group() : buildFish(sp);
    this.scene.add(this.fish);
    const yaw = this.camera.rotation.y;
    this.hx = -Math.sin(yaw);
    this.hz = -Math.cos(yaw);
    this.bx = this.camera.position.x + this.hx * 3;
    this.bz = this.camera.position.z + this.hz * 3;
    this.land();
  }
  junkModel(id) {
    return this.makeJunk ? this.makeJunk(id) : new THREE.Group();
  }

  /** Данные для друзей: состояние и где поплавок. */
  net(out) {
    const s = this.state;
    out.fs = s === 'beast' ? FS.fight : FS[s] ?? 0; // в бою с чудищем друзья видят вываживание (путь 0 — подсачить нечего)
    out.bx = this.bx;
    out.by = this.by;
    out.bz = this.bz;
    out.t = s === 'fight' || s === 'beast' ? this.fight.T : s === 'charge' ? this.power : 0;
    out.k = s === 'cast' ? this.castK : s === 'charge' ? this.power : s === 'fight' ? this.fight.p : 0; // в бою — пройденный путь: друг видит, когда можно подсачить
    out.flags = (this.reeling ? FLAG.reel : 0) | (this.lure ? FLAG.lure : 0) | (s === 'fight' && this.fight.giant ? FLAG.giant : 0);
    return out;
  }
  /** Что показывать рукам от первого лица. */
  /** Чудище взяло (или мы подцепились к общему бою): своя леска — в бой. src — beast.js, def — существо. */
  beastHook(src, def) {
    this.beastSrc = src;
    this.beastGain = 0;
    const power = def.kg ** 0.55 * 0.02 * def.power;
    const rho = Math.max(0.95, Math.min(1.5, power / Math.max(1, this.kit.lineKg * 0.9)));
    this.fight = {
      power, rho, junk: false, temper: 1.6, giant: true, beast: def.id,
      stamina: 99, T: 0.5, p: 0.4, strain: 0, slack: 0,
      phase: 'calm', phaseT: 1.5, pull: 0.4, dir: 0, t: 0, fat: 0, result: null, next: null, warned: false,
      style: def.id === 'kraken' || def.id === 'chudo' ? 'bulldog' : 'runner', boss: 0, bossMax: 0,
      rage: false, jumpT: 0, stuck: 0, stuckT: 0, lift: 0, stickCd: 99, wrapT: 0, wrapped: false
    };
    this.bob.visible = false;
    this.state = 'beast';
    this.cheated = this.cheatNow();
    this.kick = 1;
    this.emit('beastHooked', { id: def.id });
  }
  /** Сервер: существо бросается на нас — через полсекунды рывок с силой «второго дыхания»: отпускайте. */
  beastLunge() {
    const f = this.fight;
    if (this.state !== 'beast' || !f) return;
    f.next = 'run';
    f.phase = 'calm';
    f.phaseT = 0.5;
    f.warned = false;
    f.rage = true;
  }
  /** Сколько общего пути вытянуто с прошлого раза (уходит серверу). */
  beastTake() {
    const g = this.beastGain || 0;
    this.beastGain = 0;
    return g;
  }
  /** Бой кончился (взяли, ушло или нас отцепили): леску сматываем. */
  beastEnd(won = false) {
    if (this.state !== 'beast') return;
    this.beastSrc = null;
    this.toIdle();
    if (won) this.kick = 0.6;
  }
  view() {
    const s = this.state;
    const f = this.fight;
    const sh = this.shown;
    return {
      mode: s === 'beast' ? 'fight' : s, power: this.power, castK: this.castK, tension: f ? f.T : 0, pull: f && f.phase === 'run' ? f.dir : 0, reel: this.reeling,
      kick: this.kick || 0, // толчок: подсечка, начало рывка, «второе дыхание»
      shake: f && f.style === 'thrash' ? (f.phase === 'run' ? 1 : 0.6) : f && f.stuck ? 0.25 : 0, // дрожь удилища
      net: s === 'landed' && sh ? sh.net : false, held: s === 'landed' && !this.fly, landT: this.landT
    };
  }
}
export { T_DANGER, T_LOW };
