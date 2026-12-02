// The dev fixture course for the prompt widget (tests/js/fixtures/content-prompt) builds and lints clean, its samples are
// classified as declared, and its reference prompts pass the runtime grader while an empty prompt does not.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compileContent, readSource } from '../../tools/lib/compile.mjs';
import { loadAbcjs } from './helpers/load-abcjs.js';
import { createEngine } from '../../src/music_abc/assets/js/validators/index.js';
import { gradePrompt, validateOutput, fixSpecFor } from '../../src/music_abc/assets/js/validators/prompt-score.js';
import { gradeFix } from '../../src/music_abc/assets/js/validators/grade-edit.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const assets = path.join(here, '..', '..', 'src', 'music_abc', 'assets');
const instruments = JSON.parse(fs.readFileSync(path.join(assets, 'instruments.json'), 'utf8'));
const strings = JSON.parse(fs.readFileSync(path.join(assets, 'strings', 'en.json'), 'utf8'));
const engine = createEngine(loadAbcjs(), { strings });

const dir = path.join(here, 'fixtures', 'content-prompt');
const result = compileContent(readSource(dir), { instruments });
const out = (name) => JSON.parse(result.outputs.get(name));
const steps = () => [...result.outputs].filter(([k]) => k.startsWith('lessons/')).flatMap(([, v]) => JSON.parse(v).blocks.filter((b) => b.kind === 'exercise').map((b) => b.spec));
const env = () => ({ checklist: out('prompt-checklist.json').items, engine, strings });

test('the prompt fixture course builds and lints clean, and covers every mode', () => {
  assert.equal(result.ok, true, result.errors.map((e) => e.message).join('\n'));
  assert.equal(result.errors.length, 0);
  assert.deepEqual(steps().map((s) => s.mode), ['write', 'repair', 'followup', 'write']);
  assert.ok(steps().every((s) => s.type === 'prompt'));
});

test('the fixture checklist is the real one (content/data), so the fixture cannot drift', () => {
  const real = fs.readFileSync(path.join(here, '..', '..', 'content', 'data', 'prompt-checklist.yml'), 'utf8');
  assert.equal(fs.readFileSync(path.join(dir, 'data', 'prompt-checklist.yml'), 'utf8').replace(/\r\n/g, '\n'), real.replace(/\r\n/g, '\n'));
});

test('samples: the seeded defects are what validateOutput reports, and the clean one is clean', () => {
  const code = (id) => validateOutput(out(`samples/${id}.json`).abc, { engine }).problems.map((p) => p.code).sort();
  assert.deepEqual(code('fenced-bars'), ['BAR_OVER', 'BAR_UNDER', 'CHATTER', 'CHATTER', 'CODE_FENCE', 'CODE_FENCE']);
  assert.deepEqual(code('two-keys'), ['K_DUPLICATE', 'X_MISSING']);
  assert.deepEqual(code('clean-tune'), []);
  // the lint directives are not shipped
  assert.equal(out('samples/fenced-bars.json').abc.includes('lint-expect'), false);
});

test('Fix it: the repair defects of every broken sample are fixable and gradeFix agrees', () => {
  const fixes = { 'fenced-bars': 'X:1\nT:Morning walk\nC:Anonymous\nM:4/4\nL:1/4\nK:G\nG A B d | e d B G | B A G2 | G4 |]\n', 'two-keys': 'X:1\nT:Evening song\nM:3/4\nL:1/4\nK:D\nD F A | d2 A | B A F | D3 |]\n' };
  for (const [id, fixed] of Object.entries(fixes)) {
    const report = validateOutput(out(`samples/${id}.json`).abc, { engine });
    const spec = fixSpecFor(report, strings);
    assert.ok(spec.defects.length > 0, id);
    assert.equal(gradeFix(engine, spec, report.abc, { strings }).passed, false, `${id} start`);
    assert.equal(gradeFix(engine, spec, fixed, { strings }).passed, true, `${id} fixed`);
    assert.equal(validateOutput(fixed, { engine }).ok, true, id);
  }
});

test('every step: the reference prompt passes the grader and an empty prompt does not', () => {
  for (const spec of steps()) {
    const ref = spec.referencePrompt;
    if (!ref) continue;
    const g = gradePrompt(spec, { prompt: ref, output: '' }, env());
    assert.equal(g.passed, spec.paste !== true, `${spec.id} reference (${g.summary} ${JSON.stringify(g.items)})`);
    assert.equal(gradePrompt(spec, { prompt: '', output: '' }, env()).passed, false, spec.id);
  }
  // follow-up and repair gates
  const [, repair, followup] = steps();
  assert.equal(gradePrompt(repair, { prompt: 'Please fix it' }, env()).passed, false);
  assert.match(gradePrompt(repair, { prompt: 'Please fix it' }, env()).items[0].label, /^Needed: Quotes the problem/);
  assert.equal(gradePrompt(followup, { prompt: 'make it higher' }, env()).passed, false);
});

test('the paste step needs a prompt above passAt and a valid two-voice output', () => {
  const spec = steps()[3];
  const ref = steps()[0].referencePrompt;
  const two = 'X:1\nT:Duo\nM:4/4\nL:1/4\n%%score 1 2\nV:1\nV:2\nK:C\n[V:1] C D E F | G A B c |]\n[V:2] C,2 G,2 | C,4 |]\n';
  assert.equal(gradePrompt(spec, { prompt: ref, output: '```abc\n' + two + '```' }, env()).passed, true);
  const one = gradePrompt(spec, { prompt: ref, output: 'X:1\nT:Solo\nM:4/4\nL:1/4\nK:C\nC D E F | G A B c |]\n' }, env());
  assert.equal(one.passed, false);
  assert.ok(one.items.some((i) => i.label === 'Two voices'));
  assert.equal(gradePrompt(spec, { prompt: 'a calm ballad', output: two }, env()).passed, false);
});
