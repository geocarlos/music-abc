/** The shared rule book and the 28 public methods of `music_abc.api.Api`, written once for every JS bridge.
 * The desktop app runs the Python `Api`; the in-memory mock (`bridge-mock.js`) and the browser build
 * (`web/web-bridge.js`) both run `buildApi` from this file and differ only in their adapters:
 *   - `io`: persistence (memory, or IndexedDB in the browser). Every write is awaited before it is reported OK.
 *   - `dialogs`: file import/export, and folder choice or reveal where the host has them.
 *   - `ai`: the optional Claude assistant (a fake in the mock, a direct browser call in the web build).
 *   - `video`: signed links to the module videos (a local test clip in the mock, the site's `api/video/<id>` on the web).
 * Rules copied from `settings.py`, `progress.py`, `workspace.py` and `api.py` live in this file. */

export const OK = (extra = {}) => ({ ok: true, ...extra });
export const FAIL = (error) => ({ ok: false, error });
export const CANCELLED = (error) => ({ ok: false, cancelled: true, error });

// ---- limits copied from the Python side ---------------------------------------------------------
const MAX_NAME_CHARS = 200;
const MAX_ID_CHARS = 300;
const MAX_PAYLOAD_KEYS = 200;
export const MAX_BYTES = 20 * 1024 * 1024;
const MAX_STEM = 80;
const BACKUPS_KEPT = 10;
const MAX_ATTEMPTS = 10;
const MAX_COUNT = 100000;
const MAX_STYLE_CHARS = 40;
const MAX_BOOK_CHARS = 260;
const MAX_CHECKS = 40;
const THEMES = ['auto', 'light', 'dark'];
const CURSOR_TYPES = ['bar', 'dot', 'highlight'];
const REDUCED_MOTION = ['auto', 'on', 'off'];
const LESSON_STATUSES = ['not_started', 'in_progress', 'completed', 'completed_with_help'];
const CAPSTONE_STATUSES = ['not_started', 'in_progress', 'completed'];
const AI_KINDS = ['auth', 'permission', 'billing', 'model', 'rate_limit', 'bad_request', 'server', 'timeout', 'offline', 'refusal'];
const MAX_AI_PROMPT_CHARS = 20000;
const MAX_AI_CONTEXT_CHARS = 200000;
export const MAX_AI_KEY_CHARS = 512;
// The canned answer has seeded defects (a fence, chatter and a bar that is one beat over) to be found and repaired.
const EAR_KINDS = ['interval', 'chord', 'scale', 'mode', 'progression', 'direction'];

const MOD = 'm[1-9][0-9]?';
const LESSON_ID = new RegExp(`^${MOD}-l[1-9][0-9]?$`);
const CHECKPOINT_ID = new RegExp(`^${MOD}-cp$`);
const MODULE_ID = new RegExp(`^${MOD}$`);
const STEP_ID = new RegExp(`^(${MOD}-(?:l[1-9][0-9]?|cp))-s[1-9][0-9]{0,2}$`);
const CHECK_ID = /^[A-Za-z0-9_.-]{1,60}$/;
const CONTENT_VERSION = /^[A-Za-z0-9._-]{1,64}$/;

const RESERVED = new Set(['CON', 'PRN', 'AUX', 'NUL', 'CONIN$', 'CONOUT$',
  ...Array.from({ length: 9 }, (_, i) => `COM${i + 1}`), ...Array.from({ length: 9 }, (_, i) => `LPT${i + 1}`),
  'COM¹', 'COM²', 'COM³', 'LPT¹', 'LPT²', 'LPT³']);
// eslint-disable-next-line no-control-regex
const BAD_CHARS = /[<>:"/\\|?*\x00-\x1f]/;
// eslint-disable-next-line no-control-regex
const BAD_CHARS_G = /[<>:"/\\|?*\x00-\x1f]/g;
const trimDotsSpaces = (s) => s.replace(/^[ .]+|[ .]+$/g, '');
const len = (s) => [...s].length;

export class RuleError extends Error {}

// ---- video links (video.py; docs/plan/07-video-tutorials-plan.md) ---------------------------------
export const VIDEO_MESSAGES = Object.freeze({
  offline: 'Videos need an internet connection.',
  unavailable: 'This video is not available right now.',
});
export const VIDEO_FAIL = (kind) => ({ ok: false, kind, error: VIDEO_MESSAGES[kind] });
const VIDEO_QUERY = /^Policy=[A-Za-z0-9_~-]{1,4096}&Signature=[A-Za-z0-9_~-]{1,4096}&Key-Pair-Id=[A-Za-z0-9]{1,64}$/;
const VIDEO_FILE = /^[a-z0-9][a-z0-9.-]{0,39}$/;

/**
 * The site's answer for one module, checked as `video.py` checks it: only a well-formed link for the module that was
 * asked reaches the page, with `base` made absolute against `siteUrl`.
 * @param {unknown} data the parsed JSON answer of `api/video/<id>`
 * @param {string} moduleId
 * @param {string} [siteUrl] the address the answer's `base` path is resolved against; without one it stays a path
 * @returns {object} the link, or `VIDEO_FAIL('unavailable')`
 */
export function checkVideoLink(data, moduleId, siteUrl) {
  if (!isObj(data) || data.ok !== true || data.base !== `/videos/${moduleId}/`) return VIDEO_FAIL('unavailable');
  const files = { playlist: data.playlist, captions: data.captions, chapters: data.chapters };
  const good = typeof data.query === 'string' && VIDEO_QUERY.test(data.query)
    && Number.isInteger(data.expires) && data.expires > 0
    && Object.values(files).every((v) => typeof v === 'string' && VIDEO_FILE.test(v));
  if (!good) return VIDEO_FAIL('unavailable');
  return OK({ base: siteUrl ? new URL(data.base, siteUrl).href : data.base, query: data.query, expires: data.expires, ...files });
}
const isInt = (v) => Number.isInteger(v);
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** Run `fn`; a RuleError becomes `{ok:false,error}` (like `_safe` in api.py). */
function safe(fn) {
  return async (...args) => {
    try {
      return await fn(...args);
    } catch (e) {
      if (e instanceof RuleError) return FAIL(e.message || 'The request was not valid.');
      return FAIL('Something went wrong.'); // a bug must not reach the page as a raw error (api.py _safe)
    }
  };
}

function str(value, what, { max = MAX_NAME_CHARS, allowEmpty = true } = {}) {
  if (typeof value !== 'string') throw new RuleError(`${what} must be text.`);
  if (len(value) > max) throw new RuleError(`${what} is too long.`);
  if (!allowEmpty && !value) throw new RuleError(`${what} is required.`);
  return value;
}

function idIn(value, folder, what) {
  if (typeof value !== 'string' || value.length > MAX_ID_CHARS || !value.startsWith(folder + '/')) throw new RuleError(`That is not a ${what} id.`);
  return value;
}

// ---- workspace rules (workspace.py) -------------------------------------------------------------
const isReserved = (stem) => RESERVED.has(stem.split('.')[0].replace(/ +$/, '').toUpperCase());

function validFilename(name) {
  if (!/\.abc$/i.test(name)) return false;
  const stem = name.slice(0, -4);
  return !!stem && len(stem) <= MAX_STEM && stem === trimDotsSpaces(stem) && !BAD_CHARS.test(stem) && !isReserved(stem);
}

export function sanitizeName(name, fallback = 'Untitled') {
  let s = String(name || '').split(/[\\/]/).pop();
  s = s.replace(/\p{Cf}/gu, '').replace(BAD_CHARS_G, '_');
  s = trimDotsSpaces(s);
  if (s.toLowerCase().endsWith('.abc')) s = s.slice(0, -4);
  s = trimDotsSpaces(s);
  s = trimDotsSpaces([...s].slice(0, MAX_STEM).join(''));
  if (!s) s = fallback;
  if (isReserved(s)) s += '_';
  return s;
}

function checkPath(id) {
  if (typeof id !== 'string' || !id || id.includes('\\') || id.includes('\0') || id.includes(':') || id.startsWith('/')) {
    throw new RuleError('Invalid file id.');
  }
  const parts = id.split('/');
  if (parts.length !== 2 || !['tunes', 'books'].includes(parts[0]) || !validFilename(parts[1])) {
    throw new RuleError('Invalid file id.');
  }
  return id;
}

function checkText(text) {
  if (typeof text !== 'string') throw new RuleError('The text must be a string.');
  if (text.length > MAX_BYTES) throw new RuleError('The text is too large to be ABC notation.');
  return text;
}

/** Mirror of `workspace._number_tunes`: every tune gets the next X: number in turn; text before the first X: is a tune without one. */
function numberTunes(text, first) {
  const marks = [...text.matchAll(/^X:[ \t]*(\d*)[ \t]*(?:%.*)?$/gm)];
  const lead = marks.length ? text.slice(0, marks[0].index) : text;
  let n = first;
  let out = '';
  const isTune = lead.split('\n').some((l) => { const s = l.trim(); return s && !s.startsWith('%') && (s.startsWith('K:') || !/^[A-Za-z]:/.test(s)); });
  if (isTune || (!marks.length && lead.trim())) { out += `X:${n}\n${lead}`; n += 1; } else out += lead;
  marks.forEach((m, i) => {
    const end = i + 1 < marks.length ? marks[i + 1].index : text.length;
    out += `X:${n}${text.slice(m.index + m[0].length, end)}`;
    n += 1;
  });
  return out;
}

// ---- progress rules (progress.py) ---------------------------------------------------------------
const nowIso =() => new Date().toISOString().replace(/\.\d+Z$/, 'Z');

export function emptyDoc() {
  const now = nowIso();
  return { schema_version: 1, created: now, updated: now, content_version: '', personalization: {},
           lessons: {}, checkpoints: {}, ear: {}, capstone: {} };
}

function payloadOf(payload, op, required, optional = []) {
  if (!isObj(payload)) throw new RuleError(`${op}: payload must be an object`);
  const unknown = Object.keys(payload).filter((k) => !required.includes(k) && !optional.includes(k)).sort();
  if (unknown.length) throw new RuleError(`${op}: unexpected field(s): ${unknown.join(', ')}`);
  const missing = required.filter((k) => !(k in payload));
  if (missing.length) throw new RuleError(`${op}: missing field(s): ${missing.join(', ')}`);
  return payload;
}

function idOf(value, pattern, what) {
  if (typeof value !== 'string' || !pattern.test(value)) throw new RuleError(`invalid ${what}`);
  return value;
}
function boolOf(value, what) {
  if (typeof value !== 'boolean') throw new RuleError(`${what} must be true or false`);
  return value;
}
function intRange(value, lo, hi, what) {
  if (!isInt(value) || value < lo || value > hi) throw new RuleError(`${what} must be an integer from ${lo} to ${hi}`);
  return value;
}
function enumOf(value, allowed, what) {
  if (typeof value !== 'string' || !allowed.includes(value)) throw new RuleError(`${what} must be one of: ${allowed.join(', ')}`);
  return value;
}
function contentVersion(p) {
  return 'content_version' in p ? idOf(p.content_version, CONTENT_VERSION, 'content_version') : null;
}
function checkBook(value) {
  if (typeof value !== 'string' || !value || value.length > MAX_BOOK_CHARS) throw new RuleError('book must be a short relative path');
  const parts = value.replace(/\\/g, '/').split('/');
  // eslint-disable-next-line no-control-regex
  if (value.includes(':') || /^[/\\]/.test(value) || parts.some((p) => ['', '.', '..'].includes(p)) || /[\x00-\x1f]/.test(value)) {
    throw new RuleError('book must be a relative path inside the workspace');
  }
  return value;
}

const PROGRESS_OPS = {
  record_step(payload) {
    const p = payloadOf(payload, 'record_step', ['step', 'passed'], ['helped', 'content_version']);
    const cv = contentVersion(p);
    const m = typeof p.step === 'string' ? STEP_ID.exec(p.step) : null;
    if (!m) throw new RuleError('invalid step id');
    const passed = boolOf(p.passed, 'passed');
    const helped = boolOf(p.helped ?? false, 'helped');
    return (d) => {
      const now = nowIso();
      if (cv !== null) d.content_version = cv;
      const lesson = d.lessons[m[1]] || (d.lessons[m[1]] = { steps: {} });
      const old = isObj(lesson.steps[p.step]) ? lesson.steps[p.step] : {};
      lesson.steps[p.step] = {
        passed: !!old.passed || passed,
        attempts: Math.min(MAX_COUNT, (isInt(old.attempts) ? old.attempts : 0) + 1),
        helped: !!old.helped || helped,
        at: now,
      };
      lesson.updated = now;
      if (!['completed', 'completed_with_help'].includes(lesson.status)) lesson.status = 'in_progress';
    };
  },
  record_checkpoint(payload) {
    const p = payloadOf(payload, 'record_checkpoint', ['id', 'score', 'passed'], ['checks', 'content_version']);
    const cv = contentVersion(p);
    const id = idOf(p.id, CHECKPOINT_ID, 'checkpoint id');
    if (!isNum(p.score) || p.score < 0 || p.score > 1) throw new RuleError('score must be a number from 0 to 1');
    const score = Math.round(p.score * 10000) / 10000;
    const passed = boolOf(p.passed, 'passed');
    const checks = p.checks ?? {};
    if (!isObj(checks) || Object.keys(checks).length > MAX_CHECKS) {
      throw new RuleError(`checks must be an object with at most ${MAX_CHECKS} entries`);
    }
    for (const [k, v] of Object.entries(checks)) {
      if (!CHECK_ID.test(k) || typeof v !== 'boolean') throw new RuleError('checks must map check ids to true or false');
    }
    return (d) => {
      if (cv !== null) d.content_version = cv;
      const cp = d.checkpoints[id] || (d.checkpoints[id] = { attempts: [] });
      const attempts = [...cp.attempts, { at: nowIso(), score, checks: { ...checks } }];
      cp.attempts = attempts.slice(-MAX_ATTEMPTS);
      cp.best = Math.max(isNum(cp.best) ? cp.best : 0, score);
      cp.passed = !!cp.passed || passed;
    };
  },
  set_personalization(payload) {
    const p = payloadOf(payload, 'set_personalization', [], ['style', 'instrument']);
    if (!Object.keys(p).length) throw new RuleError('set_personalization: nothing to set');
    const values = {};
    if ('style' in p) {
      // eslint-disable-next-line no-control-regex
      if (typeof p.style !== 'string' || !p.style.trim() || len(p.style) > MAX_STYLE_CHARS || /[\x00-\x1f]/.test(p.style)) {
        throw new RuleError(`style must be a short single-line text (up to ${MAX_STYLE_CHARS} characters)`);
      }
      values.style = p.style.trim();
    }
    if ('instrument' in p) values.instrument = intRange(p.instrument, 0, 127, 'instrument');
    return (d) => { Object.assign(d.personalization, values); };
  },
  set_lesson_status(payload) {
    const p = payloadOf(payload, 'set_lesson_status', ['lesson', 'status']);
    if (typeof p.lesson !== 'string' || !(LESSON_ID.test(p.lesson) || CHECKPOINT_ID.test(p.lesson))) throw new RuleError('invalid lesson id');
    const status = enumOf(p.status, LESSON_STATUSES, 'status');
    return (d) => {
      const lesson = d.lessons[p.lesson] || (d.lessons[p.lesson] = { steps: {} });
      lesson.status = status;
      lesson.updated = nowIso();
    };
  },
  record_ear(payload) {
    const p = payloadOf(payload, 'record_ear', ['kind', 'asked', 'correct']);
    const kind = enumOf(p.kind, EAR_KINDS, 'kind');
    const asked = intRange(p.asked, 1, 1000, 'asked');
    const correct = intRange(p.correct, 0, asked, 'correct');
    return (d) => {
      const cur = isObj(d.ear[kind]) ? d.ear[kind] : {};
      d.ear[kind] = { asked: Math.min(MAX_COUNT, (isInt(cur.asked) ? cur.asked : 0) + asked),
                      correct: Math.min(MAX_COUNT, (isInt(cur.correct) ? cur.correct : 0) + correct) };
    };
  },
  set_capstone(payload) {
    const p = payloadOf(payload, 'set_capstone', ['status'], ['book']);
    const status = enumOf(p.status, CAPSTONE_STATUSES, 'status');
    const book = 'book' in p ? checkBook(p.book) : null;
    return (d) => {
      d.capstone.status = status;
      if (book !== null) d.capstone.book = book;
    };
  },
};

// ---- settings rules (settings.py `apply`) -------------------------------------------------------
const clampNum = (v, [lo, hi]) => Math.min(hi, Math.max(lo, v));

/**
 * Merge user-editable settings like `Settings.apply`: unknown keys and invalid values are ignored,
 * numbers are clamped. `workspace_dir` is never changed here.
 * @param {object} settings mutated in place
 * @param {object} data
 */
export function applyUserSettings(settings, data) {
  if (THEMES.includes(data.theme)) settings.theme = data.theme;
  if (CURSOR_TYPES.includes(data.cursor_type)) settings.cursor_type = data.cursor_type;
  if (REDUCED_MOTION.includes(data.reduced_motion)) settings.reduced_motion = data.reduced_motion;
  for (const k of ['loop', 'chords_on', 'ai_consent']) if (typeof data[k] === 'boolean') settings[k] = data[k];
  if (typeof data.ai_model === 'string' && /^[A-Za-z0-9._-]{1,64}$/.test(data.ai_model)) settings.ai_model = data.ai_model;
  if (isNum(data.editor_width)) settings.editor_width = Math.trunc(clampNum(data.editor_width, [200, 2000]));
  if (isNum(data.zoom)) settings.zoom = Math.round(clampNum(data.zoom, [0.8, 1.5]) * 100) / 100;
  if (isNum(data.tempo)) settings.tempo = Math.trunc(clampNum(data.tempo, [25, 300]));
  if (isNum(data.tap_offset_ms)) settings.tap_offset_ms = Math.trunc(clampNum(data.tap_offset_ms, [-500, 500]));
  if (isNum(data.instrument) && Math.trunc(data.instrument) === data.instrument) {
    settings.instrument = Math.min(127, Math.max(-1, data.instrument));
  }
}


// ---- the bridge -----------------------------------------------------------------------------------

/** `name.abc`, unless it already ends in `.abc` (the export dialog's rule). */
export function abcFileName(name) {
  return /\.abc$/i.test(name) ? name : name + '.abc';
}

/**
 * Build the public methods on top of host adapters.
 * @param {object} ctx
 * @param {{settings: object, doc: object, notice: string, files: Map<string, string>, backups: Map<string, string>}} ctx.state
 *   live state, mutated in place. `files` is keyed by id (`tunes/x.abc`, `books/y.abc`); `backups` by backup name.
 * @param {object} ctx.io persistence, every method async: `putSettings(settings) -> boolean`, `putProgress(doc)`,
 *   `keepProgressCopy(doc)`, `putFile(id, text)`, `removeFile(id, text)` (the browser moves it to trash),
 *   `putBackup(name, text)`, `removeBackup(name)`. A rejected write is reported as a failed call.
 * @param {object} ctx.dialogs `importFile() -> result`, `exportFile(text, name) -> result`, optional
 *   `chooseFolder(settings) -> result` (absent in the browser), `canReveal: boolean`.
 * @param {object} [ctx.video] `source(moduleId) -> Promise<result>` (see `checkVideoLink`); absent: no videos.
 * @param {object} ctx.ai `source() -> string`, `storedFile() -> boolean`, `setKey(key)`, `clearKey()`,
 *   `generate(prompt, context, model) -> Promise<result>`, `cancel()`.
 * @param {object} [ctx.flags] `readOnly`, `preview`, `offlineSound`, and mock-only failure switches.
 * @param {string} [ctx.platform] reported by `get_state` (`mock` or `web`).
 * @param {string} [ctx.version] reported by `get_state`.
 * @param {string|null} [ctx.contentHash] reported by `get_state`.
 * @param {(dirty: boolean) => void} [ctx.onUnsaved] told the unsaved-work flag.
 * @param {(code: string) => void} [ctx.logClientError] receives a validated error code.
 * @returns {Record<string, (...args: any[]) => Promise<object>>} the public `Api` methods
 */
export function buildApi(ctx) {
  const { state, io, dialogs, ai, flags = {} } = ctx;
  const { settings } = state;

  const kindOf = (id) => (id.startsWith('books/') ? 'book' : 'tune');
  const items = () => [...state.files.entries()].map(([id, text]) => (
    { id, name: id.split('/')[1].slice(0, -4), kind: kindOf(id), size: text.length, mtime: Date.now() / 1000 }))
    .sort((a, b) => (a.kind === b.kind ? a.name.toLowerCase().localeCompare(b.name.toLowerCase()) : a.kind === 'tune' ? -1 : 1));
  const workspace = () => ({ tunes: items().filter((i) => i.kind === 'tune'), books: items().filter((i) => i.kind === 'book') });
  const snap = () => ({ ...JSON.parse(JSON.stringify(state.doc)), notice: state.notice, read_only: !!flags.readOnly });
  // NTFS is case-insensitive: find the stored key for an id ignoring case.
  const keyFor = (id) => [...state.files.keys()].find((k) => k.toLowerCase() === id.toLowerCase());
  const freeId = (folder, stem) => {
    const taken = new Set([...state.files.keys()].map((k) => k.toLowerCase()));
    let name = `${stem}.abc`;
    for (let n = 2; taken.has(`${folder}/${name}`.toLowerCase()); n += 1) {
      const suffix = ` (${n})`;
      name = `${trimDotsSpaces([...stem].slice(0, MAX_STEM - suffix.length).join(''))}${suffix}.abc`;
    }
    return `${folder}/${name}`;
  };
  const existing = (id) => {
    const key = keyFor(checkPath(id));
    if (!key) throw new RuleError('That file does not exist.');
    return key;
  };
  const read = (id, folder, what) => {
    const key = existing(idIn(id, folder, what));
    return OK({ id, text: state.files.get(key), newline: '\n', encoding: 'utf-8', bom: false, warning: '' });
  };
  const putFile = async (key, text) => {
    await io.putFile(key, text);
    state.files.set(key, text);
    return key;
  };
  const removeFile = async (key) => {
    await io.removeFile(key, state.files.get(key));
    state.files.delete(key);
  };
  const assertWritable = () => {
    if (flags.readOnly) throw new RuleError('Progress was saved by a newer version of the app and cannot be changed.');
    if (flags.failWrites) throw new RuleError('Progress could not be saved: the disk is not available (mock).');
  };
  const commit = async (mutate) => {
    assertWritable();
    const work = JSON.parse(JSON.stringify(state.doc));
    mutate(work);
    work.updated = nowIso();
    await io.putProgress(work);
    state.doc = work;
    return OK({ progress: snap() });
  };

  return {
    get_state: safe(async () => OK({
      version: ctx.version ?? 'mock', platform: ctx.platform ?? 'mock', settings: { ...settings },
      settings_read_only: !!flags.readOnly, progress: snap(), workspace: workspace(),
      offline_sound: !!flags.offlineSound, content_hash: ctx.contentHash ?? null, preview: !!flags.preview,
    })),

    progress_update: safe(async (op, payload) => {
      str(op, 'The operation', { max: 40, allowEmpty: false });
      if (!isObj(payload) || Object.keys(payload).length > MAX_PAYLOAD_KEYS) throw new RuleError('The payload must be an object.');
      const handler = Object.hasOwn(PROGRESS_OPS, op) ? PROGRESS_OPS[op] : null;
      if (!handler) throw new RuleError('unknown progress operation');
      return commit(handler(payload));
    }),
    progress_reset: safe(async (scope) => {
      str(scope, 'The scope', { max: 20, allowEmpty: false });
      const keep = (obj, drop) => Object.fromEntries(Object.entries(obj).filter(([k]) => !drop(k)));
      let mutate;
      if (scope === 'all') {
        mutate = (d) => { Object.assign(d, { personalization: {}, lessons: {}, checkpoints: {}, ear: {}, capstone: {} }); };
      } else if (MODULE_ID.test(scope)) {
        mutate = (d) => {
          d.lessons = keep(d.lessons, (k) => k.startsWith(scope + '-'));
          d.checkpoints = keep(d.checkpoints, (k) => k.startsWith(scope + '-'));
        };
      } else if (LESSON_ID.test(scope) || CHECKPOINT_ID.test(scope)) {
        mutate = (d) => { delete d.lessons[scope]; delete d.checkpoints[scope]; };
      } else {
        throw new RuleError('invalid reset scope');
      }
      assertWritable();
      await io.keepProgressCopy(state.doc); // like the desktop app: a safety copy before any reset
      return commit(mutate);
    }),
    progress_dismiss_notice: safe(async () => {
      state.notice = '';
      return OK({ progress: snap() });
    }),

    workspace_list: safe(async () => OK({ items: items() })),
    tune_read: safe(async (id) => read(id, 'tunes', 'tune')),
    tune_save: safe(async (id, text, suggestedName = '') => {
      if (id !== null) idIn(id, 'tunes', 'tune');
      str(text, 'The text', { max: MAX_BYTES });
      str(suggestedName, 'The name');
      checkText(text);
      if (id === null) return OK({ id: await putFile(freeId('tunes', sanitizeName(suggestedName)), text) });
      checkPath(id);
      return OK({ id: await putFile(keyFor(id) || id, text) });
    }),
    tune_delete: safe(async (id) => {
      await removeFile(existing(idIn(id, 'tunes', 'tune')));
      return OK();
    }),
    book_list: safe(async () => OK({ items: items().filter((i) => i.kind === 'book') })),
    book_read: safe(async (id) => read(id, 'books', 'book')),
    book_save: safe(async (id, text) => {
      idIn(id, 'books', 'book');
      str(text, 'The text', { max: MAX_BYTES });
      checkText(text);
      checkPath(id);
      if (flags.failBookWrites) throw new RuleError('Could not save the file: the disk is not available (mock).');
      return OK({ id: await putFile(keyFor(id) || id, text) });
    }),
    book_append: safe(async (id, abc) => {
      idIn(id, 'books', 'book');
      str(abc, 'The tune', { max: MAX_BYTES });
      checkText(abc);
      const key = existing(id);
      const current = state.files.get(key);
      const numbers = [...current.matchAll(/^X:[ \t]*(\d*)[ \t]*(?:%.*)?$/gm)].filter((m) => m[1]).map((m) => Number(m[1]));
      const x = (numbers.length ? Math.max(...numbers) : 0) + 1;
      let tune = abc.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').replace(/^\n+|\n+$/g, '');
      if (!tune.trim()) throw new RuleError('There is no tune to add.');
      tune = numberTunes(tune, x);
      const head = current.replace(/\n+$/, '');
      await putFile(key, (head.trim() ? head + '\n\n' : '') + tune + '\n');
      return OK({ id, x });
    }),
    book_backup: safe(async (id) => {
      const key = existing(idIn(id, 'books', 'book'));
      if (flags.failBackups) throw new RuleError('Could not make a backup: the disk is not available (mock).');
      const stem = key.split('/')[1].slice(0, -4);
      const p2 = (n) => String(n).padStart(2, '0');
      const d = new Date();
      const stamp = `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}`;
      let name = `${stem}.${stamp}.abc.bak`;
      for (let n = 2; state.backups.has(name); n += 1) name = `${stem}.${stamp}-${n}.abc.bak`;
      const text = state.files.get(key);
      await io.putBackup(name, text);
      state.backups.set(name, text);
      const mine = [...state.backups.keys()].filter((k) => k.startsWith(`${stem}.`)).sort();
      for (const old of mine.slice(0, Math.max(0, mine.length - BACKUPS_KEPT))) {
        await io.removeBackup(old);
        state.backups.delete(old);
      }
      return OK({ backup: name });
    }),
    book_delete: safe(async (id) => {
      await removeFile(existing(idIn(id, 'books', 'book')));
      return OK();
    }),
    book_create: safe(async (name) => {
      str(name, 'The name');
      return OK({ id: await putFile(freeId('books', sanitizeName(name, 'Tune Book')), '') });
    }),

    import_dialog: safe(async () => dialogs.importFile()),
    export_dialog: safe(async (text, name) => {
      str(text, 'The text', { max: MAX_BYTES });
      str(name, 'The name');
      return dialogs.exportFile(text, name);
    }),

    settings_update: safe(async (values) => {
      if (!isObj(values) || Object.keys(values).length > MAX_PAYLOAD_KEYS) throw new RuleError('The settings must be an object.');
      const { workspace_dir: ignored, ...rest } = values; // only choose_workspace changes the folder
      void ignored;
      applyUserSettings(settings, rest);
      const saved = flags.readOnly ? false : await io.putSettings({ ...settings });
      return OK({ settings: { ...settings }, settings_saved: saved });
    }),
    choose_workspace: safe(async () => {
      if (!dialogs.chooseFolder) return FAIL('Choosing a folder is not available in this app.');
      const res = await dialogs.chooseFolder(settings);
      if (!res.ok) return res;
      return OK({ settings: { ...settings }, settings_saved: !flags.readOnly, workspace: workspace() });
    }),
    reveal: safe(async (id) => {
      if (typeof id !== 'string') throw new RuleError('Invalid file id.');
      existing(id);
      if (!dialogs.canReveal) return FAIL('Showing files is not available in this app.');
      return OK();
    }),

    set_unsaved: safe(async (dirty) => {
      if (typeof dirty !== 'boolean') throw new RuleError('The flag must be true or false.');
      if (ctx.onUnsaved) ctx.onUnsaved(dirty);
      return OK();
    }),

    // ---- optional Claude assistant: the key never comes back; the adapter does the call (api.py ai_*)
    ai_status: safe(async () => OK({
      configured: ai.source() !== 'none', source: ai.source(), model: settings.ai_model,
      consent: settings.ai_consent, stored_file: ai.storedFile(),
    })),
    ai_set_key: safe(async (key) => ai.setKey(key)),
    ai_clear_key: safe(async () => ai.clearKey()),
    ai_generate: safe(async (prompt, context = '') => {
      str(prompt, 'The prompt', { max: MAX_AI_PROMPT_CHARS, allowEmpty: false });
      str(context === null ? '' : context, 'The tune', { max: MAX_AI_CONTEXT_CHARS });
      if (!settings.ai_consent) return { ok: false, kind: 'consent', error: 'Please accept the notice before the first send.' };
      if (ai.source() === 'none') return { ok: false, kind: 'no_key', error: 'No API key is configured.' };
      return ai.generate(prompt, context === null ? '' : context, settings.ai_model);
    }),
    ai_cancel: safe(async () => {
      ai.cancel();
      return OK();
    }),

    // ---- module videos: the adapter asks the site; only a checked link comes back (api.py video_source)
    video_source: safe(async (moduleId) => {
      str(moduleId, 'The module id', { max: 8, allowEmpty: false });
      if (!MODULE_ID.test(moduleId)) throw new RuleError('That is not a module id.');
      if (!ctx.video) return VIDEO_FAIL('unavailable');
      return ctx.video.source(moduleId);
    }),

    log_client_error: safe(async (msg) => {
      if (typeof msg !== 'string' || !/^[A-Za-z0-9_.:-]{1,80}$/.test(msg)) throw new RuleError('The error code is not valid.');
      if (ctx.logClientError) ctx.logClientError(msg);
      return OK();
    }),
  };
}
