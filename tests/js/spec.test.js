import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  TYPES, TYPE_TABLE, COMMON_FIELDS, EXPECT_CODES, validateExercise, validateFrontMatter, validateLesson, validateCourse, validateProse, findTokens,
} from '../../src/music_abc/assets/js/validators/spec.js';
import { listChecks } from '../../src/music_abc/assets/js/validators/index.js';

const instruments = JSON.parse(fs.readFileSync(new URL('../../src/music_abc/assets/instruments.json', import.meta.url), 'utf8'));
const OPTS = { instruments, file: 'm3-l3.md' };
const ABC = 'X:1\nT:t\nM:4/4\nL:1/4\nK:C\nCDEF|GABc|]\n';
const BAR = { name: 'bars.match' };
const QOPTS = [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }];

// one minimal valid block per type
const base = (type, n) => ({ type, id: `m3-l3-s${n}`, prompt: `Do the ${type} task.` });
const VALID = {
  qc: { ...base('qc', 1), mode: 'single', options: QOPTS, answer: ['a'] },
  listen: { ...base('listen', 2), clip: { abc: ABC, programFromAbc: true }, question: { mode: 'single', options: QOPTS, answer: ['b'] }, audioAlt: 'The tune rises by step.' },
  live: { ...base('live', 3), abc: ABC, task: 'Change the key.', goal: { checks: [{ name: 'header.equals', field: 'K', value: 'D' }] } },
  fill: { ...base('fill', 4), abc: 'X:1\nM:4/4\nL:1/4\nK:C\n@{b1} D E F|]\n', blanks: { b1: { accept: ['C'] } } },
  fix: { ...base('fix', 5), abc: 'X:1\nK:C\nCDE|]\n', defects: [{ id: 'd1', label: 'Short bar', check: BAR }], solution: ABC },
  staff: { ...base('staff', 6), mode: 'place', clef: 'treble', targets: ['E4', 'G4'] },
  rhythm: { ...base('rhythm', 7), pattern: [0, 1, 2, 3], meter: '4/4', tempo: 80, bars: 1, countIn: 1, fallbackOptions: [{ id: 'p1', abc: ABC }, { id: 'p2', abc: ABC }], fallbackAnswer: 'p1', audioAlt: 'Four even beats.' },
  ear: { ...base('ear', 8), kind: 'interval', pool: ['M3', 'P5'], rounds: 4, passAt: 0.75, play: 'melodic', rootRange: ['C3', 'C5'], audioAlt: 'Read the staff instead.' },
  build: { ...base('build', 9), target: { kind: 'scale', root: 'Bb', quality: 'major' }, input: 'typed' },
  write: { ...base('write', 10), rubric: [{ check: 'bars.match', label: 'Bars add up', weight: 1 }], solution: ABC },
  match: { ...base('match', 11), pairs: [{ left: 'z', right: 'rest' }, { left: '|', right: 'bar line' }] },
  order: { ...base('order', 12), items: [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }], answer: ['b', 'a'] },
  prompt: { ...base('prompt', 13), mode: 'write', task: 'Ask for a tune in {{style}}.', checklist: ['key', 'meter'] },
  book: { ...base('book', 14), file: 'messy.abc', task: 'Clean the book.', tools: ['reorder', 'renumber'], rubric: [{ check: 'book.xUnique', label: 'Unique X' }] },
};
const without = (o, ...ks) => { const c = { ...o }; for (const k of ks) delete c[k]; return c; };
const probs = (spec, extra = {}) => validateExercise(spec, { ...OPTS, lesson: 'm3-l3', ...extra });
const codes = (spec, extra) => probs(spec, extra).filter((p) => p.severity === 'error').map((p) => p.code);

// one invalid variant per type: [mutation, expected code, expected field]
const INVALID = {
  qc: [{ ...VALID.qc, answer: ['zzz'] }, 'unknown_ref', 'answer'],
  listen: [without(VALID.listen, 'audioAlt'), 'audio_alt_missing', 'audioAlt'],
  live: [{ ...VALID.live, goal: { checks: [] } }, 'too_few', 'goal.checks'],
  fill: [{ ...VALID.fill, blanks: { b2: { accept: ['C'] } } }, 'unknown_ref', 'abc'],
  fix: [without(VALID.fix, 'defects'), 'missing_field', 'defects'],
  staff: [{ ...VALID.staff, targets: ['H9'] }, 'format', 'targets[1]'],
  rhythm: [{ ...VALID.rhythm, fallbackAnswer: 'nope' }, 'unknown_ref', 'fallbackAnswer'],
  ear: [{ ...VALID.ear, pool: ['X9'] }, 'unknown_ref', 'pool'],
  build: [{ ...VALID.build, target: { kind: 'scale', root: 'Bb', quality: 'nonsense' } }, 'build_target', 'target'],
  write: [{ ...VALID.write, rubric: [{ check: 'bars.match', label: 'x', stretch: true }] }, 'no_gating', 'rubric'],
  match: [{ ...VALID.match, categories: [] }, 'conflict', 'pairs'],
  order: [{ ...VALID.order, answer: ['a', 'a'] }, 'duplicate', 'answer'],
  prompt: [{ ...VALID.prompt, requiredItems: ['other'] }, 'unknown_ref', 'requiredItems'],
  book: [{ ...VALID.book, tools: ['explode'] }, 'enum', 'tools[1]'],
};

test('the tables cover exactly the 14 types of app plan 4.5', () => {
  assert.deepEqual([...TYPES], 'qc listen live fill fix staff rhythm ear build write match order prompt book'.split(' '));
  assert.deepEqual(Object.keys(TYPE_TABLE).sort(), [...TYPES].sort());
  assert.deepEqual(Object.keys(COMMON_FIELDS.fields).sort(), ['abc', 'audioAlt', 'expect', 'feedback', 'hints', 'id', 'instrument', 'points', 'prompt', 'required', 'solution', 'success', 'type']);
  // field names per type, as in the table of 4.5 (`abc`, `solution` and the other common fields are in COMMON_FIELDS)
  const fields = (t) => Object.keys(TYPE_TABLE[t].fields).sort();
  assert.deepEqual(fields('qc'), ['answer', 'clip', 'mode', 'options', 'stores']);
  assert.deepEqual(fields('listen'), ['clip', 'question']);
  assert.deepEqual(fields('live'), ['ack', 'chordsOff', 'goal', 'task']);
  assert.deepEqual(fields('fill'), ['blanks']);
  assert.deepEqual(fields('fix'), ['compareToSolution', 'defects']);
  assert.deepEqual(fields('staff'), ['choices', 'clef', 'fallback', 'key', 'mode', 'ordered', 'rhythm', 'targetAbc', 'targets']);
  assert.deepEqual(fields('rhythm'), ['bars', 'countIn', 'fallbackAnswer', 'fallbackOptions', 'meter', 'minHitRatio', 'pattern', 'tempo', 'tolerance']);
  assert.deepEqual(fields('ear'), ['kind', 'passAt', 'play', 'pool', 'rootRange', 'rounds', 'seed']);
  assert.deepEqual(fields('build'), ['acceptEnharmonic', 'input', 'octaveAgnostic', 'rootPosition', 'target']);
  assert.deepEqual(fields('write'), ['lockedLines', 'passAt', 'rubric', 'saveTo']);
  assert.deepEqual(fields('match'), ['categories', 'distractors', 'pairs']);
  assert.deepEqual(fields('order'), ['answer', 'constraints', 'items', 'playback']);
  assert.deepEqual(fields('prompt'), ['checklist', 'mode', 'outputRubric', 'outputSamples', 'passAt', 'paste', 'referencePrompt', 'requiredItems', 'task']);
  assert.deepEqual(fields('book'), ['capstone', 'file', 'mergeFile', 'rubric', 'startingAbc', 'task', 'tools']);
});

for (const type of TYPES) {
  test(`${type}: a valid block passes and an invalid one is rejected with a message naming file, lesson, step and field`, () => {
    assert.deepEqual(probs(VALID[type]), [], `${type} should be valid`);
    const [bad, code, field] = INVALID[type];
    const found = probs(bad).filter((p) => p.code === code && p.field === field);
    assert.ok(found.length >= 1, `${type}: expected ${code} on ${field}, got ${JSON.stringify(probs(bad).map((p) => [p.code, p.field]))}`);
    const m = found[0].message;
    assert.ok(m.startsWith('m3-l3.md, lesson m3-l3, step ' + bad.id + ', field ' + field + ': '), m);
  });
}

test('rejects an unknown type, unknown fields, a missing type and non-objects', () => {
  assert.deepEqual(codes({ ...VALID.qc, type: 'quiz' }), ['unknown_type']);
  assert.deepEqual(codes(without(VALID.qc, 'type')), ['missing_field']);
  assert.ok(codes({ ...VALID.qc, startingAbc: ABC }).includes('unknown_field'));
  assert.ok(codes({ ...VALID.live, mode: 'single' }).includes('unknown_field'));
  assert.ok(codes(null).length === 1 && codes([]).length === 1 && codes('qc').length === 1);
  assert.deepEqual(codes(without(VALID.qc, 'prompt')), ['missing_field']);
});

test('check names and argument shapes come from the registry', () => {
  const live = (check) => ({ ...VALID.live, goal: { checks: [check] } });
  assert.deepEqual(codes(live({ name: 'bars.match' })), []);
  assert.deepEqual(codes(live({ name: 'bars.mach' })), ['unknown_check']);
  assert.match(probs(live({ name: 'bars.mach' }))[0].message, /checks in bars: .*bars\.match/);
  assert.deepEqual(codes(live({ name: 'header.equals', field: 'K' })), ['bad_check_args']); // value is required
  assert.deepEqual(codes(live({ name: 'header.equals', field: 'K', value: 'D', extra: 1 })), ['bad_check_args']);
  assert.deepEqual(codes(live({ name: 'bars.min', min: 'many' })), ['bad_check_args']);
  assert.deepEqual(codes(live({})), ['bad_check']);
  assert.deepEqual(codes(live(7)), ['bad_check']);
  // every registered check name is accepted by name
  for (const c of listChecks().filter((x) => !Object.values(x.args).some((a) => a.required))) assert.deepEqual(codes(live({ name: c.name })), [], c.name);
  // arg quirks of the registry
  const rubric = (check, args) => ({ ...VALID.write, rubric: [{ check, args, label: 'x' }] });
  assert.deepEqual(codes(rubric('book.sorted', { by: ['title'] })), []);
  assert.deepEqual(codes(rubric('book.sorted', { by: 'title' })), ['bad_check_args']);
  assert.deepEqual(codes(rubric('book.preserved', { originals: [ABC] })), []);
  assert.deepEqual(codes(rubric('book.required', { fields: ['R', 'G'] })), [], 'book.required takes field letters');
  assert.deepEqual(codes(rubric('has.decoration', { decoration: 'trill' })), []);
  assert.deepEqual(codes(rubric('has.decoration', { name: 'trill' })), ['bad_check_args']);
  assert.deepEqual(codes(rubric({ name: 'bars.min', min: 2 }, { min: 3 })), []); // args merge over the check object
});

test('fix: defects are named checks, 1 to 5, unique ids, solution differs from the start', () => {
  const d = (i) => ({ id: `d${i}`, label: 'l', check: BAR });
  assert.deepEqual(codes({ ...VALID.fix, defects: [1, 2, 3, 4, 5].map(d) }), []);
  assert.ok(codes({ ...VALID.fix, defects: [1, 2, 3, 4, 5, 6].map(d) }).includes('too_many'));
  assert.ok(codes({ ...VALID.fix, defects: [d(1), d(1)] }).includes('duplicate'));
  assert.ok(codes({ ...VALID.fix, defects: [{ id: 'x', label: 'l', check: { bar: { voice: 1 } } }] }).includes('bad_check'));
  assert.ok(codes({ ...VALID.fix, solution: VALID.fix.abc }).includes('same_as_start'));
  assert.ok(codes(without(VALID.fix, 'solution')).includes('missing_field'));
  assert.ok(codes({ ...VALID.fix, solution: { notes: [] } }).includes('type'));
  assert.deepEqual(codes({ ...VALID.fix, compareToSolution: { ignore: ['beaming', 'spelling'] } }), []);
  assert.ok(codes({ ...VALID.fix, compareToSolution: { ignore: ['tempo'] } }).includes('enum'));
});

test('audioAlt is required on listen, ear and rhythm and on a clip that plays', () => {
  for (const t of ['listen', 'ear', 'rhythm']) {
    assert.deepEqual(codes(without(VALID[t], 'audioAlt')), ['audio_alt_missing'], t);
    assert.deepEqual(codes({ ...VALID[t], audioAlt: '  ' }), ['type'], t);
  }
  const clip = { ...VALID.qc, clip: { abc: ABC, play: true } };
  assert.deepEqual(codes(clip), ['audio_alt_missing']);
  assert.deepEqual(codes({ ...clip, audioAlt: 'Two notes, the second is higher.' }), []);
  assert.deepEqual(codes({ ...VALID.qc, clip: { abc: ABC } }), []);
});

test('hints: at most 3', () => {
  assert.deepEqual(codes({ ...VALID.qc, hints: ['a', 'b', 'c'] }), []);
  const p = probs({ ...VALID.qc, hints: ['a', 'b', 'c', 'd'] });
  assert.deepEqual(p.map((x) => x.code), ['too_many_hints']);
  assert.match(p[0].message, /step m3-l3-s1, field hints: has 4 hints; at most 3/);
  assert.ok(codes({ ...VALID.qc, hints: ['a', ''] }).includes('type'));
  assert.ok(codes({ ...VALID.qc, hints: 'one' }).includes('type'));
});

test('instrument must be a program of instruments.json (the drums entry has none)', () => {
  assert.deepEqual(codes({ ...VALID.qc, instrument: 73 }), []);
  assert.deepEqual(codes({ ...VALID.qc, instrument: 0 }), []);
  assert.deepEqual(codes({ ...VALID.qc, instrument: 7 }), ['instrument']);
  assert.deepEqual(codes({ ...VALID.qc, instrument: 128 }), ['instrument']);
  assert.deepEqual(codes({ ...VALID.qc, instrument: '73' }), ['type']);
  assert.deepEqual(codes({ ...VALID.qc, instrument: null }), []); // null means "not set" like a missing key
  const drums = instruments.find((i) => i.drums);
  assert.equal(drums.program, undefined);
  assert.throws(() => probs(VALID.qc, { instruments: undefined }), TypeError);
  for (const bad of [[], [drums], 'x', null, [{ program: 'a' }]]) assert.throws(() => probs(VALID.qc, { instruments: bad }), TypeError);
  // stores: instrument needs option ids that are bundled programs
  const stores = (id) => ({ ...base('qc', 1), mode: 'preference', stores: 'instrument', options: [{ id: '73', text: 'Flute' }, { id, text: 'Other' }] });
  assert.deepEqual(codes(stores('40')), []);
  assert.deepEqual(codes(stores('41')), ['instrument']);
  assert.deepEqual(codes(stores('flute')), ['instrument']);
});

test('step ids: <lessonId>-s<n>, numbered from 1, matching the lesson', () => {
  const id = (v) => codes({ ...VALID.qc, id: v });
  assert.deepEqual(id('m3-l3-s1'), []);
  assert.deepEqual(id('m3-l3-s12'), []);
  for (const bad of ['m3-l2-s1', 'm3-l3-s0', 'm3-l3-s01', 'm3-l3-1', 'm03-l3-s1', 'm0-l3-s1', 'm3-l03-s1', 'm3-l0-s1', 'm3-l3-s1 ', 'm3-cp-s1', 'm3-l3-s1000']) assert.ok(id(bad).some((c) => c === 'id_format' || c === 'id_mismatch'), bad);
  assert.equal(probs({ ...VALID.qc, id: 'm3-l2-s1' })[0].code, 'id_mismatch');
  assert.deepEqual(codes({ ...VALID.qc, id: 5 }), ['type']);
  assert.ok(probs(without(VALID.qc, 'id'), { index: 3 })[0].message.includes('step #4'));
});

test('tokens {{style}} and {{instrument}}: only in prompt/task of prompt steps and optional steps', () => {
  assert.deepEqual(codes(VALID.prompt), []); // {{style}} in task of a prompt step
  assert.deepEqual(codes({ ...VALID.qc, required: false, prompt: 'Play in {{style}} on {{instrument}}.' }), []);
  assert.deepEqual(codes({ ...VALID.qc, prompt: 'Play in {{style}}.' }), ['token_not_allowed']);
  assert.deepEqual(codes({ ...VALID.prompt, hints: ['Use {{style}}'] }), ['token_not_allowed']);
  assert.deepEqual(codes({ ...VALID.prompt, success: '{{instrument}}!' }), ['token_not_allowed']);
  assert.deepEqual(codes({ ...VALID.qc, required: false, options: [{ id: 'a', text: '{{style}}' }, { id: 'b', text: 'B' }], answer: ['a'] }), ['token_not_allowed']);
  assert.deepEqual(codes({ ...VALID.fix, abc: 'X:1\nT:{{style}}\nK:C\nCDE|]\n' }), ['token_not_allowed']);
  assert.deepEqual(codes({ ...VALID.prompt, task: 'Use {{mood}}.' }), ['token_unknown']);
  assert.deepEqual(codes({ ...VALID.prompt, task: 'Use {{ style }} and {{style}}.' }), []);
  assert.deepEqual(codes(VALID.prompt, { tokenDefaults: { style: 'calm' } }), []);
  assert.deepEqual(codes(VALID.prompt, { tokenDefaults: { instrument: 'piano' } }), ['token_no_default']);
  assert.deepEqual(findTokens('a {{style}} b {{ instrument }} {x} {{}}'), ['style', 'instrument', '']);
  assert.deepEqual(validateProse('Hi {{style}}', { file: 'a.md', lesson: 'm1-l1' }).map((p) => p.code), ['token_not_allowed']);
  assert.deepEqual(validateProse('Hi {{style}}', { allowTokens: true }), []);
});

test('expect codes must exist', () => {
  assert.deepEqual(codes({ ...VALID.fix, expect: ['MISSING_FINAL_BAR', 'ABCJS_WARNING'] }), []);
  assert.deepEqual(codes({ ...VALID.fix, expect: ['NOPE'] }), ['enum']);
  assert.deepEqual(codes({ ...VALID.fix, expect: [] }), ['too_few']);
  assert.deepEqual(codes({ ...VALID.fix, expect: ['K_MISSING', 'K_MISSING'] }), ['duplicate']);
  assert.ok(EXPECT_CODES.includes('PERC_NEEDS_K_CLEF'));
});

test('rubric: weight, passAt and gating rules', () => {
  const rb = (items, extra = {}) => ({ ...VALID.write, rubric: items, ...extra });
  const item = (o = {}) => ({ check: 'bars.match', label: 'l', ...o });
  assert.deepEqual(codes(rb([item({ weight: 0 }), item({ weight: 0.5 })])), []);
  for (const w of [-1, NaN, Infinity, '1', null]) assert.ok(codes(rb([item({ weight: w })])).some((c) => c === 'weight' || c === 'type'), String(w));
  assert.ok(codes(rb([item({ weight: -0.1 })])).includes('weight'));
  for (const p of [-0.1, 1.01, NaN, '0.7', 70]) assert.ok(codes(rb([item()], { passAt: p })).includes('range'), String(p));
  assert.deepEqual(codes(rb([item()], { passAt: 0 })), []);
  assert.deepEqual(codes(rb([item()], { passAt: 1 })), []);
  assert.ok(codes(rb([item({ stretch: true }), item({ required: false })])).includes('no_gating'));
  assert.ok(codes(rb([])).includes('too_few'));
  assert.ok(codes(rb([item({ required: true, stretch: true })])).includes('conflict'));
  assert.ok(codes(rb([item({ weight: 0 })], { passAt: 0.7 })).includes('zero_weight'));
  assert.ok(codes(rb([item({ label: undefined })])).includes('missing_field'));
  assert.ok(codes(rb([item({ extra: 1 })])).includes('unknown_field'));
  assert.deepEqual(codes(rb([item({ failMessage: 'Check the bars.' }), item({ stretch: true, weight: 2 })])), []);
  assert.deepEqual(codes(rb([item({ required: true, weight: 3 }), item({ weight: 1 })], { passAt: 0.7 })), []);
});

test('type rules: qc, fill, order, match, rhythm, ear, build, book details', () => {
  assert.deepEqual(codes({ ...VALID.qc, mode: 'preference', answer: undefined, stores: 'style' }), []);
  assert.ok(codes({ ...VALID.qc, mode: 'preference' }).includes('conflict'));
  assert.ok(codes({ ...VALID.qc, stores: 'style' }).includes('conflict'));
  assert.ok(codes(without(VALID.qc, 'answer')).includes('missing_field'));
  assert.ok(codes({ ...VALID.qc, answer: ['a', 'b'] }).includes('single_answer'));
  assert.deepEqual(codes({ ...VALID.qc, mode: 'multi', answer: ['a', 'b'] }), []);
  assert.ok(codes({ ...VALID.qc, options: [QOPTS[0]] }).includes('too_few'));
  assert.ok(codes({ ...VALID.qc, options: [1, 2, 3, 4, 5, 6].map((i) => ({ id: `o${i}`, text: 'x' })) }).includes('too_many'));
  assert.ok(codes({ ...VALID.qc, options: [QOPTS[0], QOPTS[0]] }).includes('duplicate'));
  assert.ok(codes({ ...VALID.listen, question: { mode: 'preference', options: QOPTS } }).includes('enum'));
  assert.ok(codes({ ...VALID.listen, clip: { abc: ABC } }).includes('missing_field'));
  assert.ok(codes({ ...VALID.listen, clip: { abc: ABC, programFromAbc: false } }).includes('literal'));
  // fill
  assert.ok(codes({ ...VALID.fill, abc: ABC }).includes('no_blank'));
  assert.ok(codes({ ...VALID.fill, blanks: { b1: { accept: ['C'] }, b9: { accept: ['D'] } } }).includes('unused_blank'));
  assert.ok(codes({ ...VALID.fill, blanks: { b1: {} } }).includes('blank_source'));
  assert.ok(codes({ ...VALID.fill, blanks: { b1: { choices: ['C', 'D'] } } }).includes('blank_source')); // a dropdown needs a right answer
  assert.ok(codes({ ...VALID.fill, blanks: { b1: { accept: ['C'], regex: 'C' } } }).includes('blank_source'));
  assert.ok(codes({ ...VALID.fill, blanks: { b1: { regex: '(' } } }).includes('regex'));
  assert.deepEqual(codes({ ...VALID.fill, blanks: { b1: { accept: ['C'], choices: ['C', 'D'], normalize: ['trim', 'collapse-space'] } } }), []);
  assert.ok(codes({ ...VALID.fill, blanks: { b1: { accept: ['E'], choices: ['C', 'D'] } } }).includes('unknown_ref'));
  // order
  assert.deepEqual(codes({ ...VALID.order, answer: undefined, constraints: [{ before: 'a', after: 'b' }] }), []);
  assert.ok(codes({ ...VALID.order, answer: undefined, constraints: [{ before: 'a', after: 'b' }, { before: 'b', after: 'a' }] }).includes('cycle'));
  assert.ok(codes({ ...VALID.order, constraints: [{ before: 'a', after: 'b' }] }).includes('conflict'));
  assert.ok(codes({ ...VALID.order, answer: ['a'] }).includes('too_few'));
  assert.ok(codes({ ...VALID.order, answer: ['a', 'z'] }).includes('unknown_ref'));
  assert.ok(codes(without(VALID.order, 'answer')).includes('missing_field'));
  // match
  assert.ok(codes({ ...VALID.match, pairs: [{ left: 'a', right: 'b' }] }).includes('too_few'));
  const cat = (id, items) => ({ id, label: id, items });
  assert.deepEqual(codes({ ...without(VALID.match, 'pairs'), categories: [cat('x', ['1']), cat('y', ['2'])] }), []);
  assert.ok(codes({ ...without(VALID.match, 'pairs'), categories: [cat('x', ['1']), cat('y', ['1'])] }).includes('duplicate'));
  assert.ok(codes({ ...without(VALID.match, 'pairs'), categories: [cat('x', ['1']), cat('y', ['2'])], distractors: ['1'] }).includes('duplicate'), 'a distractor equal to a category item');
  assert.deepEqual(codes({ ...without(VALID.match, 'pairs'), categories: [cat('x', ['1']), cat('y', ['2'])], distractors: ['3'] }), []);
  // rhythm, ear, build, staff, book, prompt, write
  assert.ok(codes({ ...VALID.rhythm, abc: ABC }).includes('conflict'));
  assert.ok(codes(without(VALID.rhythm, 'pattern')).includes('missing_field'));
  assert.ok(codes({ ...VALID.rhythm, meter: '4-4' }).includes('format'));
  assert.ok(codes({ ...VALID.rhythm, minHitRatio: 0 }).includes('range'));
  assert.ok(codes({ ...VALID.rhythm, fallbackOptions: [{ id: 'p1', abc: ABC }] }).includes('too_few'));
  assert.ok(codes({ ...VALID.ear, rootRange: ['C5', 'C3'] }).length === 0 && codes({ ...VALID.ear, rootRange: [72, 48] }).includes('range'));
  assert.ok(codes({ ...VALID.ear, passAt: 1.5 }).includes('range'));
  assert.ok(codes({ ...VALID.ear, rounds: 0 }).includes('range'));
  assert.deepEqual(codes({ ...VALID.ear, kind: 'chord', pool: ['major', 'minor'] }), []);
  // task 28: pools of every kind are checked against the generator's tables (validators/ear.js)
  assert.deepEqual(codes({ ...VALID.ear, kind: 'scale', pool: ['major', 'harmonicMinor'] }), []);
  assert.deepEqual(codes({ ...VALID.ear, kind: 'mode', pool: ['dorian', 'lydian'] }), []);
  assert.deepEqual(codes({ ...VALID.ear, kind: 'progression', pool: ['I-IV-V-I', 'ii-V7-I'] }), []);
  assert.deepEqual(codes({ ...VALID.ear, kind: 'direction', pool: ['up', 'down', 'same'] }), []);
  for (const [kind, pool] of [['chord', ['major', 'nope']], ['scale', ['dorian']], ['mode', ['major']], ['progression', ['tonic']], ['progression', ['i-VI-III-VII']], ['direction', ['left']], ['interval', ['A4', 'd5']]]) {
    assert.ok(codes({ ...VALID.ear, kind, pool }).includes('unknown_ref'), `${kind} ${pool}`);
  }
  assert.deepEqual(codes({ ...VALID.build, target: { kind: 'chord', root: 'A', quality: 'm' }, input: 'staff' }), []);
  assert.deepEqual(codes({ ...VALID.build, target: { kind: 'interval', root: 'C', pattern: 7 } }), []);
  assert.ok(codes({ ...VALID.build, target: { kind: 'scale', root: 'Bb' } }).includes('missing_field'));
  assert.ok(codes({ ...VALID.build, target: { kind: 'scale', root: 'Bb', quality: 'major', pattern: [0, 2] } }).includes('conflict'));
  assert.ok(codes({ ...VALID.build, target: { kind: 'scale', root: 'H', quality: 'major' } }).includes('build_target'));
  assert.ok(codes({ ...VALID.staff, targetAbc: ABC }).includes('conflict'));
  assert.ok(codes(without(VALID.staff, 'targets')).includes('missing_field'));
  assert.ok(codes({ ...VALID.staff, clef: 'soprano' }).includes('enum'));
  assert.deepEqual(codes({ ...VALID.staff, mode: 'name', fallback: 'choices', choices: ['E4', 'F4'], ordered: true }), []);
  assert.deepEqual(codes({ ...without(VALID.book, 'file'), startingAbc: ABC }), []);
  assert.ok(codes({ ...VALID.book, startingAbc: ABC }).includes('conflict'));
  assert.ok(codes({ ...VALID.book, file: '../x.abc' }).includes('format'));
  assert.ok(codes({ ...VALID.book, rubric: [{ check: 'bars.match', label: 'x' }] }).includes('no_group_check'));
  assert.ok(codes(VALID.book, { tunebooks: ['other.abc'] }).includes('unknown_ref'));
  assert.deepEqual(codes(VALID.book, { tunebooks: ['messy.abc'] }), []);
  assert.ok(codes(VALID.prompt, { promptItems: ['key'] }).includes('unknown_ref'));
  assert.ok(codes({ ...VALID.prompt, mode: 'repair' }).includes('repair_source'));
  assert.deepEqual(codes({ ...VALID.prompt, mode: 'repair', outputSamples: ['s1'], paste: false }, { outputSamples: ['s1'] }), []);
  assert.deepEqual(codes({ ...VALID.write, lockedLines: [1, '^X:'], abc: 'X:1\nK:C\n|]\n' }), []);
  assert.deepEqual(codes({ ...VALID.write, saveTo: 'book' }), []);
  assert.ok(codes({ ...VALID.write, saveTo: 'file' }).includes('enum'));
  assert.ok(codes({ ...VALID.write, lockedLines: [0] }).includes('type'));
  assert.ok(codes({ ...VALID.write, lockedLines: ['('] }).includes('regex'));
  assert.ok(codes({ ...VALID.write, solution: ABC, abc: ABC }).includes('same_as_start'));
  assert.ok(codes(without(VALID.write, 'solution')).includes('missing_field'));
});

test('points belong to checkpoints; the common fields are typed', () => {
  assert.deepEqual(codes({ ...VALID.qc, points: 2 }), ['points_outside_checkpoint']);
  assert.deepEqual(codes({ ...VALID.qc, id: 'm3-cp-s1', points: 2 }, { lesson: 'm3-cp', kind: 'checkpoint' }), []);
  assert.deepEqual(codes({ ...VALID.qc, id: 'm3-cp-s1', points: -1 }, { lesson: 'm3-cp', kind: 'checkpoint' }), ['range']);
  assert.deepEqual(codes({ ...VALID.qc, feedback: { 'bars.long': 'Too long.' } }), []);
  assert.deepEqual(codes({ ...VALID.qc, feedback: { 'bad key!': 'x' } }), ['format']);
  assert.deepEqual(codes({ ...VALID.qc, feedback: { a: 3 } }), ['type']);
  assert.deepEqual(codes({ ...VALID.qc, required: 'yes' }), ['type']);
  assert.deepEqual(codes({ ...VALID.qc, solution: 5 }), ['type']);
  assert.deepEqual(codes({ ...VALID.qc, solution: { answer: 'a' } }), []);
});

const FM = { id: 'm3-l3', title: 'Rests and pickups', module: 3, order: 3, kind: 'lesson', optional: false, estimatedMinutes: 6, objectives: ['Write silence with z'], prereqs: ['m3-l2'], outcomes: ['O2', 'O3'], glossary: ['rest', 'pickup'] };
const fm = (meta, o) => validateFrontMatter(meta, { file: 'm3-l3.md', ...o }).filter((p) => p.severity === 'error').map((p) => p.code);

test('front matter: ids, module, kind, prerequisites', () => {
  assert.deepEqual(fm(FM), []);
  assert.deepEqual(fm({ id: 'm3-cp', title: 'CP', module: 3, order: 9, kind: 'checkpoint' }), []);
  for (const id of ['m0-l1', 'm03-l1', 'm3-l0', 'm3-l03', 'm3', 'm3-cp', 'M3-l3', 'm3-l3-s1']) assert.ok(fm({ ...FM, id, module: 3 }).includes('id_format'), id);
  assert.ok(fm({ ...FM, id: 'm3-l1' }, {}).length === 0);
  assert.ok(fm({ ...FM, module: 4 }).includes('module_mismatch'));
  assert.ok(fm({ ...FM, id: 'm1-cp', module: 1, kind: 'checkpoint' }).includes('id_format'));
  assert.ok(fm({ ...FM, id: 'm3-l3', kind: 'checkpoint' }).includes('id_format'));
  assert.ok(fm({ ...FM, id: 'm3-cp', kind: 'checkpoint', optional: true }).includes('conflict'));
  assert.ok(fm({ ...FM, kind: 'chapter' }).includes('enum'));
  assert.ok(fm({ ...FM, prereqs: ['m3-l3'] }).includes('prereq_self'));
  assert.ok(fm({ ...FM, prereqs: ['lesson-2'] }).includes('id_format'));
  assert.ok(fm({ ...FM, outcomes: ['O7'] }).includes('enum'));
  assert.ok(fm(without(FM, 'title')).includes('missing_field'));
  assert.ok(fm({ ...FM, order: 0 }).includes('range'));
  assert.ok(fm({ ...FM, extra: 1 }).includes('unknown_field'));
  assert.ok(fm({ ...FM, title: 'Hello {{style}}' }).includes('token_not_allowed'));
  assert.ok(fm({ ...FM, glossary: ['rest', 'tie'] }, { glossary: ['rest', 'pickup'] }).includes('unknown_ref'));
  assert.deepEqual(fm(null), ['type']);
});

test('lesson: duplicate step ids, checkpoint gating, lessons with only optional steps', () => {
  const ok = { file: 'm3-l3.md', meta: FM, exercises: [VALID.qc, { ...VALID.live, id: 'm3-l3-s3' }] };
  assert.deepEqual(validateLesson(ok, OPTS), []);
  const dup = validateLesson({ ...ok, exercises: [VALID.qc, { ...VALID.qc }] }, OPTS);
  assert.deepEqual(dup.map((p) => p.code), ['duplicate_id']);
  assert.match(dup[0].message, /^m3-l3\.md, lesson m3-l3, step m3-l3-s1, field id: /);
  const only = validateLesson({ ...ok, exercises: [{ ...VALID.qc, required: false }] }, OPTS);
  assert.deepEqual(only.map((p) => [p.severity, p.code]), [['warning', 'only_optional_steps']]);
  assert.deepEqual(validateLesson({ ...ok, meta: { ...FM, optional: true }, exercises: [{ ...VALID.qc, required: false }] }, OPTS), []);
  const cpMeta = { id: 'm3-cp', title: 'Checkpoint 3', module: 3, order: 9, kind: 'checkpoint' };
  const cpStep = (n, o = {}) => ({ ...VALID.qc, id: `m3-cp-s${n}`, points: 1, ...o });
  assert.deepEqual(validateLesson({ file: 'cp.md', meta: cpMeta, exercises: [cpStep(1), cpStep(2, { points: 2 })] }, OPTS), []);
  assert.ok(validateLesson({ file: 'cp.md', meta: cpMeta, exercises: [cpStep(1, { required: false })] }, OPTS).some((p) => p.code === 'no_gating'));
  assert.ok(validateLesson({ file: 'cp.md', meta: cpMeta, exercises: [cpStep(1, { points: 0 })] }, OPTS).some((p) => p.code === 'zero_weight'));
  assert.ok(validateLesson({ file: 'cp.md', meta: cpMeta, exercises: [] }, OPTS).some((p) => p.code === 'no_gating'));
  assert.ok(validateLesson({ file: 'x.md', meta: FM, exercises: [{ ...VALID.qc, id: 'm3-cp-s1' }] }, OPTS).some((p) => p.code === 'id_mismatch'));
});

test('course: ids unique across the course, prerequisites exist, one checkpoint and one order per module', () => {
  const lesson = (id, order, exercises, extra = {}) => ({ file: `${id}.md`, meta: { id, title: id, module: Number(id[1]), order, prereqs: [], ...extra }, exercises });
  const q = (lessonId, n) => ({ ...VALID.qc, id: `${lessonId}-s${n}` });
  const good = validateCourse([lesson('m3-l1', 1, [q('m3-l1', 1)]), lesson('m3-l2', 2, [q('m3-l2', 1)], { prereqs: ['m3-l1'] })], OPTS);
  assert.deepEqual(good.problems, []);
  assert.equal(good.ok, true);
  const bad = validateCourse([
    lesson('m3-l1', 1, [q('m3-l1', 1)]), lesson('m3-l1', 2, [q('m3-l1', 1)]), lesson('m3-l2', 2, [q('m3-l2', 1)], { prereqs: ['m3-l9'] }),
  ], OPTS);
  assert.equal(bad.ok, false);
  const c = bad.errors.map((p) => p.code);
  for (const want of ['duplicate_id', 'duplicate_order', 'unknown_ref']) assert.ok(c.includes(want), want);
  // a step id used in two lessons (copy and paste) is caught even though each lesson is fine on its own prefix
  const copy = validateCourse([lesson('m3-l1', 1, [q('m3-l1', 1)]), lesson('m3-l2', 2, [{ ...q('m3-l2', 1), id: 'm3-l1-s1' }])], OPTS);
  assert.ok(copy.errors.some((p) => p.code === 'id_mismatch'));
  const cps = validateCourse([
    lesson('m3-l1', 1, [q('m3-l1', 1)]),
    { file: 'a.md', meta: { id: 'm3-cp', title: 'a', module: 3, order: 8, kind: 'checkpoint' }, exercises: [{ ...q('m3-cp', 1), points: 1 }] },
    { file: 'b.md', meta: { id: 'm3-cp', title: 'b', module: 3, order: 9, kind: 'checkpoint' }, exercises: [{ ...q('m3-cp', 1), points: 1 }] },
  ], OPTS);
  assert.ok(cps.errors.some((p) => p.code === 'duplicate_id'));
  assert.deepEqual(validateCourse([], OPTS).problems, []);
  assert.equal(validateCourse(null, OPTS).ok, true);
});

test('hostile input: self-referencing values do not hang or throw', () => {
  const loop = { ...VALID.qc, feedback: {} };
  loop.feedback.self = loop;
  assert.doesNotThrow(() => probs(loop));
  const arr = []; arr.push(arr);
  assert.doesNotThrow(() => probs({ ...VALID.qc, hints: arr }));
});

test('missing or odd options never throw raw property errors; only the instruments TypeError', () => {
  assert.doesNotThrow(() => validateFrontMatter(FM, null));
  assert.doesNotThrow(() => validateFrontMatter(null));
  assert.doesNotThrow(() => validateProse('x', null));
  assert.doesNotThrow(() => validateLesson({ meta: FM, exercises: [] }));
  assert.doesNotThrow(() => validateLesson(null));
  assert.doesNotThrow(() => validateCourse([{ meta: FM, exercises: [] }], null));
  for (const o of [undefined, null, 5, 'x', []]) {
    assert.throws(() => validateExercise(VALID.qc, o), TypeError);
    assert.throws(() => validateLesson({ meta: FM, exercises: [VALID.qc] }, o), TypeError);
    assert.throws(() => validateCourse([{ meta: FM, exercises: [VALID.qc] }], o), TypeError);
  }
});
