// Сборка клиента: client/main.js + three.js → public/app.js. Готовый файл лежит в репозитории —
// Render ставит пакеты с --omit=dev и ничего не собирает.
import { build, context } from 'esbuild';
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const watch = process.argv.includes('--watch');
const dev = watch || process.argv.includes('--dev');

// шрифты: копируем один раз из @fontsource
const FONTS = [
  ['onest', ['400-normal', '500-normal', '600-normal', '700-normal']],
  ['fira-sans-condensed', ['600-italic', '800-italic']] // заголовки, названия, кнопки
];
const fdir = path.join(root, 'public/fonts');
fs.mkdirSync(fdir, { recursive: true });
for (const [fam, vars] of FONTS)
  for (const v of vars)
    for (const sub of ['cyrillic', 'latin']) {
      const name = `${fam}-${sub}-${v}.woff2`;
      const src = path.join(root, 'node_modules/@fontsource', fam, 'files', name);
      const dst = path.join(fdir, name);
      if (!fs.existsSync(dst) && fs.existsSync(src)) fs.copyFileSync(src, dst);
    }

// словарь английского (этап 59): client/lang/en.json → public/lang/en.js — страница грузит его, только если
// выбран английский (public/index.html, client/i18n.js)
{
  const src = path.join(root, 'client/lang/en.json');
  const dst = path.join(root, 'public/lang/en.js');
  const d = JSON.parse(fs.readFileSync(src, 'utf8'));
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.writeFileSync(dst, `window.RYBAK_EN=${JSON.stringify(d)};\n`);
}

const opts = {
  entryPoints: [path.join(root, 'client/main.js')],
  bundle: true,
  format: 'iife',
  target: 'es2020',
  minify: !dev,
  sourcemap: dev ? 'inline' : false,
  legalComments: 'none',
  outfile: path.join(root, 'public/app.js'),
  logLevel: 'info'
};
// Пробная отрисовка на WebGPU (этап 65) — свой файл public/gpu.js: страница грузит его, только когда попросили
// (?gpu=webgpu, main.js, start). Ядра three.js он с собой не везёт: app.js кладёт его в window.__THREE
// (client/three-all.js), а здесь `three` и `./three.core.js` заменяет прокладка, которая берёт имена оттуда
const coreNames = (() => {
  const out = new Set();
  for (const f of ['three.core.js', 'three.module.js']) {
    const src = fs.readFileSync(path.join(root, 'node_modules/three/build', f), 'utf8');
    for (const m of src.matchAll(/export\s*\{([^}]*)\}/g))
      for (let s of m[1].split(',')) {
        s = s.trim();
        if (s) out.add(s.split(/\s+as\s+/).pop().trim());
      }
  }
  return [...out];
})();
const shared = {
  name: 'three-shared',
  setup(b) {
    b.onResolve({ filter: /^three$|three\.core\.js$/ }, () => ({ path: 'three-shared', namespace: 'three-shared' }));
    b.onLoad({ filter: /.*/, namespace: 'three-shared' }, () => ({ contents: `const T = window.__THREE;\nexport const { ${coreNames.join(', ')} } = T;\n`, loader: 'js' }));
  }
};
const gpuOpts = { ...opts, entryPoints: [path.join(root, 'client/gpu/index.js')], outfile: path.join(root, 'public/gpu.js'), plugins: [shared] };
if (watch) {
  const ctx = await context(opts);
  await ctx.watch();
  await (await context(gpuOpts)).watch();
} else {
  await build(opts);
  await build(gpuOpts);
}

// Кэш игры на устройстве (public/sw.js): список файлов с отпечатками содержимого. По ним видно, что изменилось
// с прошлой версии: остальное игрок заново не качает.
if (!watch) {
  const pub = path.join(root, 'public');
  const files = {};
  const walk = (dir) => {
    for (const name of fs.readdirSync(dir).sort()) {
      const full = path.join(dir, name);
      if (fs.statSync(full).isDirectory()) walk(full);
      else {
        const rel = '/' + path.relative(pub, full).split(path.sep).join('/');
        if (rel === '/sw.js') continue;
        files[rel] = crypto.createHash('sha1').update(fs.readFileSync(full)).digest('hex').slice(0, 12);
      }
    }
  };
  walk(pub);
  const version = crypto.createHash('sha1').update(JSON.stringify(files)).digest('hex').slice(0, 10);
  const src = fs.readFileSync(path.join(root, 'tools/sw.src.js'), 'utf8');
  fs.writeFileSync(path.join(pub, 'sw.js'), src.replace("'__VERSION__'", JSON.stringify(version)).replace('__FILES__', JSON.stringify(files)));
  console.log(`  public/sw.js  версия ${version}, файлов ${Object.keys(files).length}`);
}
