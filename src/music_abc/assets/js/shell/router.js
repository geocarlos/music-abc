/** Hash routes: `#/home`, `#/lesson/<id>/<step>`, `#/sandbox`, `#/books`, `#/prompts`, `#/settings`. */

// Same bounds as progress.py: module and lesson numbers are 1 to 99.
const LESSON_ID = /^m[1-9][0-9]?-(l[1-9][0-9]?|cp)$/;
const SIMPLE = ['home', 'sandbox', 'books', 'prompts', 'settings'];

/**
 * @typedef {{name: 'home'|'sandbox'|'books'|'prompts'|'settings'}
 *   | {name: 'lesson', id: string, step: number}
 *   | {name: 'dev', page: 'workbench'}} Route (`dev` is the development workbench demo, `?mock=1` only)
 */

/**
 * Parse a location hash. Anything unknown or malformed falls back to `home`.
 * @param {string} hash e.g. `#/lesson/m3-l2/2`
 * @returns {Route}
 */
export function parseRoute(hash) {
  const parts = String(hash || '').replace(/^#\/?/, '').split('/').filter((p) => p !== '');
  const [head, id, step, ...rest] = parts;
  if (rest.length === 0 && SIMPLE.includes(head) && id === undefined) return { name: head };
  if (head === 'dev' && id === 'workbench' && step === undefined && rest.length === 0) return { name: 'dev', page: 'workbench' };
  if (head === 'lesson' && rest.length === 0 && LESSON_ID.test(id || '')) {
    if (step === undefined) return { name: 'lesson', id, step: 1 };
    if (/^[1-9]\d{0,3}$/.test(step)) return { name: 'lesson', id, step: Number(step) };
  }
  return { name: 'home' };
}

/**
 * Format a route as a hash (the inverse of `parseRoute`).
 * @param {Route} route
 * @returns {string}
 */
export function formatRoute(route) {
  if (route.name === 'dev') return '#/dev/workbench';
  if (route.name === 'lesson') return `#/lesson/${route.id}/${route.step || 1}`;
  return `#/${SIMPLE.includes(route.name) ? route.name : 'home'}`;
}

/**
 * Connect the router to a window-like object (`location`, `addEventListener`).
 * @param {{location: {hash: string, replace?: (url: string) => void}, history?: {state: any, replaceState: Function}, addEventListener: Function, removeEventListener: Function}} win
 * @param {(route: Route) => void} onRoute called on start and after every change
 * @returns {{start(): void, navigate(route: Route): void, replace(route: Route): void, current(): Route, stop(): void}}
 */
export function createRouter(win, onRoute) {
  const read = () => parseRoute(win.location.hash);
  let last = null;
  const handler = () => {
    const hash = win.location.hash;
    const route = parseRoute(hash);
    const canonical = formatRoute(route);
    // A malformed hash is rewritten in place (no extra history entry) to the route it stands for.
    if (hash && hash !== canonical && win.location.replace) win.location.replace(canonical);
    if (canonical === last) return; // the hashchange from our own rewrite
    last = canonical;
    onRoute(route);
  };
  return {
    start() {
      win.addEventListener('hashchange', handler);
      handler();
    },
    navigate(route) { win.location.hash = formatRoute(route); },
    /** Rewrite the address to `route` without a history entry and without showing it again (deep-link clamping). */
    replace(route) {
      const hash = formatRoute(route);
      last = hash;
      if (win.history && win.history.replaceState) win.history.replaceState(win.history.state, '', hash);
      else if (win.location.replace) win.location.replace(hash);
    },
    current: read,
    stop() { win.removeEventListener('hashchange', handler); },
  };
}
