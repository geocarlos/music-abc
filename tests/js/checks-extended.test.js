import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadAbcjs } from './helpers/load-abcjs.js';
import { parseMidi } from './helpers/midi.js';
import { createEngine, listChecks } from '../../src/music_abc/assets/js/validators/index.js';

const strings = JSON.parse(fs.readFileSync(new URL('../../src/music_abc/assets/strings/en.json', import.meta.url), 'utf8'));
const instruments = JSON.parse(fs.readFileSync(new URL('../../src/music_abc/assets/instruments.json', import.meta.url), 'utf8'));
const abcjs = loadAbcjs();
const engine = createEngine(abcjs, { strings });
const bankEngine = createEngine(abcjs, { strings, settings: { instruments } });

const tune = (body, head = 'M:4/4\nL:1/4\nK:C') => `X:1\nT:t\n${head}\n${body}\n`;
const run = (text, spec, eng = engine) => eng.check(text, [spec]).results[0];
const pass = (text, spec, eng) => {
  const r = run(text, spec, eng);
  assert.equal(r.pass, true, `${spec.name} should pass: ${r.messages.join(' | ')}`);
  assert.deepEqual(r.issues, []);
};
// A failing check must say where and what: the rendered message contains every fragment.
const fail = (text, spec, ...fragments) => {
  const eng = fragments[0] && fragments[0].engine ? fragments.shift().engine : engine;
  const r = run(text, spec, eng);
  assert.equal(r.pass, false, `${spec.name} should fail`);
  const all = r.messages.join(' | ');
  for (const f of fragments) assert.ok(all.includes(f), `messages ${JSON.stringify(all)} should include ${JSON.stringify(f)}`);
  return r;
};

// Lines: X:1 T:t M L K are 1..5, the music starts on line 6.

// ---- registry ---------------------------------------------------------------------------------------------

test('the extended vocabulary is registered with schemas, and every message key exists', () => {
  const list = listChecks();
  const names = list.map((c) => c.name);
  for (const n of [
    'bar.startsWithChordTone', 'chord.pitchClassSet', 'bass.rootOnBeatOne', 'bass.belowMelody', 'harmony.thirdAbove',
    'has.repeat', 'has.ending', 'has.tie', 'has.slur', 'has.rest', 'has.dotted', 'has.decoration', 'has.chordSymbols',
    'has.lyrics', 'has.tuplet', 'has.grace', 'repeats.balanced', 'variation.maxIdenticalBars', 'lyrics.slotsMatchNotes',
    'midi.programs.distinct', 'midi.programs.inBank', 'tempo.faster', 'source.changed', 'structure.form', 'score.directive',
    'tie.samePitch', 'structure.relation',
  ]) assert.ok(names.includes(n), n);
  assert.equal(list.find((c) => c.name === 'harmony.thirdAbove').args.ratio.default, 0.8);
  assert.equal(list.find((c) => c.name === 'structure.form').args.parts.required, true);
  assert.equal(list.find((c) => c.name === 'source.changed').args.tune, undefined, 'file-level check has no tune arg');
  for (const c of list) for (const k of c.messages) assert.ok(strings[k], `${c.name}: ${k}`);
});

// ---- harmony ----------------------------------------------------------------------------------------------

const SYMBOLS = '"C"E G c G | "F"A c f c | "G7"B d g d | "C"c4 |]'; // content plan 5.4

test('bar.startsWithChordTone', () => {
  pass(tune(SYMBOLS), { name: 'bar.startsWithChordTone' });
  // the chord in force carries over bars without a new symbol
  pass(tune('"C"E G c G | G E C E |]'), { name: 'bar.startsWithChordTone' });
  fail(tune('"C"D G c G | "F"A c f c |]'), { name: 'bar.startsWithChordTone' },
    'Bar 1 starts on “D”, which is not in the chord C (C E G)', 'line 6');
  fail(tune('"C"E G c G | "F"B c f c |]'), { name: 'bar.startsWithChordTone' }, 'Bar 2 starts on “B”', 'chord F (F A C)');
  fail(tune('E G c G | "F"A c f c |]'), { name: 'bar.startsWithChordTone' }, 'Bar 1', 'no chord symbol yet');
  fail(tune('E G c G | A c f c |]'), { name: 'bar.startsWithChordTone' }, 'no chord symbols to compare with');
  fail(tune('"Cadd9"E G c G |]'), { name: 'bar.startsWithChordTone' }, 'the chord symbol “Cadd9” is not one this app knows');
  // a pickup bar precedes the first chord and is not compared; N.C. bars are skipped
  pass(tune('"C"G | E G c G | "N.C."D G c G |]'), { name: 'bar.startsWithChordTone' });
  // minRatio: three of four bars start on a chord tone
  const three = tune('"C"E G c G | "F"A c f c | "G7"B d g d | "C"D4 |]');
  fail(three, { name: 'bar.startsWithChordTone' }, 'Bar 4 starts on “D”');
  pass(three, { name: 'bar.startsWithChordTone', minRatio: 0.75 });
  fail(three, { name: 'bar.startsWithChordTone', minRatio: 0.8 }, 'Only 75% of the bars start on a chord tone; at least 80% are needed', 'first miss is “D” over C in bar 4');
  // a slash chord accepts its bass note
  pass(tune('"C/E"E G c G |]'), { name: 'bar.startsWithChordTone' });
});

test('bar.startsWithChordTone requireNotes and chords (off by default)', () => {
  const rest = '"C"E G c G | "F"z4 | "G"B d g d | "C"c4 |]';
  pass(tune(rest), { name: 'bar.startsWithChordTone' }); // default: a rest-only bar is skipped
  pass(tune(rest), { name: 'bar.startsWithChordTone', requireNotes: false });
  fail(tune(rest), { name: 'bar.startsWithChordTone', requireNotes: true }, 'Bar 2 has no notes');
  pass(tune(SYMBOLS), { name: 'bar.startsWithChordTone', requireNotes: true });
  const list = ['C', 'F', 'G7', 'C'];
  pass(tune(SYMBOLS), { name: 'bar.startsWithChordTone', chords: list, requireNotes: true });
  pass(tune('"C"E G c G | "Fmaj"A c f c | "G7"B d g d | "C"c4 |]'), { name: 'bar.startsWithChordTone', chords: list });
  pass(tune('"Am"E G c G | "Amin"A c f c |]'), { name: 'bar.startsWithChordTone', chords: ['Am', 'Am'] });
  fail(tune('"C"E G c G | "Dm"A c f c | "G7"B d g d | "C"c4 |]'), { name: 'bar.startsWithChordTone', chords: list }, 'Bar 2 should be under the chord F, but the chord there is Dm');
  fail(tune('"C"E G c G | A c f c | B d g d | c4 |]'), { name: 'bar.startsWithChordTone', chords: list }, 'Bar 2 should be under the chord F, but the chord there is C');
  fail(tune('"C"E G c G | "N.C."A c f c | "G7"B d g d | "C"c4 |]'), { name: 'bar.startsWithChordTone', chords: list }, 'Bar 2 should be under the chord F');
  fail(tune('E G c G | "F"A c f c | "G7"B d g d | "C"c4 |]'), { name: 'bar.startsWithChordTone', chords: list }, 'Bar 1 should be under the chord C, but the chord there is none');
  fail(tune('"C"E G c G | "F"z4 | "G7"B d g d | "C"c4 |]'), { name: 'bar.startsWithChordTone', chords: list, requireNotes: true }, 'Bar 2 has no notes');
  fail(tune('"C"E G c G | "F"A c f c |]'), { name: 'bar.startsWithChordTone', chords: ['C', 'G'] }, 'Bar 2 should be under the chord G');
  fail(tune(SYMBOLS), { name: 'bar.startsWithChordTone', chords: ['C', 'Foo'] }, 'does not know');
});

test('chord.pitchClassSet', () => {
  const chords = tune('[ACE] [FAc] | [GBd] [A,CE] |]');
  pass(chords, { name: 'chord.pitchClassSet', chord: 'Am' });
  pass(chords, { name: 'chord.pitchClassSet', chord: 'F', index: 2 });
  pass(chords, { name: 'chord.pitchClassSet', chord: 'G', bar: 2 });
  pass(chords, { name: 'chord.pitchClassSet', chord: 'Am', index: 4, rootPosition: true });
  fail(tune('[ACD] [FAc] |]'), { name: 'chord.pitchClassSet', chord: 'Am' }, 'Am chord needs E, which is missing in bar 1 (line 6, column 1)', 'D is not part of Am chord');
  fail(tune('[CEA] [FAc] |]'), { name: 'chord.pitchClassSet', chord: 'Am', rootPosition: true }, 'The lowest note is C; in root position the lowest note is the root, A in bar 1');
  pass(tune('[CEA] [FAc] |]'), { name: 'chord.pitchClassSet', chord: 'Am' });
  fail(chords, { name: 'chord.pitchClassSet', chord: 'G', bar: 1 }, 'G chord needs G, which is missing in bar 1', 'needs B', 'needs D');
  fail(chords, { name: 'chord.pitchClassSet', chord: 'C', index: 9 }, 'no written chord number 9 to compare with C; it has 4 written chords');
  fail(tune('C D E F |]'), { name: 'chord.pitchClassSet', chord: 'C' }, 'no written chord number 1', 'it has 0 written chords', '[CEG]');
  fail(tune('[CEG] |]'), { name: 'chord.pitchClassSet', chord: 'Cadd9' }, 'argument chord is not a chord symbol');
  // spelling: F# A# C# is Gb major, accepted unless spelling matters
  pass(tune('[^F^A^c] |]'), { name: 'chord.pitchClassSet', chord: 'Gb' });
  fail(tune('[^F^A^c] |]'), { name: 'chord.pitchClassSet', chord: 'Gb', acceptEnharmonic: false }, 'F# sounds right, but Gb chord spells it Gb; write Gb instead in bar 1');
  fail(tune('[CEG] |]'), { name: 'chord.pitchClassSet', chord: 'C', voice: 'zz' }, 'Voice zz is not in this tune');
});

const BASS = (bass) => `X:1
T:duo
M:4/4
L:1/4
V:1
V:2 clef=bass
K:C
V:1
"C"c d e f | "G"g f d B |]
V:2
${bass}
`;

test('bass.rootOnBeatOne', () => {
  pass(BASS('C,2 G,2 | G,2 D2 |]'), { name: 'bass.rootOnBeatOne', voice: '2' });
  fail(BASS('C,2 G,2 | D,2 D2 |]'), { name: 'bass.rootOnBeatOne', voice: '2' },
    'Bar 2 of voice 2: the bass starts on “D,”, but the chord there is G; start on G (line 11, column 11)');
  fail(BASS('z C, G,2 | G,2 D2 |]'), { name: 'bass.rootOnBeatOne', voice: '2' }, 'Bar 1 of voice 2: the bass is silent on beat one, but the chord there is C');
  pass(BASS('C,2 G,2 | G,2 D2 |]').replace('"G"g', '"G/B"g').replace('G,2 D2', 'B,,2 D2'), { name: 'bass.rootOnBeatOne', voice: '2' });
  fail(tune('"C"CDEF|]'), { name: 'bass.rootOnBeatOne', voice: '5' }, 'Voice 5 is not in this tune');
  fail(BASS('C,2 G,2 | G,2 D2 |]').replace(/"[CG]"/g, ''), { name: 'bass.rootOnBeatOne', voice: '2' }, 'no chord symbols to compare with');
});

test('bass.belowMelody', () => {
  const duo = `X:1\nT:duo\nM:4/4\nL:1/4\nV:1\nV:2 clef=bass\nK:C\nV:1\nc d e f | g a b c' |]\nV:2\nC, D, E, F, | G, A, B, C |]\n`;
  pass(duo, { name: 'bass.belowMelody', bass: '2', melody: '1' });
  const r = fail(duo, { name: 'bass.belowMelody', bass: '1', melody: '2' }, 'The bass voice 1 averages about', 'but the melody voice 2 averages about', 'Move the bass lower');
  assert.equal(r.issues[0].location.voice, '1');
  // average, not every note: one high bass note does not fail it
  pass(duo.replace('C, D, E, F,', "C, D, E, c'"), { name: 'bass.belowMelody', bass: '2', melody: '1' });
  fail(duo, { name: 'bass.belowMelody', bass: '2', melody: '9' }, 'Voice 9 is not in this tune');
});

const PAIR = (harmony) => `X:1\nT:thirds\nM:4/4\nL:1/4\nV:1\nV:2\nK:C\nV:1\nC D E F | G A B c |]\nV:2\n${harmony}\n`;

test('harmony.thirdAbove', () => {
  const thirds = 'E F G A | B c d e |]';
  pass(PAIR(thirds), { name: 'harmony.thirdAbove', melody: '1', harmony: '2' });
  // a sixth above and a tenth above count as well (letter steps 5 and 9)
  pass(PAIR('A, B, C D | E F G A |]').replace('A, B, C D', 'A B c d').replace('E F G A', 'e f g a'), { name: 'harmony.thirdAbove', melody: '1', harmony: '2' });
  pass(PAIR('E F G A | B c d F |]'), { name: 'harmony.thirdAbove', melody: '1', harmony: '2', ratio: 0.8 });
  const r = fail(PAIR('E F E A | B c B e |]'), { name: 'harmony.thirdAbove', melody: '1', harmony: '2' },
    'Only 75% of the harmony notes of voice 2 are a third or sixth above the melody; at least 80% are needed', 'first miss is in bar 1: “E” against the melody note “E”');
  assert.equal(r.issues[0].location.voice, '2');
  pass(PAIR('E F E A | B c B e |]'), { name: 'harmony.thirdAbove', melody: '1', harmony: '2', ratio: 0.75 });
  fail(PAIR('E E E E | E E E E |]'), { name: 'harmony.thirdAbove', melody: '1', harmony: '2' }, 'Only 12% of the harmony notes of voice 2');
  // below the melody, and a unison, are not "above"
  fail(PAIR('A, B, C D | E F G A |]'), { name: 'harmony.thirdAbove', melody: '1', harmony: '2' }, 'Only 0%');
  fail(PAIR(thirds), { name: 'harmony.thirdAbove', melody: '1', harmony: '7' }, 'Voice 7 is not in this tune');
  // voices that never start together cannot be compared
  fail(`X:1\nT:t\nM:4/4\nL:1/4\nV:1\nV:2\nK:C\nV:1\nC D E F |]\nV:2\nz/ E F G A/ |]\n`, { name: 'harmony.thirdAbove', melody: '1', harmony: '2' }, 'no notes that start together');
});

// ---- constructs -------------------------------------------------------------------------------------------

test('has.repeat, has.ending and repeats.balanced', () => {
  pass(tune('|: CDEF | GABc :|]'), { name: 'has.repeat' });
  fail(tune('CDEF | GABc |]'), { name: 'has.repeat' }, 'The music has 0 repeat signs; expected at least 1', 'Add a repeat with |: and :|');
  fail(tune('|: CDEF | GABc :|]'), { name: 'has.repeat', min: 3 }, 'has 2 repeat signs; expected at least 3');
  pass(tune('|: CDEF | [1 GABc :| [2 GAB2 |]'), { name: 'has.ending' });
  fail(tune('|: CDEF | GABc :|]'), { name: 'has.ending' }, 'has 0 endings', '[1 and [2');
  pass(tune('|: CDEF | [1 GABc :| [2 GAB2 |]'), { name: 'has.ending', min: 2 });
  pass(tune('|: CDEF | GABc :|]'), { name: 'repeats.balanced' });
  pass(tune('CDEF | GABc |]'), { name: 'repeats.balanced' });
  fail(tune('|: CDEF | GABc |]'), { name: 'repeats.balanced' }, 'Line 6', 'repeat sign |:', 'no matching partner');
  fail(tune('CDEF | [1 GABc | [2 GAB2 |]'), { name: 'repeats.balanced' }, 'ending [1', 'not part of a repeat');
  const two = `X:1\nT:a\nM:4/4\nL:1/4\nK:C\n|: CDEF | GABc :|]\n\nX:2\nT:b\nM:4/4\nL:1/4\nK:C\n|: CDEF | GABc |]\n`;
  pass(two, { name: 'repeats.balanced', tune: 0 });
  fail(two, { name: 'repeats.balanced', tune: 1 }, 'Line 13');
});

test('has.tie, has.slur, has.rest, has.dotted', () => {
  pass(tune('C-C D E |]'), { name: 'has.tie' });
  pass(tune('C2- | C2 D E |]'), { name: 'has.tie' });
  fail(tune('(CD) E F |]'), { name: 'has.tie' }, 'has 0 ties', 'as in C-C');
  // a hyphen that does not join two notes of the same pitch is not a tie (abcjs sets it anyway)
  fail(tune('C-D E F |]'), { name: 'has.tie' }, 'has 0 ties', 'as in C-C');
  fail(tune('C D E F- | G A B c |]'), { name: 'has.tie' }, 'has 0 ties');
  fail(tune('C D E F- |]'), { name: 'has.tie' }, 'has 0 ties');
  fail(tune('C D E F- | z F G A |]'), { name: 'has.tie' }, 'has 0 ties');
  pass(tune('C D E F- | F G A B |]'), { name: 'has.tie' });
  pass(tune('[CE]-[CE] D E |]'), { name: 'has.tie' });
  pass(tune('C-{D}C D E |]'), { name: 'has.tie' });
  pass(tune('^C-^C D E |]'), { name: 'has.tie' });
  pass(tune('(CDE) F |]'), { name: 'has.slur' });
  fail(tune('C-C D E |]'), { name: 'has.slur' }, 'has 0 slurs', '(CDE)');
  pass(tune('z C D E |]'), { name: 'has.rest' });
  fail(tune('C D E F |]'), { name: 'has.rest' }, 'has 0 rests', 'Write z');
  pass(tune('C>D E F |]'), { name: 'has.dotted' });
  pass(tune('C3 D |]'), { name: 'has.dotted' });
  pass(tune('C3/2 D/ E F |]'), { name: 'has.dotted' });
  fail(tune('C D E F | C2 D2 |]'), { name: 'has.dotted' }, 'has 0 dotted notes', 'C>D');
  fail(tune('(3CDE F2 |]'), { name: 'has.dotted' }, 'has 0 dotted notes');
});

test('has.decoration, has.chordSymbols, has.lyrics, has.tuplet, has.grace', () => {
  pass(tune('!trill!C D E F |]'), { name: 'has.decoration' });
  fail(tune('C D E F |]'), { name: 'has.decoration' }, 'has 0 decorations', '!trill!C');
  pass(tune('"Am"C D E F |]'), { name: 'has.chordSymbols' });
  fail(tune('C D E F |]'), { name: 'has.chordSymbols' }, 'has 0 chord symbols', '"Am"C');
  pass(tune('"C"C "F"D "G"E "C"F |]'), { name: 'has.chordSymbols', min: 4 });
  fail(tune('"C"C D E F |]'), { name: 'has.chordSymbols', min: 2 }, 'has 1 chord symbol; expected at least 2');
  pass(tune('C D E F |]\nw:la la la la'), { name: 'has.lyrics' });
  fail(tune('C D E F |]'), { name: 'has.lyrics' }, 'has 0 lyric syllables', 'w: line');
  pass(tune('(3CDE F2 |]'), { name: 'has.tuplet' });
  fail(tune('C D E F |]'), { name: 'has.tuplet' }, 'has 0 tuplets', '(3');
  pass(tune('{B}A B C D |]'), { name: 'has.grace' });
  fail(tune('C D E F |]'), { name: 'has.grace' }, 'has 0 grace notes', 'curly brackets');
  // named decorations, aliases of the same decoration, voice scope
  pass(tune('.C D E F |]'), { name: 'has.decoration', decoration: 'staccato' });
  pass(tune('!trill!C D E F |]'), { name: 'has.decoration', decoration: '!trill!' });
  pass(tune('~C D E F |]'), { name: 'has.decoration', decoration: 'irishroll' });
  fail(tune('!trill!C D E F |]'), { name: 'has.decoration', decoration: 'fermata' }, 'has 0 decorations called “fermata”');
  fail(tune('C D E F |]'), { name: 'has.tie', voice: 'zz' }, 'Voice zz is not in this tune');
});

test('variation.maxIdenticalBars', () => {
  pass(tune('CDEF | CDEF | CDEG | CDEF |]'), { name: 'variation.maxIdenticalBars', max: 2 });
  fail(tune('CDEF | CDEF | CDEF | CDEF |]'), { name: 'variation.maxIdenticalBars', max: 2 },
    'Bars 1 to 4 are the same 4 times in a row; the limit is 2 identical bars in a row', 'line 6');
  fail(tune('CDEF | GABc | GABc | GABc |]'), { name: 'variation.maxIdenticalBars', max: 1 }, 'Bars 2 to 4');
  pass(tune('CDEF | GABc | GABc | CDEF |]'), { name: 'variation.maxIdenticalBars', max: 2 });
  // rhythm counts too, rest bars do not
  pass(tune('CDEF | C2DE | CDEF | C2DE |]'), { name: 'variation.maxIdenticalBars', max: 1 });
  pass(tune('z4 | z4 | z4 | CDEF |]'), { name: 'variation.maxIdenticalBars', max: 1 });
  fail(tune('CDEF |]'), { name: 'variation.maxIdenticalBars' }, 'argument max is required');
});

// ---- tie versus slur (content plan 6.2) and how sections relate (6.5) ------------------------------------

test('tie.samePitch: a tie joins the same pitch; a hyphen to another note, a rest or the end is wrong', () => {
  const spec = { name: 'tie.samePitch' };
  pass(tune('C-C D E | F-F G A |]'), spec);
  pass(tune('C D E F- | F G A B |]'), spec);
  pass(tune('(C D E) F |]'), spec);
  pass(tune('C D E F |]'), spec);
  pass(tune('[CE]-[CE] D E |]'), spec);
  fail(tune('C-D E F |]'), spec, 'Line 6: the tie after C joins it to D, a different note', 'use a slur');
  fail(tune('G-A-B c |]'), spec, 'the tie after G joins it to A');
  const r = fail(tune('G-A-B c |]'), spec, 'the tie after A joins it to B');
  assert.equal(r.issues.length, 2);
  fail(tune('C D E F- | z F G A |]'), spec, 'the tie after F joins it to a rest');
  fail(tune('C D E F- |]'), spec, 'joins it to nothing');
  fail(tune('C D E F- | G A B c |]'), spec, 'the tie after F joins it to G, a different note');
  fail(tune('[CE]-[DF] D E |]'), spec, 'a different note');
  fail(tune('C-c D E |]'), spec, 'a different note');
  // a tie over a bar line to the same pitch is right; grace notes in between are skipped
  pass(tune('C D E F- | F G A B |]'), spec);
  pass(tune('C D E F- | {g}F G A B |]'), spec);
  // the check is scoped to a voice
  const two = 'X:1\nT:t\nM:4/4\nL:1/4\nK:C\nV:1\nC-D E F |\nV:2\nC-C E F |]\n';
  pass(two, { name: 'tie.samePitch', voice: '2' });
  fail(two, { name: 'tie.samePitch', voice: '1' }, 'joins it to D');
});

test('structure.relation compares sections bar by bar: same, varied (optionally only some places) and different', () => {
  const A = 'C D E F | G A B c | c B A G | F E D C |';
  const A2 = 'C D E F | G A B c | c B A D | F E D C |';
  const B = 'E F G A | c B A G | F G A B | c4 |';
  const same = { name: 'structure.relation', a: 1, b: 2, relation: 'same' };
  const varied = { name: 'structure.relation', a: 1, b: 2, relation: 'varied' };
  const different = { name: 'structure.relation', a: 1, b: 2, relation: 'different' };
  const t = (x, y) => tune(`${x}\n${y.replace(/\|$/, '|]')}`);
  pass(t(A, A), same);
  fail(t(A, A2), same, 'Section 2 should repeat section 1 exactly, but its bar 3 (bar 7) is not the same as bar 3');
  pass(t(A, A2), varied);
  fail(t(A, A), varied, 'Section 2 is an exact copy of section 1', 'changes at least one bar');
  fail(t(A, B), varied, 'shares no bar with section 1', 'leave at least one bar the same');
  pass(t(A, B), different);
  fail(t(A, A2), different, 'Bar 5 (bar 1 of section 2) is the same as bar 1 of section 1');
  // varied with `differ`: exactly the listed places change
  pass(t(A, A2), { ...varied, differ: '3' });
  fail(t(A, A2), { ...varied, differ: '4' }, 'Bar 7 (bar 3 of section 2) has changed, but only the bar named in the task should', 'Bar 8 (bar 4 of section 2) is still the same as bar 4');
  pass(t(A, A2.replace('F E D C', 'F E D D')), { ...varied, differ: '3,4' });
  fail(t(A, A), { ...varied, differ: '3' }, 'Bar 7 (bar 3 of section 2) is still the same');
  // other section numbers and sizes
  pass(t(`${A}\n${B}`.replace('\n', ' '), A), { name: 'structure.relation', a: 1, b: 3, relation: 'same' });
  pass(tune('C D | E F | C D | G A |]', 'M:2/4\nL:1/4\nK:C'), { name: 'structure.relation', a: 1, b: 2, relation: 'varied', barsPerPart: 2 });
  fail(tune('C D | E F | C D | E F |]', 'M:2/4\nL:1/4\nK:C'), { name: 'structure.relation', a: 1, b: 2, relation: 'varied', barsPerPart: 2 }, 'exact copy');
  // rest-only bars are not repetition, and a missing section is reported
  fail(t(A, 'z4 | z4 | z4 | z4 |'), different, 'Bar 5, in section 2, has no notes');
  fail(t(A, 'C D E F |'), same, 'has 5 bars; section 2 (of 4 bars) is not there yet', 'at least 8 bars');
  // a pickup does not count as a bar
  const pick = tune('G |\nC D E F | G A B c | C D E F | G A B |]');
  pass(pick, { name: 'structure.relation', a: 1, b: 2, relation: 'varied', differ: '2', barsPerPart: 2 });
  fail(pick, { name: 'structure.relation', a: 1, b: 2, relation: 'same', barsPerPart: 2 }, 'bar 2 (bar 5) is not the same as bar 3');
  // chord symbols and decorations do not matter; a bar of chords or a triplet bar compares by its notes and lengths
  const eighths = 'M:4/4\nL:1/8\nK:C';
  pass(tune('"C"[CEG]4 (3CDE F2 | "F"[CEG]4 (3CDE F2 |]', eighths), { name: 'structure.relation', a: 1, b: 2, relation: 'same', barsPerPart: 1 });
  fail(tune('(3CDE F2 c4 | (3CDE F2 c4 | (3CDE G2 c4 | (3CDE G2 c4 |]', eighths), { name: 'structure.relation', a: 1, b: 2, relation: 'same', barsPerPart: 2 }, 'bar 2 (bar 4)');
  pass(tune('(3CDE F2 c4 | (3CDE F2 c4 |]', eighths), { name: 'structure.relation', a: 1, b: 2, relation: 'same', barsPerPart: 1 });
  fail(tune('(3CDE F2 c4 | C2 E2 G2 c2 |]', eighths), { name: 'structure.relation', a: 1, b: 2, relation: 'same', barsPerPart: 1 }, 'not the same');
  pass(tune('[CEG]4 z4 | [CEG]4 z4 |]', eighths), { name: 'structure.relation', a: 1, b: 2, relation: 'same', barsPerPart: 1 });
  // a bad differ is reported, not ignored
  fail(t(A, A2), { ...varied, differ: '5' }, 'differ', 'outside 1 to 4');
  fail(t(A, A2), { ...varied, differ: '0' }, 'outside 1 to 4');
  fail(t(A, A2), { ...same, differ: '3' }, 'differ', 'only goes with relation varied');
  fail(t(A, B), { ...different, differ: '3' }, 'only goes with relation varied');
  // arguments
  fail(tune(`${A}`), { name: 'structure.relation', a: 1, relation: 'same' }, 'argument b is required');
  fail(tune(`${A}`), { name: 'structure.relation', a: 1, b: 2, relation: 'alike' }, 'must be one of same, varied, different');
  fail(tune(`${A}`), { name: 'structure.relation', a: 1, b: 2, relation: 'varied', differ: 'x' }, 'differ');
});

// ---- lyrics -----------------------------------------------------------------------------------------------

const LYRICS = (w) => tune(`C D E F | G A B c |]\nw:${w}`);

test('lyrics.slotsMatchNotes counts syllables, hyphens, holds and skips (content plan 6.4)', () => {
  pass(LYRICS('Up and up the stair-way to sky'), { name: 'lyrics.slotsMatchNotes' });
  pass(LYRICS('Up and up the stair-way to _'), { name: 'lyrics.slotsMatchNotes' });
  pass(LYRICS('Up and * the stair-way to sky'), { name: 'lyrics.slotsMatchNotes' });
  pass(LYRICS('Up and up the | stair-way to sky'), { name: 'lyrics.slotsMatchNotes' });
  fail(LYRICS('Up and up the stair-way'), { name: 'lyrics.slotsMatchNotes' }, 'Line 7: this w: line has no syllable for 2 notes', 'to skip a note');
  fail(LYRICS('Up and up the stair-way to the sky now'), { name: 'lyrics.slotsMatchNotes' }, 'Line 7: this w: line has 2 syllables too many');
  fail(LYRICS('Up and up the stair-way to sky _ _'), { name: 'lyrics.slotsMatchNotes' }, 'has 2 syllable or skip marks too many');
  fail(tune('C D E F | G A B c |]'), { name: 'lyrics.slotsMatchNotes' }, 'Line 6: the music has no w: line');
  // a second verse is judged separately and named
  const verses = tune('C D E F | G A B c |]\nw:a b c d e f g h\nw:a b c');
  fail(verses, { name: 'lyrics.slotsMatchNotes' }, 'Line 8: this w: line (verse 2) has no syllable for 5 notes');
  const r = run(LYRICS('Up and up the stair-way'), { name: 'lyrics.slotsMatchNotes' });
  assert.deepEqual(r.issues[0].location, { tune: 0, voice: '', line: 7 });
  // per voice in a two voice tune
  const duo = `X:1\nT:t\nM:4/4\nL:1/4\nV:1\nV:2\nK:C\nV:1\nC D E F |]\nw:a b c d\nV:2\nC, D, E, F, |]\nw:a b c\n`;
  fail(duo, { name: 'lyrics.slotsMatchNotes' }, 'Line 13: this w: line of voice 2 has no syllable for 1 note');
  pass(duo, { name: 'lyrics.slotsMatchNotes', voice: '1' });
});

// ---- playback ---------------------------------------------------------------------------------------------

const PROGRAMS = (p1, p2) => `X:1
T:duo
M:4/4
L:1/4
%%score 1 2
V:1
V:2 clef=bass
K:C
V:1
${p1 === null ? '' : `%%MIDI program ${p1}\n`}c d e f |]
V:2
${p2 === null ? '' : `%%MIDI program ${p2}\n`}C, D, E, F, |]
`;

test('midi.programs.distinct', () => {
  pass(PROGRAMS(40, 32), { name: 'midi.programs.distinct' });
  fail(PROGRAMS(40, 40), { name: 'midi.programs.distinct' }, 'Voices 1 and 2 both use %%MIDI program 40');
  fail(PROGRAMS(40, null), { name: 'midi.programs.distinct' }, 'Voice 2 has no %%MIDI program', 'plays the default piano');
  fail(tune('CDEF|]'), { name: 'midi.programs.distinct' }, 'has 1 voice with music; at least 2 are needed');
  pass(`${PROGRAMS(40, 32).replace('K:C\n', 'V:3\nK:C\n')}V:3 clef=perc\nK:clef=perc\n%%MIDI drummap C 36\nC4 |]\n`.replace('V:3\nK:C', 'V:3\nK:C'), { name: 'midi.programs.distinct', min: 2 });
});

test('the programs the model reports are the programs abcjs writes into the MIDI file (no WebAudio needed)', () => {
  const text = PROGRAMS(40, 32);
  const model = engine.analyze(text).model.tunes[0];
  const byTrack = model.voices.map((v) => [v.trackIndex, v.program]).sort((a, b) => a[0] - b[0]);
  assert.deepEqual(byTrack.map((x) => x[1]), [40, 32]);
  const tracks = parseMidi(abcjs.synth.getMidiFile(abcjs.parseOnly(text)[0], { midiOutputType: 'binary' }));
  // track 0 is the tempo track; every voice track carries its own program change
  assert.deepEqual(tracks.slice(1, 3).map((t) => t.programs[0]), [40, 32]);
  // a voice without its own program plays the default, which is what the check calls unset
  const plain = parseMidi(abcjs.synth.getMidiFile(abcjs.parseOnly(PROGRAMS(40, null))[0], { midiOutputType: 'binary' }));
  assert.equal(plain[1].programs[0], 40);
  assert.ok(plain[2].programs[0] === 0 || plain[2].programs[0] === undefined);
});

test('midi.programs.inBank reads the instrument bank', () => {
  const opt = { engine: bankEngine };
  pass(PROGRAMS(40, 73), { name: 'midi.programs.inBank' }, bankEngine);
  pass(PROGRAMS(40, null), { name: 'midi.programs.inBank' }, bankEngine);
  fail(PROGRAMS(40, 100), { name: 'midi.programs.inBank' }, opt, 'Voice 2 uses %%MIDI program 100, which is not one of the bundled instruments');
  fail(PROGRAMS(null, null), { name: 'midi.programs.inBank' }, opt, 'No %%MIDI program is set');
  fail(PROGRAMS(40, 73), { name: 'midi.programs.inBank' }, 'The instrument list is not loaded');
  // the drum kit entry has no program number and never makes a program valid
  const bank = createEngine(abcjs, { strings, settings: { instruments: [{ name: 'Drum kit', family: 'Percussion', drums: true }, { program: 40, name: 'Violin', family: 'Strings' }] } });
  pass(PROGRAMS(40, 40), { name: 'midi.programs.inBank' }, bank);
  fail(PROGRAMS(40, 0), { name: 'midi.programs.inBank' }, { engine: bank }, 'program 0');
});

test('tempo.faster', () => {
  const q = (s) => tune('CDEF|]', `M:4/4\nL:1/4\nQ:${s}\nK:C`);
  pass(q('1/4=120'), { name: 'tempo.faster', than: 100 });
  pass(q('120'), { name: 'tempo.faster', than: 100 });
  fail(q('1/4=120'), { name: 'tempo.faster', than: 120 }, 'Line 5: the tempo is 120 quarter notes a minute; it must be faster than 120', 'Q: line');
  fail(q('1/4=80'), { name: 'tempo.faster', than: 100 }, 'is 80 quarter notes a minute');
  // the beat unit counts: 1/8=120 is 60 quarter notes a minute, 3/8=100 is 150
  fail(q('1/8=120'), { name: 'tempo.faster', than: 100 }, 'is 60 quarter notes a minute');
  pass(q('3/8=100'), { name: 'tempo.faster', than: 140 });
  // against the starting text
  pass(q('1/4=140'), { name: 'tempo.faster', original: q('1/4=100') });
  fail(q('1/4=100'), { name: 'tempo.faster', original: q('1/4=100') }, 'must be faster than 100');
  pass(q('1/4=140'), { name: 'tempo.faster' }, createEngine(abcjs, { strings, settings: { original: q('"Slow" 1/4=100') } }));
  fail(tune('CDEF|]'), { name: 'tempo.faster', than: 100 }, 'has no Q: tempo line', 'Q:1/4=140');
  fail(q('1/4=120'), { name: 'tempo.faster' }, 'argument than needs a number, or a starting text that has a Q: line');
});

test('source.changed', () => {
  const start = tune('C D E F |]');
  pass(tune('C D E G |]'), { name: 'source.changed', original: start });
  fail(start, { name: 'source.changed', original: start }, 'still the same as the starting text');
  fail(start.replace(/\n/g, '\r\n') + '\r\n\r\n', { name: 'source.changed', original: start }, 'still the same');
  fail(start.replace('|]', '|]   '), { name: 'source.changed', original: start }, 'still the same');
  pass(tune('C D E F |]\n% a comment'), { name: 'source.changed', original: start });
  fail('', { name: 'source.changed', original: '' }, 'still the same');
  pass(tune('C D E G |]'), { name: 'source.changed' }, createEngine(abcjs, { strings, settings: { original: start } }));
  fail(start, { name: 'source.changed' }, 'argument original needs the starting text');
});

// ---- structure --------------------------------------------------------------------------------------------

const BARS = (n) => tune(Array.from({ length: n }, (_, i) => (i % 2 ? 'GABc' : 'CDEF')).join(' | ') + ' |]');

test('structure.form', () => {
  pass(BARS(16), { name: 'structure.form', parts: 4, barsPerPart: 4 });
  pass(BARS(8), { name: 'structure.form', parts: 2, barsPerPart: 4 });
  fail(BARS(15), { name: 'structure.form', parts: 4, barsPerPart: 4 }, 'The music has 15 bars; 4 parts of 4 bars need 16, so it is 1 bar short at the end (after bar 15)');
  fail(BARS(18), { name: 'structure.form', parts: 4, barsPerPart: 4 }, 'has 18 bars', 'Remove 2 extra bars, starting at bar 17');
  fail(BARS(4), { name: 'structure.form', parts: 1, barsPerPart: 2 }, 'Remove 2 extra bars, starting at bar 3');
  // a pickup and the bar that completes it count as one bar
  pass(tune('G | CDEF | GABc | CDE |]'), { name: 'structure.form', parts: 1, barsPerPart: 3 });
  fail(tune('G | CDEF | GABc | CDE |]'), { name: 'structure.form', parts: 1, barsPerPart: 2 }, 'Remove 1 extra bar, starting at bar 4');
  fail(BARS(4), { name: 'structure.form', parts: 2 }, 'argument barsPerPart is required');
});

const SCORE = (directive) => `X:1\nT:duo\nM:4/4\nL:1/4\n${directive}V:1\nV:2 clef=bass\nK:C\nV:1\nc d e f |]\nV:2\nC, D, E, F, |]\n`;

test('score.directive', () => {
  pass(SCORE('%%score 1 2\n'), { name: 'score.directive' });
  pass(SCORE('%%score (1 2)\n'), { name: 'score.directive' });
  pass(SCORE('%%staves {1 2}\n'), { name: 'score.directive', value: '{1 2}' });
  pass(SCORE('%%score 1   2 % two staves\n'), { name: 'score.directive', value: '1 2' });
  fail(SCORE(''), { name: 'score.directive' }, 'there is no %%score line', 'for example %%score 1 2');
  fail(SCORE('%%score 1 2\n'), { name: 'score.directive', value: '2 1' }, 'Line 5: %%score says “1 2”; expected “2 1”');
  fail(SCORE('%%score 1\n'), { name: 'score.directive' }, 'Line 5: voice 2 is not named in “%%score 1”');
  pass(SCORE('%%score 1\n'), { name: 'score.directive', coversAllVoices: false });
  fail(tune('CDEF|]'), { name: 'score.directive' }, 'there is no %%score line');
});

// ---- checkpoint and capstone criteria (content plan sections 3 and 5) --------------------------------------

test('checkpoint 5 to 7 and capstone criteria 4 and 5 are expressible with the registry', () => {
  // criterion 4: tune A has >= 16 bars, a repeat, a tie or slur, a decoration and chord symbols (checkpoint 6b)
  const bar = ['"C"!trill!E-E G c', '"F"A c f c', '"G7"B d g d', '"C"c4'];
  const a = `X:1\nT:A\nM:4/4\nL:1/4\nK:C\n|: ${[...bar, ...bar, ...bar].join(' | ')} :| ${bar.join(' | ')} |]\n`;
  // criterion 5: tune B has two voices, %%score, different programs, aligned bars, bass below melody
  const b = `X:2\nT:B\nM:4/4\nL:1/4\n%%score 1 2\nV:1\nV:2 clef=bass\nK:G\nV:1\n%%MIDI program 73\n"G"g a b d' | "D"a f d f |]\nV:2\n%%MIDI program 32\nG,2 D2 | D,2 A,2 |]\n`;
  const text = `${a}\n${b}`;
  const checks = [
    { name: 'bars.min', min: 16, tune: 0 }, { name: 'has.repeat', tune: 0 }, { name: 'has.tie', tune: 0 }, { name: 'has.decoration', tune: 0 },
    { name: 'has.chordSymbols', tune: 0 }, { name: 'repeats.balanced', tune: 0 }, { name: 'bar.startsWithChordTone', tune: 0 },
    { name: 'voices.count', min: 2, tune: 1 }, { name: 'score.directive', tune: 1 }, { name: 'midi.programs.distinct', tune: 1 },
    { name: 'voices.aligned', tune: 1 }, { name: 'bass.belowMelody', bass: '2', melody: '1', tune: 1 }, { name: 'bass.rootOnBeatOne', voice: '2', tune: 1 },
  ];
  const res = bankEngine.check(text, checks);
  assert.deepEqual(res.results.filter((r) => !r.pass).map((r) => `${r.name}: ${r.message}`), []);
  assert.equal(bankEngine.check(text, [{ name: 'midi.programs.inBank', tune: 1 }]).pass, true);
  // the same checks fail on the wrong tune: tune A has no %%score and one voice
  assert.equal(bankEngine.check(text, [{ name: 'score.directive', tune: 0 }]).pass, false);
  assert.equal(bankEngine.check(text, [{ name: 'has.repeat', tune: 1 }]).pass, false);
});

test('checkpoint 7: three voices with a drum voice, scoped by name', () => {
  const text = `X:1\nT:three\nM:4/4\nL:1/4\n%%score 1 2 3\nV:1\nV:2 clef=bass\nV:3 clef=perc\nK:C\nV:1\n%%MIDI program 73\nc d e f |]\nV:2\n%%MIDI program 32\nC, D, E, F, |]\nV:3\nK:clef=perc\n%%MIDI drummap C 36\nC C C C |]\n`;
  const res = bankEngine.check(text, [
    { name: 'score.directive' }, { name: 'voices.count', count: 3 }, { name: 'midi.programs.distinct' },
    { name: 'midi.programs.inBank' }, { name: 'voices.aligned' }, { name: 'bass.belowMelody', bass: '2', melody: '1' },
  ]);
  assert.deepEqual(res.results.filter((r) => !r.pass).map((r) => r.message), []);
});

// ---- review fixes -------------------------------------------------------------------------------------------

test('chord symbols as abcjs shows them: B♭, F♯m, E♭/G, C♯dim, two symbols on one note', () => {
  // abcjs turns b and # in chord text into typographic signs
  const sym = engine.analyze(tune('"Bb"D "F#m"A "Eb/G"G "C#dim"E |]')).model.tunes[0].voices[0].bars[0].events.map((e) => e.chordSymbols[0]);
  assert.deepEqual(sym, ['B\u266d', 'F\u266fm', 'E\u266d/G', 'C\u266fdim']);
  pass(tune('"Bb"D F B d | "F#m"A c# f# a | "Eb/G"G B e g | "C#dim"E G B e |]'), { name: 'bar.startsWithChordTone' });
  fail(tune('"Bb"E F B d | "F#m"A c# f# a |]'), { name: 'bar.startsWithChordTone' }, 'Bar 1 starts on “E”, which is not in the chord Bb (Bb D F)');
  const bass = `X:1\nT:t\nM:4/4\nL:1/4\nV:1\nV:2 clef=bass\nK:C\nV:1\n"Bb"d c B A | "Eb/G"G B e g |]\nV:2\n_B,,2 F,2 | G,,2 _B,,2 |]\n`;
  pass(bass, { name: 'bass.rootOnBeatOne', voice: '2' });
  fail(bass.replace('_B,,2 F,2', 'D,2 F,2'), { name: 'bass.rootOnBeatOne', voice: '2' }, 'but the chord there is Bb; start on Bb');
  // two symbols on one note: the last one is in force
  pass(tune('"C""G"D G B d | "C"c4 |]'), { name: 'bar.startsWithChordTone' });
  fail(tune('"G""C"D G B d |]'), { name: 'bar.startsWithChordTone' }, 'not in the chord C');
});

test('a bar that starts on a tied-over note, or an uncompensated opening pickup, is not judged', () => {
  pass(tune('"C"E G c D- | D E C E |]'), { name: 'bar.startsWithChordTone' });
  fail(tune('"C"E G c D | D E C E |]'), { name: 'bar.startsWithChordTone' }, 'Bar 2 starts on “D”');
  pass(tune('G|"C"EDEF|"G"GDGD|'), { name: 'bar.startsWithChordTone' });
  // a first bar with a chord is judged even when it is short
  fail(tune('"C"D|"C"EDEF|]'), { name: 'bar.startsWithChordTone' }, 'Bar 1 starts on “D”');
});

test('has.repeat counts repeat signs, :: as two', () => {
  pass(tune('|: CDEF :: GABc :|]'), { name: 'has.repeat', min: 4 });
  fail(tune('|: CDEF :: GABc :|]'), { name: 'has.repeat', min: 5 }, 'has 4 repeat signs; expected at least 5');
  pass(tune('CDEF :| GABc |]'), { name: 'has.repeat', min: 1 });
  fail(tune('CDEF :| GABc |]'), { name: 'has.repeat', min: 2 }, 'has 1 repeat sign; expected at least 2');
});

test('has.decoration for staccato says to write a dot', () => {
  fail(tune('C D E F |]'), { name: 'has.decoration', decoration: 'staccato' }, 'Write a dot right before the note, as in .C');
  fail(tune('C D E F |]'), { name: 'has.decoration', decoration: '!staccato!' }, 'as in .C');
});

test('grammar: one bar, one extra bar, an unnamed voice', () => {
  fail(tune('CDEF | CDEF |]'), { name: 'variation.maxIdenticalBars', max: 1 }, 'the limit is 1 identical bar in a row');
  fail(tune('CDEF | GABc | CDEF | GABc | CDEF |]'), { name: 'structure.form', parts: 1, barsPerPart: 4 }, 'Remove 1 extra bar, starting at bar 5');
  const out = bankEngine.check(tune('%%MIDI program 100\nCDEF|]'), [{ name: 'midi.programs.inBank' }]).results[0];
  assert.ok(out.message.startsWith('The voice uses %%MIDI program 100'), out.message);
  const two = `X:1\nT:a\nM:4/4\nL:1/4\nK:C\nCDEF|]\n\nX:2\nT:b\nM:4/4\nL:1/4\nK:C\nCDEF|]\n`;
  fail(two, { name: 'score.directive', tune: 0 }, 'there is no %%score line in tune 1.');
});

test('structure.form judges P: parts one by one', () => {
  const body = (a, b) => tune(`P:A\n${Array.from({ length: a }, () => 'CDEF').join(' | ')} |\nP:B\n${Array.from({ length: b }, () => 'GABc').join(' | ')} |]`);
  pass(body(4, 4), { name: 'structure.form', parts: 2, barsPerPart: 4 });
  const r = fail(body(6, 2), { name: 'structure.form', parts: 2, barsPerPart: 4 }, 'Line 6: part 1 (P:A) has 6 bars; expected 4', 'part 2 (P:B) has 2 bars; expected 4');
  assert.equal(r.issues.length, 2);
  fail(body(4, 4), { name: 'structure.form', parts: 3, barsPerPart: 4 }, 'has 2 parts marked with P: lines; expected 3 parts of 4 bars');
  // header P: (the order of parts) is not a part marker; without markers the total decides
  pass(tune('CDEF|GABc|CDEF|GABc|]', 'M:4/4\nL:1/4\nP:AB\nK:C'), { name: 'structure.form', parts: 2, barsPerPart: 2 });
  // repeats are not expanded: written bars count
  pass(tune('|: CDEF | GABc :| CDEF | GABc |]'), { name: 'structure.form', parts: 2, barsPerPart: 2 });
});

test('tempo.faster: header Q: only, no number, huge numbers', () => {
  const q = (s) => tune('CDEF|]', `M:4/4\nL:1/4\nQ:${s}\nK:C`);
  fail(q('"Allegro"'), { name: 'tempo.faster', than: 100 }, 'Line 5: the Q: line has no tempo number', 'Q:1/4=140');
  pass(q('"Allegro" 1/4=120'), { name: 'tempo.faster', than: 100 });
  // a body Q: is not the baseline
  const body = 'X:1\nT:t\nM:4/4\nL:1/4\nK:C\nCDEF|\nQ:1/4=300\nGABc|]\n';
  fail(tune('CDEF|]'), { name: 'tempo.faster', original: body }, 'argument original has no usable numeric Q: tempo line');
  fail(q('1/4=120'), { name: 'tempo.faster', original: q('"Allegro"') }, 'argument original has no usable numeric Q: tempo line');
  fail(q('99999999999999999999999'), { name: 'tempo.faster', than: 100 }, 'cannot be used as a tempo');
  fail(q('1/0=100'), { name: 'tempo.faster', than: 100 }, 'Q:');
  fail(q('1/4=120'), { name: 'tempo.faster', original: q('99999999999999999999999') }, 'argument original');
});

test('the engine never throws: broken tempo lines become no tempo plus a warning', () => {
  for (const q of ['1/0=100', '1/0=0', '99999999999999999999999', '1/4=0']) {
    const text = `X:1\nQ:${q}\nK:C\nC|\n`;
    let ctx;
    assert.doesNotThrow(() => { ctx = engine.analyze(text); }, q);
    assert.doesNotThrow(() => engine.check(text, [{ name: 'bars.match' }, { name: 'tempo.faster', than: 100 }]), q);
    const t = ctx.model.tunes[0];
    assert.equal(t.tempo, null, q);
    assert.ok(t.warnings.some((w) => w.code === 'MODEL_TEMPO_INVALID'), q);
  }
  // a model that cannot be built is a file without tunes, not an exception
  const broken = createEngine({ parseOnly() { throw new Error('boom'); } }, { strings });
  const res = broken.check('X:1\nK:C\nC|\n', [{ name: 'bars.match' }]);
  assert.equal(res.pass, false);
});

test('score.directive accepts a directive in the file header', () => {
  const book = `%%score 1 2\n\nX:1\nT:a\nM:4/4\nL:1/4\nV:1\nV:2\nK:C\nV:1\nc d e f |]\nV:2\nC, D, E, F, |]\n`;
  pass(book, { name: 'score.directive' });
  fail(book.replace('%%score 1 2', '%%score 1'), { name: 'score.directive' }, 'voice 2 is not named in “%%score 1”');
  // the tune's own directive wins over the header's
  pass(book.replace('V:1\nV:2\nK:C', '%%score (1 2)\nV:1\nV:2\nK:C'), { name: 'score.directive', value: '(1 2)' });
});

// ---- second review round ---------------------------------------------------------------------------------

const PARTS = (v1, v2) => `X:1\nT:t\nM:4/4\nL:1/4\nV:1\nV:2\nK:C\nV:1\n${v1}\nV:2\n${v2}\n`;
const rows = (n, b) => Array.from({ length: n }, () => b).join(' | ');

test('structure.form assigns P: markers to the voice that wrote them', () => {
  const m1 = (n) => `[V:1][P:A] ${rows(4, 'CDEF')} |\n[V:1][P:B] ${rows(n, 'GABc')} |]`;
  const m2 = (n) => `[V:2][P:A] ${rows(4, 'C,D,E,F,')} |\n[V:2][P:B] ${rows(n, 'G,A,B,C')} |]`;
  pass(PARTS(m1(4), m2(4)), { name: 'structure.form', parts: 2, barsPerPart: 4 });
  // voice 2 has a short second part: only it is reported
  const r = fail(PARTS(m1(4), m2(3)), { name: 'structure.form', parts: 2, barsPerPart: 4 }, 'part 2 (P:B) of voice 2 has 3 bars; expected 4');
  assert.equal(r.issues.length, 1);
  // markers only in voice 1: voice 2 is judged by the total
  pass(PARTS(m1(4), `${rows(8, 'C,D,E,F,')} |]`), { name: 'structure.form', parts: 2, barsPerPart: 4 });
  fail(PARTS(m1(4), `${rows(7, 'C,D,E,F,')} |]`), { name: 'structure.form', parts: 2, barsPerPart: 4 }, 'of voice 2 has 7 bars; 2 parts of 4 bars need 8');
});

test('structure.form with P: counts a pickup and its final bar as one', () => {
  pass(tune(`G|\nP:A\n${rows(4, 'CDEF')} |\nP:B\n${rows(3, 'GABc')} | CDE|`), { name: 'structure.form', parts: 2, barsPerPart: 4 });
  fail(tune(`P:A\n${rows(4, 'CDEF')} |\nP:B\n${rows(3, 'GABc')} |]`), { name: 'structure.form', parts: 2, barsPerPart: 4 }, 'part 2 (P:B) has 3 bars; expected 4');
  // an uncompensated first bar before the first P: is a part of its own
  fail(tune(`G|\nP:A\n${rows(4, 'CDEF')} |\nP:B\n${rows(3, 'GABc')} |]`), { name: 'structure.form', parts: 2, barsPerPart: 4 }, 'has 3 parts marked with P: lines');
  // music before the first P: is a part of its own
  fail(tune(`${rows(2, 'CDEF')} |\nP:A\n${rows(4, 'CDEF')} |\nP:B\n${rows(4, 'GABc')} |]`), { name: 'structure.form', parts: 2, barsPerPart: 4 }, 'has 3 parts marked with P: lines; expected 2 parts of 4 bars');
});

test('a crashed model fails every check, file-level and allowEmpty ones too', () => {
  // buildModel does not throw for a failing abcjs (that is a warning), so mark the model as crashed by hand
  const ok = engine.analyze('X:1\nK:C\nC|\n');
  const broken = { ...ok, model: { ...ok.model, error: 'boom' } };
  const res = engine.check(broken, [
    { name: 'parse.tuneCount' }, { name: 'source.changed', original: 'x' }, { name: 'prescan.clean' }, { name: 'bars.match' },
    { name: 'parse.noPrescanErrors' }, { name: 'midi.programs.inBank' }, { name: 'repeats.balanced' },
  ]);
  assert.equal(res.pass, false);
  for (const r of res.results) {
    assert.equal(r.pass, false, r.name);
    assert.equal(r.issues[0].code, 'check.crashed'.replace('check.', ''), r.name);
    assert.match(r.message, /could not run/, r.name);
  }
});

test('parse.noWarnings words model warnings in plain English', () => {
  const r = fail('X:1\nQ:1/0=100\nK:C\nC|\n', { name: 'parse.noWarnings' }, 'Line 2: the Q: tempo line cannot be used', 'Q:1/4=140');
  assert.ok(!/abcjs|MODEL|cannot be used \(/.test(r.messages[0].replace('cannot be used (the numbers', '')), r.messages[0]);
  const big = bankEngine.analyze('X:1\nK:C\nC|\n');
  big.model.tunes[0].warnings.push({ code: 'MODEL_INPUT_TOO_LARGE', line: 1, col: 1, message: 'Tune is too large to analyse (1 characters)' });
  big.model.tunes[0].warnings.push({ code: 'MODEL_OTHER', line: 1, col: 1, message: 'internal' });
  const res = bankEngine.check(big, [{ name: 'parse.noWarnings' }]).results[0];
  assert.deepEqual(res.messages, [
    'Line 1: this tune is too large to analyse. Shorten it or split it into smaller tunes.',
    'Line 1: part of this tune could not be read. Check it for typing mistakes.',
  ]);
  // abcjs's own warnings keep their wording
  fail(tune('CDEF|Q'), { name: 'parse.noWarnings' }, 'Fix this before checking again');
});

test('structure.form: standalone P: starts a part in every voice, [V:n][P:x] only in voice n', () => {
  const head = 'X:1\nT:t\nM:4/4\nL:1/4\nV:1\nV:2\nK:C\n';
  // header, P:A, V:1 4 bars, V:2 4 bars, P:B, V:1 4 bars, V:2 4 bars
  const shared = `${head}P:A\nV:1\n${rows(4, 'CDEF')} |\nV:2\n${rows(4, 'C,D,E,F,')} |\nP:B\nV:1\n${rows(4, 'GABc')} |]\nV:2\n${rows(4, 'G,A,B,C')} |]\n`;
  pass(shared, { name: 'structure.form', parts: 2, barsPerPart: 4 });
  fail(shared.replace(`V:2\n${rows(4, 'G,A,B,C')}`, `V:2\n${rows(3, 'G,A,B,C')}`), { name: 'structure.form', parts: 2, barsPerPart: 4 }, 'part 2 (P:B) of voice 2 has 3 bars');
  // a line-start [P:x] without a [V:n] before it is shared as well
  pass(`${head}[P:A]\nV:1\n${rows(4, 'CDEF')} |\nV:2\n${rows(4, 'C,D,E,F,')} |\n[P:B]\nV:1\n${rows(4, 'GABc')} |]\nV:2\n${rows(4, 'G,A,B,C')} |]\n`, { name: 'structure.form', parts: 2, barsPerPart: 4 });
  // [V:1][P:A] marks voice 1 only: 6 bars then 2 bars are unequal; voice 2 falls back to its total
  const inline = `${head}[V:1][P:A] ${rows(6, 'CDEF')} |\n[V:1][P:B] ${rows(2, 'GABc')} |]\n[V:2] ${rows(8, 'C,D,E,F,')} |]\n`;
  const r = fail(inline, { name: 'structure.form', parts: 2, barsPerPart: 4 }, 'part 1 (P:A) of voice 1 has 6 bars; expected 4', 'part 2 (P:B) of voice 1 has 2 bars; expected 4');
  assert.equal(r.issues.length, 2);
  pass(`${head}[V:1][P:A] ${rows(4, 'CDEF')} |\n[V:1][P:B] ${rows(4, 'GABc')} |]\n[V:2] ${rows(8, 'C,D,E,F,')} |]\n`, { name: 'structure.form', parts: 2, barsPerPart: 4 });
});

test('structure.form: each voice section repeating its own P: lines still works', () => {
  const ok = PARTS(`P:A\n${rows(4, 'CDEF')} |\nP:B\n${rows(4, 'GABc')} |]`, `P:A\n${rows(4, 'C,D,E,F,')} |\nP:B\n${rows(4, 'G,A,B,C')} |]`);
  pass(ok, { name: 'structure.form', parts: 2, barsPerPart: 4 });
  const r = fail(PARTS(`P:A\n${rows(4, 'CDEF')} |\nP:B\n${rows(4, 'GABc')} |]`, `P:A\n${rows(4, 'C,D,E,F,')} |\nP:B\n${rows(3, 'G,A,B,C')} |]`),
    { name: 'structure.form', parts: 2, barsPerPart: 4 }, 'of voice 2 has 3 bars; expected 4');
  assert.ok(r.issues.every((i) => i.location.voice === '2'));
});
