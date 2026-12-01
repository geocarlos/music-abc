// The one shared audio manager: whoever starts playing (a player, a snippet, later the metronome) claims it and
// every other claimant is stopped. This is the only module-level shared state of the player code; tests use
// `createAudioManager()` for isolated instances.

/**
 * @typedef {{stop: () => void}} Playback anything that can be told to stop
 */

/**
 * Create an audio manager.
 * @returns {{claim:(p:Playback)=>void, release:(p:Playback)=>void, current:()=>(Playback|null)}}
 */
export function createAudioManager() {
  let active = null;
  return {
    /** Make `p` the active playback; the previous one (if any, and not `p`) is stopped first. */
    claim(p) {
      const prev = active;
      active = p;
      if (prev && prev !== p) {
        try { prev.stop(); } catch (e) { /* a broken playback must not block the next one */ }
      }
    },
    /** `p` is no longer playing (paused, stopped, finished); a no-op when someone else is active. */
    release(p) { if (active === p) active = null; },
    /** The active playback or `null`. */
    current() { return active; },
  };
}

/** The shared instance used by default by players and snippets. */
export const audioManager = createAudioManager();

/**
 * Create/resume the audio context. Call it synchronously from a user gesture (click, key press): browsers refuse
 * audio otherwise. Never throws.
 * @param {object} abcjs the ABCJS API
 * @returns {Promise<void>} resolves when the context is running (or the attempt failed)
 */
export function unlockAudio(abcjs) {
  try {
    abcjs.synth.registerAudioContext();
    return Promise.resolve(abcjs.synth.activeAudioContext().resume()).catch(() => {});
  } catch (e) {
    return Promise.resolve();
  }
}
