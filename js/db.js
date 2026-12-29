// IndexedDB storage engine for Folio (with safe in-memory fallback if restricted)
const DB_NAME = 'folio_workspace_db';
const DB_VERSION = 1;

let dbInstance = null;
let memoryMode = false;
const mem = {
  folders: new Map(),
  files: new Map(),
  blobs: new Map(),
  meta: new Map()
};

// When IndexedDB is unavailable (file://, sandboxed frames, private mode…)
// keep the workspace in localStorage so files still survive a reload.
const LS_KEY = 'folio_fallback_v1';
let fallbackLoaded = null;
let fallbackTimer = null;

function loadFallbackStore() {
  if (fallbackLoaded) return fallbackLoaded;
  fallbackLoaded = (async () => {
    try {
      const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(LS_KEY) : null;
      if (!raw) return;
      const data = JSON.parse(raw);
      (data.folders || []).forEach((f) => mem.folders.set(f.id, f));
      (data.files || []).forEach((f) => mem.files.set(f.id, f));
      for (const [id, url] of Object.entries(data.blobs || {})) {
        try { mem.blobs.set(id, dataUrlToBlob(url)); } catch {}
      }
    } catch { /* ignore corrupt or blocked storage */ }
  })();
  return fallbackLoaded;
}

function scheduleFallbackSync() {
  if (fallbackTimer) return;
  fallbackTimer = setTimeout(async () => {
    fallbackTimer = null;
    try {
      if (typeof localStorage === 'undefined') return;
      const blobs = {};
      for (const [id, blob] of mem.blobs) {
        try { blobs[id] = await blobToBase64(blob); } catch {}
      }
      localStorage.setItem(LS_KEY, JSON.stringify({
        folders: Array.from(mem.folders.values()),
        files: Array.from(mem.files.values()),
        blobs
      }));
    } catch { /* storage full or blocked: stay in memory */ }
  }, 350);
}

async function useMemoryFallback() {
  memoryMode = true;
  await loadFallbackStore();
  return null;
}

function openDB() {
  if (dbInstance) return Promise.resolve(dbInstance);
  if (memoryMode || typeof indexedDB === 'undefined') return useMemoryFallback();
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains('folders')) {
          db.createObjectStore('folders', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('files')) {
          const fs = db.createObjectStore('files', { keyPath: 'id' });
          fs.createIndex('folderId', 'folderId', { unique: false });
        }
        if (!db.objectStoreNames.contains('blobs')) {
          db.createObjectStore('blobs');
        }
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta');
        }
      };
      req.onsuccess = () => {
        dbInstance = req.result;
        resolve(dbInstance);
      };
      req.onerror = () => { useMemoryFallback().then(resolve); };
      req.onblocked = () => { useMemoryFallback().then(resolve); };
    } catch {
      useMemoryFallback().then(resolve);
    }
  });
}

function reqToPromise(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function isMemoryFallback() {
  await openDB();
  return memoryMode;
}

export async function getMeta(key, fallback = null) {
  const db = await openDB();
  if (!db) return mem.meta.has(key) ? mem.meta.get(key) : fallback;
  const tx = db.transaction('meta', 'readonly');
  const val = await reqToPromise(tx.objectStore('meta').get(key));
  return val === undefined ? fallback : val;
}

export async function setMeta(key, value) {
  const db = await openDB();
  if (!db) { mem.meta.set(key, value); scheduleFallbackSync(); return; }
  const tx = db.transaction('meta', 'readwrite');
  await reqToPromise(tx.objectStore('meta').put(value, key));
}

export async function getAllFolders() {
  const db = await openDB();
  if (!db) return Array.from(mem.folders.values());
  const tx = db.transaction('folders', 'readonly');
  return await reqToPromise(tx.objectStore('folders').getAll());
}

export async function saveFolder(folder) {
  const db = await openDB();
  if (!db) { mem.folders.set(folder.id, folder); scheduleFallbackSync(); return folder; }
  const tx = db.transaction('folders', 'readwrite');
  await reqToPromise(tx.objectStore('folders').put(folder));
  return folder;
}

export async function deleteFolderRecord(id) {
  const db = await openDB();
  if (!db) { mem.folders.delete(id); scheduleFallbackSync(); return; }
  const tx = db.transaction('folders', 'readwrite');
  await reqToPromise(tx.objectStore('folders').delete(id));
}

export async function getAllFiles() {
  const db = await openDB();
  if (!db) return Array.from(mem.files.values());
  const tx = db.transaction('files', 'readonly');
  return await reqToPromise(tx.objectStore('files').getAll());
}

export async function saveFile(meta, blob) {
  const db = await openDB();
  if (!db) {
    mem.files.set(meta.id, meta);
    if (blob !== undefined) mem.blobs.set(meta.id, blob);
    scheduleFallbackSync();
    return meta;
  }
  const stores = blob !== undefined ? ['files', 'blobs'] : ['files'];
  const tx = db.transaction(stores, 'readwrite');
  tx.objectStore('files').put(meta);
  if (blob !== undefined) tx.objectStore('blobs').put(blob, meta.id);
  await new Promise((resolve, reject) => {
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
  return meta;
}

export async function saveFilesBatch(metaList) {
  const db = await openDB();
  if (!db) {
    metaList.forEach((m) => mem.files.set(m.id, m));
    scheduleFallbackSync();
    return;
  }
  const tx = db.transaction('files', 'readwrite');
  const store = tx.objectStore('files');
  metaList.forEach((m) => store.put(m));
  await new Promise((resolve, reject) => {
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
}

export async function getFileBlob(id) {
  const db = await openDB();
  if (!db) return mem.blobs.get(id) || null;
  const tx = db.transaction('blobs', 'readonly');
  const blob = await reqToPromise(tx.objectStore('blobs').get(id));
  return blob || null;
}

export async function deleteFilePermanently(id) {
  const db = await openDB();
  if (!db) {
    mem.files.delete(id);
    mem.blobs.delete(id);
    scheduleFallbackSync();
    return;
  }
  const tx = db.transaction(['files', 'blobs'], 'readwrite');
  tx.objectStore('files').delete(id);
  tx.objectStore('blobs').delete(id);
  await new Promise((resolve, reject) => {
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearAllWorkspace() {
  const db = await openDB();
  if (!db) {
    mem.folders.clear();
    mem.files.clear();
    mem.blobs.clear();
    scheduleFallbackSync();
    return;
  }
  const tx = db.transaction(['folders', 'files', 'blobs'], 'readwrite');
  tx.objectStore('folders').clear();
  tx.objectStore('files').clear();
  tx.objectStore('blobs').clear();
  await new Promise((resolve, reject) => {
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
}

export async function getStorageEstimate() {
  if (navigator.storage && navigator.storage.estimate) {
    try {
      return await navigator.storage.estimate();
    } catch {}
  }
  return null;
}

// Convert Blob to base64 for JSON workspace backup
export function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export function dataUrlToBlob(dataUrl, fallbackMime = 'application/octet-stream') {
  const [header, b64] = String(dataUrl).split(',');
  const mimeMatch = header && header.match(/data:([^;]+)/);
  const mime = mimeMatch ? mimeMatch[1] : fallbackMime;
  const bin = atob(b64 || '');
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}
