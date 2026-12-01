// Отражения для металла и глянца: катушка, кольца удилища, лак лодки, мокрая чешуя рыбы.
// В игре (этап 44) в них отражается небо этой минуты: раз в несколько секунд кубическая камера снимает только небо
// с облаками (слой SKY_LAYER) и three готовит из снимка размытые отражения (PMREM) — закат, тучи, вспышка молнии.
// Значки предметов рисует отдельный рендерер: им — прежняя нарисованная панорама (iconEnv).
import * as THREE from 'three';

/** Хром: скоба лесоукладывателя, бортик шпули, ручка. Цвет — по вершинам. */
export const METAL_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: 0.27 });
/** Глянцевая краска и анодированный алюминий: корпус и шпуля катушки. */
export const GLOSS_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.35, roughness: 0.3 });
/** Пропускные кольца удилища. */
export const RING_MAT = new THREE.MeshStandardMaterial({ color: '#d5dbe4', metalness: 1, roughness: 0.25 });
const MATS = [METAL_MAT, GLOSS_MAT, RING_MAT];

function panorama() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d');
  const sky = g.createLinearGradient(0, 0, 0, 128);
  sky.addColorStop(0, '#2f7fe0');
  sky.addColorStop(0.36, '#8fcaff');
  sky.addColorStop(0.5, '#f3fbff');
  sky.addColorStop(0.52, '#3fb8c8');
  sky.addColorStop(0.7, '#8a5a2c');
  sky.addColorStop(1, '#3a2412');
  g.fillStyle = sky;
  g.fillRect(0, 0, 256, 128);
  // солнце и светлые облака
  const sun = g.createRadialGradient(70, 26, 0, 70, 26, 34);
  sun.addColorStop(0, 'rgba(255,255,255,1)');
  sun.addColorStop(0.2, 'rgba(255,248,220,0.95)');
  sun.addColorStop(1, 'rgba(255,240,200,0)');
  g.fillStyle = sun;
  g.fillRect(0, 0, 256, 128);
  g.fillStyle = 'rgba(255,255,255,0.85)';
  for (const [x, y, w, h] of [[150, 40, 46, 9], [205, 30, 34, 7], [20, 48, 30, 6]]) {
    g.beginPath();
    g.ellipse(x, y, w / 2, h / 2, 0, 0, 7);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const tex = panorama();
for (const m of MATS) {
  m.envMap = tex;
  m.envMapIntensity = 1;
}
let envK = 1;
/** Сила отражений по времени суток: днём 1, ночью почти нет (живое небо ночью и так тёмное — гасим вдвое меньше). */
export function setEnvLight(k) {
  envK = live ? 0.5 + 0.5 * k : k;
  for (const m of MATS) m.envMapIntensity = envK * (m.userData.envBase ?? 1);
}
/** Отражение неба на материал готовой модели (снасти): base — его сила днём. */
export function addEnvMat(m, base = 1) {
  m.envMap = skyEnv();
  m.userData.envBase = base;
  m.envMapIntensity = envK * base;
  if (!MATS.includes(m)) MATS.push(m);
}

// ───── живое небо в отражениях (этап 44) ─────
let live = null;
/** Что отражать: живое небо (если оно есть) или нарисованная панорама. */
export const skyEnv = () => (live ? live.rt.texture : tex);
/** Нарисованная панорама — для значков (у них свой рендерер, чужие буферы ему не годятся). */
export const iconEnv = () => tex;
export const isLiveEnv = (t) => !!live && t === live.rt.texture;
/**
 * Завести живое небо: renderer — рендерер игры. Зовётся до того, как собраны шейдеры: материалы сразу получают
 * будущую текстуру отражений (первый снимок — пустой, небо придёт с setSkyScene/updateSkyEnv), и потом их шейдеры
 * не пересобираются.
 */
export function initSkyEnv(renderer, skyLayer) {
  if (live) return;
  // ?skyenv=0 — прежняя нарисованная панорама (для сравнения и на случай беды)
  if (typeof location !== 'undefined' && new URLSearchParams(location.search).get('skyenv') === '0') return;
  const cube = new THREE.WebGLCubeRenderTarget(64, { type: THREE.HalfFloatType });
  const cam = new THREE.CubeCamera(1, 5000, cube);
  cam.layers.set(skyLayer);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const rt = pmrem.fromCubemap(cube.texture);
  live = { cube, cam, pmrem, rt, renderer, scene: null, next: 0, step: -1, at: new THREE.Vector3() };
  for (const m of MATS) m.envMap = rt.texture;
}
export function setSkyScene(scene) {
  if (live) live.scene = scene;
}
/**
 * Обновить отражения неба: раз в три секунды. Снимок разнесён по кадрам — по одной стороне куба за кадр, на седьмом
 * кадре размытие (PMREM): так ни один кадр не тяжелеет больше чем на долю миллисекунды (целиком снимок стоил на
 * Apple M4 1,3–3,3 мс). force — начать сейчас (сменилась погода); all — снять целиком в этом же кадре (за заставкой).
 * pos — где камера.
 */
export function updateSkyEnv(pos, force = false, all = false) {
  if (!live || !live.scene) return false;
  const now = performance.now();
  if (live.step < 0) {
    if (!force && !all && now < live.next) return false;
    live.step = 0;
    live.at.copy(pos);
  }
  const r = live.renderer;
  const prev = r.getRenderTarget();
  const auto = r.shadowMap.autoUpdate;
  const need = r.shadowMap.needsUpdate;
  r.shadowMap.autoUpdate = false;
  r.shadowMap.needsUpdate = false;
  // матрицы мира в этом кадре уже посчитаны — снимки неба их не пересчитывают
  const mwa = live.scene.matrixWorldAutoUpdate;
  live.scene.matrixWorldAutoUpdate = false;
  let face = false;
  if (all) {
    live.cam.position.copy(pos);
    live.cam.updateMatrixWorld();
    live.cam.update(r, live.scene);
    live.step = 6;
  } else if (live.step < 6) {
    // одна сторона куба — с того места, где камера была в начале снимка (небо далеко: полшага в сторону не видно)
    if (live.step === 0) {
      live.cam.position.copy(live.at);
      live.cam.updateMatrixWorld();
    }
    r.setRenderTarget(live.cube, live.step);
    r.render(live.scene, live.cam.children[live.step]);
    live.step++;
    face = true;
  }
  live.scene.matrixWorldAutoUpdate = mwa;
  let done = false;
  if (live.step === 6 && (all || !face)) {
    // размытие — в следующем кадре после последней стороны
    live.pmrem.fromCubemap(live.cube.texture, live.rt);
    live.step = -1;
    live.next = now + 3000;
    done = true;
  }
  r.shadowMap.autoUpdate = auto;
  r.shadowMap.needsUpdate = need;
  r.setRenderTarget(prev);
  return done;
}
