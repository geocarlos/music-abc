// The UI-model glue over validators/book.js: plans are pure ("preview"), writes are separate and ordered (backup before
// write), a failed backup writes nothing, and a queue does nothing once the view is gone.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  planOp, rowsOf, rowText, previewOf, strayLines, mergeNotes, needsBackupOnSave, bookIo, commitWrite, commitSplit,
  createQueue, requestBook, takeRequestedBook, tuneText, splitName, BULK_TYPES,
} from '../../src/music_abc/assets/js/tools/tunebook-model.js';
import { parseBook, renumber, reorder } from '../../src/music_abc/assets/js/validators/book.js';

const dir = new URL('./fixtures/books/', import.meta.url);
const fixture = (n) => fs.readFileSync(new URL(n, dir), 'utf8').replace(/\r\n?/g, '\n');
const clean = fixture('clean.abc');
const messy = fixture('messy-four.abc');
const xs = (text) => parseBook(text).tunes.map((t) => t.x);
const titles = (text) => parseBook(text).tunes.map((t) => t.title);

test('rows: one per tune, with the fields people look for and a flag for a repeated X:', () => {
  const rows = rowsOf(messy);
  assert.deepEqual(rows.map((r) => r.title), ['Morning Steps', 'Lantern Waltz', 'River Jig', 'Night Bell']);
  assert.deepEqual(rows.map((r) => r.dupX), [false, true, true, false]);
  assert.equal(rows[1].key, 'G');
  assert.equal(rowText(rows[0]), '1. Morning Steps (C, 4/4)');
  assert.equal(rowText({ x: null, title: '', key: '', meter: '' }), '?. (untitled)');
  assert.deepEqual(rowsOf(''), []);
});

test('plans are pure: planning writes nothing and the result is what validators/book.js produces', () => {
  const before = clean;
  assert.equal(planOp(before, { type: 'order', order: [2, 0, 1] }).text, reorder(before, [2, 0, 1]));
  assert.equal(planOp(before, { type: 'renumber' }).text, renumber(before));
  assert.equal(before, clean);
});

test('light operations: reorder, rename, duplicate, delete; bulk flags follow BULK_TYPES', () => {
  const r = planOp(clean, { type: 'order', order: [2, 0, 1] });
  assert.equal(r.ok, true);
  assert.equal(r.bulk, false);
  assert.deepEqual(titles(r.text), ['River Jig', 'Morning Steps', 'Lantern Waltz']);
  assert.deepEqual(titles(planOp(clean, { type: 'rename', index: 1, title: 'Waltz One' }).text), ['Morning Steps', 'Waltz One', 'River Jig']);
  const dup = planOp(clean, { type: 'duplicate', index: 0 });
  assert.deepEqual(xs(dup.text), ['1', '4', '2', '3']);
  assert.deepEqual(titles(planOp(clean, { type: 'delete', index: 0 }).text), ['Lantern Waltz', 'River Jig']);
  for (const type of ['renumber', 'merge', 'split', 'clean']) assert.ok(BULK_TYPES.includes(type));
  for (const type of ['order', 'rename', 'duplicate', 'delete', 'index']) assert.ok(!BULK_TYPES.includes(type));
});

test('renumber rewrites only the X: lines and lists what changed', () => {
  const plan = planOp(messy, { type: 'renumber' });
  assert.equal(plan.bulk, true);
  assert.deepEqual(xs(plan.text), ['1', '2', '3', '4']);
  assert.deepEqual(plan.renumbered.map((c) => [c.title, c.from, c.to]), [['River Jig', '2', '3']]);
  const bodies = (text) => parseBook(text).tunes.map((t) => t.text.replace(/^X:.*\n/, ''));
  assert.deepEqual(bodies(plan.text), bodies(messy));
  assert.equal(planOp(plan.text, { type: 'renumber' }).changed, false);
});

test('bad input is a plan with an error, never a throw', () => {
  assert.equal(planOp(clean, { type: 'delete', index: 9 }).ok, false);
  assert.equal(planOp(clean, { type: 'order', order: [0, 0, 1] }).ok, false);
  assert.equal(planOp(clean, { type: 'rename', index: 0, title: '   ' }).ok, false);
  assert.equal(planOp(clean, { type: 'split', index: 5 }).ok, false);
  assert.equal(planOp(clean, { type: 'nope' }).ok, false);
  assert.equal(planOp(clean, { type: 'merge', others: [] }).ok, false);
  assert.equal(planOp(clean, { type: 'merge', others: [{ name: 'empty', text: '% nothing\n' }] }).ok, false);
});

test('merge: always renumbered, header scope and line endings are called out', () => {
  const other = { name: 'Other', text: '%%MIDI program 24\n\nX:1\nT:Extra\nM:4/4\nL:1/4\nK:C\nC D E F |]\n', newline: '\r\n' };
  const plan = planOp(clean, { type: 'merge', others: [other], newline: '\n' });
  assert.equal(plan.ok, true);
  assert.deepEqual(xs(plan.text), ['1', '2', '3', '4']);
  assert.deepEqual(plan.notes.map((n) => n.key), ['mergeHeaders', 'mergeEol', 'mergeRenumbered']);
  assert.equal(plan.notes[0].params.names, 'Other');
  assert.ok(plan.text.includes('%%MIDI program 24'));
  // no clash at all: still renumbered (the checkpoint rule is "renumber after merge")
  const apart = planOp('X:5\nT:A\nK:C\nC|\n', { type: 'merge', others: [{ name: 'B', text: 'X:9\nT:B\nK:C\nD|\n', newline: '\n' }], newline: '\n' });
  assert.deepEqual(xs(apart.text), ['1', '2']);
  assert.deepEqual(apart.notes.map((n) => n.key), ['mergeRenumbered']);
  assert.deepEqual(mergeNotes(clean, [{ name: 'Same', text: clean, newline: '\n' }], { newline: '\n' }), []);
});

test('stray comment blocks between tunes: counted and announced where an operation drops them', () => {
  const stray = 'X:1\nT:A\nK:C\nC|\n\n% a note that belongs to no tune\n\nX:2\nT:B\nK:C\nD|\n';
  assert.equal(strayLines(stray), 1);
  assert.equal(strayLines(clean), 0);
  assert.deepEqual(planOp(stray, { type: 'clean' }).notes.map((n) => n.key), ['strayDropped']);
  assert.deepEqual(planOp(stray, { type: 'delete', index: 0 }).notes.map((n) => n.key), ['strayDropped']);
  assert.deepEqual(planOp(stray, { type: 'delete', index: 1 }).notes, []);
  assert.deepEqual(planOp(stray, { type: 'order', order: [1, 0] }).notes, []);
});

test('split plans one new file with the header, never changing the book', () => {
  const plan = planOp(clean, { type: 'split', index: 1, bookName: 'Practice' });
  assert.equal(plan.ok, true);
  assert.equal(plan.bulk, true);
  assert.equal(plan.changed, false);
  assert.equal(plan.text, clean);
  assert.equal(plan.files.length, 1);
  assert.equal(plan.files[0].name, 'Lantern Waltz');
  assert.equal(plan.files[0].text, tuneText(clean, 1));
  assert.equal(xs(plan.files[0].text).length, 1);
  assert.ok(plan.files[0].text.startsWith('%abc-2.1'));
  assert.equal(planOp(clean, { type: 'split', index: 0, name: '  Mine  ' }).files[0].name, 'Mine');
  assert.equal(splitName('Practice', { index: 2, title: '' }), 'Practice tune 3');
});

test('preview shows what a plan changes; every save that changes the file needs a backup', () => {
  const plan = planOp(messy, { type: 'renumber' });
  const pv = previewOf(messy, plan.text);
  assert.deepEqual([pv.added, pv.removed, pv.changed], [1, 1, true]);
  assert.equal(previewOf(clean, clean).changed, false);
  assert.equal(needsBackupOnSave(clean, planOp(clean, { type: 'delete', index: 1 }).text), true);
  assert.equal(needsBackupOnSave(clean, planOp(clean, { type: 'order', order: [1, 0, 2] }).text), true);
  assert.equal(needsBackupOnSave(clean, planOp(clean, { type: 'duplicate', index: 0 }).text), true);
  // a file-level text edit that wipes a tune body keeps the tune count and still needs one
  assert.equal(needsBackupOnSave(clean, clean.replace('C D E F | G A B c | c B A G | F E D C |]', 'z|]')), true);
  assert.equal(needsBackupOnSave(clean, clean), false);
  assert.equal(needsBackupOnSave('a\nb', 'a\r\nb'), false);
});

// ---- writing ---------------------------------------------------------------------------------------------

function fakeIo(over = {}) {
  const calls = [];
  return {
    calls,
    backup: async (id) => { calls.push(['backup', id]); return { ok: true, backup: 'b.20260101-120000.abc.bak' }; },
    save: async (id, text) => { calls.push(['save', id, text]); return { ok: true, id }; },
    create: async (name) => { calls.push(['create', name]); return { ok: true, id: `books/${name}.abc` }; },
    ...over,
  };
}

test('backup comes before the write, and the write sends the planned text', async () => {
  const io = fakeIo();
  const plan = planOp(messy, { type: 'renumber' });
  assert.deepEqual(io.calls, []); // planning and previewing touched nothing
  const res = await commitWrite(io, { id: 'books/m.abc', text: plan.text, backup: true });
  assert.deepEqual(res, { ok: true, backup: 'b.20260101-120000.abc.bak' });
  assert.deepEqual(io.calls.map((c) => c[0]), ['backup', 'save']);
  assert.equal(io.calls[1][2], plan.text);
});

test('a failed backup stops everything: nothing is written', async () => {
  const io = fakeIo({ backup: async () => ({ ok: false, error: 'disk full' }) });
  const res = await commitWrite(io, { id: 'books/m.abc', text: 'X:1\nK:C\nC|\n', backup: true });
  assert.deepEqual(res, { ok: false, stage: 'backup', error: 'disk full' });
  assert.deepEqual(io.calls, []);
});

test('a failed write is reported with its stage and the backup name; no backup is asked for when not needed', async () => {
  const io = fakeIo({ save: async () => ({ ok: false, error: 'locked' }) });
  const res = await commitWrite(io, { id: 'books/m.abc', text: 'x', backup: true });
  assert.deepEqual(res, { ok: false, stage: 'write', error: 'locked', backup: 'b.20260101-120000.abc.bak' });
  const io2 = fakeIo();
  await commitWrite(io2, { id: 'books/m.abc', text: 'x', backup: false });
  assert.deepEqual(io2.calls.map((c) => c[0]), ['save']);
});

test('split: backup first, then one new book per file; the source is never saved', async () => {
  const io = fakeIo();
  const res = await commitSplit(io, { id: 'books/m.abc', files: [{ name: 'One', text: 'a' }, { name: 'Two', text: 'b' }] });
  assert.deepEqual(res, { ok: true, ids: ['books/One.abc', 'books/Two.abc'], backup: 'b.20260101-120000.abc.bak' });
  assert.deepEqual(io.calls.map((c) => c[0]), ['backup', 'create', 'save', 'create', 'save']);
  assert.ok(io.calls.filter((c) => c[0] === 'save').every((c) => c[1] !== 'books/m.abc'));
});

test('split: a failed backup creates nothing; a failed create reports what already exists', async () => {
  const noBackup = fakeIo({ backup: async () => ({ ok: false, error: 'no space' }) });
  assert.deepEqual(await commitSplit(noBackup, { id: 'books/m.abc', files: [{ name: 'One', text: 'a' }] }), { ok: false, stage: 'backup', error: 'no space', ids: [] });
  assert.deepEqual(noBackup.calls, []);
  let n = 0;
  const io = fakeIo({ create: async (name) => (n++ ? { ok: false, error: 'name taken' } : { ok: true, id: `books/${name}.abc` }) });
  const res = await commitSplit(io, { id: 'books/m.abc', files: [{ name: 'One', text: 'a' }, { name: 'Two', text: 'b' }] });
  assert.deepEqual([res.ok, res.stage, res.ids], [false, 'create', ['books/One.abc']]);
});

test('bookIo forwards to the bridge methods with ids only', async () => {
  const seen = [];
  const io = bookIo({ marker: 1 }, async (api, method, ...args) => { seen.push([api.marker, method, ...args]); return { ok: true }; });
  await io.list(); await io.read('books/a.abc'); await io.save('books/a.abc', 'x'); await io.create('N'); await io.backup('books/a.abc'); await io.remove('books/a.abc');
  assert.deepEqual(seen.map((s) => s[1]), ['book_list', 'book_read', 'book_save', 'book_create', 'book_backup', 'book_delete']);
  assert.deepEqual(seen[4], [1, 'book_backup', 'books/a.abc']);
});

test('the queue runs actions in order and does nothing once the view is gone', async () => {
  let alive = true;
  const q = createQueue(() => alive);
  const order = [];
  const a = q.run(async () => { order.push('a'); await new Promise((r) => setTimeout(r, 10)); alive = false; return 'a'; });
  const b = q.run(async () => { order.push('b'); return 'b'; }); // queued before the learner left
  assert.equal(await a, 'a');
  assert.equal(await b, false);
  assert.deepEqual(order, ['a']);
  const failing = createQueue(() => true);
  const origError = console.error; console.error = () => {};
  try {
    assert.equal(await failing.run(() => { throw new Error('x'); }), false);
    assert.equal(await failing.run(() => 'still works'), 'still works');
  } finally { console.error = origError; }
});

test('the sandbox library can ask the manager to open a book, once', () => {
  requestBook('books/a.abc');
  assert.equal(takeRequestedBook(), 'books/a.abc');
  assert.equal(takeRequestedBook(), null);
  requestBook(5);
  assert.equal(takeRequestedBook(), null);
});
