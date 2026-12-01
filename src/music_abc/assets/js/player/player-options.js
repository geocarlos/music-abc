// Pure helpers for the player: build the abcjs audio options, normalise settings, decide when the primed synth
// must be thrown away. No DOM, no abcjs, no globals.
//
// Facts about abcjs worth keeping in mind (checked against the vendored 6.7.2 in tests/js/player-options.test.js):
//  - `voicesOff` indexes the audio tracks in `%%score` order, which is the model's `voice.trackIndex`, not `V:` order.
//  - `chordsOff` drops the whole chord/bass track.
//  - `program` is only a default for voices without their own `%%MIDI program`. In abcjs 6.7.2 a `%%MIDI program` in
//    the tune HEADER (before K:) is global (the last one wins for every voice); per-voice programs work only when
//    each `V:n` is repeated as a plain line in the BODY with `%%MIDI program` on the next line. The bracket forms
//    (`[V:1]` + program) and a `program=` attribute on `V:` do not work.

/** Smallest tempo percent. */
export const WARP_MIN = 25;
/** Largest tempo percent. */
export const WARP_MAX = 300;
/** Where the local server serves the sound bank samples (relative to the page). Never an online URL. */
export const SOUNDFONT_URL = 'sf/';

/**
 * Tempo percent clamped to 25..300; anything that is not a finite number becomes 100.
 * @param {unknown} value
 * @returns {number}
 */
export function clampWarp(value) {
  const n = typeof value === 'number' ? value : parseFloat(value);
  if (!Number.isFinite(n)) return 100;
  return Math.min(WARP_MAX, Math.max(WARP_MIN, n));
}

/** Like `clampWarp` (for `configure`), but a value that is not a finite number keeps `previous`. */
export function warpOr(value, previous) {
  const n = typeof value === 'number' ? value : parseFloat(value);
  return Number.isFinite(n) ? clampWarp(n) : clampWarp(previous);
}

/**
 * Sorted, de-duplicated list of non-negative integer track indexes; junk entries (`null` for a voice without
 * music, negatives, fractions, strings) are dropped.
 * @param {unknown} list
 * @returns {number[]}
 */
export function normalizeVoicesOff(list) {
  if (!Array.isArray(list)) return [];
  const out = new Set();
  for (const v of list) if (typeof v === 'number' && Number.isInteger(v) && v >= 0) out.add(v);
  return [...out].sort((a, b) => a - b);
}

/**
 * Normalise a player configuration.
 * @param {{warp?:number, defaultProgram?:number|null, chordsOff?:boolean, voicesOff?:number[], soundFontUrl?:string}} [cfg]
 * @returns {{warp:number, defaultProgram:number, chordsOff:boolean, voicesOff:number[], soundFontUrl:string}}
 *   `defaultProgram` is -1 (none) or a GM program 0..127
 */
export function normalizeConfig(cfg = {}) {
  const p = cfg.defaultProgram;
  return {
    warp: clampWarp(cfg.warp === undefined ? 100 : cfg.warp),
    defaultProgram: Number.isInteger(p) && p >= 0 && p <= 127 ? p : -1,
    chordsOff: !!cfg.chordsOff,
    voicesOff: normalizeVoicesOff(cfg.voicesOff),
    soundFontUrl: typeof cfg.soundFontUrl === 'string' && cfg.soundFontUrl ? cfg.soundFontUrl.replace(/\/*$/, '/') : SOUNDFONT_URL,
  };
}

/**
 * The `options` object for abcjs `CreateSynth.init` / `getMidiFile`. Only the keys that matter are present.
 * @param {Partial<ReturnType<typeof normalizeConfig>>} [cfg]
 * @returns {{soundFontUrl:string, chordsOff?:true, voicesOff?:number[], program?:number}}
 */
export function buildAudioOptions(cfg = {}) {
  const c = normalizeConfig(cfg);
  const options = { soundFontUrl: c.soundFontUrl };
  if (c.chordsOff) options.chordsOff = true;
  if (c.voicesOff.length) options.voicesOff = c.voicesOff;
  if (c.defaultProgram >= 0) options.program = c.defaultProgram;
  return options;
}

/**
 * True when the audio would change, so a primed synth must be discarded (tempo, instrument, chords, muted
 * voices, sample location). `loop` is not part of the config because it never changes the audio.
 * @param {object} prev configuration the synth was built with
 * @param {object} next configuration now wanted
 * @returns {boolean}
 */
export function shouldDiscardSynth(prev, next) {
  const a = normalizeConfig(prev);
  const b = normalizeConfig(next);
  return a.warp !== b.warp || a.defaultProgram !== b.defaultProgram || a.chordsOff !== b.chordsOff
    || a.soundFontUrl !== b.soundFontUrl
    || a.voicesOff.length !== b.voicesOff.length || a.voicesOff.some((v, i) => v !== b.voicesOff[i]);
}

/**
 * The same musical position after a tempo change.
 * @param {number} posMs position on the old timeline
 * @param {number} oldWarp
 * @param {number} newWarp
 * @returns {number}
 */
export function rescalePosition(posMs, oldWarp, newWarp) {
  return posMs * clampWarp(oldWarp) / clampWarp(newWarp);
}

/**
 * Milliseconds per measure at a tempo percent.
 * @param {number} baseMs value from `visualObj.millisecondsPerMeasure()`
 * @param {number} warp percent
 * @returns {number}
 */
export function warpedMsPerMeasure(baseMs, warp) {
  return baseMs * 100 / clampWarp(warp);
}

/**
 * Beats per minute for TimingCallbacks, 0 when it cannot be worked out.
 * @param {number} beatsPerMeasure
 * @param {number} msPerMeasure
 * @returns {number}
 */
export function qpmFor(beatsPerMeasure, msPerMeasure) {
  if (!(msPerMeasure > 0) || !(beatsPerMeasure > 0)) return 0;
  return Math.round(beatsPerMeasure / msPerMeasure * 60000);
}
