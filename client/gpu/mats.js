// Материалы игры для рендерера WebGPU (этап 65). Свои шейдеры игры (ShaderMaterial, GLSL) WebGPU не принимает:
// их нужно переписать узлами (TSL). Переписанные лежат здесь под меткой — material.userData.gpu (её ставит игра
// там, где заводит материал). Униформы — те же объекты, что у игры: она пишет в них, как прежде, а узлы читают
// их каждый кадр (reference). Обычные материалы three.js (Standard, Lambert, Basic…) переводит сам, но правки
// шейдеров игры (onBeforeCompile: карта света, мокрая одежда, ржавчина, ветер в одежде…) пока теряются.
// Свой шейдер без перевода не рисуется — его счёт в report().
import { MeshBasicNodeMaterial, NodeMaterial, Line2NodeMaterial } from 'three/webgpu';
import { Fn, If, Discard, reference, referenceBuffer, uniformArray, positionGeometry, add, texture, varying, attribute, mod, normalView, positionView, cameraViewMatrix as viewM, vec2, vec3, vec4, float, bool, positionLocal, positionWorld, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, modelViewMatrix, uv, normalize, mix, pow, smoothstep, max, min, dot, exp, sin, cos, fract, floor, step, clamp, abs, acos, atan, cross, length } from 'three/tsl';
import * as THREE from 'three';

const PORTS = {}; // метка → (материал игры) → узловой материал
let BRIDGE = {}; // что дала игра (main.js → GfxGPU): общие униформы поверхностей (surfaceU) и др.
export const setBridge = (b) => (BRIDGE = b || {});
const made = new WeakMap();
const stat = { ported: new Map(), missing: new Map() };
const syncs = []; // текстуры униформ: игра может сменить картинку — узлу её отдаём перед кадром
const count = (m, k) => m.set(k, (m.get(k) || 0) + 1);

/** Узловой материал для материала игры с меткой tag. */
export const register = (tag, make) => (PORTS[tag] = make);

/** Перехват перевода материалов в рендерере: свои по метке, свой шейдер без перевода — не рисуется. */
export function hookMaterials(renderer) {
  const lib = renderer.library;
  const base = lib.fromMaterial.bind(lib);
  lib.fromMaterial = (m) => {
    if (m.isNodeMaterial) return m;
    let n = made.get(m);
    if (n) return n;
    const tag = m.isLineMaterial ? 'line' : m.userData && m.userData.gpu;
    const make = tag && PORTS[tag];
    if (make) {
      n = make(m, base);
      count(stat.ported, tag);
    } else if (m.isShaderMaterial) {
      n = hidden();
      count(stat.missing, tag || nameOf(m));
    } else return base(m);
    made.set(m, n);
    return n;
  };
}
/** Перед кадром: текстуры из униформ — в узлы. */
export function syncUniforms() {
  for (const f of syncs) f();
}
/** Предметы сцены, чей шейдер пока без перевода (для отладки): имя, цепочка родителей, тип, точек. */
export function missingObjects(scene) {
  const out = [];
  scene.traverse((o) => {
    for (const m of Array.isArray(o.material) ? o.material : o.material ? [o.material] : []) {
      if (made.get(m) !== HID) continue;
      const chain = [];
      for (let q = o; q && chain.length < 4; q = q.parent) chain.push(q.name || q.type);
      out.push({ who: chain.join(' < '), type: o.type, n: o.geometry && o.geometry.attributes.position ? o.geometry.attributes.position.count : 0, u: Object.keys(m.uniforms || {}).slice(0, 6).join(','), vis: o.visible });
    }
  });
  return out;
}
export function report() {
  const o = (m) => Object.fromEntries([...m.entries()].sort((a, b) => b[1] - a[1]));
  return { ported: o(stat.ported), missing: o(stat.missing) };
}

// без перевода: точка отбрасывается (у предмета остаётся всё прочее — сетка, видимость, униформы игры)
let HID = null;
function hidden() {
  if (!HID) {
    HID = new NodeMaterial();
    HID.colorNode = vec4(0);
    HID.maskNode = bool(false);
  }
  return HID;
}
// имя для отчёта: первая униформа шейдера, по ней видно, чей он (uRip — рябь, uFry — мальки…)
const nameOf = (m) => (m.name ? m.name : 'шейдер:' + Object.keys(m.uniforms || {}).slice(0, 3).join(','));

/** Униформа игры → узел, значение читается каждый кадр. */
export const U = (u, type) => reference('value', type, u);
const EMPTY = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1);
EMPTY.needsUpdate = true;
/** Текстура из униформы игры, выборка в точке uvNode. */
export function T(u, uvNode) {
  const n = texture(u.value || EMPTY, uvNode);
  syncs.push(() => {
    if (u.value && n.value !== u.value) n.value = u.value;
  });
  return n;
}
/** Вершина — на дальней плоскости (небо: рисуется там, где его ничто не закрыло). */
export const farPlane = () =>
  Fn(() => {
    const p = cameraProjectionMatrix.mul(modelViewMatrix).mul(vec4(positionLocal, 1));
    return vec4(p.xy, p.w.mul(0.999999), p.w);
  })();
const hash3 = (p) => fract(sin(dot(p, vec3(127.1, 311.7, 74.7))).mul(43758.5453));
const nrm = (x, y, z) => {
  const l = Math.hypot(x, y, z);
  return [x / l, y / l, z / l];
};

// ── небо (world.js, SKY_FRAG): градиент, солнце, перистые и пелена, месяц, звёзды, Млечный Путь, падающая
// звезда, радуга, молния, туман у горизонта ──
const MW_N = nrm(0.37, 0.52, -0.77);
const MW_A = nrm(...[MW_N[2], 0, -MW_N[0]].map((v) => -v)); // cross(mwN, (0,1,0)) = (-n.z, 0, n.x)
const MW_B = [MW_N[1] * MW_A[2] - MW_N[2] * MW_A[1], MW_N[2] * MW_A[0] - MW_N[0] * MW_A[2], MW_N[0] * MW_A[1] - MW_N[1] * MW_A[0]];
register('sky', (m) => {
  const u = m.uniforms;
  const zen = U(u.uZen, 'color'), hor = U(u.uHor, 'color'), sunDir = U(u.uSunDir, 'vec3'), sunCol = U(u.uSunCol, 'color');
  const moonDir = U(u.uMoonDir, 'vec3'), fogC = U(u.uFogC, 'color'), flash = U(u.uFlash, 'vec4');
  const stars = U(u.uStars, 'float'), t = U(u.uTime, 'float'), cover = U(u.uCover, 'float'), fogK = U(u.uFogK, 'float'), bow = U(u.uBow, 'float');
  const det = (q) => T(u.uDet, q);
  const mat = new MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false });
  mat.vertexNode = farPlane();
  mat.colorNode = Fn(() => {
    const d = normalize(positionLocal).toVar();
    const y = max(d.y, 0);
    const oc = float(1).sub(cover);
    const c = mix(hor, zen, pow(y, 0.5)).toVar();
    c.assign(mix(c, hor.mul(1.06), exp(y.mul(-11)).mul(0.6)));
    const sd = max(dot(d, sunDir), 0);
    const up = smoothstep(-0.06, 0.03, sunDir.y);
    c.addAssign(sunCol.mul(smoothstep(0.9994, 0.9997, sd).mul(9).add(pow(sd, 220).mul(0.9)).mul(oc).mul(oc).add(pow(sd, 9).mul(0.16).mul(float(1).sub(cover.mul(0.6))))).mul(up));
    // перистые и пелена — только выше горизонта; выборки текстуры — всегда (WGSL не берёт их под условием)
    const hi = step(0.02, d.y);
    const cu = d.xz.div(max(d.y, 0.02).add(0.18));
    const w1 = det(cu.mul(vec2(0.05, 0.11)).add(t.mul(vec2(0.0011, 0.0004)))).r;
    const w2 = det(cu.mul(vec2(0.13, 0.31)).sub(t.mul(vec2(0.0007, 0.0002)))).a;
    const cir = smoothstep(0.5, 0.78, w1.mul(0.62).add(w2.mul(0.5))).mul(smoothstep(0.02, 0.3, d.y)).mul(w2.mul(0.5).add(0.5));
    const cc = mix(hor, vec3(1), 0.75).add(sunCol.mul(pow(sd, 6).mul(0.5).mul(up)));
    c.assign(mix(c, cc, cir.mul(0.42).mul(float(1).sub(stars.mul(0.75))).mul(oc).mul(hi)));
    const l1 = det(cu.mul(0.021).add(t.mul(vec2(0.0019, 0.0008)))).r;
    const l2 = det(cu.mul(0.058).sub(t.mul(vec2(0.0013, 0.0005)))).a;
    const lay = l1.mul(0.62).add(l2.mul(0.38)).mul(0.5).add(0.74);
    c.mulAssign(mix(float(1), lay, cover.mul(smoothstep(0.02, 0.22, d.y)).mul(hi)));
    // месяц
    const md = max(dot(d, moonDir), 0);
    const mr = normalize(cross(vec3(0, 1, 0), moonDir));
    const q = vec2(dot(d, mr), dot(d, cross(moonDir, mr))).div(0.046);
    const disc = float(1).sub(smoothstep(0.9, 1.0, length(q)));
    const moon = pow(md, 900).mul(0.3).add(pow(md, 70).mul(0.13)).add(disc.mul(mix(0.06, 1.0, smoothstep(0.84, 0.97, length(q.sub(vec2(0.44, 0.2)))))).mul(2.1).mul(step(0.995, md)));
    c.addAssign(vec3(0.86, 0.92, 1.0).mul(moon).mul(stars).mul(oc));
    // звёзды
    const gp = d.mul(330);
    const g = floor(gp);
    const sh = hash3(g);
    const st = step(0.9945, sh)
      .mul(float(1).sub(smoothstep(0.08, 0.42, length(fract(gp).sub(0.5)))))
      .mul(sin(t.mul(2).add(hash3(g.add(3)).mul(30))).mul(0.4).add(0.6))
      .mul(max(sh.sub(0.9965), 0).mul(260).add(0.7));
    c.addAssign(mix(vec3(0.82, 0.88, 1.0), vec3(1.0, 0.93, 0.82), hash3(g.add(7))).mul(st).mul(stars).mul(smoothstep(0.02, 0.25, d.y)).mul(oc));
    // Млечный Путь
    const mwOn = step(0.02, stars).mul(step(0, d.y));
    const lat = dot(d, vec3(...MW_N));
    const lon = atan(dot(d, vec3(...MW_A)), dot(d, vec3(...MW_B))).mul(0.31831);
    const n1 = det(vec2(lon.mul(3), lat.mul(2.2).add(0.31))).r;
    const n2 = det(vec2(lon.mul(9), lat.mul(6.4).add(0.67))).a;
    const rift = smoothstep(0.45, 0.66, det(vec2(lon.mul(5).add(0.2), lat.mul(5.2).add(0.5))).r).mul(exp(lat.mul(lat).mul(-130)));
    const mw = exp(lat.mul(lat).mul(-21)).mul(smoothstep(0.18, 0.72, n1.mul(0.62).add(n2.mul(0.38))).mul(1.05).add(0.22)).mul(float(1).sub(rift.mul(0.72)));
    c.addAssign(mix(vec3(0.5, 0.63, 1.0), vec3(1.0, 0.86, 0.74), smoothstep(0.4, 0.8, n2).mul(exp(lat.mul(lat).mul(-70)))).mul(mw).mul(0.085).mul(stars).mul(smoothstep(0.02, 0.3, d.y)).mul(oc).mul(mwOn));
    // падающая звезда
    const slot = floor(t.div(6));
    const pS = t.div(6).sub(slot).mul(6).div(0.7);
    const on = step(pS, 1).mul(step(0.45, hash3(vec3(slot, 3.7, 9.1)))).mul(mwOn);
    const a0 = hash3(vec3(slot, 1.3, 2.9)).mul(6.2832);
    const e0 = hash3(vec3(slot, 5.1, 0.7)).mul(0.5).add(0.35);
    const s0 = vec3(cos(a0).mul(cos(e0)), sin(e0), sin(a0).mul(cos(e0)));
    const tg = normalize(cross(s0, vec3(sin(a0.mul(3)), 0.35, cos(a0.mul(3)))));
    const rel = d.sub(normalize(s0.add(tg.mul(pS.mul(0.22)))));
    const along = clamp(dot(rel, tg).negate(), 0, pS.add(0.3).mul(0.07));
    const off = rel.add(tg.mul(along));
    c.addAssign(vec3(0.9, 0.95, 1.0).mul(exp(dot(off, off).div(-0.0000024))).mul(max(float(1).sub(pS), 0)).mul(float(1).sub(along.div(0.095))).mul(1.7).mul(stars).mul(oc).mul(on));
    // радуга
    const ang = acos(clamp(dot(d, sunDir).negate(), -1, 1));
    const x1 = ang.sub(0.733).div(0.03);
    const x2 = ang.sub(0.89).div(0.045);
    const sp = (x, k) => clamp(vec3(float(1.5).sub(abs(x.mul(1.5).sub(1.2 * k))), float(1.5).sub(abs(x.mul(1.5))), float(1.5).sub(abs(x.mul(1.5).add(1.2 * k)))), 0, 1);
    c.addAssign(sp(x1, 1).mul(exp(x1.mul(x1).mul(-0.9))).add(sp(x2, -1).mul(exp(x2.mul(x2).mul(-0.9))).mul(0.28)).mul(bow).mul(0.3).mul(smoothstep(0, 0.1, d.y)).mul(dot(hor, vec3(0.3, 0.5, 0.2)).mul(0.5).add(0.5)));
    // молния
    const fl = max(dot(d, flash.xyz), 0);
    c.addAssign(vec3(0.72, 0.8, 1.0).mul(flash.w).mul(pow(fl, 4).mul(0.3).add(0.07).add(pow(fl, 28).mul(0.5))));
    c.assign(mix(c, hor.mul(0.9), min(1, max(d.y.negate(), 0).mul(6))));
    c.assign(mix(c, fogC, fogK.mul(mix(0.96, 0.5, smoothstep(0, 0.75, max(d.y, 0))))));
    return vec4(c, 1);
  })();
  return mat;
});

// ── облака-картинки (world.js, CLOUD_FRAG): рисунок с подсветкой со стороны солнца, края «тают» по шуму ──
register('cloud', (m) => {
  const u = m.uniforms;
  const col = U(u.uCol, 'color'), sunCol = U(u.uSunCol, 'color'), sky = U(u.uSky, 'color'), sunDir = U(u.uSunDir, 'vec3');
  const op = U(u.uOp, 'float'), flip = U(u.uFlip, 'float'), t = U(u.uTime, 'float'), low = U(u.uLow, 'float'), day = U(u.uDay, 'float'), flashK = U(u.uFlashK, 'float'), seed = U(u.uSeed, 'float');
  const mat = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false });
  mat.colorNode = Fn(() => {
    const vu = uv();
    const w = T(u.uDet, vu.mul(1.1).add(seed).add(t.mul(0.0035))).rg.sub(0.5).mul(0.014);
    const q0 = vu.add(w);
    const q = vec2(mix(q0.x, float(1).sub(q0.x), step(0.5, flip)), q0.y);
    const tx = T(u.map, q);
    const er = T(u.uDet, vu.mul(2.3).sub(seed).add(t.mul(vec2(0.0055, 0.0021)))).a;
    const a = tx.a.mul(smoothstep(0, 0.5, tx.a.add(er.sub(0.5).mul(0.7).mul(float(1).sub(tx.b))))).toVar();
    If(a.lessThan(0.004), () => {
      Discard();
    });
    const lit = tx.r, up = tx.g;
    const thin = float(1).sub(tx.b).mul(float(1).sub(tx.b));
    const toSun = max(dot(normalize(positionWorld.sub(cameraPosition)), sunDir), 0);
    const sunC = mix(vec3(1), sunCol.div(max(max(sunCol.r, sunCol.g), max(sunCol.b, 0.001))), low.mul(0.36).add(0.1));
    const shade = mix(vec3(0.7, 0.76, 0.87), sky.mul(0.8).add(0.3), low.mul(0.2).add(0.22)).mul(up.mul(0.2).add(0.8));
    const c = mix(shade, sunC.mul(up.mul(0.1).add(0.9)), lit).toVar();
    c.addAssign(sunC.mul(float(1).sub(up)).mul(float(1).sub(lit)).mul(low).mul(0.14));
    c.mulAssign(col);
    c.addAssign(sunCol.mul(pow(toSun, 9)).mul(thin).mul(1.35).mul(day));
    c.addAssign(vec3(0.8, 0.86, 1.0).mul(flashK).mul(up.mul(0.55).add(0.45)));
    return vec4(c, a.mul(op));
  })();
  return mat;
});

// ── вода (water.js, VERT/FRAG) — основное: те же волны, что у waveH (мелкие, зыбь с острым гребнем, ветровая
// волна; сдвиг вбок по Герстнеру; гашение у берега по карте глубин), цвет толщи по глубине, сетка света на мели,
// отражение неба по Френелю, дорожка от солнца, пена у кромки и барашки, дымка. Пока без: ряби от всплесков и
// дождя, отражения мира, кадра под водой (сваи и камни сквозь воду), наката на песок, свечения и теней облаков ──
// волны и глубина для всего, что лежит на воде (вода, пена у свай, след лодки): те же числа, что у waveH
function seaKit(u, D) {
  const t = U(u.uTime, 'float'), swell = U(u.uSwell, 'float'), chopU = U(u.uChop, 'float');
  const bounds = U(u.uBounds, 'vec4'), boundsFar = U(u.uBoundsFar, 'vec4');
  const ss = smoothstep;
  // глубина под точкой (карта глубин, как DEPTH_GLSL); в вершинах — выборка без размытия по уровням
  const depthAt = (p, vert) => {
    const q = p.sub(bounds.xy).mul(bounds.zw);
    const e = min(q, vec2(1).sub(q)).div(bounds.zw);
    const w = clamp(min(e.x, e.y).div(8), 0, 1);
    let far = T(u.uDepthFar, p.sub(boundsFar.xy).mul(boundsFar.zw));
    let near = T(u.uDepth, clamp(q, 0, 1));
    if (vert) {
      far = far.level(0);
      near = near.level(0);
    }
    return mix(far.r, near.r, w);
  };
  const ampAt = (dv) => {
    const tt = clamp(dv.mul(dv).mul(16).sub(0.4).div(5.6), 0, 1);
    return tt.mul(tt).mul(float(3).sub(tt.mul(2))).mul(0.88).add(0.12);
  };
  // волны в точке p: высота h, уклон g; зыбь (sk — её сила здесь) — hs, gs, ds, qs; ветровая — hc, gc, dc, qc
  const waves = (p) => {
    let h = float(0), g = vec2(0);
    for (const [dx, dz, k, a, w] of D.WAVES) {
      const ph = dot(p, vec2(dx, dz)).mul(k).add(t.mul(w));
      h = h.add(sin(ph).mul(a));
      g = g.add(vec2(dx, dz).mul(cos(ph).mul(a * k)));
    }
    const sk = swell.mul(ss(D.R0, D.R1, length(p.sub(vec2(D.sea[0], D.sea[1])))));
    let hs = float(0), gs = vec2(0), ds = vec2(0), qs = float(0);
    D.SWELL.forEach(([dx, dz, k, a, w], i) => {
      const ph = dot(p, vec2(dx, dz)).mul(k).add(t.mul(w));
      hs = hs.add(sin(ph).sub(cos(ph.mul(2)).mul(D.SWELL_Q)).mul(a));
      gs = gs.add(vec2(dx, dz).mul(cos(ph).add(sin(ph.mul(2)).mul(2 * D.SWELL_Q)).mul(a * k)));
      ds = ds.add(vec2(dx, dz).mul(cos(ph).mul(D.SWELL_S[i] / k)));
      qs = qs.add(sin(ph).mul(D.SWELL_S[i]));
    });
    let hc = float(0), gc = vec2(0), dc = vec2(0), qc = float(0);
    for (const [dx, dz, k, a, w, st] of D.CHOP) {
      const ph = dot(p, vec2(dx, dz)).mul(k).add(t.mul(w));
      hc = hc.add(sin(ph).mul(a));
      gc = gc.add(vec2(dx, dz).mul(cos(ph).mul(a * k)));
      dc = dc.add(vec2(dx, dz).mul(cos(ph).mul(st / k)));
      qc = qc.add(sin(ph).mul(st));
    }
    return { h, g, sk, hs, gs, ds, qs, hc: hc.mul(chopU), gc: gc.mul(chopU), dc: dc.mul(chopU), qc: qc.mul(chopU) };
  };
  // высота воды над точкой q (как waterAt в WATER_AT_GLSL): откуда волна привела воду — три шага подбора; без наката
  const waterAt = (q, vert) => {
    const amp = ampAt(depthAt(q, vert));
    let p = q;
    for (let i = 0; i < 3; i++) {
      const W = waves(p);
      p = q.sub(W.ds.mul(W.sk).add(W.dc).mul(amp));
    }
    const W = waves(p);
    return W.h.add(W.hs.mul(W.sk)).add(W.hc).mul(amp);
  };
  return { t, swell, chopU, depthAt, ampAt, waves, waterAt };
}

register('water', (m) => {
  const u = m.uniforms;
  const D = m.userData.gpuData;
  const { t, chopU, depthAt, ampAt, waves } = seaKit(u, D);
  const glitter = U(u.uGlitter, 'float');
  const wat = U(u.uWat, 'vec4'), wat2 = U(u.uWat2, 'vec4'), edgeU = U(u.uEdge, 'float'), path2 = U(u.uPath, 'vec2'), wind = U(u.uWind, 'float');
  const shallow = U(u.uShallow, 'color'), deep = U(u.uDeep, 'color'), skyZen = U(u.uSkyZen, 'color'), skyHor = U(u.uSkyHor, 'color');
  const sunDir = U(u.uSunDir, 'vec3'), sunCol = U(u.uSunCol, 'color'), fogCol = U(u.uFogCol, 'color'), fogNear = U(u.uFogNear, 'float'), fogFar = U(u.uFogFar, 'float');
  const light = U(u.uLight, 'float');
  const ss = smoothstep;
  // вершина: вода из точки p сдвинута к гребню и поднята; вдали длинная волна — только в свете
  const p0 = positionWorld.xz;
  const W0 = waves(p0);
  const amp = ampAt(depthAt(p0, true));
  const dc0 = length(cameraPosition.xz.sub(p0));
  const nearK = float(1).sub(ss(110, 240, dc0));
  const chopK = float(1).sub(ss(60, 130, dc0));
  const shift = W0.ds.mul(W0.sk).mul(nearK).add(W0.dc.mul(chopK)).mul(amp);
  const lift = W0.h.add(W0.hs.mul(W0.sk).mul(nearK)).add(W0.hc.mul(chopK)).mul(amp);
  const wp = vec3(positionWorld.x.add(shift.x), positionWorld.y.add(lift), positionWorld.z.add(shift.y));
  const vWorld = varying(wp);
  const vP0 = varying(p0);
  const vAmp = varying(amp);
  const mat = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false });
  mat.vertexNode = cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(wp, 1));
  mat.colorNode = Fn(() => {
    const W = waves(vP0);
    const g = W.g.add(W.gs.mul(W.sk).div(max(float(1).sub(W.qs.mul(W.sk)), 0.35))).add(W.gc.div(max(float(1).sub(W.qc), 0.35))).mul(vAmp);
    const p = vWorld.xz;
    const open = W.sk.mul(vAmp);
    const dv = depthAt(p, false);
    const depth = dv.mul(dv).mul(16);
    const n1 = T(u.uNormal, p.mul(0.045).add(t.mul(vec2(0.012, 0.008)))).xyz.mul(2).sub(1);
    const n2 = T(u.uNormal, p.mul(0.13).add(t.mul(vec2(-0.017, 0.012)))).xyz.mul(2).sub(1);
    const dist = length(cameraPosition.sub(vWorld));
    const calm = float(1).div(dist.mul(0.012).add(1));
    const chop = calm.mul(0.2).mul(open.mul(1.3).add(1)).mul(chopU.mul(1.4).add(1));
    const N = normalize(vec3(g.x.negate().sub(n1.x.add(n2.x.mul(0.7)).mul(chop)), 1, g.y.negate().sub(n1.y.add(n2.y.mul(0.7)).mul(chop))));
    const V = normalize(cameraPosition.sub(vWorld));
    const ndv = max(dot(N, V), 0);
    const fres = pow(max(float(1).sub(ndv), 0), 5).mul(0.975).add(0.025);
    const pathL = depth.div(max(ndv, wat.y));
    const body = float(1).sub(exp(pathL.mul(wat.x).mul(chopU.mul(2.5).add(1)).negate()));
    const c = mix(shallow, deep, ss(1, wat2.x, depth)).toVar();
    c.assign(mix(shallow.mul(1.1).add(vec3(0.04, 0.06, 0.04)), c, ss(0, 2.2, depth)));
    c.assign(mix(c, deep.mul(vec3(0.62, 0.8, 1.0)), wat2.w.mul(min(open, 1)).mul(ss(8, 14, depth))));
    // сетка света на мели
    const warp = T(u.uNormal, p.mul(0.012).add(t.mul(0.003))).xy.sub(0.5).mul(0.32);
    const c1 = T(u.uCaustic, p.mul(0.075).add(t.mul(vec2(0.011, 0.007))).add(n1.xy.mul(0.035)).add(warp)).r;
    const c2 = T(u.uCaustic, p.mul(0.11).sub(t.mul(vec2(0.009, 0.013))).add(n2.xy.mul(0.03)).sub(warp.mul(1.3))).r;
    const net = max(c1.mul(0.75), c2.mul(0.55)).mul(float(1).sub(min(1, wat2.y.mul(1.2)).mul(ss(2, 7.5, depth)))).mul(float(1).sub(min(open, 1).mul(0.7)));
    c.addAssign(mix(sunCol, sunCol.mul(shallow.mul(1.5).add(0.25)), wat2.z).mul(net).mul(wat.w).mul(glitter).mul(ss(0.06, 0.34, sunDir.y)).mul(body.mul(0.65).add(0.35)).div(dist.mul(0.016).add(1)));
    // небо в воде
    const R = vec3(V.x.negate(), V.y.negate(), V.z.negate()).sub(N.mul(dot(V.negate(), N).mul(2)));
    const sky = mix(skyHor, skyZen, pow(max(R.y, 0), 0.55));
    c.assign(mix(c, sky, fres.mul(wat.z)));
    c.mulAssign(n1.x.mul(0.6).add(n2.y.mul(0.45)).mul(0.085).div(dist.mul(0.07).add(1)).add(1));
    // дорожка от солнца
    const rs = max(dot(R, sunDir), 0);
    c.addAssign(sunCol.mul(pow(rs, 380).mul(3).mul(path2.x).add(pow(rs, 28).mul(0.1).mul(path2.y))).mul(glitter));
    // пена: кромка у берега, барашки на зыби и в ветер
    const lace0 = ss(0.45, 0.85, n1.z.mul(0.45).add(c1.mul(0.8)).add(c2.mul(0.35)));
    const edge = float(1).sub(ss(0, 0.2, depth.add(n1.x.mul(0.07)))).mul(edgeU).mul(lace0.mul(0.7).add(0.3));
    const crestS = W.hs.div(D.SWELL_A);
    const blot = T(u.uDet, p.mul(0.0062).add(t.mul(vec2(0.0011, 0.0007))));
    const clot = T(u.uDet, p.mul(0.047).sub(t.mul(vec2(0.004, 0.0025))));
    const o0 = D.ocean ? 0.44 : 0.5;
    const tuft = ss(float(o0).sub(wind.mul(0.06)), float(o0 + 0.06).sub(wind.mul(0.06)), blot.r.mul(0.6).add(blot.a.mul(0.4)));
    const lace = ss(0.47, 0.55, clot.r.mul(0.65).add(clot.a.mul(0.35)));
    const top = float(D.ocean ? 0.82 : 0.9).sub(wind.mul(0.3));
    const capsS = ss(top, top.add(0.08), crestS.add(clot.a.sub(0.5).mul(0.16))).mul(tuft).mul(lace).mul(min(open, 1)).mul(float(1).sub(ss(180, 520, dist).mul(0.6))).mul(step(0.02, open));
    const crC = W.hc.div(max(chopU.mul(D.CHOP_A), 1e-4));
    const clot2 = T(u.uDet, p.mul(0.083).add(t.mul(vec2(0.006, -0.0045))));
    const lace2 = ss(0.44, 0.6, clot2.r.mul(0.6).add(clot2.a.mul(0.4)));
    const capK = max(vAmp, 0.55).mul(ss(0.4, 1.6, depth));
    const capsC = ss(0.48, 0.72, crC.add(clot2.a.sub(0.5).mul(0.22)).add(W.qc.mul(0.08))).mul(lace2).mul(min(1, chopU.mul(1.4))).mul(capK).mul(float(1).sub(ss(110, 420, dist))).mul(step(0.05, chopU));
    const caps = max(capsS, capsC);
    const foam = clamp(edge.add(caps.mul(0.85)), 0, 1).mul(step(0.004, max(dv, depth)));
    const foamCol = mix(vec3(1), skyHor, 0.25).mul(clamp(glitter.add(0.25), 0, 1).mul(0.65).add(0.35)).mul(mix(0.5, 1.0, light));
    c.assign(mix(c, mix(foamCol, mix(c, foamCol, 0.5), caps.mul(float(1).sub(light))), foam.mul(0.85)));
    const hi = max(cameraPosition.y.sub(4), 0);
    const alpha = max(max(max(body, 0.1), max(fres.mul(0.92), foam)), ss(hi.mul(2.4).add(70), hi.mul(4.5).add(170), dist));
    c.assign(mix(c, fogCol, ss(fogNear, fogFar, dist)));
    return vec4(c, alpha);
  })();
  return mat;
});


// ── леска (line.js: Line2 + LineMaterial из дополнений three.js) — у WebGPU свой материал толстой линии; цвет,
// прозрачность и толщина читаются у материала игры ──
register('line', (m) => new Line2NodeMaterial({ color: m.color, linewidth: m.linewidth, transparent: m.transparent, opacity: m.opacity, depthWrite: m.depthWrite, worldUnits: m.worldUnits, dashed: m.dashed }));

// шум для водопадов (scenery.js, FALL_FRAG): h — случайное в клетке, n — сглаженный
const h2 = (p) => fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453));
const n2 = (p) => {
  const i = floor(p);
  const f0 = fract(p);
  const f = f0.mul(f0).mul(vec2(3).sub(f0.mul(2)));
  return mix(mix(h2(i), h2(i.add(vec2(1, 0))), f.x), mix(h2(i.add(vec2(0, 1))), h2(i.add(vec2(1, 1))), f.x), f.y);
};
const hue = (x) => clamp(abs(mod(vec3(x.mul(6)).add(vec3(0, 4, 2)), 6).sub(3)).sub(1), 0, 1);

// ── водопады (scenery.js, FALL_FRAG; у клуба пыли — PUFF_VERT): струя, пелена, кипень под струёй, клубы пыли,
// радуга в пыли. Режим у материала постоянный — узлы строятся только для своего ──
register('fall', (m) => {
  const u = m.uniforms;
  const mode = u.uMode.value;
  const t = U(u.uTime, 'float'), lightU = U(u.uLight, 'float'), rain = U(u.uRain, 'float'), strand = U(u.uStrand, 'float'), lip = U(u.uLip, 'float'), deep = U(u.uDeep, 'color');
  const mat = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, side: m.side });
  let cyc = float(0);
  if (u.uPhase) {
    // клуб пыли — прямоугольник, повёрнутый к камере; поднимается и тает
    const at0 = U(u.uAt, 'vec3'), size = U(u.uSize, 'vec2'), phase = U(u.uPhase, 'float'), rise = U(u.uRise, 'float');
    cyc = fract(t.mul(0.11).add(phase));
    const at = at0.add(vec3(sin(t.mul(0.3).add(phase.mul(9))).mul(0.6), cyc.mul(rise), cos(t.mul(0.23).add(phase.mul(7))).mul(0.6)));
    const mv = viewM.mul(vec4(at, 1));
    const off = uv().sub(0.5).mul(size).mul(cyc.mul(0.55).add(0.75)).mul(smoothstep(1, 6, mv.z.negate()));
    mat.vertexNode = cameraProjectionMatrix.mul(vec4(mv.xy.add(off), mv.z, mv.w));
  }
  mat.colorNode = Fn(() => {
    const vu = uv();
    let c = vec3(1);
    let a;
    if (mode > 3.5) {
      const q = vu.mul(2).sub(1);
      const r = length(q.sub(vec2(0, -0.75)));
      const band = r.sub(0.95).div(0.2);
      a = smoothstep(0, 0.2, band).mul(float(1).sub(smoothstep(0.8, 1.0, band))).mul(smoothstep(-0.55, 0.1, q.y)).mul(rain).mul(0.2);
      c = hue(float(1).sub(clamp(band, 0, 1))).mul(0.85).add(0.15);
    } else if (mode > 2.5) {
      const q = vu.mul(2).sub(1);
      const r = length(q.mul(vec2(1, 1.2)));
      const s = n2(q.mul(2.4).add(vec2(cyc.mul(3), t.mul(-0.4)))).mul(0.6).add(n2(q.mul(5.5).add(vec2(t.mul(0.2), t.mul(-0.7)))).mul(0.4));
      a = float(1).sub(smoothstep(0.1, 1.0, r)).mul(smoothstep(0.2, 0.75, s)).mul(0.5).mul(smoothstep(0, 0.2, cyc)).mul(float(1).sub(smoothstep(0.55, 1.0, cyc)));
      c = vec3(0.94, 0.97, 1.0);
    } else if (mode > 1.5) {
      const q = vu.mul(2).sub(1);
      const r = length(q);
      const an = atan(q.y, q.x);
      const s = n2(vec2(an.mul(3), r.mul(5).sub(t.mul(1.7)))).mul(0.55).add(n2(q.mul(8).add(t.mul(0.8))).mul(0.45));
      const core = float(1).sub(smoothstep(0.18, 0.62, r)).mul(smoothstep(0.32, 0.7, s.add(float(1).sub(r).mul(0.45))));
      const ring = float(1).sub(smoothstep(0, 0.06, abs(fract(r.mul(2.4).sub(t.mul(0.32))).sub(0.5))));
      const rings = ring.mul(float(1).sub(smoothstep(0.45, 1.0, r))).mul(smoothstep(0.25, 0.4, r)).mul(n2(q.mul(6).sub(t.mul(0.4))).mul(0.65).add(0.35)).mul(0.55);
      const lace = smoothstep(0.55, 0.8, n2(q.mul(14).add(vec2(t.mul(0.5), t.mul(-0.3))))).mul(float(1).sub(smoothstep(0.4, 0.95, r))).mul(0.6);
      a = max(max(core, rings), lace);
    } else {
      const fall = smoothstep(lip.sub(0.02), 1, vu.y);
      const sp = mix(0.8, 3.4, smoothstep(lip.sub(0.04), lip.add(0.12), vu.y));
      const yy = vu.y.mul(5).sub(t.mul(sp));
      const st = n2(vec2(vu.x.mul(24), yy.mul(0.55))).mul(0.55).add(n2(vec2(vu.x.mul(57), yy.mul(1.25))).mul(0.45));
      const cl = n2(vec2(vu.x.mul(6), vu.y.mul(8).sub(t.mul(4.4))));
      const wob = n2(vec2(vu.y.mul(9).sub(t.mul(2.2)), mode * 3)).mul(0.14);
      const edge = smoothstep(0, wob.add(0.14), vu.x).mul(float(1).sub(smoothstep(wob.negate().add(0.86), 1, vu.x)));
      if (mode > 0.5) {
        const w = smoothstep(0.52, 0.85, n2(vec2(vu.x.mul(18), vu.y.mul(4).sub(t.mul(4.8)))).mul(0.7).add(cl.mul(0.4)));
        a = edge.mul(w).mul(fall).mul(0.55).mul(float(1).sub(smoothstep(0.9, 1.0, vu.y)));
      } else {
        const white0 = clamp(fall.mul(0.5).add(0.18).add(st.sub(0.5).mul(1.1)).add(smoothstep(0.55, 0.85, cl).mul(0.35).mul(fall)), 0, 1);
        const white = max(white0, float(1).sub(smoothstep(0, 0.05, abs(vu.y.sub(lip)))).mul(0.92));
        c = mix(deep, vec3(1), white);
        a = edge.mul(mix(0.55, 0.96, white)).mul(float(1).sub(smoothstep(0.95, 1.0, vu.y))).mul(smoothstep(0, 0.1, vu.y));
        a = a.mul(mix(float(1), smoothstep(0.22, 0.6, n2(vec2(vu.x.mul(7), vu.y.mul(2.2).sub(t.mul(1.5))))).mul(0.58).add(0.42), strand.mul(fall)));
      }
    }
    return vec4(c.mul(lightU), a);
  })();
  return mat;
});

// ── дождь (weather.js): косые штрихи в коробке вокруг камеры, под навесами — нет ──
const roofOut = (u, c, y) => {
  // 1 — точка под одним из навесов (uRoof, uRoofY)
  let k = float(0);
  for (let i = 0; i < 3; i++) {
    const R = U({ value: u.uRoof.value[i] }, 'vec4');
    const inR = step(R.x, c.x).mul(step(c.x, R.z)).mul(step(R.y, c.z)).mul(step(c.z, R.w));
    k = max(k, y == null ? inR : inR.mul(step(y, reference(String(i), 'float', u.uRoofY.value))));
  }
  return k;
};
register('rain', (m) => {
  const u = m.uniforms;
  const t = U(u.uTime, 'float'), K = U(u.uK, 'float'), cam = U(u.uCam, 'vec3'), box = U(u.uBox, 'vec3'), wind = U(u.uWind, 'vec2'), col = U(u.uCol, 'color'), A = U(u.uA, 'float');
  const seed = attribute('aSeed', 'vec3');
  const sp = seed.x.mul(7).add(13);
  const tt = mod(t, 480);
  const q0 = seed.mul(box);
  const q = vec3(q0.x.add(wind.x.mul(tt)), q0.y.sub(tt.mul(sp)), q0.z.add(wind.y.mul(tt)));
  const c = mod(q.sub(cam), box).sub(box.mul(0.5)).add(cam);
  const dir = normalize(vec3(wind.x, sp.negate(), wind.y));
  const len = seed.z.mul(0.4).add(0.42);
  const view = normalize(c.sub(cameraPosition));
  const side = normalize(cross(dir, view));
  const d = length(c.sub(cameraPosition));
  const w = d.mul(0.0011).add(0.006);
  const p = c.sub(dir.mul(len).mul(positionLocal.y)).add(side.mul(positionLocal.x).mul(w));
  const on = step(fract(seed.x.mul(7.13).add(seed.z.mul(3.71))), K);
  const vA0 = on.mul(float(1).sub(positionLocal.y.mul(0.75))).mul(smoothstep(1.6, 5.5, d)).mul(float(1).sub(smoothstep(box.x.mul(0.36), box.x.mul(0.5), d)));
  const vA = varying(vA0.mul(float(1).sub(roofOut(u, c, c.y))));
  const mat = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, side: m.side });
  mat.vertexNode = cameraProjectionMatrix.mul(viewM).mul(vec4(p, 1));
  mat.colorNode = Fn(() => {
    If(vA.lessThan(0.01), () => {
      Discard();
    });
    return vec4(col, vA.mul(A));
  })();
  return mat;
});

// ── брызги дождя на настилах (weather.js, SPL_*): венчики там, где доски, и не под навесом ──
register('rainsplash', (m) => {
  const u = m.uniforms;
  const t = U(u.uTime, 'float'), K = U(u.uK, 'float'), Y = U(u.uY, 'float'), cam = U(u.uCam, 'vec3'), col = U(u.uCol, 'color'), A = U(u.uA, 'float');
  const seed = attribute('aSeed', 'vec3');
  const life = seed.z.mul(0.2).add(0.3);
  const tt = mod(t, 600).div(life).add(seed.x.mul(7));
  const cyc = floor(tt);
  const ph = tt.sub(cyc);
  const c = cam.xz.add(vec2(h2(seed.xy.add(cyc.mul(0.37))), h2(seed.yx.add(cyc.mul(0.71)))).sub(0.5).mul(14));
  const on = step(fract(seed.x.mul(5.3).add(seed.y.mul(3.1))), K);
  let deck = float(0);
  for (const D0 of u.uDeck.value) {
    const D = U({ value: D0 }, 'vec4');
    deck = max(deck, step(D.x.add(0.08), c.x).mul(step(c.x, D.z.sub(0.08))).mul(step(D.y.add(0.08), c.y)).mul(step(c.y, D.w.sub(0.08))));
  }
  deck = deck.mul(float(1).sub(roofOut(u, vec3(c.x, 0, c.y), null)));
  const size = ph.mul(0.1).add(0.035).mul(seed.z.mul(0.6).add(0.75));
  const vUv = varying(positionLocal.xz.mul(2));
  const vA = varying(on.mul(deck).mul(float(1).sub(ph)));
  const vPh = varying(ph);
  const mat = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, side: m.side });
  mat.vertexNode = cameraProjectionMatrix.mul(viewM).mul(vec4(c.x.add(positionLocal.x.mul(size)), Y, c.y.add(positionLocal.z.mul(size)), 1));
  mat.colorNode = Fn(() => {
    const r = length(vUv);
    const ring = smoothstep(0.42, 0.74, r).mul(float(1).sub(smoothstep(0.78, 1.0, r))).add(float(1).sub(smoothstep(0, 0.4, r)).mul(float(1).sub(vPh)));
    const a = ring.mul(vA).mul(A);
    If(a.lessThan(0.01), () => {
      Discard();
    });
    return vec4(col, a);
  })();
  return mat;
});


// ── пена у свай (water.js, RING_*): рваная кромка у самой сваи и два расходящихся круга; качается с водой ──
register('foamring', (m) => {
  const u = m.uniforms;
  const { t, depthAt, ampAt, waves } = seaKit(u, m.userData.gpuData);
  const glitter = U(u.uGlitter, 'float'), skyHor = U(u.uSkyHor, 'color');
  const p = positionLocal.xz;
  const W = waves(p);
  const wp = vec3(positionLocal.x, positionLocal.y.add(W.h.add(W.hs.mul(W.sk)).add(W.hc).mul(ampAt(depthAt(p, true))).add(0.012)), positionLocal.z);
  const vDist = varying(length(cameraPosition.sub(wp)));
  const vSeed = varying(attribute('aSeed', 'float'));
  const mat = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, side: m.side });
  mat.vertexNode = cameraProjectionMatrix.mul(viewM).mul(vec4(wp, 1));
  mat.colorNode = Fn(() => {
    const vu = uv();
    const d = length(vu);
    const n = T(u.uNormal, vu.mul(0.09).add(vSeed.mul(7)).add(t.mul(0.015))).x;
    const foam = float(1).sub(smoothstep(1.08, n.mul(0.9).add(1.7), d)).mul(smoothstep(0.92, 1.04, d));
    let ring = float(0);
    for (let i = 0; i < 2; i++) {
      const ph = fract(t.mul(0.19).add(vSeed).add(i * 0.5));
      ring = ring.add(float(1).sub(smoothstep(0, 0.2, abs(d.sub(ph.mul(2.7).add(1.25)).sub(n.mul(0.25))))).mul(float(1).sub(ph)).mul(float(1).sub(ph)));
    }
    const a = clamp(foam.mul(0.85).add(ring.mul(0.42)), 0, 1).mul(float(1).sub(smoothstep(3.3, 4.1, d))).mul(float(1).sub(smoothstep(25, 60, vDist)));
    If(a.lessThan(0.01), () => {
      Discard();
    });
    const c = mix(vec3(1), skyHor, 0.25).mul(clamp(glitter.add(0.25), 0, 1).mul(0.65).add(0.35));
    return vec4(c, a);
  })();
  return mat;
});

// ── след за лодкой (wakes.js): лента по воде — взбитая пена посередине, «усы» по краям, тает с возрастом ──
register('wake', (m) => {
  const u = m.uniforms;
  const { t, waterAt } = seaKit(u, m.userData.gpuData);
  const glitter = U(u.uGlitter, 'float'), light = U(u.uLight, 'float'), fogNear = U(u.uFogNear, 'float'), fogFar = U(u.uFogFar, 'float'), bio = U(u.uBio, 'float');
  const skyHor = U(u.uSkyHor, 'color'), fogCol = U(u.uFogCol, 'color');
  const side0 = attribute('aSide', 'float');
  const wp = vec3(positionLocal.x, waterAt(positionLocal.xz, true).add(0.05).add(float(1).sub(abs(side0)).mul(0.02)), positionLocal.z);
  const vSide = varying(side0), vOff = varying(side0.mul(attribute('aHalf', 'float'))), vAge = varying(attribute('aAge', 'float')), vPow = varying(attribute('aPow', 'float')), vW = varying(wp);
  const mat = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false });
  mat.vertexNode = cameraProjectionMatrix.mul(viewM).mul(vec4(wp, 1));
  mat.colorNode = Fn(() => {
    const s = abs(vSide), off = abs(vOff), a = vAge;
    const n = T(u.uDet, vW.xz.mul(0.19).add(t.mul(vec2(0.021, -0.015))));
    const mm = T(u.uDet, vW.xz.mul(0.061).sub(t.mul(vec2(0.008, 0.012))));
    const cw = a.mul(0.5).add(0.9);
    const core = float(1).sub(smoothstep(cw.mul(0.5), cw, off.add(n.g.sub(0.5).mul(0.6)))).mul(exp(a.mul(-0.3))).mul(exp(a.mul(-2)).mul(0.6).add(1));
    const churn = smoothstep(0.32, 0.72, n.r.mul(0.55).add(mm.g.mul(0.55)).add(exp(a.negate()).mul(0.25)));
    const arm = smoothstep(0.82, 0.95, s).mul(float(1).sub(smoothstep(0.95, 1.0, s))).mul(exp(a.mul(-0.17)));
    const lace = smoothstep(0.38, 0.68, n.a.mul(0.6).add(mm.r.mul(0.55)));
    const foam0 = core.mul(mix(0.45, 1.0, churn)).add(arm.mul(mix(0.35, 1.0, lace)).mul(0.85)).mul(vPow).mul(smoothstep(0, 0.08, a.add(0.02)));
    const col0 = mix(vec3(1), skyHor, 0.25).mul(clamp(glitter.add(0.25), 0, 1).mul(0.65).add(0.35)).mul(mix(0.5, 1.0, light));
    const bi = bio.mul(core.mul(churn.mul(churn).add(0.2)).mul(exp(a.mul(-0.3)).mul(0.6).add(0.4)).add(arm.mul(0.4).mul(lace))).mul(vPow);
    const col1 = mix(col0, vec3(0.12, 1.2, 0.98), clamp(bi.mul(0.85), 0, 0.9));
    const foam = max(foam0, min(bi.mul(0.7), 0.85));
    const dist = length(cameraPosition.sub(vW));
    const fog = smoothstep(fogNear, fogFar, dist);
    const col = mix(col1, fogCol, fog);
    const alpha = clamp(foam, 0, 0.9).mul(float(1).sub(fog)).mul(float(1).sub(smoothstep(140, 260, dist)));
    If(alpha.lessThan(0.01), () => {
      Discard();
    });
    return vec4(col, alpha);
  })();
  return mat;
});


// ── ночные огни (nightfx.js): лампочки гирлянд — светящиеся точки перед камерой; пятна света под фонарями ──
register('nightdot', (m) => {
  const u = m.uniforms;
  const night = U(u.uNight, 'float'), t = U(u.uTime, 'float');
  const at = attribute('aAt', 'vec3'), look = attribute('aLook', 'vec4'), ph = attribute('aPh', 'float');
  const mv0 = viewM.mul(vec4(at, 1));
  const mvx = mv0.xyz.mul(float(1).sub(min(0.5, float(0.12).div(max(length(mv0.xyz), 1e-3)))));
  const size = max(look.w, mvx.z.negate().mul(0.0042));
  const k = smoothstep(0.12, 0.42, night).mul(sin(t.mul(2.7).add(ph.mul(31))).mul(0.1).add(0.9)).mul(mix(float(1), look.w.div(size), 0.55));
  const vK = varying(k), vCol = varying(look.rgb), vQ = varying(positionLocal.xy);
  const off = positionLocal.xy.mul(size).mul(step(0.003, k));
  const mat = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false });
  mat.vertexNode = cameraProjectionMatrix.mul(vec4(mvx.xy.add(off), mvx.z, 1));
  mat.colorNode = Fn(() => {
    const r = length(vQ).mul(2);
    If(r.greaterThanEqual(1), () => {
      Discard();
    });
    const core = float(1).sub(smoothstep(0, 0.26, r));
    const halo = pow(float(1).sub(r), 2.6);
    return vec4(vCol.mul(core.mul(2.4).add(halo.mul(0.75))).mul(vK).mul(0.75), 1);
  })();
  return mat;
});
register('nightpool', (m) => {
  const u = m.uniforms;
  const night = U(u.uNight, 'float'), fogNear = U(u.uFogNear, 'float'), fogFar = U(u.uFogFar, 'float');
  const P = attribute('aP', 'vec4'), C = attribute('aC', 'vec4');
  const on = step(0.004, night.mul(C.a));
  const mv = viewM.mul(vec4(P.x.add(positionLocal.x.mul(P.w)), P.y, P.z.add(positionLocal.y.mul(P.w)), 1));
  const vQ = varying(positionLocal.xy), vC = varying(C.rgb.mul(C.a)), vD = varying(mv.z.negate());
  const mat = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false });
  // выключено — вершина за пределы кадра
  mat.vertexNode = mix(vec4(2, 2, 2, 1), cameraProjectionMatrix.mul(mv), on);
  mat.colorNode = Fn(() => {
    const r = length(vQ);
    If(r.greaterThanEqual(1), () => {
      Discard();
    });
    const k0 = float(1).sub(r).mul(float(1).sub(r));
    const k = k0.mul(k0.mul(0.55).add(0.45));
    const fog = float(1).sub(smoothstep(fogNear, fogFar, vD));
    return vec4(vC.mul(k).mul(smoothstep(0.18, 0.75, night)).mul(fog), 1);
  })();
  return mat;
});
// ── луч маяка (scenery.js): мягкий по краям конус, тает к концу ──
register('beam', (m) => {
  const op = U(m.uniforms.opacity, 'float');
  const mat = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, side: m.side });
  mat.colorNode = Fn(() => {
    const e = pow(abs(dot(normalize(normalView), normalize(positionView.negate()))), 2.2);
    const vt = uv().y;
    return vec4(vec3(1.0, 0.93, 0.7).mul(e).mul(vt).mul(vt).mul(op), 1);
  })();
  return mat;
});


// ── руки от первого лица (fparms.js): модель героя целиком, но видны только руки — вершины привязаны к костям рук
// и ключиц (их веса пересчитаны на них), всё остальное отбрасывается. Без этого на WebGPU у края кадра стояло
// туловище героя — чёрный клин справа (его снимок из Safari, 8 декабря) ──
register('fparms', (m, base) => {
  const n = base(m); // обычный материал героя (цвет, текстуры, шероховатость) — его переводит three.js
  const A = m.userData.gpuArms;
  const mask = uniformArray(A.mask, 'float');
  const maskSh = uniformArray(A.maskSh, 'float');
  const si = attribute('skinIndex', 'uvec4');
  const sw = attribute('skinWeight', 'vec4');
  const armM = vec4(mask.element(si.x), mask.element(si.y), mask.element(si.z), mask.element(si.w));
  const armK = armM.add(vec4(maskSh.element(si.x), maskSh.element(si.y), maskSh.element(si.z), maskSh.element(si.w)));
  const armW = dot(sw, armM);
  const armA = dot(sw, armK);
  const armSW = sw.mul(armK).div(max(armA, 1e-4));
  const bones = referenceBuffer('skeleton.boneMatrices', 'mat4', A.bones);
  const bind = reference('bindMatrix', 'mat4');
  const bindInv = reference('bindMatrixInverse', 'mat4');
  const v = bind.mul(vec4(positionGeometry, 1));
  const skinned = add(bones.element(si.x).mul(armSW.x).mul(v), bones.element(si.y).mul(armSW.y).mul(v), bones.element(si.z).mul(armSW.z).mul(v), bones.element(si.w).mul(armSW.w).mul(v));
  n.positionNode = bindInv.mul(skinned).xyz;
  const vArm = varying(armA.mul(smoothstep(0.22, 0.34, armW)));
  n.maskNode = vArm.greaterThanEqual(0.6);
  return n;
});


// ── рельеф (surface.js, patchSurface с terrain): проёмы в склоне — вход в пещеру за водопадом и окно в неё. Точки
// земли внутри эллипсоида не рисуются, иначе склон закрывал бы пещеру. Остальная фактура рельефа пока прежняя ──
register('terrain', (m, base) => {
  const n = base(m);
  const S = BRIDGE.surfaceU;
  const out = (a, r) => {
    const q = positionWorld.sub(U(a, 'vec3')).div(max(U(r, 'vec3'), vec3(1e-4)));
    return U(r, 'vec3').x.lessThanEqual(0).or(dot(q, q).greaterThanEqual(1));
  };
  n.maskNode = out(S.uHoleA, S.uHoleRA).and(out(S.uHoleB, S.uHoleRB));
  return n;
});
