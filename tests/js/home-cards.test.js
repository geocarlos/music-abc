// Home module cards, rendered with the real view in the fake DOM: locked cards stay short, and no card text is forced onto one line.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { installFakeDom } from './helpers/fake-dom.js';
import { setStrings } from '../../src/music_abc/assets/js/core/i18n.js';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const assets = path.join(repo, 'src', 'music_abc', 'assets');
setStrings(JSON.parse(fs.readFileSync(path.join(assets, 'strings', 'en.json'), 'utf8')));
const dom = installFakeDom();
test.after(() => dom.restore());

// A small course: three modules; on fresh progress the second and third are locked (modules 1 to 3 open in order).
// The third has 3 lesson steps plus 1 checkpoint step, so its size reads "4 steps".
const lesson = (mod, n, steps) => ({ id: `m${mod}-l${n}`, title: `Lesson ${mod}.${n}`, steps: Array.from({ length: steps }, (_, i) => ({ id: `m${mod}-l${n}-s${i + 1}` })), estimatedMinutes: 10 });
const manifest = {
  modules: [
    { id: 'm1', n: 1, title: 'First module', lessons: [lesson(1, 1, 2)] },
    { id: 'm2', n: 2, title: 'Second module with a long title', lessons: [lesson(2, 1, 2)], checkpoint: { id: 'm2-cp', title: 'Second checkpoint', steps: [{ id: 'm2-cp-s1' }], estimatedMinutes: 5 } },
    { id: 'm3', n: 3, title: 'Third module', lessons: [lesson(3, 1, 3)], checkpoint: { id: 'm3-cp', title: 'Third checkpoint', steps: [{ id: 'm3-cp-s1' }], estimatedMinutes: 5 } },
  ],
};

async function renderCards(progress) {
  const { renderHome } = await import('../../src/music_abc/assets/js/shell/home.js');
  const main = dom.document.createElement('main');
  dom.document.body.append(main);
  const store = { get: (k) => (k === 'progress' ? progress : k === 'preview' ? false : undefined), subscribe: () => () => {} };
  const view = renderHome(main, { store, loader: { manifest: () => Promise.resolve(manifest) } });
  await new Promise((r) => setTimeout(r, 20));
  const html = main.innerHTML;
  view.dispose();
  main.remove();
  return html.split('<li class="card ').slice(1).map((c) => c.slice(0, c.indexOf('</li>')));
}

test('a locked module nobody started shows its size and what opens it, as plain text, with no checkpoint line', async () => {
  const cards = await renderCards({ lessons: {}, steps: {}, checkpoints: {} });
  const locked = cards.find((c) => c.includes('Third module'));
  assert.ok(locked, 'the third card exists');
  assert.match(locked, /card--locked/);
  assert.match(locked, /4 steps · about \d+ min/);
  assert.match(locked, /Opens after /);
  assert.doesNotMatch(locked, /<a /, 'no link on a locked card');
  assert.doesNotMatch(locked, /Checkpoint/, 'no checkpoint line on a locked card');
  assert.doesNotMatch(locked, /Locked: finish/, 'the lock reason is not repeated');
});

test('an open module still shows its steps, time, checkpoint and button', async () => {
  const cards = await renderCards({ lessons: {}, steps: {}, checkpoints: {} });
  const open = cards.find((c) => c.includes('First module'));
  assert.match(open, /0 of 2 steps done/);
  assert.match(open, /class="btn"[^>]*>Start</);
});

test('card meta text may wrap: no nowrap rule on it', () => {
  const css = fs.readFileSync(path.join(assets, 'app.css'), 'utf8');
  for (const sel of ['.meta-seg', '.card-meta', '.card-unlock', '.card-lesson']) {
    const rules = [...css.matchAll(new RegExp(`${sel.replace('.', '\\.')}\\s*\\{([^}]*)\\}`, 'g'))].map((m) => m[1]);
    for (const r of rules) assert.doesNotMatch(r, /white-space:\s*nowrap/, `${sel} must not be nowrap (long text spilled past the card)`);
  }
});

test('a module with a video gets a "Watch the video" link on its card, locked or not; others get none', async () => {
  const saved = structuredClone(manifest.modules);
  manifest.modules[0].video = { minutes: 4 };
  manifest.modules[2].video = { minutes: 3 };
  try {
    const [first, second, third] = await renderCards({});
    assert.match(first, /class="btn card-video"[^>]*href="#\/video\/m1"|href="#\/video\/m1"[^>]*class="btn card-video"/);
    assert.match(first, /Watch the video \(4 min\)/);
    assert.doesNotMatch(second, /card-video/);
    assert.match(third, /card--locked/);
    assert.match(third, /href="#\/video\/m3"/); // a locked module's video is a preview
    assert.doesNotMatch(first, /btn primary/); // the video link never competes with the page's one primary action
  } finally {
    manifest.modules.splice(0, manifest.modules.length, ...saved);
  }
});
