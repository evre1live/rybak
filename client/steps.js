// Следы на мокром песке (этап 45): у самой воды и в дождь каждый шаг героя оставляет отпечаток подошвы. Следы
// темнее песка, с мокрым отблеском по краю; за полминуты они расплываются и пропадают (у воды — быстрее: их
// заливает накат). Все следы — одна сетка из копий (96 штук по кругу), поэтому сотня шагов стоит один вызов
// отрисовки.
import * as THREE from 'three';

const N = 96;
const LIFE = 32; // секунд живёт след

function soleTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, 64, 128);
  // подошва: носок и каблук, края мягкие
  const blob = (x, y, rx, ry, a) => {
    const gr = g.createRadialGradient(x, y, 0, x, y, Math.max(rx, ry));
    gr.addColorStop(0, `rgba(255,255,255,${a})`);
    gr.addColorStop(0.7, `rgba(255,255,255,${a * 0.85})`);
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.save();
    g.translate(x, y);
    g.scale(rx / Math.max(rx, ry), ry / Math.max(rx, ry));
    g.translate(-x, -y);
    g.fillStyle = gr;
    g.beginPath();
    g.arc(x, y, Math.max(rx, ry), 0, Math.PI * 2);
    g.fill();
    g.restore();
  };
  blob(32, 40, 22, 34, 1); // носок
  blob(32, 98, 17, 22, 0.95); // каблук
  // рисунок протектора: несколько поперечных полос светлее
  g.globalCompositeOperation = 'destination-out';
  g.fillStyle = 'rgba(0,0,0,0.35)';
  for (let y = 16; y < 120; y += 9) g.fillRect(8, y, 48, 3);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

const VERT = /* glsl */ `
attribute float aT;
attribute float aWet;
uniform float uNow;
varying vec2 vUv;
varying float vA;
#include <fog_pars_vertex>
void main() {
  vUv = uv;
  float age = uNow - aT;
  // (края smoothstep — только по возрастанию: обратный порядок в GLSL не определён)
  vA = (aT < -1.0 ? 0.0 : 1.0) * (1.0 - smoothstep(${(LIFE * 0.45).toFixed(1)}, ${LIFE.toFixed(1)}, age)) * smoothstep(0.0, 0.25, age) * aWet;
  vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  // на 3 см ближе к камере: земля нарисована сеткой с шагом в полтора метра и местами чуть выше настоящей высоты
  mvPosition.xyz *= 1.0 - 0.03 / max(length(mvPosition.xyz), 0.1);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const FRAG = /* glsl */ `
uniform sampler2D uSole;
uniform vec3 uCol;
varying vec2 vUv;
varying float vA;
#include <fog_pars_fragment>
void main() {
  float m = texture2D(uSole, vUv).r;
  float a = m * vA;
  if (a < 0.01) discard;
  // вдавленный след темнее; по краю — мокрый отблеск
  float rim = smoothstep(0.15, 0.45, m) * (1.0 - smoothstep(0.45, 0.85, m));
  gl_FragColor = vec4(uCol + rim * 0.12, a * 0.78);
  #include <fog_fragment>
}`;

export class Footprints {
  /** hAt(x, z) — высота земли (terrain.js: groundH). */
  constructor(scene, hAt) {
    this.hAt = hAt;
    const geo = new THREE.PlaneGeometry(0.15, 0.32);
    geo.rotateX(-Math.PI / 2);
    this.aT = new THREE.InstancedBufferAttribute(new Float32Array(N).fill(-1e4), 1);
    this.aWet = new THREE.InstancedBufferAttribute(new Float32Array(N), 1);
    this.aT.setUsage(THREE.DynamicDrawUsage);
    this.aWet.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aT', this.aT);
    geo.setAttribute('aWet', this.aWet);
    this.u = {
      uNow: { value: 0 },
      uSole: { value: soleTexture() },
      uCol: { value: new THREE.Color(0.085, 0.066, 0.045) }, // в линейных долях: тёмный мокрый песок
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog)
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.u,
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide, // левая подошва зеркальная — у неё обратный обход
      fog: true,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, N);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    const m = new THREE.Matrix4();
    for (let i = 0; i < N; i++) this.mesh.setMatrixAt(i, m.makeScale(0, 0, 0));
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(this.mesh);
    this.i = 0;
    this.now = 0;
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._p = new THREE.Vector3();
    this._s = new THREE.Vector3(1, 1, 1);
    this._e = new THREE.Euler();
  }
  /** Шаг: где ступня (x, z), на какой высоте земля (y), куда смотрит герой (yaw), левая ли нога, насколько мокро (0…1). */
  add(x, y, z, yaw, left, wet) {
    if (wet < 0.05) return;
    const i = this.i;
    this.i = (i + 1) % N;
    // ступня — в стороне от середины шага
    const side = left ? -0.11 : 0.11; // вправо от взгляда — (cos yaw, −sin yaw)
    const px = x + Math.cos(yaw) * side;
    const pz = z - Math.sin(yaw) * side;
    this._q.setFromEuler(this._e.set(0, yaw + (left ? 0.06 : -0.06), 0));
    // высота — по самой высокой точке под подошвой (носок, пятка, края): иначе на бугорке след уходит под землю
    if (this.hAt) {
      const c = Math.cos(yaw);
      const s = Math.sin(yaw);
      for (const [f, r] of [[0.16, 0], [-0.16, 0], [0, 0.075], [0, -0.075]]) y = Math.max(y, this.hAt(px - s * f + c * r, pz - c * f - s * r));
    }
    this._p.set(px, y + 0.02, pz);
    this._s.set(left ? -1 : 1, 1, 1); // левая подошва — зеркальная
    this._m.compose(this._p, this._q, this._s);
    this.mesh.setMatrixAt(i, this._m);
    this.aT.setX(i, this.now);
    this.aWet.setX(i, Math.min(1, wet));
    this.mesh.instanceMatrix.needsUpdate = true;
    this.aT.needsUpdate = true;
    this.aWet.needsUpdate = true;
  }
  update(t) {
    this.now = t;
    this.u.uNow.value = t;
  }
}
