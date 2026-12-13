/** The "Send to Claude" part of a prompt box, shared by the Prompt Workshop and the `prompt` exercise: the button, the busy
 * state with Cancel, the note about where the text goes, the no-key notice (with a link to Settings) and the one-time
 * consent dialog. Nothing is sent without a click; there are no background calls (`ai_status` only reads local state).
 * The answer is handed to `onAnswer` as plain text: the caller puts it in a textarea. */
import { t } from '../core/i18n.js';
import { h, button } from '../core/dom.js';
import { call } from '../bridge.js';
import { openDialog } from './dialog.js';
import { showToast } from './toast.js';
import { sendState, sendPrompt, errorText, contextFor } from '../tools/ai-client.js';

/** The first-use notice. @returns {Promise<boolean>} true when accepted */
export async function askConsent() {
  const res = await openDialog({
    title: t('ai.consent.title'), body: t('ai.consent.body'), cancelValue: 'no',
    buttons: [{ label: t('ai.consent.no'), value: 'no', initial: true }, { label: t('ai.consent.yes'), value: 'yes', cls: 'btn primary' }],
  });
  return res.value === 'yes';
}

/**
 * @param {{api: object, host: HTMLElement, uid: string, getPrompt: () => string, getMode: () => string,
 *   getContext?: (() => string)|null, onAnswer: (text: string) => (void|Promise<void>), onBusy?: (busy: boolean) => void,
 *   announce?: (msg: string) => void, primary?: boolean}} o `primary: false` (inside a lesson step, where the step runner owns the primary button) draws Send as a normal button; `getContext` (repair and follow-up) adds an "include the tune" tick box
 * @returns {{refresh: () => Promise<void>, update: () => void, destroy: () => void, sendBtn: HTMLButtonElement}}
 */
export function mountAiSend(o) {
  const { api } = o;
  let alive = true; let status = null; let busy = false; let run = 0;
  const sendBtn = /** @type {HTMLButtonElement} */ (button(t('ai.send'), () => send(), o.primary === false ? 'btn' : 'btn primary'));
  const cancelBtn = /** @type {HTMLButtonElement} */ (button(t('ai.cancel'), () => cancel()));
  cancelBtn.hidden = true;
  const busyNote = h('span', { cls: 'muted ai-busy', attrs: { role: 'status' } });
  const noKey = h('p', { cls: 'notice ai-nokey', attrs: { hidden: '' } }, `${t('ai.noKey')} `,
    h('a', { text: t('ai.noKeyLink'), attrs: { href: '#/settings' } }));
  const note = h('p', { cls: 'muted ai-note', text: t('ai.note') });
  let tick = null; let tickRow = null;
  const parts = [h('div', { cls: 'pr-actions' }, sendBtn, cancelBtn, busyNote)];
  if (o.getContext) {
    tick = /** @type {HTMLInputElement} */ (h('input', { attrs: { type: 'checkbox', id: `${o.uid}-ai-ctx`, } }));
    tickRow = h('div', { cls: 'field ai-ctx' }, tick, h('label', { text: t('ai.includeTune'), attrs: { for: `${o.uid}-ai-ctx` } }));
    parts.push(tickRow);
  }
  parts.push(noKey, note);
  const box = h('div', { cls: 'ai-send' }, ...parts);
  o.host.append(box);

  let tickMode = null;
  /** Repair starts unticked (the box may hold text the learner has not reviewed); follow-up starts ticked (the box holds the answer). */
  function syncTick() {
    const mode = o.getMode();
    if (!tick || mode === tickMode) return;
    tickMode = mode;
    tick.checked = mode === 'followup';
  }
  function update() {
    syncTick();
    const st = sendState(status, busy, !!o.getPrompt().trim());
    sendBtn.disabled = !st.canSend;
    cancelBtn.hidden = !st.showCancel;
    noKey.hidden = !st.showNoKey;
    note.hidden = !st.configured;
    if (tick) { tick.disabled = busy; tickRow.hidden = o.getMode() === 'write'; }
  }
  async function refresh() {
    const res = await call(api, 'ai_status');
    if (!alive) return;
    status = res.ok ? res : null;
    update();
  }
  const fail = (text) => { if (alive) { showToast(text, { kind: 'error' }); o.announce?.(text); } };

  async function send() {
    if (busy) return;
    const my = ++run;
    busy = true; busyNote.textContent = t('ai.waiting'); update(); o.onBusy?.(true);
    let res;
    try {
      res = await sendPrompt(api, {
        prompt: o.getPrompt(), askConsent,
        context: contextFor(o.getMode(), tick ? tick.checked : false, o.getContext ? o.getContext() : ''),
        isAlive: () => alive && my === run,
      });
    } catch (e) { console.error(e); res = { ok: false, kind: 'unknown' }; }
    if (!alive || my !== run) return; // closed, or cancelled (a newer state owns the UI)
    busy = false; busyNote.textContent = ''; o.onBusy?.(false);
    await refresh();
    if (!alive) return;
    if (res.ok) {
      try { await o.onAnswer(res.text); } catch (e) { console.error(e); }
      if (alive && res.truncated) fail(t('ai.truncated'));
      else if (alive) o.announce?.(t('ai.received'));
    } else if (res.declined || res.cancelled) {
      /* nothing to say */
    } else if (res.busy) fail(t('ai.error.busy'));
    else fail(errorText(res, t));
    if (alive) sendBtn.focus();
  }

  async function cancel() {
    run += 1; // drop whatever comes back
    busy = false; busyNote.textContent = ''; o.onBusy?.(false);
    update();
    await call(api, 'ai_cancel');
    if (alive) { o.announce?.(t('ai.cancelled')); sendBtn.focus(); }
  }

  refresh();
  return {
    refresh, update, sendBtn,
    destroy() {
      alive = false; run += 1; box.remove();
      if (busy) call(api, 'ai_cancel'); // leaving the view mid-request: tell Python to drop the result
    },
  };
}
