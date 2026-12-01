// Звери из бесплатных наборов (Quaternius, CC0) — в игру: сетка и анимации без лишнего, геометрия сжата (meshopt).
//   node tools/animal.js <исходный.glb> <id>   → public/models/<id>.glb
// Этап 46: собака деда Матвея — Shiba Inu из Quaternius Animated Animal Pack (poly.pizza, CC0).
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, resample, meshopt, palette, join, flatten } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const [src, id] = process.argv.slice(2);
if (!src || !id) {
  console.error('node tools/animal.js <исходный.glb> <id>');
  process.exit(1);
}
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(path.resolve(src));
// у моделей набора каждая анимация лежит дважды: «Walk» и «AnimalArmature|Walk» — оставляем короткие имена
const seen = new Set();
for (const a of doc.getRoot().listAnimations()) {
  const n = a.getName().replace(/^AnimalArmature\|/, '');
  if (seen.has(n)) a.dispose();
  else {
    seen.add(n);
    a.setName(n);
  }
}
// у зверей набора по шесть простых материалов (цвет без текстуры): сводим их в один с крошечной палитрой и склеиваем
// части сетки — один вызов отрисовки вместо шести
await doc.transform(dedup(), resample(), palette({ min: 2 }), join({ keepNamed: false }), prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
const prims = doc.getRoot().listMeshes().reduce((s, m) => s + m.listPrimitives().length, 0);
console.log(`частей сетки: ${prims}, материалов: ${doc.getRoot().listMaterials().length}`);
const out = path.join(ROOT, 'public/models', `${id}.glb`);
await io.write(out, doc);
const tris = doc.getRoot().listMeshes().reduce((s, m) => s + m.listPrimitives().reduce((q, p) => q + (p.getIndices() ? p.getIndices().getCount() : p.getAttribute('POSITION').getCount()) / 3, 0), 0);
console.log(`${id}: ${Math.round(tris)} треуг., анимации: ${[...seen].join(', ')} → ${path.relative(ROOT, out)}`);
