import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createMockApi } from '../../src/music_abc/assets/js/bridge-mock.js';
import { call } from '../../src/music_abc/assets/js/bridge.js';

const methods = JSON.parse(fs.readFileSync(new URL('./fixtures/api-methods.json', import.meta.url), 'utf8'));

test('the fixture is sorted and has no duplicates', () => {
  assert.deepEqual(methods, [...new Set(methods)].sort());
});

test('mock method set equals the Python public method list', () => {
  assert.deepEqual(Object.keys(createMockApi()).sort(), methods);
});

test('every method returns an ok-shaped result', async () => {
  const samples = {
    progress_update: ['record_step', { step: 'm1-l1-s1', passed: true }], progress_reset: ['all'],
    tune_read: ['tunes/untitled.abc'], tune_save: [null, 'X:1\nK:C\nC\n', 'My tune'], tune_delete: ['tunes/untitled.abc'],
    book_read: ['books/sample-book.abc'], book_save: ['books/sample-book.abc', 'X:1\nK:C\nC\n'],
    book_append: ['books/sample-book.abc', 'K:C\nD\n'], book_create: ['Reels'], book_backup: ['books/sample-book.abc'], book_delete: ['books/sample-book.abc'],
    export_dialog: ['X:1', 'tune'], settings_update: [{ theme: 'dark' }], reveal: ['books/sample-book.abc'],
    log_client_error: ['lesson.load_failed'], set_unsaved: [true],
    ai_set_key: ['sk-test-key'], ai_generate: ['Write a tune'], video_source: ['m1'],
  };
  for (const m of methods) {
    const api = createMockApi('?ai=1'); // fresh state per method
    if (m === 'ai_generate') await api.settings_update({ ai_consent: true });
    const res = await call(api, m, ...(samples[m] || []));
    assert.equal(typeof res.ok, 'boolean', m);
    assert.equal(res.ok, true, `${m}: ${res.error}`);
  }
});

test('get_state has the documented shape', async () => {
  const s = await createMockApi('?mock=1&theme=dark').get_state();
  assert.equal(s.ok, true);
  for (const k of ['version', 'settings', 'settings_read_only', 'progress', 'workspace', 'offline_sound', 'content_hash', 'preview']) {
    assert.ok(k in s, k);
  }
  assert.equal(s.settings.theme, 'dark');
  assert.deepEqual(Object.keys(s.workspace).sort(), ['books', 'tunes']);
  assert.ok('notice' in s.progress && 'read_only' in s.progress);
});

test('bad input returns {ok:false,error} and never throws', async () => {
  const api = createMockApi();
  for (const [m, args] of [['tune_read', ['books/x.abc']], ['tune_read', [5]], ['book_save', ['tunes/x.abc', 'a']],
    ['tune_save', [null, 5]], ['progress_update', ['nope', {}]], ['progress_reset', [5]], ['log_client_error', ['has spaces']], ['set_unsaved', ['yes']], ['set_unsaved', [1]],
    ['book_backup', ['tunes/untitled.abc']], ['book_backup', [5]], ['book_delete', ['tunes/untitled.abc']], ['book_delete', ['books/missing.abc']], ['book_backup', ['books/missing.abc']], ['book_backup', ['books/' + 'a'.repeat(400) + '.abc']]]) {
    const res = await api[m](...args);
    assert.equal(res.ok, false, m);
    assert.equal(typeof res.error, 'string');
  }
});

test('save, append and delete behave like the real workspace', async () => {
  const api = createMockApi();
  const { id } = await api.tune_save(null, 'X:1\nK:C\nC\n', 'Hello World');
  assert.equal(id, 'tunes/Hello World.abc');
  assert.equal((await api.tune_save(null, 'x', 'Hello World')).id, 'tunes/Hello World (2).abc');
  const { id: book } = await api.book_create('Reels');
  await api.book_append(book, 'T:A\nK:C\nC\n');
  const second = await api.book_append(book, 'X:9\nT:B\nK:C\nD\n');
  assert.equal(second.x, 2);
  assert.match((await api.book_read(book)).text, /X:2\nT:B/);
  const multi = await api.book_append(book, 'X:1\nT:C\nK:C\nE\n\nX:1\nT:D\nK:C\nF\n');
  assert.equal(multi.x, 3);
  assert.deepEqual((await api.book_read(book)).text.match(/^X:\d+$/gm), ['X:1', 'X:2', 'X:3', 'X:4']);
  await api.tune_delete(id);
  assert.equal((await api.tune_read(id)).ok, false);
});

test('book_append keeps header lines, recognises a BOM and numbers an untitled tune (as workspace.py)', async () => {
  const api = createMockApi();
  const { id: book } = await api.book_create('Mix');
  await api.book_append(book, '% by AI\nX:1\nT:a\nK:C\nC|]\n');
  assert.equal((await api.book_read(book)).text, '% by AI\nX:1\nT:a\nK:C\nC|]\n');
  await api.book_append(book, '%abc-2.1\n\nX:5\nT:b\nK:C\nD|]\n');
  assert.ok((await api.book_read(book)).text.endsWith('C|]\n\n%abc-2.1\n\nX:2\nT:b\nK:C\nD|]\n'));
  const r = await api.book_append(book, '﻿T:lost\nK:C\nE|]\n\nX:9\nT:c\nK:C\nF|]\n');
  assert.equal(r.x, 3);
  assert.ok((await api.book_read(book)).text.endsWith('\n\nX:3\nT:lost\nK:C\nE|]\n\nX:4\nT:c\nK:C\nF|]\n'));
});

test('call() turns a throwing or malformed bridge into a failed result', async () => {
  assert.equal((await call({ a() { throw new Error('x'); } }, 'a')).ok, false);
  assert.equal((await call({ a: async () => 5 }, 'a')).ok, false);
});

test('book_backup returns a name, never lists the copy and keeps only the newest ones', async () => {
  const api = createMockApi();
  const first = await api.book_backup('books/sample-book.abc');
  assert.match(first.backup, /^sample-book\.\d{8}-\d{6}\.abc\.bak$/);
  const second = await api.book_backup('books/sample-book.abc');
  assert.notEqual(second.backup, first.backup);
  assert.deepEqual((await api.book_list()).items.map((i) => i.id), ['books/sample-book.abc']);
  for (let i = 0; i < 15; i += 1) assert.equal((await api.book_backup('books/sample-book.abc')).ok, true);
});

test('backupfail=1 and bookwritefail=1 make those calls fail without touching the book', async () => {
  const api = createMockApi('?backupfail=1&bookwritefail=1');
  const before = (await api.book_read('books/sample-book.abc')).text;
  assert.equal((await api.book_backup('books/sample-book.abc')).ok, false);
  const res = await api.book_save('books/sample-book.abc', 'X:1\nK:C\nC|\n');
  assert.equal(res.ok, false);
  assert.equal((await api.book_read('books/sample-book.abc')).text, before);
});
