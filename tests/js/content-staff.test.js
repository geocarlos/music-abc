import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { knownTypes } from '../../src/music_abc/assets/js/exercises/types/index.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '..', '..');
const SRC = path.join(here, 'fixtures', 'content-staff');

test('the staff widget is registered', () => {
  assert.ok(knownTypes().includes('staff'));
});

test('the staff dev course builds and lints clean, and covers place mode, name mode, the fallback and both target forms', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'abc-staff-'));
  try {
    const run = (tool, ...args) => spawnSync(process.execPath, [path.join(repo, 'tools', tool), '--src', SRC, '--report', path.join(dir, `${tool}.json`), ...args], { encoding: 'utf8' });
    const build = run('content-build.mjs', '--out', path.join(dir, 'out'));
    assert.equal(build.status, 0, build.stdout + build.stderr);
    assert.doesNotMatch(build.stdout + build.stderr, /warning/);
    const lint = run('content-lint.mjs');
    assert.equal(lint.status, 0, lint.stdout + lint.stderr);
    assert.match(lint.stdout, /0 warning\(s\)/);
    const steps = [];
    for (const f of fs.readdirSync(path.join(dir, 'out', 'lessons'))) {
      const lesson = JSON.parse(fs.readFileSync(path.join(dir, 'out', 'lessons', f), 'utf8'));
      for (const b of lesson.blocks) if (b.kind === 'exercise') steps.push(b.spec);
    }
    assert.ok(steps.every((s) => s.type === 'staff'));
    assert.deepEqual([...new Set(steps.map((s) => s.mode))].sort(), ['name', 'place']);
    assert.ok(steps.some((s) => s.fallback === 'choices' && Array.isArray(s.choices)), 'a step with the choice fallback declared');
    assert.ok(steps.some((s) => typeof s.targetAbc === 'string'));
    assert.ok(steps.some((s) => s.clef === 'bass') && steps.some((s) => s.key === 'D'));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('the content spec refuses staff steps that depend on placement or cannot be drawn', async () => {
  const { validateExercise } = await import('../../src/music_abc/assets/js/validators/spec.js');
  const base = { type: 'staff', id: 'm1-l1-s1', prompt: 'p', mode: 'place', clef: 'treble', targets: ['E4'] };
  const instruments = JSON.parse(fs.readFileSync(new URL('../../src/music_abc/assets/instruments.json', import.meta.url), 'utf8'));
  const opts = { instruments, file: 'm1-l1.md', lesson: 'm1-l1' };
  const codes = (over) => validateExercise({ ...base, ...over }, opts).filter((p) => p.severity === 'error').map((p) => p.code);
  assert.deepEqual(codes({}), []);
  assert.ok(codes({ fallback: false }).includes('staff_fallback'));
  assert.ok(codes({ key: 'D#' }).includes('staff_key'));
  assert.ok(codes({ targets: ['E9'] }).includes('staff_range'));
  assert.ok(codes({ choices: ['E4', 'H1'] }).includes('staff_choice'));
  assert.ok(codes({ rhythm: true }).includes('staff_rhythm'), 'rhythm needs targetAbc');
  assert.ok(codes({ targets: Array.from({ length: 65 }, () => 'E4') }).includes('staff_targets'));
});

test('the lint refuses staff steps that cannot be solved (rests-only targetAbc, out of range, dotted rhythm)', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'abc-staff-bad-'));
  try {
    const src = path.join(dir, 'src');
    fs.cpSync(SRC, src, { recursive: true });
    const file = path.join(src, 'm01-staff', '01-place.md');
    const fence = '`'.repeat(3);
    const bad = (n, abcBody, extra = '') => `\n${fence}exercise\ntype: staff\nid: m1-l1-s${n}\nprompt: "p"\nmode: place\nclef: treble\n${extra}targetAbc: |\n  X:1\n  M:4/4\n  L:1/4\n  K:C\n  ${abcBody} |]\n${fence}\n`;
    fs.appendFileSync(file, bad(6, 'z4') + bad(7, "c''''") + bad(8, 'C3 D', 'rhythm: true\n'));
    const r = spawnSync(process.execPath, [path.join(repo, 'tools', 'content-lint.mjs'), '--src', src, '--report', path.join(dir, 'r.json')], { encoding: 'utf8' });
    assert.notEqual(r.status, 0, r.stdout);
    for (const code of ['staff_targets', 'staff_range', 'staff_duration']) assert.match(r.stdout + r.stderr, new RegExp(code), code);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
