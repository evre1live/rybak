// Жители базы (этап 46 «Живой берег»): старик-рыбак дед Матвей и его собака. Всё считается из часов комнаты и её
// числа: у всех игроков дед в одну и ту же минуту стоит на том же месте, забрасывает и вытаскивает ту же рыбу.
//
// Деда рисует та же машинка, что друзей (remote.js): игра каждый кадр «присылает» ей его положение и состояние снасти,
// как будто он ещё один игрок. Поэтому у него настоящие заброс, поплавок, леска, вываживание и рыба в руке.
//
// Распорядок (часы игры): 4:30 приходит по тропе → 5:00–11:00 ловит с головы пирса → 11:20–12:40 у прилавка
// скупщика → 13:00–19:40 снова ловит → 20:00–20:50 сидит на краю пирса, смотрит закат → 21:00 уходит домой.
// В дождь уходит под навес рынка. Улов — та же раздача, что у игроков (shared/logic.js: rollFish) для зоны «у свай»
// в этот час: по нему видно, что сейчас берёт. Мелочь отпускает.
import * as THREE from 'three';
import { Remote } from './remote.js';
import { FLAG } from './proto.js';
import { FISH_BY_ID, dayIndex, realAtHour, fmtW, RARITY } from '../shared/data.js';
import { NODES, SPOT_YAW, SIT_YAW, BUCKET, WALK, route, VOICE_TAPE, OLDMAN_LINES, oldmanPlan, SESSIONS, sessionCycles, dogStep } from './oldman.js';
import { emoteDur, wantMocap } from './mocap.js';
import { standY, canStand } from './terrain.js';
import { inHall } from './shopplan.js';
import { LOC_ID, LOC } from './loc/id.js';
import { loadModel, modelInfo, spawn } from './models.js';
import { loadManifest, gltfLoader, heroes } from './hero.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { angDiff, clamp, lerp } from './util.js';
import { patchModel } from './surface.js';

const ON = LOC_ID === 'bay'; // дед и собака пока только в бухте

const _v = new THREE.Vector3();

/** Рамка модели со скелетом — по вершинам в нынешней позе (SkinnedMesh.computeBoundingBox учитывает кости). */
function skinnedBox(root) {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3();
  const c = new THREE.Vector3();
  root.traverse((o) => {
    if (!o.isMesh) return;
    if (o.isSkinnedMesh) o.skeleton.update();
    o.computeBoundingBox();
    const b = o.boundingBox;
    for (let i = 0; i < 8; i++) box.expandByPoint(c.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).applyMatrix4(o.matrixWorld));
  });
  return box;
}

class Oldman {
  constructor(scene, fx) {
    this.scene = scene;
    this.fx = fx;
    this.r = new Remote(scene, {
      id: -46,
      slot: 6,
      mode: 'world',
      card: { name: 'Дед Матвей', look: { hero: 'npc-oldman' }, rod: 'rod1', reel: 'reel1', line: 'line1', fl: 'float1' }
    });
    this.slim = null; // удочка, которую уже облегчили (slimRod)
    this.slimRod();
    this.x = NODES.home[0];
    this.z = NODES.home[1];
    this.yaw = Math.PI;
    this.node = null; // где стоит (точка из NODES); null — ещё не поставлен
    this.path = [];
    this.st = new Array(19).fill(0);
    this.cycles = null;
    this.cycKey = '';
    this.evKey = '';
    this.say = '';
    this.sayT = 0;
    this.greetAt = -1e9;
    this.chatAt = -1e9;
    this.feedAt = -1e9;
    this.said = {};
    this.vis = false;
    this.bucket = null;
    if (modelInfo('prop-bucket'))
      loadModel('prop-bucket').then((tpl) => {
        const o = spawn(tpl);
        o.scale.setScalar(0.46);
        o.position.set(BUCKET[0], standY(BUCKET[0], BUCKET[1]), BUCKET[1]);
        o.rotation.y = 0.8;
        scene.add(o);
        this.bucket = o;
      }, () => {});
  }
  /** Сказать реплику по ключу (OLDMAN_LINES): текст над головой и голос, если он есть. */
  speak(key, sec = 4.5, rng = Math.random, prefix = '') {
    const L = OLDMAN_LINES[key];
    const i = Math.floor(rng() * L.length) % L.length;
    this.talk(prefix + L[i], sec);
    if (this.onVoice) this.onVoice(`oldman-${key}-${i}`, this.x, this.z);
  }
  talk(text, sec = 4.5) {
    this.say = text;
    this.sayT = sec;
    this.r.bubble(text, sec);
  }
  /** Раз за отрезок времени — например, «под навес» один раз на дождь. */
  once(mark, key, sec) {
    if (this.said[mark]) return;
    this.said[mark] = true;
    this.speak(key, sec);
  }
  /** Сходить к точке — по настилам. */
  goTo(node) {
    if (this.goal === node) return;
    this.goal = node;
    this.path = route(this.node || node, node).map((k) => ({ k, p: NODES[k] }));
  }
  /** Удочка деда — в три-четыре вызова отрисовки вместо сорока с лишним: без мелочи (обмотки, лапки колец) и без тени, а
   * звенья бланка и кольца склеены в две сетки со скелетом из тех же звеньев — гнётся она по-прежнему (setBend). */
  slimRod() {
    const rod = this.r.char.rod;
    if (!rod || rod === this.slim) return;
    this.slim = rod;
    rod.group.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = false;
      if (o.userData.detail) o.visible = false;
    });
    const segs = rod.segs;
    if (!segs || !segs.length) return;
    rod.group.updateMatrixWorld(true);
    const toRod = new THREE.Matrix4().copy(rod.group.matrixWorld).invert();
    const byMat = new Map();
    segs[0].traverse((o) => {
      if (!o.isMesh || !o.visible || o.isSkinnedMesh) return;
      let k = -1;
      for (let p = o.parent; p && k < 0; p = p.parent) k = segs.indexOf(p);
      if (k < 0) return;
      const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      for (const a of Object.keys(g.attributes)) if (a !== 'position' && a !== 'normal' && a !== 'uv') g.deleteAttribute(a);
      g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(toRod, o.matrixWorld));
      const n = g.attributes.position.count;
      const si = new Uint16Array(n * 4);
      const sw = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) {
        si[i * 4] = k;
        sw[i * 4] = 1;
      }
      g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
      g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
      if (!byMat.has(o.material)) byMat.set(o.material, { geos: [], src: [] });
      const e = byMat.get(o.material);
      e.geos.push(g);
      e.src.push(o);
    });
    const skeleton = new THREE.Skeleton(segs);
    for (const [m, e] of byMat) {
      if (e.geos.some((g) => !g.attributes.uv) && e.geos.some((g) => g.attributes.uv)) for (const g of e.geos) g.deleteAttribute('uv');
      const geo = mergeGeometries(e.geos, false);
      if (!geo) continue;
      const sk = new THREE.SkinnedMesh(geo, m);
      sk.name = 'npc-rod';
      sk.castShadow = false;
      sk.frustumCulled = false; // рамка — из позы при склейке, а согнутая удочка из неё выходит
      rod.group.add(sk);
      sk.updateMatrixWorld(true);
      sk.bind(skeleton, sk.matrixWorld.clone());
      for (const o of e.src) o.visible = false;
    }
  }

  update(dt, T, h, pnow, tw, seed, ctx) {
    this.slimRod();
    // этап 53: учит новичка — стоит рядом с ним (ctx.tutor: куда встать и на кого смотреть), распорядок ждёт
    const tutor = ctx.tutor;
    const plan = tutor ? { at: tutor.at, act: 'tutor' } : oldmanPlan(h, ctx.rain);
    const S = this.st;
    // первый кадр (вошли в мир, сменилась локация): сразу на месте по распорядку — без прогулки через всю базу
    if (!this.node) {
      this.node = plan.at;
      this.goal = plan.at;
      [this.x, this.z] = NODES[plan.at];
      this.path = [];
    }
    this.goTo(plan.at);
    // идём
    let speed = 0;
    if (this.path.length) {
      const w = this.path[0];
      const dx = w.p[0] - this.x;
      const dz = w.p[1] - this.z;
      const d = Math.hypot(dx, dz);
      const step = WALK * (tutor ? 1.7 : 1) * dt; // к новичку — поспешает
      if (d <= step) {
        this.x = w.p[0];
        this.z = w.p[1];
        this.node = w.k;
        this.path.shift();
      } else {
        this.x += (dx / d) * step;
        this.z += (dz / d) * step;
        speed = WALK * (tutor ? 1.7 : 1);
        this.yaw = this.yaw + angDiff(this.yaw, Math.atan2(-dx, -dz)) * Math.min(1, dt * 6);
      }
    }
    const here = !this.path.length && this.node === plan.at;
    // дома (ночью) деда нет: пришёл к тропе — скрылся
    this.vis = !(here && plan.act === 'away');
    S.fill(0);
    S[0] = this.x;
    S[2] = this.z;
    S[1] = standY(this.x, this.z);
    S[5] = speed;
    let face = null;
    let fs = 0;
    if (here) {
      if (plan.act === 'fish') face = SPOT_YAW;
      else if (plan.act === 'sit') face = SIT_YAW;
      else if (plan.act === 'chat') face = Math.atan2(-(-8.35 - this.x), -(12.9 - this.z)); // к скупщику
      else if (plan.act === 'shelter') face = 0; // лицом к морю
      else if (plan.act === 'tutor') face = Math.atan2(-(tutor.x - this.x), -(tutor.z - this.z)); // к ученику
    }
    if (face != null) this.yaw = this.yaw + angDiff(this.yaw, face) * Math.min(1, dt * 3);
    // реплики по распорядку: каждая — раз за «отрезок» дня
    const dk = dayIndex(T, LOC.start ?? 8, LOC.dayShare);
    if (this.dayK !== dk) {
      this.dayK = dk;
      this.said = {};
    }
    if (here && this.vis) {
      if (plan.act === 'shelter') this.once('rain' + Math.floor(T / 600), 'rain', 5);
      if (plan.act === 'chat') this.once('noon', 'noon', 4);
      if (plan.act === 'sit') this.once('sunset', 'sunset', 5);
    }
    if (plan.act === 'leave' && this.vis && this.node !== 'home') this.once('night', 'night', 4);
    if (plan.act !== 'shelter') for (const k in this.said) if (k.startsWith('rain')) delete this.said[k];
    // рыбалка: заход и его фаза — из часов комнаты
    let held = false;
    if (here && plan.act === 'fish') {
      const key = `${dk}:${plan.sess}`;
      if (key !== this.cycKey) {
        this.cycKey = key;
        const [h0, h1] = SESSIONS[plan.sess];
        this.cycles = sessionCycles(seed, dk, plan.sess, realAtHour(dk, h0, LOC.start ?? 8, LOC.dayShare), realAtHour(dk, h1, LOC.start ?? 8, LOC.dayShare), LOC_ID);
      }
      const cy = this.cycles.find((c) => T >= c.t0 && T < c.t1);
      if (cy) fs = this.fishing(cy, T, tw, S, ctx);
      held = fs === 6;
    } else if (this.evKey) {
      // ушёл с места посреди захода: снасть смотана
      this.evKey = '';
      this.r.dropFish();
    }
    if (plan.act === 'sit' && here) S[11] |= FLAG.sit | FLAG.dangle;
    S[3] = this.yaw;
    S[6] = fs;
    if (this.sayT > 0) this.sayT -= dt;
    this.r.talk = this.sayT > 0 ? 0.35 : 0;
    // поворот головы: на того, кто подошёл или поймал, иначе — на свой поплавок (remote.js)
    this.r.look = ctx.look || null;
    const st = S.slice();
    this.r.a = this.r.b = { t: pnow, s: st };
    if (!held && this.r.held && fs !== 6) this.r.heldT = 0;
    this.r.update(dt, pnow, tw, this.fx, this.vis);
  }
  /** Одна фаза захода → состояние снасти для remote.js (и события: всплеск, поклёвка, рыба, улов). */
  fishing(cy, T, tw, S, ctx) {
    let k = 'bait';
    let k0 = cy.t0;
    let k1 = cy.t1;
    for (let i = 0; i < cy.P.length; i++)
      if (T >= cy.P[i][1]) {
        k = cy.P[i][0];
        k0 = cy.P[i][1];
        k1 = i + 1 < cy.P.length ? cy.P[i + 1][1] : cy.t1;
      }
    const u = clamp((T - k0) / Math.max(1e-3, k1 - k0), 0, 1);
    // куда ляжет поплавок
    const bx = this.x - Math.sin(cy.ang) * cy.dist;
    const bz = this.z - Math.cos(cy.ang) * cy.dist;
    const ev = `${this.cycKey}:${cy.i}:${k}`;
    const fresh = ev !== this.evKey;
    this.evKey = ev;
    const c = cy.c;
    const f = c ? FISH_BY_ID[c.sp] : null;
    const r = this.r;
    switch (k) {
      case 'charge':
        S[12] = u;
        return 1;
      case 'cast':
        // поплавок ещё у кончика удилища: полетит в следующей фазе
        S[12] = u;
        S[7] = this.x - Math.sin(this.yaw) * 1.6;
        S[9] = this.z - Math.cos(this.yaw) * 1.6;
        S[8] = standY(this.x, this.z) + 2.6;
        return 2;
      case 'fly': {
        // летит по дуге от кончика к месту
        const tipX = this.x - Math.sin(this.yaw) * 1.6;
        const tipZ = this.z - Math.cos(this.yaw) * 1.6;
        S[7] = lerp(tipX, bx, u);
        S[9] = lerp(tipZ, bz, u);
        S[8] = lerp(standY(this.x, this.z) + 2.6, 0, u) + Math.sin(u * Math.PI) * 2.2;
        S[12] = 1;
        return 2;
      }
      case 'wait':
      case 'empty':
        if (fresh && k === 'wait') r.event('land', { x: bx, z: bz }, ctx.fx);
        S[7] = bx;
        S[9] = bz;
        S[8] = Math.sin(tw * 1.7 + cy.i) * 0.02;
        return 3;
      case 'bite':
        if (fresh) r.event('bite', { x: bx, z: bz }, ctx.fx);
        S[7] = bx;
        S[9] = bz;
        S[8] = -0.06 - 0.05 * Math.abs(Math.sin(tw * 9));
        return 4;
      case 'fight': {
        if (fresh && f) r.event('hook', { sp: c.sp, len: c.len }, ctx.fx);
        // рыба идёт к пирсу зигзагом и поднимается к поверхности у ног
        const side = Math.sin(u * 9 + cy.i) * (1 - u) * 1.6;
        const px = lerp(bx, this.x - Math.sin(this.yaw) * 1.2, u * u);
        const pz = lerp(bz, this.z - Math.cos(this.yaw) * 1.2, u * u);
        S[7] = px + Math.cos(this.yaw) * side;
        S[9] = pz - Math.sin(this.yaw) * side;
        S[8] = -0.25 + u * 0.2 + (u > 0.85 ? (u - 0.85) * 9 : 0);
        S[10] = 0.45 + 0.35 * Math.abs(Math.sin(tw * 3 + cy.i));
        S[11] |= FLAG.reel;
        return 5;
      }
      case 'lostT':
        if (fresh) {
          r.event('lost', {}, ctx.fx);
          if (ctx.near < 30) this.speak('lost', 3);
        }
        return 0;
      case 'landed':
        if (fresh && f) {
          r.event('catch', {}, ctx.fx);
          r.heldT = k1 - k0 + 0.2;
          // над головой — что поймал и сколько весит; голосом — короткая присказка
          if (cy.small) this.speak('small', k1 - k0 + 1, Math.random, `${f.name}, ${fmtW(c.w)} — `);
          else {
            this.talk(`${f.name}, ${fmtW(c.w)}`, k1 - k0 + 1);
            if (ctx.near < 30 && this.onVoice) this.onVoice(`oldman-caught-${cy.i % OLDMAN_LINES.caught.length}`, this.x, this.z);
          }
          if (ctx.onCatch) ctx.onCatch(this.x, this.z, c, cy.small);
          if (!cy.small && ctx.near < 25 && T - this.feedAt > 60) {
            this.feedAt = T;
            if (ctx.feed) ctx.feed(`Дед Матвей — <b style="color:${RARITY[f.rar].color}">${f.name}</b>, ${fmtW(c.w)}`);
          }
        }
        return 6;
      case 'stow':
        if (fresh && cy.small && f && ctx.fx) ctx.fx.splash(this.x - Math.sin(this.yaw) * 1.4, this.z - Math.cos(this.yaw) * 1.4, 0.35); // отпустил
        return 0;
      default:
        return 0;
    }
  }
  /** Игрок подошёл: поздоровался (раз в три минуты). */
  greet(T, h, busy) {
    if (T - this.greetAt < 180 || this.sayT > 0) return false;
    this.greetAt = T;
    this.speak(h < 11 ? 'hiMorning' : h < 18 ? 'hiDay' : 'hiEvening', 4);
    if (!busy) {
      this.r.emote = 'wave';
      this.r.emoteN = 0;
      this.r.emoteT = emoteDur('wave');
      wantMocap();
    }
    return true;
  }
  /** Кто-то рядом вытащил рыбу: трофей — ахнул, обычную — похвалил (не всегда). */
  react(trophy, T, busy) {
    if (this.sayT > 0) return;
    if (trophy) {
      this.speak('trophy', 4.5);
      if (!busy) {
        this.r.emote = 'cheer';
        this.r.emoteN = 0;
        this.r.emoteT = emoteDur('cheer');
        wantMocap();
      }
    } else if (T - this.chatAt > 45 && Math.random() < 0.35) {
      this.chatAt = T;
      this.speak('praise', 3);
    }
  }
  /** Игрок стоит рядом, пока дед ждёт поклёвку: раз в пару минут — присказка о рыбалке. */
  lore(T) {
    if (T - this.chatAt < 140 || this.sayT > 0) return;
    this.chatAt = T;
    this.speak('lore', 5);
  }
}

/**
 * Собака деда (Shiba Inu из бесплатного набора Quaternius, CC0): ходит за ним, лежит у ведра, пока он ловит, прячется
 * с ним от дождя, вечером бегает к причалу встречать лодки. Ночью уходит с дедом.
 */
class Dog {
  constructor(scene) {
    this.scene = scene;
    this.ready = false;
    this.x = NODES.home[0] + 0.8;
    this.z = NODES.home[1];
    this.yaw = 0;
    this.y = 0;
    this.speed = 0;
    this.want = null;
    gltfLoader().then(
      (loader) =>
        loader.load(
          'models/animal-shiba.glb',
          (g) => this.build(g),
          undefined,
          () => {}
        ),
      () => {}
    );
  }
  build(g) {
    const root = cloneSkinned(g.scene);
    // шесть частей модели (тело, светлая шерсть, нос, глаза…) — с одним материалом-палитрой (tools/animal.js) и одним
    // скелетом: склеиваем в одну сетку — один вызов отрисовки вместо шести
    {
      const parts = [];
      root.traverse((o) => o.isSkinnedMesh && parts.push(o));
      const a = parts[0];
      if (parts.length > 1 && parts.every((p) => p.skeleton.bones.length === a.skeleton.bones.length && p.skeleton.bones.every((b, i) => b === a.skeleton.bones[i]) && p.material === a.material && p.bindMatrix.equals(a.bindMatrix) && p.parent === a.parent && p.matrix.equals(a.matrix))) {
        const geo = mergeGeometries(parts.map((p) => p.geometry), false);
        if (geo) {
          a.geometry = geo;
          for (const p of parts.slice(1)) p.parent.remove(p);
        }
      }
    }
    // Величина: собака ростом (до макушки) около 0,55 м. Размер меряем по позе со скелетом: у модели набора кости
    // в масштабе 100, а вершины — в сотых долях, и рамка без скелета врёт в сотни раз.
    const box = skinnedBox(root);
    const size = box.getSize(new THREE.Vector3());
    const s = 0.55 / Math.max(1e-4, size.y);
    root.scale.setScalar(s);
    root.position.y = -box.min.y * s;
    root.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
        o.frustumCulled = false;
        patchModel(o.material);
      }
    });
    const wrap = new THREE.Group();
    wrap.add(root);
    // нос модели — по +Z: поворот группы = направление движения
    this.scene.add(wrap);
    this.group = wrap;
    this.mixer = new THREE.AnimationMixer(root);
    this.act = {};
    for (const c of g.animations) {
      const n = c.name.replace(/^AnimalArmature\|/, '');
      if (this.act[n]) continue;
      const a = this.mixer.clipAction(c);
      a.play();
      a.setEffectiveWeight(0);
      this.act[n] = a;
    }
    this.cur = 'Idle';
    if (this.act.Idle) this.act.Idle.setEffectiveWeight(1);
    this.w = {};
    this.ready = true;
  }
  /** Плавно перейти к клипу (веса по кадрам). */
  pose(name, dt) {
    if (!this.act[name]) name = 'Idle';
    this.cur = name;
    for (const n in this.act) {
      const a = this.act[n];
      const want = n === name ? 1 : 0;
      const w = (this.w[n] ?? (n === 'Idle' ? 1 : 0)) + (want - (this.w[n] ?? 0)) * Math.min(1, dt * 6);
      this.w[n] = w;
      a.setEffectiveWeight(w);
    }
  }
  update(dt, T, h, om, plan, boatsBack, player) {
    if (!this.ready) return;
    const g = this.group;
    g.visible = om.vis;
    if (!om.vis) {
      this.x = om.x + 0.9;
      this.z = om.z + 0.6;
      return;
    }
    // куда хочет: к деду (сбоку, чуть позади); у ведра, пока он ловит; на причал, когда возвращаются лодки
    let tx = om.x + Math.cos(om.yaw) * 0.9 + Math.sin(om.yaw) * 0.7;
    let tz = om.z - Math.sin(om.yaw) * 0.9 + Math.cos(om.yaw) * 0.7;
    let rest = 'Idle';
    if (plan.act === 'fish') {
      tx = BUCKET[0] + 0.7;
      tz = BUCKET[1] + 0.9;
      rest = 'Idle_2_HeadLow';
    } else if (plan.act === 'chat' || plan.act === 'shelter' || plan.act === 'sit') rest = 'Idle_2_HeadLow';
    if (boatsBack) {
      // встречает лодки у пирса: бегает вдоль западного края
      tx = -1.2;
      tz = -10 + Math.sin(T * 0.35) * 6;
      rest = 'Idle_2';
    }
    // игрок рядом — подходит понюхать (у каждого игрока своё, на общий распорядок не влияет)
    if (player && Math.hypot(player.x - this.x, player.z - this.z) < 3.2 && !boatsBack) {
      tx = player.x + (this.x - player.x) * 0.6;
      tz = player.z + (this.z - player.z) * 0.6;
      rest = 'Idle';
    }
    const dx = tx - this.x;
    const dz = tz - this.z;
    const d = Math.hypot(dx, dz);
    let clip = rest;
    let v = 0;
    if (d > 0.35) {
      v = d > 5 ? 4.2 : Math.min(1.5, 0.6 + d * 0.5);
      if (d > 25) {
        // отстала далеко (вошли в мир, дед уже на месте) — сразу рядом; если рядом с ним вода или бочка — к нему
        const ok = canStand(tx, tz);
        this.x = ok ? tx : om.x;
        this.z = ok ? tz : om.z;
      } else {
        // не сквозь бочки, прилавок и столбы и не с края настила в воду (этап 52)
        [this.x, this.z] = dogStep(this.x, this.z, tx, tz, v, dt, canStand);
      }
      this.yaw += angDiff(this.yaw, Math.atan2(dx, dz)) * Math.min(1, dt * 7);
      clip = v > 2.5 ? 'Gallop' : 'Walk';
      if (this.act.Walk) this.act.Walk.timeScale = clamp(v / 1.1, 0.6, 1.6);
    } else if (player && Math.hypot(player.x - this.x, player.z - this.z) < 4) {
      // стоит рядом с игроком — смотрит на него
      this.yaw += angDiff(this.yaw, Math.atan2(player.x - this.x, player.z - this.z)) * Math.min(1, dt * 3);
    }
    this.pose(clip, dt);
    this.mixer.update(dt);
    g.position.set(this.x, standY(this.x, this.z), this.z);
    g.rotation.y = this.yaw;
  }
}

/**
 * Жители базы. update — каждый кадр; tag — метка над дедом (имя и реплика) для ui.setTags; onCatch — кто-то поймал
 * рыбу (x, z — где, c — улов, mine — сам игрок): дед ахает на трофей.
 */
export class Locals {
  constructor(scene, fx, audio = null) {
    this.on = ON;
    this.scene = scene;
    this.fx = fx;
    this.audio = audio;
    this.ear = { x: 0, z: 0 };
    this.om = null;
    this.dog = null;
    this.plan = null;
    this.catchAt = null; // где только что вытащили рыбу: туда слетаются чайки (scenery.js)
    if (!this.on) return;
    loadManifest().then(() => {
      if (!heroes.byId.has('npc-oldman')) return; // герой-житель из списка героев (как скупщик)
      this.om = new Oldman(scene, fx);
      this.om.onVoice = (id, x, z) => this.voice(id, x, z);
      this.dog = new Dog(scene);
    });
  }
  resize(w, h) {
    if (this.om) this.om.r.line.resize(w, h);
  }
  /**
   * Голос реплики id, если он записан (VOICE_TAPE), — из точки (x, z): тише с расстоянием, дальше 30 м не слышно. Пока
   * звучит одна реплика (деда или скупщика), другая не начинается — остаётся только текстом. → прозвучала ли.
   */
  voice(id, x, z) {
    const seg = VOICE_TAPE[id];
    const a = this.audio;
    if (!seg || !a || !a.ctx) return false;
    const d = Math.hypot(x - this.ear.x, z - this.ear.z);
    if (d > 30 || a.ctx.currentTime < (this.voiceEnd || 0)) return false;
    if (!a.tape('voices')) return false; // запись ещё грузится: эта реплика — только текстом
    // голос — от рта говорящего (этап 47): объёмно, с той стороны, где он; из лавки или в лавку — глуше, через стену
    const wall = inHall(x, z) !== inHall(this.ear.x, this.ear.z);
    const dest = a.at ? a.at(x, standY(x, z) + 1.55, z, { roll: 0, wall }) : null;
    if (!a.play('tape:voices', { at: seg[0], dur: seg[1], vol: clamp(1.15 - d / 26, 0.12, 1), dest })) return false;
    this.voiceEnd = a.ctx.currentTime + seg[1];
    return true;
  }
  /**
   * T — часы комнаты, h — час игры, pnow — performance.now()/1000, tw — время для покачиваний, seed — число комнаты;
   * ctx: { player: {x, z}, rain, boatsBack, feed(html), fx }.
   */
  update(dt, T, h, pnow, tw, seed, ctx) {
    const om = this.om;
    if (!om) return;
    if (om.bucket) om.bucket.visible = true;
    // голоса жителей грузятся заранее, как только запустился звук: первая же реплика уже звучит
    if (!this.voicesAsked && this.audio && this.audio.ctx && Object.keys(VOICE_TAPE).length) {
      this.voicesAsked = true;
      this.audio.tape('voices');
    }
    if (!this.sized && ctx.w) {
      this.sized = true;
      om.r.line.resize(ctx.w, ctx.h);
    }
    const pl = ctx.player;
    if (pl) {
      this.ear.x = pl.x;
      this.ear.z = pl.z;
    }
    const near = pl ? Math.hypot(pl.x - om.x, pl.z - om.z) : 99;
    this.tutorOn = !!ctx.tutor;
    const plan = (this.plan = ctx.tutor ? { at: ctx.tutor.at, act: 'tutor' } : oldmanPlan(h, ctx.rain));
    // взгляд: на игрока, который подошёл вплотную; на того, кто только что поймал рыбу
    let look = null;
    if (this.lookAt && this.lookAt.until > T) look = this.lookAt;
    else if (pl && near < 4.5) look = { x: pl.x, z: pl.z };
    om.update(dt, T, h, pnow, tw, seed, {
      rain: ctx.rain,
      fx: this.fx,
      look,
      near,
      feed: ctx.feed,
      tutor: ctx.tutor,
      onCatch: (x, z) => (this.catchAt = { x, z, until: T + 9, on: 1 })
    });
    // подошёл — поздоровался
    if (pl && near < 5.5 && om.vis) {
      // учит — здоровается сам, по обучению (client/tutorial.js)
      if (!this.wasNear && !this.tutorOn && om.greet(T, h, om.st[6] >= 2)) this.lookAt = { x: pl.x, z: pl.z, until: T + 3 };
      this.wasNear = true;
    } else if (near > 9) this.wasNear = false;
    if (pl && near < 8 && om.vis && om.st[6] === 3 && plan.act === 'fish') om.lore(T);
    if (this.dog) this.dog.update(dt, T, h, om, plan, !!ctx.boatsBack && om.vis && plan.act !== 'away', pl);
    if (this.catchAt && this.catchAt.until < T) this.catchAt = null;
  }
  /** Ушли из мира (лобби, заставка): деда, его снасть и собаку прячем — их распорядок идёт только в мире. */
  hide() {
    if (this.om) {
      this.om.r.update(0, 0, 0, null, false);
      if (this.om.bucket) this.om.bucket.visible = false; // ведро деда — тоже его: без жителей (off) его нет
    }
    if (this.dog && this.dog.group) this.dog.group.visible = false;
  }
  /** Метка над дедом: та же, что у друзей (ui.setTags), только без фигурки. */
  tag(cam, w, h) {
    const om = this.om;
    if (!om || !om.vis || !om.r.char.group.visible) return null;
    om.r.head(_v);
    const d = _v.distanceTo(cam.position);
    _v.project(cam);
    const vis = (cam.reversedDepth ? _v.z > 0 : _v.z < 1) && d < 60 && Math.abs(_v.x) < 1.1 && Math.abs(_v.y) < 1.1 && (d < 16 || om.sayT > 0);
    return { id: 'npc-oldman', npc: true, x: (_v.x * 0.5 + 0.5) * w, y: (-_v.y * 0.5 + 0.5) * h, name: 'Дед Матвей', slot: 0, talk: false, say: om.sayT > 0 ? om.say : '', vis, far: d > 30, scale: clamp(1.25 - d / 60, 0.6, 1) };
  }
  /** Кто-то поймал рыбу: чайки слетаются, дед оборачивается и ахает на трофей. */
  onCatch(x, z, c, T) {
    const f = c && FISH_BY_ID[c.sp];
    if (!f) return;
    this.catchAt = { x, z, until: T + 9, on: 1 };
    const om = this.om;
    if (!om || !om.vis) return;
    const d = Math.hypot(x - om.x, z - om.z);
    if (d > 40) return;
    this.lookAt = { x, z, until: T + 3.5 };
    if (this.tutorOn) return; // учит новичка: что сказать про улов, решает обучение
    om.react(!!c.trophy || f.rar >= 3, T, om.st[6] >= 2);
  }
  /** Дед у прилавка — скупщик смотрит на него и говорит (main.js: вместо взгляда на игрока). */
  chatting() {
    return !!(this.om && this.om.vis && this.plan && this.plan.act === 'chat' && this.om.node === 'vend' && !this.om.path.length);
  }
}
