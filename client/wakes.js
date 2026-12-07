// Пенный след за лодкой — лента по пройденному пути. У кормы — взбитая белая пена, дальше она тает; по краям ленты —
// две тонкие расходящиеся «усы»: волна от лодки уходит под углом около 19,5° к курсу (волна Кельвина), поэтому лента
// шире на столько, сколько лодка прошла с тех пор. Раньше за кормой оставались отдельные пятна пены через полтора метра.
// Высоту воды под лентой считает её шейдер (waterAt — та же волна, что у воды и waveH), процессору — только путь.
import * as THREE from 'three';
import { WATER_AT_GLSL, WATER_GPU } from './water.js';

const MAX = 120; // точек на след
const STEP_T = 0.14; // новая точка — не чаще, чем раз в столько секунд…
const STEP_D = 1.1; // …или когда лодка прошла столько метров
export const WAKE_LIFE = 14; // секунд живёт след
const KELVIN = Math.tan((19.5 * Math.PI) / 180); // ≈ 0,354
const MAX_HALF = 16; // шире стольких метров «усы» не расходятся: дальше их уже не видно
const TRAILS = 12; // следов одновременно (лодки игроков, катера и яхты регаты)

const VERT = /* glsl */ `
${WATER_AT_GLSL}
attribute float aSide;
attribute float aAge;
attribute float aPow;
attribute float aHalf;
varying float vSide;
varying float vOff;
varying float vHalf;
varying float vAge;
varying float vPow;
varying vec3 vW;
void main() {
  vec3 wp = position;
  wp.y = waterAt(wp.xz) + 0.05 + 0.02 * (1.0 - abs(aSide)); // чуть над водой: середина ленты выше краёв
  vSide = aSide; vOff = aSide * aHalf; vHalf = aHalf; vAge = aAge; vPow = aPow; vW = wp;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;

const FRAG = /* glsl */ `
precision highp float;
uniform float uTime, uGlitter, uLight, uFogNear, uFogFar, uBio;
uniform vec3 uSkyHor, uFogCol;
uniform sampler2D uDet;
varying float vSide;
varying float vOff;
varying float vHalf;
varying float vAge;
varying float vPow;
varying vec3 vW;
void main() {
  float s = abs(vSide); // 0 — середина ленты, 1 — край
  float off = abs(vOff); // от середины, м
  float a = vAge;
  vec4 n = texture2D(uDet, vW.xz * 0.19 + uTime * vec2(0.021, -0.015));
  vec4 m = texture2D(uDet, vW.xz * 0.061 - uTime * vec2(0.008, 0.012));
  // середина: взбитая пена от винта и корпуса — у кормы плотная полоса шириной с лодку, дальше медленно расползается
  // (на метр за пару секунд) и тает. «Усы» расходятся быстрее — они по краю ленты
  float cw = 0.9 + 0.5 * a;
  float core = (1.0 - smoothstep(cw * 0.5, cw, off + (n.g - 0.5) * 0.6)) * exp(-a * 0.3) * (1.0 + 0.6 * exp(-a * 2.0));
  float churn = smoothstep(0.32, 0.72, n.r * 0.55 + m.g * 0.55 + 0.25 * exp(-a));
  // «усы»: тонкие светлые нити по краям, рваные и долгие
  float arm = smoothstep(0.82, 0.95, s) * (1.0 - smoothstep(0.95, 1.0, s)) * exp(-a * 0.17);
  float lace = smoothstep(0.38, 0.68, n.a * 0.6 + m.r * 0.55);
  float foam = (core * mix(0.45, 1.0, churn) + arm * mix(0.35, 1.0, lace) * 0.85) * vPow;
  foam *= smoothstep(0.0, 0.08, a + 0.02); // у самого борта лента начинается мягко
  // пена светится не сама: в сумерках и под тучами она сереет вместе со всем миром (как пена у воды)
  vec3 col = mix(vec3(1.0), uSkyHor, 0.25) * (0.35 + 0.65 * clamp(uGlitter + 0.25, 0.0, 1.0)) * mix(0.5, 1.0, uLight);
  // тропическая ночь и ночь свечения (uBio — мир): взбитая винтом вода горит бирюзой, ярче у кормы
  // свечение рваное, как сама пена: где взбито сильнее — ярче, между клочьями — темнее
  float bio = uBio * (core * (0.2 + 1.0 * churn * churn) * (0.4 + 0.6 * exp(-a * 0.3)) + arm * 0.4 * lace) * vPow;
  col = mix(col, vec3(0.1, 1.0, 0.82) * 1.2, clamp(bio * 0.85, 0.0, 0.9));
  foam = max(foam, min(bio * 0.7, 0.85));
  float dist = length(cameraPosition - vW);
  float fog = smoothstep(uFogNear, uFogFar, dist);
  col = mix(col, uFogCol, fog);
  float alpha = clamp(foam, 0.0, 0.9) * (1.0 - fog) * (1.0 - smoothstep(140.0, 260.0, dist));
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

class Trail {
  constructor(mat) {
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(MAX * 2 * 3);
    this.side = new Float32Array(MAX * 2);
    this.age = new Float32Array(MAX * 2);
    this.pow = new Float32Array(MAX * 2);
    this.half = new Float32Array(MAX * 2);
    for (let i = 0; i < MAX; i++) {
      this.side[i * 2] = -1;
      this.side[i * 2 + 1] = 1;
    }
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSide', new THREE.BufferAttribute(this.side, 1));
    g.setAttribute('aAge', new THREE.BufferAttribute(this.age, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aPow', new THREE.BufferAttribute(this.pow, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aHalf', new THREE.BufferAttribute(this.half, 1).setUsage(THREE.DynamicDrawUsage));
    const idx = new Uint16Array((MAX - 1) * 6);
    for (let i = 0; i < MAX - 1; i++) idx.set([i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2], i * 6);
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    this.geo = g;
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3; // поверх воды (у неё 2)
    this.mesh.layers.set(1); // в отражении воды пены нет
    this.mesh.name = 'wake';
    this.mesh.visible = false;
    this.pts = []; // { x, z, t, v, half } — от старых к новым
    this.owner = null;
    this.seen = 0; // когда хозяин последний раз двигался
    this.head = null; // где корма сейчас (лента дотягивается до неё)
  }
}

export class Wakes {
  /** wU — униформы воды: высота волн, туман, свет, шум — общие с ней. */
  constructor(scene, wU) {
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: wU.uTime, uSwell: wU.uSwell, uChop: wU.uChop, uSwashA: wU.uSwashA, uCalm: wU.uCalm, uDepth: wU.uDepth, uDepthFar: wU.uDepthFar, uBounds: wU.uBounds, uBoundsFar: wU.uBoundsFar,
        uGlitter: wU.uGlitter, uLight: wU.uLight, uFogNear: wU.uFogNear, uFogFar: wU.uFogFar, uSkyHor: wU.uSkyHor, uFogCol: wU.uFogCol, uDet: wU.uDet, uBio: wU.uBio
      },
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      userData: { gpu: 'wake', gpuData: WATER_GPU } // этап 65: перевод для WebGPU — client/gpu/mats.js
    });
    this.trails = [];
    for (let i = 0; i < TRAILS; i++) {
      const tr = new Trail(this.mat);
      scene.add(tr.mesh);
      this.trails.push(tr);
    }
  }
  /**
   * Лодка owner (любой предмет — ключ) идёт: корма в x, z, скорость v (м/с), half — полуширина корпуса. t — время игры.
   * Зовётся каждый кадр, пока лодка на воде; стоит — точки не добавляются, след тает сам.
   */
  track(owner, x, z, v, t, half = 0.7) {
    let tr = this.trails.find((r) => r.owner === owner);
    const sp = Math.abs(v);
    if (!tr) {
      if (sp < 0.9) return;
      // свободный след — или самый старый
      tr = this.trails.find((r) => !r.owner) || this.trails.reduce((a, b) => (a.seen < b.seen ? a : b));
      tr.owner = owner;
      tr.pts.length = 0;
    }
    tr.seen = t;
    tr.head = sp >= 0.9 ? { x, z, t, v: sp, half } : null;
    const last = tr.pts[tr.pts.length - 1];
    if (sp < 0.9) return;
    if (last && t - last.t < STEP_T && Math.hypot(x - last.x, z - last.z) < STEP_D) return;
    tr.pts.push({ x, z, t, v: sp, half });
    if (tr.pts.length > MAX - 1) tr.pts.shift();
  }
  /** Каждый кадр: старое тает, лента перестраивается. */
  update(t) {
    for (const tr of this.trails) {
      const P = tr.pts;
      while (P.length && t - P[0].t > WAKE_LIFE) P.shift();
      if (tr.head && t - tr.seen > 0.5) tr.head = null; // хозяин пропал (уплыл друг, кончился выход)
      const all = tr.head ? [...P, tr.head] : P;
      if (all.length < 2) {
        tr.mesh.visible = false;
        if (!P.length && t - tr.seen > 1) tr.owner = null;
        continue;
      }
      tr.mesh.visible = true;
      const n = all.length;
      for (let i = 0; i < n; i++) {
        const p = all[i];
        const a = all[Math.max(0, i - 1)];
        const b = all[Math.min(n - 1, i + 1)];
        let tx = b.x - a.x;
        let tz = b.z - a.z;
        const l = Math.hypot(tx, tz) || 1;
        tx /= l;
        tz /= l;
        const age = Math.max(0, t - p.t);
        const half = p.half + Math.min(MAX_HALF, age * p.v * KELVIN);
        const k = i * 2;
        tr.pos[k * 3] = p.x - tz * half;
        tr.pos[k * 3 + 2] = p.z + tx * half;
        tr.pos[k * 3 + 3] = p.x + tz * half;
        tr.pos[k * 3 + 5] = p.z - tx * half;
        tr.age[k] = tr.age[k + 1] = age;
        tr.half[k] = tr.half[k + 1] = half;
        // сила пены — от скорости лодки, когда она тут проходила: на малом ходу след бледный
        tr.pow[k] = tr.pow[k + 1] = Math.min(1, 0.25 + (p.v - 0.9) / 7);
      }
      const G = tr.geo;
      G.attributes.position.needsUpdate = true;
      G.attributes.aAge.needsUpdate = true;
      G.attributes.aPow.needsUpdate = true;
      G.attributes.aHalf.needsUpdate = true;
      G.setDrawRange(0, (n - 1) * 6);
    }
  }
  /** Для проверок: сколько следов на воде и точек в них. */
  stats() {
    return this.trails.filter((r) => r.mesh.visible).map((r) => r.pts.length);
  }
}
