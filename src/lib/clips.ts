// Voice clips live in IndexedDB (localStorage is too small). Everything fails soft.
const DB = "khatavaani";
const STORE = "clips";

function open(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      if (typeof indexedDB === "undefined") return resolve(null);
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  const db = await open();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const req = fn(db.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export const putClip = (id: string, dataUrl: string) => tx("readwrite", (s) => s.put(dataUrl, id));
export const getClip = async (id: string) => ((await tx<string>("readonly", (s) => s.get(id) as IDBRequest<string>)) as string | null) ?? null;
export const clearClips = () => tx("readwrite", (s) => s.clear());

export async function allClips(): Promise<Record<string, string>> {
  const db = await open();
  if (!db) return {};
  return new Promise((resolve) => {
    const out: Record<string, string> = {};
    try {
      const req = db.transaction(STORE, "readonly").objectStore(STORE).openCursor();
      req.onsuccess = () => {
        const c = req.result;
        if (c) {
          out[String(c.key)] = c.value as string;
          c.continue();
        } else resolve(out);
      };
      req.onerror = () => resolve(out);
    } catch {
      resolve(out);
    }
  });
}
