// Module 5 content (task 36): intervals, triads, seventh chords, chord symbols, progressions and checkpoint 5.
// Ear pools hold only what was taught, labels are explained before they appear, build and fill steps grade what they claim,
// symbols before the note differ from symbols after it, the 5.4 live step starts with chords off, checkpoint weights add up.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compileContent, readSource } from '../../tools/lib/compile.mjs';
import { loadAbcjs } from './helpers/load-abcjs.js';
import { createEngine } from '../../src/music_abc/assets/js/validators/index.js';
import { gradeWrite, gradeFix, gradeLive, gradeFill } from '../../src/music_abc/assets/js/validators/grade-edit.js';
import { gradeQc, gradePairs } from '../../src/music_abc/assets/js/validators/grade-choice.js';
import { gradeBuild } from '../../src/music_abc/assets/js/validators/build.js';
import { gradePlacement, parseName } from '../../src/music_abc/assets/js/validators/staff.js';
import { generateQuestions } from '../../src/music_abc/assets/js/validators/ear.js';
import { checkpointScore } from '../../src/music_abc/assets/js/validators/progress-rules.js';
import { workbenchOptionsFor } from '../../src/music_abc/assets/js/exercises/types/edit-common.js';
import { validateExercise } from '../../src/music_abc/assets/js/validators/spec.js';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const strings = JSON.parse(fs.readFileSync(path.join(repo, 'src', 'music_abc', 'assets', 'strings', 'en.json'), 'utf8'));
const abcjs = loadAbcjs();
const engine = createEngine(abcjs, { strings });
const instruments = JSON.parse(fs.readFileSync(path.join(repo, 'src', 'music_abc', 'assets', 'instruments.json'), 'utf8'));
const built = compileContent(readSource(path.join(repo, 'content')), { instruments });
const IDS = ['m5-l1', 'm5-l2', 'm5-l3', 'm5-l4', 'm5-l5', 'm5-cp'];
const lesson = (id) => JSON.parse(built.outputs.get(`lessons/${id}.json`));
const steps = (id) => lesson(id).blocks.filter((b) => b.kind === 'exercise').map((b) => b.spec);
const step = (id) => steps(id.replace(/-s\d+$/, '')).find((s) => s.id === id);
const liveEngine = (spec) => createEngine(abcjs, { strings, settings: { instruments, original: spec.abc } });
const plain = (html) => html.replace(/<[^>]*>/g, ' ').replace(/&quot;/g, '"').replace(/\s+/g, ' ');
const build = (id) => (names) => {
  const s = step(id);
  return gradeBuild(s.target, names, { acceptEnharmonic: s.acceptEnharmonic === true, octaveAgnostic: s.octaveAgnostic !== false }).ok;
};
const examples = (id) => lesson(id).blocks.filter((b) => b.kind === 'example').map((b) => b.abc);
const midis = (abc) => engine.analyze(abc).model.tunes[0].voices[0].bars.map((b) => b.events.flatMap((e) => e.pitches.map((p) => p.midi)));
const chordTonesPass = (text) => engine.check(engine.analyze(text), [{ name: 'bar.startsWithChordTone' }]).results[0].pass;

test('module 5 compiles with five required lessons and a checkpoint', () => {
  assert.deepEqual(built.problems.filter((p) => p.severity === 'error'), []);
  for (const id of IDS) assert.ok(built.outputs.has(`lessons/${id}.json`), id);
  const m5 = built.manifest.modules.find((m) => m.id === 'm5');
  assert.deepEqual(m5.lessons.map((l) => l.id), ['m5-l1', 'm5-l2', 'm5-l3', 'm5-l4', 'm5-l5']);
  assert.deepEqual(m5.lessons.map((l) => !!l.optional), [false, false, false, false, false]);
  assert.equal(m5.checkpoint.id, 'm5-cp');
});

test('ear pools hold only what has been taught, every audio step has audioAlt and generates parseable clips', () => {
  const allowed = {
    'm5-l1-s3': ['M2', 'M3', 'P4', 'P5', 'P8'],
    'm5-l1-s4': ['M3', 'm3'],
    'm5-l2-s3': ['major', 'minor'],
    'm5-l3-s3': ['major', 'dom7'],
    'm5-l5-s2': ['I-IV-V-I', 'I-V-vi-IV'],
    'm5-cp-s1': ['m3', 'M3', 'P5', 'P8'],
  };
  const all = IDS.flatMap(steps);
  const ear = all.filter((s) => s.type === 'ear');
  assert.deepEqual(ear.map((s) => s.id).sort(), Object.keys(allowed).sort());
  for (const s of all.filter((x) => ['listen', 'ear'].includes(x.type))) assert.ok(s.audioAlt, s.id);
  for (const s of ear) {
    assert.deepEqual(s.pool, allowed[s.id], s.id);
    const qs = generateQuestions(s, s.seed);
    assert.equal(qs.length, s.rounds, s.id);
    for (const q of qs) assert.deepEqual(abcjs.parseOnly(q.abc)[0].warnings || [], [], `${s.id} round ${q.index + 1}`);
  }
});

test('every ear answer label is explained in the text before the step', () => {
  let seen = 0;
  for (const id of IDS) {
    const blocks = lesson(id).blocks;
    blocks.forEach((b, i) => {
      if (b.kind !== 'exercise' || b.spec.type !== 'ear') return;
      seen += 1;
      const before = `${plain(blocks.slice(0, i).filter((x) => x.kind === 'text').map((x) => x.html).join(' '))} ${b.spec.prompt}`.toLowerCase();
      for (const pid of b.spec.pool) {
        const label = b.spec.kind === 'progression' ? pid.split('-').join(', ') : strings[`exercise.ear.name.${b.spec.kind}.${pid}`];
        assert.ok(before.includes(label.toLowerCase()), `${b.spec.id}: "${label}" is not mentioned before the step or in its prompt`);
      }
    });
  }
  assert.equal(seen, 6);
});

test('5.1: the fifth above G is D on the staff; the third above C is a plain E', () => {
  const s = step('m5-l1-s1');
  assert.deepEqual([s.mode, s.targets, s.ordered], ['place', ['G4', 'D5'], true]);
  const want = s.targets.map(parseName);
  const g = (names) => gradePlacement(want, names.map(parseName), { ordered: true }).passed;
  assert.equal(g(['G4', 'D5']), true);
  assert.equal(g(['G4', 'C5']), false, 'a fourth');
  assert.equal(g(['G4', 'E5']), false, 'a sixth');
  assert.equal(g(['D5', 'G4']), false, 'order');
  const f = step('m5-l1-s2');
  const ok = (v) => gradeFill(f, { up: v }, { strings }).passed;
  assert.equal(ok('E'), true);
  assert.equal(ok(' E '), true);
  for (const wrong of ['e', '^E', '_E', 'F', 'D', 'G', '']) assert.equal(ok(wrong), false, wrong);
  assert.deepEqual(midis(f.abc.replace('@{up}', 'E')), [[60, 64]]);
});

test('5.1: the interval examples are true, and the leap step needs the leaps', () => {
  const [counting, thirds] = examples('m5-l1');
  assert.deepEqual(midis(counting).map(([a, b]) => b - a), [2, 4, 7, 12]);
  assert.deepEqual(midis(thirds).map(([a, b]) => b - a), [4, 3], 'major third then minor third');
  const l = step('m5-l1-s5');
  const ok = (t) => gradeLive(liveEngine(l), l, { text: t }).passed;
  assert.equal(ok(l.abc.replace('C D E F | G F E D', 'C E G c | c G E C')), true);
  assert.equal(ok(l.abc), false);
  assert.equal(ok(l.abc.replace('C D E F | G F E D', 'C E G c | G F E D')), false, 'only bar 1');
  assert.equal(ok(l.abc.replace('C D E F | G F E D', 'C E G c | c G E D')), false, 'wrong last note');
  assert.equal(ok(l.abc.replace('C D E F | G F E D', 'C E G c | D G E C')), false, 'wrong letters');
  assert.equal(ok(l.abc.replace('C D E F | G F E D', 'C E G c | C, G, E, C,')), false, 'a low octave is out of the allowed range');
});

test('5.2: the triad example uses L:1/2 and the builds grade pitch-class sets in any order and octave', () => {
  const ex = examples('m5-l2')[0];
  assert.match(ex, /L:1\/2/);
  assert.match(ex, /\[CEG\] \[FAc\] \| \[GBd\] \[CEG\] \|\]/);
  const chords = engine.analyze(ex).model.tunes[0].voices[0].bars.map((b) => b.events.map((e) => e.pitches.map((p) => p.letter).join('')));
  assert.deepEqual(chords, [['CEG', 'FAC'], ['GBD', 'CEG']]);
  const g = build('m5-l2-s1');
  assert.equal(step('m5-l2-s1').input, 'keyboard');
  for (const ok of [['G4', 'B4', 'D5'], ['D5', 'G4', 'B4'], ['B3', 'D4', 'G4'], ['G', 'B', 'D'], ['G4', 'B4', 'D5', 'G5']]) assert.equal(g(ok), true, ok.join(' '));
  for (const bad of [['G4', 'Bb4', 'D5'], ['G4', 'B4'], ['G4', 'B4', 'D5', 'F5'], ['G4', 'A4', 'D5'], ['G4', 'C5', 'D5'], ['G4', 'B4', 'D#5']]) assert.equal(g(bad), false, bad.join(' '));
  const d = build('m5-l2-s2');
  assert.equal(step('m5-l2-s2').input, 'typed');
  for (const ok of [['D', 'F', 'A'], ['A', 'D', 'F'], ['D4', 'F4', 'A4']]) assert.equal(d(ok), true, ok.join(' '));
  for (const bad of [['D', 'F#', 'A'], ['D', 'F'], ['D', 'E', 'A'], ['D', 'F', 'A', 'C'], ['D', 'G', 'A']]) assert.equal(d(bad), false, bad.join(' '));
});

test('5.2 live: the second bar is G major then C major; the fix step needs the closing bracket', () => {
  const l = step('m5-l2-s4');
  const ok = (t) => gradeLive(liveEngine(l), l, { text: t }).passed;
  assert.equal(ok(`${l.abc.trimEnd()} [GBd] [CEG] |]\n`), true);
  assert.equal(ok(l.abc), false);
  assert.equal(ok(`${l.abc.trimEnd()} [GBd] [CEG] |]`), true);
  assert.equal(ok(`${l.abc.trimEnd()} [GBd] [FAc] |]\n`), false, 'wrong last chord');
  assert.equal(ok(`${l.abc.trimEnd()} [GB] [CEG] |]\n`), false, 'a chord missing a note');
  assert.equal(ok(`${l.abc.trimEnd()} [G_Bd] [CEG] |]\n`), false, 'a minor chord');
  assert.equal(ok(`${l.abc.trimEnd()} G B d [CEG] |]\n`), false, 'notes written one after the other');
  assert.equal(ok(`${l.abc.trimEnd()} [GBd] |]\n`), false, 'a short bar');
  const f = step('m5-l2-s5');
  const g = (t) => gradeFix(engine, f, t).passed;
  assert.equal(g(f.solution), true);
  assert.equal(g(f.abc), false);
  assert.equal(g(f.abc.replace('[CEG [', '[CEG] [')), true);
  assert.equal(g(f.abc.replace('[CEG [', '[CEG][')), true, 'no space is fine');
  assert.equal(g(f.abc.replace('[CEG [', 'CEG [')), false, 'the opening bracket removed: single notes');
  assert.equal(g(f.abc.replace('[CEG [', '[CE]G [')), false, 'bracket in the wrong place');
  assert.equal(g(f.abc.replace('[CEG [', '[CEG] [').replace('[GBd]', '[GBe]')), false, 'a changed note');
  assert.equal(g(f.abc.replace('[CEG [', '[CEG] [').replace('[FAc]', '[FAc')), false, 'another bracket broken');
});

test('5.3: G7 build, the chord match, the resolving chord and the example chords', () => {
  const g = build('m5-l3-s1');
  assert.deepEqual(step('m5-l3-s1').target, { kind: 'chord', root: 'G', quality: '7' });
  for (const ok of [['G', 'B', 'D', 'F'], ['F4', 'G4', 'B4', 'D5'], ['D', 'F', 'G', 'B']]) assert.equal(g(ok), true, ok.join(' '));
  for (const bad of [['G', 'B', 'D'], ['G', 'B', 'D', 'F#'], ['G', 'B', 'D', 'E'], ['G', 'Bb', 'D', 'F'], ['G', 'B', 'D', 'F', 'A']]) assert.equal(g(bad), false, bad.join(' '));
  const m = step('m5-l3-s2');
  assert.equal(gradePairs(m, m.pairs.map((_, i) => i)).passed, true);
  // each pair spells the chord its symbol names
  for (const p of m.pairs) {
    const quality = { '': '', m: 'm', dim: 'dim', 7: '7', maj7: 'maj7' }[p.left.replace(/^C/, '')];
    assert.notEqual(quality, undefined, p.left);
    assert.equal(gradeBuild({ kind: 'chord', root: 'C', quality }, p.right.split(' '), {}).ok, true, p.left);
  }
  assert.equal(gradePairs(m, m.pairs.map((_, i) => (i + 1) % m.pairs.length)).passed, false);
  const q = step('m5-l3-s4');
  assert.equal(gradeQc(q, ['g7']).passed, true);
  for (const wrong of ['c', 'cmaj7']) assert.equal(gradeQc(q, [wrong]).passed, false, wrong);
  const four = midis(examples('m5-l3')[0]).map((b) => b.map((x) => x - 60));
  assert.deepEqual(four, [[0, 4, 7], [0, 3, 7], [0, 4, 7, 10], [0, 4, 7, 11]]);
});

test('5.4: the live step starts with chords off and needs a symbol before the first note of each bar', () => {
  const l = step('m5-l4-s1');
  assert.equal(l.chordsOff, true);
  const ok = (t) => gradeLive(liveEngine(l), l, { text: t }).passed;
  const tune = (body) => l.abc.replace('E G c G | A c f c | B d g d | c4 |]', body);
  assert.equal(ok(tune('"C"E G c G | "F"A c f c | "G7"B d g d | "C"c4 |]')), true);
  assert.equal(ok(l.abc), false, 'no symbols yet');
  assert.equal(ok(tune('"Am"E G c G | "F"A c f c | "G7"B d g d | "C"c4 |]')), true, 'Am also has the note E');
  assert.equal(ok(tune('"C"E G c G | A "F"c f c | "G7"B d g d | "C"c4 |]')), false, 'F after the note: bar 2 starts under C');
  assert.equal(ok(tune('"C"E G c G | "C"A c f c | "G7"B d g d | "C"c4 |]')), false, 'A is not in C');
  assert.equal(ok(tune('"C"E G c G | "F"A c f c | "C"B d g d | "C"c4 |]')), false, 'B is not in C');
  assert.equal(ok(tune('"C"E G c G | "F"A c f c | "G7"B d g d | c4 |]')), false, 'only three symbols');
  assert.equal(ok(tune('"C"E G c G | A c f c | B d g d | c4 |]')), false, 'one symbol is not enough');
  assert.equal(ok(tune('"C"E G c G | "F"A c f c | "G7"B d g d | "C"c4 |]').replace('c f c', 'c e c')), false, 'a changed note');
  assert.equal(ok(tune('"Cadd9"E G c G | "F"A c f c | "G7"B d g d | "C"c4 |]')), false, 'a symbol the checker does not know');
  // the spec option is a boolean that only live steps take
  const errors = (s) => validateExercise(s, { instruments }).filter((p) => p.severity === 'error');
  assert.deepEqual(errors(l), []);
  assert.ok(errors({ ...l, chordsOff: 'yes' }).length > 0);
  assert.ok(errors({ ...step('m5-l4-s3'), chordsOff: true }).length > 0, 'only live steps take chordsOff');
});

test('5.4: the editing widgets start with chords off only for chordsOff: true', () => {
  const o = { value: '', label: 'x' };
  assert.equal(workbenchOptionsFor({ chordsOff: true }, o, {}).chords, false);
  for (const spec of [{}, { chordsOff: false }, { instrument: 0 }]) assert.equal(workbenchOptionsFor(spec, o, {}).chords, true);
  assert.equal(workbenchOptionsFor(step('m5-l4-s1'), o, {}).chords, false);
  assert.equal(workbenchOptionsFor(step('m5-l4-s2'), o, {}).chords, true);
});

test('5.4: the example tunes are the ones the text describes; a symbol after a note attaches to the next note', () => {
  const [sym, written] = examples('m5-l4');
  assert.match(sym, /"C"E G c G \| "F"A c f c \| "G7"B d g d \| "C"c4 \|\]/);
  assert.doesNotMatch(sym, /\[/);
  assert.doesNotMatch(written, /"/);
  const at = (abc) => engine.analyze(abc).model.tunes[0].voices[0].bars[1].events.map((e) => e.chordSymbols.length);
  assert.deepEqual(at('X:1\nM:4/4\nL:1/4\nK:C\n"C"E G c G | "F"A c f c |]\n'), [1, 0, 0, 0]);
  assert.deepEqual(at('X:1\nM:4/4\nL:1/4\nK:C\n"C"E G c G | A "F"c f c |]\n'), [0, 1, 0, 0], 'after the note: it moves to the second note');
});

test('5.4 fill: one symbol per bar from a bank of three', () => {
  const f = step('m5-l4-s2');
  const g = (v) => gradeFill(f, v, { strings }).passed;
  const right = { b1: 'C', b2: 'F', b3: 'G7', b4: 'C' };
  assert.equal(g(right), true);
  for (const [k, wrong] of [['b1', 'F'], ['b1', 'G7'], ['b2', 'C'], ['b3', 'C'], ['b3', 'F'], ['b4', 'F'], ['b4', 'G7'], ['b1', '']]) assert.equal(g({ ...right, [k]: wrong }), false, `${k} ${wrong}`);
  for (const b of Object.values(f.blanks)) assert.deepEqual(b.choices, ['C', 'F', 'G7']);
  const fill = (pick) => f.abc.replace(/@\{(b\d)\}/g, (_, k) => pick(k));
  assert.equal(chordTonesPass(fill((k) => right[k])), true);
  // in bars 1 to 3 only the right choice holds the first note of the bar
  for (const k of ['b1', 'b2', 'b3']) {
    for (const other of ['C', 'F', 'G7'].filter((x) => x !== right[k])) assert.equal(chordTonesPass(fill((kk) => (kk === k ? other : right[kk]))), false, `${k} ${other}`);
  }
});

test('5.4 fix: the symbol moves to the first note of bar 2; leaving it, deleting it or changing notes fail', () => {
  const f = step('m5-l4-s3');
  const g = (t) => gradeFix(engine, f, t).passed;
  assert.equal(g(f.solution), true);
  assert.equal(g(f.abc), false);
  assert.equal(g(f.abc.replace('A "F"c', '"F"A c')), true);
  assert.equal(g(f.abc.replace('A "F"c', 'A c')), false, 'symbol deleted: bar 2 stays under C');
  assert.equal(g(f.abc.replace('A "F"c', '"F"A c').replace('"C"E', '"F"E')), false, 'bar 1 now under F');
  assert.equal(g(f.abc.replace('A "F"c', '"F"A c').replace('f c |', 'f |')), false, 'a deleted note');
  assert.equal(g(f.abc.replace('A "F"c', '"F"A c').replace('A c f', 'B c f')), false, 'a changed note');
  assert.equal(g(f.abc.replace('A "F"c', '"F"A c').replace('G7', 'G')), true, 'G major also holds B');
});

test('5.5: the D major fill, the transposition live step and the melody write step', () => {
  const f = step('m5-l5-s1');
  const g = (v) => gradeFill(f, v, { strings }).passed;
  const right = { c1: 'D', c2: 'A', c3: 'Bm', c4: 'G' };
  assert.equal(g(right), true);
  assert.equal(g({ ...right, c3: ' Bm ' }), true);
  for (const [k, wrong] of [['c1', 'G'], ['c2', 'E'], ['c3', 'B'], ['c3', 'bm'], ['c3', 'Em'], ['c4', 'D'], ['c4', 'Gm'], ['c2', '']]) assert.equal(g({ ...right, [k]: wrong }), false, `${k} ${wrong}`);
  assert.equal(chordTonesPass(f.abc.replace(/@\{(c\d)\}/g, (_, k) => right[k])), true, 'the melody sits on the chords of D major');
  const l = step('m5-l5-s3');
  const ok = (t) => gradeLive(liveEngine(l), l, { text: t }).passed;
  const toG = 'X:1\nT:Home Chords\nM:4/4\nL:1/4\nK:G\n"G"G4 | "D"D4 | "Em"E4 | "C"C4 |]\n';
  assert.equal(ok(toG), true);
  assert.equal(ok(l.abc), false, 'still in C');
  assert.equal(ok(toG.replace('K:G', 'K:C')), false, 'the key line was not changed');
  assert.equal(ok(l.abc.replace('K:C', 'K:G')), false, 'only the key line');
  assert.equal(ok(toG.replace('"D"D4', '"C"D4')), false, 'a symbol that does not hold the note');
  assert.equal(ok(toG.replace('E4', 'A4')), false, 'a changed note');
  assert.equal(ok(toG.replace('K:G', 'K:D')), false, 'wrong key');
  assert.equal(ok(toG.replace(/"[^"]*"/g, '')), false, 'no symbols');
  const w = step('m5-l5-s4');
  const wr = (t) => gradeWrite(engine, w, t).passed;
  const body = (b) => `X:1\nT:My Melody\nM:4/4\nL:1/4\nK:C\n${b}\n`;
  assert.equal(wr(w.solution), true);
  assert.equal(wr(w.abc), false, 'the starting rests');
  assert.equal(wr(body('"C"G E C E | "F"c A F A | "G"d B G B | "C"E G c2 |]')), true, 'other chord tones');
  assert.equal(wr(body('"C"D E G E | "F"A c f c | "G"B d g d | "C"c e G c |]')), false, 'bar 1 starts on D');
  assert.equal(wr(body('"C"E G c G | "F"B c f c | "G"B d g d | "C"c e G c |]')), false, 'bar 2 starts on B, not in F');
  assert.equal(wr(body('"C"E G c G | "F"A c f c | "G"A d g d | "C"c e G c |]')), false, 'bar 3 starts on A, not in G');
  assert.equal(wr(body('"C"E G c G | "F"A c f c | "G"B d g d | "C"c e G A |]')), false, 'ends on A');
  assert.equal(wr(body('"C"E G c G | "F"A c f c | "G"B d g d |]')), false, 'three bars');
  assert.equal(wr(body('"C"E G c G | "F"A c f c | "G"B d g d | "C"c e G c | c4 |]')), false, 'five bars');
  assert.equal(wr(body('"C"E G c | "F"A c f c | "G"B d g d | "C"c e G c |]')), false, 'a short bar');
  assert.equal(wr(body('E G c G | A c f c | B d g d | c e G c |]')), false, 'symbols deleted');
  assert.equal(wr(body('"C"z4 | "F"z4 | "G"z4 | "C"z4 |]')), false, 'rests only');
  assert.equal(wr(w.solution.replace('M:4/4', 'M:3/4')), false, 'the locked meter was changed');
  assert.equal(wr(body('"C"E G c G | A "F"c f c | "G"B d g d | "C"c e G c |]')), false, 'F after the first note');
  assert.equal(wr(body('"C"E G c G | "F"z4 | "G"z4 | "C"c4 |]')), false, 'rest bars kept');
  assert.equal(wr(body('"C"E G c G | "F"A c f c | "G"z4 | "C"c e G c |]')), false, 'one rest bar');
  assert.equal(wr(body('"C"E G c G | "F"A c f c | "N.C."A d g d | "C"c e G c |]')), false, 'N.C. over a bar');
  assert.equal(wr(body('"C"E G c G | "Dm"D F A F | "G"B d g d | "C"c e G c |]')), false, 'a changed chord');
  assert.equal(wr(body('"C"E G c G | A c f c | B d g d | c e G c |]')), false, 'symbols after the first deleted');
  assert.equal(wr(body('"C"E G c G | "F"A c f c | "C"E G c G | "C"c e G c |]')), false, 'G changed to C');
});

test('checkpoint 5: ear, two builds and a melody; weights 2, 2, 2, 4; passes at 70%', () => {
  const cp = steps('m5-cp');
  assert.deepEqual(cp.map((s) => s.type), ['ear', 'build', 'build', 'write']);
  assert.deepEqual(cp.map((s) => s.points), [2, 2, 2, 4]);
  const score = (...passed) => checkpointScore(cp.map((s, i) => ({ weight: s.points, passed: passed[i] })));
  assert.equal(score(true, true, true, true).ratio, 1);
  // 7 of 10 is the pass mark: the melody plus any two of the other three (8) passes; nothing without the melody (6) does
  for (const p of [[true, true, false, true], [true, false, true, true], [false, true, true, true]]) {
    assert.deepEqual([score(...p).passed, score(...p).percent], [true, 80], p.join());
  }
  for (const p of [[true, true, true, false], [true, false, false, true], [false, true, false, true], [false, false, true, true], [false, false, false, true]]) {
    assert.equal(score(...p).passed, false, p.join());
  }
  assert.equal(score(true, true, true, false).percent, 60);
  assert.equal(score(true, false, false, true).percent, 60);
});

test('checkpoint 5 ear and builds: four intervals from the taught pool; Am and F chords as pitch-class sets', () => {
  const e = step('m5-cp-s1');
  assert.deepEqual([e.kind, e.rounds, e.passAt], ['interval', 4, 0.75]);
  assert.deepEqual(generateQuestions(e, e.seed).map((q) => q.answer).sort(), ['M3', 'P5', 'P8', 'm3'], 'each interval once');
  const am = build('m5-cp-s2');
  assert.deepEqual(step('m5-cp-s2').target, { kind: 'chord', root: 'A', quality: 'minor' });
  for (const ok of [['A', 'C', 'E'], ['E4', 'A4', 'C5'], ['C', 'E', 'A', 'A']]) assert.equal(am(ok), true, ok.join(' '));
  for (const bad of [['A', 'C#', 'E'], ['A', 'C'], ['A', 'B', 'E'], ['A', 'C', 'E', 'G']]) assert.equal(am(bad), false, bad.join(' '));
  const fm = build('m5-cp-s3');
  assert.deepEqual(step('m5-cp-s3').target, { kind: 'chord', root: 'F', quality: 'major' });
  for (const ok of [['F', 'A', 'C'], ['C4', 'F4', 'A4'], ['A', 'C', 'F']]) assert.equal(fm(ok), true, ok.join(' '));
  for (const bad of [['F', 'Ab', 'C'], ['F', 'A', 'C#'], ['F', 'A'], ['F', 'G', 'C'], ['F', 'A', 'C', 'E']]) assert.equal(fm(bad), false, bad.join(' '));
});

test('checkpoint 5 write: the solution passes; wrong starts, wrong ending, missing bars and symbols fail', () => {
  const s = step('m5-cp-s4');
  const g = (t) => gradeWrite(engine, s, t).passed;
  const body = (b) => `X:1\nT:My Melody\nM:4/4\nL:1/4\nK:C\n${b}\n`;
  assert.equal(g(s.solution), true);
  assert.equal(g(s.abc), false);
  assert.equal(g(body('"C"G G G G | "Am"E E E E | "F"C C C C | "C"E G E C |]')), true, 'plain but valid');
  assert.equal(g(body('"C"E G c G | "Am"B c e c | "F"F A c A | "C"G E C2 |]')), false, 'bar 2 starts on B, not in Am');
  assert.equal(g(body('"C"E G c G | "Am"A c e c | "F"G A c A | "C"G E C2 |]')), false, 'bar 3 starts on G, not in F');
  assert.equal(g(body('"C"D G c G | "Am"A c e c | "F"F A c A | "C"G E C2 |]')), false, 'bar 1 starts on D');
  assert.equal(g(body('"C"E G c G | "Am"A c e c | "F"F A c A | "C"G E C D |]')), false, 'ends on D');
  assert.equal(g(body('"C"E G c G | "Am"A c e c | "F"F A c A |]')), false, 'three bars');
  assert.equal(g(body('"C"E G c G | "Am"A c e c | "F"F A c | "C"G E C2 |]')), false, 'a short bar');
  assert.equal(g(body('E G c G | A c e c | F A c A | G E C2 |]')), false, 'symbols deleted');
  assert.equal(g(body('"C"z4 | "Am"z4 | "F"z4 | "C"z4 |]')), false, 'rests only');
  assert.equal(g(body('"C"E G c G | "Am"A c e c | "F"A F c A | "C"G E C2 |]')), true, 'A is a note of F');
  assert.equal(g(body('"C"E G c G | "Am"z4 | "F"z4 | "C"c4 |]')), false, 'rest bars kept');
  assert.equal(g(body('"C"E G c G | "Dm"D F A F | "F"F A c A | "C"G E C2 |]')), false, 'Am changed to Dm');
  assert.equal(g(body('"C"E G c G | "F"A c f c | "F"F A c A | "C"G E C2 |]')), false, 'Am changed to F');
  assert.equal(g(body('"C"E G c G | A c e c | F A c A | G E C2 |]')), false, 'symbols after the first deleted');
  assert.equal(g(body('"C"E G c G | "N.C."A c e c | "F"F A c A | "C"G E C2 |]')), false, 'N.C. over a bar');
  assert.equal(g(body('"C"E G c G | "Amin"A c e c | "F"F A c A | "C"G E C2 |]')), true, 'a spelling variant of Am');
  assert.equal(g(s.solution.replace('K:C', 'K:G')), false, 'the locked key was changed');
  assert.equal(g(s.solution.replace('L:1/4', 'L:1/8')), false, 'the locked default length was changed');
});
