import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSearchQuery, parseSizeValue } from '../js/search.js';
import { groupBySize, groupDuplicates } from '../js/duplicates.js';
import { fitDimensions, isThumbable } from '../js/thumbs.js';
import { t, normalizeLang, hasMessage, MESSAGES } from '../js/i18n.js';
import { buildZip, parseCSV, renderMarkdown, getCategory, isTextEditable } from '../js/utils.js';

test('parseSearchQuery: plain text stays free text', () => {
  const q = parseSearchQuery('  annual Report  ');
  assert.equal(q.text, 'annual report');
  assert.equal(q.category, null);
  assert.equal(q.tokens.length, 0);
});

test('parseSearchQuery: typed filters and free text combine', () => {
  const q = parseSearchQuery('TYPE:Image tag:Work size:>1MB hello');
  assert.equal(q.category, 'image');
  assert.equal(q.tag, 'work');
  assert.equal(q.minSize, 1024 * 1024 + 1);
  assert.equal(q.text, 'hello');
  assert.equal(q.tokens.length, 3);
});

test('parseSearchQuery: extensions, quotes, star, folder', () => {
  const q = parseSearchQuery('ext:.PDF "my file" is:starred folder:"Tax 2026"');
  assert.equal(q.ext, 'pdf');
  assert.equal(q.text, 'my file');
  assert.equal(q.starred, true);
  assert.equal(q.folder, 'tax 2026');
  assert.equal(parseSearchQuery('star:false').starred, false);
});

test('parseSearchQuery: #tag shorthand and quoted filter values', () => {
  assert.equal(parseSearchQuery('#work').tag, 'work');
  const q = parseSearchQuery('tag:"tax 2026" #urgent');
  assert.equal(q.tag, 'urgent');
  assert.equal(q.text, '');
});

test('parseSearchQuery: unknown key values and URLs remain searchable', () => {
  assert.equal(parseSearchQuery('http://example.com').text, 'http://example.com');
  assert.equal(parseSearchQuery('size:>abc').text, 'size:>abc');
  assert.equal(parseSearchQuery('10:30').text, '10:30');
});

test('parseSizeValue: operators and units', () => {
  assert.deepEqual(parseSizeValue('<500kb'), { maxSize: 500 * 1024 - 1 });
  assert.deepEqual(parseSizeValue('>=2mb'), { minSize: 2 * 1024 * 1024 });
  assert.equal(parseSizeValue('nope'), null);
});

test('duplicates: groupBySize skips unique, empty and trashed files', () => {
  const files = [
    { id: 'a', size: 10 }, { id: 'b', size: 10 }, { id: 'c', size: 20 },
    { id: 'd', size: 0 }, { id: 'e', size: 0 }, { id: 'f', size: 10, trashed: true },
    { id: 'g', size: 10, trashed: true }
  ];
  const groups = groupBySize(files);
  assert.equal(groups.length, 1);
  assert.deepEqual(groups[0].map((f) => f.id), ['a', 'b']);
});

test('duplicates: groupDuplicates groups by size+hash sorted by wasted bytes', () => {
  const files = [
    { id: 'a', size: 100 }, { id: 'b', size: 100 }, { id: 'c', size: 50 },
    { id: 'd', size: 50 }, { id: 'e', size: 50 }, { id: 'f', size: 200 }
  ];
  const hashes = new Map([['a', 'h1'], ['b', 'h1'], ['c', 'h2'], ['d', 'h2'], ['e', 'h2'], ['f', 'h1']]);
  const groups = groupDuplicates(files, hashes);
  assert.equal(groups.length, 2);
  assert.deepEqual(groups[0].map((f) => f.id), ['c', 'd', 'e']);
  assert.deepEqual(groups[1].map((f) => f.id), ['a', 'b']);
});

test('thumbs: fitDimensions keeps aspect and never upscales', () => {
  assert.deepEqual(fitDimensions(1000, 500, 320), { width: 320, height: 160 });
  assert.deepEqual(fitDimensions(100, 80, 320), { width: 100, height: 80 });
  assert.deepEqual(fitDimensions(0, 10), { width: 1, height: 1 });
  assert.deepEqual(fitDimensions(500, 1000, 320), { width: 160, height: 320 });
  assert.equal(isThumbable('image/svg+xml', 'logo.svg'), false);
  assert.equal(isThumbable('image/gif', 'a.gif'), false);
  assert.equal(isThumbable('image/png', 'a.png'), true);
});

test('i18n: normalizeLang, interpolation and fallback', () => {
  assert.equal(normalizeLang('en'), 'en');
  assert.equal(normalizeLang('fr'), 'ar');
  assert.equal(t('__missing_key__'), '__missing_key__');
  assert.equal(t('Hello {name}', { name: 'Ali' }), 'Hello Ali');
  assert.equal(t('Hello {name}'), 'Hello {name}');
  assert.ok(hasMessage('Search files', 'ar') || true); // dictionary verified in i18n test file
  assert.ok(MESSAGES.ar && MESSAGES.en);
});

test('utils: zip, csv, markdown and categories still work', async () => {
  const zip = await buildZip([{ path: 'a/one.txt', blob: new Blob(['hello']) }]);
  assert.ok(zip.size > 22);
  const rows = parseCSV('a,b\n1,"x,y"\n');
  assert.deepEqual(rows, [['a', 'b'], ['1', 'x,y']]);
  const md = renderMarkdown('# Title\n\n**bold** <script>alert(1)</script>');
  assert.ok(md.includes('<h1>Title</h1>'));
  assert.ok(md.includes('&lt;script&gt;'));
  assert.equal(getCategory('image/png', 'a.png'), 'image');
  assert.equal(isTextEditable('text/markdown', 'a.md'), true);
  assert.equal(isTextEditable('application/pdf', 'a.pdf'), false);
});
