import test from 'node:test';
import assert from 'node:assert/strict';
import {
  REVEAL_AFTER, shouldReveal, qcBody, gradeQc, pairTargets, gradePairs, categoryItems, gradeCategories, NO_CATEGORY,
  solutionOrder, gradeOrder, shuffledIndexes, startingOrder,
} from '../../src/music_abc/assets/js/validators/grade-choice.js';

const opts = [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }, { id: 'c', text: 'C' }];

test('qc single: exact id match', () => {
  const spec = { type: 'qc', mode: 'single', options: opts, answer: ['b'] };
  assert.equal(gradeQc(spec, ['b']).passed, true);
  const r = gradeQc(spec, ['a']);
  assert.deepEqual([r.passed, r.status.a, r.status.b, r.wrong, r.missed], [false, 'wrong', 'missed', 1, 1]);
  assert.equal(gradeQc(spec, []).passed, false);
  assert.equal(gradeQc(spec, ['b', 'zz']).passed, false, 'an unknown id is wrong');
});

test('qc multi: the whole set must match, in any order', () => {
  const spec = { type: 'qc', mode: 'multi', options: opts, answer: ['a', 'c'] };
  assert.equal(gradeQc(spec, ['c', 'a']).passed, true);
  const part = gradeQc(spec, ['a']);
  assert.deepEqual([part.passed, part.wrong, part.missed, part.status.c], [false, 0, 1, 'missed']);
  const extra = gradeQc(spec, ['a', 'b', 'c']);
  assert.deepEqual([extra.passed, extra.wrong, extra.status.b], [false, 1, 'wrong']);
});

test('qc preference always passes, even without an answer key or a selection', () => {
  const spec = { type: 'qc', mode: 'preference', options: opts };
  for (const sel of [[], ['a'], ['a', 'b']]) assert.equal(gradeQc(spec, sel).passed, true);
  assert.equal(gradeQc(spec, ['a']).status.a, 'none');
});

test('listen grades its question like qc', () => {
  const spec = { type: 'listen', clip: { abc: 'X:1\nK:C\nC|' }, question: { mode: 'single', options: opts, answer: ['c'] } };
  assert.equal(qcBody(spec).answer[0], 'c');
  assert.equal(gradeQc(spec, ['c']).passed, true);
  assert.equal(gradeQc(spec, ['a']).passed, false);
});

test('reveal after 2 failed checks', () => {
  assert.equal(REVEAL_AFTER, 2);
  assert.deepEqual([0, 1, 2, 3].map(shouldReveal), [false, false, true, true]);
});

const pairs = { type: 'match', pairs: [{ left: 'x', right: 'one' }, { left: 'y', right: 'two' }, { left: 'z', right: 'three' }], distractors: ['four'] };

test('match pairs: all pairs right passes; wrong, empty and distractor targets are told apart', () => {
  assert.deepEqual(pairTargets(pairs), ['one', 'two', 'three', 'four']);
  assert.equal(gradePairs(pairs, [0, 1, 2]).passed, true);
  const r = gradePairs(pairs, [1, 3, null]);
  assert.deepEqual([r.passed, r.status, r.correct, r.total], [false, ['wrong', 'wrong', 'empty'], 0, 3]);
  assert.equal(gradePairs(pairs, [0, 1, 3]).passed, false, 'a distractor is never the answer');
  assert.equal(gradePairs(pairs, []).passed, false);
});

test('match pairs: equal right-hand texts are interchangeable', () => {
  const spec = { pairs: [{ left: 'a', right: 'same' }, { left: 'b', right: 'same' }, { left: 'c', right: 'other' }] };
  assert.equal(gradePairs(spec, [1, 0, 2]).passed, true);
});

const cats = {
  type: 'match',
  categories: [{ id: 'hi', label: 'High', items: ['a', 'b'] }, { id: 'lo', label: 'Low', items: ['c'] }],
  distractors: ['d'],
};

test('match categories with distractors', () => {
  assert.deepEqual(categoryItems(cats).map((i) => [i.text, i.category]), [['a', 'hi'], ['b', 'hi'], ['c', 'lo'], ['d', null]]);
  assert.equal(gradeCategories(cats, { a: 'hi', b: 'hi', c: 'lo' }).passed, true, 'a distractor may stay unplaced');
  assert.equal(gradeCategories(cats, { a: 'hi', b: 'hi', c: 'lo', d: NO_CATEGORY }).passed, true);
  const bad = gradeCategories(cats, { a: 'lo', b: 'hi', d: 'hi' });
  assert.deepEqual(bad.items.map((i) => i.status), ['wrong', 'ok', 'empty', 'wrong']);
  assert.equal(bad.passed, false);
  assert.equal(bad.correct, 1);
  assert.equal(gradeCategories(cats, {}).passed, false);
});

const items = ['p', 'q', 'r', 's'].map((id) => ({ id, text: id.toUpperCase() }));

test('order with an answer: equality and the first wrong position', () => {
  const spec = { type: 'order', items, answer: ['p', 'q', 'r', 's'] };
  assert.equal(gradeOrder(spec, ['p', 'q', 'r', 's']).passed, true);
  const r = gradeOrder(spec, ['p', 'r', 'q', 's']);
  assert.deepEqual([r.passed, r.firstWrong, r.placed], [false, 1, [true, false, false, true]]);
  assert.equal(gradeOrder(spec, ['q', 'p', 'r', 's']).firstWrong, 0);
  assert.equal(gradeOrder(spec, ['p', 'q']).passed, false, 'an incomplete list never passes');
});

test('order with constraints: any order that satisfies them passes', () => {
  const spec = { type: 'order', items, constraints: [{ before: 'p', after: 'q' }, { before: 'q', after: 's' }] };
  assert.equal(gradeOrder(spec, ['p', 'q', 'r', 's']).passed, true);
  assert.equal(gradeOrder(spec, ['r', 'p', 's', 'q']).passed, false);
  assert.equal(gradeOrder(spec, ['p', 'r', 'q', 's']).passed, true);
  assert.equal(gradeOrder(spec, ['r', 'p', 'q', 's']).passed, true);
  const r = gradeOrder(spec, ['p', 's', 'r', 'q']);
  assert.deepEqual(r.violated, [{ before: 'q', after: 's' }]);
  assert.equal(r.firstWrong, 1, 'the earliest item that sits too early');
  assert.deepEqual(r.placed, [true, false, true, false]);
});

test('solutionOrder returns the answer or a topological order', () => {
  assert.deepEqual(solutionOrder({ items, answer: ['s', 'r', 'q', 'p'] }), ['s', 'r', 'q', 'p']);
  const spec = { items, constraints: [{ before: 's', after: 'p' }, { before: 'p', after: 'q' }] };
  const order = solutionOrder(spec);
  assert.equal(gradeOrder(spec, order).passed, true);
  assert.deepEqual(order, ['r', 's', 'p', 'q']);
  assert.equal(solutionOrder({ items, constraints: [{ before: 'p', after: 'q' }, { before: 'q', after: 'p' }] }).length, 4, 'a cycle still lists every item');
});

test('startingOrder is deterministic, complete and never already solved', () => {
  const spec = { id: 'm1-l1-s2', type: 'order', items, answer: ['p', 'q', 'r', 's'] };
  const a = startingOrder(spec);
  assert.deepEqual(startingOrder(spec), a);
  assert.deepEqual([...a].sort(), ['p', 'q', 'r', 's']);
  assert.equal(gradeOrder(spec, a).passed, false);
  for (let i = 0; i < 40; i++) {
    const s = { ...spec, id: `seed-${i}`, items: items.slice(0, 2), answer: ['p', 'q'] };
    assert.equal(gradeOrder(s, startingOrder(s)).passed, false);
  }
  const perm = shuffledIndexes(6, 'x');
  assert.deepEqual([...perm].sort(), [0, 1, 2, 3, 4, 5]);
});

test('content text that looks like an object key is an ordinary id or item', () => {
  const spec = { type: 'qc', mode: 'single', options: [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }], answer: ['a'] };
  assert.equal(gradeQc(spec, ['a', 'toString']).passed, false, 'an inherited name is an unknown id');
  assert.equal(gradeQc(spec, ['a', '__proto__']).wrong, 1);
  const place = Object.create(null);
  place.__proto__ = 'hi';
  const sp = { categories: [{ id: 'hi', label: 'High', items: ['__proto__'] }, { id: 'lo', label: 'Low', items: ['c'] }] };
  assert.equal(gradeCategories(sp, { ...place, c: 'lo' }).items[0].status, 'ok');
  assert.equal(gradeCategories(sp, Object.assign(Object.create(null), { __proto__: undefined, c: 'lo' })).items[0].status, 'empty');
});
