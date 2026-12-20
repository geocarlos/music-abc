// `npm run smoke:web`: runs the built browser app (dist/web, from `npm run web:build`) in headless Edge and checks it.
// It serves dist/web on a local port, opens the page, and drives the real bridge in the page:
//   - the page loads, the bridge is the web bridge, the content and the sound samples are reachable
//   - a tune and a progress step are saved, the page is reloaded, and both are still there (IndexedDB in the browser)
//   - the module video page plays a short HLS test clip through hls.js from a blob: address, with captions and
//     chapters (locally this server stands in for the signed-link endpoint and the video bucket; with --url the real
//     Module 1 video plays, and an unsigned request for it is refused)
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
  '.m3u8': 'application/vnd.apple.mpegurl', '.m4s': 'video/iso.segment', '.mp4': 'video/mp4', '.vtt': 'text/vtt; charset=utf-8',
};
// The test clip (tests/js/fixtures/mock-video/make.sh) stands in for Module 1's video in local runs.
const CLIP = path.join(root, 'tests', 'js', 'fixtures', 'mock-video', 'm1');
const SMOKE_QUERY = 'Policy=smoke&Signature=smoke&Key-Pair-Id=SMOKE';
const videoRequests = { signed: 0, unsigned: 0 };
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
    // The signed-link endpoint (the Lambda on the real site): Module 1 only.
    if (rel.startsWith('api/video/')) {
      const ok = rel === 'api/video/m1';
      res.writeHead(ok ? 200 : 404, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      res.end(JSON.stringify(ok ? { ok: true, base: '/videos/m1/', query: SMOKE_QUERY, expires: Math.floor(Date.now() / 1000) + 6 * 3600,
        playlist: 'index.m3u8', captions: 'captions.en.vtt', chapters: 'chapters.json' } : { ok: false, error: 'no such video' }));
      return;
    }
    // The video files (CloudFront on the real site): refused without the signature, as CloudFront does.
    if (rel.startsWith('videos/m1/')) {
      const name = rel.slice('videos/m1/'.length);
      const clip = path.join(CLIP, name);
      if (url.search !== `?${SMOKE_QUERY}`) { videoRequests.unsigned += 1; res.writeHead(403).end(); return; }
      if (!/^[a-z0-9.-]+$/.test(name) || !fs.existsSync(clip)) { res.writeHead(404).end(); return; }
      videoRequests.signed += 1;
      res.writeHead(200, { 'content-type': TYPES[path.extname(clip)] || 'application/octet-stream', 'cache-control': 'no-store' });
      fs.createReadStream(clip).pipe(res);
      return;
    }
    // Module 1 gets a video in the served manifest (course.yml has none until the videos are published).
    if (rel === 'content/manifest.json') {
      const manifest = JSON.parse(fs.readFileSync(path.join(dist, rel), 'utf8'));
      const m1 = manifest.modules.find((m) => m.id === 'm1');
      // The test clip is 6 s with chapters at 0 and 3: the first lesson's part is its second half, so the lesson check
      // can see that the part starts at its own time, not at the start of the video.
      if (m1) m1.video = { minutes: 1, lessons: { 'm1-l1': { start: 3, end: 6 } } };
      res.writeHead(200, { 'content-type': TYPES['.json'], 'cache-control': 'no-store' });
      res.end(JSON.stringify(manifest));
      return;
    }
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
  ['video', '#/video/m1', `!!document.querySelector('.video-chapter') && document.querySelector('video.video-element').readyState >= 2`, { local: true }],
];

/** Save each view in both themes as `<dir>/<view>-<theme>.png` (1280 x 800). */
async function screenshots(page, dir, check, local) {
  const shots = SHOTS.filter((s) => local || !s[3]?.local);
  fs.mkdirSync(dir, { recursive: true });
  await page.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  let saved = 0;
  for (const theme of ['light', 'dark']) {
    await page.evaluate(`document.documentElement.setAttribute('data-theme', ${JSON.stringify(theme)})`);
    for (const [name, route, ready] of shots) {
      await page.evaluate(`location.hash = ${JSON.stringify(route)}`);
      try { await waitFor(page, ready, `${name} to draw`, 15000); } catch (e) { check(`screenshot ${name}-${theme}`, false, e.message); continue; }
      await sleep(400); // fonts and notation settle
      const shot = await page.send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(dir, `${name}-${theme}.png`), Buffer.from(shot.result.data, 'base64'));
      saved += 1;
    }
  }
  check(`screenshots saved to ${dir}`, saved === shots.length * 2, `${saved} of ${shots.length * 2}`);
}

/** The video page plays the test clip: hls.js, a blob: source, captions as a blob: track, chapters that seek. */
async function videoChecks(page, check, origin, local) {
  const card = await waitFor(page, `(() => { location.hash = '#/home'; const a = document.querySelector('.cards .card a.card-video');
    return a ? a.getAttribute('href') : ''; })()`, 'the video button on the Module 1 card');
  check('the Module 1 card has a video button', card === '#/video/m1', card);
  await page.evaluate(`location.hash = '#/video/m1'`);
  const ready = await waitFor(page, `(() => { const v = document.querySelector('video.video-element');
    return v && v.readyState >= 2 && v.src.startsWith('blob:') ? v.src : ''; })()`, 'the video to load', 30000).catch((e) => e.message);
  check('the video plays from a blob: MediaSource address', String(ready).startsWith('blob:'), ready);
  const attrs = await page.evaluate(`(() => { const v = document.querySelector('video.video-element');
    return v ? [v.getAttribute('controlslist'), v.hasAttribute('disablepictureinpicture')].join('|') : ''; })()`);
  check('the player offers no download or picture-in-picture', /nodownload/.test(attrs) && attrs.endsWith('|true'), attrs);
  const track = await waitFor(page, `(() => { const tr = document.querySelector('video.video-element track');
    return tr && tr.src.startsWith('blob:') && tr.kind === 'subtitles' && !tr.default ? tr.srclang : ''; })()`, 'the captions track', 10000).catch(() => '');
  check('captions are a subtitles track (off at first)', track === 'en', track);
  const chapters = await waitFor(page, `document.querySelectorAll('.video-chapter').length`, 'the chapter list', 10000).catch(() => 0);
  check('the chapter list is shown', local ? chapters === 2 : chapters >= 2, String(chapters));
  const seeked = await page.evaluate(`(async () => { const v = document.querySelector('video.video-element'); v.muted = true;
    document.querySelectorAll('.video-chapter')[1].click();
    for (let i = 0; i < 40 && v.currentTime < 2.9; i += 1) await new Promise((r) => setTimeout(r, 100));
    v.pause(); return v.currentTime; })()`);
  check('a chapter seeks the video', seeked >= 2.9, String(seeked));
  if (local) {
    check('every video file was asked for with the signature', videoRequests.signed >= 3 && videoRequests.unsigned === 0,
      JSON.stringify(videoRequests));
  } else {
    const unsigned = (await fetch(`${origin}/videos/m1/index.m3u8`)).status;
    check('an unsigned video request is refused', unsigned === 403, String(unsigned));
  }
  // A locked module has no video entry, and its video page shows what opens it.
  await page.evaluate(`location.hash = '#/home'`);
  const lockedCard = await waitFor(page, `(() => { const cards = document.querySelectorAll('.cards .card');
    return cards.length >= 10 ? (cards[1].querySelector('.card-video') ? 'has a video link' : 'none') : ''; })()`, 'the home cards');
  check('a locked module card has no video link', lockedCard === 'none', lockedCard);
  await page.evaluate(`location.hash = '#/video/m2'`);
  const locked = await waitFor(page, `(() => { const n = document.querySelector('.video-locked');
    return n ? (document.querySelector('video') ? 'player shown' : n.textContent) : ''; })()`, 'the locked video page', 15000).catch((e) => e.message);
  check('a locked module video page shows what opens it, and no player', /opens with the module/.test(locked), locked);
  // The lesson plays its own part of the video in the lesson pane, after the learner presses Watch.
  await page.evaluate(`location.hash = '#/lesson/m1-l1/1'`);
  const box = await waitFor(page, `(() => { const b = document.querySelector('#lesson-pane .lesson-clip-open');
    const a = document.querySelector('#lesson-pane .lesson-clip-links a');
    return b && a && !document.querySelector('#lesson-pane video') ? a.getAttribute('href') : ''; })()`, 'the lesson video box', 15000).catch(() => '');
  check('the lesson has a Watch box (no player until pressed) and a whole-video link', box === '#/video/m1', box);
  await page.evaluate(`document.querySelector('#lesson-pane .lesson-clip-open').click()`);
  const inline = await waitFor(page, `(() => { const v = document.querySelector('#lesson-pane video.video-element');
    return v && v.readyState >= 2 && v.src.startsWith('blob:') ? v.src : ''; })()`, 'the lesson part to load', 30000).catch((e) => e.message);
  check('the lesson part plays inline from a blob: address', String(inline).startsWith('blob:'), inline);
  // The part starts at its own time: the player sits at (or just past) the part's start, never at 0.
  const want = local ? 3 : await page.evaluate(`fetch('/content/manifest.json').then((r) => r.json()).then((m) => m.modules[0].video.lessons['m1-l1'].start)`);
  const at = await waitFor(page, `(() => { const v = document.querySelector('#lesson-pane video.video-element');
    return v && v.readyState >= 2 && v.currentTime > 0 ? String(v.currentTime) : ''; })()`, 'the lesson part to seek', 15000).catch(() => '');
  // Live, module 1's first part starts at 0:00 and a fresh profile cannot open the second lesson: nothing to tell apart.
  if (want > 0) check(`the lesson part starts at its own time (${want} s)`, at !== '' && Number(at) >= want - 0.5 && Number(at) < want + 4, `currentTime ${at || 0}`);
  // The part has its own timeline: no browser controls (they show the whole video), and its time runs to the part's length.
  const len = local ? '0:03' : await page.evaluate(`fetch('/content/manifest.json').then((r) => r.json()).then((m) => { const p = m.modules[0].video.lessons['m1-l1']; const s = Math.floor(p.end - p.start); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); })`);
  const own = await page.evaluate(`(() => { const v = document.querySelector('#lesson-pane video.video-element');
    const time = document.querySelector('#lesson-pane .video-pc-time'); const seek = document.querySelector('#lesson-pane .video-pc-seek');
    return JSON.stringify({ controls: !!(v && v.hasAttribute('controls')), time: time ? time.textContent : '', max: seek ? seek.max : '' }); })()`);
  const o = JSON.parse(own);
  check(`the lesson part shows its own timeline (to ${len}), not the whole video's`, !o.controls && o.time.endsWith(`/ ${len}`), own);
  if (local) {
    // The test part is 3 s long: it plays to its end, pauses there and offers Replay.
    // Muted: a scripted click is not a user gesture, so the browser would refuse to play with sound.
    await page.evaluate(`(() => { const v = document.querySelector('#lesson-pane video.video-element'); v.muted = true; v.play(); })()`);
    const end = await waitFor(page, `(() => { const v = document.querySelector('#lesson-pane video.video-element'); const b = document.querySelector('#lesson-pane .video-pc-play');
      return v && v.paused && v.currentTime >= 5.9 && b && b.textContent === 'Replay this part' ? String(v.currentTime) : ''; })()`, 'the part to end', 15000).catch(() => '');
    check('the lesson part pauses at its end and offers Replay', end !== '', end || 'did not pause at the end');
  }
  await page.evaluate(`(() => { const v = document.querySelector('#lesson-pane video'); if (v) v.pause(); })()`);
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

    await videoChecks(page, check, origin, !liveOrigin);

    if (shotDir) await screenshots(page, shotDir, check, !liveOrigin);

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
