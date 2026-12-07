// Ночь свечения (этап 63, shared/events.js: glowAt). Планктон поднялся: прибой, пена у борта, след лодки и всплески
// горят бирюзой (это — в шейдерах воды и следа: uGlow, uBio), а по тёмной воде вокруг то тут, то там вспыхивают и
// гаснут искры — это слой точек здесь. Точки лежат на воде (та же волна, что у воды: waterAt) в квадрате вокруг
// камеры, привязанном к миру: идёшь — узор не едет вместе с тобой. Где мель или суша — искр нет.
import * as THREE from 'three';
import { WATER_AT_GLSL } from './water.js';

const N = 7000; // искр в квадрате
const S = 110; // сторона квадрата, м

const VERT = /* glsl */ `
${WATER_AT_GLSL}
uniform float uGlow;
uniform vec2 uCam;
attribute vec2 aP;    // место в квадрате (0…1)
attribute vec2 aRate; // как часто вспыхивает и фаза
varying float vK;
void main() {
  vec2 q = uCam + (fract(aP - uCam / ${S.toFixed(1)}) - 0.5) * ${S.toFixed(1)};
  // вода глубже двух-трёх пядей (на самой кромке искр нет — там светится прибой)
  float wet = smoothstep(0.05, 0.14, depthAt(q)) * smoothstep(0.05, 0.4, landAt(q));
  // вспышка раз в несколько секунд, у каждой искры — своя пора; между вспышками — еле заметная точка
  float ph = uTime * aRate.x + aRate.y * 6.2832;
  float flash = pow(max(0.0, sin(ph)), 14.0) + 0.3 * pow(max(0.0, sin(ph * 0.5 + 1.3)), 40.0) + 0.05;
  float d = distance(q, uCam);
  vK = flash * wet * uGlow * (1.0 - smoothstep(${(S * 0.3).toFixed(1)}, ${(S * 0.5).toFixed(1)}, d));
  vec4 mv = viewMatrix * vec4(q.x, waterAt(q) + 0.03, q.y, 1.0);
  // искра — сантиметров десять; вдали не меньше полутора точек экрана, иначе мерцала бы
  gl_PointSize = vK > 0.003 ? clamp(0.14 * projectionMatrix[1][1] * 420.0 / max(-mv.z, 0.5), 1.5, 10.0) : 0.0;
  gl_Position = projectionMatrix * mv;
}`;
const FRAG = /* glsl */ `
varying float vK;
void main() {
  vec2 c = gl_PointCoord * 2.0 - 1.0;
  float r = dot(c, c);
  if (r > 1.0 || vK < 0.003) discard;
  float a = (1.0 - r) * (1.0 - r);
  gl_FragColor = vec4(vec3(0.3, 1.0, 0.86) * vK * a * 2.4, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class GlowSparks {
  /** wU — униформы воды (высота волн, карты глубин): общие с ней. */
  constructor(scene, wU) {
    const g = new THREE.BufferGeometry();
    const P = new Float32Array(N * 2);
    const R = new Float32Array(N * 2);
    // раскладка без «комков»: решётка с дрожанием
    const side = Math.ceil(Math.sqrt(N));
    for (let i = 0; i < N; i++) {
      const gx = i % side;
      const gz = Math.floor(i / side);
      const h1 = Math.sin(i * 12.9898) * 43758.5453;
      const h2 = Math.sin(i * 78.233) * 12345.6789;
      const h3 = Math.sin(i * 39.425) * 24634.6345;
      P[i * 2] = (gx + (h1 - Math.floor(h1))) / side;
      P[i * 2 + 1] = (gz + (h2 - Math.floor(h2))) / side;
      R[i * 2] = 0.35 + 0.5 * (h3 - Math.floor(h3));
      R[i * 2 + 1] = h1 - Math.floor(h1);
    }
    // три точки на искру не нужны: рисуем точками, позиция — в шейдере
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    g.setAttribute('aP', new THREE.BufferAttribute(P, 2));
    g.setAttribute('aRate', new THREE.BufferAttribute(R, 2));
    this.U = { uGlow: { value: 0 }, uCam: { value: new THREE.Vector2() } };
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: wU.uTime, uSwell: wU.uSwell, uChop: wU.uChop, uSwashA: wU.uSwashA, uCalm: wU.uCalm, uDepth: wU.uDepth, uDepthFar: wU.uDepthFar, uBounds: wU.uBounds, uBoundsFar: wU.uBoundsFar,
        ...this.U
      },
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const m = (this.mesh = new THREE.Points(g, mat));
    m.frustumCulled = false;
    m.renderOrder = 4; // поверх воды и следа
    m.layers.set(1); // в отражении воды искр нет
    m.name = 'glow-sparks';
    m.visible = false;
    scene.add(m);
  }
  /** k — сила свечения (0 — не видно), cam — камера. */
  update(k, cam) {
    this.U.uGlow.value = k;
    this.mesh.visible = k > 0.01;
    if (this.mesh.visible) this.U.uCam.value.set(cam.position.x, cam.position.z);
  }
}
