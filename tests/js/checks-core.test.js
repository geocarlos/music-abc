import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadAbcjs } from './helpers/load-abcjs.js';
import { createEngine, listChecks, getCheck, register, validateArgs, runCheck } from '../../src/music_abc/assets/js/validators/index.js';
import { PRESCAN_CODES } from '../../src/music_abc/assets/js/validators/prescan.js';
import { messageKey } from '../../src/music_abc/assets/js/validators/messages.js';

const strings = JSON.parse(fs.readFileSync(new URL('../../src/music_abc/assets/strings/en.json', import.meta.url), 'utf8'));
const engine = createEngine(loadAbcjs(), { strings });

const tune = (body, head = 'M:4/4\nL:1/4\nK:C') => `X:1\nT:t\n${head}\n${body}\n`;
const run = (text, spec) => engine.check(text, [spec]).results[0];
const pass = (text, spec) => {
  const r = run(text, spec);
  assert.equal(r.pass, true, `${spec.name} should pass: ${r.messages.join(' | ')}`);
  assert.deepEqual(r.issues, []);
};
// A failing check must say where and what: the rendered message contains every fragment.
const fail = (text, spec, ...fragments) => {
  const r = run(text, spec);
  assert.equal(r.pass, false, `${spec.name} should fail`);
  for (const f of fragments) assert.ok(r.message.includes(f), `message ${JSON.stringify(r.message)} should include ${JSON.stringify(f)}`);
  return r;
};

const TWO_VOICES = `X:1
T:duo
M:4/4
L:1/4
V:1
V:2 clef=bass
K:C
V:1
c d e f | g a b c' |]
V:2
C, D, E, F, | G, A, B, C |]
`;

// ---- registry ---------------------------------------------------------------------------------------------

test('listChecks exposes names and argument schemas as plain data', () => {
  const list = listChecks();
  assert.deepEqual(JSON.parse(JSON.stringify(list)), list);
  const names = list.map((c) => c.name);
  for (const n of [
    'parse.noWarnings', 'parse.noPrescanErrors', 'parse.tuneCount', 'prescan.clean', 'header.has', 'header.equals',
    'header.matches', 'header.kLast', 'header.required', 'header.unique', 'bars.match', 'bars.count', 'bars.min',
    'bar.duration', 'voices.aligned', 'voices.count', 'voices.barCountEqual', 'notes.inRange', 'notes.pitchClassesWithin',
    'notes.startsOn', 'notes.endsOn', 'notes.hasAccidentalInScale', 'notes.letters', 'notes.onlyMappedDrums',
  ]) assert.ok(names.includes(n), n);
  const eq = list.find((c) => c.name === 'header.equals');
  assert.equal(eq.args.field.required, true);
  assert.equal(eq.args.tune.type, 'int');
  assert.equal(list.find((c) => c.name === 'parse.tuneCount').args.tune, undefined, 'file-level check has no tune arg');
});

test('every message key a check declares exists in en.json', () => {
  for (const c of listChecks()) for (const k of c.messages) assert.ok(strings[k], `${c.name}: ${k}`);
  for (const k of ['check.unknown', 'check.bad_args', 'check.crashed', 'check.no_tune', 'check.tune_missing']) assert.ok(strings[k], k);
  for (const code of PRESCAN_CODES) assert.ok(strings[messageKey(code)], code);
});

test('register rejects duplicates and bad schemas; getCheck finds checks', () => {
  assert.throws(() => register('bars.match', {}, () => []), /duplicate/);
  assert.throws(() => register('x.y', { a: { type: 'nope' } }, () => []), /unknown type/);
  assert.throws(() => register('x.y', { tune: { type: 'int' } }, () => []), /reserved/);
  assert.throws(() => register('nodot', {}, () => []), /bad check name/);
  assert.equal(getCheck('bars.match').group, 'bars');
});

test('runCheck: unknown check and bad arguments fail with a message, never throw', () => {
  let r = run(tune('CDEF|'), { name: 'bars.nonsense' });
  assert.equal(r.pass, false);
  assert.match(r.message, /no check called bars\.nonsense/);
  r = run(tune('CDEF|'), { name: 'bars.count' });
  assert.match(r.message, /argument count is required/);
  r = run(tune('CDEF|'), { name: 'bars.count', count: 'four' });
  assert.match(r.message, /argument count must be a whole number/);
  r = run(tune('CDEF|'), { name: 'bars.count', count: 1, colour: 'red' });
  assert.match(r.message, /argument colour is not an argument/);
  assert.deepEqual(validateArgs('header.has', { field: 'KK' }).map((e) => e.arg), ['field']);
  assert.deepEqual(runCheck({ model: { tunes: [] } }, null).issues.map((i) => i.code), ['unknown']);
});

test('results carry code, messageKey, params and location for the rubric', () => {
  const r = fail(tune('CDEFG|'), { name: 'bars.match' }, 'Bar 1 adds up to 5 quarter notes; expected 4');
  const i = r.issues[0];
  assert.equal(i.code, 'bars.match.over');
  assert.equal(i.messageKey, 'check.bars.match.over');
  assert.equal(i.check, 'bars.match');
  assert.deepEqual(i.location, { tune: 0, voice: '', bar: 1, line: 6 });
  assert.equal(i.params.found, '5');
  assert.equal(i.params.expected, '4');
  assert.equal(i.severity, 'error');
});

test('no tune at all fails tune-level checks (an empty editor must not pass)', () => {
  fail('', { name: 'bars.match' }, 'no tune to check');
  fail('   \n', { name: 'parse.noWarnings' }, 'no tune to check');
  fail('', { name: 'parse.tuneCount' }, 'has 0 tunes; expected at least 1');
});

// ---- tune scoping -----------------------------------------------------------------------------------------

const BOOK = `X:1
T:good
M:4/4
L:1/4
K:C
CDEF|GABc|]

X:2
T:bad
M:3/4
L:1/4
K:G
GAB|cdef|]
`;

test('tune: n scopes a check to one tune of a multi-tune file', () => {
  fail(BOOK, { name: 'bars.match' }, 'Bar 2 in tune 2 adds up to 4 quarter notes; expected 3');
  pass(BOOK, { name: 'bars.match', tune: 0 });
  fail(BOOK, { name: 'bars.match', tune: 1 }, 'Bar 2 in tune 2 adds up to 4 quarter notes');
  pass(BOOK, { name: 'header.equals', field: 'K', value: 'C', tune: 0 });
  fail(BOOK, { name: 'header.equals', field: 'K', value: 'C', tune: 1 }, 'K: is G; expected C');
  fail(BOOK, { name: 'header.equals', field: 'K', value: 'C' }, 'K: is G');
  fail(BOOK, { name: 'bars.match', tune: 5 }, 'tune 6', 'only 2 tunes');
  pass(BOOK, { name: 'parse.tuneCount', count: 2 });
});

// ---- parse and prescan ------------------------------------------------------------------------------------

test('parse.noWarnings', () => {
  pass(tune('CDEF|'), { name: 'parse.noWarnings' });
  const r = fail(tune('CDEF|Q'), { name: 'parse.noWarnings' }, 'Line 6');
  assert.ok(r.issues[0].location.col >= 1);
});

test('parse.noPrescanErrors and prescan.clean', () => {
  pass(tune('CDEF|'), { name: 'parse.noPrescanErrors' });
  fail('X:1\nT:t\nK:C\nM:4/4\nCDEF|]\n', { name: 'parse.noPrescanErrors' }, 'Line 4', 'last header field');
  // info-level finding only fails when asked for
  pass(tune('CDEF'), { name: 'parse.noPrescanErrors' });
  fail(tune('CDEF'), { name: 'parse.noPrescanErrors', severity: 'info' }, 'Line 6', 'bar line');
  pass(tune('CDEF|]'), { name: 'prescan.clean', codes: ['MISSING_FINAL_BAR'] });
  fail(tune('CDEF'), { name: 'prescan.clean', codes: ['MISSING_FINAL_BAR'] }, 'Line 6', 'does not end with a bar line');
  pass(tune('CDEF'), { name: 'prescan.clean', codes: ['K_MISSING'] });
  fail('X:1\nM:4/4\nCDEF|]\n', { name: 'prescan.clean' }, 'K:');
  assert.equal(run(BOOK, { name: 'prescan.clean', tune: 1 }).pass, true, 'prescan checks respect tune scoping');
  const dirty = BOOK.replace('GAB|cdef|]', 'GAB|cdef');
  pass(dirty, { name: 'prescan.clean', codes: ['MISSING_FINAL_BAR'], tune: 0 });
  fail(dirty, { name: 'prescan.clean', codes: ['MISSING_FINAL_BAR'], tune: 1 }, 'Line 13');
  assert.equal(validateArgs('prescan.clean', { codes: ['NOPE'] }).length, 1);
});

test('parse.tuneCount', () => {
  pass(BOOK, { name: 'parse.tuneCount', count: 2 });
  pass(BOOK, { name: 'parse.tuneCount', min: 2, max: 3 });
  pass(tune('CDEF|'), { name: 'parse.tuneCount' });
  fail(BOOK, { name: 'parse.tuneCount', count: 3 }, 'file has 2 tunes; expected 3');
  fail(tune('CDEF|'), { name: 'parse.tuneCount', min: 2 }, 'has 1 tune; expected at least 2');
  fail(BOOK, { name: 'parse.tuneCount', max: 1 }, 'expected at most 1');
});

// ---- header -----------------------------------------------------------------------------------------------

test('header.has and header.required', () => {
  pass(tune('CDEF|'), { name: 'header.has', field: 'M' });
  fail('X:1\nT:t\nK:C\nCDEF|\n', { name: 'header.has', field: 'M' }, 'Line 1', 'no M: line');
  fail('X:1\nT:t\nK:C\nCDEF|\n', { name: 'header.has', field: 'M', tune: 0 }, 'no M: line');
  pass(tune('CDEF|'), { name: 'header.required', fields: ['X', 'T', 'M', 'L', 'K'] });
  const r = fail('X:1\nT:t\nK:C\nCDEF|\n', { name: 'header.required', fields: ['T', 'M', 'R'] }, 'missing the M: field');
  assert.deepEqual(r.issues.map((i) => i.params.field), ['M', 'R']);
  // file-header fields are inherited
  pass('M:3/4\n\nX:1\nT:t\nK:C\nCDE|\n', { name: 'header.has', field: 'M' });
});

test('header.equals compares K, M and L musically', () => {
  pass(tune('CDEF|', 'M:4/4\nL:1/4\nK:D'), { name: 'header.equals', field: 'K', value: 'D' });
  pass(tune('CDEF|', 'M:4/4\nL:1/4\nK:Dmaj'), { name: 'header.equals', field: 'K', value: 'D' });
  pass(tune('CDEF|', 'M:4/4\nL:1/4\nK:Am'), { name: 'header.equals', field: 'K', value: 'A minor' });
  pass(tune('CDEF|', 'M:C\nL:2/8\nK:C'), { name: 'header.equals', field: 'M', value: '4/4' });
  pass(tune('CDEF|', 'M:4/4\nL:2/8\nK:C'), { name: 'header.equals', field: 'L', value: '1/4' });
  pass(tune('CDEF|', 'M:4/4\nL:1/4\nK:C'), { name: 'header.equals', field: 'T', value: 'T', ignoreCase: true });
  fail(tune('CDEF|', 'M:4/4\nL:1/4\nK:G'), { name: 'header.equals', field: 'K', value: 'D' }, 'Line 5: K: is G; expected D');
  fail(tune('CDEF|', 'M:4/4\nL:1/4\nK:Dm'), { name: 'header.equals', field: 'K', value: 'D' }, 'K: is Dm; expected D');
  fail('X:1\nK:C\nC|\n', { name: 'header.equals', field: 'M', value: '4/4' }, 'has no M: line; expected M:4/4');
});

test('header.matches', () => {
  pass(tune('CDEF|'), { name: 'header.matches', field: 'T', pattern: '^t$' });
  pass(tune('CDEF|'), { name: 'header.matches', field: 'M', pattern: '^\\d/\\d$' });
  fail(tune('CDEF|'), { name: 'header.matches', field: 'T', pattern: '^[A-Z]', flags: '' }, 'Line 2: T: is t', '^[A-Z]');
  pass(tune('CDEF|'), { name: 'header.matches', field: 'T', pattern: '^[A-Z]', flags: 'i' });
  fail('X:1\nK:C\nC|\n', { name: 'header.matches', field: 'R', pattern: '.' }, 'no R: line');
  fail(tune('CDEF|'), { name: 'header.matches', field: 'T', pattern: '(' }, 'argument pattern');
});

test('header.kLast', () => {
  pass(tune('CDEF|'), { name: 'header.kLast' });
  fail('X:1\nT:t\nK:C\nM:4/4\nCDEF|\n', { name: 'header.kLast' }, 'Line 4', 'M: is written after K:');
  fail('X:1\nT:t\nM:4/4\nCDEF|\n', { name: 'header.kLast' }, 'no K: line');
});

test('header.unique', () => {
  pass(tune('CDEF|'), { name: 'header.unique' });
  fail('X:1\nT:t\nM:4/4\nM:3/4\nK:C\nCDEF|\n', { name: 'header.unique' }, 'Line 4', 'M: is written 2 times');
  pass('X:1\nT:a\nT:b\nM:4/4\nK:C\nCDEF|\n', { name: 'header.unique' });
  fail('X:1\nT:a\nT:b\nM:4/4\nK:C\nCDEF|\n', { name: 'header.unique', fields: ['T'] }, 'T: is written 2 times');
});

// ---- bars -------------------------------------------------------------------------------------------------

test('bars.match: over, under, pickup and compound meter', () => {
  pass(tune('CDEF|GABc|]'), { name: 'bars.match' });
  fail(tune('CDEF|GABcd|]'), { name: 'bars.match' }, 'Bar 2 adds up to 5 quarter notes; expected 4 (M:4/4)');
  fail(tune('CDEF|GAB|]'), { name: 'bars.match' }, 'Bar 2 adds up to 3 quarter notes; expected 4 (M:4/4)', 'fill the bar');
  fail(tune('CD|EFGA|]'), { name: 'bars.match' }, 'Bar 1 adds up to 2 quarter notes');
  pass(tune('A|GABc|BCD|]'), { name: 'bars.match' });
  pass(tune('c3 d3 | e3 f3|]', 'M:6/8\nL:1/8\nK:C'), { name: 'bars.match' });
  fail(tune('c3 d3 | e3 f2|]', 'M:6/8\nL:1/8\nK:C'), { name: 'bars.match' }, 'Bar 2 adds up to 5 eighth notes; expected 6 (M:6/8)');
  pass(tune('CDEF|GAB|]', 'M:none\nL:1/4\nK:C'), { name: 'bars.match' });
  fail(TWO_VOICES.replace('g a b c\'', 'g a b'), { name: 'bars.match' }, 'Bar 2 of voice 1 adds up to 3 quarter notes; expected 4');
});

test('bars.count and bars.min', () => {
  pass(tune('CDEF|GABc|]'), { name: 'bars.count', count: 2 });
  fail(tune('CDEF|GABc|]'), { name: 'bars.count', count: 4 }, 'has 2 bars; expected 4');
  fail(tune('CDEF|]'), { name: 'bars.count', count: 2 }, 'has 1 bar; expected 2');
  pass(tune('A|GABc|BCD|]'), { name: 'bars.count', count: 2 });
  pass(tune('CDEF|GABc|]'), { name: 'bars.min', min: 2 });
  fail(tune('CDEF|]'), { name: 'bars.min', min: 4 }, 'has 1 bar; expected at least 4');
  fail(tune('CDEF|]'), { name: 'bars.count', count: 1, voice: 'zz' }, 'Voice zz is not in this tune');
  fail(TWO_VOICES.replace('C, D, E, F, |', 'C, D, E, F, | C,4 |'), { name: 'bars.count', count: 2 }, 'of voice 2', 'has 3 bars; expected 2');
  pass(TWO_VOICES, { name: 'bars.count', count: 2, voice: '2' });
});

test('bar.duration', () => {
  pass(tune('CDEF|G2 A2|]'), { name: 'bar.duration', bar: 2, beats: 4 });
  pass(tune('CDEF|G3|]'), { name: 'bar.duration', bar: 2, beats: 3 });
  pass(tune('CDEF|G3/2|]'), { name: 'bar.duration', bar: 2, beats: '3/2' });
  fail(tune('CDEF|GABcd|]'), { name: 'bar.duration', bar: 2, beats: 4 }, 'Bar 2 adds up to 5 quarter notes; expected 4');
  fail(tune('CDEF|]'), { name: 'bar.duration', bar: 3, beats: 4 }, 'There is no bar 3', 'the music has 1 written bar.');
  pass(TWO_VOICES, { name: 'bar.duration', bar: 1, beats: 4, voice: '2' });
  fail(TWO_VOICES.replace('G, A, B, C |', 'G, A, B, |'), { name: 'bar.duration', bar: 2, beats: 4, voice: '2' }, 'Bar 2 of voice 2 adds up to 3 quarter notes; expected 4');
  fail(TWO_VOICES, { name: 'bar.duration', bar: 1, beats: 4, voice: '9' }, 'Voice 9');
});

test('voices.count, voices.barCountEqual and voices.aligned', () => {
  pass(TWO_VOICES, { name: 'voices.count', count: 2 });
  pass(tune('CDEF|'), { name: 'voices.count' });
  fail(tune('CDEF|'), { name: 'voices.count', count: 3 }, 'has 1 voice with music; expected 3');
  fail(TWO_VOICES, { name: 'voices.count', min: 3 }, 'has 2 voices with music; expected at least 3');
  pass(TWO_VOICES, { name: 'voices.barCountEqual' });
  fail(TWO_VOICES.replace('G, A, B, C |]', 'G, A, B, C | C,4 |]'), { name: 'voices.barCountEqual' }, 'Voice 2 has 3 bars but voice 1 has 2');
  pass(TWO_VOICES, { name: 'voices.aligned' });
  const r = fail(TWO_VOICES.replace('G, A, B, C |]', 'G, A, B, |]'), { name: 'voices.aligned' }, 'Bar 2 of voice 2 adds up to 3 quarter notes, but bar 2 of voice 1 is 4 quarter notes');
  assert.equal(r.issues[0].location.voice, '2');
});

// ---- notes ------------------------------------------------------------------------------------------------

test('notes.inRange', () => {
  pass(tune('C,DEF|GABc|]'), { name: 'notes.inRange', low: 'C,', high: 'c' });
  pass(tune('CDEF|GABc|]'), { name: 'notes.inRange', low: 'C4', high: 'C5' });
  fail(tune('CDEF|GABd|]'), { name: 'notes.inRange', low: 'C', high: 'c' }, 'Bar 2: the note “d” is higher than “c”', 'line 6');
  fail(tune('CDEF|GAB,c|]'), { name: 'notes.inRange', low: 'C', high: 'c' }, 'Bar 2: the note “B,” is lower than “C”');
  fail(tune('[CEg]F|]'), { name: 'notes.inRange', low: 'C', high: 'c' }, 'the note “g” is higher');
  fail(tune('z4|]'), { name: 'notes.inRange', low: 'C', high: 'c' }, 'no notes to check');
  fail(tune('CDEF|]'), { name: 'notes.inRange', low: 'H', high: 'c' }, 'argument low');
  // the voices of a multi-voice tune are checked separately
  fail(TWO_VOICES, { name: 'notes.inRange', low: 'C', high: "c'" }, 'Bar 1 of voice 2');
  pass(TWO_VOICES, { name: 'notes.inRange', low: 'C,', high: "c'", voice: '2' });
});

test('notes.pitchClassesWithin', () => {
  pass(tune('CDEF|GABc|]'), { name: 'notes.pitchClassesWithin', classes: ['C', 'D', 'E', 'F', 'G', 'A', 'B'] });
  fail(tune('CDEF|GA^Ac|]'), { name: 'notes.pitchClassesWithin', classes: ['C', 'D', 'E', 'F', 'G', 'A', 'B'] }, 'Bar 2: the note “^A” is not one of the allowed notes', 'line 6');
  pass(tune('CDEG|GEDC|]'), { name: 'notes.pitchClassesWithin', classes: ['C', 'D', 'E', 'G'] });
  pass(tune('^FGAB|]'), { name: 'notes.pitchClassesWithin', classes: ['Gb', 'G', 'A', 'B'] });
  pass(tune('GABc|]', 'M:4/4\nL:1/4\nK:G'), { name: 'notes.pitchClassesWithin', inKey: true });
  fail(tune('GAB^c|]', 'M:4/4\nL:1/4\nK:G'), { name: 'notes.pitchClassesWithin', inKey: true }, 'Bar 1: the note “^c” is not one of the allowed notes (the key)');
  pass(tune('CDEF|GAB^c|]'), { name: 'notes.pitchClassesWithin', classes: ['C', 'D', 'E', 'F', 'G', 'A', 'B', 'C#'], minRatio: 0.9 });
  fail(tune('CDEF|GA^A^c|]', 'M:4/4\nL:1/4\nK:C'), { name: 'notes.pitchClassesWithin', classes: ['C', 'D', 'E', 'F', 'G', 'A', 'B'], minRatio: 0.9 }, 'Only 75% of the notes are in', 'at least 90%', 'first one outside is “^A” in bar 2');
  fail(tune('CDEF|]'), { name: 'notes.pitchClassesWithin' }, 'give `classes` or `inKey`');
});

test('notes.startsOn and notes.endsOn', () => {
  pass(tune('CDEF|GABc|]'), { name: 'notes.startsOn' });
  pass(tune('CDEF|GABc|]'), { name: 'notes.endsOn', on: 'tonic' });
  pass(tune('C,DEF|GABC|]'), { name: 'notes.startsOn' });
  pass(tune('GABc|dedG|]', 'M:4/4\nL:1/4\nK:G'), { name: 'notes.endsOn' });
  pass(tune('EFGA|BcdE|]', 'M:4/4\nL:1/4\nK:Am'), { name: 'notes.startsOn', on: 'E' });
  fail(tune('DEFG|GABc|]'), { name: 'notes.startsOn' }, 'The first note is D (bar 1, line 6, column 1)', 'start on C');
  fail(tune('CDEF|GABd|]'), { name: 'notes.endsOn' }, 'The last note is D (bar 2, line 6', 'end on C');
  fail(tune('CDEF|GABc|]', 'M:4/4\nL:1/4\nK:G'), { name: 'notes.endsOn' }, 'The last note is C', 'end on G');
  fail(tune('CDEF|GABc|]', 'M:4/4\nL:1/4\nK:Am'), { name: 'notes.startsOn', on: 'E' }, 'start on E');
  pass(tune('z C D E|F G A B|c3 z|]'), { name: 'notes.endsOn' });
  fail(tune('z4|]'), { name: 'notes.startsOn' }, 'no notes to check');
  pass(TWO_VOICES, { name: 'notes.startsOn' });
  fail(TWO_VOICES, { name: 'notes.startsOn', on: 'D', voice: '2' }, 'The first note of voice 2 is C');
});

test('notes.hasAccidentalInScale', () => {
  pass(tune('A B c d|e f ^g a|]', 'M:4/4\nL:1/4\nK:Am'), { name: 'notes.hasAccidentalInScale' });
  fail(tune('A B c d|e f g a|]', 'M:4/4\nL:1/4\nK:Am'), { name: 'notes.hasAccidentalInScale' }, 'accidental that belongs to A minor');
  fail(tune('A B c d|e ^d g a|]', 'M:4/4\nL:1/4\nK:Am'), { name: 'notes.hasAccidentalInScale' }, 'belongs to A minor');
  pass(tune('C D E F|G A ^G c|]'), { name: 'notes.hasAccidentalInScale' });
  fail(tune('C D E F|G A B c|]', 'M:4/4\nL:1/4\nK:C'), { name: 'notes.hasAccidentalInScale' }, 'belongs to C major');
  // a note that the key signature already sharpens is not an accidental
  fail(tune('G A B c|d e ^f g|]', 'M:4/4\nL:1/4\nK:G'), { name: 'notes.hasAccidentalInScale' }, 'belongs to G major');
});

test('notes.letters', () => {
  pass(tune('CDEF|GABc|]'), { name: 'notes.letters', sequence: ['C', 'D', 'E', 'F', 'G', 'A', 'B', 'C'] });
  pass(tune('CDEF|GABc|]'), { name: 'notes.letters', sequence: ['C', 'D', 'E'], mode: 'prefix' });
  pass(tune('CDEF|GABc|]'), { name: 'notes.letters', sequence: ['F', 'G', 'A'], mode: 'contains' });
  pass(tune('G^FEF|]', 'M:4/4\nL:1/4\nK:C'), { name: 'notes.letters', sequence: ['G', 'F#', 'E', 'F#'] });
  fail(tune('CDEF|GABc|]'), { name: 'notes.letters', sequence: ['C', 'D', 'F', 'F', 'G', 'A', 'B', 'C'] }, 'Note 3 (bar 1, line 6, column 3) is E; expected F');
  fail(tune('CDEF|GABc|]'), { name: 'notes.letters', sequence: ['C', 'D'] }, 'has 8 notes; expected 2');
  fail(tune('CD z2|]'), { name: 'notes.letters', sequence: ['C', 'D', 'E'] }, 'has 2 notes; expected 3');
  fail(tune('CDEF|GABc|]'), { name: 'notes.letters', sequence: ['G', 'F'], mode: 'contains' }, 'sequence G F does not appear');
  fail(tune('G^FEF|]', 'M:4/4\nL:1/4\nK:C'), { name: 'notes.letters', sequence: ['G', 'F', 'E', 'F'] }, 'Note 2', 'is F#; expected F');
});

const DRUMS = `X:1
T:Groove
M:4/4
L:1/4
%%MIDI drummap C 36
%%MIDI drummap c 38
%%score 1 2
V:1 clef=treble
V:2 clef=perc
K:C
V:1
CDEF|]
V:2
K:clef=perc
C c C c|]
`;

test('notes.onlyMappedDrums', () => {
  pass(DRUMS, { name: 'notes.onlyMappedDrums' });
  fail(DRUMS.replace('C c C c', 'C c D c'), { name: 'notes.onlyMappedDrums' }, 'Bar 1 of voice 2: the drum note “D” has no %%MIDI drummap line', 'line 15, column 5');
  fail(tune('CDEF|]'), { name: 'notes.onlyMappedDrums' }, 'There is no drum voice');
});

// ---- review fixes -----------------------------------------------------------------------------------------

const TUNE_LEVEL = [
  { name: 'parse.noWarnings' }, { name: 'parse.noPrescanErrors' }, { name: 'prescan.clean' }, { name: 'header.has', field: 'K' },
  { name: 'header.kLast' }, { name: 'bars.match' }, { name: 'bars.count', count: 0 }, { name: 'bars.min', min: 0 },
  { name: 'bar.duration', bar: 1, beats: 4 }, { name: 'voices.count' }, { name: 'voices.aligned' },
  { name: 'voices.barCountEqual' }, { name: 'notes.inRange', low: 'C', high: 'c' }, { name: 'notes.startsOn' },
  { name: 'notes.onlyMappedDrums' },
];

test('a header-only tune fails every check that requires music (no vacuous passes)', () => {
  const text = 'X:1\nT:t\nK:C\n';
  for (const spec of TUNE_LEVEL) {
    const r = run(text, spec);
    if (!listChecks().find((c) => c.name === spec.name).requiresMusic) continue;
    assert.equal(r.pass, false, spec.name);
    assert.equal(r.issues[0].code, 'notes.none', spec.name);
    assert.match(r.message, /no notes to check/, spec.name);
  }
  assert.equal(run(text, { name: 'parse.tuneCount', count: 1 }).pass, true, 'tuneCount stays exempt');
});

test('a tune that is too large fails every tune-level check with check.too_large', () => {
  const big = `X:1\nT:big\nM:4/4\nK:C\n${'C'.repeat(1 << 20)}|\n`;
  for (const spec of TUNE_LEVEL) {
    const r = run(big, spec);
    assert.equal(r.pass, false, spec.name);
    assert.ok(r.issues.some((i) => i.code === 'too_large'), spec.name);
    assert.match(r.message, /too large to analyse/, spec.name);
  }
  assert.equal(run(big, { name: 'parse.tuneCount', count: 1 }).pass, true);
});

test('bar lengths are counted in the meter denominator note', () => {
  const m = (body, meter) => tune(body, `M:${meter}\nL:1/8\nK:C`);
  fail(m('c3 d3 | e3 f2 |]', '6/8'), { name: 'bars.match' }, 'Bar 2 adds up to 5 eighth notes; expected 6 (M:6/8)');
  fail(m('c3 d3 | e3 f4 |]', '6/8'), { name: 'bars.match' }, 'Bar 2 adds up to 7 eighth notes; expected 6');
  pass(m('c3 d3 | e3 f3 |]', '6/8'), { name: 'bar.duration', bar: 2, beats: 6 });
  fail(m('c3 d3 | e3 f2 |]', '6/8'), { name: 'bar.duration', bar: 2, beats: 6 }, 'Bar 2 adds up to 5 eighth notes; expected 6.');
  fail(m('c2 d2 e2 f2 | g2 a2 b2 c\'|]', '2/2'), { name: 'bars.match' }, 'Bar 2 adds up to 1 3/4 half notes; expected 2 (M:2/2)');
  pass(m('c4 d4 | e4 f4 |]', '2/2'), { name: 'bar.duration', bar: 1, beats: 2 });
  fail(m('c d e | f g |]', '3/8'), { name: 'bars.match' }, 'Bar 2 adds up to 2 eighth notes; expected 3 (M:3/8)');
  pass(m('c d e | f g a |]', '3/8'), { name: 'bar.duration', bar: 1, beats: 3 });
  fail(m('c d e | f g a b |]', '3/8'), { name: 'bar.duration', bar: 2, beats: 3 }, 'adds up to 4 eighth notes; expected 3');
  fail(m('c d e | f |]', '3/8').replace('L:1/8', 'L:1/4'), { name: 'bars.match' }, 'Bar 1 adds up to 6 eighth notes; expected 3');
  fail(tune('CDEF|G A B/2 |]'), { name: 'bars.match' }, 'Bar 2 adds up to 2 1/2 quarter notes; expected 4');
  fail(tune('C|]', 'M:4/4\nL:1/4\nK:C'), { name: 'bars.match' }, 'Bar 1 adds up to 1 quarter note; expected 4');
  pass(tune('CDEF|GAB|]', 'M:none\nL:1/4\nK:C'), { name: 'bars.match' });
});

test('bar positions are written bar numbers; bars.count counts musical bars', () => {
  const t = tune('G|c d e f|g a b|]');
  pass(t, { name: 'bar.duration', bar: 1, beats: 1 });
  pass(t, { name: 'bar.duration', bar: 2, beats: 4 });
  fail(t, { name: 'bar.duration', bar: 3, beats: 4 }, 'Bar 3 adds up to 3 quarter notes; expected 4');
  fail(t, { name: 'bar.duration', bar: 4, beats: 4 }, 'There is no bar 4; the music has 3 written bars.');
  pass(t, { name: 'bars.count', count: 2 });
  fail(t, { name: 'bars.count', count: 3 }, 'has 2 bars (not counting the pickup); expected 3');
  fail(t, { name: 'bars.min', min: 3 }, 'has 2 bars (not counting the pickup); expected at least 3');
  fail(tune('CDEF|]'), { name: 'bar.duration', bar: 3, beats: 4 }, 'There is no bar 3; the music has 1 written bar.');
});

test('validateArgs ignores inherited names', () => {
  for (const k of ['constructor', 'toString', 'hasOwnProperty']) {
    const r = run(tune('CDEF|'), { name: 'bars.count', count: 1, [k]: 1 });
    assert.equal(r.pass, false, k);
    assert.match(r.message, new RegExp(`argument ${k} is not an argument`));
  }
  const proto = JSON.parse('{"count":1,"__proto__":1}');
  assert.deepEqual(validateArgs('bars.count', proto).map((e) => e.arg), ['__proto__']);
  assert.match(run(tune('CDEF|'), { name: 'bars.count', ...proto }).message, /not an argument/);
});

test('tune_missing uses the 1-based tune number and plural', () => {
  fail(BOOK, { name: 'bars.match', tune: 2 }, 'tune 3', 'only 2 tunes');
  fail(tune('CDEF|'), { name: 'bars.match', tune: 1 }, 'tune 2', 'only 1 tune.');
});

test('pitches in messages are quoted and warnings do not end in a double period', () => {
  fail(tune("CDEF|GAB,c|]"), { name: 'notes.inRange', low: 'C', high: 'c' }, 'the note “B,” is lower than “C”, the lowest');
  fail(tune('CDEF|GABc|]'), { name: 'notes.inRange', low: 'D,', high: 'B' }, 'is higher than “B”, the highest');
  const r = fail(tune('CDEF|Q'), { name: 'parse.noWarnings' }, 'Line 6');
  assert.ok(!/\.\./.test(r.message), r.message);
  assert.match(r.message, /: Unknown character ignored\. Fix this before checking again\.$/);
});

test('header checks and parse.noWarnings accept a header-only tune; the registry declares requiresMusic', () => {
  const head = 'X:1\nT:t\nM:4/4\nL:1/4\nK:C\n';
  for (const spec of [
    { name: 'header.has', field: 'K' }, { name: 'header.equals', field: 'K', value: 'C' },
    { name: 'header.required', fields: ['X', 'T', 'M', 'K'] }, { name: 'header.kLast' }, { name: 'header.unique' },
    { name: 'header.matches', field: 'T', pattern: '^t$' }, { name: 'parse.noWarnings' },
  ]) pass(head, spec);
  const two = `${head}\nX:2\nT:u\nM:3/4\nL:1/4\nK:G\n`;
  pass(two, { name: 'header.has', field: 'K' });
  pass(two, { name: 'header.equals', field: 'K', value: 'G', tune: 1 });
  fail(two, { name: 'header.equals', field: 'K', value: 'C' }, 'K: is G; expected C');
  fail(head, { name: 'bars.match' }, 'no notes to check');
  const flags = Object.fromEntries(listChecks().map((c) => [c.name, c.requiresMusic]));
  assert.equal(flags['header.has'], false);
  assert.equal(flags['parse.noWarnings'], false);
  assert.equal(flags['bars.match'], true);
});
