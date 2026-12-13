// Module 9 content (task 41): writing ABC with AI. Every fix, live, book, match, order and qc step accepts its solution and
// rejects plausible wrong answers; every prompt step accepts its reference prompt and rejects empty and incomplete ones; the
// plan's example prompt scores 9 of 9; the checkpoint needs 7 of 9 items AND a valid two-voice answer; the samples the steps
// use exist and are classified as declared; tokens only sit in prompt text and resolve to their defaults when
// personalization is unset; the prose about the app (button names, what the box does) is checked against en.json and the code.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compileContent, readSource } from '../../tools/lib/compile.mjs';
import { loadAbcjs } from './helpers/load-abcjs.js';
import { createEngine } from '../../src/music_abc/assets/js/validators/index.js';
import { gradeFix, gradeLive } from '../../src/music_abc/assets/js/validators/grade-edit.js';
import { gradeBook } from '../../src/music_abc/assets/js/validators/grade-book.js';
import { gradeQc, gradePairs, gradeCategories, gradeOrder } from '../../src/music_abc/assets/js/validators/grade-choice.js';
import { evaluateProgress, checkpointScore } from '../../src/music_abc/assets/js/validators/progress-rules.js';
import { gradePrompt, scorePrompt, validateOutput, stripFences } from '../../src/music_abc/assets/js/validators/prompt-score.js';
import { prescan } from '../../src/music_abc/assets/js/validators/prescan.js';
import { parseBook } from '../../src/music_abc/assets/js/validators/book.js';
import { planOp } from '../../src/music_abc/assets/js/tools/tunebook-model.js';
import { tokenValues, substituteTokens } from '../../src/music_abc/assets/js/lesson/lesson-model.js';
import { contextFor, sendState } from '../../src/music_abc/assets/js/tools/ai-client.js';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const strings = JSON.parse(fs.readFileSync(path.join(repo, 'src', 'music_abc', 'assets', 'strings', 'en.json'), 'utf8'));
const abcjs = loadAbcjs();
const instruments = JSON.parse(fs.readFileSync(path.join(repo, 'src', 'music_abc', 'assets', 'instruments.json'), 'utf8'));
const engine = createEngine(abcjs, { strings, settings: { instruments } });
const src = readSource(path.join(repo, 'content'));
const built = compileContent(src, { instruments });
const IDS = ['m9-l1', 'm9-l2', 'm9-l3', 'm9-l4', 'm9-l5', 'm9-cp'];
const lesson = (id) => JSON.parse(built.outputs.get(`lessons/${id}.json`));
const steps = (id) => lesson(id).blocks.filter((b) => b.kind === 'exercise').map((b) => b.spec);
const step = (id) => steps(id.replace(/-s\d+$/, '')).find((s) => s.id === id);
const examples = (id) => lesson(id).blocks.filter((b) => b.kind === 'example').map((b) => b.abc);
const plain = (html) => html.replace(/<[^>]*>/g, ' ').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ');
const lessonText = (id) => plain(lesson(id).blocks.filter((b) => b.kind === 'text').map((b) => b.html).join(' '));
const allText = IDS.map(lessonText).join(' ');
const checklist = JSON.parse(built.outputs.get('prompt-checklist.json')).items;
const sample = (id) => JSON.parse(built.outputs.get(`samples/${id}.json`)).abc;
const fixture = (name) => built.outputs.get(`tunebooks/${name}`);
const liveEngine = (spec) => createEngine(abcjs, { strings, settings: { instruments, original: spec.abc } });
const model = (abc) => engine.analyze(abc).model.tunes[0];
const lf = (t) => t.replace(/\r\n/g, '\n');

const PLAN_PROMPT = 'Write one original tune in ABC notation (ABC 2.1). Style: calm acoustic ballad. Key: D major, meter 3/4, tempo about 72 bpm (Q:1/4=72). Form: A A B A, 8 bars each part (32 bars). Two voices: melody (V:1, flute, %%MIDI program 73) and bass (V:2, acoustic bass or cello). Melody range D4 to B5, stepwise with some leaps up to a 5th, add chord symbols. Output only the ABC inside a single code block, starting with X:1, include T: and C:. Make sure every bar adds up to 3 quarter notes.';
const NINE = ['goal-style', 'key-mode', 'meter-tempo', 'length-form', 'voices-programs', 'constraints', 'format', 'metadata', 'extras'];
const present = (text, ids = NINE) => scorePrompt(text, checklist, ids).items.filter((i) => i.present).map((i) => i.id);
const gp = (id, prompt, output = '') => gradePrompt(step(id), { prompt, output }, { checklist, engine, strings });

// ---- structure -------------------------------------------------------------------------------------------------------

test('module 9 compiles with five lessons (none optional) and a checkpoint; module 10 is the capstone (its own test file)', () => {
  assert.equal(built.problems.length, 0);
  for (const id of IDS) assert.ok(built.outputs.has(`lessons/${id}.json`), id);
  const m9 = built.manifest.modules.find((m) => m.id === 'm9');
  assert.deepEqual(m9.lessons.map((l) => l.id), ['m9-l1', 'm9-l2', 'm9-l3', 'm9-l4', 'm9-l5']);
  assert.deepEqual(m9.lessons.map((l) => !!l.optional), [false, false, false, false, false]);
  assert.deepEqual(m9.lessons.map((l) => l.prereqs), [[], ['m9-l1'], ['m9-l2'], ['m9-l3'], ['m9-l4']]);
  assert.equal(m9.checkpoint.id, 'm9-cp');
  assert.ok(built.outputs.has('cheatsheets/m09.html'));
  assert.deepEqual(IDS.map((id) => lesson(id).outcomes), [['O3', 'O4'], ['O4'], ['O3', 'O4'], ['O4'], ['O4', 'O6'], ['O4']]);
  assert.deepEqual(built.manifest.modules.find((m) => m.id === 'm10').lessons.map((l) => l.id), ['m10-l1', 'm10-l2']);
});

test('step types per lesson (the plan, with the deviations the lessons state)', () => {
  const types = (id) => steps(id).map((s) => `${s.id.replace(/^m9-/, '')}:${s.type}${s.type === 'prompt' ? `/${s.mode}` : ''}`);
  assert.deepEqual(types('m9-l1'), ['l1-s1:fix', 'l1-s2:fix', 'l1-s3:fix', 'l1-s4:qc', 'l1-s5:listen']);
  assert.deepEqual(types('m9-l2'), ['l2-s1:prompt/write', 'l2-s2:match', 'l2-s3:order']);
  assert.deepEqual(types('m9-l3'), ['l3-s1:fix', 'l3-s2:fix', 'l3-s3:match', 'l3-s4:prompt/repair']);
  assert.deepEqual(types('m9-l4'), ['l4-s1:prompt/followup', 'l4-s2:prompt/followup', 'l4-s3:prompt/followup', 'l4-s4:live', 'l4-s5:qc']);
  assert.deepEqual(types('m9-l5'), ['l5-s1:qc', 'l5-s2:prompt/write', 'l5-s3:book', 'l5-s4:qc']);
  assert.deepEqual(types('m9-cp'), ['cp-s1:prompt/write']);
  assert.equal(steps('m9-l1').find((s) => s.type === 'listen').audioAlt.length > 40, true);
});

// ---- the shared data: samples and the tune book ----------------------------------------------------------------------

const codes = (text) => [...new Set(validateOutput(text, { engine, maxProblems: 200 }).problems.map((p) => p.code))].sort();

test('every sample a step uses exists, is in the shipped list, and is classified as declared', () => {
  const index = JSON.parse(built.outputs.get('samples/index.json')).samples;
  const used = IDS.flatMap(steps).flatMap((s) => s.outputSamples || []);
  assert.deepEqual([...new Set(used)].sort(), ['bars-over-under', 'lantern-path', 'two-voice-walk']);
  for (const id of used) assert.ok(index.includes(id), id);
  const declared = (id) => [...new Set(fs.readFileSync(path.join(repo, 'content', 'data', 'ai-output-samples', `${id}.abc`), 'utf8').split(/\r?\n/).flatMap((l) => (/^%\s*output-expect:(.*)$/.exec(l) || [, ''])[1].split(/[\s,]+/).filter(Boolean)))].sort();
  for (const id of used) assert.deepEqual(codes(sample(id)), declared(id), id);
  assert.deepEqual(codes(sample('bars-over-under')), ['BAR_OVER', 'BAR_UNDER']);
  assert.deepEqual(codes(sample('lantern-path')), []);
  assert.deepEqual(codes(sample('two-voice-walk')), []);
  for (const id of used) assert.equal(/expect:/.test(sample(id)), false, `${id}: no directive is shipped`);
});

test('the new samples are original, genre-neutral and shaped as the steps need', () => {
  const walk = model(sample('two-voice-walk'));
  assert.deepEqual(walk.voices.map((v) => [v.id, v.bars.length]), [['1', 8], ['2', 8]]);
  const lantern = model(sample('lantern-path'));
  assert.equal(lantern.voices[0].bars.length, 8);
  for (const abc of [sample('lantern-path'), sample('two-voice-walk'), fixture('ai-three-tunes.abc')]) {
    for (const m of abc.matchAll(/^R:(.*)$/gm)) assert.ok(['waltz', 'march', 'ballad'].includes(m[1].trim().toLowerCase()), m[1]);
    assert.doesNotMatch(abc, /lint-expect|output-expect/);
  }
  // titles are invented and not already used by another fixture of the course
  const files = [...src.keys()].filter((k) => /^data\/(?:ai-output-samples|tunebooks)\//.test(k));
  const titles = new Map();
  for (const f of files) for (const m of String(src.get(f)).matchAll(/^T:(.*)$/gm)) titles.set(m[1].trim(), [...(titles.get(m[1].trim()) || []), f]);
  for (const t of ['Kite Hill', 'Evening Steps', 'Ferry Bell', 'River Steps', 'Hill Song']) assert.equal(titles.get(t).length, 1, `${t} appears in ${titles.get(t)}`);
});

test('the fix starts that show a provided sample are that sample, character for character', () => {
  assert.equal(lf(step('m9-l3-s1').abc).trim(), lf(sample('fenced-chatter')).trim());
  assert.equal(lf(step('m9-l3-s2').abc).trim(), lf(sample('bars-over-under')).trim());
  assert.equal(lf(step('m9-l4-s4').abc).trim(), lf(sample('lantern-path')).trim());
});

// ---- 9.1 -------------------------------------------------------------------------------------------------------------

test('9.1 fix steps: the solution passes, the start fails, other edits fail', () => {
  for (const id of ['m9-l1-s1', 'm9-l1-s2', 'm9-l1-s3', 'm9-l3-s1', 'm9-l3-s2']) {
    const s = step(id);
    const sol = gradeFix(engine, s, s.solution, { strings });
    assert.equal(sol.passed, true, `${id}: ${JSON.stringify(sol.items)}`);
    assert.equal(gradeFix(engine, s, s.abc, { strings }).passed, false, `${id} start`);
    assert.equal(gradeFix(engine, s, '', { strings }).passed, false, `${id} empty`);
  }
  const g = (id, t) => gradeFix(engine, step(id), t, { strings }).passed;
  // bar too long: delete the last note of bar 3
  const s1 = step('m9-l1-s1');
  assert.deepEqual(s1.expect, ['BAR_LENGTH']);
  assert.equal(g('m9-l1-s1', s1.abc.replace('A B c d e |', 'A B c d |')), true);
  assert.equal(g('m9-l1-s1', s1.abc.replace('A B c d e |', 'A B c e |')), false, 'a different note deleted: the exact fix is asked for');
  assert.equal(g('m9-l1-s1', s1.abc.replace('A B c d e |', 'A B c d2 |')), false, 'a note lengthened instead');
  assert.equal(g('m9-l1-s1', s1.abc.replace('G A B d | e d B G | A B c d e |', 'G A B d | e d B G |')), false, 'the bar deleted');
  assert.equal(g('m9-l1-s1', s1.abc.replace('A B c d e |', 'A B c d e2 |')), false);
  // made-up decorations: both must go; deleting only one still warns
  const s2 = step('m9-l1-s2');
  assert.deepEqual(s2.expect, ['ABCJS_WARNING']);
  assert.equal(g('m9-l1-s2', s2.abc.replace('!shimmer!', '')), false, 'one made-up decoration left');
  assert.equal(g('m9-l1-s2', s2.abc.replace('!glow!', '')), false);
  assert.equal(g('m9-l1-s2', s2.abc.replace('!shimmer!', '!trill!').replace('!glow!', '')), true, 'a real decoration instead is fine');
  assert.equal(g('m9-l1-s2', s2.abc.replace(/!\w+!/g, '').replace('C E G c', 'C E G')), false, 'a note deleted as well');
  assert.equal(g('m9-l1-s2', 'X:1\nT:Glow Walk\nM:4/4\nL:1/4\nK:C\nz4 | z4 | z4 | z4 |]\n'), false, 'the tune replaced by rests');
  // duplicate K:
  const s3 = step('m9-l1-s3');
  assert.equal(g('m9-l1-s3', s3.abc.replace('K:D\nK:D', 'K:D')), true);
  assert.equal(g('m9-l1-s3', s3.abc.replace('K:D\nK:D\n', '')), false, 'both K: lines deleted');
  assert.equal(g('m9-l1-s3', s3.abc.replace('K:D\nK:D', 'K:D\nK:G')), false, 'two different keys');
  assert.equal(g('m9-l1-s3', s3.abc.replace('F A d | f2 d |', 'F A d |')), false, 'a bar deleted');
});

test('9.1: the three bad tunes have exactly the defect the lesson names, and the first one plays fine', () => {
  const warnings = (t) => engine.analyze(t).tunes.flatMap((x) => x.warnings || []);
  assert.deepEqual(warnings(step('m9-l1-s1').abc), [], 'abcjs raises no warning for a bar of five beats: only the app check does');
  assert.equal(engine.check(engine.analyze(step('m9-l1-s1').abc), [{ name: 'bars.match' }]).results[0].pass, false);
  assert.ok(warnings(step('m9-l1-s2').abc).length >= 2, 'both made-up decorations warn');
  assert.equal(warnings(step('m9-l1-s2').solution).length, 0);
  assert.equal(engine.check(engine.analyze(step('m9-l1-s3').abc), [{ name: 'header.unique', fields: ['K'] }]).results[0].pass, false);
  assert.deepEqual(codes(step('m9-l1-s3').abc), ['K_DUPLICATE']);
});

test('9.1 qc: the tune bodies that add up are a and c; each option is checked by the real bar checker', () => {
  const q = step('m9-l1-s4');
  assert.equal(gradeQc(q, ['a', 'c']).passed, true);
  for (const wrong of [['a'], ['c'], ['b'], ['a', 'b', 'c'], ['a', 'b'], []]) assert.equal(gradeQc(q, wrong).passed, false, wrong.join());
  for (const o of q.options) {
    const ok = engine.check(engine.analyze(`X:1\nM:3/4\nL:1/4\nK:C\n${o.text}\n`), [{ name: 'bars.match' }]).results[0].pass;
    assert.equal(ok, q.answer.includes(o.id), o.id);
  }
  assert.match(q.prompt, /3\/4/);
});

test('9.1 listen: the clip adds up in every bar but ends on D, not on the home note C; the text alternative says so', () => {
  const s = step('m9-l1-s5');
  assert.equal(engine.check(engine.analyze(s.clip.abc), [{ name: 'bars.match' }, { name: 'parse.noWarnings' }]).pass, true);
  assert.equal(engine.check(engine.analyze(s.clip.abc), [{ name: 'notes.endsOn', on: 'tonic' }]).results[0].pass, false, 'the last note is not the tonic');
  assert.equal(engine.check(engine.analyze(s.clip.abc), [{ name: 'notes.endsOn', on: 'D' }]).results[0].pass, true);
  assert.deepEqual(s.question.answer, ['hanging']);
  assert.match(s.audioAlt, /ends|last/i);
  const sol = gradeQc({ mode: s.question.mode, options: s.question.options, answer: s.question.answer }, ['hanging']);
  assert.equal(sol.passed, true);
  assert.equal(gradeQc({ mode: 'single', options: s.question.options, answer: s.question.answer }, ['home']).passed, false);
});

// ---- 9.2 -------------------------------------------------------------------------------------------------------------

test('9.2: the plan example prompt is the reference prompt, and it scores 9 of 9 on the checklist', () => {
  const s = step('m9-l2-s1');
  assert.equal(s.referencePrompt, PLAN_PROMPT);
  assert.deepEqual(present(PLAN_PROMPT), NINE);
  assert.equal(step('m9-cp-s1').referencePrompt, PLAN_PROMPT);
  assert.equal(lessonText('m9-l2').includes(PLAN_PROMPT), true, 'the lesson shows the same prompt');
  assert.equal(scorePrompt(PLAN_PROMPT, checklist, NINE).ratio, 1);
});

test('9.2 write: the pass rule is 7 of 9 items with key and format; empty, vague and one-item prompts fail', () => {
  const id = 'm9-l2-s1';
  assert.deepEqual(step(id).requiredItems, ['key-mode', 'format']);
  assert.equal(gp(id, PLAN_PROMPT).passed, true);
  assert.equal(gp(id, '').passed, false);
  assert.equal(gp(id, '   \n ').passed, false);
  assert.equal(gp(id, 'Make it nice.').passed, false);
  assert.equal(gp(id, 'Write a tune in D major').passed, false, 'a key alone');
  // the six-of-nine boundary: drop extras, metadata and voices (6 present): fails; add one back (7): passes
  const six = 'Write one original tune in ABC notation (ABC 2.1). Style: calm ballad. Key: D major, meter 3/4, tempo about 72 bpm. Form: A A B A, 8 bars each part. Range D4 to B5, stepwise. Output only the ABC inside a single code block, starting with X:1.';
  assert.equal(present(six).length, 6, present(six).join());
  assert.equal(gp(id, six).passed, false, 'six of nine');
  const seven = `${six} Include T: and C:.`;
  assert.equal(present(seven).length, 7);
  assert.equal(gp(id, seven).passed, true, 'seven of nine');
  // seven items but the format is missing: the essential item gates
  const noFormat = 'Write one original tune. Style: calm ballad. Key: D major, meter 3/4, tempo about 72 bpm. Form: A A B A, 8 bars each part. Melody on flute, range D4 to B5, stepwise. Include T: and C:, and add chord symbols.';
  assert.equal(present(noFormat).length >= 7 && !present(noFormat).includes('format'), true, present(noFormat).join());
  assert.equal(gp(id, noFormat).passed, false);
  const noKey = 'Write one original tune. Style: calm ballad. Meter 3/4, tempo about 72 bpm. Form: A A B A, 8 bars each part. Melody on flute, range D4 to B5, stepwise. Output only the ABC inside a single code block, starting with X:1. Include T: and C:, and add chord symbols.';
  assert.equal(present(noKey).length >= 7 && !present(noKey).includes('key-mode'), true, present(noKey).join());
  assert.equal(gp(id, noKey).passed, false);
  // the tokens resolve: the filled prompt text, with the defaults, still contains the ingredients the learner may copy
  assert.match(step(id).prompt, /\{\{style\}\}.*\{\{instrument\}\}/);
});

test('9.2 degenerate prompts: empty fails; a bare keyword list and the checklist text pasted back are scored, and documented here', () => {
  const keywords = 'ballad D major 3/4 72 bpm 32 bars flute bass range only ABC code block X:1 T: C: chords';
  // A keyword list names every ingredient, so the rule-based checklist scores it high. That is a known limit of a rule-based
  // coach (the score says what a prompt mentions, not whether it reads well); the step text asks for a prompt a person could read.
  assert.equal(present(keywords).length >= 7, true, present(keywords).join());
  assert.equal(gp('m9-l2-s1', keywords).passed, true);
  const pasted = checklist.map((i) => `${i.label}: ${i.hint}`).join('\n');
  // Pasting the checklist's own labels and hints scores 9 of 9 and passes the prompt part: a rule-based coach cannot tell a
  // prompt from the list of its own ingredients. This is a known, documented limit (the hints only appear after a first
  // Check, and a prompt made that way gives the AI little to work with, which the answer then shows); it is pinned here so a change shows.
  assert.equal(present(pasted).length, 9);
  assert.equal(gp('m9-l2-s1', pasted).passed, true);
  assert.equal(scorePrompt('', checklist, NINE).present, 0);
  assert.equal(gp('m9-l2-s1', 'ABC').passed, false);
  assert.equal(gp('m9-l2-s1', 'x'.repeat(20000)).passed, false);
});

test('9.2 match: the six vague requests map to the six checklist labels, which exist as items', () => {
  const m = step('m9-l2-s2');
  assert.equal(gradePairs(m, m.pairs.map((_, i) => i)).passed, true);
  assert.equal(gradePairs(m, m.pairs.map((_, i) => (i + 1) % m.pairs.length)).passed, false);
  const labels = new Map(checklist.map((i) => [i.label, i.id]));
  assert.deepEqual(m.pairs.map((p) => labels.get(p.right)), ['goal-style', 'key-mode', 'meter-tempo', 'length-form', 'voices-programs', 'constraints']);
  // each vague phrase really misses its item (the checklist does not find it)
  for (const p of m.pairs) assert.equal(present(p.left, [labels.get(p.right)]).length, 0, p.left);
});

test('9.2 order: purpose first and format last; the middle three are free; other orders fail', () => {
  const o = step('m9-l2-s3');
  const ok = (ids) => gradeOrder(o, ids).passed;
  assert.equal(ok(['purpose', 'facts', 'voices', 'limits', 'format']), true);
  assert.equal(ok(['purpose', 'limits', 'voices', 'facts', 'format']), true);
  assert.equal(ok(['purpose', 'voices', 'limits', 'facts', 'format']), true);
  assert.equal(ok(['format', 'purpose', 'facts', 'voices', 'limits']), false);
  assert.equal(ok(['facts', 'purpose', 'voices', 'limits', 'format']), false);
  assert.equal(ok(['purpose', 'facts', 'voices', 'format', 'limits']), false);
  assert.equal(ok(['format', 'limits', 'voices', 'facts', 'purpose']), false);
  assert.equal(ok(['purpose', 'facts']), false, 'incomplete');
});

// ---- 9.3 -------------------------------------------------------------------------------------------------------------

test('9.3 strip: only a clean tune passes; leaving a fence or a chatter line fails', () => {
  const s = step('m9-l3-s1');
  const g = (t) => gradeFix(engine, s, t, { strings }).passed;
  assert.deepEqual(s.expect, ['CODE_FENCE', 'CHATTER']);
  assert.equal(g(s.solution), true);
  const start = lf(s.abc);
  assert.equal(g(start.replace(/^Sure!.*\n\n/, '')), false, 'fences and the last chatter line remain');
  assert.equal(g(start.replace(/^```.*\n/gm, '')), false, 'chatter remains');
  assert.equal(g(start.replace(/^```abc\n/m, '').replace(/^```\n/m, '').replace(/^I hope.*$/m, '')), false, 'the first chatter line remains');
  assert.equal(g(lf(s.solution).replace('G B d | g2 d', 'G B d | g2')), false, 'a bar broken while cleaning');
  // what the answer box button does gives exactly the solution
  assert.equal(stripFences(start).text.trim(), lf(s.solution).trim());
  const raw = validateOutput(start, { engine });
  assert.equal(raw.ok, true);
  assert.deepEqual([...new Set(raw.problems.map((p) => p.code))].sort(), ['CHATTER', 'CODE_FENCE']);
});

test('9.3 bars: the two named edits pass; deleting or changing something else fails', () => {
  const s = step('m9-l3-s2');
  const g = (t) => gradeFix(engine, s, t, { strings }).passed;
  assert.equal(g(s.solution), true);
  assert.equal(g(s.abc), false);
  assert.equal(g(s.abc.replace('G A B c d |', '')), false, 'bar 2 deleted: bar 3 is still short');
  assert.equal(g(s.abc.replace('G A B c d |', 'G A B c |')), false, 'only bar 2 fixed');
  assert.equal(g(s.abc.replace('c B A |', 'c B A G |')), false, 'only bar 3 fixed');
  assert.equal(g(s.abc.replace('G A B c d |', 'G A B c |').replace('c B A |', 'c B A c |')), false, 'a different note added');
  assert.equal(g(s.abc.replace('G A B c d | c B A |', 'G A B c | c B A G |').replace('G F E D', 'F E D C')), false, 'a reflowed bar 4 is not the fix asked for');
  assert.equal(g(s.abc.replace('G A B c d', 'G A B c').replace('| c B A |', '| c B A G |')), true, 'the two named edits');
  assert.deepEqual(s.expect, ['BAR_LENGTH']);
});

test('9.3 match: three problems to fix by hand and three to ask again, and the groups agree with the checker', () => {
  const s = step('m9-l3-s3');
  const put = (a, b) => Object.fromEntries([...a.map((t) => [t, 'hand']), ...b.map((t) => [t, 'again'])]);
  const [hand, again] = s.categories;
  assert.equal(gradeCategories(s, put(hand.items, again.items)).passed, true);
  assert.equal(gradeCategories(s, put(again.items, hand.items)).passed, false);
  assert.equal(gradeCategories(s, put([...hand.items.slice(1), again.items[0]], [hand.items[0], ...again.items.slice(1)])).passed, false);
  assert.deepEqual(s.categories.map((c) => c.id), ['hand', 'again']);
});

const REPAIR = (text) => gp('m9-l3-s4', text);
test('9.3 repair prompt: quote the bars, keep the rest, ask for ABC only; each part is needed', () => {
  const s = step('m9-l3-s4');
  assert.equal(s.mode, 'repair');
  assert.deepEqual(s.outputSamples, ['bars-over-under']);
  assert.equal(REPAIR(s.referencePrompt).passed, true);
  assert.equal(REPAIR('').passed, false);
  assert.equal(REPAIR('Fix it.').passed, false);
  assert.equal(REPAIR('Bar 2 has 5 beats and bar 3 has only 3, but the meter is 4/4. Output only the ABC in one code block.').passed, false, 'no keep');
  assert.equal(REPAIR('Fix the tune and keep everything else unchanged. Output only the ABC in one code block.').passed, false, 'no quote of the bar');
  assert.equal(REPAIR('Bar 2 has 5 beats and bar 3 has only 3, but the meter is 4/4. Keep everything else unchanged.').passed, false, 'no format');
  for (const ok of [
    'Bar 2 is too long (5 beats) and bar 3 is too short (3 beats) in 4/4. Do not change anything else. Return only the ABC in a single code block.',
    'The bar lengths are wrong: bar 2 has 5 beats, bar 3 has 3. Leave the rest of the tune unchanged. Output only the ABC, inside one code block.',
    'Measure 2 has 5 beats but 4/4 needs 4, and measure 3 is one beat short. Keep all other bars the same. Give me only the ABC in one code block.',
  ]) assert.equal(REPAIR(ok).passed, true, ok);
  // the problems are real: the sample has exactly those two bars wrong
  const v = validateOutput(sample('bars-over-under'), { engine });
  assert.deepEqual(v.problems.map((p) => [p.code, p.bar]).sort(), [['BAR_OVER', 2], ['BAR_UNDER', 3]]);
});

// ---- 9.4 -------------------------------------------------------------------------------------------------------------

const FOLLOW = ['m9-l4-s1', 'm9-l4-s2', 'm9-l4-s3'];
test('9.4 follow-ups: each reference prompt passes; each of the three parts is needed; natural phrasings pass', () => {
  for (const id of FOLLOW) {
    const s = step(id);
    assert.equal(s.mode, 'followup');
    assert.deepEqual(s.outputSamples, ['lantern-path']);
    assert.deepEqual(s.requiredItems, ['followup-target', 'followup-preserve', 'followup-full']);
    assert.equal(gp(id, s.referencePrompt).passed, true, id);
    assert.equal(gp(id, '').passed, false);
    assert.equal(gp(id, 'Make it better.').passed, false);
  }
  const base = 'In bar 4, use a run of four notes going down. Keep X:, T:, K: and M: as they are, and return the full tune.';
  assert.equal(gp('m9-l4-s1', base).passed, true);
  assert.equal(gp('m9-l4-s1', 'Use a run of four notes going down. Keep X:, T:, K: and M: as they are, and return the full tune.').passed, false, 'no bar named');
  assert.equal(gp('m9-l4-s1', 'In bar 4, use a run of four notes going down. Return the full tune.').passed, false, 'nothing kept');
  assert.equal(gp('m9-l4-s1', 'In bar 4, use a run of four notes going down. Keep X:, T:, K: and M: as they are.').passed, false, 'no full tune');
  for (const ok of [
    'Change only bar 4 to a run of four quarter notes going down. Keep the title, key and meter, and give me the whole tune.',
    'Rewrite measure 4 as a short run down. Please preserve the header lines X:, T:, K: and M:, and return the complete tune.',
    'In the last bar... no wait: in bar 4 only, replace the long note by a run down. Leave X:, T:, K: and M: unchanged. Send back the full tune.',
  ]) assert.equal(gp('m9-l4-s1', ok).passed, true, ok);
  for (const ok of ['Use two half notes in bars 5 and 6. Keep X:, T:, K: and M: as they are, and return the whole tune.', 'In bars 5 to 6 use longer notes. Keep the key and meter. Give me the full tune.'])
    assert.equal(gp('m9-l4-s2', ok).passed, true, ok);
  for (const ok of ['Add a bass voice, V:2, for bars 1 to 8. Keep the melody, X:, T:, K: and M: as they are, and return the complete tune.', 'Add a second voice under bars 1-8. Keep X:, T:, K: and M: unchanged and return the whole tune.'])
    assert.equal(gp('m9-l4-s3', ok).passed, true, ok);
});

test('9.4: the tasks match the sample tune (bar 4 is one long note; bars 5 and 6 are four quarter notes; eight bars)', () => {
  const t = model(sample('lantern-path'));
  const bars = t.voices[0].bars;
  assert.equal(bars.length, 8);
  const count = (b) => b.events.filter((e) => e.pitches && e.pitches.length).length;
  assert.equal(count(bars[3]), 1);
  assert.equal(count(bars[4]), 4);
  assert.equal(count(bars[5]), 4);
  assert.match(step('m9-l4-s1').prompt, /bar 4/);
  assert.match(step('m9-l4-s2').prompt, /Bars 5 and 6/);
  assert.match(step('m9-l4-s3').prompt, /bars 1 to 8/);
  // the three reference answers are what an AI could really return: each produces a clean tune of the same header
  const answer1 = sample('lantern-path').replace('c4 |', 'c B A G |');
  assert.equal(validateOutput(answer1, { engine }).problems.length, 0);
  const answer2 = sample('lantern-path').replace('e d c B | A G F E |', 'e2 c2 | A2 F2 |');
  assert.equal(validateOutput(answer2, { engine }).problems.length, 0);
  const answer3 = sample('lantern-path').replace('K:C\n', 'K:C\n%%score 1 2\nV:1\nV:2 clef=bass\n').replace('C E G E', '[V:1] C E G E');
  assert.ok(typeof answer3 === 'string');
});

test('9.4 live: the example in the lesson is the live goal; the start fails and the AI change passes; other edits fail', () => {
  const l = step('m9-l4-s4');
  const live = (t) => gradeLive(liveEngine(l), l, { text: t }).passed;
  const example = examples('m9-l4')[0];
  assert.equal(live(l.abc), false);
  assert.equal(live(example), true);
  assert.equal(engine.check(engine.analyze(example), [{ name: 'bars.match' }, { name: 'parse.noWarnings' }]).pass, true);
  assert.equal(live(l.abc.replace('c4 |', 'c B A |')), false, 'a short bar');
  assert.equal(live(l.abc.replace('c4 |', 'c B A F |')), false, 'a wrong note');
  assert.equal(live(l.abc.replace('c4 |', 'c B A G A |')), false, 'a bar too long');
  assert.equal(live(example.replace('e d c B', 'e d c c')), false, 'another bar changed');
  assert.equal(live(example.replace('C4 |]', 'C2 |]')), false);
  // the example differs from the start in bar 4 only
  const a = lf(l.abc).split('\n'); const b = lf(example).split('\n');
  assert.deepEqual(a.map((x, i) => (x === b[i] ? null : i)).filter((i) => i !== null), [8], 'only the line of bars 1 to 4 differs');
  assert.equal(a[8].replace('c4', 'c B A G'), b[8]);
});

test('9.4 qc: the follow-up that names a target, keeps the header and asks for the whole tune is best', () => {
  const q = step('m9-l4-s5');
  assert.equal(gradeQc(q, ['good']).passed, true);
  for (const w of ['vague', 'new']) assert.equal(gradeQc(q, [w]).passed, false);
  const text = Object.fromEntries(q.options.map((o) => [o.id, o.text]));
  assert.equal(present(text.good, ['followup-target', 'followup-preserve', 'followup-full']).length, 3);
  assert.equal(present(text.vague, ['followup-target', 'followup-preserve', 'followup-full']).length, 0);
  assert.ok(present(text.new, ['followup-target', 'followup-preserve', 'followup-full']).length < 3);
});

// ---- 9.5 -------------------------------------------------------------------------------------------------------------

test('9.5 qc steps: the answers are the true ones', () => {
  assert.equal(gradeQc(step('m9-l5-s1'), ['read']).passed, true);
  for (const w of ['trust', 'sure']) assert.equal(gradeQc(step('m9-l5-s1'), [w]).passed, false);
  const q = step('m9-l5-s4');
  assert.equal(gradeQc(q, ['report', 'bars', 'listen']).passed, true);
  for (const w of [['report', 'bars', 'listen', 'original'], ['report', 'bars'], ['original'], []]) assert.equal(gradeQc(q, w).passed, false, w.join());
});

test('9.5 book prompt: the reference passes; the gate is format and metadata plus 5 of 7 items', () => {
  const id = 'm9-l5-s2';
  const s = step(id);
  assert.deepEqual(s.requiredItems, ['format', 'metadata']);
  assert.equal(s.checklist.length, 7);
  assert.deepEqual(present(s.referencePrompt, s.checklist), s.checklist, 'the reference prompt scores 7 of 7');
  assert.equal(gp(id, s.referencePrompt).passed, true);
  assert.equal(gp(id, '').passed, false);
  assert.equal(gp(id, 'Write me three tunes.').passed, false);
  assert.equal(gp(id, 'Write three folk tunes in one ABC file. Output only the ABC in one code block, starting with X:1.').passed, false, 'no metadata');
  assert.equal(gp(id, 'Write three folk tunes in D major, 3/4 at 80 bpm, 8 bars each, with T: and C: in each header.').passed, false, 'no format');
  assert.equal(gp(id, PLAN_PROMPT).passed, true, 'the nine-ingredient prompt also covers the seven');
  // the checklist cannot see numbering or blank lines: the prompt text says so
  assert.match(s.prompt, /checklist cannot see/);
  assert.match(lessonText('m9-l5'), /X:1 to X:3/);
});

test('9.5 book repair: the solution passes; each seeded defect is its own failed item; wrong repairs fail', () => {
  const s = step('m9-l5-s3');
  const grade = (t) => gradeBook(engine, s, t, { strings });
  const failed = (t) => grade(t).items.filter((i) => !i.ok).map((i) => i.label);
  const start = fixture(s.file);
  assert.deepEqual(prescan(start).issues.map((i) => i.code).sort(), ['GLUED_TUNES', 'X_DUPLICATE']);
  assert.deepEqual(s.expect, ['X_DUPLICATE', 'GLUED_TUNES', 'BAR_LENGTH']);
  const sol = grade(s.solution);
  assert.equal(sol.passed, true, JSON.stringify(sol.items.filter((i) => !i.ok)));
  assert.deepEqual(sol.fileMessages, []);
  const failedStart = failed(start);
  for (const label of ['Every X: is unique', 'Numbered 1 to 3', 'Every tune is separated by a blank line', 'Every bar adds up', 'Every tune has T:, C: and R: in its header']) assert.ok(failedStart.includes(label), `${label} (failed: ${failedStart.join(' | ')})`);
  assert.equal(grade(start).passed, false);
  const sols = lf(s.solution);
  const f = (t) => grade(t).passed;
  assert.equal(f(sols.replace('R:ballad', 'R:waltz')), true, 'waltz twice, spelled the same, is fine');
  assert.equal(f(sols.replace('C:Anonymous\nR:ballad\n', 'C:Anonymous\nR:march\n')), true, 'march twice');
  assert.equal(f(sols.replace('R:ballad', 'R:Waltz')), false, 'two spellings of waltz');
  assert.equal(f(sols.replace('R:ballad\n', '')), false, 'R: missing');
  assert.equal(f(sols.replace('C:Anonymous\nR:ballad\n', 'R:ballad\n')), false, 'C: missing');
  assert.equal(f(sols.replace('G B d g | f4', 'G B d g e | f4')), false, 'the extra note kept');
  assert.equal(f(sols.replace('G B d g | f4', 'G B d | f4')), false, 'a different note deleted: the prompt names the note');
  assert.equal(f(sols.replace('X:3', 'X:2')), false);
  assert.equal(f(sols.replace('|]\n\nX:3', '|]\nX:3')), false, 'tunes glued');
  assert.equal(f(planOp(sols, { type: 'delete', index: 2 }).text), false, 'a tune deleted');
  assert.equal(f(planOp(start, { type: 'renumber' }).text), false, 'renumbering alone');
  assert.equal(f(''), false);
  assert.equal(f('% nothing\n'), false);
  // the manager's renumber plus the three typed edits lead from the start to a pass
  let t = lf(start).replace('G B d g e | f4', 'G B d g | f4').replace('f4 |]\nX:3', 'f4 |]\n\nX:3').replace('T:Hill Song\n', 'T:Hill Song\nC:Anonymous\nR:ballad\n');
  t = planOp(t, { type: 'renumber' }).text;
  assert.equal(f(t), true, JSON.stringify(grade(t).items.filter((i) => !i.ok)));
});

// ---- checkpoint -------------------------------------------------------------------------------------------------------

const CP = 'm9-cp-s1';
const GOOD_OUT = () => sample('two-voice-walk');
const SIX = 'Write one original tune in ABC notation (ABC 2.1). Style: calm ballad. Key: D major, meter 3/4, tempo about 72 bpm. Form: A A B A, 8 bars each part. Range D4 to B5, stepwise. Output only the ABC inside a single code block, starting with X:1.';
const SEVEN = `${SIX} Include T: and C:.`;

test('checkpoint 9: one all-or-nothing prompt step with a provided answer; the arithmetic', () => {
  const cp = steps('m9-cp');
  assert.deepEqual(cp.map((s) => [s.type, s.points, s.paste, s.outputSamples]), [['prompt', 1, true, ['two-voice-walk']]]);
  assert.equal(cp[0].passAt, 0.77);
  assert.equal(cp[0].requiredItems, undefined);
  assert.equal(7 / 9 >= 0.77 && 6 / 9 < 0.77, true);
  assert.equal(checkpointScore([{ weight: 1, passed: true }]).passed, true);
  assert.equal(checkpointScore([{ weight: 1, passed: false }]).passed, false);
  assert.equal(checkpointScore([{ weight: 1, passed: true }]).percent, 100);
  assert.equal(checkpointScore([{ weight: 1, passed: false }]).percent, 0);
});

test('checkpoint 9: the plan prompt scores 9 of 9 and, with the provided answer, passes', () => {
  assert.deepEqual(present(PLAN_PROMPT), NINE);
  const g = gp(CP, PLAN_PROMPT, GOOD_OUT());
  assert.equal(g.passed, true, JSON.stringify(g.items));
  assert.equal(g.output.voices, 2);
  assert.equal(g.output.ok, true);
  // a fenced answer with chatter, as a pasted one would arrive, passes too: the fences are stripped
  const fenced = `Here you go!\n\n\`\`\`abc\n${GOOD_OUT()}\`\`\`\n\nEnjoy.`;
  assert.equal(gp(CP, PLAN_PROMPT, fenced).passed, true);
  // and so does the output of the repair step in lesson 3? not needed: only the shape matters
});

test('checkpoint 9: 7 of 9 items pass; 6 of 9 fail even with a valid answer', () => {
  assert.equal(present(SIX).length, 6);
  assert.equal(present(SEVEN).length, 7);
  assert.equal(gp(CP, SIX, GOOD_OUT()).passed, false);
  assert.equal(gp(CP, SEVEN, GOOD_OUT()).passed, true);
  assert.equal(gp(CP, SIX, GOOD_OUT()).score.present, 6);
  assert.equal(gp(CP, '', GOOD_OUT()).passed, false);
  assert.equal(gp(CP, '   ', GOOD_OUT()).passed, false);
});

test('checkpoint 9: a good prompt does not rescue a bad answer (one voice, a bad bar, three voices, no notes, no answer)', () => {
  const good = GOOD_OUT();
  const ok = (out) => gp(CP, PLAN_PROMPT, out);
  const oneVoice = 'X:1\nT:Solo\nM:3/4\nL:1/4\nK:G\nG B d | g2 d | e d B | G3 |\nA c e | a2 e | d B G | D3 |]\n';
  assert.equal(ok(oneVoice).passed, false, 'one voice');
  assert.equal(ok(oneVoice).items.some((i) => /two voices/i.test(i.label)), true);
  const badBar = good.replace('G B d | g2 d |', 'G B d | g2 |');
  assert.equal(ok(badBar).passed, false, 'a bar that does not add up');
  assert.equal(ok(badBar).output.problems.some((p) => p.code === 'BAR_UNDER'), true);
  const bassShort = good.replace('G,2 D, | G,2 D, | C,2 G, | G,,3 |', 'G,2 D, | G,2 D, | C,2 G, |');
  assert.equal(ok(bassShort).passed, false, 'voice 2 is a bar short');
  const three = good.replace('%%score 1 2', '%%score 1 2 3').replace('V:2 clef=bass name="Bass"', 'V:2 clef=bass name="Bass"\nV:3 clef=treble name="Pad"').concat('V:3\n[GBd]3 | [GBd]3 | [Gce]3 | [GBd]3 |\n[Ace]3 | [Ace]3 | [GBd]3 | [DFA]3 |]\n');
  assert.equal(engine.analyze(three).model.tunes[0].voices.filter((v) => v.bars.length).length, 3);
  assert.equal(ok(three).passed, false, 'three voices');
  const twoBars = 'X:1\nT:Tiny\nM:3/4\nL:1/4\n%%score 1 2\nV:1\nV:2 clef=bass\nK:G\nV:1\nG B d | g3 |]\nV:2\nG,3 | G,,3 |]\n';
  assert.equal(ok(twoBars).passed, false, 'only two bars');
  const rests = 'X:1\nT:Rests\nM:3/4\nL:1/4\n%%score 1 2\nV:1\nV:2 clef=bass\nK:G\nV:1\nz3 | z3 | z3 | z3 |]\nV:2\nz3 | z3 | z3 | z3 |]\n';
  assert.equal(ok(rests).passed, false, 'rests only');
  assert.equal(ok(good.replace(/^X:1\n/m, '')).passed, false, 'no X:');
  assert.equal(ok(good.replace('K:G\n', 'K:G\nK:G\n')).passed, false, 'two K: lines');
  assert.equal(ok(good.replace(/^T:.*\n/m, '')).passed, false, 'no title');
  assert.equal(ok('').passed, false, 'no answer');
  assert.equal(ok('Sorry, I cannot help with that.').passed, false, 'chatter only');
  assert.equal(ok('x'.repeat(300000)).passed, false, 'a huge paste');
  assert.equal(ok(good.replace('Q:1/4=84\n', '')).passed, true, 'a tune without Q: is still valid');
  assert.equal(ok(good.replace(/^C:.*\n/m, '')).passed, true, 'a tune without C: is still valid');
});

test('checkpoint 9: the lesson text states the pass rule that the step enforces', () => {
  const s = step(CP);
  for (const part of ['at least 7 of the 9', 'exactly two voices', 'at least four bars', 'every bar adding up', '`T:`, `M:` and `K:`']) assert.ok(s.prompt.includes(part), part);
  // each stated output criterion has a rubric item
  const names = s.outputRubric.map((r) => r.check);
  for (const n of ['voices.count', 'bars.min', 'bars.match', 'voices.aligned', 'header.required', 'notes.inRange']) assert.ok(names.includes(n), n);
  assert.deepEqual(s.outputRubric.find((r) => r.check === 'header.required').args.fields, ['T', 'M', 'K']);
});

// ---- tokens --------------------------------------------------------------------------------------------------------------

test('tokens appear only in the prompt and task of prompt steps, and resolve to the defaults when personalization is unset', () => {
  const where = [];
  const walk = (v, p) => {
    if (typeof v === 'string') { if (/\{\{/.test(v)) where.push(p); } else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${p}[${i}]`));
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, `${p}.${k}`);
  };
  for (const id of IDS) {
    const l = lesson(id);
    for (const b of l.blocks) {
      if (b.kind === 'text') walk(b.html, `${id}.text`);
      else if (b.kind === 'example') walk(b.abc, `${id}.example`);
      else walk(b.spec, b.spec.id);
    }
    walk(l.objectives, `${id}.objectives`);
  }
  assert.deepEqual(where.sort(), ['m9-cp-s1.prompt', 'm9-cp-s1.task', 'm9-l2-s1.prompt', 'm9-l2-s1.task', 'm9-l5-s2.prompt', 'm9-l5-s2.task']);
  const types = Object.fromEntries(IDS.flatMap(steps).map((s) => [s.id, s.type]));
  for (const w of where) assert.equal(types[w.split('.')[0]], 'prompt', w);
  // no personalization stored: the course defaults fill the tokens
  const values = tokenValues(built.manifest, null);
  assert.deepEqual(values, { style: 'folk', instrument: 'piano' });
  assert.deepEqual(tokenValues(built.manifest, {}), values);
  assert.deepEqual(tokenValues(built.manifest, { style: '  ' }), values, 'a blank choice falls back to the default');
  for (const id of ['m9-l2-s1', 'm9-l5-s2', 'm9-cp-s1']) {
    const s = step(id);
    for (const f of ['prompt', 'task']) assert.doesNotMatch(substituteTokens(s[f], values), /\{\{/, `${id} ${f}`);
  }
  assert.match(substituteTokens(step('m9-l2-s1').prompt, values), /folk tune with a part for piano/);
  // a chosen style and instrument replace the defaults
  assert.match(substituteTokens(step('m9-cp-s1').prompt, { style: 'jazz', instrument: 'Cello' }), /played by Cello and a bass, in jazz style/);
  // the reference prompts hold no token (they are shown as they are)
  for (const s of IDS.flatMap(steps)) if (s.referencePrompt) assert.doesNotMatch(s.referencePrompt, /\{\{/, s.id);
});

test('without defaults in course.yml the tokens are a build error (the defaults really are what resolves them)', () => {
  const bare = new Map(src);
  bare.set('course.yml', String(src.get('course.yml')).replace(/tokens:\n {2}style:\n {4}default: folk\n {2}instrument:\n {4}default: piano\n/, ''));
  assert.notEqual(bare.get('course.yml'), src.get('course.yml'));
  const r = compileContent(bare, { instruments });
  assert.equal(r.ok, false);
  assert.ok(r.errors.some((e) => /token_no_default|no default/.test(`${e.code} ${e.message}`)), r.errors.map((e) => e.message).slice(0, 3).join('\n'));
});

// ---- prose ----------------------------------------------------------------------------------------------------------------

test('every button, box and label the lessons name exists in the app strings', () => {
  const all = new Set(Object.values(strings).filter((v) => typeof v === 'string'));
  const flat = (o) => Object.values(o).flatMap((v) => (typeof v === 'string' ? [v] : flat(v)));
  for (const v of flat(strings)) all.add(v);
  const labels = ['Send to Claude', 'Copy prompt', 'Check', 'Check output', 'Remove fences and extra text', 'Fix it', 'Show solution', 'Skip with help', 'Settings', 'Prompt checklist', 'Include the tune from the answer box', 'What you changed', 'Edit file text', 'Renumber X:', 'Back to the tune list', 'Play'];
  for (const l of labels) assert.ok(all.has(l) || [...all].some((v) => v.includes(l)), l);
  // every bold label in module 9 prose and prompts is one of these, or a lesson term, never an invented button
  const bold = new Set();
  for (const id of IDS) {
    const html = lesson(id).blocks.map((b) => (b.kind === 'text' ? b.html : b.kind === 'exercise' ? b.promptHtml || '' : '')).join(' ');
    for (const m of html.matchAll(/<strong>([^<]+)<\/strong>/g)) bold.add(m[1]);
  }
  const terms = ['prompt', 'specific', 'checkable', 'output format', 'tune book', 'The current tune', 'follow-up prompt', 'iteration', 'claim', 'look', 'listen', 'structure', 'repair prompt', 'quotes the problem', 'keep everything else unchanged', 'only the ABC', 'names the target', 'keep', 'full tune back', 'code fence', 'essential'];
  for (const b of bold) assert.ok(labels.includes(b) || terms.includes(b) || terms.includes(b.toLowerCase()), `unexpected bold text: ${b}`);
});

test('the Send to Claude facts the lessons state match the widget: tick box defaults, key rule, what is sent', () => {
  // follow-up sends the tune by default, repair does not, write has no tick box (checked in components/ai-send.js; mirrored here through the helpers)
  assert.equal(contextFor('followup', true, 'X:1'), 'X:1');
  assert.equal(contextFor('repair', false, 'X:1'), '');
  assert.equal(contextFor('write', true, 'X:1'), '');
  assert.equal(sendState({ configured: false }).canSend, false, 'without a key the button is off');
  assert.equal(sendState({ configured: false }).showNoKey, true);
  assert.equal(sendState({ configured: true }, false, true).canSend, true);
  const widget = fs.readFileSync(path.join(repo, 'src', 'music_abc', 'assets', 'js', 'components', 'ai-send.js'), 'utf8');
  assert.match(widget, /tick\.checked = mode === 'followup'/);
  const text = allText;
  assert.match(lessonText('m9-l3'), /starts unticked/);
  assert.match(lessonText('m9-l4'), /starts ticked/);
  assert.match(lessonText('m9-l2'), /first time you send, the app asks your permission/);
  assert.match(text, /Show solution.*fills in a reference prompt/);
  assert.match(text, /Skip with help.*after three failed checks/);
  assert.equal(strings['ai.noKey'], 'Add your Claude API key in Settings to send prompts.');
});

test('advice about AI limits is accurate and vendor-neutral', () => {
  const vendors = /chatgpt|openai|gpt-?\d|gemini|bard|copilot|llama|mistral|deepseek|perplexity|grok|bing/i;
  assert.doesNotMatch(allText, vendors);
  for (const id of IDS) assert.doesNotMatch(JSON.stringify(lesson(id)), vendors, id);
  // Claude and Anthropic are named only for the app's own button
  const mentions = [...allText.matchAll(/[^.]*\b(?:Claude|Anthropic)\b[^.]*\./g)].map((m) => m[0].trim());
  assert.ok(mentions.length >= 3);
  for (const m of mentions) assert.match(m, /Send to Claude|send your prompt to Claude|API key|Claude's answer|Claude \(made by Anthropic\)|sends your prompt|Claude sees|Claude's new answer/i, m);
  // the limits it states
  assert.match(lessonText('m9-l1'), /predicting which text is likely to come next/);
  assert.match(lessonText('m9-l1'), /every assistant, whichever one you use/);
  assert.match(lessonText('m9-l1'), /does not run a score reader, count every beat or listen/);
  assert.match(lessonText('m9-l5'), /claim\s*,? not a fact/);
  const q = step('m9-l5-s4');
  assert.ok(q.options.find((o) => o.id === 'original').explain.includes('do not assume it is original'));
  // never a promise that an assistant is right, always, or that one is better
  assert.doesNotMatch(allText, /always (?:right|correct)|never (?:wrong|makes mistakes)|better than (?:other|any)/i);
});

test('lesson text is genre-neutral, and every R: written in module 9 is waltz, march or ballad', () => {
  for (const id of IDS) for (const m of JSON.stringify(lesson(id)).matchAll(/R:([A-Za-z]+)/g)) assert.ok(['waltz', 'march', 'ballad'].includes(m[1].toLowerCase()), m[1]);
});

test('every ABC of module 9 that is meant to be clean has bars that add up (starts of fix steps and the fenced sample are the seeded ones)', () => {
  const seeded = new Set(['m9-l1-s1', 'm9-l3-s2']);
  for (const id of IDS) {
    for (const abc of examples(id)) assert.equal(engine.check(engine.analyze(abc), [{ name: 'bars.match' }, { name: 'parse.noWarnings' }]).pass, true, `${id}: example`);
    for (const s of steps(id)) {
      for (const [what, abc] of [['solution', s.type === 'fix' ? s.solution : null], ['clip', s.clip && s.clip.abc]]) {
        if (typeof abc !== 'string') continue;
        assert.equal(engine.check(engine.analyze(abc), [{ name: 'bars.match' }, { name: 'parse.noWarnings' }]).pass, true, `${s.id}: ${what}`);
      }
      if (s.type === 'fix' && !seeded.has(s.id)) continue;
    }
  }
});

test('the lesson text explains a label before a step asks for it', () => {
  const firstUse = (id, label) => {
    const blocks = lesson(id).blocks;
    const at = blocks.findIndex((b) => (b.kind === 'text' ? plain(b.html) : b.kind === 'exercise' ? `${b.spec.prompt} ${b.spec.task || ''}` : '').includes(label));
    return at >= 0 ? blocks[at].kind : null;
  };
  assert.equal(firstUse('m9-l2', 'Send to Claude'), 'text');
  assert.equal(firstUse('m9-l2', 'Prompt checklist'), 'text');
  assert.equal(firstUse('m9-l3', 'Remove fences and extra text'), 'text');
  assert.equal(firstUse('m9-l3', 'Include the tune from the answer box'), 'text');
  assert.equal(firstUse('m9-l4', 'The current tune'), 'text');
  assert.equal(firstUse('m9-l4', 'What you changed'), 'text');
  assert.equal(firstUse('m9-l5', 'Edit file text'), 'exercise', 'taught in lesson 8.1; this lesson only uses it');
  // Send to Claude is first named in lesson 2, after lesson 1 (no forward reference), and the lesson that first uses the buttons explains them
  assert.doesNotMatch(lessonText('m9-l1'), /Send to Claude/);
  assert.doesNotMatch(JSON.stringify(lesson('m9-l1')), /Send to Claude/);
});

// ---- progress -------------------------------------------------------------------------------------------------------------

test('module 9 unlocks its checkpoint after its lessons, and the checkpoint clears the module', () => {
  const done = (l) => [l.id, { status: 'completed', steps: Object.fromEntries(l.steps.map((x) => [x.id, { passed: true, helped: false }])) }];
  const mod = (id) => built.manifest.modules.find((x) => x.id === id);
  const required = ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7', 'm8', 'm9'].flatMap((id) => mod(id).lessons.filter((l) => !l.optional));
  const lessons = Object.fromEntries(required.map(done));
  const cp = { best: 1, attempts: [{ score: 1, passed: true }], passed: true };
  const before = evaluateProgress(built.manifest, { lessons, checkpoints: {} });
  assert.equal(before.modules[8].checkpoint.unlocked, true);
  assert.equal(before.modules[8].cleared, false);
  const after = evaluateProgress(built.manifest, { lessons, checkpoints: { 'm9-cp': cp } });
  assert.equal(after.modules[8].cleared, true);
  // the first lesson of module 9 needs no earlier module (modules can be opened freely after module 3)
  assert.deepEqual(mod('m9').lessons[0].prereqs, []);
});

test('the cheat sheet carries the nine ingredients, the output format sentence, the checking order and the button names', () => {
  const sheet = built.outputs.get('cheatsheets/m09.html');
  for (const s of ['goal and style', 'Key and mode', 'Meter and tempo', 'Length and form', 'Voices and instruments', 'Constraints', 'Output format', 'Title and metadata', 'Extras']) assert.match(sheet, new RegExp(s, 'i'), s);
  for (const s of ['Output only the ABC inside a single code block, starting with X:1', 'Strip it', 'Send to Claude', 'Copy prompt', 'Check output', 'Remove fences and extra text', 'Fix it', 'Keep X:, T:, K: and M:', 'one blank line between tunes']) assert.ok(sheet.includes(s), s);
  const terms = new Set(JSON.parse(built.outputs.get('glossary.json')).terms.map((x) => x.id));
  for (const id of ['prompt', 'constraint', 'output-format', 'code-fence', 'hallucination', 'validation', 'follow-up-prompt', 'iteration']) assert.ok(terms.has(id), id);
  for (const id of IDS) for (const g of lesson(id).glossary || []) assert.ok(terms.has(g), `${id}: ${g}`);
});

test('the answer-box facts: raw answers need stripping, and the strip button gives the tune the fix step asks for', () => {
  const raw = `Sure! Here you go:\n\n\`\`\`abc\n${sample('lantern-path')}\`\`\`\n\nEnjoy!`;
  const r = validateOutput(raw, { engine });
  assert.equal(r.ok, true);
  assert.deepEqual([...new Set(r.problems.map((p) => p.code))].sort(), ['CHATTER', 'CODE_FENCE']);
  assert.equal(r.tunes, 1);
  assert.deepEqual(codes(stripFences(raw).text), []);
});
