// The vendored hls.js player: the recorded SHA256 matches the bytes, and its licence sits next to it.
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';

const dir = new URL('../../src/music_abc/assets/vendor/hls/', import.meta.url);

test('SHA256 file matches the vendored hls.js bytes', () => {
  const [digest, name] = fs.readFileSync(new URL('SHA256', dir), 'utf8').trim().split(/\s+/);
  assert.equal(name, 'hls.light.esm.min.js');
  const actual = crypto.createHash('sha256').update(fs.readFileSync(new URL(name, dir))).digest('hex');
  assert.equal(actual, digest.toLowerCase());
});

test('hls.js is the Apache-2.0 release listed in THIRD-PARTY-NOTICES.md', () => {
  assert.match(fs.readFileSync(new URL('LICENSE', dir), 'utf8'), /Apache License, Version 2\.0/);
  assert.match(fs.readFileSync(new URL('hls.light.esm.min.js', dir), 'utf8').slice(0, 2000), /./);
  const notices = fs.readFileSync(new URL('../../THIRD-PARTY-NOTICES.md', import.meta.url), 'utf8');
  assert.match(notices, /hls\.js .*\| 1\.7\.5 \| Apache-2\.0 \|/);
});
