// Built-in Quick Look Previewer:
// Images (zoom/rotate/fit), PDF (PDF.js canvas viewer + open/download fallback),
// Text/Markdown/Code/JSON/CSV (rendered, table, pretty, line numbers + live edit/save),
// Audio & Video players (speed controls), Binary metadata inspector w/ SHA-256
import { icon, fileCategoryIcon } from './icons.js';
import {
  escapeHtml, formatBytes, formatFullDate, getCategory, getExt,
  isTextEditable, renderMarkdown, parseCSV, sha256Hex, downloadBlob, COLOR_LABELS
} from './utils.js';
import { t } from './i18n.js';

let pdfJsLoadPromise = null;
function loadPdfJs() {
  if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
  if (pdfJsLoadPromise) return pdfJsLoadPromise;
  pdfJsLoadPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = new URL('./js/vendor/pdf.min.js', window.location.href).href;
    script.async = true;
    script.onload = () => {
      const lib = window.pdfjsLib;
      if (!lib) {
        pdfJsLoadPromise = null;
        reject(new Error('PDF viewer failed to initialize.'));
        return;
      }
      lib.GlobalWorkerOptions.workerSrc = new URL('./js/vendor/pdf.worker.min.js', window.location.href).href;
      resolve(lib);
    };
    script.onerror = () => {
      pdfJsLoadPromise = null;
      reject(new Error('Could not load PDF viewer library.'));
    };
    document.head.appendChild(script);
  });
  return pdfJsLoadPromise;
}

function highlightCode(text, ext) {
  // Lightweight safe syntax highlighter (escapes first!)
  let safe = escapeHtml(text);
  if (['json'].includes(ext)) {
    safe = safe.replace(/(&quot;[^&]*?&quot;)(\s*:)/g, '<span class="tok-key">$1</span>$2');
    safe = safe.replace(/:\s*(&quot;[^&]*?&quot;)/g, ': <span class="tok-str">$1</span>');
    safe = safe.replace(/\b(true|false|null)\b/g, '<span class="tok-kw">$1</span>');
    safe = safe.replace(/:\s*(-?\d+(?:\.\d+)?)/g, ': <span class="tok-num">$1</span>');
    return safe;
  }
  if (['js', 'mjs', 'cjs', 'ts', 'tsx', 'jsx', 'py', 'go', 'rs', 'java', 'c', 'cpp', 'php', 'rb', 'sh'].includes(ext)) {
    safe = safe.replace(/(\/\/[^\n]*|#[^\n]*)/g, '<span class="tok-com">$1</span>');
    safe = safe.replace(/(\b(?:const|let|var|function|return|export|import|from|if|else|for|while|class|async|await|try|catch|new|def|true|false|null|undefined|switch|case|break)\b)/g, '<span class="tok-kw">$1</span>');
    safe = safe.replace(/(&#39;[^&#]*?&#39;|&quot;[^&]*?&quot;|`[^`]*?`)/g, '<span class="tok-str">$1</span>');
    return safe;
  }
  if (['html', 'htm', 'xml', 'svg'].includes(ext)) {
    safe = safe.replace(/(&lt;\/?[a-zA-Z0-9:-]+)/g, '<span class="tok-kw">$1</span>');
    safe = safe.replace(/([a-zA-Z-:]+)=(&quot;[^&]*?&quot;)/g, '<span class="tok-key">$1</span>=<span class="tok-str">$2</span>');
    return safe;
  }
  if (['css', 'scss'].includes(ext)) {
    safe = safe.replace(/(\/\*[\s\S]*?\*\/)/g, '<span class="tok-com">$1</span>');
    safe = safe.replace(/([a-z-]+)(\s*:)/g, '<span class="tok-key">$1</span>$2');
    safe = safe.replace(/(#[0-9a-fA-F]{3,8})/g, '<span class="tok-num">$1</span>');
    return safe;
  }
  return safe;
}

export class PreviewController {
  constructor(rootEl, callbacks) {
    this.root = rootEl;
    this.cb = callbacks; // { getBlob, onSaveText, onToggleStar, onRename, onDelete, onEditTags, getFolderPath, onNavigate, onSizeResolved, toast }
    this.items = [];
    this.index = -1;
    this.currentUrl = null;
    this.currentBlob = null;
    this.currentText = '';
    this.zoom = 1;
    this.rotation = 0;
    this.textMode = 'rendered'; // rendered | raw | edit | table | pretty
    this.showInfo = false;
    this.isDirty = false;
    this.saving = false;
    this.renderToken = 0;
    this.pdfDoc = null;
    this.pdfRenderTask = null;
    this.pdfPage = 1;
    this.pdfPageCount = 0;
    this.pdfZoom = 1;
    this.touchStartX = 0;
    this.touchStartY = 0;
    this.isOpen = false;
    this.panX = 0;
    this.panY = 0;
    this.findOpen = false;
    this.findQuery = '';
    this.findMatches = [];
    this.findIndex = 0;
  }

  // ---------- In-document find (text/code/markdown/table) ----------
  openFind() {
    const shell = this.root.querySelector('.pv-shell');
    const stage = this.root.querySelector('#pv-stage');
    if (!shell || !stage) return;
    let bar = shell.querySelector('.pv-find-bar');
    if (!bar) {
      bar = document.createElement('div');
      bar.className = 'pv-find-bar';
      bar.innerHTML = `
        <input type="search" id="pv-find-input" placeholder="${t('Find in document…')}" autocomplete="off" />
        <span class="pv-find-count" id="pv-find-count">0 / 0</span>
        <button class="mini-icon-btn" id="pv-find-prev" title="${t('Previous match')}">${icon('arrowUp', 14)}</button>
        <button class="mini-icon-btn" id="pv-find-next" title="${t('Next match')}">${icon('arrowDown', 14)}</button>
        <button class="mini-icon-btn" id="pv-find-close" title="${t('Close')}">${icon('x', 14)}</button>
      `;
      shell.appendChild(bar);
      const input = bar.querySelector('#pv-find-input');
      input.addEventListener('input', () => {
        this.findQuery = input.value;
        this.applyFind(input.value);
      });
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); this.gotoFind(e.shiftKey ? -1 : 1); }
        else if (e.key === 'Escape') { e.preventDefault(); this.closeFind(); }
      });
      bar.querySelector('#pv-find-prev').onclick = () => this.gotoFind(-1);
      bar.querySelector('#pv-find-next').onclick = () => this.gotoFind(1);
      bar.querySelector('#pv-find-close').onclick = () => this.closeFind();
    }
    this.findOpen = true;
    const input = bar.querySelector('#pv-find-input');
    input.value = this.findQuery;
    input.focus();
    input.select();
    if (this.findQuery) this.applyFind(this.findQuery);
  }

  clearFindMarks() {
    const stage = this.root.querySelector('#pv-stage');
    if (!stage) return;
    stage.querySelectorAll('mark.pv-hit').forEach((mark) => {
      const parent = mark.parentNode;
      const text = document.createTextNode(mark.textContent || '');
      mark.replaceWith(text);
      parent?.normalize?.();
    });
    this.findMatches = [];
    this.findIndex = 0;
  }

  applyFind(query) {
    this.clearFindMarks();
    const stage = this.root.querySelector('#pv-stage');
    const countEl = this.root.querySelector('#pv-find-count');
    const q = String(query || '').trim();
    if (!stage || !q) {
      if (countEl) countEl.textContent = '0 / 0';
      return;
    }
    const surface = stage.querySelector('.pv-markdown, .pv-table, .pv-code code, .pv-doc-surface');
    if (!surface) return;
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(escaped, 'gi');
    const walker = document.createTreeWalker(surface, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
        const parent = node.parentElement;
        if (!parent) return NodeFilter.FILTER_REJECT;
        if (parent.closest('.pv-gutter, script, style, mark.pv-hit')) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    const targets = [];
    let node;
    while ((node = walker.nextNode())) {
      if (re.test(node.nodeValue)) targets.push(node);
      re.lastIndex = 0;
    }
    const marks = [];
    for (const textNode of targets) {
      const text = textNode.nodeValue;
      const frag = document.createDocumentFragment();
      let last = 0;
      let m;
      re.lastIndex = 0;
      while ((m = re.exec(text))) {
        if (m.index > last) frag.appendChild(document.createTextNode(text.slice(last, m.index)));
        const mark = document.createElement('mark');
        mark.className = 'pv-hit';
        mark.textContent = m[0];
        frag.appendChild(mark);
        marks.push(mark);
        last = m.index + m[0].length;
        if (!m[0].length) re.lastIndex++;
      }
      if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
      textNode.replaceWith(frag);
    }
    this.findMatches = marks;
    this.findIndex = marks.length ? 0 : -1;
    if (marks.length) this.markCurrentFind(false);
    if (countEl) countEl.textContent = marks.length ? `1 / ${marks.length}` : '0 / 0';
  }

  markCurrentFind(scroll = true) {
    const countEl = this.root.querySelector('#pv-find-count');
    this.findMatches.forEach((m, i) => m.classList.toggle('current', i === this.findIndex));
    if (countEl) countEl.textContent = this.findMatches.length ? `${this.findIndex + 1} / ${this.findMatches.length}` : '0 / 0';
    if (scroll && this.findIndex >= 0) {
      this.findMatches[this.findIndex]?.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' });
    }
  }

  gotoFind(delta) {
    if (!this.findMatches.length) return;
    this.findIndex = (this.findIndex + delta + this.findMatches.length) % this.findMatches.length;
    this.markCurrentFind(true);
  }

  closeFind() {
    const bar = this.root.querySelector('.pv-find-bar');
    bar?.remove();
    this.findOpen = false;
    this.findMatches = [];
    this.findIndex = 0;
    this.clearFindMarks();
    this.root.querySelector('#pv-stage')?.focus?.();
  }

  cleanupPdf() {
    if (this.pdfRenderTask) {
      try { this.pdfRenderTask.cancel(); } catch {}
      this.pdfRenderTask = null;
    }
    if (this.pdfDoc) {
      try { this.pdfDoc.destroy(); } catch {}
      this.pdfDoc = null;
    }
    this.pdfPage = 1;
    this.pdfPageCount = 0;
    this.pdfZoom = 1;
  }

  open(items, index) {
    this.items = items;
    this.index = index;
    this.isOpen = true;
    this.showInfo = false;
    this.root.classList.add('open');
    document.body.classList.add('modal-open');
    this.renderCurrent();
  }

  async close({ skipSave = false } = {}) {
    if (!this.isOpen) return;
    // Never lose unsaved edits: save first and stay open if saving fails.
    if (!skipSave) {
      const saved = await this.persistDraft();
      if (!saved) return;
    }
    this.isOpen = false;
    this.isDirty = false;
    this.findOpen = false;
    this.findQuery = '';
    this.findMatches = [];
    this.renderToken++;
    this.cleanupPdf();
    if (this.currentUrl) {
      URL.revokeObjectURL(this.currentUrl);
      this.currentUrl = null;
    }
    this.currentBlob = null;
    this.currentText = '';
    this.root.classList.remove('open');
    document.body.classList.remove('modal-open');
    this.root.innerHTML = '';
  }

  // Read the live textarea content into the draft buffer (no-op outside edit mode)
  captureDraft() {
    if (this.textMode !== 'edit') return;
    const ed = this.root.querySelector('#pv-editor');
    if (ed && ed.value !== this.currentText) {
      this.currentText = ed.value;
      this.isDirty = true;
    }
  }

  // Shared save path for close(), prev()/next() and the Save button.
  // Returns false when saving failed; isDirty is only cleared after success.
  async persistDraft({ force = false } = {}) {
    this.captureDraft();
    const file = this.items[this.index];
    if (!file) return true;
    if (!this.isDirty && !(force && this.textMode === 'edit')) return true;
    if (this.saving) return false;
    const text = this.currentText;
    const fileId = file.id;
    this.saving = true;
    try {
      await this.cb.onSaveText?.(file, text);
    } catch (err) {
      this.cb.toast?.(`Could not save: ${err?.message || 'unknown error'}`);
      return false;
    } finally {
      this.saving = false;
    }
    // If the user kept typing while saving, keep the dirty flag set.
    this.captureDraft();
    if (this.currentText === text) this.isDirty = false;
    if (this.isOpen && this.items[this.index]?.id === fileId) {
      this.currentBlob = new Blob([text], { type: file.mime || 'text/plain' });
      this.syncSubtitle(file);
      if (this.showInfo) this.updateInspector(file);
    }
    this.cb.toast?.(`Saved ${file.name}`);
    return true;
  }

  // Save the draft if there are unsaved changes. Returns false when saving failed.
  async flushDraft() {
    this.captureDraft();
    if (!this.isDirty) return true;
    return this.persistDraft();
  }

  async prev() {
    if (this.index <= 0) return;
    if (!(await this.flushDraft())) return;
    if (!this.isOpen) return;
    this.index--;
    this.renderCurrent();
    this.cb.onNavigate?.(this.items[this.index]);
  }

  async next() {
    if (this.index >= this.items.length - 1) return;
    if (!(await this.flushDraft())) return;
    if (!this.isOpen) return;
    this.index++;
    this.renderCurrent();
    this.cb.onNavigate?.(this.items[this.index]);
  }

  refreshMeta(updatedFile) {
    if (!this.isOpen) return;
    const idx = this.items.findIndex((i) => i.id === updatedFile.id);
    if (idx !== -1) {
      this.items[idx] = updatedFile;
      if (idx === this.index) {
        const starBtn = this.root.querySelector('[data-pv-action="star"]');
        if (starBtn) {
          starBtn.classList.toggle('active-star', !!updatedFile.starred);
          starBtn.setAttribute('title', updatedFile.starred ? 'Unstar' : 'Star');
        }
        const titleEl = this.root.querySelector('.pv-title');
        if (titleEl) titleEl.textContent = updatedFile.name;
        if (this.showInfo) this.updateInspector(updatedFile);
      }
    }
  }

  async renderCurrent() {
    const file = this.items[this.index];
    if (!file) return this.close({ skipSave: true });

    const token = ++this.renderToken;
    this.cleanupPdf();
    if (this.currentUrl) {
      URL.revokeObjectURL(this.currentUrl);
      this.currentUrl = null;
    }
    // Never let state from the previously previewed file leak into this one.
    this.currentBlob = null;
    this.currentText = '';
    this.isDirty = false;
    this.zoom = 1;
    this.rotation = 0;
    this.panX = 0;
    this.panY = 0;
    this.findOpen = false;
    this.findMatches = [];
    this.findIndex = 0;
    const cat = getCategory(file.mime, file.name);
    const ext = getExt(file.name);
    const editable = isTextEditable(file.mime, file.name);

    if (ext === 'md' || ext === 'markdown') this.textMode = 'rendered';
    else if (ext === 'csv' || ext === 'tsv') this.textMode = 'table';
    else if (ext === 'json') this.textMode = 'pretty';
    else this.textMode = 'raw';

    this.root.innerHTML = `
      <div class="pv-backdrop" data-pv-action="close"></div>
      <div class="pv-shell" role="dialog" aria-modal="true" aria-label="File preview">
        <header class="pv-header">
          <div class="pv-file-id">
            <span class="pv-cat-icon cat-${cat}">${fileCategoryIcon(cat, 18)}</span>
            <div class="pv-title-wrap">
              <div class="pv-title">${escapeHtml(file.name)}</div>
              <div class="pv-sub">${formatBytes(file.size)} · ${escapeHtml(file.mime || ext.toUpperCase() || 'File')} · ${this.index + 1} / ${this.items.length}</div>
            </div>
          </div>
          <div class="pv-actions">
            <button class="icon-btn ${file.starred ? 'active-star' : ''}" data-pv-action="star" title="${file.starred ? 'Unstar' : 'Star'}">${icon('star', 18)}</button>
            <button class="icon-btn hide-xs" data-pv-action="tags" title="Tags & label">${icon('tag', 18)}</button>
            <button class="icon-btn hide-xs" data-pv-action="rename" title="Rename">${icon('edit', 18)}</button>
            <button class="icon-btn" data-pv-action="share" title="${t('Share')}">${icon('share', 18)}</button>
            <button class="icon-btn" data-pv-action="download" title="${t('Download')}">${icon('download', 18)}</button>
            <button class="icon-btn ${this.showInfo ? 'is-active' : ''}" data-pv-action="info" title="${t('File details')}">${icon('info', 18)}</button>
            <button class="icon-btn danger-hover hide-xs" data-pv-action="delete" title="${file.trashed ? 'Delete forever' : 'Move to trash'}">${icon('trash', 18)}</button>
            <span class="pv-divider"></span>
            <button class="icon-btn" data-pv-action="close" title="Close (Esc)">${icon('x', 20)}</button>
          </div>
        </header>
        <div class="pv-body">
          ${this.items.length > 1 ? `<button class="pv-nav pv-prev" data-pv-action="prev" ${this.index === 0 ? 'disabled' : ''} aria-label="Previous file">${icon('chevronLeft', 22)}</button>` : ''}
          <main class="pv-stage" id="pv-stage">
            <div class="pv-loading"><div class="spinner"></div><span>Loading preview…</span></div>
          </main>
          ${this.items.length > 1 ? `<button class="pv-nav pv-next" data-pv-action="next" ${this.index === this.items.length - 1 ? 'disabled' : ''} aria-label="Next file">${icon('chevronRight', 22)}</button>` : ''}
          <aside class="pv-inspector ${this.showInfo ? 'open' : ''}" id="pv-inspector"></aside>
        </div>
        <div class="pv-toolbar" id="pv-toolbar"></div>
      </div>
    `;

    this.bindShellEvents(file);
    this.updateInspector(file);

    const isStale = () => !this.isOpen || token !== this.renderToken || this.items[this.index]?.id !== file.id;
    try {
      const blob = await this.cb.getBlob(file);
      if (isStale()) return;
      if (!blob) {
        this.showFallback(file, 'File content could not be loaded.');
        return;
      }
      this.currentBlob = blob;
      if (file.size !== blob.size) {
        file.size = blob.size;
        this.cb.onSizeResolved?.(file, blob.size);
      }
      this.syncSubtitle(file);
      if (this.showInfo) this.updateInspector(file);
      const previewBlob = (cat === 'pdf' && blob.type !== 'application/pdf')
        ? new Blob([blob], { type: 'application/pdf' })
        : blob;
      this.currentUrl = URL.createObjectURL(previewBlob);

      if (cat === 'image') this.renderImage(file, ext);
      else if (cat === 'pdf') await this.renderPdf(file, previewBlob, isStale);
      else if (cat === 'video') this.renderVideo();
      else if (cat === 'audio') this.renderAudio(file);
      else if (editable && blob.size <= 3 * 1024 * 1024) {
        this.currentText = await blob.text();
        if (isStale()) return;
        this.renderText(file, ext);
      } else {
        this.showFallback(file, blob.size > 3 * 1024 * 1024 ? 'File is too large for inline text preview.' : 'No inline preview available for this file type.');
      }
    } catch (err) {
      if (isStale()) return;
      this.showFallback(file, err?.message || 'Unable to preview this file.');
    }
  }

  syncSubtitle(file) {
    const sub = this.root.querySelector('.pv-sub');
    if (!sub) return;
    const ext = getExt(file.name);
    sub.innerHTML = `${formatBytes(file.size)} · ${escapeHtml(file.mime || ext.toUpperCase() || 'File')} · ${this.index + 1} / ${this.items.length}`;
  }

  bindShellEvents(file) {
    this.root.querySelectorAll('[data-pv-action]').forEach((el) => {
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        const act = el.dataset.pvAction;
        if (act === 'close') this.close();
        else if (act === 'prev') this.prev();
        else if (act === 'next') this.next();
        else if (act === 'star') this.cb.onToggleStar?.(file);
        else if (act === 'rename') this.cb.onRename?.(file);
        else if (act === 'tags') this.cb.onEditTags?.(file);
        else if (act === 'delete') {
          this.isDirty = false; // don't auto-save edits onto a file being deleted
          this.cb.onDelete?.(file);
          this.close({ skipSave: true });
        } else if (act === 'share') {
          this.cb.onShare?.(file);
        } else if (act === 'download') {
          if (this.currentBlob && this.items[this.index]?.id === file.id) downloadBlob(this.currentBlob, file.name);
        } else if (act === 'info') {
          this.showInfo = !this.showInfo;
          el.classList.toggle('is-active', this.showInfo);
          this.root.querySelector('#pv-inspector')?.classList.toggle('open', this.showInfo);
          if (this.showInfo) this.updateInspector(file);
        }
      });
    });

    // Touch swipe left/right between files on phone
    const stage = this.root.querySelector('#pv-stage');
    if (stage) {
      stage.addEventListener('touchstart', (e) => {
        if (e.touches.length !== 1) return;
        this.touchStartX = e.touches[0].clientX;
        this.touchStartY = e.touches[0].clientY;
      }, { passive: true });
      stage.addEventListener('touchend', (e) => {
        if (this.textMode === 'edit' || this.zoom > 1.05 || this.pdfZoom > 1.05) return;
        const t = e.changedTouches[0];
        if (!t) return;
        const dx = t.clientX - this.touchStartX;
        const dy = t.clientY - this.touchStartY;
        if (Math.abs(dx) > 70 && Math.abs(dy) < 55) {
          if (dx < 0) this.next();
          else this.prev();
        }
      }, { passive: true });
    }
  }

  renderImage(file, ext) {
    const stage = this.root.querySelector('#pv-stage');
    const toolbar = this.root.querySelector('#pv-toolbar');
    const isSvg = ext === 'svg';
    stage.innerHTML = `
      <div class="pv-img-wrap">
        <img id="pv-img" src="${this.currentUrl}" alt="${escapeHtml(file.name)}" />
      </div>
    `;
    const img = stage.querySelector('#pv-img');
    const apply = () => {
      const pan = this.zoom > 1 ? ` translate(${this.panX}px, ${this.panY}px)` : '';
      img.style.transform = `${pan} scale(${this.zoom}) rotate(${this.rotation}deg)`;
      img.classList.toggle('pv-pannable', this.zoom > 1);
      const zEl = toolbar.querySelector('.pv-zoom-label');
      if (zEl) zEl.textContent = `${Math.round(this.zoom * 100)}%`;
    };
    // Drag to pan when zoomed in
    let panning = null;
    img.addEventListener('pointerdown', (e) => {
      if (this.zoom <= 1) return;
      e.preventDefault();
      panning = { x: e.clientX, y: e.clientY, panX: this.panX, panY: this.panY, id: e.pointerId };
      img.setPointerCapture?.(e.pointerId);
      img.classList.add('pv-panning');
    });
    img.addEventListener('pointermove', (e) => {
      if (!panning) return;
      this.panX = panning.panX + (e.clientX - panning.x);
      this.panY = panning.panY + (e.clientY - panning.y);
      apply();
    });
    const endPan = () => {
      if (!panning) return;
      panning = null;
      img.classList.remove('pv-panning');
    };
    img.addEventListener('pointerup', endPan);
    img.addEventListener('pointercancel', endPan);
    toolbar.className = 'pv-toolbar has-controls';
    toolbar.innerHTML = `
      <button class="pill-btn" data-t="out" title="Zoom out">${icon('zoomOut', 16)}</button>
      <span class="pv-zoom-label">100%</span>
      <button class="pill-btn" data-t="in" title="Zoom in">${icon('zoomIn', 16)}</button>
      <button class="pill-btn" data-t="fit" title="Reset view">${icon('maximize', 16)}<span>Fit</span></button>
      <button class="pill-btn" data-t="rotate" title="Rotate 90°">${icon('rotate', 16)}<span>Rotate</span></button>
      ${isSvg ? `<button class="pill-btn" data-t="source">${icon('code', 16)}<span>Source</span></button>` : ''}
    `;
    toolbar.querySelector('[data-t="out"]').onclick = () => { this.zoom = Math.max(0.25, this.zoom - 0.25); apply(); };
    toolbar.querySelector('[data-t="in"]').onclick = () => { this.zoom = Math.min(5, this.zoom + 0.25); apply(); };
    toolbar.querySelector('[data-t="fit"]').onclick = () => { this.zoom = 1; this.rotation = 0; this.panX = 0; this.panY = 0; apply(); };
    toolbar.querySelector('[data-t="rotate"]').onclick = () => { this.rotation = (this.rotation + 90) % 360; apply(); };
    img.ondblclick = () => { this.zoom = this.zoom > 1 ? 1 : 2; apply(); };
    stage.addEventListener('wheel', (e) => {
      if (e.ctrlKey || e.metaKey || this.zoom > 1) {
        e.preventDefault();
        this.zoom = Math.max(0.25, Math.min(5, this.zoom + (e.deltaY < 0 ? 0.15 : -0.15)));
        apply();
      }
    }, { passive: false });
    if (isSvg) {
      toolbar.querySelector('[data-t="source"]').onclick = async () => {
        if (!this.currentText) this.currentText = await this.currentBlob.text();
        this.textMode = 'raw';
        this.renderText(file, 'svg');
      };
    }
  }

  async renderPdf(file, blob, isStale) {
    const stage = this.root.querySelector('#pv-stage');
    const toolbar = this.root.querySelector('#pv-toolbar');
    const openUrl = this.currentUrl;

    const showPdfFallback = (message) => {
      if (isStale()) return;
      stage.innerHTML = `
        <div class="pv-fallback">
          <div class="pv-fb-icon cat-pdf">${fileCategoryIcon('pdf', 48)}</div>
          <h3>${escapeHtml(file.name)}</h3>
          <p>${escapeHtml(message)}</p>
          <div class="pv-fb-meta">${formatBytes(file.size)} · application/pdf</div>
          <div class="pv-fb-actions">
            <a class="btn primary" href="${openUrl}" target="_blank" rel="noopener noreferrer">${icon('external', 16)} Open full PDF</a>
            <button class="btn ghost" id="pv-pdf-fb-dl">${icon('download', 16)} Download</button>
          </div>
        </div>
      `;
      stage.querySelector('#pv-pdf-fb-dl').onclick = () => downloadBlob(this.currentBlob || blob, file.name);
      toolbar.className = 'pv-toolbar has-controls';
      toolbar.innerHTML = `
        <a class="pill-btn primary-soft" href="${openUrl}" target="_blank" rel="noopener noreferrer">${icon('external', 16)}<span>Open</span></a>
        <button class="pill-btn" data-t="dl">${icon('download', 16)}<span>Download</span></button>
      `;
      toolbar.querySelector('[data-t="dl"]').onclick = () => downloadBlob(this.currentBlob || blob, file.name);
    };

    stage.innerHTML = `<div class="pv-loading"><div class="spinner"></div><span>Loading PDF…</span></div>`;
    toolbar.className = 'pv-toolbar has-controls';
    toolbar.innerHTML = `
      <span class="pv-hint">PDF preview</span>
      <a class="pill-btn primary-soft" href="${openUrl}" target="_blank" rel="noopener noreferrer">${icon('external', 16)}<span>Open</span></a>
      <button class="pill-btn" data-t="dl">${icon('download', 16)}<span>Download</span></button>
    `;
    toolbar.querySelector('[data-t="dl"]').onclick = () => downloadBlob(this.currentBlob || blob, file.name);

    let pdfDoc;
    try {
      const pdfjsLib = await loadPdfJs();
      if (isStale()) return;
      const bytes = new Uint8Array(await blob.arrayBuffer());
      if (isStale()) return;
      const loadingTask = pdfjsLib.getDocument({ data: bytes });
      pdfDoc = await loadingTask.promise;
    } catch (err) {
      if (err?.name === 'PasswordException') {
        showPdfFallback('This PDF is password-protected. Open or download it to view.');
      } else {
        showPdfFallback(err?.message || 'Could not render this PDF inline.');
      }
      return;
    }

    if (isStale()) {
      try { pdfDoc.destroy(); } catch {}
      return;
    }

    this.pdfDoc = pdfDoc;
    this.pdfPage = 1;
    this.pdfPageCount = pdfDoc.numPages;
    this.pdfZoom = 1;

    stage.innerHTML = `
      <div class="pv-pdf-viewer" id="pv-pdf-viewer">
        <div class="pv-pdf-page-box" id="pv-pdf-page-box">
          <canvas id="pv-pdf-canvas"></canvas>
          <div class="pv-pdf-status hidden" id="pv-pdf-status"><div class="spinner"></div></div>
        </div>
      </div>
    `;

    const viewer = stage.querySelector('#pv-pdf-viewer');
    const canvas = stage.querySelector('#pv-pdf-canvas');
    const statusEl = stage.querySelector('#pv-pdf-status');
    const ctx = canvas.getContext('2d', { alpha: false });

    toolbar.className = 'pv-toolbar has-controls pv-pdf-toolbar';
    toolbar.innerHTML = `
      <div class="pv-pdf-group">
        <button class="pill-btn" data-t="prev" title="Previous page" ${this.pdfPageCount <= 1 ? 'disabled' : ''}>${icon('chevronLeft', 16)}</button>
        <span class="pv-pdf-page-ctl">
          <input type="number" min="1" max="${this.pdfPageCount}" value="1" class="pv-pdf-page-input" id="pv-pdf-page-input" aria-label="Page number" />
          <span class="pv-pdf-total">/ ${this.pdfPageCount}</span>
        </span>
        <button class="pill-btn" data-t="next" title="Next page" ${this.pdfPageCount <= 1 ? 'disabled' : ''}>${icon('chevronRight', 16)}</button>
      </div>
      <div class="pv-pdf-group">
        <button class="pill-btn" data-t="out" title="Zoom out">${icon('zoomOut', 16)}</button>
        <span class="pv-zoom-label" id="pv-pdf-zoom-label">100%</span>
        <button class="pill-btn" data-t="in" title="Zoom in">${icon('zoomIn', 16)}</button>
        <button class="pill-btn hide-xs" data-t="fit" title="Fit width">${icon('maximize', 15)}<span>Fit</span></button>
      </div>
      <div class="pv-pdf-group">
        <a class="pill-btn primary-soft" href="${openUrl}" target="_blank" rel="noopener noreferrer" title="Open full PDF">${icon('external', 16)}<span class="hide-xs">Open</span></a>
        <button class="pill-btn" data-t="dl" title="Download">${icon('download', 16)}<span class="hide-xs">Download</span></button>
      </div>
    `;

    const prevBtn = toolbar.querySelector('[data-t="prev"]');
    const nextBtn = toolbar.querySelector('[data-t="next"]');
    const pageInput = toolbar.querySelector('#pv-pdf-page-input');
    const zoomLabel = toolbar.querySelector('#pv-pdf-zoom-label');

    const syncControls = () => {
      prevBtn.disabled = this.pdfPage <= 1;
      nextBtn.disabled = this.pdfPage >= this.pdfPageCount;
      pageInput.value = String(this.pdfPage);
      zoomLabel.textContent = `${Math.round(this.pdfZoom * 100)}%`;
    };

    const renderPage = async (pageNum, resetScroll = false) => {
      if (isStale() || !this.pdfDoc) return;
      this.pdfPage = Math.max(1, Math.min(this.pdfPageCount, pageNum));
      syncControls();

      if (this.pdfRenderTask) {
        try { this.pdfRenderTask.cancel(); } catch {}
        this.pdfRenderTask = null;
      }
      statusEl.classList.remove('hidden');

      try {
        const page = await this.pdfDoc.getPage(this.pdfPage);
        if (isStale() || !this.pdfDoc) return;

        const baseVp = page.getViewport({ scale: 1 });
        const availW = Math.max(240, viewer.clientWidth - 20);
        const fitScale = Math.min(2.2, availW / baseVp.width);
        const cssScale = fitScale * this.pdfZoom;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const viewport = page.getViewport({ scale: cssScale });
        const renderViewport = page.getViewport({ scale: cssScale * dpr });

        // Cap canvas dimensions for mobile WebView stability
        const maxSide = 4096;
        const cap = Math.min(1, maxSide / Math.max(renderViewport.width, renderViewport.height));
        const targetVp = cap < 1 ? page.getViewport({ scale: cssScale * dpr * cap }) : renderViewport;

        canvas.width = Math.max(1, Math.floor(targetVp.width));
        canvas.height = Math.max(1, Math.floor(targetVp.height));
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        const task = page.render({ canvasContext: ctx, viewport: targetVp });
        this.pdfRenderTask = task;
        await task.promise;
        if (this.pdfRenderTask === task) this.pdfRenderTask = null;
        if (resetScroll) {
          viewer.scrollTop = 0;
          viewer.scrollLeft = 0;
        }
      } catch (err) {
        if (err?.name === 'RenderingCancelledException') return;
        showPdfFallback(err?.message || 'Could not render this PDF page.');
      } finally {
        statusEl.classList.add('hidden');
      }
    };

    prevBtn.onclick = () => renderPage(this.pdfPage - 1, true);
    nextBtn.onclick = () => renderPage(this.pdfPage + 1, true);
    pageInput.addEventListener('change', () => {
      const n = parseInt(pageInput.value, 10);
      if (Number.isFinite(n)) renderPage(n, true);
      else syncControls();
    });
    pageInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        pageInput.blur();
      }
    });
    toolbar.querySelector('[data-t="out"]').onclick = () => {
      this.pdfZoom = Math.max(0.5, Math.round((this.pdfZoom - 0.25) * 100) / 100);
      renderPage(this.pdfPage);
    };
    toolbar.querySelector('[data-t="in"]').onclick = () => {
      this.pdfZoom = Math.min(3.5, Math.round((this.pdfZoom + 0.25) * 100) / 100);
      renderPage(this.pdfPage);
    };
    const fitBtn = toolbar.querySelector('[data-t="fit"]');
    if (fitBtn) fitBtn.onclick = () => {
      this.pdfZoom = 1;
      renderPage(this.pdfPage, true);
    };
    toolbar.querySelector('[data-t="dl"]').onclick = () => downloadBlob(this.currentBlob || blob, file.name);

    await renderPage(1, true);
  }

  bindSpeedControls(mediaEl, toolbar) {
    toolbar.className = 'pv-toolbar has-controls';
    toolbar.innerHTML = `
      <span class="pv-hint">Speed</span>
      ${[0.75, 1, 1.25, 1.5, 2].map((r) => `<button class="pill-btn ${r === 1 ? 'is-active' : ''}" data-rate="${r}">${r}×</button>`).join('')}
    `;
    toolbar.querySelectorAll('[data-rate]').forEach((btn) => {
      btn.onclick = () => {
        mediaEl.playbackRate = Number(btn.dataset.rate);
        toolbar.querySelectorAll('[data-rate]').forEach((b) => b.classList.remove('is-active'));
        btn.classList.add('is-active');
      };
    });
  }

  renderVideo() {
    const stage = this.root.querySelector('#pv-stage');
    const toolbar = this.root.querySelector('#pv-toolbar');
    stage.innerHTML = `
      <div class="pv-media-wrap">
        <video id="pv-video" controls playsinline src="${this.currentUrl}"></video>
      </div>
    `;
    this.bindSpeedControls(stage.querySelector('#pv-video'), toolbar);
  }

  renderAudio(file) {
    const stage = this.root.querySelector('#pv-stage');
    const toolbar = this.root.querySelector('#pv-toolbar');
    stage.innerHTML = `
      <div class="pv-audio-card">
        <div class="pv-audio-art">${icon('audio', 48)}</div>
        <h3>${escapeHtml(file.name)}</h3>
        <p>${formatBytes(file.size)} · ${escapeHtml(file.mime || 'Audio')}</p>
        <audio id="pv-audio" controls src="${this.currentUrl}"></audio>
      </div>
    `;
    this.bindSpeedControls(stage.querySelector('#pv-audio'), toolbar);
  }

  renderText(file, ext) {
    const stage = this.root.querySelector('#pv-stage');
    const toolbar = this.root.querySelector('#pv-toolbar');
    const isMd = ext === 'md' || ext === 'markdown';
    const isCsv = ext === 'csv' || ext === 'tsv';
    const isJson = ext === 'json';
    const isSvg = ext === 'svg';

    let contentHtml = '';
    if (this.textMode === 'edit') {
      contentHtml = `<textarea class="pv-editor" id="pv-editor" spellcheck="false">${escapeHtml(this.currentText)}</textarea>`;
    } else if (this.textMode === 'rendered' && isMd) {
      contentHtml = `<article class="pv-markdown">${renderMarkdown(this.currentText)}</article>`;
    } else if (this.textMode === 'table' && isCsv) {
      const rows = parseCSV(this.currentText);
      if (!rows.length) {
        contentHtml = '<div class="pv-empty-note">Empty CSV file</div>';
      } else {
        const [head, ...body] = rows;
        contentHtml = `
          <div class="pv-table-wrap">
            <table class="pv-table">
              <thead><tr>${head.map((c) => `<th>${escapeHtml(c)}</th>`).join('')}</tr></thead>
              <tbody>${body.map((r) => `<tr>${head.map((_, i) => `<td>${escapeHtml(r[i] ?? '')}</td>`).join('')}</tr>`).join('')}</tbody>
            </table>
          </div>
        `;
      }
    } else {
      let display = this.currentText;
      if (this.textMode === 'pretty' && isJson) {
        try { display = JSON.stringify(JSON.parse(this.currentText), null, 2); } catch {}
      }
      const lines = display.split('\n');
      const highlighted = highlightCode(display, ext);
      const nums = lines.map((_, i) => `<span>${i + 1}</span>`).join('');
      contentHtml = `
        <div class="pv-code-wrap">
          <div class="pv-gutter" aria-hidden="true">${nums}</div>
          <pre class="pv-code"><code>${highlighted}</code></pre>
        </div>
      `;
    }

    stage.innerHTML = `<div class="pv-doc-surface">${contentHtml}</div>`;

    const buttons = [];
    if (isSvg) buttons.push(`<button class="pill-btn" data-mode="svg-img">${icon('image', 15)}<span>Image</span></button>`);
    if (isMd) buttons.push(`<button class="pill-btn ${this.textMode === 'rendered' ? 'is-active' : ''}" data-mode="rendered">${icon('eye', 15)}<span>Preview</span></button>`);
    if (isCsv) buttons.push(`<button class="pill-btn ${this.textMode === 'table' ? 'is-active' : ''}" data-mode="table">${icon('table', 15)}<span>Table</span></button>`);
    if (isJson) buttons.push(`<button class="pill-btn ${this.textMode === 'pretty' ? 'is-active' : ''}" data-mode="pretty">${icon('sparkles', 15)}<span>Formatted</span></button>`);
    buttons.push(`<button class="pill-btn ${this.textMode === 'raw' ? 'is-active' : ''}" data-mode="raw">${icon('code', 15)}<span>Raw</span></button>`);
    if (!file.trashed) {
      buttons.push(`<button class="pill-btn ${this.textMode === 'edit' ? 'is-active' : ''}" data-mode="edit">${icon('edit', 15)}<span>Edit</span></button>`);
    }
    buttons.push(`<button class="pill-btn" data-act="copy">${icon('copy', 15)}<span>Copy</span></button>`);
    if (this.textMode !== 'edit') {
      buttons.push(`<button class="pill-btn" data-act="find" title="${t('Find in document')} (Ctrl+F)">${icon('search', 15)}<span>${t('Find')}</span></button>`);
    }
    if (this.textMode === 'edit' || this.isDirty) {
      buttons.push(`<button class="pill-btn primary-solid" data-act="save">${icon('save', 15)}<span>Save</span></button>`);
    }

    toolbar.className = 'pv-toolbar has-controls';
    toolbar.innerHTML = buttons.join('');

    const findBtn = toolbar.querySelector('[data-act="find"]');
    if (findBtn) findBtn.onclick = () => this.openFind();
    if (this.findOpen && this.textMode !== 'edit') {
      requestAnimationFrame(() => this.openFind());
    }

    toolbar.querySelectorAll('[data-mode]').forEach((btn) => {
      btn.onclick = () => {
        // Keep edits when switching preview modes (draft is preserved and Save stays available)
        this.captureDraft();
        const mode = btn.dataset.mode;
        if (mode === 'svg-img') {
          this.renderImage(file, 'svg');
          return;
        }
        this.textMode = mode;
        this.renderText(file, ext);
      };
    });

    toolbar.querySelector('[data-act="copy"]').onclick = async () => {
      try {
        await navigator.clipboard.writeText(this.currentText);
        this.cb.toast?.('Copied content to clipboard');
      } catch {
        this.cb.toast?.('Clipboard unavailable');
      }
    };

    const ed = this.textMode === 'edit' ? stage.querySelector('#pv-editor') : null;
    if (ed) {
      ed.focus();
      ed.addEventListener('input', () => {
        if (ed.value !== this.currentText) this.isDirty = true;
      });
      ed.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
          e.preventDefault();
          doSave();
        }
      });
    }
    const saveBtn = toolbar.querySelector('[data-act="save"]');
    if (saveBtn) saveBtn.onclick = () => doSave();

    const doSave = async () => {
      const saved = await this.persistDraft({ force: true });
      if (!saved || !this.isOpen) return;
      this.textMode = isMd ? 'rendered' : (isCsv ? 'table' : (isJson ? 'pretty' : 'raw'));
      this.renderText(file, ext);
    };
  }

  showFallback(file, message) {
    const stage = this.root.querySelector('#pv-stage');
    const toolbar = this.root.querySelector('#pv-toolbar');
    const cat = getCategory(file.mime, file.name);
    stage.innerHTML = `
      <div class="pv-fallback">
        <div class="pv-fb-icon cat-${cat}">${fileCategoryIcon(cat, 48)}</div>
        <h3>${escapeHtml(file.name)}</h3>
        <p>${escapeHtml(message)}</p>
        <div class="pv-fb-meta">${formatBytes(file.size)} · ${escapeHtml(file.mime || 'Binary file')}</div>
        <button class="btn primary" id="pv-fb-dl">${icon('download', 17)} Download file</button>
      </div>
    `;
    stage.querySelector('#pv-fb-dl').onclick = () => {
      if (this.currentBlob) downloadBlob(this.currentBlob, file.name);
    };
    toolbar.className = 'pv-toolbar';
    toolbar.innerHTML = '';
  }

  updateInspector(file) {
    const panel = this.root.querySelector('#pv-inspector');
    if (!panel) return;
    const labelObj = COLOR_LABELS.find((c) => c.id === file.color);
    const folderPath = this.cb.getFolderPath?.(file.folderId) || 'All Files';
    panel.innerHTML = `
      <div class="insp-head">
        <span>Details</span>
        <button class="icon-btn" data-insp-close>${icon('x', 16)}</button>
      </div>
      <div class="insp-group">
        <div class="insp-row"><span>Name</span><strong>${escapeHtml(file.name)}</strong></div>
        <div class="insp-row"><span>Location</span><strong>${escapeHtml(folderPath)}</strong></div>
        <div class="insp-row"><span>Size</span><strong>${formatBytes(this.currentBlob?.size ?? file.size)}</strong></div>
        <div class="insp-row"><span>Type</span><strong>${escapeHtml(file.mime || 'Unknown')}</strong></div>
        <div class="insp-row"><span>Modified</span><strong>${formatFullDate(file.updatedAt)}</strong></div>
        <div class="insp-row"><span>Created</span><strong>${formatFullDate(file.createdAt)}</strong></div>
        ${labelObj ? `<div class="insp-row"><span>Label</span><strong><i class="dot" style="background:${labelObj.hex}"></i> ${labelObj.name}</strong></div>` : ''}
      </div>
      <div class="insp-group">
        <div class="insp-label">Tags</div>
        <div class="insp-tags">
          ${(file.tags || []).length ? file.tags.map((t) => `<span class="tag-chip">#${escapeHtml(t)}</span>`).join('') : '<span class="muted">No tags</span>'}
        </div>
        <button class="btn ghost sm full" data-insp-tags>${icon('tag', 14)} Edit tags & note</button>
      </div>
      ${file.note ? `<div class="insp-group"><div class="insp-label">Note</div><p class="insp-note">${escapeHtml(file.note)}</p></div>` : ''}
      <div class="insp-group">
        <div class="insp-label">Checksum (SHA-256)</div>
        <div class="insp-hash" id="insp-hash">
          <button class="btn ghost sm full" data-insp-hash>Compute checksum</button>
        </div>
      </div>
    `;
    panel.querySelector('[data-insp-close]').onclick = () => {
      this.showInfo = false;
      panel.classList.remove('open');
      this.root.querySelector('[data-pv-action="info"]')?.classList.remove('is-active');
    };
    panel.querySelector('[data-insp-tags]').onclick = () => this.cb.onEditTags?.(file);
    panel.querySelector('[data-insp-hash]').onclick = async () => {
      const box = panel.querySelector('#insp-hash');
      box.textContent = 'Computing…';
      try {
        const blob = this.currentBlob || await this.cb.getBlob?.(file);
        if (!blob || this.items[this.index]?.id !== file.id) {
          box.textContent = 'File content unavailable';
          return;
        }
        const hex = await sha256Hex(blob);
        if (this.items[this.index]?.id !== file.id) return;
        box.innerHTML = `<code class="hash-code">${escapeHtml(hex)}</code>`;
      } catch {
        box.textContent = 'Could not compute checksum';
      }
    };
  }
}
