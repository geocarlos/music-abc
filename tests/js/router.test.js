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

test('cheat sheet routes parse and format (task 26)', () => {
  assert.deepEqual(parseRoute('#/cheatsheet'), { name: 'cheatsheet', sheet: null });
  assert.deepEqual(parseRoute('#/cheatsheet/m2'), { name: 'cheatsheet', sheet: 'm2' });
  assert.equal(formatRoute({ name: 'cheatsheet', sheet: null }), '#/cheatsheet');
  assert.equal(formatRoute({ name: 'cheatsheet', sheet: 'm01' }), '#/cheatsheet/m01');
  for (const h of ['#/cheatsheet/M2', '#/cheatsheet/../x', '#/cheatsheet/m2/x', '#/cheatsheet/a_b', '#/cheatsheet/-a', '#/dev/workbench']) {
    assert.deepEqual(parseRoute(h), { name: 'home' }, h);
  }
});

test('the development workbench route is gone', () => {
  assert.deepEqual(parseRoute('#/dev/workbench'), { name: 'home' });
});

function guarded(canLeave) {
  const handlers = [];
  const win = {
    location: { hash: '#/sandbox', replace(url) { this.hash = url; } },
    addEventListener: (type, fn) => handlers.push(fn),
    removeEventListener() {},
  };
  const seen = [];
  const router = createRouter(win, (r) => seen.push(r.name), { canLeave });
  router.start();
  return { win, seen, fire: () => handlers[0]() };
}
const tick = () => new Promise((r) => setTimeout(r, 0));

test('canLeave is not asked on start, and a yes lets the route change through', async () => {
  const asked = [];
  const g = guarded((next) => { asked.push(next.name); return true; });
  assert.deepEqual(asked, []);
  g.win.location.hash = '#/books';
  g.fire();
  await tick();
  assert.deepEqual(asked, ['books']);
  assert.deepEqual(g.seen, ['sandbox', 'books']);
});

test('a no puts the address back and does not show the route; the echo hashchange is ignored', async () => {
  const g = guarded(() => Promise.resolve(false));
  g.win.location.hash = '#/books';
  g.fire();
  await tick();
  assert.equal(g.win.location.hash, '#/sandbox');
  g.fire(); // the hashchange caused by the restore
  await tick();
  assert.deepEqual(g.seen, ['sandbox']);
});

test('a malformed hash with a guard asks once, and rewrites the address only after a yes', async () => {
  let asked = 0;
  const g = guarded(() => { asked += 1; return true; });
  g.win.location.hash = '#/lesson/bad';
  g.fire();
  assert.equal(g.win.location.hash, '#/lesson/bad'); // not rewritten before the guard decided
  await tick();
  assert.equal(g.win.location.hash, '#/home');
  g.fire(); // the hashchange caused by our own rewrite
  await tick();
  assert.equal(asked, 1);
  assert.deepEqual(g.seen, ['sandbox', 'home']);
});

test('a malformed hash that a no refuses is put back and asks only once', async () => {
  let asked = 0;
  const g = guarded(() => { asked += 1; return false; });
  g.win.location.hash = '#/sandbox/x';
  g.fire();
  await tick();
  assert.equal(g.win.location.hash, '#/sandbox');
  g.fire();
  await tick();
  assert.equal(asked, 1);
  assert.deepEqual(g.seen, ['sandbox']);
});

test('a guard that throws counts as no', async () => {
  const g = guarded(() => { throw new Error('boom'); });
  g.win.location.hash = '#/settings';
  g.fire();
  await tick();
  assert.equal(g.win.location.hash, '#/sandbox');
  assert.deepEqual(g.seen, ['sandbox']);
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

test('video routes name a module; anything else falls back to home', () => {
  assert.deepEqual(parseRoute('#/video/m3'), { name: 'video', id: 'm3' });
  assert.deepEqual(parseRoute('#/video/m10'), { name: 'video', id: 'm10' });
  assert.equal(formatRoute({ name: 'video', id: 'm3' }), '#/video/m3');
  for (const bad of ['#/video', '#/video/m0', '#/video/m100', '#/video/m3/2', '#/video/m3-l1', '#/video/..%2Fm3']) {
    assert.deepEqual(parseRoute(bad), { name: 'home' }, bad);
  }
});
