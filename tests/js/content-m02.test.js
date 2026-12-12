// Module 2 content (task 33): the clefs lesson shows the same pitches in both clefs, and checkpoint 2 matches the plan.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compileContent, readSource } from '../../tools/lib/compile.mjs';
import { loadAbcjs } from './helpers/load-abcjs.js';
import { createEngine } from '../../src/music_abc/assets/js/validators/index.js';
import { gradeWrite } from '../../src/music_abc/assets/js/validators/grade-edit.js';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const strings = JSON.parse(fs.readFileSync(path.join(repo, 'src', 'music_abc', 'assets', 'strings', 'en.json'), 'utf8'));
const engine = createEngine(loadAbcjs(), { strings });

const instruments = JSON.parse(fs.readFileSync(path.join(repo, 'src', 'music_abc', 'assets', 'instruments.json'), 'utf8'));
const built = compileContent(readSource(path.join(repo, 'content')), { instruments });
const lesson = (id) => JSON.parse(built.outputs.get(`lessons/${id}.json`));
const steps = (id) => lesson(id).blocks.filter((b) => b.kind === 'exercise').map((b) => b.spec || b.exercise || b);

test('module 2 compiles with four lessons and a checkpoint', () => {
  assert.deepEqual(built.problems.filter((p) => p.severity === 'error'), []);
  for (const id of ['m2-l1', 'm2-l2', 'm2-l3', 'm2-l4', 'm2-cp']) assert.ok(built.outputs.has(`lessons/${id}.json`), id);
});

test('the clefs lesson shows the same pitches in the treble and in the bass clef', () => {
  const ex = lesson('m2-l3').blocks.filter((b) => b.kind === 'example').map((b) => b.abc);
  const treble = ex.find((a) => /^K:.*clef=treble/m.test(a));
  const bass = ex.find((a) => /^K:.*clef=bass/m.test(a));
  assert.ok(treble && bass, 'one example per clef');
  assert.deepEqual(engine.compare(bass, treble, { level: 'pitch' }), [], 'identical notes');
  assert.notEqual(treble, bass);
});

test('flipping the clef in the live step keeps the pitches', () => {
  const live = steps('m2-l3').find((s) => s.type === 'live');
  assert.match(live.abc, /clef=treble/);
  assert.match(live.solution, /clef=bass/);
  assert.deepEqual(engine.compare(live.solution, live.abc, { level: 'pitch' }), []);
});

test('checkpoint 2: staff, fix and write, weighted 3, 3 and 4', () => {
  const cp = steps('m2-cp');
  assert.deepEqual(cp.map((s) => s.type), ['staff', 'fix', 'write']);
  assert.deepEqual(cp.map((s) => s.points), [3, 3, 4]);
});

test('checkpoint 2 write: the bass-clef solution passes and a treble tune fails the clef check', () => {
  const spec = steps('m2-cp').find((s) => s.type === 'write');
  assert.equal(gradeWrite(engine, spec, spec.solution).passed, true);
  const treble = spec.solution.replace(' clef=bass', '');
  const r = gradeWrite(engine, spec, treble);
  assert.equal(r.passed, false);
  const high = spec.solution.replace('C,4', "c'4");
  assert.equal(gradeWrite(engine, spec, high).passed, false, 'a note above c is out of range');
});

test('the clef live step rejects other octaves and a second clef', async () => {
  const { gradeLive, gradeFix } = await import('../../src/music_abc/assets/js/validators/grade-edit.js');
  const live = steps('m2-l3').find((s) => s.type === 'live');
  assert.equal(gradeLive(engine, live, { text: live.solution }).passed, true);
  const high = live.solution.replace('C, D, E, F, | G,4', 'c d e f | g4');
  assert.equal(gradeLive(engine, live, { text: high }).passed, false, 'same letters an octave up');
  const two = live.solution.replace('clef=bass', 'clef=bass clef=treble');
  assert.equal(gradeLive(engine, live, { text: two }).passed, false, 'second clef');
  for (const id of ['m2-l2', 'm2-cp']) {
    const fix = steps(id).find((s) => s.type === 'fix');
    assert.equal(gradeFix(engine, fix, fix.solution).passed, true, id);
    assert.equal(gradeFix(engine, fix, fix.abc).passed, false, id);
    const bad = fix.abc.match(/\b(?:A,|A )/);
    for (const sub of ['c', 'z']) {
      const text = id === 'm2-cp' ? fix.abc.replace('A,', sub) : fix.abc.replace('G, A B,', `G, ${sub} B,`);
      assert.equal(gradeFix(engine, fix, text).passed, false, `${id} with ${sub}`);
    }
    assert.ok(bad);
  }
});
