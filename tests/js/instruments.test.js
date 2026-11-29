import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const list = JSON.parse(fs.readFileSync(
  new URL('../../src/music_abc/assets/instruments.json', import.meta.url), 'utf8'));

// Content plan 7.3: the 26 bundled programs (the drum kit is an extra, non-program entry).
const PLAN_7_3 = [0, 4, 6, 11, 19, 21, 24, 25, 32, 40, 42, 45, 46, 48, 52, 56, 60, 65, 68, 71, 73, 78, 80, 89, 105, 109];

const melodic = list.filter((i) => !i.drums);
const drums = list.filter((i) => i.drums === true);

test('exactly 26 unique melodic programs, each 0..127 with name and family', () => {
  assert.equal(melodic.length, 26);
  assert.equal(new Set(melodic.map((i) => i.program)).size, 26);
  for (const i of melodic) {
    assert.ok(Number.isInteger(i.program) && i.program >= 0 && i.program <= 127, `program ${i.program}`);
    assert.ok(typeof i.name === 'string' && i.name.length > 0);
    assert.ok(typeof i.family === 'string' && i.family.length > 0);
  }
});

test('programs equal content plan 7.3', () => {
  assert.deepEqual(melodic.map((i) => i.program).sort((a, b) => a - b), PLAN_7_3);
});

test('exactly one drum kit entry, with name and family and no program number', () => {
  assert.equal(drums.length, 1);
  assert.ok(drums[0].name && drums[0].family);
  assert.equal('program' in drums[0], false);
  assert.equal(list.length, 27);
});
