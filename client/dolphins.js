// Дельфины: две стаи ходят по открытому морю замкнутой дорогой — вдоль внешнего края моря и обратно ближе к бухте.
// Место стаи считается из общих часов комнаты, так что все игроки видят дельфинов в одной и той же точке.
// На всё — один вызов отрисовки: семь копий одной геометрии, хвостом машет шейдер.
import * as THREE from 'three';
import { DOLPHIN_WAY } from './terrain.js';
import { loadModel, fitModelGeometry } from './models.js';

/** Дорога стай: замкнутая петля по глубокой воде — у каждой локации своя (loc/<id>.js). */
export { DOLPHIN_WAY };
export const DOLPHIN_SPEED = 5.6; // м/с
/** Стаи: сколько в ней дельфинов и где она на петле в нулевой момент (доля круга). */
export const PODS = [{ n: 4, at: 0 }, { n: 3, at: 0.52 }];
export const DOLPHINS = PODS.reduce((s, p) => s + p.n, 0);
const HOP = 17; // через столько метров пути дельфин показывается из воды
const SHOW = 0.46; // какую долю этого пути он над водой или у самой поверхности
const DEEP = -1.0; // на такой глубине идёт между выходами
const SEEN = 420; // дальше от камеры стаю не считаем и не рисуем
const SPLASH_FAR = 140; // дальше брызг и кругов от дельфинов не видно — не рисуем

// Петля — гладкая кривая через точки; заранее режем её на короткие отрезки и помним длину пути до каждого.
const STEPS = 14;
const pts = [];
{
  const n = DOLPHIN_WAY.length;
  const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  for (let i = 0; i < n; i++) {
    const [a, b, c, d] = [-1, 0, 1, 2].map((k) => DOLPHIN_WAY[(i + k + n) % n]);
    for (let j = 0; j < STEPS; j++) pts.push([cr(a[0], b[0], c[0], d[0], j / STEPS), cr(a[1], b[1], c[1], d[1], j / STEPS)]);
  }
}
const acc = [0];
for (let i = 0; i < pts.length; i++) {
  const a = pts[i], b = pts[(i + 1) % pts.length];
  acc.push(acc[i] + Math.hypot(b[0] - a[0], b[1] - a[1]));
}
/** Длина петли, м. */
export const WAY_LEN = acc[pts.length];
/** Точка дороги на пути s метров от начала и куда там плыть: { x, z, dx, dz }. */
export function wayAt(s, out = {}) {
  s = ((s % WAY_LEN) + WAY_LEN) % WAY_LEN;
  let lo = 0, hi = pts.length;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (acc[mid] <= s) lo = mid;
    else hi = mid;
  }
  const a = pts[lo], b = pts[(lo + 1) % pts.length];
  const len = acc[lo + 1] - acc[lo] || 1;
  const k = (s - acc[lo]) / len;
  out.x = a[0] + (b[0] - a[0]) * k;
  out.z = a[1] + (b[1] - a[1]) * k;
  out.dx = (b[0] - a[0]) / len;
  out.dz = (b[1] - a[1]) / len;
  return out;
}
/** Где стая в момент T общих часов: путь по петле в метрах. */
export const podS = (pod, T) => (pod.at * WAY_LEN + T * DOLPHIN_SPEED) % WAY_LEN;

const hash = (a, b) => {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/** Геометрия дельфина: нос смотрит в +Z, спина вверх; длина два с половиной метра. */
function dolphinGeometry() {
  const back = new THREE.Color('#45658a'), belly = new THREE.Color('#e9f2f6'), fin = new THREE.Color('#3b5878');
  // сечения от кончика клюва к хвосту: [z, полувысота, полуширина, сдвиг середины по высоте]
  const ST = [
    [1.25, 0.018, 0.018, -0.03], [1.1, 0.055, 0.06, -0.03], [0.97, 0.075, 0.082, -0.02], [0.9, 0.165, 0.14, 0.02], [0.7, 0.25, 0.21, 0.03],
    [0.35, 0.31, 0.25, 0.03], [0, 0.31, 0.24, 0.02], [-0.4, 0.25, 0.18, 0], [-0.75, 0.16, 0.1, 0], [-1.0, 0.09, 0.052, 0], [-1.16, 0.05, 0.034, 0]
  ];
  const SEG = 10;
  const pos = [], col = [], idx = [];
  const c = new THREE.Color();
  for (const [z, ry, rx, yc] of ST) {
    for (let j = 0; j < SEG; j++) {
      const a = (j / SEG) * Math.PI * 2;
      const up = Math.cos(a);
      pos.push(Math.sin(a) * rx, yc + up * ry, z);
      // спина тёмная, брюхо светлое, граница по бокам мягкая
      c.copy(belly).lerp(back, THREE.MathUtils.smoothstep(up, -0.45, 0.15));
      col.push(c.r, c.g, c.b);
    }
  }
  for (let i = 0; i < ST.length - 1; i++) {
    for (let j = 0; j < SEG; j++) {
      const a = i * SEG + j, b = i * SEG + ((j + 1) % SEG), d = a + SEG, e = b + SEG;
      idx.push(a, d, b, b, d, e);
    }
  }
  const body = new THREE.BufferGeometry();
  body.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  body.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  body.setIndex(idx);
  body.computeVertexNormals();
  const flat = body.toNonIndexed();
  const P = Array.from(flat.attributes.position.array), N = Array.from(flat.attributes.normal.array), C = Array.from(flat.attributes.color.array);
  // плавники — плоские треугольники (материал двусторонний): спинной, два грудных и хвост
  const tri = (a, b, d, color = fin) => {
    const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b), vd = new THREE.Vector3(...d);
    const n = vb.clone().sub(va).cross(vd.clone().sub(va)).normalize();
    for (const v of [va, vb, vd]) {
      P.push(v.x, v.y, v.z);
      N.push(n.x, n.y, n.z);
      C.push(color.r, color.g, color.b);
    }
  };
  // спинной: клин со скосом назад, у основания толще
  const T = [0, 0.64, -0.36];
  tri([-0.04, 0.3, 0.16], [-0.02, 0.29, -0.26], T);
  tri([0.04, 0.3, 0.16], T, [0.02, 0.29, -0.26]);
  tri([-0.04, 0.3, 0.16], T, [0.04, 0.3, 0.16]);
  tri([-0.02, 0.29, -0.26], [0.02, 0.29, -0.26], T);
  for (const s of [-1, 1]) {
    tri([s * 0.19, -0.13, 0.56], [s * 0.2, -0.16, 0.3], [s * 0.52, -0.36, 0.16]);
    // лопасть хвоста: лежит плашмя
    tri([0, 0.0, -1.06], [s * 0.44, 0.0, -1.4], [0, 0.0, -1.27]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  return g;
}

/**
 * Дельфины в сцене. update(dt, t, T, camera, waveH, fx) двигает стаи; onLeap(x, z, сила) — дельфин ушёл в воду
 * после прыжка (звук ставит игра).
 */
// глубоко ли здесь для дельфинов (по рельефу лодки; не знаем рельефа — считаем, что глубоко)
const deepFor = (bow, x, z) => !bow || !bow.ground || bow.ground(x, z) < -4;

export function buildDolphins(scene) {
  const geo = dolphinGeometry();
  // этап 46: ещё два дельфина — те, что идут у носа лодки игрока в открытом море
  const ESC = 2;
  const beat = new THREE.InstancedBufferAttribute(new Float32Array(DOLPHINS + ESC), 1);
  geo.setAttribute('aBeat', beat);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aBeat;')
      // хвост ходит вверх-вниз: чем ближе к лопастям, тем сильнее; голова чуть кивает в противоход
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n{ float k = clamp((0.25 - transformed.z) / 1.6, 0.0, 1.0); transformed.y += aBeat * (k * k * 0.34 - 0.03 * clamp(transformed.z, 0.0, 1.0)); }');
  };
  mat.customProgramCacheKey = () => 'dolphin1';
  const mesh = new THREE.InstancedMesh(geo, mat, DOLPHINS + ESC);
  // готовая модель (Tripo) встаёт на место заготовки, как только загрузится: хвост машет тем же шейдером
  const fit = { ready: Math.abs(DOLPHIN_WAY[0][0]) > 5000 }; // на озере дельфинов нет (их дорога далеко за краем)
  geo.computeBoundingBox();
  const box = geo.boundingBox.clone();
  if (!fit.ready)
    loadModel('fauna-delfin').then(
      (tpl) => {
        const m = fitModelGeometry(tpl, box);
        if (m) {
          m.geometry.setAttribute('aBeat', beat);
          m.material.onBeforeCompile = mat.onBeforeCompile;
          m.material.customProgramCacheKey = () => 'dolphin2';
          mesh.geometry = m.geometry;
          mesh.material = m.material;
          mesh.userData.model = 'fauna-delfin';
        }
        fit.ready = true;
      },
      () => (fit.ready = true)
    );
  mesh.frustumCulled = false; // стаи ходят по всему морю
  mesh.name = 'dolphins';
  mesh.layers.set(1); // в отражении воды их нет
  scene.add(mesh);
  const hide = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < DOLPHINS + ESC; i++) mesh.setMatrixAt(i, hide);
  const es = { on: false, next: 0, up: [false, false], gone: [false, false], rides: 0, pass: null }; // проход пары дельфинов мимо лодки (escort)
  // у каждого своё место в стае (позади вожака и сбоку), свой размер и свой сдвиг выхода из воды
  const list = [];
  PODS.forEach((pod, p) => {
    for (let j = 0; j < pod.n; j++) {
      list.push({ pod, p, j, back: j * 3.3 + (j % 2) * 0.8, side: j ? (j % 2 ? 1 : -1) * (1.5 + j * 0.55) : 0, shift: hash(p + 3, j + 11) * HOP, size: 1.0 + hash(p + 5, j) * 0.3, up: false, x: 0, z: 0 });
    }
  });
  const o = new THREE.Object3D();
  o.rotation.order = 'YXZ';
  const w = {}, P = {};
  const st = { leaps: 0, shown: 0 };
  /** Где дельфин d в момент T: место, высота над спокойной водой, наклон пути, прыжок ли это и какая часть дуги пройдена. */
  const pose = (d, T, out = {}) => {
    const s = podS(d.pod, T) - d.back;
    wayAt(s, w);
    out.x = w.x - w.dz * d.side;
    out.z = w.z + w.dx * d.side;
    out.dx = w.dx;
    out.dz = w.dz;
    // выход из воды: раз в HOP метров пути; каждый четвёртый-пятый выход — прыжок целиком
    const run = s + d.shift;
    const n = Math.floor(run / HOP);
    const u = run / HOP - n;
    out.leap = hash(n * 7 + d.p * 131, d.j) < 0.23;
    const H = out.leap ? 2.5 : 1.12;
    const q = (u - (1 - SHOW) / 2) / SHOW; // 0…1 — пока идёт дуга
    out.q = q;
    out.y = DEEP;
    out.slope = 0;
    if (q > 0 && q < 1) {
      out.y = DEEP + H * Math.sin(Math.PI * q);
      out.slope = (H * Math.PI * Math.cos(Math.PI * q)) / (SHOW * HOP);
    }
    return out;
  };
  return {
    get ready() {
      return fit.ready;
    },
    mesh,
    onLeap: null,
    /** Для проверок: где стаи, сколько дельфинов сейчас считается и сколько было прыжков. */
    state: (T) => ({ n: DOLPHINS, shown: st.shown, leaps: st.leaps, pods: PODS.map((pod) => { const q = wayAt(podS(pod, T)); return { x: q.x, z: q.z }; }), escort: es.on, rides: es.rides }),
    /** Для проверок и снимков: дельфины у носа — сейчас (true), не появляться (false), как обычно (null). */
    escortDemo: null,
    /** Для проверок: поза дельфина i в момент T. */
    poseAt: (i, T) => pose(list[i], T, {}),
    update(dt, t, T, camera, waveH, fx, bow = null) {
      st.shown = 0;
      this.escort(dt, t, T, waveH, fx, bow);
      list.forEach((d, i) => {
        pose(d, T, P);
        const { x, z } = P;
        const far = Math.hypot(x - camera.position.x, z - camera.position.z);
        if (far > SEEN) {
          mesh.setMatrixAt(i, hide);
          d.up = false;
          return;
        }
        st.shown++;
        // под самой лодкой не выныривают: рядом с камерой дуга прижимается к глубине
        const near = Math.min(1, Math.max(0, (far - 4.5) / 5));
        P.y = DEEP + (P.y - DEEP) * near;
        P.slope *= near;
        const up = P.y > 0.05;
        if (up !== d.up) {
          d.up = up;
          // нос рвёт воду на выходе и поднимает брызги на входе
          const nx = x + P.dx * 0.9, nz = z + P.dz * 0.9;
          // брызги — только там, где их видно: запас капель и кругов общий с поплавком и рыбой
          if (fx && far < SPLASH_FAR) {
            if (P.leap) fx.splash(nx, nz, up ? 0.55 : 1.15);
            else if (far < 60) fx.splash(nx, nz, up ? 0.2 : 0.28);
            else fx.ripple(nx, nz, up ? 0.9 : 1.2, 1.2);
          }
          if (!up && P.leap) {
            st.leaps++;
            if (this.onLeap) this.onLeap(nx, nz, 1);
          }
        }
        o.position.set(x, P.y * d.size + waveH(x, z, t), z);
        o.rotation.set(-Math.atan(P.slope), Math.atan2(P.dx, P.dz), 0);
        o.scale.setScalar(d.size);
        o.updateMatrix();
        mesh.setMatrixAt(i, o.matrix);
        beat.setX(i, Math.sin(T * 8.5 + i * 1.9));
      });
      mesh.instanceMatrix.needsUpdate = true;
      beat.needsUpdate = true;
    },
    /**
     * Этап 46: лодка игрока идёт быстро по глубокой воде — раз в 5–10 минут неподалёку проходят два дельфина. Они
     * плывут своим путём (по воде, а не за лодкой): появляются впереди сбоку, идут почти параллельно чуть медленнее
     * лодки, выныривая по очереди, — лодка их обгоняет, и они остаются позади. К борту ближе пяти метров не подходят.
     * Путь их — по глубокой воде: впереди мель или берег — уходят под воду и больше не выныривают.
     * bow: { x, z, yaw, v, deep, ground(x, z) } — лодка игрока (или null). escortDemo: true — пустить их сейчас, false — никогда.
     */
    escort(dt, t, T, waveH, fx, bow) {
      const fast = !!bow && bow.v > 4.5 && bow.deep;
      const demo = this.escortDemo;
      if (!es.pass && bow && demo !== false && (demo === true || (fast && T >= es.next))) {
        const sn = Math.sin(bow.yaw), cs = Math.cos(bow.yaw);
        const side = hash(Math.floor(T), 5) < 0.5 ? -1 : 1;
        const off = 7 + hash(Math.floor(T), 9) * 3; // в стороне от курса
        const turn = (hash(Math.floor(T), 13) - 0.5) * 0.2 - side * 0.04; // чуть сходятся с курсом лодки
        const fx0 = -sn, fz0 = -cs; // вперёд по носу
        const P = {
          x: bow.x + fx0 * 26 + cs * side * off,
          z: bow.z + fz0 * 26 - sn * side * off,
          dx: fx0 * Math.cos(turn) - fz0 * Math.sin(turn),
          dz: fx0 * Math.sin(turn) + fz0 * Math.cos(turn),
          v: Math.min(7.5, Math.max(4, bow.v * 0.78)),
          t0: T,
          ph: hash(Math.floor(T), 17) * 6,
          dive: false
        };
        // появляются только над глубиной; нет её — попробуют через полминуты
        if (deepFor(bow, P.x, P.z) && deepFor(bow, P.x + P.dx * 30, P.z + P.dz * 30)) {
          es.pass = P;
          es.gone[0] = es.gone[1] = false;
          es.rides++;
          if (demo === true) this.escortDemo = null; // для проверок: один проход
        } else es.next = T + 30;
      }
      const P = es.pass;
      if (P) {
        P.x += P.dx * P.v * dt;
        P.z += P.dz * P.v * dt;
        if (bow) {
          // к борту ближе пяти метров не подходят: уходят в сторону
          const rx = P.x - bow.x, rz = P.z - bow.z;
          const d = Math.hypot(rx, rz);
          if (d < 5 && d > 1e-3) {
            P.x += (rx / d) * (5 - d) * Math.min(1, dt * 3);
            P.z += (rz / d) * (5 - d) * Math.min(1, dt * 3);
          }
        }
        // впереди (метров через восемь) мель или берег — уходят на глубину
        if (!P.dive && !deepFor(bow, P.x + P.dx * 8, P.z + P.dz * 8)) P.dive = true;
        // проход кончился: лодка ушла далеко вперёд (или пропала), а они — под водой
        const far = !bow || Math.hypot(P.x - bow.x, P.z - bow.z) > 60;
        if ((far || P.dive || T - P.t0 > 75 || demo === false) && !es.up[0] && !es.up[1]) {
          es.pass = null;
          es.next = T + 300 + hash(Math.floor(T), 7) * 300;
        }
      }
      es.on = !!es.pass;
      for (let e = 0; e < ESC; e++) {
        const i = DOLPHINS + e;
        if (!es.pass) {
          mesh.setMatrixAt(i, hide);
          es.up[e] = false;
          continue;
        }
        // пара: второй — в полутора метрах сбоку и на два метра позади
        const x = P.x - P.dx * e * 2.1 + P.dz * (e ? 1.5 : 0);
        const z = P.z - P.dz * e * 2.1 - P.dx * (e ? 1.5 : 0);
        // выныривают по очереди: дуга раз в три секунды, между ними — под водой
        const ph = (T - P.t0) * 2.1 + P.ph + e * 2.4;
        // ушли на глубину: начатый прыжок доводят, нового нет
        if (P.dive && Math.sin(ph) <= 0) es.gone[e] = true;
        const arc = es.gone[e] ? 0 : Math.max(0, Math.sin(ph));
        const y = DEEP * 0.7 + (0.5 - DEEP * 0.7) * arc;
        const slope = Math.cos(ph) * 0.4 * (arc > 0 ? 1 : 0);
        const up = y > 0.05;
        if (up !== es.up[e]) {
          es.up[e] = up;
          if (fx) fx.splash(x + P.dx * 0.9, z + P.dz * 0.9, up ? 0.22 : 0.3);
        }
        o.position.set(x, y + waveH(x, z, t), z);
        o.rotation.set(-Math.atan(slope), Math.atan2(P.dx, P.dz), 0);
        o.scale.setScalar(1.05);
        o.updateMatrix();
        mesh.setMatrixAt(i, o.matrix);
        beat.setX(i, Math.sin(T * 9.5 + e * 2.1));
      }
    }
  };
}
