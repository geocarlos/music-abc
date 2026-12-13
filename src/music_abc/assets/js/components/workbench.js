/** Workbench: editor + score + player bar wired together. One instance owns its DOM, its editor, its notation
 * view and its player; nothing is shared except the audio manager (starting one player stops the others).
 * Used by lessons (task 22), exercise widgets (task 25) and the sandbox (task 26).
 *
 * Data flow: every (debounced) edit and every width change calls `draw`:
 *   notation.render(text) -> editor.setWarnings(warnings, lineOffset) -> player.setTune(visualObj, keep)
 * `keep` is true for a layout-only re-render (same text), so the position and the play state survive.
 *
 * Keyboard (only while focus is inside this workbench, so two workbenches never both react):
 *   Space       play/pause, except where Space has a meaning of its own (editor, buttons, sliders, selects)
 *   Ctrl+Enter  play (pause when already playing); `ctrlEnterPlays: false` leaves it to the caller (lessons: "check")
 *   Esc         stop and rewind, EXCEPT inside the editor, where Esc already means "Tab may now leave the editor"
 *               (editor.js). From the editor, Ctrl+Enter plays or pauses; Esc, then Tab, reaches the Stop button.
 * Handled keys do not bubble to the window, so a shell-level `shortcuts.play` cannot toggle a second time.
 * Clicking the score focuses the workbench (it has tabindex -1), so Space and Esc work there too. */
import { t } from '../core/i18n.js';
import { getAbcjs } from '../core/abc-engine.js';
import { debounce, fmtTime, onWidthChange, ownsSpace } from '../core/util.js';
import { createEditor } from '../editor/editor.js';
import { createNotation } from '../notation/notation.js';
import { createPlayer } from '../player/player.js';
import { buildModel } from '../validators/model.js';
import {
  WARP_MAX, WARP_MIN, buildVoiceList, clampWarp, pruneMuted, toggleMute, voicesOffFor, workbenchAction,
} from './workbench-model.js';

const RERENDER_MS = 300;
const LAYOUT_MS = 150;
const LOADING_DELAY_MS = 300;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(label, onClick) {
  const b = el('button', 'btn', label);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}

let nextId = 1;

/**
 * @typedef {object} WorkbenchOptions
 * @property {string} [value=''] initial ABC text
 * @property {boolean} [readOnly=false] the learner cannot edit the text
 * @property {Array<number|{from:number,to:number}>} [lockedLines] 1-based lines that cannot be changed
 * @property {boolean} [chords=true] initial state of the Chords toggle (false = chords muted)
 * @property {number} [tempo=100] initial tempo in percent (25..300)
 * @property {boolean} [showEditor=true] false: score and player only (the text comes from `setValue`)
 * @property {number|null} [instrumentDefault] General MIDI program for voices without their own `%%MIDI program`
 * @property {Array<{program:number, name:string}>} [instruments] when given, a "Default instrument" picker is shown;
 *   it only applies to voices WITHOUT their own `%%MIDI program` (a voice that has one keeps it)
 *   (build the list with `instrumentChoices`, which drops the drum kit)
 * @property {boolean} [audioAvailable] whether the sound bank exists (`offline_sound` of `get_state`); when left out,
 *   the workbench asks the local server once
 * @property {boolean} [ctrlEnterPlays=true]
 * @property {string} [label] accessible name of the workbench (and of its editor)
 * @property {object} [abcjs] injected abcjs (default: the one set up in core/abc-engine.js)
 * @property {(text:string)=>void} [onChange] after every user edit (immediately, before the re-render)
 * @property {(info:{text:string, visualObj:object|null, warnings:string[], lineOffset:number, keep:boolean})=>void} [onRendered]
 *   after every render, also layout-only ones (`keep: true`)
 */

/**
 * Create a workbench in `root` (its contents are replaced). abcjs must already be loaded (`await loadAbcjs()`).
 * @param {HTMLElement} root container owned by the workbench until `destroy()`
 * @param {WorkbenchOptions} [opts]
 * @returns {{
 *   getValue: () => string,
 *   setValue: (text:string, o?:{lockedLines?:Array<number|{from:number,to:number}>}) => void,
 *   highlight: (ranges:Array<[number,number]|{start:number,end:number,kind?:string}>, kind?:'error'|'warn'|'info'|'select') => void,
 *   clearHighlights: () => void,
 *   play: () => void, pause: () => void, stop: () => void, togglePlay: () => void,
 *   setTempo: (percent:number) => void,
 *   setInstrument: (program:(number|null)) => void,
 *   rerender: () => void,
 *   onChange: (fn:(text:string)=>void) => (() => void),
 *   onRendered: (fn:Function) => (() => void),
 *   focus: () => void,
 *   readonly voices: Array<{id:string, trackIndex:number, label:string}>,
 *   readonly editor: (object|null), readonly notation: object, readonly player: object, readonly root: HTMLElement,
 *   destroy: () => void
 * }} `highlight` replaces everything an earlier `highlight` call set, whatever its kind (an empty list clears them); ranges are character offsets
 *   into the text (bars come from the note model: `startChar`, `endChar`). Highlights vanish when the text changes.
 */
export function createWorkbench(root, opts = {}) {
  getAbcjs(); // fail early with a clear message when abcjs was not loaded
  const id = nextId++;
  let alive = true;
  const cleanups = [];
  const on = (target, type, fn, o) => {
    target.addEventListener(type, fn, o);
    cleanups.push(() => target.removeEventListener(type, fn, o));
  };
  const changeFns = new Set(opts.onChange ? [opts.onChange] : []);
  const renderedFns = new Set(opts.onRendered ? [opts.onRendered] : []);

  /* ---- State ---------------------------------------------------------------------------------- */
  let text = String(opts.value || '');
  let lastRendered = null; // text of the last render; a re-render of the same text keeps the playback position
  let voices = [];
  let muted = new Set(); // V: ids
  let loop = false;
  let chords = opts.chords !== false;
  let renderedOnce = false;
  let loadingTimer = null;
  let shownKinds = new Set(); // highlight kinds set through highlight()
  let voiceSig = ''; // what the voice buttons were built from

  /* ---- DOM ------------------------------------------------------------------------------------ */
  root.replaceChildren();
  root.classList.add('wb');
  root.tabIndex = -1; // focus target for clicks on the score, so that Space/Esc work there
  root.setAttribute('role', 'group');
  root.setAttribute('aria-label', opts.label || t('workbench.label'));

  const bar = el('div', 'wb-bar');
  bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', t('workbench.player'));
  const playBtn = button(t('workbench.play'), () => togglePlay());
  const stopBtn = button(t('workbench.stop'), () => stop());
  const loopBtn = button(t('workbench.loop'), () => {
    loop = !loop;
    loopBtn.setAttribute('aria-pressed', String(loop));
    player.configure({ loop });
  });
  loopBtn.setAttribute('aria-pressed', 'false');
  const chordsBtn = button(t('workbench.chords'), () => {
    chords = !chords;
    chordsBtn.setAttribute('aria-pressed', String(chords));
    player.configure({ chordsOff: !chords });
  });
  chordsBtn.setAttribute('aria-pressed', String(chords));

  const tempoWrap = el('div', 'wb-tempo');
  const tempoId = `wb-tempo-${id}`;
  const tempoLabel = el('label', 'wb-tempo-label', t('workbench.tempo'));
  tempoLabel.htmlFor = tempoId;
  const tempo = document.createElement('input');
  tempo.type = 'range';
  tempo.id = tempoId;
  tempo.min = String(WARP_MIN);
  tempo.max = String(WARP_MAX);
  tempo.step = '5';
  const tempoOut = el('output', 'wb-tempo-out');
  tempoOut.setAttribute('aria-live', 'off'); // the slider's own value text is announced; do not say it twice
  tempoOut.htmlFor = tempoId;
  tempoWrap.append(tempoLabel, tempo, tempoOut);

  bar.append(playBtn, stopBtn, loopBtn, tempoWrap, chordsBtn);
  let instrumentSel = null;
  if (Array.isArray(opts.instruments) && opts.instruments.length) {
    const wrap = el('div', 'wb-instrument');
    const selId = `wb-instrument-${id}`;
    const lab = el('label', 'wb-instrument-label', t('workbench.instrument'));
    lab.htmlFor = selId;
    instrumentSel = document.createElement('select');
    instrumentSel.id = selId;
    const none = el('option', undefined, t('workbench.instrumentNone'));
    none.value = '';
    instrumentSel.appendChild(none);
    for (const i of opts.instruments) {
      const o = el('option', undefined, i.name);
      o.value = String(i.program);
      instrumentSel.appendChild(o);
    }
    const hint = el('span', 'sr-only', t('workbench.instrumentHint'));
    hint.id = `${selId}-hint`;
    instrumentSel.setAttribute('aria-describedby', hint.id);
    instrumentSel.title = t('workbench.instrumentHint');
    wrap.append(lab, instrumentSel, hint);
    bar.appendChild(wrap);
  }
  const voiceGroup = el('div', 'wb-voices');
  voiceGroup.setAttribute('role', 'group');
  voiceGroup.setAttribute('aria-label', t('workbench.voices'));
  voiceGroup.hidden = true;
  const timeText = el('span', 'wb-time muted');
  bar.append(voiceGroup, timeText);

  const loading = el('p', 'wb-loading muted'); // always present so the live region is announced reliably
  loading.setAttribute('role', 'status');
  loading.setAttribute('aria-live', 'polite');
  const banner = el('p', 'notice wb-banner', t('player.noBank'));
  banner.setAttribute('role', 'status'); // a late probe result is announced
  banner.hidden = true;
  const problem = el('p', 'notice error wb-problem');
  problem.setAttribute('role', 'alert');
  problem.hidden = true;
  const edRoot = el('div', 'wb-editor');
  const ntRoot = el('div', 'wb-score');
  root.append(bar, loading, banner, problem);
  if (opts.showEditor !== false) root.appendChild(edRoot);
  root.appendChild(ntRoot);

  // The "Show ABC text" toggle only helps when no editor already shows the text next to the score.
  const notation = createNotation(ntRoot, { label: opts.label, textToggle: opts.showEditor === false });
  const editor = opts.showEditor !== false
    ? createEditor(edRoot, { value: text, readOnly: !!opts.readOnly, lockedLines: opts.lockedLines, label: opts.label })
    : null;
  const player = createPlayer({ abcjs: opts.abcjs, audioAvailable: opts.audioAvailable });
  player.configure({
    warp: opts.tempo === undefined ? 100 : opts.tempo,
    chordsOff: !chords,
    defaultProgram: Number.isInteger(opts.instrumentDefault) ? opts.instrumentDefault : null,
  });
  if (instrumentSel && Number.isInteger(opts.instrumentDefault)) instrumentSel.value = String(opts.instrumentDefault);

  /* ---- Player bar ----------------------------------------------------------------------------- */

  function showTempo() {
    const w = Math.round(player.warp);
    tempo.value = String(w);
    tempoOut.textContent = `${w}%`;
    tempo.setAttribute('aria-valuetext', t('workbench.tempoValue', { percent: w }));
  }
  showTempo();

  function showTime(pos, total) {
    timeText.textContent = total > 0 ? `${fmtTime(pos)} / ${fmtTime(total)}` : '';
  }

  function showProblem(message) {
    problem.textContent = message || '';
    problem.hidden = !message;
  }

  function showBank() { banner.hidden = player.audioAvailable; }

  function syncState() {
    const s = player.state;
    playBtn.textContent = s === 'playing' ? t('workbench.pause') : s === 'loading' ? t('workbench.cancel') : t('workbench.play');
    playBtn.disabled = !player.hasTune;
    stopBtn.disabled = !player.hasTune || (s === 'stopped' && player.position() === 0);
    root.classList.toggle('wb--playing', s === 'playing');
    // Announce "Loading sound..." only when it lasts: quick re-inits (muting a voice while playing) stay silent.
    clearTimeout(loadingTimer);
    loading.textContent = '';
    if (s === 'loading') {
      loadingTimer = setTimeout(() => { if (alive && player.state === 'loading') loading.textContent = t('workbench.loading'); }, LOADING_DELAY_MS);
    }
    if (s === 'playing' || s === 'loading') showProblem('');
  }

  /** Build the voice buttons when the voice list changed; otherwise only update them in place. */
  function renderVoices() {
    const sig = JSON.stringify(voices.map((v) => [v.id, v.label]));
    if (sig !== voiceSig) {
      voiceSig = sig;
      voiceGroup.replaceChildren();
      for (const v of voices) {
        const b = button(v.label, () => {
          const res = toggleMute(voices, muted, v.id);
          if (res.refused) { showProblem(t('workbench.lastVoice')); return; }
          showProblem('');
          muted = res.muted;
          applyVoices();
        });
        b.title = t('workbench.voiceHint', { name: v.label });
        b.dataset.voice = v.id;
        voiceGroup.appendChild(b);
      }
    }
    voiceGroup.hidden = voices.length === 0;
    for (const b of voiceGroup.children) b.setAttribute('aria-pressed', String(!muted.has(b.dataset.voice)));
  }

  function applyVoices() {
    renderVoices();
    player.configure({ voicesOff: voicesOffFor(voices, muted) });
  }

  /* ---- Render pipeline ------------------------------------------------------------------------ */

  function modelVoices(source) {
    try {
      const tune = buildModel(source).tunes[0];
      return buildVoiceList(tune, {
        voice: (vid) => t('workbench.voiceFallback', { id: vid }),
        drums: t('workbench.drums'),
        withId: (label, vid) => t('workbench.voiceWithId', { label, id: vid }),
      });
    } catch (e) {
      console.error(e);
      return [];
    }
  }

  /** Render the current text. `layoutOnly`: same text, new width: keep the audio and the position. */
  function draw(layoutOnly) {
    if (!alive) return;
    const source = editor ? editor.getValue() : text;
    text = source;
    const keep = layoutOnly && renderedOnce && lastRendered === source;
    const res = notation.render(source);
    lastRendered = source;
    if (editor) editor.setWarnings(res.warnings, res.lineOffset);
    if (!keep) {
      voices = modelVoices(source);
      muted = pruneMuted(voices, muted); // never leaves every remaining voice muted
    }
    player.setTune(res.visualObj, keep);
    if (!keep) applyVoices();
    renderedOnce = true;
    syncState();
    showTime(player.position(), player.totalMs);
    for (const fn of [...renderedFns]) {
      try { fn({ text: source, visualObj: res.visualObj, warnings: res.warnings, lineOffset: res.lineOffset, keep }); } catch (e) { console.error(e); }
    }
  }

  const soon = debounce(() => draw(false), RERENDER_MS);

  /* ---- Wiring --------------------------------------------------------------------------------- */

  cleanups.push(player.on('timings', (tm) => notation.setTimings(tm)));
  cleanups.push(player.on('event', (ev) => notation.showEvent(ev, { scroll: player.state === 'playing' })));
  cleanups.push(player.on('progress', (pos, total) => showTime(pos, total)));
  cleanups.push(player.on('state', () => syncState()));
  cleanups.push(player.on('audio', () => showBank()));
  cleanups.push(player.on('error', (message) => {
    if (message === t('player.noBank')) { showBank(); return; } // the banner already says it
    showProblem(message);
    syncState();
  }));
  cleanups.push(notation.onPointerPick((x, y) => {
    const hit = notation.pick(x, y, player.position());
    if (hit) player.seek(hit.ev.milliseconds);
    syncState();
  }));
  if (editor) {
    cleanups.push(editor.onChange((value) => {
      text = value;
      for (const fn of [...changeFns]) {
        try { fn(value); } catch (e) { console.error(e); }
      }
      soon();
    }));
    cleanups.push(editor.onCaret((a, b) => notation.selectRange(a, b)));
  }
  on(tempo, 'input', () => {
    const w = Math.round(clampWarp(tempo.value));
    tempoOut.textContent = `${w}%`;
    tempo.setAttribute('aria-valuetext', t('workbench.tempoValue', { percent: w }));
  });
  on(tempo, 'change', () => { player.configure({ warp: clampWarp(tempo.value) }); showTempo(); showTime(player.position(), player.totalMs); });
  if (instrumentSel) {
    on(instrumentSel, 'change', () => setInstrument(instrumentSel.value === '' ? null : Number(instrumentSel.value)));
  }
  cleanups.push(onWidthChange(ntRoot, () => draw(true), LAYOUT_MS));

  on(root, 'keydown', (e) => {
    const target = e.target;
    const action = workbenchAction(e, {
      ownsSpace: ownsSpace(target),
      inEditor: !!editor && target === editor.textarea,
      inSelect: !!target && !!target.matches && target.matches('select'),
      ctrlEnterPlays: opts.ctrlEnterPlays !== false,
    });
    if (!action) return;
    if (action === 'stop' && player.state === 'stopped' && player.position() === 0) return; // nothing to stop: Esc stays free
    e.preventDefault();
    e.stopPropagation();
    if (e.repeat) return;
    if (action === 'stop') stop(); else togglePlay();
  });
  // A focused, non-interactive workbench must not react to Space on key-up (mirrors the shell).
  on(root, 'keyup', (e) => { if (e.key === ' ' && !ownsSpace(e.target)) e.preventDefault(); });

  /* ---- API ------------------------------------------------------------------------------------ */

  function togglePlay() { if (alive) player.togglePlay(); }
  function stop() { if (alive) player.stop(); }
  function setTempo(percent) { player.configure({ warp: clampWarp(percent) }); showTempo(); }
  function setInstrument(program) {
    player.configure({ defaultProgram: Number.isInteger(program) ? program : null });
    if (instrumentSel) instrumentSel.value = Number.isInteger(program) ? String(program) : '';
  }

  function rerender() {
    soon.cancel();
    draw(false);
  }

  function setValue(value, o = {}) {
    text = String(value == null ? '' : value);
    if (editor) editor.setValue(text, o);
    rerender();
  }

  function highlight(ranges, kind = 'error') {
    if (!alive) return;
    for (const k of shownKinds) notation.clearHighlights(k);
    shownKinds = new Set();
    for (const r of ranges || []) {
      const [start, end, k] = Array.isArray(r) ? [r[0], r[1], kind] : [r.start, r.end, r.kind || kind];
      shownKinds.add(k);
      notation.highlightRange(start, end, k);
    }
  }

  function destroy() {
    if (!alive) return;
    alive = false;
    soon.cancel();
    clearTimeout(loadingTimer);
    cleanups.forEach((fn) => fn());
    cleanups.length = 0;
    changeFns.clear();
    renderedFns.clear();
    player.destroy();
    if (editor) editor.destroy();
    notation.destroy();
    root.replaceChildren();
    root.classList.remove('wb', 'wb--playing');
    root.removeAttribute('tabindex');
    root.removeAttribute('role');
    root.removeAttribute('aria-label');
  }

  draw(false);
  if (opts.audioAvailable === undefined) {
    player.probeBank().then(() => { if (alive) showBank(); }, () => {});
  } else showBank();

  return {
    getValue: () => (editor ? editor.getValue() : text),
    setValue,
    highlight,
    clearHighlights: () => notation.clearHighlights(),
    play: () => { if (alive) player.play(); },
    pause: () => { if (alive) player.pause(); },
    stop,
    togglePlay,
    setTempo,
    setInstrument,
    rerender,
    onChange(fn) { changeFns.add(fn); return () => changeFns.delete(fn); },
    onRendered(fn) { renderedFns.add(fn); return () => renderedFns.delete(fn); },
    focus() { if (alive) root.focus({ preventScroll: true }); },
    get voices() { return voices.map((v) => ({ id: v.id, trackIndex: v.trackIndex, label: v.label })); },
    get editor() { return editor; },
    get notation() { return notation; },
    get player() { return player; },
    get root() { return root; },
    destroy,
  };
}
