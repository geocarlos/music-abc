// Platform-only elements: the web build must not show what only the desktop can do (a folder on disk, Show in Explorer,
// the Windows key store, the offline sound bank), and the desktop must not show the browser's wording.
// The real views are mounted in the fake DOM as each platform, and their text and controls are checked.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { installFakeDom } from './helpers/fake-dom.js';
import { setPlatform, setStrings, t } from '../../src/music_abc/assets/js/core/i18n.js';
import { hasFileFolder, isWeb } from '../../src/music_abc/assets/js/core/platform.js';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const strings = JSON.parse(fs.readFileSync(path.join(repo, 'src', 'music_abc', 'assets', 'strings', 'en.json'), 'utf8'));
setStrings(strings);
const dom = installFakeDom();
test.after(() => { setPlatform(null); dom.restore(); });

/** Text that names something only the desktop has. */
const DESKTOP_ONLY = [/Explorer/, /Windows/, /ANTHROPIC_API_KEY/, /Offline sound/, /Tune folder/, /Choose folder/, /offline sound bank/, /close the app/];
/** Text that names something only the browser has. */
const WEB_ONLY = [/in this browser/, /this tab/];

function storeFor(platform) {
  const data = {
    platform, settings: { theme: 'auto', zoom: 1, tap_offset_ms: 0 }, progress: { lessons: {}, steps: {}, checkpoints: {} },
    version: '1.0.0', offlineSound: true, workspace: { items: [] },
  };
  return { get: (k) => data[k], set: (k, v) => { data[k] = v; }, update: (o) => Object.assign(data, o), subscribe: () => () => {} };
}

async function mockApi() {
  const { createMockApi } = await import('../../src/music_abc/assets/js/bridge-mock.js');
  return createMockApi('');
}

const settle = () => new Promise((r) => setTimeout(r, 30));

/** Mount a view as `platform` and return its text and markup once its first answers are in. */
async function mount(platform, build) {
  setPlatform(platform);
  const main = dom.document.createElement('main');
  dom.document.body.append(main);
  const view = await build(main, storeFor(platform));
  await settle();
  const out = { text: main.textContent, html: main.innerHTML };
  try { view?.dispose?.(); } catch { /* a view that failed to finish loading in the fake DOM */ }
  main.remove();
  return out;
}

const views = {
  settings: async (main, store) => {
    const { renderSettings } = await import('../../src/music_abc/assets/js/shell/settings.js');
    return renderSettings(main, {
      store, api: await mockApi(), updateSettings: async () => ({ ok: true }), progress: { reset: async () => ({ ok: true }) },
      loader: { manifest: () => Promise.resolve({ contentVersion: 'abc', modules: [] }) },
    });
  },
  sandbox: async (main, store) => {
    const { mountSandbox } = await import('../../src/music_abc/assets/js/tools/sandbox.js');
    return mountSandbox(main, { store, api: await mockApi(), shortcuts: {} });
  },
  books: async (main, store) => {
    const { mountBooks } = await import('../../src/music_abc/assets/js/tools/tunebook-manager.js');
    return mountBooks(main, { store, api: await mockApi(), shortcuts: {} });
  },
};

for (const [name, build] of Object.entries(views)) {
  test(`${name}: the web shows nothing that only the desktop has`, async () => {
    const { text } = await mount('web', build);
    for (const re of DESKTOP_ONLY) assert.doesNotMatch(text, re, `${name} on the web`);
  });
  test(`${name}: the desktop shows nothing that only the browser has`, async () => {
    const { text } = await mount('desktop', build);
    for (const re of WEB_ONLY) assert.doesNotMatch(text, re, `${name} on the desktop`);
  });
}

test('the desktop still offers its own controls (the check above is not passing on an empty page)', async () => {
  assert.match((await mount('desktop', views.settings)).text, /Tune folder/);
  assert.match((await mount('desktop', views.sandbox)).text, /Show in Explorer/);
  assert.match((await mount('desktop', views.books)).text, /Show in Explorer/);
  assert.match((await mount('web', views.settings)).text, /in this browser/);
});

test('platform helpers: only the web build has no file folder', () => {
  const s = (p) => ({ get: (k) => (k === 'platform' ? p : undefined) });
  assert.equal(isWeb(s('web')), true);
  assert.deepEqual(['desktop', 'mock', 'web', undefined].map((p) => hasFileFolder(s(p))), [true, true, false, true]);
  assert.equal(hasFileFolder(null), true);
});

test('platform wording replaces the general string on that platform only', () => {
  setPlatform('web');
  assert.match(t('settings.aiHelp'), /this tab/);
  assert.equal(t('settings.aboutSoundOn'), strings.settings.aboutSoundOn, 'a key the platform does not change falls through');
  setPlatform('desktop');
  assert.match(t('settings.aiHelp'), /Windows/);
  setPlatform(null);
  assert.match(t('settings.aiHelp'), /Windows/);
});

test('every platform string replaces an existing general string with the same placeholders', () => {
  const general = (key) => {
    if (Object.hasOwn(strings, key)) return strings[key];
    return key.split('.').reduce((v, p) => (v && typeof v === 'object' ? v[p] : undefined), strings);
  };
  const names = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
  for (const [platform, table] of Object.entries(strings.platform)) {
    for (const [key, value] of Object.entries(table)) {
      const base = general(key);
      assert.equal(typeof base, 'string', `${platform}: ${key} has no general string`);
      assert.deepEqual(names(value), names(base), `${platform}: ${key} placeholders`);
    }
  }
});
