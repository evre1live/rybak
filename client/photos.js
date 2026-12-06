// Снимки в телефоне рыбака (этап 50а): каждая открытка (P или «открытка» из фоторежима) ложится в альбом —
// в базу браузера (IndexedDB), уменьшенной до 960 × 540. В сохранение игры снимки не идут: оно маленькое и уходит
// на сервер, а альбом живёт только на этом устройстве. Хранится последние PHOTO_MAX, старые уходят сами.
export const PHOTO_MAX = 24;
const DB = 'rybak-photos';
const STORE = 'photos';

let dbp = null;
function open() {
  if (dbp) return dbp;
  dbp = new Promise((res, rej) => {
    if (typeof indexedDB === 'undefined') return rej(new Error('нет IndexedDB'));
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  }).catch((e) => {
    dbp = null;
    throw e;
  });
  return dbp;
}
function tx(mode, fn) {
  return open().then((db) => new Promise((res, rej) => {
    const t = db.transaction(STORE, mode);
    const out = fn(t.objectStore(STORE));
    t.oncomplete = () => res(out && 'result' in out ? out.result : out);
    t.onerror = () => rej(t.error);
    t.onabort = () => rej(t.error);
  }));
}
/** Уменьшенная копия холста открытки — JPEG, data-URL. */
export function shrink(cv, w = 960, q = 0.82) {
  const h = Math.round((cv.height / cv.width) * w);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  c.getContext('2d').drawImage(cv, 0, 0, w, h);
  return c.toDataURL('image/jpeg', q);
}
/** Положить снимок в альбом: { url, head, when, at }. Лишние старые — удаляются. → номер снимка или null. */
export async function savePhoto(rec) {
  try {
    const id = await tx('readwrite', (s) => s.add({ url: rec.url, head: String(rec.head || ''), when: String(rec.when || ''), at: Number(rec.at) || Date.now() }));
    const all = await listPhotos();
    for (const p of all.slice(PHOTO_MAX)) await delPhoto(p.id);
    return id;
  } catch (e) {
    console.warn('альбом', e);
    return null;
  }
}
/** Все снимки, новые первыми. */
export async function listPhotos() {
  try {
    const all = await tx('readonly', (s) => s.getAll());
    return (all || []).sort((a, b) => b.at - a.at || b.id - a.id);
  } catch {
    return [];
  }
}
export async function delPhoto(id) {
  try {
    await tx('readwrite', (s) => s.delete(id));
    return true;
  } catch {
    return false;
  }
}
