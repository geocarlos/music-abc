/** Notation view factory: renders ABC with abcjs into its own container, draws the playback cursor, maps clicks
 * to times and marks character ranges (for example failing bars). Every instance owns its DOM and listeners;
 * nothing is captured at module level, so several scores can live on one page.
 *
 * Cursor types (`setCursorType`):
 *   bar       a vertical line across every staff of the current system
 *   dot       a dot just below the current system
 *   highlight the sounding notes/rests, plus the bar lines that start the measure, in all voices
 *
 * The cursor overlay is a <g> appended inside the rendered <svg> (abcjs replaces the svg on every render, so
 * the overlay is rebuilt each time). Coordinates of timing events are SVG user units. */
import { scrollBehavior } from '../core/motion.js';
import { renderAbc } from '../core/abc-engine.js';
import { t } from '../core/i18n.js';
import { normalizeText, tuneLineOffset } from '../editor/editor-model.js';
import { barsOfLine, groupTimings, rangeElements, scoreFormat, staffWidthFor, summaryParts, unionBox } from './notation-model.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const KINDS = ['error', 'warn', 'info', 'select'];
const CURSOR_TYPES = ['bar', 'dot', 'highlight'];

function svgEl(name, cls) {
  const el = document.createElementNS(SVG_NS, name);
  if (cls) el.setAttribute('class', cls);
  return el;
}

/**
 * @typedef {object} NotationOptions
 * @property {number} [zoom=1] abcjs scale used when `render` is not given one
 * @property {string} [label] accessible name prefix for the score region (default from `notation.label`)
 * @property {boolean} [textToggle=true] show the "ABC text" toggle button
 */

/**
 * Create a notation view inside `root` (its contents are replaced).
 * @param {HTMLElement} root container owned by the notation until `destroy()`
 * @param {NotationOptions} [opts]
 * @returns {{
 *   render: (text:string, o?:{tuneIndex?:number, zoom?:number, abcOptions?:object}) => {visualObj:(object|null), warnings:string[], lineOffset:number},
 *   setTimings: (noteTimings:object[]) => void,
 *   setCursorType: (type:'bar'|'dot'|'highlight') => void,
 *   showEvent: (ev:object, o?:{scroll?:boolean}) => void,
 *   hideCursor: () => void,
 *   pick: (clientX:number, clientY:number, currentMs?:number) => (object|null),
 *   onPointerPick: (fn:(clientX:number, clientY:number) => void) => (() => void),
 *   selectRange: (startChar:number, endChar:number) => void,
 *   highlightRange: (startChar:number, endChar:number, kind?:'error'|'warn'|'info'|'select') => void,
 *   onRender: (fn:(info:{svg:(SVGSVGElement|null), visualObj:(object|null), paper:HTMLElement}) => void) => (() => void),
 *   clearHighlights: (kind?:string) => void,
 *   showText: (on:boolean) => void,
 *   readonly hasTune: boolean,
 *   readonly visualObj: (object|null),
 *   readonly paper: HTMLElement,
 *   destroy: () => void
 * }} `render` returns `warnings` as the raw abcjs strings of the rendered tune and `lineOffset`, the number to
 *   add to their line numbers to get lines of `text` (feed both to the editor's `setWarnings`).
 *   Highlights survive a re-render of the same text (a resize) and are dropped when the text changes.
 *   `onRender` is the overlay hook (task 30, the staff input): `fn` is called at the end of EVERY `render`, after the score,
 *   the cursor overlay and the highlights exist, with the fresh `<svg>` (null when nothing was drawn). abcjs replaces the svg on each
 *   render, so an overlay must be rebuilt in `fn` (never cached across renders), and it should read geometry from the svg
 *   (see `components/staff-input.js`) instead of assuming pixels, so zoom and width changes stay correct. Returns an unsubscribe.
 */
export function createNotation(root, opts = {}) {
  let alive = true;
  const cleanups = [];
  const on = (target, type, fn, o) => {
    target.addEventListener(type, fn, o);
    cleanups.push(() => target.removeEventListener(type, fn, o));
  };

  /* ---- DOM ------------------------------------------------------------------------------------ */
  root.replaceChildren();
  root.classList.add('nt');
  const scroller = document.createElement('div');
  scroller.className = 'nt-scroll';
  const paper = document.createElement('div');
  paper.className = 'nt-paper';
  paper.setAttribute('role', 'img');
  paper.setAttribute('aria-label', t('notation.empty'));
  const textView = document.createElement('pre');
  textView.className = 'nt-text';
  textView.hidden = true;
  textView.tabIndex = 0;
  textView.setAttribute('aria-label', t('notation.textLabel'));
  scroller.append(paper, textView);
  let toggle = null;
  if (opts.textToggle !== false) {
    const bar = document.createElement('div');
    bar.className = 'nt-toolbar';
    toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'btn nt-toggle';
    toggle.setAttribute('aria-pressed', 'false');
    toggle.textContent = t('notation.showText');
    bar.appendChild(toggle);
    root.appendChild(bar);
    on(toggle, 'click', () => showText(textView.hidden));
  }
  root.appendChild(scroller);

  /* ---- State ---------------------------------------------------------------------------------- */
  let visualObj = null;
  let svg = null;
  let barLine = null; // <line> of the bar cursor (kept for "highlight" too, hidden, to locate the system)
  let dotMark = null; // <circle> of the dot cursor
  let boxLayer = null; // <g> under the music holding the dashed outlines of highlighted ranges
  let cursorType = 'bar';
  let timings = groupTimings([]);
  let lit = []; // SVG elements currently carrying the cursor highlight class
  let barCache = new WeakMap(); // event -> bar line elements that start its measure
  let currentEvent = null;
  let pickHandlers = [];
  let renderHooks = []; // overlay hooks, see `onRender`
  let marks = []; // [{start, end, kind}] range highlights
  let markEls = []; // [{el, cls}]
  let lastText = '';
  let lastOpts = {};
  let stale = false; // a render happened while the paper was hidden (no width, no bounding boxes)

  /* ---- Rendering ------------------------------------------------------------------------------ */

  function selectionColor() {
    const c = getComputedStyle(root).getPropertyValue('--accent').trim();
    return c || '#c43000';
  }

  function updateSummary() {
    if (!visualObj) { paper.setAttribute('aria-label', t('notation.empty')); return; }
    const p = summaryParts(visualObj, t);
    const bits = [t('notation.summaryBase')];
    if (p.title) bits.push(t('notation.summaryTitle', { title: p.title }));
    if (p.key) bits.push(t('notation.summaryKey', { key: p.key }));
    if (p.meter) bits.push(t('notation.summaryMeter', { meter: p.meter }));
    if (p.staves > 1) bits.push(t('notation.summaryStaves', { count: p.staves }));
    paper.setAttribute('aria-label', bits.join(', ') + '.');
  }

  /**
   * Render one tune of `text`.
   * @param {string} text ABC text (one tune or a whole file); line breaks are normalized to "\n" so that the
   *   character offsets abcjs reports match the editor's value
   * @param {{tuneIndex?:number, zoom?:number, abcOptions?:object}} [o] `abcOptions`: extra abcjs render options merged last
   *   (the staff input asks for `paddingtop`/`paddingbottom`, room for ledger lines)
   * @returns {{visualObj:(object|null), warnings:string[], lineOffset:number}}
   */
  function render(text, o = {}) {
    if (!alive) return { visualObj: null, warnings: [], lineOffset: 0 };
    const result = drawTune(text, o);
    for (const fn of renderHooks.slice()) {
      try { fn({ svg, visualObj, paper }); } catch (e) { console.error('overlay hook failed:', e); }
    }
    return result;
  }

  /**
   * Register an overlay hook: `fn({svg, visualObj, paper})` runs at the end of every `render` (see the factory's doc).
   * @param {(info:{svg:(SVGSVGElement|null), visualObj:(object|null), paper:HTMLElement}) => void} fn
   * @returns {() => void} unsubscribe
   */
  function onRender(fn) {
    renderHooks.push(fn);
    return () => { renderHooks = renderHooks.filter((f) => f !== fn); };
  }

  function drawTune(text, o) {
    const src = normalizeText(text);
    clearCursorState();
    paper.textContent = '';
    visualObj = null; svg = null; barLine = null; dotMark = null; boxLayer = null; markEls = [];
    if (src !== lastText) marks = [];
    lastText = src;
    lastOpts = o;
    stale = paper.hidden;
    textView.textContent = src;
    const tuneIndex = o.tuneIndex || 0;
    const lineOffset = tuneLineOffset(src, tuneIndex);
    if (!src.trim()) { updateSummary(); return { visualObj: null, warnings: [], lineOffset }; }
    const cs = getComputedStyle(paper);
    const pad = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight);
    const res = renderAbc(paper, src, {
      startingTune: tuneIndex,
      add_classes: true,
      scale: o.zoom || opts.zoom || 1,
      staffwidth: staffWidthFor(paper.clientWidth, Number.isFinite(pad) ? pad : 0),
      wrap: { minSpacing: 1.8, maxSpacing: 2.7, preferredMeasuresPerLine: 16 },
      format: scoreFormat(), // titles, tempo and annotations in the UI font instead of abcjs's serif
      selectionColor: selectionColor(),
      ...(o.abcOptions && typeof o.abcOptions === 'object' ? o.abcOptions : {}), // extra abcjs options, e.g. headroom for an overlay
    });
    visualObj = res.tunes[0] || null;
    svg = paper.querySelector('svg');
    if (svg) buildOverlay();
    updateSummary();
    applyMarks();
    return { visualObj, warnings: (visualObj && visualObj.warnings) || [], lineOffset };
  }

  function buildOverlay() {
    boxLayer = svgEl('g', 'nt-boxes');
    svg.insertBefore(boxLayer, svg.firstChild);
    const g = svgEl('g', 'nt-overlay');
    barLine = svgEl('line', 'nt-cursor-bar');
    dotMark = svgEl('circle', 'nt-cursor-dot');
    dotMark.setAttribute('r', '4.5');
    g.append(barLine, dotMark);
    // Appended last so it paints above the music; CSS gives it pointer-events: none so clicks reach the notes.
    svg.appendChild(g);
    applyCursorTypeClass();
  }

  /* ---- Range highlights ------------------------------------------------------------------------ */

  function clearMarkEls() {
    for (const { el, cls } of markEls) el.classList.remove('nt-hl', cls);
    markEls = [];
    if (boxLayer) boxLayer.replaceChildren();
  }

  function applyMarks() {
    clearMarkEls();
    if (!visualObj || !svg) return;
    for (const m of marks) {
      const cls = 'nt-hl--' + m.kind;
      for (const grp of rangeElements(visualObj, m.start, m.end)) {
        for (const el of grp.els) { el.classList.add('nt-hl', cls); markEls.push({ el, cls }); }
        // A dashed outline (not only a colour change) marks the range, so the mark does not rely on colour.
        const box = unionBox(grp.els.map((el) => { try { return el.getBBox(); } catch { return null; } }));
        if (box && boxLayer) {
          const r = svgEl('rect', 'nt-box nt-box--' + m.kind);
          r.setAttribute('x', box.x - 3); r.setAttribute('y', box.y - 3);
          r.setAttribute('width', box.width + 6); r.setAttribute('height', box.height + 6);
          r.setAttribute('rx', 3);
          boxLayer.appendChild(r);
        }
      }
    }
  }

  /**
   * Mark every drawn element overlapping the character range `[startChar, endChar)` of the rendered text, in all
   * voices and systems. Calls add up, so two failing bars can be shown at once.
   * @param {number} startChar
   * @param {number} endChar exclusive
   * @param {'error'|'warn'|'info'|'select'} [kind='error']
   */
  function highlightRange(startChar, endChar, kind = 'error') {
    if (!alive || !(endChar > startChar)) return;
    const k = KINDS.includes(kind) ? kind : 'error';
    if (marks.some((m) => m.start === startChar && m.end === endChar && m.kind === k)) return; // already shown
    marks.push({ start: startChar, end: endChar, kind: k });
    applyMarks();
  }

  /**
   * Remove range highlights.
   * @param {string} [kind] only this kind; all kinds when omitted
   */
  function clearHighlights(kind) {
    marks = kind ? marks.filter((m) => m.kind !== kind) : [];
    applyMarks();
  }

  /* ---- Timing index ---------------------------------------------------------------------------- */

  /**
   * Receive the timing events of the current tune (call after every render / tempo change).
   * @param {object[]} noteTimings
   */
  function setTimings(noteTimings) {
    timings = groupTimings(noteTimings);
    barCache = new WeakMap();
  }

  /** Bar lines that open the measure of a measure-start event: those between the previous event's x and this one. */
  function barsStarting(ev) {
    let cached = barCache.get(ev);
    if (cached) return cached;
    cached = [];
    const sys = timings.byLine.get(ev.line);
    if (sys) {
      const idx = sys.groups.findIndex((g) => g.left === ev.left);
      const prevLeft = idx > 0 ? sys.groups[idx - 1].left : -Infinity;
      for (const bar of barsOfLine(visualObj, ev.line)) {
        if (bar.x > prevLeft && bar.x <= ev.left + 0.5) cached.push(...bar.els);
      }
    }
    barCache.set(ev, cached);
    return cached;
  }

  /* ---- Cursor ---------------------------------------------------------------------------------- */

  function clearHighlight() {
    for (const el of lit) el.classList.remove('nt-cursor-hl');
    lit = [];
  }

  function clearCursorState() { clearHighlight(); currentEvent = null; }

  function applyCursorTypeClass() {
    if (svg) svg.dataset.cursor = cursorType;
  }

  /** @param {'bar'|'dot'|'highlight'} type */
  function setCursorType(type) {
    if (!CURSOR_TYPES.includes(type)) return;
    cursorType = type;
    applyCursorTypeClass();
    if (currentEvent) showEvent(currentEvent, { scroll: false });
  }

  /**
   * Move the cursor to a timing event. `scroll` keeps its system in view (during playback).
   * @param {object} ev
   * @param {{scroll?:boolean}} [o]
   */
  function showEvent(ev, { scroll = false } = {}) {
    if (!svg || !barLine || ev == null || ev.left == null) return;
    currentEvent = ev;
    // Bar cursor / system locator (always positioned; CSS hides it for the other types).
    const x = ev.left - 2;
    barLine.setAttribute('x1', x); barLine.setAttribute('x2', x);
    barLine.setAttribute('y1', ev.top); barLine.setAttribute('y2', ev.top + ev.height);
    dotMark.setAttribute('cx', ev.left + 1);
    dotMark.setAttribute('cy', ev.top + ev.height + 7);

    clearHighlight();
    if (cursorType === 'highlight') {
      const add = (el) => { if (el && el.classList) { el.classList.add('nt-cursor-hl'); lit.push(el); } };
      for (const voiceEls of ev.elements || []) for (const el of voiceEls || []) add(el);
      if (ev.measureStart) barsStarting(ev).forEach(add);
    }
    if (scroll) scrollIntoView();
  }

  function hideCursor() {
    clearHighlight();
    currentEvent = null;
    if (barLine) { barLine.removeAttribute('x1'); barLine.removeAttribute('x2'); }
    if (dotMark) dotMark.removeAttribute('cx');
  }

  /** Scroll the notation so the cursor's system is visible (only when it is not). */
  function scrollIntoView() {
    if (!barLine) return;
    const r = barLine.getBoundingClientRect();
    const p = scroller.getBoundingClientRect();
    if (r.height === 0) return;
    const margin = 12;
    if (r.top < p.top + margin || r.bottom > p.bottom - margin) {
      const target = scroller.scrollTop + (r.top - p.top) - Math.min(p.height * 0.2, 120);
      scroller.scrollTo({ top: Math.max(0, target), behavior: scrollBehavior() });
    }
  }

  /* ---- Clicking: point -> time ----------------------------------------------------------------- */

  function toSvgPoint(clientX, clientY) {
    const pt = svg.createSVGPoint();
    pt.x = clientX; pt.y = clientY;
    return pt.matrixTransform(svg.getScreenCTM().inverse());
  }

  /**
   * Find what a click at client (x, y) means: the system under/nearest to the point, then the closest note
   * column or bar line on it.
   * @param {number} clientX
   * @param {number} clientY
   * @param {number} [currentMs=0] of the occurrences of a repeated column, the one closest to this time wins
   * @returns {{ev:object, startChar:number, endChar:number, kind:'bar'|'note', dist:number, x:number, y:number}|null}
   */
  function pick(clientX, clientY, currentMs = 0) {
    if (!svg || !timings.byLine.size) return null;
    const p = toSvgPoint(clientX, clientY);

    // 1. system: the one containing y, else the vertically nearest.
    let best = null; let bestDist = Infinity;
    for (const [line, sys] of timings.byLine) {
      const d = p.y < sys.top ? sys.top - p.y : p.y > sys.top + sys.height ? p.y - (sys.top + sys.height) : 0;
      if (d < bestDist) { bestDist = d; best = line; }
    }
    const sys = timings.byLine.get(best);

    // 2. column: nearest note column, or bar line (which maps to the column after it).
    let target = null; let targetDist = Infinity;
    for (const grp of sys.groups) {
      const cx = grp.left + (grp.width ? Math.min(grp.width, 12) / 2 : 0);
      const d = Math.abs(p.x - cx);
      if (d < targetDist) { targetDist = d; target = { grp }; }
    }
    for (const bar of barsOfLine(visualObj, best)) {
      const d = Math.abs(p.x - bar.x);
      const next = sys.groups.find((g) => g.left >= bar.x - 0.5);
      if (next && d < targetDist) { targetDist = d; target = { grp: next, bar }; }
    }
    if (!target) return null;

    // 3. occurrence closest to the current play position.
    let ev = target.grp.evs[0];
    for (const cand of target.grp.evs) {
      if (Math.abs(cand.milliseconds - currentMs) < Math.abs(ev.milliseconds - currentMs)) ev = cand;
    }
    const src = target.bar || ev;
    return { ev, startChar: src.startChar, endChar: src.endChar, kind: target.bar ? 'bar' : 'note', dist: targetDist, x: p.x, y: p.y };
  }

  on(paper, 'pointerdown', (e) => {
    if (e.button !== 0 || !pickHandlers.length || !svg || !e.target.closest('svg')) return;
    for (const fn of pickHandlers.slice()) fn(e.clientX, e.clientY);
  });

  /**
   * Register fn(clientX, clientY), called when the score is clicked with the primary button.
   * @param {(clientX:number, clientY:number) => void} fn
   * @returns {() => void} unsubscribe
   */
  function onPointerPick(fn) {
    pickHandlers.push(fn);
    return () => { pickHandlers = pickHandlers.filter((f) => f !== fn); };
  }

  /* ---- Editor caret -> notation selection -------------------------------------------------------- */

  /**
   * Select (colour) the notes of a source range, as abcjs does for a text selection.
   * @param {number} startChar
   * @param {number} endChar
   */
  function selectRange(startChar, endChar) {
    if (visualObj && visualObj.engraver && visualObj.engraver.rangeHighlight) visualObj.engraver.rangeHighlight(startChar, endChar);
  }

  /* ---- ABC text view ----------------------------------------------------------------------------- */

  /**
   * Switch between the score and a plain text view of the ABC (for screen readers and for copying).
   * @param {boolean} on
   */
  function showText(on) {
    textView.hidden = !on;
    paper.hidden = !!on;
    if (!on && stale && lastText) render(lastText, lastOpts); // measure and place the boxes now that it is visible
    if (toggle) {
      toggle.setAttribute('aria-pressed', String(!!on));
      toggle.textContent = on ? t('notation.showScore') : t('notation.showText');
    }
  }

  /** Remove every listener and element this view added. The object is unusable afterwards. */
  function destroy() {
    if (!alive) return;
    alive = false;
    cleanups.forEach((fn) => fn());
    cleanups.length = 0;
    pickHandlers = [];
    renderHooks = [];
    marks = []; markEls = []; lit = [];
    visualObj = null; svg = null; barLine = null; dotMark = null; boxLayer = null; currentEvent = null;
    root.replaceChildren();
    root.classList.remove('nt');
  }

  return {
    render, setTimings, setCursorType, showEvent, hideCursor, pick, onPointerPick, selectRange,
    highlightRange, clearHighlights, onRender, showText, destroy,
    get hasTune() { return !!visualObj; },
    get visualObj() { return visualObj; },
    get paper() { return paper; },
  };
}
