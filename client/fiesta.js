// Праздник после турнира (этап 63): салют над водой перед причалом. Ракета с шипящим хвостом уходит вверх, на
// высоте — разрыв: шар искр («пион»), золотая «ива» с долгими падающими хвостами, кольцо, белая вспышка с треском.
// Всё — один слой точек со сложением цвета (без источников света: их число зашито в шейдеры сцены); считает процессор
// (пара тысяч искр — доли миллисекунды). Звук приходит позже вспышки — на столько, сколько ему лететь.
import * as THREE from 'three';

const MAX = 9000; // искр одновременно
const G = 4.2; // тяжесть для искр, м/с² (меньше настоящей: искры тормозит воздух)

const VERT = /* glsl */ `
attribute float aSize;
attribute float aA;
attribute vec3 aCol;
varying vec3 vCol;
varying float vA;
void main() {
  vCol = aCol;
  vA = aA;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aA > 0.003 ? clamp(aSize * projectionMatrix[1][1] * 420.0 / max(-mv.z, 1.0), 1.2, 64.0) : 0.0;
  gl_Position = projectionMatrix * mv;
}`;
const FRAG = /* glsl */ `
varying vec3 vCol;
varying float vA;
void main() {
  vec2 c = gl_PointCoord * 2.0 - 1.0;
  float r = dot(c, c);
  if (r > 1.0 || vA < 0.003) discard;
  float core = 1.0 - smoothstep(0.0, 0.18, r);
  float halo = (1.0 - r) * (1.0 - r);
  gl_FragColor = vec4(vCol * (core * 2.6 + halo * 1.1) * vA, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const COLS = ['#ff4a3d', '#ffd23a', '#4fd2ff', '#7dff6a', '#ff6fd8', '#ffffff', '#ffa43a', '#9b7bff'];
const rnd = (a, b) => a + Math.random() * (b - a);
const TRAIL = new THREE.Color('#ffb062'); // хвост ракеты
const EMBER = new THREE.Color('#ff9a32'); // хвост «ивы»
const WHITE = new THREE.Color('#fff6e0');
const GOLD = new THREE.Color('#ffc35a');
const _c = new THREE.Color();

export class Fireworks {
  constructor(scene, audio) {
    this.audio = audio;
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(MAX * 3);
    this.col = new Float32Array(MAX * 3);
    this.size = new Float32Array(MAX);
    this.a = new Float32Array(MAX);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aCol', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aA', new THREE.BufferAttribute(this.a, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo = g;
    const m = (this.mesh = new THREE.Points(
      g,
      new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
    ));
    m.frustumCulled = false;
    m.renderOrder = 5;
    m.name = 'fireworks';
    m.visible = false;
    scene.add(m);
    // частицы: скорость, жизнь (сколько осталось / сколько было), сопротивление, мерцание, хвост
    this.vel = new Float32Array(MAX * 3);
    this.life = new Float32Array(MAX);
    this.life0 = new Float32Array(MAX);
    this.drag = new Float32Array(MAX);
    this.kind = new Uint8Array(MAX); // 0 — искра, 1 — хвост (не порождает), 2 — вспышка, 3 — искра «ивы», 4 — «треск», 5 — искра с хвостом своего цвета
    this.base = new Float32Array(MAX * 3); // свой цвет
    this.n = 0;
    this.free = [];
    this.rockets = [];
    this.show = null;
    this.night = 1;
  }
  /** Салют: x, z — откуда пускают (над водой), dur — сколько секунд, power — насколько густо (0…1). */
  start(x, z, dur = 42, power = 1) {
    this.show = { x, z, t: 0, dur, power, next: 0.6, n: 0 };
    this.mesh.visible = true;
  }
  get on() {
    return !!this.show || this.rockets.length > 0 || this.n > 0;
  }
  stop() {
    this.show = null;
    this.rockets.length = 0;
    this.a.fill(0);
    this.life.fill(0);
    this.free.length = 0;
    this.n = 0;
    this.mesh.visible = false;
    this.geo.attributes.aA.needsUpdate = true;
  }
  spawn(x, y, z, vx, vy, vz, life, size, c, drag, kind) {
    let i;
    if (this.free.length) i = this.free.pop();
    else if (this.n < MAX) i = this.n++;
    else return -1;
    this.pos[i * 3] = x;
    this.pos[i * 3 + 1] = y;
    this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx;
    this.vel[i * 3 + 1] = vy;
    this.vel[i * 3 + 2] = vz;
    this.life[i] = this.life0[i] = life;
    this.size[i] = size;
    this.base[i * 3] = c.r;
    this.base[i * 3 + 1] = c.g;
    this.base[i * 3 + 2] = c.b;
    this.drag[i] = drag;
    this.kind[i] = kind;
    return i;
  }
  /** Ракета: откуда, на какой высоте разорвётся и чем. */
  launch(x, z, cam) {
    const S = this.show;
    const h = rnd(42, 74);
    const type = ['peony', 'peony', 'willow', 'ring', 'peony', 'salute', 'willow', 'crackle'][Math.floor(Math.random() * 8)];
    const r = { x: x + rnd(-14, 14), y: 1.5, z: z + rnd(-10, 10), vy: rnd(30, 36), top: h, type, c: new THREE.Color(COLS[Math.floor(Math.random() * COLS.length)]), c2: new THREE.Color(COLS[Math.floor(Math.random() * COLS.length)]), drift: rnd(-1.2, 1.2) };
    this.rockets.push(r);
    S.n++;
    if (this.audio && this.audio.ctx && cam) {
      const d = Math.hypot(r.x - cam.position.x, r.z - cam.position.z);
      const k = Math.max(0, 1 - d / 700);
      if (k > 0.02) this.audio.tone(rnd(520, 700), 1.2, 'sine', 0.035 * k, rnd(1500, 2100), d / 340);
    }
  }
  /** Разрыв на высоте: искры по типу ракеты, вспышка, звук (с опозданием — звук идёт к нам). */
  burst(r, cam) {
    const { x, y, z } = r;
    const P = this.show ? this.show.power : 1;
    const white = WHITE;
    this.spawn(x, y, z, 0, 0, 0, 0.2, 11 + 4 * P, white, 0, 2); // вспышка
    if (r.type === 'salute') {
      for (let i = 0; i < 40; i++) {
        const u = rnd(-1, 1);
        const a = rnd(0, Math.PI * 2);
        const s = Math.sqrt(1 - u * u);
        const v = rnd(18, 26);
        this.spawn(x, y, z, Math.cos(a) * s * v, u * v, Math.sin(a) * s * v, rnd(0.45, 0.8), 0.75, white, 2.5, 0);
      }
    } else if (r.type === 'ring') {
      // кольцо в случайной наклонной плоскости
      const n = new THREE.Vector3(rnd(-0.6, 0.6), 1, rnd(-0.6, 0.6)).normalize();
      const u0 = new THREE.Vector3(1, 0, 0).cross(n).normalize();
      const v0 = n.clone().cross(u0);
      const N = Math.round(70 * (0.6 + 0.4 * P));
      for (let i = 0; i < N; i++) {
        const a = (i / N) * Math.PI * 2;
        const v = 22;
        const dx = (u0.x * Math.cos(a) + v0.x * Math.sin(a)) * v;
        const dy = (u0.y * Math.cos(a) + v0.y * Math.sin(a)) * v;
        const dz = (u0.z * Math.cos(a) + v0.z * Math.sin(a)) * v;
        this.spawn(x, y, z, dx, dy, dz, rnd(1.6, 2.2), 0.7, i % 2 ? r.c : r.c2, 1.1, 5);
      }
    } else {
      const willow = r.type === 'willow';
      const N = Math.round((willow ? 110 : 140) * (0.6 + 0.4 * P));
      const gold = GOLD;
      for (let i = 0; i < N; i++) {
        // равномерно по сфере (спираль Фибоначчи), со слабым разбросом скорости
        const t = (i + 0.5) / N;
        const u = 1 - 2 * t;
        const a = i * 2.39996;
        const s = Math.sqrt(1 - u * u);
        const v = (willow ? 14 : 24) * rnd(0.92, 1.06);
        this.spawn(x, y, z, Math.cos(a) * s * v, u * v + (willow ? 2 : 0), Math.sin(a) * s * v, willow ? rnd(3.2, 4.2) : rnd(1.8, 2.5), willow ? 0.55 : 0.7, willow ? gold : i % 3 ? r.c : r.c2, willow ? 1.6 : 1.25, willow ? 3 : r.type === 'crackle' ? 4 : 5);
      }
    }
    if (this.audio && this.audio.ctx && cam) {
      const d = Math.hypot(x - cam.position.x, y - cam.position.y, z - cam.position.z);
      const k = Math.max(0, 1 - d / 900);
      if (k > 0.02) {
        const late = d / 340;
        this.audio.burst(1.5, 'lowpass', 900, 55, 0.55 * k, 0.8, late);
        this.audio.tone(62, 0.7, 'sine', 0.25 * k, 34, late);
        if (r.type === 'crackle' || r.type === 'salute') for (let i = 0; i < 9; i++) this.audio.burst(0.06, 'highpass', 3000, 5200, 0.12 * k, 1, late + 0.5 + Math.random() * 0.9);
      }
    }
  }
  /** Кадр: dt — шаг, cam — камера, night — насколько темно (днём салют бледнее). */
  update(dt, cam, night = 1) {
    if (!this.on) return;
    this.night += (night - this.night) * Math.min(1, dt);
    const S = this.show;
    if (S) {
      S.t += dt;
      S.next -= dt;
      if (S.next <= 0 && S.t < S.dur) {
        this.launch(S.x, S.z, cam);
        // залпами: то по одной, то по три подряд; под конец — гуще (финал)
        const fin = S.t > S.dur - 7;
        S.next = fin ? rnd(0.18, 0.4) : Math.random() < 0.25 ? rnd(0.15, 0.3) : rnd(0.9, 1.9);
      }
      if (S.t >= S.dur) this.show = null;
    }
    // ракеты: вверх с хвостом, тормозят; на высоте — разрыв
    for (let k = this.rockets.length - 1; k >= 0; k--) {
      const r = this.rockets[k];
      r.vy -= 9 * dt;
      r.y += r.vy * dt;
      r.x += r.drift * dt;
      if (Math.random() < dt * 60) this.spawn(r.x + rnd(-0.1, 0.1), r.y - 0.4, r.z + rnd(-0.1, 0.1), rnd(-0.5, 0.5), -2, rnd(-0.5, 0.5), rnd(0.35, 0.6), 0.22, TRAIL, 2, 1);
      if (r.y >= r.top || r.vy < 4) {
        this.rockets.splice(k, 1);
        this.burst(r, cam);
      }
    }
    // искры
    const P = this.pos;
    const Vv = this.vel;
    const C = this.col;
    const day = 1 - this.night;
    let live = 0;
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        this.a[i] = 0;
        this.free.push(i);
        continue;
      }
      live++;
      const kd = Math.exp(-this.drag[i] * dt);
      Vv[i * 3] *= kd;
      Vv[i * 3 + 1] = Vv[i * 3 + 1] * kd - G * dt;
      Vv[i * 3 + 2] *= kd;
      P[i * 3] += Vv[i * 3] * dt;
      P[i * 3 + 1] += Vv[i * 3 + 1] * dt;
      P[i * 3 + 2] += Vv[i * 3 + 2] * dt;
      const k = this.life[i] / this.life0[i];
      const kind = this.kind[i];
      // гаснет к концу жизни; «треск» мерцает; вспышка — короткая и яркая
      let a = kind === 2 ? k * k * 2.2 : Math.min(1, k * 2.2) * (0.75 + 0.25 * k);
      if (kind === 4 && k < 0.55) a *= Math.random() < 0.5 ? 1.6 : 0.15;
      // днём салют бледнее: светящаяся точка теряется в небе — видна сердцевина
      a *= 1 - 0.55 * day;
      this.a[i] = a;
      // к концу искра желтеет и краснеет (остывает)
      const cool = 1 - k;
      C[i * 3] = this.base[i * 3];
      C[i * 3 + 1] = this.base[i * 3 + 1] * (1 - 0.45 * cool);
      C[i * 3 + 2] = this.base[i * 3 + 2] * (1 - 0.8 * cool);
      // «ива» оставляет за собой гаснущий золотой хвост; искры пиона и кольца — короткий след своего цвета
      if (kind === 3 && Math.random() < dt * 14) this.spawn(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], 0, -0.4, 0, rnd(0.5, 0.9), 0.3, EMBER, 3, 1);
      else if (kind === 5 && k > 0.35 && Math.random() < dt * 9) {
        _c.setRGB(this.base[i * 3], this.base[i * 3 + 1], this.base[i * 3 + 2]);
        this.spawn(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], 0, -0.6, 0, rnd(0.25, 0.45), 0.4, _c, 3, 1);
      }
    }
    const G2 = this.geo.attributes;
    G2.position.needsUpdate = true;
    G2.aCol.needsUpdate = true;
    G2.aA.needsUpdate = true;
    G2.aSize.needsUpdate = true;
    this.geo.setDrawRange(0, this.n);
    if (!live && !this.show && !this.rockets.length) {
      this.n = 0;
      this.free.length = 0;
      this.mesh.visible = false;
    }
  }
}
