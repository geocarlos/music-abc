// The video link signer (infra/lambda/video-link/sign.mjs): signatures CloudFront can verify, one policy per video,
// and nothing for an id that is not a published video.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createVerify, generateKeyPairSync } from 'node:crypto';
import { cfBase64, FILES, linkFor, policyFor, signedQuery, TTL_SECONDS } from '../../infra/lambda/video-link/sign.mjs';

const { publicKey, privateKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048, publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});
const fromCf = (s) => Buffer.from(s.replace(/-/g, '+').replace(/_/g, '=').replace(/~/g, '/'), 'base64');
const parse = (query) => Object.fromEntries(query.split('&').map((p) => { const i = p.indexOf('='); return [p.slice(0, i), p.slice(i + 1)]; }));

test('cfBase64 uses only the characters CloudFront allows in a query string', () => {
  const bytes = Buffer.from(Array.from({ length: 256 }, (_, i) => i));
  const s = cfBase64(bytes);
  assert.match(s, /^[A-Za-z0-9\-_~]+$/);
  assert.deepEqual(fromCf(s), bytes);
});

test('the policy is compact JSON with the resource and the expiry', () => {
  const p = policyFor('https://example.com/videos/m3/*', 1700000000);
  assert.equal(p, '{"Statement":[{"Resource":"https://example.com/videos/m3/*","Condition":{"DateLessThan":{"AWS:EpochTime":1700000000}}}]}');
});

test('the signature verifies with the public key (RSA-SHA1 over the policy)', () => {
  const q = parse(signedQuery({ resource: 'https://example.com/videos/m1/*', expires: 1700000000, keyPairId: 'K2TEST', privateKey }));
  assert.deepEqual(Object.keys(q), ['Policy', 'Signature', 'Key-Pair-Id']);
  assert.equal(q['Key-Pair-Id'], 'K2TEST');
  const policy = fromCf(q.Policy).toString('utf8');
  assert.equal(policy, policyFor('https://example.com/videos/m1/*', 1700000000));
  const v = createVerify('RSA-SHA1');
  v.update(policy);
  assert.ok(v.verify(publicKey, fromCf(q.Signature)));
});

test('linkFor covers every file of one video, for six hours', () => {
  const now = Date.UTC(2026, 11, 19, 12, 0, 0);
  const link = linkFor('m3', { allowed: ['m1', 'm3'], host: 'abcmusic.example.com', now, keyPairId: 'K2TEST', privateKey });
  assert.equal(link.ok, true);
  assert.equal(link.base, '/videos/m3/');
  assert.equal(link.expires, now / 1000 + TTL_SECONDS);
  assert.equal(TTL_SECONDS, 21600);
  assert.deepEqual([link.playlist, link.captions, link.chapters], [FILES.playlist, FILES.captions, FILES.chapters]);
  const policy = JSON.parse(fromCf(parse(link.query).Policy).toString('utf8'));
  assert.equal(policy.Statement[0].Resource, 'https://abcmusic.example.com/videos/m3/*', 'only this video, not the others');
});

test('video-keys: a new pair signs and verifies, and the public key is derived from the private one', async () => {
  const keys = await import('../../infra/video-keys.mjs'); // importing must not run the command
  assert.equal(keys.PARAMETER, '/musicabc/video-signing-key');
  assert.match(keys.PUBLIC_FILE.replace(/\\/g, '/'), /infra\/keys\/video-public\.pem$/);
  const pair = keys.newPair();
  assert.match(pair.publicKey, /^-----BEGIN PUBLIC KEY-----/);
  assert.equal(keys.publicOf(pair.privateKey).trim(), pair.publicKey.trim());
  const q = parse(signedQuery({ resource: 'https://x/videos/m1/*', expires: 1, keyPairId: 'K', privateKey: pair.privateKey }));
  const v = createVerify('RSA-SHA1');
  v.update(fromCf(q.Policy));
  assert.ok(v.verify(pair.publicKey, fromCf(q.Signature)));
});

test('linkFor refuses ids that are not published videos, and odd ids', () => {
  const o = { allowed: new Set(['m1']), host: '*', now: 0, keyPairId: 'K', privateKey };
  for (const id of ['m2', 'm1/../m2', '../m1', 'M1', '', null, 'm123', 'x1']) assert.equal(linkFor(id, o), null, String(id));
  assert.ok(linkFor('m1', o));
});
