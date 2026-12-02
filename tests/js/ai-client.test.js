// The Claude assistant on the client: what the Send button may do, the one-time consent, the call and error texts, all against
// the mock bridge (no network, no DOM). Also: no AI host anywhere in the shipped assets, and every ai string exists.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createMockApi } from '../../src/music_abc/assets/js/bridge-mock.js';
import { setStrings, t, setStrict } from '../../src/music_abc/assets/js/core/i18n.js';
import { AI_ERROR_KINDS, contextFor, errorText, sendPrompt, sendState } from '../../src/music_abc/assets/js/tools/ai-client.js';
import { stripFences } from '../../src/music_abc/assets/js/validators/prompt-score.js';

const assets = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'src', 'music_abc', 'assets');
const strings = JSON.parse(fs.readFileSync(path.join(assets, 'strings', 'en.json'), 'utf8'));
const yes = async () => true;

/** The bridge with a log of the calls made through it. */
function logged(search) {
  const api = createMockApi(search);
  const log = [];
  return { log, api: new Proxy(api, { get: (o, k) => (typeof o[k] === 'function' ? (...a) => { log.push(k); return o[k](...a); } : o[k]) }) };
}

test('send button rules: always present, disabled without a credential, a notice points to Settings', () => {
  assert.deepEqual(sendState({ configured: false }), { configured: false, canSend: false, showNoKey: true, showCancel: false });
  assert.deepEqual(sendState(null), { configured: false, canSend: false, showNoKey: true, showCancel: false });
  assert.deepEqual(sendState({ configured: true }), { configured: true, canSend: true, showNoKey: false, showCancel: false });
  assert.equal(sendState({ configured: true }, false, false).canSend, false, 'an empty prompt cannot be sent');
  const busy = sendState({ configured: true }, true);
  assert.deepEqual([busy.canSend, busy.showCancel], [false, true]);
});

test('only repair and follow-up send the tune, and only when it is ticked and not empty', () => {
  assert.equal(contextFor('write', true, 'X:1'), '');
  assert.equal(contextFor('repair', false, 'X:1'), '');
  assert.equal(contextFor('repair', true, '  \n'), '');
  assert.equal(contextFor('followup', true, 'X:1\nK:C\n'), 'X:1\nK:C\n');
  assert.equal(contextFor('repair', true, null), '');
});

test('every error kind has a string, and a retry hint is added only for a sane number', () => {
  setStrings(strings); setStrict(true);
  for (const k of AI_ERROR_KINDS) assert.ok(t(`ai.error.${k}`).length > 5, k);
  assert.ok(t('ai.error.busy'));
  assert.match(errorText({ kind: 'rate_limit', retry_after: 12 }, t), /12 seconds/);
  assert.doesNotMatch(errorText({ kind: 'rate_limit', retry_after: -3 }, t), /seconds/);
  assert.equal(errorText({ kind: 'made-up' }, t), t('ai.error.unknown'));
  assert.equal(errorText(null, t), t('ai.error.unknown'));
  setStrict(null);
});

test('no credential: nothing is asked and nothing is sent', async () => {
  const { api, log } = logged('?mock=1');
  const res = await sendPrompt(api, { prompt: 'hi', askConsent: async () => { throw new Error('must not ask'); } });
  assert.deepEqual([res.ok, res.kind], [false, 'no_key']);
  assert.ok(!log.includes('ai_generate'));
});

test('consent is asked once, before the first send, and a refusal sends nothing', async () => {
  const { api, log } = logged('?mock=1&ai=1&aidelay=0');
  let asked = 0;
  const no = await sendPrompt(api, { prompt: 'hi', askConsent: async () => { asked += 1; return false; } });
  assert.deepEqual([no.ok, no.declined], [false, true]);
  assert.ok(!log.includes('ai_generate'));
  assert.equal((await api.ai_status()).consent, false);

  const first = await sendPrompt(api, { prompt: 'hi', askConsent: async () => { asked += 1; return true; } });
  assert.equal(first.ok, true);
  assert.equal(asked, 2);
  assert.equal((await api.ai_status()).consent, true);
  const second = await sendPrompt(api, { prompt: 'again', askConsent: async () => { asked += 1; return true; } });
  assert.equal(second.ok, true);
  assert.equal(asked, 2, 'never asked again after acceptance');
});

test('the bridge itself refuses a send without consent, a key, or a valid prompt', async () => {
  const api = createMockApi('?ai=1');
  assert.equal((await api.ai_generate('hi')).kind, 'consent');
  await api.settings_update({ ai_consent: true });
  for (const bad of [5, '', 'x'.repeat(20001)]) assert.equal((await api.ai_generate(bad)).ok, false);
  assert.equal((await api.ai_generate('hi', 7)).ok, false);
  assert.equal((await api.ai_generate('hi', 'y'.repeat(200001))).ok, false);
  const none = createMockApi('');
  await none.settings_update({ ai_consent: true });
  assert.equal((await none.ai_generate('hi')).kind, 'no_key');
});

test('the mock status never carries a key; setting and removing a key changes the source', async () => {
  const api = createMockApi('');
  assert.deepEqual(await api.ai_status(), { ok: true, configured: false, source: 'none', model: 'claude-opus-5-5', consent: false, stored_file: false });
  assert.equal((await api.ai_set_key('has space')).ok, false);
  assert.equal((await api.ai_set_key('')).ok, false);
  assert.equal((await api.ai_set_key('x'.repeat(513))).ok, false);
  const saved = await api.ai_set_key('sk-ant-secret-123');
  assert.deepEqual(saved, { ok: true, source: 'settings' });
  assert.doesNotMatch(JSON.stringify(await api.ai_status()), /secret/);
  assert.doesNotMatch(JSON.stringify((await api.get_state()).settings), /secret/);
  assert.deepEqual(await api.ai_clear_key(), { ok: true, source: 'none' });
  assert.equal((await api.ai_status()).configured, false);
});

test('ai_enabled is gone: settings ignore it and a model name must be well formed', async () => {
  const api = createMockApi('');
  const out = await api.settings_update({ ai_enabled: true, ai_consent: true, ai_model: 'bad model!' });
  assert.equal('ai_enabled' in out.settings, false);
  assert.equal(out.settings.ai_consent, true);
  assert.equal(out.settings.ai_model, 'claude-opus-5-5');
});

test('every error kind can be produced with ?aifail=<kind>, and the retry hint comes with a rate limit', async () => {
  for (const kind of ['auth', 'permission', 'billing', 'model', 'rate_limit', 'bad_request', 'server', 'timeout', 'offline', 'refusal']) {
    const api = createMockApi(`?ai=1&aidelay=0&aifail=${kind}`);
    const res = await sendPrompt(api, { prompt: 'hi', askConsent: yes });
    assert.deepEqual([res.ok, res.kind], [false, kind]);
    assert.ok(AI_ERROR_KINDS.includes(res.kind));
  }
  const rl = await sendPrompt(createMockApi('?ai=1&aidelay=0&aifail=rate_limit'), { prompt: 'hi', askConsent: yes });
  assert.equal(rl.retry_after, 12);
});

test('one call at a time, and cancel drops the result of the running call', async () => {
  const api = createMockApi('?ai=1&aidelay=30');
  await api.settings_update({ ai_consent: true });
  const first = api.ai_generate('one');
  const second = await api.ai_generate('two');
  assert.deepEqual([second.ok, second.busy], [false, true]);
  assert.equal((await first).ok, true);

  const running = api.ai_generate('three');
  await api.ai_cancel();
  const dropped = await running;
  assert.deepEqual([dropped.ok, dropped.cancelled], [false, true]);
  assert.equal((await api.ai_generate('four')).ok, true, 'free again once the cancelled call has returned');
  const slow = api.ai_generate('five');
  await api.ai_cancel();
  assert.equal((await api.ai_generate('six')).busy, true, 'busy while the cancelled call is still finishing');
  await slow;
});

test('the canned answer is raw: fenced, with chatter and a seeded bar defect, so the normal report finds problems', async () => {
  const api = createMockApi('?ai=1&aidelay=0');
  await api.settings_update({ ai_consent: true });
  const res = await sendPrompt(api, { prompt: 'a tune', askConsent: yes });
  assert.equal(res.ok, true);
  assert.match(res.text, /```/);
  const s = stripFences(res.text);
  assert.ok(s.fences > 0 && s.fences + s.chatter + s.outside > 1);
});

test('no AI host appears anywhere in the shipped JS, CSS, HTML, strings or content', () => {
  const hosts = /anthropic\.com|api\.anthropic|claude\.ai/i;
  const offenders = [];
  const visit = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { if (e.name !== 'soundbank') visit(p); continue; }
      if (!/\.(js|css|html|json|md|svg)$/.test(e.name)) continue;
      if (hosts.test(fs.readFileSync(p, 'utf8'))) offenders.push(path.relative(assets, p));
    }
  };
  visit(assets);
  assert.deepEqual(offenders, []);
});

test('every ai string key used by the code exists', () => {
  const used = new Set();
  for (const f of ['components/ai-send.js', 'tools/ai-client.js', 'shell/settings.js']) {
    const src = fs.readFileSync(path.join(assets, 'js', f), 'utf8');
    for (const m of src.matchAll(/['`](ai\.[A-Za-z_.]+|settings\.ai[A-Za-z.]*)['`]/g)) used.add(m[1]);
  }
  for (const k of used) assert.ok(k in strings, k);
  for (const k of ['settings.aiStatus.none', 'settings.aiStatus.settings', 'settings.aiStatus.env', 'settings.aiStatus.profile']) assert.ok(k in strings, k);
});

test('a view closed while the consent dialog is open never sends', async () => {
  const { api, log } = logged('?mock=1&ai=1&aidelay=0');
  let alive = true;
  const res = await sendPrompt(api, { prompt: 'hi', askConsent: async () => { alive = false; return true; }, isAlive: () => alive });
  assert.equal(res.ok, false);
  assert.ok(!log.includes('ai_generate'));
});

test('the tune tick box defaults: off for repair, on for follow-up (source rule in ai-send.js)', () => {
  const src = fs.readFileSync(path.join(assets, 'js', 'components', 'ai-send.js'), 'utf8');
  assert.match(src, /tick\.checked = mode === 'followup'/);
});
