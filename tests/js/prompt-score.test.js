// Prompt scoring (rules from content/data/prompt-checklist.yml), fence stripping, output validation and the prompt grader.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import yaml from 'js-yaml';
import { loadAbcjs } from './helpers/load-abcjs.js';
import { createEngine } from '../../src/music_abc/assets/js/validators/index.js';
import { gradeFix } from '../../src/music_abc/assets/js/validators/grade-edit.js';
import {
  scorePrompt, promptPasses, stripFences, validateOutput, validateChecklist, fixSpecFor, gradePrompt, MAX_PROMPT_CHARS, MAX_OUTPUT_CHARS,
} from '../../src/music_abc/assets/js/validators/prompt-score.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const strings = JSON.parse(fs.readFileSync(path.join(root, 'src/music_abc/assets/strings/en.json'), 'utf8'));
const checklist = yaml.load(fs.readFileSync(path.join(root, 'content/data/prompt-checklist.yml'), 'utf8')).items;
const engine = createEngine(loadAbcjs(), { strings });
const NINE = ['goal-style', 'key-mode', 'meter-tempo', 'length-form', 'voices-programs', 'constraints', 'format', 'metadata', 'extras'];
const score = (text, ids = NINE, opts) => scorePrompt(text, checklist, ids, opts);
const presentIds = (text, ids = NINE) => score(text, ids).items.filter((i) => i.present).map((i) => i.id);

// content plan 9.2
const REFERENCE = 'Write one original tune in ABC notation (ABC 2.1). Style: calm acoustic ballad. Key: D major, meter 3/4, tempo about 72 bpm (Q:1/4=72). Form: A A B A, 8 bars each part (32 bars). Two voices: melody (V:1, flute, %%MIDI program 73) and bass (V:2, acoustic bass or cello). Melody range D4 to B5, stepwise with some leaps up to a 5th, add chord symbols. Output only the ABC inside a single code block, starting with X:1, include T: and C:. Make sure every bar adds up to 3 quarter notes.';

test('the checklist data is valid (the compiler runs the same check)', () => {
  assert.deepEqual(validateChecklist(checklist), []);
  assert.equal(checklist.length, 14);
  for (const id of NINE) assert.ok(checklist.some((i) => i.id === id), id);
});

test('the content plan reference prompt scores 9 of 9, with evidence for each item', () => {
  const s = score(REFERENCE);
  assert.equal(s.present, 9);
  assert.equal(s.total, 9);
  assert.equal(s.ratio, 1);
  assert.equal(s.percent, 100);
  for (const i of s.items) { assert.equal(i.present, true, i.id); assert.ok(i.evidence.length > 0 && i.evidence.length <= 60, i.id); assert.deepEqual(i.missing, []); }
  assert.deepEqual(s.requiredMissing, []);
});

const GOOD = [
  REFERENCE,
  'Compose a lively Irish jig for fiddle. Key of G major, 6/8 time, tempo 120 bpm. 16 bars in AABB form. One voice (violin, %%MIDI program 40), avoid leaps larger than an octave, range G3 to D5. Return only valid ABC 2.1 in one code block starting with X:1. Include T: and C: lines and add chord symbols. Every bar must add up.',
  'I need a sad waltz in A minor for solo piano. Meter 3/4, Q:1/4=90. 24 bars, form ABA. Right hand melody and left hand accompaniment. Keep the rhythm simple, stepwise motion mostly, no more than two octaves. Give me just the ABC in a single code block, begin with X:1. Title it "Rain on glass", composer unknown, and include lyrics.',
  'Write a cheerful march in F major for brass quartet (trumpet, horn, trombone, tuba), 2/4 at 110 bpm, 32 bars: verse, chorus. Avoid syncopation. Only ABC 2.1 in a code block, no explanations, starting with X:1, bars must add up, with T: and C: fields and dynamics.',
  'Please create a dreamy lullaby for guitar in E minor. Time signature 6/8, tempo Q:3/8=60. Length: 16 measures. Melody and bass line, range E3 to E5, quarter notes and eighth notes only, ending on the tonic. Return only ABC, one code block, start with X:1; every measure should add up. Add a title and chord symbols.',
  'Style: baroque dance. Key: Bb major. Meter: 4/4. Tempo: allegro, about 132 bpm. Form: binary, 8 bars per section. Voices: two voices, harpsichord program 6 for both. Constraints: avoid chromatic notes, stepwise with leaps no larger than a fifth. Format: output only ABC in a code block starting with X:1. Metadata: T: and C:. Extras: ornaments.',
  'A peaceful hymn for choir in D major, 4/4, tempo 66 bpm, 16 bars (AABA). Four voices (soprano, alto, tenor, bass). Voice range within one octave and a half, no leaps above a sixth. Reply with only valid ABC in one code block starting with X:1. Include T: and C: and w: lyrics.',
  'Write a bluesy tune in C mixolydian for saxophone and bass, 12/8 at 80 bpm, 12 bars, with a repeat. Avoid rests longer than a beat. Output just the ABC 2.1 inside a code block; X:1 first; every bar adds up. Please add a title (T:) and chord symbols.',
];
const BAD = [
  'make it nice',
  'write a song',
  'Give me some music please',
  'abc',
  'Compose something good',
  'a tune in C',
  'I want a tune',
  'can you write a melody?',
  'Write me a happy song',
  'More notes',
];

test('corpus: good prompts score at least 7 of 9, bad prompts at most 2', () => {
  assert.ok(GOOD.length >= 8 && BAD.length >= 8);
  for (const p of GOOD) assert.ok(score(p).present >= 7, `${score(p).present}/9 for: ${p.slice(0, 50)} (missing ${score(p).items.filter((i) => !i.present).map((i) => i.id)})`);
  for (const p of BAD) assert.ok(score(p).present <= 2, `${score(p).present}/9 for: ${p}`);
});

test('"make it nice" scores low and every item reports a hint', () => {
  const s = score('make it nice');
  assert.equal(s.present, 0);
  assert.equal(s.ratio, 0);
  assert.ok(s.items.every((i) => !i.present && i.hint.length > 10 && i.evidence === ''));
  assert.equal(score('Make it a calm ballad').present, 1);
});

test('items need what they promise: meter and tempo both, format at least two of four parts', () => {
  assert.deepEqual(presentIds('Use 3/4.'), []);
  assert.deepEqual(score('Use 3/4.').items.find((i) => i.id === 'meter-tempo').missing, ['tempo']);
  assert.deepEqual(presentIds('Use 3/4 at 80 bpm.'), ['meter-tempo']);
  assert.deepEqual(presentIds('Output only the ABC.', ['format']), []);
  assert.deepEqual(presentIds('Output only the ABC, start with X:1.', ['format']), ['format']);
  assert.deepEqual(presentIds('Use the key of D', ['key-mode']), ['key-mode']);
  assert.deepEqual(presentIds('Bb minor', ['key-mode']), ['key-mode']);
  assert.deepEqual(presentIds('K:Am', ['key-mode']), ['key-mode']);
});

test('negatives: unrelated numbers and words are not music facts', () => {
  const noise = [
    'I have 3 cats', 'version 2.1', 'Released on 12/4/2020, build 3/4/2021.', 'The date is 2024-12-01', 'Call 555-1234 at 9',
    'page 12 of 34', 'I need 2 apples and 4 pears', 'Add 3/4 cup of sugar', 'It was 1/4 full', 'A major problem is that I forgot', 'a b c',
    'Version 1.2.3 of the 2/4.5 plan', 'chapter 4/2024', 'I am 30 years old and 120 kg',
  ];
  for (const text of noise) assert.deepEqual(presentIds(text), [], text);
  // and the rule that was nearest to firing names what is missing
  assert.deepEqual(score('Add 3/4 cup of sugar').items.find((i) => i.id === 'meter-tempo').missing, ['meter', 'tempo']);
  assert.equal(score('Time 3/4. Then more.').items.find((i) => i.id === 'meter-tempo').missing.includes('meter'), false);
});

test('repair and follow-up checklists', () => {
  const repair = ['repair-quote', 'repair-keep', 'format'];
  assert.equal(score('Bar 3 has 5 beats but the meter is 4/4. Fix only that bar and keep everything else unchanged. Output only the ABC in one code block.', repair).present, 3);
  assert.deepEqual(presentIds('fix it', repair), []);
  assert.deepEqual(presentIds('Bar 3 is wrong', repair), ['repair-quote']);
  assert.deepEqual(presentIds('Fix the bar', repair), []);
  const follow = ['followup-target', 'followup-preserve', 'followup-full'];
  assert.equal(score('Change bars 5 to 8 so they end higher. Keep X:, T:, K: and M: as they are, and return the full tune.', follow).present, 3);
  assert.deepEqual(presentIds('Make the last bar end on a high note.', follow), ['followup-target']);
  assert.deepEqual(presentIds('make it better', follow), []);
});

test('scorePrompt: subsets, unknown ids, weights, requiredItems and empty input', () => {
  const s = score(REFERENCE, ['key-mode', 'nope']);
  assert.deepEqual(s.unknown, ['nope']);
  assert.equal(s.total, 1);
  const weighted = scorePrompt('Key: D major.', [
    { id: 'a', label: 'A', weight: 3, regex: 'major' }, { id: 'b', label: 'B', weight: 1, rules: [{ keywords: ['bpm'] }] },
  ], ['a', 'b']);
  assert.equal(weighted.ratio, 0.75);
  assert.equal(weighted.percent, 75);
  const req = score('A calm tune', ['goal-style', 'key-mode'], { requiredItems: ['goal-style', 'key-mode'] });
  assert.deepEqual(req.requiredMissing, ['key-mode']);
  for (const bad of ['', null, undefined, 42, {}]) assert.equal(score(bad).present, 0);
  assert.equal(scorePrompt('x', null, ['a']).total, 0);
  assert.equal(scorePrompt('x', [null, 3, { id: 'z' }], ['z']).present, 0); // an item without rules is never present
});

test('promptPasses: only requiredItems and passAt gate; otherwise any prompt passes', () => {
  const s = score('A calm ballad in D major');
  assert.equal(promptPasses(s, {}, 'A calm ballad in D major'), true);
  assert.equal(promptPasses(s, {}, '   '), false);
  assert.equal(promptPasses(s, { passAt: 0.7 }, 'x'), false);
  assert.equal(promptPasses(score(REFERENCE), { passAt: 7 / 9 }, REFERENCE), true);
  assert.equal(promptPasses(score(GOOD[1]), { passAt: 7 / 9 }, 'x'), true);
  assert.equal(promptPasses(score('make it nice', NINE, { requiredItems: ['format'] }), { requiredItems: ['format'] }, 'make it nice'), false);
  // a low score alone never fails a step with no gate
  assert.equal(promptPasses(score('make it nice'), {}, 'make it nice'), true);
});

test('adversarial prompts: huge text, repeated near-matches and odd characters finish fast and stay capped', () => {
  const inputs = [
    'a'.repeat(1e6), ' '.repeat(5e5) + 'x', '3/'.repeat(2e5), 'bar '.repeat(2e5), '('.repeat(1e5), 'A '.repeat(1e5) + 'major',
    'D'.repeat(5e4) + ' major', '\n'.repeat(1e5), 'key of '.repeat(1e5), '1 2 3 4 5 6 7 8 9 '.repeat(1e4), 'output '.repeat(1e5) + 'ABC', 'x:'.repeat(1e5), '\u0000\uFFFF'.repeat(1e5),
  ];
  const started = Date.now();
  for (const text of inputs) {
    const t0 = Date.now();
    const s = score(text, checklist.map((i) => i.id));
    assert.ok(Date.now() - t0 < 1000, `slow input ${text.slice(0, 12)}`);
    assert.equal(s.truncated, text.length > MAX_PROMPT_CHARS);
  }
  assert.ok(Date.now() - started < 5000);
  // text after the cap is not scored
  assert.equal(score('x'.repeat(MAX_PROMPT_CHARS) + ' D major', ['key-mode']).present, 0);
});

test('validateChecklist rejects unsafe or malformed rules', () => {
  const probs = (item) => validateChecklist([{ id: 'x', label: 'X', ...item }]).map((p) => p.problem).join(' | ');
  assert.match(probs({ rules: [{ regex: '(a+)+b' }] }), /nested quantifier/);
  assert.match(probs({ rules: [{ regex: '(' }] }), /not valid/);
  assert.match(probs({ rules: [{ regex: 'a'.repeat(801) }] }), /longer than/);
  assert.match(probs({ rules: [{ regex: 'a', keywords: ['b'] }] }), /exactly one/);
  assert.match(probs({ rules: [{}] }), /exactly one/);
  assert.match(probs({ rules: [] }), /needs a rules list/);
  assert.match(probs({}), /needs a rules list/);
  assert.match(probs({ rules: [{ regex: 'a', flags: 'g' }] }), /flags/);
  assert.match(probs({ rules: [{ regex: 'a' }], weight: 0 }), /weight/);
  assert.match(probs({ rules: [{ regex: 'a' }], min: 2 }), /min must/);
  assert.match(probs({ rules: [{ keywords: [] }] }), /keywords/);
  assert.equal(probs({ regex: 'abc' }), ''); // the short form
  assert.equal(probs({ rules: [{ keywords: ['one', 'two words'] }], min: 1, weight: 2, required: true }), '');
  // a rule that sneaks past the compiler never runs
  assert.equal(scorePrompt('aaaa', [{ id: 'x', rules: [{ regex: '(a+)+$' }] }], ['x']).present, 0);
  // keywords are whole words and escaped
  assert.equal(scorePrompt('a.b', [{ id: 'x', rules: [{ keywords: ['a.b'] }] }], ['x']).present, 1);
  assert.equal(scorePrompt('axb', [{ id: 'x', rules: [{ keywords: ['a.b'] }] }], ['x']).present, 0);
  assert.equal(scorePrompt('two  words here', [{ id: 'x', rules: [{ keywords: ['two words'] }] }], ['x']).present, 1);
});

// ---- fences and chatter -------------------------------------------------------------------------------------------

const TUNE = 'X:1\nT:Up\nM:4/4\nL:1/4\nK:C\nC D E F | G A B c |]\n';

test('stripFences: fenced tune with chatter before and after', () => {
  const r = stripFences('Sure! Here is your tune:\n\n```abc\n' + TUNE + '```\n\nLet me know if you want changes.\n');
  assert.equal(r.text, TUNE);
  assert.equal(r.fences, 2);
  assert.ok(r.outside >= 2);
});

test('stripFences: no fence, chatter lines are removed; clean ABC is untouched', () => {
  assert.equal(stripFences(TUNE).text, TUNE);
  assert.deepEqual(stripFences(TUNE), { text: TUNE, fences: 0, chatter: 0, outside: 0, lineMap: [1, 2, 3, 4, 5, 6] });
  const r = stripFences('Here you go\n' + TUNE + 'Hope you like it!\n');
  assert.equal(r.text, TUNE);
  assert.equal(r.chatter, 2);
});

test('stripFences: unclosed fence, CRLF, BOM, several fences, a non-ABC fence', () => {
  assert.equal(stripFences('```abc\n' + TUNE).text, TUNE);
  assert.equal(stripFences('\uFEFF```\r\n' + TUNE.replace(/\n/g, '\r\n') + '```\r\n').text, TUNE);
  const two = stripFences('First:\n```\n' + TUNE + '```\nA second one:\n```abc\n' + TUNE.replace('X:1', 'X:2') + '```\n');
  assert.equal(two.text, `${TUNE}\n${TUNE.replace('X:1', 'X:2')}`);
  // a fenced shell snippet is dropped when another block is the tune
  assert.equal(stripFences('```sh\nnpm install\n```\n```abc\n' + TUNE + '```\n').text, TUNE);
  assert.equal(stripFences('```\nonly words here\n```\n').text, '');
});

test('stripFences: prose inside the fence goes, empty and odd input are safe', () => {
  assert.equal(stripFences('```abc\n' + TUNE.replace('K:C\n', 'K:C\nHere is the melody\n') + '```').text, TUNE);
  for (const v of ['', '   \n\n', null, undefined, 5, '```', '``````']) assert.equal(typeof stripFences(v).text, 'string');
  const t0 = Date.now();
  stripFences('```\n'.repeat(5e4) + 'x:\n'.repeat(5e4));
  stripFences('word '.repeat(2e5));
  assert.ok(Date.now() - t0 < 3000);
});

// ---- validateOutput -----------------------------------------------------------------------------------------------

const codes = (r) => r.problems.map((p) => p.code);

test('validateOutput: a clean tune has no problems', () => {
  const r = validateOutput(TUNE, { engine });
  assert.deepEqual(r.problems, []);
  assert.equal(r.ok, true);
  assert.equal(r.tunes, 1);
  assert.equal(r.voices, 1);
  assert.equal(r.abc, TUNE);
});

test('validateOutput: code fences and chatter are flagged (warnings) and stripped before the other checks', () => {
  const r = validateOutput('Here is a tune for you:\n```abc\n' + TUNE + '```\nEnjoy the music!\n', { engine });
  assert.ok(codes(r).includes('CODE_FENCE'));
  assert.ok(codes(r).includes('CHATTER'));
  assert.ok(r.problems.every((p) => p.severity === 'warn'));
  assert.equal(r.ok, true);
  assert.equal(r.abc, TUNE);
  assert.match(r.problems.find((p) => p.code === 'CODE_FENCE').message, /Markdown code fence/);
  assert.equal(r.problems.find((p) => p.code === 'CODE_FENCE').line, 2);
});

test('validateOutput: bar over and bar under name the bar', () => {
  const over = validateOutput(TUNE.replace('C D E F |', 'C D E F G |'), { engine });
  assert.deepEqual(codes(over), ['BAR_OVER']);
  assert.equal(over.problems[0].bar, 1);
  assert.match(over.problems[0].message, /5 quarter notes|beats|5/);
  assert.equal(over.ok, false);
  const under = validateOutput(TUNE.replace('G A B c |]', 'G A B |]'), { engine });
  assert.deepEqual(codes(under), ['BAR_UNDER']);
  assert.equal(under.problems[0].bar, 2);
  // bars are counted in the meter's note: 6/8 with L:1/8
  const six = validateOutput('X:1\nT:Jig\nM:6/8\nL:1/8\nK:G\nGAB dBG | GAB dB |]\n', { engine });
  assert.deepEqual(codes(six), ['BAR_UNDER']);
});

test('validateOutput: a duplicate K: in the header, but not a key change in the body', () => {
  const dup = validateOutput('X:1\nT:Up\nM:4/4\nL:1/4\nK:C\nK:G\nC D E F | G A B c |]\n', { engine });
  assert.ok(codes(dup).includes('K_DUPLICATE'));
  assert.match(dup.problems.find((p) => p.code === 'K_DUPLICATE').message, /K: is written 2 times/);
  assert.equal(dup.ok, false);
  const change = validateOutput(TUNE.replace('G A B c |]', '[K:G] G A B c |]'), { engine });
  assert.equal(codes(change).includes('K_DUPLICATE'), false);
  // a clef K: after a V: line is a voice setting, not a repeat; a repeated M: is flagged as a header duplicate
  const clef = validateOutput('X:1\nT:Duo\nM:4/4\nL:1/4\n%%score 1 2\nV:1\nV:2\nK:C\n[V:1] C D E F | G A B c |]\nV:2\nK:bass\nC,2 G,2 | C,4 |]\n', { engine });
  assert.equal(codes(clef).includes('K_DUPLICATE'), false);
  assert.ok(codes(validateOutput(TUNE.replace('M:4/4\n', 'M:4/4\nM:3/4\n'), { engine })).includes('HEADER_DUPLICATE'));
});

test('validateOutput: missing X: and missing K:, no tune, empty and non-text input', () => {
  const noX = validateOutput('T:Up\nM:4/4\nL:1/4\nK:C\nC D E F | G A B c |]\n', { engine });
  assert.ok(codes(noX).includes('X_MISSING'));
  assert.match(noX.problems.find((p) => p.code === 'X_MISSING').message, /no X: number/);
  assert.equal(noX.ok, false);
  assert.ok(codes(validateOutput(TUNE.replace('K:C\n', ''), { engine })).includes('K_MISSING'));
  for (const v of ['', '   ', 'Sorry, I cannot do that.', null, undefined, 7]) {
    const r = validateOutput(v, { engine });
    assert.equal(r.ok, false, String(v));
    assert.ok(codes(r).includes('NO_TUNE'), String(v));
  }
});

test('validateOutput: other pre-scan errors, parse warnings, voices out of line, two voices counted', () => {
  assert.ok(codes(validateOutput('X:1\nT:A\nM:4/4\nL:1/4\nK:C\n[CEG C D E | F G A B |]\n', { engine })).includes('CHORD_BRACKET_UNCLOSED'));
  assert.ok(codes(validateOutput('X:1\nT:A\nM:4/4\nL:1/4\nK:C\nC D E F |\n\nG A B c |]\n', { engine })).includes('BLANK_IN_TUNE'));
  const r = validateOutput('X:1\nT:Duo\nM:4/4\nL:1/4\n%%score 1 2\nV:1\nV:2\nK:C\n[V:1] C D E F | G A B c |]\n[V:2] C,2 G,2 | C,4 |]\n', { engine });
  assert.equal(r.voices, 2);
  assert.deepEqual(r.problems, []);
  const shorter = validateOutput('X:1\nT:Duo\nM:4/4\nL:1/4\n%%score 1 2\nV:1\nV:2\nK:C\n[V:1] C D E F | G A B c |]\n[V:2] C,2 G,2 |]\n', { engine });
  assert.ok(codes(shorter).includes('VOICES_MISALIGNED'));
});

test('validateOutput: needs an engine; messages come with strings; huge input is capped and fast', () => {
  assert.throws(() => validateOutput(TUNE), TypeError);
  assert.equal(validateOutput(TUNE, { abcjs: loadAbcjs(), strings }).ok, true);
  const t0 = Date.now();
  const big = validateOutput(TUNE.repeat(1) + 'C D E F | '.repeat(MAX_OUTPUT_CHARS / 8) + '\n', { engine });
  assert.equal(big.truncated, true);
  assert.ok(codes(big).includes('TOO_LARGE'));
  assert.match(big.problems.find((p) => p.code === 'TOO_LARGE').message, /too long/);
  assert.ok(Date.now() - t0 < 15000, 'validateOutput on a huge paste stays bounded');
  assert.ok(validateOutput('```\n'.repeat(3) + 'Hello there my friend\n'.repeat(50), { engine }).problems.length <= 12);
});

test('fixSpecFor turns problems into fix defects that gradeFix understands', () => {
  const broken = 'X:1\nT:Up\nM:4/4\nL:1/4\nK:C\nK:G\nC D E F G | G A B |]\n';
  const report = validateOutput('```abc\n' + broken + '```\n', { engine });
  const spec = fixSpecFor(report, strings);
  assert.deepEqual(spec.defects.map((d) => d.id).sort(), ['bars', 'dupHeader']);
  assert.equal(spec.abc, broken);
  const start = gradeFix(engine, spec, spec.abc, { strings });
  assert.equal(start.passed, false);
  assert.equal(start.items.filter((i) => !i.ok).length >= 2, true);
  const fixed = gradeFix(engine, spec, 'X:1\nT:Up\nM:4/4\nL:1/4\nK:C\nC D E F | G A B c |]\n', { strings });
  assert.equal(fixed.passed, true);
  assert.deepEqual(fixSpecFor(validateOutput(TUNE, { engine }), strings).defects, []);
  assert.ok(fixSpecFor({ abc: '', problems: [{ code: 'X_MISSING', severity: 'error' }] }).defects[0].check.codes.includes('X_MISSING'));
});

// ---- gradePrompt --------------------------------------------------------------------------------------------------

const step = (extra) => ({ type: 'prompt', id: 'm9-l2-s1', mode: 'write', task: 't', checklist: NINE, ...extra });
const env = { checklist, engine, strings };

test('gradePrompt: coaching only unless requiredItems or passAt gate', () => {
  const none = gradePrompt(step(), { prompt: 'make it nice' }, env);
  assert.equal(none.passed, true); // no gate set
  assert.equal(none.score.present, 0);
  assert.equal(gradePrompt(step(), { prompt: '  ' }, env).passed, false);
  assert.equal(gradePrompt(step(), { prompt: '  ' }, env).summary, 'Write your prompt first.');
  const req = gradePrompt(step({ requiredItems: ['key-mode', 'format'] }), { prompt: 'A calm ballad in D major' }, env);
  assert.equal(req.passed, false);
  assert.ok(req.items.some((i) => i.label === 'Needed: Output format'));
  assert.match(req.summary, /Coaching score: 2 of 9/);
  const pass = gradePrompt(step({ passAt: 7 / 9, requiredItems: ['key-mode'] }), { prompt: REFERENCE }, env);
  assert.equal(pass.passed, true);
  assert.deepEqual(pass.items, []);
  assert.equal(gradePrompt(step({ passAt: 7 / 9 }), { prompt: 'A calm ballad in D major, 3/4 at 80 bpm' }, env).passed, false);
});

test('gradePrompt: a step with paste also checks the pasted output and its rubric', () => {
  const spec = step({ paste: true, passAt: 0.5 });
  assert.equal(gradePrompt(spec, { prompt: REFERENCE, output: '' }, env).passed, false);
  assert.ok(gradePrompt(spec, { prompt: REFERENCE, output: '' }, env).items.some((i) => /Paste the AI/.test(i.label)));
  const bad = gradePrompt(spec, { prompt: REFERENCE, output: TUNE.replace('C D E F |', 'C D E F G |') }, env);
  assert.equal(bad.passed, false);
  assert.ok(bad.items.some((i) => i.label === 'Problem in the pasted tune' && /bar/i.test(i.message)));
  assert.equal(gradePrompt(spec, { prompt: REFERENCE, output: '```abc\n' + TUNE + '```' }, env).passed, true);
  const rubric = { ...spec, outputRubric: [{ check: 'voices.count', args: { count: 2 }, weight: 1, label: 'Two voices', failMessage: 'The tune needs two voices.' }] };
  const two = gradePrompt(rubric, { prompt: REFERENCE, output: TUNE }, env);
  assert.equal(two.passed, false);
  assert.ok(two.items.some((i) => i.label === 'Two voices'));
  // without paste the output is ignored
  assert.equal(gradePrompt(step(), { prompt: 'x', output: 'garbage' }, env).output, null);
});

// ---- review fixes -------------------------------------------------------------------------------------------------

test('validateOutput reports every line in pasted-text numbers, in the problem and in its "Line N" text', () => {
  const pasted = fs.readFileSync(path.join(here, 'fixtures/content-prompt/data/ai-output-samples/fenced-bars.abc'), 'utf8').replace(/\r\n/g, '\n').split('\n').filter((l) => !/^%lint-expect/.test(l)).join('\n');
  const lines = pasted.split('\n');
  const at = (re) => lines.findIndex((l) => re.test(l)) + 1;
  const r = validateOutput(pasted, { engine });
  const over = r.problems.find((p) => p.code === 'BAR_OVER');
  assert.equal(over.line, at(/^G A B d/));
  const stripped = stripFences(pasted);
  assert.equal(stripped.lineMap[stripped.text.split('\n').findIndex((l) => l.startsWith('G A B d'))], at(/^G A B d/));
  assert.equal(r.problems.find((p) => p.code === 'CODE_FENCE').line, at(/^```abc/));
  // a prescan error: its "Line N" names the pasted line too
  const bad = validateOutput(pasted.replace('K:G', 'K:G\n\nG A B d |'), { engine });
  const blank = bad.problems.find((p) => p.code === 'BLANK_IN_TUNE');
  assert.equal(blank.line, at(/^K:G/) + 1);
  assert.match(blank.message, new RegExp(`^Line ${blank.line}:`));
  // order: errors first, then by pasted line
  const lns = r.problems.filter((p) => p.severity === 'error').map((p) => p.line);
  assert.deepEqual(lns, [...lns].sort((a, b) => a - b));
});

test('gradePrompt: a passing prompt with a failing output lists only the output problem', () => {
  const spec = step({ paste: true, passAt: 0.5 });
  const g = gradePrompt(spec, { prompt: GOOD[1], output: TUNE.replace('C D E F |', 'C D E F G |') }, env);
  assert.equal(g.passed, false);
  assert.ok(g.items.length > 0 && g.items.every((i) => i.label === 'Problem in the pasted tune'));
  assert.doesNotMatch(g.summary, /Coaching score/);
  assert.match(g.summary, /Problem in the pasted tune: .*Bar 1/);
  const missing = gradePrompt(spec, { prompt: GOOD[1], output: '' }, env);
  assert.match(missing.summary, /Paste the AI/);
  // a failing prompt still gets the checklist hints and the score line
  const p = gradePrompt(spec, { prompt: 'a calm ballad', output: TUNE }, env);
  assert.match(p.summary, /Coaching score/);
  assert.ok(p.items.some((i) => i.label === 'Key and mode' || /Key/.test(i.label)));
});

test('"the rest of the day" is not a constraint', () => {
  assert.deepEqual(presentIds('Play it for the rest of the day', ['constraints']), []);
  assert.deepEqual(presentIds('No rests, please', ['constraints']), ['constraints']);
});

test('every shipped rule finishes quickly on long adversarial text (the nested-quantifier check is only best effort)', () => {
  const n = MAX_PROMPT_CHARS;
  const inputs = ['a'.repeat(n), 'a '.repeat(n / 2), 'A '.repeat(n / 2) + 'x', '1/'.repeat(n / 2), 'bar '.repeat(n / 4), '0123456789 '.repeat(n / 11), 'ABC '.repeat(n / 4), 'key of '.repeat(n / 7),
    'only '.repeat(n / 5) + 'ABC', 'output '.repeat(n / 7), ' '.repeat(n - 1) + 'x', 'X:'.repeat(n / 2), 'Q:'.repeat(n / 2), 'w:'.repeat(n / 2), 'bars '.repeat(n / 5) + 'x', 'no '.repeat(n / 3), '\n'.repeat(n), '%%MIDI '.repeat(n / 7), 'V:1 '.repeat(n / 4), 'C#'.repeat(n / 2), 'Bb '.repeat(n / 3) + 'major'];
  for (const it of checklist) {
    for (const input of inputs) {
      const t0 = Date.now();
      scorePrompt(input, checklist, [it.id]);
      const ms = Date.now() - t0;
      assert.ok(ms < 300, `${it.id} took ${ms} ms on ${JSON.stringify(input.slice(0, 14))}`);
    }
  }
});
