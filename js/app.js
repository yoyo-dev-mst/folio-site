// Folio — Main application controller
import { icon, fileCategoryIcon } from './icons.js';
import {
  uid, escapeHtml, getCategory, getExt, getMimeFromName, isTextEditable,
  formatBytes, formatRelativeDate, downloadBlob, debounce, highlightText,
  buildZip, sha256Hex, COLOR_LABELS, FOLDER_COLORS
} from './utils.js';
import {
  saveFolder, deleteFolderRecord,
  saveFile, saveFilesBatch, getFileBlob, deleteFilePermanently,
  getStorageEstimate, loadWorkspace, getMeta, setMeta, deleteMeta,
  blobToBase64, dataUrlToBlob, isMemoryFallback
} from './db.js';
import {
  isPro, PRO_FEATURES, PRO_PLANS, ACCENT_PRESETS, isBillingConfigured,
  startCheckout, getAccent, applyAccent, setProEntitlement
} from './pro.js';
import {
  isLocalFolderSupported, pickLocalFolder, scanLocalFolder,
  readLocalFileBlob, writeLocalFileText
} from './fs-bridge.js';
import { t, getLang, setLang, applyDocumentLang, LOCALES } from './i18n.js';
import { parseSearchQuery } from './search.js';
import { groupBySize, groupDuplicates } from './duplicates.js';
import {
  getCachedThumbUrl, setCachedThumbUrl, evictThumbUrl,
  thumbStamp, makeThumbnail, isThumbable
} from './thumbs.js';
import { initPWA, applyUpdate } from './pwa.js';

const TYPE_FILTERS = [
  { id: 'image', label: 'Images', ico: 'image' },
  { id: 'pdf', label: 'PDFs', ico: 'filePdf' },
  { id: 'text', label: 'Docs', ico: 'fileText' },
  { id: 'code', label: 'Code', ico: 'fileCode' },
  { id: 'audio', label: 'Audio', ico: 'audio' },
  { id: 'video', label: 'Video', ico: 'video' }
];

const state = {
  folders: [],
  files: [],
  // Optional mounted local folder (File System Access API)
  localMount: null, // { rootName, handle, folders, files }
  view: 'all',      // all | recent | starred | inbox | trash | folder
  currentFolderId: null,
  typeFilter: null,
  colorFilter: null,
  tagFilter: null,
  searchQuery: '',
  sortBy: 'manual',
  layout: 'grid',   // grid | list
  selectMode: false,
  selectedIds: new Set(),
  focusedId: null,
  lastSelectedId: null,
  visibleFiles: [],
  theme: 'light',
  online: navigator.onLine !== false,
  undoStack: [],
  deferredInstallPrompt: null,
  waitingWorker: null,
  storageQuota: null, // { quota, ts }
  dragFileId: null,
  dragCounter: 0
};

let previewCtrl = null;
let PreviewController = null;
let previewLoadPromise = null;
let thumbJob = 0;
let thumbObserver = null;

function ensurePreviewController() {
  if (PreviewController) return Promise.resolve(PreviewController);
  if (!previewLoadPromise) {
    previewLoadPromise = import('./preview.js')
      .then((mod) => { PreviewController = mod.PreviewController; return PreviewController; })
      .catch((err) => { previewLoadPromise = null; throw err; });
  }
  return previewLoadPromise;
}

function evictThumb(id) {
  evictThumbUrl(id);
  deleteMeta(`thumb:${id}`).catch(() => {});
}

// DOM refs
const $ = (sel) => document.querySelector(sel);
const els = {
  sidebar: $('#sidebar'),
  drawerBackdrop: $('#drawer-backdrop'),
  navViews: $('#nav-views'),
  navFolders: $('#nav-folders'),
  navTypes: $('#nav-types'),
  navColors: $('#nav-colors'),
  navTags: $('#nav-tags'),
  navTagsSection: $('#nav-tags-section'),
  navTools: $('#nav-tools'),
  breadcrumbs: $('#breadcrumbs'),
  searchWrap: $('#search-wrap'),
  searchInput: $('#search-input'),
  searchClear: $('#search-clear'),
  filterPills: $('#filter-pills'),
  itemCount: $('#item-count'),
  sortSelect: $('#sort-select'),
  contentArea: $('#content-area'),
  canvas: $('#canvas'),
  bulkBar: $('#bulk-bar'),
  bulkCountNum: $('#bulk-count-num'),
  bulkBtns: $('#bulk-btns'),
  bottomNav: $('#bottom-nav'),
  dropOverlay: $('#drop-overlay'),
  dropTargetLabel: $('#drop-target-label'),
  modalRoot: $('#modal-root'),
  cmdRoot: $('#cmd-root'),
  toastStack: $('#toast-stack'),
  inputFiles: $('#input-files'),
  inputFolder: $('#input-folder'),
  inputBackup: $('#input-backup'),
  localBanner: $('#local-banner'),
  localBannerText: $('#local-banner-text'),
  workspaceBadge: $('#workspace-badge'),
  storageVal: $('#storage-val'),
  storageFill: $('#storage-fill'),
  btnInstallApp: $('#btn-install-app'),
  btnThemeToggle: $('#btn-theme-toggle'),
  btnSelectMode: $('#btn-select-mode'),
  btnViewGrid: $('#btn-view-grid'),
  btnViewList: $('#btn-view-list'),
  btnLangToggle: $('#btn-lang-toggle'),
  netPill: $('#net-pill')
};

// Localize static markup declared with data-i18n* attributes
function localizeStatic() {
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    el.textContent = t(el.dataset.i18n);
  });
  document.querySelectorAll('[data-i18n-html]').forEach((el) => {
    el.innerHTML = t(el.dataset.i18nHtml);
  });
  document.querySelectorAll('[data-i18n-title]').forEach((el) => {
    el.setAttribute('title', t(el.dataset.i18nTitle));
  });
  document.querySelectorAll('[data-i18n-aria-label]').forEach((el) => {
    el.setAttribute('aria-label', t(el.dataset.i18nAriaLabel));
  });
  document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
    el.setAttribute('placeholder', t(el.dataset.i18nPlaceholder));
  });
  document.title = t('Folio — Quick File Manager');
  const desc = document.querySelector('meta[name="description"]');
  if (desc) desc.setAttribute('content', t('Fast, offline-first file manager with built-in quick previews, smart search, folders, tags, and drag-and-drop arrangement. Works on phone and computer and installs as an app.'));
  if (els.btnLangToggle) {
    const next = getLang() === 'ar' ? 'en' : 'ar';
    els.btnLangToggle.textContent = getLang() === 'ar' ? 'EN' : 'ع';
    els.btnLangToggle.setAttribute('title', t('Switch language to {lang}', { lang: LOCALES[next].name }));
    els.btnLangToggle.setAttribute('aria-label', t('Switch language'));
  }
  if (els.netPill) els.netPill.textContent = t('Offline');
  // Localize <select> options
  els.sortSelect.querySelectorAll('option[data-i18n]').forEach((opt) => {
    opt.textContent = t(opt.dataset.i18n);
  });
}

async function toggleLanguage() {
  const next = getLang() === 'ar' ? 'en' : 'ar';
  setLang(next);
  applyDocumentLang(next);
  closeModal();
  closeCommandPalette();
  if (previewCtrl?.isOpen) previewCtrl.close({ skipSave: true });
  localizeStatic();
  render();
  syncThemeColor();
}

async function handleUpdateReady(worker) {
  state.waitingWorker = worker;
  const msg = t('A new version is available');
  showActionToast(msg, t('Reload'), () => applyUpdate(worker), 12000);
}

function updateNetworkUI(isOffline) {
  state.online = !isOffline;
  if (els.netPill) els.netPill.classList.toggle('hidden', !isOffline);
  renderLocalBanner();
}

// Toast with one action button (used for updates)
function showActionToast(message, actionLabel, onAction, duration = 6000) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.innerHTML = `<span>${escapeHtml(message)}</span>`;
  const btn = document.createElement('button');
  btn.className = 'toast-undo';
  btn.textContent = actionLabel;
  btn.onclick = () => { el.remove(); onAction(); };
  el.appendChild(btn);
  els.toastStack.appendChild(el);
  if (duration > 0) setTimeout(() => el.remove(), duration);
}

function activeFolders() {
  return state.localMount ? state.localMount.folders : state.folders;
}

function activeFiles() {
  return state.localMount ? state.localMount.files : state.files;
}

function getFolderChain(folderId) {
  const folders = activeFolders();
  const chain = [];
  let cur = folders.find((f) => f.id === folderId);
  let guard = 0;
  while (cur && guard++ < 20) {
    chain.unshift(cur);
    cur = cur.parentId ? folders.find((f) => f.id === cur.parentId) : null;
  }
  return chain;
}

function getFolderPath(folderId) {
  if (!folderId) return state.localMount ? state.localMount.rootName : 'All Files';
  return getFolderChain(folderId).map((f) => f.name).join(' / ') || 'All Files';
}

// POSIX-style folder path used inside exported ZIP archives
function getFolderZipPath(folderId) {
  return getFolderChain(folderId).map((f) => f.name.replace(/[\\/]/g, '-')).join('/');
}

// Reset view-specific hiding so newly added items are immediately visible
function revealAfterAdd() {
  if (state.searchQuery.trim() || els.searchInput.value) {
    state.searchQuery = '';
    els.searchInput.value = '';
    syncSearchUI();
  }
  state.typeFilter = null;
  state.colorFilter = null;
  state.tagFilter = null;
  if (state.view === 'trash' || state.view === 'starred') {
    state.view = 'all';
    state.currentFolderId = null;
  }
}

function toast(message, undoFn = null, duration = 4200) {
  if (undoFn) state.undoStack.push({ message, undoFn });
  if (state.undoStack.length > 20) state.undoStack.shift();
  const el = document.createElement('div');
  el.className = 'toast';
  el.innerHTML = `<span>${escapeHtml(message)}</span>`;
  if (undoFn) {
    const btn = document.createElement('button');
    btn.className = 'toast-undo';
    btn.textContent = 'Undo';
    btn.onclick = () => {
      el.remove();
      const idx = state.undoStack.findIndex((u) => u.undoFn === undoFn);
      if (idx !== -1) state.undoStack.splice(idx, 1);
      undoFn();
    };
    el.appendChild(btn);
  }
  els.toastStack.appendChild(el);
  setTimeout(() => el.remove(), duration);
}

// Theme management
function savePref(key, value) {
  try { localStorage.setItem(`folio_${key}`, value); } catch {}
}

function setLayout(layout) {
  state.layout = layout === 'list' ? 'list' : 'grid';
  savePref('layout', state.layout);
  render();
}

function syncThemeColor() {
  const metaTheme = $('#meta-theme-color');
  if (!metaTheme) return;
  const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
  metaTheme.setAttribute('content', state.theme === 'dark' ? '#0B1120' : (accent || '#2F6FED'));
}

function applyTheme(theme) {
  state.theme = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', state.theme);
  syncThemeColor();
  els.btnThemeToggle.innerHTML = icon(state.theme === 'dark' ? 'sun' : 'moon', 18);
  try { localStorage.setItem('folio_theme', state.theme); } catch {}
}

function initStaticIcons() {
  document.querySelectorAll('[data-ico]').forEach((el) => {
    el.innerHTML = icon(el.dataset.ico, 17);
  });
  $('#btn-open-drawer').innerHTML = icon('menu', 21);
  $('#close-drawer-btn').innerHTML = icon('x', 20);
  $('#btn-new-folder-side').innerHTML = icon('folderPlus', 15);
  $('#search-ico').innerHTML = icon('search', 16);
  $('#search-clear').innerHTML = icon('x', 15);
  $('#btn-cmd-palette').innerHTML = icon('command', 17);
  $('#btn-mobile-add').innerHTML = icon('plus', 21);
  $('#sort-ico').innerHTML = icon('sort', 14);
  els.btnViewGrid.innerHTML = icon('grid', 15);
  els.btnViewList.innerHTML = icon('list', 15);
  els.btnSelectMode.innerHTML = icon('checkSquare', 16);
  $('#drop-ico').innerHTML = icon('upload', 30);
  $('#local-banner-ico').innerHTML = icon('hardDrive', 16);
}

// Compute filtered & sorted visible folders and files
function getVisibleItems() {
  const parsed = parseSearchQuery(state.searchQuery);
  const q = parsed.text;
  const hasTokenFilters = parsed.tokens.length > 0;
  const hasFilters = Boolean(q || hasTokenFilters || state.typeFilter || state.colorFilter || state.tagFilter);
  const allFolders = activeFolders();
  const allFiles = activeFiles();

  const byOrder = (a, b) => (a.order ?? 0) - (b.order ?? 0) || a.name.localeCompare(b.name);
  const noTypeFilters = !state.typeFilter && !state.colorFilter && !state.tagFilter && !hasTokenFilters;
  let visibleFolders = [];
  if (noTypeFilters && state.view === 'folder') {
    visibleFolders = allFolders.filter((f) => (f.parentId || null) === state.currentFolderId);
    if (q) visibleFolders = visibleFolders.filter((f) => f.name.toLowerCase().includes(q) || getFolderPath(f.id).toLowerCase().includes(q));
    visibleFolders.sort(byOrder);
  } else if (noTypeFilters && state.view === 'all') {
    visibleFolders = q
      ? allFolders.filter((f) => f.name.toLowerCase().includes(q) || getFolderPath(f.id).toLowerCase().includes(q)).slice(0, 8)
      : allFolders.filter((f) => !f.parentId).sort(byOrder);
  }

  // Every view keeps its own scope (starred, unfiled, folder, recent, trash)
  // even while searching or filtering by type / label / tag.
  const recentCutoff = Date.now() - 1000 * 60 * 60 * 24 * 14;
  let list = allFiles.filter((f) => {
    if (state.view === 'trash') return !!f.trashed;
    if (f.trashed) return false;
    if (state.view === 'starred' && !f.starred) return false;
    if (state.view === 'inbox' && f.folderId !== null) return false;
    if (state.view === 'folder' && f.folderId !== state.currentFolderId) return false;
    if (state.view === 'recent' && (f.updatedAt || 0) < recentCutoff) return false;
    return true;
  });

  if (state.typeFilter) {
    list = list.filter((f) => getCategory(f.mime, f.name) === state.typeFilter);
  }
  if (state.colorFilter) {
    list = list.filter((f) => f.color === state.colorFilter);
  }
  if (state.tagFilter) {
    list = list.filter((f) => (f.tags || []).includes(state.tagFilter));
  }

  // Smart query tokens (type:, ext:, tag:, star:, folder:, size:)
  if (hasTokenFilters) {
    if (parsed.category) list = list.filter((f) => getCategory(f.mime, f.name) === parsed.category);
    if (parsed.ext) list = list.filter((f) => getExt(f.name) === parsed.ext);
    if (parsed.tag) list = list.filter((f) => (f.tags || []).some((x) => String(x).toLowerCase() === parsed.tag));
    if (parsed.starred !== null) list = list.filter((f) => Boolean(f.starred) === parsed.starred);
    if (parsed.folder) list = list.filter((f) => getFolderPath(f.folderId).toLowerCase().includes(parsed.folder));
    if (parsed.minSize !== null) list = list.filter((f) => (f.size || 0) >= parsed.minSize);
    if (parsed.maxSize !== null) list = list.filter((f) => (f.size || 0) <= parsed.maxSize);
  }

  // Fast relevance search across name, folder, tags, note, and file content
  const snippetMap = new Map();
  if (q) {
    const scored = [];
    for (const f of list) {
      const name = (f.name || '').toLowerCase();
      const folderName = getFolderPath(f.folderId).toLowerCase();
      const tagsStr = (f.tags || []).join(' ').toLowerCase();
      const noteStr = (f.note || '').toLowerCase();
      const textStr = f.searchText || '';
      let score = 0;
      if (name === q) score += 100;
      else if (name.startsWith(q)) score += 60;
      else if (name.includes(q)) score += 40;
      if (tagsStr.includes(q)) score += 25;
      if (folderName.includes(q)) score += 15;
      if (noteStr.includes(q)) score += 15;
      if (textStr.includes(q)) {
        score += 12;
        const pos = textStr.indexOf(q);
        const start = Math.max(0, pos - 28);
        const end = Math.min(textStr.length, pos + q.length + 52);
        const raw = (start > 0 ? '…' : '') + textStr.slice(start, end).replace(/\s+/g, ' ') + (end < textStr.length ? '…' : '');
        snippetMap.set(f.id, raw);
      }
      if (score > 0) scored.push({ f, score });
    }
    scored.sort((a, b) => b.score - a.score || (b.f.updatedAt || 0) - (a.f.updatedAt || 0));
    list = scored.map((s) => s.f);
  } else {
    list = sortFiles(list);
  }

  return { folders: visibleFolders, files: list, snippetMap, parsed, hasFilters };
}

function sortFiles(list) {
  const arr = [...list];
  if (state.view === 'recent' && state.sortBy === 'manual') {
    return arr.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  }
  switch (state.sortBy) {
    case 'manual':
      return arr.sort((a, b) => (a.order ?? 999999) - (b.order ?? 999999) || (b.updatedAt || 0) - (a.updatedAt || 0));
    case 'updated-desc':
      return arr.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    case 'updated-asc':
      return arr.sort((a, b) => (a.updatedAt || 0) - (b.updatedAt || 0));
    case 'name-asc':
      return arr.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    case 'name-desc':
      return arr.sort((a, b) => b.name.localeCompare(a.name, undefined, { numeric: true }));
    case 'size-desc':
      return arr.sort((a, b) => (b.size || 0) - (a.size || 0));
    case 'size-asc':
      return arr.sort((a, b) => (a.size || 0) - (b.size || 0));
    case 'type-asc':
      return arr.sort((a, b) => getCategory(a.mime, a.name).localeCompare(getCategory(b.mime, b.name)) || a.name.localeCompare(b.name));
    default:
      return arr;
  }
}

// Navigation & Drawer
function setView(view, folderId = null) {
  state.view = view;
  state.currentFolderId = view === 'folder' ? folderId : null;
  state.selectedIds.clear();
  state.focusedId = null;
  closeDrawer();
  render();
}

function openDrawer() {
  els.sidebar.classList.add('open');
  els.drawerBackdrop.classList.add('open');
}

function closeDrawer() {
  els.sidebar.classList.remove('open');
  els.drawerBackdrop.classList.remove('open');
}

// Full UI render
function render() {
  renderSidebar();
  renderBreadcrumbs();
  renderFilterPills();
  renderControls();
  renderMainContent();
  renderBulkBar();
  renderBottomNav();
  renderLocalBanner();
  updateStorageInfo();
}

function renderLocalBanner() {
  if (state.localMount) {
    els.localBanner.classList.remove('hidden');
    els.localBannerText.textContent = t('Mounted folder: {name} ({n} files)', { name: state.localMount.rootName, n: state.localMount.files.length });
    els.workspaceBadge.textContent = t('Local · {name}', { name: state.localMount.rootName });
  } else {
    els.localBanner.classList.add('hidden');
    els.workspaceBadge.textContent = t('Offline Workspace');
  }
}

function renderSidebar() {
  const files = activeFiles();
  const live = files.filter((f) => !f.trashed);
  const views = [
    { id: 'all', label: t('All Files'), ico: 'layers', count: live.length },
    { id: 'recent', label: t('Recents'), ico: 'clock', count: live.filter((f) => (f.updatedAt || 0) >= Date.now() - 86400000 * 14).length },
    { id: 'starred', label: t('Starred'), ico: 'star', count: live.filter((f) => f.starred).length },
    { id: 'inbox', label: t('Unfiled'), ico: 'inbox', count: live.filter((f) => f.folderId === null).length },
    ...(state.localMount ? [] : [{ id: 'trash', label: t('Trash'), ico: 'trash', count: files.filter((f) => f.trashed).length }])
  ];

  els.navViews.innerHTML = views.map((v) => `
    <li>
      <button class="nav-item ${state.view === v.id && !state.typeFilter && !state.colorFilter && !state.tagFilter ? 'active' : ''}" data-nav-view="${v.id}" ${v.id === 'inbox' ? 'data-drop-folder="__root__"' : ''}>
        ${icon(v.ico, 17)}
        <span class="nav-title">${v.label}</span>
        ${v.count ? `<span class="nav-badge">${v.count}</span>` : ''}
      </button>
    </li>
  `).join('');

  els.navViews.querySelectorAll('[data-nav-view]').forEach((btn) => {
    btn.onclick = () => {
      state.typeFilter = null;
      state.colorFilter = null;
      state.tagFilter = null;
      setView(btn.dataset.navView);
    };
    if (btn.dataset.dropFolder) attachFolderDropTarget(btn, null);
  });

  // Folder tree (2+ levels cleanly indented)
  const folders = activeFolders();
  const countInFolder = (fid) => live.filter((f) => f.folderId === fid).length;
  const renderBranch = (parentId, depth = 0) => {
    return folders
      .filter((f) => (f.parentId || null) === parentId)
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.name.localeCompare(b.name))
      .map((f) => {
        const c = countInFolder(f.id);
        const active = state.view === 'folder' && state.currentFolderId === f.id;
        return `
          <li>
            <button class="nav-item ${active ? 'active' : ''}" style="padding-left:${10 + depth * 16}px" data-nav-folder="${f.id}">
              <span class="nav-dot" style="background:${escapeHtml(f.color || '#3B82F6')}"></span>
              <span class="nav-title">${escapeHtml(f.name)}</span>
              ${c ? `<span class="nav-badge">${c}</span>` : ''}
            </button>
          </li>
          ${renderBranch(f.id, depth + 1)}
        `;
      }).join('');
  };

  els.navFolders.innerHTML = renderBranch(null) || `<li class="muted" style="padding:4px 10px;font-size:12px;">${t('No folders yet')}</li>`;
  els.navFolders.querySelectorAll('[data-nav-folder]').forEach((btn) => {
    const fid = btn.dataset.navFolder;
    btn.onclick = () => {
      state.typeFilter = null; state.colorFilter = null; state.tagFilter = null;
      setView('folder', fid);
    };
    attachFolderDropTarget(btn, fid);
  });

  // Type chips
  els.navTypes.innerHTML = TYPE_FILTERS.map((tf) => `
    <button class="type-chip ${state.typeFilter === tf.id ? 'active' : ''}" data-type="${tf.id}">
      ${icon(tf.ico, 14)}<span>${t(tf.label)}</span>
    </button>
  `).join('');
  els.navTypes.querySelectorAll('[data-type]').forEach((btn) => {
    btn.onclick = () => {
      state.typeFilter = state.typeFilter === btn.dataset.type ? null : btn.dataset.type;
      closeDrawer();
      render();
    };
  });

  // Color label dots
  els.navColors.innerHTML = COLOR_LABELS.map((c) => `
    <button class="color-filter-dot ${state.colorFilter === c.id ? 'active' : ''}" data-color="${c.id}" style="background:${c.hex}" title="${t('Filter by {name}', { name: t(c.name) })}"></button>
  `).join('');
  els.navColors.querySelectorAll('[data-color]').forEach((btn) => {
    btn.onclick = () => {
      state.colorFilter = state.colorFilter === btn.dataset.color ? null : btn.dataset.color;
      closeDrawer();
      render();
    };
  });

  // Tag cloud
  const tagCounts = new Map();
  live.forEach((f) => (f.tags || []).forEach((t) => tagCounts.set(t, (tagCounts.get(t) || 0) + 1)));
  const sortedTags = Array.from(tagCounts.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  els.navTags.innerHTML = sortedTags.map(([tag, count]) => `
    <button class="tag-chip ${state.tagFilter === tag ? 'active' : ''}" data-tag="${escapeHtml(tag)}">#${escapeHtml(tag)} <span style="opacity:.6">${count}</span></button>
  `).join('') || `<span class="muted" style="font-size:12px;">${t('Add tags to organize faster')}</span>`;
  els.navTags.querySelectorAll('[data-tag]').forEach((btn) => {
    btn.onclick = () => {
      state.tagFilter = state.tagFilter === btn.dataset.tag ? null : btn.dataset.tag;
      closeDrawer();
      render();
    };
  });

  // Tools
  const tools = [
    { id: 'local', label: t(state.localMount ? 'Switch local folder' : 'Open local folder'), ico: 'hardDrive' },
    { id: 'duplicates', label: t('Find duplicates'), ico: 'copy' },
    { id: 'insights', label: t('Workspace insights'), ico: 'layers', pro: true },
    { id: 'zip', label: t('Export all as ZIP'), ico: 'archive' },
    { id: 'backup', label: t('Backup workspace'), ico: 'download' },
    { id: 'restore', label: t('Import backup'), ico: 'upload' },
    { id: 'shortcuts', label: t('Keyboard shortcuts'), ico: 'keyboard' }
  ];
  els.navTools.innerHTML = tools.map((tool) => `
    <li><button class="nav-item" data-tool="${tool.id}">${icon(tool.ico, 16)}<span class="nav-title">${tool.label}</span>${tool.pro ? `<span class="pro-pill">PRO</span>` : ''}</button></li>
  `).join('');
  els.navTools.querySelectorAll('[data-tool]').forEach((btn) => {
    btn.onclick = () => {
      closeDrawer();
      const id = btn.dataset.tool;
      if (id === 'local') mountLocalFolderAction();
      else if (id === 'duplicates') findDuplicatesAction();
      else if (id === 'insights') requirePro(t('Workspace insights'), openInsightsModal);
      else if (id === 'zip') exportZipAction(activeFiles().filter((f) => !f.trashed));
      else if (id === 'backup') exportBackupAction();
      else if (id === 'restore') els.inputBackup.click();
      else if (id === 'shortcuts') openShortcutsModal();
    };
  });
}

function renderBreadcrumbs() {
  const labels = {
    all: t('All Files'), recent: t('Recents'), starred: t('Starred'),
    inbox: t('Unfiled'), trash: t('Trash')
  };
  if (state.view !== 'folder') {
    els.breadcrumbs.innerHTML = `<button class="crumb-btn current">${escapeHtml(labels[state.view] || t('All Files'))}</button>`;
    return;
  }
  const chain = getFolderChain(state.currentFolderId);
  let html = `<button class="crumb-btn" data-crumb="__root__">${icon('home', 15)}<span>${state.localMount ? escapeHtml(state.localMount.rootName) : t('All Files')}</span></button>`;
  chain.forEach((f, idx) => {
    const sepIco = getLang() === 'ar' ? 'chevronLeft' : 'chevronRight';
    html += `<span class="crumb-sep">${icon(sepIco, 14)}</span>`;
    html += `<button class="crumb-btn ${idx === chain.length - 1 ? 'current' : ''}" data-crumb="${f.id}">${escapeHtml(f.name)}</button>`;
  });
  els.breadcrumbs.innerHTML = html;
  els.breadcrumbs.querySelectorAll('[data-crumb]').forEach((btn) => {
    const cid = btn.dataset.crumb;
    btn.onclick = () => cid === '__root__' ? setView('all') : setView('folder', cid);
    attachFolderDropTarget(btn, cid === '__root__' ? null : cid);
  });
}

function removeSearchToken(raw) {
  const current = els.searchInput.value;
  const idx = current.indexOf(raw);
  const next = idx === -1
    ? current
    : (current.slice(0, idx) + current.slice(idx + raw.length)).replace(/\s{2,}/g, ' ').trim();
  els.searchInput.value = next;
  state.searchQuery = next;
  syncSearchUI();
  render();
}

function renderFilterPills() {
  const pills = [];
  const parsed = parseSearchQuery(state.searchQuery);
  const tokenLabels = {
    type: t('Type'), ext: 'EXT', tag: '#', star: '★', folder: t('Folder'), size: t('Size')
  };
  for (const tok of parsed.tokens) {
    pills.push(`<button class="f-pill active" data-remove-token="${escapeHtml(tok.raw)}" title="${escapeHtml(tok.raw)}">${tokenLabels[tok.key] || tok.key}: ${escapeHtml(String(tok.value))} <span class="x-close">${icon('x', 12)}</span></button>`);
  }
  if (parsed.text) {
    pills.push(`<button class="f-pill active" data-clear="search">${t('Search')}: "${escapeHtml(parsed.text)}" <span class="x-close">${icon('x', 12)}</span></button>`);
  }
  if (state.typeFilter) {
    const lbl = TYPE_FILTERS.find((x) => x.id === state.typeFilter)?.label || state.typeFilter;
    pills.push(`<button class="f-pill active" data-clear="type">${t(lbl)} <span class="x-close">${icon('x', 12)}</span></button>`);
  }
  if (state.colorFilter) {
    const c = COLOR_LABELS.find((x) => x.id === state.colorFilter);
    pills.push(`<button class="f-pill active" data-clear="color"><span class="color-dot" style="background:${c?.hex}"></span> ${t(c?.name || state.colorFilter)} <span class="x-close">${icon('x', 12)}</span></button>`);
  }
  if (state.tagFilter) {
    pills.push(`<button class="f-pill active" data-clear="tag">#${escapeHtml(state.tagFilter)} <span class="x-close">${icon('x', 12)}</span></button>`);
  }
  if (pills.length) {
    pills.push(`<button class="f-pill" data-clear="all">${t('Clear all')}</button>`);
  } else {
    // Quick access pills for speed on phone & desktop
    pills.push(`<button class="f-pill ${state.typeFilter === 'image' ? 'active' : ''}" data-quick-type="image">${icon('image', 13)} ${t('Images')}</button>`);
    pills.push(`<button class="f-pill ${state.typeFilter === 'pdf' ? 'active' : ''}" data-quick-type="pdf">${icon('filePdf', 13)} ${t('PDFs')}</button>`);
    pills.push(`<button class="f-pill ${state.typeFilter === 'text' ? 'active' : ''}" data-quick-type="text">${icon('fileText', 13)} ${t('Docs')}</button>`);
    pills.push(`<button class="f-pill ${state.typeFilter === 'code' ? 'active' : ''}" data-quick-type="code">${icon('fileCode', 13)} ${t('Code')}</button>`);
    pills.push(`<button class="f-pill ${state.view === 'starred' ? 'active' : ''}" data-quick-view="starred">${icon('star', 13)} ${t('Starred')}</button>`);
  }
  els.filterPills.innerHTML = pills.join('');
  els.filterPills.querySelectorAll('[data-remove-token]').forEach((b) => {
    b.onclick = () => removeSearchToken(b.dataset.removeToken);
  });
  els.filterPills.querySelectorAll('[data-clear]').forEach((b) => {
    b.onclick = () => {
      const k = b.dataset.clear;
      if (k === 'search' || k === 'all') {
        if (k === 'search' && parseSearchQuery(state.searchQuery).tokens.length) {
          // Remove only free text, keep typed tokens
          const tokens = parseSearchQuery(state.searchQuery).tokens.map((x) => x.raw).join(' ');
          els.searchInput.value = tokens;
          state.searchQuery = tokens;
        } else {
          state.searchQuery = ''; els.searchInput.value = '';
        }
        syncSearchUI();
      }
      if (k === 'type' || k === 'all') state.typeFilter = null;
      if (k === 'color' || k === 'all') state.colorFilter = null;
      if (k === 'tag' || k === 'all') state.tagFilter = null;
      render();
    };
  });
  els.filterPills.querySelectorAll('[data-quick-type]').forEach((b) => {
    b.onclick = () => { state.typeFilter = b.dataset.quickType; render(); };
  });
  els.filterPills.querySelectorAll('[data-quick-view]').forEach((b) => {
    b.onclick = () => setView(b.dataset.quickView);
  });
}

function renderControls() {
  els.sortSelect.value = state.sortBy;
  els.btnViewGrid.classList.toggle('active', state.layout === 'grid');
  els.btnViewList.classList.toggle('active', state.layout === 'list');
  els.btnSelectMode.classList.toggle('is-active', state.selectMode);
  els.canvas.classList.toggle('select-mode', state.selectMode || state.selectedIds.size > 0);
}

function renderMainContent() {
  const { folders, files, snippetMap } = getVisibleItems();
  state.visibleFiles = files;
  const totalCount = folders.length + files.length;
  els.itemCount.textContent = `${totalCount} ${totalCount === 1 ? t('item') : t('items')}`;

  let html = '';

  if (state.view === 'trash' && files.length) {
    html += `
      <div class="trash-banner">
        <span>${t('Items in Trash can be restored or deleted permanently.')}</span>
        <button class="btn danger sm" id="btn-empty-trash">${t('Empty Trash')}</button>
      </div>
    `;
  }

  if (folders.length) {
    html += `
      <div class="section-heading">
        <span>${t('Folders')}</span>
        <span class="drag-hint hide-mobile">${t('Drop files onto a folder to move')}</span>
      </div>
      <div class="folders-grid">
        ${folders.map((f) => {
          const count = activeFiles().filter((x) => !x.trashed && x.folderId === f.id).length;
          const col = escapeHtml(f.color || '#3B82F6');
          return `
            <div class="folder-card" data-folder-card="${f.id}" tabindex="0" role="button" aria-label="${t('Folder')} ${escapeHtml(f.name)}">
              <div class="folder-ico-box" style="background:${col}1f;color:${col}">${icon('folder', 21)}</div>
              <div class="folder-meta">
                <div class="folder-name">${highlightText(f.name, parseSearchQuery(state.searchQuery).text)}</div>
                <div class="folder-count">${count} ${count === 1 ? t('file') : t('files')}</div>
              </div>
              <button class="mini-icon-btn" data-folder-menu="${f.id}" aria-label="${t('Folder options')}">${icon('more', 16)}</button>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  if (files.length) {
    html += `
      <div class="section-heading">
        <span>${state.searchQuery.trim() ? t('Matching Files') : t('Files')}</span>
        ${state.sortBy === 'manual' ? `<span class="drag-hint hide-mobile">${t('Drag cards to arrange order')}</span>` : ''}
      </div>
    `;
    if (state.layout === 'grid') {
      html += `<div class="files-grid">${files.map((f) => renderFileCard(f, snippetMap)).join('')}</div>`;
    } else {
      html += `
        <div class="files-list">
          <div class="list-row list-head">
            <div></div>
            <div>${t('Name')}</div>
            <div class="list-col-hide-sm">${t('Folder')}</div>
            <div class="list-col-hide-sm">${t('Size')}</div>
            <div class="list-col-hide-sm">${t('Modified')}</div>
            <div></div>
          </div>
          ${files.map((f) => renderFileRow(f, snippetMap)).join('')}
        </div>
      `;
    }
  } else if (!folders.length) {
    html += renderEmptyState();
  }

  els.contentArea.innerHTML = html;

  // Bind empty trash
  $('#btn-empty-trash')?.addEventListener('click', () => confirmEmptyTrash());
  $('#empty-upload-btn')?.addEventListener('click', () => els.inputFiles.click());
  $('#empty-folder-btn')?.addEventListener('click', () => openNewFolderModal());
  $('#empty-clear-btn')?.addEventListener('click', () => {
    state.searchQuery = ''; els.searchInput.value = ''; syncSearchUI();
    state.typeFilter = null; state.colorFilter = null; state.tagFilter = null;
    render();
  });

  // Bind folder cards
  els.contentArea.querySelectorAll('[data-folder-card]').forEach((card) => {
    const fid = card.dataset.folderCard;
    card.addEventListener('click', (e) => {
      if (e.target.closest('[data-folder-menu]')) return;
      setView('folder', fid);
    });
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') setView('folder', fid);
    });
    attachFolderDropTarget(card, fid);
  });
  els.contentArea.querySelectorAll('[data-folder-menu]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const folder = activeFolders().find((f) => f.id === btn.dataset.folderMenu);
      if (folder) openFolderMenu(folder);
    });
  });

  // Drag & drop reorder / move (per-card listeners; clicks are delegated once in bindEvents)
  if (!state.localMount && state.view !== 'trash') {
    els.contentArea.querySelectorAll('[data-file-id]').forEach((el) => {
      const fid = el.dataset.fileId;
      el.setAttribute('draggable', 'true');
      el.addEventListener('dragstart', (e) => {
        state.dragFileId = fid;
        e.dataTransfer.setData('text/folio-file', fid);
        e.dataTransfer.effectAllowed = 'move';
        requestAnimationFrame(() => el.classList.add('dragging'));
      });
      el.addEventListener('dragend', () => {
        state.dragFileId = null;
        el.classList.remove('dragging');
        document.querySelectorAll('.drag-over-before, .drag-over-after, .drag-over').forEach((n) => {
          n.classList.remove('drag-over-before', 'drag-over-after', 'drag-over');
        });
      });
      el.addEventListener('dragover', (e) => {
        if (!state.dragFileId || state.dragFileId === fid) return;
        e.preventDefault();
        const rect = el.getBoundingClientRect();
        const before = state.layout === 'list'
          ? (e.clientY < rect.top + rect.height / 2)
          : (e.clientX < rect.left + rect.width / 2);
        el.classList.toggle('drag-over-before', before);
        el.classList.toggle('drag-over-after', !before);
      });
      el.addEventListener('dragleave', () => {
        el.classList.remove('drag-over-before', 'drag-over-after');
      });
      el.addEventListener('drop', async (e) => {
        const draggedId = state.dragFileId || e.dataTransfer.getData('text/folio-file');
        if (!draggedId || draggedId === fid) return;
        e.preventDefault();
        e.stopPropagation();
        const rect = el.getBoundingClientRect();
        const before = state.layout === 'list'
          ? (e.clientY < rect.top + rect.height / 2)
          : (e.clientX < rect.left + rect.width / 2);
        el.classList.remove('drag-over-before', 'drag-over-after');
        await reorderFiles(state.visibleFiles, draggedId, fid, before);
      });
    });
  }

  // Hydrate image thumbnails asynchronously
  hydrateThumbnails(files);
}

// Delegated interactions for file cards / rows (bound once)
function handleContentClick(e) {
  const actBtn = e.target.closest('[data-act]');
  if (actBtn) {
    e.stopPropagation();
    const fid = actBtn.dataset.fid;
    const file = activeFiles().find((x) => x.id === fid);
    if (!file) return;
    if (actBtn.dataset.act === 'check') toggleSelect(fid);
    else if (actBtn.dataset.act === 'star') toggleStar(file);
    else if (actBtn.dataset.act === 'menu') openFileMenu(file);
    return;
  }
  const card = e.target.closest('[data-file-id]');
  if (card && els.contentArea.contains(card)) {
    const fid = card.dataset.fileId;
    const files = state.visibleFiles;
    const idx = files.findIndex((x) => x.id === fid);
    if (idx === -1) return;
    if (e.shiftKey && state.lastSelectedId) {
      e.preventDefault();
      selectRange(state.lastSelectedId, fid);
      return;
    }
    if (state.selectMode || e.ctrlKey || e.metaKey) {
      toggleSelect(fid);
      return;
    }
    state.focusedId = fid;
    state.lastSelectedId = fid;
    openPreview(files, idx);
  }
}

function handleContentKeydown(e) {
  const card = e.target.closest?.('[data-file-id]');
  if (!card || e.target !== card) return;
  if (e.key !== 'Enter' && e.key !== ' ') return;
  e.preventDefault();
  const fid = card.dataset.fileId;
  const files = state.visibleFiles;
  const idx = files.findIndex((x) => x.id === fid);
  if (idx === -1) return;
  if (state.selectMode || e.ctrlKey || e.metaKey) { toggleSelect(fid); return; }
  state.focusedId = fid;
  state.lastSelectedId = fid;
  openPreview(files, idx);
}

function handleContentContextMenu(e) {
  const card = e.target.closest('.file-card, .list-row[data-file-id]');
  if (!card || !els.contentArea.contains(card)) return;
  e.preventDefault();
  const file = activeFiles().find((x) => x.id === card.dataset.fileId);
  if (file) openFileMenu(file);
}

function renderFileCard(f, snippetMap) {
  const cat = getCategory(f.mime, f.name);
  const ext = getExt(f.name) || cat;
  const labelObj = COLOR_LABELS.find((c) => c.id === f.color);
  const selected = state.selectedIds.has(f.id);
  const cachedThumb = getCachedThumbUrl(f.id);
  const thumbHtml = cat === 'image'
    ? (cachedThumb
        ? `<img src="${cachedThumb}" alt="" loading="lazy" decoding="async" />`
        : `<div class="file-thumb-icon cat-image" data-thumb-slot="${f.id}">${fileCategoryIcon(cat, 26)}</div>`)
    : `<div class="file-thumb-icon cat-${cat}">${fileCategoryIcon(cat, 26)}</div>`;
  const snippet = snippetMap.get(f.id);

  return `
    <article class="file-card ${selected ? 'selected' : ''}" data-file-id="${f.id}" tabindex="0">
      <div class="file-thumb">
        <button class="card-check" data-act="check" data-fid="${f.id}" aria-label="${t('Select file')}">${icon('check', 13)}</button>
        <button class="card-star-btn ${f.starred ? 'active' : ''}" data-act="star" data-fid="${f.id}" aria-label="${f.starred ? t('Unstar') : t('Star')}">${icon('star', 14)}</button>
        ${thumbHtml}
        <span class="ext-badge">${escapeHtml(ext.slice(0, 5))}</span>
      </div>
      <div class="file-info">
        <div class="file-name-row">
          <div class="file-name" title="${escapeHtml(f.name)}">${highlightText(f.name, parseSearchQuery(state.searchQuery).text)}</div>
          <button class="mini-icon-btn" data-act="menu" data-fid="${f.id}" aria-label="${t('More options')}">${icon('more', 15)}</button>
        </div>
        <div class="file-sub">
          ${labelObj ? `<span class="color-dot" style="background:${labelObj.hex}" title="${labelObj.name}"></span>` : ''}
          <span>${formatBytes(f.size)}</span>
          <span>·</span>
          <span>${formatRelativeDate(f.updatedAt)}</span>
        </div>
        ${snippet ? `<div class="file-snippet">${highlightText(snippet, parseSearchQuery(state.searchQuery).text)}</div>` : ''}
        ${(f.tags || []).length ? `<div class="file-tags">${f.tags.slice(0, 3).map((t) => `<span class="tag-chip">#${escapeHtml(t)}</span>`).join('')}</div>` : ''}
      </div>
    </article>
  `;
}

function renderFileRow(f, snippetMap) {
  const cat = getCategory(f.mime, f.name);
  const labelObj = COLOR_LABELS.find((c) => c.id === f.color);
  const selected = state.selectedIds.has(f.id);
  const folderName = f.folderId ? getFolderPath(f.folderId) : t('Unfiled');
  const cachedThumb = getCachedThumbUrl(f.id);
  const thumbHtml = cat === 'image' && cachedThumb
    ? `<img src="${cachedThumb}" alt="" loading="lazy" decoding="async" />`
    : fileCategoryIcon(cat, 17);
  const snippet = snippetMap.get(f.id);

  return `
    <div class="list-row ${selected ? 'selected' : ''}" data-file-id="${f.id}" role="row">
      <button class="row-check" data-act="check" data-fid="${f.id}" aria-label="${t('Select file')}">${icon('check', 12)}</button>
      <div class="list-name-cell">
        <div class="list-thumb cat-${cat}" ${cat === 'image' && !cachedThumb ? `data-thumb-slot="${f.id}"` : ''}>${thumbHtml}</div>
        <div class="list-title-wrap">
          <div class="list-title">
            ${labelObj ? `<span class="color-dot" style="background:${labelObj.hex}"></span>` : ''}
            <span>${highlightText(f.name, parseSearchQuery(state.searchQuery).text)}</span>
          </div>
          <div class="list-meta-sm">${snippet ? highlightText(snippet, parseSearchQuery(state.searchQuery).text) : escapeHtml((f.tags || []).map((x) => `#${x}`).join(' ') || f.note || f.mime || '')}</div>
        </div>
      </div>
      <div class="list-cell list-col-hide-sm">${escapeHtml(folderName)}</div>
      <div class="list-cell list-col-hide-sm">${formatBytes(f.size)}</div>
      <div class="list-cell list-col-hide-sm">${formatRelativeDate(f.updatedAt)}</div>
      <div class="list-actions">
        <button class="mini-icon-btn ${f.starred ? 'active-star' : ''}" data-act="star" data-fid="${f.id}" aria-label="${t('Star')}" style="${f.starred ? 'color:var(--star)' : ''}">${icon('star', 15)}</button>
        <button class="mini-icon-btn" data-act="menu" data-fid="${f.id}" aria-label="${t('More options')}">${icon('more', 16)}</button>
      </div>
    </div>
  `;
}

function renderEmptyState() {
  const hasFilters = state.searchQuery.trim() || state.typeFilter || state.colorFilter || state.tagFilter;
  if (hasFilters) {
    return `
      <div class="empty-state">
        <div class="empty-ico">${icon('search', 28)}</div>
        <h3>${t('No matching files')}</h3>
        <p>${t('Try a different keyword or clear your active filters.')}</p>
        <div class="empty-actions"><button class="btn primary" id="empty-clear-btn">${t('Clear filters')}</button></div>
      </div>
    `;
  }
  if (state.view === 'trash') {
    return `
      <div class="empty-state">
        <div class="empty-ico">${icon('trash', 28)}</div>
        <h3>${t('Trash is empty')}</h3>
        <p>${t('Deleted files appear here first so you can restore them anytime.')}</p>
      </div>
    `;
  }
  if (state.view === 'starred') {
    return `
      <div class="empty-state">
        <div class="empty-ico">${icon('star', 28)}</div>
        <h3>${t('No starred files yet')}</h3>
        <p>${t('Tap the star on any file to keep quick access to your favorites.')}</p>
      </div>
    `;
  }
  return `
    <div class="empty-state">
      <div class="empty-ico">${icon('folderOpen', 28)}</div>
      <h3>${t('This space is empty')}</h3>
      <p>${t('Drop files anywhere here, upload from your phone or computer, or create a folder to get organized.')}</p>
      <div class="empty-actions">
        <button class="btn primary" id="empty-upload-btn">${icon('upload', 16)} ${t('Upload files')}</button>
        ${!state.localMount ? `<button class="btn" id="empty-folder-btn">${icon('folderPlus', 16)} ${t('New folder')}</button>` : ''}
      </div>
    </div>
  `;
}

// Thumbnail pipeline: tiny cached thumbnails, viewport-lazy, concurrency 2
async function readCachedThumb(file) {
  const stamp = thumbStamp(file);
  try {
    const rec = await getMeta(`thumb:${file.id}`);
    if (rec && rec.stamp === stamp && rec.blob) {
      const url = URL.createObjectURL(rec.blob);
      setCachedThumbUrl(file.id, url);
      return url;
    }
  } catch {}
  return null;
}

async function buildThumb(file) {
  const existing = getCachedThumbUrl(file.id);
  if (existing) return existing;
  const cached = await readCachedThumb(file);
  if (cached) return cached;
  const blob = await resolveBlob(file);
  if (!blob) return null;
  const small = isThumbable(file.mime, file.name)
    ? await makeThumbnail(blob, file.mime, file.name, 320)
    : null;
  let displayUrl = null;
  if (small) {
    displayUrl = URL.createObjectURL(small);
    setCachedThumbUrl(file.id, displayUrl);
  } else {
    displayUrl = getCachedThumbUrl(file.id);
    if (!displayUrl) {
      displayUrl = URL.createObjectURL(blob);
      setCachedThumbUrl(file.id, displayUrl);
    }
  }
  if (small) {
    const stamp = thumbStamp(file);
    try { await setMeta(`thumb:${file.id}`, { stamp, blob: small }); } catch {}
  }
  return displayUrl;
}

function hydrateThumbnails(files) {
  if (!els.contentArea.querySelector('[data-thumb-slot]')) return;
  const byId = new Map(files.map((f) => [f.id, f]));
  const job = ++thumbJob;
  if (thumbObserver) thumbObserver.disconnect();

  const concurrency = 2;
  const queue = [];
  let active = 0;
  const pump = () => {
    while (job === thumbJob && active < concurrency && queue.length) {
      const slot = queue.shift();
      const fid = slot.dataset.thumbSlot;
      const file = byId.get(fid);
      if (!file || !slot.isConnected) continue;
      active++;
      buildThumb(file).then((url) => {
        if (job !== thumbJob || !url || !slot.isConnected) return;
        const img = document.createElement('img');
        img.src = url;
        img.alt = '';
        img.decoding = 'async';
        img.loading = 'lazy';
        slot.replaceWith(img);
      }).catch(() => {}).finally(() => { active--; pump(); });
    }
  };

  if (typeof IntersectionObserver === 'function') {
    thumbObserver = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        thumbObserver?.unobserve(entry.target);
        queue.push(entry.target);
      }
      pump();
    }, { rootMargin: '240px' });
    els.contentArea.querySelectorAll('[data-thumb-slot]').forEach((slot) => {
      const fid = slot.dataset.thumbSlot;
      const file = byId.get(fid);
      const warm = file ? getCachedThumbUrl(fid) : null;
      if (warm) {
        const img = document.createElement('img');
        img.src = warm; img.alt = ''; img.decoding = 'async';
        slot.replaceWith(img);
        return;
      }
      thumbObserver.observe(slot);
    });
  } else {
    els.contentArea.querySelectorAll('[data-thumb-slot]').forEach((slot) => queue.push(slot));
    pump();
  }
}

function renderBulkBar() {
  // Drop selections that are no longer visible (after switching view, searching or filtering)
  if (state.selectedIds.size) {
    const visibleIds = new Set(state.visibleFiles.map((f) => f.id));
    for (const id of Array.from(state.selectedIds)) {
      if (!visibleIds.has(id)) state.selectedIds.delete(id);
    }
  }
  const count = state.selectedIds.size;
  if (!count) {
    els.bulkBar.classList.add('hidden');
    return;
  }
  els.bulkBar.classList.remove('hidden');
  els.bulkCountNum.textContent = count;
  const inTrash = state.view === 'trash';
  els.bulkBtns.innerHTML = inTrash ? `
    <button class="bulk-btn" data-bulk="restore">${icon('restore', 14)} ${t('Restore')}</button>
    <button class="bulk-btn danger" data-bulk="purge">${icon('trash', 14)} ${t('Delete forever')}</button>
    <button class="bulk-btn" data-bulk="cancel">${icon('x', 14)}</button>
  ` : `
    ${!state.localMount ? `<button class="bulk-btn" data-bulk="move">${icon('folderInput', 14)} ${t('Move')}</button>` : ''}
    ${!state.localMount ? `<button class="bulk-btn" data-bulk="rename">${icon('edit', 14)} ${t('Rename')} <span class="pro-pill">PRO</span></button>` : ''}
    ${!state.localMount ? `<button class="bulk-btn" data-bulk="tag">${icon('tag', 14)} ${t('Tags')}</button>` : ''}
    ${!state.localMount ? `<button class="bulk-btn" data-bulk="color">${icon('palette', 14)} ${t('Label')}</button>` : ''}
    ${!state.localMount ? `<button class="bulk-btn" data-bulk="star">${icon('star', 14)} ${t('Star')}</button>` : ''}
    <button class="bulk-btn" data-bulk="duplicate">${icon('copy', 14)} ${t('Copy')}</button>
    <button class="bulk-btn" data-bulk="share">${icon('share', 14)} ${t('Share')}</button>
    <button class="bulk-btn" data-bulk="zip">${icon('download', 14)} ZIP</button>
    ${!state.localMount ? `<button class="bulk-btn danger" data-bulk="trash">${icon('trash', 14)} ${t('Trash')}</button>` : ''}
    <button class="bulk-btn" data-bulk="cancel">${icon('x', 14)}</button>
  `;
  els.bulkBtns.querySelectorAll('[data-bulk]').forEach((b) => {
    b.onclick = () => handleBulkAction(b.dataset.bulk);
  });
}

function renderBottomNav() {
  els.bottomNav.innerHTML = `
    <button class="bnav-btn ${state.view === 'all' ? 'active' : ''}" data-bnav="all">${icon('layers', 20)}<span>${t('Files')}</span></button>
    <button class="bnav-btn" data-bnav="search">${icon('search', 20)}<span>${t('Search')}</span></button>
    <button class="bnav-btn ${state.view === 'starred' ? 'active' : ''}" data-bnav="starred">${icon('star', 20)}<span>${t('Starred')}</span></button>
    <button class="bnav-btn" data-bnav="menu">${icon('folder', 20)}<span>${t('Folders')}</span></button>
  `;
  els.bottomNav.querySelectorAll('[data-bnav]').forEach((btn) => {
    btn.onclick = () => {
      const a = btn.dataset.bnav;
      if (a === 'all') setView('all');
      else if (a === 'starred') setView('starred');
      else if (a === 'search') { els.searchInput.focus(); els.searchInput.scrollIntoView({ block: 'center' }); }
      else if (a === 'menu') openDrawer();
    };
  });
}

async function updateStorageInfo() {
  const totalBytes = activeFiles().reduce((sum, f) => sum + (f.size || 0), 0);
  const now = Date.now();
  if (!state.storageQuota || now - state.storageQuota.ts > 60000) {
    const est = await getStorageEstimate();
    state.storageQuota = { quota: est?.quota || 0, ts: now };
  }
  const quota = state.storageQuota.quota;
  if (quota) {
    const pct = Math.min(100, Math.max(2, (totalBytes / quota) * 100));
    els.storageVal.textContent = t('{size} used of {quota}', { size: formatBytes(totalBytes), quota: formatBytes(quota) });
    els.storageFill.style.width = `${pct}%`;
  } else {
    els.storageVal.textContent = formatBytes(totalBytes);
    els.storageFill.style.width = `${Math.min(100, Math.max(3, totalBytes / (50 * 1024 * 1024) * 100))}%`;
  }
}

// Drag-and-drop drop targets on folders
function attachFolderDropTarget(el, targetFolderId) {
  if (state.localMount) return;
  el.addEventListener('dragover', (e) => {
    if (!state.dragFileId) return;
    e.preventDefault();
    el.classList.add('drag-over');
  });
  el.addEventListener('dragleave', () => el.classList.remove('drag-over'));
  el.addEventListener('drop', async (e) => {
    const fid = state.dragFileId || e.dataTransfer.getData('text/folio-file');
    if (!fid) return;
    e.preventDefault();
    e.stopPropagation();
    el.classList.remove('drag-over');
    const file = state.files.find((x) => x.id === fid);
    if (!file || file.folderId === targetFolderId) return;
    const prevFolder = file.folderId;
    file.folderId = targetFolderId;
    file.updatedAt = Date.now();
    await saveFile(file);
    render();
    toast(`Moved "${file.name}" to ${getFolderPath(targetFolderId)}`, async () => {
      file.folderId = prevFolder;
      await saveFile(file);
      render();
    });
  });
}

// File / blob resolution
async function resolveBlob(file) {
  if (file.isLocal) return await readLocalFileBlob(file);
  return await getFileBlob(file.id);
}

// Upload & create files
async function importBrowserFiles(fileList, baseFolderId = null) {
  if (state.localMount) {
    toast('Disconnect local folder first to upload into your Folio workspace.');
    return;
  }
  const filesArr = Array.from(fileList || []);
  if (!filesArr.length) return;
  const targetFolderId = baseFolderId !== null ? baseFolderId : (state.view === 'folder' ? state.currentFolderId : null);

  // Support nested folder upload via webkitRelativePath
  const folderPathMap = new Map();
  const ensureFolderPath = async (relDir) => {
    if (!relDir) return targetFolderId;
    if (folderPathMap.has(relDir)) return folderPathMap.get(relDir);
    const segments = relDir.split('/').filter(Boolean);
    let parentId = targetFolderId;
    let accum = '';
    for (const seg of segments) {
      accum = accum ? `${accum}/${seg}` : seg;
      if (folderPathMap.has(accum)) { parentId = folderPathMap.get(accum); continue; }
      let existing = state.folders.find((f) => (f.parentId || null) === (parentId || null) && f.name === seg);
      if (!existing) {
        existing = {
          id: uid('fld'),
          name: seg,
          parentId: parentId || null,
          color: FOLDER_COLORS[state.folders.length % FOLDER_COLORS.length],
          order: state.folders.length,
          createdAt: Date.now()
        };
        state.folders.push(existing);
        await saveFolder(existing);
      }
      parentId = existing.id;
      folderPathMap.set(accum, existing.id);
    }
    return parentId;
  };

  let maxOrder = state.files.reduce((m, f) => Math.max(m, f.order ?? 0), -1);
  let added = 0;

  for (const file of filesArr) {
    if (file.name.startsWith('.') && file.size === 0) continue;
    let folderId = targetFolderId;
    if (file.webkitRelativePath && file.webkitRelativePath.includes('/')) {
      const relDir = file.webkitRelativePath.split('/').slice(0, -1).join('/');
      folderId = await ensureFolderPath(relDir);
    }
    const mime = file.type || getMimeFromName(file.name);
    let searchText = '';
    if (isTextEditable(mime, file.name) && file.size <= 512 * 1024) {
      try { searchText = (await file.text()).toLowerCase().slice(0, 12000); } catch {}
    }
    const meta = {
      id: uid('file'),
      name: file.name,
      folderId: folderId || null,
      mime,
      size: file.size,
      tags: [],
      color: null,
      starred: false,
      note: '',
      order: ++maxOrder,
      searchText,
      createdAt: file.lastModified || Date.now(),
      updatedAt: Date.now(),
      trashed: false,
      trashedAt: null
    };
    await saveFile(meta, file);
    state.files.push(meta);
    added++;
  }

  revealAfterAdd();
  render();
  toast(added === 1 ? `Added "${filesArr[0].name}"` : `Added ${added} files`);
}

// Reorder files manually via drag-drop
async function reorderFiles(visibleList, draggedId, targetId, before) {
  const ordered = visibleList.map((f) => f.id);
  const fromIdx = ordered.indexOf(draggedId);
  if (fromIdx === -1) return;
  ordered.splice(fromIdx, 1);
  let toIdx = ordered.indexOf(targetId);
  if (toIdx === -1) return;
  if (!before) toIdx += 1;
  ordered.splice(toIdx, 0, draggedId);

  const updates = [];
  ordered.forEach((id, idx) => {
    const f = state.files.find((x) => x.id === id);
    if (f) {
      f.order = idx;
      updates.push(f);
    }
  });
  state.sortBy = 'manual';
  savePref('sort', 'manual');
  await saveFilesBatch(updates);
  render();
}

async function moveFileOrder(file, direction) {
  const { files } = getVisibleItems();
  const idx = files.findIndex((f) => f.id === file.id);
  const swapIdx = idx + direction;
  if (idx === -1 || swapIdx < 0 || swapIdx >= files.length) return;
  const arr = files.map((f) => f.id);
  [arr[idx], arr[swapIdx]] = [arr[swapIdx], arr[idx]];
  const updates = [];
  arr.forEach((id, i) => {
    const f = state.files.find((x) => x.id === id);
    if (f) { f.order = i; updates.push(f); }
  });
  state.sortBy = 'manual';
  savePref('sort', 'manual');
  await saveFilesBatch(updates);
  render();
}

// Selection & Bulk Actions
function syncSelectionUI() {
  els.contentArea.querySelectorAll('[data-file-id]').forEach((el) => {
    el.classList.toggle('selected', state.selectedIds.has(el.dataset.fileId));
  });
  els.canvas.classList.toggle('select-mode', state.selectMode || state.selectedIds.size > 0);
  els.btnSelectMode.classList.toggle('is-active', state.selectMode);
  renderBulkBar();
}

function toggleSelect(id) {
  if (state.selectedIds.has(id)) state.selectedIds.delete(id);
  else state.selectedIds.add(id);
  state.lastSelectedId = id;
  syncSelectionUI();
}

function selectRange(fromId, toId) {
  const ids = state.visibleFiles.map((f) => f.id);
  const a = ids.indexOf(fromId);
  const b = ids.indexOf(toId);
  if (a === -1 || b === -1) { toggleSelect(toId); return; }
  const [start, end] = a < b ? [a, b] : [b, a];
  for (let i = start; i <= end; i++) state.selectedIds.add(ids[i]);
  state.lastSelectedId = toId;
  syncSelectionUI();
}

function selectAllVisible() {
  const files = state.visibleFiles;
  if (!files.length) return;
  const allSelected = files.every((f) => state.selectedIds.has(f.id));
  if (allSelected) files.forEach((f) => state.selectedIds.delete(f.id));
  else files.forEach((f) => state.selectedIds.add(f.id));
  syncSelectionUI();
}

async function handleBulkAction(action) {
  const ids = Array.from(state.selectedIds);
  const selected = activeFiles().filter((f) => ids.includes(f.id));
  if (!selected.length) return;

  if (action === 'cancel') {
    state.selectedIds.clear();
    state.selectMode = false;
    render();
    return;
  }
  if (action === 'star') {
    const allStarred = selected.every((f) => f.starred);
    selected.forEach((f) => { f.starred = !allStarred; });
    await saveFilesBatch(selected);
    state.selectedIds.clear();
    render();
    toast(!allStarred ? t('Starred {n} files', { n: selected.length }) : t('Unstarred {n} files', { n: selected.length }));
  } else if (action === 'move') {
    openMoveModal(selected);
  } else if (action === 'rename') {
    requirePro('Batch rename', () => openBatchRenameModal(selected));
  } else if (action === 'tag') {
    openBulkTagsModal(selected);
  } else if (action === 'color') {
    openBulkColorModal(selected);
  } else if (action === 'duplicate') {
    await duplicateFiles(selected);
  } else if (action === 'share') {
    await shareFiles(selected);
  } else if (action === 'zip') {
    await exportZipAction(selected);
  } else if (action === 'trash') {
    const prev = selected.map((f) => ({ id: f.id, trashed: f.trashed }));
    selected.forEach((f) => { f.trashed = true; f.trashedAt = Date.now(); });
    await saveFilesBatch(selected);
    state.selectedIds.clear();
    render();
    toast(t('Moved {n} {unit} to Trash', { n: selected.length, unit: selected.length === 1 ? t('file') : t('files') }), async () => {
      prev.forEach((p) => {
        const item = state.files.find((x) => x.id === p.id);
        if (item) { item.trashed = false; item.trashedAt = null; }
      });
      await saveFilesBatch(state.files.filter((x) => prev.some((p) => p.id === x.id)));
      render();
    });
  } else if (action === 'restore') {
    selected.forEach((f) => { f.trashed = false; f.trashedAt = null; });
    await saveFilesBatch(selected);
    state.selectedIds.clear();
    render();
    toast(t('Restored {n} files', { n: selected.length }));
  } else if (action === 'purge') {
    openConfirmModal(
      'Delete permanently?',
      `This will permanently remove ${selected.length} ${selected.length === 1 ? 'file' : 'files'} from this browser. This cannot be undone.`,
      'Delete forever',
      true,
      async () => {
        for (const f of selected) {
          await deleteFilePermanently(f.id);
          evictThumb(f.id);
        }
        state.files = state.files.filter((f) => !ids.includes(f.id));
        state.selectedIds.clear();
        render();
        toast('Deleted permanently');
      }
    );
  }
}

function parseTagInput(raw) {
  return String(raw || '').split(',').map((x) => x.trim().toLowerCase().replace(/^#/, '')).filter(Boolean);
}

// Add or remove tags across many files at once
function openBulkTagsModal(selected) {
  if (state.localMount) { toast(t('Switch to your Folio workspace to edit tags.')); return; }
  openModal({
    title: t('Edit tags for {n} files', { n: selected.length }),
    body: `
      <div class="field">
        <label for="m-bt-add">${t('Add tags (comma separated)')}</label>
        <input class="input" id="m-bt-add" placeholder="${t('work, invoice, 2026')}" />
      </div>
      <div class="field">
        <label for="m-bt-remove">${t('Remove tags')}</label>
        <input class="input" id="m-bt-remove" placeholder="${t('optional')}" />
      </div>
      <p class="muted" style="margin:0;font-size:12.5px;">${t('Tags apply to every selected file.')}</p>
    `,
    foot: `<button class="btn" data-m-close>${t('Cancel')}</button><button class="btn primary" id="m-bt-save">${t('Save')}</button>`,
    onReady: (root) => {
      root.querySelector('#m-bt-save').onclick = async () => {
        const add = parseTagInput(root.querySelector('#m-bt-add').value);
        const remove = new Set(parseTagInput(root.querySelector('#m-bt-remove').value));
        const now = Date.now();
        selected.forEach((f) => {
          const set = new Set((f.tags || []).filter((x) => !remove.has(x)));
          add.forEach((x) => set.add(x));
          f.tags = Array.from(set);
          f.updatedAt = now;
        });
        await saveFilesBatch(selected);
        state.selectedIds.clear();
        closeModal();
        render();
        toast(t('Updated tags on {n} files', { n: selected.length }));
      };
    }
  });
}

function openBulkColorModal(selected) {
  if (state.localMount) { toast(t('Switch to your Folio workspace to change labels.')); return; }
  let color = null;
  openModal({
    title: t('Color label'),
    body: `
      <div class="field">
        <label>${t('Color label')}</label>
        <div class="swatch-row">
          <button type="button" class="swatch-btn none-swatch active" data-bc="">${icon('x', 13)}</button>
          ${COLOR_LABELS.map((c) => `<button type="button" class="swatch-btn" data-bc="${c.id}" style="background:${c.hex}" title="${escapeHtml(t(c.name))}"></button>`).join('')}
        </div>
      </div>
    `,
    foot: `<button class="btn" data-m-close>${t('Cancel')}</button><button class="btn primary" id="m-bc-save">${t('Apply')}</button>`,
    onReady: (root) => {
      root.querySelectorAll('[data-bc]').forEach((b) => {
        b.onclick = () => {
          color = b.dataset.bc || null;
          root.querySelectorAll('[data-bc]').forEach((x) => {
            x.classList.toggle('active', x === b);
            x.innerHTML = x.dataset.bc === '' ? icon('x', 13) : (x === b ? icon('check', 13) : '');
          });
        };
      });
      root.querySelector('#m-bc-save').onclick = async () => {
        const now = Date.now();
        selected.forEach((f) => { f.color = color; f.updatedAt = now; });
        await saveFilesBatch(selected);
        state.selectedIds.clear();
        closeModal();
        render();
        toast(t('Updated label on {n} files', { n: selected.length }));
      };
    }
  });
}

async function duplicateFiles(selected) {
  if (state.localMount || selected.some((f) => f.isLocal)) { toast(t('Copying is available for workspace files.')); return; }
  const created = [];
  let order = state.files.reduce((m, f) => Math.max(m, f.order ?? 0), -1);
  for (const f of selected) {
    const blob = await resolveBlob(f);
    if (!blob) continue;
    const { base, ext } = splitFileName(f.name);
    let name = `${base} (copy)${ext}`;
    let n = 2;
    while (state.files.some((x) => !x.trashed && x.folderId === f.folderId && x.name === name)) {
      name = `${base} (copy ${n++})${ext}`;
    }
    const meta = {
      ...f,
      id: uid('file'),
      name,
      tags: [...(f.tags || [])],
      order: ++order,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      trashed: false,
      trashedAt: null
    };
    await saveFile(meta, blob);
    state.files.push(meta);
    created.push(meta);
  }
  state.selectedIds.clear();
  render();
  toast(created.length === 1 ? t('Copied "{name}"', { name: created[0].name }) : t('Duplicated {n} files', { n: created.length }));
}

// Native share when available; otherwise download or copy the text
async function shareFiles(selected) {
  const items = [];
  for (const f of selected.slice(0, 12)) {
    const blob = await resolveBlob(f);
    if (!blob) continue;
    const type = blob.type || f.mime || 'application/octet-stream';
    const file = new File([blob], f.name, { type });
    if (navigator.canShare && !navigator.canShare({ files: [file] })) continue;
    items.push(file);
  }
  if (navigator.share && items.length) {
    try {
      await navigator.share({ title: 'Folio', files: items });
      toast(t('Shared {n} files', { n: items.length }));
      return;
    } catch (err) {
      if (err?.name === 'AbortError') return;
    }
  }
  if (items.length === 1) {
    downloadBlob(items[0], items[0].name);
    toast(t('Sharing is not supported here — downloaded the file instead'));
    return;
  }
  await exportZipAction(selected);
}

async function toggleStar(file) {
  if (state.localMount || file.isLocal) { toast('Starring is available for workspace files.'); return; }
  file.starred = !file.starred;
  await saveFile(file);
  render();
  previewCtrl?.refreshMeta(file);
}

async function trashFile(file) {
  if (state.localMount || file.isLocal) { toast('Switch to your Folio workspace to delete files.'); return; }
  if (file.trashed) {
    openConfirmModal('Delete permanently?', `Remove "${file.name}" forever?`, 'Delete forever', true, async () => {
      await deleteFilePermanently(file.id);
      evictThumb(file.id);
      state.files = state.files.filter((x) => x.id !== file.id);
      render();
      toast(`Deleted "${file.name}"`);
    });
    return;
  }
  file.trashed = true;
  file.trashedAt = Date.now();
  await saveFile(file);
  render();
  toast(`Moved "${file.name}" to Trash`, async () => {
    file.trashed = false;
    file.trashedAt = null;
    await saveFile(file);
    render();
  });
}

async function openPreview(list, index) {
  if (!previewCtrl) {
    let Ctrl;
    try {
      Ctrl = await ensurePreviewController();
    } catch (err) {
      toast(t('Could not load the preview engine.'));
      return;
    }
    if (previewCtrl) { previewCtrl.open(list, index); return; }
    previewCtrl = new Ctrl($('#pv-overlay'), {
      getBlob: (file) => resolveBlob(file),
      getFolderPath: (fid) => getFolderPath(fid),
      onToggleStar: (file) => toggleStar(file),
      onRename: (file) => openRenameModal(file),
      onEditTags: (file) => openTagsModal(file),
      onDelete: (file) => trashFile(file),
      onShare: (file) => shareFiles([file]),
      onNavigate: (file) => { state.focusedId = file.id; },
      toast: (msg) => toast(msg),
      onSizeResolved: (file, size) => {
        file.size = size;
        if (!file.isLocal) saveFile(file).catch(() => {});
      },
      onSaveText: async (file, newText) => {
        if (file.isLocal) {
          await writeLocalFileText(file, newText);
          file.size = new Blob([newText]).size;
          file.updatedAt = Date.now();
          render();
          return;
        }
        const newBlob = new Blob([newText], { type: file.mime || 'text/plain' });
        file.size = newBlob.size;
        file.updatedAt = Date.now();
        file.searchText = newText.toLowerCase().slice(0, 12000);
        await saveFile(file, newBlob);
        render();
        previewCtrl.refreshMeta(file);
      }
    });
  }
  previewCtrl.open(list, index);
}

// Export ZIP / Backup / Restore
async function exportZipAction(filesList) {
  if (!filesList.length) { toast('No files to export'); return; }
  toast('Building ZIP archive…');
  const entries = [];
  for (const f of filesList) {
    const blob = await resolveBlob(f);
    if (!blob) continue;
    const zipDir = f.folderId ? getFolderZipPath(f.folderId) : '';
    entries.push({ path: `${zipDir ? `${zipDir}/` : ''}${f.name}`, blob });
  }
  const zipBlob = await buildZip(entries);
  downloadBlob(zipBlob, `folio-export-${new Date().toISOString().slice(0, 10)}.zip`);
  toast(`Exported ${entries.length} files as ZIP`);
}

// All non-trashed files inside a folder and its subfolders
function filesInFolderTree(folderId) {
  const ids = new Set([folderId]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const fld of state.folders) {
      if (fld.parentId && ids.has(fld.parentId) && !ids.has(fld.id)) {
        ids.add(fld.id);
        grew = true;
      }
    }
  }
  return state.files.filter((f) => !f.trashed && ids.has(f.folderId));
}

async function exportBackupAction() {
  if (state.localMount) { toast('Switch to your Folio workspace to export a backup.'); return; }
  toast('Preparing workspace backup…');
  const packedFiles = [];
  for (const f of state.files) {
    const blob = await getFileBlob(f.id);
    const dataUrl = blob ? await blobToBase64(blob) : null;
    packedFiles.push({ meta: f, dataUrl });
  }
  const payload = {
    app: 'Folio',
    version: 1,
    exportedAt: Date.now(),
    folders: state.folders,
    files: packedFiles
  };
  const jsonBlob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
  downloadBlob(jsonBlob, `folio-backup-${new Date().toISOString().slice(0, 10)}.json`);
  toast('Workspace backup downloaded');
}

async function importBackupFile(file) {
  try {
    const data = JSON.parse(await file.text());
    if (!data || !Array.isArray(data.folders) || !Array.isArray(data.files)) {
      throw new Error('Invalid backup file format.');
    }
    let importedFolders = 0;
    let importedFiles = 0;
    for (const fld of data.folders) {
      if (!state.folders.some((x) => x.id === fld.id)) {
        await saveFolder(fld);
        state.folders.push(fld);
        importedFolders++;
      }
    }
    for (const entry of data.files) {
      if (!entry.meta || state.files.some((x) => x.id === entry.meta.id)) continue;
      const blob = entry.dataUrl ? dataUrlToBlob(entry.dataUrl, entry.meta.mime) : new Blob();
      entry.meta.size = blob.size;
      await saveFile(entry.meta, blob);
      state.files.push(entry.meta);
      importedFiles++;
    }
    // Reload once from IndexedDB so legacy sample entries in old backups are cleaned too.
    const workspace = await loadWorkspace();
    state.folders = workspace.folders;
    state.files = workspace.files;
    render();
    toast(t('Imported {folders} folders and {files} files', { folders: importedFolders, files: importedFiles }));
  } catch (err) {
    toast(err?.message || t('Failed to import backup'));
  }
}

// Local Folder Mount (Chromium desktop)
async function mountLocalFolderAction() {
  if (!isLocalFolderSupported()) {
    openModal({
      title: 'Local Folder Access',
      body: `
        <p style="margin:0;color:var(--text-2);line-height:1.55;">
          Direct live folder mounting requires a desktop Chromium browser (Chrome, Edge, or Brave).
        </p>
        <p style="margin:0;color:var(--text-2);line-height:1.55;">
          On this device, you can still upload entire folders or multiple files directly into Folio for instant offline preview and organization!
        </p>
      `,
      foot: `
        <button class="btn" data-m-close>Close</button>
        <button class="btn primary" id="m-upload-folder-fallback">${icon('folderPlus', 16)} Upload folder</button>
      `,
      onReady: () => {
        $('#m-upload-folder-fallback').onclick = () => { closeModal(); els.inputFolder.click(); };
      }
    });
    return;
  }
  try {
    const handle = await pickLocalFolder();
    toast('Scanning local folder…');
    const scanned = await scanLocalFolder(handle);
    state.localMount = { ...scanned, handle };
    state.view = 'all';
    state.currentFolderId = null;
    state.selectedIds.clear();
    render();
    toast(`Mounted "${scanned.rootName}" (${scanned.files.length} files)`);
  } catch (err) {
    if (err?.name !== 'AbortError') toast(err?.message || 'Could not open local folder');
  }
}

async function copyLocalMountToWorkspace() {
  if (!state.localMount) return;
  const files = state.localMount.files;
  toast(`Copying ${files.length} files into Folio…`);
  const idMap = new Map();
  const rootFolder = {
    id: uid('fld'),
    name: state.localMount.rootName,
    parentId: null,
    color: '#6366F1',
    order: state.folders.length,
    createdAt: Date.now()
  };
  await saveFolder(rootFolder);
  state.folders.push(rootFolder);
  for (const lf of state.localMount.folders) {
    const newId = uid('fld');
    idMap.set(lf.id, newId);
    const copy = {
      id: newId,
      name: lf.name,
      parentId: lf.parentId ? (idMap.get(lf.parentId) || rootFolder.id) : rootFolder.id,
      color: lf.color || '#64748B',
      order: lf.order || 0,
      createdAt: Date.now()
    };
    await saveFolder(copy);
    state.folders.push(copy);
  }
  for (const f of files) {
    const blob = await readLocalFileBlob(f);
    if (!blob) continue;
    let searchText = '';
    if (isTextEditable(f.mime, f.name) && blob.size <= 256 * 1024) {
      try { searchText = (await blob.text()).toLowerCase().slice(0, 12000); } catch {}
    }
    const meta = {
      id: uid('file'),
      name: f.name,
      folderId: f.folderId ? (idMap.get(f.folderId) || rootFolder.id) : rootFolder.id,
      mime: f.mime,
      size: blob.size,
      tags: ['imported'],
      color: null,
      starred: false,
      note: f.note || '',
      order: state.files.length,
      searchText,
      createdAt: f.createdAt || Date.now(),
      updatedAt: Date.now(),
      trashed: false,
      trashedAt: null
    };
    await saveFile(meta, blob);
    state.files.push(meta);
  }
  state.localMount = null;
  setView('folder', rootFolder.id);
  toast('Copied folder into your offline Folio workspace');
}

// Generic Modal / Bottom-Sheet Builder
function openModal({ title, body, foot = '', onReady }) {
  els.modalRoot.innerHTML = `
    <div class="modal-backdrop" data-m-close></div>
    <div class="modal-card" role="dialog" aria-modal="true" aria-label="${escapeHtml(title)}">
      <div class="modal-head">
        <h3>${escapeHtml(title)}</h3>
        <button class="icon-btn" data-m-close aria-label="Close">${icon('x', 19)}</button>
      </div>
      <div class="modal-body">${body}</div>
      ${foot ? `<div class="modal-foot">${foot}</div>` : ''}
    </div>
  `;
  els.modalRoot.classList.add('open');
  els.modalRoot.querySelectorAll('[data-m-close]').forEach((el) => {
    el.onclick = () => closeModal();
  });
  onReady?.(els.modalRoot);
}

function closeModal() {
  els.modalRoot.classList.remove('open');
  els.modalRoot.innerHTML = '';
}

function openConfirmModal(title, message, okLabel, isDanger, onConfirm) {
  openModal({
    title,
    body: `<p style="margin:0;color:var(--text-2);line-height:1.55;">${escapeHtml(message)}</p>`,
    foot: `
      <button class="btn" data-m-close>${t('Cancel')}</button>
      <button class="btn ${isDanger ? 'danger' : 'primary'}" id="m-confirm-btn">${escapeHtml(okLabel)}</button>
    `,
    onReady: () => {
      $('#m-confirm-btn').onclick = async () => { closeModal(); await onConfirm(); };
    }
  });
}

function confirmEmptyTrash() {
  const trashed = state.files.filter((f) => f.trashed);
  if (!trashed.length) return;
  openConfirmModal('Empty Trash?', `Permanently delete all ${trashed.length} items in Trash? This cannot be undone.`, 'Empty Trash', true, async () => {
    for (const f of trashed) {
      await deleteFilePermanently(f.id);
      evictThumb(f.id);
    }
    state.files = state.files.filter((f) => !f.trashed);
    render();
    toast('Trash emptied');
  });
}


// ---------- Folio Pro ----------
function updateProUI() {
  const active = isPro();
  const btn = $('#btn-pro');
  if (!btn) return;
  btn.classList.toggle('is-pro', active);
  const title = $('#pro-cta-title');
  const sub = $('#pro-cta-sub');
  const badge = $('#pro-cta-badge');
  if (title) title.textContent = active ? 'Folio Pro' : t('Upgrade to Pro');
  if (sub) sub.textContent = active ? t('All premium features unlocked') : t('Batch rename, insights & themes');
  if (badge) badge.textContent = active ? t('ACTIVE') : 'PRO';
}

function requirePro(featureLabel, onAllowed) {
  if (isPro()) { onAllowed(); return; }
  openProModal(featureLabel);
}

function openProModal(reason = '') {
  const active = isPro();
  const configured = isBillingConfigured();
  const currentAccent = getAccent();
  const body = `
    ${reason && !active ? `<div class="pro-callout">${icon('sparkles', 16)} <span><strong>${escapeHtml(reason)}</strong> is a Folio Pro feature. Upgrade to unlock it instantly.</span></div>` : ''}
    <div class="pro-hero">
      <div class="pro-hero-badge">${icon('sparkles', 18)} Folio Pro</div>
      <h4>${active ? 'Your Pro workspace is active' : 'Do more with your files'}</h4>
      <p>${active ? 'Thank you for supporting Folio. Manage your Pro features below.' : 'One upgrade unlocks every premium feature on this device.'}</p>
    </div>
    <div class="pro-feature-list">
      ${PRO_FEATURES.map((f) => `
        <div class="pro-feature">
          <span class="pro-feature-ico">${icon(f.ico, 18)}</span>
          <div><strong>${escapeHtml(f.title)}</strong><small>${escapeHtml(f.desc)}</small></div>
          ${active ? `<span class="pro-check">${icon('check', 15)}</span>` : ''}
        </div>`).join('')}
    </div>
    ${!active ? `
      <div class="pro-plans">
        ${PRO_PLANS.map((plan, i) => `
          <button class="pro-plan-btn ${i === 1 ? 'featured' : ''}" data-plan="${plan.id}">
            <span class="pro-plan-name">${escapeHtml(plan.name)}${i === 1 ? ' <em>Best value</em>' : ''}</span>
            <span class="pro-plan-price">${escapeHtml(plan.price)} <small>${escapeHtml(plan.period)}</small></span>
            <small>${escapeHtml(plan.note)}</small>
          </button>`).join('')}
      </div>
      <p class="pro-billing-note ${configured ? 'hidden' : ''}" id="pro-billing-note">
        ${icon('info', 14)} Checkout isn't connected yet. Add your payment link to <code>js/billing-config.js</code> to enable purchases.
      </p>
    ` : `
      <div class="pro-section">
        <div class="pro-section-title">Accent theme</div>
        <div class="accent-grid" id="accent-grid">
          ${ACCENT_PRESETS.map((p) => `
            <button class="accent-swatch ${p.id === currentAccent ? 'active' : ''}" data-accent="${p.id}" title="${escapeHtml(p.name)}" aria-label="${escapeHtml(p.name)}">
              <span style="background:${p.color}"></span><small>${escapeHtml(p.name)}</small>
            </button>`).join('')}
        </div>
      </div>
      <div class="pro-section pro-actions-row">
        <button class="btn" id="pro-insights-btn">${icon('layers', 15)} Workspace insights</button>
      </div>
    `}
  `;
  openModal({
    title: active ? 'Folio Pro' : 'Unlock Folio Pro',
    body,
    foot: active
      ? '<button class="btn primary" data-m-close>Done</button>'
      : '<button class="btn" data-m-close>Not now</button>',
    onReady: (root) => {
      root.querySelectorAll('[data-plan]').forEach((btn) => {
        btn.onclick = async () => {
          const res = await startCheckout(btn.dataset.plan);
          if (res.ok) {
            toast('Opening secure checkout…');
          } else {
            root.querySelector('#pro-billing-note')?.classList.remove('hidden');
            root.querySelector('#pro-billing-note')?.classList.add('pulse-once');
            toast('Checkout is not connected yet.');
          }
        };
      });
      root.querySelectorAll('[data-accent]').forEach((btn) => {
        btn.onclick = () => {
          applyAccent(btn.dataset.accent);
          syncThemeColor();
          root.querySelectorAll('[data-accent]').forEach((b) => b.classList.toggle('active', b === btn));
          toast('Accent theme updated.');
        };
      });
      const insightsBtn = root.querySelector('#pro-insights-btn');
      if (insightsBtn) insightsBtn.onclick = () => { closeModal(); openInsightsModal(); };
    }
  });
}

function splitFileName(name) {
  const dot = name.lastIndexOf('.');
  if (dot <= 0) return { base: name, ext: '' };
  return { base: name.slice(0, dot), ext: name.slice(dot) };
}

function openBatchRenameModal(files) {
  if (state.localMount) { toast('Switch to your workspace to rename files.'); return; }
  const targets = files.filter((f) => !f.trashed);
  if (!targets.length) return;
  const body = `
    <div class="pro-callout small">${icon('edit', 15)} <span>Rename ${targets.length} ${targets.length === 1 ? 'file' : 'files'} at once. Extensions stay untouched.</span></div>
    <div class="field-row">
      <div class="field"><label for="m-br-find">Find</label><input class="input" id="m-br-find" placeholder="e.g. IMG_" /></div>
      <div class="field"><label for="m-br-replace">Replace with</label><input class="input" id="m-br-replace" placeholder="e.g. Photo_" /></div>
    </div>
    <div class="field-row three">
      <div class="field"><label for="m-br-prefix">Prefix</label><input class="input" id="m-br-prefix" placeholder="Optional" /></div>
      <div class="field"><label for="m-br-suffix">Suffix</label><input class="input" id="m-br-suffix" placeholder="Optional" /></div>
      <div class="field"><label for="m-br-number">Numbering</label><input class="input" id="m-br-number" type="number" min="1" step="1" placeholder="Start #" /></div>
    </div>
    <label class="check-row"><input type="checkbox" id="m-br-case" /> Match case</label>
    <div class="br-preview-title">Preview</div>
    <div class="br-preview" id="m-br-preview"></div>
  `;
  const compute = (root) => {
    const find = root.querySelector('#m-br-find').value;
    const replace = root.querySelector('#m-br-replace').value;
    const prefix = root.querySelector('#m-br-prefix').value;
    const suffix = root.querySelector('#m-br-suffix').value;
    const numbering = root.querySelector('#m-br-number').value;
    const matchCase = root.querySelector('#m-br-case').checked;
    const startNum = numbering ? parseInt(numbering, 10) : null;
    const proposed = targets.map((f, i) => {
      const { base, ext } = splitFileName(f.name);
      let next = base;
      if (find) {
        next = matchCase
          ? next.split(find).join(replace)
          : next.replace(new RegExp(find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), replace);
      }
      if (startNum !== null && Number.isFinite(startNum)) next = `${next} ${startNum + i}`;
      next = `${prefix}${next}${suffix}`.trim();
      return { file: f, nextName: `${next || base}${ext}`, changed: `${next || base}${ext}` !== f.name };
    });
    // Validate duplicates inside the batch and against untouched files
    const counts = new Map();
    const targetIds = new Set(targets.map((f) => f.id));
    state.files.forEach((f) => {
      if (!f.trashed && !targetIds.has(f.id)) counts.set(`${f.folderId || ''}/${f.name.toLowerCase()}`, 1);
    });
    let error = '';
    proposed.forEach((p) => {
      if (!p.nextName || /[\\/]/.test(p.nextName) || p.nextName === '.' || p.nextName === '..') error = 'One or more resulting names are invalid.';
      const key = `${p.file.folderId || ''}/${p.nextName.toLowerCase()}`;
      if (counts.has(key)) error = `Name conflict: "${p.nextName}" already exists.`;
      counts.set(key, 1);
    });
    return { proposed, error };
  };
  openModal({
    title: 'Batch rename',
    body,
    foot: '<button class="btn" data-m-close>Cancel</button><button class="btn primary" id="m-br-apply">Rename files</button>',
    onReady: (root) => {
      const preview = root.querySelector('#m-br-preview');
      const applyBtn = root.querySelector('#m-br-apply');
      const refreshPreview = () => {
        const { proposed, error } = compute(root);
        preview.innerHTML = proposed.slice(0, 8).map((p) => `
          <div class="br-row ${p.changed ? '' : 'unchanged'}">
            <span class="br-old">${escapeHtml(p.file.name)}</span>
            ${icon('chevronRight', 13)}
            <span class="br-new">${escapeHtml(p.nextName)}</span>
          </div>`).join('') + (proposed.length > 8 ? `<div class="br-more">+ ${proposed.length - 8} more files</div>` : '')
          + (error ? `<div class="br-error">${escapeHtml(error)}</div>` : '');
        applyBtn.disabled = Boolean(error) || !proposed.some((p) => p.changed);
      };
      ['#m-br-find', '#m-br-replace', '#m-br-prefix', '#m-br-suffix', '#m-br-number', '#m-br-case'].forEach((sel) => {
        root.querySelector(sel).addEventListener('input', refreshPreview);
        root.querySelector(sel).addEventListener('change', refreshPreview);
      });
      refreshPreview();
      applyBtn.onclick = async () => {
        const { proposed, error } = compute(root);
        if (error) return;
        const changed = proposed.filter((p) => p.changed);
        if (!changed.length) { closeModal(); return; }
        applyBtn.disabled = true;
        applyBtn.textContent = 'Renaming…';
        changed.forEach((p) => { p.file.name = p.nextName; p.file.updatedAt = Date.now(); });
        await saveFilesBatch(changed.map((p) => p.file));
        state.selectedIds.clear();
        closeModal();
        render();
        toast(`Renamed ${changed.length} ${changed.length === 1 ? 'file' : 'files'}`);
      };
    }
  });
}

function openInsightsModal() {
  const files = activeFiles();
  const live = files.filter((f) => !f.trashed);
  const totalSize = live.reduce((sum, f) => sum + (f.size || 0), 0);
  const categories = new Map();
  live.forEach((f) => {
    const cat = getCategory(f.mime, f.name);
    const item = categories.get(cat) || { size: 0, count: 0 };
    item.size += f.size || 0;
    item.count += 1;
    categories.set(cat, item);
  });
  const catRows = Array.from(categories.entries()).sort((a, b) => b[1].size - a[1].size);
  const largest = [...live].sort((a, b) => (b.size || 0) - (a.size || 0)).slice(0, 5);
  const starred = live.filter((f) => f.starred).length;
  const trashed = files.length - live.length;
  const folderCount = activeFolders().length;
  const body = `
    <div class="insight-stats">
      <div class="insight-stat"><strong>${live.length}</strong><span>Files</span></div>
      <div class="insight-stat"><strong>${folderCount}</strong><span>Folders</span></div>
      <div class="insight-stat"><strong>${formatBytes(totalSize)}</strong><span>Total size</span></div>
      <div class="insight-stat"><strong>${starred}</strong><span>Starred</span></div>
      <div class="insight-stat"><strong>${trashed}</strong><span>In trash</span></div>
    </div>
    <div class="insight-section-title">Storage by type</div>
    ${catRows.length ? `<div class="insight-bars">${catRows.map(([cat, info]) => {
      const pct = totalSize ? Math.round((info.size / totalSize) * 100) : 0;
      return `<div class="insight-bar-row">
        <div class="insight-bar-head"><span>${escapeHtml(cat)} <small>(${info.count})</small></span><span>${formatBytes(info.size)} · ${pct}%</span></div>
        <div class="insight-track"><div class="insight-fill" style="width:${Math.max(3, pct)}%"></div></div>
      </div>`;
    }).join('')}</div>` : '<p class="muted" style="margin:0">Add files to see a storage breakdown.</p>'}
    <div class="insight-section-title">Largest files</div>
    ${largest.length ? `<div class="insight-largest">${largest.map((f) => `
      <div class="insight-file-row">${fileCategoryIcon(getCategory(f.mime, f.name), 16)}<span>${escapeHtml(f.name)}</span><small>${formatBytes(f.size || 0)}</small></div>
    `).join('')}</div>` : '<p class="muted" style="margin:0">No files yet.</p>'}
  `;
  openModal({
    title: 'Workspace insights',
    body,
    foot: `<button class="btn primary" data-m-close>Close</button>`
  });
}

// Add / Upload Quick Sheet
function openAddMenu() {
  openModal({
    title: 'Add to Folio',
    body: `
      <div class="action-sheet-list">
        <button class="action-sheet-item" data-add="files">${icon('upload', 19)} <span>Upload files</span></button>
        <button class="action-sheet-item" data-add="folder-upload">${icon('folderOpen', 19)} <span>Upload an entire folder</span></button>
        ${!state.localMount ? `<button class="action-sheet-item" data-add="new-folder">${icon('folderPlus', 19)} <span>Create new folder</span></button>` : ''}
        ${!state.localMount ? `<button class="action-sheet-item" data-add="new-note">${icon('filePlus', 19)} <span>Create quick Markdown note</span></button>` : ''}
        <button class="action-sheet-item" data-add="local-mount">${icon('hardDrive', 19)} <span>Open local folder (desktop)</span></button>
      </div>
    `,
    onReady: (root) => {
      root.querySelectorAll('[data-add]').forEach((btn) => {
        btn.onclick = () => {
          const a = btn.dataset.add;
          closeModal();
          if (a === 'files') els.inputFiles.click();
          else if (a === 'folder-upload') els.inputFolder.click();
          else if (a === 'new-folder') openNewFolderModal();
          else if (a === 'new-note') openNewNoteModal();
          else if (a === 'local-mount') mountLocalFolderAction();
        };
      });
    }
  });
}

function bindColorSwatches(root, selectedColor, onPick) {
  root.querySelectorAll('[data-sw]').forEach((btn) => {
    btn.onclick = () => {
      onPick(btn.dataset.sw);
      root.querySelectorAll('[data-sw]').forEach((x) => {
        const active = x === btn;
        x.classList.toggle('active', active);
        x.innerHTML = active ? icon('check', 14) : '';
      });
    };
  });
}

function openNewFolderModal(parentId = undefined) {
  if (state.localMount) { toast('Switch to workspace to create folders.'); return; }
  const targetParent = parentId !== undefined ? parentId : (state.view === 'folder' ? state.currentFolderId : null);
  let chosenColor = FOLDER_COLORS[0];
  openModal({
    title: 'New Folder',
    body: `
      <div class="field">
        <label for="m-fld-name">Folder name</label>
        <input class="input" id="m-fld-name" placeholder="e.g. Receipts, Design, Trips" maxlength="60" />
      </div>
      <div class="field">
        <label>Accent color</label>
        <div class="swatch-row">
          ${FOLDER_COLORS.map((c, i) => `<button type="button" class="swatch-btn ${i === 0 ? 'active' : ''}" data-sw="${c}" style="background:${c}">${i === 0 ? icon('check', 14) : ''}</button>`).join('')}
        </div>
      </div>
    `,
    foot: `
      <button class="btn" data-m-close>Cancel</button>
      <button class="btn primary" id="m-fld-save">Create folder</button>
    `,
    onReady: (root) => {
      const inp = $('#m-fld-name');
      inp.focus();
      bindColorSwatches(root, chosenColor, (c) => { chosenColor = c; });
      const save = async () => {
        const name = inp.value.trim();
        if (!name) { inp.focus(); return; }
        const fld = {
          id: uid('fld'),
          name,
          parentId: targetParent || null,
          color: chosenColor,
          order: state.folders.length,
          createdAt: Date.now()
        };
        await saveFolder(fld);
        state.folders.push(fld);
        closeModal();
        revealAfterAdd();
        render();
        toast(`Created folder "${name}"`);
      };
      $('#m-fld-save').onclick = save;
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') save(); });
    }
  });
}

function openNewNoteModal() {
  if (state.localMount) { toast('Switch to your Folio workspace to create notes.'); return; }
  openModal({
    title: 'New Quick Note',
    body: `
      <div class="field">
        <label for="m-note-title">File name</label>
        <input class="input" id="m-note-title" value="Untitled Note.md" />
      </div>
      <div class="field">
        <label for="m-note-body">Content (Markdown supported)</label>
        <textarea class="textarea" id="m-note-body" style="min-height:140px;font-family:var(--mono);" placeholder="# Notes\n- Idea 1\n- Idea 2"></textarea>
      </div>
    `,
    foot: `
      <button class="btn" data-m-close>Cancel</button>
      <button class="btn primary" id="m-note-save">Save note</button>
    `,
    onReady: () => {
      const tInp = $('#m-note-title');
      const bInp = $('#m-note-body');
      bInp.focus();
      $('#m-note-save').onclick = async () => {
        let name = tInp.value.trim() || 'Untitled Note.md';
        if (!name.includes('.')) name += '.md';
        const content = bInp.value || `# ${name.replace(/\.[^.]+$/, '')}\n\n`;
        const mime = getMimeFromName(name, 'text/markdown');
        const blob = new Blob([content], { type: mime });
        const meta = {
          id: uid('file'),
          name,
          folderId: state.view === 'folder' ? state.currentFolderId : null,
          mime,
          size: blob.size,
          tags: ['note'],
          color: null,
          starred: false,
          note: '',
          order: state.files.length,
          searchText: content.toLowerCase().slice(0, 12000),
          createdAt: Date.now(),
          updatedAt: Date.now(),
          trashed: false,
          trashedAt: null
        };
        await saveFile(meta, blob);
        state.files.push(meta);
        closeModal();
        revealAfterAdd();
        render();
        toast(`Saved "${name}"`);
      };
    }
  });
}

function openFileMenu(file) {
  const inTrash = !!file.trashed;
  openModal({
    title: file.name,
    body: `
      <div class="action-sheet-list">
        <button class="action-sheet-item" data-fa="preview">${icon('eye', 18)} <span>${t('Quick preview')}</span></button>
        ${!inTrash && !state.localMount ? `
          <button class="action-sheet-item" data-fa="star">${icon('star', 18)} <span>${file.starred ? t('Remove star') : t('Star file')}</span></button>
          <button class="action-sheet-item" data-fa="rename">${icon('edit', 18)} <span>${t('Rename')}</span></button>
          <button class="action-sheet-item" data-fa="duplicate">${icon('copy', 18)} <span>${t('Duplicate')}</span></button>
          <button class="action-sheet-item" data-fa="move">${icon('folderInput', 18)} <span>${t('Move to folder')}</span></button>
          <button class="action-sheet-item" data-fa="tags">${icon('tag', 18)} <span>${t('Tags, label & note')}</span></button>
          <button class="action-sheet-item" data-fa="up">${icon('arrowUp', 18)} <span>${t('Arrange earlier')}</span></button>
          <button class="action-sheet-item" data-fa="down">${icon('arrowDown', 18)} <span>${t('Arrange later')}</span></button>
          <button class="action-sheet-item" data-fa="select">${icon('checkSquare', 18)} <span>${t('Select multiple')}</span></button>
        ` : ''}
        <button class="action-sheet-item" data-fa="share">${icon('share', 18)} <span>${t('Share')}</span></button>
        <button class="action-sheet-item" data-fa="download">${icon('download', 18)} <span>${t('Download')}</span></button>
        ${inTrash ? `<button class="action-sheet-item" data-fa="restore">${icon('restore', 18)} <span>${t('Restore from Trash')}</span></button>` : ''}
        ${!state.localMount ? `<button class="action-sheet-item danger" data-fa="delete">${icon('trash', 18)} <span>${inTrash ? t('Delete permanently') : t('Move to Trash')}</span></button>` : ''}
      </div>
    `,
    onReady: (root) => {
      root.querySelectorAll('[data-fa]').forEach((btn) => {
        btn.onclick = async () => {
          const a = btn.dataset.fa;
          closeModal();
          if (a === 'preview') {
            const { files } = getVisibleItems();
            openPreview(files, Math.max(0, files.findIndex((x) => x.id === file.id)));
          } else if (a === 'star') toggleStar(file);
          else if (a === 'rename') openRenameModal(file);
          else if (a === 'duplicate') duplicateFiles([file]);
          else if (a === 'share') shareFiles([file]);
          else if (a === 'move') openMoveModal([file]);
          else if (a === 'tags') openTagsModal(file);
          else if (a === 'up') moveFileOrder(file, -1);
          else if (a === 'down') moveFileOrder(file, 1);
          else if (a === 'select') { state.selectMode = true; state.selectedIds.add(file.id); render(); }
          else if (a === 'download') {
            const b = await resolveBlob(file);
            if (b) downloadBlob(b, file.name);
          } else if (a === 'restore') {
            file.trashed = false; file.trashedAt = null;
            await saveFile(file); render(); toast(t('Restored "{name}"', { name: file.name }));
          } else if (a === 'delete') trashFile(file);
        };
      });
    }
  });
}

function openFolderMenu(folder) {
  if (state.localMount) {
    setView('folder', folder.id);
    return;
  }
  openModal({
    title: folder.name,
    body: `
      <div class="action-sheet-list">
        <button class="action-sheet-item" data-dm="open">${icon('folderOpen', 18)} <span>Open folder</span></button>
        <button class="action-sheet-item" data-dm="sub">${icon('folderPlus', 18)} <span>New subfolder</span></button>
        <button class="action-sheet-item" data-dm="rename">${icon('edit', 18)} <span>Rename &amp; color</span></button>
        <button class="action-sheet-item" data-dm="zip">${icon('download', 18)} <span>Export folder as ZIP</span></button>
        <button class="action-sheet-item danger" data-dm="delete">${icon('trash', 18)} <span>Delete folder</span></button>
      </div>
    `,
    onReady: (root) => {
      root.querySelectorAll('[data-dm]').forEach((btn) => {
        btn.onclick = () => {
          const a = btn.dataset.dm;
          closeModal();
          if (a === 'open') setView('folder', folder.id);
          else if (a === 'sub') openNewFolderModal(folder.id);
          else if (a === 'rename') openEditFolderModal(folder);
          else if (a === 'zip') exportZipAction(filesInFolderTree(folder.id));
          else if (a === 'delete') {
            openConfirmModal(
              `Delete "${folder.name}"?`,
              'Files inside will safely move to All Files (Unfiled) so nothing is lost.',
              'Delete folder',
              true,
              async () => {
                const moved = state.files.filter((f) => f.folderId === folder.id);
                moved.forEach((f) => { f.folderId = null; });
                await saveFilesBatch(moved);
                const kids = state.folders.filter((k) => k.parentId === folder.id);
                for (const k of kids) { k.parentId = folder.parentId || null; await saveFolder(k); }
                await deleteFolderRecord(folder.id);
                state.folders = state.folders.filter((x) => x.id !== folder.id);
                if (state.currentFolderId === folder.id) { state.view = 'all'; state.currentFolderId = null; }
                render();
                toast(`Deleted folder "${folder.name}"`);
              }
            );
          }
        };
      });
    }
  });
}

function openEditFolderModal(folder) {
  let color = folder.color || FOLDER_COLORS[0];
  openModal({
    title: 'Edit Folder',
    body: `
      <div class="field">
        <label for="m-ef-name">Folder name</label>
        <input class="input" id="m-ef-name" value="${escapeHtml(folder.name)}" />
      </div>
      <div class="field">
        <label>Accent color</label>
        <div class="swatch-row">
          ${FOLDER_COLORS.map((c) => `<button type="button" class="swatch-btn ${c === color ? 'active' : ''}" data-sw="${c}" style="background:${c}">${c === color ? icon('check', 14) : ''}</button>`).join('')}
        </div>
      </div>
    `,
    foot: `<button class="btn" data-m-close>Cancel</button><button class="btn primary" id="m-ef-save">Save</button>`,
    onReady: (root) => {
      bindColorSwatches(root, color, (c) => { color = c; });
      $('#m-ef-save').onclick = async () => {
        const name = $('#m-ef-name').value.trim();
        if (!name) return;
        folder.name = name;
        folder.color = color;
        await saveFolder(folder);
        closeModal();
        render();
      };
    }
  });
}

function openRenameModal(file) {
  if (state.localMount || file.isLocal) { toast('Switch to your Folio workspace to rename files.'); return; }
  openModal({
    title: 'Rename File',
    body: `
      <div class="field">
        <label for="m-ren-inp">File name</label>
        <input class="input" id="m-ren-inp" value="${escapeHtml(file.name)}" />
      </div>
    `,
    foot: `<button class="btn" data-m-close>Cancel</button><button class="btn primary" id="m-ren-save">Rename</button>`,
    onReady: () => {
      const inp = $('#m-ren-inp');
      inp.focus();
      const dot = inp.value.lastIndexOf('.');
      inp.setSelectionRange(0, dot > 0 ? dot : inp.value.length);
      const save = async () => {
        const oldName = file.name;
        const nextName = inp.value.trim();
        if (!nextName || nextName === oldName) { closeModal(); return; }
        file.name = nextName;
        file.mime = getMimeFromName(nextName, file.mime);
        file.updatedAt = Date.now();
        await saveFile(file);
        closeModal();
        render();
        previewCtrl?.refreshMeta(file);
        toast(`Renamed to "${nextName}"`, async () => {
          file.name = oldName;
          await saveFile(file);
          render();
          previewCtrl?.refreshMeta(file);
        });
      };
      $('#m-ren-save').onclick = save;
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') save(); });
    }
  });
}

function openMoveModal(filesToMove) {
  const currentTarget = filesToMove.length === 1 ? filesToMove[0].folderId : '__mixed__';
  openModal({
    title: `Move ${filesToMove.length === 1 ? `"${filesToMove[0].name}"` : `${filesToMove.length} files`}`,
    body: `
      <div class="move-folder-list">
        <button class="move-opt ${currentTarget === null ? 'active' : ''}" data-mv="__root__">${icon('inbox', 17)} <span>Unfiled (All Files root)</span></button>
        ${state.folders.map((f) => `
          <button class="move-opt ${currentTarget === f.id ? 'active' : ''}" data-mv="${f.id}">
            <span class="nav-dot" style="background:${escapeHtml(f.color || '#3B82F6')}"></span>
            <span>${escapeHtml(getFolderPath(f.id))}</span>
          </button>
        `).join('')}
      </div>
    `,
    foot: `<button class="btn" data-m-close>Cancel</button>`,
    onReady: (root) => {
      root.querySelectorAll('[data-mv]').forEach((btn) => {
        btn.onclick = async () => {
          const dest = btn.dataset.mv === '__root__' ? null : btn.dataset.mv;
          const prevs = filesToMove.map((f) => ({ id: f.id, folderId: f.folderId }));
          filesToMove.forEach((f) => { f.folderId = dest; f.updatedAt = Date.now(); });
          await saveFilesBatch(filesToMove);
          state.selectedIds.clear();
          closeModal();
          render();
          toast(`Moved to ${getFolderPath(dest)}`, async () => {
            prevs.forEach((p) => {
              const x = state.files.find((i) => i.id === p.id);
              if (x) x.folderId = p.folderId;
            });
            await saveFilesBatch(filesToMove);
            render();
          });
        };
      });
    }
  });
}

function openTagsModal(file) {
  if (state.localMount || file.isLocal) { toast('Switch to your Folio workspace to edit tags.'); return; }
  let color = file.color || null;
  openModal({
    title: 'Tags, Label & Note',
    body: `
      <div class="field">
        <label>Color label</label>
        <div class="swatch-row">
          <button type="button" class="swatch-btn none-swatch ${!color ? 'active' : ''}" data-cl="">${icon('x', 13)}</button>
          ${COLOR_LABELS.map((c) => `<button type="button" class="swatch-btn ${color === c.id ? 'active' : ''}" data-cl="${c.id}" style="background:${c.hex}" title="${c.name}">${color === c.id ? icon('check', 13) : ''}</button>`).join('')}
        </div>
      </div>
      <div class="field">
        <label for="m-tags-inp">Tags (comma separated)</label>
        <input class="input" id="m-tags-inp" value="${escapeHtml((file.tags || []).join(', '))}" placeholder="work, invoice, 2026" />
      </div>
      <div class="field">
        <label for="m-note-inp">Personal note</label>
        <textarea class="textarea" id="m-note-inp" placeholder="Add context to make this easier to find later…">${escapeHtml(file.note || '')}</textarea>
      </div>
    `,
    foot: `<button class="btn" data-m-close>Cancel</button><button class="btn primary" id="m-tags-save">Save details</button>`,
    onReady: (root) => {
      root.querySelectorAll('[data-cl]').forEach((b) => {
        b.onclick = () => {
          color = b.dataset.cl || null;
          root.querySelectorAll('[data-cl]').forEach((x) => {
            x.classList.remove('active');
            x.innerHTML = x.dataset.cl === '' ? icon('x', 13) : '';
          });
          b.classList.add('active');
          if (color) b.innerHTML = icon('check', 13);
        };
      });
      $('#m-tags-save').onclick = async () => {
        file.color = color;
        file.tags = $('#m-tags-inp').value.split(',').map((t) => t.trim().toLowerCase().replace(/^#/, '')).filter(Boolean);
        file.note = $('#m-note-inp').value.trim();
        file.updatedAt = Date.now();
        await saveFile(file);
        closeModal();
        render();
        previewCtrl?.refreshMeta(file);
        toast('Saved details');
      };
    }
  });
}

function openShortcutsModal() {
  const rows = [
    ['Ctrl / ⌘ + K', t('Open command palette')],
    ['/', t('Focus search')],
    ['Ctrl / ⌘ + A', t('Select all visible files')],
    ['Shift + Click', t('Select a range')],
    ['Enter / Space', t('Preview selected file')],
    ['← / →', t('Previous / next file in preview')],
    ['F2', t('Rename selected file')],
    ['Ctrl / ⌘ + F', t('Find inside preview')],
    ['Delete', t('Move selected files to Trash')],
    ['Ctrl / ⌘ + Z', t('Undo last action')],
    ['Esc', t('Close preview or dialog')],
    ['?', t('Show this help')]
  ];
  openModal({
    title: t('Keyboard shortcuts'),
    body: `<div class="shortcut-list">${rows.map(([k, label]) => `
      <div class="shortcut-row"><kbd>${escapeHtml(k)}</kbd><span>${escapeHtml(label)}</span></div>
    `).join('')}</div>`,
    foot: `<button class="btn primary" data-m-close>${t('Got it')}</button>`
  });
}

// Duplicate finder: size pre-pass, then SHA-256 only for same-size candidates
async function findDuplicatesAction() {
  if (state.localMount) { toast(t('Duplicate finder works on workspace files only.')); return; }
  const live = state.files.filter((f) => !f.trashed && f.size > 0);
  const candidates = groupBySize(live);
  if (!candidates.length) { toast(t('No duplicates found — everything is unique.')); return; }
  toast(t('Scanning {n} candidate files…', { n: candidates.reduce((s, g) => s + g.length, 0) }));
  const hashes = new Map();
  for (const group of candidates) {
    for (const file of group) {
      try {
        const blob = await getFileBlob(file.id);
        if (blob) hashes.set(file.id, await sha256Hex(blob));
      } catch {}
    }
  }
  const groups = groupDuplicates(live, hashes);
  if (!groups.length) { toast(t('No duplicates found — everything is unique.')); return; }
  const wasted = groups.reduce((sum, g) => sum + (g[0].size || 0) * (g.length - 1), 0);
  const body = `
    <p class="muted" style="margin:0 0 12px;font-size:13px;">${t('{count} duplicate groups · {size} could be freed', { count: groups.length, size: formatBytes(wasted) })}</p>
    <div class="dup-list">
      ${groups.map((g, gi) => `
        <div class="dup-group">
          <div class="dup-group-head"><strong>${t('Group {n}', { n: gi + 1 })}</strong><small>${g.length} × ${formatBytes(g[0].size || 0)}</small></div>
          ${g.map((f, fi) => `
            <div class="dup-row ${fi === 0 ? 'dup-keep' : ''}">
              ${fileCategoryIcon(getCategory(f.mime, f.name), 15)}
              <span class="dup-name">${escapeHtml(f.name)}</span>
              <small>${fi === 0 ? t('Keep') : t('Duplicate')}</small>
            </div>`).join('')}
        </div>`).join('')}
    </div>
  `;
  openModal({
    title: t('Duplicate files'),
    body,
    foot: `
      <button class="btn" data-m-close>${t('Close')}</button>
      <button class="btn danger" id="m-dup-trash">${t('Move duplicates to Trash')}</button>
    `,
    onReady: (root) => {
      root.querySelector('#m-dup-trash').onclick = async () => {
        const extras = groups.flatMap((g) => g.slice(1));
        const prev = extras.map((f) => ({ id: f.id, trashed: f.trashed, trashedAt: f.trashedAt }));
        extras.forEach((f) => { f.trashed = true; f.trashedAt = Date.now(); });
        await saveFilesBatch(extras);
        closeModal();
        render();
        toast(t('Moved {n} duplicates to Trash', { n: extras.length }), async () => {
          prev.forEach((p) => {
            const item = state.files.find((x) => x.id === p.id);
            if (item) { item.trashed = p.trashed; item.trashedAt = p.trashedAt; }
          });
          await saveFilesBatch(state.files.filter((x) => prev.some((p) => p.id === x.id)));
          render();
        });
      };
    }
  });
}

// Install as App (PWA) Modal
function openInstallModal() {
  if (state.deferredInstallPrompt) {
    state.deferredInstallPrompt.prompt();
    state.deferredInstallPrompt.userChoice.then((choice) => {
      if (choice?.outcome === 'accepted') {
        toast('Folio installed!');
        els.btnInstallApp.classList.add('hidden');
      }
      state.deferredInstallPrompt = null;
    });
    return;
  }
  const isStandalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  openModal({
    title: isStandalone ? 'Folio is Installed' : 'Install Folio as an App',
    body: isStandalone ? `
      <p style="margin:0;color:var(--text-2);line-height:1.55;">
        You're already running Folio in standalone app mode with offline caching enabled!
      </p>
    ` : `
      <div class="install-steps">
        <div class="install-step">
          <strong>Android (Chrome / Edge / Brave)</strong>
          <p>Open the browser menu (<span class="code-pill">⋮</span>) and tap <b>Install app</b> or <b>Add to Home screen</b>.</p>
        </div>
        <div class="install-step">
          <strong>iPhone / iPad (Safari)</strong>
          <p>Tap the <b>Share</b> button and choose <b>Add to Home Screen</b>.</p>
        </div>
        <div class="install-step">
          <strong>Windows / macOS (Chrome / Edge)</strong>
          <p>Click the <b>Install</b> icon on the right side of the address bar to launch Folio in its own window.</p>
        </div>
      </div>
      <p style="margin:0;font-size:12px;color:var(--text-3);">
        Tip: Browser installation works whenever Folio is served over <span class="code-pill">https://</span> or <span class="code-pill">http://localhost</span>.
      </p>
    `,
    foot: `<button class="btn primary" data-m-close>Got it</button>`
  });
}

// Command Palette (Ctrl/Cmd+K)
let cmdIndex = 0;
let cmdItems = [];

function openCommandPalette() {
  els.cmdRoot.innerHTML = `
    <div class="modal-backdrop" data-cmd-close></div>
    <div class="cmd-card" role="dialog" aria-modal="true" aria-label="Command palette">
      <div class="cmd-input-row">
        ${icon('search', 18)}
        <input id="cmd-input" placeholder="Jump to a file, folder, or action…" autocomplete="off" />
        <kbd class="search-kbd" style="position:static">Esc</kbd>
      </div>
      <div class="cmd-list" id="cmd-list"></div>
    </div>
  `;
  els.cmdRoot.classList.add('open');
  els.cmdRoot.querySelector('[data-cmd-close]').onclick = closeCommandPalette;
  const inp = $('#cmd-input');
  const renderList = () => {
    const q = inp.value.trim().toLowerCase();
    const actions = [
      { group: 'Actions', label: t('Upload files'), ico: 'upload', run: () => els.inputFiles.click() },
      { group: 'Actions', label: t('New folder'), ico: 'folderPlus', run: () => openNewFolderModal() },
      { group: 'Actions', label: t('New Markdown note'), ico: 'filePlus', run: () => openNewNoteModal() },
      { group: 'Actions', label: t('Toggle light / dark theme'), ico: state.theme === 'dark' ? 'sun' : 'moon', run: () => applyTheme(state.theme === 'dark' ? 'light' : 'dark') },
      { group: 'Actions', label: t('Switch to {mode} view', { mode: t(state.layout === 'grid' ? 'list' : 'grid') }), ico: state.layout === 'grid' ? 'list' : 'grid', run: () => setLayout(state.layout === 'grid' ? 'list' : 'grid') },
      { group: 'Actions', label: t('Find duplicates'), ico: 'copy', run: () => findDuplicatesAction() },
      { group: 'Actions', label: t('Open local folder (desktop)'), ico: 'hardDrive', run: () => mountLocalFolderAction() },
      { group: 'Actions', label: t('Export all files as ZIP'), ico: 'archive', run: () => exportZipAction(activeFiles().filter((f) => !f.trashed)) },
      { group: 'Actions', label: t('Install Folio as an app'), ico: 'smartphone', run: () => openInstallModal() },
      { group: 'Actions', label: t('Keyboard shortcuts'), ico: 'keyboard', run: () => openShortcutsModal() },
      { group: 'Actions', label: t('Switch language'), ico: 'command', run: () => toggleLanguage() },
      { group: 'Pro', label: t('Batch rename selected files'), ico: 'edit', meta: isPro() ? 'Pro' : t('Locked'), run: () => {
        const sel = activeFiles().filter((f) => state.selectedIds.has(f.id) && !f.trashed);
        if (!sel.length) { toast(t('Select files first, then run Batch rename.')); return; }
        requirePro(t('Batch rename'), () => openBatchRenameModal(sel));
      } },
      { group: 'Pro', label: t('Workspace insights'), ico: 'layers', meta: isPro() ? 'Pro' : t('Locked'), run: () => requirePro(t('Workspace insights'), openInsightsModal) },
      { group: 'Pro', label: isPro() ? t('Manage Folio Pro & themes') : t('Upgrade to Folio Pro'), ico: 'sparkles', run: () => openProModal() }
    ];
    const folderHits = activeFolders().map((f) => ({
      group: t('Folders'), label: f.name, meta: t('Folder'), ico: 'folder',
      run: () => setView('folder', f.id)
    }));
    const fileHits = activeFiles().filter((f) => !f.trashed).map((f) => ({
      group: t('Files'), label: f.name, meta: formatBytes(f.size), ico: 'file',
      run: () => {
        const live = activeFiles().filter((x) => !x.trashed);
        openPreview(live, live.findIndex((x) => x.id === f.id));
      }
    }));
    const pool = [...actions, ...folderHits, ...fileHits];
    cmdItems = (q ? pool.filter((x) => x.label.toLowerCase().includes(q) || (x.meta || '').toLowerCase().includes(q)) : pool.slice(0, 18)).slice(0, 22);
    cmdIndex = 0;
    const listEl = $('#cmd-list');
    let lastGroup = '';
    listEl.innerHTML = cmdItems.map((it, i) => {
      const gh = it.group !== lastGroup ? `<div class="cmd-group-label">${it.group}</div>` : '';
      lastGroup = it.group;
      return `${gh}<button class="cmd-item ${i === 0 ? 'active' : ''}" data-ci="${i}">${icon(it.ico, 16)}<span>${escapeHtml(it.label)}</span>${it.meta ? `<span class="cmd-meta">${escapeHtml(it.meta)}</span>` : ''}</button>`;
    }).join('') || '<div class="muted" style="padding:18px;text-align:center;">No matches found</div>';
    listEl.querySelectorAll('[data-ci]').forEach((b) => {
      b.onclick = () => {
        const item = cmdItems[Number(b.dataset.ci)];
        closeCommandPalette();
        item?.run();
      };
    });
  };
  renderList();
  inp.focus();
  inp.oninput = renderList;
  inp.onkeydown = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); cmdIndex = Math.min(cmdItems.length - 1, cmdIndex + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); cmdIndex = Math.max(0, cmdIndex - 1); }
    else if (e.key === 'Enter' && cmdItems[cmdIndex]) { e.preventDefault(); const it = cmdItems[cmdIndex]; closeCommandPalette(); it.run(); return; }
    else return;
    els.cmdRoot.querySelectorAll('.cmd-item').forEach((n, i) => n.classList.toggle('active', i === cmdIndex));
    els.cmdRoot.querySelector('.cmd-item.active')?.scrollIntoView({ block: 'nearest' });
  };
}

function closeCommandPalette() {
  els.cmdRoot.classList.remove('open');
  els.cmdRoot.innerHTML = '';
}

// Search UI sync
function syncSearchUI() {
  const hasVal = !!els.searchInput.value.trim();
  els.searchClear.classList.toggle('hidden', !hasVal);
  els.searchWrap.classList.toggle('has-value', hasVal);
}

// Wire events
function bindEvents() {
  $('#brand-home').onclick = () => setView('all');
  $('#btn-open-drawer').onclick = openDrawer;
  $('#close-drawer-btn').onclick = closeDrawer;
  els.drawerBackdrop.onclick = closeDrawer;
  $('#btn-sidebar-new').onclick = openAddMenu;
  $('#btn-mobile-add').onclick = openAddMenu;
  $('#btn-top-upload').onclick = () => els.inputFiles.click();
  $('#btn-new-folder-side').onclick = () => openNewFolderModal();
  $('#btn-pro')?.addEventListener('click', () => openProModal());
  $('#btn-cmd-palette').onclick = openCommandPalette;
  els.btnThemeToggle.onclick = () => applyTheme(state.theme === 'dark' ? 'light' : 'dark');
  els.btnLangToggle.onclick = toggleLanguage;
  els.btnInstallApp.onclick = openInstallModal;

  // Delegated file interactions (bound once, survives re-renders)
  els.contentArea.addEventListener('click', handleContentClick);
  els.contentArea.addEventListener('keydown', handleContentKeydown);
  els.contentArea.addEventListener('contextmenu', handleContentContextMenu);
  $('#btn-unmount-local').onclick = () => { state.localMount = null; setView('all'); toast('Disconnected local folder'); };
  $('#btn-import-local').onclick = copyLocalMountToWorkspace;

  els.btnViewGrid.onclick = () => setLayout('grid');
  els.btnViewList.onclick = () => setLayout('list');
  els.btnSelectMode.onclick = () => {
    state.selectMode = !state.selectMode;
    if (!state.selectMode) state.selectedIds.clear();
    render();
  };
  els.sortSelect.onchange = () => { state.sortBy = els.sortSelect.value; savePref('sort', state.sortBy); render(); };

  const debouncedSearch = debounce(() => {
    state.searchQuery = els.searchInput.value;
    render();
  }, 110);
  els.searchInput.addEventListener('input', () => { syncSearchUI(); debouncedSearch(); });
  els.searchClear.onclick = () => {
    els.searchInput.value = '';
    state.searchQuery = '';
    syncSearchUI();
    render();
    els.searchInput.focus();
  };

  // File inputs
  els.inputFiles.onchange = async (e) => {
    await importBrowserFiles(e.target.files);
    e.target.value = '';
  };
  els.inputFolder.onchange = async (e) => {
    await importBrowserFiles(e.target.files);
    e.target.value = '';
  };
  els.inputBackup.onchange = async (e) => {
    if (e.target.files?.[0]) await importBackupFile(e.target.files[0]);
    e.target.value = '';
  };

  // OS Drag & Drop upload anywhere onto window
  const hasExternalFiles = (e) => e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files');
  window.addEventListener('dragenter', (e) => {
    if (!hasExternalFiles(e) || state.dragFileId) return;
    e.preventDefault();
    state.dragCounter++;
    els.dropTargetLabel.textContent = state.view === 'folder'
      ? `Will be added to "${getFolderPath(state.currentFolderId)}"`
      : 'They will be saved offline and ready to preview immediately.';
    els.dropOverlay.classList.remove('hidden');
  });
  window.addEventListener('dragover', (e) => {
    if (!hasExternalFiles(e) || state.dragFileId) return;
    e.preventDefault();
  });
  window.addEventListener('dragleave', (e) => {
    if (!hasExternalFiles(e)) return;
    state.dragCounter = Math.max(0, state.dragCounter - 1);
    if (state.dragCounter === 0) els.dropOverlay.classList.add('hidden');
  });
  window.addEventListener('drop', async (e) => {
    if (!hasExternalFiles(e) || state.dragFileId) return;
    e.preventDefault();
    state.dragCounter = 0;
    els.dropOverlay.classList.add('hidden');
    if (e.dataTransfer?.files?.length) {
      await importBrowserFiles(e.dataTransfer.files);
    }
  });

  // Global keyboard shortcuts
  window.addEventListener('keydown', (e) => {
    const tag = document.activeElement?.tagName;
    const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (els.cmdRoot.classList.contains('open')) closeCommandPalette();
      else openCommandPalette();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !isTyping) {
      const last = state.undoStack.pop();
      if (last) {
        e.preventDefault();
        last.undoFn();
        toast(`Undid: ${last.message}`, null, 2400);
      }
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a' && !isTyping && !previewCtrl?.isOpen && !els.modalRoot.classList.contains('open')) {
      e.preventDefault();
      selectAllVisible();
      return;
    }
    if (e.key === 'Escape') {
      if (els.cmdRoot.classList.contains('open')) return closeCommandPalette();
      if (previewCtrl?.findOpen) { previewCtrl.closeFind(); return; }
      if (els.modalRoot.classList.contains('open')) return closeModal();
      if (previewCtrl?.isOpen) return previewCtrl.close();
      if (state.selectedIds.size) { state.selectedIds.clear(); state.selectMode = false; render(); }
      return;
    }
    if (previewCtrl?.isOpen) {
      if (isTyping) return;
      if (e.key === 'ArrowRight') previewCtrl.next();
      else if (e.key === 'ArrowLeft') previewCtrl.prev();
      else if (e.key === ' ') { e.preventDefault(); previewCtrl.close(); }
      return;
    }
    if (isTyping || els.modalRoot.classList.contains('open') || els.cmdRoot.classList.contains('open')) return;

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
      return; // browser find stays available in the main app
    }
    if (e.key === '/') {
      e.preventDefault();
      els.searchInput.focus();
    } else if (e.key === '?') {
      e.preventDefault();
      openShortcutsModal();
    } else if (e.key === ' ') {
      const { files } = getVisibleItems();
      const idx = files.findIndex((f) => f.id === state.focusedId);
      if (idx >= 0) { e.preventDefault(); openPreview(files, idx); }
    } else if (e.key === 'Enter' && state.focusedId) {
      const { files } = getVisibleItems();
      const idx = files.findIndex((f) => f.id === state.focusedId);
      if (idx >= 0) { e.preventDefault(); openPreview(files, idx); }
    } else if (e.key === 'F2' && state.focusedId && !state.localMount) {
      const f = state.files.find((x) => x.id === state.focusedId);
      if (f) openRenameModal(f);
    } else if (e.key === 'Delete' && state.selectedIds.size && !state.localMount) {
      handleBulkAction('trash');
    } else if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && state.visibleFiles.length) {
      const files = state.visibleFiles;
      let idx = files.findIndex((f) => f.id === state.focusedId);
      const delta = e.key === 'ArrowRight' ? 1 : -1;
      idx = idx === -1 ? (delta > 0 ? 0 : files.length - 1) : Math.max(0, Math.min(files.length - 1, idx + delta));
      const next = files[idx];
      if (next) {
        e.preventDefault();
        state.focusedId = next.id;
        els.contentArea.querySelector(`[data-file-id="${CSS.escape(next.id)}"]`)?.focus();
      }
    }
  });

  // PWA install prompt event
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    state.deferredInstallPrompt = e;
    els.btnInstallApp.classList.remove('hidden');
  });
  window.addEventListener('appinstalled', () => {
    state.deferredInstallPrompt = null;
    els.btnInstallApp.classList.add('hidden');
    toast('Folio is now installed as an app!');
  });
}

// App bootstrap
async function init() {
  applyDocumentLang();
  localizeStatic();
  initStaticIcons();

  // Preferred theme
  let savedTheme = null;
  try { savedTheme = localStorage.getItem('folio_theme'); } catch {}
  if (!savedTheme && window.matchMedia?.('(prefers-color-scheme: dark)').matches) savedTheme = 'dark';
  applyTheme(savedTheme || 'light');

  // Restore saved layout & sorting preferences
  try {
    const savedLayout = localStorage.getItem('folio_layout');
    if (savedLayout === 'grid' || savedLayout === 'list') state.layout = savedLayout;
    const savedSort = localStorage.getItem('folio_sort');
    if (savedSort && Array.from(els.sortSelect.options).some((o) => o.value === savedSort)) state.sortBy = savedSort;
  } catch {}

  bindEvents();

  // PWA: update prompt, offline pill, SW registration
  initPWA({ onUpdateReady: handleUpdateReady, onOfflineChange: updateNetworkUI });

  // Load persisted workspace once (cleans legacy sample records in the same pass)
  applyAccent(getAccent());
  syncThemeColor();
  const workspace = await loadWorkspace();
  state.folders = workspace.folders;
  state.files = workspace.files;

  // Handle PWA shortcut query params (?action=search|upload, ?view=starred)
  try {
    const params = new URLSearchParams(location.search);
    if (params.get('view') === 'starred') state.view = 'starred';
    if (params.get('action') === 'search') setTimeout(() => els.searchInput.focus(), 120);
    if (params.get('action') === 'upload') setTimeout(() => openAddMenu(), 120);
  } catch {}

  if (window.matchMedia('(display-mode: standalone)').matches) {
    els.btnInstallApp.classList.add('hidden');
  }

  updateProUI();
  render();

  // Ask the browser to keep this workspace even under storage pressure
  try { navigator.storage?.persist?.().catch(() => {}); } catch {}

  if (await isMemoryFallback()) {
    toast('Browser storage is restricted here — using limited fallback storage.', null, 5500);
  }

  // Integration hook for the billing page / license backend added later.
  window.FolioPro = {
    activate(entitlement) {
      setProEntitlement(entitlement);
      updateProUI();
      render();
    },
    deactivate() {
      setProEntitlement(null);
      applyAccent('blue');
      syncThemeColor();
      updateProUI();
      render();
    },
    open() { openProModal(); }
  };
}

init();
