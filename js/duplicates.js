// Duplicate detection helpers (size pre-pass + content hash grouping)
export function groupBySize(files = []) {
  const buckets = new Map();
  for (const f of files) {
    if (!f || f.trashed || !(f.size > 0)) continue;
    const list = buckets.get(f.size);
    if (list) list.push(f);
    else buckets.set(f.size, [f]);
  }
  return Array.from(buckets.values()).filter((g) => g.length > 1);
}

export function groupDuplicates(files = [], hashMap = new Map()) {
  const buckets = new Map();
  const getHash = typeof hashMap.get === 'function'
    ? (id) => hashMap.get(id)
    : (id) => hashMap[id];
  for (const f of files) {
    if (!f || f.trashed || !(f.size > 0)) continue;
    const hash = getHash(f.id);
    if (!hash) continue;
    const key = `${f.size}:${hash}`;
    const list = buckets.get(key);
    if (list) list.push(f);
    else buckets.set(key, [f]);
  }
  const wasted = (g) => (g[0].size || 0) * (g.length - 1);
  return Array.from(buckets.values())
    .filter((g) => g.length > 1)
    .sort((a, b) => wasted(b) - wasted(a) || b.length - a.length);
}
