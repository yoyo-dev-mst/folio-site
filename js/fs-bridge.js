// Optional File System Access API bridge for supported desktop Chromium browsers
import { getMimeFromName, uid } from './utils.js';

export function isLocalFolderSupported() {
  return typeof window !== 'undefined' && typeof window.showDirectoryPicker === 'function';
}

export async function pickLocalFolder() {
  if (!isLocalFolderSupported()) {
    throw new Error('Your browser does not support direct folder mounting. Use "Upload Folder" or drag-and-drop instead.');
  }
  const handle = await window.showDirectoryPicker({ mode: 'readwrite' });
  return handle;
}

// Recursively list files inside a directory handle (capped sensibly for speed)
export async function scanLocalFolder(rootHandle, maxFiles = 500) {
  const folders = [];
  const files = [];
  const pathToFolderId = new Map();
  let count = 0;

  async function walk(dirHandle, parentId, relPath) {
    for await (const [name, entry] of dirHandle.entries()) {
      if (count >= maxFiles) return;
      if (name.startsWith('.')) continue; // skip hidden dotfiles
      if (entry.kind === 'directory') {
        const fid = `local_fld_${uid('d')}`;
        const fPath = relPath ? `${relPath}/${name}` : name;
        pathToFolderId.set(fPath, fid);
        folders.push({
          id: fid,
          name,
          parentId,
          color: '#64748B',
          order: folders.length,
          createdAt: Date.now(),
          isLocal: true,
          handle: entry
        });
        await walk(entry, fid, fPath);
      } else if (entry.kind === 'file') {
        count++;
        try {
          const file = await entry.getFile();
          const mime = file.type || getMimeFromName(name);
          files.push({
            id: `local_file_${uid('f')}`,
            name,
            folderId: parentId,
            mime,
            size: file.size,
            tags: ['local'],
            color: null,
            starred: false,
            note: relPath ? `Local path: ${relPath}/${name}` : `Local file: ${name}`,
            order: files.length,
            searchText: name.toLowerCase(),
            createdAt: file.lastModified || Date.now(),
            updatedAt: file.lastModified || Date.now(),
            trashed: false,
            isLocal: true,
            handle: entry
          });
        } catch {}
      }
    }
  }

  await walk(rootHandle, null, '');
  return { rootName: rootHandle.name, folders, files };
}

export async function readLocalFileBlob(fileMeta) {
  if (!fileMeta?.handle) return null;
  return await fileMeta.handle.getFile();
}

export async function writeLocalFileText(fileMeta, text) {
  if (!fileMeta?.handle?.createWritable) {
    throw new Error('Write permission unavailable for this local file.');
  }
  const writable = await fileMeta.handle.createWritable();
  await writable.write(text);
  await writable.close();
}
