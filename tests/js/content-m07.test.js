// Module 7 content (task 38): voices and texture, a second voice, instruments, harmony, drums and checkpoint 7.
// Mute buttons (voicesOff) hit the voice they name in every multi-voice tune, each voice of the instruments example gets the
// program written under its V: line, no lesson overrides the instrument globally, drum notes reach 36/38/42 on the drum
// program, the optional lesson does not block, and every grader accepts its solution and rejects plausible wrong answers.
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
import { evaluateProgress, checkpointScore } from '../../src/music_abc/assets/js/validators/progress-rules.js';
import { prescan } from '../../src/music_abc/assets/js/validators/prescan.js';
import { buildAudioOptions } from '../../src/music_abc/assets/js/player/player-options.js';
import { buildVoiceList } from '../../src/music_abc/assets/js/components/workbench-model.js';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const strings = JSON.parse(fs.readFileSync(path.join(repo, 'src', 'music_abc', 'assets', 'strings', 'en.json'), 'utf8'));
const abcjs = loadAbcjs();
const instruments = JSON.parse(fs.readFileSync(path.join(repo, 'src', 'music_abc', 'assets', 'instruments.json'), 'utf8'));
const BANK = instruments.filter((i) => Number.isInteger(i.program)).map((i) => i.program);
const engine = createEngine(abcjs, { strings, settings: { instruments } });
const built = compileContent(readSource(path.join(repo, 'content')), { instruments });
const IDS = ['m7-l1', 'm7-l2', 'm7-l3', 'm7-l4', 'm7-l5', 'm7-cp'];
const lesson = (id) => JSON.parse(built.outputs.get(`lessons/${id}.json`));
const steps = (id) => lesson(id).blocks.filter((b) => b.kind === 'exercise').map((b) => b.spec);
const step = (id) => steps(id.replace(/-s\d+$/, '')).find((s) => s.id === id);
const examples = (id) => lesson(id).blocks.filter((b) => b.kind === 'example').map((b) => b.abc);
const liveEngine = (spec) => createEngine(abcjs, { strings, settings: { instruments, original: spec.abc } });
const plain = (html) => html.replace(/<[^>]*>/g, ' ').replace(/&quot;/g, '"').replace(/\s+/g, ' ');
const lessonText = (id) => plain(lesson(id).blocks.filter((b) => b.kind === 'text').map((b) => b.html).join(' '));
const model = (abc) => engine.analyze(abc).model.tunes[0];

// what the player really does: one track per voice (in %%score order), plus a chord track when there are chord symbols
const audio = (abc, opts = {}) => abcjs.parseOnly(abc)[0].setUpAudio(opts).tracks;
const notesOf = (track) => track.filter((e) => e.cmd === 'note' && e.volume > 0).map((e) => e.pitch);
// what the synth is given when a voice is muted (`voicesOff`): the track stays in the timeline with its notes at volume 0, so nothing sounds.
// The player hands these options to the same `setUpAudio` call; the drum map is applied there too, unlike in getMidiFile.
const midi = (abc, opts = {}) => audio(abc, opts).map((tr) => ({ notes: notesOf(tr), programs: tr.filter((e) => e.cmd === 'program').map((e) => e.instrument) }));
const programsOf = (abc) => audio(abc).map((tr) => tr.filter((e) => e.cmd === 'program').map((e) => e.instrument));

// every ABC text of a lesson that can be played: examples, clips, starting texts, solutions, filled templates
function abcTexts(id) {
  const out = [...examples(id)];
  for (const s of steps(id)) {
    for (const t of [s.type === 'fill' ? null : s.abc, s.solution, s.clip && s.clip.abc, s.targetAbc]) if (typeof t === 'string') out.push(t);
    if (s.type === 'fill') {
      const vals = Object.fromEntries(Object.entries(s.blanks).map(([k, b]) => [k, b.accept[0]]));
      out.push(s.abc.replace(/@\{([^}]*)\}/g, (_, k) => vals[k]));
    }
  }
  return out;
}

test('module 7 compiles with five lessons, only 7.5 optional, and a checkpoint', () => {
  assert.deepEqual(built.problems.filter((p) => p.severity === 'error'), []);
  for (const id of IDS) assert.ok(built.outputs.has(`lessons/${id}.json`), id);
  const m7 = built.manifest.modules.find((m) => m.id === 'm7');
  assert.deepEqual(m7.lessons.map((l) => l.id), ['m7-l1', 'm7-l2', 'm7-l3', 'm7-l4', 'm7-l5']);
  assert.deepEqual(m7.lessons.map((l) => !!l.optional), [false, false, false, false, true]);
  assert.equal(m7.checkpoint.id, 'm7-cp');
});

test('the optional lesson 7.5 does not block: the checkpoint opens and module 7 clears without it', () => {
  const done = (l) => [l.id, { status: 'completed', steps: Object.fromEntries(l.steps.map((s) => [s.id, { passed: true, helped: false }])) }];
  const mod = (id) => built.manifest.modules.find((x) => x.id === id);
  const required = ['m1', 'm2', 'm3', 'm4', 'm5', 'm6'].flatMap((id) => mod(id).lessons.filter((l) => !l.optional)).concat(mod('m7').lessons.filter((l) => l.id !== 'm7-l5'));
  const lessons = Object.fromEntries(required.map(done));
  const cp = { best: 1, attempts: [{ score: 1, passed: true }], passed: true };
  const before = evaluateProgress(built.manifest, { lessons, checkpoints: {} });
  assert.equal(before.lessons['m7-l5'].status, 'not_started');
  assert.equal(before.lessons['m7-l5'].blocking, false);
  assert.equal(before.modules[6].checkpoint.unlocked, true, 'the checkpoint opens without 7.5');
  assert.equal(before.modules[6].cleared, false);
  const after = evaluateProgress(built.manifest, { lessons, checkpoints: { 'm7-cp': cp } });
  assert.equal(after.modules[6].cleared, true);
  assert.equal(after.modules[6].status, 'completed');
});

test('every step that needs sound has audioAlt', () => {
  const all = IDS.flatMap(steps);
  const needs = all.filter((s) => ['listen', 'ear', 'rhythm'].includes(s.type) || (s.type === 'qc' && s.clip && s.clip.play));
  assert.deepEqual(needs.map((s) => s.id), ['m7-l1-s1', 'm7-l1-s2', 'm7-l1-s3', 'm7-l4-s3', 'm7-l5-s1']);
  for (const s of needs) assert.ok(s.audioAlt && s.audioAlt.length > 40, s.id);
});

// ---- voices: voicesOff follows %%score order ---------------------------------------------------------------------------

test('every multi-voice tune: the mute button of a voice (its trackIndex) silences exactly that voice', () => {
  let tunes = 0;
  for (const id of IDS) {
    for (const abc of abcTexts(id)) {
      const t = model(abc);
      const voices = t.voices.filter((v) => v.bars.length);
      if (voices.length < 2) continue;
      tunes++;
      const base = midi(abc).map((tr) => tr.notes);
      const nonChord = voices.length; // the first tracks are the voices, a chord track (if any) comes after them
      for (const v of voices) {
        assert.equal(Number.isInteger(v.trackIndex), true, `${id}: voice ${v.id} has a track`);
        const off = midi(abc, buildAudioOptions({ voicesOff: [v.trackIndex] })).map((tr) => tr.notes);
        for (let i = 0; i < base.length; i++) {
          const want = i === v.trackIndex ? [] : base[i];
          assert.deepEqual(off[i], want, `${id}: muting voice ${v.id} (track ${v.trackIndex}) changed track ${i}`);
        }
        // the track holds the notes the model reads for that voice
        const modelPitches = new Set(v.bars.flatMap((b) => b.events.flatMap((e) => e.pitches.map((p) => (typeof p.drum === 'number' ? p.drum : p.midi)))));
        assert.deepEqual(new Set(base[v.trackIndex]), modelPitches, `${id}: track ${v.trackIndex} is voice ${v.id}`);
      }
      assert.deepEqual(voices.map((v) => v.trackIndex).sort(), [...Array(nonChord).keys()], `${id}: tracks 0..n-1`);
      // and the player bar lists the voices in the order of the tracks, so the buttons agree with %%score
      const list = buildVoiceList(t);
      assert.deepEqual(list.map((b) => b.trackIndex), [...Array(nonChord).keys()]);
    }
  }
  assert.ok(tunes >= 15, `${tunes} multi-voice tunes were checked`);
});

test('7.1 listen clips: voicesOff mutes the voices the clip is meant to lose, and the count heard matches the answer', () => {
  const answers = { 'm7-l1-s1': 1, 'm7-l1-s2': 2, 'm7-l1-s3': 3 };
  const names = { one: 1, two: 2, three: 3 };
  for (const [id, n] of Object.entries(answers)) {
    const s = step(id);
    const abc = s.clip.abc;
    const v = model(abc).voices;
    assert.deepEqual(v.map((x) => [x.id, x.trackIndex]), [['1', 0], ['2', 1], ['3', 2]], '%%score 1 2 3');
    const heard = midi(abc, buildAudioOptions({ voicesOff: s.clip.voicesOff || [] })).filter((tr) => tr.notes.length > 0).length;
    assert.equal(heard, n, id);
    assert.equal(names[s.question.answer[0]], n, `${id}: the answer says ${n}`);
  }
  // which voices stay: clip 1 keeps the melody, clip 2 the melody and the harmony
  const melody = (abc, off) => midi(abc, buildAudioOptions({ voicesOff: off })).map((tr) => tr.notes.length > 0);
  assert.deepEqual(melody(step('m7-l1-s1').clip.abc, step('m7-l1-s1').clip.voicesOff), [true, false, false]);
  assert.deepEqual(melody(step('m7-l1-s2').clip.abc, step('m7-l1-s2').clip.voicesOff), [true, true, false]);
  assert.deepEqual(melody(step('m7-l1-s3').clip.abc, []), [true, true, true]);
  for (const id of Object.keys(answers)) assert.equal(gradeQc({ ...step(id), ...step(id).question }, step(id).question.answer).passed, true);
});

test('7.1 live: removing the Harmony voice passes; muting is only a sound change; plausible wrong edits fail', () => {
  const l = step('m7-l1-s4');
  const live = (t) => gradeLive(liveEngine(l), l, { text: t }).passed;
  const lines = l.abc.split('\n');
  const without = (drop) => lines.filter((x) => !drop.some((d) => x.startsWith(d))).join('\n');
  const noHarmony = without(['V:2 clef', 'G2 E2'].concat([])).split('\n').filter((x) => x !== 'V:2').join('\n');
  assert.equal(live(l.abc), false, 'the starting tune');
  assert.equal(live(noHarmony), true);
  assert.equal(model(noHarmony).voices.filter((v) => v.bars.length).length, 2);
  assert.equal(live(noHarmony + '\n'), true);
  const noMelody = without(['V:1 clef', 'c e g e']).split('\n').filter((x) => x !== 'V:1').join('\n');
  assert.equal(live(noMelody), false, 'the melody removed instead');
  const noBass = without(['V:3 clef', 'C,2 G,2']).split('\n').filter((x) => x !== 'V:3').join('\n');
  assert.equal(live(noBass), false, 'the bass removed instead');
  assert.equal(live(noHarmony.replace('c e g e |', 'c e g c |')), false, 'a melody note changed');
  assert.equal(live(l.abc.replace('G2 E2 | A2 F2 | B2 G2 | E4 |]', 'z4 | z4 | z4 | z4 |]')), false, 'the harmony silenced with rests is still a third voice');
  // only the music lines removed, the header declaration kept: the voice has no music, so it counts as removed
  const onlyBody = without(['G2 E2']).split('\n').filter((x) => x !== 'V:2').join('\n');
  assert.equal(live(onlyBody), true, 'a declared voice with no music is no voice with music');
});

test('7.1 qc: homophony; the key point defines the three textures', () => {
  const q = step('m7-l1-s5');
  assert.equal(gradeQc(q, ['homo']).passed, true);
  for (const w of ['mono', 'poly']) assert.equal(gradeQc(q, [w]).passed, false);
  const text = lessonText('m7-l1');
  for (const w of ['monophony', 'homophony', 'polyphony', 'melody', 'bass line', 'accompaniment']) assert.match(text, new RegExp(w, 'i'));
});

// ---- 7.2 --------------------------------------------------------------------------------------------------------------

test('7.2 example is the plan tune: two voices of two bars, bass clef for voice 2', () => {
  const t = model(examples('m7-l2')[0]);
  assert.deepEqual(t.voices.map((v) => [v.id, v.name, v.clef, v.bars.length]), [['1', 'Melody', 'treble', 2], ['2', 'Bass', 'bass', 2]]);
});

test('7.2 fill: the second voice needs bass, V:2 and a low C; wrong clefs and labels fail', () => {
  const f = step('m7-l2-s1');
  const g = (clef, label, first) => gradeFill(f, { clef, label, first }, { strings }).passed;
  assert.equal(g('bass', 'V:2', 'C,'), true);
  assert.equal(g(' bass ', 'V:2', ' C, '), true);
  assert.equal(g('bass', 'V:  2', 'C,'), false, 'the label is V:2');
  assert.equal(g('treble', 'V:2', 'C,'), false);
  assert.equal(g('bass', 'V:1', 'C,'), false);
  assert.equal(g('bass', '', 'C,'), false);
  assert.equal(g('bass', 'V:2', 'C'), false, 'middle C is not the low C');
  assert.equal(g('bass', 'V:2', 'G,'), false);
  // the filled text is the example tune
  const filled = f.abc.replace('@{clef}', 'bass').replace('@{label}', 'V:2').replace('@{first}', 'C,');
  assert.equal(filled.replace(/\s+/g, ' '), examples('m7-l2')[0].replace(/\s+/g, ' ').replace('V:1 clef=treble name="Melody" V:2 clef=bass name="Bass"', 'V:1 clef=treble name="Melody" V:2 clef=bass name="Bass"'));
});

test('7.2 fix: a missing bar in voice 2; only a fourth bar in voice 2 passes, and the melody cannot lose a bar', () => {
  const f = step('m7-l2-s2');
  const g = (t) => gradeFix(engine, f, t).passed;
  assert.equal(g(f.solution), true);
  assert.equal(g(f.abc), false);
  assert.deepEqual(f.expect, ['BAR_LENGTH']);
  assert.equal(g(f.abc.replace('G, D G, D |]', 'G, D G, D | C,4 |]')), true);
  assert.equal(g(f.abc.replace('G, D G, D |]', 'G, D G, D | G,4 |]')), true, 'any bar of four beats');
  assert.equal(g(f.abc.replace('G, D G, D |]', 'G, D G, D | C, E, G, C |]')), true);
  assert.equal(g(f.abc.replace('c e g e | d c B A | c4 |]', 'c e g e | c4 |]')), false, 'a bar of the melody deleted instead: the bass needs four bars');
  assert.equal(g(f.abc.replace('G, D G, D |]', 'G, D G, D | C,2 |]')), false, 'a half bar');
  assert.equal(g(f.abc.replace('G, D G, D |]', 'G, D G, D | C,8 |]')), false, 'a bar that is too long');
  assert.equal(g(f.abc.replace('G, D G, D |]', 'G, D G, D | z4 |]')), true, 'a rest bar is a bar; the step is about alignment');
  assert.equal(g(f.abc.replace('G, D G, D |]', 'G, D | C,4 |]')), false, 'bar 3 shortened');
});

test('7.2 qc: the missing bar shifts the later bars of that voice one bar early; the claim matches what abcjs plays', () => {
  const q = step('m7-l2-s3');
  assert.deepEqual(q.answer, ['early']);
  assert.equal(gradeQc(q, ['early']).passed, true);
  for (const w of ['wait', 'error']) assert.equal(gradeQc(q, [w]).passed, false);
  const mk = (bass) => `X:1\nM:4/4\nL:1/4\n%%score 1 2\nV:1\nV:2 clef=bass\nK:C\nV:1\nc c c c | d d d d | e e e e | f f f f |]\nV:2\n${bass} |]\n`;
  const ok = audio(mk('C, C, C, C, | D, D, D, D, | E, E, E, E, | F, F, F, F,'));
  const short = audio(mk('C, C, C, C, | E, E, E, E, | F, F, F, F,'));
  const startOf = (tr, pitch) => tr.filter((e) => e.cmd === 'note' && e.pitch === pitch).map((e) => e.start);
  const bar = (n) => n; // a 4/4 bar is one whole note long
  assert.equal(startOf(ok[1], 52)[0], bar(2), 'E, plays in bar 3 when the bar is there');
  assert.equal(startOf(short[1], 52)[0], bar(1), 'E, plays in bar 2 when bar 2 is missing: a bar too early');
  const end = (tr) => Math.max(...tr.filter((e) => e.cmd === 'note').map((e) => e.start + e.duration));
  assert.equal(end(short[1]), bar(3), 'voice 2 stops a bar before the melody');
  assert.equal(end(short[0]), bar(4));
});

test('7.2 qc: brackets in %%score share a staff; the sound is the same either way', () => {
  const q = step('m7-l2-s4');
  assert.equal(gradeQc(q, ['shared']).passed, true);
  for (const w of ['sep', 'swap']) assert.equal(gradeQc(q, [w]).passed, false);
  const base = examples('m7-l2')[0];
  const shared = base.replace('%%score 1 2', '%%score (1 2)');
  assert.equal(engine.check(engine.analyze(shared), [{ name: 'parse.noWarnings' }]).results[0].pass, true);
  assert.deepEqual(audio(shared).map(notesOf), audio(base).map(notesOf));
  const swapped = base.replace('%%score 1 2', '%%score 2 1');
  assert.deepEqual(model(swapped).voices.map((v) => [v.id, v.trackIndex]).sort(), [['1', 1], ['2', 0]], '%%score 2 1 puts the bass first, so its button and track come first');
});

test('7.2 live: add V:2 to a melody; every part of the recipe is needed', () => {
  const l = step('m7-l2-s5');
  const live = (t) => gradeLive(liveEngine(l), l, { text: t }).passed;
  const good = 'X:1\nT:Add a Bass\nM:4/4\nL:1/4\nQ:1/4=90\n%%score 1 2\nV:1 clef=treble name="Melody"\nV:2 clef=bass name="Bass"\nK:C\nV:1\ne d c B | c4 |]\nV:2\nC, G, C, G, | C,4 |]\n';
  assert.equal(live(l.abc), false);
  assert.equal(live(good), true);
  assert.equal(live(good.replace('%%score 1 2\n', '')), false, 'no %%score');
  assert.equal(live(good.replace('C, G, C, G, | C,4 |]', 'C, G, C, G, |]')), false, 'the bass is a bar short');
  assert.equal(live(good.replace('C, G, C, G, | C,4 |]', 'C, G, C, | C,4 |]')), false, 'a short bar in the bass');
  assert.equal(live(good.replace('e d c B', 'e d c c')), false, 'a melody note changed');
  assert.equal(live(good.replace('C, G, C, G, | C,4 |]', "c' d' c' d' | c'4 |]")), false, 'the bass above the melody average');
  assert.equal(live(good.replace('\nV:2\nC,', '\nC,')), false, 'no V:2 label in the body: one voice with music');
  assert.equal(live(good.replace('%%score 1 2', '%%score (1 2)')), true, 'a shared staff is also a two-voice score');
});

// ---- 7.3 --------------------------------------------------------------------------------------------------------------

test('7.3 example: each voice of the Three Instruments tune gets its own program under setUpAudio, in %%score order', () => {
  const abc = examples('m7-l3')[0];
  const t = model(abc);
  const byId = (vs) => vs.map((v) => [v.id, v.trackIndex, v.program, v.programSource]).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  assert.deepEqual(byId(t.voices), [['1', 0, 73, 'voice'], ['2', 1, 48, 'voice'], ['3', 2, 32, 'voice']]);
  assert.deepEqual(programsOf(abc), [[73], [48], [32]]);
  // the app's "default instrument" is only a fallback: it never overrides a voice's own program
  const withDefault = abcjs.parseOnly(abc)[0].setUpAudio(buildAudioOptions({ defaultProgram: 0 })).tracks.map((tr) => tr.filter((e) => e.cmd === 'program').map((e) => e.instrument));
  assert.deepEqual(withDefault, [[73], [48], [32]]);
  // reordering the score reorders the tracks, and each track keeps the program of its own voice
  const reordered = abc.replace('%%score 1 2 3', '%%score 3 1 2');
  assert.deepEqual(byId(model(reordered).voices).map((v) => [v[0], v[1]]), [['1', 1], ['2', 2], ['3', 0]]);
  assert.deepEqual(programsOf(reordered), [[32], [73], [48]]);
  // the numbers are in the bank, and the lesson names the same instruments
  for (const p of [73, 48, 32]) assert.ok(BANK.includes(p));
  assert.match(lessonText('m7-l3'), /flute \(73\), a string ensemble \(48\) and an acoustic bass \(32\)/);
  assert.equal(engine.check(engine.analyze(abc), [{ name: 'midi.programs.distinct', min: 3 }, { name: 'midi.programs.inBank' }]).pass, true);
});

test('7.3 pitfalls pinned: a header program is global, the bracket form does not set a program, an outside number fails the bank', () => {
  const abc = examples('m7-l3')[0];
  const header = abc.replace(/^%%MIDI program \d+\n/gm, '').replace('K:C', '%%MIDI program 73\nK:C');
  assert.equal(new Set(programsOf(header).flat()).size, 1, 'one program for every voice');
  const check = (text, names) => engine.check(engine.analyze(text), names.map((name) => ({ name })));
  assert.equal(check(header, ['midi.programs.distinct']).pass, false);
  const headerEach = abc.replace(/^%%MIDI program \d+\n/gm, '').replace('V:1 clef=treble', '%%MIDI program 73\nV:1 clef=treble').replace('V:2 clef=treble', '%%MIDI program 48\nV:2 clef=treble').replace('V:3 clef=bass', '%%MIDI program 32\nV:3 clef=bass');
  assert.equal(check(headerEach, ['midi.programs.distinct']).pass, false, 'program lines among the header V: lines: the last one wins');
  const bracket = abc.replace(/^(V:\d)\n%%MIDI program (\d+)$/gm, '[$1]%%MIDI program $2');
  assert.equal(check(bracket, ['midi.programs.distinct']).pass, false, 'the bracket form sets no program');
  const outside = abc.replace('%%MIDI program 73', '%%MIDI program 74');
  assert.equal(check(outside, ['midi.programs.inBank']).pass, false);
});

test('7.3 live: both voices start on the flute; one different in-bank program passes, others fail', () => {
  const l = step('m7-l3-s1');
  const live = (t) => gradeLive(liveEngine(l), l, { text: t }).passed;
  assert.equal(live(l.abc), false);
  const withBass = (n) => l.abc.replace(/(V:2\n%%MIDI program )73/, `$1${n}`);
  assert.equal(live(withBass(32)), true);
  assert.equal(live(withBass(42)), true);
  assert.equal(live(withBass(0)), true);
  assert.equal(live(withBass(33)), false, '33 is not one of the 26');
  assert.equal(live(withBass(73)), false);
  assert.equal(live(l.abc.replace(/(V:1\n%%MIDI program )73/, '$140')), true, 'changing the melody instead also makes the voices different');
  assert.equal(live(l.abc.replace(/%%MIDI program 73\n/g, '').replace('K:C', '%%MIDI program 32\nK:C')), false, 'a program in the header is not per voice');
  assert.deepEqual(programsOf(withBass(32)), [[73], [32]]);
});

test('7.3 match and qc: roles and registers', () => {
  const m = step('m7-l3-s2');
  assert.equal(gradePairs(m, m.pairs.map((_, i) => i)).passed, true);
  assert.equal(gradePairs(m, m.pairs.map((_, i) => (i + 1) % m.pairs.length)).passed, false);
  for (const p of m.pairs) {
    const n = Number(/\((\d+)\)/.exec(p.right)[1]);
    assert.ok(BANK.includes(n), p.right);
    assert.equal(instruments.find((i) => i.program === n).name.toLowerCase().replace('acoustic grand ', ''), p.right.replace(/ \(\d+\)/, '').toLowerCase());
  }
  const q = step('m7-l3-s3');
  assert.equal(gradeQc(q, ['low']).passed, true);
  for (const w of ['same', 'high']) assert.equal(gradeQc(q, [w]).passed, false);
});

test('7.3 write: three distinct in-bank programs under the body V: lines; wrong placements fail', () => {
  const s = step('m7-l3-s4');
  const g = (t) => gradeWrite(engine, s, t).passed;
  assert.equal(g(s.solution), true);
  assert.equal(g(s.abc), false, 'the template has no programs');
  const prog = (a, b, c) => s.abc.replace('% the melody\'s instrument goes here', `%%MIDI program ${a}`).replace('% the harmony\'s instrument goes here', `%%MIDI program ${b}`).replace('% the bass\'s instrument goes here', `%%MIDI program ${c}`);
  assert.equal(g(prog(40, 24, 42)), true);
  assert.equal(g(prog(73, 48, 32)), true);
  assert.equal(g(prog(40, 40, 42)), false, 'two voices share a program');
  assert.equal(g(prog(40, 24, 24)), false);
  assert.equal(g(prog(40, 24, 74)), false, '74 is not in the bank');
  assert.equal(g(prog(40, 24, 128)), false, '128 is no program');
  assert.equal(g(s.abc.replace('% the melody\'s instrument goes here', '%%MIDI program 40').replace('% the harmony\'s instrument goes here', '%%MIDI program 24')), false, 'the bass has none');
  // header placement: each voice's number on its V: line in the header; abcjs keeps the last one for every voice
  const header = s.solution.replace(/^%%MIDI program \d+\n/gm, '').replace('V:1 clef=treble', '%%MIDI program 40\nV:1 clef=treble').replace('V:2 clef=treble', '%%MIDI program 24\nV:2 clef=treble').replace('V:3 clef=bass', '%%MIDI program 42\nV:3 clef=bass');
  assert.equal(g(header), false);
  const bracket = s.solution.replace(/^(V:\d)\n%%MIDI program (\d+)$/gm, '[$1]%%MIDI program $2');
  assert.equal(g(bracket), false);
  assert.equal(g(s.solution.replace('%%MIDI program 24', '%%MIDI program 24 ')), true, 'trailing space');
  assert.equal(g(s.solution.replace('V:3 clef=bass name="Bass"\n', '').replace('%%score 1 2 3', '%%score 1 2').replace(/V:3\n%%MIDI program 42\nC,2 G,2 \| F,2 C,2 \| G,2 D,2 \| C,4 \|\]\n?/, '')), false, 'a voice removed');
  assert.deepEqual(s.lockedLines, ['^[^%]', '^%%score']);
});

// ---- 7.4 --------------------------------------------------------------------------------------------------------------

test('7.4 write bass: roots on beat 1, low, four bars, chord symbols kept; rests, wrong roots and a high bass fail', () => {
  const s = step('m7-l4-s1');
  const g = (bass) => gradeWrite(engine, s, s.abc.replace('z4 | z4 | z4 | z4 |]', bass)).passed;
  assert.equal(g('C,2 G,2 | F,2 C,2 | G,2 D,2 | C,4 |]'), true);
  assert.equal(g('C,4 | F,4 | G,4 | C,4 |]'), true, 'one whole note a bar');
  assert.equal(g('C, E, G, E, | F, A, C A, | G, B, D B, | C, E, G, E, |]'), true, 'the root then the chord notes');
  assert.equal(g('C4 | F,4 | G,4 | C,4 |]'), true, 'a root in another octave is still the root');
  assert.equal(g('z4 | z4 | z4 | z4 |]'), false, 'the starting rests');
  assert.equal(g('z C, G, C, | F,4 | G,4 | C,4 |]'), false, 'a rest on beat 1');
  assert.equal(g('C,4 | F,4 | G,4 | D,4 |]'), false, 'bar 4 starts on D');
  assert.equal(g('E,4 | F,4 | G,4 | C,4 |]'), false, 'bar 1 starts on the third, not the root');
  assert.equal(g('C,4 | F,4 | G,4 |]'), false, 'three bars');
  assert.equal(g('C,4 | F,4 | G,4 | C,3 |]'), false, 'a short bar');
  assert.equal(g("c'4 | f'4 | g'4 | c'4 |]"), false, 'the bass above the melody on average');
  assert.equal(gradeWrite(engine, s, s.solution.replace('"F"', '"Dm"')).passed, false, 'a changed chord symbol');
  assert.equal(gradeWrite(engine, s, s.solution.replace(/"[A-G]"/g, '')).passed, false, 'no chord symbols: the roots have nothing to match');
  assert.deepEqual(s.lockedLines, ['^[^z]']);
  assert.equal(engine.check(engine.analyze(examples('m7-l4')[0]), [{ name: 'bass.rootOnBeatOne', voice: '2' }, { name: 'bass.belowMelody', bass: '2', melody: '1' }]).pass, true, 'the key point example');
});

test('7.4 live arpeggio: the written notes pass; block chords, other notes and wrong lengths fail', () => {
  const l = step('m7-l4-s2');
  const live = (t) => gradeLive(liveEngine(l), l, { text: t }).passed;
  const arp = l.abc.replace('[C,E,G,]4 | [F,A,C]4 | [G,B,D]4 | [C,E,G,]4 |]', 'C, E, G, E, | F, A, C A, | G, B, D B, | C, E, G, E, |]');
  assert.equal(live(l.abc), false);
  assert.equal(live(arp), true);
  assert.equal(live(arp.replace('C, E, G, E, |]', 'C, E, G, C |]')), false, 'the last note changed');
  assert.equal(live(arp.replace('F, A, C A,', 'F, A, C C')), false);
  assert.equal(live(arp.replace('C, E, G, E, | F', 'C, E, G, | F')), false, 'a note missing');
  assert.equal(live(arp.replace('C, E, G, E, | F', 'C, E, G, E,2 | F')), false, 'a bar too long');
  assert.equal(live(arp.replace('C, E, G, E, | F', 'C, E, G, E, E, | F')), false, 'a bar too long with an extra note');
  const chords = abcTexts('m7-l4').find((t) => t.includes('Arpeggio'));
  assert.ok(chords);
  const t = model(arp);
  assert.equal(t.voices[1].bars.every((b) => b.events.length === 4 && b.events.every((e) => e.pitches.length === 1)), true, 'four single notes in every bar');
});

test('7.4 listen: bars 3 and 4 have the clash; the harmony sits a third above in bars 1 and 2 and a second above in bars 3 and 4', () => {
  const s = step('m7-l4-s3');
  assert.equal(gradeQc({ ...s, ...s.question }, ['second']).passed, true);
  assert.equal(gradeQc({ ...s, ...s.question }, ['first']).passed, false);
  const t = model(s.clip.abc);
  const [m, h] = t.voices.map((v) => v.bars.map((b) => b.events.map((e) => e.pitches[0])));
  const letters = 'CDEFGAB';
  const step_ = (p) => p.octave * 7 + letters.indexOf(p.letter);
  const gaps = m.map((bar, i) => bar.map((p, j) => step_(h[i][j]) - step_(p)));
  assert.deepEqual(gaps, [[2, 2, 2, 2], [2, 2, 2, 2], [1, 1, 1, 1], [1, 1, 1, 1]]);
  assert.match(s.audioAlt, /E G B G, then F A C A/);
  assert.match(s.audioAlt, /D F A F, then E G B G/);
});

test('7.4 write thirds: letters two above the melody; copies, seconds, rests and wrong lengths fail', () => {
  const s = step('m7-l4-s4');
  const g = (h) => gradeWrite(engine, s, s.abc.replace('z4 | z4 | z4 | z4 |]', h)).passed;
  assert.equal(g('e f g e | f g a f | g a b g | e4 |]'), true);
  assert.equal(g('e4 | f4 | g4 | e4 |]'), true, 'thirds above the first note of each bar: a sustained harmony');
  assert.equal(g('A, B, C A, | B, C D B, | C D E C | A,4 |]'), false, 'thirds below the melody (a sixth below) are not above it');
  assert.equal(g('a b c\' a | b c\' d\' b | c\' d\' e\' c\' | a4 |]'), true, 'a sixth above counts too (the letters step 5)');
  assert.equal(g('c d e c | d e f d | e f g e | c4 |]'), false, 'a copy of the melody');
  assert.equal(g('d e f d | e f g e | f g a f | d4 |]'), false, 'a second above');
  assert.equal(g('g a b g | a b c\' a | b c\' d\' b | g4 |]'), false, 'fifths');
  assert.equal(g('z4 | z4 | z4 | z4 |]'), false, 'rests only');
  assert.equal(g('e f g e | f g a f | g a b g |]'), false, 'three bars');
  assert.equal(g('e f g e | f g a f | g a b g | e3 |]'), false, 'a short last bar');
  assert.equal(g('e f g e | z4 | z4 | z4 |]'), false, 'one bar of thirds and three rests of silence: every bar needs notes');
  assert.equal(g('e f g e | f g a f | e f g e | e4 |]'), false, 'bar 3 is the same notes as bar 1, no longer thirds of the melody');
  assert.equal(g('e f g e | f g a f | g a b g | e4 |]'.replace('e4', 'f4')), true, 'one wrong note in sixteen is within the 80%');
  assert.deepEqual(s.lockedLines, ['^[^z]']);
});

// ---- 7.5 --------------------------------------------------------------------------------------------------------------

test('7.5 drums: the groove maps to 36, 38 and 42 on the drum program, and the kick, snare and hi-hat fall on the beats the text says', () => {
  const abc = examples('m7-l5')[0];
  const t = model(abc);
  const drums = t.voices.find((v) => v.percussion);
  assert.deepEqual([drums.id, drums.channel, drums.drummap], ['2', 10, { C: 36, c: 38, '^g': 42 }]);
  const tracks = audio(abc);
  const drum = tracks[drums.trackIndex];
  assert.deepEqual(drum.filter((e) => e.cmd === 'program').map((e) => e.instrument), [128], 'the percussion program');
  const hits = drum.filter((e) => e.cmd === 'note');
  assert.deepEqual([...new Set(hits.map((h) => h.pitch))].sort((a, b) => a - b), [36, 38, 42]);
  const at = (p) => hits.filter((h) => h.pitch === p).map((h) => h.start * 4);
  assert.deepEqual(at(36), [0, 2, 4, 6], 'kick on beats 1 and 3 of both bars (in beats from the start)');
  assert.deepEqual(at(38), [1, 3, 5, 7], 'snare on beats 2 and 4');
  assert.deepEqual(at(42), [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5], 'hi-hat on every eighth');
  assert.deepEqual(programsOf(abc)[0], [0], 'the Keys voice stays a piano');
  // the notes the key point says: the setup lines and the drum notes
  assert.equal(engine.check(engine.analyze(abc), [{ name: 'prescan.clean', codes: ['PERC_NEEDS_K_CLEF'] }, { name: 'notes.onlyMappedDrums' }, { name: 'midi.programs.inBank' }]).pass, true, 'the drum kit has no program in the bank list and does not trip the check');
});

test('7.5 lint: PERC_NEEDS_K_CLEF is absent in every valid drum text and present in the seeded defect, which is declared with expect', () => {
  let drumTexts = 0;
  for (const abc of abcTexts('m7-l5')) {
    if (!/clef=perc/.test(abc)) continue;
    const codes = prescan(abc).issues.map((i) => i.code);
    if (abc === step('m7-l5-s3').abc) { assert.ok(codes.includes('PERC_NEEDS_K_CLEF')); continue; }
    if (/^V:2\n%%MIDI channel 10/m.test(abc)) continue; // the write step's starting text keeps the line; checked below
    drumTexts++;
    assert.ok(!codes.includes('PERC_NEEDS_K_CLEF'), abc);
  }
  assert.ok(drumTexts >= 6);
  const f = step('m7-l5-s3');
  assert.deepEqual(f.expect, ['PERC_NEEDS_K_CLEF']);
  assert.deepEqual(prescan(f.abc).issues.map((i) => i.code), ['PERC_NEEDS_K_CLEF']);
  assert.deepEqual(prescan(f.solution).issues.map((i) => i.code), []);
  assert.equal(built.problems.some((p) => /PERC_NEEDS_K_CLEF/.test(p.message)), false);
});

test('7.5 listen and fill: the snare is the backbeat; the filled letter is the snare', () => {
  const s = step('m7-l5-s1');
  assert.equal(gradeQc({ ...s, ...s.question }, ['snare']).passed, true);
  for (const w of ['kick', 'hat']) assert.equal(gradeQc({ ...s, ...s.question }, [w]).passed, false);
  const drumsOnly = midi(s.clip.abc, buildAudioOptions({ voicesOff: s.clip.voicesOff }));
  assert.deepEqual(drumsOnly.map((tr) => tr.notes.length > 0), [false, true], 'voicesOff [0] mutes the Keys and leaves the drums');
  const f = step('m7-l5-s2');
  const g = (a, b) => gradeFill(f, { s1: a, s2: b }, { strings }).passed;
  assert.equal(g('c', 'c'), true);
  assert.equal(g(' c ', 'c'), true);
  for (const [a, b] of [['C', 'c'], ['c', 'C'], ['g', 'c'], ['', 'c'], ['d', 'd'], ['^g', 'c']]) assert.equal(g(a, b), false, `${a}|${b}`);
  const filled = f.abc.replace('@{s1}', 'c').replace('@{s2}', 'c');
  assert.equal(filled.replace(/\s+/g, ' ').trim().endsWith('[C^g] ^g [c^g] ^g [C^g] ^g [c^g] ^g | [C^g] ^g [c^g] ^g [C^g] ^g [c^g] ^g |]'), true, 'the filled groove is the key point groove');
});

test('7.5 fix: only the missing K:clef=perc line is the defect; other drum fixes do not pass', () => {
  const f = step('m7-l5-s3');
  const g = (t) => gradeFix(engine, f, t).passed;
  assert.equal(g(f.solution), true);
  assert.equal(g(f.abc), false);
  assert.equal(g(f.abc.replace('V:2\n%%MIDI channel 10', 'V:2\nK:clef=perc\n%%MIDI channel 10')), true);
  assert.equal(g(f.abc.replace('V:2\n%%MIDI channel 10', '%%MIDI channel 10\nV:2')), false, 'the channel line moved is no fix');
  assert.equal(g(f.abc.replace('V:2\n%%MIDI channel 10', 'V:2\n%%MIDI channel 10\nK:clef=perc')), true, 'the K: line after the channel line also sets the clef before the notes');
  assert.equal(g(f.abc.replace('V:2 clef=perc name="Drums"', 'V:2 clef=treble name="Drums"')), false, 'turning the drums into a melodic voice is no fix: the notes are no longer mapped');
  assert.equal(g(f.abc.replace('K:C\n', 'K:C clef=perc\n')), false, 'the clef set in the tune header does not reach the voice');
});

test('7.5 live: bar 2 must differ from bar 1, with mapped letters and full bars', () => {
  const l = step('m7-l5-s4');
  const live = (t) => gradeLive(liveEngine(l), l, { text: t }).passed;
  const bar2 = '[C^g] ^g [c^g] ^g [C^g] ^g [c^g] ^g |]';
  const changed = (b) => l.abc.replace(`| ${bar2}`, `| ${b}`);
  assert.equal(live(l.abc), false);
  assert.equal(live(changed('[C^g] ^g [c^g] ^g [C^g] ^g [C^g] ^g |]')), true);
  assert.equal(live(changed('[C^g] ^g [C^g] ^g [C^g] ^g [c^g] ^g |]')), true);
  assert.equal(live(changed('[C^g] ^g [c^g] z [C^g] ^g [c^g] ^g |]')), true, 'a hi-hat replaced by a rest, as the prompt suggests');
  assert.equal(live(changed('[C^g] ^g [c^g] ^g [C^g] ^g [c^g] ^g |]')), false, 'unchanged');
  assert.equal(live(changed('[C^g] ^g [c^g] ^g [C^g] ^g [c^g] ^g ^g |]')), false, 'nine eighths');
  assert.equal(live(changed('[C^g] ^g [c^g] ^g [C^g] ^g [c^g] d |]')), false, 'the letter d is not mapped');
  assert.equal(live(changed('[C^g] ^g [c^g] ^g [C^g] ^g [c^g] |]')), false, 'seven eighths');
  assert.equal(live(l.abc.replace('K:clef=perc\n', '')), false, 'the clef line removed: the drum map is ignored');
});

test('7.5 write: two bars of mapped letters; rests, unmapped letters and wrong lengths fail', () => {
  const s = step('m7-l5-s5');
  const g = (d) => gradeWrite(engine, s, s.abc.replace('z8 | z8 |]', d)).passed;
  assert.equal(g('[C^g] ^g [c^g] ^g [C^g] ^g [c^g] ^g | [C^g] ^g [c^g] ^g [C^g] ^g [c^g] ^g |]'), true);
  assert.equal(g('C4 c4 | C4 c4 |]'), true, 'a kick and a snare only');
  assert.equal(g('C8 | c8 |]'), true, 'the rubric does not judge taste');
  assert.equal(g('z8 | z8 |]'), false, 'rests only');
  assert.equal(g('^g ^g ^g ^g ^g ^g ^g ^g | ^g ^g ^g ^g ^g ^g ^g d |]'), false, 'd has no drum');
  assert.equal(g('C8 | e8 |]'), false, 'e has no drum');
  assert.equal(g('C8 |]'), false, 'one bar');
  assert.equal(g('C8 | C8 | C8 |]'), false, 'three bars');
  assert.equal(g('C8 | C7 |]'), false, 'a short bar');
  assert.equal(g('C8 | C16 |]'), false, 'a long bar');
  assert.equal(gradeWrite(engine, s, s.solution.replace('K:clef=perc\n', '')).passed, false, 'the clef line removed');
  assert.deepEqual(s.lockedLines, ['^[^z]']);
});

// ---- checkpoint -------------------------------------------------------------------------------------------------------

test('checkpoint 7: one write step, all-or-nothing; the checkpoint score is the step', () => {
  const cp = steps('m7-cp');
  assert.deepEqual(cp.map((s) => [s.type, s.points]), [['write', 1]]);
  assert.equal(cp[0].passAt, undefined, 'all-or-nothing on purpose');
  assert.equal(checkpointScore([{ weight: 1, passed: true }]).passed, true);
  assert.equal(checkpointScore([{ weight: 1, passed: false }]).passed, false);
  const names = cp[0].rubric.map((r) => r.check);
  for (const n of ['score.directive', 'voices.count', 'midi.programs.distinct', 'midi.programs.inBank', 'voices.aligned', 'bass.belowMelody']) assert.ok(names.includes(n), n);
});

test('checkpoint 7 write: the solution passes; each missing part and degenerate answer fails', () => {
  const s = step('m7-cp-s1');
  const g = (t) => gradeWrite(engine, s, t);
  const sol = s.solution;
  assert.equal(g(sol).passed, true);
  assert.equal(g(s.abc).passed, false);
  const f = (t) => g(t).passed;
  assert.equal(f(sol.replace('%%score 1 2 3\n', '')), false, 'no %%score');
  assert.equal(f(sol.replace('%%score 1 2 3', '%%score 1 2')), false, '%%score misses voice 3');
  assert.equal(f(sol.replace('%%score 1 2 3', '%%score (1 2) 3')), true, 'grouping is not forbidden');
  assert.equal(f(sol.replace(/V:3[^\n]*\n%%MIDI program 89\n\[CEG\]4 \| \[FAc\]4 \| \[GBd\]4 \| \[CEG\]4 \|\]\n?/, '').replace('%%score 1 2 3', '%%score 1 2').replace('V:3 clef=treble name="Pad"\n', '')), false, 'two voices');
  assert.equal(f(sol.replace('%%MIDI program 89', '%%MIDI program 71')), false, 'the pad and the melody share a program');
  assert.equal(f(sol.replace('%%MIDI program 89\n', '')), false, 'a program missing');
  assert.equal(f(sol.replace('%%MIDI program 89', '%%MIDI program 90')), false, '90 is not in the bank');
  assert.equal(f(sol.replace('%%MIDI program 71', '%%MIDI program 24')), true, 'any other bank program');
  const headerProgram = sol.replace(/^%%MIDI program \d+\n/gm, '').replace('K:C', '%%MIDI program 71\nK:C');
  assert.equal(f(headerProgram), false, 'one header program for every voice');
  const bracket = sol.replace(/^(V:\d)\n%%MIDI program (\d+)$/gm, '[$1]%%MIDI program $2');
  assert.equal(f(bracket), false, 'the bracket form sets no program');
  assert.equal(f(sol.replace('C,2 G,2 | F,2 C,2 | G,2 D,2 | C,4 |]', 'C,2 G,2 | F,2 C,2 | G,2 D,2 |]')), false, 'the bass has three bars');
  assert.equal(f(sol.replace('[CEG]4 | [FAc]4 | [GBd]4 | [CEG]4 |]', '[CEG]4 | [FAc]4 | [GBd]4 | [CEG]2 |]')), false, 'a short bar in the pad');
  assert.equal(f(sol.replace('C,2 G,2 | F,2 C,2 | G,2 D,2 | C,4 |]', 'c2 g2 | f2 c2 | g2 d2 | c4 |]')), false, 'the bass above the melody average');
  assert.equal(f(sol.replace('C,2 G,2 | F,2 C,2 | G,2 D,2 | C,4 |]', 'z4 | z4 | z4 | z4 |]')), false, 'a rest-only bass');
  assert.equal(f(sol.replace('[CEG]4 | [FAc]4 | [GBd]4 | [CEG]4 |]', 'z4 | z4 | z4 | z4 |]')), false, 'a rest-only pad');
  assert.equal(f(sol.replace('e g e c | f a f c | g b g d | c4 |]', 'z4 | z4 | z4 | z4 |]')), false, 'a rest-only melody');
  assert.equal(f(sol.replace('[CEG]4 | [FAc]4 | [GBd]4 | [CEG]4 |]', 'e g e c | f a f c | g b g d | c4 |]')), false, 'the pad copies the melody at the same pitch');
  assert.equal(f(sol.replace('[CEG]4 | [FAc]4 | [GBd]4 | [CEG]4 |]', 'C,2 G,2 | F,2 C,2 | G,2 D,2 | C,4 |]')), false, 'the pad copies the bass');
  assert.equal(f(sol.replace('V:3 clef=treble name="Pad"', 'V:3 clef=treble name="Pad"\nV:4 clef=treble name="Extra"')), false, 'abcjs warns about a V: id that %%score does not name');
  const four = sol.replace(/\]\n?$/, ']\n') + 'V:4\n%%MIDI program 40\nc4 | c4 | c4 | c4 |]\n';
  assert.equal(f(four.replace('V:3 clef=treble name="Pad"', 'V:3 clef=treble name="Pad"\nV:4 clef=treble name="Extra"')), false, 'four voices');
  assert.equal(f(sol.replace('Q:1/4=90', 'Q:1/4=90\n')), false, 'a blank line inside the tune ends it');
  assert.ok(g(s.abc).items.some((i) => !i.ok), 'the start fails with named items');
});

test('the checkpoint prompt promises what the rubric grades', () => {
  const s = step('m7-cp-s1');
  const text = s.prompt;
  assert.match(text, /treble clef/);
  assert.match(text, /lower than the melody and higher than the bass/);
  assert.match(text, /%%score 1 2 3/);
  assert.match(text, /different instrument/);
  const labels = s.rubric.map((r) => r.label).join(' | ');
  assert.match(labels, /bass is lower than the melody/i);
  assert.match(labels, /pad is lower than the melody/i);
  assert.match(labels, /bass is lower than the pad/i);
  assert.doesNotMatch(text, /drum/i);
});

// ---- the whole module -------------------------------------------------------------------------------------------------

test('no lesson sets an instrument globally; every program is one of the 26; no multi-voice tune puts a program in the header', () => {
  for (const id of IDS) {
    for (const s of steps(id)) {
      assert.equal(s.instrument, undefined, `${s.id}: no global instrument`);
      assert.equal(s.stores, undefined, `${s.id}: no stored preference`);
      for (const f of ['prompt', 'task']) assert.doesNotMatch(String(s[f] || ''), /\{\{instrument\}\}/, `${s.id}: ${f}`);
    }
    for (const abc of abcTexts(id)) {
      for (const m of abc.matchAll(/^%%MIDI program (\d+)/gm)) assert.ok(BANK.includes(Number(m[1])), `${id}: program ${m[1]} is not in the bank`);
      const t = model(abc);
      const melodic = t.voices.filter((v) => v.bars.length && !v.percussion);
      if (melodic.length > 1) assert.ok(melodic.every((v) => v.programSource !== 'tune'), `${id}: a header program in a multi-voice tune\n${abc}`);
      assert.doesNotMatch(abc, /\[V:\d\]%%MIDI/, `${id}: the bracket form sets no program`);
    }
  }
  // the lint reports no MIDI warning either
  assert.equal(built.problems.filter((p) => /MIDI/.test(p.code || '')).length, 0);
});

test('every ABC of module 7 has the same bars in every voice, with the voices declared and the first voice used', () => {
  for (const id of IDS) {
    for (const abc of abcTexts(id)) {
      const t = model(abc);
      const voices = t.voices.filter((v) => v.bars.length);
      if (voices.length < 2) continue;
      const lens = voices.map((v) => v.bars.length);
      // the starting texts of fix and write steps may be incomplete on purpose; the rest must be aligned
      const starts = steps(id).filter((s) => ['fix', 'write'].includes(s.type)).map((s) => s.abc);
      if (starts.includes(abc)) continue;
      assert.equal(new Set(lens).size, 1, `${id}: voices have ${lens.join('/')} bars\n${abc}`);
      for (const v of voices) {
        for (let i = 0; i < v.bars.length; i++) assert.equal(`${v.bars[i].duration.n}/${v.bars[i].duration.d}`, `${voices[0].bars[i].duration.n}/${voices[0].bars[i].duration.d}`, `${id}: bar ${i + 1} of voice ${v.id}`);
      }
    }
  }
});

test('the three-voice register order holds in the lesson tunes: the bass is the lowest voice and the melody the highest', () => {
  const avg = (v) => { const p = v.bars.flatMap((b) => b.events.flatMap((e) => e.pitches.map((x) => x.midi))); return p.reduce((a, b) => a + b, 0) / p.length; };
  for (const abc of [examples('m7-l1')[0], examples('m7-l3')[0], step('m7-l1-s1').clip.abc, step('m7-l3-s4').abc]) {
    const [m, h, b] = model(abc).voices.map(avg);
    assert.ok(m > h && h > b, `melody ${m} > harmony ${h} > bass ${b}`);
  }
});

test('the cheat sheet lists exactly the bank programs, the drum lines and the %%score forms', () => {
  const sheet = built.outputs.get('cheatsheets/m07.html');
  const table = sheet.split('Use only these 26')[0];
  const listed = [...table.matchAll(/<td>(\d+)<\/td>\s*<td>([^<]+)<\/td>/g)].map((m) => [Number(m[1]), m[2]]);
  const rowsLeft = listed.map(([n]) => n).sort((a, b) => a - b);
  assert.deepEqual(rowsLeft, [...BANK].sort((a, b) => a - b), 'all 26 programs, none else');
  for (const [n, name] of listed) assert.equal(instruments.find((i) => i.program === n).name, name);
  for (const s of ['%%score 1 2', '%%score (1 2)', 'K:clef=perc', '%%MIDI channel 10', '%%MIDI drummap C 36', '%%MIDI drummap c 38', '%%MIDI drummap ^g 42']) assert.ok(sheet.includes(s), s);
  assert.match(sheet, /never write it in the header|Never write it in the header/i);
});

test('module 7 glossary terms are defined', () => {
  const ids = new Set(JSON.parse(built.outputs.get('glossary.json')).terms.map((x) => x.id));
  for (const id of ['voice', 'melody', 'bass-line', 'accompaniment', 'texture', 'monophony', 'homophony', 'polyphony', 'arpeggio', 'register', 'parallel-thirds', 'general-midi', 'program-number', 'percussion', 'drum-map', 'backbeat']) assert.ok(ids.has(id), id);
  for (const id of IDS) for (const g of lesson(id).glossary || []) assert.ok(ids.has(g), `${id}: ${g}`);
});
