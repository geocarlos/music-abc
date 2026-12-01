// Fire-and-forget playback of a short ABC fragment (listening exercises, lesson examples). No DOM, no visual
// rendering, no timing callbacks: it parses with `parseOnly`, primes a CreateSynth and plays. It never touches
// the main tune's player, but starting it stops any other playback through the audio manager.

import { audioManager as sharedManager, unlockAudio } from './audio-manager.js';
import { buildAudioOptions, warpedMsPerMeasure } from './player-options.js';
import { getAbcjs } from '../core/abc-engine.js';

/**
 * Play a snippet. Call it from a user gesture.
 * @param {string} abc one complete tune (X:, K:, music)
 * @param {{chordsOff?:boolean, voicesOff?:number[], tempo?:number, defaultProgram?:number|null,
 *   onEnd?:(reason:'ended'|'stopped'|'error', error?:Error)=>void, abcjs?:object, soundFontUrl?:string,
 *   audioManager?:ReturnType<typeof import('./audio-manager.js').createAudioManager>}} [opts]
 *   `tempo` is a percent (25..300, default 100); `voicesOff` are `trackIndex` values (`%%score` order).
 *   `onEnd` is called exactly once.
 * @returns {{stop:()=>void}} handle; `stop()` is safe at any time (also while loading)
 */
export function playSnippet(abc, opts = {}) {
  const abcjs = opts.abcjs || getAbcjs();
  const manager = opts.audioManager || sharedManager;
  let over = false;
  let synth = null;
  const handle = { stop() { finish('stopped'); } };

  function finish(reason, error) {
    if (over) return;
    over = true;
    manager.release(handle);
    if (synth) { try { synth.stop(); } catch (e) { /* already stopped */ } }
    if (opts.onEnd) opts.onEnd(reason, error);
  }

  const fail = (e) => finish('error', e instanceof Error ? e : new Error(String(e && e.message ? e.message : e)));

  manager.claim(handle);
  unlockAudio(abcjs); // inside the gesture
  try {
    const tune = abcjs.parseOnly(String(abc))[0];
    if (!tune) throw new Error('empty tune');
    const options = buildAudioOptions({
      soundFontUrl: opts.soundFontUrl, chordsOff: opts.chordsOff, voicesOff: opts.voicesOff,
      defaultProgram: opts.defaultProgram,
    });
    options.onEnded = () => finish('ended');
    const s = new abcjs.synth.CreateSynth();
    s.init({
      visualObj: tune,
      options,
      millisecondsPerMeasure: warpedMsPerMeasure(tune.millisecondsPerMeasure(), opts.tempo === undefined ? 100 : opts.tempo),
    }).then(() => s.prime()).then(() => {
      if (over) return;
      synth = s;
      s.start();
    }).catch(fail);
  } catch (e) {
    fail(e);
  }
  return handle;
}
