import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  NEW_TUNE_TEXT, booksOf, createDoc, exportName, mayContinue, needsPrompt, suggestedName, titleOf, tuneCount, tunesOf,
} from '../../src/music_abc/assets/js/tools/sandbox-model.js';
import { SHEET_NAME, candidateNames, moduleNumberOf, sheetLabel } from '../../src/music_abc/assets/js/tools/cheatsheet-model.js';
import { setStrings, t } from '../../src/music_abc/assets/js/core/i18n.js';

test('the title is the first T: line, trimmed, without a trailing comment', () => {
  assert.equal(titleOf('X:1\nT:  My Tune  \nT:Second\nK:C\nC|'), 'My Tune');
  assert.equal(titleOf('X:1\nT:Reel %draft\nK:C\n'), 'Reel');
  assert.equal(titleOf('X:1\r\nT:CRLF tune\r\nK:C\r\n'), 'CRLF tune');
  assert.equal(titleOf('X:1\nK:C\nC|\n'), '');
  assert.equal(titleOf('  T:indented is not a header\n'), '');
  assert.equal(titleOf(''), '');
  assert.equal(titleOf(undefined), '');
});

test('suggested name: the title, else the fallback', () => {
  assert.equal(suggestedName('X:1\nT:Waltz in D\nK:D\n'), 'Waltz in D');
  assert.equal(suggestedName('X:1\nK:D\n'), 'Untitled');
  assert.equal(suggestedName('X:1\nK:D\n', 'Mine'), 'Mine');
  assert.equal(suggestedName('X:1\nT:\nK:D\n'), 'Untitled');
});

test('tuneCount counts X: lines', () => {
  assert.equal(tuneCount(NEW_TUNE_TEXT), 1);
  assert.equal(tuneCount('X:1\nK:C\nC|\n\nX:2\nK:G\nG|\n'), 2);
  assert.equal(tuneCount('%abc\n'), 0);
});

test('a new document is clean; editing makes it dirty; editing back makes it clean again', () => {
  const doc = createDoc({ text: 'X:1\nK:C\nC|\n' });
  assert.equal(doc.dirty, false);
  assert.equal(doc.id, null);
  assert.equal(doc.edit('X:1\nK:C\nCD|\n'), true); // the dirty state changed
  assert.equal(doc.dirty, true);
  assert.equal(doc.edit('X:1\nK:C\nCDE|\n'), false); // still dirty: no change reported
  assert.equal(doc.edit('X:1\nK:C\nC|\n'), true);
  assert.equal(doc.dirty, false);
});

test('line endings do not make a document dirty', () => {
  const doc = createDoc({ id: 'tunes/a.abc', text: 'X:1\r\nK:C\r\nC|\r\n' });
  assert.equal(doc.dirty, false);
  doc.edit('X:1\nK:C\nC|\n');
  assert.equal(doc.dirty, false);
});

test('markSaved records the id and the saved text; text typed while saving stays dirty', () => {
  const doc = createDoc({ text: 'a' });
  doc.edit('ab');
  assert.equal(doc.markSaved('tunes/x.abc', 'ab'), true);
  assert.equal(doc.id, 'tunes/x.abc');
  assert.equal(doc.dirty, false);
  doc.edit('abc');
  assert.equal(doc.markSaved('tunes/x.abc', 'ab'), false); // saved 'ab' while the text moved on to 'abc'
  assert.equal(doc.dirty, true);
});

test('load replaces the document and reports a change of dirty state', () => {
  const doc = createDoc({ text: 'a' });
  doc.edit('b');
  assert.equal(doc.load('tunes/y.abc', 'loaded'), true);
  assert.equal(doc.dirty, false);
  assert.equal(doc.text, 'loaded');
  assert.equal(doc.id, 'tunes/y.abc');
  assert.equal(doc.load(null, NEW_TUNE_TEXT), false);
});

test('needsPrompt and mayContinue implement the leave rules', () => {
  const doc = createDoc({ text: 'a' });
  assert.equal(needsPrompt(doc), false);
  doc.edit('b');
  assert.equal(needsPrompt(doc), true);
  assert.equal(mayContinue('discard'), true);
  assert.equal(mayContinue('stay'), false);
  assert.equal(mayContinue('save', true), true);
  assert.equal(mayContinue('save', false), false); // a failed save never loses the text
  assert.equal(mayContinue('save'), false);
  assert.equal(mayContinue('save', true, true), false); // typed while saving: not safe to drop
  assert.equal(mayContinue('anything else', true), false);
});

test('tunesOf and booksOf split a workspace list and tolerate junk', () => {
  const items = [{ id: 'tunes/a.abc', name: 'a', kind: 'tune' }, { id: 'books/b.abc', name: 'b', kind: 'book' }, null];
  assert.deepEqual(tunesOf(items).map((i) => i.id), ['tunes/a.abc']);
  assert.deepEqual(booksOf(items).map((i) => i.id), ['books/b.abc']);
  assert.deepEqual(tunesOf(undefined), []);
});

test('export name: title, else the saved name, else untitled', () => {
  assert.equal(exportName('T:Jig\nK:C\n', 'tunes/old.abc'), 'Jig.abc');
  assert.equal(exportName('K:C\n', 'tunes/old.abc'), 'old.abc');
  assert.equal(exportName('K:C\n', null), 'untitled.abc');
});

test('cheat sheet names: candidates, module numbers and labels', () => {
  assert.deepEqual(candidateNames('m2'), ['m2', 'm02']);
  assert.deepEqual(candidateNames('m10'), ['m10']);
  assert.deepEqual(candidateNames('x'), []);
  assert.equal(moduleNumberOf('m02'), 2);
  assert.equal(moduleNumberOf('m2'), 2);
  assert.equal(moduleNumberOf('extras'), null);
  const modules = [{ id: 'm2', title: 'Pitch' }];
  const word = (n, title) => `Module ${n}: ${title}`;
  assert.equal(sheetLabel('m02', modules, word), 'Module 2: Pitch');
  assert.equal(sheetLabel('extras', modules, word), 'extras');
  assert.equal(sheetLabel('m3', modules, word), 'm3');
  assert.ok(SHEET_NAME.test('m02') && !SHEET_NAME.test('M2') && !SHEET_NAME.test('a/b'));
});

test('every sandbox, cheatsheet, toast and dialog string used by the tools exists in en.json', () => {
  const root = new URL('../../src/music_abc/assets/', import.meta.url);
  setStrings(JSON.parse(fs.readFileSync(new URL('strings/en.json', root), 'utf8')));
  const files = ['js/tools/sandbox.js', 'js/tools/cheatsheet.js', 'js/components/toast.js', 'js/components/dialog.js', 'js/shell/views.js', 'js/shell/app.js'];
  const keys = new Set();
  for (const f of files) {
    for (const m of fs.readFileSync(new URL(f, root), 'utf8').matchAll(/\bt\('((?:sandbox|cheatsheet|toast|dialog)\.[\w.]+)'/g)) keys.add(m[1]);
  }
  assert.ok(keys.size >= 30, String(keys.size));
  for (const k of keys) assert.notEqual(t(k, { name: 'x', n: 1, title: 'x' }), k, `missing string ${k}`);
});

test('no file drag-and-drop handling in the tools or the shell', () => {
  const root = new URL('../../src/music_abc/assets/js/', import.meta.url);
  for (const dir of ['tools', 'shell']) {
    for (const f of fs.readdirSync(new URL(`${dir}/`, root))) {
      const text = fs.readFileSync(new URL(`${dir}/${f}`, root), 'utf8');
      assert.ok(!/dragover|ondrop|'drop'|"drop"/.test(text), `${dir}/${f}`);
    }
  }
});
