// Starter sample files so first-time users can test every preview, search, tag & drag-drop feature immediately
import { uid } from './utils.js';

// Build a clean, standards-compliant minimal 1-page PDF with readable typography
function makeSamplePdfBlob() {
  const lines = [
    'BT /F1 22 Tf 54 730 Td (Folio Quick Reference) Tj ET',
    'BT /F1 11 Tf 54 700 Td (Your offline-first file manager for phone and computer.) Tj ET',
    '0.18 0.43 0.93 RG 1.5 w 54 684 m 558 684 l S',
    'BT /F1 13 Tf 54 648 Td (Keyboard Shortcuts (Desktop)) Tj ET',
    'BT /F1 10.5 Tf 54 624 Td (Ctrl / Cmd + K   : Open Command Palette & Quick Jump) Tj ET',
    'BT /F1 10.5 Tf 54 606 Td (/                : Focus Instant Search bar) Tj ET',
    'BT /F1 10.5 Tf 54 588 Td (Space            : Quick Look Preview selected file) Tj ET',
    'BT /F1 10.5 Tf 54 570 Td (Arrow Keys       : Navigate files & preview items) Tj ET',
    'BT /F1 10.5 Tf 54 552 Td (F2               : Rename selected item) Tj ET',
    'BT /F1 10.5 Tf 54 534 Td (Ctrl / Cmd + Z   : Undo last move, rename, or trash action) Tj ET',
    'BT /F1 10.5 Tf 54 516 Td (Delete           : Move selected items to Trash) Tj ET',
    'BT /F1 13 Tf 54 476 Td (Install as an App (PWA)) Tj ET',
    'BT /F1 10.5 Tf 54 452 Td (Android / Chrome : Tap menu -> Install app or Add to Home Screen.) Tj ET',
    'BT /F1 10.5 Tf 54 434 Td (iPhone / Safari  : Tap Share -> Add to Home Screen.) Tj ET',
    'BT /F1 10.5 Tf 54 416 Td (Desktop          : Click the install icon in your address bar.) Tj ET',
    '0.85 0.89 0.95 RG 0.8 w 54 378 m 558 378 l S',
    'BT /F1 9.5 Tf 54 358 Td (Tip: Drag and drop cards to arrange them manually, or drop onto any folder to move.) Tj ET'
  ];
  const stream = lines.join('\n');
  const objects = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj',
    `4 0 obj << /Length ${stream.length} >> stream\n${stream}\nendstream endobj`,
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj'
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += obj + '\n';
  }
  const xrefPos = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i < offsets.length; i++) {
    pdf += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;
  return new Blob([pdf], { type: 'application/pdf' });
}

// Synthesize a gentle, pleasant 2.2-second ambient chord WAV chime
function makeSampleWavBlob() {
  const sampleRate = 22050;
  const duration = 2.2;
  const numSamples = Math.floor(sampleRate * duration);
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);
  const writeStr = (off, s) => { for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i)); };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  const notes = [523.25, 659.25, 783.99, 987.77]; // Cmaj7 arpeggiated chime
  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    let sample = 0;
    notes.forEach((freq, idx) => {
      const start = idx * 0.14;
      if (t >= start) {
        const dt = t - start;
        const env = Math.min(dt / 0.02, 1) * Math.exp(-dt * 2.1);
        sample += Math.sin(2 * Math.PI * freq * dt) * env * 0.22;
      }
    });
    const clamped = Math.max(-1, Math.min(1, sample));
    view.setInt16(44 + i * 2, clamped * 32767, true);
  }
  return new Blob([buffer], { type: 'audio/wav' });
}

const SAMPLE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 720" width="1200" height="720">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0F172A"/>
      <stop offset="50%" stop-color="#1E3A8A"/>
      <stop offset="100%" stop-color="#0EA5E9"/>
    </linearGradient>
    <linearGradient id="hill1" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#38BDF8" stop-opacity="0.55"/>
      <stop offset="100%" stop-color="#0F172A" stop-opacity="0.95"/>
    </linearGradient>
    <linearGradient id="hill2" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#6366F1" stop-opacity="0.65"/>
      <stop offset="100%" stop-color="#0B1120"/>
    </linearGradient>
    <radialGradient id="sun" cx="72%" cy="30%" r="24%">
      <stop offset="0%" stop-color="#FEF3C7" stop-opacity="0.95"/>
      <stop offset="45%" stop-color="#38BDF8" stop-opacity="0.35"/>
      <stop offset="100%" stop-color="#38BDF8" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1200" height="720" fill="url(#sky)"/>
  <circle cx="860" cy="215" r="240" fill="url(#sun)"/>
  <circle cx="860" cy="215" r="68" fill="#F8FAFC" fill-opacity="0.92"/>
  <path d="M0 470 Q240 340 480 430 T980 360 T1200 420 L1200 720 L0 720 Z" fill="url(#hill1)"/>
  <path d="M0 540 Q300 430 620 510 T1200 460 L1200 720 L0 720 Z" fill="url(#hill2)"/>
  <g fill="#FFFFFF" fill-opacity="0.88">
    <circle cx="160" cy="120" r="2.2"/><circle cx="290" cy="90" r="1.8"/><circle cx="440" cy="150" r="2"/>
    <circle cx="570" cy="80" r="2.4"/><circle cx="690" cy="130" r="1.6"/><circle cx="1040" cy="110" r="2"/>
    <circle cx="1110" cy="195" r="1.8"/><circle cx="120" cy="240" r="1.5"/>
  </g>
  <rect x="70" y="68" width="228" height="44" rx="22" fill="#FFFFFF" fill-opacity="0.14"/>
  <text x="94" y="96" font-family="system-ui,sans-serif" font-size="18" font-weight="600" fill="#F8FAFC">Folio Visual Concept</text>
  <text x="70" y="618" font-family="system-ui,sans-serif" font-size="44" font-weight="700" fill="#FFFFFF">Calm Workspace</text>
  <text x="70" y="656" font-family="system-ui,sans-serif" font-size="20" fill="#CBD5E1">Sample SVG artwork · Pinch, zoom, or rotate in Quick Look</text>
</svg>`;

const WELCOME_MD = `# Welcome to Folio

**Folio** is your fast, offline-first file manager built for both **phones** and **computers** — and ready to install as an app.

## What you can do right now
- [x] **Instant Quick Look previews** — Images (zoom & rotate), PDFs, Markdown, Code, CSV tables, JSON, Audio & Video.
- [x] **Full-text fast search** — Matches filenames, folders, tags, notes, and text inside your files.
- [x] **Manual arrangement** — Drag and drop files to reorder them or drop them onto any folder to move.
- [x] **Color labels & tags** — Group related files visually without rigid folder hierarchies.
- [x] **Bulk ZIP export** — Select multiple files and download them as a real \`.zip\` archive.
- [x] **Offline local storage** — Files stay privately inside your browser's IndexedDB.

## Install as an App
| Platform | Steps |
| :--- | :--- |
| Android (Chrome / Edge) | Tap **Install App** in the sidebar or browser menu → **Install app** |
| iPhone / iPad (Safari) | Tap **Share** → **Add to Home Screen** |
| Windows / macOS | Click the **Install** icon in your browser address bar |

> **Tip:** Press \`Ctrl+K\` (or \`⌘K\`) anytime on desktop for the Command Palette, or click **Edit** in the preview header to modify this note live!
`;

const ROADMAP_MD = `# Q1 Product Roadmap

## Priorities
1. Finalize mobile bottom-sheet actions and safe-area layout
2. Ship keyboard navigation across grid, list, and Quick Look
3. Test offline caching via Service Worker on Android & desktop

## Checklist
- [x] Responsive desktop sidebar + mobile drawer
- [x] Drag-and-drop manual card ordering
- [x] Pure-JS ZIP export for selected files
- [ ] Optional encrypted cloud sync folder
`;

const BUDGET_CSV = `Item,Category,Estimated,Actual,Status
Domain & Hosting,Infrastructure,45,38,Paid
Design Assets,Creative,120,95,Paid
User Testing,Research,200,0,Planned
SSL Certificate,Security,0,0,Free
Analytics Tool,Software,60,60,Active
Mobile Device QA,Testing,150,110,In Progress`;

const PALETTE_JSON = JSON.stringify({
  name: 'Folio Design Tokens',
  version: '1.0.0',
  themes: {
    light: { bg: '#F5F7FB', surface: '#FFFFFF', text: '#0F172A', accent: '#2F6FED' },
    dark: { bg: '#0B1120', surface: '#111A2E', text: '#F1F5F9', accent: '#5B8DEF' }
  },
  shortcuts: {
    search: '/',
    commandPalette: 'Mod+K',
    quickPreview: 'Space',
    undo: 'Mod+Z'
  }
}, null, 2);

const SNIPPET_JS = `// Quick example: filter & sort files by relevance
export function rankFiles(files, query) {
  const q = query.trim().toLowerCase();
  if (!q) return files;
  return files
    .map((file) => {
      const name = file.name.toLowerCase();
      let score = 0;
      if (name === q) score += 100;
      else if (name.startsWith(q)) score += 60;
      else if (name.includes(q)) score += 30;
      if ((file.tags || []).some((t) => t.toLowerCase().includes(q))) score += 20;
      if ((file.searchText || '').includes(q)) score += 10;
      return { file, score };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((item) => item.file);
}
`;

export function createSampleWorkspace() {
  const now = Date.now();
  const fDocs = { id: uid('fld'), name: 'Documents', parentId: null, color: '#3B82F6', order: 0, createdAt: now - 86400000 * 5, isSample: true };
  const fMedia = { id: uid('fld'), name: 'Media & Art', parentId: null, color: '#8B5CF6', order: 1, createdAt: now - 86400000 * 4, isSample: true };
  const fProjects = { id: uid('fld'), name: 'Projects', parentId: null, color: '#10B981', order: 2, createdAt: now - 86400000 * 3, isSample: true };
  const fNotes = { id: uid('fld'), name: 'Notes', parentId: fDocs.id, color: '#F59E0B', order: 0, createdAt: now - 86400000 * 2, isSample: true };

  const makeFile = ({ name, folderId, mime, blob, tags = [], color = null, starred = false, note = '', searchText = '', order = 0, ageMs = 0 }) => ({
    meta: {
      id: uid('file'),
      name,
      folderId,
      mime,
      size: blob.size,
      tags,
      color,
      starred,
      note,
      order,
      searchText: searchText.toLowerCase().slice(0, 12000),
      createdAt: now - ageMs,
      updatedAt: now - ageMs,
      trashed: false,
      trashedAt: null,
      isSample: true
    },
    blob
  });

  const files = [
    makeFile({
      name: 'Welcome to Folio.md',
      folderId: null,
      mime: 'text/markdown',
      blob: new Blob([WELCOME_MD], { type: 'text/markdown' }),
      tags: ['guide', 'start'],
      color: 'blue',
      starred: true,
      note: 'Quick overview and app installation guide.',
      searchText: WELCOME_MD,
      order: 0,
      ageMs: 60000 * 2
    }),
    makeFile({
      name: 'Folio Quick Reference.pdf',
      folderId: fDocs.id,
      mime: 'application/pdf',
      blob: makeSamplePdfBlob(),
      tags: ['reference', 'shortcuts'],
      color: 'red',
      starred: true,
      note: 'One-page printable cheat sheet for shortcuts and PWA install.',
      searchText: 'folio quick reference keyboard shortcuts install app android iphone desktop',
      order: 0,
      ageMs: 3600000 * 3
    }),
    makeFile({
      name: 'Calm Workspace Concept.svg',
      folderId: fMedia.id,
      mime: 'image/svg+xml',
      blob: new Blob([SAMPLE_SVG], { type: 'image/svg+xml' }),
      tags: ['design', 'wallpaper'],
      color: 'violet',
      starred: true,
      note: 'Vector landscape artwork. Try zooming and rotating inside Quick Look.',
      searchText: SAMPLE_SVG,
      order: 0,
      ageMs: 3600000 * 5
    }),
    makeFile({
      name: 'Ambient Chime.wav',
      folderId: fMedia.id,
      mime: 'audio/wav',
      blob: makeSampleWavBlob(),
      tags: ['audio', 'ui-sound'],
      color: 'amber',
      note: 'Synthesized Cmaj7 notification chime.',
      searchText: 'ambient chime wav audio notification sound',
      order: 1,
      ageMs: 3600000 * 8
    }),
    makeFile({
      name: 'Q1 Roadmap.md',
      folderId: fNotes.id,
      mime: 'text/markdown',
      blob: new Blob([ROADMAP_MD], { type: 'text/markdown' }),
      tags: ['planning', 'q1'],
      color: 'emerald',
      note: 'Upcoming priorities and checklist.',
      searchText: ROADMAP_MD,
      order: 0,
      ageMs: 86400000
    }),
    makeFile({
      name: 'Project Budget.csv',
      folderId: fDocs.id,
      mime: 'text/csv',
      blob: new Blob([BUDGET_CSV], { type: 'text/csv' }),
      tags: ['finance', 'table'],
      color: 'emerald',
      note: 'Switch between Table view and Raw CSV inside the preview.',
      searchText: BUDGET_CSV,
      order: 1,
      ageMs: 86400000 * 2
    }),
    makeFile({
      name: 'design-tokens.json',
      folderId: fProjects.id,
      mime: 'application/json',
      blob: new Blob([PALETTE_JSON], { type: 'application/json' }),
      tags: ['theme', 'code'],
      color: 'blue',
      note: 'Theme colors and keyboard shortcut map.',
      searchText: PALETTE_JSON,
      order: 0,
      ageMs: 86400000 * 2.5
    }),
    makeFile({
      name: 'rank-files.js',
      folderId: fProjects.id,
      mime: 'text/javascript',
      blob: new Blob([SNIPPET_JS], { type: 'text/javascript' }),
      tags: ['code', 'search'],
      color: 'rose',
      note: 'Example search relevance helper.',
      searchText: SNIPPET_JS,
      order: 1,
      ageMs: 86400000 * 3
    })
  ];

  return { folders: [fDocs, fMedia, fProjects, fNotes], files };
}
