/** Read-only example for lesson blocks: the score of a short ABC fragment and one Play/Stop button. It uses
 * `playSnippet` (no timing cursor, no player instance), so it never touches a workbench's tune; starting it
 * stops any other playback through the shared audio manager, and starting anything else stops it. */
import { t } from '../core/i18n.js';
import { getAbcjs } from '../core/abc-engine.js';
import { onWidthChange } from '../core/util.js';
import { createNotation } from '../notation/notation.js';
import { playSnippet } from '../player/snippet.js';

/**
 * Create an example block in `root` (its contents are replaced). abcjs must already be loaded.
 * @param {HTMLElement} root
 * @param {{abc:string, label?:string, tempo?:number, chordsOff?:boolean, voicesOff?:number[],
 *   audioAvailable?:boolean, textToggle?:boolean, abcjs?:object, play?:typeof playSnippet}} opts `abc` is one complete tune;
 *   `label` names the example for assistive technology; `audioAvailable: false` (from `offline_sound`) shows the
 *   missing-bank notice instead of trying to play
 * @returns {{play:()=>void, stop:()=>void, readonly playing:boolean, readonly notation:object, destroy:()=>void}}
 */
export function createExampleBlock(root, opts) {
  getAbcjs();
  const abc = String(opts.abc || '');
  const start = opts.play || playSnippet;
  let alive = true;
  let handle = null;

  root.replaceChildren();
  root.classList.add('ex');
  const label = opts.label || t('example.label');
  root.setAttribute('role', 'group');
  root.setAttribute('aria-label', label);
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'btn ex-play';
  const note = document.createElement('p');
  note.className = 'notice ex-note';
  note.hidden = true;
  const scoreRoot = document.createElement('div');
  scoreRoot.className = 'ex-score';
  const bar = document.createElement('div');
  bar.className = 'ex-bar';
  bar.append(btn, note);
  root.append(bar, scoreRoot);

  const notation = createNotation(scoreRoot, { label, textToggle: opts.textToggle !== false });
  const draw = () => { if (alive) notation.render(abc); };
  draw();
  const stopWatching = onWidthChange(scoreRoot, draw, 150);

  function show(text) {
    note.textContent = text || '';
    note.hidden = !text;
  }
  function sync() {
    const playing = !!handle;
    btn.textContent = playing ? t('example.stop') : t('example.play');
    btn.setAttribute('aria-pressed', String(playing));
  }

  function stop() {
    const h = handle;
    handle = null;
    if (h) h.stop();
    sync();
  }

  function play() {
    if (!alive || handle) return;
    if (opts.audioAvailable === false) { show(t('player.noBank')); return; }
    show('');
    let ended = false; // onEnd can run before `start` returns (a failure while parsing)
    let mine = null;
    mine = start(abc, {
      abcjs: opts.abcjs,
      tempo: opts.tempo,
      chordsOff: opts.chordsOff,
      voicesOff: opts.voicesOff,
      onEnd: (reason, error) => {
        ended = true;
        if (handle === mine) handle = null;
        if (alive && reason === 'error') show(t('player.loadFailed', { detail: error && error.message ? error.message : '' }));
        if (alive) sync();
      },
    });
    handle = ended ? null : mine;
    sync();
  }

  btn.addEventListener('click', () => (handle ? stop() : play()));
  sync();

  return {
    play,
    stop,
    get playing() { return !!handle; },
    get notation() { return notation; },
    destroy() {
      if (!alive) return;
      stop();
      alive = false;
      stopWatching();
      notation.destroy();
      root.replaceChildren();
      root.classList.remove('ex');
      root.removeAttribute('role');
      root.removeAttribute('aria-label');
    },
  };
}
