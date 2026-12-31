import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ACCENT_PRESETS, normalizeAccent, getAccent, applyAccent } from '../js/appearance.js';
import { hasMessage } from '../js/i18n.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

function withBrowserGlobals(run) {
  const store = new Map();
  const attrs = new Map();
  const prev = {
    localStorage: globalThis.localStorage,
    document: globalThis.document
  };
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v))
  };
  globalThis.document = {
    documentElement: {
      setAttribute: (k, v) => attrs.set(k, v),
      removeAttribute: (k) => attrs.delete(k)
    }
  };
  try {
    return run({ store, attrs });
  } finally {
    globalThis.localStorage = prev.localStorage;
    globalThis.document = prev.document;
  }
}

test('appearance: presets cover the six free accents', () => {
  assert.deepEqual(ACCENT_PRESETS.map((p) => p.id), ['ember', 'emerald', 'violet', 'rose', 'amber', 'graphite']);
  for (const preset of ACCENT_PRESETS) {
    assert.ok(hasMessage(preset.name, 'ar'), `missing Arabic name for ${preset.id}`);
  }
});

test('appearance: legacy blue and unknown values normalize to ember', () => {
  assert.equal(normalizeAccent('blue'), 'ember');
  assert.equal(normalizeAccent('nope'), 'ember');
  assert.equal(normalizeAccent(null), 'ember');
  assert.equal(normalizeAccent('emerald'), 'emerald');
});

test('appearance: getAccent reads defaults, legacy values and applies persistence', () => {
  withBrowserGlobals(({ store, attrs }) => {
    assert.equal(getAccent(), 'ember');
    store.set('folio_accent', 'blue');
    assert.equal(getAccent(), 'ember');
    store.set('folio_accent', 'rose');
    assert.equal(getAccent(), 'rose');

    assert.equal(applyAccent('emerald'), 'emerald');
    assert.equal(store.get('folio_accent'), 'emerald');
    assert.equal(attrs.get('data-accent'), 'emerald');

    assert.equal(applyAccent('ember'), 'ember');
    assert.equal(attrs.has('data-accent'), false);
  });
});

test('service worker: cache v7 precaches fonts + appearance and drops Pro files', () => {
  const sw = read('sw.js');
  assert.match(sw, /CACHE_NAME = `\$\{CACHE_PREFIX\}v7`/);
  const block = sw.match(/const SHELL_ASSETS = \[([\s\S]*?)\];/);
  assert.ok(block, 'SHELL_ASSETS missing');
  const assets = [...block[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  for (const asset of [
    './js/appearance.js',
    './fonts/readex-pro-arabic-400.woff2',
    './fonts/readex-pro-arabic-600.woff2',
    './fonts/readex-pro-latin-400.woff2',
    './fonts/readex-pro-latin-600.woff2'
  ]) {
    assert.ok(assets.includes(asset), `missing precache ${asset}`);
  }
  assert.ok(!assets.some((a) => /pro\.js|billing-config/.test(a)));
  for (const asset of assets) {
    const local = asset === './' ? 'index.html' : asset.replace(/^\.\//, '');
    assert.ok(fs.existsSync(path.join(root, local)), `precached file not found: ${asset}`);
  }
});

test('Pro removal: no gated modules, UI hooks or badges remain', () => {
  for (const removed of ['js/pro.js', 'js/billing-config.js']) {
    assert.equal(fs.existsSync(path.join(root, removed)), false, `${removed} should be deleted`);
  }
  const surfaces = {
    'index.html': read('index.html'),
    'js/app.js': read('js/app.js'),
    'css/styles.css': read('css/styles.css'),
    'js/folio.bundle.js': read('js/folio.bundle.js')
  };
  for (const [name, text] of Object.entries(surfaces)) {
    for (const needle of ['btn-pro', 'pro-pill', 'pro-cta', 'requirePro', 'openProModal', 'FolioPro', 'billing-config', 'isPro(']) {
      assert.ok(!text.includes(needle), `${name} still references ${needle}`);
    }
  }
  assert.match(read('index.html'), /id="btn-themes"/);
  assert.match(read('index.html'), /data-i18n="Themes"/);
});

test('design tokens: fonts, manifest and Arabic theme strings are wired', () => {
  const css = read('css/styles.css');
  for (const font of [
    'readex-pro-arabic-400.woff2',
    'readex-pro-arabic-600.woff2',
    'readex-pro-latin-400.woff2',
    'readex-pro-latin-600.woff2'
  ]) {
    assert.ok(css.includes(`../fonts/${font}`), `CSS missing @font-face url for ${font}`);
  }
  assert.ok(!css.includes('pro-cta') && !css.includes('.pro-pill'));
  const manifest = JSON.parse(read('manifest.webmanifest'));
  assert.equal(manifest.theme_color, '#F5F1E8');
  assert.equal(manifest.background_color, '#F5F1E8');
  for (const key of ['Accent color', 'Accent updated', 'Ember', 'Emerald', 'Graphite', 'Done']) {
    assert.ok(hasMessage(key, 'ar'), `missing Arabic string: ${key}`);
  }
});
