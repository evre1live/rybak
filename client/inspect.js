// «Витрина в 3D»: вещь из лавки (или из окна рынка) крупно перед глазами — её можно покрутить, рядом карточка
// с ценой и кнопкой «купить» (ui.js: панель inspect).
//
// Вещь рисуется отдельным проходом поверх готового кадра (своя сцена, свой свет, глубина с нуля): её не заслонит
// ни полка, ни стена, у которой стоит игрок, а мир за ней остаётся живым (на «высоком» — с размытием фона).
import * as THREE from 'three';
import { ITEMS } from '../shared/data.js';
import { BEASTS } from '../shared/beasts.js';
import { Batch, G, M } from './batch.js';
import { itemModel, buildRod } from './gear3d.js';
import { mountItemModel } from './gearmodels.js';
import { addEnvMat } from './env.js';
import { beastArt } from './ui.js';
import { BEAST_COL } from './shop.js';
import { cloudShadeOff } from './cloudsh.js';

const AUTO = 0.42; // сама поворачивается, рад/с, когда её не крутят
const ROD_PIVOT = 0.12; // удочку крутим вокруг точки над катушкодержателем

export class Inspect {
  /** renderer — рендерер игры (шейдеры вещи собираются им заранее, в фоне). */
  constructor(renderer = null) {
    this.renderer = renderer;
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(50, 1, 0.02, 30);
    // свет студии: сверху-слева — главный, сзади-справа — холодный контровой, снизу — тёплая подсветка
    this.scene.add(new THREE.HemisphereLight('#eaf1ff', '#4a3a2c', 1.15));
    const key = new THREE.DirectionalLight('#fff3e0', 2.7);
    key.position.set(-1.3, 1.7, 1.5);
    const rim = new THREE.DirectionalLight('#a9d4ff', 1.6);
    rim.position.set(1.7, 0.8, -1.4);
    const low = new THREE.DirectionalLight('#ffd9b0', 0.5);
    low.position.set(0.6, -1.2, 1.0);
    this.scene.add(key, rim, low);
    // тёмное пятно за вещью: мир за ней приглушён, вещь читается и без размытия фона (на «среднем» его нет)
    this.back = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.ShaderMaterial({
        uniforms: { uA: { value: 0 } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader:
          'uniform float uA; varying vec2 vUv; void main(){ float r = length(vUv - 0.5) * 2.0; gl_FragColor = vec4(0.02, 0.025, 0.035, uA * (1.0 - smoothstep(0.2, 1.0, r))); }',
        // в очереди непрозрачных и первым (renderOrder): своё смешение, без глубины — ложится под вещь
        transparent: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.SrcAlphaFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        blendSrcAlpha: THREE.ZeroFactor, // прозрачность холста не трогаем: иначе сквозь него проступит страница
        blendDstAlpha: THREE.OneFactor,
        depthWrite: false,
        depthTest: false
      })
    );
    this.back.renderOrder = -10;
    this.scene.add(this.back);
    this.pivot = new THREE.Group(); // где вещь в кадре
    this.tilt = new THREE.Group(); // наклон (удочка — наискосок)
    this.spin = new THREE.Group(); // поворот, которым её крутят
    this.inner = new THREE.Group(); // середина вещи — в начале координат
    this.pivot.add(this.tilt);
    this.tilt.add(this.spin);
    this.spin.add(this.inner);
    this.scene.add(this.pivot);
    this.on = false;
    this.id = null;
    this.obj = null;
    this.yaw = 0.5;
    this.pitch = 0.12;
    this.vyaw = 0;
    this.held = 0; // секунд с последнего касания: пока трогают — сама не крутится
    this.k = 0; // появление 0…1
    this.r0 = 0.5;
    this.fitT = 0;
  }
  /** Показать вещь id; p — профиль (на удочку ставим свою катушку и леску — «примерка»). */
  open(id, p) {
    this.clear();
    const it = ITEMS[id];
    if (!it) return;
    this.id = id;
    this.on = true;
    this.k = 0;
    this.yaw = 0.5;
    this.pitch = it.cat === 'rod' ? 0 : 0.12;
    this.held = 0;
    this.rod = it.cat === 'rod';
    let obj;
    if (this.rod) {
      const r = buildRod(id, (p && p.equip.reel) || 'reel1', (p && p.equip.line) || 'line1', -1);
      r.setBend(0);
      this.rodObj = r;
      obj = r.group;
    } else if (it.cat === 'beast') obj = jarModel(id);
    else {
      obj = itemModel(id);
      if (it.cat === 'reel') mountItemModel(obj, id);
    }
    obj.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = false;
        o.receiveShadow = false;
        o.frustumCulled = false;
      }
    });
    this.obj = obj;
    this.inner.add(obj);
    this.fit();
    this.fitT = 4; // готовые модели приходят не сразу — рамку пересчитываем ещё несколько секунд
    // У этой сцены свой свет — шейдеры вещи для неё свои. Собираем их в фоне и показываем вещь, когда готовы:
    // иначе первый показ — рывок (сборка посреди кадра).
    this.ready = false;
    const tok = (this.tok = (this.tok || 0) + 1);
    const ok = () => tok === this.tok && (this.ready = true);
    const r = this.renderer;
    if (r && r.compileAsync) {
      r.compileAsync(this.scene, this.cam).then(ok, ok);
      setTimeout(ok, 1500);
    } else ok();
  }
  /** Середина вещи — в начало координат, размер — к радиусу 1 (кроме удочки: она в настоящую величину). */
  fit() {
    const o = this.obj;
    if (!o) return;
    if (this.rod) {
      o.position.set(0, -ROD_PIVOT, 0);
      return;
    }
    o.position.set(0, 0, 0);
    o.updateMatrixWorld(true);
    // рамка в осях вещи: inner и выше не в счёт
    const inv = new THREE.Matrix4().copy(this.inner.matrixWorld).invert();
    const bb = new THREE.Box3();
    const rel = new THREE.Matrix4();
    o.traverse((m) => {
      if (!m.isMesh) return;
      for (let q = m; q && q !== this.inner; q = q.parent) if (!q.visible) return; // спрятанная заготовка (пришла модель) — не в счёт
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      bb.union(m.geometry.boundingBox.clone().applyMatrix4(rel.multiplyMatrices(inv, m.matrixWorld)));
    });
    if (bb.isEmpty()) return;
    const c = bb.getCenter(new THREE.Vector3());
    o.position.copy(c).multiplyScalar(-1);
    this.r0 = Math.max(0.05, bb.getSize(new THREE.Vector3()).length() / 2);
  }
  clear() {
    if (this.obj) {
      this.obj.traverse((o) => {
        o.userData.gone = true;
        if (o.isMesh && o.geometry && !o.geometry.userData.shared) o.geometry.dispose();
      });
      if (this.rodObj) this.rodObj.gone = true;
      this.inner.remove(this.obj);
    }
    this.obj = null;
    this.rodObj = null;
  }
  close() {
    this.clear();
    this.on = false;
    this.id = null;
  }
  /** Потянули мышью или пальцем: dx, dy — в точках экрана. */
  drag(dx, dy) {
    this.yaw += dx * 0.011;
    this.pitch = Math.max(-0.9, Math.min(0.9, this.pitch + dy * 0.008));
    this.vyaw = dx * 0.011;
    this.held = 0;
  }
  /** Каждый кадр: main — камера игры (её угол обзора), w×h — размер кадра. */
  step(dt, main, w, h) {
    if (!this.on) return;
    if (this.ready) this.k = Math.min(1, this.k + dt * 3.2);
    this.held += dt;
    if (this.fitT > 0 && (this.fitT -= dt) % 0.25 < dt) this.fit();
    // отпустили — ещё чуть крутится по инерции, потом снова медленно сама
    this.vyaw *= Math.exp(-dt * 4);
    this.yaw += this.held > 0.05 ? this.vyaw * 0.5 + (this.held > 1.6 ? AUTO * dt * Math.min(1, (this.held - 1.6) / 1.2) : 0) : 0;
    const asp = w / Math.max(1, h);
    const cam = this.cam;
    cam.fov = main.fov;
    cam.aspect = asp;
    cam.updateProjectionMatrix();
    const port = asp < 1.05;
    const th = Math.tan((cam.fov * Math.PI) / 360);
    const d = this.rod ? (port ? 1.7 : 1.0) : 0.8;
    const hh = d * th;
    const hw = hh * asp;
    // слева от карточки (на телефоне стоя — над ней); появляется, чуть всплывая
    const nx = port ? 0 : -0.33;
    const ny = (port ? 0.36 : 0.03) - (1 - this.k) * 0.06;
    this.pivot.position.set(nx * hw, ny * hh, -d);
    const bd = d * 1.6; // пятно — позади вещи
    this.back.position.set(nx * hw * 1.6, ny * hh * 1.6, -bd);
    this.back.scale.setScalar(bd * th * (port ? 1.7 : 2.3));
    this.back.material.uniforms.uA.value = 0.72 * this.k;
    if (this.rod) {
      this.pivot.scale.setScalar(0.94 + 0.06 * this.k);
      this.tilt.rotation.set(0.25 + this.pitch * 0.5, 0, -0.98);
      this.spin.rotation.set(0, this.yaw, 0);
    } else {
      const R = port ? Math.min(0.8 * hw, 0.42 * hh) : Math.min(0.78 * hh, 0.42 * hw);
      this.pivot.scale.setScalar((R / this.r0) * (0.88 + 0.12 * this.k));
      this.tilt.rotation.set(this.pitch, 0, 0);
      this.spin.rotation.set(0, this.yaw, 0);
    }
  }
  /** Поверх готового кадра — своим проходом, с чистой глубиной. */
  draw(renderer) {
    if (!this.on || !this.obj || !this.ready) return;
    const ac = renderer.autoClear;
    const ex = renderer.toneMappingExposure;
    renderer.autoClear = false;
    renderer.setRenderTarget(null);
    renderer.clearDepth();
    renderer.toneMappingExposure = 1;
    const cs = cloudShadeOff(); // вещь — у начала координат своей сцены: тени облаков мира (cloudsh.js) ей не к месту
    renderer.render(this.scene, this.cam);
    cs();
    renderer.autoClear = ac;
    renderer.toneMappingExposure = ex;
  }
  state() {
    if (!this.on) return null;
    let meshes = 0;
    let model = false;
    if (this.obj)
      this.obj.traverse((o) => {
        if (o.isMesh && o.visible) meshes++;
        if (o.userData.model || o.name === 'reel-model') model = true;
      });
    return { id: this.id, meshes, model, r0: +this.r0.toFixed(3), k: +this.k.toFixed(2) };
  }
}

/** Банка с зельем для чудища: стекло, светящееся зелье, крышка, наклейка с картинкой чудища. */
function jarModel(id) {
  const it = ITEMS[id];
  const col = BEAST_COL[it.beast] || '#c084fc';
  const g = new THREE.Group();
  const B = new Batch();
  B.add(G.cyl(20), '#3a3f47', M(0, 0.53, 0, 0.62, 0.1, 0.62));
  B.add(G.cyl(20), '#c9a24a', M(0, 0.48, 0, 0.61, 0.03, 0.61));
  g.add(B.build());
  const liq = new THREE.Mesh(
    new THREE.CylinderGeometry(0.27, 0.27, 0.66, 24),
    new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.65, roughness: 0.3 })
  );
  liq.position.y = -0.1;
  g.add(liq);
  const gm = new THREE.MeshStandardMaterial({ color: '#e8f6fa', transparent: true, opacity: 0.22, roughness: 0.04, depthWrite: false });
  addEnvMat(gm, 1.4);
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.94, 28, 1, true), gm);
  glass.renderOrder = 2;
  g.add(glass);
  // наклейка: картинка чудища и имя
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 300;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const name = (BEASTS[it.beast] && BEASTS[it.beast].name) || it.name;
  const paint = (img) => {
    const x = c.getContext('2d');
    x.fillStyle = '#f6ecd2';
    x.fillRect(0, 0, 256, 300);
    if (img) {
      const k = Math.max(256 / img.width, 210 / img.height);
      x.drawImage(img, (256 - img.width * k) / 2, 0, img.width * k, img.height * k);
    } else {
      x.fillStyle = col;
      x.fillRect(0, 0, 256, 210);
    }
    x.fillStyle = '#2a1d10';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.font = 'italic 800 34px "Fira Sans Condensed", "Arial Narrow", sans-serif';
    x.fillText(name.toUpperCase(), 128, 255, 240);
    tex.needsUpdate = true;
  };
  paint(null);
  const url = beastArt(it.beast);
  if (url) {
    const im = new Image();
    im.onload = () => paint(im);
    im.src = url;
  }
  const lab = new THREE.Mesh(
    new THREE.CylinderGeometry(0.305, 0.305, 0.42, 24, 1, true, -0.75, 1.5),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 })
  );
  lab.position.y = -0.06;
  g.add(lab);
  return g;
}
