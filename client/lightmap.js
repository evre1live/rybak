// Карта света базы (этап 44): «пробы света» вокруг базы — снимок сверху при входе в мир.
//
// Свет неба в игре один на весь мир (полусфера: небо сверху, земля снизу). Из-за этого под навесом рынка было так же
// светло, как на открытом причале, тень под пальмой — того же синего цвета, что и тень от столба, а снизу всё подсвечено
// одним «песочным» цветом даже над морем. Здесь мир снимается сверху дважды (свет ровный белый, без солнца и ламп —
// получается цвет вещей, а не их освещение):
//   1) верх: что видно сверху (крона, навес, крыша, настил, песок, дно сквозь воду) и на какой высоте;
//   2) только земля (рельеф и дно) — её высота.
// Где верх выше земли больше чем на 1,2 м, там «крыша»: точки ниже неё получают меньше света неба, и он в цвет того,
// что сверху, — под пальмой тень зеленоватая, под навесом темнее, чем на причале, под причалом темно, у камня
// и стены — чуть темнее у самого низа. Доля крыши размыта на метр: край тени мягкий, а провода и столбы её почти
// не дают. То, что смотрит вниз, подсвечено цветом
// земли вокруг: у песка — тёплым, над водой — синим, у травы — зелёным.
// Третья карта — свет гирлянд, фонарей и ламп, посчитанный заранее (пятна со спадом): ночью он освещает землю, стены
// и героев без новых источников света (каждый новый источник утяжелил бы все шейдеры сцены).
// Снимок — при загрузке, за заставкой; сутки и погода его не меняют: время суток только включает ночной свет (uLmK.x)
// и меняет силу отскока.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { addCloudShade } from './cloudsh.js';

/** Свет ламп — только в своей комнате (lights.js, этап 58); ?lampmask=0 — как прежде. */
const lampMaskOn = () => typeof location === 'undefined' || new URLSearchParams(location.search).get('lampmask') !== '0';

export const LM_SPAN = 160;
const NA = 512;
const NB = 128;
const H0 = -10; // высоты в картах: от −10 до +54 м (шаг 0,25 м)
const HR = 64;
export const LM_H0 = H0; // для героев (hero.js, ветер в одежде): под крышей ли точка
export const LM_HR = HR;
const CAM_Y = 120;
const NEAR = 1;
const FAR = 160;

/** Общие числа карты: подмешиваются к числам поверхностей (surface.js) и героев (hero.js). */
export const lmU = {
  uLmA: { value: null }, // rgb — цвет того, что сверху (размыт на метр), a — доля «крыши» над полом
  uLmH: { value: null }, // r, g — высота «крыши» (старший и младший байты: шаг 1 мм)
  uLmB: { value: null }, // rgb — ночной свет огней, a — средняя высота огней
  uLm: { value: new THREE.Vector4(0, 0, 1 / LM_SPAN, 0) }, // x — левый край, y — дальний край (по z), z — 1/размер, w — есть ли карта
  uLmK: { value: new THREE.Vector4(0, 0.6, 0.5, 0) } // x — ночной свет, y — сила отскока от земли, z — сколько неба остаётся под крышей
};

export const LM_PARS = /* glsl */ `
uniform sampler2D uLmA, uLmH, uLmB;
uniform vec4 uLm, uLmK;
`;

const hDec = (v) => `(${v} * ${HR.toFixed(1)} + ${H0.toFixed(1)})`;

/** Кусок шейдера (после #include <aomap_fragment>): wp — имя переменной с положением точки в мире. */
export const lmApply = (wp) => /* glsl */ `
if (uLm.w > 0.5) {
  vec2 lmUv = vec2(${wp}.x - uLm.x, uLm.y - ${wp}.z) * uLm.z;
  float lmIn = smoothstep(0.0, 0.04, lmUv.x) * smoothstep(1.0, 0.96, lmUv.x) * smoothstep(0.0, 0.04, lmUv.y) * smoothstep(1.0, 0.96, lmUv.y);
  if (lmIn > 0.0) {
    vec3 lmN = inverseTransformDirection(normal, viewMatrix);
    vec4 lmA = texture2D(uLmA, lmUv);
    vec2 lmHh = texture2D(uLmH, lmUv).rg;
    float lmRoof = ${hDec('((lmHh.r * 65280.0 + lmHh.g * 255.0) / 65535.0)')};
    // под крышей ли точка: доля крыши здесь (размыта на метр) и насколько точка ниже неё; то, что на самой
    // крыше (настил причала над водой, верх камня), — не под ней
    float lmO = lmA.a * smoothstep(lmRoof - 0.3, lmRoof - 0.9, ${wp}.y) * lmIn;
    float lmL = max(dot(lmA.rgb, vec3(0.2126, 0.7152, 0.0722)), 0.004);
    vec3 lmC = clamp(lmA.rgb / lmL, 0.0, 3.0);
    // под крышей и кроной: неба меньше, и свет в цвет того, что сверху
    reflectedLight.indirectDiffuse *= mix(vec3(1.0), mix(vec3(1.0), lmC, 0.35) * uLmK.z, lmO);
    reflectedLight.indirectSpecular *= 1.0 - 0.55 * lmO;
    // отскок от земли: смотрящее вниз подсвечено цветом земли вокруг
    float lmDn = smoothstep(0.2, -0.8, lmN.y) * (1.0 - lmO) * lmIn;
    reflectedLight.indirectDiffuse *= mix(vec3(1.0), lmC * clamp(lmL * 2.6, 0.45, 1.25), uLmK.y * lmDn);
    // ночью — свет гирлянд, фонарей и ламп; выше огней он гаснет
    if (uLmK.x > 0.001) {
      vec4 lmB = texture2D(uLmB, lmUv);
      float lmTop = ${hDec('lmB.a')};
      reflectedLight.indirectDiffuse += material.diffuseColor * lmB.rgb * (4.0 * uLmK.x * lmIn * (1.0 - smoothstep(lmTop + 0.5, lmTop + 3.0, ${wp}.y)));
    }
  }
}
`;

/** Вписать карту в шейдер стандартного материала, у которого своего положения в мире нет (герои, руки). */
export function addLightMap(sh) {
  Object.assign(sh.uniforms, lmU);
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vLmWp;')
    .replace('#include <project_vertex>', '#include <project_vertex>\nvLmWp = (modelMatrix * vec4(transformed, 1.0)).xyz;');
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vLmWp;' + LM_PARS)
    .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n' + lmApply('vLmWp'));
  addCloudShade(sh, 'vLmWp'); // и тени объёмных облаков (этап 58): в тени облака герой темнее, как земля под ним
}

// снимок 1 → цвет и высота верха (глубина ортогонального снимка идёт ровно от NEAR до FAR)
const PACK = `uniform sampler2D tCol; uniform sampler2D tDepth; varying vec2 vUv;
  void main() {
    float d = texture2D(tDepth, vUv).x;
#ifdef USE_REVERSED_DEPTH_BUFFER
    d = 1.0 - d; // «обратная» глубина (gfx.js, этап 52): у камеры 1, вдали 0
#endif
    float h = d >= 1.0 ? -1000.0 : ${CAM_Y.toFixed(1)} - (${NEAR.toFixed(1)} + d * ${(FAR - NEAR).toFixed(1)});
    gl_FragColor = vec4(texture2D(tCol, vUv).rgb, clamp((h - ${H0.toFixed(1)}) / ${HR.toFixed(1)}, 0.0, 1.0));
  }`;

let gpu = null; // буферы снимка карты (заводятся при первом снимке и остаются)
/**
 * Снять карту. cx, cz — середина базы; hide — что не снимать (вода, небо, трава, люди); prep() — поставить ровный
 * белый свет и убрать погоду, restore() — вернуть всё как было; ground(o) — земля ли это (рельеф, дно);
 * spots — огни (lights.js), dots — лампочки гирлянд.
 * Возвращает, сколько миллисекунд ушло.
 */
export function bakeLightMap(renderer, scene, { cx, cz, hide = [], ground = () => false, prep, restore, spots = [], dots = [] }) {
  const t0 = performance.now();
  const S = LM_SPAN;
  const x0 = cx - S / 2;
  const z1 = cz + S / 2;
  const cam = new THREE.OrthographicCamera(-S / 2, S / 2, S / 2, -S / 2, NEAR, FAR);
  cam.position.set(cx, CAM_Y, cz);
  cam.up.set(0, 0, -1); // вверх по снимку — к −z, вправо — к +x
  cam.lookAt(cx, 0, cz);
  cam.updateMatrixWorld();
  cam.layers.enableAll();
  // буферы снимка заводятся один раз и остаются: переснимок (пришли запоздавшие модели) ничего нового видеокарте
  // не отправляет
  if (!gpu) {
    const depth = new THREE.DepthTexture(NA, NA, THREE.UnsignedIntType);
    const depth3 = new THREE.DepthTexture(NA, NA, THREE.UnsignedIntType);
    const rt = new THREE.WebGLRenderTarget(NA, NA, { depthTexture: depth });
    const pack = new THREE.ShaderMaterial({
      uniforms: { tCol: { value: rt.texture }, tDepth: { value: depth } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: PACK
    });
    gpu = {
      depth,
      rt,
      rt2: new THREE.WebGLRenderTarget(NA, NA, { depthBuffer: false }),
      depth3,
      rt3: new THREE.WebGLRenderTarget(NA, NA, { depthTexture: depth3 }),
      pack,
      quad: new FullScreenQuad(pack)
    };
  }
  const { depth, rt, rt2, depth3, rt3, pack, quad } = gpu;
  pack.uniforms.tCol.value = rt.texture;
  pack.uniforms.tDepth.value = depth;
  const px = new Uint8Array(NA * NA * 4);
  const fl = new Uint8Array(NA * NA * 4);
  const was = hide.map((o) => o && o.visible);
  const prevRT = renderer.getRenderTarget();
  const auto = renderer.shadowMap.autoUpdate;
  const need = renderer.shadowMap.needsUpdate;
  const cc = renderer.getClearColor(new THREE.Color());
  const ca = renderer.getClearAlpha();
  const fog = scene.fog;
  const fogNF = fog && fog.isFog ? [fog.near, fog.far] : null;
  const off = [];
  try {
    hide.forEach((o) => o && (o.visible = false));
    if (fogNF) {
      fog.near = 1e5;
      fog.far = 2e5;
    }
    if (prep) prep();
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = false;
    renderer.setClearColor(0x000000, 0);
    // 1) верх
    renderer.setRenderTarget(rt);
    renderer.clear();
    renderer.render(scene, cam);
    renderer.setRenderTarget(rt2);
    quad.render(renderer);
    renderer.readRenderTargetPixels(rt2, 0, 0, NA, NA, px);
    // 2) только земля
    scene.traverse((o) => {
      if (o.visible && (o.isMesh || o.isPoints || o.isLine || o.isSprite) && !ground(o)) {
        o.visible = false;
        off.push(o);
      }
    });
    renderer.setRenderTarget(rt3);
    renderer.clear();
    renderer.render(scene, cam);
    pack.uniforms.tCol.value = rt3.texture;
    pack.uniforms.tDepth.value = depth3;
    renderer.setRenderTarget(rt2);
    quad.render(renderer);
    renderer.readRenderTargetPixels(rt2, 0, 0, NA, NA, fl);
  } finally {
    for (const o of off) o.visible = true;
    if (restore) restore();
    hide.forEach((o, i) => o && (o.visible = was[i]));
    if (fogNF) [fog.near, fog.far] = fogNF;
    renderer.shadowMap.autoUpdate = auto;
    renderer.shadowMap.needsUpdate = need;
    renderer.setClearColor(cc, ca);
    renderer.setRenderTarget(prevRT);
  }
  const N2 = NA * NA;
  // цвет — размытый на метр: отскок и оттенок тени берутся с округи, а не с одной доски
  const col = new Float32Array(N2 * 3);
  for (let i = 0; i < N2; i++) {
    col[i * 3] = px[i * 4];
    col[i * 3 + 1] = px[i * 4 + 1];
    col[i * 3 + 2] = px[i * 4 + 2];
  }
  blurN(col, NA, 2, 3); // радиус 2 точки, три канала
  blurN(col, NA, 2, 3);
  // крыша: верх выше земли больше чем на 1,2 м
  const roof = new Float32Array(N2 * 2); // [доля, доля · высота]
  let roofs = 0;
  for (let i = 0; i < N2; i++) {
    const top = (px[i * 4 + 3] / 255) * HR + H0;
    const floor = (fl[i * 4 + 3] / 255) * HR + H0; // где земли нет (за краем) — самый низ шкалы
    if (px[i * 4 + 3] > 0 && top - floor > 1.2) {
      roof[i * 2] = 1;
      roof[i * 2 + 1] = top;
      roofs++;
    }
  }
  blurN(roof, NA, 3, 2); // радиус 3 точки (≈1 м), два канала
  blurN(roof, NA, 3, 2);
  const A = new Uint8Array(N2 * 4);
  const Hm = new Uint8Array(N2 * 4);
  for (let i = 0; i < N2; i++) {
    A[i * 4] = col[i * 3];
    A[i * 4 + 1] = col[i * 3 + 1];
    A[i * 4 + 2] = col[i * 3 + 2];
    const o = roof[i * 2];
    A[i * 4 + 3] = Math.round(Math.min(1, o) * 255);
    const h = o > 0.004 ? roof[i * 2 + 1] / o : H0;
    const q = Math.max(0, Math.min(65535, Math.round(((h - H0) / HR) * 65535)));
    Hm[i * 4] = q >> 8;
    Hm[i * 4 + 1] = q & 255;
  }
  // ночной свет: пятна от огней со спадом; в a — средняя высота огней, что светят в эту точку
  const src = [];
  const c = new THREE.Color();
  for (const s of spots) {
    c.copy(s.color);
    // лампа в комнате (lights.js, этап 58) светит только внутри неё: за стену её пятно не выходит
    src.push([s.position.x, s.position.y, s.position.z, c.r, c.g, c.b, 0.5, Math.max(2.5, s.range * 0.32), s.room && s.room.box && lampMaskOn() ? s.room.box : null]);
  }
  for (const d of dots) {
    c.set(d.color);
    src.push([d.x, d.y, d.z, c.r, c.g, c.b, 0.07, 2.2]);
  }
  const { B, Bw } = glowSplat(src, x0, z1, S / NB, NB);
  const Bq = new Uint8Array(NB * NB * 4);
  for (let i = 0; i < NB * NB; i++) {
    const o = i * 4;
    Bq[o] = Math.min(255, Math.round((B[o] / 4) * 255));
    Bq[o + 1] = Math.min(255, Math.round((B[o + 1] / 4) * 255));
    Bq[o + 2] = Math.min(255, Math.round((B[o + 2] / 4) * 255));
    const hy = Bw[i] > 1e-5 ? B[o + 3] / Bw[i] : 4; // средняя высота огней (вес — их сила)
    Bq[o + 3] = Math.max(0, Math.min(255, Math.round(((hy - H0) / HR) * 255)));
  }
  // текстуры карты: при переснимке — те же, с новыми данными (видеокарте уходит только обновление)
  const put = (k, data, n) => {
    let t = lmU[k].value;
    if (!t) {
      t = lmU[k].value = new THREE.DataTexture(data, n, n, THREE.RGBAFormat, THREE.UnsignedByteType);
      t.magFilter = t.minFilter = THREE.LinearFilter;
      t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    } else t.image.data = data;
    t.needsUpdate = true;
  };
  put('uLmA', A, NA);
  put('uLmH', Hm, NA);
  put('uLmB', Bq, NB);
  lmU.uLm.value.set(x0, z1, 1 / S, 1);
  cpu = { A, Hm, x0, z1, S };
  bakeLightMap.last = { roofs, ms: performance.now() - t0 };
  return performance.now() - t0;
}

let cpu = null;
/**
 * Под крышей ли точка (этап 45: одежда под навесом не мокнет): доля крыши 0…1 по карте света базы; карты нет или
 * точка вне её — 0.
 */
export function roofAt(x, y, z) {
  if (!cpu) return 0;
  const i = Math.floor(((x - cpu.x0) / cpu.S) * NA);
  const j = Math.floor(((cpu.z1 - z) / cpu.S) * NA);
  if (i < 0 || j < 0 || i >= NA || j >= NA) return 0;
  const o = (j * NA + i) * 4;
  const share = cpu.A[o + 3] / 255;
  const h = ((cpu.Hm[o] * 256 + cpu.Hm[o + 1]) / 65535) * HR + H0;
  return y < h - 0.3 ? share : 0;
}

/** Размытие «коробкой» радиуса r по строкам и столбцам; в каждой точке k чисел подряд. */
export function blurN(a, n, r, k) {
  // бегущая сумма по строке (step = k) и по столбцу (step = n·k); края — повтор крайней точки
  const tmp = new Float32Array(n);
  const w = 1 / (2 * r + 1);
  const pass = (base0, baseStep, step) => {
    for (let line = 0; line < n; line++) {
      const base = line * baseStep + base0;
      for (let ch = 0; ch < k; ch++) {
        const o = base + ch;
        let sum = a[o] * (r + 1);
        for (let q = 1; q <= r; q++) sum += a[o + Math.min(n - 1, q) * step];
        for (let q = 0; q < n; q++) {
          tmp[q] = sum * w;
          sum += a[o + Math.min(n - 1, q + r + 1) * step] - a[o + Math.max(0, q - r) * step];
        }
        for (let q = 0; q < n; q++) a[o + q * step] = tmp[q];
      }
    }
  };
  pass(0, n * k, k); // строки
  pass(0, k, n * k); // столбцы
}

/**
 * Ночной свет на сетке n×n с шагом cell (левый край x0, дальний край z1; строка j — z = z1 − (j + ½)·cell).
 * src — огни [x, y, z, r, g, b, сила, радиус, комната]. Каждый — пятно со спадом 1 / (1 + (d/R)²)². Комната —
 * [x0, y0, z0, x1, y1, z1] (лампа в лавке, в домике): пятно — только в клетках, чья середина в ней с запасом
 * в 0,4 клетки (карта читается сглаженно — иначе свет выходил бы за стену на полклетки). Возвращает
 * B (r, g, b, Σ y·k по точкам) и Bw (Σ k) — из них средняя высота огней в точке.
 */
export function glowSplat(src, x0, z1, cell, n) {
  const B = new Float32Array(n * n * 4);
  const Bw = new Float32Array(n * n);
  const m = cell * 0.4;
  for (const [x, y, z, r, g, b, w, R, box] of src) {
    const reach = R * 4;
    const i0 = Math.max(0, Math.floor((x - reach - x0) / cell));
    const i1 = Math.min(n - 1, Math.ceil((x + reach - x0) / cell));
    const j0 = Math.max(0, Math.floor((z1 - (z + reach)) / cell));
    const j1 = Math.min(n - 1, Math.ceil((z1 - (z - reach)) / cell));
    for (let j = j0; j <= j1; j++) {
      const pz = z1 - (j + 0.5) * cell;
      for (let i = i0; i <= i1; i++) {
        const pxw = x0 + (i + 0.5) * cell;
        if (box && (pxw < box[0] + m || pxw > box[3] - m || pz < box[2] + m || pz > box[5] - m)) continue;
        const q = ((pxw - x) ** 2 + (pz - z) ** 2) / (R * R);
        const k = w / ((1 + q) * (1 + q));
        if (k < 0.002) continue;
        const o = (j * n + i) * 4;
        B[o] += r * k;
        B[o + 1] += g * k;
        B[o + 2] += b * k;
        B[o + 3] += y * k;
        Bw[o >> 2] += k;
      }
    }
  }
  return { B, Bw };
}
