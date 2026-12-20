// The lesson parts of each module video (content/course.yml video.lessons) must start and end on the published
// chapters (video/out/publish/<id>/chapters.json, written by video/publish.py). video/out is not in git: without it
// (CI, a fresh checkout) this test skips; after a re-render, run publish.py and this test shows parts that moved.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const manifest = JSON.parse(fs.readFileSync(new URL('../../src/music_abc/assets/content/manifest.json', import.meta.url), 'utf8'));
const publish = new URL('../../video/out/publish/', import.meta.url);

for (const m of manifest.modules.filter((x) => x.video && x.video.lessons)) {
  const file = new URL(`${m.id}/chapters.json`, publish);
  test(`${m.id}: lesson parts start and end on chapters`, { skip: fs.existsSync(file) ? false : 'no local publish output' }, () => {
    const ch = JSON.parse(fs.readFileSync(file, 'utf8'));
    const marks = new Set(ch.chapters.map((c) => Math.round(c.start)));
    for (const [lid, part] of Object.entries(m.video.lessons)) {
      assert.ok(marks.has(part.start), `${lid} starts at ${part.start}, not on a chapter`);
      assert.ok(marks.has(part.end) || Math.abs(part.end - ch.duration) <= 1, `${lid} ends at ${part.end}, not on a chapter or the end`);
    }
  });
}
