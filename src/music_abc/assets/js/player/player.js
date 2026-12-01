// Audio playback + timing, built directly on abcjs's CreateSynth and TimingCallbacks (SynthController is
// deliberately not used: it does not reset cleanly when the tune is re-rendered). Ported from wildcat's player.js,
// turned into a factory (one instance per workbench, no globals) and fed by the offline sound bank only.
//
//  - TimingCallbacks is created as soon as a tune is set (no audio needed): it provides the event timeline used
//    for the cursor and for click-to-seek, and drives the cursor while playing.
//  - The synth is created lazily on the first Play (priming renders the whole tune, which can take a moment) and
//    thrown away whenever the audio would change (tempo, instrument, chords, muted voices, new text).
//  - Everything is expressed in seconds/milliseconds of the *warped* timeline, so synth and timer agree.
//  - Samples come only from `soundFontUrl` (default `sf/`, served by the local server). If they are missing the
//    player reports it (`audioAvailable === false`, error message `player.noBank`) and never throws.
//
// States: 'stopped' | 'loading' | 'playing' | 'paused'.
// Events (subscribe with `on(name, fn)` -> unsubscribe, or pass `onState`, `onEvent`, ... as options):
//   state(state)  event(timingEvent)  progress(positionMs, totalMs)  timings(noteTimings)  error(message)
//   audio(available:boolean)

import { audioManager as sharedManager, unlockAudio } from './audio-manager.js';
import {
  normalizeConfig, warpOr, buildAudioOptions, shouldDiscardSynth, rescalePosition, warpedMsPerMeasure, qpmFor,
} from './player-options.js';
import { getAbcjs } from '../core/abc-engine.js';
import { t } from '../core/i18n.js';

const EVENTS = ['state', 'event', 'progress', 'timings', 'error', 'audio'];
/** A sample every bank has (the piano); used to tell "no bank" from other load failures. */
const PROBE_PATH = 'acoustic_grand_piano-mp3/C4.mp3';

/**
 * @typedef {object} PlayerOptions
 * @property {object} [abcjs] the ABCJS API (default: the one injected into core/abc-engine.js)
 * @property {string} [soundFontUrl] sample location, default `sf/`
 * @property {boolean} [audioAvailable] initial knowledge of the bank (e.g. `offline_sound` from `get_state`); default true
 * @property {typeof fetch} [fetchFn] used only by `probeBank`
 * @property {ReturnType<typeof import('./audio-manager.js').createAudioManager>} [audioManager]
 * @property {Function} [onState] @property {Function} [onEvent] @property {Function} [onProgress]
 * @property {Function} [onTimings] @property {Function} [onError] @property {Function} [onAudioAvailable]
 */

class Player {
  /** @param {PlayerOptions} [opts] */
  constructor(opts = {}) {
    this._abcjs = opts.abcjs || null;
    this._manager = opts.audioManager || sharedManager;
    this._fetch = opts.fetchFn || (typeof fetch === 'function' ? fetch.bind(globalThis) : null);
    this._cfg = normalizeConfig({ soundFontUrl: opts.soundFontUrl });
    this._handlers = Object.fromEntries(EVENTS.map((e) => [e, new Set()]));
    for (const [name, key] of [['state', 'onState'], ['event', 'onEvent'], ['progress', 'onProgress'],
      ['timings', 'onTimings'], ['error', 'onError'], ['audio', 'onAudioAvailable']]) {
      if (typeof opts[key] === 'function') this.on(name, opts[key]);
    }
    /** @type {'stopped'|'loading'|'playing'|'paused'} */
    this.state = 'stopped';
    this.loop = false;
    this.audioAvailable = opts.audioAvailable !== false;
    this.visualObj = null;
    this.timer = null;
    this.synth = null;
    this.synthPromise = null;
    this.posMs = 0;
    this._token = 0;
    this._destroyed = false;
    this._playback = { stop: () => this.stop() }; // what the audio manager stops
  }

  get abcjs() { return this._abcjs || getAbcjs(); }
  /** Tempo percent. */
  get warp() { return this._cfg.warp; }
  get totalMs() { return this.timer && this.timer.lastMoment ? this.timer.lastMoment : 0; }
  get hasTune() { return !!(this.timer && this.timer.noteTimings && this.timer.noteTimings.length); }
  /** The current normalised configuration (copy). */
  get config() { return { ...this._cfg, voicesOff: [...this._cfg.voicesOff] }; }

  /**
   * Subscribe to an event.
   * @param {'state'|'event'|'progress'|'timings'|'error'|'audio'} name
   * @param {Function} fn
   * @returns {() => void} unsubscribe
   */
  on(name, fn) {
    const set = this._handlers[name];
    if (!set) throw new Error('unknown player event: ' + name);
    set.add(fn);
    return () => set.delete(fn);
  }

  _emit(name, ...args) {
    for (const fn of [...this._handlers[name]]) {
      try { fn(...args); } catch (e) { console.error(e); }
    }
  }

  /* ---- Tune / settings ---- */

  /**
   * Use a freshly rendered tune. With `keep` (layout-only re-render: zoom, resize) the audio, play state and
   * position survive; otherwise playback stops and the position returns to 0.
   * @param {object|null} visualObj abcjs tune object (from `renderAbc`)
   * @param {boolean} [keep]
   */
  setTune(visualObj, keep = false) {
    const wasPlaying = keep && this.state === 'playing';
    const pos = keep ? this._currentPos() : 0;
    this._killTimer();
    if (!keep) { this._token++; this._discardSynth(); this._setState('stopped'); }
    this.visualObj = visualObj;
    this.posMs = pos;
    this._buildTimer();
    if (!this.timer) return;
    if (wasPlaying) this.timer.start(pos / 1000, 'seconds');
    else this._place(pos);
  }

  /**
   * Change tempo (percent, clamped 25..300), default instrument, chords, muted voices, loop and sample location.
   * Only the keys passed change. A change that alters the audio discards the primed synth; if it was playing it
   * resumes at the same musical position (a Play that was still loading restarts).
   * @param {{warp?:number, defaultProgram?:number|null, loop?:boolean, chordsOff?:boolean, voicesOff?:number[],
   *   soundFontUrl?:string}} [settings] `voicesOff` are `trackIndex` values (`%%score` order);
   *   `defaultProgram` is only for voices without their own `%%MIDI program` (see player-options.js)
   */
  configure(settings = {}) {
    if (settings.loop !== undefined) this.loop = !!settings.loop;
    const prev = this._cfg;
    const next = normalizeConfig({
      warp: settings.warp !== undefined ? warpOr(settings.warp, prev.warp) : prev.warp,
      defaultProgram: settings.defaultProgram !== undefined ? settings.defaultProgram : prev.defaultProgram,
      chordsOff: settings.chordsOff !== undefined ? settings.chordsOff : prev.chordsOff,
      voicesOff: settings.voicesOff !== undefined ? settings.voicesOff : prev.voicesOff,
      soundFontUrl: settings.soundFontUrl !== undefined ? settings.soundFontUrl : prev.soundFontUrl,
    });
    if (!shouldDiscardSynth(prev, next)) { this._cfg = next; return; }

    const wasPlaying = this.state === 'playing';
    const wasLoading = this.state === 'loading';
    let pos = this._currentPos();
    if (wasPlaying) this._stopAudio();
    this._token++; // also cancels a load that is still in flight
    if (this.state === 'loading') this._setState(pos > 0 ? 'paused' : 'stopped');
    if (next.warp !== prev.warp) pos = rescalePosition(pos, prev.warp, next.warp);
    this._cfg = next;
    this._discardSynth();
    this._killTimer();
    this._buildTimer();
    this.posMs = pos;
    if (this.timer) this._place(pos);
    if (wasPlaying) this._setState('paused');
    if (wasPlaying || wasLoading) this.play(); // a Play that was still loading carries on with the new audio
  }

  /**
   * Ask the local server whether the sound bank exists (HEAD on one piano sample under `soundFontUrl`; the only
   * request this player makes besides abcjs's own sample loads). Updates `audioAvailable`.
   * @returns {Promise<boolean>}
   */
  async probeBank() {
    if (!this._fetch) return this.audioAvailable;
    let ok = false;
    try {
      const res = await this._fetch(this._cfg.soundFontUrl.replace(/\/?$/, '/') + PROBE_PATH, { method: 'HEAD' });
      ok = !!res.ok;
    } catch (e) { ok = false; }
    this._setAudioAvailable(ok);
    return ok;
  }

  /* ---- Transport ---- */

  /** Play when stopped/paused, pause when playing, cancel when loading. Call from a user gesture. */
  togglePlay() {
    if (this.state === 'loading') { this._token++; this._setState(this.posMs > 0 ? 'paused' : 'stopped'); }
    else if (this.state === 'playing') this.pause();
    else this.play();
  }

  /** Start or resume playback from the current position. Call from a user gesture. */
  async play() {
    if (this._destroyed || this.state === 'playing' || this.state === 'loading' || !this.hasTune) return;
    if (!this.audioAvailable) { this._emit('error', t('player.noBank')); return; }
    const token = ++this._token;
    this._manager.claim(this._playback); // stops any other player, snippet or metronome
    // Browsers only allow audio after a user gesture: create/resume the context right now.
    const unlocked = unlockAudio(this.abcjs);

    // 'loading' covers the whole window until audio starts (also with a primed synth, while the context resumes)
    this._setState('loading');
    const load = this._ensureSynth();
    let synth;
    try {
      synth = await load;
    } catch (e) {
      if (this.synthPromise === load) this.synthPromise = null; // only the current load may clear it
      if (token === this._token) {
        this._setState(this.posMs > 0 ? 'paused' : 'stopped');
        this._manager.release(this._playback); // also when the state did not change
        await this._reportLoadFailure(e);
      }
      return;
    }
    if (token !== this._token) return; // cancelled, or the tune changed meanwhile

    await unlocked;
    if (token !== this._token) return;
    const sec = this.posMs / 1000;
    synth.seek(sec, 'seconds');
    synth.start();
    this.timer.start(sec, 'seconds');
    this._setState('playing');
  }

  /** Pause, keeping the position. */
  pause() {
    if (this.state !== 'playing') return;
    this.posMs = this._currentPos();
    this.timer.pause();
    if (this.synth) this.synth.pause();
    this._setState('paused');
    this._emit('progress', this.posMs, this.totalMs);
  }

  /** Stop and go back to the start. */
  stop() {
    this._token++;
    this._manager.release(this._playback);
    this._stopAudio();
    if (this.timer) this.timer.stop();
    this._setState('stopped');
    this.posMs = 0;
    if (this.timer) this._place(0);
  }

  /**
   * Jump to a position. Works while playing, paused or stopped.
   * @param {number} ms position on the current (warped) timeline
   */
  seek(ms) {
    if (!this.timer) return;
    const max = Math.max(0, this.totalMs - 1);
    this.posMs = Math.min(Math.max(0, ms), max);
    this.timer.setProgress(this.posMs / 1000, 'seconds'); // also fires the event callback for that spot
    if (this.synth && this.state !== 'loading') this.synth.seek(this.posMs / 1000, 'seconds');
    this._emit('progress', this.posMs, this.totalMs);
  }

  /** Current position in ms (accurate while playing). */
  position() { return this._currentPos(); }

  /** Stop everything and drop all subscribers. The player is unusable afterwards. */
  destroy() {
    if (this._destroyed) return;
    this.stop();
    this._destroyed = true;
    this._killTimer();
    this._discardSynth();
    this.visualObj = null;
    for (const set of Object.values(this._handlers)) set.clear();
  }

  /* ---- Internals ---- */

  _setState(state) {
    if (this.state === state) return;
    this.state = state;
    if (state === 'paused' || state === 'stopped') this._manager.release(this._playback);
    this._emit('state', state);
  }

  _setAudioAvailable(ok) {
    if (this.audioAvailable === ok) return;
    this.audioAvailable = ok;
    this._emit('audio', ok);
  }

  async _reportLoadFailure(e) {
    // A load failure is "no bank" when the probe confirms the samples are not there.
    const token = this._token;
    if (this._fetch && !(await this.probeBank())) { if (token === this._token) this._emit('error', t('player.noBank')); return; }
    if (token !== this._token) return;
    const detail = e && e.message ? e.message : (e && e.status ? String(e.status) : String(e));
    this._emit('error', t('player.loadFailed', { detail }));
  }

  _currentPos() {
    const tm = this.timer;
    if (!tm) return 0;
    if (this.state === 'playing' && tm.isRunning && tm.startTime) {
      return Math.min(performance.now() - tm.startTime, this.totalMs);
    }
    return this.posMs;
  }

  /** Move the (stopped) timeline to `ms`: fires the event callback so the cursor appears there. */
  _place(ms) {
    this.posMs = ms;
    if (this.hasTune) this.timer.setProgress(ms / 1000, 'seconds');
    this._emit('progress', ms, this.totalMs);
  }

  _buildTimer() {
    this.timer = null;
    const vo = this.visualObj;
    if (!vo) { this._emit('timings', []); return; }
    let timer;
    try {
      const msPerMeasure = warpedMsPerMeasure(vo.millisecondsPerMeasure(), this._cfg.warp);
      const qpm = qpmFor(vo.getBeatsPerMeasure(), msPerMeasure);
      timer = new this.abcjs.TimingCallbacks(vo, {
        qpm: qpm || undefined,
        beatSubdivisions: 8,
        eventCallback: (ev) => this._onTimerEvent(timer, ev),
        beatCallback: () => {
          if (timer !== this.timer) return;
          this.posMs = timer.currentMillisecond();
          this._emit('progress', this.posMs, this.totalMs);
        },
      });
    } catch (e) {
      console.error(e);
      this._emit('timings', []);
      this._emit('error', t('player.tuneUnavailable', { detail: e && e.message ? e.message : String(e) }));
      return;
    }
    this.timer = timer;
    this._emit('timings', timer.noteTimings || []);
  }

  /** Detach a timer so nothing it still has queued can call back into us. */
  _killTimer() {
    const tm = this.timer;
    if (!tm) return;
    tm.eventCallback = null;
    tm.beatCallback = null;
    try { tm.stop(); } catch (e) { /* nothing to stop */ }
    clearTimeout(tm.joggerTimer);
    this.timer = null;
  }

  _onTimerEvent(timer, ev) {
    if (timer !== this.timer) return undefined;
    if (ev) { this._emit('event', ev); return undefined; }

    // End of the tune.
    if (this.loop && this.state === 'playing') {
      timer.reset();
      clearTimeout(timer.joggerTimer); // start() below schedules a new one; avoid piling up
      timer.start(0, 'seconds');
      if (this.synth) { this.synth.finished(); this.synth.start(); }
      this.posMs = 0;
      return 'continue';
    }
    // Runs after TimingCallbacks has called its own stop().
    setTimeout(() => {
      if (timer !== this.timer) return;
      this._stopAudio(true);
      this._setState('stopped');
      this._place(0);
    }, 0);
    return undefined;
  }

  _stopAudio(finished = false) {
    if (!this.synth) return;
    try { finished ? this.synth.finished() : this.synth.stop(); } catch (e) { /* already stopped */ }
  }

  _discardSynth() {
    this._stopAudio();
    this.synth = null;
    this.synthPromise = null;
  }

  /** Create + prime the synth once per (tune, config). */
  _ensureSynth() {
    if (this.synthPromise) return this.synthPromise;
    const vo = this.visualObj;
    const cfg = this._cfg;
    const synth = new this.abcjs.synth.CreateSynth();
    const p = synth
      .init({
        visualObj: vo,
        options: buildAudioOptions(cfg),
        millisecondsPerMeasure: warpedMsPerMeasure(vo.millisecondsPerMeasure(), cfg.warp),
      })
      .then(() => synth.prime())
      .then(() => {
        if (this.synthPromise === p) this.synth = synth;
        return synth;
      });
    this.synthPromise = p;
    return p;
  }
}

/**
 * Create a player. One per workbench; there is no global player. Everything that plays audio must be started
 * from a user gesture (the AudioContext is created/resumed inside `play()`).
 * @param {PlayerOptions} [opts]
 * @returns {Player}
 */
export function createPlayer(opts = {}) {
  return new Player(opts);
}
