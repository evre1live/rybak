// Кухня базы (этап 50а): мангал и коптильня у края настила — на всех локациях на одном месте (база везде одна).
// На мангале жарят рыбу и варят уху, в коптильне коптят крупную. Пока готовится — угли горят, над мангалом дымок,
// на решётке лежит рыба; из трубы коптильни идёт дым. Правила (что из чего, сколько и какие силы) — shared/life.js.
import * as THREE from 'three';
import { Batch, M, G, BATCH_MAT } from './batch.js';
import { addTorch } from './envmodels.js';
import { DECK_Y, KITCHEN } from './terrain.js';

export { KITCHEN }; // где стоят мангал и коптильня (x, z, поворот) — terrain.js

const STEEL = '#3a3f46';
const RUST = '#5b4636';
const WOOD = '#8b5a33';

/** Мангал: ящик на ножках, решётка, угли; fish — куда класть рыбу, fire — откуда огонь. */
function buildGrill() {
  const g = new THREE.Group();
  const B = new Batch();
  // ножки и короб
  for (const [x, z] of [[-0.42, -0.16], [0.42, -0.16], [-0.42, 0.16], [0.42, 0.16]]) B.add(G.box(), STEEL, M(x, 0.33, z, 0.04, 0.66, 0.04), { mat: 0 });
  B.add(G.box(), STEEL, M(0, 0.67, 0, 0.92, 0.03, 0.38), { mat: 0 }); // дно
  for (const s of [-1, 1]) {
    B.add(G.box(), STEEL, M(0, 0.79, s * 0.19, 0.92, 0.24, 0.02), { mat: 0 }); // длинные стенки
    B.add(G.box(), STEEL, M(s * 0.46, 0.79, 0, 0.02, 0.24, 0.38), { mat: 0 }); // торцы
  }
  // прорези поддува и ржавчина по краю
  for (let i = -3; i <= 3; i++) B.add(G.box(), '#15181c', M(i * 0.11, 0.74, -0.2, 0.05, 0.03, 0.005), { mat: 0 });
  B.add(G.box(), RUST, M(0, 0.905, 0, 0.94, 0.012, 0.4), { mat: 0 });
  // угли: тёмные, с красноватыми боками
  const rnd = (i) => Math.sin(i * 12.9898) * 43758.5453 % 1;
  for (let i = 0; i < 18; i++) {
    const x = -0.38 + (i % 6) * 0.15 + Math.abs(rnd(i)) * 0.05;
    const z = -0.12 + Math.floor(i / 6) * 0.12;
    B.add(G.ico(0), i % 3 ? '#2a2422' : '#6e2a17', M(x, 0.71, z, 0.07, 0.05, 0.07, 0, i, 0), { mat: 0 });
  }
  // решётка
  for (let i = -5; i <= 5; i++) B.add(G.cyl(5), '#9aa1aa', M(i * 0.08, 0.92, 0, 0.012, 0.37, 0.012, Math.PI / 2, 0, 0), { mat: 0 });
  B.add(G.box(), '#9aa1aa', M(0, 0.92, 0.17, 0.86, 0.012, 0.012), { mat: 0 });
  B.add(G.box(), '#9aa1aa', M(0, 0.92, -0.17, 0.86, 0.012, 0.012), { mat: 0 });
  // столик сбоку: доска на двух ножках, на ней миска и деревянная лопатка
  B.add(G.box(), WOOD, M(0.72, 0.68, 0, 0.42, 0.04, 0.36), { mat: 1 });
  for (const z of [-0.14, 0.14]) B.add(G.box(), WOOD, M(0.86, 0.33, z, 0.04, 0.66, 0.04), { mat: 1 });
  B.add(G.cyl(14, 0.75, 1), '#c9b28c', M(0.68, 0.73, -0.06, 0.18, 0.06, 0.18), { mat: 0 });
  B.add(G.box(), '#b98a55', M(0.78, 0.71, 0.1, 0.05, 0.012, 0.26, 0, 0.3, 0), { mat: 1 });
  g.add(B.build(BATCH_MAT, true));
  g.userData = { fish: new THREE.Vector3(0, 0.95, 0), fire: new THREE.Vector3(0, 0.74, 0) };
  return g;
}

/** Коптильня: деревянный шкаф на ножках, жестяная труба, дверца с ручкой; топка внизу. */
function buildSmoke() {
  const g = new THREE.Group();
  const B = new Batch();
  for (const [x, z] of [[-0.28, -0.24], [0.28, -0.24], [-0.28, 0.24], [0.28, 0.24]]) B.add(G.box(), WOOD, M(x, 0.18, z, 0.06, 0.36, 0.06), { mat: 1 });
  // топка — железный ящик под шкафом
  B.add(G.box(), STEEL, M(0, 0.26, 0, 0.42, 0.2, 0.34), { mat: 0 });
  B.add(G.box(), '#15181c', M(0, 0.25, -0.172, 0.18, 0.1, 0.01), { mat: 0 }); // устье топки
  // шкаф из досок: шесть вертикальных досок на стенку
  for (let i = 0; i < 4; i++) {
    const x = -0.27 + i * 0.18;
    B.add(G.box(), i % 2 ? '#7d5030' : WOOD, M(x, 0.95, 0.27, 0.17, 1.1, 0.03), { mat: 1 });
    B.add(G.box(), i % 2 ? WOOD : '#7d5030', M(x, 0.95, -0.27, 0.17, 1.1, 0.03), { mat: 1 });
  }
  for (const s of [-1, 1]) B.add(G.box(), WOOD, M(s * 0.36, 0.95, 0, 0.03, 1.1, 0.56), { mat: 1 });
  B.add(G.box(), '#6a4428', M(0, 1.52, 0, 0.8, 0.05, 0.64), { mat: 1 }); // крыша
  B.add(G.box(), '#6a4428', M(0, 0.4, 0, 0.74, 0.04, 0.56), { mat: 1 }); // дно
  // дверца спереди (−z) с щеколдой и ручкой
  B.add(G.box(), '#9a6a40', M(0, 0.96, -0.29, 0.5, 0.9, 0.025), { mat: 1 });
  B.add(G.box(), '#2f3338', M(0.19, 0.98, -0.31, 0.03, 0.12, 0.02), { mat: 0 });
  B.add(G.box(), '#2f3338', M(0, 1.33, -0.305, 0.4, 0.03, 0.01), { mat: 0 });
  B.add(G.box(), '#2f3338', M(0, 0.6, -0.305, 0.4, 0.03, 0.01), { mat: 0 });
  // труба
  B.add(G.cyl(10), '#8e949c', M(0.18, 1.86, 0.12, 0.1, 0.64, 0.1), { mat: 0 });
  B.add(G.cyl(10, 1.6, 1.2), '#6f757d', M(0.18, 2.2, 0.12, 0.16, 0.05, 0.16), { mat: 0 }); // колпак
  g.add(B.build(BATCH_MAT, true));
  g.userData = { pipe: new THREE.Vector3(0.18, 2.26, 0.12), fire: new THREE.Vector3(0, 0.3, -0.18) };
  return g;
}

export class Kitchen {
  /** scene, fx (дым — fx.puff), fishModel(sp) → THREE.Object3D — рыба на решётку (fish3d.js). */
  constructor({ scene, fx, fishModel = null }) {
    this.scene = scene;
    this.fx = fx;
    this.fishModel = fishModel;
    this.grill = buildGrill();
    this.smoke = buildSmoke();
    for (const [o, k] of [[this.grill, 'grill'], [this.smoke, 'smoke']]) {
      const [x, z, ry] = KITCHEN[k];
      o.position.set(x, DECK_Y, z);
      o.rotation.y = ry;
      o.traverse((m) => m.isMesh && ((m.castShadow = true), (m.receiveShadow = true)));
      scene.add(o);
      o.updateMatrixWorld(true);
    }
    // огонь — тот же, что у факелов (envmodels.js), но горит, только пока готовится
    const at = (o, v) => v.clone().applyMatrix4(o.matrixWorld);
    const gf = at(this.grill, this.grill.userData.fire);
    this.grillFire = addTorch(scene, gf.x, gf.y, gf.z, 0.55);
    this.grillFire.on = 0;
    const sf = at(this.smoke, this.smoke.userData.fire);
    this.smokeFire = addTorch(scene, sf.x, sf.y, sf.z, 0.35);
    this.smokeFire.on = 0;
    this.pipe = at(this.smoke, this.smoke.userData.pipe);
    this.fishAt = at(this.grill, this.grill.userData.fish);
    this.onGrill = null; // рыба на решётке
    this.puffT = 0;
  }
  /** Можно ли отсюда готовить (стоим у мангала или у коптильни). */
  near(x, z) {
    const d = (k) => Math.hypot(KITCHEN[k][0] - x, KITCHEN[k][1] - z);
    return Math.min(d('grill'), d('smoke')) < KITCHEN.r;
  }
  /** Каждый кадр. job — p.kitchen ({ grill, smoke } — что готовится), sp — какая рыба на решётке, t — время. */
  update(dt, t, job, sp) {
    const g = !!(job && job.grill);
    const s = !!(job && job.smoke);
    this.grillFire.on += ((g ? 1 : 0) - this.grillFire.on) * Math.min(1, dt * 2);
    this.smokeFire.on += ((s ? 0.8 : 0) - this.smokeFire.on) * Math.min(1, dt * 2);
    // рыба на решётке, пока жарится
    const want = g && sp && this.fishModel ? sp : null;
    if ((this.onGrill && this.onGrill.userData.sp) !== want) {
      if (this.onGrill) this.scene.remove(this.onGrill);
      this.onGrill = null;
      if (want) {
        const f = this.fishModel(want);
        if (f) {
          f.userData.sp = want;
          f.position.copy(this.fishAt);
          // на боку, вдоль мангала: бок рыбы (её Z) смотрит вверх
          f.rotation.order = 'YXZ';
          f.rotation.set(Math.PI / 2, KITCHEN.grill[2], 0);
          f.scale.setScalar(0.32);
          this.scene.add(f);
          this.onGrill = f;
        }
      }
    }
    // дым: над мангалом — лёгкий, из трубы коптильни — гуще
    this.puffT -= dt;
    if (this.puffT <= 0 && (g || s) && this.fx && this.fx.puff) {
      this.puffT = 0.35;
      if (g) this.fx.puff(this.fishAt.x + (Math.random() - 0.5) * 0.3, this.fishAt.y + 0.15, this.fishAt.z, 0.55, 1.6);
      if (s) this.fx.puff(this.pipe.x, this.pipe.y + 0.05, this.pipe.z, 0.75, 2.2);
    }
  }
  /** Откуда звучит огонь (для треска углей): мангал или коптильня, что ближе; null — не горит. */
  firePos() {
    if (this.grillFire.on < 0.05 && this.smokeFire.on < 0.05) return null;
    const [x, z] = this.grillFire.on >= this.smokeFire.on ? KITCHEN.grill : KITCHEN.smoke;
    return { x, z };
  }
}
