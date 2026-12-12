import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { knownTypes } from '../../src/music_abc/assets/js/exercises/types/index.js';
import '../../src/music_abc/assets/js/exercises/types/builtin.js';
import { generateQuestions } from '../../src/music_abc/assets/js/validators/ear.js';
import { loadAbcjs } from './helpers/load-abcjs.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '..', '..');
const SRC = path.join(here, 'fixtures', 'content-ear');
const abcjs = loadAbcjs();

test('the build and ear dev course builds and lints clean and its steps generate playable questions', () => {
  assert.ok(knownTypes().includes('build') && knownTypes().includes('ear'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'abc-ear-'));
  try {
    const run = (tool, ...args) => spawnSync(process.execPath, [path.join(repo, 'tools', tool), '--src', SRC, '--report', path.join(dir, `${tool}.json`), ...args], { encoding: 'utf8' });
    const build = run('content-build.mjs', '--out', path.join(dir, 'out'));
    assert.equal(build.status, 0, build.stdout + build.stderr);
    assert.doesNotMatch(build.stdout + build.stderr, /warning/);
    const lint = run('content-lint.mjs');
    assert.equal(lint.status, 0, lint.stdout + lint.stderr);
    assert.match(lint.stdout, /0 warning\(s\)/);
    const types = new Set();
    const kinds = new Set();
    for (const f of fs.readdirSync(path.join(dir, 'out', 'lessons'))) {
      const lesson = JSON.parse(fs.readFileSync(path.join(dir, 'out', 'lessons', f), 'utf8'));
      for (const b of lesson.blocks) {
        if (b.kind !== 'exercise') continue;
        types.add(b.spec.type);
        if (b.spec.type !== 'ear') continue;
        kinds.add(b.spec.kind);
        assert.ok(b.spec.audioAlt, `${b.spec.id} has audioAlt`);
        const qs = generateQuestions(b.spec, b.spec.seed ?? 1);
        assert.equal(qs.length, b.spec.rounds);
        for (const q of qs) assert.deepEqual(abcjs.parseOnly(q.abc)[0].warnings || [], [], `${b.spec.id} round ${q.index + 1}`);
      }
    }
    assert.deepEqual([...types].sort(), ['build', 'ear']);
    assert.deepEqual([...kinds].sort(), ['chord', 'direction', 'interval', 'mode', 'progression', 'scale']);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
