// Loads the compiled content (`manifest.json`, `lessons/<id>.json`) from the local server, with an in-memory cache.
// The URL is relative to the page (`content/...`), so it works under the server's per-run path prefix.
import { isLessonId, isCheckpointId } from '../validators/progress-rules.js';

/** Failure to load content; `code` is `missing` (not served or not JSON) or `invalid` (wrong shape). */
export class LoadError extends Error {
  /** @param {'missing'|'invalid'} code @param {string} message */
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);

/**
 * @param {{fetchFn?:typeof fetch, base?:string}} [opts] `base` is the content folder relative to the page
 * @returns {{manifest:()=>Promise<object>, lesson:(id:string)=>Promise<object>, clear:()=>void}}
 */
export function createLoader({ fetchFn = (...a) => fetch(...a), base = 'content/' } = {}) {
  const cache = new Map();

  async function getJson(path) {
    let res;
    try { res = await fetchFn(base + path); } catch { throw new LoadError('missing', `${path}: not reachable`); }
    if (!res.ok) throw new LoadError('missing', `${path}: ${res.status}`);
    try { return await res.json(); } catch { throw new LoadError('invalid', `${path}: not JSON`); }
  }

  function cached(key, load) {
    if (!cache.has(key)) {
      // A failure is not cached, so a rebuilt content folder is picked up by the next try.
      cache.set(key, load().catch((e) => { cache.delete(key); throw e; }));
    }
    return cache.get(key);
  }

  return {
    manifest: () => cached('manifest', async () => {
      const m = await getJson('manifest.json');
      if (!isObj(m) || !Array.isArray(m.modules)) throw new LoadError('invalid', 'manifest.json: no modules list');
      return m;
    }),
    lesson: (id) => cached(`lesson:${id}`, async () => {
      if (!isLessonId(id) && !isCheckpointId(id)) throw new LoadError('invalid', `bad lesson id ${JSON.stringify(id)}`);
      const l = await getJson(`lessons/${id}.json`);
      if (!isObj(l) || l.id !== id || !Array.isArray(l.blocks)) throw new LoadError('invalid', `lessons/${id}.json: unexpected shape`);
      return l;
    }),
    clear: () => cache.clear(),
  };
}

let shared = null;
/** The loader the shell views share (one cache for the home screen and the lessons). */
export function sharedLoader() {
  return (shared ||= createLoader());
}
