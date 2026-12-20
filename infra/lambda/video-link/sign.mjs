// CloudFront signed URLs for the video tutorials (no dependencies: node:crypto only).
// A custom policy with a wildcard resource (`https://<host>/videos/<id>/*`) lets one query string open every file of a
// video: the playlist, its chunks, the captions and the chapters. See docs/plan/07-video-tutorials-plan.md, section 2.
import { createSign } from 'node:crypto';

/** How long a link works: 6 hours (a long session refreshes it, section 3 of the plan). */
export const TTL_SECONDS = 6 * 60 * 60;

/** The files of one published video, relative to its folder (`video/publish.py` writes them). */
export const FILES = Object.freeze({ playlist: 'index.m3u8', captions: 'captions.en.vtt', chapters: 'chapters.json' });

/** CloudFront's URL-safe base64: + becomes -, = becomes _, / becomes ~. @param {Buffer|string} data */
export function cfBase64(data) {
  return Buffer.from(data).toString('base64').replace(/\+/g, '-').replace(/=/g, '_').replace(/\//g, '~');
}

/** The custom policy text (compact JSON, signed exactly as sent). @param {string} resource @param {number} expires epoch s */
export function policyFor(resource, expires) {
  return JSON.stringify({ Statement: [{ Resource: resource, Condition: { DateLessThan: { 'AWS:EpochTime': expires } } }] });
}

/**
 * The query string that opens `resource` until `expires`.
 * @param {{resource:string, expires:number, keyPairId:string, privateKey:string}} o `privateKey` in PEM
 * @returns {string} `Policy=...&Signature=...&Key-Pair-Id=...`
 */
export function signedQuery({ resource, expires, keyPairId, privateKey }) {
  const policy = policyFor(resource, expires);
  const signer = createSign('RSA-SHA1'); // the algorithm CloudFront verifies for signed URLs
  signer.update(policy);
  return `Policy=${cfBase64(policy)}&Signature=${cfBase64(signer.sign(privateKey))}&Key-Pair-Id=${keyPairId}`;
}

/**
 * The answer for one video id, or null when the id is not a published video.
 * @param {string} id course module id (`m3`)
 * @param {{allowed:Set<string>|string[], host:string, now:number, keyPairId:string, privateKey:string, ttl?:number}} o
 *   `host` is the site's host name (`*` when the site has no custom domain); `now` is epoch ms
 * @returns {{ok:true, base:string, query:string, expires:number, playlist:string, captions:string, chapters:string}|null}
 *   `base` is a path on the site (`/videos/m3/`); the app resolves it against the address it asked
 */
export function linkFor(id, { allowed, host, now, keyPairId, privateKey, ttl = TTL_SECONDS }) {
  const ids = allowed instanceof Set ? allowed : new Set(allowed);
  if (typeof id !== 'string' || !/^m\d{1,2}$/.test(id) || !ids.has(id)) return null;
  const expires = Math.floor(now / 1000) + ttl;
  const base = `/videos/${id}/`;
  const query = signedQuery({ resource: `https://${host}${base}*`, expires, keyPairId, privateKey });
  return { ok: true, base, query, expires, ...FILES };
}
