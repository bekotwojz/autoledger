// Yerel veritabanı: tüm kayıtlar cihazın kendi tarayıcı veritabanında (IndexedDB) tutulur.
// Sunucu ya da hesap gerekmez; uygulama tamamen çevrimdışı çalışır.
// Koleksiyon / belge yapısı: vehicles, expenses, photos, settings.

const DB_NAME = 'autoledger';
const STORE = 'docs';
const cols = new Map();               // koleksiyon -> Map(id -> veri)
const colListeners = new Map();       // koleksiyon -> Set(cb)
const docListeners = new Map();       // "koleksiyon/id" -> Set(cb)
let idb = null;

function openIdb() {
  return new Promise((res) => {
    if (!('indexedDB' in window)) return res(null);
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => res(req.result);
    req.onerror = () => res(null); // ör. gizli sekme: bellekte çalış
  });
}
const tx = (mode) => idb.transaction(STORE, mode).objectStore(STORE);
const col = (c) => { if (!cols.has(c)) cols.set(c, new Map()); return cols.get(c); };

// Açılışta tüm kayıtları belleğe al
idb = await openIdb();
if (idb) {
  await new Promise((res) => {
    const req = tx('readonly').openCursor();
    req.onsuccess = () => {
      const cur = req.result;
      if (!cur) return res();
      const [c, id] = String(cur.key).split('/');
      col(c).set(id, cur.value);
      cur.continue();
    };
    req.onerror = () => res();
  });
}

function persist(key, value) {
  if (!idb) return Promise.resolve();
  return new Promise((res, rej) => {
    const r = value === undefined ? tx('readwrite').delete(key) : tx('readwrite').put(value, key);
    r.onsuccess = () => res(); r.onerror = () => rej(r.error);
  });
}

const snapOf = (c, id) => { const d = col(c).get(id); return { id, exists: () => d !== undefined, data: () => d }; };
function emit(c, id) {
  const docs = [...col(c)].map(([i, d]) => ({ id: i, data: () => d }));
  (colListeners.get(c) || []).forEach((cb) => cb({ docs }));
  (docListeners.get(`${c}/${id}`) || []).forEach((cb) => cb(snapOf(c, id)));
}
const TS = Symbol('timestamp');
const resolve = (data) => Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v === TS ? { seconds: Date.now() / 1000 } : v]));
const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

export const db = {};
export const serverTimestamp = () => TS;
export const collection = (_db, c) => ({ c });
export const doc = (a, c, id) => (a && a.c ? { c: a.c, id: newId() } : { c, id });

export async function setDoc(ref, data) {
  const v = resolve(data);
  col(ref.c).set(ref.id, v); emit(ref.c, ref.id);
  await persist(`${ref.c}/${ref.id}`, v);
}
export async function updateDoc(ref, data) {
  const v = { ...(col(ref.c).get(ref.id) || {}), ...resolve(data) };
  col(ref.c).set(ref.id, v); emit(ref.c, ref.id);
  await persist(`${ref.c}/${ref.id}`, v);
}
export async function deleteDoc(ref) {
  col(ref.c).delete(ref.id); emit(ref.c, ref.id);
  await persist(`${ref.c}/${ref.id}`, undefined);
}
export async function getDoc(ref) { return snapOf(ref.c, ref.id); }

/** Koleksiyon ya da belge değişikliklerini dinler; ilk durum hemen gönderilir. */
export function onSnapshot(ref, cb) {
  const map = ref.id ? docListeners : colListeners;
  const key = ref.id ? `${ref.c}/${ref.id}` : ref.c;
  if (!map.has(key)) map.set(key, new Set());
  map.get(key).add(cb);
  queueMicrotask(() => (ref.id ? cb(snapOf(ref.c, ref.id)) : cb({ docs: [...col(ref.c)].map(([i, d]) => ({ id: i, data: () => d })) })));
  return () => map.get(key).delete(cb);
}

/** Bir koleksiyondaki belge kimliklerini döndürür (örnek veri temizliği için). */
export const ids = (c) => [...col(c).keys()];
