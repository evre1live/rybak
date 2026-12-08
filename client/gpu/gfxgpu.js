// Рендерер WebGPU под видом прежнего Gfx (этап 65): игра (main.js и др.) зовёт те же поля и методы. Что новый путь
// пока не умеет (обработка кадра «Высокой»: свечение, затенение углов, отражения в воде, сглаживание во времени,
// объёмные облака, «Кино»), здесь — пустые заглушки: игра идёт, картинка проще. Тональная кривая — та же, что у
// прежнего (gfx.js, TONE), качество — по ступеням: разрешение, тени, подробность вдали.
import { CustomToneMapping, PCFShadowMap, SRGBColorSpace } from 'three/webgpu';
import { Fn, vec3, float, dot, max, min, mix, pow, smoothstep, select, reference } from 'three/tsl';
import * as THREE from 'three';
import { syncUniforms, setBridge } from './mats.js';

const QUALITIES = ['low', 'medium', 'high'];
const urlQ = new URLSearchParams(location.search);
// для игры: что умеет её прежний контекст WebGL (её проверки — renderer.getContext()); здесь ничего не теряется
const GL_STUB = {
  RGBA: 0x1908,
  UNSIGNED_BYTE: 0x1401,
  isContextLost: () => false,
  readPixels() {},
  finish() {},
  flush() {},
  getExtension: () => null,
  getParameter: () => ''
};

export class GfxGPU {
  constructor(renderer, quality, bridge, G) {
    this.isGPU = true;
    this.G = G;
    this.bridge = bridge;
    setBridge(bridge);
    const r = (this.renderer = renderer);
    r.getContext = () => GL_STUB;
    r.capabilities = { isWebGL2: false, maxSamples: 0 }; // рябь на воде (ripples.js) и др. — тогда без буферов WebGL
    r.extensions = { has: () => false, get: () => null };
    r.outputColorSpace = SRGBColorSpace;
    r.shadowMap.enabled = true;
    r.shadowMap.type = PCFShadowMap;
    this.toneSetup();
    r.toneMapping = CustomToneMapping;
    if (r.info) r.info.autoReset = false;
    this.gpu = 'WebGPU: ' + (G.adapter || '');
    this.canvasAA = false;
    this.canPost = false; // своей обработки кадра у этого пути пока нет
    this.post = null;
    this.revZ = false;
    this.aoK = 0;
    this.atmo = null;
    this.air = false;
    this.dof = 0;
    this.dofNear = 1.6;
    this.dofFar = 9;
    this.reflLevel = 0;
    this.reflOk = false;
    this.glow = false;
    this.skyRefl = false;
    this.ultra = false;
    this.sharp = false;
    this.cinema = false;
    this.late = [];
    this.movers = [];
    this.kinoHide = [];
    this.mbK = 0.5;
    this.cloudVol = null;
    this.ssr = false;
    this.scale = 1;
    this.warmFast = true;
    this.shadowsNext = false;
    this.vmNear = 0;
    this.quality = null;
    this.w = this.h = 0;
    this.ratio = this.oratio = 0;
    this.rw = this.rh = 0;
    this.upK = 1;
    this.drawn = false;
    this.wiped = false;
    this.blank = false;
    this.lost = false;
    this.fullPx = 0;
    this.lastMs = 0;
    this.setQuality(quality || 'high');
  }
  // ── тональная кривая игры (gfx.js, setTone) узлами: насыщенность и «живость» → подошва и контраст по яркости →
  // оттенок теней и светов → сжатие светов. Числа — из TONE, читаются каждый кадр (палитра меняется на ходу)
  toneSetup() {
    const T = this.bridge.TONE;
    const P = (this.toneP = { sat: 1, vib: 0, con: 1, toe: 0, sh: new THREE.Vector3(1, 1, 1), hi: new THREE.Vector3(1, 1, 1) });
    this.toneSync = () => {
      P.sat = T.sat;
      P.vib = T.vib || 0;
      P.con = T.con;
      P.toe = T.toe;
      P.sh.fromArray(T.sh || [1, 1, 1]);
      P.hi.fromArray(T.hi || [1, 1, 1]);
    };
    this.toneSync();
    const sat = reference('sat', 'float', P), vib = reference('vib', 'float', P), con = reference('con', 'float', P), toe0 = reference('toe', 'float', P);
    const sh = reference('sh', 'vec3', P), hi = reference('hi', 'vec3', P);
    const W = vec3(0.2126, 0.7152, 0.0722);
    const tone = Fn(([c0, exposure]) => {
      const c = c0.mul(exposure).toVar();
      const l = dot(c, W);
      const mx = max(c.r, max(c.g, c.b));
      const mn = min(c.r, min(c.g, c.b));
      const s = sat.add(vib.mul(float(1).sub(mx.sub(mn).div(max(mx, 1e-4)))));
      c.assign(max(mix(vec3(l), c, s), 0));
      const l1 = max(dot(c, W), 1e-5);
      const toe = select(l1.lessThan(0.08), l1.sub(l1.mul(l1).mul(6.25)), float(0.04));
      const l2 = pow(max(l1.sub(toe0.mul(toe)), 0).div(0.18), con).mul(0.18);
      c.mulAssign(l2.div(l1));
      const tint = mix(sh, hi, smoothstep(0.03, 0.55, l2));
      c.mulAssign(tint.div(dot(tint, W)));
      const peak = max(c.r, max(c.g, c.b));
      const start = 0.76;
      const d = 0.24;
      const np = float(1).sub(float(d * d).div(peak.add(d - start)));
      const g = float(1).sub(float(1).div(peak.sub(np).mul(0.15).add(1)));
      const comp = mix(c.mul(np.div(max(peak, 1e-5))), vec3(np), g);
      return select(peak.lessThan(start), c, comp);
    });
    this.renderer.library.addToneMapping(tone, CustomToneMapping);
  }
  get lite() {
    return false;
  }
  get glowForced() {
    return false;
  }
  get reflect() {
    return false;
  }
  set reflect(v) {}
  setGlow() {
    return false;
  }
  setUltra() {
    return false;
  }
  setCinema() {
    return false;
  }
  taaOn() {
    return false;
  }
  setTaa() {
    return false;
  }
  cloudTier() {
    return false;
  }
  cloudsOn() {
    return false;
  }
  setRefl() {}
  resetRefl() {}
  setReflection() {}
  wet() {}
  nanProbe() {}
  mirrorWorld() {
    return false;
  }
  aaSamples() {
    return 0;
  }
  apple() {
    return /apple/i.test(this.gpu);
  }
  applyDetail() {
    const { detail, surfaceU } = this.bridge;
    const q = this.quality;
    if (surfaceU && surfaceU.uDetail) surfaceU.uDetail.value = q === 'low' ? 0 : 1;
    if (!detail) return;
    detail.lod = q === 'high' ? 1 : q === 'medium' ? 0.7 : 0.45;
    detail.grass = q === 'high' ? 44 : q === 'medium' ? 30 : 0;
    detail.far = q === 'high' ? 170 : q === 'medium' ? 125 : 85;
    detail.kelp = q === 'high' ? 1 : q === 'medium' ? 0.6 : 0.3;
    detail.rays = false; // лучи солнца рисует обработка кадра — её здесь нет
  }
  setQuality(q) {
    if (!QUALITIES.includes(q)) q = 'high';
    if (q === this.quality) return;
    this.quality = q;
    this.renderer.shadowMap.enabled = q !== 'low';
    this.applyDetail();
    this.w = 0;
    this.resize();
  }
  /** Точек кадра на точку экрана: как у прежнего — «низкое» 1, «среднее» до 1,5, «высокое» до 2 (не больше 3,7 млн). */
  pixelRatio(w, h) {
    const dpr = window.devicePixelRatio || 1;
    const q = this.quality;
    const lim = q === 'low' ? 1 : q === 'medium' ? 1.5 : 2;
    const base = Math.min(dpr, lim, Math.sqrt(3.7e6 / Math.max(1, w * h)));
    this.fullPx = w * h * base * base;
    return Math.min(base, Math.max(base * this.scale, 540 / Math.max(1, h)));
  }
  setSharp() {
    return false;
  }
  setScale(k) {
    k = Math.max(0.4, Math.min(1, k));
    if (Math.abs(k - this.scale) < 0.015) return false;
    this.scale = k;
    this.resize();
    return true;
  }
  resize() {
    const cv = this.renderer.domElement;
    let w = cv.clientWidth || window.innerWidth;
    let h = cv.clientHeight || window.innerHeight;
    this.blank = !(w > 0 && h > 0);
    if (this.blank) {
      if (this.w) return false;
      w = 1280;
      h = 720;
    }
    const ratio = this.pixelRatio(w, h);
    if (w === this.w && h === this.h && ratio === this.ratio) return false;
    const sized = w !== this.w || h !== this.h;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    this.wiped = true;
    this.w = w;
    this.h = h;
    this.ratio = this.oratio = ratio;
    this.rw = Math.max(1, Math.floor(w * ratio));
    this.rh = Math.max(1, Math.floor(h * ratio));
    return sized;
  }
  outRatio(w, h, ratio) {
    return ratio;
  }
  rsize(v) {
    return v.set(this.rw || 1, this.rh || 1);
  }
  retone() {
    this.toneSync();
  }
  dropPost() {}
  ensurePost() {}
  /** Собрать шейдеры сцены заранее (в фоне). */
  shaders(scene, camera, tier = this.quality, glow, into = null) {
    const r = this.renderer;
    const was = r.shadowMap.enabled;
    r.shadowMap.enabled = tier !== 'low';
    let done;
    try {
      done = r.compileAsync(scene, camera, into || scene);
    } catch (e) {
      done = Promise.resolve();
    } finally {
      r.shadowMap.enabled = was;
    }
    return Promise.race([done, new Promise((ok) => setTimeout(ok, 30000))]).catch((e) => console.warn('WebGPU: сборка шейдеров —', e && e.message));
  }
  precompile(obj, camera, scene) {
    const v = obj.visible;
    obj.visible = true;
    try {
      const p = this.renderer.compileAsync(obj, camera, scene);
      if (p && p.catch) p.catch(() => {});
    } catch (e) {
      /* соберётся при первом показе */
    } finally {
      obj.visible = v;
    }
  }
  /** Текстуры моделей — видеокарте заранее (у WebGPU это быстро: без очереди по кадрам). */
  warm(root) {
    const list = [];
    root.traverse((o) => {
      for (const m of Array.isArray(o.material) ? o.material : o.material ? [o.material] : [])
        for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap', 'alphaMap']) {
          const t = m[k];
          if (t && t.isTexture && t.image && (t.image.width || t.image.data)) list.push(t);
        }
    });
    for (const t of list)
      try {
        this.renderer.initTexture(t);
      } catch (e) {
        /* при первом показе */
      }
    return Promise.resolve(list.length);
  }
  pump() {}
  async prepare(scene, camera, onStep = () => {}) {
    await this.shaders(scene, camera);
    onStep(1);
    return 0;
  }
  /** Кадр: сцена прямо в холст, тональная кривая и перевод в sRGB — на выходе рендерера. */
  render(scene, camera, exposure = 1) {
    if (this.lost || this.blank) return;
    const r = this.renderer;
    if (r.info && r.info.reset) r.info.reset();
    syncUniforms();
    r.toneMappingExposure = exposure;
    const t0 = performance.now();
    r.render(scene, camera);
    this.lastMs = performance.now() - t0;
    this.shadowsNext = false;
    this.drawn = true;
    this.wiped = false;
  }
}
