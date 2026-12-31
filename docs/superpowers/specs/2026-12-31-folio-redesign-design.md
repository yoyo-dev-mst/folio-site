# Folio — Warm Editorial Minimalism + Glass redesign

Date: 2026-12-31
Status: approved by the task brief; implemented directly on `main`

## Intent & why
Folio works well, but its blue-office palette, white cards, default shadows and system Arabic font
make a capable 2026 PWA feel like an older admin dashboard. The refresh should make the workspace
calm and distinctive at first glance, keep Arabic RTL as the default reading experience, and stay
fast and fully offline on weak phones. It also removes the unconnected Pro paywall so every tool is
simply available.

## Goals
- Warm neutral paper canvas, one bold accent, soft layered surfaces, hairline borders instead of
  heavy elevation.
- Local, offline Arabic + Latin typography with two weights only (400 text, 600 headings).
- Light glass only where it helps orientation: floating top bar, bottom nav, bulk action bar,
  toasts and overlays. Content surfaces stay readable and opaque.
- Clear hierarchy, generous spacing, consistent radii, crisp Lucide-style icons.
- Delightful 120–200 ms micro-interactions with full `prefers-reduced-motion` fallback.
- Complete RTL via logical CSS properties; complete English LTR; polished dark mode.
- Free access to Themes, Batch rename and Workspace insights; remove all Pro UI, gates, dead CSS
  and unused modules (`pro.js`, `billing-config.js`). Keep the language toggle unchanged.

## Non-goals
- No framework, npm install, CDN, build pipeline or new runtime dependency.
- No storage schema change, no change to preview features, search, duplicates, backup or PWA
  update flow beyond precache v7.
- No decorative motion loops or animation on every card render.

## Approaches considered
1. **Warm Editorial Minimalism + localized Glass (chosen).** Off-white paper (`#F5F1E8`), ink brown
   (`#1A1815`) and a single burnt-vermilion accent (`#C2410C`), Readex Pro typography, floating frosted
   top bar and floating controls. Distinct from the old blue dashboard, still quiet enough for a
   utility used daily, and cheap to render.
2. **Full Glassmorphism.** Vibrant mesh background and translucent cards everywhere. Memorable, but
   hurts text contrast, feels busy for file management and asks too much of weak GPUs. Rejected.
3. **Dark-first tech minimalism.** Near-black default with neon accent. Strong, but ignores the
   brief's warm neutral direction and makes Arabic long-reading surfaces harsher. Rejected.

## Design direction (Design-it route: Minimalism, with Glass as surface accent)
- **Aesthetic name:** *Warm Paper & Ember* — editorial minimalism with thin frosted glass.
- **Tone:** minimalist, refined, quietly confident.
- **Differentiation anchor:** the warm paper field + single ember accent + floating glass top bar;
  a screenshot without the logo still reads as Folio.
- **DFII (subjective):** Impact 4 + Fit 5 + Feasibility 5 + Performance 5 − Consistency risk 1 = 18.
- **Palette:** 60% paper neutrals, 30% ink/surfaces, 10% ember accent. Theme presets (Ember,
  Emerald, Violet, Rose, Amber, Graphite) keep the same neutral system.
- **Light tokens:** bg `#F5F1E8`, surface `#FCFAF6`, surface-2 `#EFEAE0`, hover `#E9E2D6`, border
  `#E3DCD0`, ink `#1A1815`, muted `#4E473E` / `#686055`, accent `#C2410C`,
  accent-hover `#A63709`, accent-soft `#F7E7DE`, accent-ink `#9A330A`, on-accent `#FFFFFF`.
- **Dark tokens:** bg `#13110F`, surface `#1B1916`, surface-2 `#23201C`, hover `#2B2722`, border
  `#302B25`, ink `#F4EEE5`, muted `#CDC4B7` / `#9D9386`, accent `#F08A5B`, accent-soft `#2D1D15`,
  accent-ink `#F6A67F`, on-accent `#1D120C`.
- **Type:** Readex Pro (OFL), WOFF2 subsets from Fontsource: Arabic 400/600 + Latin 400/600
  (43.6 KB total). Headings/brand/buttons 600, running text 400. No letter-spacing on Arabic;
  tracking is only applied under `[dir="ltr"]`.
- **Spacing/radius:** 4 px rhythm, roomy section gaps; radii 10/14/20/26 px + pills.
- **Depth:** hairline borders and low tinted shadows; glass uses `backdrop-filter: blur(18px)
  saturate(140%)` with opaque fallbacks under `@supports` absence.
- **Icons:** existing 1.85 px stroke inline SVGs; consistent muted ↔ ink color states.

## Component treatment
- **Sidebar:** opaque warm surface, hairline divider, larger brand lockup, ember filled Add/Upload
  button, quieter section labels, soft chip styling, storage card, Themes entry (replaces Pro CTA),
  install banner. No PRO badges anywhere.
- **Top bar:** floating rounded glass bar with breadcrumb, pill search field, icon actions, accent
  Upload button. Falls back to a full-width bar on small screens.
- **Content:** larger title-like breadcrumbs, compact filter pills, paper cards with inset thumb
  mats, categories as soft tonal chips, hover lift 2 px, accent selection ring, elegant centered
  empty state with a large icon plate and clear actions.
- **List view:** one paper sheet, gentle row dividers, hover wash, tidy columns.
- **Floating layers:** frosted bulk bar, bottom nav, toasts, command palette, modal sheets; blurred
  backdrops; entrance animations 140–180 ms.
- **Preview/modal:** consistent radii, hairline borders, blur backdrop; PDF/images/media unchanged
  functionally, restyled with the same tokens.
- **RTL:** logical properties for inline start/end, padding, borders and fixed offsets; physical
  swaps only where media controls require them.

## Pro removal decision
Because billing is not connected and the brief asks for free tools:
- Delete `btn-pro`/Pro CTA and all `pro-pill`/badge UI.
- Remove `requirePro`; Batch rename, Workspace insights and Themes open directly.
- Replace the sidebar Pro slot with a free **Themes** entry that opens an accent picker modal.
- Delete `js/pro.js` and `js/billing-config.js`; add `js/appearance.js` (presets + persistence,
  backward compatible with the legacy `blue` stored value → Ember).
- Remove `window.FolioPro` and Pro-only i18n strings/CSS.
- Keep the ع / EN language toggle and all translation keys used by the UI.

## Constraints & verification
- No new runtime dependency; `scripts/build.mjs` remains the only build, now inlining the four
  WOFF2 fonts into `folio.html` so the single-file build stays self-contained.
- `sw.js` cache bumped to `v7`; precache includes fonts and `appearance.js`, excludes removed
  modules and PDF.js vendor files (still cached on demand).
- Verify: `node --test tests/*.test.mjs`, build output, service-worker precache file existence,
  RTL/LTR class coverage, contrast checks, responsive CSS review, and live GitHub Pages checks.
