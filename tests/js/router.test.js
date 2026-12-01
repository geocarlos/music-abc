import test from 'node:test';
import assert from 'node:assert/strict';
import { parseRoute, formatRoute, createRouter } from '../../src/music_abc/assets/js/shell/router.js';

test('simple routes parse and format', () => {
  for (const name of ['home', 'sandbox', 'books', 'prompts', 'settings']) {
    assert.deepEqual(parseRoute(`#/${name}`), { name });
    assert.equal(formatRoute({ name }), `#/${name}`);
  }
});

test('lesson routes carry id and step', () => {
  assert.deepEqual(parseRoute('#/lesson/m3-l2/2'), { name: 'lesson', id: 'm3-l2', step: 2 });
  assert.deepEqual(parseRoute('#/lesson/m10-cp/1'), { name: 'lesson', id: 'm10-cp', step: 1 });
  assert.deepEqual(parseRoute('#/lesson/m3-l2'), { name: 'lesson', id: 'm3-l2', step: 1 });
  assert.equal(formatRoute({ name: 'lesson', id: 'm3-l2', step: 4 }), '#/lesson/m3-l2/4');
});

test('format then parse round-trips', () => {
  for (const r of [{ name: 'home' }, { name: 'lesson', id: 'm1-l1', step: 3 }, { name: 'settings' }]) {
    assert.deepEqual(parseRoute(formatRoute(r)), r);
  }
});

test('unknown or malformed hashes fall back to home', () => {
  for (const h of ['', '#', '#/', '#/nope', '#/home/extra', '#/lesson', '#/lesson/m0-l1/1', '#/lesson/m3-l2/0',
    '#/lesson/m3-l2/x', '#/lesson/m3-l2/1/2', '#/lesson/../1', '#/lesson/m3-l2/-1', '#/lesson/m100-l1/1', '#/lesson/m1-l100/1', '#/lesson/m01-l1/1', undefined, null]) {
    assert.deepEqual(parseRoute(h), { name: 'home' }, String(h));
  }
});

test('lesson ids use the same bounds as progress.py', () => {
  assert.deepEqual(parseRoute('#/lesson/m99-l99/1'), { name: 'lesson', id: 'm99-l99', step: 1 });
  assert.deepEqual(parseRoute('#/lesson/m10-cp/1'), { name: 'lesson', id: 'm10-cp', step: 1 });
});

test('a malformed hash is rewritten with location.replace and reported once', () => {
  const handlers = [];
  const win = {
    location: { hash: '#/lesson/m0-l1/1', replace(url) { this.hash = url; } },
    addEventListener: (type, fn) => handlers.push(fn),
    removeEventListener() {},
  };
  const seen = [];
  createRouter(win, (r) => seen.push(r.name)).start();
  assert.equal(win.location.hash, '#/home');
  handlers[0](); // the hashchange caused by our own rewrite
  assert.deepEqual(seen, ['home']);
});

test('router reports the route on start and on hashchange', () => {
  const handlers = [];
  const win = {
    location: { hash: '#/books' },
    addEventListener: (type, fn) => handlers.push([type, fn]),
    removeEventListener: (type, fn) => handlers.splice(handlers.findIndex((h) => h[1] === fn), 1),
  };
  const seen = [];
  const router = createRouter(win, (r) => seen.push(r.name));
  router.start();
  router.navigate({ name: 'sandbox' });
  assert.equal(win.location.hash, '#/sandbox');
  handlers[0][1]();
  assert.deepEqual(seen, ['books', 'sandbox']);
  router.stop();
  assert.equal(handlers.length, 0);
});

test('the development workbench route parses and formats (task 19)', () => {
  assert.deepEqual(parseRoute('#/dev/workbench'), { name: 'dev', page: 'workbench' });
  assert.equal(formatRoute({ name: 'dev', page: 'workbench' }), '#/dev/workbench');
  for (const h of ['#/dev', '#/dev/other', '#/dev/workbench/x']) assert.deepEqual(parseRoute(h), { name: 'home' });
});

test('replace rewrites the address without a new history entry and does not show the route again', () => {
  const calls = []; const shown = [];
  const win = {
    location: { hash: '#/lesson/m1-l1/5', replace: (u) => calls.push(['location.replace', u]) },
    history: { state: null, replaceState: (...a) => { calls.push(['replaceState', a[2]]); win.location.hash = a[2]; } },
    addEventListener() {}, removeEventListener() {},
  };
  const router = createRouter(win, (r) => shown.push(r));
  router.start();
  router.replace({ name: 'lesson', id: 'm1-l1', step: 2 });
  assert.deepEqual(calls, [['replaceState', '#/lesson/m1-l1/2']]);
  assert.equal(shown.length, 1);
});
