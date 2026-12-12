/** On-screen piano keyboard (task 28), used by the `build` widget. Every key is a real button, so it works with the
 * mouse, a finger and the keyboard: Tab enters the keyboard (one tab stop), Left/Right move between keys, Up/Down jump
 * an octave, Home/End go to the ends, Enter or Space presses the key. Each key's accessible name is its visible label plus the octave ("F♯4"); the
 * black keys show sharps or flats (`setAccidentals`), because the spelling matters in a build exercise.
 * Nothing here plays sound or grades; it only reports presses. Text is set with `textContent`. */
import { t } from '../core/i18n.js';
import { h } from '../core/dom.js';
import { keyName } from '../exercises/types/build-model.js';

const BLACK = new Set([1, 3, 6, 8, 10]);
const isBlack = (midi) => BLACK.has(((midi % 12) + 12) % 12);
const SHOWN = { '#': '♯', b: '♭' };
// "F#4" becomes "F♯" for the key face (the octave number is shown on C keys only)
const face = (name, withOctave) => name.replace(/-?\d+$/, (o) => (withOctave ? o : '')).replace(/#|b/g, (c) => SHOWN[c]);

/**
 * @param {HTMLElement} root contents are replaced
 * @param {{low?:number, high?:number, label?:string, flats?:boolean, onPress:(midi:number, name:string)=>void}} opts
 *   `low`/`high`: MIDI numbers of the first and last key (default C4 to B5); a black end key is extended to the next white key.
 *   `onPress(midi, name)`: a key was pressed; `name` is spelled with the current accidental choice (`F#4` or `Gb4`).
 * @returns {{setAccidentals:(flats:boolean)=>void, nameOf:(midi:number)=>string, focus:()=>void, setDisabled:(on:boolean)=>void,
 *   readonly low:number, readonly high:number, destroy:()=>void}}
 */
export function createPiano(root, opts) {
  let low = Number.isInteger(opts.low) ? opts.low : 60;
  let high = Number.isInteger(opts.high) ? opts.high : 83;
  low = Math.max(0, Math.min(126, low));
  high = Math.max(low + 1, Math.min(127, high));
  while (isBlack(low) && low > 0) low -= 1;
  while (isBlack(high) && high < 127) high += 1;
  let flats = !!opts.flats;
  let active = 0;
  let disabled = false;

  root.replaceChildren();
  root.classList.add('piano');
  root.setAttribute('role', 'group');
  root.setAttribute('aria-label', opts.label || t('piano.label'));

  const keys = []; // in pitch order
  let whites = 0;
  const whiteIndex = new Map();
  for (let m = low; m <= high; m++) if (!isBlack(m)) whiteIndex.set(m, whites++);
  root.style.setProperty('--piano-whites', String(whites));
  root.style.setProperty('--piano-cols', String(whites * 4));

  for (let m = low; m <= high; m++) {
    const black = isBlack(m);
    const key = /** @type {HTMLButtonElement} */ (h('button', { cls: black ? 'pk pk-black' : 'pk pk-white', attrs: { type: 'button', tabindex: '-1' } }));
    if (black) key.style.gridColumn = `${4 * whiteIndex.get(m - 1) + 4} / span 2`; // half a white key wide, centred on the boundary
    else key.style.gridColumn = `${4 * whiteIndex.get(m) + 1} / span 4`;
    key.dataset.midi = String(m);
    keys.push(key);
  }
  root.append(...keys);

  function paint() {
    keys.forEach((key, i) => {
      const m = low + i;
      const name = keyName(m, flats);
      key.textContent = face(name, !isBlack(m) && ((m % 12) + 12) % 12 === 0);
      // the accessible name contains the visible label (WCAG 2.5.3): "F♯4" is read "F sharp 4"
      key.setAttribute('aria-label', face(name, false) + name.match(/-?\d+$/)[0]);
      key.tabIndex = i === active ? 0 : -1;
    });
  }
  active = Math.max(0, Math.min(keys.length - 1, 60 - low)); // middle C when it is on the keyboard, else the first key
  paint();

  const onClick = (e) => {
    const key = /** @type {HTMLElement} */ (e.target).closest('button.pk');
    if (!key || disabled) return;
    const m = Number(key.dataset.midi);
    active = m - low;
    paint();
    opts.onPress(m, keyName(m, flats));
  };
  const move = (to) => {
    active = Math.max(0, Math.min(keys.length - 1, to));
    paint();
    keys[active].focus();
  };
  const onKey = (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const steps = { ArrowRight: 1, ArrowLeft: -1, ArrowUp: 12, ArrowDown: -12 };
    if (Object.hasOwn(steps, e.key)) { e.preventDefault(); move(active + steps[e.key]); } else if (e.key === 'Home') { e.preventDefault(); move(0); } else if (e.key === 'End') { e.preventDefault(); move(keys.length - 1); }
  };
  const onFocusIn = (e) => {
    const key = /** @type {HTMLElement} */ (e.target).closest('button.pk');
    if (key) { active = Number(key.dataset.midi) - low; for (const [i, k] of keys.entries()) k.tabIndex = i === active ? 0 : -1; }
  };
  root.addEventListener('click', onClick);
  root.addEventListener('keydown', onKey);
  root.addEventListener('focusin', onFocusIn);

  return {
    setAccidentals(next) { flats = !!next; paint(); },
    nameOf: (midi) => keyName(midi, flats),
    focus() { keys[active].focus(); },
    setDisabled(on) { disabled = !!on; for (const k of keys) k.disabled = disabled; },
    get low() { return low; },
    get high() { return high; },
    destroy() {
      root.removeEventListener('click', onClick);
      root.removeEventListener('keydown', onKey);
      root.removeEventListener('focusin', onFocusIn);
      root.replaceChildren();
      root.classList.remove('piano');
      root.removeAttribute('role');
      root.removeAttribute('aria-label');
      root.style.removeProperty('--piano-whites');
      root.style.removeProperty('--piano-cols');
    },
  };
}
