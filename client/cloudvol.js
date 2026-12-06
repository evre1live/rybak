// Объёмные облака «Кино» (этап 49). Облака — слой воздуха на высоте 280–1100 м: луч из глаза проходит его по
// сорок шагов, на каждом — плотность облака из трёхмерного шума (общий рисунок + мелкие клубы по краям) и свет
// солнца, дошедший до этой точки сквозь само облако (пять шагов к солнцу). Солнечный бок светлый, тень и днище —
// цвета неба, тонкий край светится против солнца; в грозу облака выше, плотнее и темнее, молния подсвечивает их
// изнутри. Считается в четверть кадра; в кадр ложится только на небо (там, где глубина — «бесконечность»), перед
// сглаживанием во времени: оно же и гасит зерно от редких шагов.
import * as THREE from 'three';
import { rng } from './util.js';

/**
 * Периодический трёхмерный шум N³ (повторяется на краях): R — общий рисунок облаков (сглаженный шум, «изъеденный»
 * ячейками Уорли), G, B, A — ячейки Уорли трёх размеров (мелкие клубы и кромки). Считается один раз, ~0,1–0,3 с.
 */
export function cloudNoise(N = 64) {
  const wrap = (i, n) => ((i % n) + n) % n;
  const worley = (cells, seed) => {
    const r = rng(seed);
    const pts = new Float32Array(cells * cells * cells * 3).map(() => r());
    return (x, y, z) => {
      const fx = x * cells;
      const fy = y * cells;
      const fz = z * cells;
      const ix = Math.floor(fx);
      const iy = Math.floor(fy);
      const iz = Math.floor(fz);
      let best = 9;
      for (let dz = -1; dz <= 1; dz++)
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const k = ((wrap(iz + dz, cells) * cells + wrap(iy + dy, cells)) * cells + wrap(ix + dx, cells)) * 3;
            const ex = ix + dx + pts[k] - fx;
            const ey = iy + dy + pts[k + 1] - fy;
            const ez = iz + dz + pts[k + 2] - fz;
            const d = ex * ex + ey * ey + ez * ez;
            if (d < best) best = d;
          }
      return Math.min(1, Math.sqrt(best));
    };
  };
  const value = (per, seed) => {
    const r = rng(seed);
    const g = new Float32Array(per * per * per).map(() => r());
    const at = (x, y, z) => g[(wrap(z, per) * per + wrap(y, per)) * per + wrap(x, per)];
    const s = (t) => t * t * (3 - 2 * t);
    return (x, y, z) => {
      const fx = x * per;
      const fy = y * per;
      const fz = z * per;
      const ix = Math.floor(fx);
      const iy = Math.floor(fy);
      const iz = Math.floor(fz);
      const u = s(fx - ix);
      const v = s(fy - iy);
      const w = s(fz - iz);
      const l = (a, b, t) => a + (b - a) * t;
      return l(
        l(l(at(ix, iy, iz), at(ix + 1, iy, iz), u), l(at(ix, iy + 1, iz), at(ix + 1, iy + 1, iz), u), v),
        l(l(at(ix, iy, iz + 1), at(ix + 1, iy, iz + 1), u), l(at(ix, iy + 1, iz + 1), at(ix + 1, iy + 1, iz + 1), u), v),
        w
      );
    };
  };
  const v1 = value(4, 11);
  const v2 = value(8, 12);
  const v3 = value(16, 13);
  const w1 = worley(4, 21);
  const w2 = worley(8, 22);
  const w3 = worley(16, 23);
  const data = new Uint8Array(N * N * N * 4);
  const base = new Float32Array(N * N * N);
  const c = (x) => Math.max(0, Math.min(1, x));
  for (let z = 0; z < N; z++)
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const u = (x + 0.5) / N;
        const v = (y + 0.5) / N;
        const w = (z + 0.5) / N;
        const a = 1 - w1(u, v, w);
        const b = 1 - w2(u, v, w);
        const d = 1 - w3(u, v, w);
        const fbm = v1(u, v, w) * 0.55 + v2(u, v, w) * 0.3 + v3(u, v, w) * 0.15;
        const wf = a * 0.625 + b * 0.25 + d * 0.125;
        // «перлин — уорли»: сглаженный шум, у которого ячейки Уорли съели низины, — округлые клубы
        const j = (z * N + y) * N + x;
        base[j] = (fbm + 1 - wf) / (2 - wf);
        data[j * 4 + 1] = 255 * a;
        data[j * 4 + 2] = 255 * b;
        data[j * 4 + 3] = 255 * d;
      }
  // общий рисунок растягиваем на весь размах 0…1 (по 1-й и 99-й долям): укрытие неба тогда читается прямо — при
  // укрытии 0,4 облака занимают около 40 % объёма
  const sorted = Float32Array.from(base).sort();
  const lo = sorted[Math.floor(sorted.length * 0.01)];
  const hi = sorted[Math.floor(sorted.length * 0.99)];
  for (let j = 0; j < base.length; j++) data[j * 4] = 255 * c((base[j] - lo) / Math.max(1e-4, hi - lo));
  const t = new THREE.Data3DTexture(data, N, N, N);
  t.format = THREE.RGBAFormat;
  t.type = THREE.UnsignedByteType;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
// Плотность облака в точке мира p (h — доля высоты в слое): общая у прохода облаков и у карты их теней.
// uK: укрытие неба 0…1, гроза 0…1, время (с), сила солнца
const DENS = `const float HB = 280.0; const float HT = 1100.0;
  float remap(float v, float a, float b){ return clamp((v - a) / max(b - a, 1e-4), 0.0, 1.0); }
  float dens(vec3 p, float h, bool fine){
    if (h <= 0.0 || h >= 1.0) return 0.0;
    vec3 wind = vec3(uK.z * 4.0, 0.0, uK.z * 1.6);
    vec3 q = (p + wind) / 2600.0;
    float cov = clamp(uK.x * 0.85 + 0.16 + 0.22 * (texture(tNoise, (p + wind * 0.5) / 11000.0 + 0.37).r - 0.5), 0.0, 1.0);
    float base = texture(tNoise, q).r;
    // по высоте: ровное днище, округлая макушка; в грозу облака растут выше
    float top = mix(0.55, 1.0, uK.y);
    float prof = smoothstep(0.0, 0.07, h) * smoothstep(top, top * 0.45, h);
    float d = remap(base * prof, 1.0 - cov, min(1.0, 1.32 - cov)); // плотная середина, чёткий край
    if (d <= 0.0 || !fine) return d;
    vec4 n = texture(tNoise, (p + wind * 1.6) / 540.0);
    float det = n.g * 0.6 + n.b * 0.28 + n.a * 0.12;
    return remap(d, det * mix(0.55, 0.3, h), 1.0); // мелкие клубы съедают края: снизу сильнее
  }`;
// Проход облаков (четверть кадра в «Кино», шестая доля на «Высокой»): RGB — свет облака на луче, A — сколько неба за ним видно.
export const CLOUDS = `precision highp sampler3D;
  uniform sampler3D tNoise; uniform vec3 uCamPos, uCamR, uCamU, uCamF; uniform vec2 uTan;
  uniform vec3 uSunDir, uSunCol, uZen, uHor; uniform vec4 uK; uniform vec4 uK2; varying vec2 vUv;
  // uK2: молния, туман, сдвиг шагов (этот кадр), ночь
  float hg(float c, float g){ float g2 = g * g; return (1.0 - g2) / pow(1.0 + g2 - 2.0 * g * c, 1.5); }
  ${DENS}
  void main(){
    vec2 n = vUv * 2.0 - 1.0;
    vec3 rd = normalize(uCamF + n.x * uTan.x * uCamR + n.y * uTan.y * uCamU);
    if (rd.y < 0.012 || uK2.y > 0.98) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
    float t0 = (HB - uCamPos.y) / rd.y;
    float t1 = min((HT - uCamPos.y) / rd.y, t0 + 4200.0);
    const int N = 40;
    float dt = (t1 - t0) / float(N);
    float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))) + uK2.z);
    float mu = dot(rd, uSunDir);
    float ph = mix(hg(mu, 0.62), hg(mu, -0.2), 0.35) * 0.5 + 0.12;
    float sig = mix(0.013, 0.02, uK.y);
    float deck = smoothstep(0.45, 0.95, uK.x); // небо затянуто сплошь
    float T = 1.0; vec3 C = vec3(0.0);
    for (int i = 0; i < N; i++) {
      float t = t0 + (float(i) + j) * dt;
      vec3 p = uCamPos + rd * t;
      float h = (p.y - HB) / (HT - HB);
      float d = dens(p, h, true) * sig;
      if (d < 1e-5) continue;
      // свет солнца, дошедший сквозь облако: пять шагов к солнцу, всё длиннее
      float dl = 0.0;
      for (int k = 1; k <= 5; k++) {
        float s = float(k * k) * 28.0;
        vec3 q = p + uSunDir * s;
        dl += dens(q, (q.y - HB) / (HT - HB), false) * float(2 * k - 1) * 28.0;
      }
      // прямой свет гаснет по закону Бугера; рассеянный внутри облака (приближение «октавами») уходит глубже и почти
      // во все стороны — без него облако тёмное, как дым, с ним — белое на солнце и светлое в тени
      // Под сплошной пеленой (пасмурно, гроза) свет сверху съедает весь её слой, а не пять шагов к солнцу: там
      // рассеянного внутри света почти нет, облака серые и тёмные снизу.
      float x = dl * sig * 1.6;
      float msK = (1.0 - deck * 0.8) * (1.0 - uK.y * 0.9);
      float sunT = exp(-x) * ph + msK * (0.5 * exp(-x * 0.5) + 0.25 * exp(-x * 0.25)) * (0.25 + 0.5 * ph);
      float powder = 1.0 - exp(-d * 260.0);
      vec3 sun = uSunCol * uK.w * 1.35 * sunT * (0.35 + 0.65 * powder);
      vec3 amb = mix(mix(uHor * 0.8, uZen + 0.18, h) * (0.6 + 0.4 * h), mix(uHor * 0.62, uZen * 1.1 + 0.1, h) * (0.45 + 0.55 * h), deck) * mix(1.0, 0.55, uK.y);
      vec3 S = sun + amb + vec3(0.8, 0.86, 1.0) * uK2.x * 2.5;
      float Te = exp(-d * dt);
      C += T * S * (1.0 - Te);
      T *= Te;
      if (T < 0.015) break;
    }
    // дальние облака тонут в дымке у горизонта; туман съедает их совсем
    float far = smoothstep(2200.0, 9000.0, t0);
    C = mix(C, uHor * (1.0 - T), far * 0.8);
    float fogK = uK2.y;
    gl_FragColor = vec4(C * (1.0 - fogK), mix(T, 1.0, fogK)); }`;
// Тени облаков (этап 58): карта над землёй вокруг камеры. В каждой её точке (на высоте 0) — сколько солнца доходит до
// земли сквозь слой облаков: луч от точки к солнцу, шестнадцать шагов по общей плотности (без мелких клубов — тень
// и так мягкая). uO: середина карты (x, z), её сторона в метрах. В r — доля солнца (1 — облаков на пути нет).
export const CLOUD_SH = `precision highp sampler3D;
  uniform sampler3D tNoise; uniform vec4 uO; uniform vec3 uSunDir; uniform vec4 uK; varying vec2 vUv;
  ${DENS}
  void main(){
    vec3 p0 = vec3(uO.x + (vUv.x - 0.5) * uO.z, 0.0, uO.y + (vUv.y - 0.5) * uO.z);
    float sy = max(uSunDir.y, 0.06);
    float t0 = HB / sy;
    float t1 = min(HT / sy, t0 + 4200.0);
    const int M = 16;
    float dt = (t1 - t0) / float(M);
    float od = 0.0;
    for (int i = 0; i < M; i++) {
      vec3 p = p0 + uSunDir * (t0 + (float(i) + 0.5) * dt);
      od += dens(p, (p.y - HB) / (HT - HB), false);
    }
    float T = exp(-od * dt * mix(0.013, 0.02, uK.y) * 0.75);
    // край тени чётче: плотность без мелких клубов размыта, и тень облака иначе выходит мягким пятном на сотню метров
    T = smoothstep(0.18, 0.72, T);
    gl_FragColor = vec4(T, T, T, 1.0); }`;
// Облака — в кадр, только на небо: четверть кадра растягивается до полного (сглаженно), небо гаснет за облаком
export const CLOUD_PUT = `uniform sampler2D tCloud; varying vec2 vUv;
  void main(){ vec4 c = texture2D(tCloud, vUv); gl_FragColor = vec4(c.rgb, c.a); }`;
// Облака — в зеркало воды (этап 58): у каждой точки зеркала — направление, куда смотрит зеркальная камера; облака там
// берутся из буфера облаков прошлого кадра (облака далеко — для них важно только направление). Чего в кадре не было
// (смотрим под ноги, а отражается зенит), — там в зеркале просто небо; у края кадра облака тают.
export const CLOUD_REFL = `uniform sampler2D tCloud; uniform mat4 uVP; uniform vec3 uCamR, uCamU, uCamF; uniform vec2 uTan; varying vec2 vUv;
  void main(){
    vec2 n = vUv * 2.0 - 1.0;
    vec3 d = normalize(uCamF + n.x * uTan.x * uCamR + n.y * uTan.y * uCamU);
    vec4 c = uVP * vec4(d, 0.0);
    if (c.w <= 1e-4) discard;
    vec2 uv = c.xy / c.w * 0.5 + 0.5;
    vec2 e = min(uv, 1.0 - uv);
    float k = smoothstep(0.0, 0.05, min(e.x, e.y));
    if (k <= 0.0) discard;
    vec4 cl = texture2D(tCloud, uv);
    gl_FragColor = vec4(cl.rgb * k, mix(1.0, cl.a, k)); }`;
// квадрат на дальней плоскости: z = 1, а при «обратной» глубине (gfx.js, этап 52) дальняя — z = 0
export const CLOUD_PUT_VERT = `varying vec2 vUv; void main(){ vUv = uv;
#ifdef USE_REVERSED_DEPTH_BUFFER
  gl_Position = vec4(position.xy, 0.0, 1.0);
#else
  gl_Position = vec4(position.xy, 1.0, 1.0);
#endif
}`;

// карта теней облаков: точек по стороне, сторона в метрах (±1,5 км вокруг камеры — до горизонта тени не видны), раз в сколько кадров
export const SH_N = 256;
export const SH_SPAN = 3000;
const SH_EVERY = 4;

/** Всё для объёмных облаков («Кино», «Высокая»): шум (заводится при первом показе), буферы, проходы. */
export class CloudVol {
  constructor() {
    this.noise = null;
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
    this.rt.texture.minFilter = this.rt.texture.magFilter = THREE.LinearFilter;
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: CLOUDS,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tNoise: { value: null }, uCamPos: { value: new THREE.Vector3() }, uCamR: { value: new THREE.Vector3() }, uCamU: { value: new THREE.Vector3() }, uCamF: { value: new THREE.Vector3() },
        uTan: { value: new THREE.Vector2(1, 1) }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 1, 1) }, uZen: { value: new THREE.Color() }, uHor: { value: new THREE.Color() },
        uK: { value: new THREE.Vector4() }, uK2: { value: new THREE.Vector4() }
      }
    });
    // тени облаков: карта над землёй (shadow)
    this.sh = new THREE.WebGLRenderTarget(SH_N, SH_N, { depthBuffer: false });
    this.sh.texture.minFilter = this.sh.texture.magFilter = THREE.LinearFilter;
    this.shMat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: CLOUD_SH,
      depthTest: false,
      depthWrite: false,
      uniforms: { tNoise: { value: null }, uO: { value: new THREE.Vector4() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uK: { value: new THREE.Vector4() } }
    });
    this.shO = new THREE.Vector2(NaN, NaN);
    this.shSun = new THREE.Vector3();
    this.shAt = -1e9;
    this.shOk = false;
    // на небо: квадрат на дальней плоскости — проходит только там, где глубина осталась «бесконечной»
    this.put = new THREE.ShaderMaterial({
      vertexShader: CLOUD_PUT_VERT,
      fragmentShader: CLOUD_PUT,
      uniforms: { tCloud: { value: this.rt.texture } },
      transparent: true,
      depthTest: true,
      depthWrite: false,
      depthFunc: THREE.LessEqualDepth,
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.SrcAlphaFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor
    });
  }
  /** Облака — в зеркало воды (CLOUD_REFL): тот же квадрат на дальней плоскости, что и put. */
  get refl() {
    return (this._refl ||= new THREE.ShaderMaterial({
      vertexShader: CLOUD_PUT_VERT,
      fragmentShader: CLOUD_REFL,
      uniforms: { tCloud: { value: this.rt.texture }, uVP: { value: new THREE.Matrix4() }, uCamR: { value: new THREE.Vector3() }, uCamU: { value: new THREE.Vector3() }, uCamF: { value: new THREE.Vector3() }, uTan: { value: new THREE.Vector2(1, 1) } },
      transparent: true,
      depthTest: true,
      depthWrite: false,
      depthFunc: THREE.LessEqualDepth,
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.SrcAlphaFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor
    }));
  }
  ready() {
    if (!this.noise) this.mat.uniforms.tNoise.value = this.shMat.uniforms.tNoise.value = this.noise = cloudNoise(64);
    return true;
  }
  /** Буфер облаков — в div раз меньше кадра по стороне (4 — «Кино», 6 — «Высокая»). */
  size(w, h, div = 4) {
    this.rt.setSize(Math.max(2, Math.round(w / div)), Math.max(2, Math.round(h / div)));
  }
  /**
   * Тени облаков (этап 58): карта SH×SH точек над землёй, сторона SPAN м, середина — у камеры (с шагом в точку карты:
   * при ходьбе тени не «плывут»). Облака плывут медленно — карта переснимается раз в EVERY кадров, а сдвинулась камера
   * или солнце — сразу. pass(материал, буфер) — проход во весь буфер (gfx.js). Возвращает, переснята ли карта.
   */
  shadow(cx, cz, sunDir, C, frame, pass) {
    const U = this.shMat.uniforms;
    const cell = SH_SPAN / SH_N;
    const ox = Math.round(cx / cell) * cell;
    const oz = Math.round(cz / cell) * cell;
    const moved = ox !== this.shO.x || oz !== this.shO.y || this.shSun.distanceToSquared(sunDir) > 1e-5;
    if (!moved && this.shOk && frame - this.shAt < SH_EVERY) return false;
    this.shO.set(ox, oz);
    this.shSun.copy(sunDir);
    this.shAt = frame;
    U.uO.value.set(ox, oz, SH_SPAN, 0);
    U.uSunDir.value.copy(sunDir);
    U.uK.value.set(C.cover, C.storm, C.t, C.sunK);
    pass(this.shMat, this.sh);
    this.shOk = true;
    return true;
  }
  dispose() {
    this.rt.dispose();
    this.sh.dispose();
    this.mat.dispose();
    this.shMat.dispose();
    this.put.dispose();
    if (this._refl) this._refl.dispose();
  }
}
