// Пробная отрисовка на WebGPU (этап 65). Свой файл — public/gpu.js: страница грузит его, только когда попросили
// (?gpu=webgpu; main.js, start). Ядро three.js — общее с app.js (window.__THREE, tools/build.js, client/three-all.js).
// Основной остаётся прежняя отрисовка (gfx.js, WebGL): эта её пока не догнала — см. claude/rybak-65.md.
import { WebGPURenderer } from 'three/webgpu';
import { GfxGPU } from './gfxgpu.js';
import { hookMaterials, report, missingObjects } from './mats.js';

const G = (window.RYBAK_GPU = {
  ok: false,
  renderer: null,
  adapter: '',
  /** Взять видеокарту и завести рендерер на холсте. Не вышло — бросает, игра идёт по-старому. */
  async init(canvas) {
    if (!navigator.gpu) throw new Error('браузер без WebGPU');
    const ad = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
    if (!ad) throw new Error('видеокарта не дала WebGPU');
    const info = ad.info || {};
    G.adapter = [info.vendor, info.architecture, info.description].filter(Boolean).join(' ') || 'WebGPU';
    const r = new WebGPURenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    await r.init();
    // без WebGPU three.js сам уходит на WebGL2 — такой путь здесь не нужен: для него есть прежняя отрисовка
    if (!r.backend || !r.backend.isWebGPUBackend) {
      r.dispose();
      throw new Error('WebGPU нет — только WebGL2');
    }
    r.gpuName = G.adapter;
    // видеокарту отняли (драйвер, сон, сбой): дальше по-старому — та же страница без ?gpu=webgpu
    r.onDeviceLost = (info) => {
      console.warn('WebGPU: видеокарта потеряна —', info && info.message);
      if (G.noReload) return;
      const q = new URLSearchParams(location.search);
      q.delete('gpu');
      location.search = q.toString();
    };
    hookMaterials(r);
    G.renderer = r;
    G.ok = true;
    return true;
  },
  makeGfx(canvas, quality, bridge) {
    return new GfxGPU(G.renderer, quality, bridge, G);
  },
  /** Что из материалов игры новый рендерер рисует, а что пока нет (для проверок и окошка F3). */
  report,
  missingObjects
});
