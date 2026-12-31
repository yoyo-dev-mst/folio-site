# Folio Polish Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Ship Arabic-first RTL UI, smart search, richer bulk/preview tools, duplicate finder, PWA updates UX, and measured performance wins without breaking existing Folio behavior.

**Architecture:** New small ES modules (`i18n.js`, `search.js`, `duplicates.js`, `thumbs.js`, `pwa.js`) plus targeted changes to `app.js`, `preview.js`, `db.js`, `utils.js`, `sw.js`, `index.html`, `styles.css`; a zero-dependency build script regenerates `js/folio.bundle.js` and `folio.html`.

**Tech Stack:** vanilla ES modules, CSS, IndexedDB, Service Worker, Node test runner (`node --test`), esbuild binary already cached locally (no install).

**Spec:** `docs/superpowers/specs/2026-12-31-folio-polish-design.md`

## Global Constraints
- No `npm install`, no CDN, no framework; must work offline and from `file://` via bundle.
- Default language Arabic with RTL; English toggle preserved; all existing features intact.
- Keep `foliobundle.js` (IIFE, es2019, minified) and `folio.html` (single-file) regenerated.
- Pro gating/billing contract unchanged.

## Review Focus
- Arabic text must not break file names / HTML escaping (always escape before t interpolation).
- Switching language while preview/modal open must not leave stale UI or lose edits.
- Smart search tokens must not match filenames literally containing `type:` unless intended; plain text remains searchable.
- Duplicate deletion must stay reversible (Trash + Undo) and never delete the kept copy.
- Offline after update: old cache deleted only after new SW activates; PDF.js cached on demand.

---

### Task 1: Utilities and i18n foundation
**Files:** Create `js/i18n.js`, `js/search.js`, `js/duplicates.js`, `js/thumbs.js`; modify `js/utils.js`, `tests/*.test.mjs`.
**Interfaces:**
- `i18n.js`: `t(key, vars)`, `getLang()`, `setLang(lang)`, `getLocale()`, `applyDocumentLang(lang)`.
- `search.js`: `parseSearchQuery(raw) -> {text, category, ext, tag, starred, folder, minSize, maxSize}`.
- `duplicates.js`: `groupBySize(files) -> Array<file[]>` (size groups len>1), `groupDuplicates(files, hashMap) -> Array<file[]>`.
- `thumbs.js`: `fitDimensions(w,h,maxSide)`, `makeThumbnail(blob, mime, maxSide)`.
- `utils.js`: `formatRelativeDate` localized via `t`.
- [ ] Write failing tests for parseSearchQuery, duplicate grouping, fitDimensions, i18n fallback/interpolation, zip/markdown/CSV regression.
- [ ] Implement modules; `node --test tests/` passes.

### Task 2: Storage & startup performance
**Files:** Modify `js/db.js`, `js/app.js`, `js/thumbs.js`.
- [ ] Add `loadWorkspace()` single read + legacy cleanup; add `deleteMeta(key)`.
- [ ] Replace init double-read with `loadWorkspace()`.
- [ ] Thumbnail pipeline: IntersectionObserver + concurrency 2 + IDB thumb cache + LRU URLs.
- [ ] Cache storage estimate (60s TTL).

### Task 3: Render & selection performance + delegation
**Files:** Modify `js/app.js`.
- [ ] One `getVisibleItems()` per render, pass `visible` into main/bulk renderers; store `state.visibleFiles`.
- [ ] `toggleSelect`/range select use lightweight `syncSelectionUI()` without full innerHTML rebuild.
- [ ] Delegate file card click/contextmenu/keydown/drag events on `contentArea`.
- [ ] Lazy dynamic import of `preview.js` on first preview open.

### Task 4: Smart search + chips
**Files:** Modify `js/app.js`, `index.html`, `css/styles.css`.
- [ ] Apply `parseSearchQuery` constraints in `getVisibleItems`; render removable token chips; keep quick filters.
- [ ] Update search placeholder localized with syntax hint.

### Task 5: Bulk actions, duplicates, share, shortcuts
**Files:** Modify `js/app.js`, `css/styles.css`, `index.html`.
- [ ] Bulk tag modal, bulk color modal, duplicate, share (Web Share); select all Ctrl+A; range Shift-click; arrow navigation; `?` shortcuts modal.
- [ ] Duplicate finder tool in sidebar + command palette, progress, Trash with Undo.
- [ ] File menu: Duplicate, Share; preview share callback.

### Task 6: Preview upgrades
**Files:** Modify `js/preview.js`, `css/styles.css`.
- [ ] Find bar (`Ctrl+F`/button) with highlights, match counter, prev/next, Esc closes bar.
- [ ] Image drag pan when zoomed; share button; localized labels.

### Task 7: Arabic/RTL i18n
**Files:** Modify `index.html`, `js/app.js`, `js/preview.js`, `js/pro.js` labels via app, `css/styles.css`.
- [ ] Add `data-i18n*` attributes + `localizeStatic()`; language toggle button in topbar; html lang/dir default ar/rtl; inline early theme/lang script.
- [ ] Wrap all visible strings in `t()` with Arabic dictionary; verify dictionary coverage test.
- [ ] RTL CSS overrides; verify no horizontal overflow/layout breaks visually via computed style checks where possible.

### Task 8: PWA & offline
**Files:** Create `js/pwa.js`; modify `index.html`, `app.js`, `sw.js`, `manifest.webmanifest`.
- [ ] SW v6 core-only precache, nav preload, SWR static/vendor, SKIP_WAITING message, offline fallback.
- [ ] Update available toast with Reload; offline pill + online/offline toasts; manifest Arabic/default metadata.

### Task 9: Build, verify, measure, publish
**Files:** Create `scripts/build.mjs`; modify `README.md`; regenerate `js/folio.bundle.js`, `folio.html`.
- [ ] Build script minifies bundle via local esbuild and inlines folio.html.
- [ ] Run tests, syntax checks, asset/gzip measurements before/after, sw precache size, curl smoke test via python server.
- [ ] Commit, push origin main, verify GitHub Pages deployment + URL.
