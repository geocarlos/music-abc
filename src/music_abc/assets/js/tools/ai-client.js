/** The Claude assistant, client side and without a DOM: what the Send button may do, the one-time consent step, the call
 * and the error texts. The network is only ever touched by Python (`ai_generate`); this file never sees a key.
 * The answer is untrusted text: callers put it in a textarea (`value`) or draw it with abcjs, never as markup. */
import { call } from '../bridge.js';

/** Error kinds Python can return; each has a string `ai.error.<kind>`. */
export const AI_ERROR_KINDS = Object.freeze(['auth', 'permission', 'billing', 'model', 'rate_limit', 'bad_request', 'server',
  'timeout', 'offline', 'refusal', 'no_key', 'consent', 'unknown']);

/**
 * What the Send button and the no-key notice do. The assistant is always part of the prompt box: without a credential the
 * button is disabled and a notice points to Settings. While a request runs the button is disabled and Cancel shows.
 * @param {{configured?: boolean}|null|undefined} status the `ai_status` answer (null while unknown or failed)
 * @param {boolean} [busy]
 * @param {boolean} [hasPrompt=true] the prompt box is not empty
 * @returns {{configured: boolean, canSend: boolean, showNoKey: boolean, showCancel: boolean}}
 */
export function sendState(status, busy = false, hasPrompt = true) {
  const configured = !!(status && status.configured === true);
  return { configured, canSend: configured && !busy && hasPrompt, showNoKey: !configured, showCancel: !!busy };
}

/**
 * The tune text to send along with the prompt: only in repair and follow-up modes, only when the learner ticked the box,
 * and only if there is something there.
 * @param {string} mode `write`, `repair` or `followup`
 * @param {boolean} included
 * @param {string} text
 * @returns {string}
 */
export function contextFor(mode, included, text) {
  if (mode === 'write' || !included) return '';
  const s = String(text == null ? '' : text);
  return s.trim() ? s : '';
}

/**
 * The learner-facing text for a failed result.
 * @param {{kind?: string, retry_after?: number, error?: string}} res
 * @param {(key: string, vars?: object) => string} t
 * @returns {string}
 */
export function errorText(res, t) {
  const kind = res && AI_ERROR_KINDS.includes(res.kind) ? res.kind : 'unknown';
  const base = t(`ai.error.${kind}`);
  const secs = res && Number.isInteger(res.retry_after) && res.retry_after > 0 ? res.retry_after : 0;
  return secs ? `${base} ${t('ai.retryAfter', { seconds: secs })}` : base;
}

/**
 * Send one prompt. Order: the credential must exist, the one-time consent must have been accepted (`askConsent()` shows the
 * notice; refusing stops here and nothing is sent), then `ai_generate`. Never throws.
 * @param {object} api the bridge
 * @param {{prompt: string, context?: string, askConsent: () => Promise<boolean>, isAlive?: () => boolean}} opts
 * @returns {Promise<{ok: boolean, text?: string, truncated?: boolean, kind?: string, cancelled?: boolean, busy?: boolean,
 *   declined?: boolean, retry_after?: number}>}
 */
export async function sendPrompt(api, { prompt, context = '', askConsent, isAlive = () => true }) {
  if (typeof prompt !== 'string' || !prompt.trim()) return { ok: false, kind: 'bad_request' };
  const st = await call(api, 'ai_status');
  if (!st.ok) return { ok: false, kind: 'unknown' };
  if (!st.configured) return { ok: false, kind: 'no_key' };
  if (!st.consent) {
    if (!(await askConsent()) || !isAlive()) return { ok: false, declined: true, kind: 'consent' };
    const saved = await call(api, 'settings_update', { ai_consent: true });
    if (!saved.ok || !saved.settings || saved.settings.ai_consent !== true) return { ok: false, kind: 'unknown' };
  }
  if (!isAlive()) return { ok: false, cancelled: true, kind: 'cancelled' }; // the view closed or Cancel was pressed meanwhile
  const res = await call(api, 'ai_generate', prompt, context);
  if (res.ok) return { ok: true, text: String(res.text || ''), truncated: res.truncated === true };
  return { ok: false, kind: res.kind || 'unknown', cancelled: res.cancelled === true, busy: res.busy === true,
    retry_after: res.retry_after };
}
