// Этап 65: всё ядро three.js — в window.__THREE. Пробная отрисовка на WebGPU (public/gpu.js, client/gpu/) берёт
// классы отсюда, а не везёт свои: иначе у игры и у нового рендерера были бы разные Mesh, Material и Texture.
// Семь имён ниже three.js наружу не выдаёт, а его сборка WebGPU ими пользуется — берём их из того же файла ядра,
// что и сам three.js (один модуль, не копия).
import * as THREE from 'three';
import { yieldToMain, RAD2DEG, ReversedDepthFuncs, getByteLength, isTypedArray, generateUUID, floorPowerOfTwo } from '../node_modules/three/build/three.core.js';

export function shareThree() {
  if (!window.__THREE) window.__THREE = { ...THREE, yieldToMain, RAD2DEG, ReversedDepthFuncs, getByteLength, isTypedArray, generateUUID, floorPowerOfTwo };
  return window.__THREE;
}
