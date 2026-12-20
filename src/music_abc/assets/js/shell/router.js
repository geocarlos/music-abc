/** Hash routes: `#/home`, `#/lesson/<id>/<step>`, `#/video/<module>`, `#/sandbox`, `#/books`, `#/prompts`, `#/settings`,
 * `#/cheatsheet` and `#/cheatsheet/<sheet>` (`<sheet>` is a compiled sheet name such as `m2`). */

// Same bounds as progress.py: module and lesson numbers are 1 to 99.
const LESSON_ID = /^m[1-9][0-9]?-(l[1-9][0-9]?|cp)$/;
const MODULE_ID = /^m[1-9][0-9]?$/;
const SIMPLE = ['home', 'sandbox', 'books', 'prompts', 'settings'];
// Same rule as the content build for file stems: lowercase letters, digits and -.
const SHEET = /^[a-z0-9][a-z0-9-]{0,59}$/;

/**
 * @typedef {{name: 'home'|'sandbox'|'books'|'prompts'|'settings'}
 *   | {name: 'lesson', id: string, step: number}
 *   | {name: 'video', id: string}
 *   | {name: 'cheatsheet', sheet: string|null}} Route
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
  if (head === 'cheatsheet' && step === undefined && rest.length === 0) {
    if (id === undefined) return { name: 'cheatsheet', sheet: null };
    if (SHEET.test(id)) return { name: 'cheatsheet', sheet: id };
  }
  if (head === 'video' && step === undefined && rest.length === 0 && MODULE_ID.test(id || '')) return { name: 'video', id };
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
  if (route.name === 'cheatsheet') return route.sheet ? `#/cheatsheet/${route.sheet}` : '#/cheatsheet';
  if (route.name === 'lesson') return `#/lesson/${route.id}/${route.step || 1}`;
  if (route.name === 'video') return `#/video/${route.id}`;
  return `#/${SIMPLE.includes(route.name) ? route.name : 'home'}`;
}

/**
 * Connect the router to a window-like object (`location`, `addEventListener`).
 * @param {{location: {hash: string, replace?: (url: string) => void}, history?: {state: any, replaceState: Function}, addEventListener: Function, removeEventListener: Function}} win
 * @param {(route: Route) => void} onRoute called on start and after every change
 * @param {{canLeave?: (next: Route) => boolean|Promise<boolean>}} [opts] `canLeave` runs before a change of route (not
 *   on start); when it answers false the address is put back and `onRoute` is not called (the unsaved-changes prompt)
 * @returns {{start(): void, navigate(route: Route): void, replace(route: Route): void, current(): Route, stop(): void}}
 */
export function createRouter(win, onRoute, { canLeave } = {}) {
  const read = () => parseRoute(win.location.hash);
  let last = null;
  let ticket = 0; // a newer change of address cancels a prompt still open for an older one
  const commit = (route, canonical) => {
    last = canonical;
    onRoute(route);
  };
  const handler = () => {
    const hash = win.location.hash;
    const route = parseRoute(hash);
    const canonical = formatRoute(route);
    // A malformed hash is rewritten in place (no extra history entry) to the route it stands for. With a guard that
    // happens after the guard has said yes, so a refused change never prompts twice.
    const rewrite = () => { if (hash && hash !== canonical && win.location.replace) win.location.replace(canonical); };
    if (canonical === last) { rewrite(); ticket += 1; return; } // the hashchange from our own rewrite (or back to where we are)
    if (canLeave && last !== null) {
      const mine = ++ticket;
      const back = last;
      Promise.resolve().then(() => canLeave(route)).then((ok) => ok, () => false).then((ok) => {
        if (mine !== ticket) return;
        if (ok) { commit(route, canonical); rewrite(); return; }
        // Declined: restore the address; the hashchange it causes equals `last` and is ignored above.
        if (win.location.replace) win.location.replace(back); else win.location.hash = back;
      });
      return;
    }
    rewrite();
    commit(route, canonical);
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
