/** A big Tap button for rhythm exercises and the calibration. A tap is a pointer press, Space or Enter on the focused
 * pad, or an assistive-technology activation (a click without a pointer). Each tap is reported with its time on the
 * `performance.now()` clock; the input event's own time stamp is used when it is plausible, because it is taken when
 * the press happened rather than when this handler ran. Held-key repeats and double reports of one press are ignored.
 * Nothing is announced per tap (it would drown the rhythm); the count is plain text and the caller announces it when the take ends. */
import { t } from '../core/i18n.js';
import { h } from '../core/dom.js';

/** Presses closer together than this (ms) are one press reported twice. */
export const MIN_TAP_GAP_MS = 25;

/**
 * @param {number|undefined} stamp an event's `timeStamp` @param {number} now `performance.now()`
 * @returns {number} the time to record: the stamp when it is a recent past time, else `now`
 */
export function tapTime(stamp, now) {
  return typeof stamp === 'number' && Number.isFinite(stamp) && stamp > 0 && stamp <= now + 1 && now - stamp < 250 ? stamp : now;
}

/**
 * @param {HTMLElement} root contents are replaced
 * @param {{onTap:(timeMs:number)=>void, label?:string, now?:()=>number}} opts
 * @returns {{button:HTMLButtonElement, setEnabled:(on:boolean)=>void, count:()=>number, setCount:(n:number)=>void, focus:()=>void, destroy:()=>void}}
 */
export function createTapPad(root, opts) {
  const now = opts.now || (() => performance.now());
  const btn = /** @type {HTMLButtonElement} */ (h('button', { cls: 'tap-pad', attrs: { type: 'button', 'aria-keyshortcuts': 'Space' } },
    h('span', { cls: 'tap-pad-label', text: opts.label || t('tap.label') })));
  const status = h('p', { cls: 'tap-count muted' }); // not a live region: it changes on every tap and would talk over the rhythm
  root.replaceChildren(btn, status);
  let n = 0;
  let last = -Infinity;
  let alive = true;

  function show() { status.textContent = n ? t('tap.count', { count: n }) : ''; }
  function tap(stamp) {
    if (!alive || btn.disabled) return;
    const at = tapTime(stamp, now());
    if (at - last < MIN_TAP_GAP_MS) return;
    last = at;
    n++;
    btn.classList.remove('hit'); // restart the CSS flash animation; no timer is involved
    void btn.offsetWidth;
    btn.classList.add('hit');
    show();
    opts.onTap(at);
  }

  const onPointer = (e) => { if (e.button === 0 || e.pointerType === 'touch' || e.pointerType === 'pen') { e.preventDefault(); btn.focus(); tap(e.timeStamp); } };
  const onKeyDown = (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat) tap(e.timeStamp); } };
  const onKeyUp = (e) => { if (e.key === ' ' || e.key === 'Enter') e.preventDefault(); };
  const onClick = (e) => { e.preventDefault(); if (e.detail === 0) tap(undefined); }; // pointer clicks were taken on press; detail 0 = AT or script
  btn.addEventListener('pointerdown', onPointer);
  btn.addEventListener('keydown', onKeyDown);
  btn.addEventListener('keyup', onKeyUp);
  btn.addEventListener('click', onClick);

  return {
    button: btn,
    setEnabled(on) { btn.disabled = !on; },
    count: () => n,
    setCount(v) { n = Math.max(0, v | 0); if (!n) last = -Infinity; show(); },
    focus: () => btn.focus(),
    destroy() { alive = false; btn.removeEventListener('pointerdown', onPointer); btn.removeEventListener('keydown', onKeyDown); btn.removeEventListener('keyup', onKeyUp); btn.removeEventListener('click', onClick); root.replaceChildren(); },
  };
}
