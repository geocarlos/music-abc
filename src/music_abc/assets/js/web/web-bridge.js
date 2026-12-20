/** The browser bridge: the same 28 methods as the desktop `Api`, answered from this browser's storage.
 *
 * `createWebApi()` loads the learner's state (IndexedDB and localStorage) into memory, then hands it to the shared
 * `buildApi` with browser adapters. Every write goes to storage before it is reported OK, so a refused write is shown
 * as a failure and nothing is left half-saved in memory. */

import { applyUserSettings, buildApi, checkVideoLink, emptyDoc, RuleError, VIDEO_FAIL } from '../core/api-core.js';
import { createDirectAi } from './direct-ai.js';
import { createFileDialogs } from './files.js';
import { createIdbStore, createSettingsStorage, openDb, requestPersistence } from './store.js';

export const FIRST_BOOK = 'books/My Tune Book.abc';           // created on first run, as the desktop workspace does
export const DAMAGED_PROGRESS_NOTICE = 'Your progress file was damaged. It was set aside and a fresh one started.';
export const WRITE_FAILED = 'Your work could not be saved in this browser. Export it to keep a copy.';
export const STORAGE_FULL = 'This browser has no room left for your work. Export your tunes and books, then free some space.';
export const DEFAULT_SETTINGS = Object.freeze({
  theme: 'auto', cursor_type: 'bar', zoom: 1, tempo: 100, loop: false, chords_on: true,
  editor_width: 440, workspace_dir: '', tap_offset_ms: 0, reduced_motion: 'auto', instrument: -1,
  ai_model: 'claude-opus-5-5', ai_consent: false,
});

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** A stored progress document is usable when it has the shape `progress.py` writes. */
export function usableProgress(doc) {
  return isObj(doc) && doc.schema_version === 1 && isObj(doc.personalization) && isObj(doc.lessons)
    && isObj(doc.checkpoints) && isObj(doc.ear) && isObj(doc.capstone);
}

const isQuota = (e) => !!e && (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED');

async function fetchOrNull(fetchFn, url, init) {
  try {
    const res = await fetchFn(url, init);
    return res && res.ok ? res : null;
  } catch {
    return null;
  }
}

/** The version from `web-build.json` (written by the web build), or 'web' when it is missing. */
async function buildVersion(fetchFn) {
  const res = await fetchOrNull(fetchFn, 'web-build.json');
  try {
    return String((await res.json()).version ?? 'web');
  } catch {
    return 'web';
  }
}

/** SHA-256 of the raw `content/manifest.json`, hex, as `app.py` reports it for the desktop. */
async function contentHash(fetchFn, subtle) {
  const res = await fetchOrNull(fetchFn, 'content/manifest.json');
  if (!res || !subtle) return null;
  const digest = await subtle.digest('SHA-256', await res.arrayBuffer());
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Signed video links from the site's own `api/video/<id>` (same origin, so the page CSP is unchanged).
 * @param {(url: string, init?: object) => Promise<Response>} fetchFn
 * @param {string} [pageUrl] the page address; the answer's `base` path is resolved against it
 */
export function createWebVideo(fetchFn, pageUrl) {
  return {
    source: async (moduleId) => {
      let res;
      try {
        res = await fetchFn(`api/video/${moduleId}`, { headers: { accept: 'application/json' }, cache: 'no-store' });
      } catch {
        return VIDEO_FAIL('offline'); // no answer at all
      }
      if (!res || !res.ok) return VIDEO_FAIL('unavailable');
      try {
        return checkVideoLink(await res.json(), moduleId, pageUrl);
      } catch {
        return VIDEO_FAIL('unavailable');
      }
    },
  };
}

/**
 * @param {object} [env] injectable parts; the defaults are the real browser objects
 * @param {object} [env.store] storage (see `store.js`); default IndexedDB
 * @param {object} [env.settingsStorage] default localStorage
 * @param {(url: string, init?: object) => Promise<Response>} [env.fetchFn]
 * @param {object} [env.ai] default the direct browser client
 * @param {object} [env.video] default `createWebVideo` on this page
 * @param {object} [env.dialogs] default the file picker and download
 * @param {object} [env.subtle] default `crypto.subtle`
 * @param {Window} [env.win] receives the unsaved-work guard; default `window`
 * @param {Console} [env.logger]
 * @returns {Promise<Record<string, (...args: any[]) => Promise<object>>>}
 */
export async function createWebApi(env = {}) {
  const fetchFn = env.fetchFn ?? ((...a) => fetch(...a));
  const logger = env.logger ?? console;
  const win = env.win ?? (typeof window !== 'undefined' ? window : null);
  const store = env.store ?? createIdbStore(await openDb(env.indexedDB));
  const settingsStorage = env.settingsStorage ?? createSettingsStorage();
  const notes = [];

  // ---- load --------------------------------------------------------------------------------------
  const settings = { ...DEFAULT_SETTINGS };
  const saved = settingsStorage.read();
  if (saved) applyUserSettings(settings, saved);

  let doc = await store.get('progress', 'doc');
  if (doc === undefined) {
    doc = emptyDoc();
  } else if (!usableProgress(doc)) {
    await store.put('progress', 'damaged', doc).catch(() => {});
    doc = emptyDoc();
    notes.push(DAMAGED_PROGRESS_NOTICE);
  }

  if (!(await store.get('meta', 'seeded'))) {
    await store.put('files', FIRST_BOOK, '').catch(() => {});
    await store.put('meta', 'seeded', true).catch(() => {});
  }
  const files = new Map(await store.getAll('files'));
  const backups = new Map(await store.getAll('backups'));

  const version = await buildVersion(fetchFn);
  const offlineSound = !!(await fetchOrNull(fetchFn, 'sf/acoustic_grand_piano-mp3/C4.mp3', { method: 'HEAD' }));
  const hash = await contentHash(fetchFn, env.subtle ?? globalThis.crypto?.subtle);

  // Ask once for durable storage; the answer is not needed for anything else.
  requestPersistence().catch(() => {});

  // ---- writes ------------------------------------------------------------------------------------
  const write = async (fn) => {
    try {
      return await fn();
    } catch (e) {
      throw new RuleError(isQuota(e) ? STORAGE_FULL : WRITE_FAILED);
    }
  };
  const io = {
    putSettings: async (s) => settingsStorage.write(s),
    putProgress: (d) => write(() => store.put('progress', 'doc', d)),
    keepProgressCopy: (d) => write(() => store.put('progress', 'copy', d)),
    putFile: (id, text) => write(() => store.put('files', id, text)),
    // Deleting never erases: the text goes to the trash first (the desktop moves files to `.trash`).
    removeFile: (id, text) => write(async () => {
      await store.put('trash', `${id}#${Date.now()}`, text);
      await store.del('files', id);
    }),
    putBackup: (name, text) => write(() => store.put('backups', name, text)),
    removeBackup: (name) => write(() => store.del('backups', name)),
  };

  // ---- the page's unsaved-work guard (the desktop asks at window close) ----------------------------
  let unsavedWork = false;
  if (win && typeof win.addEventListener === 'function') {
    win.addEventListener('beforeunload', (e) => {
      if (unsavedWork) { e.preventDefault(); e.returnValue = ''; }
    });
  }

  return buildApi({
    state: { settings, doc, notice: notes[0] ?? '', files, backups },
    io,
    dialogs: env.dialogs ?? createFileDialogs({ document: env.document ?? globalThis.document }),
    ai: env.ai ?? createDirectAi({ fetchFn }),
    video: env.video ?? createWebVideo(fetchFn, win?.location?.href),
    flags: { readOnly: false, preview: false, offlineSound },
    platform: 'web',
    version,
    contentHash: hash,
    onUnsaved: (dirty) => { unsavedWork = dirty; },
    logClientError: (code) => logger.error(`[music-abc] ${code}`),
  });
}
