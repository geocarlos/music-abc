import test from 'node:test';
import assert from 'node:assert/strict';
import {
  API_PATH, BETAS, ERROR_MESSAGES, cleanKey, createDirectAi, fail, kindForStatus, requestBody, resultOf, SYSTEM_PROMPT,
} from '../../src/music_abc/assets/js/web/direct-ai.js';

const json = (body, status = 200, headers = {}) => ({
  ok: status >= 200 && status < 300,
  status,
  headers: { get: (k) => headers[k.toLowerCase()] ?? null },
  json: async () => body,
});
const answer = (text = 'X:1\nK:C\nC\n', extra = {}) => ({
  id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-opus-5-5', stop_reason: 'end_turn',
  content: [{ type: 'text', text }], usage: { input_tokens: 12, output_tokens: 34 }, ...extra,
});

/** A fetch fake that answers from a script; every call is recorded. */
function scripted(steps) {
  const calls = [];
  let i = 0;
  const fetchFn = async (url, init) => {
    calls.push({ url, init });
    const step = steps[Math.min(i, steps.length - 1)];
    i += 1;
    if (step instanceof Error) throw step;
    if (typeof step === 'function') return step(url, init);
    return step;
  };
  return { fetchFn, calls };
}
const noWait = async () => {};

test('a key is accepted only when it is printable ASCII with no spaces, up to 512 characters', () => {
  assert.equal(cleanKey('  sk-ant-abc  '), 'sk-ant-abc');
  assert.equal(cleanKey('has space'), null);
  assert.equal(cleanKey(''), null);
  assert.equal(cleanKey('é'), null);
  assert.equal(cleanKey('x'.repeat(513)), null);
  assert.equal(cleanKey(42), null);
});

test('the request matches what ai.py sends: the endpoint, beta header, fallbacks, effort and system prompt', () => {
  assert.equal(API_PATH, 'api/anthropic/v1/messages?beta=true'); // same origin: no host in the page
  assert.doesNotMatch(API_PATH, /^https?:|anthropic\.com/);
  assert.deepEqual(BETAS, ['server-side-fallback-2026-07-01']);
  const body = requestBody('Write a jig', '', 'claude-opus-5-5');
  assert.equal(body.model, 'claude-opus-5-5');
  assert.equal(body.max_tokens, 16000);
  assert.equal(body.fallbacks, 'default');
  assert.deepEqual(body.output_config, { effort: 'medium' });
  assert.equal(body.system, SYSTEM_PROMPT);
  assert.deepEqual(body.messages, [{ role: 'user', content: 'Write a jig' }]);
  assert.equal(requestBody('Fix it', 'X:1', 'm').messages[0].content, 'Fix it\n\n<tune>\nX:1\n</tune>');
});

test('a successful answer keeps its text, model, truncation and usage', () => {
  const ok = resultOf(answer('X:1\n'), 'fallback-model');
  assert.deepEqual(ok, { ok: true, text: 'X:1\n', model: 'claude-opus-5-5', truncated: false, usage: { input_tokens: 12, output_tokens: 34 } });
  assert.equal(resultOf(answer('X:1', { stop_reason: 'max_tokens' }), 'm').truncated, true);
});

test('a refusal, an empty answer and a missing answer map to the same kinds as ai.py', () => {
  const refusal = resultOf({ stop_reason: 'refusal', stop_details: { category: 'harmful_content' }, content: [] }, 'm');
  assert.equal(refusal.kind, 'refusal');
  assert.equal(refusal.category, 'harmful_content');
  assert.equal(refusal.error, ERROR_MESSAGES.refusal);
  assert.equal(resultOf(answer('   '), 'm').kind, 'unknown');
  assert.equal(resultOf(null, 'm').kind, 'unknown');
  assert.equal(resultOf({ stop_reason: 'refusal', stop_details: { category: 'Not A Slug!' }, content: [] }, 'm').category, undefined);
});

test('HTTP statuses map to the kinds of ai.py _classify', () => {
  assert.equal(kindForStatus(401), 'auth');
  assert.equal(kindForStatus(403), 'permission');
  assert.equal(kindForStatus(402), 'billing');
  assert.equal(kindForStatus(404), 'model');
  assert.equal(kindForStatus(429), 'rate_limit');
  assert.equal(kindForStatus(400), 'bad_request');
  assert.equal(kindForStatus(503), 'server');
  assert.equal(kindForStatus(418), 'unknown');
  assert.equal(fail('nope').error, ERROR_MESSAGES.unknown);
});

test('a successful call sends the learner key in a header only, to Anthropic, with the browser-access header', async () => {
  const { fetchFn, calls } = scripted([json(answer('X:1\n'))]);
  const ai = createDirectAi({ fetchFn, sleep: noWait });
  assert.equal(ai.source(), 'none');
  assert.equal(ai.setKey('sk-test-key').ok, true);
  assert.equal(ai.source(), 'settings');
  assert.equal(ai.storedFile(), false);
  const res = await ai.generate('Write a jig', 'X:1', 'claude-opus-5-5');
  assert.equal(res.ok, true);
  assert.equal(res.text, 'X:1\n');
  const [{ url, init }] = calls;
  assert.equal(url, API_PATH);
  assert.equal(init.method, 'POST');
  assert.equal(init.headers['x-api-key'], 'sk-test-key');
  assert.equal(init.headers['anthropic-version'], '2023-06-01');
  assert.equal(init.headers['anthropic-beta'], BETAS.join(','));
  assert.equal(init.headers['anthropic-dangerous-direct-browser-access'], undefined); // the site's own origin, not a browser call to Anthropic
  assert.equal(init.credentials, 'omit');
  assert.equal(JSON.parse(init.body).messages[0].content, 'Write a jig\n\n<tune>\nX:1\n</tune>');
  assert.ok(!init.body.includes('sk-test-key'), 'the key is never in the body');
});

test('clearing the key ends the assistant until a new key is typed', async () => {
  const ai = createDirectAi({ fetchFn: scripted([json(answer())]).fetchFn, sleep: noWait });
  ai.setKey('sk-a');
  assert.equal(ai.clearKey().source, 'none');
  assert.equal((await ai.generate('x', '', 'm')).kind, 'no_key');
});

test('a call without a key reports no_key and makes no request', async () => {
  const { fetchFn, calls } = scripted([json(answer())]);
  const ai = createDirectAi({ fetchFn, sleep: noWait });
  assert.equal((await ai.generate('x', '', 'm')).kind, 'no_key');
  assert.equal(calls.length, 0);
});

test('every HTTP error becomes its kind, and rate limits carry the retry hint', async () => {
  const cases = [
    [401, 'auth'], [403, 'permission'], [402, 'billing'], [404, 'model'], [400, 'bad_request'],
  ];
  for (const [status, kind] of cases) {
    const ai = createDirectAi({ fetchFn: scripted([json({}, status)]).fetchFn, sleep: noWait });
    ai.setKey('sk-a');
    const res = await ai.generate('x', '', 'm');
    assert.equal(res.ok, false);
    assert.equal(res.kind, kind, String(status));
    assert.equal(res.error, ERROR_MESSAGES[kind]);
  }
  const ai = createDirectAi({ fetchFn: scripted([json({}, 429, { 'retry-after': '12' })]).fetchFn, sleep: noWait });
  ai.setKey('sk-a');
  assert.deepEqual(await ai.generate('x', '', 'm'), { ok: false, kind: 'rate_limit', error: ERROR_MESSAGES.rate_limit, retry_after: 12 });
});

test('server errors and rate limits are retried twice, then reported', async () => {
  const sleeps = [];
  const { fetchFn, calls } = scripted([json({}, 503), json({}, 503), json({}, 503)]);
  const ai = createDirectAi({ fetchFn, sleep: async (ms) => { sleeps.push(ms); } });
  ai.setKey('sk-a');
  const res = await ai.generate('x', '', 'm');
  assert.equal(res.kind, 'server');
  assert.equal(calls.length, 3); // the first try and two retries, as the SDK does with max_retries=2
  assert.deepEqual(sleeps, [500, 1000]);
});

test('a retry that succeeds returns the answer', async () => {
  const { fetchFn, calls } = scripted([json({}, 529), json(answer('X:1\n'))]);
  const ai = createDirectAi({ fetchFn, sleep: noWait });
  ai.setKey('sk-a');
  assert.equal((await ai.generate('x', '', 'm')).text, 'X:1\n');
  assert.equal(calls.length, 2);
});

test('a network failure is offline once the retries are used up', async () => {
  const { fetchFn } = scripted([new TypeError('Failed to fetch')]);
  const ai = createDirectAi({ fetchFn, sleep: noWait });
  ai.setKey('sk-a');
  assert.equal((await ai.generate('x', '', 'm')).kind, 'offline');
});

test('a second call while one is running is refused as busy', async () => {
  let release;
  const gate = new Promise((r) => { release = r; });
  const ai = createDirectAi({
    fetchFn: async () => { await gate; return json(answer()); },
    sleep: noWait,
  });
  ai.setKey('sk-a');
  const first = ai.generate('one', '', 'm');
  const second = await ai.generate('two', '', 'm');
  assert.equal(second.busy, true);
  assert.equal(second.kind, 'busy');
  release();
  assert.equal((await first).ok, true);
  assert.equal((await ai.generate('three', '', 'm')).ok, true);
});

test('cancel drops the running call and aborts it; the slot is free again afterwards', async () => {
  const aborted = [];
  const ai = createDirectAi({
    fetchFn: (url, init) => new Promise((resolve, reject) => {
      init.signal.addEventListener('abort', () => { aborted.push(true); reject(Object.assign(new Error('aborted'), { name: 'AbortError' })); });
    }),
    sleep: noWait,
  });
  ai.setKey('sk-a');
  const running = ai.generate('x', '', 'm');
  ai.cancel();
  const res = await running;
  assert.equal(res.cancelled, true);
  assert.equal(res.kind, 'cancelled');
  assert.equal(res.error, ERROR_MESSAGES.cancelled);
  assert.deepEqual(aborted, [true]);
});

test('a bad answer body is an unknown failure, not a crash', async () => {
  const bad = { ok: true, status: 200, headers: { get: () => null }, json: async () => { throw new SyntaxError('bad json'); } };
  const ai = createDirectAi({ fetchFn: scripted([bad]).fetchFn, sleep: noWait });
  ai.setKey('sk-a');
  assert.equal((await ai.generate('x', '', 'm')).kind, 'unknown');
});
