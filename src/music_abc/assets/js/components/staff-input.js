/** Staff input: an empty (or growing) staff that the learner puts notes on, by clicking or tapping, or with the keyboard.
 * It owns a `notation` view and draws an SVG overlay on the abcjs svg through the notation's `onRender` hook.
 *
 * Model: a list of placed notes `{pos, acc, dur}` (staff position, explicit accidental or null for "as the key says", note value),
 * appended left to right. Every change renders the ABC again (`toAbc`), so what is drawn is what the ABC says.
 *
 * Geometry is never assumed: the staff lines are read from the rendered svg (`g.abcjs-staff` has five paths) every time the pointer
 * moves or is pressed, converted to svg units through the svg's own screen matrix. So zoom (the notation's `scale`), width changes,
 * page scroll and a wrapped score (several staves) all stay correct, and the overlay is rebuilt after each render because abcjs
 * replaces the svg. The pure part (position <-> pitch, ABC spelling) is `validators/staff.js`.
 *
 * Keyboard (on the focusable stage): Up/Down move the cursor one line or space, PageUp/PageDown an octave, Enter or Space places the
 * note, Delete or Backspace removes the last note, `#` `b` `n` `k` choose sharp, flat, natural or "by the key" for the next note.
 * The cursor note, the pitch and the position (line 2, space 3, ledger line 1 below) are announced. */
import { t } from '../core/i18n.js';
import { h } from '../core/dom.js';
import { onWidthChange } from '../core/util.js';
import { createNotation } from '../notation/notation.js';
import {
  DURATIONS, PALETTE, describePosition, displayName, geometryFromLines, ledgerPositions, moveCursor, nearestStaff, pitchAt, placedNote,
  positionToY, toAbc, yToPosition,
} from '../validators/staff.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const MAX_NOTES = 24;
/** abcjs margins (unscaled px): room for four ledger lines above and below, so the ghost note at the extreme positions is not clipped (abcjs adds the padding to the content height, so the staff still moves down a little when a very high note is placed). */
const HEADROOM = { paddingtop: 30, paddingbottom: 40 };
let seq = 0;

const svgEl = (name, cls) => {
  const el = document.createElementNS(SVG_NS, name);
  if (cls) el.setAttribute('class', cls);
  return el;
};

/**
 * Words for a staff position, for the status line and the announcements.
 * @param {number} pos @returns {string} for example "line 2", "space 3", "ledger line 1 below"
 */
export function positionText(pos) {
  const d = describePosition(pos);
  if (!d) return '';
  const side = d.side ? t(`staffInput.side.${d.side}`) : '';
  if (!d.side) return t(d.kind === 'line' ? 'staffInput.pos.line' : 'staffInput.pos.space', { n: d.n });
  if (d.kind === 'line') return t('staffInput.pos.ledger', { n: d.n, side });
  return d.n === 0 ? t('staffInput.pos.beside', { side }) : t('staffInput.pos.beyond', { n: d.n, side });
}

/**
 * Create the staff input inside `root` (its contents are replaced). abcjs must already be loaded.
 * @param {HTMLElement} root
 * @param {{clef:string, keyInfo?:(object|null), rhythm?:boolean, maxNotes?:number, zoom?:number, announce?:(msg:string)=>void,
 *   onChange?:()=>void, label?:string}} opts `keyInfo` from `keySignature()`; `onChange` after every change made by the learner
 * @returns {{
 *   getPlacements: () => Array<{pos:number, acc:(number|null), dur:object}>,
 *   getNotes: () => object[],
 *   setPlacements: (list:Array<{pos:number, acc?:(number|null), dur?:object}>) => void,
 *   add: (p:{pos:number, acc?:(number|null)}) => boolean,  (announces and calls `onChange`, like a click)
 *   removeLast: () => boolean,
 *   clear: () => void,
 *   markNotes: (states:Array<'ok'|'wrong'|'extra'|string>) => void,
 *   clearMarks: () => void,
 *   setAccidental: (acc:(number|null)) => void,
 *   setDuration: (id:string) => void,
 *   focus: () => void,
 *   readonly abc: string, readonly body: string, readonly cursor: number, readonly notation: object, destroy: () => void
 * }}
 */
export function createStaffInput(root, opts) {
  const clef = opts.clef;
  const zoom = opts.zoom > 0 ? opts.zoom : 1.3; // a little larger than the other scores: the staff is a click target
  const keyInfo = opts.keyInfo || null;
  const max = Number.isInteger(opts.maxNotes) && opts.maxNotes > 0 ? Math.min(opts.maxNotes, 64) : MAX_NOTES;
  const say = typeof opts.announce === 'function' ? opts.announce : () => {};
  const changed = typeof opts.onChange === 'function' ? opts.onChange : () => {};
  if (!pitchAt(clef, 0)) throw new TypeError(`staff input: unknown clef ${JSON.stringify(clef)}`);

  let alive = true;
  /** @type {Array<{pos:number, acc:(number|null), dur:object}>} */
  let placements = [];
  let cursor = 4; // the middle line: a calm place to start for every clef
  let acc = null; // palette choice for the NEXT note (null = as the key says)
  let durId = 'q';
  let spans = [];
  let abc = '';
  let body = '';
  let hook = () => {};
  let overlay = null; // {svg, g, hover, cur, staves:[{lines:SVGElement[], wrapper:Element}]}
  const cleanups = [];
  const on = (target, type, fn, o) => { target.addEventListener(type, fn, o); cleanups.push(() => target.removeEventListener(type, fn, o)); };

  /* ---- DOM ---------------------------------------------------------------------------------------- */
  const id = `si-${++seq}`;
  root.replaceChildren();
  root.classList.add('si');
  const palette = h('div', { cls: 'si-palette', attrs: { role: 'group', 'aria-label': t('staffInput.palette') } });
  const accButtons = new Map();
  for (const p of PALETTE) {
    const b = h('button', { cls: 'btn si-acc', text: t(`staffInput.acc.${p.id}`), attrs: { type: 'button', 'aria-pressed': 'false', 'data-acc': p.id } });
    on(b, 'click', () => { setAccidental(p.acc, true); });
    accButtons.set(p.id, b);
    palette.append(b);
  }
  let durSelect = null;
  if (opts.rhythm) {
    durSelect = /** @type {HTMLSelectElement} */ (h('select', { cls: 'si-dur', attrs: { 'aria-label': t('staffInput.duration') } }));
    for (const d of DURATIONS) durSelect.append(h('option', { text: t(`staffInput.dur.${d.id}`), attrs: { value: d.id } }));
    durSelect.value = durId;
    on(durSelect, 'change', () => { durId = durSelect.value; say(t('staffInput.durationIs', { name: t(`staffInput.dur.${durId}`) })); });
    palette.append(h('label', { cls: 'si-dur-label' }, h('span', { text: t('staffInput.duration') + ' ' }), durSelect));
  }
  const status = h('p', { cls: 'si-status', attrs: { id: `${id}-status` } });
  const score = h('div', { cls: 'si-score' });
  const stage = h('div', {
    cls: 'si-stage',
    attrs: { tabindex: '0', role: 'group', 'aria-label': opts.label || t('staffInput.label', { clef: t(`staffInput.clef.${clef}`) }), 'aria-describedby': `${id}-status`, 'aria-keyshortcuts': 'ArrowUp ArrowDown PageUp PageDown Home End Enter Delete Backspace # b n k' },
  }, score);
  root.append(palette, stage, status);

  const notation = createNotation(score, { textToggle: false, zoom });
  /** Names of the notes in the status line and announcements. */
  const noteOf = (p) => placedNote(clef, keyInfo, p);
  const nameOf = (p) => { const n = noteOf(p); return n ? displayName(n) : ''; };

  /* ---- State -> view --------------------------------------------------------------------------------- */
  function updateStatus() {
    const cur = nameOf({ pos: cursor, acc });
    const notes = placements.map((p) => nameOf(p)).join(' ');
    status.textContent = t('staffInput.status', { cursor: cur, where: positionText(cursor), notes: notes || t('staffInput.none') });
    for (const [pid, b] of accButtons) b.setAttribute('aria-pressed', String(PALETTE.find((p) => p.id === pid).acc === acc));
  }

  function draw() {
    if (!alive) return;
    const res = toAbc(clef, keyInfo, placements.map((p) => noteOf(p)).filter(Boolean));
    abc = res ? res.abc : '';
    body = res ? res.body : '';
    spans = res ? res.spans : [];
    notation.render(abc, { zoom, abcOptions: HEADROOM });
    updateStatus();
  }

  /* ---- Overlay ------------------------------------------------------------------------------------------- */
  function toSvg(clientX, clientY) {
    const svg = overlay && overlay.svg;
    const m = svg && svg.getScreenCTM && svg.getScreenCTM();
    if (!m || !svg.createSVGPoint) return null;
    const pt = svg.createSVGPoint();
    pt.x = clientX; pt.y = clientY;
    const p = pt.matrixTransform(m.inverse());
    return Number.isFinite(p.x) && Number.isFinite(p.y) ? p : null;
  }

  /** The staves of the current svg, measured now (the page may have scrolled or resized since the render). */
  function measureStaves() {
    if (!overlay) return [];
    const out = [];
    for (const s of overlay.staves) {
      const rects = s.lines.map((el) => el.getBoundingClientRect());
      const pts = rects.map((r) => toSvg(r.left, (r.top + r.bottom) / 2));
      if (pts.some((p) => !p)) { out.push(null); continue; }
      const geom = geometryFromLines(pts.map((p) => p.y));
      const left = toSvg(Math.min(...rects.map((r) => r.left)), rects[0].top);
      const right = toSvg(Math.max(...rects.map((r) => r.right)), rects[0].top);
      out.push(geom && left && right ? { ...geom, x0: left.x, x1: right.x, wrapper: s.wrapper } : null);
    }
    return out;
  }

  function discoverStaves(svg) {
    const staves = [];
    for (const g of svg.querySelectorAll('g.abcjs-staff')) {
      const lines = [...g.querySelectorAll('path')];
      if (lines.length === 5) staves.push({ lines, wrapper: g.parentNode });
    }
    return staves;
  }

  /** Draw a note head (and its ledger lines) of a ghost group. */
  function placeGhost(group, pos, x, geom) {
    group.replaceChildren();
    if (pos === null || !geom) return;
    const sp = geom.space;
    for (const p of ledgerPositions(pos)) {
      const y = positionToY(p, geom);
      const l = svgEl('line', 'si-ledger');
      l.setAttribute('x1', x - sp * 1.1); l.setAttribute('x2', x + sp * 1.1); l.setAttribute('y1', y); l.setAttribute('y2', y);
      group.append(l);
    }
    const head = svgEl('ellipse', 'si-head');
    head.setAttribute('cx', x); head.setAttribute('cy', positionToY(pos, geom));
    head.setAttribute('rx', sp * 0.62); head.setAttribute('ry', sp * 0.46);
    group.append(head);
  }

  /** x of the next note: just after the last one on the last staff (or after the clef and key signature when there is none). */
  function nextX(geom) {
    if (!geom || !geom.wrapper) return geom ? geom.x0 + geom.space * 5 : 0;
    let right = -Infinity;
    const take = (sel) => {
      for (const el of geom.wrapper.querySelectorAll(sel)) {
        try { const b = el.getBBox(); right = Math.max(right, b.x + b.width); } catch { /* not rendered */ }
      }
    };
    take('.abcjs-note');
    if (right === -Infinity) take('.abcjs-staff-extra');
    return right === -Infinity ? geom.x0 + geom.space * 5 : right + geom.space * 1.6;
  }

  function drawCursor() {
    if (!overlay) return;
    const staves = measureStaves();
    let last = null;
    for (const s of staves) if (s) last = s;
    placeGhost(overlay.cur, cursor, last ? nextX(last) : 0, last);
  }

  function build({ svg }) {
    overlay = null;
    if (!alive || !svg) return;
    const staves = discoverStaves(svg);
    if (!staves.length) return;
    const g = svgEl('g', 'si-overlay');
    const hit = svgEl('rect', 'si-hit');
    hit.setAttribute('x', '0'); hit.setAttribute('y', '0'); hit.setAttribute('width', '100%'); hit.setAttribute('height', '100%');
    const hover = svgEl('g', 'si-ghost');
    const cur = svgEl('g', 'si-cursor');
    g.append(hit, hover, cur);
    svg.appendChild(g);
    overlay = { svg, g, hover, cur, staves };

    /** Position under the pointer: nearest staff by y, then the nearest line or space. */
    const locate = (e) => {
      const p = toSvg(e.clientX, e.clientY);
      const staves2 = measureStaves();
      const i = p ? nearestStaff(p.y, staves2) : -1;
      const geom = i >= 0 ? staves2[i] : null;
      const pos = p && geom ? yToPosition(p.y, geom) : null;
      return { p, geom, pos };
    };
    hit.addEventListener('pointermove', (e) => {
      const { p, geom, pos } = locate(e);
      placeGhost(hover, pos, p ? p.x : 0, geom);
    });
    hit.addEventListener('pointerleave', () => hover.replaceChildren());
    hit.addEventListener('click', (e) => {
      const { pos } = locate(e);
      stage.focus({ preventScroll: true });
      if (pos === null) return;
      cursor = pos;
      add({ pos, acc }, true);
    });
    drawCursor();
  }
  hook = notation.onRender(build);

  /* ---- Actions ------------------------------------------------------------------------------------------- */
  function setAccidental(value, fromUser) {
    acc = value === 0 || value === 1 || value === -1 ? value : null;
    updateStatus();
    if (fromUser) say(t('staffInput.accidentalIs', { name: t(`staffInput.acc.${PALETTE.find((p) => p.acc === acc).id}`) }));
  }

  /**
   * Add a note at the end.
   * @param {{pos:number, acc?:(number|null)}} p @param {boolean} [fromUser] announce and report the change
   * @returns {boolean} false when the position is invalid or the staff is full
   */
  function add(p, fromUser) {
    if (!alive) return false;
    if (placements.length >= max) { say(t('staffInput.full', { max })); return false; }
    const dur = (DURATIONS.find((d) => d.id === durId) || DURATIONS[2]).dur;
    const entry = { pos: p.pos, acc: p.acc === 0 || p.acc === 1 || p.acc === -1 || p.acc === 2 || p.acc === -2 ? p.acc : null, dur };
    if (!noteOf(entry)) return false;
    placements.push(entry);
    if (fromUser) acc = null; // a sign is for one note
    draw();
    if (fromUser) { say(t('staffInput.placed', { name: nameOf(entry), count: placements.length })); changed(); }
    return true;
  }

  function removeLast() {
    if (!alive || !placements.length) { if (alive) say(t('staffInput.nothingToRemove')); return false; }
    const gone = placements.pop();
    draw();
    say(t('staffInput.removed', { name: nameOf(gone), count: placements.length }));
    changed();
    return true;
  }

  function clear() {
    if (!alive) return;
    placements = [];
    acc = null;
    draw();
  }

  function setPlacements(list) {
    if (!alive) return;
    placements = (Array.isArray(list) ? list : []).slice(0, max).map((p) => ({
      pos: p.pos, acc: p.acc === undefined ? null : p.acc, dur: p.dur || DURATIONS[2].dur,
    })).filter((p) => noteOf(p));
    draw();
  }

  function markNotes(states) {
    notation.clearHighlights();
    (Array.isArray(states) ? states : []).forEach((s, i) => {
      if ((s === 'wrong' || s === 'extra') && spans[i]) notation.highlightRange(spans[i].start, spans[i].end, 'error');
    });
  }

  /* ---- Keyboard ------------------------------------------------------------------------------------------ */
  const ACC_KEYS = { '#': 1, b: -1, n: 0, k: null };
  on(stage, 'keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return; // Ctrl+Enter is the runner's "check"
    const k = e.key;
    const move = (d) => {
      cursor = moveCursor(cursor, d);
      drawCursor();
      updateStatus();
      say(`${nameOf({ pos: cursor, acc })}, ${positionText(cursor)}`);
    };
    if (k === 'ArrowUp') move(1);
    else if (k === 'ArrowDown') move(-1);
    else if (k === 'PageUp') move(7);
    else if (k === 'PageDown') move(-7);
    else if (k === 'Home') move(-100);
    else if (k === 'End') move(100);
    else if (k === 'Enter' || k === ' ') add({ pos: cursor, acc }, true);
    else if (k === 'Delete' || k === 'Backspace') removeLast();
    else if (Object.hasOwn(ACC_KEYS, k)) { setAccidental(ACC_KEYS[k], true); }
    else return;
    e.preventDefault();
  });

  /* ---- Wiring ------------------------------------------------------------------------------------------- */
  const unwatch = onWidthChange(score, () => { if (alive) draw(); }, 150);
  draw();

  return {
    getPlacements: () => placements.map((p) => ({ ...p })),
    getNotes: () => placements.map((p) => noteOf(p)).filter(Boolean),
    setPlacements,
    add: (p) => add(p, true),
    removeLast,
    clear,
    markNotes,
    clearMarks: () => notation.clearHighlights(),
    setAccidental: (a) => setAccidental(a, false),
    setDuration(v) { if (DURATIONS.some((d) => d.id === v)) { durId = v; if (durSelect) durSelect.value = v; } },
    focus: () => stage.focus({ preventScroll: true }),
    get abc() { return abc; },
    get body() { return body; },
    get cursor() { return cursor; },
    get notation() { return notation; },
    destroy() {
      if (!alive) return;
      alive = false;
      unwatch();
      hook();
      cleanups.forEach((fn) => fn());
      notation.destroy();
      overlay = null;
      root.replaceChildren();
      root.classList.remove('si');
    },
  };
}
