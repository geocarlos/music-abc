// Metronome: WebAudio oscillator clicks with an accent on beat 1 and optional count-in beats, registered with the
// shared audio manager (starting it stops any other playback; any other playback stops it).
//
// Timing rule: beat n sounds at `t0 + n * secondsPerBeat` on the AudioContext clock. A look-ahead scheduler wakes
// every ~25 ms (a plain interval that only decides WHEN to look, never WHEN to sound), and hands every click that
// falls in the next ~100 ms to the audio thread with an exact start time. Timer jitter or a throttled tab therefore
// cannot move a click; a click whose time has already passed by more than a few ms is skipped, not played late.
// `planBeats` and `makeClockMap` are pure and tested with a fake clock.
//
// Two clocks meet here: clicks live on `AudioContext.currentTime` (seconds), taps on `performance.now()` (ms).
// `makeClockMap` converts between them from `getOutputTimestamp()` (which also accounts for output latency).

import { audioManager as sharedManager, unlockAudio } from './audio-manager.js';
import { getAbcjs } from '../core/abc-engine.js';

/** How far ahead (seconds) clicks are handed to the audio thread. */
export const LOOK_AHEAD_S = 0.1;
/** How often (ms) the scheduler looks. */
export const TICK_MS = 25;
/** A click this much (seconds) or more in the past is skipped. */
export const LATE_GRACE_S = 0.03;

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

/**
 * Which clicks to hand over now. Pure.
 * @param {{t0:number, spb:number, beatsPerBar:number, totalBeats:number, silentFrom?:number}} plan `t0` audio time of beat 0, `spb` seconds per beat,
 *   `silentFrom` first beat index that is not clicked (the learner taps without the guide)
 * @param {number} fromBeat the next beat not handled yet
 * @param {number} now audio clock
 * @param {number} [lookAhead]
 * @returns {{clicks:Array<{beat:number, time:number, accent:boolean, play:boolean}>, next:number}} `play` is false for a click that is
 *   silent by design or already too late
 */
export function planBeats(plan, fromBeat, now, lookAhead = LOOK_AHEAD_S) {
  const clicks = [];
  let n = fromBeat;
  const silentFrom = plan.silentFrom === undefined ? Infinity : plan.silentFrom;
  while (n < plan.totalBeats && plan.t0 + n * plan.spb < now + lookAhead) {
    const time = plan.t0 + n * plan.spb;
    clicks.push({ beat: n, time, accent: n % plan.beatsPerBar === 0, play: n < silentFrom && time >= now - LATE_GRACE_S });
    n++;
  }
  return { clicks, next: n };
}

/**
 * Convert audio-clock seconds to `performance.now()` milliseconds. Uses the context's output timestamp (the audio the
 * speakers play now and the performance time of that moment); without one it pairs `currentTime` with `perfNowMs`
 * and adds the output latency.
 * @param {{currentTime:number, getOutputTimestamp?:()=>{contextTime?:number, performanceTime?:number}, outputLatency?:number, baseLatency?:number}} ctx
 * @param {number} perfNowMs `performance.now()` read at the same moment as `ctx.currentTime`
 * @returns {(audioTime:number)=>number}
 */
export function makeClockMap(ctx, perfNowMs) {
  let ts = null;
  try { ts = typeof ctx.getOutputTimestamp === 'function' ? ctx.getOutputTimestamp() : null; } catch (e) { ts = null; }
  if (ts && isNum(ts.contextTime) && isNum(ts.performanceTime) && ts.contextTime > 0 && ts.performanceTime > 0) {
    return (a) => ts.performanceTime + (a - ts.contextTime) * 1000;
  }
  const latency = (isNum(ctx.outputLatency) && ctx.outputLatency > 0 ? ctx.outputLatency : isNum(ctx.baseLatency) ? ctx.baseLatency : 0) * 1000;
  const ct = ctx.currentTime; // captured now: the closure must not read a later clock
  return (a) => perfNowMs + (a - ct) * 1000 + latency;
}

/** Default context opener: call it from inside a user gesture. @returns {Promise<AudioContext>} */
function openDefaultContext() {
  const abcjs = getAbcjs();
  return unlockAudio(abcjs).then(() => abcjs.synth.activeAudioContext());
}

/**
 * @typedef {object} MetronomeRun
 * @property {number} startTime audio time of beat 0
 * @property {number} spb seconds per beat
 * @property {number} totalBeats @property {number} countInBeats @property {number} beatsPerBar
 * @property {(audioTime:number)=>number} toPerfMs audio seconds to `performance.now()` ms
 * @property {(beat:number)=>number} beatPerfMs `performance.now()` time of a beat (fractions allowed)
 */

/**
 * Create a metronome. Tests inject `openContext`, the timers and a clock.
 * @param {{openContext?:()=>Promise<object>, audioManager?:ReturnType<typeof import('./audio-manager.js').createAudioManager>,
 *   setInterval?:Function, clearInterval?:Function, now?:()=>number, tickMs?:number, lookAhead?:number}} [opts]
 * @returns {{start:(o:{bpm:number, beatsPerBar:number, countInBeats?:number, totalBeats:number, leadIn?:number, silentFrom?:number,
 *   onStart?:(run:MetronomeRun)=>void, onBeat?:(b:{beat:number, bar:number, inBar:number, countIn:boolean})=>void,
 *   onEnd?:(reason:'ended'|'stopped'|'error', error?:Error)=>void, tailS?:number})=>{stop:()=>void}}}
 *   `start` must run inside a user gesture. `totalBeats` includes the count-in; `tailS` (default 0) plus the output latency keeps the run open after the last beat so late taps still belong to it. `onEnd` is called exactly once; `stop()` is always safe.
 */
export function createMetronome(opts = {}) {
  const open = opts.openContext || openDefaultContext;
  const manager = opts.audioManager || sharedManager;
  const setIv = opts.setInterval || ((fn, ms) => globalThis.setInterval(fn, ms));
  const clearIv = opts.clearInterval || ((id) => globalThis.clearInterval(id));
  const perfNow = opts.now || (() => performance.now());
  const tickMs = opts.tickMs || TICK_MS;
  const lookAhead = opts.lookAhead || LOOK_AHEAD_S;

  function start(o) {
    const bpm = o.bpm;
    const beatsPerBar = o.beatsPerBar;
    const totalBeats = o.totalBeats;
    if (!isNum(bpm) || bpm <= 0 || !Number.isInteger(beatsPerBar) || beatsPerBar < 1 || !Number.isInteger(totalBeats) || totalBeats < 1) {
      throw new RangeError('metronome: bpm, beatsPerBar and totalBeats must be positive');
    }
    const countInBeats = Number.isInteger(o.countInBeats) && o.countInBeats > 0 ? o.countInBeats : 0;
    const spb = 60 / bpm;
    let over = false;
    let timer = null;
    let ctx = null;
    let t0 = 0;
    let next = 0;
    let lastBeatShown = -1;
    const live = new Map(); // oscillator -> its gain node
    let endAt = Infinity;
    const handle = { stop() { finish('stopped'); } };

    function finish(reason, error) {
      if (over) return;
      over = true;
      if (timer !== null) { clearIv(timer); timer = null; }
      manager.release(handle);
      for (const [osc, gain] of live) { try { osc.stop(); osc.disconnect(); gain.disconnect(); } catch (e) { /* already stopped */ } }
      live.clear();
      if (o.onEnd) o.onEnd(reason, error);
    }

    function click(time, accent) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = accent ? 1320 : 880;
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.exponentialRampToValueAtTime(accent ? 0.7 : 0.45, time + 0.002);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.05);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.onended = () => { live.delete(osc); try { gain.disconnect(); } catch (e) { /* gone */ } };
      live.set(osc, gain);
      osc.start(time);
      osc.stop(time + 0.06);
    }

    function tick() {
      if (over) return;
      try {
        const now = ctx.currentTime;
        const plan = planBeats({ t0, spb, beatsPerBar, totalBeats, silentFrom: o.silentFrom }, next, now, lookAhead);
        next = plan.next;
        for (const c of plan.clicks) if (c.play) click(c.time, c.accent);
        const beat = Math.floor((now - t0) / spb);
        if (o.onBeat && beat >= 0 && beat < totalBeats && beat !== lastBeatShown) {
          lastBeatShown = beat;
          o.onBeat({ beat, bar: Math.floor(beat / beatsPerBar), inBar: beat % beatsPerBar, countIn: beat < countInBeats });
        }
        if (now >= endAt) finish('ended');
      } catch (e) {
        finish('error', e instanceof Error ? e : new Error(String(e)));
      }
    }

    manager.claim(handle);
    let opened;
    try { opened = Promise.resolve(open()); } catch (e) { opened = Promise.reject(e); }
    opened.then((c) => {
      if (over) return; // stopped while the context was waking up
      ctx = c;
      if (ctx.state && ctx.state !== 'running') { finish('error', new Error('the audio output is not running')); return; }
      // A tail after the last beat keeps late taps (heard time = audio time + output latency) inside the run.
      const latency = isNum(ctx.outputLatency) && ctx.outputLatency > 0 ? ctx.outputLatency : isNum(ctx.baseLatency) ? ctx.baseLatency : 0;
      t0 = ctx.currentTime + (isNum(o.leadIn) && o.leadIn >= 0 ? o.leadIn : 0.25);
      endAt = t0 + totalBeats * spb + (isNum(o.tailS) && o.tailS > 0 ? o.tailS : 0) + latency;
      const toPerfMs = makeClockMap(ctx, perfNow());
      if (o.onStart) {
        o.onStart({ startTime: t0, spb, totalBeats, countInBeats, beatsPerBar, toPerfMs, beatPerfMs: (b) => toPerfMs(t0 + b * spb) });
        if (over) return; // onStart may stop the run
      }
      tick();
      if (!over) timer = setIv(tick, tickMs);
    }).catch((e) => finish('error', e instanceof Error ? e : new Error(String(e && e.message ? e.message : e))));
    return handle;
  }
  return { start };
}

/** The shared metronome used by the widgets (tests build their own with `createMetronome`). */
export const metronome = createMetronome();
