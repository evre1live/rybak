// Свет фонарей, факелов и лампы в лавке — двумя «кочующими» источниками.
//
// Раньше у каждого фонаря был свой точечный источник, а герою в лобби светил ещё один направленный. Число источников
// зашито в шейдеры всей сцены: каждый считается в каждой точке кадра, даже когда фонарь днём «горит нулём». По замеру
// на Apple M4 шесть таких источников и подсветка стоили 1,5–2,3 мс кадра из шестнадцати — днём впустую.
// Выключать их на день нельзя: со сменой набора источников шейдеры всей сцены собираются заново (кадр в 0,7–0,85 с).
//
// Теперь источников всегда два. Они стоят у двух ближайших к камере горящих огней и переезжают, когда игрок уходит
// к другим: уезжающий гаснет, переезжает и разгорается на новом месте. Пятна света на настиле, дорожки на воде и
// горящие стёкла (nightfx.js) остаются у всех фонарей — издали разницы не видно, а вблизи свет настоящий.
// В лобби и в редакторе героя второй источник встаёт на место камеры и светит герою в лицо (прежняя «подсветка»).
//
// Свет лампы — в своей комнате (этап 58). Теней у «кочующих» источников нет (тень точечного источника — шесть лишних
// проходов сцены), и свет ламп лавки и домика проходил сквозь стены: вечером у лавки на настиле лежало тёплое пятно.
// Теперь у огня может быть комната (room): коробка по осям и до трёх проёмов — дверь (насколько она открыта) и окна.
// Точку снаружи комнаты лампа освещает, только если луч от лампы выходит из комнаты через проём: из двери и окна на
// настил ложится полоса света, а за стеной темно. Считается в шейдере каждого материала со светом (общий кусок
// three.js, lights_fragment_begin) — несколько действий на точку и только у источника, у которого есть комната.
// ?lampmask=0 — как прежде.
import * as THREE from 'three';
import { surfaceU } from './surface.js';

const FADE = 5; // гаснет и разгорается за пятую долю секунды

const ROOM_V = 8; // чисел vec4 на источник: коробка (2) и три проёма (по 2)
/** Комнаты двух источников — общие для всех материалов (не копируются: Float32Array three.js отдаёт как есть). */
export const lampRoomU = { value: new Float32Array(2 * ROOM_V * 4) };
const LAMPMASK = typeof location === 'undefined' || new URLSearchParams(location.search).get('lampmask') !== '0';
// Для источника k: [0] — нижний угол комнаты (w: 1 — комната есть), [1] — верхний; [2 + 2j], [3 + 2j] — углы проёма j
// (w: насколько он открыт, 0…1). Точка комнаты (с запасом 6 см — её стены изнутри) освещена; снаружи — по проёму, через
// который луч лампы выходит из коробки (кромка мягкая, 4 см).
const ROOM_GLSL = /* glsl */ `
#if NUM_POINT_LIGHTS > 0
uniform vec4 uLampRoom[ ${2 * ROOM_V} ];
float lampRoom( const in int k, const in vec3 vp, const in vec3 lp ) {
	int b = k * ${ROOM_V};
	vec4 a = uLampRoom[ b ];
	if ( a.w < 0.5 ) return 1.0;
	vec3 lo = a.xyz;
	vec3 hi = uLampRoom[ b + 1 ].xyz;
	vec3 P = ( vec4( vp, 0.0 ) * viewMatrix ).xyz + cameraPosition;
	vec3 q = min( P - lo, hi - P );
	if ( min( q.x, min( q.y, q.z ) ) > -0.06 ) return 1.0;
	vec3 L = ( vec4( lp, 0.0 ) * viewMatrix ).xyz + cameraPosition;
	vec3 d = P - L;
	vec3 t3 = mix( L - lo, hi - L, step( 0.0, d ) ) / max( abs( d ), vec3( 1e-5 ) );
	vec3 E = L + d * min( t3.x, min( t3.y, t3.z ) );
	float m = 0.0;
	for ( int j = 0; j < 3; j ++ ) {
		vec4 pa = uLampRoom[ b + 2 + j * 2 ];
		if ( pa.w <= 0.0 ) continue;
		vec3 r = min( E - pa.xyz, uLampRoom[ b + 3 + j * 2 ].xyz - E );
		m = max( m, pa.w * smoothstep( -0.04, 0.04, min( r.x, min( r.y, r.z ) ) ) );
	}
	return m;
}
#endif
`;
if (LAMPMASK) {
  const C = THREE.ShaderChunk;
  const at = 'getPointLightInfo( pointLight, geometryPosition, directLight );';
  if (C.lights_fragment_begin.includes(at) && !C.lights_fragment_begin.includes('lampRoom(')) {
    C.lights_fragment_begin = C.lights_fragment_begin.replace(at, at + '\n\t\tdirectLight.color *= lampRoom( UNROLLED_LOOP_INDEX, geometryPosition, pointLight.position );');
    C.lights_pars_begin += ROOM_GLSL;
    // у встроенных материалов униформы берутся из ShaderLib (копией на материал); массив в Float32Array не копируется
    for (const k of ['standard', 'physical', 'lambert', 'phong', 'toon']) if (THREE.ShaderLib[k]) THREE.ShaderLib[k].uniforms.uLampRoom = lampRoomU;
  }
}
/**
 * То же, что lampRoom в шейдере, — для проверок (test/light.test.js). R — комната огня: box — [x0, y0, z0, x1, y1, z1]
 * стен изнутри, holes — до трёх проёмов [{ box, open: () => 0…1 }] (без open — открыт всегда; планы — shopplan.js,
 * houseplan.js); L — где лампа, P — точка (в мире). Возвращает, какая доля света лампы до точки доходит.
 */
export function lampRoomAt(R, L, P) {
  const [x0, y0, z0, x1, y1, z1] = R.box;
  const lo = [x0, y0, z0];
  const hi = [x1, y1, z1];
  if (Math.min(P[0] - x0, P[1] - y0, P[2] - z0, x1 - P[0], y1 - P[1], z1 - P[2]) > -0.06) return 1;
  let t = Infinity;
  for (let i = 0; i < 3; i++) {
    const d = P[i] - L[i];
    t = Math.min(t, (d >= 0 ? hi[i] - L[i] : L[i] - lo[i]) / Math.max(Math.abs(d), 1e-5));
  }
  const E = [0, 1, 2].map((i) => L[i] + (P[i] - L[i]) * t);
  const ss = (a, b, v) => {
    const k = Math.max(0, Math.min(1, (v - a) / (b - a)));
    return k * k * (3 - 2 * k);
  };
  let m = 0;
  for (const h of R.holes.slice(0, 3)) {
    const open = h.open ? Math.max(0, Math.min(1, h.open())) : 1;
    if (open <= 0) continue;
    const q = h.box;
    const r = Math.min(E[0] - q[0], E[1] - q[1], E[2] - q[2], q[3] - E[0], q[4] - E[1], q[5] - E[2]);
    m = Math.max(m, open * ss(-0.04, 0.04, r));
  }
  return m;
}
/** Записать комнату огня s (или её отсутствие) в место источника k. */
function putRoom(k, s) {
  const a = lampRoomU.value;
  const o = k * ROOM_V * 4;
  a.fill(0, o, o + ROOM_V * 4);
  const R = LAMPMASK && s && s.room;
  if (!R) return;
  const b = R.box;
  a.set([b[0], b[1], b[2], 1, b[3], b[4], b[5], 0], o);
  R.holes.slice(0, 3).forEach((h, j) => {
    const q = h.box;
    const open = h.open ? Math.max(0, Math.min(1, h.open())) : 1;
    a.set([q[0], q[1], q[2], open, q[3], q[4], q[5], 0], o + 8 + j * 8);
  });
}

export class RoamLights {
  constructor(scene) {
    this.spots = [];
    this.lights = [0, 1].map(() => {
      const l = new THREE.PointLight('#ffc58a', 0, 14, 1.5);
      l.layers.enableAll(); // виден любому проходу, и зеркалу неба тоже (см. world.js, солнце)
      l.userData = { spot: null, k: 0, fill: false };
      scene.add(l);
      return l;
    });
    this._d = [];
  }
  /**
   * Огонь: где он, какого цвета, как далеко светит. Сила (power) ставится потом — по времени суток.
   * Возвращает запись: position можно двигать (готовая модель столба переносит фонарь).
   */
  add(x, y, z, color, range, decay = 1.5, power = 0, inRoom = null) {
    const s = { position: new THREE.Vector3(x, y, z), color: new THREE.Color(color), range, decay, power, room: inRoom };
    this.spots.push(s);
    return s;
  }
  /**
   * Каждый кадр. cam — где камера; fill — подсветка героя, 0…1 (лобби, редактор): второй источник встаёт к камере;
   * fillColor — её цвет.
   */
  update(cam, dt, fill = 0, fillColor = '#fff1dc') {
    const L = this.lights;
    // два ближайших горящих огня
    let a = null, b = null, da = Infinity, db = Infinity;
    const h0 = L[0].userData.spot;
    const h1 = L[1].userData.spot;
    for (const s of this.spots) {
      if (!(s.power > 0.02)) continue;
      // огонь, у которого источник уже стоит, держится, пока другой не станет ближе заметно (≈15 %): на равном
      // расстоянии от двух огней (у лавки, на рынке) свет не мигает туда-сюда от каждого шага и покачивания камеры
      const d = s.position.distanceToSquared(cam) * (s === h0 || s === h1 ? 0.72 : 1);
      if (d < da) {
        b = a;
        db = da;
        a = s;
        da = d;
      } else if (d < db) {
        b = s;
        db = d;
      }
    }
    // огни в мокром (surface.js): четыре ближних горящих — их дорожки видны в мокрых досках и лужах
    {
      const near = this._near || (this._near = []);
      near.length = 0;
      for (const s of this.spots) {
        if (!(s.power > 0.02)) continue;
        if (s.room && LAMPMASK) continue; // лампа в комнате: её дорожки в мокром настиле снаружи из-за стены не видно
        const d = s.position.distanceToSquared(cam);
        if (d > 60 * 60) continue;
        near.push([d, s]);
      }
      near.sort((x, y) => x[0] - y[0]);
      const P = surfaceU.uLampP.value;
      const C = surfaceU.uLampC.value;
      for (let i = 0; i < 4; i++) {
        const e = this.streakOff ? null : near[i]; // streakOff — для проверок
        if (e) {
          P[i].set(e[1].position.x, e[1].position.y, e[1].position.z, e[1].power * 0.12); // ночной фонарь (9) — дорожка ≈ 1
          C[i].copy(e[1].color);
        } else P[i].w = 0;
      }
    }
    const want = fill > 0.01 ? [a] : [a, b];
    const free = fill > 0.01 ? [L[0]] : [L[0], L[1]];
    // кто уже стоит у нужного огня — остаётся; остальным достаются свободные
    const left = want.filter(Boolean);
    for (const l of free) {
      const i = left.indexOf(l.userData.spot);
      l.userData.keep = i >= 0;
      if (i >= 0) left.splice(i, 1);
    }
    for (const l of free) if (!l.userData.keep) l.userData.next = left.shift() || null;
    const step = Math.min(1, dt * FADE);
    for (const l of free) {
      const u = l.userData;
      if (u.fill) {
        // вернулся с подсветки героя: гаснет и только потом встаёт к фонарю
        u.k = Math.max(0, u.k - step);
        l.intensity = (u.fillI || 0) * u.k;
        if (u.k <= 0) {
          u.fill = false;
          u.spot = null;
        }
        continue;
      }
      if (u.keep) u.k = Math.min(1, u.k + step);
      else {
        u.k = Math.max(0, u.k - step);
        if (u.k <= 0 || !u.spot) {
          u.spot = u.next;
          u.k = 0;
        }
      }
      const s = u.spot;
      if (s) {
        l.position.copy(s.position);
        l.color.copy(s.color);
        l.distance = s.range;
        l.decay = s.decay;
        l.intensity = s.power * u.k;
      } else l.intensity = 0;
      putRoom(L.indexOf(l), s); // свет лампы — в её комнате (этап 58); у фонаря на улице комнаты нет
    }
    if (fill > 0.01) {
      const l = L[1];
      const u = l.userData;
      if (!u.fill) {
        // сначала гаснет у фонаря
        u.k = Math.max(0, u.k - step);
        if (u.spot) l.intensity = u.spot.power * u.k;
        if (u.k <= 0) {
          u.fill = true;
          u.spot = null;
        }
      }
      if (u.fill) {
        putRoom(1, null); // подсветка героя светит отовсюду
        u.k = Math.min(1, u.k + step);
        u.fillI = fill;
        l.position.copy(cam);
        l.color.set(fillColor);
        l.distance = 0; // без спада: как направленный свет от камеры
        l.decay = 0;
        l.intensity = fill * u.k;
      }
    }
  }
  /** Для проверок: где стоят источники и как горят. */
  state() {
    return this.lights.map((l) => ({ x: +l.position.x.toFixed(2), z: +l.position.z.toFixed(2), i: +l.intensity.toFixed(2), fill: !!l.userData.fill }));
  }
}
