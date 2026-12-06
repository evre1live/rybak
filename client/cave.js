// Пещера за Большим каскадом в «Водопадной чаше» (этап 57): ход от мостков у подножия стены, зал прямо за водопадом,
// тихая заводь с огоньками кристаллов, сундучок с запиской и «окно» в стене — из него видно струю изнутри.
// Числа — loc/cascade.js (CAVE): по ним же считается, где стоять и куда забрасывать. Стены пещеры — поверхность одного
// «тела» (ход, зал, окно и чаша заводи), собранная кубиками (MarchingCubes) и обрезанная по склону: то, что вылезло бы
// из скалы наружу, не рисуется. Проёмы в самом склоне (вход и окно) не рисует шейдер земли (surface.js: uHole).
import * as THREE from 'three';
import { MarchingCubes } from 'three/addons/objects/MarchingCubes.js';
import { CAVE, groundH, caveFloorAt } from './terrain.js';
import { caveSd } from './caveplan.js';
export { caveSd };
import { patchSurface } from './surface.js';
import { itemModel } from './gear3d.js';
import { fbm2, clamp, rockGeo } from './util.js';
import { Batch, M } from './batch.js';

/** Проём входа и окна для шейдера земли: [x, y, z, rx, ry, rz]. */
export const caveHoles = () => CAVE.holes;

export class Cave {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'cave';
    this.mesh = this.buildShell();
    this.group.add(this.mesh);
    this.buildPool();
    this.buildCrystals();
    this.buildChest();
    this.buildMouth();
    scene.add(this.group);
    this.t = 0;
  }
  /** Стены: поверхность «тела» пещеры, обрезанная по склону (что торчит из скалы — не рисуем). */
  buildShell() {
    const N = 80;
    const side = 22;
    const cx = 0.5;
    const cy = 2.5;
    const cz = -97.0;
    const mc = new MarchingCubes(N, new THREE.MeshBasicMaterial(), false, false, 90000);
    mc.isolation = 80;
    const half = N / 2;
    for (let k = 0; k < N; k++)
      for (let j = 0; j < N; j++)
        for (let i = 0; i < N; i++) {
          const x = cx + ((i - half) / half) * (side / 2);
          const y = cy + ((j - half) / half) * (side / 2);
          const z = cz + ((k - half) / half) * (side / 2);
          mc.field[i + j * N + k * N * N] = 80 - clamp(caveSd(x, y, z), -2, 2) * 40;
        }
    mc.update();
    const src = mc.positionArray;
    const nrm = mc.normalArray;
    const pos = [];
    const nor = [];
    const col = [];
    const mat = [];
    const tex = [];
    const W = CAVE.window;
    const M0 = CAVE.path[0];
    const v = [0, 0, 0];
    const inRock = (x, y, z) => y < groundH(x, z) - 0.02;
    // «пробка» у проёмов: то, что вылезло из скалы прямо в проёме входа и окна, не рисуем — там видно наружу.
    // Остальное, даже если чуть торчит из склона, оставляем: снаружи изнанку стен не видно, а изнутри нет щелей.
    // пробка — то, что прямо перед проёмом (в его овале по x, y) и снаружи от середины склона
    const inPlug = (x, y, z) => CAVE.holes.some(([hx, hy, hz, rx, ry, rz]) => ((x - hx) / (rx + 0.35)) ** 2 + ((y - hy) / (ry + 0.35)) ** 2 < 1 && z > hz - rz);
    const base = new THREE.Color('#8b857a');
    const wet = new THREE.Color('#5f6b64');
    const c = new THREE.Color();
    for (let t = 0; t < mc.count; t += 3) {
      let open = 0;
      for (let k = 0; k < 3; k++) {
        const o = (t + k) * 3;
        const x = cx + src[o] * (side / 2);
        const y = cy + src[o + 1] * (side / 2);
        const z = cz + src[o + 2] * (side / 2);
        if (!inRock(x, y, z) && inPlug(x, y, z)) open++;
      }
      if (open === 3) continue;
      // обход вершин — обратный, нормали — внутрь пещеры: мы смотрим на стены изнутри, пол «смотрит» вверх (мох — на полу)
      for (const k of [0, 2, 1]) {
        const o = (t + k) * 3;
        v[0] = cx + src[o] * (side / 2);
        v[1] = cy + src[o + 1] * (side / 2);
        v[2] = cz + src[o + 2] * (side / 2);
        pos.push(v[0], v[1], v[2]);
        nor.push(-nrm[o], -nrm[o + 1], -nrm[o + 2]);
        // светлее у входа и у окна (туда попадает дневной свет), темнее в глубине; у воды — влажный тёмный камень
        const dOpen = Math.min(Math.hypot(v[0] - M0[0], v[2] - M0[1]), Math.hypot(v[0] - W.ox, v[1] - W.oy, v[2] - W.oz) * 0.8);
        const lit = 0.5 + 0.55 * Math.exp(-dOpen / 4.5);
        const dPool = Math.hypot(v[0] - CAVE.pool.x, v[2] - CAVE.pool.z);
        c.copy(base).lerp(wet, clamp(1.2 - (dPool - CAVE.pool.r) / 2.2, 0, 0.85) * (v[1] < CAVE.hall.y + 0.6 ? 1 : 0.4));
        const shade = lit * (0.85 + 0.15 * clamp((v[1] - CAVE.floor) / 5, 0, 1));
        col.push(c.r * shade, c.g * shade, c.b * shade);
        mat.push(2);
        // без мха: мох локации — яркая зелень джунглей, в полутьме пещеры она горела пятнами; «валун» (+2) — рисунок мягче
        tex.push(2, 2, (v[0] * 0.13 + v[2] * 0.07) % 1);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('aMat', new THREE.Float32BufferAttribute(mat, 1));
    g.setAttribute('aTex', new THREE.Float32BufferAttribute(tex, 3));
    g.computeBoundingSphere();
    mc.geometry.dispose();
    // Изнутри мы видим «изнанку» поверхности; солнце сюда не достаёт — немного своего света (кристаллы, отблеск воды)
    const m = patchSurface(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, emissive: '#1d2a2b', emissiveIntensity: 1 }));
    const mesh = new THREE.Mesh(g, m);
    mesh.name = 'cave-shell';
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    this.tris = pos.length / 9;
    return mesh;
  }
  /** Заводь: тёмная тихая вода (своя — вода чаши здесь под скалой), по ней — рябь. */
  buildPool() {
    const P = CAVE.pool;
    const geo = new THREE.CircleGeometry(P.r + 0.6, 40);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({ color: '#0d3337', roughness: 0.06, metalness: 0.1, emissive: '#06262a', emissiveIntensity: 1 });
    this.poolMat = mat;
    const m = new THREE.Mesh(geo, mat);
    m.position.set(P.x, -0.005, P.z); // поплавок — чуть выше: он стоит на высоте воды (waveH)
    m.name = 'cave-pool';
    this.group.add(m);
  }
  /** Кристаллы у заводи и на стенах: светятся бирюзой и сиреневым — от них в пещере не темно. */
  buildCrystals() {
    const geo = new THREE.OctahedronGeometry(0.5, 0);
    geo.scale(0.35, 1, 0.35);
    this.glow = [];
    // [x, z, размер, наклон, цвет]: у заводи и у стен зала; высота — пол в этой точке
    const spots = [
      [6.8, -101.2, 1.0, 0.25, '#57f2e0'], [7.2, -99.0, 0.75, -0.35, '#8b7bff'], [2.9, -102.1, 0.9, 0.35, '#57f2e0'],
      [6.0, -96.9, 0.7, -0.25, '#57f2e0'], [0.7, -101.9, 0.55, 0.15, '#8b7bff'], [-2.2, -97.2, 0.5, 0.4, '#57f2e0'],
      [4.1, -102.5, 0.6, -0.4, '#8b7bff'], [7.4, -100.2, 0.6, 0.6, '#57f2e0'], [1.8, -95.6, 0.55, -0.5, '#8b7bff'],
      [5.4, -102.2, 0.8, 0.1, '#57f2e0']
    ];
    // по цвету — один меш на все кристаллы (InstancedMesh): тридцать штук — два вызова отрисовки
    const _m = new THREE.Matrix4();
    const _q = new THREE.Quaternion();
    const _e = new THREE.Euler();
    const _p = new THREE.Vector3();
    const _s = new THREE.Vector3();
    for (const color of ['#57f2e0', '#8b7bff']) {
      const list = spots.filter((sp) => sp[4] === color);
      const mat = new THREE.MeshBasicMaterial({ color, toneMapped: false, transparent: true, opacity: 0.92 });
      const inst = new THREE.InstancedMesh(geo, mat, list.length * 3);
      let n = 0;
      for (const [x, z, s, tilt] of list)
        for (let k = 0; k < 3; k++) {
          const a = k * 2.1 + x;
          _p.set(x + Math.cos(a) * 0.22 * k * s, caveFloorAt(x, z) + s * 0.4 * (1 - k * 0.2), z + Math.sin(a) * 0.22 * k * s);
          _q.setFromEuler(_e.set(tilt + k * 0.3, a, tilt * 0.5 - k * 0.2));
          _s.setScalar(s * (1 - k * 0.25));
          inst.setMatrixAt(n++, _m.compose(_p, _q, _s));
        }
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      inst.name = 'cave-crystals';
      this.group.add(inst);
      this.glow.push(mat);
    }
  }
  /** Камень у западной стены зала, на нём сундучок и записка. */
  buildChest() {
    const C = CAVE.chest;
    const y = CAVE.hall.y;
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.6, 0), patchSurface(new THREE.MeshStandardMaterial({ color: '#7d776c', roughness: 0.95, emissive: '#1d2a2b' })));
    rock.geometry.setAttribute('aMat', new THREE.Float32BufferAttribute(new Array(rock.geometry.attributes.position.count).fill(2), 1));
    rock.geometry.setAttribute('aTex', new THREE.Float32BufferAttribute(new Array(rock.geometry.attributes.position.count * 3).fill(0), 3));
    rock.scale.set(1.15, 0.55, 0.95);
    rock.position.set(C.x, y + 0.12, C.z);
    rock.rotation.y = C.ry;
    this.group.add(rock);
    const chest = itemModel('chest');
    chest.rotation.set(0, C.ry, 0);
    chest.scale.setScalar(0.62);
    chest.position.set(C.x, y + 0.42 + 0.32 * 0.62, C.z);
    this.chest = chest;
    this.group.add(chest);
    // записка — сложенный листок, придавленный камешком
    const note = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.16), new THREE.MeshStandardMaterial({ color: '#efe3c2', roughness: 0.9, side: THREE.DoubleSide }));
    note.rotation.set(-Math.PI / 2, 0, C.ry + 0.5);
    note.position.set(C.x + Math.cos(C.ry) * 0.42, y + 0.47, C.z - Math.sin(C.ry) * 0.42);
    this.group.add(note);
    this.note = note;
  }
  /** Глыбы по краю входа: ровный край проёма в склоне прячется за камнями (как валуны мира — rockGeo). */
  buildMouth() {
    const [hx, hy, hz, rx, ry] = CAVE.holes[0];
    const B = new Batch();
    B.mat = 2;
    const geos = [rockGeo(11), rockGeo(23), rockGeo(37), rockGeo(51)];
    // по кругу проёма: сверху — крупнее (нависают), по бокам — помельче; середина камня — на самом краю проёма
    const ring = [[-1.0, 0.15, 0.62], [-0.85, 0.75, 0.55], [-0.45, 1.05, 0.7], [0.1, 1.15, 0.8], [0.6, 1.0, 0.66], [1.0, 0.45, 0.6], [1.08, -0.35, 0.5], [-1.05, -0.5, 0.48]];
    ring.forEach(([ox, oy, s], i) => {
      const x = hx + ox * rx;
      const y = hy + oy * ry;
      // вглубь — к склону: камень садится на его поверхность
      let z = hz + 1.2;
      while (z > hz - 1.5 && groundH(x, z) < y - s * 0.3) z -= 0.05;
      B.add(geos[i % geos.length], '#8b857a', M(x, y, z + s * 0.25, s * 1.25, s * 0.95, s, ox * 0.7, i * 1.9, oy * 0.4), { grad: [0.78, 1.05], soft: true });
    });
    const m = B.build();
    m.name = 'cave-mouth';
    this.group.add(m);
  }
  /** Сундучок открыт (нашли): крышку не показываем закрытой — чуть сдвинут и повёрнут. */
  setFound(found) {
    if (this.chest) this.chest.rotation.z = found ? 0.18 : 0;
  }
  /** camera — для того, чтобы издалека пещеру не рисовать (она за скалой: видна только вблизи, через проём). */
  update(dt, camera = null) {
    this.t += dt;
    if (camera) {
      const P = CAVE.hall;
      this.group.visible = Math.hypot(camera.position.x - P.x, camera.position.z - P.z) < 70;
    }
    // кристаллы «дышат» чуть вразнобой
    this.glow.forEach((m, i) => (m.opacity = 0.78 + 0.18 * Math.sin(this.t * 1.3 + i * 1.7)));
    if (this.poolMat) this.poolMat.emissiveIntensity = 0.9 + 0.2 * Math.sin(this.t * 0.8);
  }
}
