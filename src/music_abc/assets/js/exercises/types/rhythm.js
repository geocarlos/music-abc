/** `rhythm`: tap a rhythm. The learner presses Start when ready (no timer is imposed): a metronome plays the count-in
 * bars and keeps a click going, and the learner taps the pad (Space, Enter, click) on the notes. Taps are compared
 * with the beat grid by `validators/rhythm.js`. Tapping without Start is allowed too: the take is then aligned to the
 * first tap. A timeline shows every onset as hit, early, late or missed after a check, with a symbol and text, never
 * colour alone.
 *
 * The step never depends on tapping: a disclosure offers the fallback options (score plus Play) and picking the
 * matching pattern answers the step without any tap. The step's `audioAlt` is always on the page, and Skip (runner)
 * completes with help. The metronome is stopped when the widget is destroyed (leaving the step, also mid-count-in). */
import { t } from '../../core/i18n.js';
import { h, button } from '../../core/dom.js';
import { getAbcjs } from '../../core/abc-engine.js';
import { metronome as sharedMetronome } from '../../player/metronome.js';
import { createTapPad } from '../../components/tap-pad.js';
import { shouldReveal } from '../../validators/grade-choice.js';
import { buildGrid, evaluateTaps, gradePick } from '../../validators/rhythm.js';
import { audioAltBlock, mountClip } from './qc.js';

let seq = 0;
const MAX_ITEMS = 8;
const SYMBOL = { expected: '●', hit: '✓', early: '◀', late: '▶', missed: '✗', extra: '+' };
const gridCache = new WeakMap();

/** The grid of a step (cached per spec object). Throws when the spec cannot give one (a content bug). */
function gridOf(spec) {
  let g = gridCache.get(spec);
  if (!g) {
    g = buildGrid(spec, { abcjs: typeof spec.abc === 'string' ? getAbcjs() : undefined });
    if (!g.onsets.length) throw new TypeError(`rhythm step has no usable grid: ${g.problems.join('; ')}`);
    gridCache.set(spec, g);
  }
  return g;
}

/** @param {number} beat zero-based beat from the start @param {number} beatsPerBar @returns {string} beat number inside its bar, 1-based */
const beatInBar = (beat, beatsPerBar) => String(Number(((beat % beatsPerBar) + 1).toFixed(2)));

/**
 * Plain-text grade of a tap or pick answer.
 * @param {object} spec @param {{mode:string, kind?:string, taps?:number[], picked?:string|null, offsetMs?:number}} answer
 * @returns {import('./index.js').GradeResult & {report?:object}}
 */
export function gradeRhythm(spec, answer) {
  if (answer.mode === 'pick') {
    return gradePick(spec, answer.picked).passed ? { passed: true } : { passed: false, summary: t('ex.rhythm.pickWrong') };
  }
  if (answer.mode !== 'tap' || !answer.taps || !answer.taps.length) return { passed: false, summary: t('ex.rhythm.none') };
  const grid = gridOf(spec);
  const report = evaluateTaps(grid, answer.taps, {
    align: answer.kind === 'clock' ? 'clock' : 'first', offsetMs: answer.offsetMs, tolerance: spec.tolerance, minHitRatio: spec.minHitRatio,
  });
  if (report.passed) return { passed: true, report };
  const items = report.onsets.filter((o) => o.state !== 'hit').slice(0, MAX_ITEMS).map((o) => ({
    label: t('ex.rhythm.where', { bar: o.bar + 1, beat: beatInBar(o.beat, grid.beatsPerBar) }),
    ok: false,
    message: o.state === 'missed' ? t('ex.rhythm.missed') : t(`ex.rhythm.${o.state}`, { ms: Math.round(Math.abs(o.deltaMs)) }),
  }));
  let summary = t('ex.rhythm.summary', { hits: report.counts.hit, expected: report.expected });
  if (report.counts.extra) summary += ' ' + t('ex.rhythm.extra', { count: report.counts.extra });
  if (report.align === 'clock' && report.meanDeltaMs !== null && Math.abs(report.meanDeltaMs) > 60 && report.counts.hit + report.counts.early + report.counts.late >= 3) {
    summary += ' ' + t(report.meanDeltaMs > 0 ? 'ex.rhythm.offsetLate' : 'ex.rhythm.offsetEarly', { ms: Math.round(Math.abs(report.meanDeltaMs)) });
  }
  return { passed: false, summary, items, report };
}

/** @type {import('./index.js').ExerciseType} */
export const rhythmType = {
  mount(el, spec, ctx, deps = {}) {
    const metro = deps.metronome || sharedMetronome;
    const make = deps.createTapPad || createTapPad;
    let alive = true;
    let grid = null;
    try { grid = gridOf(spec); } catch (e) { console.warn('rhythm grid not available:', e); }

    const state = { mode: 'none', kind: 'free', taps: [], zero: null, run: null, active: false, picked: null };
    const blocks = []; // example blocks to destroy with the widget
    const parts = [];

    // ---- the rhythm to tap ----------------------------------------------------------------------------------
    if (typeof spec.abc === 'string') {
      const box = h('div', { cls: 'ex-clip' });
      const block = mountClip(box, spec.abc, t('ex.rhythm.scoreLabel'), ctx);
      if (block) { blocks.push(block); parts.push(box); }
    }
    const alt = audioAltBlock(spec.audioAlt, !ctx.audioAvailable);
    if (alt) parts.push(alt);
    const timeline = h('div', { cls: 'rt-timeline', attrs: { 'aria-hidden': 'true' } });
    const marks = []; // per onset
    const extraMarks = [];
    if (grid) {
      parts.push(h('p', { cls: 'muted rt-target', text: t('ex.rhythm.target', { count: grid.onsets.length, bars: grid.bars, tempo: spec.tempo }) }));
      for (let b = 0; b < grid.bars; b++) {
        const track = h('div', { cls: 'rt-track' });
        for (let i = 0; i < grid.beatsPerBar; i++) {
          const tick = h('span', { cls: 'rt-tick', text: String(i + 1) });
          tick.style.setProperty('--x', `${(i / grid.beatsPerBar) * 100}%`);
          track.append(tick);
        }
        grid.onsets.forEach((beat, i) => {
          if (grid.barOf[i] !== b) return;
          const m = h('span', { cls: 'rt-mark', text: SYMBOL.expected });
          m.dataset.state = 'expected';
          m.style.setProperty('--x', `${((beat - b * grid.beatsPerBar) / grid.beatsPerBar) * 100}%`);
          marks[i] = m;
          track.append(m);
        });
        timeline.append(h('div', { cls: 'rt-bar' }, h('span', { cls: 'rt-barno', text: t('ex.rhythm.bar', { n: b + 1 }) }), track));
      }
      parts.push(timeline);
    }

    // ---- start / tap ------------------------------------------------------------------------------------------
    const bStart = /** @type {HTMLButtonElement} */ (h('button', { cls: 'btn primary rt-start', attrs: { type: 'button' } }));
    const keepId = `rt-keep-${++seq}`;
    const keep = /** @type {HTMLInputElement} */ (h('input', { attrs: { type: 'checkbox', id: keepId, checked: '' } }));
    keep.checked = true;
    const beatOut = h('span', { cls: 'rt-beat', attrs: { 'aria-hidden': 'true' } });
    const status = h('p', { cls: 'notice ex-note rt-status', attrs: { role: 'status' } });
    status.hidden = true;
    const bClear = button(t('ex.rhythm.clear'), () => { clearTake(); say(t('ex.rhythm.cleared')); ctx.onEdit(); });
    const padRoot = h('div', { cls: 'rt-pad' });
    const controls = h('div', { cls: 'ex-bar rt-controls', attrs: { role: 'group', 'aria-label': t('ex.rhythm.controls') } },
      bStart, h('label', { cls: 'rt-keep', attrs: { for: keepId } }, keep, ' ' + t('ex.rhythm.keepClick')), beatOut, bClear);
    parts.push(controls, padRoot, status);

    const say = (text) => { status.textContent = text || ''; status.hidden = !text; };
    const syncStart = () => {
      bStart.textContent = state.active ? t('ex.rhythm.stop') : t('ex.rhythm.start');
      bStart.setAttribute('aria-pressed', String(state.active));
    };

    const pad = make(padRoot, {
      onTap(at) {
        if (!alive) return;
        if (!state.active && state.kind === 'clock') { // a finished guided take is kept: a stray tap must not wipe it
          pad.setCount(state.taps.length);
          say(t('ex.rhythm.takeOver'));
          return;
        }
        if (state.mode !== 'tap') { state.mode = 'tap'; ctx.onEdit(); }
        if (state.picked !== null) { state.picked = null; for (const r of rows.values()) r.input.checked = false; clearMarks(); }
        state.taps.push(at);
        paintClear();
      },
    });

    function clearTake() {
      stopRun();
      state.taps = []; state.zero = null; state.kind = 'free';
      if (state.mode === 'tap') state.mode = 'none';
      pad.setCount(0);
      beatOut.textContent = '';
      paintClear();
    }

    /** End the running click, if any. Its `onEnd` (below) does the bookkeeping. */
    function stopRun() {
      if (state.run) state.run.stop();
      else { state.active = false; syncStart(); }
    }

    function startRun() {
      if (state.active) { stopRun(); return; }
      if (!grid) { say(t('ex.rhythm.noGrid')); return; }
      clearTake();
      state.mode = 'tap';
      state.kind = 'clock';
      state.active = true;
      ctx.onEdit();
      const countInBeats = (Number.isInteger(spec.countIn) ? spec.countIn : 1) * grid.beatsPerBar;
      let mine = null;
      try {
        mine = metro.start({
          bpm: spec.tempo, beatsPerBar: grid.beatsPerBar, countInBeats, totalBeats: countInBeats + grid.bars * grid.beatsPerBar,
          silentFrom: keep.checked ? undefined : countInBeats, tailS: 0.3,
          onStart: (run) => { if (state.run === mine) state.zero = run.beatPerfMs(countInBeats); },
          onBeat: (b) => {
            if (!alive || state.run !== mine) return;
            beatOut.textContent = b.countIn ? t('ex.rhythm.countIn', { n: b.inBar + 1 }) : t('ex.rhythm.playing', { bar: b.bar - Math.floor(countInBeats / grid.beatsPerBar) + 1, beat: b.inBar + 1 });
          },
          onEnd: (reason, error) => {
            if (state.run !== mine) return; // not the current run
            state.run = null; state.active = false;
            if (!alive) return;
            syncStart();
            beatOut.textContent = '';
            if (reason === 'error' || state.zero === null) { // the click never started: nothing to grade
              state.kind = 'free'; state.zero = null; state.taps = []; pad.setCount(0); state.mode = 'none';
              if (reason === 'error') say(t('ex.rhythm.clickFailed', { detail: error && error.message ? error.message : '' }));
            } else {
              say(t(reason === 'ended' ? 'ex.rhythm.finished' : 'ex.rhythm.stopped', { count: state.taps.length }));
            }
            ctx.onEdit();
          },
        });
      } catch (e) { // a bad tempo in the spec
        state.active = false; state.kind = 'free';
        say(t('ex.rhythm.clickFailed', { detail: e && e.message ? e.message : '' }));
        syncStart();
        return;
      }
      state.run = mine;
      syncStart();
      say(t('ex.rhythm.started'));
      pad.focus(); // Space is the tap key: it must not land on the Stop toggle
    }
    bStart.addEventListener('click', startRun);
    syncStart();

    // ---- fallback: pick the pattern ----------------------------------------------------------------------------
    const options = Array.isArray(spec.fallbackOptions) ? spec.fallbackOptions : [];
    const name = `rt-pick-${++seq}`;
    const group = h('fieldset', { cls: 'ex-choice rt-options' }, h('legend', { text: t('ex.rhythm.pickLegend') }));
    const rows = new Map();
    options.forEach((o, i) => {
      const id = String(o.id);
      const input = /** @type {HTMLInputElement} */ (h('input', { attrs: { type: 'radio', name, value: id } }));
      input.addEventListener('change', () => { state.picked = id; state.mode = 'pick'; clearMarks(); ctx.onEdit(); });
      const mark = h('span', { cls: 'ex-opt-mark' });
      const clipBox = h('div', { cls: 'ex-clip' });
      const block = mountClip(clipBox, String(o.abc), t('ex.rhythm.optionLabel', { n: i + 1 }), ctx);
      if (block) blocks.push(block); else clipBox.append(h('pre', { cls: 'ex-abc', text: String(o.abc) }));
      rows.set(id, { input, mark });
      group.append(h('div', { cls: 'ex-opt' }, h('label', null, input, h('span', { cls: 'ex-opt-text', text: ' ' + t('ex.rhythm.optionLabel', { n: i + 1 }) })), mark, clipBox));
    });
    const fallback = h('details', { cls: 'rt-fallback' }, h('summary', { text: t('ex.rhythm.cannotTap') }), h('p', { cls: 'muted', text: t('ex.rhythm.cannotTapHelp') }), group);
    parts.push(fallback);
    el.replaceChildren(...parts);

    // ---- painting ----------------------------------------------------------------------------------------------
    function clearMarks() { for (const r of rows.values()) { r.mark.textContent = ''; r.mark.removeAttribute('data-state'); } }
    function paintClear() {
      marks.forEach((m) => { m.dataset.state = 'expected'; m.textContent = SYMBOL.expected; m.removeAttribute('title'); });
      for (const m of extraMarks.splice(0)) m.remove();
    }
    function paint(report) {
      paintClear();
      report.onsets.forEach((o, i) => { const m = marks[i]; if (m) { m.dataset.state = o.state; m.textContent = SYMBOL[o.state]; } });
      const tracks = timeline.querySelectorAll('.rt-track');
      for (const x of report.extras.slice(0, 64)) {
        const b = Math.max(0, Math.min(grid.bars - 1, Math.floor(x / grid.barMs)));
        const m = h('span', { cls: 'rt-mark', text: SYMBOL.extra });
        m.dataset.state = 'extra';
        m.style.setProperty('--x', `${Math.max(0, Math.min(100, ((x - b * grid.barMs) / grid.barMs) * 100))}%`);
        tracks[b].append(m);
        extraMarks.push(m);
      }
    }
    function markCorrect() {
      const r = rows.get(String(spec.fallbackAnswer));
      if (r) { r.mark.textContent = '✓ ' + t('ex.rhythm.correctPattern'); r.mark.dataset.state = 'missed'; }
    }

    return {
      getAnswer() {
        const clock = state.kind === 'clock' && state.zero !== null;
        return {
          mode: state.mode === 'tap' && !state.taps.length ? 'none' : state.mode,
          kind: clock ? 'clock' : 'free',
          taps: clock ? state.taps.map((x) => x - state.zero) : state.taps.slice(),
          picked: state.picked,
          offsetMs: ctx.tapOffset ? ctx.tapOffset() : 0,
        };
      },
      reset() {
        clearTake();
        state.mode = 'none'; state.picked = null;
        for (const r of rows.values()) r.input.checked = false;
        clearMarks(); say('');
      },
      destroy() {
        alive = false;
        stopRun();
        pad.destroy();
        for (const b of blocks.splice(0)) b.destroy();
        el.replaceChildren();
      },
      showSolution() {
        const r = rows.get(String(spec.fallbackAnswer));
        if (r) { r.input.checked = true; state.picked = String(spec.fallbackAnswer); state.mode = 'pick'; markCorrect(); fallback.open = true; }
        stopRun();
      },
      onResult(grade, info) {
        if (grade.report) paint(grade.report); else paintClear();
        if (!grade.passed) { fallback.open = true; if (shouldReveal(info.failedChecks)) markCorrect(); }
        if (grade.passed && state.mode === 'pick') markCorrect();
      },
      focus() { bStart.focus(); },
    };
  },
  grade: (spec, answer) => gradeRhythm(spec, answer),
};
