// The AI-output samples shipped in content/data/ai-output-samples: each is classified by validateOutput exactly as it
// declares (`%output-expect:`), its repaired solution (tests/js/fixtures/ai-output-solutions) passes, and the lint
// rejects a sample whose declaration is wrong.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compileContent } from '../../tools/lib/compile.mjs';
import { OUTPUT_EXPECT } from '../../tools/lib/lint.mjs';
import { loadAbcjs } from './helpers/load-abcjs.js';
import { createEngine } from '../../src/music_abc/assets/js/validators/index.js';
import { validateOutput } from '../../src/music_abc/assets/js/validators/prompt-score.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.join(here, '..', '..');
const assets = path.join(repo, 'src', 'music_abc', 'assets');
const instruments = JSON.parse(fs.readFileSync(path.join(assets, 'instruments.json'), 'utf8'));
const strings = JSON.parse(fs.readFileSync(path.join(assets, 'strings', 'en.json'), 'utf8'));
const engine = createEngine(loadAbcjs(), { strings });

const samplesDir = path.join(repo, 'content', 'data', 'ai-output-samples');
const solutionsDir = path.join(here, 'fixtures', 'ai-output-solutions');
const ids = fs.readdirSync(samplesDir).filter((f) => f.endsWith('.abc')).map((f) => f.replace(/\.abc$/, '')).sort();
const read = (dir, id) => fs.readFileSync(path.join(dir, `${id}.abc`), 'utf8').replace(/\r\n/g, '\n');
const declared = (text) => [...new Set(text.split('\n').flatMap((l) => (OUTPUT_EXPECT.exec(l) || [, ''])[1].split(/[\s,]+/).filter(Boolean)))].sort();
const codesOf = (text) => [...new Set(validateOutput(text, { engine, maxProblems: 200 }).problems.map((p) => p.code))].sort();
const shipped = (text) => text.split('\n').filter((l) => !/^%\s*(?:lint|output)-expect:/.test(l)).join('\n');

test('the samples cover every seeded defect the workshop teaches', () => {
  assert.deepEqual(ids, ['bars-over-under', 'clean-tune', 'duplicate-key', 'fenced-chatter', 'invalid-decoration', 'lantern-path', 'missing-x', 'two-voice-walk', 'voices-misaligned']);
  const all = new Set(ids.flatMap((id) => declared(read(samplesDir, id))));
  for (const c of ['CODE_FENCE', 'CHATTER', 'BAR_OVER', 'BAR_UNDER', 'K_DUPLICATE', 'X_MISSING', 'VOICES_MISALIGNED', 'PARSE_WARNING']) assert.ok(all.has(c), c);
});

for (const id of ids) {
  test(`sample ${id}: classified as declared, solution passes`, () => {
    const text = read(samplesDir, id);
    assert.ok(text.split('\n').some((l) => OUTPUT_EXPECT.test(l)), 'declares %output-expect:');
    assert.deepEqual(codesOf(shipped(text)), declared(text));
    if (declared(text).length === 0) return; // a clean sample has no repaired solution
    const fixed = read(solutionsDir, id);
    const report = validateOutput(fixed, { engine, maxProblems: 200 });
    assert.deepEqual(report.problems.map((p) => `${p.code}:${p.message}`), [], 'the solution has no problem at all');
    assert.equal(report.ok, true);
    assert.ok(report.tunes >= 1);
  });
}

test('the compiled samples carry no directive lines and the solutions are not shipped', () => {
  const src = new Map(ids.map((id) => [`data/ai-output-samples/${id}.abc`, read(samplesDir, id)]));
  const r = compileContent(src, { instruments });
  assert.equal(r.ok, true, r.errors.map((e) => e.message).join('\n'));
  const out = [...r.outputs.keys()].filter((k) => k.startsWith('samples/')).sort();
  assert.deepEqual(out, [...ids.map((id) => `samples/${id}.json`), 'samples/index.json'].sort());
  for (const k of out) assert.equal(/lint-expect|output-expect/.test(r.outputs.get(k)), false, k);
  assert.deepEqual(JSON.parse(r.outputs.get('samples/index.json')), { samples: ids });
  assert.equal(compileContent(new Map([['data/ai-output-samples/index.abc', 'X:1\nK:C\nC|]\n']]), { instruments }).ok, false, 'index is reserved');
});

test('lint: a wrong or incomplete %output-expect declaration is an error', () => {
  const body = 'T:Tune\nM:4/4\nL:1/4\nK:C\nC D E F |]\n'; // no X:
  const run = (header) => compileContent(new Map([['data/ai-output-samples/s.abc', `${header}\n${body}`]]), { instruments });
  assert.equal(run('%lint-expect: X_MISSING\n%output-expect: X_MISSING').ok, true);
  const wrong = run('%lint-expect: X_MISSING\n%output-expect: K_DUPLICATE');
  assert.equal(wrong.ok, false);
  const msg = wrong.errors.map((e) => e.message).join('\n');
  assert.match(msg, /undeclared: X_MISSING/);
  assert.match(msg, /declared but not reported: K_DUPLICATE/);
  assert.equal(run('%lint-expect: X_MISSING\n%output-expect:').ok, false); // declares a clean report
});
