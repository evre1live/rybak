// Дальние виды (этап 48 «Плотность»): то, что видно далеко за пределами бухты и делает мир большим и живым.
//  • Самолёт высоко в небе тянет инверсионный след: два белых шнура от двигателей сходятся в один, след расплывается,
//    сносится ветром и рвётся на клочья. В сухой ясный день он тает за полминуты, во влажный — висит пару минут.
//    Ночью от самолёта видны только огни: красный и зелёный на концах крыльев, белые вспышки и красный маячок.
//  • По горизонту идут корабли — сухогруз с контейнерами, танкер, паром. Ночью у них горят ходовые огни и окна.
//  • На дальнем берегу — деревни: днём белые домики под черепицей, к вечеру в окнах один за другим загорается свет.
//  • На закате и на рассвете небо пересекают стаи — клином.
//  • В пасмурный день под дальней тучей висит стена дождя.
// Всё вместе — несколько вызовов отрисовки, и почти ничего не видно всё время: самолёт — пока летит, стаи — на заре,
// дождь — в пасмурную погоду, огни — ночью.
import * as THREE from 'three';
import { HAS, SPAWN, groundH } from './terrain.js';
import { FAR_ISLES, farH } from './farisles.js';
import { Batch, G, M } from './batch.js';
import { rng, sstep, clamp, lerp, TAU } from './util.js';
import { LOC_ID } from './loc/id.js';

const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _c = new THREE.Color();

/** Небо этого часа (World.setClock → Vista.sky): по нему красятся след, самолёт, стена дождя и огни. */
const S = {
  sunDir: new THREE.Vector3(0, 1, 0),
  night: 0,
  cover: 0,
  rain: 0,
  fog: 0,
  storm: 0,
  wind: 0,
  fogC: new THREE.Color(0.7, 0.8, 0.9),
  hor: new THREE.Color(0.7, 0.8, 0.9),
  zen: new THREE.Color(0.3, 0.5, 0.9),
  sun: new THREE.Color(1, 0.95, 0.85),
  cloud: new THREE.Color(1, 1, 1)
};
/** Высота кадра в точках (main.js ставит каждый кадр): огни вдали не мельче своего размера в точках. */
const VIEW = { uH: { value: 1080 }, uT: { value: 0 } };

// ── огни: точки с мягким ядром, складываются со светом кадра ──
const LIGHT_V = /* glsl */ `
attribute vec3 color;
attribute float aSize;
attribute float aI;
attribute float aTh;
uniform float uH, uT, uNight, uVis;
varying vec3 vC;
varying float vA;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  // окна загораются не разом: у каждого свой порог сумерек; горящее чуть мерцает (лампа, занавеска, телевизор)
  float on = smoothstep(aTh, aTh + 0.1, uNight);
  float fl = 0.88 + 0.12 * sin(uT * (2.0 + aTh * 9.0) + aTh * 53.0);
  vA = on * fl * aI * uVis;
  vC = color;
  // не мельче aSize точек на кадр высотой 1080 и не мельче своего размера в метре вблизи
  float px = aSize * uH / 1080.0;
  float near = projectionMatrix[1][1] * uH * 0.5 * 0.9 / max(1.0, -mv.z);
  gl_PointSize = vA > 0.002 ? max(px, near) : 0.0;
}`;
const LIGHT_F = /* glsl */ `
varying vec3 vC;
varying float vA;
void main() {
  vec2 d = gl_PointCoord - 0.5;
  float r2 = dot(d, d) * 4.0;
  float a = (exp(-r2 * 3.2) + 0.35 * exp(-r2 * 1.1)) * vA; // тугое ядро и мягкий ореол
  if (a < 0.003) discard;
  gl_FragColor = vec4(vC * a * 2.6, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
class Lights {
  /** n — сколько огней; у каждого: где (pos), цвет, размер в точках, сила, порог сумерек. */
  constructor(scene, n, name) {
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(n * 3);
    this.col = new Float32Array(n * 3);
    this.size = new Float32Array(n);
    this.k = new Float32Array(n);
    this.th = new Float32Array(n);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1));
    g.setAttribute('aI', new THREE.BufferAttribute(this.k, 1));
    g.setAttribute('aTh', new THREE.BufferAttribute(this.th, 1));
    this.U = {
      uH: VIEW.uH,
      uT: VIEW.uT,
      uNight: { value: 0 },
      uVis: { value: 1 }
    };
    this.mesh = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.U,
        vertexShader: LIGHT_V,
        fragmentShader: LIGHT_F,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false
      })
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -7;
    this.mesh.name = name;
    this.n = 0;
    scene.add(this.mesh);
  }
  add(x, y, z, hex, size, k = 1, th = 0) {
    const i = this.n++;
    this.pos.set([x, y, z], i * 3);
    _c.set(hex);
    this.col.set([_c.r, _c.g, _c.b], i * 3);
    this.size[i] = size;
    this.k[i] = k;
    this.th[i] = th;
    return i;
  }
  set(i, x, y, z, k) {
    this.pos[i * 3] = x;
    this.pos[i * 3 + 1] = y;
    this.pos[i * 3 + 2] = z;
    this.k[i] = k;
  }
  done(dynamic = false) {
    const g = this.mesh.geometry;
    g.setDrawRange(0, this.n);
    if (dynamic) for (const k of ['position', 'aI']) g.attributes[k].setUsage(THREE.DynamicDrawUsage);
  }
  touch() {
    const g = this.mesh.geometry;
    g.attributes.position.needsUpdate = true;
    g.attributes.aI.needsUpdate = true;
  }
}

// ── самолёт ──
/** Самолёт носом к +X, крылья вдоль Z (правое — к +Z), размах 11 м. */
function planeGeometry() {
  const b = new Batch();
  const W = '#f4f6f8';
  const GR = '#b8c0c8';
  b.add(G.cyl(8), W, M(0, 0, 0, 1.05, 10.5, 1.05, 0, 0, Math.PI / 2)); // фюзеляж
  b.add(G.cone(8), W, M(5.9, 0, 0, 1.05, 1.4, 1.05, 0, 0, -Math.PI / 2)); // нос
  b.add(G.cone(8), W, M(-6.1, 0.15, 0, 0.9, 1.8, 0.9, 0, 0, Math.PI / 2)); // хвост
  for (const s of [-1, 1]) {
    b.add(G.box(), GR, M(0.4, -0.25, s * 2.9, 1.6, 0.12, 5.6, 0, -s * 0.32, 0)); // крыло, концом назад
    b.add(G.box(), GR, M(-5.6, 0.35, s * 1, 0.8, 0.08, 1.9, 0, -s * 0.35, 0)); // стабилизатор
  }
  b.add(G.box(), W, M(-5.6, 1.3, 0, 1.4, 1.9, 0.1, 0, 0, 0.5)); // киль
  for (const z of [-1.9, 1.9]) b.add(G.cyl(6), GR, M(0.9, -0.7, z, 0.5, 1.3, 0.5, 0, 0, Math.PI / 2)); // двигатели
  return b.build(new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }), false);
}
const TRAIL_V = /* glsl */ `
attribute float aS;
attribute float aSide;
uniform vec3 uP0, uDir, uDrift, uCam;
uniform float uTime, uSpeed, uLife, uLen, uW0, uSpread;
varying float vAge, vSide, vD;
void main() {
  float dPlane = min(uTime * uSpeed, uLen);
  float dOld = max(0.0, (uTime - uLife) * uSpeed);
  float dNew = max(dOld, dPlane - 28.0); // за самолётом след появляется не сразу
  float d = mix(dOld, dNew, aS);
  float age = max(0.0, uTime - d / uSpeed);
  vec3 c = uP0 + uDir * d + uDrift * age;
  c.y -= age * 0.12;
  float w = uW0 + uSpread * age;
  vec3 side = normalize(cross(uDir, normalize(c - uCam)));
  vAge = age;
  vSide = aSide;
  vD = d;
  gl_Position = projectionMatrix * viewMatrix * vec4(c + side * aSide * w, 1.0);
}`;
const TRAIL_F = /* glsl */ `
uniform vec3 uCol, uShade;
uniform float uOp, uLife;
varying float vAge, vSide, vD;
float hsh(float n) { return fract(sin(n) * 43758.5453); }
float nse(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(hsh(i), hsh(i + 1.0), f); }
void main() {
  // два шнура от двигателей сходятся в один и расплываются
  float sep = 0.5 * (1.0 - smoothstep(0.0, 16.0, vAge));
  float sig = mix(0.17, 0.55, smoothstep(0.0, 45.0, vAge));
  float a1 = (vSide - sep) / sig;
  float a2 = (vSide + sep) / sig;
  float dens = min(1.0, exp(-a1 * a1) + exp(-a2 * a2));
  // старый след рвётся на клочья
  float n = nse(vD * 0.011) * 0.6 + nse(vD * 0.043 + 7.0) * 0.4;
  float brk = mix(1.0, smoothstep(0.22, 0.72, n), smoothstep(8.0, uLife * 0.75, vAge));
  float fade = smoothstep(0.0, 2.0, vAge) * (1.0 - smoothstep(uLife * 0.4, uLife, vAge));
  float a = dens * brk * fade * uOp;
  if (a < 0.004) discard;
  gl_FragColor = vec4(mix(uCol, uShade, smoothstep(0.0, uLife, vAge) * 0.55), a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
class Plane {
  constructor(scene, r) {
    this.r = r;
    this.body = planeGeometry();
    this.body.visible = false;
    this.body.frustumCulled = false;
    this.body.renderOrder = -7;
    this.body.name = 'vista-plane';
    scene.add(this.body);
    const N = 72;
    const pos = new Float32Array((N + 1) * 2 * 3);
    const s = new Float32Array((N + 1) * 2);
    const side = new Float32Array((N + 1) * 2);
    const idx = [];
    for (let i = 0; i <= N; i++) {
      s[i * 2] = s[i * 2 + 1] = i / N;
      side[i * 2] = -1;
      side[i * 2 + 1] = 1;
      if (i < N) idx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aS', new THREE.BufferAttribute(s, 1));
    g.setAttribute('aSide', new THREE.BufferAttribute(side, 1));
    g.setIndex(idx);
    this.U = {
      uP0: { value: new THREE.Vector3() },
      uDir: { value: new THREE.Vector3(1, 0, 0) },
      uDrift: { value: new THREE.Vector3() },
      uCam: { value: new THREE.Vector3() },
      uTime: { value: 0 },
      uSpeed: { value: 30 },
      uLife: { value: 60 },
      uLen: { value: 4000 },
      uW0: { value: 2.2 },
      uSpread: { value: 0.5 },
      uCol: { value: new THREE.Color(1, 1, 1) },
      uShade: { value: new THREE.Color(0.8, 0.85, 0.9) },
      uOp: { value: 0 }
    };
    this.trail = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.U,
        vertexShader: TRAIL_V,
        fragmentShader: TRAIL_F,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        fog: false
      })
    );
    this.trail.frustumCulled = false;
    this.trail.visible = false;
    this.trail.renderOrder = -7; // выше облаков: облака (−6, −5) ложатся поверх
    this.trail.name = 'vista-trail';
    scene.add(this.trail);
    // огни: левое крыло красное, правое зелёное, белые вспышки на концах крыльев и на хвосте, красный маячок
    this.lights = new Lights(scene, 5, 'vista-planelights');
    this.lights.add(0, 0, 0, '#ff3030', 3.4, 0, 0.05);
    this.lights.add(0, 0, 0, '#30ff60', 3.4, 0, 0.05);
    this.lights.add(0, 0, 0, '#ffffff', 4.2, 0, 0.05);
    this.lights.add(0, 0, 0, '#ffffff', 3.2, 0, 0.05);
    this.lights.add(0, 0, 0, '#ff2a1a', 3.6, 0, 0.05);
    this.lights.done(true);
    this.lights.mesh.visible = false;
    this.next = 25 + r() * 40; // первый — вскоре после начала игры
    this.fly = null;
  }
  /** Полёт по прямой высоко над бухтой; u0 — с какой доли пути начать (для проверок и снимков). */
  start(t, cam, u0 = 0, course = null) {
    const r = this.r;
    const a = course == null ? r() * TAU : course;
    const D = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const N = new THREE.Vector3(-D.z, 0, D.x);
    const L = 4300;
    const speed = 30 + r() * 12;
    const c = cam ? cam.position : _v.set(0, 0, 0);
    const P0 = new THREE.Vector3(c.x, 640 + r() * 260, c.z).addScaledVector(N, (r() * 2 - 1) * 850).addScaledVector(D, -L / 2);
    // во влажном воздухе (облачно) след держится долго, в сухом ясном — тает быстро
    const life = lerp(45, 150, sstep(0.05, 0.6, S.cover)) * (0.75 + 0.5 * r());
    const wd = r() * TAU;
    const drift = new THREE.Vector3(Math.cos(wd), 0, Math.sin(wd)).multiplyScalar(1.5 + r() * 2.5 + 4 * S.wind);
    this.fly = { t0: t - (u0 * L) / speed, D, P0, L, speed, life, drift };
    const U = this.U;
    U.uP0.value.copy(P0);
    U.uDir.value.copy(D);
    U.uDrift.value.copy(drift);
    U.uSpeed.value = speed;
    U.uLife.value = life;
    U.uLen.value = L;
    this.body.rotation.set(0, Math.atan2(-D.z, D.x), 0);
  }
  update(dt, t, cam) {
    const f = this.fly;
    // в грозу, в дождь и в туман не летают (точнее — их не видно); над сплошной облачностью — тоже
    const sky = (1 - S.storm) * (1 - sstep(0.3, 0.6, S.rain)) * (1 - sstep(0.4, 0.8, S.fog)) * (1 - sstep(0.75, 0.95, S.cover));
    if (!f) {
      this.body.visible = this.trail.visible = this.lights.mesh.visible = false;
      if (t > this.next && sky > 0.5) this.start(t, cam);
      return;
    }
    const u = t - f.t0;
    const d = Math.min(u * f.speed, f.L);
    if (u > f.L / f.speed + f.life || u < 0) {
      this.fly = null;
      this.next = t + 70 + this.r() * 110;
      return;
    }
    const flying = d < f.L;
    const P = _v.copy(f.P0).addScaledVector(f.D, d);
    const day = sstep(-0.04, 0.1, S.sunDir.y);
    // корпус: освещённый солнцем, вдали тонет в цвете горизонта
    this.body.visible = flying && day > 0.02;
    if (this.body.visible) {
      this.body.position.copy(P);
      const dist = cam ? cam.position.distanceTo(P) : 2000;
      _c.copy(S.cloud)
        .lerp(S.sun, 0.35)
        .multiplyScalar(0.55 + 0.6 * day);
      this.body.material.color.copy(_c).lerp(S.hor, clamp(dist / 2600, 0, 1) * 0.55);
    }
    const U = this.U;
    U.uTime.value = u;
    if (cam) U.uCam.value.copy(cam.position);
    // след: белый в солнце, розовый на закате; в тени и ночью — серый и почти не виден
    U.uCol.value
      .copy(S.cloud)
      .lerp(S.sun, 0.45)
      .multiplyScalar(0.5 + 0.75 * day);
    U.uShade.value.copy(S.zen).lerp(S.hor, 0.6);
    U.uOp.value = 0.8 * (0.06 + 0.94 * day) * sky * (1 - 0.6 * S.cover);
    this.trail.visible = U.uOp.value > 0.01;
    // огни ночью
    const L = this.lights;
    L.U.uNight.value = Math.max(S.night, 1 - day);
    L.U.uVis.value = sky;
    L.mesh.visible = flying && L.U.uNight.value > 0.08;
    if (L.mesh.visible) {
      const b = this.body;
      b.position.copy(P);
      b.updateMatrixWorld();
      const strobe = t % 1.3 < 0.06 || (t % 1.3 > 0.16 && t % 1.3 < 0.22) ? 1 : 0;
      const beacon = Math.max(0, Math.sin(t * 6.3)) ** 8;
      const put = (i, x, y, z, k) => {
        _v2.set(x, y, z).applyMatrix4(b.matrixWorld);
        L.set(i, _v2.x, _v2.y, _v2.z, k);
      };
      put(0, 0.2, -0.25, -5.4, 1);
      put(1, 0.2, -0.25, 5.4, 1);
      put(2, 0.2, -0.2, strobe ? 5.5 : -5.5, strobe * 1.6);
      put(3, -6.8, 0.6, 0, 0.8 + strobe);
      put(4, 0, -0.7, 0, beacon * 1.4);
      L.touch();
    }
  }
}

// ── корабли на горизонте ──
const SHIP_MAT = thinFog(new THREE.MeshLambertMaterial({ vertexColors: true }), 0.62, 'vistaship1');
const HULL = ['#7a1f1c', '#22313f', '#1d2a44', '#2f3b2c', '#51221f'];
const BOX = ['#c4432d', '#2f6db3', '#e08a2a', '#3d8a4a', '#9aa3ab', '#d9c23a', '#7b3d8a', '#b3302f'];
/** Корабль носом к +X, ватерлиния на y = 0; огни — в его осях: [x, y, z, цвет, размер]. */
function shipGeometry(kind, r) {
  const b = new Batch();
  const lights = [];
  const win = (x, y, z) => lights.push([x, y, z, '#ffd08a', 3]);
  if (kind === 'cargo') {
    const L = 56;
    const hull = HULL[Math.floor(r() * HULL.length)];
    b.add(G.box(), '#6b1d18', M(0, -0.4, 0, L, 1.4, 9));
    b.add(G.box(), hull, M(-0.5, 1.6, 0, L - 1, 3.2, 9));
    b.add(G.box(), hull, M(L / 2 - 1.2, 1.6, 0, 6.4, 3.2, 6.4, 0, Math.PI / 4, 0)); // нос
    b.add(G.box(), '#f2f2ee', M(-21.5, 6.4, 0, 7, 6.6, 8.4)); // надстройка
    b.add(G.box(), '#f2f2ee', M(-20.5, 9.9, 0, 4.6, 1.2, 11)); // мостик с крыльями
    b.add(G.box(), '#1a2430', M(-18.15, 9.9, 0, 0.1, 0.6, 9.6)); // окна мостика
    b.add(G.box(), '#d24a2a', M(-24.2, 11.6, 0, 2.6, 3.4, 2.4));
    b.add(G.box(), '#1a1a1a', M(-24.2, 13.5, 0, 2.7, 0.5, 2.5));
    for (let x = -14; x < 22; x += 6.3)
      for (let zi = -1; zi <= 1; zi++) {
        const h = 1 + Math.floor(r() * 2.4);
        for (let k = 0; k < h; k++) b.add(G.box(), BOX[Math.floor(r() * BOX.length)], M(x, 4.4 + k * 2.55, zi * 2.55, 6, 2.5, 2.45));
      }
    b.add(G.cyl(5), '#e8e8e8', M(24, 6.5, 0, 0.3, 8, 0.3));
    lights.push(
      [24, 10.6, 0, '#ffffff', 3.2],
      [-23, 12.5, 0, '#ffffff', 3],
      [-20.5, 9.9, -5.6, '#ff2a20', 3],
      [-20.5, 9.9, 5.6, '#2aff5a', 3],
      [-27.6, 3.4, 0, '#ffffff', 2.6]
    );
    for (let i = 0; i < 6; i++) win(-18 + 0.06, 5 + (i % 2) * 2.2, -3 + (i >> 1) * 3);
  } else if (kind === 'tanker') {
    const L = 64;
    b.add(G.box(), '#8c2420', M(0, -0.4, 0, L, 1.4, 10));
    b.add(G.box(), '#24282e', M(-0.5, 1.4, 0, L - 1, 2.8, 10));
    b.add(G.box(), '#24282e', M(L / 2 - 1.5, 1.4, 0, 7, 2.8, 7, 0, Math.PI / 4, 0));
    b.add(G.box(), '#5d6a5a', M(2, 2.95, 0, 44, 0.3, 8)); // палуба
    b.add(G.box(), '#c9c2a8', M(2, 3.6, 0, 44, 0.5, 0.6)); // трубопровод вдоль палубы
    b.add(G.box(), '#f0efe9', M(-25, 7.2, 0, 7.5, 8.4, 9)); // надстройка
    b.add(G.box(), '#f0efe9', M(-24, 11.6, 0, 4.6, 1.1, 12));
    b.add(G.box(), '#1a2430', M(-21.65, 11.6, 0, 0.1, 0.55, 10.6));
    b.add(G.box(), '#1c1c1c', M(-28, 13.2, 0, 2.6, 3.6, 2.6));
    b.add(G.box(), '#c8b04a', M(-28, 12.4, 0, 2.7, 0.7, 2.7));
    b.add(G.cyl(5), '#e8e8e8', M(27, 6.2, 0, 0.3, 7, 0.3));
    lights.push(
      [27, 9.8, 0, '#ffffff', 3.2],
      [-27, 15.2, 0, '#ffffff', 3],
      [-24, 11.6, -6.1, '#ff2a20', 3],
      [-24, 11.6, 6.1, '#2aff5a', 3],
      [-31.6, 3, 0, '#ffffff', 2.6]
    );
    for (let i = 0; i < 6; i++) win(-21.2, 5.6 + (i % 3) * 2, -2.5 + (i >> 1) * 1.6);
    for (let x = -14; x <= 24; x += 9.5) lights.push([x, 4.4, 0, '#ffe2b0', 2]);
  } else {
    const L = 46;
    b.add(G.box(), '#1d3c78', M(0, -0.3, 0, L, 1.6, 9.5));
    b.add(G.box(), '#f4f4f0', M(-0.5, 2.2, 0, L - 1, 3.4, 9.5));
    b.add(G.box(), '#f4f4f0', M(L / 2 - 1, 2.2, 0, 6.6, 3.4, 6.6, 0, Math.PI / 4, 0));
    b.add(G.box(), '#2a63c8', M(0, 1.1, 0, L + 0.1, 0.45, 9.6)); // синяя полоса
    for (let k = 0; k < 3; k++) {
      const len = 34 - k * 7;
      b.add(G.box(), '#f7f7f3', M(-3 - k * 1.5, 5.2 + k * 2.4, 0, len, 2.3, 9 - k * 0.6));
      b.add(G.box(), '#22303f', M(-3 - k * 1.5, 5.4 + k * 2.4, 0, len + 0.05, 0.6, 9.05 - k * 0.6)); // ряд окон
      for (let i = 0; i < 7 - k * 2; i++) win(-3 - k * 1.5 - len / 2 + (i + 0.5) * (len / (7 - k * 2)), 5.4 + k * 2.4, (i % 2 ? 1 : -1) * (4.55 - k * 0.3));
    }
    b.add(G.box(), '#2a63c8', M(-12, 13.2, 0, 3.4, 3.4, 2.8));
    for (const z of [-4.9, 4.9]) for (const x of [-12, -4, 4]) b.add(G.box(), '#f08a1c', M(x, 6.6, z, 3, 0.9, 0.9));
    lights.push([12, 12.4, 0, '#ffffff', 3.2], [-12, 15.5, 0, '#ffffff', 3], [5, 10.2, -4.4, '#ff2a20', 3], [5, 10.2, 4.4, '#2aff5a', 3]);
  }
  const mesh = b.build(SHIP_MAT, false);
  mesh.receiveShadow = false;
  return { mesh, lights };
}
/**
 * Пути кораблей в бухте: от a до b по прямой (tools: проверено по рельефу — до берега не меньше 30 м). Первый — проливом
 * между бухтой и дальними островами, в полукилометре от причала; второй — восточнее, между большим островом и Длинным;
 * третий — далеко за грядой на севере, в просветах между островками.
 */
const ROUTES = {
  bay: [
    [-1500, -470, 1500, -610],
    [900, 700, 900, -1300],
    [-1500, -1180, 1500, -1180]
  ]
};
/** Где корабли стоят при входе в игру (доля пути): там, откуда их сразу видно с причала и с базы. */
const START_U = {
  bay: [
    [0.68, 0.8],
    [0.35, 0.5]
  ]
};
/** Дальнее — не в полную силу тумана: в ясный день корабли и домики на том берегу видны, хоть и в дымке. */
function thinFog(mat, k, key) {
  mat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <fog_fragment>',
      `#ifdef USE_FOG
  #ifdef FOG_EXP2
    float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
  #else
    float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
  #endif
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor * ${k.toFixed(2)} );
#endif`
    );
  };
  mat.customProgramCacheKey = () => key;
  return mat;
}
class Ships {
  constructor(scene, r) {
    this.r = r;
    this.routes = ROUTES[LOC_ID] || [];
    this.list = [];
    const kinds = ['cargo', 'tanker', 'ferry'];
    let nl = 0;
    const built = kinds.map((k) => {
      const s = shipGeometry(k, r);
      nl += s.lights.length;
      return s;
    });
    this.lights = new Lights(scene, nl, 'vista-shiplights');
    for (const s of built) {
      s.mesh.name = 'vista-ship';
      s.mesh.visible = false;
      scene.add(s.mesh);
      const first = this.lights.n;
      for (const l of s.lights) this.lights.add(0, 0, 0, l[3], l[4], 0, 0.15 + r() * 0.15);
      this.list.push({
        mesh: s.mesh,
        local: s.lights,
        first,
        route: -1,
        s: 0,
        speed: 5 + r() * 3,
        wait: r() * 40,
        ph: r() * TAU
      });
    }
    this.lights.done(true);
    // первые два — уже в пути и видны сразу (с причала и с базы), третий выйдет позже
    const su = START_U[LOC_ID];
    for (let i = 0; i < Math.min(2, this.list.length); i++) this.go(this.list[i], su ? lerp(su[i][0], su[i][1], r()) : 0.2 + r() * 0.6, su ? i : -1);
  }
  go(sh, u = 0, want = -1) {
    const free = this.routes.map((_, i) => i).filter((i) => !this.list.some((q) => q.route === i));
    if (!free.length) return;
    sh.route = free.includes(want) ? want : free[Math.floor(this.r() * free.length)];
    const R = this.routes[sh.route];
    sh.back = this.r() < 0.5;
    sh.len = Math.hypot(R[2] - R[0], R[3] - R[1]);
    sh.s = u * sh.len;
  }
  update(dt, t) {
    const L = this.lights;
    L.U.uNight.value = S.night;
    L.mesh.visible = S.night > 0.08; // днём ходовых огней не видно
    L.U.uVis.value = (1 - 0.85 * S.fog) * (1 - 0.6 * S.rain);
    for (const sh of this.list) {
      if (sh.route < 0) {
        sh.mesh.visible = false;
        for (let i = 0; i < sh.local.length; i++) L.k[sh.first + i] = 0;
        sh.wait -= dt;
        if (sh.wait <= 0) this.go(sh);
        continue;
      }
      sh.s += sh.speed * dt;
      if (sh.s > sh.len) {
        sh.route = -1;
        sh.wait = 30 + this.r() * 90;
        continue;
      }
      const R = this.routes[sh.route];
      const [ax, az, bx, bz] = sh.back ? [R[2], R[3], R[0], R[1]] : R;
      const k = sh.s / sh.len;
      const o = sh.mesh;
      o.visible = true;
      o.position.set(lerp(ax, bx, k), 0.15 * Math.sin(t * 0.5 + sh.ph), lerp(az, bz, k));
      o.rotation.set(0.012 * Math.sin(t * 0.37 + sh.ph), Math.atan2(-(bz - az), bx - ax), 0.008 * Math.sin(t * 0.29 + sh.ph * 2), 'YXZ');
      o.updateMatrixWorld();
      for (let i = 0; i < sh.local.length; i++) {
        const l = sh.local[i];
        _v.set(l[0], l[1], l[2]).applyMatrix4(o.matrixWorld);
        L.set(sh.first + i, _v.x, _v.y, _v.z, 1);
      }
    }
    L.touch();
  }
}

// ── деревни на дальних островах ──
/** Домик: стены 1×1×1 (низ на y = 0) и двускатная крыша; цвет стен и черепицы — в вершинах, оттенок — у копии. */
function houseGeometry() {
  const b = new Batch();
  b.add(G.box(), '#f3efe6', M(0, 0.5, 0, 1, 1, 1));
  b.add(G.box(), '#2a2622', M(0.5, 0.42, 0.12, 0.02, 0.26, 0.2)); // окно к морю
  b.add(G.box(), '#2a2622', M(0.5, 0.42, -0.24, 0.02, 0.26, 0.2));
  // крыша: треугольная призма вдоль Z
  b.add(G.cyl(3), '#b5523a', M(0, 1.18, 0, 1.25, 1.08, 0.82, -Math.PI / 2, 0, 0));
  return b.build(new THREE.MeshLambertMaterial({ vertexColors: true }), false).geometry;
}
const VILLAGES = { twin: 34, long: 24, crag: 10 };
class Villages {
  constructor(scene, r) {
    const spots = [];
    for (const I of FAR_ISLES) {
      const want = VILLAGES[I.id];
      if (!want) continue;
      // к бухте обращённый берег: точки вдоль него, на высоте 1,5–11 м, где склон пологий
      const face = Math.atan2(-I.z, -I.x);
      const cand = [];
      for (let a = face - 0.8; a <= face + 0.8; a += 0.02)
        for (let f = 0.25; f <= 1.15; f += 0.035) {
          const x = I.x + Math.cos(a) * I.R * f;
          const z = I.z + Math.sin(a) * I.R * f;
          const h = farH(x, z);
          if (h < 1.2 || h > 16) continue;
          const sl = Math.max(Math.abs(farH(x + 3, z) - farH(x - 3, z)), Math.abs(farH(x, z + 3) - farH(x, z - 3)));
          if (sl > 3.2) continue;
          cand.push({ x, z, h, w: h + r() * 6 });
        }
      cand.sort((p, q) => p.w - q.w);
      const got = [];
      for (const c of cand) {
        if (got.length >= want) break;
        if (got.some((g) => Math.hypot(g.x - c.x, g.z - c.z) < 8.5)) continue;
        got.push(c);
      }
      for (const g of got) spots.push({ ...g, ry: Math.atan2(-(0 - g.z), 0 - g.x) });
    }
    this.n = spots.length;
    this.houses = null;
    this.lights = null;
    if (!spots.length) return;
    const geo = houseGeometry();
    const mesh = new THREE.InstancedMesh(geo, thinFog(new THREE.MeshLambertMaterial({ vertexColors: true }), 0.75, 'vistahouse1'), spots.length);
    const TINT = ['#ffffff', '#fff4dc', '#ffe9e0', '#e9f2ff', '#fff9c8', '#f4fff0'];
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const L = (this.lights = new Lights(scene, spots.length * 3, 'vista-village'));
    spots.forEach((p, i) => {
      const w = 5 + r() * 3.5;
      const d = 5 + r() * 2.5;
      const hh = 3.4 + r() * 2.6;
      // стоит на земле: низ чуть ниже точки (склон)
      const y = p.h - 0.6;
      q.setFromAxisAngle(_v.set(0, 1, 0), p.ry);
      m.compose(_v2.set(p.x, y, p.z), q, new THREE.Vector3(d, hh, w));
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, _c.set(TINT[Math.floor(r() * TINT.length)]));
      // окна к морю: одно-два, у каждого свой час, когда в нём зажгут свет
      const fx = Math.cos(p.ry);
      const fz = -Math.sin(p.ry);
      const nw = r() < 0.6 ? 2 : 1;
      for (let k = 0; k < nw; k++) {
        const lat = (k - (nw - 1) / 2) * w * 0.35;
        L.add(
          p.x + fx * (d / 2 + 0.2) - fz * lat,
          y + hh * 0.45,
          p.z + fz * (d / 2 + 0.2) + fx * lat,
          r() < 0.75 ? '#ffc070' : '#ffe0a8',
          4.6 + r() * 1.6,
          0.8 + r() * 0.5,
          0.1 + r() * 0.6
        );
      }
      // фонари у воды — у каждого третьего дома
      if (i % 3 === 0) L.add(p.x + fx * (d + 2.5), y + 4.2, p.z + fz * (d + 2.5), '#ffe6b8', 5.4, 1.1, 0.08 + r() * 0.1);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.name = 'vista-houses';
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    scene.add(mesh);
    this.houses = mesh;
    L.done();
  }
  update() {
    if (!this.lights) return;
    this.lights.U.uNight.value = S.night;
    this.lights.U.uVis.value = (1 - 0.85 * S.fog) * (1 - 0.6 * S.rain);
    this.lights.mesh.visible = S.night > 0.08;
  }
}

// ── стаи на заре ──
function birdGeometry() {
  // носом к +X: тело, шея с головой и два крыла; aWing — насколько вершина на крыле (у тела 0, у кончика 1)
  const P = [];
  const W = [];
  const tri = (a, b, c, wa, wb, wc) => {
    P.push(...a, ...b, ...c);
    W.push(wa, wb, wc);
  };
  // тело — ромб сверху и снизу
  tri([0.45, 0, 0], [-0.35, 0, 0.08], [-0.35, 0, -0.08], 0, 0, 0);
  tri([0.45, 0, 0], [-0.35, 0.05, 0], [-0.35, 0, 0.08], 0, 0, 0);
  tri([0.45, 0, 0], [-0.35, 0, -0.08], [-0.35, 0.05, 0], 0, 0, 0);
  tri([-0.35, 0, 0.07], [-0.62, 0, 0], [-0.35, 0, -0.07], 0, 0, 0); // хвост
  for (const s of [-1, 1]) {
    tri([0.16, 0, 0.05 * s], [-0.12, 0, 0.05 * s], [-0.02, 0.0, 0.55 * s], 0, 0, 0.55);
    tri([0.06, 0, 0.5 * s], [-0.12, 0, 0.05 * s], [-0.22, 0, 0.92 * s], 0.5, 0, 1);
    tri([-0.02, 0, 0.55 * s], [-0.12, 0, 0.05 * s], [0.06, 0, 0.5 * s], 0.55, 0, 0.5);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('aWing', new THREE.Float32BufferAttribute(W, 1));
  g.computeVertexNormals();
  return g;
}
class Flocks {
  /** sea — куда от причала открыто море (угол): стаи пролетают над водой, на фоне неба, а не на фоне берега. */
  constructor(scene, r, sea) {
    this.r = r;
    this.sea = sea;
    const N = (this.N = 18);
    const geo = birdGeometry();
    this.ph = new THREE.InstancedBufferAttribute(new Float32Array(N), 1);
    geo.setAttribute('aPh', this.ph);
    const mat = new THREE.MeshBasicMaterial({
      color: '#1b2029',
      side: THREE.DoubleSide
    });
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uT = VIEW.uT;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uT;\nattribute float aWing;\nattribute float aPh;')
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\n{ float fl = sin(uT * 5.2 + aPh); transformed.y += aWing * fl * 0.55 * abs(position.z) * 1.6; }'
        );
    };
    mat.customProgramCacheKey = () => 'vistabird1';
    this.mesh = new THREE.InstancedMesh(geo, mat, N);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.name = 'vista-flock';
    this.mesh.castShadow = false;
    scene.add(this.mesh);
    for (let i = 0; i < N; i++) this.ph.setX(i, r() * TAU);
    this.cur = null;
    this.next = 6;
    this.o = new THREE.Object3D();
  }
  start(t, cam) {
    const r = this.r;
    // летят вдоль берега: поперёк взгляда того, кто смотрит с причала в море, в 120–260 м от него
    const sea = this.sea == null ? r() * TAU : this.sea + (r() - 0.5) * 0.5;
    const a = sea + Math.PI / 2 + (r() < 0.5 ? Math.PI : 0) + (r() - 0.5) * 0.6;
    const D = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const c = cam ? cam.position : _v.set(0, 0, 0);
    const L = 900;
    const mid = _v2.set(c.x + Math.cos(sea) * (120 + r() * 140), 0, c.z + Math.sin(sea) * (120 + r() * 140));
    this.cur = {
      t0: t,
      D,
      L,
      speed: 12 + r() * 5,
      n: 7 + Math.floor(r() * (this.N - 6)),
      P0: new THREE.Vector3(mid.x, 24 + r() * 30, mid.z).addScaledVector(D, -L / 2),
      jit: Array.from({ length: this.N }, () => [r() - 0.5, r() - 0.5, r() - 0.5])
    };
  }
  update(dt, t, cam) {
    const y = S.sunDir.y;
    // заря: солнце у самого горизонта — вечером и утром
    const k = sstep(-0.1, -0.02, y) * (1 - sstep(0.1, 0.22, y)) * (1 - S.storm) * (1 - sstep(0.3, 0.6, S.rain)) * (1 - sstep(0.3, 0.7, S.fog));
    const f = this.cur;
    if (!f) {
      this.mesh.visible = false;
      if (k > 0.3 && t > this.next) this.start(t, cam);
      return;
    }
    const u = t - f.t0;
    const s = u * f.speed;
    if (s > f.L || u < 0) {
      this.cur = null;
      this.next = t + 18 + this.r() * 40;
      return;
    }
    this.mesh.visible = true;
    const o = this.o;
    const yaw = Math.atan2(-f.D.z, f.D.x);
    const side = _v2.set(-f.D.z, 0, f.D.x);
    for (let i = 0; i < this.N; i++) {
      if (i >= f.n) {
        o.scale.setScalar(0);
        o.updateMatrix();
        this.mesh.setMatrixAt(i, o.matrix);
        continue;
      }
      // клин: вожак впереди, остальные по двум сторонам, каждый — чуть позади и сбоку от соседа
      const rank = Math.ceil(i / 2);
      const sd = i % 2 ? 1 : -1;
      const j = f.jit[i];
      o.position
        .copy(f.P0)
        .addScaledVector(f.D, s - rank * 2.6 + j[0] * 0.8)
        .addScaledVector(side, sd * rank * 2.2 + j[1] * 0.6);
      o.position.y += Math.sin(t * 0.9 + i) * 0.35 + j[2] * 1.2 + rank * 0.15;
      o.rotation.set(0, yaw, Math.sin(t * 0.7 + i) * 0.06);
      o.scale.setScalar(1.15);
      o.updateMatrix();
      this.mesh.setMatrixAt(i, o.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    // силуэты на фоне зари — тёмные, чуть подсвеченные небом
    this.mesh.material.color.copy(S.zen).lerp(S.hor, 0.5).multiplyScalar(0.22);
  }
}

// ── стена дождя под дальней тучей ──
const WALL_V = /* glsl */ `
attribute float aId;
uniform vec4 uC[3];
uniform float uK[3];
uniform vec3 uCam;
varying vec2 vUv;
varying float vK, vId;
void main() {
  int i = int(aId + 0.5);
  vec4 c = uC[i];
  vec2 to = normalize(vec2(c.x - uCam.x, c.y - uCam.z));
  vec2 rt = vec2(-to.y, to.x);
  vec3 p = vec3(c.x + rt.x * position.x * 2.0 * c.z, position.y * c.w - 3.0, c.y + rt.y * position.x * 2.0 * c.z);
  vUv = vec2(position.x + 0.5, position.y);
  vK = uK[i];
  vId = aId;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const WALL_F = /* glsl */ `
uniform vec3 uCol;
uniform float uT, uSlant;
varying vec2 vUv;
varying float vK, vId;
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), f.x), f.y); }
void main() {
  float u = vUv.x;
  float v = vUv.y;
  // рваные края, плотные и редкие полосы ливня, тонкие косые струи; к туче стена растворяется, у воды — дымка
  float e = n2(vec2(v * 3.0 + vId * 7.0, uT * 0.02)) * 0.3;
  float side = smoothstep(0.0, 0.2 + e, u) * (1.0 - smoothstep(0.8 - e, 1.0, u));
  float cols = 0.45 + 0.55 * n2(vec2(u * 7.0 + vId * 3.1 + v * uSlant * 1.5, uT * 0.025));
  float st = 0.82 + 0.18 * n2(vec2(u * 160.0 + v * uSlant * 30.0, v * 2.5 + uT * 0.7));
  float vert = smoothstep(0.0, 0.04, v) * (1.0 - smoothstep(0.42, 0.97, v)) * (1.15 - 0.45 * v);
  float a = min(0.9, side * cols * st * vert * vK);
  if (a < 0.004) discard;
  gl_FragColor = vec4(uCol, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
/**
 * Углы (в порядке возрастания), под которыми от причала видно низ далёкой стены: ни остров, ни свой берег не поднимаются
 * над горизонтом больше чем на два с половиной градуса.
 */
let OPEN = null;
function openSides() {
  const out = [];
  const x0 = SPAWN.x;
  const z0 = SPAWN.z;
  for (let a = -Math.PI; a < Math.PI; a += 0.05) {
    let top = -1;
    for (let d = 40; d <= 1200 && top < 0.045; d += 20) {
      const x = x0 + Math.cos(a) * d;
      const z = z0 + Math.sin(a) * d;
      top = Math.max(top, (Math.max(groundH(x, z), HAS.farIsles ? farH(x, z) : -99) - 2) / d);
    }
    if (top < 0.045) out.push(a);
  }
  // самая длинная открытая дуга: стены ходят только по ней
  let best = [];
  let cur = [];
  for (let i = 0; i < out.length; i++) {
    if (cur.length && out[i] - cur[cur.length - 1] > 0.051) cur = [];
    cur.push(out[i]);
    if (cur.length > best.length) best = cur.slice();
  }
  return best;
}
class RainWall {
  constructor(scene, r) {
    this.r = r;
    const P = [];
    const I = [];
    const A = [];
    for (let k = 0; k < 3; k++) {
      const b = P.length / 3;
      P.push(-0.5, 0, 0, 0.5, 0, 0, -0.5, 1, 0, 0.5, 1, 0);
      A.push(k, k, k, k);
      I.push(b, b + 1, b + 2, b + 2, b + 1, b + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('aId', new THREE.Float32BufferAttribute(A, 1));
    g.setIndex(I);
    this.U = {
      uC: {
        value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()]
      },
      uK: { value: [0, 0, 0] },
      uCam: { value: new THREE.Vector3() },
      uCol: { value: new THREE.Color() },
      uT: VIEW.uT,
      uSlant: { value: 0.2 }
    };
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.U,
        vertexShader: WALL_V,
        fragmentShader: WALL_F,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        fog: false
      })
    );
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = -4; // после облаков: стена под тучей
    this.mesh.name = 'vista-rainwall';
    scene.add(this.mesh);
    // Где стоят ливни: там, куда от причала видно море до самого горизонта (берег не заслоняет), у каждого свой ход
    // по кругу — их несёт ветер, но из открытой стороны они не уходят.
    const open = OPEN || (OPEN = openSides());
    // у краёв дуги — запас: стена шириной в сотни метров не должна прятаться за мысом
    this.span = open.length > 6 ? [open[0] + 0.12, open[open.length - 1] - 0.12] : [0, TAU];
    this.walls = [0, 1, 2].map((k) => ({
      a: lerp(this.span[0], this.span[1], r()),
      d: 1150 + r() * 350,
      w: 130 + r() * 110,
      h: 210 + r() * 70,
      v: (r() - 0.5) * 0.0016,
      k: 0.55 + 0.45 * r(),
      on: k === 0 ? 0.3 : 0.65 + 0.3 * r()
    }));
  }
  update(dt, t, cam) {
    // в пасмурную погоду — ливни вдали; в тумане и под собственным дождём их не видно
    const base = sstep(0.32, 0.65, S.cover) * (1 - sstep(0.25, 0.65, S.fog)) * (1 - 0.7 * sstep(0.3, 0.8, S.rain));
    this.mesh.visible = base > 0.01;
    if (!this.mesh.visible) return;
    const U = this.U;
    const c = cam ? cam.position : _v.set(0, 0, 0);
    U.uCam.value.copy(c);
    this.walls.forEach((w, i) => {
      w.a += w.v * dt;
      if (w.a < this.span[0] || w.a > this.span[1]) w.v = -w.v;
      const x = Math.cos(w.a) * w.d;
      const z = Math.sin(w.a) * w.d;
      U.uC.value[i].set(x, z, w.w, w.h);
      // гроза — ливни все и гуще; просто пасмурно — один-два
      U.uK.value[i] = base * w.k * 0.95 * sstep(w.on - 0.15, w.on + 0.1, S.cover + 0.35 * S.storm);
    });
    U.uCol.value.copy(S.fogC).multiplyScalar(0.24).lerp(S.zen, 0.06);
    U.uSlant.value = 0.15 + 0.5 * S.wind;
  }
}

/** Всё дальнее вместе: World строит один раз и зовёт sky() из setClock и update() каждый кадр. */
export class Vista {
  constructor(scene) {
    const r = rng(48048);
    this.plane = new Plane(scene, r);
    const open = OPEN || (OPEN = openSides());
    this.flocks = new Flocks(scene, r, open.length > 6 ? (open[0] + open[open.length - 1]) / 2 : null);
    this.rain = new RainWall(scene, r);
    const sea = HAS.sea && LOC_ID in ROUTES;
    this.ships = sea ? new Ships(scene, r) : null;
    this.villages = HAS.farIsles ? new Villages(scene, r) : null;
  }
  /** Высота кадра в точках: от неё размер дальних огней. */
  set viewH(h) {
    if (h > 0) VIEW.uH.value = h;
  }
  /** k — краски неба этого часа (World.setClock), W — погода { cover, rain, fog, wind, storm }, fogK — туман с дымкой. */
  sky(sunDir, night, W, fogK, k) {
    S.sunDir.copy(sunDir);
    S.night = night;
    S.cover = W.cover || 0;
    S.rain = W.rain || 0;
    S.fog = fogK || 0;
    S.storm = W.storm || 0;
    S.wind = W.wind || 0;
    S.fogC.copy(k.fog);
    S.hor.copy(k.hor);
    S.zen.copy(k.zen);
    S.sun.copy(k.sun);
    S.cloud.copy(k.cloud);
  }
  update(dt, t, camera) {
    VIEW.uT.value = t;
    this.t = t;
    this.cam = camera;
    this.plane.update(dt, t, camera);
    this.flocks.update(dt, t, camera);
    this.rain.update(dt, t, camera);
    if (this.ships) this.ships.update(dt, t);
    if (this.villages) this.villages.update();
  }
  /** Для проверок и снимков: что сейчас видно вдали. */
  state() {
    return {
      plane: !!this.plane.fly,
      trail: this.plane.trail.visible,
      flock: !!this.flocks.cur,
      rain: this.rain.mesh.visible,
      ships: this.ships ? this.ships.list.filter((s) => s.route >= 0).length : 0,
      houses: this.villages ? this.villages.n : 0
    };
  }
  /** Для снимков: самолёт прямо сейчас (u0 — какая доля пути уже пройдена), стая — сейчас. */
  show(what, u0 = 0.5, course = null) {
    if (what === 'plane') this.plane.start(this.t || 0, this.cam, u0, course);
    if (what === 'flock') this.flocks.start(this.t || 0, this.cam);
  }
}
