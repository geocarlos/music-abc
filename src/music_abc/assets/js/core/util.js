/** Small shared helpers: DOM shortcuts, debounce, status line, popovers, focus helpers, live announcements.
 * Importing this module is safe in Node (document listeners are only added when a `document` exists). */

/**
 * @param {string} sel
 * @param {ParentNode} [root]
 * @returns {Element|null}
 */
export const $ = (sel, root = document) => root.querySelector(sel);

/**
 * @param {string} sel
 * @param {ParentNode} [root]
 * @returns {Element[]}
 */
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

/**
 * Trailing debounce. The returned function has `.flush()` and `.cancel()`.
 * @param {Function} fn
 * @param {number} ms
 * @returns {Function & {flush(): void, cancel(): void}}
 */
export function debounce(fn, ms) {
  let timer = null;
  let lastArgs = null;
  const run = () => { timer = null; fn(...lastArgs); };
  const wrapped = (...args) => { lastArgs = args; clearTimeout(timer); timer = setTimeout(run, ms); };
  wrapped.cancel = () => { clearTimeout(timer); timer = null; };
  wrapped.flush = () => { if (timer !== null) { clearTimeout(timer); run(); } };
  return wrapped;
}

/**
 * @param {number} v
 * @param {number} lo
 * @param {number} hi
 * @returns {number}
 */
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/**
 * 83400 ms becomes "1:23".
 * @param {number} ms
 * @returns {string}
 */
export function fmtTime(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}

/**
 * Strip HTML tags without executing anything (DOMParser documents are inert).
 * @param {string} html
 * @returns {string}
 */
export function stripTags(html) {
  return new DOMParser().parseFromString(String(html), 'text/html').body.textContent || '';
}

/**
 * True when the element is a text-entry control, so Space and letter shortcuts must not fire.
 * @param {Element|null} el
 * @returns {boolean}
 */
export function isTyping(el) {
  return !!el && (!!el.isContentEditable || (!!el.matches && el.matches('textarea, select, input:not([type="range"]):not([type="color"]):not([type="checkbox"]):not([type="radio"])')));
}

/**
 * True when the focused element uses Space itself (text entry, buttons, links, sliders), so a global
 * Space shortcut must stay out of the way and keyboard activation keeps working.
 * @param {Element|null} el
 * @returns {boolean}
 */
export function ownsSpace(el) {
  return isTyping(el) || (!!el && !!el.matches && el.matches('button, a[href], summary, [role="button"], [role="separator"], input, '
    + '[role="tab"], [role="checkbox"], [role="switch"], [role="menuitem"], [role="radio"], [role="option"], [role="slider"]'));
}

/**
 * Call `fn` (debounced) when the width of `el` changes; height-only changes are ignored. Does nothing where
 * `ResizeObserver` is missing.
 * @param {Element} el
 * @param {(width: number) => void} fn
 * @param {number} [ms=150]
 * @returns {() => void} stop watching
 */
export function onWidthChange(el, fn, ms = 150) {
  if (typeof ResizeObserver !== 'function') return () => {};
  let last = -1;
  const later = debounce(() => fn(last), ms);
  const ro = new ResizeObserver((entries) => {
    const w = Math.round(entries[entries.length - 1].contentRect.width);
    if (last < 0) { last = w; return; } // the first callback only reports the initial size
    if (w === last) return;
    last = w;
    later();
  });
  ro.observe(el);
  return () => { later.cancel(); ro.disconnect(); };
}

/**
 * Move keyboard focus to an element that is not normally focusable (a heading, a region).
 * @param {HTMLElement|null} el
 */
export function focusElement(el) {
  if (!el) return;
  if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1');
  el.focus({ preventScroll: true });
}

/**
 * Focus the first focusable control inside `root`.
 * @param {ParentNode} root
 * @returns {boolean} whether something was focused
 */
export function focusFirst(root) {
  const el = root.querySelector('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])');
  if (el) el.focus();
  return !!el;
}

/**
 * Say something to screen readers through the polite live region (`#live`).
 * @param {string} message
 */
export function announce(message) {
  if (typeof document === 'undefined') return;
  const region = document.getElementById('live');
  if (!region) return;
  region.textContent = '';
  // A short gap makes assistive tech re-read a repeated message.
  setTimeout(() => { region.textContent = String(message); }, 50);
}

/* ---- Status line -------------------------------------------------------------------------------
 * `flash` shows a message for a few seconds; `pin`/`unpin` keep keyed messages until removed. A flash
 * hides pinned messages while it is visible. Writes to `#status-text` when the page has one. */
export const Status = (() => {
  const pinned = new Map(); // key -> {text, kind}
  let flashing = null;
  let flashTimer = null;

  function paint() {
    const target = typeof document === 'undefined' ? null : document.getElementById('status-text');
    if (!target) return;
    let msg = flashing;
    if (!msg && pinned.size) msg = Array.from(pinned.values()).pop();
    target.textContent = msg ? msg.text : '';
    target.dataset.kind = msg ? msg.kind : '';
  }

  return {
    /**
     * @param {string} text
     * @param {'info'|'error'} [kind]
     * @param {number} [ms]
     */
    flash(text, kind = 'info', ms = 4000) {
      flashing = { text, kind };
      clearTimeout(flashTimer);
      flashTimer = setTimeout(() => { flashing = null; paint(); }, kind === 'error' ? Math.max(ms, 8000) : ms);
      paint();
      announce(text);
    },
    /** @param {string} key @param {string} text @param {'info'|'error'} [kind] */
    pin(key, text, kind = 'info') { pinned.set(key, { text, kind }); paint(); },
    /** @param {string} key */
    unpin(key) { pinned.delete(key); paint(); },
  };
})();

/* ---- Popovers ----------------------------------------------------------------------------------
 * Click the trigger to toggle; click outside or press Escape to close. The panel is positioned under
 * the trigger, shifted left when it would overflow the window. */
const openPopovers = new Set();

/**
 * @param {HTMLElement} trigger
 * @param {HTMLElement} panel
 * @param {{onOpen?: () => void}} [opts]
 * @returns {{readonly isOpen: boolean, open(): void, close(): void, toggle(): void}}
 */
export function popover(trigger, panel, { onOpen } = {}) {
  const api = {
    get isOpen() { return !panel.hidden; },
    open() {
      openPopovers.forEach((p) => p !== api && p.close());
      panel.hidden = false;
      const r = trigger.getBoundingClientRect();
      const w = panel.offsetWidth;
      panel.style.top = r.bottom + 4 + 'px';
      panel.style.left = Math.max(8, Math.min(r.left, window.innerWidth - w - 8)) + 'px';
      trigger.setAttribute('aria-expanded', 'true');
      openPopovers.add(api);
      if (onOpen) onOpen();
    },
    close() {
      panel.hidden = true;
      trigger.setAttribute('aria-expanded', 'false');
      openPopovers.delete(api);
    },
    toggle() { api.isOpen ? api.close() : api.open(); },
  };
  // The trigger handles its own pointerdown so the outside-click closer below does not fight the toggle.
  trigger.addEventListener('pointerdown', (e) => e.stopPropagation());
  trigger.addEventListener('click', (e) => { e.stopPropagation(); api.toggle(); });
  panel.addEventListener('pointerdown', (e) => e.stopPropagation());
  return api;
}

if (typeof document !== 'undefined') {
  document.addEventListener('pointerdown', () => openPopovers.forEach((p) => p.close()));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') openPopovers.forEach((p) => p.close()); });
}
