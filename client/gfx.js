// Отрисовка: рендерер, пост-обработка (свечение, цветокоррекция), уровни качества.
//
// «Высокое» качество устроено так, чтобы встроенная графика ноутбука держала 60 кадров:
//   0) через кадр — отражение мира в воде: сцена глазами зеркальной камеры в буфер половинного размера;
//   1) сцена — один раз в буфер с запасом яркости и сглаживанием;
//   2) свечение — цепочка маленьких буферов (от четверти экрана и мельче);
//   3) затенение в углах — два прохода в половину разрешения по глубине сцены;
//   4) один проход на экран: сцена × затенение + свечение, цвет, виньетка, тональная кривая.
// Каждый лишний проход во весь экран на таких видеокартах стоит дорого, поэтому он ровно один.
import * as THREE from 'three';
import { yieldNow } from './perf.js';
import { surfaceU, detail, SKY_LAYER } from './surface.js';
import { skyEnv, isLiveEnv } from './env.js';
import { PAL } from './palette.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { CloudVol, SH_SPAN } from './cloudvol.js';
import { cloudU } from './cloudsh.js';

// Тональная кривая — своя, одна на все уровни качества: насыщенность → «подошва» и контраст по яркости → оттенок теней
// и светов → сжатие светов. Числа — из палитры (palette.js).
// Стандартная «нейтральная» кривая three.js вычитает из каждого канала одно и то же число (до 0,04): у насыщенных цветов
// наименьший канал уходит в ноль (трава становится кислотной, кожа — оранжевой), а тёмные краски моделей — в чёрное
// и меняют оттенок (чёрное худи выходило коричневым). Здесь то же самое делается по яркости: цвет темнеет, оттенок остаётся.
// Для подбора: ?tone=насыщенность,контраст,подошва — поверх палитры
const toneQ = (typeof location !== 'undefined' ? new URLSearchParams(location.search).get('tone') || '' : '').split(',').map(Number);
export const TONE = {};
const TONE_BASE = THREE.ShaderChunk.tonemapping_pars_fragment;
const f3 = (v) => `vec3( ${v.map((x) => x.toFixed(3)).join(', ')} )`;
/** Вписать тональную кривую палитры в шейдеры. Действует на всё, что будет собрано после вызова. */
export function setTone() {
  const P = PAL.tone;
  Object.assign(TONE, { sat: toneQ[0] || P.sat, vib: P.vib || 0, con: toneQ[1] || P.con, toe: Number.isFinite(toneQ[2]) && toneQ.length > 2 ? toneQ[2] : P.toe, sh: P.sh || [1, 1, 1], hi: P.hi || [1, 1, 1] });
  const T = TONE;
  const split = [...T.sh, ...T.hi].some((v) => Math.abs(v - 1) > 1e-4);
  THREE.ShaderChunk.tonemapping_pars_fragment = TONE_BASE.replace(
    'vec3 CustomToneMapping( vec3 color ) { return color; }',
    /* glsl */ `vec3 CustomToneMapping( vec3 color ) {
	const vec3 W = vec3( 0.2126, 0.7152, 0.0722 );
	color *= toneMappingExposure;
	float l = dot( color, W );
	${
    T.vib
      ? `// «живость»: блёклым цветам насыщенности добавляется больше, чем уже ярким
	float mx = max( color.r, max( color.g, color.b ) );
	float sat = ${T.sat.toFixed(3)} + ${T.vib.toFixed(3)} * ( 1.0 - ( mx - min( color.r, min( color.g, color.b ) ) ) / max( mx, 1e-4 ) );
	color = max( mix( vec3( l ), color, sat ), 0.0 );`
      : `color = max( mix( vec3( l ), color, ${T.sat.toFixed(3)} ), 0.0 );`
  }
	l = max( dot( color, W ), 1e-5 );
	float toe = l < 0.08 ? l - 6.25 * l * l : 0.04;
	float l2 = max( l - ${T.toe.toFixed(3)} * toe, 0.0 );
	l2 = 0.18 * pow( l2 / 0.18, ${T.con.toFixed(3)} );
	color *= l2 / l;
	${
    split
      ? `// тени уходят в один оттенок, света — в другой; яркость при этом та же
	vec3 tint = mix( ${f3(T.sh)}, ${f3(T.hi)}, smoothstep( 0.03, 0.55, l2 ) );
	color *= tint / dot( tint, W );`
      : ''
  }
	const float StartCompression = 0.8 - 0.04;
	const float Desaturation = 0.15;
	float peak = max( color.r, max( color.g, color.b ) );
	if ( peak < StartCompression ) return color;
	float d = 1. - StartCompression;
	float newPeak = 1. - d * d / ( peak + d - StartCompression );
	color *= newPeak / peak;
	float g = 1. - 1. / ( Desaturation * ( peak - newPeak ) + 1. );
	return mix( color, vec3( newPeak ), g );
}`
  );
}
setTone();

// Край карты теней. Тени считаются в квадрате вокруг игрока (world.js); за его пределами их нет вовсе, и на земле была
// видна прямая граница «здесь тени есть, а здесь уже нет». Теперь к краю квадрата тень плавно сходит на нет.
{
  const C = THREE.ShaderChunk;
  const mark = ') * 0.2;';
  if (C.shadowmap_pars_fragment.includes(mark))
    C.shadowmap_pars_fragment = C.shadowmap_pars_fragment.replace(
      mark,
      mark + '\n\t\t\t\tvec2 shEdge = abs( shadowCoord.xy - 0.5 ) * 2.0;\n\t\t\t\tshadow = mix( shadow, 1.0, smoothstep( 0.84, 1.0, max( shEdge.x, shEdge.y ) ) );'
    );
}

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
// яркие места сцены → четверть разрешения (4 выборки накрывают блок 4×4 точки)
const PRE = `uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uThreshold; varying vec2 vUv;
  vec3 pick(vec2 o){ vec3 c = texture2D(tSrc, vUv + uTexel * o).rgb;
    // «Не число» в кадре (сбой в шейдере какого-нибудь материала на незнакомом железе) в свечение не идёт: размытие
    // разносило его по соседям, и вокруг чёрной точки расплывался белый ореол. Сравнение с «не числом» всегда ложно.
    if (!(abs(c.r) + abs(c.g) + abs(c.b) < 1e6)) c = vec3(0.0);
    c = clamp(c, vec3(0.0), vec3(12.0));
    return c * smoothstep(uThreshold, uThreshold + 0.12, dot(c, vec3(0.2126, 0.7152, 0.0722))); }
  void main(){ gl_FragColor = vec4((pick(vec2(-1.0, -1.0)) + pick(vec2(1.0, -1.0)) + pick(vec2(-1.0, 1.0)) + pick(vec2(1.0, 1.0))) * 0.25, 1.0); }`;
// уменьшение вдвое с размытием
const DOWN = `uniform sampler2D tSrc; uniform vec2 uTexel; varying vec2 vUv;
  void main(){ vec3 s = texture2D(tSrc, vUv).rgb * 4.0;
    s += texture2D(tSrc, vUv + uTexel * vec2(-1.0, -1.0)).rgb + texture2D(tSrc, vUv + uTexel * vec2(1.0, -1.0)).rgb;
    s += texture2D(tSrc, vUv + uTexel * vec2(-1.0, 1.0)).rgb + texture2D(tSrc, vUv + uTexel * vec2(1.0, 1.0)).rgb;
    gl_FragColor = vec4(s * 0.125, 1.0); }`;
// увеличение вдвое с размытием + слой того же размера
const UP = `uniform sampler2D tSrc; uniform sampler2D tAdd; uniform vec2 uTexel; varying vec2 vUv;
  void main(){ vec2 o = uTexel * 0.5;
    vec3 s = texture2D(tSrc, vUv + vec2(-2.0 * o.x, 0.0)).rgb + texture2D(tSrc, vUv + vec2(2.0 * o.x, 0.0)).rgb;
    s += texture2D(tSrc, vUv + vec2(0.0, -2.0 * o.y)).rgb + texture2D(tSrc, vUv + vec2(0.0, 2.0 * o.y)).rgb;
    s += (texture2D(tSrc, vUv + vec2(-o.x, o.y)).rgb + texture2D(tSrc, vUv + o).rgb + texture2D(tSrc, vUv - o).rgb + texture2D(tSrc, vUv + vec2(o.x, -o.y)).rgb) * 2.0;
    gl_FragColor = vec4(texture2D(tAdd, vUv).rgb + s / 12.0, 1.0); }`;
// Мягкое затенение в углах — по буферу глубины, в половину разрешения. Для каждой точки восемь проб вокруг (в радиусе
// метра в мире): чем больше соседей «нависает» над поверхностью, тем темнее. Нормаль берётся из самой глубины.
// uProj: tg половины угла обзора по x и по y, ближняя и дальняя плоскости.
// Глубина для затенения и отскока — точно по точкам буфера (texelFetch), а место — по середине той же точки. Прежде
// глубину брали фильтром «ближайшая» в точке посередине между соседями: буфер затенения вдвое меньше кадра, отскока —
// в восемь раз, и середина его точки приходится ровно на границу точек кадра. Какую из двух соседних точек взять, решало
// округление — по-разному в разных строках, — и место на ровном полу уходило на полточки то вглубь, то к глазу: пол
// «затенял» сам себя полосами поперёк досок (его жалоба 4 декабря — полосы на настиле под катушкой)
// Глубина буфера → расстояние от глаза (zLin) и «привычная» глубина: 0 у глаза, 1 — небо (dStd). При «обратной»
// глубине (этап 52, REVZ) буфер хранит наоборот: 1 у глаза и 0 вдали; three.js сам объявляет это шейдерам.
const ZLIN = `
  float dStd(float d){
  #ifdef USE_REVERSED_DEPTH_BUFFER
    return 1.0 - d;
  #else
    return d;
  #endif
  }
  float zLin(float d, float n, float f){
  #ifdef USE_REVERSED_DEPTH_BUFFER
    return n * f / (n + d * (f - n));
  #else
    return n * f / (f - d * (f - n));
  #endif
  }`;
const DEPTH_FN = `${ZLIN}
  float zOf(ivec2 c){ c = clamp(c, ivec2(0), textureSize(tDepth, 0) - 1); return zLin(texelFetch(tDepth, c, 0).x, uProj.z, uProj.w); }
  ivec2 texOf(vec2 uv){ ivec2 s = textureSize(tDepth, 0); return clamp(ivec2(floor(uv * vec2(s))), ivec2(0), s - 1); }
  vec3 posZ(ivec2 c, float z){ vec2 uv = (vec2(c) + 0.5) / vec2(textureSize(tDepth, 0)); return vec3((uv * 2.0 - 1.0) * uProj.xy * z, -z); }
  vec3 posOf(ivec2 c){ return posZ(c, zOf(c)); }
  float viewZ(vec2 uv){ return zOf(texOf(uv)); }
  // своя точка кадра — та, что левее и ниже середины (сдвиг на четверть): без ничьей на границе
  ivec2 texMe(vec2 uv){ ivec2 s = textureSize(tDepth, 0); return clamp(ivec2(floor(uv * vec2(s) - 0.25)), ivec2(0), s - 1); }`;
const AO = `uniform sampler2D tDepth; uniform vec2 uTexel; uniform vec4 uProj; uniform vec2 uRS; uniform vec4 uSunV; varying vec2 vUv;
  ${DEPTH_FN}
  void main(){
    ivec2 c0 = texMe(vUv);
    float z0 = zOf(c0);
    if (z0 > 80.0) { gl_FragColor = vec4(1.0, 1.0, 0.0, 1.0); return; }
    vec3 p = posZ(c0, z0);
    vec3 a1 = posOf(c0 + ivec2(1, 0)) - p; vec3 a2 = p - posOf(c0 - ivec2(1, 0));
    vec3 b1 = posOf(c0 + ivec2(0, 1)) - p; vec3 b2 = p - posOf(c0 - ivec2(0, 1));
    vec3 n = normalize(cross(abs(a1.z) < abs(a2.z) ? a1 : a2, abs(b1.z) < abs(b2.z) ? b1 : b2));
    float R = uRS.x;
    float rs = min(R / z0, 0.16);
    // поворот проб — по клетке 4×4 (порядок Байера): размытие ниже (AOBLUR) берёт ровно по разу каждый из 16 поворотов,
    // и шум уходит весь — без пятен и косых полос, что оставлял прежний шум «по точке»
    ivec2 ip = ivec2(gl_FragCoord.xy) & 3; int bx = ip.x ^ ip.y;
    float bay = float(((bx & 1) << 3) | ((ip.y & 1) << 2) | (bx & 2) | ((ip.y >> 1) & 1));
    float ang = (bay + 0.5) * 0.3926991;
    float rj = fract(bay * 0.618034 + 0.25);
    float occ = 0.0;
    for (int i = 0; i < 8; i++) {
      float fi = float(i);
      float a = ang + fi * 2.39996;
      ivec2 cq = texOf(vUv + vec2(cos(a), sin(a)) * ((fi + rj) / 8.0) * rs * 0.5 / uProj.xy);
      float zq = zOf(cq);
      vec3 q = posZ(cq, zq) - p;
      float d2 = dot(q, q);
      // что намного ближе к глазу, чем точка (руки с удочкой у камеры; столб на фоне дальней стены), не затеняет её:
      // иначе под катушкой на настиле — тёмное пятно со ступеньками по краю (его жалоба 4 декабря, «полосы»)
      occ += max(dot(n, q) * inversesqrt(d2 + 1e-5) - 0.14, 0.0) * (1.0 - smoothstep(R * R * 0.5, R * R * 2.2, d2)) * smoothstep(0.5, 0.7, zq / z0);
    }
    float ao = 1.0 - occ * uRS.y;
    // Тень «впритык» (этап 44): от точки — восемь шагов к солнцу по кадру, всего на 40 см. Если шаг ушёл за то, что
    // нарисовано ближе (и не дальше чем на 30 см за ним), — точку заслоняет: ведро, ящик, ступня, борт. Карта теней
    // такие тени отрывает от предмета (сдвиг против «полосатости»), а здесь тень начинается прямо от края.
    float cs = 0.0;
    if (uSunV.w > 0.0 && z0 < 22.0 && dot(n, uSunV.xyz) > 0.02) {
      float jit = fract(bay * 0.3819660 + 0.37);
      for (int i = 0; i < 8; i++) {
        vec3 q = p + n * 0.012 * z0 + uSunV.xyz * (0.05 * (float(i) + jit));
        vec2 uq = q.xy / (-q.z) / uProj.xy * 0.5 + 0.5;
        if (uq.x < 0.0 || uq.x > 1.0 || uq.y < 0.0 || uq.y > 1.0) break;
        float dz = -q.z - viewZ(uq);
        if (dz > 0.008 + 0.0025 * z0 && dz < 0.3) { cs = 1.0 - float(i) * 0.09; break; }
      }
      cs *= 1.0 - smoothstep(12.0, 22.0, z0);
    }
    gl_FragColor = vec4(mix(clamp(ao, 0.0, 1.0), 1.0, smoothstep(40.0, 80.0, z0)), z0 / 80.0, cs, 1.0); }`;
// Отскок света: восемь проб вокруг точки по кадру (как у затенения); проба, что стоит перед точкой (над её
// поверхностью) и недалеко, отдаёт ей свой цвет из кадра — освещённые доски подсвечивают низ ведра, трава — стену.
// Небо, вода и далёкое не отдают (за 40 м отскока нет).
const BOUNCE = `uniform sampler2D tDepth; uniform sampler2D tColor; uniform vec2 uTexel; uniform vec4 uProj; uniform float uR; varying vec2 vUv;
  ${DEPTH_FN}
  void main(){
    ivec2 c0 = texMe(vUv);
    float z0 = zOf(c0);
    if (z0 > 40.0) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
    vec3 p = posZ(c0, z0);
    vec3 a1 = posOf(c0 + ivec2(1, 0)) - p; vec3 a2 = p - posOf(c0 - ivec2(1, 0));
    vec3 b1 = posOf(c0 + ivec2(0, 1)) - p; vec3 b2 = p - posOf(c0 - ivec2(0, 1));
    vec3 n = normalize(cross(abs(a1.z) < abs(a2.z) ? a1 : a2, abs(b1.z) < abs(b2.z) ? b1 : b2));
    float rs = min(uR / z0, 0.3);
    // поворот проб — по клетке 2×2: четыре выборки итогового прохода (±0,5 точки) берут каждый поворот ровно с весом
    // в четверть, и шум «по точке» (в восьмушке кадра — пятна по 8 точек экрана) пропадает
    ivec2 ip = ivec2(gl_FragCoord.xy) & 1;
    float bay = float(((ip.x ^ ip.y) << 1) | ip.y);
    float ang = (bay + 0.5) * 1.5707963;
    float rj = 0.125 + bay * 0.25;
    vec3 acc = vec3(0.0);
    for (int i = 0; i < 8; i++) {
      float fi = float(i);
      float a = ang + fi * 2.39996;
      vec2 uq = vUv + vec2(cos(a), sin(a)) * ((fi + rj) / 8.0) * rs * 0.5 / uProj.xy;
      ivec2 cq = texOf(uq);
      float zq = zOf(cq);
      vec3 q = posZ(cq, zq) - p;
      float d2 = dot(q, q);
      // и свет не отдаёт то, что намного ближе к глазу (руки, золотая катушка у камеры): в восьмушке кадра от неё на
      // настил ложились полосы
      float w = max(dot(n, q) * inversesqrt(d2 + 1e-5) - 0.1, 0.0) * (1.0 - smoothstep(uR * uR * 0.35, uR * uR * 1.8, d2)) * smoothstep(0.5, 0.7, zq / z0);
      // ярче белого (лампочка, огонь, блик, раскалённая лампой удочка) не отдаёт: его свет и так считает источник, а в
      // восьмушке кадра такая проба — одинокий яркий квадрат. Освещённое солнцем в кадре — до 0,95, его не трогает
      vec3 sc = texture2D(tColor, uq).rgb;
      // «не число» в кадре (сбой шейдера какого-нибудь материала) свет не отдаёт: ноль на «не число» — тоже «не число»,
      // и проба с весом 0 расползлась бы по отскоку чёрным пятном (test/water.cjs)
      if (!(abs(sc.r) + abs(sc.g) + abs(sc.b) < 1e6)) sc = vec3(0.0);
      sc *= min(1.0, 1.0 / max(max(sc.r, max(sc.g, sc.b)), 1e-4));
      if (w > 0.0) acc += sc * w;
    }
    gl_FragColor = vec4(acc * (0.125 * (1.0 - smoothstep(25.0, 40.0, z0))), 1.0); }`;
// Растяжка кадра до экрана по кромкам — EASU из AMD FidelityFX Super Resolution 1.0 (лицензия MIT): 12 точек кадра
// вокруг, по их яркости — направление и сила кромки; вдоль кромки фильтр длинный, поперёк — короткий (лопасть Ланцоша).
// Ярче и темнее четырёх ближайших точек результат не бывает — ореолов нет.
const EASU = `uniform sampler2D tSrc; uniform vec2 uCon; varying vec2 vUv;
  precision mediump float;
  vec3 F(ivec2 p, ivec2 m){ return texelFetch(tSrc, clamp(p, ivec2(0), m), 0).rgb; }
  float Lu(vec3 c){ return c.b * 0.5 + (c.r * 0.5 + c.g); }
  void setF(inout vec2 dir, inout float len, float w, float lA, float lB, float lC, float lD, float lE){
    float lenX = max(abs(lD - lC), abs(lC - lB)); lenX = lenX > 0.0 ? 1.0 / lenX : 0.0;
    float dirX = lD - lB; dir.x += dirX * w;
    lenX = clamp(abs(dirX) * lenX, 0.0, 1.0); len += lenX * lenX * w;
    float lenY = max(abs(lE - lC), abs(lC - lA)); lenY = lenY > 0.0 ? 1.0 / lenY : 0.0;
    float dirY = lE - lA; dir.y += dirY * w;
    lenY = clamp(abs(dirY) * lenY, 0.0, 1.0); len += lenY * lenY * w;
  }
  void tap(inout vec3 aC, inout float aW, vec2 off, vec2 dir, vec2 len2, float lob, float clp, vec3 c){
    vec2 v = vec2(off.x * dir.x + off.y * dir.y, off.y * dir.x - off.x * dir.y) * len2;
    float d2 = min(dot(v, v), clp);
    float wB = 0.4 * d2 - 1.0; float wA = lob * d2 - 1.0;
    wB *= wB; wA *= wA;
    float w = (1.5625 * wB - 0.5625) * wA;
    aC += c * w; aW += w;
  }
  void main(){
    ivec2 m = textureSize(tSrc, 0) - 1;
    highp vec2 hp = gl_FragCoord.xy * uCon - 0.5;
    highp vec2 hf = floor(hp);
    vec2 pp = vec2(hp - hf);
    ivec2 o = ivec2(hf);
    vec3 fC = F(o, m); vec3 gC = F(o + ivec2(1, 0), m); vec3 jC = F(o + ivec2(0, 1), m); vec3 kC = F(o + ivec2(1, 1), m);
    vec3 lo = min(min(fC, gC), min(jC, kC)); vec3 hi = max(max(fC, gC), max(jC, kC));
    vec3 rg = hi - lo;
    // ровное место (небо, гладь, тень): четыре ближайшие точки почти одинаковы — хватает простого смешения
    if (max(rg.r, max(rg.g, rg.b)) < 0.045) { gl_FragColor = vec4(mix(mix(fC, gC, pp.x), mix(jC, kC, pp.x), pp.y), 1.0); return; }
    vec3 bC = F(o + ivec2(0, -1), m); vec3 cC = F(o + ivec2(1, -1), m);
    vec3 eC = F(o + ivec2(-1, 0), m); vec3 hC = F(o + ivec2(2, 0), m);
    vec3 iC = F(o + ivec2(-1, 1), m); vec3 lC = F(o + ivec2(2, 1), m);
    vec3 nC = F(o + ivec2(0, 2), m); vec3 oC = F(o + ivec2(1, 2), m);
    float bL = Lu(bC), cL = Lu(cC), eL = Lu(eC), fL = Lu(fC), gL = Lu(gC), hL = Lu(hC), iL = Lu(iC), jL = Lu(jC), kL = Lu(kC), lL = Lu(lC), nL = Lu(nC), oL = Lu(oC);
    vec2 dir = vec2(0.0); float len = 0.0;
    setF(dir, len, (1.0 - pp.x) * (1.0 - pp.y), bL, eL, fL, gL, jL);
    setF(dir, len, pp.x * (1.0 - pp.y), cL, fL, gL, hL, kL);
    setF(dir, len, (1.0 - pp.x) * pp.y, fL, iL, jL, kL, nL);
    setF(dir, len, pp.x * pp.y, gL, jL, kL, lL, oL);
    float dirR = dot(dir, dir);
    dir = dirR < 1.0 / 32768.0 ? vec2(1.0, 0.0) : dir * inversesqrt(dirR);
    len = len * 0.5; len *= len;
    float stretch = dot(dir, dir) / max(abs(dir.x), abs(dir.y));
    vec2 len2 = vec2(1.0 + (stretch - 1.0) * len, 1.0 - 0.5 * len);
    float lob = 0.5 + (0.21 - 0.5) * len;
    float clp = 1.0 / lob;
    vec3 aC = vec3(0.0); float aW = 0.0;
    tap(aC, aW, vec2(0.0, -1.0) - pp, dir, len2, lob, clp, bC);
    tap(aC, aW, vec2(1.0, -1.0) - pp, dir, len2, lob, clp, cC);
    tap(aC, aW, vec2(-1.0, 1.0) - pp, dir, len2, lob, clp, iC);
    tap(aC, aW, vec2(0.0, 1.0) - pp, dir, len2, lob, clp, jC);
    tap(aC, aW, vec2(0.0, 0.0) - pp, dir, len2, lob, clp, fC);
    tap(aC, aW, vec2(-1.0, 0.0) - pp, dir, len2, lob, clp, eC);
    tap(aC, aW, vec2(1.0, 1.0) - pp, dir, len2, lob, clp, kC);
    tap(aC, aW, vec2(2.0, 1.0) - pp, dir, len2, lob, clp, lC);
    tap(aC, aW, vec2(2.0, 0.0) - pp, dir, len2, lob, clp, hC);
    tap(aC, aW, vec2(1.0, 0.0) - pp, dir, len2, lob, clp, gC);
    tap(aC, aW, vec2(1.0, 2.0) - pp, dir, len2, lob, clp, oC);
    tap(aC, aW, vec2(0.0, 2.0) - pp, dir, len2, lob, clp, nC);
    gl_FragColor = vec4(clamp(aW > 1e-4 ? aC / aW : fC, lo, hi), 1.0); }`;
// Растяжка дешевле: бикубическая (Катмулл — Ром) из пяти выборок со сглаживанием видеокарты и без ореолов (не ярче и не
// темнее четырёх ближайших точек). На экране 5K у Apple M4 стоит 1,5 мс против 2,6–2,9 у EASU — её и берём по умолчанию.
const BICUBIC = `uniform sampler2D tSrc; uniform vec2 uCon; varying vec2 vUv;
  precision mediump float;
  void main(){
    ivec2 m = textureSize(tSrc, 0) - 1;
    highp vec2 sz = vec2(m + 1);
    highp vec2 hp = gl_FragCoord.xy * uCon - 0.5;
    highp vec2 hf = floor(hp);
    vec2 f = vec2(hp - hf);
    vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f)); vec2 w1 = 1.0 + f * f * (-2.5 + 1.5 * f);
    vec2 w2 = f * (0.5 + f * (2.0 - 1.5 * f)); vec2 w3 = f * f * (-0.5 + 0.5 * f);
    vec2 w12 = w1 + w2;
    highp vec2 t12 = (hf + 0.5 + w2 / w12) / sz; highp vec2 t0 = (hf - 0.5) / sz; highp vec2 t3 = (hf + 2.5) / sz;
    vec3 c = texture2D(tSrc, vec2(t12.x, t0.y)).rgb * (w12.x * w0.y) + texture2D(tSrc, vec2(t0.x, t12.y)).rgb * (w0.x * w12.y)
      + texture2D(tSrc, t12).rgb * (w12.x * w12.y) + texture2D(tSrc, vec2(t3.x, t12.y)).rgb * (w3.x * w12.y) + texture2D(tSrc, vec2(t12.x, t3.y)).rgb * (w12.x * w3.y);
    c /= w12.x * w0.y + w0.x * w12.y + w12.x * w12.y + w3.x * w12.y + w12.x * w3.y;
    ivec2 o = ivec2(hf);
    vec3 a = texelFetch(tSrc, clamp(o, ivec2(0), m), 0).rgb; vec3 b = texelFetch(tSrc, clamp(o + ivec2(1, 0), ivec2(0), m), 0).rgb;
    vec3 d = texelFetch(tSrc, clamp(o + ivec2(0, 1), ivec2(0), m), 0).rgb; vec3 e = texelFetch(tSrc, clamp(o + ivec2(1, 1), ivec2(0), m), 0).rgb;
    gl_FragColor = vec4(clamp(c, min(min(a, b), min(d, e)), max(max(a, b), max(d, e))), 1.0); }`;
// размытие затенения: соседи с другой глубины (за краем предмета) не подмешиваются
// Размытие затенения: 16 выборок «на стыке» четырёх точек (±0,5 и ±1,5 точки) — ядро 5×5 с весами 0,5-1-1-1-0,5,
// в нём каждый из 16 поворотов клетки 4×4 весит одинаково; через край глубины (по g) не мажет.
const AOBLUR = `uniform sampler2D tSrc; uniform vec2 uTexel; varying vec2 vUv;
  void main(){ vec3 c = texture2D(tSrc, vUv).rgb; float s = 0.0; float sb = 0.0; float w = 0.0;
    for (int j = 0; j < 4; j++) for (int i = 0; i < 4; i++) {
      vec3 t = texture2D(tSrc, vUv + uTexel * (vec2(float(i), float(j)) - 1.5)).rgb;
      float k = 1.0 - smoothstep(0.0, 0.012 + c.g * 0.06, abs(t.g - c.g)); s += t.r * k; sb += t.b * k; w += k; }
    gl_FragColor = w > 0.01 ? vec4(s / w, c.g, sb / w, 1.0) : vec4(c, 1.0); }`;
// Лучи солнца: от каждой точки идём к солнцу по экрану и считаем, сколько на пути открытого неба (глубина — «бесконечность»)
// рядом с солнцем. Где солнце выглядывает из-за скалы, кроны или флажков, остаются светлые полосы — лучи.
// Четверть разрешения, шаг сдвинут шумом (полос не видно), на экран попадает через размытую выборку.
// Сколько неба открыто вокруг солнца (одна точка): двенадцать проб глубины в двух кольцах; за краем кадра — «не знаем»
// (половина). Пишется с прозрачностью — значение подтягивается за несколько кадров, блик за листвой не мигает.
// Привыкание глаз (этап 44). Глаз — средняя яркость кадра: сетка 8×8 проб средней части кадра (каждая проба — четыре
// точки), «логарифмом», как видит глаз: яркое небо не перевешивает всё остальное. К новой яркости глаз идёт не сразу:
// на свет быстрее (≈0,6 с), в тень медленнее (≈2 с). Мерка — яркость неба этой минуты (размытое отражение неба из env.js:
// зенит и четыре стороны у горизонта): днём и ночью, в ясный день и в грозу обычный вид с причала остаётся каким был
// (кадр сравнивается с небом, а не с полднем), а меняется то, что темнее или светлее открытого места — тень под навесом,
// вода под ногами, закатное небо во весь кадр, вспышка. Всё живёт на видеокарте в буфере 1×1: процессор ничего не ждёт.
const ADAPT = `uniform sampler2D tScene; uniform sampler2D tPrev; uniform samplerCube tSky; uniform vec4 uK; varying vec2 vUv;
  float lumA(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
  void main() {
    float s = 0.0;
    for (int j = 0; j < 8; j++) for (int i = 0; i < 8; i++) {
      vec2 uv = 0.12 + (vec2(float(i), float(j)) + 0.5) / 8.0 * 0.76;
      s += log(0.0005 + lumA(texture2D(tScene, uv + uK.w).rgb));
    }
    float cur = exp(s / 64.0);
    float sky = 0.0;
    if (uK.z > 0.5) {
      float l = log(0.0005 + lumA(textureLod(tSky, vec3(0.0, 1.0, 0.0), 5.0).rgb));
      l += log(0.0005 + lumA(textureLod(tSky, normalize(vec3(1.0, 0.25, 0.0)), 5.0).rgb));
      l += log(0.0005 + lumA(textureLod(tSky, normalize(vec3(-1.0, 0.25, 0.0)), 5.0).rgb));
      l += log(0.0005 + lumA(textureLod(tSky, normalize(vec3(0.0, 0.25, 1.0)), 5.0).rgb));
      l += log(0.0005 + lumA(textureLod(tSky, normalize(vec3(0.0, 0.25, -1.0)), 5.0).rgb));
      sky = exp(l / 5.0);
    }
    vec4 prev = texture2D(tPrev, vec2(0.5));
    bool first = !(prev.r > 0.0) || uK.y > 0.5;
    float k = 1.0 - exp(-uK.x * (cur > prev.r ? 1.6 : 0.5));
    float eye = first ? cur : mix(prev.r, cur, k);
    float key = (first || !(prev.g > 0.0)) ? sky : mix(prev.g, sky, 1.0 - exp(-uK.x * 0.7));
    gl_FragColor = vec4(eye, key, cur, 1.0);
  }`;
const SUNVIS = `uniform sampler2D tDepth; uniform vec2 uSun; uniform float uAspect; uniform sampler2D tCloud; uniform float uCloudOn; varying vec2 vUv;${ZLIN}
  void main(){
    float a = 0.0;
    for (int i = 0; i < 12; i++) {
      float an = float(i) * 0.5236;
      vec2 p = uSun + vec2(cos(an) / uAspect, sin(an)) * (i < 6 ? 0.006 : 0.015);
      // небо, а в «Кино» — ещё и не закрытое объёмным облаком (его прозрачность — в tCloud.a)
      a += (p.x > 0.0 && p.x < 1.0 && p.y > 0.0 && p.y < 1.0) ? step(0.99995, dStd(texture2D(tDepth, p).x)) * (uCloudOn > 0.5 ? texture2D(tCloud, p).a : 1.0) : 0.5;
    }
    gl_FragColor = vec4(vec3(a / 12.0), 0.3); }`;
const RAYS = `uniform sampler2D tDepth; uniform vec2 uSun; uniform float uAspect; uniform sampler2D tCloud; uniform float uCloudOn; varying vec2 vUv;${ZLIN}
  void main(){
    vec2 st = (uSun - vUv) * (0.92 / 22.0);
    float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    vec2 p = vUv + st * n;
    float acc = 0.0; float w = 1.0; float ws = 0.0;
    for (int i = 0; i < 22; i++) {
      vec2 q = (p - uSun) * vec2(uAspect, 1.0);
      // свет идёт только от открытого неба: в «Кино» и облако его заслоняет — лучи пробиваются в просветы между ними
      acc += step(0.99995, dStd(texture2D(tDepth, p).x)) * (uCloudOn > 0.5 ? texture2D(tCloud, p).a : 1.0) * exp(-dot(q, q) * 7.0) * w;
      ws += w; w *= 0.965; p += st;
    }
    gl_FragColor = vec4(vec3(acc / ws), 1.0); }`;
// Размытие фона (глубина резкости): когда рыба в руках, всё дальнее мягко расплывается, а рыба, руки и удилище остаются
// резкими. Половина кадра, 16 выборок по кругу; в размытие идут только дальние точки (ближе uFocus.x — нет), иначе
// вокруг рыбы расплывался бы ореол её же цвета.
const DOF = `uniform sampler2D tScene; uniform sampler2D tDepth; uniform vec2 uPx; uniform vec4 uProj; uniform vec3 uFocus; varying vec2 vUv;
${ZLIN}
  float viewZ(vec2 uv){ return zLin(texture2D(tDepth, uv).x, uProj.z, uProj.w); }
  void main(){
    vec3 s = vec3(0.0); float w = 0.0;
    float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2832;
    for (int i = 0; i < 16; i++) {
      float fi = float(i);
      float a = fi * 2.39996 + n;
      vec2 uv = vUv + vec2(cos(a), sin(a)) * sqrt((fi + 0.5) / 16.0) * uFocus.z * uPx;
      float k = smoothstep(uFocus.x * 0.75, uFocus.x * 1.4, viewZ(uv));
      vec3 c = texture2D(tScene, uv).rgb;
      if (!(abs(c.r) + abs(c.g) + abs(c.b) < 1e6)) k = 0.0;
      s += max(c, vec3(0.0)) * k; w += k;
    }
    gl_FragColor = w > 0.001 ? vec4(s / w, 1.0) : vec4(max(texture2D(tScene, vUv).rgb, vec3(0.0)), 1.0); }`;
// итог: сцена (с затенением в углах) + свечение → воздух и лучи → виньетка → тональная кривая (в ней же насыщенность и контраст) и цветовое пространство экрана
const FINAL = `uniform sampler2D tScene; uniform sampler2D tBloom; uniform sampler2D tAO; uniform sampler2D tDepth; uniform sampler2D tRays;
  uniform sampler2D tAdapt; uniform vec4 uAdapt; uniform float uAdaptOn; uniform float uContact;${ZLIN}
  uniform float uBloom, uVig, uAO, uCamY; uniform vec4 uProj, uMist; uniform vec3 uCamR, uCamU, uCamF, uSunDir, uHaze, uRayCol, uAtm; uniform vec2 uRayT, uPx, uLens; uniform vec4 uFlare; uniform vec3 uFlareCol; uniform float uSharp; uniform sampler2D tSunVis; uniform sampler2D tDof; uniform vec3 uDof; uniform float uAA; uniform vec2 uGrain; uniform sampler2D tBounce; uniform float uBounce; uniform vec2 uBT; varying vec2 vUv;
  // Капли на «стекле» — после всплеска у самого лица, удара носа катера в волну и в ливень. Каждая капля — маленькая
  // линза: картинка в ней стянута к середине, по верхней кромке блик. Экран разбит на клетки двух размеров, в клетке
  // одна капля со своим порогом: чем слабее эффект (uLens.x), тем меньше капель; гаснут по одной, съёживаясь.
  vec3 lensDrops(vec2 uv){
    vec3 o = vec3(0.0); float asp = uPx.y / uPx.x;
    for (int i = 0; i < 2; i++) {
      float sc = i == 0 ? 3.1 : 5.3;
      vec2 q = vec2(uv.x * asp, uv.y + uLens.y * (i == 0 ? 0.004 : 0.007)) * sc + float(i) * 13.7;
      vec2 id = floor(q);
      vec3 h = fract(sin(vec3(dot(id, vec2(127.1, 311.7)), dot(id, vec2(269.5, 183.3)), dot(id, vec2(419.2, 371.9)))) * 43758.5453);
      float live = uLens.x * 0.36 - h.z;
      if (live <= 0.0) continue;
      float r = (0.07 + 0.16 * h.x * h.y) * smoothstep(0.0, 0.07, live);
      vec2 d = fract(q) - 0.5 - (h.xy - 0.5) * (0.9 - 2.0 * r);
      float l = length(d); float k = l / max(r, 1e-4);
      if (k < 1.0) {
        o.xy -= d / max(l, 1e-4) * k * k * (r / sc) * 0.6 * vec2(1.0 / asp, 1.0);
        o.z += smoothstep(0.5, 0.92, k) * (1.0 - smoothstep(0.92, 1.0, k)) * (0.35 + 0.65 * max(d.y / max(l, 1e-4), 0.0));
      }
    }
    return o; }
  // Точка кадра; «не число» и бесконечность отдаются как −1 (сравнение с «не числом» всегда ложно). Просто
  // отрицательный цвет — не сбой: тёмная вода в ложбине ряби уходит чуть ниже нуля, это ноль.
  vec3 sane(vec2 uv){ vec3 c = texture2D(tScene, uv).rgb; return abs(c.r) + abs(c.g) + abs(c.b) < 1e6 ? max(c, vec3(0.0)) : vec3(-1.0); }
  // Сглаживание кромок (FXAA) — когда буфер сцены без проб на точку (uAA): по яркости соседей находим кромку и
  // смешиваем точки вдоль неё. Считаем в «сжатой» яркости, иначе блик на воде перевешивал бы всех соседей.
  // Соседи по диагонали (nw, ne, sw, se) читаются один раз — по ним же потом возвращается резкость.
  vec3 aaT(vec3 c){ c = max(c, vec3(0.0)); return c / (1.0 + max(c.r, max(c.g, c.b))); }
  float aaL(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }
  vec3 fxaa(vec2 uv, vec3 cM, vec3 rNW, vec3 rNE, vec3 rSW, vec3 rSE){
    vec3 m = aaT(cM); vec3 nw = aaT(rNW); vec3 ne = aaT(rNE); vec3 sw = aaT(rSW); vec3 se = aaT(rSE);
    float lM = aaL(m), lNW = aaL(nw), lNE = aaL(ne), lSW = aaL(sw), lSE = aaL(se);
    float lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE)));
    float lMax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));
    if (lMax - lMin < max(0.02, lMax * 0.11)) return cM; // ровное место — оставляем как есть (и резким)
    vec2 dir = vec2(-((lNW + lNE) - (lSW + lSE)), (lNW + lSW) - (lNE + lSE));
    float red = max((lNW + lNE + lSW + lSE) * 0.03125, 1.0 / 128.0);
    dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + red), -8.0, 8.0) * uPx;
    vec3 a = 0.5 * (aaT(texture2D(tScene, uv + dir * (1.0 / 3.0 - 0.5)).rgb) + aaT(texture2D(tScene, uv + dir * (2.0 / 3.0 - 0.5)).rgb));
    vec3 b = a * 0.5 + 0.25 * (aaT(texture2D(tScene, uv - dir * 0.5).rgb) + aaT(texture2D(tScene, uv + dir * 0.5).rgb));
    float lB = aaL(b);
    vec3 o = lB < lMin || lB > lMax ? a : b;
    o = o / max(1.0 - max(o.r, max(o.g, o.b)), 1e-3);
    return o.r >= 0.0 && o.r < 1e6 ? o : cM; }
  void main(){ vec2 uv = vUv; float rim = 0.0;
    if (uLens.x > 0.004) { vec3 L = lensDrops(vUv); uv = clamp(vUv + L.xy, 0.001, 0.999); rim = L.z; }
    vec3 c = sane(uv);
    // Битая точка (сбой в шейдере какого-нибудь материала) на экран чёрной не выходит: берёт цвет целых соседей —
    // ближайших, а если бит целый пятачок, то тех, что за его краем (до шести точек в каждую сторону).
    if (c.r < 0.0) {
      vec3 s = vec3(0.0); float n = 0.0; vec3 q;
      for (int k = 1; k <= 6; k++) {
        if (n > 0.5) break;
        vec2 d = uPx * float(k);
        q = sane(uv + vec2(d.x, 0.0)); if (q.r >= 0.0) { s += q; n += 1.0; }
        q = sane(uv - vec2(d.x, 0.0)); if (q.r >= 0.0) { s += q; n += 1.0; }
        q = sane(uv + vec2(0.0, d.y)); if (q.r >= 0.0) { s += q; n += 1.0; }
        q = sane(uv - vec2(0.0, d.y)); if (q.r >= 0.0) { s += q; n += 1.0; }
      }
      c = n > 0.0 ? s / n : vec3(0.0);
    } else if (uAA > 0.5 || uSharp > 0.01) {
      // четыре соседа по диагонали: по ним и сглаживание кромок, и резкость
      vec3 n1 = max(sane(uv + uPx * vec2(-1.0, -1.0)), vec3(0.0)); vec3 n2 = max(sane(uv + uPx * vec2(1.0, -1.0)), vec3(0.0));
      vec3 n3 = max(sane(uv + uPx * vec2(-1.0, 1.0)), vec3(0.0)); vec3 n4 = max(sane(uv + uPx * vec2(1.0, 1.0)), vec3(0.0));
      vec3 raw = c;
      if (uAA > 0.5) c = fxaa(uv, c, n1, n2, n3, n4);
      // Резкость после растяжения: когда кадр рисуется мельче экрана (автоподбор разрешения), мелкие детали мылятся —
      // контур возвращаем разницей с соседями. Ярче самого яркого и темнее самого тёмного из них точка не становится:
      // ореолов вокруг бликов нет. На кромке, которую только что сгладили, резкость не возвращаем — иначе лесенка вернётся.
      if (uSharp > 0.01) {
        vec3 lo = min(raw, min(min(n1, n2), min(n3, n4))); vec3 hi = max(raw, max(max(n1, n2), max(n3, n4)));
        float edge = uAA > 0.5 ? clamp(1.0 - length(c - raw) / max(0.04 * (aaL(raw) + 0.25), 1e-4), 0.0, 1.0) : 1.0;
        c = clamp(c + (raw - (n1 + n2 + n3 + n4) * 0.25) * uSharp * edge, lo, hi);
      }
    }
    float dz = texture2D(tDepth, vUv).x;
    // Вода глубины не пишет: в её точках буфер глубины хранит дно, камни и сваи под водой. Глазу же видна вода над ними,
    // поэтому при камере над водой точка ниже уровня воды (0) — это вода: расстояние для воздуха и резкости берём до неё,
    // а затенение и тень «впритык» (их считали по дну, и они лежали на воде тёмными пятнами, которые рябили) снимаем.
    vec3 ray = uCamF + (vUv.x * 2.0 - 1.0) * uProj.x * uCamR + (vUv.y * 2.0 - 1.0) * uProj.y * uCamU;
    float zv = zLin(dz, uProj.z, uProj.w);
    dz = dStd(dz);
    float under = 0.0;
    if (uCamY > 0.0 && dz < 0.99995) {
      under = 1.0 - smoothstep(-0.35, -0.06, uCamY + ray.y * zv);
      if (ray.y < 0.0) zv = min(zv, uCamY / -ray.y);
    }
    // глубина резкости: дальнее — из размытой копии кадра
    if (uDof.x > 0.004) c = mix(c, texture2D(tDof, uv).rgb, uDof.x * smoothstep(uDof.y, uDof.z, zv));
    vec3 aoT = texture2D(tAO, uv).rgb;
    c = c * mix(1.0, aoT.r, uAO * (1.0 - under)) * (1.0 - uContact * (1.0 - under) * aoT.b);
    // отскок света: четыре выборки из четверти кадра (заодно сглаживают её шум); цветная поверхность берёт свой оттенок
    if (uBounce > 0.0) {
      vec3 bo = texture2D(tBounce, uv + uBT * vec2(0.5, 0.5)).rgb + texture2D(tBounce, uv + uBT * vec2(-0.5, 0.5)).rgb + texture2D(tBounce, uv + uBT * vec2(0.5, -0.5)).rgb + texture2D(tBounce, uv - uBT * vec2(0.5, 0.5)).rgb;
      vec3 hue = c / max(max(c.r, max(c.g, c.b)), 0.05);
      c += bo * (0.25 * uBounce * (1.0 - under)) * (0.35 + 0.65 * min(hue, vec3(1.0)));
    }
    c += texture2D(tBloom, uv).rgb * uBloom;
    c += (c * 0.16 + 0.015) * rim; // блик по кромке капли
    // Воздух. Чем дальше предмет, тем больше между ним и глазом воздуха: в сторону солнца он светится (дальние острова
    // и берег тонут в тёплом свете), а над водой стелется дымка — у подножия островов её больше, чем у вершин.
    if (dz < 0.99995 && uAtm.x > 0.0) {
      float dist = zv * length(ray);
      vec3 rd = normalize(ray);
      float sd = max(dot(rd, uSunDir), 0.0);
      c += uHaze * (1.0 - exp(-dist * uAtm.x)) * (0.05 + 0.95 * sd * sd * sd);
      float low = exp(-max(uCamY + rd.y * dist, 0.0) * uAtm.y) * (1.0 - exp(-dist * uAtm.z));
      c = mix(c, uMist.rgb, low * uMist.a);
      // Лучи солнца (четверть кадра → четыре выборки вокруг точки): ложатся на то, что заслоняет небо рядом с солнцем, —
      // кромку холма, кроны, флажки; само небо они не высветляют. Светится воздух между глазом и предметом, поэтому
      // на руках и на досках под ногами лучей почти нет.
      if (uRayCol.r + uRayCol.g + uRayCol.b > 0.0) {
        float r = texture2D(tRays, vUv + uRayT * vec2(0.5, 0.5)).r + texture2D(tRays, vUv + uRayT * vec2(-0.5, 0.5)).r + texture2D(tRays, vUv + uRayT * vec2(0.5, -0.5)).r + texture2D(tRays, vUv - uRayT * vec2(0.5, 0.5)).r;
        c += uRayCol * r * 0.25 * (1.0 - exp(-dist * 0.035));
      }
    }
    c *= 1.0 - uVig * smoothstep(0.42, 0.95, distance(vUv, vec2(0.5)));
    // Блики объектива: когда солнце в кадре и ничем не закрыто — «звезда» из лучей вокруг него, ореол и цепочка
    // кружков на линии «солнце — середина кадра». Сила — по тому, сколько неба открыто вокруг солнца (tSunVis).
    if (uFlare.z > 0.003) {
      float vis = texture2D(tSunVis, vec2(0.5)).r * uFlare.z;
      if (vis > 0.003) {
        vec2 asp = vec2(uFlare.w, 1.0);
        vec2 d = (vUv - uFlare.xy) * asp;
        float r = length(d);
        float ang = r > 1e-5 ? atan(d.y, d.x) : 0.0;
        vec3 fl = uFlareCol * (pow(abs(cos(ang * 3.0 + 0.4)), 60.0) * exp(-r * 7.0) * 0.38 + pow(abs(cos(ang * 3.0 + 0.92)), 110.0) * exp(-r * 12.0) * 0.24);
        fl += uFlareCol * exp(-r * r * 90.0) * 0.16;
        vec2 ax = vec2(0.5) - uFlare.xy;
        for (int i = 0; i < 4; i++) {
          float k = i == 0 ? 0.55 : i == 1 ? 1.25 : i == 2 ? 1.7 : 2.25;
          float rad = i == 0 ? 0.05 : i == 1 ? 0.028 : i == 2 ? 0.085 : 0.042;
          vec3 col = i == 0 ? vec3(0.55, 0.9, 0.7) : i == 1 ? vec3(1.0, 0.7, 0.4) : i == 2 ? vec3(0.6, 0.72, 1.0) : vec3(1.0, 0.85, 0.5);
          float dd = length((vUv - (uFlare.xy + ax * k)) * asp) / rad;
          fl += col * mix(vec3(1.0), uFlareCol, 0.5) * (1.0 - smoothstep(0.78, 1.0, dd)) * (0.3 + 0.7 * smoothstep(0.3, 0.95, dd)) * 0.065;
        }
        c += fl * vis;
      }
    }
    // привыкание глаз: кадр темнее привычного — светлее, ярче — темнее; на переходе из тени на солнце на миг слепит
    if (uAdaptOn > 0.5) {
      vec4 ad = texture2D(tAdapt, vec2(0.5));
      if (ad.g > 1e-4) c *= clamp(pow(uAdapt.x * ad.g / max(ad.r, 1e-5), uAdapt.y), uAdapt.z, uAdapt.w);
    }
    gl_FragColor = vec4(c, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    // едва заметный шум: без него на небе видны полосы
    float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    gl_FragColor.rgb += (n - 0.5) / 255.0;
    // «Кино»: плёночное зерно — своё в каждом кадре, в тенях и полутонах заметнее, чем в светах
    if (uGrain.x > 0.0) {
      float gr = fract(sin(dot(gl_FragCoord.xy + uGrain.y * vec2(71.37, 113.71), vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
      gl_FragColor.rgb += gr * uGrain.x * (1.0 - 0.6 * dot(gl_FragColor.rgb, vec3(0.299, 0.587, 0.114)));
    } }`;

// «Кино» (этап 49). Где точка кадра была в прошлом кадре — по движению камеры: по глубине точка переводится в мир
// и обратно, на экран прошлого кадра (uReproj = «мир → экран» прошлого кадра × «камера → мир» этого). Небо — по
// направлению. Вода глубины не пишет (в буфере под ней дно), поэтому при камере над водой точка ниже воды — это вода.
const REPROJ = `uniform mat4 uReproj; uniform vec4 uProj; uniform vec3 uCamR, uCamU, uCamF; uniform float uCamY;${ZLIN}
  vec2 reproj(vec2 uv, float dz){
    vec2 n = uv * 2.0 - 1.0;
    vec3 v = vec3(n.x * uProj.x, n.y * uProj.y, -1.0);
    vec4 p;
    if (dStd(dz) >= 0.99999) p = uReproj * vec4(v, 0.0);
    else {
      float zv = zLin(dz, uProj.z, uProj.w);
      if (uCamY > 0.0) { float ry = uCamF.y + v.x * uCamR.y + v.y * uCamU.y; if (ry < 0.0) zv = min(zv, uCamY / -ry); }
      p = uReproj * vec4(v * zv, 1.0);
    }
    return p.w > 1e-5 ? p.xy / p.w * 0.5 + 0.5 : vec2(-1.0);
  }`;
// Сглаживание во времени. Каждый кадр камера сдвинута на долю точки (по кругу из восьми сдвигов), и кадр смешивается
// с накопленным прошлым, перенесённым по движению камеры: кромки, рябь, листва и леска перестают мерцать, лесенки
// сглаживаются. Чтобы движущееся не тянуло шлейфов, прошлое загоняется в рамку цветов соседей этого кадра (3×3, в
// «сжатой» яркости и цвете YCoCg) — к её середине. Прошлое читается сглаженно (Катмулл — Ром), чтобы не мылилось.
const TAA = `uniform sampler2D tCur; uniform sampler2D tHist; uniform sampler2D tDepth; uniform vec2 uPx; uniform float uReset; varying vec2 vUv;
  ${REPROJ}
  vec3 tmc(vec3 c){ c = abs(c.r) + abs(c.g) + abs(c.b) < 1e6 ? max(c, vec3(0.0)) : vec3(0.0); c = c / (1.0 + max(c.r, max(c.g, c.b)));
    return vec3(0.25 * c.r + 0.5 * c.g + 0.25 * c.b, 0.5 * c.r - 0.5 * c.b, -0.25 * c.r + 0.5 * c.g - 0.25 * c.b); }
  vec3 untm(vec3 y){ vec3 c = max(vec3(y.x + y.y - y.z, y.x + y.z, y.x - y.y - y.z), vec3(0.0)); return c / max(1.0 - max(c.r, max(c.g, c.b)), 1e-3); }
  // Точка этого кадра. «Не число» и бесконечность (сбой шейдера какого-нибудь материала на незнакомом железе) — «точки
  // нет» (w = 0): в рамку соседей она не идёт, а на её месте остаётся прошлое. Раньше она шла чёрной, и посреди битого
  // пятна рамка соседей сжималась в ноль — прошлое загонялось в чёрное (test/water.cjs).
  // Этап 64: соседи и глубина читаются точно по точкам (texelFetch) — без фильтрации: дешевле, а значения те же
  ivec2 ip, iz;
  vec4 cur(ivec2 d){ vec3 c = texelFetch(tCur, clamp(ip + d, ivec2(0), iz), 0).rgb; return abs(c.r) + abs(c.g) + abs(c.b) < 1e6 ? vec4(tmc(c), 1.0) : vec4(0.0); }
  vec3 mn, mx, sm; float nv;
  void take(vec4 s){ if (s.w > 0.0) { mn = min(mn, s.xyz); mx = max(mx, s.xyz); sm += s.xyz; nv += 1.0; } }
  vec3 hist(vec2 uv){
    vec2 sp = uv / uPx; vec2 t1 = floor(sp - 0.5) + 0.5; vec2 f = sp - t1;
    vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f)); vec2 w1 = 1.0 + f * f * (-2.5 + 1.5 * f); vec2 w2 = f * (0.5 + f * (2.0 - 1.5 * f)); vec2 w3 = f * f * (-0.5 + 0.5 * f);
    vec2 w12 = w1 + w2; vec2 t12 = (t1 + w2 / w12) * uPx; vec2 t0 = (t1 - 1.0) * uPx; vec2 t3 = (t1 + 2.0) * uPx;
    vec3 r = texture2D(tHist, vec2(t12.x, t0.y)).rgb * (w12.x * w0.y) + texture2D(tHist, vec2(t0.x, t12.y)).rgb * (w0.x * w12.y)
      + texture2D(tHist, t12).rgb * (w12.x * w12.y) + texture2D(tHist, vec2(t3.x, t12.y)).rgb * (w3.x * w12.y) + texture2D(tHist, vec2(t12.x, t3.y)).rgb * (w12.x * w3.y);
    return r / (w12.x * w0.y + w0.x * w12.y + w12.x * w12.y + w3.x * w12.y + w12.x * w3.y); }
  void main(){
    ip = ivec2(gl_FragCoord.xy); iz = textureSize(tCur, 0) - 1;
    vec4 c0 = cur(ivec2(0));
    // рамка цветов: точка и четыре соседа по кресту, пополам с рамкой всех восьми соседей — только целые точки
    mn = vec3(1e3); mx = vec3(-1e3); sm = vec3(0.0); nv = 0.0;
    take(c0); take(cur(ivec2(1, 0))); take(cur(ivec2(-1, 0))); take(cur(ivec2(0, 1))); take(cur(ivec2(0, -1)));
    vec3 mn5 = mn, mx5 = mx; float n5 = nv;
    take(cur(ivec2(1, 1))); take(cur(ivec2(-1, -1))); take(cur(ivec2(1, -1))); take(cur(ivec2(-1, 1)));
    if (n5 > 0.0) { mn = 0.5 * (mn5 + mn); mx = 0.5 * (mx5 + mx); }
    // битая точка без прошлого — среднее целых соседей
    vec3 o = c0.w > 0.0 ? c0.xyz : (nv > 0.0 ? sm / nv : vec3(0.0));
    vec2 pu = reproj(vUv, texelFetch(tDepth, ip, 0).x);
    if (uReset < 0.5 && pu.x > 0.0 && pu.x < 1.0 && pu.y > 0.0 && pu.y < 1.0) {
      vec3 h = tmc(hist(pu));
      if (nv > 0.0) {
        vec3 ctr = 0.5 * (mx + mn), ext = 0.5 * (mx - mn) + 1e-4, d = h - ctr, q = abs(d / ext);
        float m = max(q.x, max(q.y, q.z));
        if (m > 1.0) h = ctr + d / m;
      }
      // быстрое движение — больше свежего кадра: меньше шлейфа. Битая точка — одно прошлое
      o = c0.w > 0.0 ? mix(h, c0.xyz, mix(0.1, 0.25, clamp(length((vUv - pu) / uPx) / 30.0, 0.0, 1.0))) : h;
    }
    gl_FragColor = vec4(untm(o), 1.0); }`;
// Размытие в движении — как у кинокамеры с выдержкой в полкадра: каждая точка размывается вдоль пути, который она
// прошла по экрану из-за движения камеры (не длиннее 40 точек). Руки с удочкой рисуются позже и не размываются.
const MBLUR = `uniform sampler2D tSrc; uniform sampler2D tDepth; uniform sampler2D tVel; uniform sampler2D tVelN; uniform float uObj;
  uniform vec2 uPx; uniform float uShutter; varying vec2 vUv;
  ${REPROJ}
  // Скорость точки на экране (доли кадра за кадр, уже с выдержкой): у движущегося предмета (этап 64, буфер скоростей
  // tVel) — своя, у остального — от движения камеры
  vec2 velAt(vec2 uv, float d){
    if (uObj > 0.5) { vec4 m = texture2D(tVel, uv); if (m.a > 0.5) return m.xy * uShutter; }
    return (uv - reproj(uv, d)) * uShutter;
  }
  float cone(float x, float l){ return clamp(1.0 - x / l, 0.0, 1.0); }
  float cyl(float x, float l){ return 1.0 - smoothstep(0.95 * l, 1.05 * l, x); }
  void main(){
    vec3 c = texture2D(tSrc, vUv).rgb;
    float d0 = texture2D(tDepth, vUv).x;
    float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
    // Рядом быстрый предмет (наибольшая скорость предметов в клетках 16×16 и их соседях, tVelN) — «восстановление»
    // по Макгвайру (2012): точки вдоль его пути смешиваются с весами по скоростям и глубине — предмет смазывается и
    // поверх фона за своим краем, а фон проступает сквозь смазанный предмет. Иначе — как прежде: вдоль своей скорости.
    vec2 vN = uObj > 0.5 ? texture2D(tVelN, vUv).xy * uShutter : vec2(0.0);
    float LN = length(vN / uPx);
    if (LN >= 1.0 && LN < 1e5) {
      vN *= min(1.0, 40.0 / LN);
      LN = min(LN, 40.0);
      float lX = clamp(length(velAt(vUv, d0) / uPx), 0.5, 40.0);
      float zX = zLin(d0, uProj.z, uProj.w);
      float soft = max(0.03 * zX, 0.05);
      float w = 1.0 / lX;
      vec3 sum = c * w;
      for (int i = 0; i < 12; i++) {
        float t = ((float(i) + 0.5 + j) / 12.0) * 2.0 - 1.0;
        vec2 uy = vUv + vN * (t * 0.5);
        float dY = texture2D(tDepth, uy).x;
        float zY = zLin(dY, uProj.z, uProj.w);
        float lY = clamp(length(velAt(uy, dY) / uPx), 0.5, 40.0);
        float x = abs(t) * 0.5 * LN;
        float f = clamp(1.0 - (zY - zX) / soft, 0.0, 1.0); // Y не дальше X: его размытие ложится на X
        float b = clamp(1.0 - (zX - zY) / soft, 0.0, 1.0); // Y не ближе X: виден сквозь размытый X
        float a = f * cone(x, lY) + b * cone(x, lX) + cyl(x, lY) * cyl(x, lX) * 2.0;
        sum += texture2D(tSrc, uy).rgb * a;
        w += a;
      }
      gl_FragColor = vec4(sum / w, 1.0);
      return;
    }
    vec2 v = velAt(vUv, d0);
    float L = length(v / uPx);
    if (!(L > 1.0 && L < 1e5)) { gl_FragColor = vec4(c, 1.0); return; }
    v *= min(1.0, 40.0 / L);
    vec3 s = vec3(0.0);
    for (int i = 0; i < 8; i++) s += texture2D(tSrc, vUv + v * ((float(i) + 0.5 + j) / 8.0 - 0.5)).rgb;
    gl_FragColor = vec4(s / 8.0, 1.0); }`;
// Этап 64: скорости движущихся предметов («Кино»). Предметы (лодки, рыба в воздухе, удочка в повторе, птица) рисуются
// ещё раз — в буфер скоростей, с глубиной кадра (видно только то, что не заслонено): где точка была в прошлом кадре
// (прошлое положение предмета и прошлая камера) и где она теперь. Кости не учитываются — только движение предмета
// целиком (взмах удилища в повторе — это движение кисти, к которой оно прикреплено, — учитывается).
const VEL_VS = `#include <common>
#include <skinning_pars_vertex>
uniform mat4 uPrevModel; uniform mat4 uPrevVP; uniform mat4 uCurVP;
varying vec4 vCur; varying vec4 vPrev;
void main(){
  #include <skinbase_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  vec4 wp = modelMatrix * vec4(transformed, 1.0);
  gl_Position = projectionMatrix * viewMatrix * wp;
  vCur = uCurVP * wp;
  vPrev = uPrevVP * (uPrevModel * vec4(transformed, 1.0));
}`;
const VEL_FS = `varying vec4 vCur; varying vec4 vPrev;
void main(){
  vec2 v = (vCur.xy / max(vCur.w, 1e-4) - vPrev.xy / max(vPrev.w, 1e-4)) * 0.5;
  gl_FragColor = vec4(clamp(v, -0.5, 0.5), 0.0, 1.0);
}`;
// наибольшая скорость предметов в клетке 16×16 точек (каждая вторая точка) — и по клеткам-соседям 3×3
const VEL_TILE = `uniform sampler2D tVel; varying vec2 vUv;
void main(){
  ivec2 o = ivec2(gl_FragCoord.xy) * 16; ivec2 sz = textureSize(tVel, 0) - 1;
  vec2 best = vec2(0.0); float bl = 0.0;
  for (int y = 0; y < 16; y += 2) for (int x = 0; x < 16; x += 2) {
    vec4 v = texelFetch(tVel, min(o + ivec2(x, y), sz), 0);
    float l = dot(v.xy, v.xy);
    if (v.a > 0.5 && l > bl) { bl = l; best = v.xy; }
  }
  gl_FragColor = vec4(best, 0.0, 1.0); }`;
const VEL_NEAR = `uniform sampler2D tT; varying vec2 vUv;
void main(){
  ivec2 p = ivec2(gl_FragCoord.xy); ivec2 sz = textureSize(tT, 0) - 1;
  vec2 best = vec2(0.0); float bl = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 v = texelFetch(tT, clamp(p + ivec2(x, y), ivec2(0), sz), 0).xy;
    float l = dot(v, v);
    if (l > bl) { bl = l; best = v; }
  }
  gl_FragColor = vec4(best, 0.0, 1.0); }`;
export const MOVER_LAYER = 6; // слой «движущихся»: их сетки рисуются ещё и в буфер скоростей (только в «Кино»)
const OBLUR_ON = urlQ0().get('oblur') !== '0'; // ?oblur=0 — размытие только от движения камеры, как до этапа 64
// Готовый кадр — в буфер сцены (этап 64): квадратом, а не blitFramebuffer — тогда копия и «поздние» (руки с удочкой,
// леска, дождь) идут одним проходом по буферу сцены, и старый цвет буфера читать незачем (lateCopy)
const COPYPX = `uniform sampler2D tSrc; varying vec2 vUv; void main(){ gl_FragColor = texelFetch(tSrc, ivec2(gl_FragCoord.xy), 0); }`;
function urlQ0() {
  return typeof location !== 'undefined' ? new URLSearchParams(location.search) : new Map();
}
const halton = (i, b) => {
  let f = 1;
  let r = 0;
  for (; i > 0; i = Math.floor(i / b)) r += (f /= b) * (i % b);
  return r;
};

// для подбора и проверок: ?ao=0…1[,радиус,сила] — затенение в углах, ?refl=0 — без отражений в воде
const urlQ = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new Map();
const REVZ = urlQ.get('revz') !== '0';
// привыкание глаз (этап 44): ?adapt=0 — выключить. Во сколько раз обычный вид темнее неба (adaptK), ставит мир
// по часу (world.js, ADAPT_F): при таком соотношении поправки нет
const ADAPT_ON = urlQ.get('adapt') !== '0';
// тень «впритык» (этап 44): ?contact=0 — выключить
const CONTACT = urlQ.get('contact') !== '0';
const aoQ = (urlQ.get('ao') || '').split(',').map(Number);
const AO_K = urlQ.get('ao') != null ? Math.max(0, Math.min(1, aoQ[0] || 0)) : 0.85;
const AO_RS = [aoQ[1] || 1.0, aoQ[2] || 0.45]; // радиус проб в метрах и сила
const REFLECT = urlQ.get('refl') !== '0';
const DOF_ON = urlQ.get('dof') !== '0'; // ?dof=0 — без размытия фона, когда рыба в руках
const LENS = urlQ.get('lens') !== '0'; // ?lens=0 — без капель на «стекле»
const FLARE = urlQ.get('flare') !== '0'; // ?flare=0 — без бликов объектива
const SKYREFL = urlQ.get('skyrefl') !== '0'; // ?skyrefl=0 — «среднее» со свечением без отражения неба в воде
const GLOW_Q = urlQ.get('glow'); // «среднее» со свечением (лёгкая обработка кадра): ?glow=1 — всегда, ?glow=0 — никогда; иначе решает замер
const SHARP = urlQ.get('sharp') !== '0'; // ?sharp=0 — без возврата резкости, когда кадр рисуется мельче экрана
const WSCENE = urlQ.get('wscene') !== '0'; // ?wscene=0 — вода не читает кадр под собой (без преломления, мягкой кромки и пены у предметов)
const AIR = urlQ.get('air') !== '0'; // ?air=0 — без воздуха и лучей солнца в итоговом проходе
const RAYS_K = Number(urlQ.get('rays')) || 1; // ?rays=число — лучи солнца во столько раз сильнее (для подбора)
const MSAA_Q = urlQ.get('msaa'); // ?msaa=0|2|4 — для замеров: сглаживание буфером принудительно
const SSR = urlQ.get('ssr') !== '0'; // ?ssr=0 — мир в воде отражается зеркалом (вторым проходом сцены), а не лучом по кадру
const PX_Q = Number(urlQ.get('px')) || 0; // ?px=число — потолок точек «высокого», млн (для замеров)
const REFL_EVERY = 3; // зеркало мира снимается раз в столько кадров (между ними выборка идёт по матрице снятого кадра)
const REFL_WIDE = 1.12; // отражение снимается с обзором на 12% шире экрана (по тангенсу): запас около 3° на поворот между кадрами
const REFL_TURN = Math.cos((6 * Math.PI) / 180); // развернулись сильнее — снимаем отражение заново, не дожидаясь очереди
const LEVELS = 6; // слоёв свечения: 1/4, 1/8 … 1/128 экрана — самые мелкие дают широкий мягкий ореол
const ULTRA_PIXELS = 8.4e6; // на «ультра» — до размера 4K
// «Ультра» на видеокартах Apple. По замеру на его Mac mini M4 (экран 5K, 2 декабря): как было — 4K и буфер с восемью
// пробами на точку — 37–45 мс (около 25 кадров в секунду; «высокая» там же — 10–12 мс). Сглаживание итоговым проходом
// вместо проб: 24–31 мс; оно же при 5,6 млн точек — 18–23, при 4,6 млн — 15,5–20. Поэтому на Apple у «ультра» —
// итоговый проход, 4,6 млн точек (честнее 1440p и мельче 4K) и тени через кадр, как у «высокой»; остальное «ультра»
// (зеркало мира в воде, дальняя мелочь, подробные деревья) остаётся. Дальше держит 60 кадров подстройка разрешения.
const ULTRA_PIXELS_APPLE = 4.6e6;
const UPX_Q = Number(urlQ.get('upx')) || 0; // ?upx=число — потолок точек «ультра», млн (для замеров)
// «Кино» (этап 49): 30 кадров в секунду и вдвое больше времени на кадр. На Apple — 5,6 млн точек (у «ультра» — 4,6),
// сглаживание — во времени (TAA), а не пробами. Выключатели для проверок: ?taa=0, ?mblur=0, ?grain=0
const KINO_PIXELS = 8.4e6;
const KINO_PIXELS_APPLE = 5.6e6;
const TAA_ON = urlQ.get('taa') !== '0';
const MBLUR_ON = urlQ.get('mblur') !== '0';
const GRAIN_ON = urlQ.get('grain') !== '0';
const CLOUDVOL_ON = urlQ.get('cloudvol') !== '0'; // ?cloudvol=0 — в «Кино» прежние облака-картинки вместо объёмных
// «Запас „Высокой“» (этап 58). На «Высокой» и «Ультра» (60 кадров) — тоже сглаживание во времени, без размытия в движении
// и зерна: мерцание ряби, листвы и лески уходит, как в «Кино». Объёмные облака — и на «Высокой», в буфере в шестую долю
// кадра по стороне (в «Кино» — в четверть). Тени этих облаков ложатся на землю, воду и модели (CloudVol.shadow).
// Выключатели для замеров: ?htaa=0 — «Высокая» и «Ультра» как прежде (MSAA или FXAA, облака-картинки); ?hclouds=0 —
// без объёмных облаков на «Высокой»; ?hcdiv=4 — их буфер в четверть кадра; ?cloudsh=0 — тени облаков прежние (рисунок шума)
const HTAA_ON = urlQ.get('htaa') !== '0';
const HCLOUDS_ON = urlQ.get('hclouds') !== '0';
const HC_DIV = Math.max(2, Math.min(12, Number(urlQ.get('hcdiv')) || 6));
const CLOUDSH_ON = urlQ.get('cloudsh') !== '0';
// Этап 64 «Доводка»: сглаживание во времени дешевле. На видеокартах с плиточной отрисовкой (Apple, телефоны) дорог
// каждый проход по буферу кадра — его приходится прочитать из памяти и записать обратно. Было после прохода сцены
// ещё три таких: облака на небо, копия готового кадра (blitFramebuffer) и «поздние». Стало: облака считаются до
// сцены и ложатся на небо в том же проходе, что и сама сцена; копия — квадратом в одном проходе с «поздними», без
// чтения старого цвета. Выключатели для сравнения: ?cput=0 — облака как прежде, ?tcopy=0 — копия как прежде.
const CPUT_ON = urlQ.get('cput') !== '0';
const TCOPY_ON = urlQ.get('tcopy') !== '0';
// Слой «поздних»: свои руки с удочкой, леска и дождь. В «Кино» они рисуются после сглаживания во времени, поверх
// готового кадра: прикреплённое к камере и быстрое в прошлых кадрах стоит не там, где теперь, и тянуло бы шлейфы.
// Основная камера видит этот слой всегда (main.js), зеркало воды — нет.
export const LATE_LAYER = 7;
const setLate = (o) => o.layers.set(LATE_LAYER);
/** Виден ли предмет в этой сцене: он и все его родители видимы и он к ней прикреплён. */
function shownInScene(o, scene) {
  for (let n = o; n; n = n.parent) {
    if (!n.visible) return false;
    if (n === scene) return true;
  }
  return false;
}
/**
 * Отметить сетки движущегося слоем MOVER_LAYER (этап 64): обычные непрозрачные сетки, с костями и без; копии
 * (InstancedMesh), линии, точки и прозрачное — нет (их скорость одним движением предмета не описать или глубины у них нет).
 */
function markMover(root) {
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.layers.isEnabled(MOVER_LAYER) || o.layers.isEnabled(LATE_LAYER)) return;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    if (!m || m.transparent || m.depthWrite === false || m.visible === false) return;
    o.layers.enable(MOVER_LAYER);
  });
}
// Сколько точек рисуем на каждой ступени, не больше (надписи и меню от этого не зависят — они поверх, в родном
// разрешении экрана). Раньше потолок был только у «высокого» и стоял на 5,6 млн: на экране 5K (2560×1440 точек
// страницы) «высокое» рисовало 5,6 млн точек, а «среднее» — все 8,3 млн, и было тяжелее «высокого».
// По замеру на Apple M4 каждый миллион точек — 2–4 мс кадра; 3,4 млн — это честные 1440p.
const PIXELS = { low: 2.1e6, medium: 2.8e6, high: PX_Q > 0 ? PX_Q * 1e6 : 3.4e6 };
const SHARP_PIXELS = 5.6e6; // «высокое» на видеокарте с большим запасом (ставит подбор качества — setSharp)
// «Запас кадра» (2 декабря). Кадр «высокой» и «ультра» мельче экрана: на 5K — вдвое по стороне. Раньше его растягивал
// браузер — просто размывая. Теперь холст — в родном разрешении экрана, а кадр растягивает свой проход по кромкам
// (EASU из AMD FidelityFX Super Resolution 1): контуры, снасти и надписи на вывесках остаются чёткими. ?up=0 — как раньше.
// Холст больше UP_MAX_PX точек не держим. Холст со сглаживанием пробами (canvasAA) дорог: на Apple M4 каждый миллион его
// точек — около 0,2 мс кадра (экран 5K — +2,7 мс), поэтому с ним — не больше 4K; без проб 5K стоит 0,9 мс.
const UP_ON = urlQ.get('up') !== '0';
const UP_MAX_PX = Number(urlQ.get('upmax')) * 1e6 || 15e6;
const UP_MAX_PX_AA = 8.4e6;
const UP_MIN = 1.2; // свой проход — когда экран больше кадра хотя бы во столько раз по стороне
const UP_SHARP = 0.25; // и немного резкости перед ним (как RCAS у FSR, но в разрешении кадра — дешевле)
const UP_EASU = urlQ.get('upmode') === 'easu'; // ?upmode=easu — растяжка EASU (по умолчанию — бикубическая, см. BICUBIC)
// Отскок света (2 декабря): освещённое рядом — доски, трава, стена, борт — подсвечивает своим цветом то, что рядом
// в тени. Четверть кадра, восемь проб вокруг точки (те же, что у затенения в углах). ?bounce=0 — выключить.
const BOUNCE_ON = urlQ.get('bounce') !== '0';
const BOUNCE_K = Number(urlQ.get('bouncek')) || 0.6;
const BOUNCE_R = 1.3; // радиус проб, м
let toneRev = 0; // номер пересборки итогового прохода: другой текст шейдера — значит, его точно соберут заново
// Итоговый проход, когда кадр идёт не прямо на экран, а в буфер перед растяжкой (outRatio): three.js в буфер тональную
// кривую и перевод в sRGB не вставляет (считает, что это ещё не конец) — вписываем их сами, той же кривой.
const finalRT = (src) =>
  '#include <tonemapping_pars_fragment>\n' +
  src.replace('#include <tonemapping_fragment>', 'gl_FragColor.rgb = CustomToneMapping( gl_FragColor.rgb );').replace('#include <colorspace_fragment>', 'gl_FragColor = sRGBTransferOETF( gl_FragColor );');
const mk = (frag, uniforms) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false });
const reprojU = () => ({ uReproj: { value: new THREE.Matrix4() }, uProj: { value: new THREE.Vector4() }, uCamR: { value: new THREE.Vector3() }, uCamU: { value: new THREE.Vector3() }, uCamF: { value: new THREE.Vector3() }, uCamY: { value: 1 } });
const TEX_SLOTS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap', 'alphaMap'];
/** На следующем кадре; вкладка в фоне кадров не получает — тогда по таймеру. */
const nextFrame = (fn) => {
  let done = false;
  const go = () => {
    if (done) return;
    done = true;
    fn();
  };
  requestAnimationFrame(go);
  setTimeout(go, 250);
};

export const QUALITIES = ['low', 'medium', 'high'];
export class Gfx {
  /**
   * canvasAA — сглаживание самого холста (пробы на точку). Нужно, только когда сцена рисуется прямо в него — «среднее»
   * и «низкое». «Высокая» рисует в свой буфер и сглаживает сама, а холсту с пробами платит за каждый кадр зря: на Apple M4
   * при экране 5K кадр в холст с пробами — 3,1 мс, без проб — 0,9 (замер 2 декабря). Решает игра при запуске (main.js):
   * без проб — только если «высокая» уже выбрана или подобрана на этой машине. ?canvasaa=1 — холст с пробами всегда.
   * Если потом игра уйдёт на «среднее» — оно пойдёт со своей обработкой кадра (lite: свечение и сглаживание итоговым проходом).
   */
  constructor(canvas, quality, { canvasAA = true } = {}) {
    this.canvasAA = canvasAA || urlQ.get('canvasaa') === '1';
    // «Обратная» глубина (этап 52): где видеокарта умеет (EXT_clip_control — почти все Mac, Windows, Chrome, Safari 17+),
    // буфер глубины хранит 1 у глаза и 0 вдали, и в буфере сцены он в плавающей точке. Точность тогда почти одна и та же
    // на любом расстоянии: прежде на 60 м две поверхности, разошедшиеся меньше чем на 3 мм, спорили за точку, и камни,
    // склоны и модели вдали «мерцали» пятнами при каждом движении камеры (а в «Кино» — и стоя на месте). ?revz=0 — как прежде.
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: this.canvasAA, powerPreference: 'high-performance', stencil: false, reversedDepthBuffer: REVZ }));
    this.revZ = r.state.buffers.depth.getReversed();
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.CustomToneMapping;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    // буферы с запасом яркости умеют не все видеокарты; без них «высокое» рисуется напрямую, без свечения
    this.canPost = r.capabilities.isWebGL2 !== false && (r.extensions.has('EXT_color_buffer_float') || r.extensions.has('EXT_color_buffer_half_float'));
    this.post = null;
    // затенение в углах и отражения в воде можно выключить на ходу — для замеров, во что они обходятся
    this.aoK = AO_K;
    // воздух и лучи солнца на этот кадр — ставит мир (world.js, atmo): куда светит солнце, цвет и сила лучей,
    // свечение воздуха к солнцу, дымка над водой
    this.atmo = null;
    this.air = AIR;
    this.dof = 0; // глубина резкости: 1 — фон размыт (рыба в руках); ставит игра
    this.dofNear = 1.6; // ближе этого всё резкое, м
    this.dofFar = 9; // дальше этого размыто в полную силу
    this._v = new THREE.Vector3();
    this._w = new THREE.Vector3();
    this.reflLevel = REFLECT ? 2 : 0; // отражения в воде: 2 — буфер в полкадра, 1 — в четверть (дешевле), 0 — нет
    // «Среднее» со свечением: кадр рисуется в буфер, свечение и тональная кривая — отдельным проходом; вода отражает
    // небо с облаками (но не мир); без затенения в углах, воздуха и размытия. Включает игра по замеру (setGlow);
    // с него телефоны перестают быть «плоскими».
    this.glow = GLOW_Q === '1' && this.canPost;
    this.skyRefl = SKYREFL; // отражение неба на «среднем» со свечением (для замеров и проверок выключается на ходу)
    // «Ультра» поверх «высокого»: сглаживание ×8, отражение в полный размер и каждый кадр, больше точек и подробностей
    // вдали. Включает только сам игрок в настройках (setUltra): автоподбор его не берёт.
    this.ultra = false;
    this.gpu = '';
    try {
      const gl = r.getContext();
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      this.gpu = String((dbg && gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) || gl.getParameter(gl.RENDERER) || '');
    } catch (e) {
      /* имя видеокарты скрыто — считаем обычной */
    }
    this.sharp = false; // у видеокарты большой запас: «высокое» рисует до SHARP_PIXELS точек (setSharp)
    // «Кино» поверх «ультра» (этап 49): 30 кадров, сглаживание во времени, размытие в движении, зерно. Включает только
    // игрок в настройках (setCinema), вместе с «ультра».
    this.cinema = false;
    this.late = []; // что рисовать после сглаживания во времени (LATE_LAYER): руки с удочкой, леска, дождь — ставит игра
    this.putEarly = CPUT_ON; // этап 64: облака на небо — одним проходом со сценой (для сравнения в одной сессии — false)
    this.movers = []; // этап 64: движущиеся предметы для размытия в «Кино» — [предмет, радиус, м]; ставит игра
    this.oBlur = OBLUR_ON; // размытие движущихся предметов (для проверок — false)
    this.tCopy = TCOPY_ON; // этап 64: готовый кадр в буфер сцены — квадратом, одним проходом с «поздними»
    this.mbK = 0.5; // выдержка для размытия в движении: доля кадра (0 — без размытия)
    this.prevVP = new THREE.Matrix4(); // «мир → экран» прошлого кадра «Кино», без сдвига на долю точки
    this.prevOk = false;
    this.prevPos = new THREE.Vector3();
    this.prevFwd = new THREE.Vector3();
    this._kp = new THREE.Vector3();
    this._kf = new THREE.Vector3();
    this.jitN = 0;
    this.kinoHide = []; // что в «Кино» в кадре не рисуется (облака-картинки: вместо них объёмные), а в зеркале воды — да
    this.cloudVol = null; // объёмные облака «Кино» (cloudvol.js): заводятся при первом кадре «Кино»
    this.ssr = SSR; // мир в воде — лучом по кадру (для замеров выключается на ходу; см. mirrorWorld)
    this.aaForce = null; // для замеров на ходу: число проб буфера сцены (0, 2, 4) вместо положенного
    r.info.autoReset = false; // счёт вызовов отрисовки — за весь кадр (тени, отражение, сцена), а не за последний проход
    this.scale = 1; // доля от разрешения ступени качества: её уменьшает автоподбор, когда кадры проседают
    this.warmQ = []; // модели, чьи текстуры ждут очереди к видеокарте (warm)
    this.sent = new WeakSet(); // текстуры, уже отданные видеокарте через warm
    this.warmFast = true; // за заставкой текстуры уходят без оглядки на кадры; игра выключает (main.js, boot)
    // следующий кадр — с тенями, даже если по очереди ему их пропускать: «первый показ» (main.js, warmDraw) собирает
    // шейдеры теней для всего, что их отбрасывает, — без теней в этом кадре они собрались бы уже в игре, рывком
    this.shadowsNext = false;
    this.warmed = 0;
    this.quality = null;
    this.w = this.h = 0;
    this.ratio = 0;
    this.oratio = 0; // точек холста на точку экрана (больше ratio, когда кадр растягивает свой проход — outRatio)
    this.rw = this.rh = 0; // размер кадра в точках (буферы сцены); холст может быть больше
    this.upK = 1; // во сколько раз холст больше кадра по стороне
    this._db = null;
    this.drawn = false; // кадр нарисован (ставит render, снимает игра в конце своего кадра)
    this.wiped = false; // холст стёрт сменой размера после отрисовки
    this.setQuality(quality || 'high');
  }
  /** Лёгкая обработка кадра идёт сейчас? («среднее» со свечением) */
  get lite() {
    return this.quality === 'medium' && (this.glow || !this.canvasAA) && this.canPost;
  }
  /** Свечение на «среднем» включено адресом (?glow=1) — автоподбор его не трогает. */
  get glowForced() {
    return GLOW_Q === '1';
  }
  /** «Среднее» со свечением: включить или выключить. Возвращает true, если что-то изменилось. */
  setGlow(on) {
    on = (GLOW_Q === '1' || (!!on && GLOW_Q !== '0')) && this.canPost;
    if (on === this.glow) return false;
    this.glow = on;
    if (this.quality === 'medium') this.dropPost(); // буферы нужны только со свечением; соберутся при первом кадре
    return true;
  }
  /** «Ультра» поверх «высокого». Возвращает true, если что-то изменилось. */
  setUltra(on) {
    on = !!on;
    if (on === this.ultra) return false;
    this.ultra = on;
    this.applyDetail();
    this.dropPost(); // буфер сцены — с другим сглаживанием, буфер отражения — другого размера
    this.w = 0; // и точек больше: размер холста считаем заново
    this.resize();
    return true;
  }
  /** «Кино» поверх «ультра» (этап 49). Возвращает true, если что-то изменилось. */
  setCinema(on) {
    on = !!on;
    if (on === this.cinema) return false;
    this.cinema = on;
    this.prevOk = false;
    this.dropPost(); // буферы сцены — без проб, плюс два буфера прошлого и буфер размытия
    this.w = 0; // и точек больше: размер холста считаем заново
    this.resize();
    return true;
  }
  /**
   * Сглаживание во времени (TAA) сейчас идёт? В «Кино» (этап 49) и — с этапа 58 — на «Высокой» и «Ультра»;
   * «среднему» и «низкому» оно не по силам. taaOff — для замеров и проверок (setTaa).
   */
  taaOn() {
    return this.quality === 'high' && this.canPost && TAA_ON && (this.cinema || (HTAA_ON && !this.taaOff));
  }
  /** Для замеров и проверок: сглаживание во времени на «Высокой» выключить (как до этапа 58) или включить. */
  setTaa(on) {
    if (!on === !!this.taaOff) return false;
    this.taaOff = !on;
    this.prevOk = false;
    if (this.post) this.sizePost(); // буфер сцены — с пробами или без, буферы прошлого — в размер кадра или крохи
    return true;
  }
  /** Объёмные облака положены этой ступени? «Кино» — всегда, «Высокая» и «Ультра» — вместе со сглаживанием во времени. */
  cloudTier() {
    return CLOUDVOL_ON && this.taaOn() && (this.cinema || HCLOUDS_ON);
  }
  /** Буфер объёмных облаков — во столько раз меньше кадра по стороне. */
  cloudDiv() {
    return this.cinema ? 4 : HC_DIV;
  }
  /** Подробности мира по ступени качества (и «ультра»). */
  applyDetail() {
    const q = this.quality;
    const U = this.ultra && q === 'high';
    detail.lod = U ? 1.3 : q === 'high' ? 1 : q === 'medium' ? 0.7 : 0.45; // подробные деревья и камни — только вблизи
    detail.grass = q === 'high' ? 44 : q === 'medium' ? 30 : 0; // пучки травы вокруг игрока; на «низком» их нет
    detail.far = U ? 230 : q === 'high' ? 170 : q === 'medium' ? 125 : 85; // с какого расстояния видна мелочь размером в метр (ящик, бочка)
    detail.kelp = q === 'high' ? 1 : q === 'medium' ? 0.6 : 0.3; // водоросли на дне: на слабых видеокартах реже
    detail.rays = q !== 'low'; // лучи низкого солнца: на «низком» кадр рисуется без буфера — там их нет
  }
  /** Отражения в воде включены? (уровень — reflLevel, меняется через setRefl) */
  get reflect() {
    return this.reflLevel > 0;
  }
  set reflect(v) {
    this.setRefl(v ? this.reflLevel || 2 : 0);
  }
  /** Уровень отражений: 2 — в полкадра, 1 — в четверть, 0 — выключены. Меняется только буфер отражения — это дёшево. */
  setRefl(level) {
    level = Math.max(0, Math.min(2, level | 0));
    if (level === this.reflLevel) return;
    this.reflLevel = level;
    if (this.post && this.quality === 'high') this.sizeRefl();
  }
  /** Отражения — какие положены ступени: сбрасывает то, что убавил автоподбор (игрок выбрал качество сам). */
  resetRefl() {
    this.setRefl(REFLECT ? 2 : 0);
  }
  sizeRefl() {
    const p = this.post;
    const size = this.rsize(new THREE.Vector2());
    // небу с облаками хватает четверти кадра; зеркало мира — в полкадра, на «ультра» — в полный размер (на Apple —
    // тоже в полкадра: рябь его всё равно размывает, а второй проход сцены во весь кадр там дорог)
    const world = this.mirrorWorld();
    const div = !world ? 4 : this.ultra && !this.apple() ? 1 : 2;
    p.reflWorld = world;
    p.refl.setSize(Math.max(2, Math.round(size.x / div)), Math.max(2, Math.round(size.y / div)));
    this.reflOk = false; // буфер отражения очищен — в ближайшем кадре снимаем заново
  }
  setQuality(q) {
    if (!QUALITIES.includes(q)) q = 'high';
    if (q === this.quality) return;
    this.quality = q;
    const r = this.renderer;
    r.shadowMap.enabled = q !== 'low';
    r.shadowMap.needsUpdate = true;
    surfaceU.uDetail.value = q === 'low' ? 0 : 1; // на «низком» — без фактуры дерева и камня: экономим выборки из текстур
    this.applyDetail();
    this.dropPost();
    this.w = 0;
    this.resize();
  }
  /** Сколько точек буфера на одну точку экрана. */
  pixelRatio(w, h) {
    const dpr = window.devicePixelRatio || 1;
    const q = this.quality;
    const lim = q === 'low' ? 1 : q === 'medium' ? 1.5 : 2;
    const cap = q === 'high' && this.cinema ? (UPX_Q > 0 ? UPX_Q * 1e6 : this.apple() ? KINO_PIXELS_APPLE : KINO_PIXELS) : q === 'high' && this.ultra ? (UPX_Q > 0 ? UPX_Q * 1e6 : this.apple() ? ULTRA_PIXELS_APPLE : ULTRA_PIXELS) : q === 'high' && this.sharp ? SHARP_PIXELS : PIXELS[q] || PIXELS.high;
    const base = Math.min(dpr, lim, Math.sqrt(cap / Math.max(1, w * h)));
    this.fullPx = w * h * base * base; // точек в кадре при полном разрешении ступени (без поправки автоподбора)
    // мельче 540 строк не рисуем: дальше картинка разваливается (надписи и меню от этого не зависят — они поверх)
    return Math.min(base, Math.max(base * this.scale, 540 / Math.max(1, h)));
  }
  /** Большой запас у видеокарты: «высокое» рисует больше точек (до 5,6 млн). Решает подбор качества по замеру. */
  setSharp(on) {
    on = !!on;
    if (on === this.sharp) return false;
    this.sharp = on;
    this.w = 0;
    this.resize();
    return true;
  }
  /**
   * Сглаживание кромок: сколько проб на точку у буфера сцены (0 — сглаживает итоговый проход, FXAA).
   * Буфер с пробами (×4) на видеокартах Apple очень дорог: по замеру на Apple M4 «высокое» при 2,1 млн точек стоит
   * 17,3–18,4 мс с ним и 12,6–15,6 мс без него, при 3,4 млн — 22 и 16,7. Видеокарта там «плиточная»: все пробы
   * приходится выгружать в память и собирать обратно, а вода посреди кадра снимает копию буфера — и это делается
   * дважды. Сглаживание самого холста («среднее» и «низкое» рисуются прямо в него) там же дёшево — его не трогаем.
   * «Ультра» — выбор игрока ради картинки: у неё ×4, а на Apple — тоже итоговый проход (×8 при 4K стоило на M4 около
   * 40 мс кадра — 25 кадров в секунду; см. ULTRA_PIXELS_APPLE).
   */
  aaSamples() {
    if (this.aaForce != null) return this.aaForce;
    if (MSAA_Q != null && MSAA_Q !== '') return Math.max(0, Math.min(8, Number(MSAA_Q) | 0));
    if (this.taaOn()) return 0; // «Кино» (и с этапа 58 — «Высокая» и «Ультра») сглаживает во времени
    if (this.ultra && this.quality === 'high') return this.apple() ? 0 : 4;
    // по полному разрешению ступени, а не по нынешнему: автоподбор двигает разрешение, и способ сглаживания не должен
    // от этого скакать туда-сюда
    return this.apple() || (this.fullPx || 0) > 2.7e6 ? 0 : 4;
  }
  /** Видеокарта Apple: «плиточная», буфер с пробами и лишние проходы ей особенно дороги. */
  apple() {
    return /apple/i.test(this.gpu);
  }
  /**
   * Мир в воде отражается зеркалом (сцена рисуется второй раз, глазами отражённой камеры)? Так — на «ультра» и там,
   * где копии кадра для воды нет (wsceneOk). Иначе на «высоком» мир отражается лучом по кадру (вода сама находит в
   * уже нарисованном кадре то, что в ней отразится, — water.js, ssrHit), а зеркалу остаётся только небо с облаками:
   * на Apple M4 второй проход сцены стоил 3,5 мс в среднем и 5–6 мс в тяжёлых кадрах, небо — доли миллисекунды.
   */
  mirrorWorld() {
    return this.quality === 'high' && this.reflLevel >= 2 && (this.ultra || !(this.ssr && WSCENE && this.wsceneOk !== false));
  }
  /** Разрешение: доля от положенного ступени качества (0,4…1). Меняется шагами не мельче 1,5 %. */
  setScale(k) {
    k = Math.max(0.4, Math.min(1, k));
    if (Math.abs(k - this.scale) < 0.015) return false;
    this.scale = k;
    this.resize();
    return true;
  }
  /**
   * Собрать шейдеры сцены под ступень качества tier, не подвешивая страницу. У «высокого» они свои (сцена рисуется
   * в буфер с запасом яркости, тональная кривая — отдельным проходом), у «низкого» — без теней. Собранное three.js
   * держит по материалу, так что потом ступень (или набор источников света) переключается без рывка.
   * Возвращает обещание: готово, когда видеокарта всё собрала.
   */
  shaders(scene, camera, tier = this.quality, glow = this.glow, into = null) {
    const r = this.renderer;
    const was = r.shadowMap.enabled;
    let done;
    let buf = false;
    try {
      r.shadowMap.enabled = tier !== 'low';
      // кадр этой ступени рисуется в буфер («высокое» и «среднее» со свечением) — у материалов для этого свои шейдеры
      buf = this.canPost && (tier === 'high' || (tier === 'medium' && (glow || !this.canvasAA)));
      if (buf) {
        this.ensurePost();
        r.setRenderTarget(this.post.scene);
      }
      done = r.compileAsync(scene, camera, into || scene); // сама сборка уходит в фон; что именно собирать, решается здесь, сразу (into — сцена, в которую встанет scene: её свет)
    } finally {
      r.setRenderTarget(null);
      r.shadowMap.enabled = was;
      if (buf && this.quality !== 'high' && !this.lite) this.dropPost(); // буферы нужны были только чтобы назвать шейдеры
    }
    return Promise.race([done, new Promise((ok) => setTimeout(ok, 30000))]).catch(() => {});
  }
  /**
   * Собрать шейдеры предмета, пришедшего уже в игре (этап 64): в фоне, не дожидаясь его первого показа. Спрятанное
   * three.js не собирает — на время сборки предмет «виден». scene — откуда свет.
   */
  precompile(obj, camera, scene) {
    const v = obj.visible;
    obj.visible = true;
    try {
      const p = this.renderer.compileAsync(obj, camera, scene);
      if (p && p.catch) p.catch(() => {});
    } catch (e) {
      // не собралось заранее — соберётся при первом показе, как прежде
    } finally {
      obj.visible = v;
    }
  }
  /**
   * Отдать видеокарте текстуры модели заранее. Иначе они уходят все разом в том кадре, где модель впервые показалась
   * (у рыбы их три), и этот кадр выходит долгим — рывок в самом начале вываживания. В игре — по одной текстуре за кадр;
   * за заставкой (warmFast) и в фоновой вкладке спешить можно: сколько успеем за 10 мс, потом уступаем странице.
   * Возвращает обещание: готово, когда все текстуры модели у видеокарты.
   */
  warm(root) {
    const list = [];
    const seen = new Set();
    root.traverse((o) => {
      for (const m of Array.isArray(o.material) ? o.material : o.material ? [o.material] : []) {
        for (const k of TEX_SLOTS) {
          const t = m[k];
          // уже отданные видеокарте не ставим в очередь: у моделей одного набора текстуры общие, и без этого
          // очередь из десятков повторов задерживала текстуры рыбы, которая вот-вот клюнет
          if (t && t.isTexture && !t.isRenderTargetTexture && t.image && (t.image.width || t.image.data) && !seen.has(t) && !this.sent.has(t)) {
            seen.add(t);
            list.push(t);
          }
        }
      }
    });
    if (!list.length) return Promise.resolve(0);
    return new Promise((ok) => {
      this.warmQ.push({ list, ok, n: list.length });
      this.pump();
    });
  }
  pump() {
    if (this.pumping) return;
    this.pumping = true;
    const fast = () => this.warmFast || document.hidden;
    const again = () => (fast() ? yieldNow().then(tick) : nextFrame(tick));
    const tick = () => {
      const t0 = performance.now();
      let again1 = false; // повтор (текстура уже у видеокарты) кадра не стоит — берём следующую сразу
      do {
        const job = this.warmQ[0];
        if (!job) {
          this.pumping = false;
          return;
        }
        const t = job.list.pop();
        again1 = this.sent.has(t);
        try {
          if (!again1) this.renderer.initTexture(t);
          this.sent.add(t);
        } catch (e) {
          /* эта текстура загрузится при первом показе */
        }
        if (!again1) this.warmed++;
        if (!job.list.length) {
          this.warmQ.shift();
          job.ok(job.n);
        }
      } while ((again1 || fast()) && performance.now() - t0 < 10);
      again();
    };
    again();
  }
  /**
   * Перед первым кадром: собрать шейдеры всей сцены (shaders) и отдать текстуры видеокарте — иначе всё это случится
   * рывками уже в игре, когда предмет впервые попадёт в кадр. onStep(доля) — для полосы загрузки.
   */
  async prepare(scene, camera, onStep = () => {}, extra = []) {
    const r = this.renderer;
    await this.shaders(scene, camera);
    onStep(0.5);
    const seen = new Set();
    const take = (t) => {
      if (t && t.isTexture && !t.isRenderTargetTexture && t.image && (t.image.width || t.image.data)) seen.add(t);
    };
    for (const t of extra) take(t);
    scene.traverse((o) => {
      for (const m of Array.isArray(o.material) ? o.material : o.material ? [o.material] : []) {
        for (const k of TEX_SLOTS) take(m[k]);
        if (m.uniforms) for (const u of Object.values(m.uniforms)) take(u && u.value);
      }
    });
    let i = 0;
    for (const t of seen) {
      try {
        r.initTexture(t);
      } catch (e) {
        /* эта текстура загрузится при первом показе */
      }
      if (++i % 6 === 0) {
        onStep(0.5 + (0.5 * i) / seen.size);
        await yieldNow();
      }
    }
    onStep(1);
    return seen.size;
  }
  resize() {
    const cv = this.renderer.domElement;
    let w = cv.clientWidth || window.innerWidth;
    let h = cv.clientHeight || window.innerHeight;
    // Окно без размера (свёрнутая панель, вкладка ещё не показана): буфер нулевого размера видеокарта не принимает
    // («Framebuffer is incomplete»). Прежний размер оставляем как есть и не рисуем, пока окно не появится.
    this.blank = !(w > 0 && h > 0);
    if (this.blank) {
      if (this.w) return false;
      w = 1280; // размера ещё не было вовсе — берём условный, чтобы было из чего считать пропорции
      h = 720;
    }
    const ratio = this.pixelRatio(w, h);
    const oratio = this.outRatio(w, h, ratio);
    if (w === this.w && h === this.h && ratio === this.ratio && oratio === this.oratio) return false;
    const sized = w !== this.w || h !== this.h;
    // холст трогаем, только если меняется он сам: смена размера стирает его (а с растяжкой своим проходом автоподбор
    // меняет только кадр — без стёртого холста и чёрной вспышки)
    if (sized || oratio !== this.oratio) {
      this.renderer.setPixelRatio(oratio);
      this.renderer.setSize(w, h, false);
      this.wiped = true; // смена размера стирает холст: пока кадр не нарисован заново, показывать нечего (см. конец frame в main.js)
    }
    this.w = w;
    this.h = h;
    this.ratio = ratio;
    this.oratio = oratio;
    this.rw = Math.max(1, Math.floor(w * ratio));
    this.rh = Math.max(1, Math.floor(h * ratio));
    this.upK = oratio / ratio;
    if (this.post) this.sizePost();
    return sized;
  }
  /**
   * Сколько точек холста на точку экрана. Обычно столько же, сколько у кадра (ratio). На «высокой» и «ультра» (не
   * в «Кино»: там кадр крупнее; и не на «ультра» у Apple — см. ниже) холст — в родном разрешении экрана, если экран
   * больше кадра хотя бы в UP_MIN раз по стороне: кадр до него растягивает свой проход, а не браузер.
   */
  outRatio(w, h, ratio) {
    // «ультра» на Apple и так на пределе 60 кадров (кадр крупнее): растяжка там стоила бы ещё 1,1–1,8 мс
    if (!UP_ON || this.upOff || this.quality !== 'high' || this.cinema || (this.ultra && this.apple()) || !this.canPost) return ratio;
    const out = Math.min(window.devicePixelRatio || 1, 2);
    // только до родного разрешения экрана: недотянутое браузер всё равно растянет размытием (на 5K холст 4K резкости
    // почти не прибавлял — кромки 5,64 → 5,70, а во весь экран — 6,94); холст с пробами — не больше 4K (он дорогой)
    if (w * h * out * out > (this.canvasAA ? UP_MAX_PX_AA : UP_MAX_PX)) return ratio;
    return out >= ratio * UP_MIN ? out : ratio;
  }
  /** Размер кадра в точках (буферы сцены и обработки). Холст бывает больше — см. outRatio. */
  rsize(v) {
    if (this.rw > 0) return v.set(this.rw, this.rh);
    return this.renderer.getDrawingBufferSize(v);
  }
  /**
   * Палитру сменили на ходу: вписать её тональную кривую. На «высоком» кривая живёт в одном шейдере — итоговом проходе,
   * он пересобирается сразу; на остальных ступенях она вшита в шейдеры всех материалов и сменится после перезагрузки.
   */
  retone() {
    setTone();
    const p = this.post;
    if (!p) return;
    const u = p.final.uniforms;
    p.final.dispose();
    p.final = mk(FINAL + `\n// кривая ${++toneRev}`, u);
    p.finalRT.dispose();
    p.finalRT = mk(finalRT(FINAL) + `\n// кривая ${toneRev}`, u);
  }
  dropPost() {
    const p = this.post;
    if (!p) return;
    for (const t of [p.scene, p.wcopy, ...p.down, ...p.up, p.ao, p.aoB, p.refl, p.rays, p.sunVis, p.dofT, ...p.taa, p.mb, p.vel, p.velT, p.velN, p.fin, p.bounce]) t.dispose();
    if (this.velFb) {
      this.renderer.getContext().deleteFramebuffer(this.velFb.fb);
      this.velFb = null;
    }
    p.scene.depthTexture.dispose();
    p.wcopy.depthTexture.dispose();
    p.refl.depthTexture.dispose();
    for (const m of [p.pre, p.downM, p.upM, p.final, p.finalRT, p.aoM, p.aoBlurM, p.raysM, p.sunVisM, p.dofM, p.taaM, p.cpM, p.mbM, p.velTM, p.velNM, p.easuM, p.bounceM]) m.dispose();
    p.quad.dispose();
    this.post = null;
    this.reflOk = false;
    if (this.water) {
      this.water.uRefl.value = null;
      this.water.uReflK.value = 0;
    }
  }
  /** Глубина буфера сцены: при «обратной» — в плавающей точке (в ней и весь выигрыш), иначе — 24 бита, как прежде. */
  depthType() {
    return this.revZ ? THREE.FloatType : THREE.UnsignedIntType;
  }
  ensurePost() {
    if (this.post) return;
    const half = { type: THREE.HalfFloatType, depthBuffer: false };
    const one = { format: THREE.RGBAFormat, type: THREE.UnsignedByteType, depthBuffer: false };
    const p = (this.post = {
      // сцена; её глубина нужна затенению в углах. Сглаживание — пробами буфера или итоговым проходом (aaSamples)
      scene: new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: this.aaSamples(), depthTexture: new THREE.DepthTexture(4, 4, this.depthType()) }),
      // копия кадра для воды, когда буфер сцены без проб: читать и писать одну и ту же текстуру нельзя (resolveScene)
      wcopy: new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(4, 4, this.depthType()) }),
      ao: new THREE.WebGLRenderTarget(4, 4, one),
      aoB: new THREE.WebGLRenderTarget(4, 4, one),
      aoM: mk(AO, { tDepth: { value: null }, uTexel: { value: new THREE.Vector2() }, uProj: { value: new THREE.Vector4() }, uRS: { value: new THREE.Vector2(AO_RS[0], AO_RS[1]) }, uSunV: { value: new THREE.Vector4() } }),
      aoBlurM: mk(AOBLUR, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() } }),
      // отражение мира в воде: половина разрешения, без сглаживания
      refl: new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(4, 4, this.depthType()) }), // глубина — как у сцены: вдали в отражении тоже не мерцает
      down: Array.from({ length: LEVELS }, () => new THREE.WebGLRenderTarget(4, 4, half)),
      up: Array.from({ length: LEVELS - 1 }, () => new THREE.WebGLRenderTarget(4, 4, half)),
      pre: mk(PRE, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uThreshold: { value: 1.0 } }),
      downM: mk(DOWN, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() } }),
      upM: mk(UP, { tSrc: { value: null }, tAdd: { value: null }, uTexel: { value: new THREE.Vector2() } }),
      // лучи солнца: четверть кадра
      rays: new THREE.WebGLRenderTarget(4, 4, one),
      dofT: new THREE.WebGLRenderTarget(4, 4, half),
      dofM: mk(DOF, { tScene: { value: null }, tDepth: { value: null }, uPx: { value: new THREE.Vector2() }, uProj: { value: new THREE.Vector4() }, uFocus: { value: new THREE.Vector3(1.6, 9, 8) } }),
      raysM: mk(RAYS, { tDepth: { value: null }, uSun: { value: new THREE.Vector2() }, uAspect: { value: 1.78 }, tCloud: { value: null }, uCloudOn: { value: 0 } }),
      sunVisM: Object.assign(mk(SUNVIS, { tDepth: { value: null }, uSun: { value: new THREE.Vector2() }, uAspect: { value: 1.78 }, tCloud: { value: null }, uCloudOn: { value: 0 } }), { transparent: true }),
      sunVis: new THREE.WebGLRenderTarget(1, 1, one),
      // привыкание глаз: два буфера 1×1 по очереди (прошлое и новое), см. ADAPT
      adA: new THREE.WebGLRenderTarget(1, 1, half),
      adB: new THREE.WebGLRenderTarget(1, 1, half),
      adM: mk(ADAPT, { tScene: { value: null }, tPrev: { value: null }, tSky: { value: null }, uK: { value: new THREE.Vector4(0, 1, 0, 0) } }),
      final: mk(FINAL, {
        tScene: { value: null }, tBloom: { value: null }, tAO: { value: null }, tDepth: { value: null }, tRays: { value: null },
        uBloom: { value: 0.115 }, uVig: { value: 0.32 }, uAO: { value: AO_K },
        uContact: { value: 0 }, tAdapt: { value: null }, uAdaptOn: { value: 0 }, uAdapt: { value: new THREE.Vector4(0.4, 0.4, 0.74, 1.45) },
        uProj: { value: new THREE.Vector4() }, uCamR: { value: new THREE.Vector3() }, uCamU: { value: new THREE.Vector3() }, uCamF: { value: new THREE.Vector3() }, uCamY: { value: 2 },
        uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uHaze: { value: new THREE.Color(0, 0, 0) }, uMist: { value: new THREE.Vector4(1, 1, 1, 0) }, uAtm: { value: new THREE.Vector3(0, 0, 0) },
        uRayCol: { value: new THREE.Color(0, 0, 0) }, uRayT: { value: new THREE.Vector2() }, uPx: { value: new THREE.Vector2() }, uLens: { value: new THREE.Vector2() }, uFlare: { value: new THREE.Vector4(0.5, 0.5, 0, 1.78) }, uFlareCol: { value: new THREE.Color(1, 0.93, 0.8) }, uSharp: { value: 0 }, uAA: { value: 0 }, tSunVis: { value: null }, tDof: { value: null }, uDof: { value: new THREE.Vector3(0, 1.6, 9) }, uGrain: { value: new THREE.Vector2() },
        tBounce: { value: null }, uBounce: { value: 0 }, uBT: { value: new THREE.Vector2() }
      }),
      quad: new FullScreenQuad(null),
      // «Кино»: два буфера прошлого (по очереди: из одного читаем, в другой пишем) и буфер размытия в движении
      taa: [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, half)),
      taaI: 0,
      taaFresh: true,
      mb: new THREE.WebGLRenderTarget(4, 4, half),
      // этап 64: скорости движущихся предметов (только в «Кино», только когда такие в кадре) и клетки 16×16
      vel: new THREE.WebGLRenderTarget(4, 4, half),
      velT: new THREE.WebGLRenderTarget(4, 4, half),
      velN: new THREE.WebGLRenderTarget(4, 4, half),
      velTM: mk(VEL_TILE, { tVel: { value: null } }),
      velNM: mk(VEL_NEAR, { tT: { value: null } }),
      taaM: mk(TAA, { tCur: { value: null }, tHist: { value: null }, tDepth: { value: null }, uPx: { value: new THREE.Vector2() }, uReset: { value: 1 }, ...reprojU() }),
      cpM: mk(COPYPX, { tSrc: { value: null } }),
      mbM: mk(MBLUR, { tSrc: { value: null }, tDepth: { value: null }, tVel: { value: null }, tVelN: { value: null }, uObj: { value: 0 }, uPx: { value: new THREE.Vector2() }, uShutter: { value: 0.5 }, ...reprojU() }),
      // готовый кадр перед растяжкой до экрана (outRatio) и сама растяжка
      fin: new THREE.WebGLRenderTarget(4, 4, { ...one, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }),
      easuM: mk(UP_EASU ? EASU : BICUBIC, { tSrc: { value: null }, uCon: { value: new THREE.Vector2(1, 1) } }),
      // отскок света: четверть кадра
      bounce: new THREE.WebGLRenderTarget(4, 4, half),
      bounceM: mk(BOUNCE, { tDepth: { value: null }, tColor: { value: null }, uTexel: { value: new THREE.Vector2() }, uProj: { value: new THREE.Vector4() }, uR: { value: BOUNCE_R } })
    });
    p.taaM.uniforms.tCur.value = p.scene.texture;
    p.taaM.uniforms.tDepth.value = p.scene.depthTexture;
    p.mbM.uniforms.tDepth.value = p.scene.depthTexture;
    p.mbM.uniforms.tVel.value = p.vel.texture;
    p.mbM.uniforms.tVelN.value = p.velN.texture;
    p.velTM.uniforms.tVel.value = p.vel.texture;
    p.velNM.uniforms.tT.value = p.velT.texture;
    for (const t of [p.vel, p.velT, p.velN]) t.texture.minFilter = t.texture.magFilter = THREE.NearestFilter;
    for (const t of [...p.taa, p.mb]) t.texture.minFilter = t.texture.magFilter = THREE.LinearFilter;
    p.final.uniforms.tScene.value = p.scene.texture;
    p.final.uniforms.tBloom.value = p.up[0].texture;
    p.final.uniforms.tAO.value = p.aoB.texture;
    p.aoM.uniforms.tDepth.value = p.scene.depthTexture;
    p.raysM.uniforms.tDepth.value = p.scene.depthTexture;
    p.sunVisM.uniforms.tDepth.value = p.scene.depthTexture;
    p.final.uniforms.tSunVis.value = p.sunVis.texture;
    p.final.uniforms.tDepth.value = p.scene.depthTexture;
    p.final.uniforms.tRays.value = p.rays.texture;
    p.final.uniforms.tDof.value = p.dofT.texture;
    p.dofM.uniforms.tScene.value = p.scene.texture;
    p.dofM.uniforms.tDepth.value = p.scene.depthTexture;
    p.rays.texture.minFilter = p.rays.texture.magFilter = THREE.LinearFilter;
    p.aoBlurM.uniforms.tSrc.value = p.ao.texture;
    for (const t of [p.ao, p.aoB]) t.texture.minFilter = t.texture.magFilter = THREE.LinearFilter;
    p.easuM.uniforms.tSrc.value = p.fin.texture;
    p.finalRT = mk(finalRT(FINAL), p.final.uniforms); // те же униформы: настройки итогового прохода одни на оба
    p.bounceM.uniforms.tDepth.value = p.scene.depthTexture;
    p.bounceM.uniforms.tColor.value = p.scene.texture;
    p.final.uniforms.tBounce.value = p.bounce.texture;
    p.bounce.texture.minFilter = p.bounce.texture.magFilter = THREE.LinearFilter;
    this.sizePost();
  }
  sizePost() {
    const p = this.post;
    const size = this.rsize(new THREE.Vector2());
    // способ сглаживания зависит от видеокарты и размера кадра: сменился — буфер сцены создаётся заново
    const samples = this.aaSamples();
    if (p.scene.samples !== samples) {
      p.scene.samples = samples;
      p.scene.dispose();
    }
    p.final.uniforms.uAA.value = samples ? 0 : 1;
    p.scene.setSize(size.x, size.y);
    // копия кадра для воды нужна только «высокому» без проб; иначе память под неё не держим
    if (samples || this.quality !== 'high') p.wcopy.setSize(4, 4);
    else p.wcopy.setSize(size.x, size.y);
    p.wcopyReady = false;
    // буферы прошлого — только со сглаживанием во времени, размытия в движении — только в «Кино»
    const T = this.taaOn();
    const K = this.cinema && this.quality === 'high';
    for (const t of p.taa) t.setSize(T ? size.x : 4, T ? size.y : 4);
    p.mb.setSize(K ? size.x : 4, K ? size.y : 4);
    // буфер скоростей — заводится при первом движущемся в кадре (velocityPass); клетки — по 16 точек
    p.velW = K ? size.x : 4;
    p.velH = K ? size.y : 4;
    if (p.vel.width > 4 || !K) p.vel.setSize(p.velW, p.velH);
    const tw = Math.max(1, Math.ceil(p.velW / 16));
    const th = Math.max(1, Math.ceil(p.velH / 16));
    p.velT.setSize(tw, th);
    p.velN.setSize(tw, th);
    const C = this.cloudTier();
    if (this.cloudVol) this.cloudVol.size(C ? size.x : 8, C ? size.y : 8, this.cloudDiv());
    p.taaFresh = true; // прошлое в буферах стёрто
    p.taaM.uniforms.uPx.value.set(1 / size.x, 1 / size.y);
    p.mbM.uniforms.uPx.value.set(1 / size.x, 1 / size.y);
    const hw = Math.max(2, Math.round(size.x / 2));
    const hh = Math.max(2, Math.round(size.y / 2));
    // «среднее» со свечением берёт из всего этого только буфер сцены, свечение и небольшой буфер отражения неба:
    // остальным буферам места не даём
    const lite = this.quality !== 'high';
    for (const t of [p.ao, p.aoB, p.dofT]) t.setSize(lite ? 2 : hw, lite ? 2 : hh);
    this.sizeRefl();
    p.aoM.uniforms.uTexel.value.set(1 / hw, 1 / hh);
    p.aoBlurM.uniforms.uTexel.value.set(1 / hw, 1 / hh);
    let w = Math.max(2, Math.round(size.x / 4));
    let h = Math.max(2, Math.round(size.y / 4));
    p.rays.setSize(lite ? 2 : w, lite ? 2 : h);
    // отскок света — в восьмую долю кадра по стороне: свет плавный, а пробы цвета по кадру дороги (на «ультра» у Apple M4
    // в четверть кадра он стоил 1,1–1,6 мс); готовый кадр перед растяжкой — в размер кадра (если растягиваем)
    const bo = !lite && BOUNCE_ON;
    const bw = Math.max(2, Math.round(size.x / 8));
    const bh = Math.max(2, Math.round(size.y / 8));
    p.bounce.setSize(bo ? bw : 2, bo ? bh : 2);
    p.bounceM.uniforms.uTexel.value.set(1 / bw, 1 / bh);
    p.final.uniforms.uBT.value.set(1 / bw, 1 / bh);
    const up = this.upK > 1.01;
    p.fin.setSize(up ? size.x : 4, up ? size.y : 4);
    p.final.uniforms.uRayT.value.set(1 / w, 1 / h);
    p.final.uniforms.uPx.value.set(1 / size.x, 1 / size.y);
    for (let i = 0; i < LEVELS; i++) {
      p.down[i].setSize(w, h);
      if (i < LEVELS - 1) p.up[i].setSize(w, h);
      w = Math.max(2, Math.round(w / 2));
      h = Math.max(2, Math.round(h / 2));
    }
  }
  /**
   * Вода отражает мир: water — её униформы (uRefl, uReflM, uReflK), hide — что в отражении рисовать не надо
   * (сама вода, пена, руки с удочкой, трава).
   */
  setReflection(water, hide = [], mesh = null) {
    this.water = water;
    this.reflHide = hide;
    // вода рисуется после всего непрозрачного: перед ней снимаем копию уже готового кадра
    if (mesh) mesh.onBeforeRender = (r, s, camera) => this.waterScene(camera);
  }
  /**
   * Вода читает кадр под собой — только на «высоком». Сцена рисуется в буфер со сглаживанием, а выбирать в шейдере
   * можно лишь из его «проявленной» копии; обычно three.js делает копию в конце кадра. Здесь она снимается ещё и
   * посреди кадра, прямо перед водой: к этому мигу нарисовано всё непрозрачное — дно, сваи, борта, камни. По цвету
   * и глубине этой копии вода знает, сколько её на луче взгляда до первого предмета: предметы у поверхности видны
   * яснее, чем дно, всё подводное дрожит вместе с рябью (преломление), а там, где вода упирается в предмет или
   * берег, кромка мягкая и с пеной. Копия — тем же вызовом, каким three.js делает её сам (blitFramebuffer).
   */
  waterScene(camera) {
    const U = this.water;
    if (!U || !U.uSceneK) return;
    const p = this.post;
    let ok = false;
    if (WSCENE && this.wsceneOk !== false && p && this.quality === 'high' && this.renderer.getRenderTarget() === p.scene) {
      try {
        ok = this.resolveScene();
      } catch (e) {
        this.wsceneOk = false;
      }
    }
    U.uSceneK.value = ok ? 1 : 0;
    if (U.uSsr) U.uSsr.value = ok && this.ssrNow ? 1 : 0;
    if (U.uSsrNear) U.uSsrNear.value = this.vmNear || 0; // свои руки и удочка (main.js): луч отражения их не видит
    if (!ok) return;
    const src = p.scene.samples ? p.scene : p.wcopy;
    U.tScene.value = src.texture;
    U.tSceneD.value = src.depthTexture;
    U.uSceneR.value.set(1 / p.scene.width, 1 / p.scene.height, camera.near, camera.far);
    // луч отражения переводится в точку кадра этой матрицей: «мир → экран» той камеры, которой снят кадр
    if (U.uSceneVP) U.uSceneVP.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  }
  /** Для проверок: что сейчас в буфере привыкания глаз — [глаз, мерка неба, кадр] (средние яркости). */
  adaptRead() {
    const p = this.post;
    if (!p || !p.adA) return null;
    const b = new Uint16Array(4);
    this.renderer.readRenderTargetPixels(p.adA, 0, 0, 1, 1, b);
    const f = THREE.DataUtils.fromHalfFloat;
    return [f(b[0]), f(b[1]), f(b[2])];
  }
  /** Брызги в лицо: на «стекле» остаются капли (сила 0…1) и сохнут сами. Только на «высоком» — там есть итоговый проход. */
  wet(k) {
    this.lensK = Math.max(this.lensK || 0, Math.min(1, k));
  }
  /** Для проверок (test/water.cjs): крошечный квадрат перед камерой, материал которого выдаёт «не число» (0 / 0). */
  nanProbe(camera) {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(0.005, 0.005),
      new THREE.ShaderMaterial({ uniforms: { z: { value: 0 } }, vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'uniform float z; void main(){ gl_FragColor = vec4(vec3(z / z), 1.0); }', depthTest: false, transparent: true })
    );
    m.position.set(0.06, 0.02, -0.5).applyMatrix4(camera.matrixWorld);
    m.quaternion.copy(camera.quaternion);
    m.renderOrder = 50;
    m.frustumCulled = false;
    return m;
  }
  resolveScene() {
    const r = this.renderer;
    const rt = this.post.scene;
    const gl = r.getContext();
    const P = r.properties.get(rt);
    const ms = P.__webglMultisampledFramebuffer;
    const fb = P.__webglFramebuffer;
    if (!fb || Array.isArray(fb)) return (this.wsceneOk = false);
    // Буфер сцены без проб (сглаживание — в итоговом проходе): «проявлять» нечего, но читать текстуру, в которую
    // идёт отрисовка, нельзя — цвет и глубина копируются в соседний буфер тем же вызовом.
    const cf = ms ? null : r.properties.get(this.post.wcopy).__webglFramebuffer;
    if (!ms && (!cf || Array.isArray(cf) || this.post.wcopy.width !== rt.width)) return false; // копия ещё не заведена — в этом кадре без неё
    // самый первый раз проверяем, что копия прошла без ошибки: на незнакомом железе лучше остаться без эффекта, чем с битым кадром
    const first = this.wsceneOk === undefined;
    if (first) for (let i = 0; i < 8 && gl.getError() !== gl.NO_ERROR; i++);
    r.state.bindFramebuffer(gl.READ_FRAMEBUFFER, ms || fb);
    r.state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, ms ? fb : cf);
    gl.blitFramebuffer(0, 0, rt.width, rt.height, 0, 0, rt.width, rt.height, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    r.state.bindFramebuffer(gl.FRAMEBUFFER, ms || fb); // как было: сцена дорисовывается в тот же буфер
    if (first) this.wsceneOk = gl.getError() === gl.NO_ERROR;
    this.wsceneN = (this.wsceneN || 0) + 1;
    return this.wsceneOk;
  }
  /**
   * «Кино» (этап 49), после прохода сцены: сглаживание во времени (TAA) → размытие в движении → готовый цвет обратно
   * в буфер сцены (глубина в нём остаётся) → поверх рисуются «поздние» (LATE_LAYER): руки с удочкой, леска, дождь.
   * Свечение, затенение, воздух и итоговый проход дальше идут как обычно — по буферу сцены.
   */
  kinoResolve(scene, camera, pass, vel = false) {
    const r = this.renderer;
    const p = this.post;
    const pos = this._kp.setFromMatrixPosition(camera.matrixWorld);
    const fwd = this._kf.set(0, 0, -1).transformDirection(camera.matrixWorld);
    // скачок камеры (перенос, смена вида, первый кадр) — прошлое не годится
    const reset = !this.prevOk || p.taaFresh || pos.distanceTo(this.prevPos) > 2.5 || fwd.dot(this.prevFwd) < 0.75;
    p.taaFresh = false;
    const e = camera.projectionMatrix.elements;
    const m = camera.matrixWorld.elements;
    for (const U of [p.taaM.uniforms, p.mbM.uniforms]) {
      U.uReproj.value.multiplyMatrices(this.prevVP, camera.matrixWorld);
      U.uProj.value.set(1 / e[0], 1 / e[5], camera.near, camera.far);
      U.uCamR.value.set(m[0], m[1], m[2]);
      U.uCamU.value.set(m[4], m[5], m[6]);
      U.uCamF.value.set(-m[8], -m[9], -m[10]);
      U.uCamY.value = m[13];
    }
    const T = p.taaM.uniforms;
    T.tHist.value = p.taa[p.taaI].texture;
    T.uReset.value = reset ? 1 : 0;
    p.taaI = 1 - p.taaI;
    pass(p.taaM, p.taa[p.taaI]);
    let out = p.taa[p.taaI];
    // размытие в движении — только в «Кино» (30 кадров, выдержка в полкадра); на «Высокой» 60 кадров его не просят
    if (this.cinema && MBLUR_ON && !reset && this.mbK > 0) {
      p.mbM.uniforms.tSrc.value = out.texture;
      p.mbM.uniforms.uShutter.value = this.mbK;
      // этап 64: в кадре движущиеся предметы — их скорости по клеткам (наибольшая в клетке и у соседей)
      if (!p.velWarm && this.oBlur) this.velWarm(camera, pass);
      const ov = !!vel;
      p.mbM.uniforms.uObj.value = ov ? 1 : 0;
      if (ov) {
        pass(p.velTM, p.velT);
        pass(p.velNM, p.velN);
      }
      pass(p.mbM, p.mb);
      out = p.mb;
    }
    this.lateCopy(out);
    this.kinoLate(scene, camera);
    this.prevVP.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.prevPos.copy(pos);
    this.prevFwd.copy(fwd);
    this.prevOk = true;
  }
  /** Объёмные облака: шум, буферы и проходы (cloudvol.js) — заводятся при первом показе. */
  clouds() {
    if (!this.cloudVol) {
      this.cloudVol = new CloudVol();
      const size = this.rsize(new THREE.Vector2());
      this.cloudVol.size(size.x, size.y, this.cloudDiv());
    }
    this.cloudVol.ready();
    return this.cloudVol;
  }
  /**
   * Тени объёмных облаков (этап 58): карта над землёй вокруг камеры (CloudVol.shadow) — материалам земли, моделей,
   * травы, воды и героев (cloudsh.js). Днём, пока солнце даёт тени; сила — от погоды: при облаках местами тень полная,
   * под сплошной пеленой солнце и так приглушено (world.js) — отдельных теней нет. Иначе — прежний рисунок шума.
   * cloudShOff — для проверок и снимков.
   */
  cloudShade(on, camera, pass) {
    const M = cloudU.uCloudShM.value;
    const A = this.atmo;
    const C = A && A.cloud;
    const s = A && A.sunDir;
    const k = on && CLOUDSH_ON && !this.cloudShOff && C && s && s.y > 0.04 && A.sunK > 0.01 ? 0.9 * (1 - C.cover * C.cover) * (1 - C.fog) * Math.min(1, (s.y - 0.04) / 0.1) : 0;
    this.cloudShK = k;
    if (!(k > 0.01)) {
      M.w = 0;
      return;
    }
    const V = this.clouds();
    const m = camera.matrixWorld.elements;
    if (V.shadow(m[12], m[14], s, C, this.frame, pass)) this.cloudShN = (this.cloudShN || 0) + 1;
    cloudU.uCloudSh.value = V.sh.texture;
    M.set(V.shO.x, V.shO.y, 1 / SH_SPAN, 1);
    cloudU.uCloudSun.value.set(-s.x / s.y, -s.z / s.y, k, 0);
  }
  /** Объёмные облака сейчас рисуются? («Кино», с этапа 58 — и «Высокая»; без данных неба от мира — нет) */
  cloudsOn() {
    return this.cloudTier() && !this.cloudsOff && !!(this.atmo && this.atmo.cloud);
  }
  /** Объёмные облака (cloudvol.js): четверть кадра («Кино») или шестая доля (этап 58, «Высокая») → на небо буфера сцены. */
  /**
   * Объёмные облака: лучи (cloudMarch) → на небо (cloudPut). С этапа 64 лучи считаются до прохода сцены (камера к тому
   * времени уже стоит, без сдвига на долю точки), а на небо облака ложатся сразу после сцены, в тот же буфер — одним
   * проходом с ней (см. CPUT_ON). putEarly — для проверок: false — как прежде, всё после сцены.
   */
  kinoClouds(camera, pass) {
    this.cloudMarch(camera, pass);
    this.cloudPut();
  }
  cloudMarch(camera, pass) {
    const V = this.clouds();
    const A = this.atmo;
    const C = A.cloud;
    const U = V.mat.uniforms;
    const m = camera.matrixWorld.elements;
    const e = camera.projectionMatrix.elements;
    U.uCamPos.value.set(m[12], m[13], m[14]);
    U.uCamR.value.set(m[0], m[1], m[2]);
    U.uCamU.value.set(m[4], m[5], m[6]);
    U.uCamF.value.set(-m[8], -m[9], -m[10]);
    U.uTan.value.set(1 / e[0], 1 / e[5]);
    U.uSunDir.value.copy(A.sunDir);
    U.uSunCol.value.copy(C.sun);
    U.uZen.value.copy(C.zen);
    U.uHor.value.copy(C.hor);
    U.uK.value.set(C.cover, C.storm, C.t, C.sunK);
    U.uK2.value.set(C.flash, C.fog, ((this.frame * 0.618034) % 1), C.night);
    pass(V.mat, V.rt);
    // «мир → экран» этого кадра без сдвига на долю точки: по нему облака кладутся и в зеркало воды (renderReflection)
    (this.cloudVP ||= new THREE.Matrix4()).multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.cloudVPOk = true;
  }
  /** Облака на небо: только там, где глубина осталась «бесконечной»; небо за облаком гаснет. */
  cloudPut() {
    const r = this.renderer;
    const p = this.post;
    const V = this.clouds();
    const ac = r.autoClear;
    r.autoClear = false;
    r.setRenderTarget(p.scene);
    p.quad.material = V.put;
    p.quad.render(r);
    r.autoClear = ac;
  }
  /**
   * Первый кадр «Кино»: шейдеры буфера скоростей и клеток собираются сразу — а не посреди игры, когда в кадр впервые
   * войдёт лодка (рывок). Скорости — на крохотном треугольнике; буфер скоростей после этого чистый.
   */
  velWarm(camera, pass) {
    const p = this.post;
    const r = this.renderer;
    p.velWarm = true;
    pass(p.velTM, p.velT);
    pass(p.velNM, p.velN);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -1, 0.001, 0, -1, 0, 0.001, -1], 3));
    const tri = new THREE.Mesh(g, this.velMat());
    tri.frustumCulled = false;
    tri.matrixWorld.copy(camera.matrixWorld);
    tri.matrixWorldAutoUpdate = false;
    tri.matrixAutoUpdate = false;
    const ac = r.autoClear;
    r.autoClear = true;
    r.setRenderTarget(p.vel);
    r.render(tri, camera);
    r.autoClear = ac;
    this.velDrawn.length = 0;
    g.dispose();
  }
  /** Материал буфера скоростей (этап 64): одна программа на все движущиеся (с костями — своя). */
  velMat() {
    if (this._velM) return this._velM;
    const m = new THREE.ShaderMaterial({
      vertexShader: VEL_VS,
      fragmentShader: VEL_FS,
      uniforms: { uPrevModel: { value: new THREE.Matrix4() }, uPrevVP: { value: new THREE.Matrix4() }, uCurVP: { value: new THREE.Matrix4() } },
      depthTest: true,
      depthWrite: false,
      depthFunc: THREE.LessEqualDepth,
      side: THREE.DoubleSide
    });
    // прошлое положение — своё у каждой сетки: где она была в прошлом кадре (если её рисовали и тогда), иначе — где сейчас
    m.onBeforeRender = (r, s, c, g, o) => {
      const d = o.userData;
      m.uniforms.uPrevModel.value.copy(d.mvF === this.frame - 1 && d.mvPrev ? d.mvPrev : o.matrixWorld);
      m.uniformsNeedUpdate = true;
      this.velDrawn.push(o);
    };
    this.velDrawn = [];
    return (this._velM = m);
  }
  /**
   * Буфер скоростей (этап 64, «Кино»): движущиеся предметы в кадре (movers — их ставит игра: [предмет, радиус, м])
   * рисуются в него с глубиной кадра. Нет таких в кадре, нет прошлого кадра — false (размытие — от камеры, как прежде).
   * jit — сдвиг проекции до сдвига на долю точки (скорости — без него).
   */
  velocityPass(scene, camera, jit) {
    const list = this.movers;
    if (!list || !list.length || !this.prevOk || !(this.mbK > 0)) return false;
    const p = this.post;
    const r = this.renderer;
    const fr = (this._vFr ||= new THREE.Frustum());
    const sp = (this._vSp ||= new THREE.Sphere());
    fr.setFromProjectionMatrix((this._vVP ||= new THREE.Matrix4()).multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), THREE.WebGLCoordinateSystem, camera.reversedDepth);
    let any = 0;
    for (const [o, rad] of list) {
      if (!o || !shownInScene(o, scene)) continue;
      o.getWorldPosition(sp.center);
      sp.radius = rad;
      if (!fr.intersectsSphere(sp)) continue;
      markMover(o);
      any++;
    }
    if (!any) return false;
    if (p.vel.width !== p.velW || p.vel.height !== p.velH) p.vel.setSize(p.velW, p.velH);
    r.setRenderTarget(p.vel); // размер, буфер и текстура — у three.js; рисуем в свою пару «скорости + глубина кадра»
    const gl = r.getContext();
    const ct = r.properties.get(p.vel.texture).__webglTexture;
    const dt = r.properties.get(p.scene.depthTexture).__webglTexture;
    let F = this.velFb;
    if (!F || F.ct !== ct || F.dt !== dt) {
      if (F) gl.deleteFramebuffer(F.fb);
      const fb = gl.createFramebuffer();
      r.state.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, ct, 0);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, dt, 0);
      F = this.velFb = { fb, ct, dt, ok: gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE };
    }
    if (!F.ok) return false;
    r.state.bindFramebuffer(gl.FRAMEBUFFER, F.fb);
    const cc = r.getClearColor(this._vCc || (this._vCc = new THREE.Color()));
    const ca = r.getClearAlpha();
    r.setClearColor(0x000000, 0);
    r.clear(true, false, false);
    r.setClearColor(cc, ca);
    const M = this.velMat();
    M.uniforms.uPrevVP.value.copy(this.prevVP);
    const pm = (this._vPm ||= new THREE.Matrix4()).copy(camera.projectionMatrix);
    pm.elements[8] = jit[0];
    pm.elements[9] = jit[1];
    M.uniforms.uCurVP.value.multiplyMatrices(pm, camera.matrixWorldInverse);
    this.velDrawn.length = 0;
    const ac = r.autoClear;
    const sa = r.shadowMap.autoUpdate;
    const sn = r.shadowMap.needsUpdate;
    const au = scene.matrixWorldAutoUpdate;
    const lm = camera.layers.mask;
    const om = scene.overrideMaterial;
    r.autoClear = false;
    r.shadowMap.autoUpdate = false;
    r.shadowMap.needsUpdate = false;
    scene.matrixWorldAutoUpdate = false;
    scene.overrideMaterial = M;
    camera.layers.set(MOVER_LAYER);
    try {
      r.render(scene, camera);
    } finally {
      camera.layers.mask = lm;
      scene.overrideMaterial = om;
      scene.matrixWorldAutoUpdate = au;
      r.shadowMap.autoUpdate = sa;
      r.shadowMap.needsUpdate = sn;
      r.autoClear = ac;
    }
    for (const o of this.velDrawn) {
      const d = o.userData;
      (d.mvPrev ||= new THREE.Matrix4()).copy(o.matrixWorld);
      d.mvF = this.frame;
    }
    this.velN = this.velDrawn.length; // для проверок: сколько сеток нарисовано в буфер скоростей
    return this.velDrawn.length > 0;
  }
  /** «Поздние» (LATE_LAYER) — в буфер сцены поверх готового кадра, с его глубиной; тени и матрицы — уже готовые. */
  kinoLate(scene, camera) {
    const r = this.renderer;
    r.setRenderTarget(this.post.scene);
    const ac = r.autoClear;
    const sa = r.shadowMap.autoUpdate;
    const sn = r.shadowMap.needsUpdate;
    const au = scene.matrixWorldAutoUpdate;
    const lm = camera.layers.mask;
    r.autoClear = false;
    r.shadowMap.autoUpdate = false;
    r.shadowMap.needsUpdate = false;
    scene.matrixWorldAutoUpdate = false;
    camera.layers.set(LATE_LAYER);
    r.render(scene, camera);
    camera.layers.mask = lm;
    scene.matrixWorldAutoUpdate = au;
    r.shadowMap.autoUpdate = sa;
    r.shadowMap.needsUpdate = sn;
    r.autoClear = ac;
  }
  /**
   * Готовый кадр — в буфер сцены (этап 64). Квадратом: следом за ним в тот же буфер рисуются «поздние» (kinoLate), и на
   * видеокартах с плиточной отрисовкой это один проход по буферу. Старый цвет буфера не нужен — квадрат перекрывает
   * его целиком: invalidateFramebuffer говорит видеокарте не читать его из памяти. Глубина остаётся. tCopy — для проверок.
   */
  lateCopy(src) {
    const r = this.renderer;
    const p = this.post;
    if (!this.tCopy || p.scene.samples) return this.copyColor(src, p.scene);
    const gl = r.getContext();
    r.setRenderTarget(p.scene);
    if (gl.invalidateFramebuffer) gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.COLOR_ATTACHMENT0]);
    const ac = r.autoClear;
    r.autoClear = false;
    p.cpM.uniforms.tSrc.value = src.texture;
    p.quad.material = p.cpM;
    p.quad.render(r);
    r.autoClear = ac;
    return true;
  }
  /** Цвет одного буфера — в другой того же размера (глубину приёмника не трогает). */
  copyColor(src, dst) {
    const r = this.renderer;
    const gl = r.getContext();
    const a = r.properties.get(src).__webglFramebuffer;
    const b = r.properties.get(dst).__webglFramebuffer;
    if (!a || !b || Array.isArray(a) || Array.isArray(b) || dst.samples) return false;
    r.state.bindFramebuffer(gl.READ_FRAMEBUFFER, a);
    r.state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, b);
    gl.blitFramebuffer(0, 0, src.width, src.height, 0, 0, dst.width, dst.height, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    r.state.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    r.state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
    return true;
  }
  /**
   * Отражение: сцена глазами камеры, отражённой в плоскости воды (y = 0), в буфер половинного размера.
   * Математика — как у Reflector из three.js: зеркальная камера, матрица для выборки из буфера и «косая» ближняя
   * плоскость по воде (всё, что под водой, в отражение не попадает). Тени берутся готовые, из основного кадра.
   */
  mirrorState() {
    return (this.mirror ||= {
      cam: new THREE.PerspectiveCamera(), n: new THREE.Vector3(0, 1, 0), v: new THREE.Vector3(), t: new THREE.Vector3(), cw: new THREE.Vector3(),
      rot: new THREE.Matrix4(), plane: new THREE.Plane(), at: new THREE.Vector3(0, -0.06, 0), clip: new THREE.Vector4(), q: new THREE.Vector4(),
      dir: new THREE.Vector3(), pos: new THREE.Vector3(), fwd: new THREE.Vector3(0, 0, -1), clear: new THREE.Color()
    });
  }
  /** Отражение снято из другого места или под другим углом (игрока перенесло, резкий разворот) — ждать своей очереди нельзя. */
  reflectionStale(camera) {
    const M = this.mirrorState();
    M.cw.setFromMatrixPosition(camera.matrixWorld);
    M.dir.set(0, 0, -1).transformDirection(camera.matrixWorld);
    return M.dir.dot(M.fwd) < REFL_TURN || M.cw.distanceToSquared(M.pos) > 2.25;
  }
  renderReflection(scene, camera, skyOnly = false) {
    const r = this.renderer;
    const p = this.post;
    const M = this.mirrorState();
    const c = M.cam;
    c.layers.mask = skyOnly ? 1 << SKY_LAYER : 1; // только небо с облаками («среднее» со свечением) или весь мир
    M.cw.setFromMatrixPosition(camera.matrixWorld);
    if (M.cw.y < 0.05) return false; // камера у самой воды или под ней — отражать нечего
    M.v.copy(M.cw).negate().reflect(M.n).negate(); // точка камеры, отражённая в плоскости y = 0
    M.rot.extractRotation(camera.matrixWorld);
    M.dir.set(0, 0, -1).applyMatrix4(M.rot);
    M.t.copy(M.dir).add(M.cw).negate().reflect(M.n).negate();
    M.pos.copy(M.cw); // откуда и куда смотрели, когда снимали отражение: по ним видно, не устарело ли оно
    M.fwd.copy(M.dir);
    c.position.copy(M.v);
    c.up.set(0, 1, 0).applyMatrix4(M.rot).reflect(M.n);
    c.lookAt(M.t);
    c.near = camera.near;
    c.far = camera.far;
    c._reversedDepth = camera.reversedDepth; // матрица ниже — своя; three.js не должен пересчитать её при первом снимке
    c.updateMatrixWorld();
    // обзор чуть шире, чем у игрока: отражение снимается через кадр, и при повороте головы у края экрана нужен запас
    c.projectionMatrix.copy(camera.projectionMatrix);
    for (const i of [0, 5, 8, 9]) c.projectionMatrix.elements[i] /= REFL_WIDE;
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    const tm = this.water.uReflM.value;
    tm.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    // ближняя плоскость — по воде (чуть ниже, чтобы у кромки не было щели)
    M.plane.setFromNormalAndCoplanarPoint(M.n, M.at).applyMatrix4(c.matrixWorldInverse);
    M.clip.set(M.plane.normal.x, M.plane.normal.y, M.plane.normal.z, M.plane.constant);
    const e = c.projectionMatrix.elements;
    if (c.reversedDepth) {
      // «обратная» глубина: ближняя плоскость — z = w, дальняя — z = 0; дальняя проходит через угол пирамиды обзора
      M.q.set((Math.sign(M.clip.x) + e[8]) / e[0], (Math.sign(M.clip.y) + e[9]) / e[5], -1, e[10] / e[14]);
      M.clip.multiplyScalar(1 / M.clip.dot(M.q));
      e[2] = -M.clip.x;
      e[6] = -M.clip.y;
      e[10] = -M.clip.z - 1 + 0.0015;
      e[14] = -M.clip.w;
    } else {
      M.q.set((Math.sign(M.clip.x) + e[8]) / e[0], (Math.sign(M.clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
      M.clip.multiplyScalar(2 / M.clip.dot(M.q));
      e[2] = M.clip.x;
      e[6] = M.clip.y;
      e[10] = M.clip.z + 1 - 0.003;
      e[14] = M.clip.w;
    }
    const was = this.reflHide.map((o) => o.visible);
    for (const o of this.reflHide) o.visible = false;
    // объёмные облака (этап 58): в зеркале — они же, из буфера облаков прошлого кадра, а не облака-картинки
    const vol = this.cloudsOn() && this.cloudVol && this.cloudVPOk;
    const cards = vol ? this.kinoHide.map((o) => o.visible) : null;
    if (vol) for (const o of this.kinoHide) o.visible = false;
    const auto = r.shadowMap.autoUpdate;
    const need = r.shadowMap.needsUpdate; // заказанную перерисовку теней зеркало не забирает: оно видит только небо
    r.shadowMap.autoUpdate = false;
    r.shadowMap.needsUpdate = false;
    // Пустое место в отражении — цвета неба у горизонта, а не чёрное: зеркальная камера видит только то, что над водой,
    // и выше линии горизонта в её кадре ничего нет. Ровная вода туда не заглядывает, а крутой склон ряби (круг от
    // всплеска) отражает как раз низ неба — без этого на кругах были чёрные пятна.
    r.getClearColor(M.clear);
    const clearA = r.getClearAlpha();
    r.setClearColor(this.water.uSkyHor.value, 1);
    r.setRenderTarget(p.refl);
    r.render(scene, c);
    if (vol) {
      const U = this.cloudVol.refl.uniforms;
      const w = c.matrixWorld.elements;
      U.uVP.value.copy(this.cloudVP);
      U.uCamR.value.set(w[0], w[1], w[2]);
      U.uCamU.value.set(w[4], w[5], w[6]);
      U.uCamF.value.set(-w[8], -w[9], -w[10]);
      U.uTan.value.set(1 / e[0], 1 / e[5]);
      const ac = r.autoClear;
      r.autoClear = false;
      p.quad.material = this.cloudVol.refl;
      p.quad.render(r);
      r.autoClear = ac;
      this.kinoHide.forEach((o, i) => (o.visible = cards[i]));
    }
    r.setClearColor(M.clear, clearA);
    r.shadowMap.autoUpdate = auto;
    r.shadowMap.needsUpdate = need;
    this.reflHide.forEach((o, i) => (o.visible = was[i]));
    return true;
  }
  render(scene, camera, exposure = 1) {
    if (this.blank || this.lost) return; // окно без размера (см. resize) или видеокарта сбросила картинку (lost ставит игра): рисовать некуда
    const r = this.renderer;
    // при «обратной» глубине матрица камеры — тоже «обратная» с первого кадра (иначе three.js переставит её только на
    // первом своём снимке, а зеркало воды и проверки читают её раньше)
    if (this.revZ && !camera.reversedDepth) {
      camera._reversedDepth = true;
      camera.updateProjectionMatrix();
    }
    r.info.reset();
    r.toneMappingExposure = exposure;
    this.drawn = true; // в этом кадре на холсте есть картинка…
    this.wiped = false; // …и её пока никто не стёр
    const W = this.water;
    // «среднее» со свечением идёт тем же путём, что «высокое», но берёт из него только буфер сцены, свечение и итоговый
    // проход; вода отражает небо с облаками, но не мир; без затенения в углах, воздуха с лучами, размытия фона и капель
    const lite = this.lite;
    if ((this.quality !== 'high' && !lite) || !this.canPost) {
      if (W) W.uReflK.value = 0;
      cloudU.uCloudShM.value.w = 0; // объёмных облаков тут нет — тени облаков прежние (рисунок шума)
      // тени и здесь — через кадр (см. ниже, «1) сцена»)
      this.frame = (this.frame || 0) + 1;
      const auto = r.shadowMap.autoUpdate;
      if (!this.shadowsEvery && !this.shadowsNext && this.frame > 4 && !(this.frame & 1)) r.shadowMap.autoUpdate = false;
      r.render(scene, camera);
      r.shadowMap.autoUpdate = auto;
      this.shadowsNext = false;
      return;
    }
    this.ensurePost();
    const p = this.post;
    // 0) отражение в воде — через кадр: мир в нём почти не меняется, а рисовать сцену второй раз дорого.
    // Выборка идёт по матрице того кадра, в котором отражение снято, так что при повороте камеры оно не «плывёт».
    this.frame = (this.frame || 0) + 1;
    camera.updateWorldMatrix(true, false);
    // Зеркало снимает либо мир целиком («ультра» и машины без копии кадра для воды), либо только небо с облаками —
    // тогда мир в воде отражается лучом по кадру (ssrNow → water.js). Небо — раз в два кадра, мир — раз в три.
    const world = !lite && this.mirrorWorld();
    this.ssrNow = !lite && !world && this.quality === 'high' && this.reflLevel >= 2;
    if (p.reflWorld !== world) this.sizeRefl(); // способ сменился (копия кадра не далась, «ультра») — буфер другого размера
    let mirrored = false; // в этом кадре снимали зеркало мира
    if (W && (!this.reflect || (lite && !this.skyRefl))) W.uReflK.value = 0;
    else if (W && (this.frame % (this.ultra ? 1 : world ? REFL_EVERY : 2) === 0 || !this.reflOk || this.reflectionStale(camera))) {
      this.reflOk = this.renderReflection(scene, camera, !world);
      W.uRefl.value = p.refl.texture;
      W.uReflK.value = this.reflOk ? 1 : 0;
      mirrored = world && this.reflOk;
    }
    const pass = (mat, target) => {
      p.quad.material = mat;
      r.setRenderTarget(target);
      p.quad.render(r);
    };
    // копию кадра для воды заводим до отрисовки сцены (посреди кадра буферы уже не создать)
    if (!p.scene.samples && !p.wcopyReady && this.quality === 'high') {
      p.wcopyReady = true;
      try {
        r.initRenderTarget(p.wcopy);
      } catch (e) {
        this.wsceneOk = false;
      }
    }
    // 1) сцена. Тени перерисовываются через кадр — в те кадры, где не снимается зеркало неба (оно — в чётные), а в кадре
    // с зеркалом мира — никогда (берутся прошлого кадра): солнце стоит на месте, тень качающейся кроны или удочки на
    // шестидесятую долю секунды позже не заметить, а кадр легче (на Apple M4 — на миллисекунду), и тяжёлые дела
    // не сходятся в одном кадре. На «ультра» — каждый кадр (кроме видеокарт Apple: там и у неё через кадр).
    // «Кино» (этап 49): камера сдвинута на долю точки — по кругу из восьми сдвигов (ряд Халтона 2, 3); «поздние»
    // (руки с удочкой, леска, дождь) в этот проход не попадают — они рисуются поверх, после сглаживания (kinoLate)
    // Этап 58: то же сглаживание — и на «Высокой» с «Ультра» (60 кадров), без размытия в движении и зерна.
    // (Тени «поздних» от этого не пропадают: руки, удочка, леска и дождь теней и прежде не отбрасывали.)
    const T = this.taaOn() && !lite;
    const K = T && this.cinema;
    const CL = T && this.cloudsOn();
    // тени объёмных облаков — карта вокруг камеры; до прохода сцены: её читают материалы земли, воды и моделей
    this.cloudShade(CL, camera, pass);
    // этап 64: лучи облаков — тоже до сцены (камера ещё без сдвига на долю точки); на небо — сразу после неё
    const early = CL && this.putEarly;
    if (early) this.cloudMarch(camera, pass);
    const je = camera.projectionMatrix.elements;
    const jit = T ? [je[8], je[9]] : null;
    if (T) {
      if (!this.jitHold) this.jitN = (this.jitN % 8) + 1; // jitHold — для проверок: сдвиг на долю точки не меняется
      je[8] += ((halton(this.jitN, 2) - 0.5) * 2) / p.scene.width;
      je[9] += ((halton(this.jitN, 3) - 0.5) * 2) / p.scene.height;
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      for (const o of this.late) if (o) o.traverse(setLate);
      camera.layers.disable(LATE_LAYER);
      if (CL) for (const o of this.kinoHide) o.visible = false;
    }
    r.setRenderTarget(p.scene);
    const shadowAuto = r.shadowMap.autoUpdate;
    if ((!this.ultra || this.apple()) && !this.shadowsEvery && !this.shadowsNext && this.frame > 4 && (mirrored || !(this.frame & 1))) r.shadowMap.autoUpdate = false;
    try {
      r.render(scene, camera);
    } finally {
      if (T) camera.layers.enable(LATE_LAYER);
    }
    r.shadowMap.autoUpdate = shadowAuto;
    this.shadowsNext = false;
    if (T) {
      if (CL) for (const o of this.kinoHide) o.visible = true;
      if (CL && early) this.cloudPut(); // облака на небо — в тот же проход по буферу, что и сцена
      // этап 64: скорости движущихся предметов («Кино») — с тем же сдвигом камеры на долю точки, что у сцены:
      // тогда глубина совпадает точно и видно только незаслонённое
      const vel = K && MBLUR_ON && this.oBlur && this.velocityPass(scene, camera, jit);
      je[8] = jit[0];
      je[9] = jit[1];
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      if (CL && !early) this.kinoClouds(camera, pass);
      this.kinoResolve(scene, camera, pass, vel);
    } else this.prevOk = false;
    if (!CL) this.cloudVPOk = false;
    // 2) свечение: яркое → вниз по слоям → обратно вверх, собирая слои
    p.pre.uniforms.tSrc.value = p.scene.texture;
    p.pre.uniforms.uThreshold.value = PAL.post.thr;
    p.pre.uniforms.uTexel.value.set(1 / p.scene.width, 1 / p.scene.height);
    pass(p.pre, p.down[0]);
    for (let i = 1; i < LEVELS; i++) {
      p.downM.uniforms.tSrc.value = p.down[i - 1].texture;
      p.downM.uniforms.uTexel.value.set(1 / p.down[i - 1].width, 1 / p.down[i - 1].height);
      pass(p.downM, p.down[i]);
    }
    let src = p.down[LEVELS - 1];
    for (let i = LEVELS - 2; i >= 0; i--) {
      p.upM.uniforms.tSrc.value = src.texture;
      p.upM.uniforms.tAdd.value = p.down[i].texture;
      p.upM.uniforms.uTexel.value.set(1 / src.width, 1 / src.height);
      pass(p.upM, p.up[i]);
      src = p.up[i];
    }
    // 3) затенение в углах: глубина сцены → половинный буфер → размытие
    p.final.uniforms.uAO.value = lite ? 0 : this.aoK;
    p.final.uniforms.uBloom.value = PAL.post.bloom;
    p.final.uniforms.uVig.value = PAL.post.vig;
    const e = camera.projectionMatrix.elements;
    // тень «впритык» (этап 44): солнце в осях камеры и его сила (днём в ясную погоду; ночью и в пасмурно — нет)
    const cK = CONTACT && this.atmo && !this.contactOff ? this.atmo.sunK || 0 : 0;
    p.final.uniforms.uContact.value = this.aoK > 0 && !lite ? 0.42 * cK : 0;
    if (cK > 0.01) {
      const sv = this._sv || (this._sv = new THREE.Vector3());
      sv.copy(this.atmo.sunDir).transformDirection(camera.matrixWorldInverse);
      p.aoM.uniforms.uSunV.value.set(sv.x, sv.y, sv.z, cK);
    } else p.aoM.uniforms.uSunV.value.w = 0;
    if (this.aoK > 0 && !lite) {
      p.aoM.uniforms.uProj.value.set(1 / e[0], 1 / e[5], camera.near, camera.far);
      pass(p.aoM, p.ao);
      pass(p.aoBlurM, p.aoB);
    }
    // 3а) отскок света (четверть кадра); bounceOff — для проверок и снимков
    const bounce = BOUNCE_ON && !lite && !this.bounceOff ? (this.bounceK != null ? this.bounceK : BOUNCE_K) : 0;
    p.final.uniforms.uBounce.value = bounce;
    if (bounce > 0) {
      p.bounceM.uniforms.uProj.value.set(1 / e[0], 1 / e[5], camera.near, camera.far);
      pass(p.bounceM, p.bounce);
    }
    // 3б) воздух и лучи солнца (в «Кино» их заслоняют и объёмные облака)
    {
      const cl = CL && this.cloudVol ? this.cloudVol.rt.texture : null;
      for (const M of [p.raysM, p.sunVisM]) {
        M.uniforms.tCloud.value = cl;
        M.uniforms.uCloudOn.value = cl ? 1 : 0;
      }
    }
    {
      const A = this.air && !lite ? this.atmo : null;
      const u = p.final.uniforms;
      let rays = 0;
      {
        // камера — и для воздуха, и для воды без затенения (FINAL): нужна в каждом кадре
        const m = camera.matrixWorld.elements;
        u.uProj.value.set(1 / e[0], 1 / e[5], camera.near, camera.far);
        u.uCamR.value.set(m[0], m[1], m[2]);
        u.uCamU.value.set(m[4], m[5], m[6]);
        u.uCamF.value.set(-m[8], -m[9], -m[10]);
        u.uCamY.value = m[13];
      }
      if (A) {
        const m = camera.matrixWorld.elements;
        u.uSunDir.value.copy(A.sunDir);
        u.uHaze.value.copy(A.haze);
        u.uMist.value.set(A.mist.r, A.mist.g, A.mist.b, A.mistK);
        u.uAtm.value.set(A.hazeL, A.mistH, A.mistL);
        // блики объектива: солнце в кадре (или чуть за краем) и светит в полную силу; flareOff — для проверок
        let flare = 0;
        if (FLARE && !this.flareOff && A.flare > 0.003) {
          const front = A.sunDir.dot(this._w.set(-m[8], -m[9], -m[10]));
          const v = this._v.copy(A.sunDir).multiplyScalar(1000).add(this._w.set(m[12], m[13], m[14])).project(camera);
          if (front > 0.2 && Math.abs(v.x) < 1.35 && Math.abs(v.y) < 1.35) {
            flare = A.flare * (1 - Math.max(0, Math.abs(v.x) - 0.92) / 0.43) * (1 - Math.max(0, Math.abs(v.y) - 0.92) / 0.43);
            u.uFlare.value.set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5, 0, camera.aspect);
            if (A.flareCol) u.uFlareCol.value.copy(A.flareCol);
            p.sunVisM.uniforms.uSun.value.set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5);
            p.sunVisM.uniforms.uAspect.value = camera.aspect;
          }
        }
        this.flareK = (this.flareK || 0) + (flare - (this.flareK || 0)) * 0.2;
        u.uFlare.value.z = this.flareK;
        // (в самом первом кадре проход рисуется вхолостую — чтобы его шейдер не собирался посреди игры)
        if (this.flareK > 0.003 || !p.sunVisWarm) {
          p.sunVisWarm = true;
          const ac = r.autoClear;
          r.autoClear = false; // прежнее значение не стираем: новое примешивается к нему
          pass(p.sunVisM, p.sunVis);
          r.autoClear = ac;
        }
        // где солнце на экране; за спиной или далеко за краем кадра лучей нет
        if (A.rays > 0.003) {
          const front = A.sunDir.dot(this._w.set(-m[8], -m[9], -m[10]));
          const v = this._v.copy(A.sunDir).multiplyScalar(1000).add(this._w.set(m[12], m[13], m[14])).project(camera);
          if (front > 0.1 && Math.abs(v.x) < 1.9 && Math.abs(v.y) < 1.7) {
            rays = A.rays * (1 - Math.max(0, Math.abs(v.x) - 1) / 0.9) * (1 - Math.max(0, Math.abs(v.y) - 1) / 0.7) * Math.min(1, (front - 0.1) * 4);
            p.raysM.uniforms.uSun.value.set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5);
            p.raysM.uniforms.uAspect.value = camera.aspect;
          }
        }
      } else {
        u.uAtm.value.set(0, 0, 0);
        u.uFlare.value.z = 0;
      }
      // кадр мельче экрана — возвращаем резкость (sharpOff — для проверок); растягиваем своим проходом — немного всегда
      u.uSharp.value = SHARP && !this.sharpOff && this.scale < 0.97 ? 0.55 * Math.min(1, (1 - this.scale) / 0.25) : 0;
      if (this.upK > 1.01 && SHARP && !this.sharpOff) u.uSharp.value = Math.max(u.uSharp.value, UP_SHARP);
      // сглаживание во времени («Кино», «Высокая») чуть мылит — немного резкости обратно; в «Кино» — и плёночное зерно
      if (T) u.uSharp.value = Math.max(u.uSharp.value, this.sharpOff ? 0 : 0.3);
      u.uGrain.value.set(K && GRAIN_ON && !this.grainOff ? 0.032 : 0, (this.frame % 61) * 1.618);
      u.uAA.value = p.scene.samples || this.aaOff ? 0 : 1; // aaOff — для проверок
      // сила лучей подтягивается плавно: при повороте головы они не вспыхивают и не гаснут разом
      this.rayK = (this.rayK || 0) + (rays - (this.rayK || 0)) * 0.12;
      // в самом первом кадре проход лучей рисуется вхолостую: иначе его шейдер собирался бы на рассвете — рывком посреди игры
      if (!p.raysWarm && !lite) {
        p.raysWarm = true;
        pass(p.raysM, p.rays);
      }
      if (this.rayK > 0.004 && A) {
        pass(p.raysM, p.rays);
        // объёмные облака: лучи сквозь их просветы — заметнее
        u.uRayCol.value.copy(A.rayCol).multiplyScalar(this.rayK * RAYS_K * (CL ? 1.4 : 1));
      } else u.uRayCol.value.setRGB(0, 0, 0);
    }
    // 3в) глубина резкости: рыба в руках — фон расплывается (сила подтягивается плавно)
    {
      const u = p.final.uniforms;
      const now = performance.now();
      const dt = Math.min(0.1, (now - (this.dofAt || now)) / 1000);
      this.dofAt = now;
      this.dofK = (this.dofK || 0) + ((DOF_ON && !lite ? this.dof || 0 : 0) - (this.dofK || 0)) * Math.min(1, dt * 4.5);
      // в самом первом кадре проход рисуется вхолостую: его шейдер не должен собираться посреди игры, на первой рыбе
      if ((this.dofK > 0.004 || !p.dofWarm) && !lite) {
        p.dofWarm = true;
        const D = p.dofM.uniforms;
        D.uProj.value.set(1 / e[0], 1 / e[5], camera.near, camera.far);
        D.uPx.value.set(1 / p.scene.width, 1 / p.scene.height);
        D.uFocus.value.set(this.dofNear, this.dofFar, p.scene.height * 0.0085);
        pass(p.dofM, p.dofT);
      }
      u.uProj.value.set(1 / e[0], 1 / e[5], camera.near, camera.far);
      u.uDof.value.set(this.dofK, this.dofNear, this.dofFar);
    }
    // капли на «стекле» сохнут секунд за пять
    {
      const now = performance.now();
      const dt = Math.min(0.1, (now - (this.lensAt || now)) / 1000);
      this.lensAt = now;
      this.lensK = Math.max(0, (this.lensK || 0) - dt * 0.2);
      p.final.uniforms.uLens.value.set(LENS && !lite ? this.lensK : 0, now / 1000);
    }
    // привыкание глаз: средняя яркость кадра → буфер 1×1 (на «Ультра» и «высоком»; в лёгком «среднем» — нет)
    {
      const now = performance.now();
      const dt = Math.min(0.25, (now - (this.adAt || now)) / 1000);
      this.adAt = now;
      const on = ADAPT_ON && !lite && !this.adaptOff; // adaptOff — для снимков и проверок
      if (on) {
        const m = p.adM;
        const sky = skyEnv();
        m.uniforms.tScene.value = p.scene.texture;
        m.uniforms.tPrev.value = p.adA.texture;
        m.uniforms.tSky.value = isLiveEnv(sky) ? sky : null;
        // вспышка молнии глаз не «переучивает» (иначе после каждой мир на пару секунд темнеет): привыкание стоит
        m.uniforms.uK.value.set(this.adaptHold ? 0 : dt, this.adaptReset ? 1 : 0, isLiveEnv(sky) ? 1 : 0, 0);
        this.adaptReset = false;
        pass(m, p.adB);
        const t = p.adA;
        p.adA = p.adB;
        p.adB = t;
        p.final.uniforms.tAdapt.value = p.adA.texture;
      } else this.adaptReset = true;
      p.final.uniforms.uAdaptOn.value = on ? 1 : 0;
      p.final.uniforms.uAdapt.value.x = this.adaptK || 0.4;
    }
    // 4) на экран: кадр мельче холста — сначала в свой буфер, оттуда растяжкой по кромкам (EASU) во весь холст
    if (this.upK > 1.01 && p.fin.width === p.scene.width) {
      pass(p.finalRT, p.fin);
      const db = r.getDrawingBufferSize(this._db || (this._db = new THREE.Vector2()));
      p.easuM.uniforms.uCon.value.set(p.fin.width / db.x, p.fin.height / db.y);
      pass(p.easuM, null);
    } else pass(p.final, null);
  }
}
