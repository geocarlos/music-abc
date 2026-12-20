// The module video page's states, in the fake DOM (playback itself is checked by `npm run smoke:web`).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { installFakeDom } from './helpers/fake-dom.js';
import { setStrings } from '../../src/music_abc/assets/js/core/i18n.js';

setStrings(JSON.parse(fs.readFileSync(new URL('../../src/music_abc/assets/strings/en.json', import.meta.url), 'utf8')));
const dom = installFakeDom();
test.after(() => dom.restore());

const lesson = (id) => ({ id, title: `Lesson ${id}`, steps: [{ id: `${id}-s1` }] });
const manifest = { modules: [
  { id: 'm1', title: 'First', video: { minutes: 4 }, lessons: [lesson('m1-l1')] },
  { id: 'm2', title: 'Second', lessons: [lesson('m2-l1')] },
] };

async function mount(id, answers) {
  const { mountVideo } = await import('../../src/music_abc/assets/js/video/video-view.js');
  const asked = [];
  const api = { video_source: async (m) => { asked.push(m); return answers.shift(); } };
  const main = dom.document.createElement('main');
  const heading = dom.document.createElement('h1');
  dom.document.body.append(main);
  const store = { get: (k) => (k === 'progress' ? {} : undefined) };
  const view = mountVideo(main, { name: 'video', id }, { api, store, heading, loader: { manifest: async () => manifest } });
  await new Promise((r) => setTimeout(r, 30));
  return { main, heading, asked, view };
}

test('offline: the page says videos need a connection, and Retry asks again', async () => {
  const offline = { ok: false, kind: 'offline', error: 'x' };
  const { main, heading, asked, view } = await mount('m1', [offline, offline]);
  assert.equal(heading.textContent, 'Module 1 video: First');
  assert.match(main.textContent, /Videos need an internet connection\./);
  assert.match(main.innerHTML, /role="alert"/);
  const retry = [...main.querySelectorAll('button')].find((b) => b.textContent === 'Retry');
  assert.ok(retry);
  retry.click();
  await new Promise((r) => setTimeout(r, 30));
  assert.deepEqual(asked, ['m1', 'm1']);
  assert.match(main.innerHTML, /href="#\/lesson\/m1-l1\/1"/); // into the module
  view.dispose();
  main.remove();
});

test('any other failure says the video is not available', async () => {
  const { main, view } = await mount('m1', [{ ok: false, kind: 'unavailable', error: 'x' }]);
  assert.match(main.textContent, /This video is not available right now\./);
  view.dispose();
  main.remove();
});

test('a module without a video makes no request', async () => {
  const { main, asked, view } = await mount('m2', []);
  assert.deepEqual(asked, []);
  assert.match(main.textContent, /This module has no video yet\./);
  assert.match(main.innerHTML, /href="#\/home"/);
  view.dispose();
  main.remove();
});
