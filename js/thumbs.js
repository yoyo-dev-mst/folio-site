// Thumbnail helpers: downscale raster images and keep a small LRU of object URLs
import { getExt } from './utils.js';

const SKIP_THUMB_EXTS = new Set(['svg', 'gif']);
const MAX_URLS = 140;
const urlCache = new Map(); // id -> url (Map preserves insertion order for LRU)

export function fitDimensions(width, height, maxSide = 320) {
  const w = Number(width) || 0;
  const h = Number(height) || 0;
  const max = Number(maxSide) || 320;
  if (w <= 0 || h <= 0) return { width: 1, height: 1 };
  const scale = Math.min(1, max / Math.max(w, h));
  return {
    width: Math.max(1, Math.round(w * scale)),
    height: Math.max(1, Math.round(h * scale))
  };
}

export function isThumbable(mime = '', name = '') {
  const ext = getExt(name);
  if (SKIP_THUMB_EXTS.has(ext)) return false;
  return (mime || '').toLowerCase().startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'avif'].includes(ext);
}

export function getCachedThumbUrl(id) {
  if (!urlCache.has(id)) return null;
  const url = urlCache.get(id);
  urlCache.delete(id);
  urlCache.set(id, url);
  return url;
}

export function setCachedThumbUrl(id, url) {
  if (urlCache.has(id)) {
    const old = urlCache.get(id);
    urlCache.delete(id);
    if (old && old !== url) URL.revokeObjectURL(old);
  }
  urlCache.set(id, url);
  while (urlCache.size > MAX_URLS) {
    const [oldestId, oldestUrl] = urlCache.entries().next().value;
    urlCache.delete(oldestId);
    URL.revokeObjectURL(oldestUrl);
  }
}

export function evictThumbUrl(id) {
  if (!urlCache.has(id)) return;
  URL.revokeObjectURL(urlCache.get(id));
  urlCache.delete(id);
}

export function thumbStamp(file) {
  return `${file.updatedAt || 0}:${file.size || 0}`;
}

function loadImageElement(blob) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Image decode failed')); };
    img.src = url;
  });
}

async function canvasToBlob(canvas, type, quality) {
  if (canvas.convertToBlob) return await canvas.convertToBlob({ type, quality });
  return await new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

function supportsWebpCanvas() {
  try {
    const c = document.createElement('canvas');
    c.width = 1; c.height = 1;
    return c.toDataURL('image/webp').startsWith('data:image/webp');
  } catch {
    return false;
  }
}

let webpSupport = null;

// Returns a small preview Blob (WebP/JPEG) or null when processing is not possible.
export async function makeThumbnail(blob, mime = '', name = '', maxSide = 320) {
  if (!blob || !blob.size) return null;
  if (!isThumbable(mime || blob.type, name)) return null;
  try {
    let source;
    let sourceW;
    let sourceH;
    if (typeof createImageBitmap === 'function' && !/\.(ico)$/i.test(name || '')) {
      try {
        source = await createImageBitmap(blob);
        sourceW = source.width;
        sourceH = source.height;
      } catch {
        source = null;
      }
    }
    if (!source) {
      source = await loadImageElement(blob);
      sourceW = source.naturalWidth || source.width;
      sourceH = source.naturalHeight || source.height;
    }
    if (!sourceW || !sourceH) return null;
    if (sourceW <= maxSide && sourceH <= maxSide && blob.size <= 180 * 1024) return blob;
    const dims = fitDimensions(sourceW, sourceH, maxSide);
    if (webpSupport === null) webpSupport = supportsWebpCanvas();
    const canvas = typeof OffscreenCanvas === 'function'
      ? new OffscreenCanvas(dims.width, dims.height)
      : Object.assign(document.createElement('canvas'), dims);
    if (!canvas.getContext) return null;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    // Draw a white base so transparent PNGs don't turn black when encoded as JPEG
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, dims.width, dims.height);
    ctx.drawImage(source, 0, 0, dims.width, dims.height);
    if (source.close) source.close();
    const type = webpSupport ? 'image/webp' : 'image/jpeg';
    const out = await canvasToBlob(canvas, type, 0.72);
    if (!out || !out.size) return null;
    return out.size < blob.size ? out : blob;
  } catch {
    return null;
  }
}
