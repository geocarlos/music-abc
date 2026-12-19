import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

// The CloudFront Function source, with the table substituted the way infra/app.py does it.
const fixture = JSON.parse(fs.readFileSync(new URL('./fixtures/web-sample-fallback.json', import.meta.url), 'utf8'));
const source = fs.readFileSync(new URL('../../infra/cloudfront/sample-fallback.js', import.meta.url), 'utf8');
const fn = new Function(source.replace('__SAMPLE_TABLE__', JSON.stringify(fixture.table))
  + '\nreturn { resolveFolder, rewrite, handler, parseNote };')();

test('the function resolves every instrument and pitch the way sample_candidates does', () => {
  for (const [name, row] of Object.entries(fixture.expected)) {
    assert.equal(row.length, 128, name);
    for (let midi = 0; midi < 128; midi += 1) {
      const idx = parseInt(row[midi], 36);
      const want = idx === 0 ? null : fixture.folders[idx];
      assert.equal(fn.resolveFolder(fixture.table, name, midi), want, `${name} ${midi}`);
    }
  }
});

test('the fixture covers every GM instrument and the drum kit', () => {
  assert.equal(Object.keys(fixture.expected).length, 129);
  assert.ok(fixture.expected.percussion);
  assert.ok(fixture.expected.acoustic_grand_piano);
});

test('a request is rewritten to the bundled voice in range, else to the piano, else left alone', () => {
  assert.equal(fn.rewrite('/sf/violin-mp3/G4.mp3'), '/sf/violin-mp3/G4.mp3'); // 67 is in the violin range
  assert.equal(fn.rewrite('/sf/violin-mp3/C2.mp3'), '/sf/acoustic_grand_piano-mp3/C2.mp3'); // 36 is below it
  assert.equal(fn.rewrite('/sf/violin-mp3/C-1.mp3'), '/sf/violin-mp3/C-1.mp3'); // below the piano: no sample
  assert.equal(fn.rewrite('/sf/accordion-mp3/C4.mp3'), '/sf/accordion-mp3/C4.mp3');
  assert.equal(fn.rewrite('/sf/flute-mp3/C2.mp3'), '/sf/acoustic_grand_piano-mp3/C2.mp3');
  assert.equal(fn.rewrite('/sf/percussion-mp3/C2.mp3'), '/sf/percussion-mp3/C2.mp3'); // outside the drum map
});

test('an alias program is played by its bundled representative, as on the desktop', () => {
  // Program 1 (bright acoustic piano) is not bundled; the piano plays it.
  assert.equal(fn.rewrite('/sf/bright_acoustic_piano-mp3/C4.mp3'), '/sf/acoustic_grand_piano-mp3/C4.mp3');
});

test('anything that is not a sample request, or not a GM name, is left unchanged', () => {
  for (const uri of ['/sf/../secret.mp3', '/sf/violin-mp3/C4.wav', '/index.html', '/sf/constructor-mp3/C4.mp3',
    '/sf/__proto__-mp3/C4.mp3', '/sf/violin-mp3/H4.mp3', '/sf/violin-mp3/C4.mp3/x']) {
    assert.equal(fn.rewrite(uri), uri, uri);
  }
});

test('the note parser matches the desktop (C4 is 60, C-1 is 0, G9 is 127; bad names are -1)', () => {
  assert.equal(fn.parseNote('C4'), 60);
  assert.equal(fn.parseNote('Db4'), 61);
  assert.equal(fn.parseNote('C-1'), 0);
  assert.equal(fn.parseNote('G9'), 127);
  assert.equal(fn.parseNote('C#4'), -1);
  assert.equal(fn.parseNote('c4'), -1);
});

test('the handler returns the request with its uri rewritten', () => {
  const req = fn.handler({ request: { uri: '/sf/violin-mp3/C2.mp3', headers: {} } });
  assert.equal(req.uri, '/sf/acoustic_grand_piano-mp3/C2.mp3');
  assert.deepEqual(req.headers, {});
});
