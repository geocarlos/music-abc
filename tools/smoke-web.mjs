// `npm run smoke:web`: runs the built browser app (dist/web, from `npm run web:build`) in headless Edge and checks it.
// It serves dist/web on a local port, opens the page, and drives the real bridge in the page:
//   - the page loads, the bridge is the web bridge, the content and the sound samples are reachable
//   - a tune and a progress step are saved, the page is reloaded, and both are still there (IndexedDB in the browser)
//   - the page logs no errors and throws no exceptions
// Usage: node tools/smoke-web.mjs [--browser <path to msedge or chrome>] [--url <deployed origin>] [--screenshots <folder>]
// The browser defaults to Microsoft Edge in Program Files; MUSICABC_BROWSER overrides it. Exit code 0 means all checks passed.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist', 'web');
const DEFAULT_BROWSERS = [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
];
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2',
  '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8',
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function argBrowser() {
  const i = process.argv.indexOf('--browser');
  if (i > 0 && process.argv[i + 1]) return process.argv[i + 1];
  if (process.env.MUSICABC_BROWSER) return process.env.MUSICABC_BROWSER;
  return DEFAULT_BROWSERS.find((p) => fs.existsSync(p));
}

function serve() {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    let rel = decodeURIComponent(url.pathname).replace(/^\/+/, '') || 'index.html';
    let file = path.join(dist, rel);
    if (!file.startsWith(dist) || (fs.existsSync(file) && fs.statSync(file).isDirectory())) file = path.join(file, 'index.html');
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
      res.writeHead(404, { 'content-type': 'text/plain' }).end('not found');
      return;
    }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

function launch(browser, profile) {
  return new Promise((resolve, reject) => {
    const child = spawn(browser, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
      '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
    let buf = '';
    const timer = setTimeout(() => reject(new Error('the browser did not open a DevTools port')), 20000);
    child.stderr.on('data', (d) => {
      buf += d.toString();
      const m = /DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)/.exec(buf);
      if (m) { clearTimeout(timer); resolve({ child, port: Number(m[1]) }); }
    });
    child.on('exit', (code) => { clearTimeout(timer); reject(new Error(`the browser exited early (${code})`)); });
  });
}

async function openPage(port, url) {
  const res = await fetch(`http://127.0.0.1:${port}/json/new?${encodeURIComponent(url)}`, { method: 'PUT' });
  const target = await res.json();
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    const pending = new Map();
    const problems = [];
    let id = 0;
    ws.onerror = () => reject(new Error('DevTools connection failed'));
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
      if (m.method === 'Runtime.exceptionThrown') problems.push(`exception: ${m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text}`);
      if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') problems.push(`console.error: ${m.params.args.map((a) => a.value ?? a.description).join(' ')}`);
      if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') problems.push(`log: ${m.params.entry.text}`);
    };
    const send = (method, params = {}) => new Promise((res) => {
      id += 1;
      pending.set(id, res);
      ws.send(JSON.stringify({ id, method, params }));
    });
    ws.onopen = async () => {
      await send('Runtime.enable');
      await send('Log.enable');
      await send('Page.enable');
      resolve({
        problems,
        evaluate: async (expression) => {
          const m = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
          if (m.result.exceptionDetails) throw new Error(m.result.exceptionDetails.exception?.description || 'evaluate failed');
          return m.result.result.value;
        },
        navigate: (to) => send('Page.navigate', { url: to }),
        send,
        reload: () => send('Page.reload', { ignoreCache: true }),
        close: () => ws.close(),
      });
    };
  });
}

async function waitFor(page, expression, what, ms = 20000) {
  const deadline = Date.now() + ms;
  let last;
  while (Date.now() < deadline) {
    try {
      last = await page.evaluate(expression);
      if (last) return last;
    } catch (e) {
      last = e.message;
    }
    await sleep(250);
  }
  throw new Error(`timed out waiting for ${what} (last: ${JSON.stringify(last)})`);
}

/** Views saved by `--screenshots`: [file name, route, expression that is true once the view has drawn]. */
const SHOTS = [
  ['home', '#/home', `document.querySelectorAll('.cards .card').length >= 10`],
  ['lesson', '#/lesson/m1-l1/2', `!!document.querySelector('#lesson-pane .lesson-step') && !!document.querySelector('#main .step-title')`],
  ['settings', '#/settings', `!!document.querySelector('#main .about')`],
];

/** Save each view in both themes as `<dir>/<view>-<theme>.png` (1280 x 800). */
async function screenshots(page, dir, check) {
  fs.mkdirSync(dir, { recursive: true });
  await page.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  let saved = 0;
  for (const theme of ['light', 'dark']) {
    await page.evaluate(`document.documentElement.setAttribute('data-theme', ${JSON.stringify(theme)})`);
    for (const [name, route, ready] of SHOTS) {
      await page.evaluate(`location.hash = ${JSON.stringify(route)}`);
      try { await waitFor(page, ready, `${name} to draw`, 15000); } catch (e) { check(`screenshot ${name}-${theme}`, false, e.message); continue; }
      await sleep(400); // fonts and notation settle
      const shot = await page.send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(dir, `${name}-${theme}.png`), Buffer.from(shot.result.data, 'base64'));
      saved += 1;
    }
  }
  check(`screenshots saved to ${dir}`, saved === SHOTS.length * 2, `${saved} of ${SHOTS.length * 2}`);
}

const BRIDGE = `(async () => {
  const m = await import(location.origin + '/js/bridge.js');
  return m.waitForBridge({ timeoutMs: 15000 });
})()`;

async function main() {
  if (!fs.existsSync(path.join(dist, 'index.html'))) {
    console.error('dist/web is missing: run npm run web:build first');
    process.exit(1);
  }
  const browser = argBrowser();
  if (!browser || !fs.existsSync(browser)) {
    console.error('no browser found: pass --browser <path to msedge or chrome>');
    process.exit(1);
  }
  // --url <origin> checks a deployed copy (for example https://abcmusic.gratiosoft.com) instead of dist/web.
  const liveIdx = process.argv.indexOf('--url');
  const liveOrigin = liveIdx > 0 && process.argv[liveIdx + 1] ? process.argv[liveIdx + 1].replace(/\/$/, '') : '';
  // --screenshots <folder> also saves Home, a lesson and Settings in the light and the dark theme, for a visual review.
  const shotIdx = process.argv.indexOf('--screenshots');
  const shotDir = shotIdx > 0 && process.argv[shotIdx + 1] ? path.resolve(process.argv[shotIdx + 1]) : '';
  const server = liveOrigin ? null : await serve();
  const origin = liveOrigin || `http://127.0.0.1:${server.address().port}`;
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'musicabc-smoke-'));
  const { child, port } = await launch(browser, profile);
  const checks = [];
  const check = (name, ok, detail = '') => { checks.push({ name, ok, detail }); };
  let page;
  try {
    page = await openPage(port, `${origin}/`);
    await page.navigate(`${origin}/`);

    await waitFor(page, `!!document.querySelector('#app') && document.readyState !== 'loading'`, 'the page');
    const api = await page.evaluate(`${BRIDGE}.then(() => true)`);
    check('the web bridge answers', api === true);
    // the home screen: the same markers the desktop smoke waits for (heading and the ten module cards)
    const home = await waitFor(page, `(() => { const h = (document.querySelector('h1') || {}).textContent || '';
      const cards = document.querySelectorAll('.cards .card').length; return /Welcome to Music ABC/.test(h) && cards >= 10 ? cards : 0; })()`, 'the home screen');
    check('the home screen shows the ten module cards', home >= 10, String(home));

    const state = await page.evaluate(`${BRIDGE}.then((api) => api.get_state())`);
    check('get_state reports the web platform', state.platform === 'web', state.platform);
    check('the sound samples are reachable', state.offline_sound === true);
    check('the content hash is computed', typeof state.content_hash === 'string' && state.content_hash.length === 64);
    check('the first run has the default tune book', state.workspace.books.some((b) => b.name === 'My Tune Book'));

    const tuneText = 'X:1\nT:Smoke test\nM:4/4\nL:1/4\nK:C\nC D E F |\n';
    const saved = await page.evaluate(`${BRIDGE}.then((api) => api.tune_save(null, ${JSON.stringify(tuneText)}, 'Smoke test'))`);
    check('a tune is saved', saved.ok === true, saved.error);
    const stepped = await page.evaluate(`${BRIDGE}.then((api) => api.progress_update('record_step', { step: 'm1-l1-s1', passed: true }))`);
    check('a progress step is recorded', stepped.ok === true, stepped.error);

    await page.reload();
    await waitFor(page, `!!document.querySelector('#app') && document.readyState === 'complete'`, 'the reloaded page');
    const after = await page.evaluate(`${BRIDGE}.then((api) => api.get_state())`);
    check('the tune is still there after a reload', after.workspace.tunes.some((t) => t.name === 'Smoke test'));
    check('the progress step is still there after a reload',
      after.progress.lessons?.['m1-l1']?.steps?.['m1-l1-s1']?.passed === true);

    const read = await page.evaluate(`${BRIDGE}.then((api) => api.tune_read('tunes/Smoke test.abc'))`);
    check('the tune text round-trips', read.ok === true && read.text === tuneText);

    if (shotDir) await screenshots(page, shotDir, check);

    await sleep(500); // let any late console output arrive
    check('no console errors or exceptions', page.problems.length === 0, page.problems.join(' | '));
  } catch (e) {
    check('the smoke run completed', false, e.message);
  } finally {
    try { page?.close(); } catch { /* already closed */ }
    child.kill();
    if (server) server.close();
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch { /* a locked profile is left for the OS */ }
  }
  for (const c of checks) console.log(`${c.ok ? 'PASS' : 'FAIL'}  ${c.name}${c.ok || !c.detail ? '' : ` (${c.detail})`}`);
  const failed = checks.filter((c) => !c.ok).length;
  console.log(failed ? `${failed} check(s) failed` : `all ${checks.length} checks passed`);
  process.exit(failed ? 1 : 0);
}

main();
