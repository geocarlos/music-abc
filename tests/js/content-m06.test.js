// Module 6 content (task 37): repeats and endings, slurs and decorations, triplets and syncopation, lyrics, phrase and form,
// and checkpoint 6. Every decoration in a playable example is audible (checked against what abcjs really plays) or called
// visual-only in the text, ties and slurs are told apart, triplet bars add up in real playing time, lyric slots are counted
// with _ and *, the 16-bar template accepts its solution and rejects the start, and the checkpoint arithmetic is deliberate.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compileContent, readSource } from '../../tools/lib/compile.mjs';
import { loadAbcjs } from './helpers/load-abcjs.js';
import { createEngine } from '../../src/music_abc/assets/js/validators/index.js';
import { gradeWrite, gradeFix, gradeLive, gradeFill } from '../../src/music_abc/assets/js/validators/grade-edit.js';
import { gradeQc, gradePairs, gradeOrder } from '../../src/music_abc/assets/js/validators/grade-choice.js';
import { buildGrid } from '../../src/music_abc/assets/js/validators/rhythm.js';
import { checkpointScore } from '../../src/music_abc/assets/js/validators/progress-rules.js';
import { prescan } from '../../src/music_abc/assets/js/validators/prescan.js';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const strings = JSON.parse(fs.readFileSync(path.join(repo, 'src', 'music_abc', 'assets', 'strings', 'en.json'), 'utf8'));
const abcjs = loadAbcjs();
const engine = createEngine(abcjs, { strings });
const instruments = JSON.parse(fs.readFileSync(path.join(repo, 'src', 'music_abc', 'assets', 'instruments.json'), 'utf8'));
const built = compileContent(readSource(path.join(repo, 'content')), { instruments });
const IDS = ['m6-l1', 'm6-l2', 'm6-l3', 'm6-l4', 'm6-l5', 'm6-cp'];
const lesson = (id) => JSON.parse(built.outputs.get(`lessons/${id}.json`));
const steps = (id) => lesson(id).blocks.filter((b) => b.kind === 'exercise').map((b) => b.spec);
const step = (id) => steps(id.replace(/-s\d+$/, '')).find((s) => s.id === id);
const examples = (id) => lesson(id).blocks.filter((b) => b.kind === 'example').map((b) => b.abc);
const liveEngine = (spec) => createEngine(abcjs, { strings, settings: { instruments, original: spec.abc } });
const plain = (html) => html.replace(/<[^>]*>/g, ' ').replace(/&quot;/g, '"').replace(/\s+/g, ' ');
const lessonText = (id) => plain(lesson(id).blocks.filter((b) => b.kind === 'text').map((b) => b.html).join(' '));
const head = (m = '4/4', l = '1/4', k = 'C') => `X:1\nT:t\nM:${m}\nL:${l}\nK:${k}\n`;

// what the player really does: the flattened note list of each track
const sounding = (abc) => abcjs.parseOnly(abc)[0].setUpAudio({}).tracks
  .map((tr) => tr.filter((e) => e.cmd === 'note').map((e) => ({ pitch: e.pitch, start: e.start, duration: e.duration, volume: e.volume, gap: e.gap })));
const playKey = (abc) => JSON.stringify(sounding(abc));
const pitches = (abc) => sounding(abc)[0].map((n) => n.pitch);
const endOf = (abc) => Math.max(...sounding(abc)[0].map((n) => n.start + n.duration));
const lyricOf = (abc) => engine.analyze(abc).model.tunes[0].voices[0].lyrics;

// decorations that change what abcjs 6.7.2 plays (the pairs crescendo( / crescendo) and diminuendo( / diminuendo) act together)
const AUDIBLE = ['pp', 'p', 'mp', 'mf', 'f', 'ff', 'crescendo(', 'crescendo)', 'diminuendo(', 'diminuendo)', 'accent', 'tenuto', 'trill', 'mordent', 'lowermordent', 'uppermordent', 'pralltriller', 'turn', 'roll'];
const VISUAL_ONLY = ['fermata'];

// every ABC text of a lesson that can be played: examples, clips, starting texts, solutions, filled templates, fallbacks
function abcTexts(id) {
  const out = [...examples(id)];
  for (const s of steps(id)) {
    for (const t of [s.abc, s.solution, s.clip && s.clip.abc, s.targetAbc]) if (typeof t === 'string') out.push(t);
    for (const f of (s.fallbackOptions || [])) out.push(f.abc);
    if (s.type === 'fill') {
      const vals = Object.fromEntries(Object.entries(s.blanks).map(([k, b]) => [k, b.accept[0]]));
      out.push(s.abc.replace(/@\{([^}]*)\}/g, (_, k) => vals[k]));
    }
  }
  return out;
}

test('module 6 compiles with five required lessons and a checkpoint', () => {
  assert.deepEqual(built.problems.filter((p) => p.severity === 'error'), []);
  for (const id of IDS) assert.ok(built.outputs.has(`lessons/${id}.json`), id);
  const m6 = built.manifest.modules.find((m) => m.id === 'm6');
  assert.deepEqual(m6.lessons.map((l) => l.id), ['m6-l1', 'm6-l2', 'm6-l3', 'm6-l4', 'm6-l5']);
  assert.deepEqual(m6.lessons.map((l) => !!l.optional), [false, false, false, false, false]);
  assert.equal(m6.checkpoint.id, 'm6-cp');
});

test('every step that needs sound has audioAlt', () => {
  const all = IDS.flatMap(steps);
  const needs = all.filter((s) => ['listen', 'ear', 'rhythm'].includes(s.type) || (s.type === 'order' && s.playback));
  assert.deepEqual(needs.map((s) => s.id), ['m6-l1-s2', 'm6-l3-s1', 'm6-l3-s4', 'm6-l5-s1']);
  for (const s of needs) assert.ok(s.audioAlt && s.audioAlt.length > 40, s.id);
});

// ---- decorations -----------------------------------------------------------------------------------------------

test('the audible and visual-only lists are what abcjs plays: each audible mark changes the sound, the others do not', () => {
  const base = playKey(`${head()}C D E F |]\n`);
  const changes = (body) => playKey(`${head()}${body}\n`) !== base;
  // !f! is the player's normal volume, so it is heard only after a softer mark such as !p!
  for (const d of AUDIBLE.filter((x) => !x.endsWith(')') && x !== 'f')) assert.equal(changes(`!${d}!C D E F |]`), true, `!${d}! should change the sound`);
  assert.equal(changes('!f!C D E F |]'), false, '!f! alone is the default volume');
  assert.notEqual(playKey(`${head()}!p!C D !f!E F |]\n`), playKey(`${head()}!p!C D E F |]\n`), '!f! after !p! is louder');
  // the end marks only mean something after their start mark
  assert.equal(changes('!crescendo)!C D E F |]'), false);
  assert.notEqual(playKey(`${head()}!crescendo(!C D !crescendo)!E F |]\n`), playKey(`${head()}!crescendo(!C D E F |]\n`), 'the end mark stops the rise');
  assert.equal(changes('.C D E F |]'), true, 'a dot is staccato');
  assert.equal(changes('{g}C D E F |]'), true, 'a grace note');
  for (const d of [...VISUAL_ONLY, 'staccato']) assert.equal(changes(`!${d}!C D E F |]`), false, `!${d}! does not change the sound`);
  for (const d of ['H', '~']) assert.equal(changes(`${d}C D E F |]`), false, `${d} does not change the sound`);
});

test('every decoration in a playable example is audible or called visual-only in the text; the cheat sheet lists the same', () => {
  const seen = new Map();
  for (const id of IDS) {
    for (const abc of abcTexts(id)) {
      for (const m of abc.matchAll(/!([^!\s]+)!/g)) seen.set(m[1], [...(seen.get(m[1]) || []), id]);
      assert.doesNotMatch(abc, /!staccato!/, `${id}: abcjs drops !staccato!, write a dot`);
      assert.doesNotMatch(abc.replace(/"[^"]*"/g, ''), /(^|[\s|])[H~](?=[A-Ga-g])/m, `${id}: the shortcut marks H and ~ are visual-only`);
    }
  }
  for (const [name, ids] of seen) {
    if (AUDIBLE.includes(name)) continue;
    assert.ok(VISUAL_ONLY.includes(name), `${name} is neither audible nor listed as visual-only (${ids.join(', ')})`);
    for (const id of new Set(ids)) {
      const text = lessonText(id);
      assert.match(text, new RegExp(name), id);
      assert.match(text, /only drawn|drawn, not played|draws the sign/, `${id}: the text must say that ${name} is only drawn`);
    }
  }
  assert.ok(seen.has('fermata') && seen.has('p') && seen.has('f'), 'the lesson shows dynamics and the fermata');
  const sheet = built.outputs.get('cheatsheets/m06.html');
  const [audibleHtml, drawnHtml] = sheet.split(/These are only drawn/);
  assert.ok(drawnHtml, 'the cheat sheet has a drawn-only section');
  const named = (html) => [...html.matchAll(/!([a-z()]+)!/g)].map((m) => m[1]);
  const audibleNames = named(audibleHtml).filter((n) => n !== 'staccato'); // the sheet names !staccato! only to forbid it
  assert.match(audibleHtml, /never[^<]*<code>!staccato!<\/code>/);
  for (const n of audibleNames) assert.ok(AUDIBLE.includes(n), `${n} on the cheat sheet is not audible`);
  for (const n of ['pp', 'p', 'mp', 'mf', 'f', 'ff', 'crescendo(', 'crescendo)', 'accent', 'tenuto', 'trill', 'mordent', 'turn', 'roll']) assert.ok(audibleNames.includes(n), `${n} is on the cheat sheet`);
  assert.deepEqual(named(drawnHtml).filter((n) => n !== 'fermata'), [], 'only the fermata and the roll sign ~ are listed as drawn');
  assert.match(drawnHtml, /~/);
});

// ---- 6.1 -------------------------------------------------------------------------------------------------------

test('6.1 fix: the repeat must close after bar 2; opening only, closing elsewhere or deleting the sign fails', () => {
  const f = step('m6-l1-s1');
  const g = (t) => gradeFix(engine, f, t).passed;
  assert.equal(g(f.solution), true);
  assert.equal(g(f.abc), false);
  assert.deepEqual(prescan(f.abc).issues.map((i) => i.code), ['REPEAT_UNBALANCED']);
  assert.equal(g(f.abc.replace('B c |', 'B c :|')), true);
  assert.equal(g(f.abc.replace('|: C', 'C')), false, 'the opening sign deleted: no repeat left');
  assert.equal(g(f.abc.replace('c4 |]', 'c4 :|')), false, 'closed after bar 4: bars 3 and 4 repeat too');
  assert.equal(g(f.abc.replace('B c |', 'B c :|').replace('G A B', 'G A c')), false, 'a changed note');
});

test('6.1 order: the answer is exactly what the player plays, bar for bar', () => {
  const o = step('m6-l1-s2');
  const [bar1, bar2, first, second] = [[67, 71, 74, 71], [72, 69, 66], [67, 71, 74, 79], [67, 69, 71]];
  assert.deepEqual(pitches(o.abc), [...bar1, ...bar2, ...first, ...bar1, ...bar2, ...second]);
  const text = Object.fromEntries(o.items.map((i) => [i.id, i.text]));
  assert.deepEqual(o.answer.map((id) => text[id]), ['Bar 1, first time', 'Bar 2, first time', 'First ending', 'Bar 1, second time', 'Bar 2, second time', 'Second ending']);
  assert.equal(gradeOrder(o, o.answer).passed, true);
  assert.equal(gradeOrder(o, ['a1', 'b1', 'e2', 'a2', 'b2', 'e1']).passed, false, 'endings swapped');
  assert.equal(gradeOrder(o, ['a1', 'b1', 'e1', 'e2', 'a2', 'b2']).passed, false, 'the second ending right after the first');
  // the first example: bars 1 and 2 twice, then bars 3 and 4
  assert.equal(pitches(examples('m6-l1')[0]).length, 4 + 4 + 4 + 4 + 4 + 1, 'twelve notes of the repeat, then bar 3 and the long c');
});

test('6.1 fill and live: endings are [1 and [2 (or the short forms); the live step needs four repeat signs and the notes unchanged', () => {
  const f = step('m6-l1-s3');
  const ok = (a, b) => gradeFill(f, { first: a, second: b }, { strings }).passed;
  assert.equal(ok('[1', '[2'), true);
  assert.equal(ok('1', '2'), true);
  assert.equal(ok(' [1 ', '[2'), true);
  for (const [a, b] of [['[2', '[1'], ['[1', '[1'], ['[1', ''], ['', '[2'], ['[3', '[2'], ['1', '[3']]) assert.equal(ok(a, b), false, `${a} ${b}`);
  const filled = (a, b) => f.abc.replace('@{first}', a).replace('@{second}', b);
  assert.equal(playKey(filled('[1', '[2')), playKey(filled('1', '2')), 'both forms play the same');
  const l = step('m6-l1-s4');
  const live = (t) => gradeLive(liveEngine(l), l, { text: t }).passed;
  const AABB = l.abc.replace('C D E F | G2 E2 ||', '|: C D E F | G2 E2 :|').replace('G A B c | c4 |]', '|: G A B c | c4 :|');
  assert.equal(live(AABB), true);
  assert.equal(live(l.abc), false);
  assert.equal(live(l.abc.replace('C D E F | G2 E2 ||', '|: C D E F | G2 E2 :|')), false, 'only part A repeats');
  assert.equal(live(AABB.replace('| c4 :|', '| c4 |]')), false, 'part B never closed');
  assert.equal(live(AABB.replace('P:B\n', '')), false, 'a part label removed');
  assert.equal(live(AABB.replace('G A B c', 'G A B d')), false, 'a changed note');
  assert.equal(live(l.abc.replace('C D E F | G2 E2 ||', '|: C D E F | G2 E2 |').replace('G A B c', '|: G A B c')), false, 'openers without closers');
});

// ---- 6.2 -------------------------------------------------------------------------------------------------------

test('6.2: a slur changes the sound by a hair; a tie holds one note for the length of two', () => {
  const [tieSlur] = examples('m6-l2');
  assert.match(tieSlur, /c-c d e \| \(c d e\) f/);
  const slurred = sounding(`${head()}(c d e) f |]\n`)[0];
  const plain4 = sounding(`${head()}c d e f |]\n`)[0];
  assert.deepEqual(slurred.map((n) => [n.pitch, n.start, n.duration, n.volume]), plain4.map((n) => [n.pitch, n.start, n.duration, n.volume]), 'same notes, starts, lengths and volume');
  assert.ok(slurred.some((n) => n.gap < 0) && slurred.every((n) => n.gap > -0.01), 'the only difference is a 1 ms overlap');
  const tied = sounding(`${head()}c-c d e |]\n`)[0];
  assert.deepEqual(tied.map((n) => [n.pitch, n.duration]), [[72, 0.5], [74, 0.25], [76, 0.25]], 'one c held for two beats, then d and e');
  assert.equal(sounding(`${head()}c c d e |]\n`)[0].length, 4);
});

test('6.2 fix: slurs, not ties, between different notes; hyphens left in, one slur or changed notes fail', () => {
  const f = step('m6-l2-s1');
  const g = (t) => gradeFix(engine, f, t).passed;
  const both = 'G-A-B c | c-B-A G';
  assert.equal(g(f.solution), true);
  assert.equal(g(f.abc), false);
  assert.equal(g(f.abc.replace(both, '(G A B) c | (c B A) G')), true);
  assert.equal(g(f.abc.replace(both, '(G-A-B) c | (c-B-A) G')), false, 'slurs added but the hyphens are still there');
  assert.equal(g(f.abc.replace(both, '(G A B) c | c-B-A G')), false, 'bar 2 still tied');
  assert.equal(g(f.abc.replace(both, '(G A B) c | c B A G')), false, 'only one slur');
  assert.equal(g(f.abc.replace(both, 'G A B c | c B A G')), false, 'no slurs at all');
  assert.equal(g(f.abc.replace(both, '(G A B) c | (c B A) A')), false, 'a changed note');
});

test('6.2 live, match, fill and qc', () => {
  const l = step('m6-l2-s2');
  const live = (t) => gradeLive(liveEngine(l), l, { text: t }).passed;
  const dotted = '.D .F .A .d | !f! A F D2 |]';
  const tune = (b) => l.abc.replace('D F A d | A F D2 |]', b);
  assert.match(l.abc, /!p! D F A d/);
  assert.equal(live(tune(dotted)), true);
  assert.equal(live(l.abc), false);
  assert.equal(live(tune('.D .F .A .d | A F D2 |]')), false, 'no !f!');
  assert.equal(live(l.abc.replace('!p! D F A d | A F D2 |]', dotted)), false, 'the !p! removed: then !f! would not be heard');
  assert.equal(live(tune('D F A d | !f! A F D2 |]')), false, 'no dots');
  assert.equal(live(tune('.D .F .A d | !f! A F D2 |]')), false, 'three dots');
  assert.equal(live(tune('!staccato!D !staccato!F !staccato!A !staccato!d | !f! A F D2 |]')), false, '!staccato! is ignored by the player');
  assert.equal(live(tune('.D .F .A .d | !f! A F D |]')), false, 'a shortened note');
  assert.equal(live(tune('!ff!.D .F .A .d | !f! A F D2 |]')), true, 'a louder start is fine');
  assert.notEqual(playKey(tune(dotted)), playKey(l.abc), 'the two edits are heard');
  const m = step('m6-l2-s3');
  assert.equal(gradePairs(m, m.pairs.map((_, i) => i)).passed, true);
  assert.equal(gradePairs(m, m.pairs.map((_, i) => (i + 1) % m.pairs.length)).passed, false);
  const f = step('m6-l2-s4');
  const g = (v) => gradeFill(f, { loud: v }, { strings }).passed;
  assert.equal(g('!f!'), true);
  assert.equal(g(' !f! '), true);
  for (const wrong of ['f', '!F!', '!p!', '!ff!', '!staccato!', '.', '']) assert.equal(g(wrong), false, wrong);
  assert.notEqual(playKey(f.abc.replace('@{loud}', '!f!')), playKey(f.abc.replace('@{loud}', '')), 'the blank changes the sound');
  const q = step('m6-l2-s5');
  assert.equal(gradeQc(q, ['drawn']).passed, true);
  for (const w of ['long', 'loud']) assert.equal(gradeQc(q, [w]).passed, false, w);
  assert.equal(playKey(`${head('4/4', '1/4', 'D')}d2 !fermata!A2 |]\n`), playKey(`${head('4/4', '1/4', 'D')}d2 A2 |]\n`), 'the fermata really is only drawn');
});

// ---- 6.3 -------------------------------------------------------------------------------------------------------

test('6.3: triplet bars add up in real playing time (a triplet is two eighths)', () => {
  const [ex] = examples('m6-l3');
  assert.match(ex, /\(3EFG A2 \(3cBA G2 \| \(3ABc \(3dcB A4/);
  assert.equal(endOf(ex), 2, 'two bars of one whole note each');
  const check = (abc) => engine.check(engine.analyze(abc), [{ name: 'bars.match' }]).results[0].pass;
  assert.equal(check(ex), true);
  const clip = step('m6-l3-s1').clip.abc;
  assert.equal(endOf(clip), 2);
  assert.equal(check(clip), true);
  const f = step('m6-l3-s2');
  assert.equal(endOf(f.abc), 0.875 + 1 + 1, 'the start: bar 2 is one eighth short');
  assert.equal(endOf(f.solution), 3);
  assert.equal(check(f.abc), false);
  assert.equal(check(f.solution), true);
  const notes = (abc) => sounding(abc)[0];
  const t = notes(`${head('4/4', '1/8')}(3CDE F2 z4 |]\n`);
  assert.equal(t.length, 4);
  assert.ok(Math.abs(t[0].duration - 1 / 12) < 1e-5, 'each triplet eighth is a twelfth of a whole note');
  assert.deepEqual([8, 12], [0, 1].map((b) => notes(clip).filter((n) => Math.floor(n.start + 1e-9) === b).length), 'bar 1 has eight notes and bar 2 has twelve');
  const q = step('m6-l3-s1');
  assert.equal(gradeQc({ ...q, ...q.question }, ['two']).passed, true);
  assert.equal(gradeQc({ ...q, ...q.question }, ['one']).passed, false);
});

test('6.3 fix: only the length of the last note of bar 2 fixes it', () => {
  const f = step('m6-l3-s2');
  const g = (t) => gradeFix(engine, f, t).passed;
  assert.equal(g(f.solution), true);
  assert.equal(g(f.abc), false);
  assert.equal(g(f.abc.replace('G |', 'G2 |')), true);
  assert.equal(g(f.abc.replace('d2 (3cBA G', 'd3 (3cBA G')), false, 'bar 2 still short by one, another note changed');
  assert.equal(g(f.abc.replace('d2 (3cBA G |', 'd3 (3cBA G |').replace('G |', 'G |')), false);
  assert.equal(g(f.abc.replace('(3ABc d2 (3cBA G', 'ABc d2 (3cBA G2')), false, 'the triplet removed');
  assert.equal(g(f.abc.replace('G |', 'G3 |')), false, 'too long');
  assert.equal(g(f.abc.replace('G |', 'G z |')), false, 'a rest added');
});

test('6.3 write: one bar of four beats with a triplet; no triplet, wrong totals, rests only, two bars fail', () => {
  const s = step('m6-l3-s3');
  const g = (t) => gradeWrite(engine, s, t).passed;
  const body = (b) => `X:1\nT:My Triplet\nM:4/4\nL:1/8\nK:C\n${b}\n`;
  assert.equal(g(s.solution), true);
  assert.equal(g(s.abc), false, 'the starting rest');
  assert.equal(g(body('(3CDE (3FGA c4 |]')), true, 'two triplets');
  assert.equal(g(body('C2 (3DEF G2 c2 |]')), true, 'a triplet in the middle');
  assert.equal(g(body('(3CDE F2 (3GAB c2 |]')), true, '2+2+2+2');
  assert.equal(g(body('C8 |]')), false, 'no triplet');
  assert.equal(g(body('(3CDE F2 c3 |]')), false, 'seven eighths');
  assert.equal(g(body('(3CDE F2 c5 |]')), false, 'nine eighths');
  assert.equal(g(body('(3CDE F2 c2 z4 |]')), false, 'ten eighths');
  assert.equal(g(body('(3CDE F G A B c |]')), false, 'the triplet counted as three: only seven eighths in all');
  assert.equal(g(body('(3zzz z6 |]')), false, 'a triplet of rests and no notes');
  assert.equal(g(body('z8 |]')), false);
  assert.equal(g(body('(3CDE F2 c4 | (3CDE F2 c4 |]')), false, 'two bars');
});

test('6.3 rhythm: the syncopated pattern has only its first note on the beat; the fallback matches; ties sound like long notes', () => {
  const r = step('m6-l3-s4');
  const grid = buildGrid(r, { abcjs });
  assert.deepEqual(grid.problems, []);
  assert.deepEqual(grid.onsets.slice(0, 5), [0.0, 0.5, 1.5, 2.5, 3.5]);
  assert.equal(grid.onsets.length, 10);
  assert.deepEqual(grid.onsets.filter((x) => Number.isInteger(x)), [0, 4], 'only the first note of each bar is on a beat');
  const answer = r.fallbackOptions.find((o) => o.id === r.fallbackAnswer);
  const one = (abc) => buildGrid({ ...r, abc, bars: 1 }, { abcjs }).onsets;
  assert.deepEqual(one(answer.abc), [0, 0.5, 1.5, 2.5, 3.5]);
  for (const o of r.fallbackOptions.filter((x) => x.id !== r.fallbackAnswer)) assert.notDeepEqual(one(o.abc), one(answer.abc), o.id);
  // syncopation as written in the lesson: the tied bar sounds like the long-note bar
  const line = examples('m6-l3')[1].split('\n').find((l) => l.startsWith('C2 E2'));
  const [steady, synco, tied] = line.split('|').map((x) => x.trim()).filter((x) => x && x !== ']');
  const bar = (b) => sounding(`${head('4/4', '1/8')}${b} |]\n`)[0].map((n) => [n.pitch, n.start, n.duration]);
  assert.deepEqual(bar(tied.replace(/\]$/, '').trim()), bar(synco), 'E- E sounds as E2');
  assert.notDeepEqual(bar(steady), bar(synco));
  assert.equal(endOf(`${head('4/4', '1/8')}${line.replace(/\|\]$/, '|]')}\n`), 3);
});

// ---- 6.4 -------------------------------------------------------------------------------------------------------

test('6.4: lyric slots are counted with hyphens, _ and *; the example lines fit', () => {
  const [words, held, verses] = examples('m6-l4');
  const w = lyricOf(words)[0];
  assert.deepEqual([w.noteSlots, w.syllables, w.status], [6, 6, 'ok']);
  const h = lyricOf(held)[0];
  assert.deepEqual([h.noteSlots, h.syllables, h.holds, h.skips, h.status], [7, 5, 1, 1, 'ok'], 'Sun-rise _ high * a-bove over seven notes');
  assert.deepEqual(lyricOf(verses).map((x) => [x.verse, x.noteSlots, x.syllables, x.status]), [[0, 6, 6, 'ok'], [1, 6, 6, 'ok']]);
  const status = (abc) => lyricOf(abc)[0].status;
  const t = (w2) => `${head()}C D E F | G2 A2 |]\nw:${w2}\n`;
  assert.equal(status(t('a b c d e f')), 'ok');
  assert.equal(status(t('a b c d e')), 'short', 'five syllables for six notes');
  assert.equal(status(t('a b c d e f g')), 'long');
  assert.equal(status(t('a b c d e _')), 'ok', '_ takes a note');
  assert.equal(status(t('a b c d e *')), 'ok', '* takes a note');
  assert.equal(status(t('a b c _ _ d')), 'ok', 'two holds');
  assert.equal(status(t('a b c d _ * f')), 'long');
  assert.equal(status(t('a-b c-d e-f')), 'ok', 'hyphens split words: six syllables');
  assert.equal(status(t('a b | c d')), 'ok', '| skips the rest of bar 1: two notes get no word');
  assert.equal(status(t('a b c d | e f')), 'ok');
  assert.equal(status(t('a b c d | e f g')), 'long');
  assert.equal(status(t('a b c d | e')), 'short');
});

test('6.4 fill: the two missing syllables; the lyrics fit the six notes', () => {
  const f = step('m6-l4-s1');
  const g = (a, b) => gradeFill(f, { a, b }, { strings }).passed;
  assert.equal(g('ward', 'bells'), true);
  assert.equal(g(' ward ', ' bells '), true);
  for (const [a, b] of [['Ward', 'bells'], ['ward', 'bell'], ['ward', 'Bells'], ['word', 'bells'], ['ward', ''], ['', 'bells'], ['ward bound', 'bells']]) assert.equal(g(a, b), false, `${a} ${b}`);
  const l = lyricOf(f.abc.replace('@{a}', 'ward').replace('@{b}', 'bells'))[0];
  assert.deepEqual([l.status, l.noteSlots], ['ok', 6]);
});

test('6.4 fix (too many): remove one syllable; deleting notes, adding notes or leaving it fail', () => {
  const f = step('m6-l4-s2');
  const g = (t) => gradeFix(engine, f, t).passed;
  const l = lyricOf(f.abc)[0];
  assert.deepEqual([l.status, l.extraSyllables], ['long', 1]);
  assert.equal(g(f.solution), true);
  assert.equal(g(f.abc), false);
  assert.equal(g(f.abc.replace(' now', '')), true);
  assert.equal(g(f.abc.replace('sun-light now', 'sunlight now')), true, 'six syllables with the word kept whole');
  assert.equal(g(f.abc.replace('c2 G2 |]', 'c2 G2 | c |]')), false, 'a note added to match the words');
  assert.equal(g(f.abc.replace(' now', ' *')), false, 'a star is a seventh slot too');
  assert.equal(g(f.abc.replace(' now', '').replace('G G A B', 'G G A')), false, 'a note deleted');
  assert.equal(g(f.abc.replace(' now', '').replace('G G A B', 'G G A c')), false, 'a changed note');
});

test('6.4 fix (too few, with _): seven notes, five slots; _ and * each fill one note', () => {
  const f = step('m6-l4-s3');
  const g = (t) => gradeFix(engine, f, t).passed;
  const l = lyricOf(f.abc)[0];
  assert.deepEqual([l.noteSlots, l.syllables, l.holds, l.unfilledNotes, l.status], [7, 4, 1, 2, 'short'], 'Let the bells _ ring covers five notes');
  assert.equal(g(f.solution), true);
  assert.equal(g(f.abc), false);
  assert.equal(g(f.abc.replace('ring', 'ring out *')), true);
  assert.equal(g(f.abc.replace('ring', 'ring _ _')), true, 'two holds');
  assert.equal(g(f.abc.replace('ring', 'ring a-way')), true, 'a hyphenated word');
  assert.equal(g(f.abc.replace('ring', 'ring out')), false, 'one note still uncovered');
  assert.equal(g(f.abc.replace('ring', 'ring out * *')), false, 'one too many');
  assert.equal(g(f.abc.replace('bells _', 'bells')), false, 'removing the hold leaves three notes uncovered');
  assert.equal(g(f.abc.replace('c d e2 |]', 'c d |]')), false, 'notes deleted instead');
});

test('6.4 live and qc: a second verse of six syllables; capital W: does not line up', () => {
  const l = step('m6-l4-s4');
  const live = (t) => gradeLive(liveEngine(l), l, { text: t }).passed;
  const verse = (w2) => `${l.abc.trimEnd()}\nw:${w2}\n`;
  assert.equal(live(verse('Down and down the hill-side')), true);
  assert.equal(live(l.abc), false);
  assert.equal(live(verse('Down and down the hill')), false, 'five syllables for six notes');
  assert.equal(live(verse('Down and down the hill-side now')), false, 'seven');
  assert.equal(live(verse('Down and down _ hill-side')), false, 'a hold leaves only five syllables: the step asks for a syllable on every note');
  assert.equal(live(`${l.abc.trimEnd()}\nW:Down and down the hillside\n`), false, 'W: is not a second verse');
  assert.equal(live(verse('Down and down the hill-side').replace('C D E F', 'C D E G')), false, 'a changed note');
  const q = step('m6-l4-s5');
  assert.equal(gradeQc(q, ['lower']).passed, true);
  assert.equal(gradeQc(q, ['upper']).passed, false);
  assert.equal(lyricOf(examples('m6-l4')[2]).length, 2, 'W: adds no verse');
});

test('6.4 write: own notes and words; the count includes _ and *; a missing w: line, rests only or a wrong count fail', () => {
  const s = step('m6-l4-s6');
  const g = (t) => gradeWrite(engine, s, t).passed;
  const body = (b) => `X:1\nT:My Words\nM:4/4\nL:1/4\nK:C\n${b}\n`;
  const sixteen = 'C D E F | G A B c | c B A G | F E D C |]';
  assert.equal(g(s.solution), true);
  assert.equal(g(s.abc), false);
  assert.equal(g(body(`${sixteen}\nw:a b c d e f g h i j k l m n o p`)), true);
  assert.equal(g(body(`${sixteen}\nw:a b c d e f g h i j k l m n o`)), false, 'one syllable short');
  assert.equal(g(body(`${sixteen}\nw:a b c d e f g h i j k l m n o p q`)), false, 'one too many');
  assert.equal(g(body(`${sixteen}\nw:a b c d e f g h i j k l m n _ *`)), true, '_ and * each take a note');
  assert.equal(g(body(`${sixteen}\nw:a b c d | e f g h | i j k l | m n o`)), false, 'the last bar is short by one');
  assert.equal(g(body(`${sixteen}\nw:a b c d | e f g h | i j k l | m n o p`)), true);
  assert.equal(g(body(sixteen)), false, 'no w: line');
  assert.equal(g(body('C4 | G4 | c4 | C4 |]\nw:a b c d')), true, 'one long note per bar and four syllables');
  assert.equal(g(body('C4 | G4 | c4 | C4 |]\nw:a b c')), false);
  assert.equal(g(body('C4 | G4 | c4 | C4 |]\nw:a b c d e')), false);
  assert.equal(g(body('C4 | G4 | c4 | C4 |]\nw:* * * *')), false, 'no real syllables');
  assert.equal(g(body('z4 | z4 | z4 | z4 |]\nw:* * * *')), false, 'rests only');
  assert.equal(g(body('C D E F | G A B c | c B A G | F E |]\nw:a b c d e f g h i j k l m n')), false, 'a short last bar');
});

// ---- 6.5 -------------------------------------------------------------------------------------------------------

test('6.5: the 16-bar tune has the shape A A-prime B A, with the cadences the text names', () => {
  const [onePhrase, labelled] = examples('m6-l5');
  const order = step('m6-l5-s1');
  const bars = (abc) => engine.analyze(abc).model.tunes[0].voices[0].bars.map((b) => b.events.map((e) => e.pitches.map((p) => p.midi).join('+')).join(' '));
  const b = bars(labelled);
  assert.equal(b.length, 16);
  assert.deepEqual(bars(order.abc), b, 'the ORDER step plays the same tune as the labelled example');
  const sec = (n) => b.slice(n * 4, n * 4 + 4);
  assert.deepEqual(sec(3), sec(0), 'the last A is the first A');
  assert.equal(sec(1).filter((x, i) => x !== sec(0)[i]).length, 1, "A' changes one bar");
  assert.notEqual(sec(1)[2], sec(0)[2], "bar 3 of A' is the changed bar");
  for (let i = 0; i < 4; i++) assert.notEqual(sec(2)[i], sec(0)[i], `B differs from A in bar ${i + 1}`);
  const last = (bar) => bar.split(' ').at(-1);
  assert.equal(last(sec(0)[3]), '60', 'A lands on the home note C');
  assert.equal(last(sec(0)[1]), '67', 'bar 2 stops on G, which is not home');
  assert.notEqual(last(sec(2)[3]), '60', 'B does not end on C');
  assert.equal(bars(onePhrase).length, 4);
  assert.equal(endOf(labelled), 16);
  const text = Object.fromEntries(order.items.map((i) => [i.id, i.text]));
  assert.deepEqual(order.answer.map((id) => text[id]), ['The main tune', 'The main tune again, with one bar changed', 'A new, contrasting tune', 'The main tune returns exactly as at the start']);
  assert.equal(gradeOrder(order, ['main', 'changed', 'new', 'back']).passed, true);
  assert.equal(gradeOrder(order, ['main', 'new', 'changed', 'back']).passed, false);
  assert.equal(gradeOrder(order, ['main', 'back', 'new', 'changed']).passed, false);
  assert.match(labelled, /P:A'/);
});

test('6.5 live: only bar 7 may change; other bars, a rest bar and an unchanged copy fail', () => {
  const l = step('m6-l5-s2');
  const live = (t) => gradeLive(liveEngine(l), l, { text: t }).passed;
  const end = 'E G c G | A F C2 |]';
  assert.equal(live(l.abc), false, 'the copy');
  const vary = (to) => l.abc.replace(end, to);
  assert.equal(live(vary('G c e c | A F C2 |]')), true);
  assert.equal(live(vary('E G c e | A F C2 |]')), true, 'any change of bar 7');
  assert.equal(live(vary('E G c G | A G C2 |]')), false, 'bar 8 changed instead');
  assert.equal(live(vary('G c e c | A F C2 |]').replace("P:A'\nC E G E", "P:A'\nD E G E")), false, 'bar 5 changed too');
  assert.equal(live(vary('z4 | A F C2 |]')), false, 'a rest bar is not a variation');
  assert.equal(live(vary('G c e c |]')), false, 'a bar missing');
  assert.equal(live(vary('G c e c | A F C2 | C4 |]')), false, 'a ninth bar');
  assert.equal(live(vary('G c e | A F C2 |]')), false, 'a short bar');
});

test('6.5 write: the template solution passes the rubric and the starting template fails it', () => {
  const s = step('m6-l5-s3');
  const g = (t) => gradeWrite(engine, s, t).passed;
  assert.equal(g(s.solution), true);
  assert.equal(g(s.abc), false);
  const failing = gradeWrite(engine, s, s.abc).items.filter((i) => !i.ok).map((i) => i.label);
  assert.ok(failing.length >= 5, failing.join(' | '));
  const A = 'C E G E | F A G2 | E G c G | A F C2 |';
  const A2 = 'C E G E | F A G2 | G c e c | A F C2 |';
  const B = 'c e g e | d B G2 | A c f c | B d g2 |';
  const tune = (a, a2, b, a3) => `X:1\nT:My Sixteen Bars\nM:4/4\nL:1/4\nK:C\nP:A\n${a}\nP:A'\n${a2}\nP:B\n${b}\nP:A\n${a3.replace(/\|$/, '|]')}\n`;
  assert.equal(g(tune(A, A2, B, A)), true);
  // other tunes with the same form
  const X = 'G E C E | F D C2 | E G c G | G F E C |';
  const X2 = 'G E C E | F D C2 | G c e c | G F E C |';
  const Y = 'c d e f | g f e2 | f e d c | d e f g |';
  assert.equal(g(tune(X, X2, Y, X)), true, 'another tune with the same form');
  const Z = X.replace('G F E C', 'G F E2');
  assert.equal(g(tune(Z, Z.replace('E G c G', 'G c e c'), Y, Z)), false, 'the last A ends on E, not C');
  // each requirement alone
  assert.equal(g(tune(A, A, B, A)), false, "A' is an exact copy");
  assert.equal(g(tune(A, A2, A2, A)), false, 'B shares bars with A (it is A-prime)');
  assert.equal(g(tune(A, A2, 'c e g e | F A G2 | A c f c | B d g2 |', A)), false, 'B keeps bar 2 of A');
  assert.equal(g(tune(A, A2, B, A2)), false, 'the last A is A-prime');
  assert.equal(g(tune(A, 'D F A F | G B A2 | F A d A | B G D2 |', B, A)), false, "A' shares no bar with A");
  assert.equal(g(tune(A, A2, B, A.replace('E G c G', 'E G c e'))), false, 'the last A changed bar 3');
  assert.equal(g(tune(A, A2, B, 'C E G E | F A G2 | E G c G | A F C c |')), false, 'bar 16 changed: not a copy');
  assert.equal(g(tune('C4 | C4 | C4 | C4 |', 'C4 | C4 | D4 | C4 |', 'E4 | E4 | E4 | G4 |', 'C4 | C4 | C4 | C4 |')), false, 'runs of identical bars');
  assert.equal(g(tune('z4 | z4 | z4 | z4 |', 'z4 | z4 | z4 | z4 |', 'z4 | z4 | z4 | z4 |', 'z4 | z4 | z4 | z4 |')), false, 'rests only');
  assert.equal(g(tune(A, A2, B, 'C E G E | F A G2 | E G c G | z4 |')), false, 'a rest bar in the last A');
  assert.equal(g(tune(A, A2, B, A).replace('A F C2 |]', 'A F C |]')), false, 'a short bar');
  assert.equal(g(tune(A, A2, B, A).replace('|]', '|')), true, 'a missing final bar line is only an info hint');
});

// ---- checkpoint ------------------------------------------------------------------------------------------------

test('checkpoint 6: a fix worth 4 and a write worth 6; 70% needs both', () => {
  const cp = steps('m6-cp');
  assert.deepEqual(cp.map((s) => s.type), ['fix', 'write']);
  assert.deepEqual(cp.map((s) => s.points), [4, 6]);
  const score = (...passed) => checkpointScore(cp.map((s, i) => ({ weight: s.points, passed: passed[i] })));
  assert.equal(score(true, true).percent, 100);
  assert.equal(score(true, true).passed, true);
  assert.equal(score(false, true).percent, 60);
  assert.equal(score(true, false).percent, 40);
  assert.equal(score(false, true).passed, false);
  assert.equal(score(true, false).passed, false);
  assert.equal(score(false, false).passed, false);
  assert.equal(cp[0].defects.length, 4);
  assert.deepEqual(cp[0].defects.map((d) => d.check.name), ['repeats.balanced', 'tie.samePitch', 'bar.duration', 'prescan.clean']);
});

test('checkpoint 6 fix: four seeded defects, each fixed on its own, and only the full repair passes', () => {
  const f = step('m6-cp-s1');
  const g = (t) => gradeFix(engine, f, t);
  assert.deepEqual(f.expect, ['REPEAT_UNBALANCED', 'BAR_LENGTH']);
  assert.deepEqual(prescan(f.abc).issues.map((i) => i.code).sort(), ['MISSING_FINAL_BAR', 'REPEAT_UNBALANCED'], 'the pre-scan sees the repeat and the missing final bar; the bar length comes from the model');
  const start = g(f.abc);
  assert.equal(start.passed, false);
  assert.deepEqual(start.fixedIds, [], 'all four defects are open');
  assert.equal(g(f.solution).passed, true);
  const one = (from, to) => g(f.abc.replace(from, to)).fixedIds;
  const fixed0 = (bar5) => 'X:1\nT:Four Slips\nM:4/4\nL:1/4\nK:G\n|: G B d B | (c A F) G | A B c d | d B G2 :| ' + bar5 + ' | G4 |]\n';
  assert.deepEqual(one('d B G2 |', 'd B G2 :|'), ['repeat']);
  assert.deepEqual(one('c-A-F', '(c A F)'), ['tie']);
  assert.deepEqual(one('A B c |', 'A B c2 |'), ['bar5']);
  assert.deepEqual(one('G4', 'G4 |]'), ['final']);
  // the prompt names the repair of bar 5: the length of its last note. Another way of making four beats is a new problem, not a fix of the pitches.
  assert.equal(g(fixed0('A2 B c')).passed, false, 'a longer first note changes the notes compared with the solution');
  assert.deepEqual(g(fixed0('A2 B c')).fixedIds.sort(), ['bar5', 'final', 'repeat', 'tie']);
  assert.match(f.prompt, /changing the length of its last note/);
  const fixed = 'X:1\nT:Four Slips\nM:4/4\nL:1/4\nK:G\n|: G B d B | (c A F) G | A B c d | d B G2 :| A B c2 | G4 |]\n';
  assert.equal(g(fixed).passed, true);
  assert.equal(g(fixed.replace('(c A F)', 'c A F')).passed, true, 'removing the hyphens is enough to clear the tie defect');
  assert.equal(g(fixed.replace('(c A F) G', 'c-A-F G')).passed, false, 'the tie put back');
  assert.equal(g(fixed.replace('G4 |]', 'G4 |')).passed, true, 'any closing bar line ends the tune; the defect is the missing bar line');
  assert.equal(g(fixed.replace('G4 |]', 'G4')).passed, false, 'no closing bar line');
  assert.equal(g(fixed.replace('A B c2', 'A B c')).passed, false, 'bar 5 short again');
  assert.equal(g(fixed.replace('A B c2', 'A B c3')).passed, false, 'bar 5 too long');
  assert.equal(g(fixed.replace(':| A B', '| A B')).passed, false, 'the repeat open');
  assert.equal(g(fixed.replace('|: G', 'G').replace(' :|', ' |')).passed, false, 'the repeat deleted: the music must keep its repeat (compared with the solution)');
  assert.equal(g(fixed.replace(' :| A B', ' | A B').replace('G4 |]', 'G4 :|]')).passed, false, 'closed at the very end: bars 5 and 6 would repeat as well');
  assert.equal(g(fixed.replace('A B c2', 'A B d2')).passed, false, 'a changed note');
});

const playKeyOf = (abc) => playKey(abc);

test('checkpoint 6 write: the solution passes; missing parts and wrong chord notes fail', () => {
  const s = step('m6-cp-s2');
  const g = (t) => gradeWrite(engine, s, t).passed;
  assert.equal(g(s.solution), true);
  assert.equal(g(s.abc), false);
  const sol = s.solution;
  assert.equal(g(sol.replace('|: ', '').replace(' :|', ' |')), false, 'no repeat');
  assert.equal(g(sol.replace(' :|', ' |')), false, 'the repeat is not closed');
  assert.equal(g(sol.replace('!p!', '')), false, 'no decoration');
  assert.equal(g(sol.replace('!p!', '.')), true, 'a dot is a decoration');
  assert.ok(playKeyOf(sol) !== playKeyOf(sol.replace('!p!', '')), 'the decoration in the solution is heard');
  assert.equal(g(sol.replace('!p!', '!fermata!')), true, 'the rubric accepts any decoration, even one that is only drawn');
  assert.equal(g(sol.replace('C- | "F"C', 'C | "F"C')), false, 'no tie');
  assert.equal(g(sol.replace('E G E C- | "F"C A F A', 'E G E D- | "F"C A F A')), false, 'a hyphen between different notes');
  assert.equal(g(sol.replace('C- | "F"C A', 'C- | "F"A C')), false, 'a tie that meets a different note');
  assert.equal(g(sol.replace('"G7"', '')), false, 'a chord symbol deleted');
  assert.equal(g(sol.replace('"G7"B', '"G"B')), false, 'a chord symbol changed');
  assert.equal(g(sol.replace('"F"A c f c', '"F"B c f c')), false, 'bar 2 starts on B, not in F');
  assert.equal(g(sol.replace('"C"c e G c |]', '"C"c e G D |]')), false, 'ends on D');
  assert.equal(g(sol.replace(' | "C"c e G c |]', ' |]')), false, 'seven bars');
  assert.equal(g(sol.replace('"G7"B d g d', '"G7"B d g')), false, 'a short bar');
  assert.equal(g(s.abc.replace(/z4/g, 'z4')), false, 'rests only');
  const tie = sounding(`${head()}E G E C- | C A F A |]\n`)[0];
  assert.deepEqual(tie.filter((n) => n.pitch === 60).map((n) => n.duration), [0.5], 'the tie across the bar line is one note of two beats');
});

test('module 6 glossary terms are defined', () => {
  const ids = new Set(JSON.parse(built.outputs.get('glossary.json')).terms.map((x) => x.id));
  for (const id of ['repeat', 'ending', 'part', 'slur', 'staccato', 'accent', 'dynamics', 'trill', 'grace-note', 'fermata', 'triplet', 'syncopation', 'lyrics', 'syllable', 'phrase', 'cadence', 'form', 'variation', 'contrast']) assert.ok(ids.has(id), id);
});
