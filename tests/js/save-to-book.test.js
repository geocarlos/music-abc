// `write` with `saveTo: book` (task 27): the helper behind the "Save to My Tune Book" button, against the mock bridge.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createMockApi } from '../../src/music_abc/assets/js/bridge-mock.js';
import { saveToBook, DEFAULT_BOOK_ID } from '../../src/music_abc/assets/js/exercises/save-to-book.js';

const TUNE = 'X:1\nT:My First Tune\nM:4/4\nL:1/4\nK:C\nC D E G | A G E C | D F A F | E D C2 |]\n';

test('the tune is appended to the default book with the next free X: number', async () => {
  const api = createMockApi();
  const first = await saveToBook(api, TUNE);
  assert.equal(first.ok, true, first.error);
  assert.equal(first.id, DEFAULT_BOOK_ID);
  const second = await saveToBook(api, TUNE);
  assert.equal(second.x, first.x + 1);
  const text = (await api.book_read(DEFAULT_BOOK_ID)).text;
  assert.match(text, new RegExp(`^X:${first.x}\nT:My First Tune`, 'm'));
  assert.equal(text.match(/^T:My First Tune$/gm).length, 2);
});

test('a missing default book is created first', async () => {
  const api = createMockApi();
  const calls = [];
  const fake = {
    book_list: async () => ({ ok: true, items: [] }),
    book_create: async (name) => { calls.push(['create', name]); return { ok: true, id: 'books/My Tune Book.abc' }; },
    book_append: async (id, abc) => { calls.push(['append', id]); return { ok: true, id, x: 1 }; },
  };
  const res = await saveToBook(fake, TUNE);
  assert.deepEqual(res, { ok: true, id: 'books/My Tune Book.abc', x: 1 });
  assert.deepEqual(calls, [['create', 'My Tune Book'], ['append', 'books/My Tune Book.abc']]);
  assert.equal((await saveToBook(api, TUNE)).ok, true);
});

test('failures come back as {ok: false, error}, never as exceptions', async () => {
  assert.deepEqual(await saveToBook({ book_list: async () => ({ ok: false, error: 'no list' }) }, TUNE), { ok: false, error: 'no list' });
  const noCreate = { book_list: async () => ({ ok: true, items: [] }), book_create: async () => ({ ok: false, error: 'no create' }) };
  assert.deepEqual(await saveToBook(noCreate, TUNE), { ok: false, error: 'no create' });
  const noAppend = { book_list: async () => ({ ok: true, items: [{ id: DEFAULT_BOOK_ID }] }), book_append: async () => ({ ok: false, error: 'no tune' }) };
  assert.deepEqual(await saveToBook(noAppend, TUNE), { ok: false, error: 'no tune' });
  assert.equal((await saveToBook({ book_list: async () => { throw new Error('x'); } }, TUNE)).ok, false);
  assert.equal((await saveToBook(createMockApi(), '')).ok, false, 'an empty tune is refused by the bridge');
});

test('the mock bridge is not read-only for books: ?readonly=1 only locks settings and progress', async () => {
  const res = await saveToBook(createMockApi('?mock=1&readonly=1'), TUNE);
  assert.equal(res.ok, true, res.error);
});
