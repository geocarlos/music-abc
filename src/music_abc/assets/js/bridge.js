/** The bridge to Python: `window.pywebview.api` in the app, an in-memory mock with `?mock=1` in a browser.
 * Every bridge method resolves to `{ok: true, ...}` or `{ok: false, error}`; see `call` for the safety net. */

function bridgeReady(win) {
  return !!(win.pywebview && win.pywebview.api && win.pywebview.api.get_state);
}

/** The browser build says so with a <meta name="musicabc-build" content="web"> tag; a meta tag keeps the page's CSP free of inline script. */
function isWebBuild(win) {
  const meta = win.document && win.document.querySelector('meta[name="musicabc-build"]');
  return !!meta && meta.getAttribute('content') === 'web';
}

/**
 * Resolve with the bridge object. In the desktop app that is `window.pywebview.api` (after `pywebviewready`);
 * in the web build it is the browser bridge (`web/web-bridge.js`); with `?mock=1` it is the in-memory implementation from `bridge-mock.js`.
 * @param {{win?: Window, timeoutMs?: number}} [opts]
 * @returns {Promise<object>} rejects with `Error('no-bridge')` when nothing appears in time
 */
export function waitForBridge({ win = window, timeoutMs = 10000 } = {}) {
  if (bridgeReady(win)) return Promise.resolve(win.pywebview.api);
  if (new URLSearchParams(win.location.search).get('mock') === '1') {
    return import('./bridge-mock.js').then((m) => m.createMockApi(win.location.search, win.location.href));
  }
  if (isWebBuild(win)) {
    return import('./web/web-bridge.js').then((m) => m.createWebApi({ win }));
  }
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('no-bridge')), timeoutMs);
    win.addEventListener('pywebviewready', () => {
      clearTimeout(timer);
      if (bridgeReady(win)) resolve(win.pywebview.api);
      else reject(new Error('no-bridge'));
    }, { once: true });
  });
}

/**
 * Call a bridge method and never throw: a transport failure becomes `{ok: false, error}`.
 * @param {object} api
 * @param {string} method
 * @param {...any} args
 * @returns {Promise<{ok: boolean, error?: string, cancelled?: boolean, [k: string]: any}>}
 */
export async function call(api, method, ...args) {
  try {
    const res = await api[method](...args);
    if (res && typeof res === 'object' && typeof res.ok === 'boolean') return res;
    return { ok: false, error: 'The app returned an unexpected answer.' };
  } catch {
    return { ok: false, error: 'The app could not be reached.' };
  }
}
