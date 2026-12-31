#!/usr/bin/env node
// Zero-install build:
// 1) Bundles js/app.js into js/folio.bundle.js (minified IIFE, es2019) with an existing esbuild binary.
// 2) Inlines CSS, icons and the bundle into folio.html (single-file offline build).
// Usage: node scripts/build.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const r = (rel) => path.join(root, rel);

function findEsbuild() {
  const candidates = [
    process.env.ESBUILD,
    r('node_modules/esbuild/bin/esbuild'),
    path.resolve(process.env.HOME || '', 'projects/folio-git/node_modules/esbuild/bin/esbuild'),
    path.resolve(process.env.HOME || '', '.npm/_npx/beb367dfa21eb3f5/node_modules/esbuild/bin/esbuild')
  ].filter(Boolean);
  for (const bin of candidates) {
    if (fs.existsSync(bin)) return bin;
  }
  throw new Error('esbuild not found. Set ESBUILD=/path/to/esbuild or skip with --no-bundle if js/folio.bundle.js is current.');
}

function runEsbuild(bin) {
  const args = [
    bin,
    r('js/app.js'),
    '--bundle',
    '--format=iife',
    '--target=es2019',
    '--minify',
    `--outfile=${r('js/folio.bundle.js')}`,
    '--log-level=warning'
  ];
  const res = spawnSync(process.execPath, args, { stdio: 'inherit' });
  if (res.status !== 0) throw new Error('esbuild failed');
}

function dataUri(rel) {
  const file = r(rel);
  const ext = path.extname(rel).slice(1).toLowerCase();
  const mime = ext === 'svg' ? 'image/svg+xml' : ext === 'woff2' ? 'font/woff2' : `image/${ext}`;
  return `data:${mime};base64,${fs.readFileSync(file).toString('base64')}`;
}

function buildSingleFile() {
  let html = fs.readFileSync(r('index.html'), 'utf8');
  let css = fs.readFileSync(r('css/styles.css'), 'utf8');
  const bundle = fs.readFileSync(r('js/folio.bundle.js'), 'utf8');

  for (const font of [
    'fonts/readex-pro-arabic-400.woff2',
    'fonts/readex-pro-arabic-600.woff2',
    'fonts/readex-pro-latin-400.woff2',
    'fonts/readex-pro-latin-600.woff2'
  ]) {
    css = css.split(`../${font}`).join(dataUri(font));
  }
  html = html.replace(
    '<link rel="stylesheet" href="./css/styles.css" />',
    `<style>\n${css}\n</style>`
  );
  html = html.replace(/\s*<link rel="preload" href="\.\/fonts\/[^"]+"[^>]*\/>/g, '');
  html = html.replace(/\s*<link rel="manifest" href="\.\/manifest\.webmanifest" \/>/, '');
  for (const asset of ['icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable.png']) {
    html = html.split(`./${asset}`).join(dataUri(asset));
  }
  // Replace the module loader script with the inlined classic bundle
  const loaderRe = /<script>\s*\/\/ Over http\(s\):[\s\S]*?<\/script>/;
  if (!loaderRe.test(html)) throw new Error('Loader script block not found in index.html');
  const safeBundle = bundle.replace(/<\/script>/gi, '<\\/script>');
  html = html.replace(loaderRe, `<script>\n${safeBundle}\n</script>`);
  fs.writeFileSync(r('folio.html'), html);
  return { html, css, bundle };
}

const skipBundle = process.argv.includes('--no-bundle');
if (!skipBundle) runEsbuild(findEsbuild());
const { html } = buildSingleFile();
const kb = (n) => `${(n / 1024).toFixed(1)} KB`;
console.log(`Bundle: ${kb(fs.statSync(r('js/folio.bundle.js')).size)}`);
console.log(`Single file: ${kb(Buffer.byteLength(html))}`);
console.log('Build complete: js/folio.bundle.js + folio.html');
