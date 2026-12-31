# Folio — Quick File Manager (PWA)

A fast, offline-first file manager that runs on both **phones** and **computers**, with **zero build step** and full **Progressive Web App (PWA)** install support.

## Highlights
- **Built-in Quick Look Previews**: Images (zoom, rotate, double-click zoom, drag-to-pan when zoomed, SVG source toggle), PDFs (loaded lazily, inline + open/download fallback), Markdown (rendered & raw), CSV (table & raw), JSON (pretty-printed), code with syntax coloring & line numbers, **in-document find** (`Ctrl/Cmd+F`, match count + prev/next), live text **Edit & Save** (`Ctrl/Cmd+S`), Audio & Video players with speed controls, Share via Web Share API with download fallback, and a file details inspector with SHA-256 checksum.
- **Smart Instant Search**: Searches filenames, extensions, tags, folder names, notes, and text inside your documents with highlighted match snippets, plus removable query tokens: `type:image`, `ext:pdf`, `tag:work` / `#work`, `star:true`, `folder:name`, `size:>2mb`.
- **Arabic by Default (RTL) & English**: Full right-to-left Arabic UI with a one-tap ع / EN language toggle; the choice is remembered. Search queries and smart tokens stay LTR-friendly.
- **Faster List Rendering**: Delegated event handling, a single-pass workspace load, lazy thumbnail generation (IntersectionObserver + IndexedDB cache), and cached storage quota estimates.
- **Quick Organization & Arrangement**: Nested folders, drag-and-drop onto folders, drag-and-drop **manual card ordering**, color labels, tags, starred favorites, bulk multi-select (including Shift-click range and Select all), bulk move/rename/tag/color/star/duplicate/share/ZIP/trash, Undo toast, and Trash with restore.
- **Duplicate Finder**: Size pre-pass then SHA-256 hashing on candidates only; groups duplicates by wasted space and can move extras to Trash with Undo.
- **100% Local & Offline-First**: Files are stored privately in your browser's `IndexedDB`. Export selected or all files as a real `.zip` archive, or export/import a full JSON workspace backup. The service worker precaches only the core app shell (~174 KB gzipped, PDF.js cached on demand), uses navigation preload and network-first for app code, and shows an in-app update prompt plus an offline pill.
- **Optional Local Folder Access**: On supported desktop browsers (Chrome / Edge), mount a real local folder directly via the File System Access API.
- **Clean Workspace**: Starts completely empty — no demo or placeholder files are created. Any sample files from older versions are removed automatically.
- **Folio Pro (Paid Features)**: Batch rename, workspace insights (storage breakdown and largest files), and premium accent themes. Upgrade entry points are built in and ready to connect to your payment provider.
- **Static App, Optional Build**: Host directly on GitHub Pages, Netlify, Cloudflare Pages, Vercel, or any static server. No runtime dependencies or CDNs.

## Folio Pro & Billing Setup
`js/billing-config.js` is intentionally empty for now. When you are ready to connect your bank / payment provider (Stripe Payment Links, Lemon Squeezy, Paddle, etc.):

1. Add your hosted checkout link and optional product ID to `js/billing-config.js`:
   ```js
   export const CHECKOUT_URL = 'https://buy.stripe.com/your-payment-link';
   export const PRO_PRODUCT_ID = 'folio_pro'; // optional
   ```
2. After a successful payment, activate the license from your billing success page (or backend):
   ```js
   window.FolioPro.activate({ plan: 'lifetime', licenseId: '...' });
   ```
   `window.FolioPro.deactivate()` removes the local entitlement, and `window.FolioPro.open()` opens the Pro dialog.
3. Rebuild the bundle and `folio.html` after editing `js/` or `css/` (see below).

The paywall and UI are fully functional in the browser; production license validation should be handled by your billing backend.

## Run Locally
**Option A — zero setup (works from disk):** open `folio.html` in any browser. It is a single self-contained file (CSS + JS inlined), so it also works inside sandboxed previews where servers and ES modules are unavailable. Opening `index.html` directly from disk works too: it automatically falls back to the bundled `js/folio.bundle.js`.

**Option B — full PWA:** serve the folder over HTTP so the service worker can register:
```bash
cd folio
python3 -m http.server 8080
```
Then open `http://localhost:8080`.

### Storage
- Primary storage is IndexedDB. If IndexedDB is blocked (sandboxed preview, some `file://` contexts), Folio automatically falls back to `localStorage` (limited capacity) and then to in-memory storage, instead of losing your work on reload.
- `js/folio.bundle.js` and `folio.html` are generated from the source modules. After editing files in `js/` or `css/`, rebuild with:
  ```bash
  node scripts/build.mjs
  ```
  This bundles and minifies `js/app.js` into `js/folio.bundle.js` (using a local `esbuild` binary) and re-inlines CSS, bundle and icons into `folio.html`. Pass `--no-bundle` to only regenerate `folio.html`, or set `ESBUILD=/path/to/esbuild`. Run the tests with `node --test tests/*.test.mjs`.

## Install as an App (PWA)
- **Android (Chrome / Edge)**: Tap **Install as App** in the sidebar (or browser menu → *Install app* / *Add to Home screen*).
- **iPhone / iPad (Safari)**: Tap **Share** → *Add to Home Screen*.
- **Windows / macOS (Chrome / Edge)**: Click the **Install** icon inside the address bar.

*(Tip: Service Workers and PWA installation require `https://` or `http://localhost`.)*

## Keyboard Shortcuts (Desktop)
| Shortcut | Action |
| :--- | :--- |
| `Ctrl / Cmd + K` | Open Command Palette |
| `/` | Focus instant search |
| `Ctrl / Cmd + A` | Select all visible files |
| `Shift + Click` | Select a range of files |
| `Space` / `Enter` | Quick Look preview selected file |
| `←` / `→` (grid) | Move focus between files |
| `←` / `→` (preview) | Navigate previewed files |
| `Ctrl / Cmd + F` (preview) | Find inside the previewed document |
| `F2` | Rename selected file |
| `Delete` | Move selected items to Trash |
| `Ctrl / Cmd + Z` | Undo last move, rename, or trash action |
| `?` | Show keyboard shortcuts help |
| `Esc` | Close preview/modal/find bar or clear selection |

## Language
Arabic is the default UI language with RTL layout. Use the **EN / ع** button in the top bar to switch to English (LTR); the preference is stored in `localStorage` (`folio_lang`) and applied before first paint.
