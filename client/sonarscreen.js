// Экран эхолота в своей лодке (этап 50б): у кого куплен эхолот, у того на кронштейне у руля — маленький экран.
// По нему бежит дно под лодкой (глубина каждую шестую долю секунды), над ним — дуги рыбы, когда лодка над косяком,
// в углу — глубина цифрами. Картинка — холст; материал как у вывесок в лавке (новых шейдеров нет).
import * as THREE from 'three';
import { Batch, G, M, BATCH_MAT } from './batch.js';

const W = 256;
const H = 160;
const N = 72; // сколько замеров дна на экране

export class SonarScreen {
  constructor() {
    const g = (this.group = new THREE.Group());
    g.name = 'sonar-screen';
    const B = new Batch();
    B.add(G.box(), '#1c2026', M(0, 0, -0.012, 0.25, 0.17, 0.04), { mat: 2 });
    B.add(G.cyl(8), '#2a2f36', M(0, -0.13, -0.02, 0.025, 0.12, 0.025), { mat: 2 });
    B.add(G.box(), '#2a2f36', M(0, -0.19, -0.02, 0.09, 0.02, 0.07), { mat: 2 });
    g.add(B.build(BATCH_MAT, true));
    const cv = (this.cv = document.createElement('canvas'));
    cv.width = W;
    cv.height = H;
    this.tex = new THREE.CanvasTexture(cv);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.MeshStandardMaterial({ map: this.tex, emissiveMap: this.tex, emissive: '#ffffff', emissiveIntensity: 1, roughness: 0.82, metalness: 0 });
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.1375), m);
    scr.position.z = 0.009;
    g.add(scr);
    this.depth = new Float32Array(N).fill(-1);
    this.fish = []; // { x — где на экране (0…N), d — глубина, s — размер }
    this.at = 0;
    this.max = 10;
    this.draw();
  }
  /**
   * Новый замер (раз в 1/6 с, пока лодка своя и эхолот куплен): d — глубина под лодкой, м; school — 0…1, насколько
   * близко косяк (над ним — дуги рыбы); moving — лодка идёт (экран бежит быстрее).
   */
  push(d, school, rnd = Math.random) {
    if (this.depth[N - 1] < 0) this.depth.fill(Math.max(0, d)); // только включили — дно уже во всю ширину
    this.depth.copyWithin(0, 1);
    this.depth[N - 1] = Math.max(0, d);
    for (const f of this.fish) f.x -= 1;
    this.fish = this.fish.filter((f) => f.x > -4);
    if (d > 1.2 && rnd() < 0.08 + school * 0.6) {
      const n = school > 0.3 ? 1 + Math.floor(rnd() * 3) : 1;
      for (let i = 0; i < n; i++) this.fish.push({ x: N - 1 - i * 2, d: d * (0.25 + rnd() * 0.6), s: school > 0.3 ? 1 + rnd() : 0.6 + rnd() * 0.5 });
    }
    const top = Math.max(...this.depth);
    this.max += (Math.max(4, Math.ceil((top * 1.25) / 5) * 5) - this.max) * 0.3;
    this.draw();
  }
  draw() {
    const g = this.cv.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, '#06243f');
    gr.addColorStop(1, '#0a1530');
    g.fillStyle = gr;
    g.fillRect(0, 0, W, H);
    const y0 = 22;
    const sy = (d) => y0 + (d / this.max) * (H - y0 - 6);
    const sx = (i) => (i / (N - 1)) * (W - 30);
    // сетка глубин
    g.strokeStyle = 'rgba(120,180,255,0.18)';
    g.lineWidth = 1;
    g.fillStyle = 'rgba(160,210,255,0.7)';
    g.font = '600 11px "Onest", sans-serif';
    g.textAlign = 'left';
    for (let k = 1; k <= 3; k++) {
      const d = (this.max * k) / 4;
      const y = sy(d);
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(W - 30, y);
      g.stroke();
      g.fillText(d.toFixed(0), W - 26, y + 4);
    }
    // дно: жёлто-бурая полоса с тёмной толщей ниже
    g.beginPath();
    let started = false;
    for (let i = 0; i < N; i++) {
      if (this.depth[i] < 0) continue;
      const x = sx(i);
      const y = sy(this.depth[i]);
      if (!started) {
        g.moveTo(x, H);
        g.lineTo(x, y);
        started = true;
      } else g.lineTo(x, y);
    }
    if (started) {
      g.lineTo(sx(N - 1), H);
      g.closePath();
      const bg = g.createLinearGradient(0, y0, 0, H);
      bg.addColorStop(0, '#f2c14e');
      bg.addColorStop(0.25, '#b0602a');
      bg.addColorStop(1, '#3a1c10');
      g.fillStyle = bg;
      g.fill();
    }
    // рыба — дуги
    for (const f of this.fish) {
      const x = sx(f.x);
      const y = sy(f.d);
      g.strokeStyle = f.s > 1.2 ? '#ff5a3c' : '#ffe066';
      g.lineWidth = 2.2 + f.s;
      g.beginPath();
      g.arc(x, y + 5 * f.s, 6 * f.s, Math.PI * 1.15, Math.PI * 1.85);
      g.stroke();
    }
    // глубина цифрами
    const d = this.depth[N - 1];
    g.fillStyle = '#ffffff';
    g.font = 'italic 800 20px "Fira Sans Condensed", sans-serif';
    g.textAlign = 'left';
    g.fillText(d >= 0 ? `${d.toFixed(1)} м` : '— м', 8, 18);
    g.font = '600 11px "Onest", sans-serif';
    g.fillStyle = 'rgba(160,210,255,0.8)';
    g.textAlign = 'right';
    g.fillText('ЭХОЛОТ', W - 6, 14);
    this.tex.needsUpdate = true;
  }
}
