import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createWebApi, DEFAULT_SETTINGS, DAMAGED_PROGRESS_NOTICE, FIRST_BOOK, STORAGE_FULL, usableProgress } from '../../src/music_abc/assets/js/web/web-bridge.js';
import { call } from '../../src/music_abc/assets/js/bridge.js';

const methods = JSON.parse(fs.readFileSync(new URL('./fixtures/api-methods.json', import.meta.url), 'utf8'));

// ---- fakes: the browser pieces, in memory ---------------------------------------------------------

function memoryStore(data = new Map()) {
  const bucket = (s) => { if (!data.has(s)) data.set(s, new Map()); return data.get(s); };
  return {
    data,
    failWrites: false,
    async get(s, k) { return bucket(s).get(k); },
    async put(s, k, v) {
      if (this.failWrites) throw Object.assign(new Error('full'), { name: 'QuotaExceededError' });
      bucket(s).set(k, structuredClone(v));
    },
    async del(s, k) { bucket(s).delete(k); },
    async getAll(s) { return [...bucket(s).entries()].map(([k, v]) => [k, structuredClone(v)]); },
  };
}

function settingsStore(initial = null) {
  let value = initial;
  return {
    read: () => (value ? structuredClone(value) : null),
    write(s) { value = structuredClone(s); return true; },
  };
}

const response = (body, status = 200, headers = {}) => ({
  ok: status >= 200 && status < 300,
  status,
  headers: { get: (k) => headers[k.toLowerCase()] ?? null },
  json: async () => JSON.parse(body),
  arrayBuffer: async () => new TextEncoder().encode(body).buffer,
  text: async () => body,
});

function siteFetch({ sample = true } = {}) {
  const calls = [];
  const fetchFn = async (url, init) => {
    calls.push({ url, init });
    if (url === 'web-build.json') return response('{"version":"0.2.0"}');
    if (url === 'content/manifest.json') return response('{"modules":[]}');
    if (url.startsWith('sf/')) { if (sample) return response(''); throw new TypeError('offline'); }
    return response('', 404);
  };
  return { fetchFn, calls };
}

const dialogsFake = (extra = {}) => ({
  canReveal: false,
  importFile: async () => ({ ok: false, cancelled: true, error: 'Nothing was chosen.' }),
  exportFile: async (text, name) => ({ ok: true, name: `${name}.abc` }),
  ...extra,
});

const aiFake = (source = 'none') => ({
  source: () => source, storedFile: () => false,
  setKey: () => ({ ok: true, source: 'settings' }), clearKey: () => ({ ok: true, source: 'none' }),
  generate: async () => ({ ok: true, text: 'X:1' }), cancel() {},
});

async function boot(opts = {}) {
  const store = opts.store ?? memoryStore();
  const settings = opts.settings ?? settingsStore();
  const { fetchFn, calls } = siteFetch(opts.site);
  const win = { listeners: {}, addEventListener(t, fn) { this.listeners[t] = fn; } };
  const api = await createWebApi({
    store, settingsStorage: settings, fetchFn, dialogs: opts.dialogs ?? dialogsFake(), ai: opts.ai ?? aiFake(),
    subtle: globalThis.crypto.subtle, win, logger: { error() {} }, ...(opts.env ?? {}),
  });
  return { api, store, settings, calls, win };
}

// ---- the surface -----------------------------------------------------------------------------------

test('the web bridge has exactly the public method set of the desktop Api', async () => {
  const { api } = await boot();
  assert.deepEqual(Object.keys(api).sort(), methods);
});

test('every method returns an ok-shaped answer on a fresh browser', async () => {
  const samples = {
    progress_update: ['record_step', { step: 'm1-l1-s1', passed: true }], progress_reset: ['all'],
    tune_read: ['tunes/untitled.abc'], tune_save: [null, 'X:1\nK:C\nC\n', 'My tune'],
    book_read: [FIRST_BOOK], book_save: [FIRST_BOOK, 'X:1\nK:C\nC\n'],
    book_append: [FIRST_BOOK, 'K:C\nD\n'], book_create: ['Reels'], book_backup: [FIRST_BOOK], book_delete: [FIRST_BOOK],
    export_dialog: ['X:1', 'tune'], settings_update: [{ theme: 'dark' }], log_client_error: ['lesson.load_failed'],
    set_unsaved: [true], ai_set_key: ['sk-test-key'], ai_generate: ['Write a tune'], video_source: ['m1'],
  };
  for (const m of methods) {
    const picked = dialogsFake({ importFile: async () => ({ ok: true, name: 'a', text: 'X:1\n', warning: '' }) });
    const video = { source: async () => ({ ok: true, base: '/videos/m1/' }) };
    const { api } = await boot({ ai: aiFake(m === 'ai_generate' ? 'settings' : 'none'), dialogs: picked, env: { video } });
    if (m === 'ai_generate') await api.settings_update({ ai_consent: true });
    if (m === 'tune_delete') await call(api, 'tune_save', null, 'X:1\nK:C\nC\n', 'Gone');
    if (m === 'tune_read') await call(api, 'tune_save', null, 'X:1\nK:C\nC\n', 'Untitled');
    const args = m === 'tune_delete' ? ['tunes/gone.abc'] : (samples[m] || []);
    const res = await call(api, m, ...args);
    assert.equal(typeof res.ok, 'boolean', m);
    if (m === 'choose_workspace' || m === 'reveal') { // not offered in the browser: a clean refusal, never a crash
      assert.equal(res.ok, false, m);
      assert.equal(typeof res.error, 'string', m);
      continue;
    }
    assert.equal(res.ok, true, `${m}: ${res.error}`);
  }
});

test('get_state reports the web platform, the build version, the content hash and the sample probe', async () => {
  const { api } = await boot();
  const s = await api.get_state();
  assert.equal(s.platform, 'web');
  assert.equal(s.version, '0.2.0');
  assert.equal(s.offline_sound, true);
  assert.match(s.content_hash, /^[0-9a-f]{64}$/);
  assert.equal(s.settings_read_only, false);
  assert.deepEqual(s.workspace.books.map((b) => b.name), ['My Tune Book']);
  const none = await boot({ site: { sample: false } });
  assert.equal((await none.api.get_state()).offline_sound, false);
});

test('a folder and reveal are not offered in the browser', async () => {
  const { api } = await boot();
  const folder = await api.choose_workspace();
  assert.equal(folder.ok, false);
  assert.match(folder.error, /not available/);
  await api.tune_save(null, 'X:1\nK:C\nC\n', 'Shown');
  const shown = await api.reveal('tunes/shown.abc');
  assert.equal(shown.ok, false);
});

// ---- persistence across visits ----------------------------------------------------------------------

test('tunes, books and progress survive a reload of the page', async () => {
  const store = memoryStore();
  const settings = settingsStore();
  const first = await boot({ store, settings });
  await first.api.tune_save(null, 'X:1\nT:Kept\nK:C\nC\n', 'Kept');
  await first.api.book_create('Reels');
  await first.api.progress_update('record_step', { step: 'm1-l1-s1', passed: true });
  await first.api.settings_update({ theme: 'dark', tempo: 120 });

  const second = await boot({ store, settings });
  const s = await second.api.get_state();
  assert.ok(s.workspace.tunes.some((t) => t.name === 'Kept'));
  assert.ok(s.workspace.books.some((b) => b.name === 'Reels'));
  assert.equal(s.progress.lessons['m1-l1'].steps['m1-l1-s1'].passed, true);
  assert.equal(s.settings.theme, 'dark');
  assert.equal(s.settings.tempo, 120);
});

test('the first run creates the default tune book once; a later run does not recreate a deleted one', async () => {
  const store = memoryStore();
  const first = await boot({ store });
  assert.ok((await first.api.get_state()).workspace.books.length === 1);
  await first.api.book_delete(FIRST_BOOK);
  const again = await boot({ store });
  assert.equal((await again.api.get_state()).workspace.books.length, 0);
  assert.ok(store.data.get('trash'), 'the deleted book went to the trash, not nowhere');
});

test('deleting a tune moves its text to the trash and keeps the name free again', async () => {
  const store = memoryStore();
  const { api } = await boot({ store });
  await api.tune_save(null, 'X:1\nK:C\nC\n', 'Scale');
  await api.tune_delete('tunes/scale.abc');
  assert.equal((await api.tune_read('tunes/scale.abc')).ok, false);
  const trashed = [...store.data.get('trash').values()];
  assert.deepEqual(trashed, ['X:1\nK:C\nC\n']);
});

test('a refused write is reported as a failure and memory keeps the old state', async () => {
  const store = memoryStore();
  const { api } = await boot({ store });
  await api.tune_save(null, 'X:1\nK:C\nC\n', 'Safe');
  store.failWrites = true;
  const res = await api.book_save(FIRST_BOOK, 'X:1\nK:C\nC\n');
  assert.equal(res.ok, false);
  assert.equal(res.error, STORAGE_FULL);
  const progress = await api.progress_update('record_step', { step: 'm1-l1-s1', passed: true });
  assert.equal(progress.ok, false);
  assert.equal(progress.error, STORAGE_FULL);
  assert.equal((await api.progress_dismiss_notice()).ok, true);
  assert.equal((await api.tune_read('tunes/safe.abc')).text, 'X:1\nK:C\nC\n');
});

test('a corrupt progress document is set aside with a notice and a fresh one starts', async () => {
  const store = memoryStore(new Map([['progress', new Map([['doc', { schema_version: 9 }]])]]));
  const { api } = await boot({ store });
  const s = await api.get_state();
  assert.equal(s.progress.notice, DAMAGED_PROGRESS_NOTICE);
  assert.ok(store.data.get('progress').has('damaged'));
  assert.equal((await api.progress_dismiss_notice()).progress.notice, '');
});

test('usableProgress accepts the shape progress.py writes and nothing else', async () => {
  const { api } = await boot();
  const fresh = (await api.get_state()).progress;
  assert.equal(usableProgress(fresh), true);
  assert.equal(usableProgress({ schema_version: 1 }), false);
  assert.equal(usableProgress(null), false);
});

test('settings are saved in the browser and defaults are the desktop defaults', async () => {
  const settings = settingsStore();
  const { api } = await boot({ settings });
  const s = await api.get_state();
  assert.deepEqual(s.settings, { ...DEFAULT_SETTINGS });
  assert.equal((await api.settings_update({ theme: 'light', workspace_dir: 'C:/x' })).settings.workspace_dir, '');
  assert.equal(settings.read().theme, 'light');
});

test('a reset keeps a safety copy first, like the desktop', async () => {
  const store = memoryStore();
  const { api } = await boot({ store });
  await api.progress_update('record_step', { step: 'm1-l1-s1', passed: true });
  await api.progress_reset('all');
  assert.ok(store.data.get('progress').has('copy'));
});

test('the unsaved-work guard asks the browser before the page closes', async () => {
  const { api, win } = await boot();
  let prevented = false;
  const ev = { preventDefault() { prevented = true; }, returnValue: undefined };
  win.listeners.beforeunload(ev);
  assert.equal(prevented, false);
  await api.set_unsaved(true);
  win.listeners.beforeunload(ev);
  assert.equal(prevented, true);
  await api.set_unsaved(false);
});

test('book_append numbers the tune and backups are pruned to ten', async () => {
  const store = memoryStore();
  const { api } = await boot({ store });
  await api.book_save(FIRST_BOOK, 'X:1\nT:One\nK:C\nC\n');
  const appended = await api.book_append(FIRST_BOOK, 'K:D\nD\n');
  assert.equal(appended.x, 2);
  for (let i = 0; i < 12; i += 1) {
    assert.equal((await api.book_backup(FIRST_BOOK)).ok, true);
  }
  assert.equal(store.data.get('backups').size, 10);
  assert.equal((await api.book_list()).items.length, 1); // backups are kept out of the list, as on disk
});

// ---- import and export ---------------------------------------------------------------------------------

test('import_dialog passes the picker answer through, and a cancel stays a cancel', async () => {
  const picked = await boot({ dialogs: dialogsFake({ importFile: async () => ({ ok: true, name: 'a', text: 'X:1\n', warning: '' }) }) });
  assert.deepEqual(await picked.api.import_dialog(), { ok: true, name: 'a', text: 'X:1\n', warning: '' });
  const cancelled = await boot();
  assert.equal((await cancelled.api.import_dialog()).cancelled, true);
});

test('export_dialog returns the name it downloaded', async () => {
  const { api } = await boot();
  assert.deepEqual(await api.export_dialog('X:1\n', 'Reel'), { ok: true, name: 'Reel.abc' });
});

// ---- the assistant through the bridge ----------------------------------------------------------------

test('ai_status reports the browser assistant without any key', async () => {
  const { api } = await boot({ ai: aiFake() });
  const s = await api.ai_status();
  assert.equal(s.configured, false);
  assert.equal(s.source, 'none');
});

test('ai_generate refuses until the learner accepts the notice', async () => {
  const { api } = await boot();
  const res = await api.ai_generate('Write a jig');
  assert.equal(res.kind, 'consent');
});

test('log_client_error receives a validated code only', async () => {
  const seen = [];
  const { api } = await boot({ env: { logger: { error: (m) => seen.push(m) } } });
  assert.equal((await api.log_client_error('lesson.load_failed')).ok, true);
  assert.deepEqual(seen, ['[music-abc] lesson.load_failed']);
  assert.equal((await api.log_client_error('free text from a learner')).ok, false);
});

// ---- files ---------------------------------------------------------------------------------------------

test('the file picker and download use the browser objects and the export name rules', async () => {
  const { createFileDialogs, decodeAbc, NOT_UTF8_WARNING } = await import('../../src/music_abc/assets/js/web/files.js');
  const utf8 = decodeAbc(new TextEncoder().encode('\uFEFFX:1\r\nK:C\r\nC\r\n'));
  assert.equal(utf8.text, 'X:1\nK:C\nC\n');
  assert.equal(utf8.warning, '');
  const legacy = decodeAbc(Uint8Array.from([0x54, 0x3a, 0xe9, 0x0a])); // "T:é" in Windows-1252
  assert.equal(legacy.text, 'T:é\n');
  assert.equal(legacy.warning, NOT_UTF8_WARNING);
  assert.match(decodeAbc(new Uint8Array(20 * 1024 * 1024 + 1)).error, /too large/);

  const made = [];
  const doc = {
    body: { append(el) { made.push(['append', el.download]); }, },
    createElement: () => { const el = { click() { made.push(['click', this.download, this.href]); }, remove() { made.push(['remove']); } }; return el; },
  };
  const urls = { createObjectURL: (b) => { made.push(['blob', b.type]); return 'blob:x'; }, revokeObjectURL: (u) => made.push(['revoke', u]) };
  const dialogs = createFileDialogs({ document: doc, URLClass: urls, schedule: (fn) => fn() });
  assert.equal(dialogs.canReveal, false);
  assert.deepEqual(await dialogs.exportFile('X:1\n', 'My reel'), { ok: true, name: 'My reel.abc' });
  assert.deepEqual(await dialogs.exportFile('X:1\n', 'Tune.abc'), { ok: true, name: 'Tune.abc' });
  assert.ok(made.some((m) => m[0] === 'blob' && m[1] === 'text/plain;charset=utf-8'));
  assert.ok(made.some((m) => m[0] === 'revoke'));
});
