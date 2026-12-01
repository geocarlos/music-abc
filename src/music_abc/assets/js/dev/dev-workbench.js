/** Development-only page (`#/dev/workbench` with `?mock=1`): two editors and two scores side by side, to check
 * by hand that the factories are independent and that two failing bars light up at once. Task 21 replaces it
 * with the real workbench component and removes this file. */
import { t } from '../core/i18n.js';
import { loadAbcjs } from '../core/abcjs-loader.js';
import { createEditor } from '../editor/editor.js';
import { createNotation } from '../notation/notation.js';
import { buildModel } from '../validators/model.js';
import { debounce } from '../core/util.js';

const TUNE_A = 'X:1\nT:Pair A\nM:4/4\nL:1/4\nK:C\nCDEF|GABc|cBAG|FEDC|]\n';
const TUNE_B = 'X:1\nT:Pair B\nM:3/4\nL:1/4\nK:G\nGAB|ABc|BAG|G3|]\n';

function button(text, onClick) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'btn';
  b.textContent = text;
  b.addEventListener('click', onClick);
  return b;
}

/** Character ranges of bars 2 and 3 of the first voice (from the note model). */
function wrongBars(text) {
  const tune = buildModel(text).tunes[0];
  const bars = tune && tune.voices[0] ? tune.voices[0].bars : [];
  return bars.slice(1, 3).filter((b) => b.startChar >= 0).map((b) => [b.startChar, b.endChar]);
}

function createPair(host, title, text, lockedLines) {
  const wrap = document.createElement('section');
  wrap.className = 'dev-pair';
  const h = document.createElement('h2');
  h.textContent = title;
  const edRoot = document.createElement('div');
  const ntRoot = document.createElement('div');
  wrap.append(h, edRoot, ntRoot);
  host.appendChild(wrap);
  const editor = createEditor(edRoot, { value: text, lockedLines, label: title });
  const notation = createNotation(ntRoot);
  const draw = () => {
    const { warnings, lineOffset } = notation.render(editor.getValue());
    editor.setWarnings(warnings, lineOffset);
  };
  const soon = debounce(draw, 300);
  const off = editor.onChange(soon);
  const offCaret = editor.onCaret((a, b) => notation.selectRange(a, b));
  draw();
  return {
    mark() { for (const [a, b] of wrongBars(editor.getValue())) notation.highlightRange(a, b, 'error'); },
    clear() { notation.clearHighlights(); },
    destroy() { soon.cancel(); off(); offCaret(); editor.destroy(); notation.destroy(); wrap.remove(); },
  };
}

/**
 * Fill `host` with the demo.
 * @param {HTMLElement} host the main pane
 * @returns {() => void} stop: removes everything the demo created
 */
export function mountDevWorkbench(host) {
  const box = document.createElement('div');
  host.appendChild(box);
  let pairs = [];
  let gone = false;
  const intro = document.createElement('p');
  intro.textContent = t('dev.body');
  const grid = document.createElement('div');
  grid.className = 'dev-grid';
  const actions = document.createElement('div');
  actions.className = 'dev-actions';
  box.append(intro, actions, grid);
  loadAbcjs().then(() => {
    if (gone) return;
    pairs = [createPair(grid, t('dev.pairA'), TUNE_A, []), createPair(grid, t('dev.pairB'), TUNE_B, [{ from: 1, to: 4 }])];
    actions.append(
      button(t('dev.markBoth'), () => pairs.forEach((p) => p.mark())),
      button(t('dev.markBars'), () => pairs[0].mark()),
      button(t('dev.clearMarks'), () => pairs.forEach((p) => p.clear())),
    );
  }).catch(() => {
    const p = document.createElement('p');
    p.className = 'notice error';
    p.textContent = t('dev.abcjsMissing');
    box.appendChild(p);
  });
  return () => {
    gone = true;
    pairs.forEach((p) => p.destroy());
    box.remove();
  };
}
