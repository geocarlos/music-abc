import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { knownTypes } from '../../src/music_abc/assets/js/exercises/types/index.js';
import '../../src/music_abc/assets/js/exercises/types/builtin.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '..', '..');
const SRC = path.join(here, 'fixtures', 'content-choice');

test('the choice widgets are registered (real qc replaces the mock)', () => {
  for (const type of ['qc', 'listen', 'match', 'order']) assert.ok(knownTypes().includes(type), type);
});

test('the choice dev course builds and lints clean, with every choice widget used', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'abc-choice-'));
  try {
    const run = (tool, ...args) => spawnSync(process.execPath, [path.join(repo, 'tools', tool), '--src', SRC, '--report', path.join(dir, `${tool}.json`), ...args], { encoding: 'utf8' });
    const build = run('content-build.mjs', '--out', path.join(dir, 'out'));
    assert.equal(build.status, 0, build.stdout + build.stderr);
    assert.doesNotMatch(build.stdout + build.stderr, /warning/);
    const lint = run('content-lint.mjs');
    assert.equal(lint.status, 0, lint.stdout + lint.stderr);
    assert.match(lint.stdout, /0 warning\(s\)/);
    const types = new Set();
    for (const f of fs.readdirSync(path.join(dir, 'out', 'lessons'))) {
      const lesson = JSON.parse(fs.readFileSync(path.join(dir, 'out', 'lessons', f), 'utf8'));
      for (const b of lesson.blocks) if (b.kind === 'exercise') types.add(b.spec.type);
    }
    assert.deepEqual([...types].sort(), ['listen', 'match', 'order', 'qc']);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('mountClip hands back the example block so the widget can destroy it, and survives a failing factory', async () => {
  const { mountClip } = await import('../../src/music_abc/assets/js/exercises/types/qc.js');
  const made = [];
  const block = mountClip({}, 'X:1', 'label', { audioAvailable: false }, (box, o) => { made.push(o); return { destroy() { made.push('destroyed'); } }; });
  block.destroy();
  assert.deepEqual(made, [{ abc: 'X:1', label: 'label', audioAvailable: false }, 'destroyed']);
  const warn = console.warn;
  console.warn = () => {};
  try { assert.equal(mountClip({}, 'X:1', 'l', {}, () => { throw new Error('no abcjs'); }), null); } finally { console.warn = warn; }
});
