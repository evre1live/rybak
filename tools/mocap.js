// Движения героев из клипов Tripo и библиотек Quaternius → один небольшой файл, общий для всех девяти героев.
//
//   node tools/mocap.js            собрать public/models/mocap.json из art/tripo/raw/hero-yellow-b-*.glb
//   node tools/mocap.js --info     показать, что лежит в клипах (длина, где в них движение)
//   node tools/mocap.js --ual <папка>   добавить клипы из Quaternius «Universal Animation Library» 1 и 2
//                                  (UAL1_Standard.glb, UAL2_Standard.glb; CC0, без корневого движения). Клипы,
//                                  которых в этот раз не собирали, берутся из прежнего mocap.json
//
// Клип Tripo привязан к скелету одного героя. Игра же ставит героям позы через «куклу» (client/hero.js): у куклы
// руки и ноги в исходной стойке смотрят прямо вниз, и поворот каждой кости героя = поворот сустава куклы ×
// исходная ориентация этой кости (canon). Здесь каждый кадр клипа переводится в повороты суставов куклы —
// тем же правилом, только в обратную сторону, — и в таком виде клип подходит любому герою: рост, длина рук
// и исходная стойка у каждого свои, а движение одно.
//
// Что нужно от клипа, список и нарезка — в CLIPS ниже. Сырые файлы — вне репозитория (art/tripo/raw).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RAW = path.join(ROOT, 'art/tripo/raw');
const OUT = path.join(ROOT, 'public/models/mocap.json');
const FPS = 20;
const SRC = 'hero-yellow';
// клип: [с какой секунды, сколько секунд (0 — до конца), зациклить ли (концы сшиваются; годится только клипам,
// где начало и конец похожи, — иначе на стыке суставы прыгают, поэтому жесты и танцы идут один раз и не дольше клипа)]
const CLIPS = {
  greet_01: [0, 0, false], cheer: [0.2, 4.2, false], clap: [0.5, 4, false], victory_celebration: [0, 0, false], frustrated_01: [0, 0, false],
  dance_01: [1, 8, false], dance_02: [4, 8, false], dance_03: [0, 8, false],
  look_around: [0, 7, false], standing_relax: [3.5, 6.5, false], warm_up: [0, 5, false]
};
const NAMES = {
  hips: /Hips$/, spine: /Spine$/, spine1: /Spine1$/, spine2: /Spine2$/, neck: /Neck$/, head: /Head$/,
  shL: /LeftShoulder$/, aL: /LeftArm$/, eL: /LeftForeArm$/, hL: /LeftHand$/,
  shR: /RightShoulder$/, aR: /RightArm$/, eR: /RightForeArm$/, hR: /RightHand$/,
  lL: /LeftUpLeg$/, kL: /LeftLeg$/, fL: /LeftFoot$/, lR: /RightUpLeg$/, kR: /RightLeg$/, fR: /RightFoot$/
};
const KEYS = Object.keys(NAMES);
// Скелет Quaternius (как у манекена Unreal): те же суставы под другими именами
const NAMES_UAL = {
  hips: /^pelvis$/, spine: /^spine_01$/, spine1: /^spine_02$/, spine2: /^spine_03$/, neck: /^neck_01$/, head: /^Head$/,
  shL: /^clavicle_l$/, aL: /^upperarm_l$/, eL: /^lowerarm_l$/, hL: /^hand_l$/,
  shR: /^clavicle_r$/, aR: /^upperarm_r$/, eR: /^lowerarm_r$/, hR: /^hand_r$/,
  lL: /^thigh_l$/, kL: /^calf_l$/, fL: /^foot_l$/, lR: /^thigh_r$/, kR: /^calf_r$/, fR: /^foot_r$/
};
// Этап 45: рыбацкие и бытовые движения из библиотек Quaternius. имя в игре: [файл, клип, с какой секунды,
// сколько секунд (0 — до конца), по кругу ли]
const UAL_CLIPS = {
  u_throw: ['UAL2', 'OverhandThrow', 0, 0, false], // заброс: замах и бросок из-за головы
  u_harvest: ['UAL2', 'Farm_Harvest', 0, 0, false], // подъём рыбы: нагнуться и вытянуть двумя руками
  u_pickup: ['UAL1', 'PickUp_Table', 0, 0, false],
  u_sit: ['UAL1', 'Sitting_Idle_Loop', 0, 0, true], // сидит на краю причала
  u_sit_talk: ['UAL1', 'Sitting_Talking_Loop', 0, 0, true],
  u_fold: ['UAL2', 'Idle_FoldArms_Loop', 0, 0, true], // стоит, скрестив руки
  u_call: ['UAL2', 'Idle_Rail_Call', 0, 0, false], // окликает
  u_drink: ['UAL2', 'Consume', 0, 0, false], // пьёт из фляги
  u_kneel: ['UAL1', 'Fixing_Kneeling', 0, 0, true], // на коленях возится со снастью
  u_crouch: ['UAL1', 'Crouch_Idle_Loop', 0, 0, true], // присел посмотреть в воду
  u_yes: ['UAL2', 'Yes', 0, 0, false],
  u_no: ['UAL2', 'Idle_No_Loop', 0, 0, false],
  u_talk: ['UAL1', 'Idle_Talking_Loop', 0, 0, true],
  u_knock: ['UAL2', 'Hit_Knockback', 0, 0, false], // рыба дёрнула — героя тянет вперёд
  u_chest: ['UAL2', 'Chest_Open', 0, 0, false], // открыл ящик со снастями
  u_climb: ['UAL2', 'ClimbUp_1m', 0, 0, false]
};
const DOWN = new THREE.Vector3(0, -1, 0);

function readGlb(file) {
  const b = fs.readFileSync(file);
  const jl = b.readUInt32LE(12);
  const json = JSON.parse(b.subarray(20, 20 + jl).toString('utf8'));
  const bo = 20 + jl;
  const bin = b.subarray(bo + 8, bo + 8 + b.readUInt32LE(bo));
  return { json, bin };
}
const SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
function accessor(g, i) {
  const a = g.json.accessors[i];
  const v = g.json.bufferViews[a.bufferView];
  const n = SIZE[a.type];
  const T = { 5126: [4, (o) => g.bin.readFloatLE(o)], 5122: [2, (o) => Math.max(-1, g.bin.readInt16LE(o) / 32767)], 5120: [1, (o) => Math.max(-1, g.bin.readInt8(o) / 127)], 5123: [2, (o) => g.bin.readUInt16LE(o) / 65535], 5121: [1, (o) => g.bin.readUInt8(o) / 255] }[a.componentType];
  if (!T) throw new Error(`не умею читать числа вида ${a.componentType}`);
  const off = (v.byteOffset || 0) + (a.byteOffset || 0);
  const stride = v.byteStride || n * T[0];
  const out = new Float32Array(a.count * n);
  for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) out[k * n + c] = T[1](off + k * stride + c * T[0]);
  return out;
}
/** Скелет файла: узлы с исходными поворотами, кто чей родитель, какая кость — какой сустав. */
function rig(g, names = NAMES) {
  const N = g.json.nodes.map((n, i) => {
    const o = { i, name: n.name || '', parent: -1, t: new THREE.Vector3(), q: new THREE.Quaternion(), s: new THREE.Vector3(1, 1, 1) };
    if (n.matrix) new THREE.Matrix4().fromArray(n.matrix).decompose(o.t, o.q, o.s);
    else {
      if (n.translation) o.t.fromArray(n.translation);
      if (n.rotation) o.q.fromArray(n.rotation);
      if (n.scale) o.s.fromArray(n.scale);
    }
    return o;
  });
  g.json.nodes.forEach((n, i) => (n.children || []).forEach((c) => (N[c].parent = i)));
  const key = {};
  for (const k of KEYS) {
    const hit = N.find((n) => names[k].test(n.name));
    if (hit) key[k] = hit.i;
  }
  // порядок «родитель раньше ребёнка»
  const order = [];
  const seen = new Set();
  const visit = (i) => {
    if (seen.has(i)) return;
    if (N[i].parent >= 0) visit(N[i].parent);
    seen.add(i);
    order.push(i);
  };
  N.forEach((_, i) => visit(i));
  return { N, key, order };
}
/** Мировые повороты и места всех узлов при данных местных поворотах (q[i]) и сдвигах (t[i]). */
function pose(R, q, t) {
  const W = R.N.map(() => new THREE.Matrix4());
  const m = new THREE.Matrix4();
  for (const i of R.order) {
    const n = R.N[i];
    m.compose(t[i] || n.t, q[i] || n.q, n.s);
    if (n.parent >= 0) W[i].multiplyMatrices(W[n.parent], m);
    else W[i].copy(m);
  }
  return W;
}
const quatOf = (m) => {
  const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  m.decompose(p, q, s);
  return q;
};
const posOf = (m) => new THREE.Vector3().setFromMatrixPosition(m);

/** Исходные ориентации костей этого скелета «в стойке куклы» — тем же правилом, что prepare() в client/hero.js. */
function canonOf(R) {
  const W = pose(R, [], []);
  const at = {};
  for (const k in R.key) at[k] = posOf(W[R.key[k]]);
  const left = at.aL.clone().sub(at.aR).setY(0).normalize();
  const fwd = left.clone().cross(new THREE.Vector3(0, 1, 0)).normalize();
  const fix = new THREE.Quaternion().setFromUnitVectors(fwd, new THREE.Vector3(0, 0, 1));
  const rest = {};
  for (const k in R.key) {
    rest[k] = quatOf(W[R.key[k]]).premultiply(fix);
    at[k].applyQuaternion(fix);
  }
  const canon = {};
  for (const k in rest) canon[k] = rest[k].clone();
  const swing = (a, b) => new THREE.Quaternion().setFromUnitVectors(at[b].clone().sub(at[a]).normalize(), DOWN);
  for (const [a, b, hand] of [['aL', 'eL'], ['eL', 'hL', 'hL'], ['aR', 'eR'], ['eR', 'hR', 'hR'], ['lL', 'kL'], ['kL', 'fL', 'fL'], ['lR', 'kR'], ['kR', 'fR', 'fR']]) {
    const s = swing(a, b);
    canon[a] = s.clone().multiply(rest[a]);
    if (hand) canon[hand] = s.clone().multiply(rest[hand]);
  }
  const feet = Math.min(at.fL.y, at.fR.y);
  return { fix, canon, hipY: at.hips.y - feet, hip0: at.hips.clone() };
}

/** Клип файла: по времени time — местные повороты и сдвиги узлов. */
function sampler(g, anim) {
  const tracks = anim.channels.map((c) => {
    const s = anim.samplers[c.sampler];
    return { node: c.target.node, path: c.target.path, time: accessor(g, s.input), val: accessor(g, s.output), step: s.interpolation === 'STEP' };
  }).filter((t) => t.path === 'rotation' || t.path === 'translation');
  const dur = Math.max(...tracks.map((t) => t.time[t.time.length - 1]));
  const a = new THREE.Quaternion(), b = new THREE.Quaternion();
  return {
    dur,
    at(time, q, tr) {
      for (const t of tracks) {
        const T = t.time;
        let i = 0;
        while (i < T.length - 2 && T[i + 1] <= time) i++;
        const k = T.length < 2 || t.step ? 0 : Math.min(1, Math.max(0, (time - T[i]) / Math.max(1e-6, T[i + 1] - T[i])));
        const j = Math.min(T.length - 1, i + 1);
        if (t.path === 'rotation') q[t.node] = a.fromArray(t.val, i * 4).clone().slerp(b.fromArray(t.val, j * 4), k);
        else tr[t.node] = new THREE.Vector3().fromArray(t.val, i * 3).lerp(new THREE.Vector3().fromArray(t.val, j * 3), k);
      }
    }
  };
}

const b64 = (i16) => Buffer.from(i16.buffer, i16.byteOffset, i16.byteLength).toString('base64');
const info = process.argv.includes('--info');
const ualAt = process.argv.indexOf('--ual');
const UAL_DIR = ualAt > 0 ? process.argv[ualAt + 1] : null;
// прежний файл: клипы, которых в этот раз не собрали, остаются как были
const old = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : null;
const out = { fps: FPS, keys: KEYS, clips: old && old.fps === FPS ? { ...old.clips } : {} };
const jobs = [];
for (const [name, [from, len, loop]] of Object.entries(CLIPS)) {
  const file = path.join(RAW, `${SRC}-b-${name}.glb`);
  if (!fs.existsSync(file)) {
    console.log(`${name}: файла нет — ${out.clips[name] ? 'остаётся прежний' : 'пропуск'}`);
    continue;
  }
  const g = readGlb(file);
  jobs.push({ name, from, len, loop, g, R: rig(g), anim: g.json.animations[0] });
}
if (UAL_DIR) {
  const files = {};
  for (const [name, [src, clip, from, len, loop]] of Object.entries(UAL_CLIPS)) {
    const file = path.join(UAL_DIR, `${src}_Standard.glb`);
    if (!fs.existsSync(file)) {
      console.log(`${name}: нет ${file} — пропуск`);
      continue;
    }
    const g = (files[src] ||= readGlb(file));
    const anim = g.json.animations.find((a) => a.name === clip);
    if (!anim) {
      console.log(`${name}: в ${src} нет клипа ${clip} — пропуск`);
      continue;
    }
    jobs.push({ name, from, len, loop, g, R: rig(g, NAMES_UAL), anim });
  }
}
for (const { name, from, len, loop, g, R, anim } of jobs) {
  const C = canonOf(R);
  const S = sampler(g, anim);
  const t1 = len ? Math.min(S.dur, from + len) : S.dur;
  const n = Math.max(2, Math.round((t1 - from) * FPS) + 1);
  const Q = new Int16Array(n * KEYS.length * 4);
  const H = new Int16Array(n * 3);
  const inv = {};
  for (const k of KEYS) inv[k] = C.canon[k].clone().invert();
  const prev = {};
  const act = [];
  for (let f = 0; f < n; f++) {
    const q = [], tr = [];
    S.at(from + f / FPS, q, tr);
    const W = pose(R, q, tr);
    let move = 0;
    KEYS.forEach((k, ki) => {
      // поворот сустава куклы = мировой поворот кости (в осях героя) × обратная исходная ориентация
      const p = quatOf(W[R.key[k]]).premultiply(C.fix).multiply(inv[k]).normalize();
      if (prev[k]) {
        if (prev[k].dot(p) < 0) p.set(-p.x, -p.y, -p.z, -p.w); // без скачка знака между кадрами
        move += prev[k].angleTo(p);
      }
      prev[k] = p.clone();
      Q.set([p.x, p.y, p.z, p.w].map((v) => Math.round(v * 32767)), (f * KEYS.length + ki) * 4);
    });
    act.push(move);
    // таз: сдвиг от исходного места в долях высоты таза (у каждого героя она своя)
    const hp = posOf(W[R.key.hips]).applyQuaternion(C.fix).sub(C.hip0).divideScalar(C.hipY);
    H.set([hp.x, hp.y, hp.z].map((v) => Math.round(Math.max(-3, Math.min(3, v)) * 10000)), f * 3);
  }
  if (loop) {
    // зацикливание: последние кадры плавно переходят в первые
    const B = Math.min(Math.round(FPS * 0.5), Math.floor(n / 4));
    const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
    for (let i = 0; i < B; i++) {
      const f = n - B + i;
      const k = (i + 1) / (B + 1);
      for (let ki = 0; ki < KEYS.length; ki++) {
        const o = (f * KEYS.length + ki) * 4;
        qa.set(Q[o] / 32767, Q[o + 1] / 32767, Q[o + 2] / 32767, Q[o + 3] / 32767);
        qb.set(Q[ki * 4] / 32767, Q[ki * 4 + 1] / 32767, Q[ki * 4 + 2] / 32767, Q[ki * 4 + 3] / 32767);
        qa.slerp(qb, k).normalize();
        Q.set([qa.x, qa.y, qa.z, qa.w].map((v) => Math.round(v * 32767)), o);
      }
      for (let c = 0; c < 3; c++) H[f * 3 + c] = Math.round(H[f * 3 + c] * (1 - k) + H[c] * k);
    }
  }
  out.clips[name] = { n, loop, q: b64(Q), hip: b64(H) };
  if (info) {
    // где в клипе движение: по секундам, средний поворот суставов за кадр
    const per = [];
    for (let s = 0; s * FPS < act.length; s++) per.push(Math.round((act.slice(s * FPS, (s + 1) * FPS).reduce((a, b) => a + b, 0) / FPS) * 100));
    console.log(`${name}: ${S.dur.toFixed(2)} с, в файл ${((n - 1) / FPS).toFixed(2)} с; движение по секундам: ${per.join(' ')}`);
  } else console.log(`${name}: ${((n - 1) / FPS).toFixed(2)} с, ${n} кадров${loop ? ', по кругу' : ''}`);
}
if (!info) {
  fs.writeFileSync(OUT, JSON.stringify(out));
  console.log(`→ ${path.relative(ROOT, OUT)} (${(fs.statSync(OUT).size / 1024).toFixed(0)} КБ), клипов: ${Object.keys(out.clips).length}`);
}
