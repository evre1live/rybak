// Герои из готовых моделей (Tripo): загрузка, привязка костей к «кукле», анимации шага.
//
// Игра по-прежнему считает позу на простой кукле из суставов (character.js): заброс, вываживание, сидение, жесты.
// Герой повторяет её: у каждой кости есть «исходная» ориентация — та же стойка, что у куклы (руки вдоль тела),
// и поворот сустава куклы просто умножается на неё. Ноги и таз стоя берутся из анимаций модели (стойка, шаг, бег).
import * as THREE from 'three';
import { addSky, skyKey } from './skylight.js';
import { addLightMap, lmU, LM_H0, LM_HR } from './lightmap.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { clamp, sstep, isTouch } from './util.js';
import { sampleMocap } from './mocap.js';

const HEIGHT = 1.76; // рост героя в метрах при росте 1 в настройках
const PUPPET_HIP = 0.84; // высота таза куклы
const NAMES = {
  hips: /Hips$/, spine: /Spine$/, spine1: /Spine1$/, spine2: /Spine2$/, neck: /Neck$/, head: /Head$/,
  shL: /LeftShoulder$/, aL: /LeftArm$/, eL: /LeftForeArm$/, hL: /LeftHand$/,
  shR: /RightShoulder$/, aR: /RightArm$/, eR: /RightForeArm$/, hR: /RightHand$/,
  lL: /LeftUpLeg$/, kL: /LeftLeg$/, fL: /LeftFoot$/, lR: /RightUpLeg$/, kR: /RightLeg$/, fR: /RightFoot$/
};
const NEED = ['hips', 'spine', 'head', 'aL', 'eL', 'hL', 'aR', 'eR', 'hR', 'lL', 'kL', 'fL', 'lR', 'kR', 'fR'];
const DOWN = new THREE.Vector3(0, -1, 0);
/** Под ярким солнцем краски героев уходили в оранжевый — чуть приглушаем насыщенность, сильнее всего у тёплых тонов (кожа). */
/**
 * Этап 45: насколько промокла одежда героев (0…1). Ставит мир: в дождь мокнет за полминуты, на солнце сохнет
 * за пару минут, под навесом — не мокнет. Мокрая ткань темнее и блестит.
 */
export const HERO_WET = { value: 0 };
const WET_HERO = 'diffuseColor.rgb *= 1.0 - 0.3 * uHeroWet;';
const WET_HERO_R = 'roughnessFactor *= 1.0 - 0.42 * uHeroWet;';
/** Вписать мокрую одежду в шейдер героя (после HERO_TONE и шероховатости). */
export function addHeroWet(sh) {
  sh.uniforms.uHeroWet = HERO_WET;
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform float uHeroWet;')
    .replace('#include <color_fragment>', '#include <color_fragment>\n' + WET_HERO)
    .replace('#include <metalnessmap_fragment>', WET_HERO_R + '\n#include <metalnessmap_fragment>');
}
/**
 * Этап 64: ветер в одежде. Ткань героев, жителей и рукава от первого лица идут рябью по ветру: волна бежит по ветру,
 * подветренная сторона треплется сильнее наветренной, полы и рукава чуть относит. Что ткань, а что нет, — по костям:
 * у каждой кости своя доля (clothMask: туловище и бёдра — полная, рукава и штанины — меньше, голова, кисти и ступни —
 * ноль: лицо, шапка, перчатки и сапоги не колышутся). Рябь сдвигает и сетку (на сантиметр в сильный ветер), и свет
 * на ней (наклон нормали) — без этого её видно только по краю силуэта. Под крышей (карта света базы) и в комнатах
 * ветра нет. HERO_WIND: xy — куда дует (по xz), z — сила 0…1 (0 — выключено), w — время, с; ставит игра раз в кадр.
 */
export const HERO_WIND = { value: new THREE.Vector4(1, 0, 0, 0) };
const WIND_OFF = { value: 0 };
const CLOTH0 = { value: Array.from({ length: 32 }, () => new THREE.Vector4(0, 0, 0, 0)) };
/** Доля «ткани» у кости по её роли (NAMES): туловище — 1, рукава и штанины — меньше, голова, кисти, ступни — 0. */
const CLOTH_K = { hips: 1, spine: 1, spine1: 1, spine2: 0.9, neck: 0.15, shL: 0.45, shR: 0.45, aL: 0.75, aR: 0.75, eL: 0.6, eR: 0.6, lL: 0.8, lR: 0.8, kL: 0.55, kR: 0.55 };
/** Маска ткани для скелета: по кости — доля (vec4 × 32, как uFPMask). role(bone) → ключ CLOTH_K или null. */
export function clothMask(bones, role) {
  const out = Array.from({ length: 32 }, () => new THREE.Vector4(0, 0, 0, 0));
  for (let i = 0; i < bones.length && i < 128; i++) {
    const k = role(bones[i]);
    out[i >> 2].setComponent(i & 3, (k && CLOTH_K[k]) || 0);
  }
  return out;
}
/**
 * Вписать ветер в одежде в вершинный шейдер героя (или рук от первого лица). maskU — { value: vec4[32] } маска ткани
 * по костям, kU — { value } сила для этого материала (у рук от первого лица меньше: они у самых глаз).
 */
export function addClothWind(sh, maskU, kU) {
  sh.uniforms.uHWind = HERO_WIND;
  sh.uniforms.uClothMask = maskU || CLOTH0;
  sh.uniforms.uHWindK = kU || WIND_OFF;
  Object.assign(sh.uniforms, lmU);
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nuniform vec4 uHWind;\nuniform vec4 uClothMask[32];\nuniform float uHWindK;\nuniform sampler2D uLmA, uLmH;\nuniform vec4 uLm;')
    .replace(
      '#include <project_vertex>',
      `#ifdef USE_SKINNING
      if (uHWind.z > 0.001 && uHWindK > 0.0) {
        float cw = 0.0;
        for (int k = 0; k < 4; k++) {
          int bi = int(skinIndex[k] + 0.5);
          if (bi < 128) cw += skinWeight[k] * uClothMask[bi / 4][bi % 4];
        }
        if (cw > 0.01) {
          vec3 cwp = (modelMatrix * vec4(transformed, 1.0)).xyz;
          // под крышей базы (карта света, как у мокрой одежды) ветра нет
          if (uLm.w > 0.5) {
            vec2 cuv = vec2(cwp.x - uLm.x, uLm.y - cwp.z) * uLm.z;
            if (cuv.x > 0.0 && cuv.y > 0.0 && cuv.x < 1.0 && cuv.y < 1.0) {
              vec2 chh = texture(uLmH, cuv).rg;
              float croof = (chh.r * 65280.0 + chh.g * 255.0) / 65535.0 * ${HR_GLSL} + ${H0_GLSL};
              cw *= 1.0 - texture(uLmA, cuv).a * smoothstep(croof - 0.3, croof - 0.9, cwp.y);
            }
          }
          vec3 cwd = vec3(uHWind.x, 0.0, uHWind.y);
          vec3 cnW = normalize(mat3(modelMatrix) * objectNormal);
          // волна бежит по ветру (длина — с ладонь-две: складки ткани, а не всего тела); порывы — медленные и у
          // каждого места свои
          float cph = dot(cwp.xz, uHWind.xy) * 14.0 + dot(cwp.xz, vec2(-uHWind.y, uHWind.x)) * 5.0 + cwp.y * 6.0 - uHWind.w * (7.0 + 6.0 * uHWind.z);
          float cph2 = cph * 2.2 + cwp.y * 17.0 + 1.7;
          float cg = (0.55 + 0.45 * sin(uHWind.w * 1.7 + cwp.x * 0.31 + cwp.z * 0.23)) * uHWind.z * uHWindK * cw;
          float clee = 0.45 + 0.55 * max(dot(cnW, cwd), 0.0); // подветренный бок треплется сильнее
          float crip = (sin(cph) * 0.6 + sin(cph2) * 0.4) * 0.009 * cg * clee;
          vec3 cdW = cnW * crip + cwd * (0.004 * cg * (0.6 + 0.4 * sin(cph * 0.37)));
          transformed += transpose(mat3(modelMatrix)) * cdW / dot(modelMatrix[0].xyz, modelMatrix[0].xyz);
          #ifndef FLAT_SHADED
          // свет на складках: нормаль наклоняется вдоль волны — по её крутизне, с запасом (без него рябь видна
          // только по краю силуэта)
          vec3 ct = cwd - cnW * dot(cwd, cnW);
          float cs = (cos(cph) * 0.6 * 14.0 + cos(cph2) * 0.4 * 30.8) * 0.009 * 1.6 * cg * clee;
          vNormal = normalize(vNormal - (viewMatrix * vec4(ct * cs, 0.0)).xyz);
          #endif
        }
      }
      #endif
      #include <project_vertex>`
    );
}
export const HERO_TONE = 'float heroL = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)); float heroWarm = clamp((diffuseColor.r - diffuseColor.b) * 2.2, 0.0, 1.0); diffuseColor.rgb = mix(vec3(heroL), diffuseColor.rgb, 1.0 - 0.2 * heroWarm) * (1.0 + 0.05 * heroWarm);';
/**
 * Кромочный свет героев: светлая кайма по контуру с той стороны, откуда светит солнце (ночью — луна). Она отделяет
 * фигуру от фона, как на макетах; ночью по ней читаются тёмные рукава и перчатки. Цвет и направление (в осях
 * камеры) каждый кадр ставит игра — числа общие для всех героев и для рук от первого лица.
 */
const H0_GLSL = LM_H0.toFixed(1);
const HR_GLSL = LM_HR.toFixed(1);
/** Свет неба на героях и руках: [отражение, рассеянный]. Ткань и кожа матовые — отражение видно скользящим отсветом по краю. */
export const HERO_SKY = [0.85, 0.2];
export const heroRim = { uRimCol: { value: new THREE.Color(0, 0, 0) }, uRimDir: { value: new THREE.Vector3(0, 1, 0) } };
const RIM_PARS = 'uniform vec3 uRimCol;\nuniform vec3 uRimDir;\n';
const RIM = '{ float rimF = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0); float rimL = saturate(dot(normal, uRimDir) * 0.6 + 0.5); outgoingLight += (diffuseColor.rgb * 0.5 + 0.5) * uRimCol * rimF * rimL * rimL; }\n';
/** Добавить кромочный свет в шейдер материала героя (вызывать из onBeforeCompile). */
export function addRim(sh) {
  sh.uniforms.uRimCol = heroRim.uRimCol;
  sh.uniforms.uRimDir = heroRim.uRimDir;
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + RIM_PARS).replace('#include <opaque_fragment>', RIM + '#include <opaque_fragment>');
}

/**
 * Своё тело от первого лица (заново, после этапа 48). Раньше кости шеи и рук сжимались в точку — сетка тянулась к суставу
 * и у самых глаз торчали стянутые шея и плечи. Теперь кости не трогаем: тело целое, а в шейдере не рисуется то, что
 * мешает смотреть, — голова, шея и руки (их заменяют руки с удочкой от первого лица; по весам костей — у пальцев свои
 * кости, они тоже в списке), всё ближе 0,22 м к глазу и выше линии под ним (по умолчанию в 12 см — ворот). Само тело
 * игра показывает, только когда смотрят себе под ноги и не на бегу (main.js). Код в шейдере есть у всех героев (одна
 * программа на всех), включён — только у своего: у него свои копии материалов со своими числами.
 * uFP: xyz — глаз в мире, w — на сколько ниже глаза режется тело (0 — выключено); uFPMask — по флагу на кость (0/1),
 * четыре в одном vec4.
 */
const FP_OFF = { value: new THREE.Vector4(0, 0, 0, 0) };
const FP_MASK0 = { value: Array.from({ length: 32 }, () => new THREE.Vector4(0, 0, 0, 0)) };
function addFP(sh, m) {
  sh.uniforms.uFP = (m && m.userData.fpU) || FP_OFF;
  sh.uniforms.uFPMask = (m && m.userData.fpMask) || FP_MASK0;
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nuniform vec4 uFP;\nuniform vec4 uFPMask[32];\nvarying vec3 vFPPos;\nvarying float vFPCut;')
    .replace(
      '#include <skinning_vertex>',
      `#include <skinning_vertex>
      vFPPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
      vFPCut = 0.0;
      #ifdef USE_SKINNING
      if (uFP.w > 0.0) {
        for (int k = 0; k < 4; k++) {
          int bi = int(skinIndex[k] + 0.5);
          if (bi < 128) vFPCut += skinWeight[k] * uFPMask[bi / 4][bi % 4];
        }
      }
      #endif`
    );
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform vec4 uFP;\nvarying vec3 vFPPos;\nvarying float vFPCut;')
    .replace(
      '#include <clipping_planes_fragment>',
      `#include <clipping_planes_fragment>
      if (uFP.w > 0.0) {
        vec3 fpD = vFPPos - uFP.xyz;
        if (vFPCut > 0.35 || dot(fpD, fpD) < 0.0484 || fpD.y > -uFP.w) discard;
      }`
    );
}
/** Материал героя для своего тела: копия со своими числами (программа та же, что у всех героев, — новой сборки нет). */
function fpMaterial(src) {
  const m = src.clone();
  m.userData = { fpU: { value: new THREE.Vector4(0, 0, 0, 0) }, fpMask: { value: Array.from({ length: 32 }, () => new THREE.Vector4(0, 0, 0, 0)) }, clothMask: src.userData.clothMask, windK: src.userData.windK };
  m.onBeforeCompile = src.onBeforeCompile;
  m.customProgramCacheKey = src.customProgramCacheKey;
  return m;
}

export const heroes = { list: [], byId: new Map(), props: {}, ready: false, onLoad: () => {} };
const templates = new Map();
const pending = new Map();
let manifestP = null;
let loader = null;

/** Список героев. Нет файла (например, в пробной версии одним файлом) — героев просто нет. */
export function loadManifest() {
  return (manifestP ||= (window.RYBAK_OFFLINE ? Promise.resolve({ ok: false }) : fetch('models/manifest.json'))
    .then((r) => (r.ok ? r.json() : { heroes: [] }))
    .catch(() => ({ heroes: [] }))
    .then((m) => {
      const all = Array.isArray(m.heroes) ? m.heroes : [];
      for (const h of all) heroes.byId.set(h.id, h);
      heroes.list = all.filter((h) => !h.npc); // скупщик и прочие жители бухты игроку не предлагаются
      heroes.props = m.props || {}; // рыба и предметы (models.js)
      heroes.ready = true;
      return heroes;
    }));
}
export const heroTemplate = (id) => templates.get(id) || null;
/**
 * Какой герой на самом деле будет показан: выбранный, а если такого нет (старое сохранение с персонажем из частей,
 * друг играет в старой версии) — первый из списка. Пусто — список ещё не пришёл или готовых моделей нет вовсе.
 */
export function heroOf(look) {
  const id = look && look.hero;
  if (id && heroes.byId.has(id)) return id;
  return heroes.list.length ? heroes.list[0].id : '';
}
/** Рост героя относительно обычного (1,76 м): здоровяк выше, коротышка ниже. */
export const heroTall = (id) => {
  const h = heroes.byId.get(id);
  return (h && h.tall) || 1;
};
/** Высота глаз героя над землёй — оттуда игрок смотрит от первого лица. */
export const heroEye = (look) => {
  const h = heroes.byId.get(heroOf(look));
  return (h && h.eye) || 1.62 * ((h && h.tall) || 1);
};
/** Загрузчик GLB. Распаковщик сжатой геометрии (WebAssembly) подключается при первом обращении. */
export function gltfLoader() {
  return import('three/addons/libs/meshopt_decoder.module.js').then((lib) => (loader ||= new GLTFLoader().setMeshoptDecoder(lib.MeshoptDecoder)));
}
export function loadHero(id) {
  if (templates.has(id)) return Promise.resolve(templates.get(id));
  if (pending.has(id)) return pending.get(id);
  // распаковщик сжатых моделей подключаем только когда герой и правда нужен: он запускает WebAssembly,
  // а пробной версии одним файлом это и не нужно, и запрещено
  const p = loadManifest().then(() => {
    const info = heroes.byId.get(id);
    if (!info) throw new Error('нет героя ' + id);
    return gltfLoader().then(
      (loader) =>
        new Promise((res, rej) => {
          loader.load(
            isTouch() && info.lite ? info.lite : info.file, // телефону — облегчённая копия
            (g) => {
              try {
                const t = prepare(g, info);
                templates.set(id, t);
                res(t);
                heroes.onLoad(id);
              } catch (e) {
                rej(e);
              }
            },
            undefined,
            rej
          );
        })
    );
  });
  pending.set(id, p);
  p.catch(() => pending.delete(id));
  return p;
}

const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _qi = new THREE.Quaternion();
const IDENT = new THREE.Quaternion();

/** Разбирает загруженную модель: где какая кость, куда герой смотрит, какого он роста, исходные ориентации костей. */
/** Роль кости по имени (ключ NAMES) — для маски ткани; не нашлась — null. */
function roleOf(name) {
  for (const k in NAMES) if (NAMES[k].test(name)) return k;
  return null;
}
function prepare(gltf, info) {
  const scene = gltf.scene;
  scene.updateMatrixWorld(true);
  const names = {};
  let mesh = null;
  scene.traverse((o) => {
    if (o.isSkinnedMesh) mesh = mesh || o;
    if (o.isBone) for (const k in NAMES) if (!names[k] && NAMES[k].test(o.name)) names[k] = o.name;
  });
  for (const k of NEED) if (!names[k]) throw new Error(`у героя ${info.id} нет кости ${k}`);
  if (!mesh) throw new Error(`у героя ${info.id} нет сетки`);
  const node = (k) => scene.getObjectByName(names[k]);
  const pos = (k) => new THREE.Vector3().setFromMatrixPosition(node(k).matrixWorld);
  // лицом к +Z: «влево» × «вверх» = «вперёд»
  const left = pos('aL').sub(pos('aR')).setY(0).normalize();
  const fwd = left.clone().cross(new THREE.Vector3(0, 1, 0)).normalize();
  const fix = new THREE.Quaternion().setFromUnitVectors(fwd, new THREE.Vector3(0, 0, 1));
  // рост и подошвы — по сетке в исходной позе
  mesh.computeBoundingBox();
  const box = mesh.boundingBox.clone().applyMatrix4(mesh.matrixWorld);
  const scale = HEIGHT / Math.max(1e-3, box.max.y - box.min.y);
  const lift = -box.min.y * scale;
  const rest = {}; // ориентации костей в исходной позе, в осях персонажа
  const at = {}; // положения суставов в осях персонажа, метры
  for (const k in names) {
    rest[k] = node(k).getWorldQuaternion(new THREE.Quaternion()).premultiply(fix);
    at[k] = pos(k).applyQuaternion(fix).multiplyScalar(scale).setY(pos(k).y * scale + lift);
  }
  // «исходная» стойка = как у куклы: руки и ноги прямо вниз. Для каждой кости — её ориентация в этой стойке.
  const canon = {};
  const swing = (a, b) => new THREE.Quaternion().setFromUnitVectors(at[b].clone().sub(at[a]).normalize(), DOWN);
  for (const k in names) canon[k] = rest[k].clone();
  for (const [a, b, hand] of [['aL', 'eL'], ['eL', 'hL', 'hL'], ['aR', 'eR'], ['eR', 'hR', 'hR'], ['lL', 'kL'], ['kL', 'fL', 'fL'], ['lR', 'kR'], ['kR', 'fR', 'fR']]) {
    const s = swing(a, b);
    canon[a] = s.clone().multiply(rest[a]);
    if (hand) canon[hand] = s.clone().multiply(rest[hand]);
  }
  // у героя с раскрытыми ладонями пальцы один раз сгибаем в кулак: иначе удочка лежит на открытой ладони
  if (info.hands === 'open') curlHands(mesh, node, rest, canon, at, fix, scale, lift);
  // середина кулака в осях кисти куклы (метры от запястья): туда ложится рукоять удилища
  const fist = {};
  const front = {};
  {
    const P = mesh.geometry.attributes.position;
    const SI = mesh.geometry.attributes.skinIndex;
    const SW = mesh.geometry.attributes.skinWeight;
    const all = mesh.skeleton.bones;
    const v = new THREE.Vector3();
    for (const s of ['L', 'R']) {
      const hand = node('h' + s);
      const own = new Set();
      all.forEach((b, i) => {
        for (let n = b; n && n.isBone; n = n.parent) if (n === hand) own.add(i);
      });
      const sum = new THREE.Vector3();
      const frame = rest['h' + s].clone().multiply(canon['h' + s].clone().invert()); // оси кисти куклы в исходной позе героя
      const inv = frame.clone().invert();
      const pts = [];
      for (let i = 0; i < P.count; i++) {
        let w = 0;
        for (let k = 0; k < 4; k++) if (own.has(SI.getComponent(i, k))) w += SW.getComponent(i, k);
        if (w < 0.85) continue;
        // вершины хранятся сжатыми, настоящий размер им возвращают кости — поэтому считаем через них
        mesh.applyBoneTransform(i, v.fromBufferAttribute(P, i)).applyMatrix4(mesh.matrixWorld).applyQuaternion(fix).multiplyScalar(scale);
        v.y += lift;
        const l = v.sub(at['h' + s]).applyQuaternion(inv).clone();
        pts.push(l);
        sum.add(l);
      }
      const n = pts.length;
      fist[s] = n ? sum.multiplyScalar(1 / n) : new THREE.Vector3(0, -0.085, 0.012);
      // «лицо» кулака — куда смотрят согнутые пальцы (средние фаланги): дальше всего от запястья.
      // Нужна, чтобы повернуть кулак пальцами под рукоять у любого героя: кулаки у моделей сжаты по-разному.
      const fr = new THREE.Vector3(0, -1, 0);
      if (n > 20) {
        const d = pts.map((p) => p.length()).sort((a, b) => a - b);
        const cut = d[Math.floor(n * 0.85)];
        const far = new THREE.Vector3();
        let m = 0;
        for (const p of pts) if (p.length() >= cut) far.add(p), m++;
        far.multiplyScalar(1 / m).sub(fist[s]);
        far.z = 0;
        if (far.lengthSq() > 1e-6) fr.copy(far).normalize();
      }
      front[s] = fr;
    }
  }
  mesh.frustumCulled = false; // кости уводят сетку далеко от исходных границ
  scene.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.receiveShadow = true;
    // ткань и кожа — матовые: металл из текстуры без отражений окружения даёт чёрные пятна, а слишком гладкие штаны блестят как пластик
    const m = o.material;
    m.metalnessMap = null;
    m.metalness = 0;
    m.onBeforeCompile = function (sh) {
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <roughnessmap_fragment>',
        'float roughnessFactor = roughness;\n#ifdef USE_ROUGHNESSMAP\n  roughnessFactor *= mix(0.55, 1.0, texture2D(roughnessMap, vRoughnessMapUv).g);\n#endif'
      ).replace('#include <color_fragment>', '#include <color_fragment>\n' + HERO_TONE);
      addRim(sh);
      addSky(sh, HERO_SKY[0], HERO_SKY[1]);
      addLightMap(sh); // под навесом темнее, ночью светят гирлянды (lightmap.js)
      addHeroWet(sh); // в дождь одежда темнеет и блестит (этап 45)
      addFP(sh, this); // своё тело от первого лица: у своего героя — свои числа (fpMaterial)
      addClothWind(sh, this.userData.clothMask, this.userData.windK); // ветер в одежде (этап 64)
    };
    m.customProgramCacheKey = () => 'hero-matte7' + skyKey(...HERO_SKY);
    m.userData.heroMat = true; // материал героя (для своего тела от первого лица — fpMaterial)
    if (o.isSkinnedMesh) {
      m.userData.clothMask = { value: clothMask(o.skeleton.bones, (b) => roleOf(b.name)) };
      m.userData.windK = { value: info.indoor ? 0 : 1 }; // кто всегда под крышей (скупщик за прилавком) — без ветра
    }
    m.needsUpdate = true;
  });
  const clips = {};
  for (const c of gltf.animations || []) clips[c.name] = c;
  return { info, scene, names, fix, scale, lift, canon, at, clips, fist, front, hipK: at.hips.y / PUPPET_HIP, forearm: at.eR.distanceTo(at.hR) };
}

/**
 * Сгибает пальцы раскрытой кисти в кулак — прямо в сетке, один раз при загрузке.
 * В осях кисти куклы: −Y — к кончикам пальцев, ладонь смотрит внутрь (у правой +X, у левой −X), +Z — к большому пальцу.
 * Всё, что дальше линии костяшек, наматывается на воображаемый валик со стороны ладони.
 */
function curlHands(mesh, node, rest, canon, at, fix, scale, lift) {
  const P = mesh.geometry.attributes.position;
  const N = mesh.geometry.attributes.normal;
  const SI = mesh.geometry.attributes.skinIndex;
  const SW = mesh.geometry.attributes.skinWeight;
  const all = mesh.skeleton.bones;
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  for (const s of ['L', 'R']) {
    const hand = node('h' + s);
    const hi = all.indexOf(hand);
    // из хранимых координат вершины — в оси кисти куклы (метры) и обратно
    const A = new THREE.Matrix4().copy(mesh.bindMatrixInverse).multiply(hand.matrixWorld).multiply(mesh.skeleton.boneInverses[hi]).multiply(mesh.bindMatrix).premultiply(mesh.matrixWorld);
    const C = new THREE.Matrix4().compose(new THREE.Vector3(0, lift, 0), fix, new THREE.Vector3(scale, scale, scale));
    const frame = rest['h' + s].clone().multiply(canon['h' + s].clone().invert());
    const F = new THREE.Matrix4().compose(at['h' + s], frame, new THREE.Vector3(1, 1, 1));
    const toHand = new THREE.Matrix4().copy(F).invert().multiply(C).multiply(A);
    const fromHand = toHand.clone().invert();
    const toN = new THREE.Matrix3().setFromMatrix4(toHand);
    const fromN = new THREE.Matrix3().setFromMatrix4(fromHand);
    const ids = [];
    let len = 0;
    for (let i = 0; i < P.count; i++) {
      let w = 0;
      for (let k = 0; k < 4; k++) if (SI.getComponent(i, k) === hi) w += SW.getComponent(i, k);
      if (w < 0.9) continue;
      ids.push(i);
      len = Math.max(len, -v.fromBufferAttribute(P, i).applyMatrix4(toHand).y);
    }
    const hinge = len * 0.5; // линия костяшек
    const r = (len - hinge) / 2.9; // валик: пальцы обходят его почти на пол-оборота
    const ps = s === 'R' ? 1 : -1;
    // середина толщины пальцев: гнём вокруг неё, чтобы тыльная сторона не растягивалась вдвое
    let mid = 0;
    let cnt = 0;
    for (const i of ids) {
      v.fromBufferAttribute(P, i).applyMatrix4(toHand);
      if (-v.y - hinge > 0) {
        mid += ps * v.x;
        cnt++;
      }
    }
    mid /= Math.max(1, cnt);
    for (const i of ids) {
      v.fromBufferAttribute(P, i).applyMatrix4(toHand);
      const u = -v.y - hinge;
      if (u <= 0) continue;
      const phi = Math.min(u / r, 3.3);
      const rho = r - (ps * v.x - mid);
      const over = u - phi * r; // что не поместилось в дугу — дальше по касательной
      const c = Math.cos(phi);
      const sn = Math.sin(phi);
      v.set(ps * (mid + r - rho * c + over * sn), -hinge - rho * sn - over * c, v.z).applyMatrix4(fromHand);
      P.setXYZ(i, v.x, v.y, v.z);
      if (N) {
        n.fromBufferAttribute(N, i).applyMatrix3(toN).normalize();
        const nx = ps * n.x;
        n.set(ps * (nx * c - n.y * sn), nx * sn + n.y * c, n.z).applyMatrix3(fromN).normalize();
        N.setXYZ(i, n.x, n.y, n.z);
      }
    }
    P.needsUpdate = true;
    if (N) N.needsUpdate = true;
  }
}

export class HeroBody {
  constructor(tpl) {
    this.tpl = tpl;
    const wrap = (this.wrap = new THREE.Group());
    wrap.quaternion.copy(tpl.fix);
    wrap.scale.setScalar(tpl.scale);
    wrap.position.y = tpl.lift;
    const model = (this.model = cloneSkinned(tpl.scene));
    wrap.add(model);
    const bones = (this.bones = {});
    for (const k in tpl.names) bones[k] = model.getObjectByName(tpl.names[k]);
    this.hipRest = bones.hips.position.clone();
    // порядок обхода: родитель раньше ребёнка
    const key = new Map();
    for (const k in bones) key.set(bones[k], k);
    this.chain = [];
    const index = new Map();
    wrap.traverse((o) => {
      if (o.isMesh) return;
      index.set(o, this.chain.length);
      this.chain.push({ node: o, parent: o === wrap ? -1 : index.get(o.parent), key: key.get(o) || null, w: new THREE.Quaternion() });
    });
    // анимации модели: стойка, шаг, бег
    this.mixer = new THREE.AnimationMixer(model);
    this.act = {};
    for (const n of ['idle', 'walk', 'run']) {
      if (!tpl.clips[n]) continue;
      const a = (this.act[n] = this.mixer.clipAction(tpl.clips[n]));
      a.play();
      a.setEffectiveWeight(n === 'idle' ? 1 : 0);
    }
    this.legs = 0; // 0 — ноги и таз из анимаций модели, 1 — как у куклы (сидим, танцуем)
    this.up = 1; // корпус и левая рука: 0 — из анимаций модели (просто стоим или идём), 1 — поза куклы (жест, заброс, вываживание)
    this.right = 1; // правая рука: 0 — из анимаций (руки пустые), 1 — держит удочку, как у куклы
    // точка хвата: оси как у предплечья куклы, размер не зависит от масштаба модели
    const grip = (this.grip = new THREE.Group());
    const inv = tpl.canon.hR.clone().invert();
    grip.quaternion.copy(inv);
    grip.scale.setScalar(1 / tpl.scale);
    grip.position.copy(_v.copy(tpl.fist.R).applyQuaternion(inv)).divideScalar(tpl.scale); // удочка проходит через середину кулака
    bones.hR.add(grip);
    // левый кулак: туда ложатся рыба на открытке и кружка с чаем (этап 45) — так они идут за рукой и в записанных
    // движениях, а не за невидимой куклой
    const gripL = (this.gripL = new THREE.Group());
    const invL = tpl.canon.hL.clone().invert();
    gripL.quaternion.copy(invL);
    gripL.scale.setScalar(1 / tpl.scale);
    gripL.position.copy(_v.copy(tpl.fist.L).applyQuaternion(invL)).divideScalar(tpl.scale);
    bones.hL.add(gripL);
    this.pq = {};
    for (const k of ['hips', 'torso', 'head', 'aR', 'eR', 'aL', 'eL', 'lR', 'kR', 'lL', 'kL']) this.pq[k] = new THREE.Quaternion();
    this.want = {};
    for (const k in tpl.canon) this.want[k] = new THREE.Quaternion();
    this.mq = {}; // поза записанного движения (mocap.js): повороты суставов куклы
    this.mhip = new THREE.Vector3();
  }
  dispose() {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.model);
    if (this.wrap.parent) this.wrap.parent.remove(this.wrap);
  }
  /** J — суставы куклы с уже выставленной позой; st — то же состояние, что получает кукла. */
  update(dt, st, J) {
    const { canon, hipK, scale } = this.tpl;
    const sp = st.speed || 0;
    // 1) анимации модели
    const run = this.act.run ? sstep(4.6, 6.2, sp) : 0;
    const walk = this.act.walk ? sstep(0.2, 1.1, sp) * (1 - run) : 0;
    if (this.act.idle) this.act.idle.setEffectiveWeight(Math.max(0, 1 - walk - run));
    if (this.act.walk) {
      this.act.walk.setEffectiveWeight(walk);
      this.act.walk.timeScale = clamp(sp / 2.9, 0.7, 1.7);
    }
    if (this.act.run) {
      this.act.run.setEffectiveWeight(run);
      this.act.run.timeScale = clamp(sp / 6.4, 0.8, 1.25);
    }
    this.mixer.update(st.snap ? 0 : dt);
    const clips = !!this.act.idle;
    // Записанное движение (жест, танец, «оглядеться»): st.mocap = { clip, t, w, arm }. Оно ведёт всё тело — ноги, корпус,
    // левую руку, а правую — только когда в ней нет удочки (arm).
    const M = st.mocap && st.mocap.w > 0.001 && sampleMocap(st.mocap.clip, st.mocap.t, this.mq, this.mhip) ? st.mocap : null;
    // ноги по кукле: сидя, в танце, без клипов, в записанном движении — и когда кукла сама ставит ноги (этап 55: упор
    // в бою, стопы на склоне и у ступени — st.legs)
    const legsWant = st.sit || st.emote === 'dance' || !clips || M || st.legs ? 1 : 0;
    this.legs = st.snap ? legsWant : this.legs + (legsWant - this.legs) * Math.min(1, dt * 8);
    const L = this.legs;
    // пока руки ничем не заняты, корпус и рука живут анимацией модели: походка и стойка выходят естественнее
    const calm = clips && !legsWant && !st.emote && !st.variant && !st.act;
    const upWant = calm && (st.mode === 'hold' || st.mode === 'idle') ? 0 : 1;
    const rightWant = calm && st.mode === 'idle' ? 0 : 1;
    const kf = st.snap ? 1 : Math.min(1, dt * 7);
    this.up += (upWant - this.up) * kf;
    this.right += (rightWant - this.right) * kf;
    const U = this.up;
    const R = this.right;
    // 2) повороты суставов куклы в осях персонажа
    const P = this.pq;
    P.hips.copy(J.hips.quaternion);
    P.torso.multiplyQuaternions(P.hips, J.torso.quaternion);
    P.head.multiplyQuaternions(P.torso, J.head.quaternion);
    P.aR.multiplyQuaternions(P.torso, J.aR.quaternion);
    P.eR.multiplyQuaternions(P.aR, J.eR.quaternion);
    P.aL.multiplyQuaternions(P.torso, J.aL.quaternion);
    P.eL.multiplyQuaternions(P.aL, J.eL.quaternion);
    P.lR.multiplyQuaternions(P.hips, J.lR.quaternion);
    P.kR.multiplyQuaternions(P.lR, J.kR.quaternion);
    P.lL.multiplyQuaternions(P.hips, J.lL.quaternion);
    P.kL.multiplyQuaternions(P.lL, J.kL.quaternion);
    // 3) чего хотим от каждой кости героя
    const W = this.want;
    const set = (k, q) => canon[k] && W[k].multiplyQuaternions(q, canon[k]);
    set('hips', P.hips);
    // наклон корпуса раскладываем по трём позвонкам
    _qi.copy(P.hips).invert();
    _q2.multiplyQuaternions(_qi, P.torso); // корпус относительно таза
    if (canon.spine1 && canon.spine2) {
      set('spine', _q.copy(IDENT).slerp(_q2, 0.34).premultiply(P.hips));
      set('spine1', _q.copy(IDENT).slerp(_q2, 0.68).premultiply(P.hips));
      set('spine2', P.torso);
    } else set('spine', P.torso);
    _qi.copy(P.torso).invert();
    _q2.multiplyQuaternions(_qi, P.head);
    if (canon.neck) set('neck', _q.copy(IDENT).slerp(_q2, 0.4).premultiply(P.torso));
    set('head', P.head);
    set('shL', P.torso);
    set('shR', P.torso);
    set('aL', P.aL);
    set('eL', P.eL);
    set('hL', P.eL);
    set('aR', P.aR);
    set('eR', P.eR);
    set('hR', P.eR);
    set('lL', P.lL);
    set('kL', P.kL);
    set('fL', P.kL);
    set('lR', P.lR);
    set('kR', P.kR);
    set('fR', P.kR);
    if (M) {
      // поворот кости = поворот сустава куклы из клипа × её исходная ориентация — так же, как для позы куклы
      for (const k in this.mq) {
        if (!canon[k] || (GROUP[k] === 3 && !M.arm) || (M.keepL && LEFT_ARM[k])) continue;
        W[k].slerp(_q.multiplyQuaternions(this.mq[k], canon[k]), M.w);
      }
    }
    // 4) сверху вниз по скелету: мировая ориентация родителя известна — считаем свою локальную
    const chain = this.chain;
    for (let i = 0; i < chain.length; i++) {
      const c = chain[i];
      const k = c.key;
      if (c.parent < 0) {
        c.w.copy(c.node.quaternion);
        continue;
      }
      const pw = chain[c.parent].w;
      if (k && canon[k]) {
        // armsDown (своё тело от первого лица на ходу, 0…1): корпус, плечи и руки — по позе куклы (прямо, руки висят),
        // ноги — как обычно (шаг и бег модели). Записанный бег наклоняет корпус вперёд, и плечи выходили под глаза
        const gw = GROUP[k] === 1 ? L : GROUP[k] === 2 ? U : GROUP[k] === 3 ? R : 1;
        const w = st.armsDown && UPPER[k] ? Math.max(gw, st.armsDown) : gw;
        if (w > 0.001) {
          _q.copy(pw).invert().multiply(W[k]);
          if (w >= 0.999) c.node.quaternion.copy(_q);
          else c.node.quaternion.slerp(_q, w);
        }
        if (k === 'hips') {
          // таз: высота и смещение — от куклы, когда сидим; иначе на месте
          _v.set(J.hips.position.x, (J.hips.position.y - PUPPET_HIP) * hipK, J.hips.position.z);
          if (M) _v.addScaledVector(this.mhip, this.tpl.at.hips.y * M.w); // приседания и шаги танца: сдвиг таза в долях его высоты
          _v.multiplyScalar(L / scale);
          _q.copy(pw).invert();
          c.node.position.copy(this.hipRest).add(_v.applyQuaternion(_q));
        }
      }
      c.w.multiplyQuaternions(pw, c.node.quaternion);
    }
  }
  /**
   * Своё тело от первого лица: голова, шея и руки не рисуются, как и всё у самых глаз (шейдер — addFP). eye — где глаз
   * в мире (камера); null — выключить; cut — на сколько ниже глаза тело режется (0,12 — ворот).
   * Копии материалов заводятся при первом включении и остаются.
   */
  setFP(eye, cut = 0.12) {
    if (!eye && !this.fp) return;
    if (!this.fp) {
      const mask = new Set();
      const B = this.bones;
      // руки — от плечевой кости со всеми пальцами (плечи остаются: глядя вниз, их видно по краям, как свои), голова — от шеи
      for (const k of ['aL', 'aR', B.neck ? 'neck' : 'head']) if (B[k]) B[k].traverse((o) => o.isBone && mask.add(o));
      this.fp = [];
      this.model.traverse((o) => {
        // только сетка героя: удочка и улов тоже висят на костях кисти, но у них свои материалы (их прячет игра)
        if (!o.isMesh || !(Array.isArray(o.material) ? o.material[0] : o.material).userData.heroMat) return;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        const fp = mats.map(fpMaterial);
        const bones = o.skeleton ? o.skeleton.bones : [];
        for (const m of fp) {
          const v = m.userData.fpMask.value;
          bones.forEach((b, i) => {
            if (i < 128 && mask.has(b)) v[i >> 2].setComponent(i & 3, 1);
          });
          this.fp.push(m.userData.fpU.value);
        }
        o.material = Array.isArray(o.material) ? fp : fp[0];
      });
    }
    for (const u of this.fp) {
      if (eye) u.set(eye.x, eye.y, eye.z, Math.max(0.01, cut));
      else u.w = 0;
    }
  }
}

// чьей воле подчиняется кость: 1 — ноги и таз, 2 — корпус и левая рука, 3 — правая рука; голова всегда смотрит, куда кукла
// левая рука — от плеча до кисти (её не трогает клип с keepL: в ней вещь)
const LEFT_ARM = { aL: 1, eL: 1, hL: 1 };
const UPPER = { spine: 1, spine1: 1, spine2: 1, shL: 1, shR: 1, aL: 1, eL: 1, hL: 1, aR: 1, eR: 1, hR: 1 };
const GROUP = { hips: 1, lL: 1, kL: 1, fL: 1, lR: 1, kR: 1, fR: 1, spine: 2, spine1: 2, spine2: 2, shL: 2, aL: 2, eL: 2, hL: 2, shR: 3, aR: 3, eR: 3, hR: 3 };

/** Цвета запасных рук от первого лица (их видно, только если модель героя не загрузилась): рукав, перчатка, кожа. */
export function fpLook(look) {
  const id = heroOf(look);
  const h = heroes.byId.get(id);
  const f = (h && h.fp) || {};
  // bare — короткий рукав: предплечье голое; иначе рукав цвета куртки
  return { hero: id, top: f.bare ? 3 : 1, topC: f.sleeve || '#f6c21c', topC2: f.sleeve2 || f.sleeve || '#2a2f3a', gloves: f.glove ? 1 : 0, gloveC: f.glove || '#2a2f3a', skin: f.skin || '#f3c9a3' };
}
