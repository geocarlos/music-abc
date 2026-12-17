// Drives the running app through the WebView2 DevTools port, for tools/smoke-installer.ps1.
// Usage: node tools/smoke-cdp.mjs <port> <wait|state|record|text>
//   wait    wait up to 90 s for the home screen (heading, 10 module cards, bridge ready), print a JSON summary
//   state   print the bridge's get_state() as JSON (progress included)
//   record  record step m1-l1-s1 as passed through the bridge
//   text    print the visible text of the page
// Exit code 0 means the command succeeded; anything else prints the reason to stderr.
const [port, cmd] = process.argv.slice(2);
const base = `http://127.0.0.1:${port}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fail = (msg) => { console.error(msg); process.exit(1); };

async function pageTarget(deadline) {
  while (Date.now() < deadline) {
    try {
      const list = await (await fetch(`${base}/json`)).json();
      const t = list.find((x) => x.type === 'page' && /^http:\/\/127\.0\.0\.1:/.test(x.url));
      if (t) return t;
    } catch { /* the app is still starting */ }
    await sleep(500);
  }
  return null;
}

function connect(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    let id = 0;
    const pending = new Map();
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
    };
    ws.onerror = () => reject(new Error('DevTools connection failed'));
    ws.onopen = () => resolve({
      eval: (expression) => new Promise((res) => {
        id += 1;
        pending.set(id, res);
        ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }));
      }).then((m) => {
        if (m.error || m.result.exceptionDetails) throw new Error(JSON.stringify(m.error || m.result.exceptionDetails));
        return m.result.result.value;
      }),
      close: () => ws.close(),
    });
  });
}

const HOME = `(() => ({
  h1: (document.querySelector('h1') || {}).textContent || '',
  cards: document.querySelectorAll('.cards .card').length,
  api: !!(window.pywebview && window.pywebview.api && window.pywebview.api.get_state),
  error: !!document.querySelector('.notice.error'),
  firstCard: (document.querySelector('.cards .card') || {}).innerText || '',
}))()`;

const target = await pageTarget(Date.now() + 90000);
if (!target) fail('no app page on the DevTools port');
const page = await connect(target.webSocketDebuggerUrl);
try {
  if (cmd === 'wait') {
    const deadline = Date.now() + 90000;
    let v;
    do {
      v = await page.eval(HOME);
      if (/Welcome to Music ABC/.test(v.h1) && v.cards >= 10 && v.api) break;
      await sleep(500);
    } while (Date.now() < deadline);
    if (!(/Welcome to Music ABC/.test(v.h1) && v.cards >= 10 && v.api)) fail(`home screen not ready: ${JSON.stringify(v)}`);
    if (v.error) fail('the home screen shows an error banner');
    console.log(JSON.stringify(v));
  } else if (cmd === 'state') {
    const s = await page.eval('window.pywebview.api.get_state()');
    if (!s || s.ok !== true) fail(`get_state failed: ${JSON.stringify(s)}`);
    console.log(JSON.stringify(s));
  } else if (cmd === 'record') {
    const r = await page.eval("window.pywebview.api.progress_update('record_step', {step: 'm1-l1-s1', passed: true})");
    if (!r || r.ok !== true) fail(`record_step failed: ${JSON.stringify(r)}`);
    console.log('recorded m1-l1-s1');
  } else if (cmd === 'text') {
    console.log(await page.eval('document.body.innerText'));
  } else {
    fail(`unknown command: ${cmd}`);
  }
} finally {
  page.close();
}
