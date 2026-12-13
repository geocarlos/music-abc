/** In-memory stand-in for the pywebview bridge (development and tests only, loaded by `?mock=1`).
 * It offers exactly the public method set of `music_abc.api.Api` (checked against
 * `tests/js/fixtures/api-methods.json`) and mirrors the validation, stored shapes and error cases of
 * `settings.py`, `progress.py` and `workspace.py`. State lives in this object only.
 *
 * Query flags (all optional): `theme=light|dark|auto`, `zoom=1.2`, `preview=1` (`get_state` reports `preview: true`, as `music-abc --preview` does), `readonly=1` (settings and progress are read-only,
 * as when a newer app wrote the files: `settings_read_only` true, `settings_saved` false, progress `read_only` true
 * and every progress write refused), `cancel=1` (every native dialog is cancelled), `progressfail=1` (every progress
 * write fails, to see the error handling), `notice=1` (starts with a corrupt-file notice), `backupfail=1` (every
 * `book_backup` fails) and `bookwritefail=1` (every `book_save` fails), to see how the tune book manager copes. */

const NEW_TUNE = 'X:1\nT:Untitled\nM:4/4\nL:1/8\nK:C\n|: C2 E2 G2 c2 | B2 G2 D2 G2 | A2 F2 E2 D2 | C8 :|\n';
const SAMPLE_BOOK = 'X:1\nT:First tune\nM:3/4\nL:1/8\nK:D\n|: d2 A2 F2 | G2 E2 C2 | D6 :|\n';
const OK = (extra = {}) => ({ ok: true, ...extra });
const FAIL = (error) => ({ ok: false, error });
const CANCELLED = (error) => ({ ok: false, cancelled: true, error });

// ---- limits copied from the Python side ---------------------------------------------------------
const MAX_NAME_CHARS = 200;
const MAX_ID_CHARS = 300;
const MAX_PAYLOAD_KEYS = 200;
const MAX_BYTES = 20 * 1024 * 1024;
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
const MAX_AI_KEY_CHARS = 512;
// The canned answer has seeded defects (a fence, chatter and a bar that is one beat over) to be found and repaired.
const AI_ANSWER = ['Here is your tune:', '```abc', 'X:1', 'T:Mock tune', 'M:4/4', 'L:1/4', 'K:C', 'C D E F G | G A B c |', '```', 'Enjoy!'].join('\n');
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

class MockError extends Error {}
const isInt = (v) => Number.isInteger(v);
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** Run `fn`; a MockError becomes `{ok:false,error}` (like `_safe` in api.py). */
function safe(fn) {
  return async (...args) => {
    try {
      return await fn(...args);
    } catch (e) {
      if (e instanceof MockError) return FAIL(e.message || 'The request was not valid.');
      throw e;
    }
  };
}

function str(value, what, { max = MAX_NAME_CHARS, allowEmpty = true } = {}) {
  if (typeof value !== 'string') throw new MockError(`${what} must be text.`);
  if (len(value) > max) throw new MockError(`${what} is too long.`);
  if (!allowEmpty && !value) throw new MockError(`${what} is required.`);
  return value;
}

function idIn(value, folder, what) {
  if (typeof value !== 'string' || value.length > MAX_ID_CHARS || !value.startsWith(folder + '/')) throw new MockError(`That is not a ${what} id.`);
  return value;
}

// ---- workspace rules (workspace.py) -------------------------------------------------------------
const isReserved = (stem) => RESERVED.has(stem.split('.')[0].replace(/ +$/, '').toUpperCase());

function validFilename(name) {
  if (!/\.abc$/i.test(name)) return false;
  const stem = name.slice(0, -4);
  return !!stem && len(stem) <= MAX_STEM && stem === trimDotsSpaces(stem) && !BAD_CHARS.test(stem) && !isReserved(stem);
}

function sanitizeName(name, fallback = 'Untitled') {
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
    throw new MockError('Invalid file id.');
  }
  const parts = id.split('/');
  if (parts.length !== 2 || !['tunes', 'books'].includes(parts[0]) || !validFilename(parts[1])) {
    throw new MockError('Invalid file id.');
  }
  return id;
}

function checkText(text) {
  if (typeof text !== 'string') throw new MockError('The text must be a string.');
  if (text.length > MAX_BYTES) throw new MockError('The text is too large to be ABC notation.');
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

function emptyDoc() {
  const now = nowIso();
  return { schema_version: 1, created: now, updated: now, content_version: '', personalization: {},
           lessons: {}, checkpoints: {}, ear: {}, capstone: {} };
}

function payloadOf(payload, op, required, optional = []) {
  if (!isObj(payload)) throw new MockError(`${op}: payload must be an object`);
  const unknown = Object.keys(payload).filter((k) => !required.includes(k) && !optional.includes(k)).sort();
  if (unknown.length) throw new MockError(`${op}: unexpected field(s): ${unknown.join(', ')}`);
  const missing = required.filter((k) => !(k in payload));
  if (missing.length) throw new MockError(`${op}: missing field(s): ${missing.join(', ')}`);
  return payload;
}

function idOf(value, pattern, what) {
  if (typeof value !== 'string' || !pattern.test(value)) throw new MockError(`invalid ${what}`);
  return value;
}
function boolOf(value, what) {
  if (typeof value !== 'boolean') throw new MockError(`${what} must be true or false`);
  return value;
}
function intRange(value, lo, hi, what) {
  if (!isInt(value) || value < lo || value > hi) throw new MockError(`${what} must be an integer from ${lo} to ${hi}`);
  return value;
}
function enumOf(value, allowed, what) {
  if (typeof value !== 'string' || !allowed.includes(value)) throw new MockError(`${what} must be one of: ${allowed.join(', ')}`);
  return value;
}
function contentVersion(p) {
  return 'content_version' in p ? idOf(p.content_version, CONTENT_VERSION, 'content_version') : null;
}
function checkBook(value) {
  if (typeof value !== 'string' || !value || value.length > MAX_BOOK_CHARS) throw new MockError('book must be a short relative path');
  const parts = value.replace(/\\/g, '/').split('/');
  // eslint-disable-next-line no-control-regex
  if (value.includes(':') || /^[/\\]/.test(value) || parts.some((p) => ['', '.', '..'].includes(p)) || /[\x00-\x1f]/.test(value)) {
    throw new MockError('book must be a relative path inside the workspace');
  }
  return value;
}

const PROGRESS_OPS = {
  record_step(payload) {
    const p = payloadOf(payload, 'record_step', ['step', 'passed'], ['helped', 'content_version']);
    const cv = contentVersion(p);
    const m = typeof p.step === 'string' ? STEP_ID.exec(p.step) : null;
    if (!m) throw new MockError('invalid step id');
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
    if (!isNum(p.score) || p.score < 0 || p.score > 1) throw new MockError('score must be a number from 0 to 1');
    const score = Math.round(p.score * 10000) / 10000;
    const passed = boolOf(p.passed, 'passed');
    const checks = p.checks ?? {};
    if (!isObj(checks) || Object.keys(checks).length > MAX_CHECKS) {
      throw new MockError(`checks must be an object with at most ${MAX_CHECKS} entries`);
    }
    for (const [k, v] of Object.entries(checks)) {
      if (!CHECK_ID.test(k) || typeof v !== 'boolean') throw new MockError('checks must map check ids to true or false');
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
    if (!Object.keys(p).length) throw new MockError('set_personalization: nothing to set');
    const values = {};
    if ('style' in p) {
      // eslint-disable-next-line no-control-regex
      if (typeof p.style !== 'string' || !p.style.trim() || len(p.style) > MAX_STYLE_CHARS || /[\x00-\x1f]/.test(p.style)) {
        throw new MockError(`style must be a short single-line text (up to ${MAX_STYLE_CHARS} characters)`);
      }
      values.style = p.style.trim();
    }
    if ('instrument' in p) values.instrument = intRange(p.instrument, 0, 127, 'instrument');
    return (d) => { Object.assign(d.personalization, values); };
  },
  set_lesson_status(payload) {
    const p = payloadOf(payload, 'set_lesson_status', ['lesson', 'status']);
    if (typeof p.lesson !== 'string' || !(LESSON_ID.test(p.lesson) || CHECKPOINT_ID.test(p.lesson))) throw new MockError('invalid lesson id');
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

/**
 * @param {string} [search] the page's query string
 * @returns {Record<string, (...args: any[]) => Promise<object>>} the mock `Api`
 */
export function createMockApi(search = '') {
  const q = new URLSearchParams(search);
  const readOnly = q.get('readonly') === '1';
  const preview = q.get('preview') === '1';
  const cancelDialogs = q.get('cancel') === '1';
  const failWrites = q.get('progressfail') === '1';
  const failBackups = q.get('backupfail') === '1';
  const failBookWrites = q.get('bookwritefail') === '1';
  const settings = {
    theme: 'auto', cursor_type: 'bar', zoom: 1, tempo: 100, loop: false, chords_on: true,
    editor_width: 440, workspace_dir: '', tap_offset_ms: 0, reduced_motion: 'auto', instrument: -1,
    ai_model: 'claude-opus-5-5', ai_consent: false,
  };
  applyUserSettings(settings, { theme: q.get('theme'), zoom: q.has('zoom') ? Number(q.get('zoom')) : undefined });

  let aiSource = q.get('ai') === '1' ? 'env' : 'none';
  let aiBusy = false;
  let aiRun = 0;
  const aiDelay = q.has('aidelay') ? Number(q.get('aidelay')) || 0 : 150;
  let doc = emptyDoc();
  let notice = q.get('notice') === '1' ? 'Your progress file was damaged. It was set aside and a fresh one started.' : '';
  const files = new Map([['tunes/untitled.abc', NEW_TUNE], ['books/sample-book.abc', SAMPLE_BOOK]]);
  const backups = new Map(); // `<stem>.<stamp>.abc.bak` -> text; not listed, like on disk

  const kindOf = (id) => (id.startsWith('books/') ? 'book' : 'tune');
  const items = () => [...files.entries()].map(([id, text]) => (
    { id, name: id.split('/')[1].slice(0, -4), kind: kindOf(id), size: text.length, mtime: Date.now() / 1000 }))
    .sort((a, b) => (a.kind === b.kind ? a.name.toLowerCase().localeCompare(b.name.toLowerCase()) : a.kind === 'tune' ? -1 : 1));
  const workspace = () => ({ tunes: items().filter((i) => i.kind === 'tune'), books: items().filter((i) => i.kind === 'book') });
  const snap = () => ({ ...JSON.parse(JSON.stringify(doc)), notice, read_only: readOnly });
  // NTFS is case-insensitive: find the stored key for an id ignoring case.
  const keyFor = (id) => [...files.keys()].find((k) => k.toLowerCase() === id.toLowerCase());
  const freeId = (folder, stem) => {
    const taken = new Set([...files.keys()].map((k) => k.toLowerCase()));
    let name = `${stem}.abc`;
    for (let n = 2; taken.has(`${folder}/${name}`.toLowerCase()); n += 1) {
      const suffix = ` (${n})`;
      name = `${trimDotsSpaces([...stem].slice(0, MAX_STEM - suffix.length).join(''))}${suffix}.abc`;
    }
    return `${folder}/${name}`;
  };
  const existing = (id) => {
    const key = keyFor(checkPath(id));
    if (!key) throw new MockError('That file does not exist.');
    return key;
  };
  const read = (id, folder, what) => {
    const key = existing(idIn(id, folder, what));
    return OK({ id, text: files.get(key), newline: '\n', encoding: 'utf-8', bom: false, warning: '' });
  };
  const save = (id, text) => {
    const key = keyFor(id) || id;
    files.set(key, text);
    return key;
  };
  const commit = (mutate) => {
    if (readOnly) throw new MockError('Progress was saved by a newer version of the app and cannot be changed.');
    if (failWrites) throw new MockError('Progress could not be saved: the disk is not available (mock).');
    const work = JSON.parse(JSON.stringify(doc));
    mutate(work);
    work.updated = nowIso();
    doc = work;
    return OK({ progress: snap() });
  };

  const api = {
    get_state: safe(async () => OK({
      version: 'mock', settings: { ...settings }, settings_read_only: readOnly, progress: snap(),
      workspace: workspace(), offline_sound: false, content_hash: null, preview })),

    progress_update: safe(async (op, payload) => {
      str(op, 'The operation', { max: 40, allowEmpty: false });
      if (!isObj(payload) || Object.keys(payload).length > MAX_PAYLOAD_KEYS) throw new MockError('The payload must be an object.');
      const handler = Object.hasOwn(PROGRESS_OPS, op) ? PROGRESS_OPS[op] : null;
      if (!handler) throw new MockError('unknown progress operation');
      return commit(handler(payload));
    }),
    progress_reset: safe(async (scope) => {
      str(scope, 'The scope', { max: 20, allowEmpty: false });
      if (scope === 'all') {
        return commit((d) => { Object.assign(d, { personalization: {}, lessons: {}, checkpoints: {}, ear: {}, capstone: {} }); });
      }
      const keep = (obj, drop) => Object.fromEntries(Object.entries(obj).filter(([k]) => !drop(k)));
      if (MODULE_ID.test(scope)) {
        return commit((d) => {
          d.lessons = keep(d.lessons, (k) => k.startsWith(scope + '-'));
          d.checkpoints = keep(d.checkpoints, (k) => k.startsWith(scope + '-'));
        });
      }
      if (LESSON_ID.test(scope) || CHECKPOINT_ID.test(scope)) {
        return commit((d) => { delete d.lessons[scope]; delete d.checkpoints[scope]; });
      }
      throw new MockError('invalid reset scope');
    }),
    progress_dismiss_notice: safe(async () => {
      notice = '';
      return OK({ progress: snap() });
    }),

    workspace_list: safe(async () => OK({ items: items() })),
    tune_read: safe(async (id) => read(id, 'tunes', 'tune')),
    tune_save: safe(async (id, text, suggestedName = '') => {
      if (id !== null) idIn(id, 'tunes', 'tune');
      str(text, 'The text', { max: MAX_BYTES });
      str(suggestedName, 'The name');
      checkText(text);
      if (id === null) {
        const fresh = freeId('tunes', sanitizeName(suggestedName));
        files.set(fresh, text);
        return OK({ id: fresh });
      }
      checkPath(id);
      return OK({ id: save(id, text) });
    }),
    tune_delete: safe(async (id) => {
      files.delete(existing(idIn(id, 'tunes', 'tune')));
      return OK();
    }),
    book_list: safe(async () => OK({ items: items().filter((i) => i.kind === 'book') })),
    book_read: safe(async (id) => read(id, 'books', 'book')),
    book_save: safe(async (id, text) => {
      idIn(id, 'books', 'book');
      str(text, 'The text', { max: MAX_BYTES });
      checkText(text);
      checkPath(id);
      if (failBookWrites) throw new MockError('Could not save the file: the disk is not available (mock).');
      return OK({ id: save(id, text) });
    }),
    book_append: safe(async (id, abc) => {
      idIn(id, 'books', 'book');
      str(abc, 'The tune', { max: MAX_BYTES });
      checkText(abc);
      const key = existing(id);
      const current = files.get(key);
      const numbers = [...current.matchAll(/^X:[ \t]*(\d*)[ \t]*(?:%.*)?$/gm)].filter((m) => m[1]).map((m) => Number(m[1]));
      const x = (numbers.length ? Math.max(...numbers) : 0) + 1;
      let tune = abc.replace(/^﻿/, '').replace(/\r\n?/g, '\n').replace(/^\n+|\n+$/g, '');
      if (!tune.trim()) throw new MockError('There is no tune to add.');
      tune = numberTunes(tune, x);
      const head = current.replace(/\n+$/, '');
      files.set(key, (head.trim() ? head + '\n\n' : '') + tune + '\n');
      return OK({ id, x });
    }),
    book_backup: safe(async (id) => {
      const key = existing(idIn(id, 'books', 'book'));
      if (failBackups) throw new MockError('Could not make a backup: the disk is not available (mock).');
      const stem = key.split('/')[1].slice(0, -4);
      const p2 = (n) => String(n).padStart(2, '0');
      const d = new Date();
      const stamp = `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}`;
      let name = `${stem}.${stamp}.abc.bak`;
      for (let n = 2; backups.has(name); n += 1) name = `${stem}.${stamp}-${n}.abc.bak`;
      backups.set(name, files.get(key));
      const mine = [...backups.keys()].filter((k) => k.startsWith(`${stem}.`)).sort();
      for (const old of mine.slice(0, Math.max(0, mine.length - BACKUPS_KEPT))) backups.delete(old);
      return OK({ backup: name });
    }),
    book_delete: safe(async (id) => {
      files.delete(existing(idIn(id, 'books', 'book')));
      return OK();
    }),
    book_create: safe(async (name) => {
      str(name, 'The name');
      const id = freeId('books', sanitizeName(name, 'Tune Book'));
      files.set(id, '');
      return OK({ id });
    }),

    import_dialog: safe(async () => (cancelDialogs ? CANCELLED('Nothing was chosen.')
      : OK({ name: 'imported', text: NEW_TUNE, warning: '' }))),
    export_dialog: safe(async (text, name) => {
      str(text, 'The text', { max: MAX_BYTES });
      str(name, 'The name');
      if (cancelDialogs) return CANCELLED('Nothing was saved.');
      return OK({ name: /\.abc$/i.test(name) ? name : name + '.abc' });
    }),

    settings_update: safe(async (values) => {
      if (!isObj(values) || Object.keys(values).length > MAX_PAYLOAD_KEYS) throw new MockError('The settings must be an object.');
      const { workspace_dir: ignored, ...rest } = values; // only choose_workspace changes the folder
      void ignored;
      applyUserSettings(settings, rest);
      return OK({ settings: { ...settings }, settings_saved: !readOnly });
    }),
    choose_workspace: safe(async () => {
      if (cancelDialogs) return CANCELLED('No folder was chosen.');
      settings.workspace_dir = 'C:/Users/mock/Music ABC (mock)';
      return OK({ settings: { ...settings }, settings_saved: !readOnly, workspace: workspace() });
    }),
    reveal: safe(async (id) => {
      if (typeof id !== 'string') throw new MockError('Invalid file id.');
      existing(id);
      return OK();
    }),

    set_unsaved: safe(async (dirty) => {
      if (typeof dirty !== 'boolean') throw new MockError('The flag must be true or false.');
      return OK();
    }),

    // ---- optional Claude assistant (mirrors api.py ai_*; `?ai=1` = a credential exists, `?aifail=<kind>` = errors)
    ai_status: safe(async () => OK({
      configured: aiSource !== 'none', source: aiSource, model: settings.ai_model, consent: settings.ai_consent, stored_file: aiSource === 'settings' })),
    ai_set_key: safe(async (key) => {
      const k = typeof key === 'string' ? key.trim() : null;
      if (k === null || !k || k.length > MAX_AI_KEY_CHARS || !/^[!-~]+$/.test(k)) return FAIL('The key is not valid.');
      aiSource = 'settings';
      return OK({ source: aiSource });
    }),
    ai_clear_key: safe(async () => {
      aiSource = q.get('ai') === '1' ? 'env' : 'none';
      return OK({ source: aiSource });
    }),
    ai_generate: safe(async (prompt, context = '') => {
      str(prompt, 'The prompt', { max: MAX_AI_PROMPT_CHARS, allowEmpty: false });
      str(context === null ? '' : context, 'The tune', { max: MAX_AI_CONTEXT_CHARS });
      if (!settings.ai_consent) return { ok: false, kind: 'consent', error: 'Please accept the notice before the first send.' };
      if (aiSource === 'none') return { ok: false, kind: 'no_key', error: 'No API key is configured.' };
      if (aiBusy) return { ok: false, busy: true, kind: 'busy', error: 'Another request is running.' };
      const fail = q.get('aifail');
      aiBusy = true;
      const mine = ++aiRun;
      try {
        await new Promise((r) => setTimeout(r, aiDelay));
        if (mine !== aiRun) return { ok: false, cancelled: true, kind: 'cancelled', error: 'The request was cancelled.' };
        if (fail) {
          const kind = AI_KINDS.includes(fail) ? fail : 'unknown';
          return { ok: false, kind, error: 'The request failed.', ...(kind === 'rate_limit' ? { retry_after: 12 } : {}) };
        }
        return OK({ text: AI_ANSWER, model: settings.ai_model, truncated: false, usage: { input_tokens: 10, output_tokens: 20 } });
      } finally { aiBusy = false; } // like Python: busy until the (cancelled) call has really finished
    }),
    ai_cancel: safe(async () => { aiRun += 1; return OK(); }), // the slot stays busy until the running call returns

    log_client_error: safe(async (msg) => {
      if (typeof msg !== 'string' || !/^[A-Za-z0-9_.:-]{1,80}$/.test(msg)) throw new MockError('The error code is not valid.');
      console.debug('[mock-bridge] client error', msg);
      return OK();
    }),
  };
  return api;
}
