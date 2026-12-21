export type IdbStoreName = 'surahs' | 'audio' | 'tafsir' | 'recordings';

const DB_NAME = 'gonullere_sifa_idb_v2';
const DB_VERSION = 1;
const STORES: IdbStoreName[] = ['surahs', 'audio', 'tafsir', 'recordings'];

export interface IdbQuotaReport {
  supported: boolean;
  stores: Record<IdbStoreName, { count: number; approxBytes: number }>;
  totalApproxBytes: number;
  browserUsageBytes: number | null;
  browserQuotaBytes: number | null;
}

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        for (const store of STORES) {
          if (!db.objectStoreNames.contains(store)) {
            db.createObjectStore(store);
          }
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function approxSize(val: unknown): number {
  try {
    if (val instanceof Blob) return val.size;
    if (val instanceof ArrayBuffer) return val.byteLength;
    return new Blob([JSON.stringify(val ?? null)]).size;
  } catch {
    return 0;
  }
}

export async function idbPut(storeName: IdbStoreName, key: string, value: unknown): Promise<boolean> {
  const db = await openDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).put(value, key);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

export async function idbGet<T = unknown>(storeName: IdbStoreName, key: string): Promise<T | null> {
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).get(key);
      req.onsuccess = () => {
        db.close();
        resolve((req.result as T) ?? null);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

export async function idbClearStore(storeName: IdbStoreName): Promise<boolean> {
  const db = await openDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).clear();
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

export async function idbClearAll(): Promise<boolean> {
  const db = await openDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORES, 'readwrite');
      for (const s of STORES) {
        tx.objectStore(s).clear();
      }
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

export async function idbGetQuotaReport(): Promise<IdbQuotaReport> {
  const emptyStores: Record<IdbStoreName, { count: number; approxBytes: number }> = {
    surahs: { count: 0, approxBytes: 0 },
    audio: { count: 0, approxBytes: 0 },
    tafsir: { count: 0, approxBytes: 0 },
    recordings: { count: 0, approxBytes: 0 },
  };
  let browserUsageBytes: number | null = null;
  let browserQuotaBytes: number | null = null;

  if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
    try {
      const est = await navigator.storage.estimate();
      browserUsageBytes = typeof est.usage === 'number' ? est.usage : null;
      browserQuotaBytes = typeof est.quota === 'number' ? est.quota : null;
    } catch {
      // ignore storage estimate error
    }
  }

  const db = await openDb();
  if (!db) {
    return {
      supported: false,
      stores: emptyStores,
      totalApproxBytes: 0,
      browserUsageBytes,
      browserQuotaBytes,
    };
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORES, 'readonly');
      let remaining = STORES.length;
      for (const storeName of STORES) {
        const req = tx.objectStore(storeName).getAll();
        req.onsuccess = () => {
          const items = Array.isArray(req.result) ? req.result : [];
          let bytes = 0;
          for (const it of items) bytes += approxSize(it);
          emptyStores[storeName] = { count: items.length, approxBytes: bytes };
          remaining -= 1;
          if (remaining === 0) {
            db.close();
            const totalApproxBytes = STORES.reduce((s, k) => s + emptyStores[k].approxBytes, 0);
            resolve({
              supported: true,
              stores: emptyStores,
              totalApproxBytes,
              browserUsageBytes,
              browserQuotaBytes,
            });
          }
        };
        req.onerror = () => {
          remaining -= 1;
          if (remaining === 0) {
            db.close();
            const totalApproxBytes = STORES.reduce((s, k) => s + emptyStores[k].approxBytes, 0);
            resolve({
              supported: true,
              stores: emptyStores,
              totalApproxBytes,
              browserUsageBytes,
              browserQuotaBytes,
            });
          }
        };
      }
    } catch {
      db.close();
      resolve({
        supported: false,
        stores: emptyStores,
        totalApproxBytes: 0,
        browserUsageBytes,
        browserQuotaBytes,
      });
    }
  });
}
