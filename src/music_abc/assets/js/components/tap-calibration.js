/** Tap calibration for the settings page: a click plays four lead-in beats and four target beats at a steady tempo;
 * the learner taps along with the target beats and the mean of (tap - click) becomes the tap offset (positive: taps
 * register late). The offset is handed to `onApply`, which writes it through the settings update path (clamped to
 * -500..500). Nothing is timed against the learner: the run starts on a button press and a failed run just says so. */
import { t } from '../core/i18n.js';
import { h } from '../core/dom.js';
import { metronome as sharedMetronome } from '../player/metronome.js';
import { createTapPad } from './tap-pad.js';
import { calibrateOffset } from '../validators/rhythm.js';

const BPM = 90;
const LEAD_IN = 4;
const TARGETS = 4;
/** A run whose taps wander more than this (ms, standard deviation) gives no trustworthy offset. */
export const MAX_SPREAD_MS = 120;

/**
 * @param {HTMLElement} root contents are replaced
 * @param {{onApply:(offsetMs:number)=>void, metronome?:{start:Function}, createTapPad?:typeof createTapPad, disabled?:boolean}} opts
 * @returns {{destroy:()=>void}}
 */
export function createTapCalibration(root, opts) {
  const metro = opts.metronome || sharedMetronome;
  const make = opts.createTapPad || createTapPad;
  let alive = true;
  let run = null;
  let clicks = []; // performance.now() times of the target clicks
  let taps = [];

  const bStart = /** @type {HTMLButtonElement} */ (h('button', { cls: 'btn', text: t('calibrate.start'), attrs: { type: 'button' } }));
  bStart.disabled = !!opts.disabled;
  const status = h('p', { cls: 'muted', attrs: { role: 'status' } });
  const padRoot = h('div', { cls: 'rt-pad' });
  padRoot.hidden = true;
  root.replaceChildren(h('p', { cls: 'muted', text: t('calibrate.help') }), bStart, status, padRoot);

  const pad = make(padRoot, { onTap: (at) => { taps.push(at); } });

  function finish(reason, error) {
    run = null;
    if (!alive) return;
    bStart.textContent = t('calibrate.start');
    bStart.setAttribute('aria-pressed', 'false');
    pad.setEnabled(false);
    if (reason === 'error') { status.textContent = t('calibrate.failed', { detail: error && error.message ? error.message : '' }); return; }
    if (reason === 'stopped') { status.textContent = t('calibrate.stopped'); return; }
    const r = calibrateOffset(clicks, taps);
    if (!r.ok) { status.textContent = t('calibrate.notEnough', { count: r.pairs, needed: 3 }); return; }
    if (r.spreadMs > MAX_SPREAD_MS) { status.textContent = t('calibrate.uneven', { ms: Math.round(r.spreadMs) }); return; }
    opts.onApply(r.offsetMs);
    status.textContent = t(r.offsetMs === 0 ? 'calibrate.doneZero' : r.offsetMs > 0 ? 'calibrate.doneLate' : 'calibrate.doneEarly', { ms: Math.abs(r.offsetMs) });
  }

  bStart.addEventListener('click', () => {
    if (run) { run.stop(); return; }
    clicks = []; taps = [];
    pad.setCount(0);
    pad.setEnabled(true);
    padRoot.hidden = false;
    bStart.textContent = t('calibrate.stop');
    bStart.setAttribute('aria-pressed', 'true');
    status.textContent = t('calibrate.running');
    let mine = null;
    try {
      mine = metro.start({
        bpm: BPM, beatsPerBar: 4, countInBeats: LEAD_IN, totalBeats: LEAD_IN + TARGETS + 1, leadIn: 0.5, tailS: 0.3,
        onStart: (r) => { clicks = Array.from({ length: TARGETS }, (_, i) => r.beatPerfMs(LEAD_IN + i)); },
        onEnd: (reason, error) => { if (run === mine) finish(reason, error); },
      });
      run = mine;
    } catch (e) {
      finish('error', e);
    }
  });

  return {
    destroy() {
      alive = false;
      if (run) run.stop();
      run = null;
      pad.destroy();
      root.replaceChildren();
    },
  };
}
