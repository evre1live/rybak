// Этап 60: кот базы в бухте — рыжий Боцман. Модель Tripo со скелетом четвероногого (pet-cat.glb): у такого скелета
// из готовых движений есть только шаг (preset:quadruped:walk), остальное — позой: стоит — исходная поза модели, спит —
// лёг на бок, хвост ходит сам. Распорядок по часам игры (как у деда): ночью и в дождь спит под навесом рынка, утром
// греется на досках у начала пирса, днём ждёт обрезков у стола для разделки рыбы, вечером сидит на пирсе рядом с дедом.
// Погладить (E) — встаёт, поднимает хвост трубой, над ним сердечко, потом ходит за игроком; поймали рыбу рядом —
// прибегает просить. Всё у каждого игрока своё (кот не по сети): у друга он может быть в другом месте пирса.
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { gltfLoader } from './hero.js';
import { standY, canStand } from './terrain.js';
import { dogStep } from './oldman.js';
import { angDiff, clamp } from './util.js';
import { patchModel } from './surface.js';

/** Где кот проводит часы: [x, z, куда смотрит]. Все точки — на настиле базы и пирсе (test/cat.test.js: canStand). */
export const CAT_SPOTS = {
  shade: [-5.2, 14.6, 1.2], // под навесом рынка: спит ночью и в дождь
  sun: [1.7, 6.2, 2.4], // нагретые доски у начала пирса: утром греется
  table: [3.85, 10.5, 1.57], // у стола для разделки рыбы: днём ждёт обрезков
  pier: [-0.3, -10.8, 3.1] // на пирсе в двух шагах от того места, где вечером сидит дед
};
/** Распорядок по часам игры: { spot, sleep } — где и спит ли. */
export function catPlan(h, rain) {
  if (rain) return { spot: 'shade', sleep: true };
  if (h < 7.5 || h >= 21.5) return { spot: 'shade', sleep: true };
  if (h < 12) return { spot: 'sun', sleep: h >= 9.5 }; // сначала умывается на солнце, потом дремлет
  if (h < 17) return { spot: 'table', sleep: false };
  return { spot: 'pier', sleep: false };
}
const LEN = 0.52; // длина кота от носа до кончика хвоста, м
const _q = new THREE.Quaternion();

export class Cat {
  constructor(scene) {
    this.scene = scene;
    this.ready = false;
    const s0 = CAT_SPOTS.shade;
    this.x = s0[0];
    this.z = s0[1];
    this.yaw = s0[2];
    this.lie = 1; // 0 — стоит, 1 — лежит на боку
    this.v = 0;
    this.petAt = -1e9;
    this.fondUntil = -1e9; // до каких пор ходит за игроком (погладили, рыба)
    this.meowAt = -1e9;
    this.stuck = 0; // сколько секунд идёт, а с места не сдвинулся (упёрся в бочку или край настила)
    gltfLoader().then(
      (loader) => loader.load('models/pet-cat.glb', (g) => this.build(g), undefined, () => {}),
      () => {}
    );
  }
  build(g) {
    const root = cloneSkinned(g.scene);
    root.updateMatrixWorld(true);
    // величина — по исходной позе: длина модели вдоль носа (+Z) вместе с хвостом
    const box = new THREE.Box3();
    root.traverse((o) => {
      if (!o.isMesh) return;
      if (o.isSkinnedMesh) o.skeleton.update();
      o.computeBoundingBox();
      box.union(o.boundingBox.clone().applyMatrix4(o.matrixWorld));
    });
    const size = box.getSize(new THREE.Vector3());
    const s = LEN / Math.max(1e-4, size.z);
    root.scale.setScalar(s);
    root.position.y = -box.min.y * s;
    this.half = (size.x / 2) * s; // полуширина: лёг на бок — настолько поднять
    root.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
        o.frustumCulled = false;
        patchModel(o.material);
      }
    });
    // лечь на бок: поворот вокруг оси «нос — хвост» у середины туловища, а не у лап
    this.roll = new THREE.Group();
    this.roll.add(root);
    const wrap = new THREE.Group();
    wrap.add(this.roll);
    this.scene.add(wrap);
    this.group = wrap;
    this.mixer = new THREE.AnimationMixer(root);
    const clip = g.animations.find((c) => /walk/i.test(c.name)) || g.animations[0];
    this.walk = clip ? this.mixer.clipAction(clip) : null;
    if (this.walk) {
      this.walk.play();
      this.walk.setEffectiveWeight(0);
    }
    this.ww = 0;
    // хвост: три кости (Tail_0…2 и кончик); оси поворота — мировые «вверх» и «вбок» в осях каждой кости в исходной позе
    const bone = (re) => {
      let b = null;
      root.traverse((o) => {
        if (!b && o.isBone && re.test(o.name)) b = o;
      });
      return b;
    };
    this.tail = [bone(/Tail_0$/), bone(/Tail_1$/), bone(/Tail_2$/)].filter(Boolean);
    this.chest = bone(/Spine_1$/);
    const up = new THREE.Vector3(0, 1, 0);
    const side = new THREE.Vector3(1, 0, 0);
    this.axes = this.tail.map((b) => {
      const q = b.getWorldQuaternion(new THREE.Quaternion()).invert();
      const rq = root.getWorldQuaternion(new THREE.Quaternion()); // оси модели, а не мира (группа ещё не повёрнута)
      return { up: up.clone().applyQuaternion(rq).applyQuaternion(q).normalize(), side: side.clone().applyQuaternion(rq).applyQuaternion(q).normalize() };
    });
    this.ready = true;
  }
  /** Погладили: проснулся, встал мордой к игроку, хвост трубой; потом полминуты ходит следом. */
  pet(T) {
    this.petAt = T;
    this.fondUntil = T + 30;
  }
  petting(T) {
    return T - this.petAt < 2.6;
  }
  /** Поймали рыбу рядом: прибегает просить (если не спит), мяукает. */
  wantFish(T) {
    if (this.sleeping && T - this.petAt > 3) return false;
    this.fondUntil = Math.max(this.fondUntil, T + 20);
    this.meowAt = T;
    return true;
  }
  get sleeping() {
    return this.lie > 0.5;
  }
  update(dt, T, h, player, ctx) {
    if (!this.ready) return;
    const g = this.group;
    const far = player ? Math.hypot(player.x - this.x, player.z - this.z) : 0;
    g.visible = far < 130;
    const plan = catPlan(h, !!ctx.rain);
    const fond = player && T < this.fondUntil && far < 30;
    const pet = this.petting(T) && player;
    let tx;
    let tz;
    let rest = plan.spot;
    let sleep = plan.sleep && !fond && !pet;
    if (fond) {
      // держится в шаге сбоку от игрока
      tx = player.x + Math.cos(player.yaw || 0) * 0.7 + Math.sin(player.yaw || 0) * 0.4;
      tz = player.z - Math.sin(player.yaw || 0) * 0.7 + Math.cos(player.yaw || 0) * 0.4;
      rest = null;
    } else [tx, tz] = CAT_SPOTS[plan.spot];
    const key = fond ? 'fond' : plan.spot;
    if (key !== this.goal) {
      this.goal = key;
      this.stuck = 0;
    }
    // упёрся, а цель ушла дальше чем на метр (игрок отошёл) — пробует снова
    if (this.stuck >= 1.2) {
      if (!this.stuckT) this.stuckT = [tx, tz];
      else if (Math.hypot(tx - this.stuckT[0], tz - this.stuckT[1]) > 1) {
        this.stuck = 0;
        this.stuckT = null;
      }
    } else this.stuckT = null;
    const dx = tx - this.x;
    const dz = tz - this.z;
    const d = Math.hypot(dx, dz);
    let v = 0;
    if (pet) {
      this.yaw += angDiff(this.yaw, Math.atan2(player.x - this.x, player.z - this.z)) * Math.min(1, dt * 5);
      sleep = false;
    } else if (d > 0.3 && this.lie < 0.15 && this.stuck < 1.2) {
      v = d > 6 ? 1.6 : Math.min(1.1, 0.45 + d * 0.35);
      const x0 = this.x;
      const z0 = this.z;
      if (d > 40) {
        // вошли в мир, а кот далеко от своего места — сразу на месте (если там можно стоять)
        if (canStand(tx, tz)) {
          this.x = tx;
          this.z = tz;
        }
      } else [this.x, this.z] = dogStep(this.x, this.z, tx, tz, v, dt, canStand);
      // упёрся — постоит тут, пока цель не сменится (новое место по часам, игрок отошёл)
      this.stuck = Math.hypot(this.x - x0, this.z - z0) < v * dt * 0.2 ? this.stuck + dt : 0;
      this.yaw += angDiff(this.yaw, Math.atan2(dx, dz)) * Math.min(1, dt * 6);
      sleep = false;
    } else if ((d <= 0.3 || this.stuck >= 1.2) && rest) {
      // пришёл на своё место — поворачивается, как там принято
      this.yaw += angDiff(this.yaw, CAT_SPOTS[rest][2]) * Math.min(1, dt * 2);
    } else if (d > 0.3) sleep = false; // лежал, а надо идти: сперва встать
    if (player && !sleep && v === 0 && far < 3 && !pet) this.yaw += angDiff(this.yaw, Math.atan2(player.x - this.x, player.z - this.z)) * Math.min(1, dt * 2.5);
    this.v = v;
    // лечь — плавно, за секунду; встать — быстрее
    const want = sleep ? 1 : 0;
    this.lie += (want - this.lie) * Math.min(1, dt * (want ? 1.6 : 4));
    if (Math.abs(this.lie - want) < 0.002) this.lie = want;
    // шаг: доля клипа — от скорости; стоит — исходная поза модели (веса шага 0)
    const ww = v > 0.05 ? 1 : 0;
    this.ww += (ww - this.ww) * Math.min(1, dt * 7);
    if (this.walk) {
      this.walk.setEffectiveWeight(this.ww);
      this.walk.timeScale = clamp(v / 0.75, 0.6, 2.2);
    }
    this.mixer.update(dt);
    // хвост поверх клипа: качается из стороны в сторону; гладят — трубой и дрожит; спит — лежит спокойно
    const awake = 1 - this.lie;
    for (let i = 0; i < this.tail.length; i++) {
      const b = this.tail[i];
      const a = this.axes[i];
      const sway = Math.sin(T * 1.3 + i * 0.7) * 0.22 * awake * (pet ? 0.3 : 1);
      const lift = (pet ? -0.5 + Math.sin(T * 24) * 0.03 : -0.08) * awake * (i === 0 ? 1 : 0.6);
      b.quaternion.multiply(_q.setFromAxisAngle(a.up, sway));
      b.quaternion.multiply(_q.setFromAxisAngle(a.side, lift));
    }
    // спит — дышит
    if (this.chest) this.chest.scale.setScalar(1 + Math.sin(T * 2.1) * 0.025 * this.lie);
    const ease = this.lie * this.lie * (3 - 2 * this.lie);
    this.roll.rotation.z = ease * (Math.PI / 2) * 0.96;
    this.roll.position.y = ease * (this.half - 0.015);
    g.position.set(this.x, standY(this.x, this.z), this.z);
    g.rotation.y = this.yaw;
  }
  /** Где над котом метка (сердечко, «Мяу!», имя): над головой — нос по +Z, голова у кота спереди. */
  headAt(out) {
    const up = this.sleeping ? 0.28 : 0.42;
    return out.set(this.x + Math.sin(this.yaw) * 0.16, standY(this.x, this.z) + up, this.z + Math.cos(this.yaw) * 0.16);
  }
  hide() {
    if (this.group) this.group.visible = false;
  }
}
