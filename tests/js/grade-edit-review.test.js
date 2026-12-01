import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadAbcjs } from './helpers/load-abcjs.js';
import { createEngine } from '../../src/music_abc/assets/js/validators/index.js';
import { gradeFix, gradeFill, hasNestedQuantifier, MAX_BLANK_CHARS } from '../../src/music_abc/assets/js/validators/grade-edit.js';
import { reduce, initialState } from '../../src/music_abc/assets/js/exercises/engine.js';
import { compileContent, readSource } from '../../tools/lib/compile.mjs';

const strings = JSON.parse(fs.readFileSync(new URL('../../src/music_abc/assets/strings/en.json', import.meta.url), 'utf8'));
const e = createEngine(loadAbcjs(), { strings });
const H = 'X:1\nT:t\nM:4/4\nL:1/4\n';
// no K:, and an unlisted short bar 2
const START = `${H}C D E F | G A B | c d e f |]\n`;
const SPEC = { abc: START, solution: `${H}K:C\nC D E F | G A B c | c d e f |]\n`, defects: [{ id: 'key', label: 'Key', check: { name: 'header.kLast' } }] };

test('fix: inserting a good bar above an old, unlisted problem is not a new defect', () => {
  const learner = `${H}K:C\nc c c c | C D E F | G A B | c d e f |]\n`;
  const g = gradeFix(e, SPEC, learner);
  assert.equal(g.items[0].ok, true);
  assert.deepEqual(g.extra, []);
  assert.equal(g.passed, true);
});

test('fix: deleting a bar above an old problem is not new either', () => {
  const g = gradeFix(e, SPEC, `${H}K:C\nG A B | c d e f |]\n`);
  assert.equal(g.passed, true);
});

test('fix: an extra short bar is a new defect and names its bar', () => {
  const g = gradeFix(e, SPEC, `${H}K:C\nC D E F | G A B | c d e | c d e f |]\n`);
  assert.equal(g.passed, false);
  assert.equal(g.extra.length, 1);
  assert.match(g.extra[0].message, /Bar 3 adds up to 3/);
  assert.equal(g.marks.ranges.length, 1);
});

test('fix: an unlisted problem that is moved stays "old"', () => {
  const g = gradeFix(e, SPEC, `${H}K:C\nC D E F | c d e f | G A B |]\n`);
  assert.equal(g.passed, true);
});

test('fill: a value longer than the cap fails without running the regex', () => {
  const spec = { abc: '@{a}', blanks: { a: { regex: '[a-z]+' } } };
  assert.equal(gradeFill(spec, { a: 'abc' }).passed, true);
  assert.equal(gradeFill(spec, { a: 'a'.repeat(MAX_BLANK_CHARS) }).passed, true);
  assert.equal(gradeFill(spec, { a: 'a'.repeat(MAX_BLANK_CHARS + 1) }).passed, false);
});

test('fill regex heuristic: nested quantifiers are found, ordinary patterns are not', () => {
  for (const bad of ['(a+)+', '(a*)*', '(\\w+\\s*)*', '([a-z]+)+$', '(a{2,}){3}']) assert.equal(hasNestedQuantifier(bad), true, bad);
  for (const ok of ['[A-G][,\']*', '(C|D)+', '[a-z]+', '(abc)?', 'a+b+']) assert.equal(hasNestedQuantifier(ok), false, ok);
});

test('lint: a fill regex with a nested quantifier is an error', () => {
  const files = readSource(new URL('./fixtures/content-edit', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
  const name = [...files.keys()].find((k) => k.endsWith('02-fill.md'));
  files.set(name, files.get(name).replace('last: {accept: ["B2", "c2"]}', 'last: {regex: "(B+)+2"}'));
  const instruments = JSON.parse(fs.readFileSync(new URL('../../src/music_abc/assets/instruments.json', import.meta.url), 'utf8'));
  const r = compileContent(files, { instruments });
  assert.ok(r.errors.some((x) => x.code === 'fill_regex_nested'), JSON.stringify(r.errors.map((x) => x.code)));
});

test('write: a rubric with only stretch items is rejected by the spec (no_gating)', async () => {
  const { validateExercise } = await import('../../src/music_abc/assets/js/validators/spec.js');
  const spec = { type: 'write', id: 'm1-l1-s1', prompt: 'p', abc: 'X:1\nK:C\n', solution: 'X:1\nK:C\nCDEF|]\n', rubric: [{ check: 'has.rest', label: 'r', stretch: true }] };
  const instruments = JSON.parse(fs.readFileSync(new URL('../../src/music_abc/assets/instruments.json', import.meta.url), 'utf8'));
  const res = validateExercise(spec, { instruments });
  assert.ok(JSON.stringify(res).includes('no_gating'));
});

test('engine: an edit after "show solution" keeps the solution flag, so a later pass is helped', () => {
  let s = reduce(initialState(), { type: 'solution' }).state;
  s = reduce(s, { type: 'edit' }).state;
  s = reduce(s, { type: 'check' }).state;
  const r = reduce(s, { type: 'result', passed: true, token: s.token });
  assert.equal(r.result.helped, true);
});
