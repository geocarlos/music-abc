/** Browser storage for the web build. IndexedDB holds the learner's files, trash, backups, progress and a first-run
 * marker; localStorage holds the settings (small, read synchronously at start). Nothing here knows about the rules:
 * `web-bridge.js` decides what is written, `core/api-core.js` decides what is valid.
 *
 * The store interface used by the bridge (and faked in tests):
 *   get(store, key) -> Promise<value | undefined>
 *   put(store, key, value) -> Promise<void>
 *   del(store, key) -> Promise<void>
 *   getAll(store) -> Promise<Array<[key, value]>>
 */

export const DB_NAME = 'musicabc';
export const DB_VERSION = 1;
export const STORES = ['files', 'trash', 'backups', 'progress', 'meta'];
export const SETTINGS_KEY = 'musicabc.settings';

const req = (r) => new Promise((resolve, reject) => {
  r.onsuccess = () => resolve(r.result);
  r.onerror = () => reject(r.error || new Error('IndexedDB request failed'));
});

const txDone = (tx) => new Promise((resolve, reject) => {
  tx.oncomplete = () => resolve();
  tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
  tx.onerror = () => reject(tx.error || new Error('IndexedDB transaction failed'));
});

/**
 * Open (and create or upgrade) the database.
 * @param {IDBFactory} [indexedDBFactory]
 * @returns {Promise<IDBDatabase>}
 */
export function openDb(indexedDBFactory = globalThis.indexedDB) {
  return new Promise((resolve, reject) => {
    if (!indexedDBFactory) { reject(new Error('IndexedDB is not available')); return; }
    const open = indexedDBFactory.open(DB_NAME, DB_VERSION);
    open.onupgradeneeded = () => {
      const db = open.result;
      for (const name of STORES) if (!db.objectStoreNames.contains(name)) db.createObjectStore(name);
    };
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error || new Error('IndexedDB could not be opened'));
    open.onblocked = () => reject(new Error('IndexedDB is blocked by another tab'));
  });
}

/**
 * The store interface over an open database.
 * @param {IDBDatabase} db
 */
export function createIdbStore(db) {
  const tx = (name, mode) => db.transaction(name, mode).objectStore(name);
  return {
    async get(store, key) {
      return req(tx(store, 'readonly').get(key));
    },
    async put(store, key, value) {
      const t = db.transaction(store, 'readwrite');
      t.objectStore(store).put(value, key);
      await txDone(t);
    },
    async del(store, key) {
      const t = db.transaction(store, 'readwrite');
      t.objectStore(store).delete(key);
      await txDone(t);
    },
    async getAll(store) {
      const s = tx(store, 'readonly');
      const [values, keys] = await Promise.all([req(s.getAll()), req(s.getAllKeys())]);
      return keys.map((k, i) => [k, values[i]]);
    },
  };
}

/**
 * Settings in localStorage: JSON under one key. Reads never throw; a write reports whether it stuck.
 * @param {Storage} [storage]
 */
export function createSettingsStorage(storage = globalThis.localStorage) {
  return {
    read() {
      try {
        const raw = storage.getItem(SETTINGS_KEY);
        if (!raw) return null;
        const data = JSON.parse(raw);
        return data && typeof data === 'object' && !Array.isArray(data) ? data : null;
      } catch {
        return null;
      }
    },
    write(settings) {
      try {
        storage.setItem(SETTINGS_KEY, JSON.stringify(settings));
        return true;
      } catch {
        return false;
      }
    },
  };
}

/** Ask the browser to keep this origin's data under storage pressure. Returns the answer, or false when unsupported. */
export async function requestPersistence(navigatorObj = globalThis.navigator) {
  try {
    return navigatorObj?.storage?.persist ? await navigatorObj.storage.persist() : false;
  } catch {
    return false;
  }
}
