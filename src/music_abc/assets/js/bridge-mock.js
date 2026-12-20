/** In-memory stand-in for the pywebview bridge (development and tests only, loaded by `?mock=1`).
 * It offers exactly the public method set of `music_abc.api.Api` (checked against
 * `tests/js/fixtures/api-methods.json`). The methods and every rule are the shared `buildApi` in `core/api-core.js`;
 * this file only supplies in-memory persistence, fake dialogs and a fake assistant. State lives in this object only.
 *
 * Query flags (all optional): `theme=light|dark|auto`, `zoom=1.2`, `preview=1` (`get_state` reports `preview: true`, as `music-abc --preview` does), `readonly=1` (settings and progress are read-only,
 * as when a newer app wrote the files: `settings_read_only` true, `settings_saved` false, progress `read_only` true
 * and every progress write refused), `cancel=1` (every native dialog is cancelled), `progressfail=1` (every progress
 * write fails, to see the error handling), `notice=1` (starts with a corrupt-file notice), `backupfail=1` (every
 * `book_backup` fails) and `bookwritefail=1` (every `book_save` fails), to see how the tune book manager copes.
 * Assistant flags: `ai=1` (a credential exists), `aifail=<kind>` (every call fails with that kind), `aidelay=<ms>`.
 * Video flags: `videofail=offline|unavailable` (every `video_source` fails that way). Otherwise every module has a video:
 * a link to the local test clip under `mock-video/` next to the page, with a fake signature. */

import {
  abcFileName, applyUserSettings, buildApi, CANCELLED, checkVideoLink, emptyDoc, FAIL, OK, MAX_AI_KEY_CHARS, VIDEO_FAIL,
} from './core/api-core.js';

export { applyUserSettings };

const NEW_TUNE = 'X:1\nT:Untitled\nM:4/4\nL:1/8\nK:C\n|: C2 E2 G2 c2 | B2 G2 D2 G2 | A2 F2 E2 D2 | C8 :|\n';
const SAMPLE_BOOK = 'X:1\nT:First tune\nM:3/4\nL:1/8\nK:D\n|: d2 A2 F2 | G2 E2 C2 | D6 :|\n';
// The canned answer has seeded defects (a fence, chatter and a bar that is one beat over) to be found and repaired.
const AI_ANSWER = ['Here is your tune:', '```abc', 'X:1', 'T:Mock tune', 'M:4/4', 'L:1/4', 'K:C', 'C D E F G | G A B c |', '```', 'Enjoy!'].join('\n');
const AI_KINDS = ['auth', 'permission', 'billing', 'model', 'rate_limit', 'bad_request', 'server', 'timeout', 'offline', 'refusal'];

/** The assistant without a network: a credential flag, canned answers and the busy and cancel rules of `ai.py`. */
function fakeAi(q, aiDelay) {
  const withKey = q.get('ai') === '1' ? 'env' : 'none';
  let source = withKey;
  let busy = false;
  let run = 0;
  return {
    source: () => source,
    storedFile: () => source === 'settings',
    setKey: async (key) => {
      const k = typeof key === 'string' ? key.trim() : null;
      if (k === null || !k || k.length > MAX_AI_KEY_CHARS || !/^[!-~]+$/.test(k)) return FAIL('The key is not valid.');
      source = 'settings';
      return OK({ source });
    },
    clearKey: async () => {
      source = withKey;
      return OK({ source });
    },
    generate: async (prompt, context, model) => {
      if (busy) return { ok: false, busy: true, kind: 'busy', error: 'Another request is running.' };
      const fail = q.get('aifail');
      busy = true;
      const mine = ++run;
      try {
        await new Promise((r) => setTimeout(r, aiDelay));
        if (mine !== run) return { ok: false, cancelled: true, kind: 'cancelled', error: 'The request was cancelled.' };
        if (fail) {
          const kind = AI_KINDS.includes(fail) ? fail : 'unknown';
          return { ok: false, kind, error: 'The request failed.', ...(kind === 'rate_limit' ? { retry_after: 12 } : {}) };
        }
        return OK({ text: AI_ANSWER, model, truncated: false, usage: { input_tokens: 10, output_tokens: 20 } });
      } finally { busy = false; } // like Python: busy until the (cancelled) call has really finished
    },
    cancel: () => { run += 1; }, // the slot stays busy until the running call returns
  };
}

export const MOCK_VIDEO_QUERY = 'Policy=mock&Signature=mock&Key-Pair-Id=MOCK';

/** Video links without AWS: the answer the site would give, pointing at `mock-video/<id>/` next to the page. */
function fakeVideo(q, pageUrl) {
  const fail = q.get('videofail');
  return {
    source: async (moduleId) => {
      if (fail) return VIDEO_FAIL(fail === 'offline' ? 'offline' : 'unavailable');
      const link = checkVideoLink({
        ok: true, base: `/videos/${moduleId}/`, query: MOCK_VIDEO_QUERY, expires: Math.floor(Date.now() / 1000) + 6 * 3600,
        playlist: 'index.m3u8', captions: 'captions.en.vtt', chapters: 'chapters.json',
      }, moduleId, pageUrl);
      const base = `mock-video/${moduleId}/`;
      return link.ok ? { ...link, base: pageUrl ? new URL(base, pageUrl).href : base } : link;
    },
  };
}

/**
 * @param {string} [search] the page's query string
 * @param {string} [pageUrl] the page address (mock video links are resolved against it; without one they stay paths)
 * @returns {Record<string, (...args: any[]) => Promise<object>>} the mock `Api`
 */
export function createMockApi(search = '', pageUrl = globalThis.location?.href) {
  const q = new URLSearchParams(search);
  const cancelDialogs = q.get('cancel') === '1';
  const settings = {
    theme: 'auto', cursor_type: 'bar', zoom: 1, tempo: 100, loop: false, chords_on: true,
    editor_width: 440, workspace_dir: '', tap_offset_ms: 0, reduced_motion: 'auto', instrument: -1,
    ai_model: 'claude-opus-5-5', ai_consent: false,
  };
  applyUserSettings(settings, { theme: q.get('theme'), zoom: q.has('zoom') ? Number(q.get('zoom')) : undefined });

  const state = {
    settings,
    doc: emptyDoc(),
    notice: q.get('notice') === '1' ? 'Your progress file was damaged. It was set aside and a fresh one started.' : '',
    files: new Map([['tunes/untitled.abc', NEW_TUNE], ['books/sample-book.abc', SAMPLE_BOOK]]),
    backups: new Map(), // `<stem>.<stamp>.abc.bak` -> text; not listed, like on disk
  };

  // Nothing is written anywhere: the state above is the store.
  const io = {
    putSettings: async () => true,
    putProgress: async () => {},
    keepProgressCopy: async () => {},
    putFile: async () => {},
    removeFile: async () => {},
    putBackup: async () => {},
    removeBackup: async () => {},
  };
  const dialogs = {
    importFile: async () => (cancelDialogs ? CANCELLED('Nothing was chosen.')
      : OK({ name: 'imported', text: NEW_TUNE, warning: '' })),
    exportFile: async (text, name) => (cancelDialogs ? CANCELLED('Nothing was saved.')
      : OK({ name: abcFileName(name) })),
    chooseFolder: async (s) => {
      if (cancelDialogs) return CANCELLED('No folder was chosen.');
      s.workspace_dir = 'C:/Users/mock/Music ABC (mock)';
      return OK();
    },
    canReveal: true,
  };
  const aiDelay = q.has('aidelay') ? Number(q.get('aidelay')) || 0 : 150;

  return buildApi({
    state, io, dialogs, ai: fakeAi(q, aiDelay), video: fakeVideo(q, pageUrl), platform: 'mock', version: 'mock',
    flags: {
      readOnly: q.get('readonly') === '1', preview: q.get('preview') === '1',
      failWrites: q.get('progressfail') === '1', failBackups: q.get('backupfail') === '1',
      failBookWrites: q.get('bookwritefail') === '1',
    },
    logClientError: (msg) => console.debug('[mock-bridge] client error', msg),
  });
}
