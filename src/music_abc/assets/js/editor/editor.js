/** ABC text editor factory: a plain <textarea> with a line-number gutter, Tab support, locked lines, inline
 * markers (underlines in a backdrop behind the transparent textarea, plus gutter marks) and a clickable list of
 * problems. The textarea's value is only written by `setValue` (never on edits) so the native undo stack keeps
 * working. Every instance owns its DOM and listeners; nothing is captured at module level. */
import { t } from '../core/i18n.js';
import { announce, debounce } from '../core/util.js';
import { prescan } from '../validators/prescan.js';
import {
  buildSegments, checkEdit, diffEdit, lineColToOffset, lineSpans, lockedMask, markerRanges, normalizeLocked,
  normalizeText, offsetToLineCol, prescanMarkers, sortMarkers, warningMarkers,
} from './editor-model.js';

let nextId = 1;
const RANK = { info: 1, warn: 2, error: 3 };

/**
 * @typedef {object} EditorOptions
 * @property {string} [value=''] initial text
 * @property {boolean} [readOnly=false]
 * @property {Array<number|{from:number,to:number}>} [lockedLines] 1-based lines the learner cannot change
 * @property {string} [label] accessible name of the text area (default from `editor.label`)
 * @property {boolean} [prescan=true] run the pre-scan after edits and show its issues as markers
 * @property {number} [prescanDelay=250] debounce in ms
 */

/**
 * Create an editor inside `root` (its contents are replaced).
 * @param {HTMLElement} root container owned by the editor until `destroy()`
 * @param {EditorOptions} [opts]
 * @returns {{
 *   getValue: () => string,
 *   setValue: (text:string, o?:{lockedLines?:Array<number|{from:number,to:number}>}) => void,
 *   onChange: (fn:(value:string) => void) => (() => void),
 *   onCaret: (fn:(start:number, end:number) => void) => (() => void),
 *   setMarkers: (source:string, markers:import('./editor-model.js').Marker[]) => void,
 *   setWarnings: (list:string[], lineOffset?:number) => void,
 *   setLockedLines: (spec:Array<number|{from:number,to:number}>) => void,
 *   getLockedLines: () => number[],
 *   setReadOnly: (on:boolean) => void,
 *   jumpTo: (line:number, col?:number) => void,
 *   select: (start:number, end:number, focus?:boolean) => void,
 *   insertText: (text:string) => void,
 *   focus: () => void,
 *   readonly hasFocus: boolean,
 *   readonly selection: [number, number],
 *   readonly textarea: HTMLTextAreaElement,
 *   destroy: () => void
 * }}
 *   Events: `onChange` fires after every user edit (also `insertText`), not after `setValue`; `onCaret` fires on
 *   key up, click and focus. Both return an unsubscribe function. Markers are positions in the text as it was
 *   when they were set, so any edit clears them (the pre-scan then adds its own again); callers set theirs
 *   again after their own re-render. Sources: `setWarnings` owns 'abcjs', the pre-scan owns 'prescan'.
 */
export function createEditor(root, opts = {}) {
  let alive = true;
  const id = nextId++;
  const cleanups = [];
  const on = (target, type, fn, o) => {
    target.addEventListener(type, fn, o);
    cleanups.push(() => target.removeEventListener(type, fn, o));
  };

  /* ---- DOM ------------------------------------------------------------------------------------ */
  root.replaceChildren();
  root.classList.add('ed');
  const body = document.createElement('div');
  body.className = 'ed-body';
  const gutter = document.createElement('div');
  gutter.className = 'ed-gutter';
  gutter.setAttribute('aria-hidden', 'true');
  const gutterInner = document.createElement('div');
  gutterInner.className = 'ed-gutter-inner';
  gutter.appendChild(gutterInner);
  const field = document.createElement('div');
  field.className = 'ed-field';
  const backdrop = document.createElement('pre');
  backdrop.className = 'ed-backdrop';
  backdrop.setAttribute('aria-hidden', 'true');
  const ta = document.createElement('textarea');
  ta.className = 'ed-input';
  ta.spellcheck = false;
  ta.wrap = 'off';
  ta.autocapitalize = 'off';
  ta.setAttribute('autocomplete', 'off');
  ta.setAttribute('aria-label', opts.label || t('editor.label'));
  const hint = document.createElement('span');
  hint.className = 'sr-only';
  hint.id = `ed-hint-${id}`;
  hint.textContent = t('editor.tabHint');
  field.append(backdrop, ta, hint);
  body.append(gutter, field);
  const problems = document.createElement('div');
  problems.className = 'ed-problems';
  problems.hidden = true;
  const problemsTitle = document.createElement('div');
  problemsTitle.className = 'ed-problems-title';
  problemsTitle.id = `ed-problems-${id}`;
  const problemsList = document.createElement('ul');
  problemsList.className = 'ed-problems-list';
  problemsList.setAttribute('aria-labelledby', problemsTitle.id);
  problems.append(problemsTitle, problemsList);
  root.append(body, problems);

  /* ---- State ---------------------------------------------------------------------------------- */
  const changeFns = [];
  const caretFns = [];
  const markers = new Map(); // source -> Marker[]
  let locked = [];
  let lastValue = '';
  let preSel = [0, 0];
  let lines = 1;

  ta.readOnly = !!opts.readOnly;
  ta.value = normalizeText(opts.value || '');
  lastValue = ta.value;
  locked = normalizeLocked(opts.lockedLines, lineSpans(ta.value).length);

  const allMarkers = () => sortMarkers([...markers.values()].flat());

  /* ---- Painting: gutter, backdrop, problem list -------------------------------------------------- */

  function paintGutter() {
    const spans = lineSpans(ta.value);
    const n = spans.length;
    if (n !== lines || gutterInner.childElementCount !== n) {
      lines = n;
      const frag = document.createDocumentFragment();
      for (let i = 1; i <= n; i++) {
        const d = document.createElement('div');
        d.textContent = String(i);
        frag.appendChild(d);
      }
      gutterInner.replaceChildren(frag);
      gutter.style.setProperty('--ed-digits', String(Math.max(2, String(n).length)));
    }
    const mask = lockedMask(n, locked);
    const worst = new Array(n).fill(0);
    const titles = new Array(n).fill('');
    for (const m of allMarkers()) {
      if (!Number.isInteger(m.line) || m.line < 1 || m.line > n) continue;
      worst[m.line - 1] = Math.max(worst[m.line - 1], RANK[m.severity] || 0);
      titles[m.line - 1] += (titles[m.line - 1] ? '\n' : '') + m.message;
    }
    const names = ['', 'info', 'warn', 'error'];
    for (let i = 0; i < n; i++) {
      const d = gutterInner.children[i];
      d.className = 'ed-ln' + (mask[i] ? ' ed-ln--locked' : '') + (worst[i] ? ' ed-ln--' + names[worst[i]] : '');
      const title = (mask[i] ? t('editor.lockedLine') + (titles[i] ? '\n' : '') : '') + titles[i];
      if (title) d.title = title; else d.removeAttribute('title');
    }
  }

  function paintBackdrop() {
    const text = ta.value;
    const spans = lineSpans(text);
    const ranges = markerRanges(text, allMarkers()).map((r) => ({ start: r.start, end: r.end, cls: 'ed-mark ed-mark--' + r.severity }));
    for (const l of locked) {
      const sp = spans[l - 1];
      if (sp) ranges.push({ start: sp.start, end: sp.next, cls: 'ed-locked' });
    }
    if (!ranges.length) { backdrop.replaceChildren(); return; }
    const frag = document.createDocumentFragment();
    for (const seg of buildSegments(text, ranges)) {
      if (!seg.cls.length) { frag.appendChild(document.createTextNode(seg.text)); continue; }
      const s = document.createElement('span');
      s.className = seg.cls.join(' ');
      s.textContent = seg.text;
      frag.appendChild(s);
    }
    frag.appendChild(document.createTextNode('\n'));
    backdrop.replaceChildren(frag);
    syncScroll();
  }

  function paintProblems() {
    const list = allMarkers();
    problemsList.replaceChildren();
    problems.hidden = list.length === 0;
    problemsTitle.textContent = t(list.length === 1 ? 'editor.problemsOne' : 'editor.problemsMany', { count: list.length });
    for (const m of list) {
      const li = document.createElement('li');
      li.className = 'ed-problem ed-problem--' + m.severity;
      if (Number.isInteger(m.line)) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'ed-problem-go';
        b.textContent = m.message;
        b.title = t('editor.goToLine', { line: m.line });
        b.addEventListener('click', () => jumpTo(m.line, m.col || 1)); // dies with the list (rebuilt or removed)
        li.appendChild(b);
      } else {
        li.textContent = m.message;
      }
      problemsList.appendChild(li);
    }
    if (list.some((m) => m.severity === 'error')) ta.setAttribute('aria-invalid', 'true'); else ta.removeAttribute('aria-invalid');
    ta.setAttribute('aria-describedby', list.length ? `${hint.id} ${problemsTitle.id}` : hint.id);
  }

  function paintAll() { paintGutter(); paintBackdrop(); paintProblems(); }

  function syncScroll() {
    gutter.scrollTop = ta.scrollTop;
    backdrop.scrollTop = ta.scrollTop;
    backdrop.scrollLeft = ta.scrollLeft;
  }

  /* ---- Pre-scan markers ------------------------------------------------------------------------ */

  function runPrescan() {
    if (!alive || opts.prescan === false) return;
    markers.set('prescan', prescanMarkers(prescan(ta.value).issues, t));
    paintAll();
  }
  const prescanSoon = debounce(runPrescan, opts.prescanDelay ?? 250);
  cleanups.push(() => prescanSoon.cancel());

  /* ---- Locked lines and edits -------------------------------------------------------------------- */

  function refuse() {
    announce(t('editor.lockedRefused'));
  }

  /** Whether replacing `[a, b)` by `s` is allowed (announces a refusal). */
  function allowed(a, b, s) {
    if (!locked.length) return true;
    const ok = checkEdit(ta.value, { start: a, end: b, insert: normalizeText(s) }, locked).ok;
    if (!ok) refuse();
    return ok;
  }

  /** The edit a `beforeinput` event stands for, or null when it cannot be predicted (checked after the fact). */
  function predictEdit(e) {
    const v = ta.value;
    const [a, b] = [ta.selectionStart, ta.selectionEnd];
    switch (e.inputType) {
      case 'insertText': return { a, b, s: e.data ?? '' };
      case 'insertLineBreak': case 'insertParagraph': return { a, b, s: '\n' };
      case 'insertFromPaste': case 'insertFromDrop': {
        const s = e.data ?? (e.dataTransfer && e.dataTransfer.getData('text/plain'));
        return typeof s === 'string' ? { a, b, s } : null;
      }
      case 'deleteByCut': return { a, b, s: '' };
      case 'deleteContentBackward':
        if (a !== b) return { a, b, s: '' };
        return a === 0 ? null : { a: a - (v[a - 1] === '\n' && v[a - 2] === '\r' ? 2 : 1), b, s: '' };
      case 'deleteContentForward':
        if (a !== b) return { a, b, s: '' };
        return b >= v.length ? null : { a, b: b + (v[b] === '\r' && v[b + 1] === '\n' ? 2 : 1), s: '' };
      default: return null;
    }
  }

  on(ta, 'beforeinput', (e) => {
    preSel = [ta.selectionStart, ta.selectionEnd];
    if (!locked.length || e.isComposing) return;
    const edit = predictEdit(e);
    if (edit && !allowed(edit.a, edit.b, edit.s)) e.preventDefault();
  });

  function emit() { for (const fn of changeFns.slice()) fn(ta.value); }

  on(ta, 'input', () => {
    const prev = lastValue;
    const next = ta.value;
    if (locked.length) {
      const res = checkEdit(prev, diffEdit(prev, next), locked);
      if (!res.ok) { // an edit that could not be predicted (undo, word delete, IME): put the old text back
        ta.value = prev;
        ta.setSelectionRange(Math.min(preSel[0], prev.length), Math.min(preSel[1], prev.length));
        refuse();
        return;
      }
      locked = res.locked;
    }
    lastValue = next;
    markers.clear(); // positions are stale now
    paintAll();
    prescanSoon();
    emit();
  });
  on(ta, 'scroll', syncScroll);
  for (const type of ['keyup', 'click', 'focus']) {
    on(ta, type, () => { for (const fn of caretFns.slice()) fn(ta.selectionStart, ta.selectionEnd); });
  }
  // Keyboard trap escape (WCAG 2.1.2): Tab indents by default; Esc lets the next Tab move focus, Ctrl+M toggles
  // that mode (like VS Code). The mode ends at the next non-Tab key or when focus leaves.
  let tabMovesFocus = false;
  const setTabMode = (on) => {
    if (on === tabMovesFocus) return;
    tabMovesFocus = on;
    announce(t(on ? 'editor.tabMovesFocus' : 'editor.tabIndents'));
  };
  on(ta, 'blur', () => { tabMovesFocus = false; });
  on(ta, 'keydown', (e) => {
    if (e.key === 'Escape' && !e.ctrlKey && !e.altKey && !e.metaKey) { setTabMode(true); return; }
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'm') {
      e.preventDefault();
      setTabMode(!tabMovesFocus);
      return;
    }
    if (e.key === 'Tab') {
      if (tabMovesFocus || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey || ta.readOnly) return; // default: focus moves
      e.preventDefault();
      insertText('\t'); // execCommand keeps it in the undo stack
      return;
    }
    if (tabMovesFocus && !['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) tabMovesFocus = false; // quietly back to indenting
  });

  /**
   * Insert text at the caret (replacing the selection) as a user edit, keeping native undo where possible.
   * @param {string} text
   */
  function insertText(text) {
    if (!alive || ta.readOnly) return;
    if (!allowed(ta.selectionStart, ta.selectionEnd, text)) return;
    if (!document.execCommand('insertText', false, text)) { // fires "input" itself when it works
      ta.setRangeText(text, ta.selectionStart, ta.selectionEnd, 'end');
      ta.dispatchEvent(new Event('input'));
    }
  }

  /* ---- Problems, markers ------------------------------------------------------------------------ */

  /**
   * Show abcjs warnings: a clickable list plus underlines and gutter marks. Replaces the previous 'abcjs' markers.
   * @param {string[]} list raw `tune.warnings` strings
   * @param {number} [lineOffset=0] added to the warning lines (`tuneLineOffset` of the text that was rendered)
   */
  function setWarnings(list, lineOffset = 0) {
    setMarkers('abcjs', warningMarkers(list, lineOffset, t));
  }

  /**
   * Replace the markers of one source.
   * @param {string} source
   * @param {import('./editor-model.js').Marker[]} list an empty list removes the source
   */
  function setMarkers(source, list) {
    if (!alive) return;
    if (list && list.length) markers.set(source, list); else markers.delete(source);
    paintAll();
  }

  /**
   * Put the caret at line:col (1-based) and scroll it into view.
   * @param {number} line
   * @param {number} [col=1]
   */
  function jumpTo(line, col = 1) {
    const pos = lineColToOffset(ta.value, line, col);
    select(pos, pos, true);
  }

  /**
   * Select a character range; optionally focus and scroll it into view.
   * @param {number} start
   * @param {number} end
   * @param {boolean} [focus=false]
   */
  function select(start, end, focus = false) {
    if (focus) ta.focus();
    ta.setSelectionRange(start, end);
    // The textarea has no scrollIntoView for ranges: scroll vertically so the line is visible.
    const lh = parseFloat(getComputedStyle(ta).lineHeight) || 18;
    const top = (offsetToLineCol(ta.value, start).line - 1) * lh;
    if (top < ta.scrollTop || top > ta.scrollTop + ta.clientHeight - lh * 2) {
      ta.scrollTop = Math.max(0, top - ta.clientHeight / 3);
    }
    syncScroll();
  }

  /**
   * Replace the whole text (document load): resets the undo history, clears markers, and sets the locked lines
   * (those of the options when `lockedLines` is not given).
   * @param {string} text
   * @param {{lockedLines?: Array<number|{from:number,to:number}>}} [o]
   */
  function setValue(text, o = {}) {
    if (!alive) return;
    ta.value = normalizeText(text);
    lastValue = ta.value;
    ta.scrollTop = 0;
    ta.setSelectionRange(0, 0);
    if (o.lockedLines) locked = normalizeLocked(o.lockedLines, lineSpans(ta.value).length);
    markers.clear();
    paintAll();
    runPrescan();
  }

  /**
   * Replace the locked lines.
   * @param {Array<number|{from:number,to:number}>} spec 1-based lines or `{from, to}` ranges
   */
  function setLockedLines(spec) {
    locked = normalizeLocked(spec, lineSpans(ta.value).length);
    paintAll();
  }

  /** @param {boolean} on */
  function setReadOnly(on) { ta.readOnly = !!on; root.classList.toggle('ed--readonly', !!on); }

  /** Remove every listener, timer and element this editor added. The object is unusable afterwards. */
  function destroy() {
    if (!alive) return;
    alive = false;
    cleanups.forEach((fn) => fn());
    cleanups.length = 0;
    changeFns.length = 0;
    caretFns.length = 0;
    markers.clear();
    root.replaceChildren();
    root.classList.remove('ed', 'ed--readonly');
  }

  setReadOnly(!!opts.readOnly);
  paintAll();
  runPrescan();

  return {
    getValue: () => ta.value,
    setValue,
    onChange(fn) { changeFns.push(fn); return () => { const i = changeFns.indexOf(fn); if (i >= 0) changeFns.splice(i, 1); }; },
    onCaret(fn) { caretFns.push(fn); return () => { const i = caretFns.indexOf(fn); if (i >= 0) caretFns.splice(i, 1); }; },
    setMarkers, setWarnings, setLockedLines,
    getLockedLines: () => locked.slice(),
    setReadOnly, jumpTo, select, insertText,
    focus: () => ta.focus(),
    get hasFocus() { return document.activeElement === ta; },
    get selection() { return [ta.selectionStart, ta.selectionEnd]; },
    get textarea() { return ta; },
    destroy,
  };
}
