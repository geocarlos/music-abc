// Module 3 content (task 34): checkpoint 3 weights and graders, fix steps reject plausible wrong edits, live goals check what they claim.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compileContent, readSource } from '../../tools/lib/compile.mjs';
import { loadAbcjs } from './helpers/load-abcjs.js';
import { createEngine } from '../../src/music_abc/assets/js/validators/index.js';
import { gradeWrite, gradeFix, gradeLive, gradeFill } from '../../src/music_abc/assets/js/validators/grade-edit.js';
import { buildGrid } from '../../src/music_abc/assets/js/validators/rhythm.js';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const strings = JSON.parse(fs.readFileSync(path.join(repo, 'src', 'music_abc', 'assets', 'strings', 'en.json'), 'utf8'));
const abcjs = loadAbcjs();
const engine = createEngine(abcjs, { strings });
const instruments = JSON.parse(fs.readFileSync(path.join(repo, 'src', 'music_abc', 'assets', 'instruments.json'), 'utf8'));
const built = compileContent(readSource(path.join(repo, 'content')), { instruments });
const lesson = (id) => JSON.parse(built.outputs.get(`lessons/${id}.json`));
const steps = (id) => lesson(id).blocks.filter((b) => b.kind === 'exercise').map((b) => b.spec);
const step = (id) => steps(id.replace(/-s\d+$/, '')).find((s) => s.id === id);
const liveEngine = (spec) => createEngine(abcjs, { strings, settings: { instruments, original: spec.abc } });

test('module 3 compiles with five lessons and a checkpoint', () => {
  assert.deepEqual(built.problems.filter((p) => p.severity === 'error'), []);
  for (const id of ['m3-l1', 'm3-l2', 'm3-l3', 'm3-l4', 'm3-l5', 'm3-cp']) assert.ok(built.outputs.has(`lessons/${id}.json`), id);
});

test('every rhythm step has a fallback, audioAlt and a usable grid', () => {
  const all = ['m3-l1', 'm3-l2', 'm3-l3', 'm3-l4', 'm3-l5', 'm3-cp'].flatMap(steps).filter((s) => s.type === 'rhythm');
  assert.equal(all.length, 4);
  for (const s of all) {
    assert.ok(s.fallbackOptions.length >= 2 && s.fallbackAnswer && s.audioAlt, s.id);
    assert.deepEqual(buildGrid(s, { abcjs }).problems, [], s.id);
  }
});

test('checkpoint 3: rhythm, fix with three bar defects, write; weights 2, 3, 5', () => {
  const cp = steps('m3-cp');
  assert.deepEqual(cp.map((s) => s.type), ['rhythm', 'fix', 'write']);
  assert.deepEqual(cp.map((s) => s.points), [2, 3, 5]);
  assert.equal(cp[1].defects.length, 3);
  assert.ok(cp[1].defects.every((d) => d.check.name === 'bar.duration'));
  // passing combinations: all three (10), fix + write (8), rhythm + write (7, exactly 70%); the write is mandatory
  assert.ok((3 + 5) / 10 >= 0.7 && (2 + 5) / 10 >= 0.7 && (2 + 3) / 10 < 0.7);
});

test('checkpoint 3 write: solution passes; no rest, no dotted rhythm, 3/4, a wrong bar and a missing meter fail', () => {
  const spec = step('m3-cp-s3');
  const g = (t) => gradeWrite(engine, spec, t).passed;
  assert.equal(g(spec.solution), true);
  const head = 'X:1\nT:My Jig\nM:6/8\nL:1/8\nK:G\n';
  assert.equal(g(head + 'G3 A>B c | d3 B3 | c>B A G3 | A2 B G3 |]'), false, 'no rest (and with the rest back it would pass)');
  assert.equal(g(head + 'G3 A>B c | d3 z2 B | c>B A G3 | A2 B G3 |]'), true);
  assert.equal(g(head + 'G2 A2 B2 | d2 z2 B2 | G2 A2 B2 | c2 B2 A2 |]'), false, 'no dotted rhythm');
  assert.equal(g(spec.solution.replace('M:6/8', 'M:3/4')), false, '3/4');
  assert.equal(g(spec.solution.replace('M:6/8\n', '')), false, 'no meter');
  assert.equal(g(head + 'z3 z3 | z3 z3 | z3 z3 | z3 z3 |]'), false, 'rests only');
  assert.equal(g(spec.solution.replace('d3 z2 B', 'd3 z2 B2')), false, 'overfull bar');
  assert.equal(g(spec.solution.replace('|]', '| G3 |]')), false, 'five bars');
});

test('fix steps: solution passes, start fails, and plausible wrong edits fail', () => {
  const fixes = ['m3-l2', 'm3-l4', 'm3-cp'].flatMap(steps).filter((s) => s.type === 'fix');
  assert.equal(fixes.length, 3);
  for (const f of fixes) {
    assert.equal(gradeFix(engine, f, f.solution).passed, true, f.id);
    assert.equal(gradeFix(engine, f, f.abc).passed, false, f.id);
  }
  const cp = step('m3-cp-s2');
  // right bar totals reached by changing a note's pitch or length elsewhere, or by deleting notes
  assert.equal(gradeFix(engine, cp, cp.solution.replace('G A B c', 'G A B d')).passed, false, 'pitch changed');
  assert.equal(gradeFix(engine, cp, cp.solution.replace('F E D2', 'F E2 D')).passed, false, 'length on the wrong note');
  assert.equal(gradeFix(engine, cp, cp.abc.replace('B c2', 'B2 c2')).passed, false, 'bar 2 still wrong');
  const waltz = step('m3-l2-s3');
  assert.equal(gradeFix(engine, waltz, waltz.solution.replace('c2 G', 'c G2')).passed, false, 'length moved to another note');
  assert.equal(gradeFix(engine, waltz, waltz.solution.replace('E C2', 'E2 C')).passed, false);
});

test('tie step: only a real tie across the bar passes', () => {
  const f = step('m3-l4-s5');
  assert.equal(gradeFix(engine, f, f.abc.replace('g4 |', 'g4- |')).passed, true);
  assert.equal(gradeFix(engine, f, f.abc.replace('e>f g4', 'e>f- g4')).passed, false, 'a hyphen on the wrong note is no tie');
  assert.equal(gradeFix(engine, f, f.abc.replace('g2 c2', 'g2- c2')).passed, false, 'tie to a different pitch');
  assert.equal(gradeFix(engine, f, f.abc.replace('g4 | g2', 'g6 |')).passed, false, 'merged notes change the bars');
});

test('the pickup tune lints clean and its bars add up through the pickup rule', () => {
  const ex = lesson('m3-l3').blocks.filter((b) => b.kind === 'example').map((b) => b.abc).find((a) => /^D2 \|/m.test(a));
  assert.ok(ex);
  assert.equal(engine.check(ex, [{ name: 'bars.match' }, { name: 'parse.noWarnings' }]).pass, true);
  assert.equal(engine.check(ex.replace('G6 |]', 'G8 |]'), [{ name: 'bars.match' }]).pass, false);
});

test('live goals check what they claim', () => {
  const l1 = step('m3-l1-s3');
  const ok = (s, t) => gradeLive(liveEngine(s), s, { text: t }).passed;
  assert.equal(ok(l1, l1.abc.replace('L:1/4', 'L:1/8')), true);
  assert.equal(ok(l1, l1.abc), false);
  assert.equal(ok(l1, l1.abc.replace('L:1/4', 'L:1/8').replace('G A B c', 'G A B d')), false, 'wrong note');
  assert.equal(ok(l1, l1.abc.replace('L:1/4', 'L:1/8').replace('C D E F', 'C2 D E F')), false, 'wrong length');

  const rest = step('m3-l3-s3');
  assert.equal(ok(rest, rest.abc.replace('E F', 'z F')), true);
  assert.equal(ok(rest, rest.abc.replace('E F', 'z2')), false, 'z2 replaces two notes');
  assert.equal(ok(rest, rest.abc.replace('F |', 'z |')), false, 'a different note replaced');
  assert.equal(ok(rest, rest.abc), false);
  assert.equal(ok(rest, rest.abc.replace('E F', 'z')), false, 'bar too short');
  assert.equal(ok(rest, rest.abc.replace('C D', 'z D')), false, 'first note replaced');

  const slow = step('m3-l5-s1');
  assert.equal(ok(slow, slow.abc.replace('=100', '=60')), true);
  assert.equal(ok(slow, slow.abc.replace('=100', '=160')), false);
  assert.equal(ok(slow, slow.abc.replace('=100', '=90')), false);
  const fast = step('m3-l5-s2');
  assert.equal(ok(fast, fast.abc.replace('=100', '=160')), true);
  assert.equal(ok(fast, fast.abc.replace('=100', '=120')), false);
  assert.equal(ok(fast, fast.abc.replace('=100', '=60')), false);
});

test('beaming fills: grouped text passes, extra spaces tolerated, wrong grouping fails', () => {
  const grade = (s, v) => gradeFill(s, { bar: v }, { strings }).passed;
  const a = step('m3-l5-s3');
  assert.match(a.prompt, /A B c d e f g a/);
  assert.equal(grade(a, 'ABcd efga'), true);
  assert.equal(grade(a, 'ABcd  efga'), true);
  assert.equal(grade(a, ' ABcd\tefga '), true);
  assert.equal(grade(a, 'AB cd ef ga'), false);
  assert.equal(grade(a, 'ABcdefga'), false);
  const b = step('m3-l5-s4');
  assert.equal(grade(b, 'GAB  cBA'), true);
  assert.equal(grade(b, 'GA Bc BA'), false);
});
