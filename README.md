# Folio — Quick File Manager (PWA)

A fast, offline-first file manager that runs on both **phones** and **computers**, with **zero build step** and full **Progressive Web App (PWA)** install support.

## Highlights
- **Built-in Quick Look Previews**: Images (zoom, rotate, double-click zoom, SVG source toggle), PDFs (inline + open/download fallback), Markdown (rendered & raw), CSV (table & raw), JSON (pretty-printed), code with syntax coloring & line numbers, live text **Edit & Save** (`Ctrl/Cmd+S`), Audio & Video players with speed controls, and a file details inspector with SHA-256 checksum.
- **Fast Instant Search**: Searches filenames, extensions, tags, folder names, notes, and text inside your documents with highlighted match snippets.
- **Quick Organization & Arrangement**: Nested folders, drag-and-drop onto folders, drag-and-drop **manual card ordering**, color labels, tags, starred favorites, bulk multi-select, Undo toast, and Trash with restore.
- **100% Local & Offline-First**: Files are stored privately in your browser's `IndexedDB`. Export selected or all files as a real `.zip` archive, or export/import a full JSON workspace backup.
- **Optional Local Folder Access**: On supported desktop browsers (Chrome / Edge), mount a real local folder directly via the File System Access API.
- **Clean Workspace**: Starts completely empty — no demo or placeholder files are created. Any sample files from older versions are removed automatically.
- **Folio Pro (Paid Features)**: Batch rename, workspace insights (storage breakdown and largest files), and premium accent themes. Upgrade entry points are built in and ready to connect to your payment provider.
- **Zero-Build Static App**: Host directly on GitHub Pages, Netlify, Cloudflare Pages, Vercel, or any static server.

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
  npx esbuild js/app.js --bundle --format=iife --target=es2019 --minify --outfile=js/folio.bundle.js
  ```
  (then re-inline the bundle and CSS into `folio.html`).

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
| `Space` | Quick Look preview selected file |
| `←` / `→` | Navigate previewed files |
| `F2` | Rename selected file |
| `Delete` | Move selected items to Trash |
| `Ctrl / Cmd + Z` | Undo last move, rename, or trash action |
| `Esc` | Close preview/modal or clear selection |
