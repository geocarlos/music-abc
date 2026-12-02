// The dev fixture course for the `book` widget (tests/js/fixtures/content-book) builds and lints clean, and the manager's
// operations (planOp over validators/book.js) lead the starts to a pass of the runtime grader (gradeBook) - the manager and
// the grader share book.js, so what the manager produces is what the grader accepts.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compileContent, readSource } from '../../tools/lib/compile.mjs';
import { loadAbcjs } from './helpers/load-abcjs.js';
import { createEngine } from '../../src/music_abc/assets/js/validators/index.js';
import { gradeBook } from '../../src/music_abc/assets/js/validators/grade-book.js';
import { planOp } from '../../src/music_abc/assets/js/tools/tunebook-model.js';
import { parseBook } from '../../src/music_abc/assets/js/validators/book.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const assets = path.join(here, '..', '..', 'src', 'music_abc', 'assets');
const instruments = JSON.parse(fs.readFileSync(path.join(assets, 'instruments.json'), 'utf8'));
const strings = JSON.parse(fs.readFileSync(path.join(assets, 'strings', 'en.json'), 'utf8'));
const engine = createEngine(loadAbcjs(), { strings, settings: { instruments } });

const result = compileContent(readSource(path.join(here, 'fixtures', 'content-book')), { instruments });
const steps = [...result.outputs].filter(([k]) => k.startsWith('lessons/')).flatMap(([, v]) => JSON.parse(v).blocks.filter((b) => b.kind === 'exercise').map((b) => b.spec));
const fixtureText = result.outputs.get('tunebooks/messy-set.abc');
const startOf = (spec) => (spec.file ? fixtureText : spec.startingAbc);
const grade = (spec, text) => gradeBook(engine, spec, text, { strings });
const step = (id) => steps.find((s) => s.id === id);

test('the book fixture course builds and lints clean', () => {
  assert.equal(result.ok, true, result.errors.map((e) => e.message).join('\n'));
  assert.equal(result.errors.length, 0);
  assert.deepEqual(steps.map((s) => s.type), ['book', 'book']);
  assert.ok(fixtureText && !/lint-expect/.test(fixtureText), 'the directive is stripped from the compiled file');
});

test('the compiled fixture file is a three-tune book with a repeated X:', () => {
  const tunes = parseBook(fixtureText).tunes;
  assert.deepEqual(tunes.map((t) => t.title), ['River Jig', 'Lantern Waltz', 'Morning Steps']);
  assert.deepEqual(tunes.map((t) => t.x), ['1', '1', '3']);
});

test('step 1: the start fails with a row for every tune; reorder then renumber with the manager passes', () => {
  const spec = step('m1-l1-s1');
  const start = grade(spec, startOf(spec));
  assert.equal(start.passed, false);
  assert.equal(start.tunes.length, 3);
  assert.deepEqual(start.tunes.map((t) => t.ok), [true, false, true]); // the second tune repeats X:1
  assert.ok(start.tunes[1].messages.join(' ').includes('X:1'));
  assert.equal(start.items.length, 4);

  const sorted = planOp(startOf(spec), { type: 'order', order: [1, 2, 0] }); // Lantern, Morning, River
  const numbered = planOp(sorted.text, { type: 'renumber' });
  const done = grade(spec, numbered.text);
  assert.equal(done.passed, true, JSON.stringify(done.items));
  assert.deepEqual(done.tunes.map((t) => t.ok), [true, true, true]);
  assert.deepEqual(done.fileMessages, []);
  // renumbering alone is not enough: the order is still wrong
  const only = grade(spec, planOp(startOf(spec), { type: 'renumber' }).text);
  assert.equal(only.passed, false);
  assert.deepEqual(only.items.map((i) => i.ok), [true, true, true, false]);
});

test('step 1: deleting a tune fails the tune count and says so for the whole file', () => {
  const spec = step('m1-l1-s1');
  const fewer = planOp(planOp(startOf(spec), { type: 'renumber' }).text, { type: 'delete', index: 0 });
  const g = grade(spec, fewer.text);
  assert.equal(g.passed, false);
  assert.ok(g.fileMessages.length >= 1);
});

test('step 2: a rename that fixes the order passes, one that does not fails', () => {
  const spec = step('m1-l1-s2');
  assert.equal(grade(spec, startOf(spec)).passed, false);
  const renamed = planOp(startOf(spec), { type: 'rename', index: 0, title: 'Aardvark Dance' });
  assert.equal(grade(spec, renamed.text).passed, true);
  assert.equal(grade(spec, planOp(startOf(spec), { type: 'rename', index: 0, title: 'Zoo Dance' }).text).passed, false);
});

test('a book that is not ABC at all gives an empty table and a file-level message, not a crash', () => {
  const spec = step('m1-l1-s1');
  const g = grade(spec, 'hello');
  assert.equal(g.passed, false);
  assert.deepEqual(g.tunes, []);
  assert.ok(g.fileMessages.length >= 1);
});
