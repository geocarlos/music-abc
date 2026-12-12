// Module 4 content (task 35): accidental scope, key signatures, the optional lesson, checkpoint 4 weights and graders,
// fix steps reject plausible wrong edits, live goals check what they claim, build steps grade by semitone pattern.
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
import { generateQuestions } from '../../src/music_abc/assets/js/validators/ear.js';
import { evaluateProgress, checkpointScore } from '../../src/music_abc/assets/js/validators/progress-rules.js';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const strings = JSON.parse(fs.readFileSync(path.join(repo, 'src', 'music_abc', 'assets', 'strings', 'en.json'), 'utf8'));
const abcjs = loadAbcjs();
const engine = createEngine(abcjs, { strings });
const instruments = JSON.parse(fs.readFileSync(path.join(repo, 'src', 'music_abc', 'assets', 'instruments.json'), 'utf8'));
const built = compileContent(readSource(path.join(repo, 'content')), { instruments });
const IDS = ['m4-l1', 'm4-l2', 'm4-l3', 'm4-l4', 'm4-l5', 'm4-cp'];
const lesson = (id) => JSON.parse(built.outputs.get(`lessons/${id}.json`));
const steps = (id) => lesson(id).blocks.filter((b) => b.kind === 'exercise').map((b) => b.spec);
const step = (id) => steps(id.replace(/-s\d+$/, '')).find((s) => s.id === id);
const liveEngine = (spec) => createEngine(abcjs, { strings, settings: { instruments, original: spec.abc } });
const notesOf = (text, bar = null) => {
  const out = [];
  engine.analyze(text).model.tunes[0].voices[0].bars.forEach((b, i) => {
    if (bar !== null && i + 1 !== bar) return;
    for (const ev of b.events) for (const p of ev.pitches || []) out.push(`${p.letter}${p.acc === 1 ? '#' : p.acc === -1 ? 'b' : ''}`);
  });
  return out;
};

test('module 4 compiles with five lessons and a checkpoint; only 4.5 is optional', () => {
  assert.deepEqual(built.problems.filter((p) => p.severity === 'error'), []);
  for (const id of IDS) assert.ok(built.outputs.has(`lessons/${id}.json`), id);
  const m4 = built.manifest.modules.find((m) => m.id === 'm4');
  assert.deepEqual(m4.lessons.map((l) => !!l.optional), [false, false, false, false, true]);
  assert.equal(m4.checkpoint.id, 'm4-cp');
});

test('the optional lesson 4.5 does not block: module 4 clears and its checkpoint opens without it', () => {
  const done = (l) => [l.id, { status: 'completed', steps: Object.fromEntries(l.steps.map((s) => [s.id, { passed: true, helped: false }])) }];
  const m = (id) => built.manifest.modules.find((x) => x.id === id);
  const required = ['m1', 'm2', 'm3'].flatMap((id) => m(id).lessons.filter((l) => !l.optional)).concat(m('m4').lessons.filter((l) => l.id !== 'm4-l5'));
  const lessons = Object.fromEntries(required.map(done));
  const cp = { best: 0.7, attempts: [{ score: 0.7, passed: true }], passed: true };
  const before = evaluateProgress(built.manifest, { lessons, checkpoints: {} });
  assert.equal(before.lessons['m4-l5'].status, 'not_started');
  assert.equal(before.lessons['m4-l5'].blocking, false);
  assert.equal(before.modules[3].checkpoint.unlocked, true, 'the checkpoint opens without 4.5');
  assert.equal(before.modules[3].cleared, false, 'but a missing checkpoint still keeps the module open');
  assert.notEqual(before.next, 'm4-l5');
  const after = evaluateProgress(built.manifest, { lessons, checkpoints: { 'm4-cp': cp } });
  assert.equal(after.modules[3].cleared, true);
  assert.equal(after.modules[3].status, 'completed');
  // 4.5 is in the middle of the order, yet 4.4's checkpoint does not wait for it; and it can still be started
  assert.equal(after.lessons['m4-l5'].unlocked, true);
});

test('every audio step has audioAlt and every ear step generates parseable clips', () => {
  const all = IDS.flatMap(steps);
  for (const s of all.filter((x) => ['listen', 'ear'].includes(x.type))) assert.ok(s.audioAlt, s.id);
  const ear = all.filter((s) => s.type === 'ear');
  assert.equal(ear.length, 1);
  assert.deepEqual([ear[0].kind, ear[0].pool, ear[0].rounds], ['scale', ['major', 'minor'], 6]);
  const qs = generateQuestions(ear[0], ear[0].seed);
  assert.equal(qs.length, 6);
  for (const q of qs) assert.deepEqual(abcjs.parseOnly(q.abc)[0].warnings || [], [], `round ${q.index + 1}`);
});

test('4.1: the accidental scope example is right, and the scope question grades the right answer', () => {
  const ex = lesson('m4-l1').blocks.filter((b) => b.kind === 'example').map((b) => b.abc).find((a) => /E \^F F G \| F4 \|\]/.test(a));
  assert.ok(ex);
  assert.deepEqual(notesOf(ex, 1), ['E', 'F#', 'F#', 'G']);
  assert.deepEqual(notesOf(ex, 2), ['F']);
  // an accidental does not reach another octave
  assert.deepEqual(notesOf(ex.replace('E ^F F G | F4 |]', '^F f2 F |]'), 1), ['F#', 'F', 'F#']);
  const qc = step('m4-l1-s2');
  assert.equal(gradeQc(qc, ['bar1']).passed, true);
  for (const wrong of ['first', 'all']) assert.equal(gradeQc(qc, [wrong]).passed, false, wrong);
});

test('4.1 fill: the signs are graded as written, with spacing tolerated', () => {
  const s = step('m4-l1-s3');
  const g = (up, down) => gradeFill(s, { up, down }, { strings }).passed;
  assert.equal(g('^C', '_B'), true);
  assert.equal(g(' ^C ', '_B'), true);
  assert.equal(g('_C', '_B'), false);
  assert.equal(g('^C', '^A'), false, 'A sharp is not B flat as written');
  assert.equal(g('C', '_B'), false);
  assert.equal(g('^C', '=B'), false);
});

test('4.1 fix: the sign is added in bar 2 only; wrong edits fail', () => {
  const f = step('m4-l1-s4');
  const g = (t) => gradeFix(engine, f, t).passed;
  assert.equal(g(f.solution), true);
  assert.equal(g(f.abc), false);
  assert.equal(g(f.abc.replace('| F E F2', '| ^F E ^F2')), true, 'a repeated sign is fine: same sound');
  assert.equal(g(f.abc.replace('| F E F2', '| ^F E F2').replace('K:C', 'K:G')), false, 'changing the key makes the first F sharp');
  assert.equal(g(f.abc.replace('K:C', 'K:G')), false, 'key only');
  assert.equal(g(f.abc.replace('| F E F2', '| ^F E')), false, 'deleted notes');
  assert.equal(g(f.abc.replace('| F E F2', '| ^F ^E F2')), false, 'wrong note raised');
  assert.equal(g(f.abc.replace('F ^F G A', '^F ^F G A').replace('| F E F2', '| ^F E F2')), false, 'bar 1 changed');
});

test('4.1 live: C sharp stays and the second note becomes a plain D', () => {
  const l = step('m4-l1-s5');
  const ok = (t) => gradeLive(liveEngine(l), l, { text: t }).passed;
  assert.equal(ok(l.abc.replace('_D', 'D')), true);
  assert.equal(ok(l.abc), false);
  assert.equal(ok(l.abc.replace('_D', '^C')), false, 'same note twice');
  assert.equal(ok(l.abc.replace('_D', 'd')), false, 'an octave up');
  assert.equal(ok(l.abc.replace('_D', 'D').replace('^C', 'C')), false, 'the sharp was dropped');
});

test('4.2: the G major examples sound the same; the build step grades by semitone pattern', () => {
  const ex = lesson('m4-l2').blocks.filter((b) => b.kind === 'example').map((b) => b.abc);
  const g = ex.filter((a) => /T:G Major Scale/.test(a));
  assert.equal(g.length, 2);
  assert.deepEqual(notesOf(g[0]), notesOf(g[1]));
  assert.ok(/K:C/.test(g[0]) && /\^f/.test(g[0]) && /K:G/.test(g[1]) && !/\^/.test(g[1]));
  const b = step('m4-l2-s3');
  const grade = (names) => gradeBuild(b.target, names, { acceptEnharmonic: b.acceptEnharmonic === true, octaveAgnostic: b.octaveAgnostic !== false }).ok;
  assert.equal(grade(['D4', 'E4', 'F#4', 'G4', 'A4', 'B4', 'C#5', 'D5']), true);
  assert.equal(grade(['D4', 'E4', 'F#4', 'G4', 'A4', 'B4', 'C#5']), true, 'the octave note is optional');
  assert.equal(grade(['D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5', 'D5']), false, 'no sharps');
  assert.equal(grade(['D4', 'E4', 'F#4', 'G4', 'A4', 'B4', 'C5']), false, 'one sharp missing');
  assert.equal(grade(['D4', 'E4', 'F#4', 'G4', 'A4', 'B4']), false, 'too short');
  assert.equal(grade(['D4', 'E4', 'F#4', 'G4', 'A4', 'B4', 'C#5', 'D5', 'E5']), false, 'too long');
  assert.equal(grade(['D5', 'C#5', 'B4', 'A4', 'G4', 'F#4', 'E4', 'D4']), false, 'downwards and not octave-agnostic');
});

test('4.2: the wrong-note clip really is G major with a plain F; the live steps check what they claim', () => {
  const q = step('m4-l2-s4');
  assert.deepEqual(notesOf(q.clip.abc), ['G', 'A', 'B', 'C', 'D', 'E', 'F', 'G']);
  assert.equal(gradeQc(q, q.question.answer).passed, true);
  assert.deepEqual(q.question.answer, ['n7']);
  const l = step('m4-l2-s2');
  const ok = (t) => gradeLive(liveEngine(l), l, { text: t }).passed;
  assert.equal(ok(l.abc.replace('K:C', 'K:G')), true);
  assert.equal(ok(l.abc.replace('K:C', 'K:G').replaceAll('^f', 'f')), true, 'the sign is no longer needed');
  assert.equal(ok(l.abc), false, 'still K:C');
  assert.equal(ok(l.abc.replace('K:C', 'K:G').replaceAll('^f', 'f').replace('G A B c', 'G A B d')), false, 'a wrong note');
  assert.equal(ok(l.abc.replace('K:C', 'K:D')), false, 'wrong key');
  assert.equal(ok(l.abc.replaceAll('^f', 'f')), false, 'dropping the sign without the key');
});

test('4.3: key tables match the keys; the live and fix steps check what they claim', () => {
  const sharp = step('m4-l3-s2');
  const flat = step('m4-l3-s3');
  assert.equal(sharp.pairs.length + flat.pairs.length, 9);
  assert.equal(gradePairs(sharp, sharp.pairs.map((_, i) => i)).passed, true);
  // each pair's number is the real count of accidentals in the key signature
  const count = (key) => engine.analyze(`X:1\nM:4/4\nL:1/4\nK:${key}\nC |]`).model.tunes[0].voices[0].bars[0].key.accidentals;
  for (const p of [...sharp.pairs, ...flat.pairs]) {
    const key = p.left.slice(2);
    const want = /^No/.test(p.right) ? 0 : Number(p.right[0]);
    assert.equal(count(key).length, want, p.left);
    if (want) assert.ok(count(key).every((a) => a.acc === (/sharp/.test(p.right) ? 1 : -1)), p.left);
  }
  const live = step('m4-l3-s1');
  const ok = (t) => gradeLive(liveEngine(live), live, { text: t }).passed;
  assert.equal(ok(live.abc.replace('K:C', 'K:D')), true);
  assert.equal(ok(live.abc), false);
  assert.equal(ok(live.abc.replace('K:C', 'K:G')), false, 'wrong key');
  assert.equal(ok(live.abc.replace('K:C', 'K:D').replace('D E F G', 'D E F A')), false, 'a changed note');
  assert.equal(ok(live.abc.replace('F G', '^F G').replace('c d', '^c d')), false, 'signs instead of the key line');

  const fix = step('m4-l3-s4');
  const g = (t) => gradeFix(engine, fix, t).passed;
  assert.equal(g(fix.solution), true);
  assert.equal(g(fix.abc), false);
  assert.equal(g(fix.abc.replace('K:C', 'K:A')), true, 'the signs may stay: same sound');
  assert.equal(g(fix.abc.replace('K:C', 'K:E')), false, 'four sharps');
  assert.equal(g(fix.abc.replace('K:C', 'K:G')), false, 'one sharp');
  assert.equal(g(fix.solution.replace('A B c d', 'A B c e')), false, 'a changed note');
  assert.equal(g(fix.solution.replace('| e f g a', '| e f g')), false, 'a deleted note');

  const fill = step('m4-l3-s5');
  assert.equal(gradeFill(fill, { key: 'Bb' }, { strings }).passed, true);
  for (const wrong of ['F', 'Eb', 'Ab', '']) assert.equal(gradeFill(fill, { key: wrong }, { strings }).passed, false, wrong);
  const tune = fill.abc.replace('@{key}', 'Bb');
  assert.deepEqual(notesOf(tune).slice(0, 4), ['Bb', 'C', 'D', 'Eb']);
});

test('4.4: build A natural minor, live K:Am and harmonic minor, relative minor of G', () => {
  const b = step('m4-l4-s2');
  const grade = (names) => gradeBuild(b.target, names, {}).ok;
  assert.equal(b.input, 'typed');
  assert.equal(grade(['A', 'B', 'C', 'D', 'E', 'F', 'G']), true);
  assert.equal(grade(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'A']), true);
  assert.equal(grade(['A', 'B', 'C', 'D', 'E', 'F', 'G#']), false, 'harmonic minor is not natural minor');
  assert.equal(grade(['A', 'B', 'C#', 'D', 'E', 'F#', 'G#']), false, 'major');
  const l = step('m4-l4-s3');
  const ok = (s, t) => gradeLive(liveEngine(s), s, { text: t }).passed;
  assert.equal(ok(l, l.abc.replace('K:C', 'K:Am')), true);
  assert.equal(ok(l, l.abc), false);
  assert.equal(ok(l, l.abc.replace('K:C', 'K:A')), false, 'A major');
  assert.equal(ok(l, l.abc.replace('K:C', 'K:Em')), false);
  const h = step('m4-l4-s4');
  assert.equal(ok(h, h.abc.replace('f g a', 'f ^g a')), true);
  assert.equal(ok(h, h.abc), false);
  assert.equal(ok(h, h.abc.replace('f g a', 'f _g a')), false, 'flat instead of sharp');
  assert.equal(ok(h, h.abc.replace('e f g a', '^e f g a')), false, 'wrong note raised');
  assert.equal(ok(h, h.abc.replace('K:Am', 'K:C').replace('f g a', 'f ^g a')), false, 'key dropped');
  const q = step('m4-l4-s5');
  assert.equal(gradeQc(q, ['em']).passed, true);
  assert.equal(gradeQc(q, ['am']).passed, false);
  // E minor really shares G major's signature
  const sig = (k) => JSON.stringify(engine.analyze(`X:1\nM:4/4\nL:1/4\nK:${k}\nC |]`).model.tunes[0].voices[0].bars[0].key.accidentals);
  assert.equal(sig('Em'), sig('G'));
});

test('4.5: mode clips are the modes they say, options are descriptive, the dorian live step needs the real key', () => {
  const d = step('m4-l5-s1');
  const m = step('m4-l5-s2');
  assert.deepEqual(notesOf(d.clip.abc), ['D', 'E', 'F', 'G', 'A', 'B', 'C', 'D']);
  assert.deepEqual(notesOf(m.clip.abc), ['G', 'A', 'B', 'C', 'D', 'E', 'F', 'G']);
  for (const s of [d, m]) {
    assert.equal(gradeQc({ ...s, ...s.question }, s.question.answer).passed, true);
    for (const o of s.question.options) assert.doesNotMatch(o.text, /dorian|mixolydian|lydian|phrygian|locrian|aeolian|ionian/i, o.id);
  }
  assert.notDeepEqual(d.question.answer, m.question.answer);
  const l = step('m4-l5-s3');
  const ok = (t) => gradeLive(liveEngine(l), l, { text: t }).passed;
  assert.equal(ok(l.abc.replace('K:D', 'K:Ddor')), true);
  assert.equal(ok(l.abc.replace('K:D', 'K:D dor')), true);
  assert.equal(ok(l.abc), false);
  assert.equal(ok(l.abc.replace('K:D', 'K:Dm')), false, 'D minor has a B flat only with notes written, but the key text is not dorian');
  assert.equal(ok(l.abc.replace('K:D', 'K:Dmix')), false);
  assert.equal(ok(l.abc.replace('K:D', 'K:C')), false, 'same notes as D dorian, but the key is not D dorian');
});

test('4.5 write: only C D E G A in two different bars', () => {
  const s = step('m4-l5-s4');
  const g = (body) => gradeWrite(engine, s, s.abc + body).passed;
  assert.equal(gradeWrite(engine, s, s.solution).passed, true);
  assert.equal(g('C D E G | A G E D |]'), true);
  assert.equal(g('C D E G | A G E F |]'), false, 'an F');
  assert.equal(g('C D E G | A B E D |]'), false, 'a B');
  assert.equal(g('C D E G | A G E ^D |]'), false, 'an accidental leaves the set');
  assert.equal(g('C D E G | C D E G |]'), false, 'identical bars');
  assert.equal(g('C D E G |]'), false, 'one bar');
  assert.equal(g('C D E G | A G E D | C4 |]'), false, 'three bars');
  assert.equal(g('C D E | A G E D |]'), false, 'a short bar');
  assert.equal(g('z4 | z4 |]'), false, 'rests only');
  assert.equal(g('C D E G | A G e d |]'), false, 'out of range and not the set');
  assert.equal(gradeWrite(engine, s, s.abc).passed, false);
});

test('checkpoint 4: build, fix, write; weights 3, 3, 4; passes at 70%', () => {
  const cp = steps('m4-cp');
  assert.deepEqual(cp.map((s) => s.type), ['build', 'fix', 'write']);
  assert.deepEqual(cp.map((s) => s.points), [3, 3, 4]);
  const score = (...passed) => checkpointScore(cp.map((s, i) => ({ weight: s.points, passed: passed[i] })));
  assert.equal(score(true, true, true).ratio, 1);
  // 7 of 10 is exactly 70%: the write plus one other step passes; the write alone (40%) and build plus fix (60%) do not
  assert.deepEqual([score(true, false, true).passed, score(false, true, true).passed], [true, true]);
  assert.deepEqual([score(false, false, true).passed, score(true, true, false).passed, score(true, false, false).passed], [false, false, false]);
  assert.equal(score(true, false, true).percent, 70);
  assert.equal(score(true, true, false).percent, 60);
});

test('checkpoint 4 build: B flat major by semitone pattern; the sharp spelling is accepted, wrong notes are not', () => {
  const b = step('m4-cp-s1');
  assert.deepEqual(b.target, { kind: 'scale', root: 'Bb', pattern: [0, 2, 4, 5, 7, 9, 11] });
  const grade = (names) => gradeBuild(b.target, names, { acceptEnharmonic: b.acceptEnharmonic === true, octaveAgnostic: b.octaveAgnostic !== false });
  const right = ['Bb3', 'C4', 'D4', 'Eb4', 'F4', 'G4', 'A4', 'Bb4'];
  assert.equal(grade(right).ok, true);
  assert.equal(grade(right.slice(0, 7)).ok, true, 'the octave note is optional');
  // the keyboard may name the black keys with sharps: A sharp is B flat and D sharp is E flat
  assert.equal(grade(['A#3', 'C4', 'D4', 'D#4', 'F4', 'G4', 'A4', 'A#4']).ok, true, 'enharmonic spelling accepted');
  assert.equal(grade(['A#3', 'C4', 'D4', 'Eb4', 'F4', 'G4', 'A4']).ok, true, 'mixed spelling accepted');
  // B major or Bb with a natural third are wrong, whatever the spelling
  assert.equal(grade(['B3', 'C#4', 'D#4', 'E4', 'F#4', 'G#4', 'A#4']).ok, false, 'B major');
  assert.equal(grade(['Bb3', 'C4', 'D4', 'E4', 'F4', 'G4', 'A4']).ok, false, 'E natural');
  assert.equal(grade(['Bb3', 'C4', 'Db4', 'Eb4', 'F4', 'G4', 'A4']).ok, false, 'minor third');
  assert.equal(grade(['Bb3', 'C4', 'D4', 'Eb4', 'F4', 'G4', 'Ab4']).ok, false, 'A flat');
  assert.equal(grade(['Bb3', 'C4', 'D4', 'Eb4', 'F4', 'G4']).ok, false, 'six notes');
  assert.equal(grade([]).ok, false);
  assert.equal(grade(['Bb3', 'C4', 'D4', 'Eb4', 'F4', 'G4', 'A4']).issues.length, 0);
  // an unsolvable build would fail the lint: the generated names in the keyboard default to flats for a flat root
  assert.equal(grade(['Bb3', 'D4', 'C4', 'Eb4', 'F4', 'G4', 'A4']).ok, false, 'out of order');
});

test('checkpoint 4 fix: the key line is the fix; signs instead of the key, other keys and deleted notes fail', () => {
  const f = step('m4-cp-s2');
  const g = (t) => gradeFix(engine, f, t).passed;
  assert.equal(g(f.solution), true);
  assert.equal(g(f.abc), false);
  assert.equal(g(f.abc.replace('K:C', 'K:Eb')), true, 'the flat signs may stay: same sound');
  assert.equal(g(f.abc.replace('K:C', 'K:Cm')), false, 'C minor also has three flats, but the prompt asks for the major key');
  assert.equal(g(f.abc.replace('K:C', 'K:Bb')), false, 'two flats');
  assert.equal(g(f.abc.replace('K:C', 'K:Ab')), false, 'four flats');
  assert.equal(g(f.abc.replace('K:C', 'K:F')), false, 'one flat');
  assert.equal(g(f.abc.replace('K:C', 'K:G')), false);
  assert.equal(g(f.solution.replace('| E4 |]', '| E2 |]')), false, 'a changed length');
  assert.equal(g(f.solution.replace('G F | E4', 'G | E4')), false, 'a deleted note');
  assert.equal(g(f.solution.replace('c d e', 'c d f')), false, 'a changed note');
});

test('checkpoint 4 write: the solution passes; major keys, a wrong ending, no accidental and thin answers fail', () => {
  const s = step('m4-cp-s3');
  const g = (t) => gradeWrite(engine, s, t).passed;
  const head = 'X:1\nT:My Minor Tune\nM:4/4\nL:1/4\n';
  assert.equal(g(s.solution), true);
  assert.equal(gradeWrite(engine, s, s.abc).passed, false, 'the starting K:C');
  assert.equal(g(head + 'K:Em\nE G B e | d B G E | B A ^D G | E4 |]'), true, 'another minor key, ^D raises its seventh');
  assert.equal(g(head + 'K:Dm\nD E F A | G F E D | F E ^C E | D4 |]'), true);
  assert.equal(g(head + 'K:A minor\nA B c e | d c B A | c B ^G B | A4 |]'), true, 'a spelled-out minor key');
  assert.equal(g(head + 'K:Amin\nA B c e | d c B A | c B ^G B | A4 |]'), true);
  assert.equal(g(head + 'K:F#m\nF G A c | B A G F | A G ^E G | F4 |]'), true);
  assert.equal(g(s.solution.replace('K:Am', 'K:C')), false, 'major key');
  assert.equal(g(s.solution.replace('K:Am', 'K:Amix')), false, 'mixolydian is not minor');
  assert.equal(g(s.solution.replace('K:Am', 'K:Amaj')), false);
  assert.equal(g(s.solution.replace('K:Am', 'K:A')), false);
  assert.equal(g(s.solution.replace('K:Am', 'K:Cm')), false, 'ends on A, not the C tonic');
  assert.equal(g(s.solution.replace('| A4 |]', '| C4 |]')), false, 'ends off the tonic');
  assert.equal(g(s.solution.replace('^G', 'G')), false, 'no accidental');
  assert.equal(g(s.solution.replace('^G', '=G')), false, 'a natural sign is not an accidental of the scale');
  assert.equal(g(s.solution.replace('^G', '^F')), true, 'a raised sixth is in the melodic minor scale');
  assert.equal(g(s.solution.replace('^G', '^D')), false, 'a sharp that is not in the scale');
  assert.equal(g(s.solution.replace('^G', '_B')), false, 'a flat B is not in A minor');
  assert.equal(g(s.solution.replace('| A4 |]', '|]')), false, 'three bars');
  assert.equal(g(s.solution.replace('A B c e', 'A B c e e')), false, 'overfull bar');
  assert.equal(g(s.solution.replace('M:4/4', 'M:3/4')), false, 'the locked meter was changed');
  assert.equal(g(head + 'K:Am\nz4 | z4 | z4 | z4 |]'), false, 'rests only');
});
