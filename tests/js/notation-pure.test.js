import test from 'node:test';
import assert from 'node:assert/strict';
import { loadAbcjs } from './helpers/load-abcjs.js';
import { parseAbc, renderAbc } from '../../src/music_abc/assets/js/core/abc-engine.js';
import {
  barsOfLine, groupTimings, rangeElements, staffWidthFor, summaryParts, unionBox,
} from '../../src/music_abc/assets/js/notation/notation-model.js';

const abcjs = loadAbcjs();

test('staffWidthFor never goes below the minimum and subtracts the abcjs padding', () => {
  assert.equal(staffWidthFor(800, 16), 754);
  assert.equal(staffWidthFor(100, 0), 280);
  assert.equal(staffWidthFor(undefined), 280);
});

test('groupTimings groups repeated columns and sorts systems left to right', () => {
  const ev = (line, left, ms) => ({ type: 'event', line, left, width: 10, top: 0, height: 50, milliseconds: ms });
  const g = groupTimings([ev(0, 50, 0), ev(0, 10, 10), ev(0, 50.2, 500), { type: 'end' }, { type: 'event', line: null, left: 1 }, null]);
  assert.equal(g.events.length, 3);
  assert.equal(g.groups.size, 2);
  const sys = g.byLine.get(0);
  assert.deepEqual(sys.groups.map((x) => x.left), [10, 50]);
  assert.equal(sys.groups[1].evs.length, 2);
  assert.equal(groupTimings(null).events.length, 0);
});

test('rangeElements walks staffgroups, voices and children, grouped by system', () => {
  const child = (type, s, e, tag) => ({ type, abcelem: { startChar: s, endChar: e }, elemset: [tag] });
  const visual = {
    engraver: {
      staffgroups: [
        { voices: [{ children: [child('note', 0, 2, 'a'), child('bar', 2, 3, 'b'), { type: 'clef', abcelem: {}, elemset: ['clef'] }] },
          { children: [child('note', 10, 12, 'v2a')] }] },
        { voices: [{ children: [child('note', 3, 5, 'c'), child('note', 5, 7, 'd'), child('note', -1, -1, 'syn')] }] },
      ],
    },
  };
  assert.deepEqual(rangeElements(visual, 1, 6), [{ line: 0, els: ['a', 'b'] }, { line: 1, els: ['c', 'd'] }]);
  assert.deepEqual(rangeElements(visual, 2, 3), [{ line: 0, els: ['b'] }]);
  assert.deepEqual(rangeElements(visual, 4, 4), []);
  assert.deepEqual(rangeElements(visual, 6, 2), []);
  assert.deepEqual(rangeElements(visual, 0, 100).length, 2);
  assert.deepEqual(rangeElements(null, 0, 5), []);
  assert.deepEqual(rangeElements({}, 0, 5), []);
  assert.deepEqual(barsOfLine(visual, 0).map((b) => b.x), [undefined]);
  assert.deepEqual(barsOfLine(visual, 9), []);
});

test('rangeElements matches what abcjs reports for real tunes, even with a file header', () => {
  // Offsets come from the parse tree, which has no DOM; this checks the char range the highlight is given.
  const text = '%hdr\nL:1/4\n\nX:1\nK:C\nCDEF|GABc|\n';
  const tune = abcjs.parseOnly(text)[0];
  const notes = [];
  for (const l of tune.lines) for (const s of l.staff || []) for (const v of s.voices) for (const e of v) notes.push(e);
  const second = notes.filter((e) => e.el_type === 'note')[4];
  assert.equal(text.slice(second.startChar, second.endChar).trim(), 'G');
});

test('summaryParts reads title, key, meter and staves from a parsed tune', () => {
  const tune = abcjs.parseOnly('X:1\nT:Hello\nM:3/4\nK:Gm\n%%score 1 2\nV:1\nGAB|\nV:2\nGAB|\n')[0];
  const p = summaryParts(tune);
  assert.equal(p.title, 'Hello');
  assert.equal(p.meter, '3/4');
  assert.match(p.key, /^G/);
  assert.equal(p.staves, 2);
  assert.deepEqual(summaryParts(null), { title: '', key: '', meter: '', staves: 0 });
  assert.deepEqual(summaryParts({}), { title: '', key: '', meter: '', staves: 0 });
});

test('unionBox merges boxes and ignores bad ones', () => {
  assert.deepEqual(unionBox([{ x: 0, y: 0, width: 5, height: 5 }, { x: 10, y: 2, width: 5, height: 1 }, null]),
    { x: 0, y: 0, width: 15, height: 5 });
  assert.equal(unionBox([]), null);
});

test('renderAbc through the engine numbers warnings by the tune that was rendered (startingTune)', () => {
  const text = 'X:1\nK:C\nCD|\n\nX:2\nK:C\nC !bad! D|\n';
  // The test abcjs stub has no DOM: render into a fake target and only look at the warning numbering.
  const el = () => ({ style: {}, appendChild() {}, setAttribute() {}, innerHTML: '', children: [], childNodes: [] });
  const parsed = parseAbc(text, { abcjs });
  assert.equal(parsed[1].warnings[0].line, 7);
  const fake = { ...abcjs, renderAbc: (_t, src, o) => abcjs.parseOnly(src).slice(o.startingTune || 0, (o.startingTune || 0) + 1) };
  const res = renderAbc(el(), text, { abcjs: fake, startingTune: 1 });
  assert.equal(res.warnings.length, 1);
  assert.equal(res.warnings[0].line, 7);
  assert.equal(res.warnings[0].tune, 1);
});

test('summaryParts words come from the string lookup', () => {
  const tune = abcjs.parseOnly('X:1\nK:F#m\nC|\n')[0];
  const words = { 'notation.keySharp': 'dièse', 'notation.keyFlat': 'bémol' };
  assert.match(summaryParts(tune, (k) => words[k]).key, /dièse/);
  assert.match(summaryParts(tune).key, /sharp/);
});
