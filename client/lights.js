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
import * as THREE from 'three';
import { surfaceU } from './surface.js';

const FADE = 5; // гаснет и разгорается за пятую долю секунды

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
  add(x, y, z, color, range, decay = 1.5, power = 0) {
    const s = { position: new THREE.Vector3(x, y, z), color: new THREE.Color(color), range, decay, power };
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
