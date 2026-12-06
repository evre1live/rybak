// Тени объёмных облаков на земле, воде, моделях и героях (этап 58).
//
// Карту снимает gfx.js (cloudShade → CloudVol.shadow в cloudvol.js): над землёй вокруг камеры, ±1,5 км, в каждой точке —
// сколько солнца доходит до земли сквозь слой облаков. Материалы читают её по своему положению в мире: точка сносится
// вдоль луча солнца на высоту 0 (там карта) — тень ложится и на склон, и на крышу, и на галерею маяка там, где её даёт
// облако над головой. Заслоняется только свет солнца (cloudLights): свет неба остаётся, поэтому в тени облака видно всё,
// а не черно, и то, что и так в тени (под навесом, за скалой), темнее не становится.
// Пока карты нет (не «Высокая» и не «Кино», ночь, сплошная пелена, ?cloudsh=0) — прежний рисунок шума (surface.js, UNDER_F).
import * as THREE from 'three';

/**
 * Общие числа: uCloudSh — карта; uCloudShM — xy: её середина (мир x, z), z — 1 / сторона, w — есть ли карта;
 * uCloudSun — xy: снос точки вдоль луча солнца на высоту 0 (на метр высоты), z — сила тени.
 */
export const cloudU = {
  uCloudSh: { value: null },
  uCloudShM: { value: new THREE.Vector4(0, 0, 1, 0) },
  uCloudSun: { value: new THREE.Vector4(0, 0, 0, 0) }
};

/** Объявления и cloudSunT(wp): 1 — солнце облаками не заслонено. У краёв карты тень сходит на нет. */
export const CLOUD_GLSL = /* glsl */ `
uniform sampler2D uCloudSh;
uniform vec4 uCloudShM, uCloudSun;
float cloudSunT(vec3 wp) {
  vec2 q = (wp.xz + uCloudSun.xy * wp.y - uCloudShM.xy) * uCloudShM.z + 0.5;
  float e = smoothstep(0.0, 0.08, q.x) * smoothstep(1.0, 0.92, q.x) * smoothstep(0.0, 0.08, q.y) * smoothstep(1.0, 0.92, q.y);
  return 1.0 - uCloudSun.z * e * (1.0 - texture2D(uCloudSh, q).r);
}
`;

const DIR_AT = 'getDirectionalLightInfo( directionalLight, directLight );';
/**
 * Свет three.js (lights_fragment_begin), где солнце (направленный свет) заслоняют облака: wp — имя переменной
 * с положением точки в мире. Под облаком и неба видно меньше — свет неба там на пятую часть слабее: иначе тень
 * облака в ярком мультяшном свете игры выходила едва заметной. Кусок берётся в миг сборки шейдера — со всеми
 * правками (свет ламп в комнате, lights.js).
 */
export const cloudLights = (wp) =>
  `float cloudT = uCloudShM.w > 0.5 ? cloudSunT(${wp}) : 1.0;\n` +
  THREE.ShaderChunk.lights_fragment_begin.replace(DIR_AT, DIR_AT + '\n\t\tdirectLight.color *= cloudT;') +
  '\n#if defined( RE_IndirectDiffuse )\nirradiance *= 1.0 - 0.2 * (1.0 - cloudT);\n#endif\n';

/** Вписать тени облаков в шейдер стандартного материала (из onBeforeCompile): wp — имя переменной с положением в мире. */
export function addCloudShade(sh, wp) {
  Object.assign(sh.uniforms, cloudU);
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + CLOUD_GLSL).replace('#include <lights_fragment_begin>', cloudLights(wp));
}

/** На время чужого снимка (значки, осмотр вещи — своя сцена у начала координат): без карты. Возвращает «вернуть как было». */
export function cloudShadeOff() {
  const M = cloudU.uCloudShM.value;
  const w = M.w;
  M.w = 0;
  return () => (M.w = w);
}
