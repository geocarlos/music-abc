/** Shell boot: strings, bridge, state, settings, theme, router, splitter, layout hook and keyboard guards.
 * Loaded by `index.html`; importing it in a page without a DOM does nothing. */
import { waitForBridge, call } from '../bridge.js';
import { createStore } from '../core/store.js';
import { loadStrings, t, translateDom } from '../core/i18n.js';
import { $, announce, clamp, debounce, focusElement, isTyping, ownsSpace, Status } from '../core/util.js';
import { createRouter, parseRoute } from './router.js';
import { createNav } from './nav.js';
import { renderView } from './views.js';
import { createProgressClient } from './progress-client.js';
import { mountProgressNotice } from './progress-notice.js';
import { createUnsaved } from './unsaved.js';
import { clearSessions } from '../lesson/sessions.js';

const LESSON_WIDTH_RANGE = [200, 2000];
const SPLITTER_STEP = 24;

/** Handlers that later tasks register by name: check, hint, next, previous, save, cheatsheet, shortcuts, play. */
export const shortcuts = {};

/** Callbacks run (debounced) when the practice area changes size, e.g. to re-render notation. */
const layoutListeners = new Set();

/**
 * Register a callback for practice-area size changes.
 * @param {(size: {width: number, height: number}) => void} fn
 * @returns {() => void} unsubscribe
 */
export function onLayout(fn) {
  layoutListeners.add(fn);
  return () => layoutListeners.delete(fn);
}

/**
 * Name the shortcut a key press stands for, or `null`.
 * @param {{key: string, ctrlKey?: boolean, metaKey?: boolean, altKey?: boolean, shiftKey?: boolean}} e
 * @param {boolean} typing whether focus is in a text-entry control
 * @returns {string|null}
 */
export function shortcutFor(e, typing) {
  const ctrl = !!(e.ctrlKey || e.metaKey);
  const key = String(e.key).toLowerCase();
  if (ctrl && !e.altKey) {
    if (key === 'enter') return 'check';
    if (key === 's') return 'save';
    if (key === '/') return 'cheatsheet';
    return null;
  }
  if (e.altKey && !ctrl) {
    if (key === 'h') return 'hint';
    if (key === 'n') return 'next';
    if (key === 'p') return 'previous';
    return null;
  }
  if (typing) return null;
  if (e.key === '?') return 'shortcuts';
  return null;
}

export { ownsSpace };

// Lesson-pane width state: a drag or a pending save owns the width, so settings echoes must not move it.
let lessonWidth = 0;
let dragging = false;
let widthPending = false;
let panesEl = null;

/** Apply settings to the page. The width is applied at boot, or when it differs and nothing is changing it. */
function applySettings(s, boot = false) {
  const root = document.documentElement;
  root.dataset.theme = ['auto', 'light', 'dark'].includes(s.theme) ? s.theme : 'auto';
  root.dataset.motion = ['auto', 'on', 'off'].includes(s.reduced_motion) ? s.reduced_motion : 'auto';
  if (typeof s.zoom === 'number') root.style.setProperty('--ui-scale', String(s.zoom));
  if (typeof s.editor_width === 'number' && (boot || (!dragging && !widthPending && Math.round(s.editor_width) !== lessonWidth))) {
    setLessonWidth(s.editor_width);
  }
}

function widthMax() {
  const room = panesEl ? panesEl.clientWidth - 328 : LESSON_WIDTH_RANGE[1];
  return Math.max(LESSON_WIDTH_RANGE[0], Math.min(LESSON_WIDTH_RANGE[1], room));
}

function refreshSplitterRange() {
  const splitter = $('#splitter');
  if (splitter) splitter.setAttribute('aria-valuemax', String(Math.round(widthMax())));
}

function setLessonWidth(px) {
  const w = Math.round(clamp(px, ...LESSON_WIDTH_RANGE));
  lessonWidth = w;
  document.documentElement.style.setProperty('--lesson-w', w + 'px');
  const splitter = $('#splitter');
  if (splitter) splitter.setAttribute('aria-valuenow', String(w));
  refreshSplitterRange();
  return w;
}

function setupSplitter(panes, lessonPane, persistWidth) {
  const splitter = $('#splitter');
  panesEl = panes;
  new ResizeObserver(refreshSplitterRange).observe(panes);
  splitter.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    dragging = true;
    splitter.setPointerCapture(e.pointerId);
    splitter.classList.add('dragging');
    document.body.classList.add('resizing');
  });
  splitter.addEventListener('pointermove', (e) => {
    if (!splitter.hasPointerCapture(e.pointerId)) return;
    setLessonWidth(e.clientX - panes.getBoundingClientRect().left);
  });
  const end = (e) => {
    if (!splitter.hasPointerCapture(e.pointerId)) return;
    dragging = false;
    splitter.releasePointerCapture(e.pointerId);
    splitter.classList.remove('dragging');
    document.body.classList.remove('resizing');
    persistWidth(Math.round(lessonPane.getBoundingClientRect().width));
  };
  splitter.addEventListener('pointerup', end);
  splitter.addEventListener('pointercancel', end);
  splitter.addEventListener('keydown', (e) => {
    const current = lessonPane.getBoundingClientRect().width;
    const target = { ArrowLeft: current - SPLITTER_STEP, ArrowRight: current + SPLITTER_STEP,
      Home: LESSON_WIDTH_RANGE[0], End: widthMax() }[e.key];
    if (target === undefined) return;
    e.preventDefault();
    persistWidth(setLessonWidth(Math.min(target, widthMax())));
  });
}

function setupKeyboard() {
  window.addEventListener('keydown', (e) => {
    const typing = isTyping(document.activeElement);
    const ctrl = e.ctrlKey || e.metaKey;
    if (ctrl && !e.altKey && (e.key === '=' || e.key === '+' || e.key === '-' || e.key === '_' || e.key === '0')) {
      e.preventDefault();
      shortcuts.zoom?.(e.key === '0' ? 0 : e.key === '-' || e.key === '_' ? -0.1 : 0.1);
      return;
    }
    if (e.key === ' ' && !ctrl && !e.altKey && !ownsSpace(document.activeElement)) {
      e.preventDefault();
      if (!e.repeat) shortcuts.play?.();
      return;
    }
    const name = shortcutFor(e, typing);
    if (!name) return;
    if (name === 'save') e.preventDefault(); // never let the browser's "save page" open
    if (shortcuts[name]) {
      e.preventDefault();
      shortcuts[name]();
    }
  });
  // A focused non-interactive element must not react to Space on keyup either.
  window.addEventListener('keyup', (e) => {
    if (e.key === ' ' && !ownsSpace(document.activeElement)) e.preventDefault();
  });
}

function showFatal(main, message) {
  const p = document.createElement('p');
  p.className = 'notice error';
  p.setAttribute('role', 'alert');
  p.textContent = message;
  main.replaceChildren(p);
}

/**
 * Start the shell.
 * @returns {Promise<void>}
 */
export async function boot() {
  const main = $('#main');
  const lessonPane = $('#lesson-pane');
  const panes = $('#panes');
  try {
    await loadStrings();
  } catch {
    showFatal(main, 'The app could not load its text. Please restart it.');
    return;
  }
  translateDom(document);

  let api;
  try {
    api = await waitForBridge();
  } catch {
    showFatal(main, t('shell.bridgeMissing'));
    return;
  }
  const state = await call(api, 'get_state');
  if (!state.ok) {
    showFatal(main, state.error || t('shell.startFailed'));
    return;
  }

  // A reload while a tool held unsaved work would leave the app's close prompt armed: start from a clean flag.
  const unsaved = createUnsaved((v) => call(api, 'set_unsaved', v));
  unsaved.sync();

  const store = createStore({
    route: null, settings: state.settings, settingsReadOnly: !!state.settings_read_only,
    progress: state.progress, workspace: state.workspace, version: state.version,
    offlineSound: !!state.offline_sound, contentHash: state.content_hash, preview: !!state.preview,
  });
  applySettings(state.settings, true);
  if (state.version === 'mock') Status.pin('mock', t('shell.mockBanner'));

  // Optimistic update now; bridge calls run one after another, and only the newest request may overwrite
  // the page state with its answer or roll it back, so a stale reply cannot clobber newer changes.
  let latest = 0;
  let queue = Promise.resolve();
  function updateSettings(partial) {
    const token = ++latest;
    const before = {};
    for (const k of Object.keys(partial)) before[k] = store.get('settings')[k];
    const next = { ...store.get('settings'), ...partial };
    store.set('settings', next);
    applySettings(next);
    const run = async () => {
      const res = await call(api, 'settings_update', partial);
      if (!res.ok) {
        if (token === latest) {
          const back = { ...store.get('settings'), ...before };
          store.set('settings', back);
          applySettings(back);
        }
        Status.flash(res.error || t('shell.settingsNotSaved'), 'error');
        return;
      }
      if (token === latest) {
        store.set('settings', res.settings);
        applySettings(res.settings);
      }
      if (res.settings_saved === false) Status.flash(t('shell.settingsNotSaved'), 'error');
    };
    queue = queue.then(run, run);
    return queue;
  }
  let widthSeq = 0;
  const savePending = debounce((px) => {
    const mine = widthSeq;
    updateSettings({ editor_width: px }).finally(() => { if (mine === widthSeq) widthPending = false; });
  }, 300);
  const persistWidth = (px) => { widthPending = true; widthSeq += 1; savePending(px); };
  shortcuts.zoom = (delta) => {
    const z = store.get('settings').zoom || 1;
    updateSettings({ zoom: delta === 0 ? 1 : clamp(Math.round((z + delta) * 10) / 10, 0.8, 1.5) });
  };

  // Progress: queued, debounced writes (flushed on route change and when the page closes), the notice bar,
  // and in-memory lesson sessions forgotten after any reset.
  const progress = createProgressClient({ api, store, onError: (msg) => Status.flash(t('progress.saveFailed', { error: msg }), 'error') });
  progress.onReset(() => clearSessions());
  // Flush whenever the page may go away; a send already in flight at that moment may not complete (see progress-client.js).
  const flushNow = () => { progress.flush(); };
  window.addEventListener('beforeunload', flushNow);
  window.addEventListener('pagehide', flushNow);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushNow(); });
  const noticeBar = document.createElement('div');
  noticeBar.className = 'notice-bar';
  noticeBar.hidden = true;
  $('#topbar').after(noticeBar);
  mountProgressNotice(noticeBar, { store, client: progress });
  if (state.preview) {
    const banner = document.createElement('div');
    banner.className = 'preview-banner';
    banner.setAttribute('role', 'note');
    banner.title = t('shell.previewTip');
    banner.textContent = t('shell.previewBanner');
    noticeBar.after(banner);
  }

  // The cheat sheet panel (Ctrl+/ and the top-bar button) is loaded on first use. Links to `#/cheatsheet/<name>` inside
  // lessons open the panel instead of leaving the lesson; typing the address by hand shows the page.
  const openPanel = (sheet) => import('../tools/cheatsheet.js').then((m) => m.toggleCheatSheetPanel(sheet || null))
    .catch(() => Status.flash(t('cheatsheet.failed'), 'error'));
  shortcuts.cheatsheet = () => openPanel(null);
  const nav = createNav($('#nav'), { onCheatSheet: () => shortcuts.cheatsheet() });
  document.addEventListener('click', (e) => {
    const link = e.target instanceof Element ? e.target.closest('a[href^="#/cheatsheet"]') : null;
    if (!link || e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
    const route = parseRoute(link.getAttribute('href'));
    if (route.name !== 'cheatsheet') return;
    e.preventDefault();
    openPanel(route.sheet);
  });
  setupSplitter(panes, lessonPane, persistWidth);
  setupKeyboard();
  $('#skip-link').addEventListener('click', (e) => { e.preventDefault(); focusElement(main); });

  // Practice area resized (window, splitter, stacked layout): tell whoever renders notation.
  const emitLayout = debounce(() => {
    const r = main.getBoundingClientRect();
    layoutListeners.forEach((fn) => fn({ width: r.width, height: r.height }));
  }, 150);
  new ResizeObserver(emitLayout).observe(main);

  let first = true;
  let dispose = () => {};
  // A view with unsaved work (the sandbox) registers a guard; the router asks it before the route changes.
  let leaveGuard = null;
  const router = createRouter(window, (route) => {
    store.set('route', route);
    progress.flush(); // nothing the learner just did may wait for the debounce
    dispose();
    const shown = renderView(route, {
      lessonPane, main, store, updateSettings, shortcuts, api, progress,
      onStepResult: (r) => progress.recordStep({ step: r.step, passed: r.passed, helped: r.helped, contentVersion: r.contentVersion }),
      onCheckpointResult: (r) => progress.recordCheckpoint(r),
      setPersonalization: (key, value) => progress.setPersonalization(key, value),
      recordEar: (counts) => progress.recordEar(counts),
      // A finished capstone stays finished when the learner opens an earlier capstone step again; `book` is remembered once saved.
      setCapstone: (patch) => {
        const cur = ((store.get('progress') || {}).capstone) || {};
        const status = patch.status === 'in_progress' && cur.status === 'completed' ? 'completed' : (patch.status || cur.status || 'in_progress');
        progress.setCapstone(patch.book === undefined ? { status } : { status, book: patch.book });
      },
      replaceRoute: (r) => router.replace(r),
      setLeaveGuard: (fn) => { leaveGuard = fn; },
      setUnsaved: (owner, on) => unsaved.set(owner, on),
    });
    dispose = shown.dispose;
    panes.dataset.layout = shown.layout;
    nav.setActive(route.name);
    document.title = `${shown.title} - ${t('shell.appName')}`;
    announce(t('shell.routeChanged', { title: shown.title }));
    if (!first) focusElement(shown.heading);
    first = false;
  }, { canLeave: () => (leaveGuard ? leaveGuard() : true) });
  router.start();
}

if (typeof document !== 'undefined') {
  boot().catch((e) => {
    console.error(e);
    showFatal($('#main'), 'The app could not start.');
  });
}
