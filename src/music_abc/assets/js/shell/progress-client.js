/** Saves progress through the bridge. Updates are queued and sent one at a time, in order, after a short pause
 * (500 ms), or at once on `flush()` (route change, `pagehide`, `visibilitychange` to hidden, `beforeunload`). Every answer
 * carries the full snapshot, which is applied to the store. Only ids, flags and scores are ever sent: the payload builders
 * below accept nothing else (and check ids and ranges like progress.py), so learner ABC cannot reach the progress file.
 *
 * Guarantees
 *   - Nothing is lost on fast navigation: ops stay queued until the bridge has accepted them, and an op that arrives
 *     while a send is in flight is sent after it (a single serial chain, never two calls at once).
 *   - A failed op stays at the head of the queue until it succeeds; nothing behind it is sent first. It is retried with
 *     backoff of 1, 2, 4, 8, 16 s, then every 30 s. A try is counted only when it is really sent: a `flush()` during
 *     the wait sends nothing and only re-arms the timer, so quick route changes cannot burn tries.
 *   - While anything is unsaved after a failure the store holds `progressPending` (count) and `progressError` (last
 *     error text) for the notice bar; both clear only when the queue is empty, never on an unrelated success.
 *   - The bridge answers a failure with an error string only, so a validation rejection cannot be told from an outage
 *     and is retried too; the client checks ids and ranges before queueing, so that should not happen.
 *   - Ops are dropped only when they can never succeed: read-only progress, or invalid input (warned about).
 *   - Limitation: a send already in flight when the window closes may not complete; nothing can be done about that from
 *     the page. Ops still queued at that moment are flushed by `pagehide` / `visibilitychange` / `beforeunload`. */
import { call } from '../bridge.js';
import { isStepId, isCheckpointId } from '../validators/progress-rules.js';

const CONTENT_VERSION = /^[A-Za-z0-9._-]{1,64}$/;
const BACKOFF_MS = [1000, 2000, 4000, 8000, 16000, 30000];
const EAR_KINDS = ['interval', 'chord', 'scale', 'mode', 'progression', 'direction'];
const CAPSTONE_STATUSES = ['not_started', 'in_progress', 'completed'];
const MAX_BOOK_CHARS = 260;
const CHECK_ID = /^[A-Za-z0-9_.-]{1,60}$/;
// eslint-disable-next-line no-control-regex
const CONTROL = /[\x00-\x1f]/;

/**
 * @param {object} opts
 * @param {object} opts.api the bridge (`progress_update`, `progress_reset`, `progress_dismiss_notice`)
 * @param {{get:Function,set:Function}} opts.store holds `progress` (the snapshot); receives `progressError` and `progressPending`
 * @param {(message:string)=>void} [opts.onError] called for every failed write attempt
 * @param {number} [opts.debounceMs=500]
 * @param {{setTimeout:Function, clearTimeout:Function}} [opts.timers] injectable for tests
 * @param {()=>number} [opts.now] injectable clock (ms)
 * @param {Function} [opts.callFn] injectable bridge caller (defaults to `call` from bridge.js)
 */
export function createProgressClient({ api, store, onError = () => {}, debounceMs = 500, timers = globalThis, now = () => Date.now(), callFn = call }) {
  /** @type {Array<{op:string, payload:object}>} */
  const queue = [];
  let timer = null;
  let chain = Promise.resolve();
  let busy = 0;
  let resetHook = () => {};
  let failures = 0; // consecutive failed sends of the head op
  let retryAt = 0; // the head op may be sent again from this time

  const isReadOnly = () => !!(store.get('progress') || {}).read_only;
  const apply = (snapshot) => {
    if (snapshot && typeof snapshot === 'object' && !Array.isArray(snapshot)) store.set('progress', snapshot);
  };
  const showPending = (error) => {
    store.set('progressError', error);
    store.set('progressPending', queue.length);
  };
  const clearPending = () => {
    failures = 0; retryAt = 0;
    if (store.get('progressError')) store.set('progressError', '');
    if (store.get('progressPending')) store.set('progressPending', 0);
  };
  const schedule = (ms) => {
    if (timer !== null) timers.clearTimeout(timer);
    timer = timers.setTimeout(() => { timer = null; flush(); }, ms);
  };

  async function drain() {
    while (queue.length) {
      if (isReadOnly()) { queue.length = 0; clearPending(); return; }
      const wait = retryAt - now();
      if (wait > 0) { schedule(wait); return; } // still backing off: no early send, no try burnt
      const item = queue[0];
      const res = await callFn(api, 'progress_update', item.op, item.payload);
      if (res.ok) {
        queue.shift();
        failures = 0; retryAt = 0;
        apply(res.progress);
        if (queue.length === 0) clearPending(); else if (store.get('progressPending')) store.set('progressPending', queue.length);
        continue;
      }
      const text = res.error || 'Your progress could not be saved.';
      failures += 1;
      const delay = BACKOFF_MS[Math.min(failures, BACKOFF_MS.length) - 1];
      retryAt = now() + delay;
      showPending(text);
      onError(text);
      schedule(delay);
      return;
    }
    if (store.get('progressPending')) clearPending();
  }

  /** Run `fn` after everything queued so far, one at a time. */
  function serial(fn) {
    busy += 1;
    const run = chain.then(async () => { try { return await fn(); } finally { busy -= 1; } });
    chain = run.then(() => {}, () => {});
    return run;
  }

  /**
   * Send everything queued now.
   * @returns {Promise<void>} settles when the queue has been tried
   */
  function flush() {
    if (timer !== null) { timers.clearTimeout(timer); timer = null; }
    return serial(drain);
  }

  function enqueue(op, payload) {
    if (isReadOnly()) return;
    queue.push({ op, payload });
    if (store.get('progressPending')) store.set('progressPending', queue.length);
    if (failures === 0) schedule(debounceMs); // while backing off the retry timer stays as it is
  }

  const reject = (op, why) => { console.warn(`progress: ${op} ignored: ${why}`); };
  const withVersion = (payload, version) => (typeof version === 'string' && CONTENT_VERSION.test(version) ? { ...payload, content_version: version } : payload);

  return {
    /** Queue a passed step (`helped`: finished with the solution or a skip). Invalid ids are warned about and not queued. */
    recordStep({ step, passed = true, helped = false, contentVersion }) {
      if (!isStepId(step)) return reject('record_step', 'invalid step id');
      enqueue('record_step', withVersion({ step, passed: !!passed, helped: !!helped }, contentVersion));
    },
    /** Queue a finished checkpoint attempt. `score` is the ratio from `checkpointScore`; `checks` maps step ids to true/false. */
    recordCheckpoint({ id, score, passed, checks, contentVersion }) {
      if (!isCheckpointId(id)) return reject('record_checkpoint', 'invalid checkpoint id');
      if (typeof score !== 'number' || !Number.isFinite(score) || score < 0 || score > 1) return reject('record_checkpoint', 'score must be 0 to 1');
      const payload = { id, score, passed: !!passed };
      if (checks && typeof checks === 'object') {
        const entries = Object.entries(checks);
        if (entries.length > 40 || entries.some(([k, v]) => !CHECK_ID.test(k) || typeof v !== 'boolean')) return reject('record_checkpoint', 'invalid checks');
        if (entries.length) payload.checks = checks;
      }
      enqueue('record_checkpoint', withVersion(payload, contentVersion));
    },
    /**
     * Queue a personalization value, validated like progress.py: `instrument` is a whole General MIDI program number
     * 0 to 127 (a digit string is accepted), `style` is trimmed single-line text of 1 to 40 characters. Anything else is
     * warned about and not queued.
     */
    setPersonalization(key, value) {
      if (key === 'instrument') {
        const n = typeof value === 'string' && /^\d{1,3}$/.test(value) ? Number(value) : value;
        if (!Number.isInteger(n) || n < 0 || n > 127) return reject('set_personalization', 'instrument must be a whole number from 0 to 127');
        enqueue('set_personalization', { instrument: n });
      } else if (key === 'style') {
        const text = typeof value === 'string' ? value.trim() : '';
        if (!text || [...text].length > 40 || CONTROL.test(text)) return reject('set_personalization', 'style must be 1 to 40 characters on one line');
        enqueue('set_personalization', { style: text });
      } else reject('set_personalization', `unknown key ${JSON.stringify(key)}`);
    },
    /**
     * Queue ear-training accuracy as counts only, validated like progress.py: `kind` is one of the six ear kinds,
     * `asked` a whole number 1 to 1000, `correct` a whole number 0 to `asked`. Anything else is warned about and not queued.
     * @param {{kind:string, asked:number, correct:number}} counts
     */
    recordEar(counts) {
      const { kind, asked, correct } = counts && typeof counts === 'object' ? counts : {};
      if (!EAR_KINDS.includes(kind)) return reject('record_ear', 'unknown ear kind');
      if (!Number.isInteger(asked) || asked < 1 || asked > 1000) return reject('record_ear', 'asked must be a whole number from 1 to 1000');
      if (!Number.isInteger(correct) || correct < 0 || correct > asked) return reject('record_ear', 'correct must be a whole number from 0 to asked');
      enqueue('record_ear', { kind, asked, correct });
    },
    /**
     * Queue the capstone state, validated like progress.py: `status` is one of the three capstone statuses, `book` (optional) is a
     * short path relative to the workspace, such as `books/My Capstone.abc`. Anything else is warned about and not queued.
     * @param {{status:string, book?:string}} state
     */
    setCapstone(state) {
      const { status, book } = state && typeof state === 'object' ? state : {};
      if (!CAPSTONE_STATUSES.includes(status)) return reject('set_capstone', 'unknown status');
      const payload = { status };
      if (book !== undefined) {
        if (typeof book !== 'string' || !book || book.length > MAX_BOOK_CHARS || CONTROL.test(book) || book.includes(':')
          || book.startsWith('/') || book.startsWith('\\') || book.replace(/\\/g, '/').split('/').some((p) => p === '' || p === '.' || p === '..')) {
          return reject('set_capstone', 'book must be a short relative path inside the workspace');
        }
        payload.book = book;
      }
      enqueue('set_capstone', payload);
    },
    flush,
    /** Anything queued or being sent. */
    hasPending: () => queue.length > 0 || busy > 0,
    /** Run after a successful reset (the shell clears in-memory lesson sessions here). */
    onReset(fn) { resetHook = typeof fn === 'function' ? fn : () => {}; },
    /**
     * Reset progress after saving what is queued. `scope` is `all`, `m3`, `m3-l2` or `m3-cp`.
     * @returns {Promise<{ok:boolean, error?:string}>}
     */
    reset(scope) {
      return serial(async () => {
        await drain();
        const res = await callFn(api, 'progress_reset', scope);
        if (!res.ok) {
          const text = res.error || 'Progress could not be reset.';
          onError(text);
          return { ok: false, error: text };
        }
        queue.length = 0; // only now: anything still queued (a failed op) belongs to the state that was just wiped
        clearPending();
        apply(res.progress);
        try { resetHook(scope); } catch (e) { console.error(e); }
        return { ok: true };
      });
    },
    /** Hide the corrupt-file notice, here at once and in the backend. */
    dismissNotice() {
      const cur = store.get('progress');
      if (cur && cur.notice) store.set('progress', { ...cur, notice: '' });
      return serial(async () => {
        const res = await callFn(api, 'progress_dismiss_notice');
        if (res.ok) apply(res.progress);
        return res;
      });
    },
  };
}
