/** The optional Claude assistant in the browser: the adapter behind `ai_*` in the web build (`ai.py` is the desktop twin).
 *
 * The learner's own API key is typed into the page and held in memory only; the page never stores it or logs it.
 * The request is the same one `ai.py` makes through the SDK (`POST /v1/messages?beta=true`, the same beta header,
 * `fallbacks`, `output_config`, system prompt and model). It goes to this site's own path, `api/anthropic/`, and the
 * CloudFront distribution forwards that path to Anthropic (see docs/plan/06-web-app-plan.md, section 5.6), so the page
 * makes no call to any other host. Errors map to the same kinds and messages as `ai.py`, and the same retry count applies. */

/** Same-origin path; the distribution forwards `api/anthropic/*` to the Anthropic API and strips the prefix. */
export const API_PATH = 'api/anthropic/v1/messages?beta=true';
export const API_VERSION = '2023-06-01';
export const BETAS = ['server-side-fallback-2026-07-01'];
export const FALLBACKS = 'default';
export const EFFORT = 'medium';
export const MAX_TOKENS = 16000;
export const TIMEOUT_MS = 120000;
export const MAX_RETRIES = 2;
export const MAX_KEY_CHARS = 512;

export const SYSTEM_PROMPT = (
  'You write music in ABC notation, version 2.1. Unless the user asks for something else, answer with '
  + 'exactly one tune in valid ABC 2.1 and keep any commentary brief.'
);

export const ERROR_MESSAGES = {
  auth: 'The API key was not accepted.',
  permission: 'This API key is not allowed to use that model.',
  billing: 'The API account has a billing problem.',
  model: 'The model is not available.',
  rate_limit: 'Too many requests right now. Please try again shortly.',
  bad_request: 'The request was not accepted.',
  server: 'The service had a problem. Please try again.',
  timeout: 'The request took too long.',
  offline: 'Could not reach the service. Check your connection.',
  refusal: 'The model declined this request.',
  no_key: 'No API key is configured.',
  consent: 'Please accept the notice before the first send.',
  cancelled: 'The request was cancelled.',
  unknown: 'The request failed.',
};

const CATEGORY = /^[a-z0-9_]{1,40}$/;
const RETRY_STATUS = new Set([408, 409, 429]);

/** Same message as `ai.py` `fail()`: a fixed kind, a fixed text, and any extra fields. */
export function fail(kind, extra = {}) {
  return { ok: false, kind, error: ERROR_MESSAGES[kind] ?? ERROR_MESSAGES.unknown, ...extra };
}

/** Same rules as `ai.clean_key`: printable ASCII, no spaces, at most 512 characters. Returns the key or null. */
export function cleanKey(key) {
  if (typeof key !== 'string') return null;
  const k = key.trim();
  if (!k || k.length > MAX_KEY_CHARS || !/^[!-~]+$/.test(k)) return null;
  return k;
}

/** The error kind for an HTTP status, as `ai._classify` maps SDK exceptions. */
export function kindForStatus(status) {
  if (status === 401) return 'auth';
  if (status === 403) return 'permission';
  if (status === 402) return 'billing';
  if (status === 404) return 'model';
  if (status === 429) return 'rate_limit';
  if (status === 400) return 'bad_request';
  if (status >= 500) return 'server';
  return 'unknown';
}

/** The text of a successful answer, as `ai._result`. */
export function resultOf(body, requestModel) {
  const reason = body && body.stop_reason;
  if (reason === 'refusal') {
    const category = body.stop_details && body.stop_details.category;
    return fail('refusal', typeof category === 'string' && CATEGORY.test(category) ? { category } : {});
  }
  const text = (Array.isArray(body && body.content) ? body.content : [])
    .filter((b) => b && b.type === 'text' && typeof b.text === 'string')
    .map((b) => b.text).join('');
  if (!text.trim()) return fail('unknown');
  const usage = (body && body.usage) || {};
  return {
    ok: true, text, model: String((body && body.model) || requestModel),
    truncated: reason === 'max_tokens',
    usage: { input_tokens: Number(usage.input_tokens) || 0, output_tokens: Number(usage.output_tokens) || 0 },
  };
}

/** The request body, as `ai.py` `_call` builds it (the prompt, then the tune in tags when there is one). */
export function requestBody(prompt, context, model) {
  const content = context ? `${prompt}\n\n<tune>\n${context}\n</tune>` : prompt;
  return {
    model, max_tokens: MAX_TOKENS, system: SYSTEM_PROMPT, fallbacks: FALLBACKS,
    output_config: { effort: EFFORT }, messages: [{ role: 'user', content }],
  };
}

/**
 * @param {object} [opts]
 * @param {(url: string, init: object) => Promise<Response>} [opts.fetchFn]
 * @param {(ms: number) => Promise<void>} [opts.sleep] injectable for tests
 */
export function createDirectAi({ fetchFn = (...a) => fetch(...a), sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  let key = null;          // the learner's key: memory only
  let running = false;     // an HTTP call is in flight (even one whose result is no longer wanted)
  let active = null;       // the call whose result is still wanted
  let controller = null;
  let counter = 0;

  async function send(body, headers, signal) {
    return fetchFn(API_PATH, {
      method: 'POST', headers, body: JSON.stringify(body), signal, credentials: 'omit', referrerPolicy: 'no-referrer',
    });
  }

  async function call(prompt, context, model, mine) {
    const body = requestBody(prompt, context, model);
    const headers = {
      'content-type': 'application/json',
      'x-api-key': key,
      'anthropic-version': API_VERSION,
      'anthropic-beta': BETAS.join(','),
    };
    for (let attempt = 0; ; attempt += 1) {
      if (active !== mine) return fail('cancelled', { cancelled: true });
      controller = new AbortController();
      let timedOut = false;
      const timer = setTimeout(() => { timedOut = true; controller.abort(); }, TIMEOUT_MS);
      let res;
      try {
        res = await send(body, headers, controller.signal);
      } catch (err) {
        clearTimeout(timer);
        if (active !== mine) return fail('cancelled', { cancelled: true });
        if (timedOut) return fail('timeout');
        if (attempt < MAX_RETRIES) { await sleep(500 * 2 ** attempt); continue; }
        return fail('offline');
      }
      clearTimeout(timer);
      if (active !== mine) return fail('cancelled', { cancelled: true });
      if (res.ok) {
        try {
          return resultOf(await res.json(), model);
        } catch {
          return fail('unknown');
        }
      }
      const retryable = RETRY_STATUS.has(res.status) || res.status >= 500;
      if (retryable && attempt < MAX_RETRIES) { await sleep(500 * 2 ** attempt); continue; }
      const extra = {};
      if (res.status === 429) {
        const seconds = Number(res.headers.get('retry-after'));
        if (Number.isInteger(seconds) && seconds > 0 && seconds <= 3600) extra.retry_after = seconds;
      }
      return fail(kindForStatus(res.status), extra);
    }
  }

  return {
    source: () => (key ? 'settings' : 'none'),
    storedFile: () => false,
    setKey(value) {
      const k = cleanKey(value);
      if (!k) return { ok: false, error: 'The key is not valid.' };
      key = k;
      return { ok: true, source: 'settings' };
    },
    clearKey() {
      key = null;
      return { ok: true, source: 'none' };
    },
    async generate(prompt, context, model) {
      if (running) return { ok: false, busy: true, kind: 'busy', error: 'Another request is running.' };
      if (!key) return fail('no_key');
      running = true;
      const mine = ++counter;
      active = mine;
      try {
        const out = await call(prompt, context, model, mine);
        return active === mine ? out : fail('cancelled', { cancelled: true });
      } catch {
        return fail('unknown');
      } finally {
        running = false;
        if (active === mine) active = null;
        controller = null;
      }
    },
    cancel() {
      active = null;
      if (controller) controller.abort();
    },
  };
}
