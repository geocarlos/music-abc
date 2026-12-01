/** TEMPORARY: kept (mock-gated) until task 26, when the sandbox gives the workbench a real host; task 26 removes it.
 *
 * Development-only page (`#/dev/workbench` with `?mock=1`): two workbenches and an example block side by side,
 * for the manual checks of tasks 19 to 21 (independence, highlights, playback, muting a voice, shortcuts).
 * The second tune uses the per-voice instrument pattern: each `V:n` is repeated as a plain line in the BODY,
 * followed by its own `%%MIDI program` (a program in the header would be global). */
import { t } from '../core/i18n.js';
import { loadAbcjs } from '../core/abcjs-loader.js';
import { loadInstruments } from '../instruments.js';
import { createWorkbench } from '../components/workbench.js';
import { createExampleBlock } from '../components/example-block.js';
import { instrumentChoices } from '../components/workbench-model.js';
import { buildModel } from '../validators/model.js';

const MELODY = [
  'X:1', 'T:Melody with chords', 'M:4/4', 'L:1/4', 'Q:1/4=100', 'K:C',
  '"C"CDEF|"G"GABc|"C"cBAG|"F"FEDC|"C"CEGE|"Am"ACEA|"G7"GBdB|"C"c4|]', '',
].join('\n');

const VOICES = [
  'X:2', 'T:Two voices', 'M:4/4', 'L:1/4', 'Q:1/4=100', '%%score 2 1',
  'V:1 name="Melody" clef=treble', 'V:2 name="Bass" clef=bass', 'K:C',
  'V:1', '%%MIDI program 73', 'cdec|gfed|cdec|g4|cdec|gfed|e2g2|c4|]',
  'V:2', '%%MIDI program 32', 'C,4|G,,4|C,4|G,,4|C,4|G,,4|C,4|C,4|]', '',
].join('\n');

const EXAMPLE = 'X:3\nT:Short example\nM:3/4\nL:1/4\nK:G\nGAB|ABc|BAG|G3|]\n';

class LoadFailure extends Error {}

function button(text, onClick) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'btn';
  b.textContent = text;
  b.addEventListener('click', onClick);
  return b;
}

function section(host, title) {
  const wrap = document.createElement('section');
  wrap.className = 'dev-pair';
  const h = document.createElement('h2');
  h.textContent = title;
  const body = document.createElement('div');
  wrap.append(h, body);
  host.appendChild(wrap);
  return body;
}

/** Character ranges of bars 2 and 3 of the first voice (from the note model). */
function wrongBars(text) {
  const tune = buildModel(text).tunes[0];
  const bars = tune && tune.voices[0] ? tune.voices[0].bars : [];
  return bars.slice(1, 3).filter((b) => b.startChar >= 0).map((b) => [b.startChar, b.endChar]);
}

/**
 * Fill `host` with the demo.
 * @param {HTMLElement} host the main pane
 * @returns {() => void} stop: removes everything the demo created
 */
export function mountDevWorkbench(host) {
  const box = document.createElement('div');
  host.appendChild(box);
  const parts = [];
  let gone = false;
  const intro = document.createElement('p');
  intro.textContent = t('dev.body');
  const actions = document.createElement('div');
  actions.className = 'dev-actions';
  const grid = document.createElement('div');
  grid.className = 'dev-grid';
  box.append(intro, actions, grid);
  const fail = (key) => {
    if (gone) return;
    const p = document.createElement('p');
    p.className = 'notice error';
    p.textContent = t(key);
    box.appendChild(p);
  };
  loadAbcjs().then(
    () => loadInstruments().catch(() => null),
    () => { throw new LoadFailure(); },
  ).then((inst) => {
    if (gone) return;
    const instruments = inst ? instrumentChoices(inst.all) : undefined;
    // `audioAvailable` is left out on purpose: the workbench asks the local server whether the bank is there,
    // because the mock bridge always says "no sound bank".
    const a = createWorkbench(section(grid, t('dev.melody')), { value: MELODY, label: t('dev.melody'), instruments });
    parts.push(a); // tracked at once, so a failure of a later part cannot leak this one
    parts.push(createWorkbench(section(grid, t('dev.voices')), { value: VOICES, label: t('dev.voices'), instruments, tempo: 100 }));
    parts.push(createExampleBlock(section(grid, t('dev.example')), { abc: EXAMPLE, label: t('dev.example') }));
    actions.append(
      button(t('dev.markBars'), () => a.highlight(wrongBars(a.getValue()))),
      button(t('dev.clearMarks'), () => a.highlight([])),
    );
  }).catch((e) => {
    console.error(e);
    fail(e instanceof LoadFailure ? 'dev.abcjsMissing' : 'dev.failed');
  });
  return () => {
    gone = true;
    parts.forEach((p) => p.destroy());
    box.remove();
  };
}
