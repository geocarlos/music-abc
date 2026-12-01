import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadAbcjs } from './helpers/load-abcjs.js';
import { createEngine } from '../../src/music_abc/assets/js/validators/index.js';
import {
  gradeFix, gradeFill, gradeWrite, gradeLive, fillTemplate, normalizeBlank, blankLines, solutionValues, resolveLockedLines, marksFor,
} from '../../src/music_abc/assets/js/validators/grade-edit.js';
import { checkEdit, lineSpans } from '../../src/music_abc/assets/js/editor/editor-model.js';

const strings = JSON.parse(fs.readFileSync(new URL('../../src/music_abc/assets/strings/en.json', import.meta.url), 'utf8'));
const abcjs = loadAbcjs();
const engineFor = (original) => createEngine(abcjs, { strings, settings: { original, instruments: JSON.parse(fs.readFileSync(new URL('../../src/music_abc/assets/instruments.json', import.meta.url), 'utf8')) } });

// ---- the three content-plan fixtures ------------------------------------------------------------------------

// content plan 1.2: a tune without K:
const NO_K = 'X:1\nT:Up\nM:4/4\nL:1/4\nC D E F | G A B c |]\n';
const WITH_K = 'X:1\nT:Up\nM:4/4\nL:1/4\nK:C\nC D E F | G A B c |]\n';
const FIX_K = { abc: NO_K, solution: WITH_K, defects: [{ id: 'key', label: 'The key is missing', check: { name: 'header.kLast' } }] };

// content plan 3.2: a bar with the wrong total
const OVER = 'X:1\nT:Up\nM:4/4\nL:1/4\nK:C\nC D E F | G A B c d |]\n';
const BARS = 'X:1\nT:Up\nM:4/4\nL:1/4\nK:C\nC D E F | G A B c |]\n';
const FIX_BARS = { abc: OVER, solution: BARS, defects: [{ id: 'bar2', label: 'Bar 2 does not add up', check: { name: 'bars.match' } }] };

// content plan 5.2: a chord with a missing closing bracket
const OPEN = 'X:1\nT:Triads\nM:4/4\nL:1/2\nK:C\n[CEG [FAc] | [GBd] [CEG] |]\n';
const CLOSED = 'X:1\nT:Triads\nM:4/4\nL:1/2\nK:C\n[CEG] [FAc] | [GBd] [CEG] |]\n';
const FIX_BRACKET = { abc: OPEN, solution: CLOSED, defects: [{ id: 'bracket', label: 'A chord is not closed', check: { name: 'prescan.clean', codes: ['CHORD_BRACKET_UNCLOSED'] } }] };

test('fix 1.2 (missing K:): fails on the start, passes on the solution, names the line', () => {
  const e = engineFor(FIX_K.abc);
  const bad = gradeFix(e, FIX_K, NO_K);
  assert.equal(bad.passed, false);
  assert.equal(bad.items[0].ok, false);
  assert.match(bad.items[0].message, /Line 1/);
  assert.equal(bad.summary, '0 of 1 problems fixed.');
  assert.deepEqual(bad.marks.lines, [1]);
  assert.equal(gradeFix(e, FIX_K, WITH_K).passed, true);
});

test('fix 3.2 (bar total): feedback names the bar, the marks cover that bar', () => {
  const e = engineFor(OVER);
  const bad = gradeFix(e, FIX_BARS, OVER);
  assert.equal(bad.passed, false);
  assert.match(bad.items[0].message, /Bar 2 adds up to 5/);
  assert.equal(bad.marks.ranges.length, 1);
  assert.equal(OVER.slice(bad.marks.ranges[0].start, bad.marks.ranges[0].end).trim(), 'G A B c d');
  assert.equal(gradeFix(e, FIX_BARS, BARS).passed, true);
});

test('fix 5.2 (missing bracket): the defect check and the warning rule agree', () => {
  const e = engineFor(OPEN);
  const bad = gradeFix(e, FIX_BRACKET, OPEN);
  assert.equal(bad.passed, false);
  assert.match(bad.items[0].message, /Line 6/);
  assert.equal(gradeFix(e, FIX_BRACKET, CLOSED).passed, true);
});

// ---- the fix pass rule ----------------------------------------------------------------------------------------

test('fix: all defects fixed is not enough while a pre-scan error or abcjs warning is left', () => {
  // the only defect is the bar total; the learner fixes it but also drops K:, which the defect list does not mention
  const spec = { abc: OVER, solution: BARS, defects: FIX_BARS.defects };
  const noKey = 'X:1\nT:Up\nM:4/4\nL:1/4\nC D E F | G A B c |]\n';
  const g = gradeFix(engineFor(OVER), spec, noKey);
  assert.equal(g.items[0].ok, true);
  assert.equal(g.passed, false);
  assert.equal(g.extra.length, 1);
  assert.match(g.extra[0].message, /K:/);
  assert.equal(g.items.at(-1).ok, false);
});

test('fix: a new defect fails the step even when every listed defect is fixed', () => {
  // defect: key missing. The learner adds K: but breaks a bar, which passed at the start.
  const spec = { abc: NO_K, solution: WITH_K, defects: FIX_K.defects };
  const broken = 'X:1\nT:Up\nM:4/4\nL:1/4\nK:C\nC D E F | G A B c d |]\n';
  const g = gradeFix(engineFor(NO_K), spec, broken);
  assert.equal(g.items[0].ok, true);
  assert.equal(g.passed, false);
  assert.match(g.extra[0].message, /Bar 2/);
  assert.equal(g.marks.ranges.length, 1);
});

test('fix: a new bar problem is caught even when other bars were already wrong at the start', () => {
  const start = 'X:1\nT:t\nM:4/4\nL:1/4\nK:G\nG A B d | e d B G A | B A G | G4 |]\n';
  const spec = { abc: start, solution: start, defects: [
    { id: 'b2', label: 'Bar 2', check: { name: 'bar.duration', bar: 2, beats: 4 } },
    { id: 'b3', label: 'Bar 3', check: { name: 'bar.duration', bar: 3, beats: 4 } },
  ] };
  const e = engineFor(start);
  const fixedBoth = 'X:1\nT:t\nM:4/4\nL:1/4\nK:G\nG A B d | e d B G | B A G2 | G4 |]\n';
  assert.equal(gradeFix(e, spec, fixedBoth).passed, true);
  const g = gradeFix(e, spec, fixedBoth.replace('G A B d', 'G A B d e'));
  assert.equal(g.passed, false);
  assert.equal(g.items.filter((i) => i.ok).length, 2);
  assert.match(g.extra[0].message, /Bar 1 adds up to 5/);
  assert.equal(g.marks.ranges.length, 1);
});

test('fix: the same message is listed once (a defect and a warning that say the same thing)', () => {
  const g = gradeFix(engineFor(OPEN), FIX_BRACKET, OPEN);
  const msgs = g.items.map((i) => i.message);
  assert.equal(new Set(msgs).size, msgs.length);
});

test('fix: a bar problem that was already there is not "new"', () => {
  const spec = { abc: 'X:1\nT:t\nM:4/4\nL:1/4\nC D E F | G A B c d |]\n', defects: FIX_K.defects, solution: WITH_K };
  const g = gradeFix(engineFor(spec.abc), spec, 'X:1\nT:t\nM:4/4\nL:1/4\nK:C\nC D E F | G A B c d |]\n');
  assert.equal(g.passed, true);
});

test('fix: hidden defects stay hidden until fixed, and count', () => {
  const spec = { abc: 'X:1\nT:t\nM:4/4\nL:1/4\nC D E F | G A B c d |]\n', solution: BARS, defects: [
    { id: 'key', label: 'The key is missing', check: { name: 'header.kLast' } },
    { id: 'secret', label: 'SECRET LABEL', hidden: true, check: { name: 'bars.match' } },
  ] };
  const g = gradeFix(engineFor(spec.abc), spec, 'X:1\nT:t\nM:4/4\nL:1/4\nK:C\nC D E F | G A B c d |]\n');
  assert.equal(g.passed, false);
  const hidden = g.items[1];
  assert.equal(hidden.label, 'Another problem');
  assert.doesNotMatch(JSON.stringify(g.items), /SECRET|Bar 2/);
  assert.deepEqual(g.marks.ranges, []);
  assert.equal(g.summary, '1 of 2 problems fixed.');
  assert.deepEqual(g.fixedIds, ['key']);
});

test('fix: compareToSolution rejects different music that satisfies the defect checks', () => {
  const spec = { ...FIX_K, compareToSolution: { ignore: ['beaming'] } };
  const e = engineFor(NO_K);
  const other = 'X:1\nT:Up\nM:4/4\nL:1/4\nK:C\nC D E G | G A B c |]\n';
  const g = gradeFix(e, spec, other);
  assert.equal(g.passed, false);
  assert.match(g.extra[0].message, /bar 1/i);
  assert.equal(gradeFix(e, spec, 'X:1\nT:Up\nM:4/4\nL:1/4\nK:C\nCDEF|GABc|]\n').passed, true); // beaming differs only
});

test('fix: previouslyFixed reports what just got better; an empty text never passes', () => {
  const e = engineFor(OVER);
  assert.deepEqual(gradeFix(e, FIX_BARS, BARS, { previouslyFixed: [] }).newlyFixed, ['bar2']);
  assert.equal(gradeFix(e, FIX_BARS, '').passed, false);
});

// ---- fill -------------------------------------------------------------------------------------------------------

const FILL = {
  abc: 'X:1\nT:@{title}\nM:4/4\nL:1/4\nK:@{key}\nC D E @{note} |]\n',
  blanks: {
    title: { regex: '[A-Za-z ]{3,}' },
    key: { accept: ['C'], choices: ['C', 'G', 'F'] },
    note: { accept: ['F', 'G'] },
  },
};

test('fill: exact, regex and choices answers pass; the whole template is graded', () => {
  const g = gradeFill(FILL, { title: 'Little Walk', key: 'C', note: 'G' }, { strings });
  assert.equal(g.passed, true);
  assert.equal(g.summary, '3 of 3 blanks are right.');
  assert.deepEqual(g.items, []);
});

test('fill: wrong-case notes are rejected', () => {
  const g = gradeFill(FILL, { title: 'Little Walk', key: 'C', note: 'g' }, { strings });
  assert.equal(g.passed, false);
  assert.equal(g.blanks.note.ok, false);
  assert.match(g.items[0].message, /line 6/);
  assert.equal(g.blanks.title.ok, true);
});

test('fill: a regex must match the whole value; empty and wrong are told apart; a choice not accepted fails', () => {
  const g = gradeFill(FILL, { title: 'ab', key: 'G', note: '' }, { strings });
  assert.deepEqual(Object.values(g.blanks).map((b) => b.status), ['wrong', 'wrong', 'empty']);
  assert.match(g.blanks.note.message, /empty/);
  assert.equal(gradeFill(FILL, { title: 'Little Walk 2', key: 'C', note: 'F' }, { strings }).blanks.title.ok, false);
});

test('fill: normalisation trims by default, collapses spaces only when asked, never folds case', () => {
  assert.equal(normalizeBlank('  G  ', {}), 'G');
  assert.equal(normalizeBlank('C   D', { normalize: ['trim', 'collapse-space'] }), 'C D');
  assert.equal(normalizeBlank(' C   D ', { normalize: ['collapse-space'] }), ' C D ');
  assert.equal(normalizeBlank('c', { normalize: ['trim', 'collapse-space'] }), 'c');
  const spec = { abc: 'K:C\n@{a}|]', blanks: { a: { accept: ['C D'], normalize: ['trim', 'collapse-space'] } } };
  assert.equal(gradeFill(spec, { a: '  C    D ' }).passed, true);
  assert.equal(gradeFill({ ...spec, blanks: { a: { accept: ['C D'] } } }, { a: 'C    D' }).passed, false);
});

test('fill: the template and the solution values line up with what the lint parses', () => {
  const v = solutionValues(FILL);
  assert.deepEqual(v, { title: '', key: 'C', note: 'F' });
  assert.equal(fillTemplate('K:@{key} @{key}', FILL.blanks, { key: ' C ' }), 'K:C C');
  assert.deepEqual(blankLines(FILL.abc), { title: 2, key: 5, note: 6 });
  const e = engineFor();
  const text = fillTemplate(FILL.abc, FILL.blanks, { title: 'Walk', key: 'C', note: 'F' });
  assert.equal(e.check(text, [{ name: 'parse.noWarnings' }, { name: 'bars.match' }]).pass, true);
});

// ---- write ------------------------------------------------------------------------------------------------------

const RUBRIC = [
  { check: 'header.has', args: { field: 'K' }, label: 'Has a key', failMessage: 'Add a K: line.', weight: 1, required: true },
  { check: 'bars.match', label: 'Bars add up', failMessage: 'Every bar must hold four beats.', weight: 1 },
  { check: { name: 'has.rest' }, label: 'Uses a rest', failMessage: 'Try a rest.', weight: 1, stretch: true },
];
const WRITE = { abc: 'X:1\nT:Mine\nM:4/4\nL:1/4\nK:C\n', rubric: RUBRIC, solution: 'X:1\nT:Mine\nM:4/4\nL:1/4\nK:C\nC D E F | G A B c |]\n' };

test('write: required and stretch semantics come from the rubric, with a per-criterion list', () => {
  const e = engineFor(WRITE.abc);
  const g = gradeWrite(e, WRITE, WRITE.solution);
  assert.equal(g.passed, true);
  assert.deepEqual(g.items.map((i) => i.ok), [true, true, false]);
  assert.equal(g.items[2].label, 'Bonus: Uses a rest');
  assert.match(g.summary, /2 of 2 goals met\. Bonus: 0 of 1/);
  const withRest = gradeWrite(e, WRITE, 'X:1\nT:Mine\nM:4/4\nL:1/4\nK:C\nC D E z | G A B c |]\n');
  assert.equal(withRest.passed, true);
  assert.equal(withRest.items[2].ok, true);
});

test('write: a failed criterion shows the failMessage and the check location; stretch never blocks', () => {
  const e = engineFor(WRITE.abc);
  const g = gradeWrite(e, WRITE, 'X:1\nT:Mine\nM:4/4\nL:1/4\nK:C\nC D E F | G A B c d |]\n');
  assert.equal(g.passed, false);
  assert.match(g.items[1].message, /^Every bar must hold four beats\. Bar 2 adds up to 5/);
  assert.equal(g.marks.ranges.length, 1);
  const noKey = gradeWrite(e, WRITE, 'X:1\nT:Mine\nM:4/4\nL:1/4\nC D E F |]\n');
  assert.equal(noKey.passed, false);
  assert.equal(noKey.items[0].message.startsWith('Add a K: line.'), true);
});

test('write: passAt with a required item', () => {
  const spec = { ...WRITE, passAt: 0.5, rubric: [{ ...RUBRIC[0] }, { ...RUBRIC[1], weight: 3 }] };
  const e = engineFor();
  assert.equal(gradeWrite(e, spec, 'X:1\nT:t\nM:4/4\nL:1/4\nK:C\nC D E F G |]\n').passed, false); // required ok, ratio 0.25
  assert.equal(gradeWrite(e, spec, 'X:1\nT:t\nM:4/4\nL:1/4\nC D E F |]\n').passed, false); // required missing
  assert.equal(gradeWrite(e, spec, WRITE.solution).passed, true);
});

test('write: locked lines resolve from numbers and expressions, and the editor mask refuses edits there', () => {
  const template = 'X:1\nT:Mine\nM:4/4\nL:1/4\nK:C\nC D E F |\n';
  assert.deepEqual(resolveLockedLines([1, '^M:', '^K:'], template), [1, 3, 5]);
  assert.deepEqual(resolveLockedLines(['('], template), []); // a broken expression locks nothing and does not throw
  const locked = resolveLockedLines([1, '^K:'], template);
  const at = (needle) => template.indexOf(needle);
  assert.equal(checkEdit(template, { start: at('K:C') + 2, end: at('K:C') + 3, insert: 'G' }, locked).ok, false); // change inside K:
  assert.equal(checkEdit(template, { start: 0, end: 3, insert: '' }, locked).ok, false); // delete from X:1
  assert.equal(checkEdit(template, { start: at('T:Mine') + 6, end: at('T:Mine') + 6, insert: 'y' }, locked).ok, true); // T: is free
  const spans = lineSpans(template);
  assert.equal(checkEdit(template, { start: spans[5].end, end: spans[5].end, insert: ' G' }, locked).ok, true); // music line is free
});

// ---- live -------------------------------------------------------------------------------------------------------

const LIVE = { abc: 'X:1\nT:t\nM:4/4\nL:1/4\nQ:1/4=100\nK:C\nC D E F |]\n' };

test('live: goal checks decide when given, and a pass carries a diff against the start', () => {
  const spec = { ...LIVE, goal: { checks: [{ name: 'header.equals', field: 'K', value: 'D' }] } };
  const e = engineFor(spec.abc);
  const no = gradeLive(e, spec, { text: spec.abc });
  assert.equal(no.passed, false);
  assert.deepEqual(no.diff, []);
  assert.ok(no.items[0].message);
  const yes = gradeLive(e, spec, { text: spec.abc.replace('K:C', 'K:D') });
  assert.equal(yes.passed, true);
  assert.deepEqual(yes.diff.filter((d) => d.type !== 'same').map((d) => `${d.type}:${d.text}`), ['del:K:C', 'add:K:D']);
});

test('live: tempo.faster and source.changed use the start as the baseline', () => {
  const spec = { ...LIVE, goal: { checks: [{ name: 'tempo.faster' }, { name: 'source.changed' }] } };
  const e = engineFor(spec.abc);
  assert.equal(gradeLive(e, spec, { text: spec.abc }).passed, false);
  assert.equal(gradeLive(e, spec, { text: spec.abc.replace('=100', '=140') }).passed, true);
});

test('live: without a goal the text must change, and with ack the learner must acknowledge', () => {
  const e = engineFor(LIVE.abc);
  const changed = LIVE.abc.replace('C D E F', 'C D E G');
  assert.equal(gradeLive(e, LIVE, { text: LIVE.abc.replace(/\n/g, '\r\n') }).passed, false); // line endings are not a change
  assert.equal(gradeLive(e, LIVE, { text: changed }).passed, true);
  const ack = { ...LIVE, ack: true };
  const noAck = gradeLive(e, ack, { text: changed, acked: false });
  assert.equal(noAck.passed, false);
  assert.match(noAck.items[0].message, /I tried it/);
  assert.equal(gradeLive(e, ack, { text: changed, acked: true }).passed, true);
  assert.equal(gradeLive(e, ack, { text: LIVE.abc, acked: true }).passed, false);
});

test('marksFor: bars by number and voice, lines, no crash on odd locations', () => {
  const e = engineFor();
  const ctx = e.analyze(BARS);
  const m = marksFor(ctx, [{ bar: 1 }, { bar: 1 }, { bar: 99 }, { line: 3 }, null, { tune: 7, bar: 1 }]);
  assert.equal(m.ranges.length, 1);
  assert.deepEqual(m.lines, [3]);
});

test('every string key the graders use exists in en.json', () => {
  const src = fs.readFileSync(new URL('../../src/music_abc/assets/js/validators/grade-edit.js', import.meta.url), 'utf8');
  for (const m of src.matchAll(/'(exercise\.[A-Za-z.]+)'/g)) assert.equal(typeof strings[m[1]], 'string', m[1]);
});
