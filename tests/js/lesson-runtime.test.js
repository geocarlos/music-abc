import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compileContent, readSource } from '../../tools/lib/compile.mjs';
import { buildSteps, clampStep, findLesson, pastStepMode, substituteTokens, tokenValues } from '../../src/music_abc/assets/js/lesson/lesson-model.js';
import { clearSessions, sessionFor } from '../../src/music_abc/assets/js/lesson/sessions.js';
import { createLoader, LoadError } from '../../src/music_abc/assets/js/lesson/loader.js';
import { registerType, getType, knownTypes, unregisterType } from '../../src/music_abc/assets/js/exercises/types/index.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const instruments = JSON.parse(fs.readFileSync(path.join(root, 'src/music_abc/assets/instruments.json'), 'utf8'));
const built = compileContent(readSource(path.join(here, 'fixtures', 'content')), { instruments });
const out = (name) => JSON.parse(built.outputs.get(name));

test('the fixture content compiles (guards the shapes this runtime reads)', () => {
  assert.ok(built.ok, JSON.stringify(built.errors));
});

test('tokens: personalization wins, then defaults, then the token name', () => {
  const manifest = { tokens: { style: 'folk', instrument: 'piano' } };
  assert.deepEqual(tokenValues(manifest, null), { style: 'folk', instrument: 'piano' });
  assert.deepEqual(tokenValues(manifest, { style: ' jazz ', instrument: '' }), { style: 'jazz', instrument: 'piano' });
  assert.deepEqual(tokenValues({}, null), { style: 'style', instrument: 'instrument' });
});

test('tokens: a stored instrument program number shows as its name (unknown programs use the default)', () => {
  const manifest = { tokens: { style: 'folk', instrument: 'piano' } };
  const programs = instruments.filter((i) => Number.isInteger(i.program));
  const violin = programs.find((i) => i.name.toLowerCase().includes('violin'));
  assert.ok(violin);
  assert.equal(tokenValues(manifest, { instrument: violin.program }, programs).instrument, violin.name);
  assert.equal(tokenValues(manifest, { instrument: 127 }, programs.filter((i) => i.program !== 127)).instrument, 'piano');
  assert.equal(tokenValues(manifest, { instrument: violin.program }).instrument, 'piano', 'no list given: default');
  assert.equal(tokenValues(manifest, { instrument: 'flute' }, programs).instrument, 'flute', 'a text value still works');
});

test('substituteTokens returns text and never interprets markup', () => {
  const v = { style: '<b>x</b>', instrument: 'flute' };
  assert.equal(substituteTokens('A {{style}} tune for {{ instrument }}; {{other}}', v), 'A <b>x</b> tune for flute; {{other}}');
});

test('buildSteps splits the fixture lessons at the exercises, ids from the compiled content', () => {
  const manifest = out('manifest.json');
  const lesson = out('lessons/m2-l2.json');
  const found = findLesson(manifest, 'm2-l2');
  const { steps, reading, problems } = buildSteps(lesson, found.lesson);
  assert.deepEqual(problems, []);
  assert.deepEqual(reading, []);
  assert.deepEqual(steps.map((s) => [s.index, s.id, s.required, s.spec.type]), [[1, 'm2-l2-s1', true, 'fix'], [2, 'm2-l2-s2', false, 'prompt']]);
  assert.equal(steps[1].blocks.length, 1); // the key point right before step 2
  assert.equal(steps[1].blocks[0].keyPoint, true);
});

test('buildSteps: blocks after the last exercise join the last step; no exercise means reading only', () => {
  const lesson = { blocks: [{ kind: 'text', html: 'a' }, { kind: 'exercise', spec: { id: 'm1-l1-s1', type: 'qc' } }, { kind: 'example', abc: 'X:1' }] };
  const { steps } = buildSteps(lesson, { steps: [{ id: 'm1-l1-s1' }] });
  assert.equal(steps.length, 1);
  assert.deepEqual(steps[0].blocks.map((b) => b.kind), ['text', 'example']);
  const r = buildSteps({ blocks: [{ kind: 'text', html: 'a' }] }, { steps: [] });
  assert.equal(r.steps.length, 0);
  assert.equal(r.reading.length, 1);
});

test('pastStepMode: a step with no text is a plain line; otherwise open only if the learner moved on or opened it', () => {
  const withText = { id: 'm1-l1-s1', blocks: [{ kind: 'text', html: 'a' }] };
  const empty = { id: 'm1-l1-s2', blocks: [] };
  assert.equal(pastStepMode(empty, new Set(['m1-l1-s2'])), 'line', 'an open record does not make an empty step a box');
  assert.equal(pastStepMode({ id: 'x' }), 'line');
  assert.equal(pastStepMode(withText, new Set()), 'closed');
  assert.equal(pastStepMode(withText), 'closed');
  assert.equal(pastStepMode(withText, new Set(['m1-l1-s1'])), 'open');
});

test('sessions keep the open steps of a lesson until they are cleared', () => {
  const s = sessionFor('m1-l1-open-test');
  assert.ok(s.open instanceof Set);
  s.open.add('m1-l1-s1');
  assert.ok(sessionFor('m1-l1-open-test').open.has('m1-l1-s1'), 'the same session comes back on the next step');
  clearSessions();
  assert.equal(sessionFor('m1-l1-open-test').open.size, 0, 'a progress reset forgets them');
});

test('findLesson finds checkpoints; clampStep keeps a step in range', () => {
  const manifest = out('manifest.json');
  assert.equal(findLesson(manifest, 'm2-cp').lesson.id, 'm2-cp');
  assert.equal(findLesson(manifest, 'm9-l1'), null);
  assert.deepEqual([clampStep(0, 3), clampStep(2, 3), clampStep(9, 3), clampStep(5, 0), clampStep(1.5, 3)], [1, 2, 3, 1, 1]);
});

function fakeFetch(files, calls = []) {
  return async (url) => {
    calls.push(url);
    if (!(url in files)) return { ok: false, status: 404, json: async () => { throw new Error('no'); } };
    return { ok: true, status: 200, json: async () => files[url] };
  };
}

test('loader caches, validates and does not cache failures', async () => {
  const calls = [];
  const files = { 'content/manifest.json': out('manifest.json'), 'content/lessons/m2-l1.json': out('lessons/m2-l1.json') };
  const loader = createLoader({ fetchFn: fakeFetch(files, calls) });
  await loader.manifest(); await loader.manifest();
  await loader.lesson('m2-l1'); await loader.lesson('m2-l1');
  assert.equal(calls.length, 2);
  await assert.rejects(loader.lesson('m2-l2'), (e) => e instanceof LoadError && e.code === 'missing');
  files['content/lessons/m2-l2.json'] = out('lessons/m2-l2.json');
  assert.equal((await loader.lesson('m2-l2')).id, 'm2-l2');
});

test('loader rejects bad ids before fetching and wrong shapes', async () => {
  const calls = [];
  const loader = createLoader({ fetchFn: fakeFetch({ 'content/manifest.json': { nope: 1 }, 'content/lessons/m2-l1.json': { id: 'm2-l2', blocks: [] } }, calls) });
  await assert.rejects(loader.lesson('../manifest'), (e) => e.code === 'invalid');
  assert.equal(calls.length, 0);
  await assert.rejects(loader.manifest(), (e) => e.code === 'invalid');
  await assert.rejects(loader.lesson('m2-l1'), (e) => e.code === 'invalid');
});

test('registry: unknown types are null, duplicates throw, ifMissing keeps the first', () => {
  const def = { mount() {}, grade() {} };
  assert.equal(getType('zz-test'), null);
  assert.equal(registerType('zz-test', def), true);
  assert.equal(getType('zz-test'), def);
  assert.throws(() => registerType('zz-test', def), /already registered/);
  assert.equal(registerType('zz-test', { mount() {}, grade() {} }, { ifMissing: true }), false);
  assert.ok(knownTypes().includes('zz-test'));
  assert.throws(() => registerType('zz-bad', { mount() {} }), TypeError);
  unregisterType('zz-test');
  assert.equal(getType('zz-test'), null);
});
