import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hasMessage, MESSAGES } from '../js/i18n.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sources = ['index.html', 'js/app.js', 'js/preview.js', 'js/utils.js'];

function collectKeys() {
  const keys = new Set();
  for (const rel of sources) {
    const text = fs.readFileSync(path.join(root, rel), 'utf8');
    for (const m of text.matchAll(/data-i18n(?:-html|-title|-aria-label|-placeholder)?="([^"]+)"/g)) {
      keys.add(m[1]);
    }
    for (const m of text.matchAll(/\bt\('((?:[^'\\]|\\.)*)'/g)) {
      keys.add(m[1]);
    }
  }
  return [...keys];
}

test('every localized key used by the app has an Arabic translation', () => {
  const missing = collectKeys().filter((key) => !hasMessage(key, 'ar'));
  assert.deepEqual(missing, []);
});

test('Arabic table has no empty translations', () => {
  for (const [key, value] of Object.entries(MESSAGES.ar)) {
    assert.ok(typeof value === 'string' && value.trim().length > 0, `empty translation for ${key}`);
  }
});
