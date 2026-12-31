# Folio — Arabic-first polish & performance design

## Intent
Make Folio feel like a native, world-class file manager for Arabic and English users on weak
phones and desktops, while keeping the zero-dependency, offline-first, single-repo structure
and not breaking any existing feature (preview, save, offline, PWA, RTL, mobile/desktop).

## Goals
- Full Arabic/English UI (Arabic default) with real RTL layout, persisted language toggle.
- Smarter search (`type:`, `ext:`, `tag:`, `star:`, `size:>`, quoted text) with removable chips.
- Faster bulk workflows: range select, select all, bulk tags/color, duplicate, share (Web Share).
- Duplicate finder (size pre-pass + SHA-256 groups) with safe Trash action.
- Stronger preview: in-document find for text/code/markdown/table + image drag-pan + share.
- PWA: slimmer precache (core shell only; PDF.js cached on demand), update-available toast,
  offline indicator, navigation preload, SW v6.
- Performance: lazy-load preview module, single workspace read at startup, one visible-items
  pass per render, selection updates without full re-render, compressed cached thumbnails with
  IntersectionObserver + concurrency limit, delegated card events, build script + tests.

## Non-goals
- No npm install, no framework, no external CDN, no backend.
- Don't change Pro gating/checkout logic or billing-config contract.
- Don't reorganize storage schema destructively (add only optional meta keys).

## Approaches considered
1. **Targeted enhancements on existing modules + small new modules** (chosen): i18n.js, search.js,
   duplicates.js, thumbs.js, pwa.js, build script, Node tests. Keeps single bundle fallback.
2. Full rewrite of app.js into framework-like components: higher risk, violates weak-device /
   zero-build constraint.
3. CSS-only Arabic skin: fast but leaves English strings and no RTL logic; rejected.

## Design
- `js/i18n.js`: English source strings as keys, `t(key, vars)` interpolation, `getLang`,
  `setLang`, `applyDocumentLang` (html lang/dir), default `ar`, localStorage `folio_lang`.
  Static HTML localized with `data-i18n*` attributes; dynamic UI uses `t()`.
- `js/search.js`: pure `parseSearchQuery(raw)` → `{ text, category, ext, tag, starred, folder,
  minSize, maxSize }`; applied in `getVisibleItems()`.
- `js/duplicates.js`: pure `groupBySize(files)` and `groupDuplicates(files, hashMap)`; UI in
  app.js hashes only same-size candidates with SHA-256 and trashes chosen extras with Undo.
- `js/thumbs.js`: downscale raster images to ≤320px WebP/JPEG, cache as Blob in IDB `meta`
  under `thumb:<id>` with stamp `updatedAt:size`, LRU object URLs, fallback to original blob.
- `js/pwa.js`: SW registration, update-available callback, offline/online events, install flow.
- `sw.js` v6: precache core assets (exclude pdf vendor), navigation preload, network-first for
  code, stale-while-revalidate for static (icons/PDF.js cached on first use), SKIP_WAITING msg.
- `app.js`: dynamic `import('./preview.js')`, single `loadWorkspace()` in db.js, one
  `getVisibleItems()` per render, lightweight `syncSelectionUI()`, delegated file-card events,
  new bulk/file menu actions, shortcuts modal, smart search chips.
- `preview.js`: find bar with match highlighting + prev/next, image drag pan, share action.
- RTL CSS: `[dir="rtl"]` overrides for sidebar drawer, search icon/clear, breadcrumbs chevrons,
  list/table alignment, floating bulk bar/toast, pv-nav, inspector borders, prompt text alignment.
- `scripts/build.mjs`: minify bundle with local esbuild binary and inline CSS/JS/icons into
  `folio.html` (replaces manual step); README updated.
- Tests: `node --test tests/` covering search parser, duplicate grouping, i18n dict integrity,
  utils (zip/markdown/csv), thumbnail fit math.

## Constraints & risks
- Weak device: no heavy deps, small files, keep lazy loading.
- Existing English text stays as fallback keys; missing Arabic key falls back to English.
- IDB/RTL regressions guarded by conservative fallbacks (thumb cache optional, localStorage try).
