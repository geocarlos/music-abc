/** The shell's "unsaved work" flag. Tools (sandbox, prompt workshop) report `setUnsaved(owner, bool)`; the native window-close
 * prompt reads the aggregate (any owner unsaved). The bridge is called only when the aggregate changes, one call at a time;
 * the confirmed state is recorded only on `ok: true`, so a failed report is retried with the next change. */

/**
 * @param {(unsaved: boolean) => Promise<{ok?: boolean}>} send reports the aggregate to the app (`set_unsaved`)
 * @param {{timeoutMs?: number}} [opts] a call that has not answered after `timeoutMs` (default 10 s) counts as failed, so the next change retries
 * @returns {{set: (owner: string, unsaved: boolean) => void, sync: () => void, readonly unsaved: boolean}}
 *   `sync` sends the current state even if nothing changed (boot: start from a clean flag)
 */
export function createUnsaved(send, { timeoutMs = 10000 } = {}) {
  const owners = new Set();
  let reported = null; // what the app last confirmed (null: unknown)
  let sending = false;
  function flush() {
    const want = owners.size > 0;
    if (sending || reported === want) return;
    sending = true;
    let done = false;
    const finish = (ok) => {
      if (done) return; // answered or timed out already: a late answer is ignored
      done = true; clearTimeout(timer); sending = false;
      if (ok) { reported = want; flush(); } // the state may have moved on while in flight
    };
    const timer = setTimeout(() => finish(false), timeoutMs);
    Promise.resolve().then(() => send(want)).then((res) => finish(!!(res && res.ok)), () => finish(false));
  }
  return {
    set(owner, unsaved) {
      if (unsaved) owners.add(owner); else owners.delete(owner);
      flush();
    },
    sync() { reported = null; flush(); },
    get unsaved() { return owners.size > 0; },
  };
}
