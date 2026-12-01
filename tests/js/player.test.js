import test from 'node:test';
import assert from 'node:assert/strict';
import { createAudioManager } from '../../src/music_abc/assets/js/player/audio-manager.js';
import { createPlayer } from '../../src/music_abc/assets/js/player/player.js';
import { playSnippet } from '../../src/music_abc/assets/js/player/snippet.js';
import { setStrings } from '../../src/music_abc/assets/js/core/i18n.js';

setStrings({ player: { noBank: 'NO BANK', loadFailed: 'FAILED {detail}', tuneUnavailable: 'X {detail}' } });

/** A fake abcjs: records synth options, can fail to prime (missing bank). */
function fakeAbcjs({ failPrime = false } = {}) {
  const log = { inits: [], starts: 0, stops: 0, contexts: 0, resumes: 0, timers: [] };
  const tune = {
    millisecondsPerMeasure: () => 2000,
    getBeatsPerMeasure: () => 4,
  };
  class CreateSynth {
    init(args) { log.inits.push(args); this.args = args; return Promise.resolve(); }
    prime() { return failPrime ? Promise.reject(new Error('404')) : Promise.resolve(); }
    start() { log.starts++; }
    stop() { log.stops++; }
    pause() {}
    seek() {}
    finished() {}
  }
  class TimingCallbacks {
    constructor(vo, o) { this.noteTimings = [{ milliseconds: 0 }]; this.lastMoment = 4000; this.o = o; log.timers.push(this); }
    start() { this.isRunning = true; this.startTime = performance.now(); }
    stop() { this.isRunning = false; }
    pause() { this.isRunning = false; }
    reset() {}
    setProgress() {}
    currentMillisecond() { return 0; }
  }
  return {
    log,
    tune,
    abcjs: {
      parseOnly: () => [tune],
      TimingCallbacks,
      synth: {
        CreateSynth,
        registerAudioContext() { log.contexts++; },
        activeAudioContext() { return { resume() { log.resumes++; return Promise.resolve(); } }; },
      },
    },
  };
}

test('audio manager: claim stops the previous, release is scoped', () => {
  const m = createAudioManager();
  const stopped = [];
  const a = { stop: () => stopped.push('a') };
  const b = { stop: () => stopped.push('b') };
  m.claim(a);
  m.claim(a);
  assert.deepEqual(stopped, []);
  m.claim(b);
  assert.deepEqual(stopped, ['a']);
  m.release(a); // a is not active: no-op
  assert.equal(m.current(), b);
  m.release(b);
  assert.equal(m.current(), null);
  m.claim({ stop() { throw new Error('boom'); } });
  assert.doesNotThrow(() => m.claim(a));
});

test('starting a second player stops the first', async () => {
  const manager = createAudioManager();
  const f1 = fakeAbcjs();
  const f2 = fakeAbcjs();
  const p1 = createPlayer({ abcjs: f1.abcjs, audioManager: manager });
  const p2 = createPlayer({ abcjs: f2.abcjs, audioManager: manager });
  p1.setTune(f1.tune);
  p2.setTune(f2.tune);
  await p1.play();
  assert.equal(p1.state, 'playing');
  await p2.play();
  assert.equal(p2.state, 'playing');
  assert.equal(p1.state, 'stopped');
  p1.pause();
  p2.pause();
  assert.equal(manager.current(), null, 'a paused player releases the manager');
  p1.destroy();
  p2.destroy();
});

test('a snippet stops a playing player, and the player stops a snippet', async () => {
  const manager = createAudioManager();
  const f = fakeAbcjs();
  const p = createPlayer({ abcjs: f.abcjs, audioManager: manager });
  p.setTune(f.tune);
  await p.play();
  const ends = [];
  const h = playSnippet('X:1\nK:C\nC|', { abcjs: f.abcjs, audioManager: manager, onEnd: (r) => ends.push(r) });
  assert.equal(p.state, 'stopped');
  await p.play();
  assert.deepEqual(ends, ['stopped']);
  h.stop(); // idempotent
  assert.deepEqual(ends, ['stopped']);
});

test('snippet passes chordsOff, voicesOff and tempo; main player untouched', async () => {
  const f = fakeAbcjs();
  const manager = createAudioManager();
  const p = createPlayer({ abcjs: f.abcjs, audioManager: manager });
  p.setTune(f.tune);
  const inits = f.log.inits.length;
  playSnippet('X:1\nK:C\nC|', { abcjs: f.abcjs, audioManager: manager, chordsOff: true, voicesOff: [1], tempo: 50 });
  await new Promise((r) => setTimeout(r, 0));
  const a = f.log.inits[inits];
  assert.equal(a.options.chordsOff, true);
  assert.deepEqual(a.options.voicesOff, [1]);
  assert.equal(a.options.soundFontUrl, 'sf/');
  assert.equal(a.millisecondsPerMeasure, 4000);
  assert.equal(p.state, 'stopped');
  assert.equal(p.synth, null);
});

test('snippet reports a bad tune and a stop while loading', async () => {
  const f = fakeAbcjs();
  f.abcjs.parseOnly = () => [];
  const ends = [];
  playSnippet('', { abcjs: f.abcjs, audioManager: createAudioManager(), onEnd: (r, e) => ends.push([r, !!e]) });
  assert.deepEqual(ends, [['error', true]]);

  const g = fakeAbcjs();
  const ends2 = [];
  const h = playSnippet('X:1\nK:C\nC|', { abcjs: g.abcjs, audioManager: createAudioManager(), onEnd: (r) => ends2.push(r) });
  h.stop();
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(ends2, ['stopped']);
  assert.equal(g.log.starts, 0, 'never starts after stop');
});

test('configure: chordsOff/voicesOff reach the synth options and discard the primed synth', async () => {
  const f = fakeAbcjs();
  const p = createPlayer({ abcjs: f.abcjs, audioManager: createAudioManager() });
  p.setTune(f.tune);
  await p.play();
  assert.equal(f.log.inits.length, 1);
  assert.deepEqual(f.log.inits[0].options, { soundFontUrl: 'sf/' });
  p.configure({ loop: true }); // no audio change
  assert.equal(f.log.inits.length, 1);
  p.configure({ chordsOff: true, voicesOff: [1, 1] });
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(f.log.inits.length, 2, 'was playing: resumes with a new synth');
  assert.deepEqual(f.log.inits[1].options, { soundFontUrl: 'sf/', chordsOff: true, voicesOff: [1] });
  assert.equal(p.state, 'playing');
  p.configure({ warp: 5000 });
  assert.equal(p.warp, 300);
  p.configure({ warp: 300 }); // clamped duplicate: nothing to discard
  const n = f.log.inits.length;
  p.configure({ warp: 9999 });
  assert.equal(f.log.inits.length, n);
  p.destroy();
});

test('missing bank: no exception, audioAvailable false, banner text', async () => {
  const f = fakeAbcjs({ failPrime: true });
  const errors = [];
  const audio = [];
  const fetchFn = async () => ({ ok: false, status: 404 });
  const p = createPlayer({ abcjs: f.abcjs, audioManager: createAudioManager(), fetchFn });
  p.on('error', (m) => errors.push(m));
  p.on('audio', (a) => audio.push(a));
  p.setTune(f.tune);
  await p.play();
  assert.equal(p.audioAvailable, false);
  assert.deepEqual(errors, ['NO BANK']);
  assert.deepEqual(audio, [false]);
  assert.equal(p.state, 'stopped');
  await p.play(); // does not even try again
  assert.equal(f.log.inits.length, 1);
  assert.deepEqual(errors, ['NO BANK', 'NO BANK']);
  // the bank appears (user fixed MUSICABC_SOUNDBANK): probing re-enables
  const p2 = createPlayer({ abcjs: f.abcjs, fetchFn: async () => ({ ok: true }), audioAvailable: false });
  assert.equal(await p2.probeBank(), true);
  assert.equal(p2.audioAvailable, true);
});

test('load failure with a present bank is a generic error, not "no bank"', async () => {
  const f = fakeAbcjs({ failPrime: true });
  const errors = [];
  const p = createPlayer({ abcjs: f.abcjs, audioManager: createAudioManager(), fetchFn: async () => ({ ok: true }),
    onError: (m) => errors.push(m) });
  p.setTune(f.tune);
  await p.play();
  assert.equal(p.audioAvailable, true);
  assert.deepEqual(errors, ['FAILED 404']);
});

test('the audio context is created inside play(), not at construction', async () => {
  const f = fakeAbcjs();
  const p = createPlayer({ abcjs: f.abcjs, audioManager: createAudioManager() });
  p.setTune(f.tune);
  assert.equal(f.log.contexts, 0);
  await p.play();
  assert.equal(f.log.contexts, 1);
  assert.ok(f.log.resumes >= 1);
});

/** abcjs fake whose prime() is controlled by the test. */
function deferredAbcjs() {
  const f = fakeAbcjs();
  const pending = [];
  const Orig = f.abcjs.synth.CreateSynth;
  f.abcjs.synth.CreateSynth = class extends Orig {
    prime() { return new Promise((resolve, reject) => pending.push({ resolve, reject })); }
  };
  return { ...f, pending };
}
const tick = () => new Promise((r) => setTimeout(r, 0));

test('stop during a load then play again: state is loading; a failure releases the manager', async () => {
  const f = deferredAbcjs();
  const manager = createAudioManager();
  const p = createPlayer({ abcjs: f.abcjs, audioManager: manager, fetchFn: async () => ({ ok: false }) });
  p.setTune(f.tune);
  const first = p.play();
  await tick();
  assert.equal(p.state, 'loading');
  p.stop();
  assert.equal(p.state, 'stopped');
  const second = p.play();
  await tick();
  assert.equal(p.state, 'loading', 'reused pending load still shows loading');
  assert.equal(manager.current() !== null, true);
  f.pending[0].reject(new Error('404'));
  await Promise.all([first, second]);
  assert.equal(p.state, 'stopped');
  assert.equal(manager.current(), null, 'no stale claim');
});

test('configure that discards the synth during the first load keeps the Play going', async () => {
  const f = deferredAbcjs();
  const p = createPlayer({ abcjs: f.abcjs, audioManager: createAudioManager() });
  p.setTune(f.tune);
  const first = p.play();
  await tick();
  p.configure({ chordsOff: true });
  await tick();
  assert.equal(f.log.inits.length, 2);
  assert.equal(p.state, 'loading');
  f.pending[0].resolve(); // the cancelled load finishing must not start playback
  await first;
  assert.equal(p.state, 'loading');
  f.pending[1].resolve();
  await tick();
  assert.equal(p.state, 'playing');
  assert.deepEqual(f.log.inits[1].options.chordsOff, true);
  p.destroy();
});

test('configure ignores a non-finite warp and normalises soundFontUrl', () => {
  const f = fakeAbcjs();
  const p = createPlayer({ abcjs: f.abcjs, soundFontUrl: 'sf' });
  assert.equal(p.config.soundFontUrl, 'sf/');
  p.configure({ warp: 150 });
  for (const bad of [NaN, null, '', Infinity, 'x']) {
    p.configure({ warp: bad });
    assert.equal(p.warp, 150);
  }
  p.configure({ soundFontUrl: 'other//' });
  assert.equal(p.config.soundFontUrl, 'other/');
});

test('a stale failed load does not clear the new load: pause/stop still reach the synth', async () => {
  const f = deferredAbcjs();
  const p = createPlayer({ abcjs: f.abcjs, audioManager: createAudioManager(), fetchFn: async () => ({ ok: true }) });
  p.setTune(f.tune);
  const first = p.play();
  await tick();
  p.configure({ voicesOff: [0] }); // new load starts while the old one is pending
  await tick();
  assert.equal(f.pending.length, 2);
  f.pending[0].reject(new Error('stale')); // the old prime fails while the new one is pending
  await first;
  f.pending[1].resolve();
  await tick();
  assert.equal(p.state, 'playing');
  assert.ok(p.synth, 'the new synth is stored');
  const stops = f.log.stops;
  p.pause();
  p.stop();
  assert.ok(f.log.stops > stops, 'synth.stop reached the audio');
  p.destroy();
});

test('primed synth: state is loading while the context resumes; stop releases; configure re-plays', async () => {
  const f = fakeAbcjs();
  let release;
  const gate = new Promise((r) => { release = r; });
  f.abcjs.synth.activeAudioContext = () => ({ resume: () => { f.log.resumes++; return gate; } });
  const manager = createAudioManager();
  const p = createPlayer({ abcjs: f.abcjs, audioManager: manager });
  p.setTune(f.tune);
  p.synthPromise = null;
  // prime once, then pause so a primed synth exists
  const a = p.play();
  release();
  await a;
  p.pause();
  const gate2 = new Promise((r) => { release = r; });
  f.abcjs.synth.activeAudioContext = () => ({ resume: () => gate2 });

  const b = p.play();
  await tick();
  assert.equal(p.state, 'loading');
  p.stop();
  assert.equal(manager.current(), null, 'stop releases the claim');
  release();
  await b;
  assert.equal(p.state, 'stopped');

  const c = p.play();
  await tick();
  p.configure({ chordsOff: true }); // in the window: must not drop the play
  release();
  await c;
  await tick();
  assert.equal(p.state, 'playing');
  const d = createPlayer({ abcjs: f.abcjs, audioManager: manager });
  d.setTune(f.tune);
  p.pause();
  d.destroy();
  assert.equal(manager.current(), null);
  p.destroy();
});
