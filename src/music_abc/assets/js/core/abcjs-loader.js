/** Browser-only loader for the vendored abcjs bundle. The page has no `<script>` tag for it: whoever needs it
 * (the notation view, the dev workbench) awaits `loadAbcjs()` once. The file is served by the app itself
 * (`vendor/abcjs/abcjs-basic-min.js`), so no remote script is involved and the CSP stays `script-src 'self'`. */
import { setAbcjs } from './abc-engine.js';

let pending = null;

/**
 * Load abcjs (once) and inject it into `core/abc-engine.js`.
 * @param {string} [src] path of the bundle relative to the page
 * @returns {Promise<object>} the ABCJS API object
 */
export function loadAbcjs(src = 'vendor/abcjs/abcjs-basic-min.js') {
  if (globalThis.ABCJS && typeof globalThis.ABCJS.parseOnly === 'function') {
    setAbcjs(globalThis.ABCJS);
    return Promise.resolve(globalThis.ABCJS);
  }
  if (!pending) {
    pending = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.onload = () => {
        if (globalThis.ABCJS) { setAbcjs(globalThis.ABCJS); resolve(globalThis.ABCJS); } else reject(new Error('abcjs missing'));
      };
      s.onerror = () => reject(new Error('abcjs failed to load'));
      document.head.appendChild(s);
    }).catch((e) => { pending = null; throw e; });
  }
  return pending;
}
