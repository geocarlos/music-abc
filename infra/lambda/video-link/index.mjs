// GET /api/video/<id> -> a signed link to one video tutorial (JSON). Reached only through CloudFront (function URL with
// origin access control). The private signing key is read once per container from SSM Parameter Store (SecureString).
// Environment: KEY_PARAMETER (SSM name), KEY_PAIR_ID (CloudFront public key id), VIDEO_IDS ("m1,m2,..."), SITE_HOST.
import { GetParameterCommand, SSMClient } from '@aws-sdk/client-ssm';
import { linkFor } from './sign.mjs';

const ssm = new SSMClient({});
let keyPromise = null;

function privateKey() {
  keyPromise ??= ssm.send(new GetParameterCommand({ Name: process.env.KEY_PARAMETER, WithDecryption: true }))
    .then((r) => r.Parameter.Value)
    .catch((e) => { keyPromise = null; throw e; }); // retry on the next request
  return keyPromise;
}

const reply = (statusCode, body) => ({
  statusCode,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  body: JSON.stringify(body),
});

export async function handler(event) {
  const method = event?.requestContext?.http?.method || 'GET';
  if (method !== 'GET' && method !== 'HEAD') return reply(405, { ok: false, error: 'method not allowed' });
  const m = /^\/api\/video\/([a-z0-9]{1,8})\/?$/.exec(event?.rawPath || '');
  const allowed = String(process.env.VIDEO_IDS || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (!m || !allowed.includes(m[1])) return reply(404, { ok: false, error: 'no such video' });
  try {
    const link = linkFor(m[1], {
      allowed, host: process.env.SITE_HOST || '*', now: Date.now(),
      keyPairId: process.env.KEY_PAIR_ID, privateKey: await privateKey(),
    });
    return reply(200, link);
  } catch (e) {
    console.error('video link failed', e?.name || e);
    return reply(503, { ok: false, error: 'the video link could not be made' });
  }
}
