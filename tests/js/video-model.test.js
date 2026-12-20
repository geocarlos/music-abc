// Pure helpers of the module video page (src/music_abc/assets/js/video/video-model.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  partSeek, partView,
  clock, isFirstLesson, MIN_REFRESH_MS, moduleVideo, parseChapters, playbackMode, REFRESH_BEFORE_MS, refreshDelay,
  signedUrl, videoOf, withSignature, lessonPart, groupChapters,
} from '../../src/music_abc/assets/js/video/video-model.js';

const link = { base: 'https://site.example/videos/m3/', query: 'Policy=p&Signature=s&Key-Pair-Id=K' };

test('a module has a video only with a whole number of minutes in the manifest', () => {
  const manifest = { modules: [{ id: 'm1', video: { minutes: 4 } }, { id: 'm2' }, { id: 'm3', video: { minutes: 0 } }, { id: 'm4', video: { minutes: '4' } }] };
  assert.deepEqual(moduleVideo(manifest, 'm1'), { minutes: 4 });
  for (const id of ['m2', 'm3', 'm4', 'm9']) assert.equal(moduleVideo(manifest, id), null, id);
  assert.equal(moduleVideo(null, 'm1'), null);
  assert.equal(videoOf(undefined), null);
});

test('the first lesson of a module is the one that links to the video', () => {
  const m = { lessons: [{ id: 'm3-l1' }, { id: 'm3-l2' }], checkpoint: { id: 'm3-cp' } };
  assert.equal(isFirstLesson(m, 'm3-l1'), true);
  assert.equal(isFirstLesson(m, 'm3-l2'), false);
  assert.equal(isFirstLesson(m, 'm3-cp'), false);
  assert.equal(isFirstLesson({ lessons: [] }, 'm3-l1'), false);
});

test('the signature goes on every file of the video and nowhere else', () => {
  assert.equal(signedUrl(link, 'index.m3u8'), `${link.base}index.m3u8?${link.query}`);
  assert.equal(withSignature(`${link.base}seg-004.m4s`, link), `${link.base}seg-004.m4s?${link.query}`);
  // a renewed link replaces the old signature on the playlist address hls.js remembers
  assert.equal(withSignature(`${link.base}index.m3u8?Policy=old&Signature=old&Key-Pair-Id=K`, link), `${link.base}index.m3u8?${link.query}`);
  assert.equal(withSignature('https://site.example/videos/m4/seg-001.m4s', link), 'https://site.example/videos/m4/seg-001.m4s');
  assert.equal(withSignature('https://other.example/x', link), 'https://other.example/x');
});

test('the link is renewed ten minutes before it expires, and never in a tight loop', () => {
  const now = 1_000_000_000_000;
  assert.equal(refreshDelay(now / 1000 + 6 * 3600, now), 6 * 3600 * 1000 - REFRESH_BEFORE_MS);
  assert.equal(refreshDelay(now / 1000 + 60, now), MIN_REFRESH_MS);
  assert.equal(refreshDelay(0, now), MIN_REFRESH_MS);
});

test('chapters are read from chapters.json; anything malformed gives no list', () => {
  const good = { duration: 240, chapters: [{ start: 0, title: 'Intro' }, { start: 75.5, title: ' Notes ' }] };
  assert.deepEqual(parseChapters(good), [{ start: 0, title: 'Intro' }, { start: 75.5, title: 'Notes' }]);
  const bad = [
    null, {}, { chapters: 'x' }, { chapters: [{ start: 0 }] }, { chapters: [{ start: -1, title: 'a' }] },
    { chapters: [{ start: 10, title: 'a' }, { start: 5, title: 'b' }] }, { duration: 60, chapters: [{ start: 60, title: 'a' }] },
    { chapters: [{ start: '0', title: 'a' }] },
  ];
  for (const b of bad) assert.deepEqual(parseChapters(b), [], JSON.stringify(b));
});

test('chapter times read like a video description', () => {
  assert.equal(clock(0), '0:00');
  assert.equal(clock(75.9), '1:15');
  assert.equal(clock(3725), '1:02:05');
});

test('hls.js (a blob: MediaSource) is preferred; Safari plays HLS itself; otherwise there is no player', () => {
  assert.equal(playbackMode({ mseSupported: true, nativeHls: true }), 'mse');
  assert.equal(playbackMode({ mseSupported: false, nativeHls: true }), 'native');
  assert.equal(playbackMode({ mseSupported: false, nativeHls: false }), 'none');
});

test('a lesson part comes from video.lessons, only when the module has a video', () => {
  const m = { video: { minutes: 5, lessons: { 'm3-l3': { start: 138, end: 197 }, 'm3-l4': { start: 9, end: 9 } } } };
  assert.deepEqual(lessonPart(m, 'm3-l3'), { start: 138, end: 197 });
  assert.equal(lessonPart(m, 'm3-l4'), null);
  assert.equal(lessonPart(m, 'm3-l1'), null);
  assert.equal(lessonPart({ lessons: [] }, 'm3-l3'), null);
});

test('chapters are grouped under the lesson whose part holds them, in video order', () => {
  const chapters = [{ start: 0, title: 'Welcome back' }, { start: 13, title: 'Beat' }, { start: 63, title: 'Meter' },
    { start: 117, title: 'Compound' }, { start: 249, title: 'Quiz' }];
  const parts = { 'm3-l1': { start: 13, end: 63 }, 'm3-l2': { start: 63, end: 138 }, 'm3-cp': { start: 249, end: 295 } };
  const groups = groupChapters(chapters, parts, ['m3-l1', 'm3-l2', 'm3-cp']);
  assert.deepEqual(groups.map((g) => [g.lessonId, g.chapters.map((c) => c.title)]),
    [[null, ['Welcome back']], ['m3-l1', ['Beat']], ['m3-l2', ['Meter', 'Compound']], ['m3-cp', ['Quiz']]]);
  assert.deepEqual(groupChapters(chapters.slice(0, 2), undefined, ['m3-l1']), [{ lessonId: null, chapters: chapters.slice(0, 2) }]);
});

test('partView shows the time inside the part, from 0 to its length', () => {
  const part = { start: 54, end: 99 };
  assert.deepEqual(partView(54, part), { at: 0, len: 45, ended: false, before: false });
  assert.deepEqual(partView(60.5, part), { at: 6.5, len: 45, ended: false, before: false });
  assert.deepEqual(partView(99, part), { at: 45, len: 45, ended: true, before: false });
  assert.deepEqual(partView(120, part), { at: 45, len: 45, ended: true, before: false });
  assert.deepEqual(partView(0, part), { at: 0, len: 45, ended: false, before: true }, 'the whole video at 0:00 is before the part');
  assert.equal(partView(53.8, part).before, false, 'a hair before the start (a keyframe) is not moved');
  assert.equal(partView(NaN, part).at, 0);
});

test('partSeek maps the part timeline to the video and keeps it inside the part', () => {
  const part = { start: 54, end: 99 };
  assert.equal(partSeek(0, part), 54);
  assert.equal(partSeek('10.5', part), 64.5);
  assert.equal(partSeek(45, part), 99);
  assert.equal(partSeek(500, part), 99);
  assert.equal(partSeek(-3, part), 54);
  assert.equal(partSeek('x', part), 54);
});
