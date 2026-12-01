// The dev fixture course for the editing widgets (tests/js/fixtures/content-edit) builds and lints clean, and its
// solutions pass the runtime graders while its starts fail them (so the lint and the widgets agree).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compileContent, readSource } from '../../tools/lib/compile.mjs';
import { loadAbcjs } from './helpers/load-abcjs.js';
import { createEngine } from '../../src/music_abc/assets/js/validators/index.js';
import { gradeFix, gradeFill, gradeWrite, gradeLive, solutionValues } from '../../src/music_abc/assets/js/validators/grade-edit.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const assets = path.join(here, '..', '..', 'src', 'music_abc', 'assets');
const instruments = JSON.parse(fs.readFileSync(path.join(assets, 'instruments.json'), 'utf8'));
const strings = JSON.parse(fs.readFileSync(path.join(assets, 'strings', 'en.json'), 'utf8'));
const abcjs = loadAbcjs();

const result = compileContent(readSource(path.join(here, 'fixtures', 'content-edit')), { instruments });
const steps = () => [...result.outputs].filter(([k]) => k.startsWith('lessons/')).flatMap(([, v]) => JSON.parse(v).blocks.filter((b) => b.kind === 'exercise').map((b) => b.spec));
const engineFor = (spec) => createEngine(abcjs, { strings, settings: { instruments, original: spec.abc } });

test('the editing fixture course builds and lints clean', () => {
  assert.equal(result.ok, true, result.errors.map((e) => e.message).join('\n'));
  assert.equal(result.errors.length, 0);
  assert.deepEqual([...new Set(steps().map((s) => s.type))].sort(), ['fill', 'fix', 'live', 'write']);
});

test('every step: the solution passes the runtime grader and the start does not', () => {
  let n = 0;
  for (const spec of steps()) {
    const e = engineFor(spec);
    n += 1;
    if (spec.type === 'fix') {
      assert.equal(gradeFix(e, spec, spec.solution).passed, true, spec.id);
      assert.equal(gradeFix(e, spec, spec.abc).passed, false, spec.id);
    } else if (spec.type === 'write') {
      assert.equal(gradeWrite(e, spec, spec.solution).passed, true, spec.id);
      assert.equal(gradeWrite(e, spec, spec.abc).passed, false, spec.id);
    } else if (spec.type === 'fill') {
      assert.equal(gradeFill(spec, solutionValues(spec), { strings }).passed, true, spec.id);
      assert.equal(gradeFill(spec, {}, { strings }).passed, false, spec.id);
    } else if (spec.type === 'live') {
      assert.equal(gradeLive(e, spec, { text: spec.abc, acked: true }).passed, false, spec.id);
      if (spec.solution) assert.equal(gradeLive(e, spec, { text: spec.solution, acked: true }).passed, true, spec.id);
    }
  }
  assert.equal(n, 9);
});
