// Дождь: струи вокруг камеры. Каждая струя — узкая полоска, повёрнутая к камере; всё движение считается в шейдере.
import * as THREE from 'three';
import { isTouch } from './util.js';
import { DECK_Y, DECKS } from './terrain.js';

const BOX = [30, 17, 30]; // коробка вокруг камеры, в которой идёт дождь, м
// навесы, под которыми сухо: лавка скупщика и будка проката (x0, z0, x1, z1, высота кромки)
export const ROOFS = [[-13.7, 9.7, -5.7, 16.0, DECK_Y + 3.3], [2.5, -8.9, 5.9, -3.9, DECK_Y + 3.1]];
const NO_ROOF = [0, 0, 0, 0, 0];
function coverSet(u, r) {
  const q = r || NO_ROOF;
  u.uRoof.value[2].set(q[0], q[1], q[2], q[3]);
  if (u.uRoofY) u.uRoofY.value[2] = q[4];
}
const VERT = /* glsl */ `
attribute vec3 aSeed;
uniform float uTime, uK;
uniform vec3 uCam, uBox;
uniform vec2 uWind;
uniform vec4 uRoof[3]; // навесы: x0, z0, x1, z1 (третий — крыша над игроком: избушка, трюм, хижина Ирмы)
uniform float uRoofY[3]; // и высота их кромки
varying float vA;
void main() {
  float sp = 13.0 + aSeed.x * 7.0; // скорость падения, м/с
  // место капли в коробке: падает и сносится ветром, вышла за край — входит с другого
  float tt = mod(uTime, 480.0); // время по кругу: на больших числах движение теряло бы точность
  vec3 q = aSeed * uBox;
  q.y -= tt * sp;
  q.xz += uWind * tt;
  vec3 c = mod(q - uCam, uBox) - uBox * 0.5 + uCam;
  vec3 dir = normalize(vec3(uWind.x, -sp, uWind.y));
  float len = 0.42 + aSeed.z * 0.4;
  vec3 view = normalize(c - cameraPosition);
  vec3 side = normalize(cross(dir, view));
  float d = distance(c, cameraPosition);
  // вблизи струя шире: иначе у самого лица она тоньше точки экрана и мерцает
  float w = 0.006 + 0.0011 * d;
  vec3 p = c - dir * len * position.y + side * position.x * w;
  // густота: чем слабее дождь, тем меньше капель видно; у краёв коробки и у самой камеры они тают
  float on = step(fract(aSeed.x * 7.13 + aSeed.z * 3.71), uK);
  vA = on * (1.0 - position.y * 0.75) * smoothstep(1.6, 5.5, d) * (1.0 - smoothstep(uBox.x * 0.36, uBox.x * 0.5, d));
  // под крышей лавки и будки проката сухо
  for (int i = 0; i < 3; i++) { vec4 R = uRoof[i]; if (c.x > R.x && c.x < R.z && c.z > R.y && c.z < R.w && c.y < uRoofY[i]) vA = 0.0; }
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const FRAG = /* glsl */ `
precision highp float;
uniform vec3 uCol;
uniform float uA;
varying float vA;
void main() {
  if (vA < 0.01) discard;
  gl_FragColor = vec4(uCol, vA * uA);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class Rain {
  constructor(scene, n = isTouch() ? 900 : 2200) {
    const quad = new THREE.InstancedBufferGeometry();
    quad.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0]), 3));
    quad.setIndex([0, 1, 2, 0, 2, 3]);
    const seed = new Float32Array(n * 3);
    let s = 12345;
    const r = () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296);
    for (let i = 0; i < seed.length; i++) seed[i] = r();
    quad.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 3));
    quad.instanceCount = n;
    this.uniforms = {
      uTime: { value: 0 }, uK: { value: 0 }, uA: { value: 0.4 }, uCam: { value: new THREE.Vector3() }, uBox: { value: new THREE.Vector3(...BOX) },
      uWind: { value: new THREE.Vector2(2, 1) }, uCol: { value: new THREE.Color('#dfeaf5') },
      uRoof: { value: [...ROOFS, NO_ROOF].map((r) => new THREE.Vector4(r[0], r[1], r[2], r[3])) }, uRoofY: { value: [...ROOFS, NO_ROOF].map((r) => r[4]) }
    };
    const mat = new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, userData: { gpu: 'rain' } }); // этап 65: перевод для WebGPU — client/gpu/mats.js
    const m = (this.mesh = new THREE.Mesh(quad, mat));
    m.frustumCulled = false;
    m.renderOrder = 6;
    m.visible = false;
    scene.add(m);
  }
  /** Крыша над игроком (x0, z0, x1, z1, высота кромки) или null: под ней не льёт. */
  cover(r) {
    coverSet(this.uniforms, r);
  }
  /** k — сила дождя 0…1, wind — ветер 0…1, light — насколько светло (ночью струи темнее). */
  update(t, camera, k, wind, light = 1, storm = 0) {
    const u = this.uniforms;
    this.mesh.visible = k > 0.02;
    if (!this.mesh.visible) return;
    u.uTime.value = t;
    u.uK.value = Math.min(1, k * 1.05);
    u.uA.value = 0.16 + 0.26 * light;
    u.uCam.value.copy(camera.position);
    const wd = wind + storm * 0.9; // в грозу — шквал: струи заметно косые
    u.uWind.value.set(1.2 + wd * 4.2, 0.6 + wd * 2.1);
    u.uCol.value.setScalar(0.35 + 0.6 * light);
  }
}

// ── брызги дождя на досках ──
// Капля, упав на настил, разлетается колечком. Колечки — плоские квадраты на высоте настила вокруг камеры: место и
// миг каждого считает шейдер (каждый цикл — новое место), рисуются только на настилах и не под навесами.
const SPL_VERT = /* glsl */ `
attribute vec3 aSeed;
uniform float uTime, uK, uY;
uniform vec3 uCam;
uniform vec4 uDeck[8];
uniform vec4 uRoof[3];
varying vec2 vUv;
varying float vA;
varying float vPh;
float h1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  float life = 0.3 + aSeed.z * 0.2;
  float tt = mod(uTime, 600.0) / life + aSeed.x * 7.0;
  float cyc = floor(tt);
  vPh = tt - cyc;
  vec2 c = uCam.xz + (vec2(h1(aSeed.xy + cyc * 0.37), h1(aSeed.yx + cyc * 0.71)) - 0.5) * 14.0;
  float on = step(fract(aSeed.x * 5.3 + aSeed.y * 3.1), uK);
  float deck = 0.0;
  for (int i = 0; i < 8; i++) { vec4 D = uDeck[i]; if (c.x > D.x + 0.08 && c.x < D.z - 0.08 && c.y > D.y + 0.08 && c.y < D.w - 0.08) deck = 1.0; }
  for (int i = 0; i < 3; i++) { vec4 R = uRoof[i]; if (c.x > R.x && c.x < R.z && c.y > R.y && c.y < R.w) deck = 0.0; }
  float size = (0.035 + 0.1 * vPh) * (0.75 + 0.6 * aSeed.z); // венчик в ладонь, не круг на воде
  vUv = position.xz * 2.0;
  vA = on * deck * (1.0 - vPh);
  gl_Position = projectionMatrix * viewMatrix * vec4(c.x + position.x * size, uY, c.y + position.z * size, 1.0);
}`;
const SPL_FRAG = /* glsl */ `
precision highp float;
uniform vec3 uCol;
uniform float uA;
varying vec2 vUv;
varying float vA;
varying float vPh;
void main() {
  float r = length(vUv);
  float ring = smoothstep(0.42, 0.74, r) * (1.0 - smoothstep(0.78, 1.0, r)) + (1.0 - smoothstep(0.0, 0.4, r)) * (1.0 - vPh);
  float a = ring * vA * uA;
  if (a < 0.01) discard;
  gl_FragColor = vec4(uCol, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
export class DeckSplash {
  constructor(scene, n = isTouch() ? 160 : 460) {
    const quad = new THREE.InstancedBufferGeometry();
    quad.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, 0, -0.5, 0.5, 0, -0.5, 0.5, 0, 0.5, -0.5, 0, 0.5]), 3));
    quad.setIndex([0, 2, 1, 0, 3, 2]);
    const seed = new Float32Array(n * 3);
    let s = 2468;
    const r = () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296);
    for (let i = 0; i < seed.length; i++) seed[i] = r();
    quad.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 3));
    quad.instanceCount = n;
    const decks = DECKS.slice(0, 8).map((d) => new THREE.Vector4(d.x0, d.z0, d.x1, d.z1));
    while (decks.length < 8) decks.push(new THREE.Vector4(0, 0, 0, 0));
    this.uniforms = {
      uTime: { value: 0 }, uK: { value: 0 }, uA: { value: 0.5 }, uY: { value: DECK_Y + 0.02 }, uCam: { value: new THREE.Vector3() }, uCol: { value: new THREE.Color('#e8f0f8') },
      uDeck: { value: decks }, uRoof: { value: [...ROOFS, NO_ROOF].map((q) => new THREE.Vector4(q[0], q[1], q[2], q[3])) }
    };
    const mat = new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: SPL_VERT, fragmentShader: SPL_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, userData: { gpu: 'rainsplash' }, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const m = (this.mesh = new THREE.Mesh(quad, mat));
    m.frustumCulled = false;
    m.renderOrder = 5;
    m.visible = false;
    scene.add(m);
  }
  cover(r) {
    coverSet(this.uniforms, r);
  }
  /** k — сила дождя 0…1, light — насколько светло. */
  update(t, camera, k, light = 1) {
    this.mesh.visible = k > 0.05;
    if (!this.mesh.visible) return;
    const u = this.uniforms;
    u.uTime.value = t;
    u.uK.value = Math.min(1, k);
    u.uA.value = 0.3 + 0.45 * light;
    u.uCam.value.copy(camera.position);
    u.uCol.value.setScalar(0.4 + 0.55 * light);
  }
}

// ── разряд молнии ──
// Ломаная от тучи до воды с парой веток: лента шириной в несколько метров, повёрнутая к смотрящему. Видна долю
// секунды: вспышка, спад, вторая вспышка слабее (как и у неба — world.js).
const BOLT_SEG = 44;
export class Bolt {
  constructor(scene) {
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(BOLT_SEG * 4 * 3);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    const idx = [];
    for (let i = 0; i < BOLT_SEG; i++) idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3);
    g.setIndex(idx);
    this.mat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    this.mat.color.setRGB(2.4, 2.7, 3.4); // ярче белого: на «высоком» разряд даёт ореол свечения
    const m = (this.mesh = new THREE.Mesh(g, this.mat));
    m.frustumCulled = false;
    m.renderOrder = -4; // после облаков, до всего прозрачного в мире
    m.visible = false;
    scene.add(m);
    this.t = 9;
    this.power = 0;
  }
  /** b — { az, dist, k }, from — { x, y, z } смотрящего. Дальше полутора километров разряд не рисуется дальше — только вспышка. */
  fire(b, from) {
    const R = Math.min(b.dist, 1500);
    let s = (Math.floor(b.k * 1e6) ^ 0x9e3779b9) >>> 0;
    const r = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
    const top = 300 + r() * 120;
    const jag = 6 + R * 0.028;
    const w = 0.7 + R * 0.0058;
    const P = this.pos;
    let n = 0;
    const seg = (a, c, wd) => {
      if (n >= BOLT_SEG) return;
      // лента повёрнута к смотрящему: поперёк — перпендикуляр к звену и к лучу взгляда
      const dx = c[0] - a[0], dy = c[1] - a[1], dz = c[2] - a[2];
      const vx = a[0] - from.x, vy = a[1] - from.y, vz = a[2] - from.z;
      let sx = dy * vz - dz * vy, sy = dz * vx - dx * vz, sz = dx * vy - dy * vx;
      const l = Math.hypot(sx, sy, sz) || 1;
      sx = (sx / l) * wd; sy = (sy / l) * wd; sz = (sz / l) * wd;
      P.set([a[0] - sx, a[1] - sy, a[2] - sz, a[0] + sx, a[1] + sy, a[2] + sz, c[0] - sx, c[1] - sy, c[2] - sz, c[0] + sx, c[1] + sy, c[2] + sz], n * 12);
      n++;
    };
    const x0 = from.x + Math.sin(b.az) * R;
    const z0 = from.z + Math.cos(b.az) * R;
    const main = [];
    const N = 16;
    let px = x0 + (r() - 0.5) * jag * 6;
    let pz = z0 + (r() - 0.5) * jag * 6;
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      main.push([px + (x0 - px) * t * t, top * (1 - t), pz + (z0 - pz) * t * t]);
      px += (r() - 0.5) * jag * 2.2;
      pz += (r() - 0.5) * jag * 2.2;
    }
    for (let i = 0; i < N; i++) seg(main[i], main[i + 1], w * (1 - 0.35 * (i / N)));
    // две-три ветки от верхней половины: уходят вбок и вниз, тоньше ствола
    for (let k = 0; k < 3; k++) {
      let p = main[2 + Math.floor(r() * 8)].slice();
      const ax = (r() - 0.5) * 2, az = (r() - 0.5) * 2;
      const len = 4 + Math.floor(r() * 5);
      for (let i = 0; i < len; i++) {
        const q = [p[0] + (ax + (r() - 0.5)) * jag * 1.6, p[1] - top * (0.035 + r() * 0.03), p[2] + (az + (r() - 0.5)) * jag * 1.6];
        seg(p, q, w * 0.42 * (1 - i / (len + 1)));
        p = q;
      }
    }
    for (let i = n * 12; i < P.length; i++) P[i] = 0;
    this.mesh.geometry.attributes.position.needsUpdate = true;
    this.t = 0;
    this.power = b.dist > 1500 ? 0 : 1;
  }
  update(dt) {
    this.t += dt;
    const t = this.t;
    const k = t > 0.42 ? 0 : this.power * Math.max(t < 0.06 ? 1 : Math.exp(-(t - 0.06) / 0.05), t > 0.15 && t < 0.25 ? 0.7 : 0);
    this.mat.opacity = k;
    this.mesh.visible = k > 0.01;
  }
}
