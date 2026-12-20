import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { BUILD_META, CSP, injectBuildTags, outputProblems, REQUIRED_FILES, versionFromPyproject } from '../../tools/lib/web-build.mjs';

const read = (rel) => fs.readFileSync(new URL(`../../${rel}`, import.meta.url), 'utf8');
const desktopIndex = read('src/music_abc/assets/index.html');

/** The CSP string as a python literal in a file: the adjacent "..." pieces joined, in order. */
function pythonCsp(source) {
  const block = /CSP\s*=\s*\(([\s\S]*?)\)/.exec(source); // the CSP text has no parentheses
  assert.ok(block, 'no CSP literal found');
  return [...block[1].matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1]).join('');
}

test('the web build sends the same content security policy as the CDK stack, and the desktop adds only the video site', () => {
  assert.equal(CSP, pythonCsp(read('src/music_abc/server.py')).replace(" https://abcmusic.gratiosoft.com;", ';'));
  assert.ok(pythonCsp(read('src/music_abc/server.py')).includes("connect-src 'self' https://abcmusic.gratiosoft.com;"));
  assert.ok(read('src/music_abc/video.py').includes('SITE = "https://abcmusic.gratiosoft.com"'));
  assert.equal(CSP, pythonCsp(read('infra/stack.py')));
  assert.doesNotMatch(CSP, /https?:|anthropic/); // the web page names no other host: videos are same-origin there
});

test('the web markers go after the color-scheme meta tag, once', () => {
  const out = injectBuildTags(desktopIndex);
  assert.equal(out.split(BUILD_META).length - 1, 1);
  assert.equal(out.split('http-equiv="Content-Security-Policy"').length - 1, 1);
  assert.ok(out.indexOf(BUILD_META) > out.indexOf('name="color-scheme"'));
  assert.ok(out.includes(`content="${CSP}"`));
  assert.throws(() => injectBuildTags(out), /already has web markers/);
  assert.throws(() => injectBuildTags('<html></html>'), /no color-scheme meta tag/);
});

test('the desktop page has no web marker (the bridge keeps the pywebview path)', () => {
  assert.doesNotMatch(desktopIndex, /musicabc-build|Content-Security-Policy/);
});

test('the version comes from pyproject.toml', () => {
  assert.equal(versionFromPyproject(read('pyproject.toml')), '0.1.1');
  assert.throws(() => versionFromPyproject('[project]\nname = "x"\n'), /no version/);
});

test('the output check reports missing files, Python sources and a raw sound bank', () => {
  const complete = [...REQUIRED_FILES, 'css/x.css'];
  assert.deepEqual(outputProblems(complete), []);
  assert.deepEqual(outputProblems(complete.filter((f) => f !== 'index.html')), ['missing index.html']);
  assert.match(outputProblems([...complete, 'app.py']).join(), /python file/);
  assert.match(outputProblems([...complete, 'soundbank/violin-mp3/C4.mp3']).join(), /raw sound bank/);
});

test('the required files include the bridge, the web modules and one sample', () => {
  for (const f of ['js/bridge.js', 'js/web/web-bridge.js', 'js/web/direct-ai.js', 'content/manifest.json',
    'sf/acoustic_grand_piano-mp3/C4.mp3']) {
    assert.ok(REQUIRED_FILES.includes(f), f);
  }
});

test('the page names its icon (the shipped SVG, the .ico as fallback), and the site has /favicon.ico', () => {
  assert.match(desktopIndex, /<link rel="icon" href="icon\.svg" type="image\/svg\+xml">/);
  assert.match(desktopIndex, /<link rel="icon" href="icon\.ico" sizes="any">/);
  assert.doesNotMatch(desktopIndex, /href="data:,"/);
  for (const f of ['icon.svg', 'icon.ico', 'favicon.ico']) assert.ok(REQUIRED_FILES.includes(f), f);
});
