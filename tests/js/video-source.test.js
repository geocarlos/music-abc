// video_source in every JS bridge: the shared link check (api-core.js), the web adapter and the mock.
// The Python side has the same rules (tests/test_video.py).
import test from 'node:test';
import assert from 'node:assert/strict';
import { checkVideoLink, VIDEO_MESSAGES } from '../../src/music_abc/assets/js/core/api-core.js';
import { createWebVideo } from '../../src/music_abc/assets/js/web/web-bridge.js';
import { createMockApi, MOCK_VIDEO_QUERY } from '../../src/music_abc/assets/js/bridge-mock.js';

const QUERY = 'Policy=eyJTdGF0ZW1lbnQiOltdfQ__&Signature=abc~def-ghi_&Key-Pair-Id=K2JCJMDEHXQW5F';
const GOOD = {
  ok: true, base: '/videos/m3/', query: QUERY, expires: 1767225600,
  playlist: 'index.m3u8', captions: 'captions.en.vtt', chapters: 'chapters.json',
};
const PAGE = 'https://abcmusic.gratiosoft.com/index.html';
const json = (body, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

test('a good answer becomes a link with an absolute base on the page origin', () => {
  assert.deepEqual(checkVideoLink(GOOD, 'm3', PAGE), { ...GOOD, base: 'https://abcmusic.gratiosoft.com/videos/m3/' });
});

test('a malformed answer never reaches the page', () => {
  const bad = [
    { base: '/videos/m4/' }, { base: 'https://evil.example/videos/m3/' }, { query: 'Policy=a&Signature=b' },
    { query: `${QUERY}&x=<script>` }, { expires: 'soon' }, { expires: true }, { expires: 0 }, { expires: 1.5 },
    { playlist: '../index.m3u8' }, { captions: null }, { chapters: 'https://x/y.json' }, { ok: false },
  ];
  for (const change of bad) {
    assert.deepEqual(checkVideoLink({ ...GOOD, ...change }, 'm3', PAGE),
      { ok: false, kind: 'unavailable', error: VIDEO_MESSAGES.unavailable }, JSON.stringify(change));
  }
  for (const notObj of [null, [], 'x', 3]) assert.equal(checkVideoLink(notObj, 'm3', PAGE).kind, 'unavailable');
});

test('the web adapter asks the same origin, and tells offline from unavailable', async () => {
  const urls = [];
  const ok = createWebVideo(async (url, init) => { urls.push([url, init.cache]); return json(GOOD); }, PAGE);
  assert.equal((await ok.source('m3')).base, 'https://abcmusic.gratiosoft.com/videos/m3/');
  assert.deepEqual(urls, [['api/video/m3', 'no-store']]);

  const offline = createWebVideo(async () => { throw new TypeError('Failed to fetch'); }, PAGE);
  assert.deepEqual(await offline.source('m3'), { ok: false, kind: 'offline', error: VIDEO_MESSAGES.offline });
  for (const res of [json({ ok: false }, 404), json(GOOD, 503), { ok: true, status: 200, json: async () => { throw new SyntaxError('x'); } }]) {
    assert.equal((await createWebVideo(async () => res, PAGE).source('m3')).kind, 'unavailable');
  }
});

test('video_source checks the module id before any request', async () => {
  let asked = 0;
  const api = createMockApi('');
  for (const bad of [3, null, '', 'm0', 'm100', '../m3', 'M3']) {
    const r = await api.video_source(bad);
    assert.equal(r.ok, false, String(bad));
    assert.equal(typeof r.error, 'string');
  }
  assert.equal(asked, 0);
});

test('the mock gives every module a link to the local test clip, or the failure it was asked for', async () => {
  const link = await createMockApi('', 'http://127.0.0.1:5173/index.html?mock=1').video_source('m7');
  assert.equal(link.ok, true);
  assert.equal(link.base, 'http://127.0.0.1:5173/mock-video/m7/');
  assert.equal(link.query, MOCK_VIDEO_QUERY);
  assert.deepEqual([link.playlist, link.captions, link.chapters], ['index.m3u8', 'captions.en.vtt', 'chapters.json']);
  assert.ok(link.expires > Date.now() / 1000);
  assert.equal((await createMockApi('?videofail=offline').video_source('m1')).kind, 'offline');
  assert.equal((await createMockApi('?videofail=unavailable').video_source('m1')).kind, 'unavailable');
});
