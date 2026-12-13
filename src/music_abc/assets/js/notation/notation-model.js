// Pure helpers of the notation view: no DOM access, no globals. They only read plain data (abcjs timing events,
// the abcjs visual object's `engraver.staffgroups` structure), so Node tests can feed them fakes or parse results.

/**
 * Staff width to request from abcjs. abcjs adds 15 px of padding on each side, and the value is in output
 * pixels, i.e. it already includes the zoom.
 * @param {number} clientWidth width of the paper element
 * @param {number} [padding=0] horizontal padding of the paper element (left plus right)
 * @returns {number}
 */
export function staffWidthFor(clientWidth, padding = 0) {
  return Math.max(280, Math.floor((clientWidth || 0) - (padding || 0)) - 30);
}

/**
 * Index the timing events of one tune for the cursor and for click-to-seek.
 * @param {Array<object>} noteTimings abcjs timing events (`TimingCallbacks.noteTimings`)
 * @returns {{events: object[], groups: Map<string, {line:number, left:number, width:number, evs:object[]}>,
 *   byLine: Map<number, {top:number, height:number, groups:object[]}>}} `events` keeps only events that have a
 *   position; `groups` joins events at the same x of a system (repeats give several per column); `byLine` lists
 *   the groups of each system sorted from left to right
 */
export function groupTimings(noteTimings) {
  const events = (noteTimings || []).filter((e) => e && e.type === 'event' && e.left != null && e.line != null);
  const groups = new Map();
  const byLine = new Map();
  for (const ev of events) {
    const key = ev.line + '|' + Math.round(ev.left * 2) / 2;
    let grp = groups.get(key);
    if (!grp) {
      grp = { line: ev.line, left: ev.left, width: ev.width, evs: [] };
      groups.set(key, grp);
      let sys = byLine.get(ev.line);
      if (!sys) { sys = { top: ev.top, height: ev.height, groups: [] }; byLine.set(ev.line, sys); }
      sys.groups.push(grp);
    }
    grp.evs.push(ev);
  }
  for (const sys of byLine.values()) sys.groups.sort((a, b) => a.left - b.left);
  return { events, groups, byLine };
}

/**
 * Bar line elements of one system, from `engraver.staffgroups[line].voices[].children[]`.
 * @param {object|null} visualObj abcjs visual object after a DOM render
 * @param {number} line system index
 * @returns {Array<{x:number, els:Element[], startChar:number, endChar:number}>}
 */
export function barsOfLine(visualObj, line) {
  const out = [];
  const sg = visualObj && visualObj.engraver && visualObj.engraver.staffgroups && visualObj.engraver.staffgroups[line];
  if (!sg) return out;
  for (const voice of sg.voices || []) {
    for (const child of voice.children || []) {
      if (child.type === 'bar' && child.elemset && child.elemset.length) {
        out.push({ x: child.x, els: child.elemset, startChar: child.abcelem.startChar, endChar: child.abcelem.endChar });
      }
    }
  }
  return out;
}

/**
 * The drawn elements (notes, rests, bar lines) whose source characters overlap `[startChar, endChar)`, grouped
 * by system, in every voice. Generalizes the bar walk of the cursor: a failing bar is "the elements between its
 * first and last character". Elements without a source position (clefs, key and meter signatures) are skipped.
 * @param {object|null} visualObj abcjs visual object after a DOM render (`engraver.staffgroups`)
 * @param {number} startChar offset in the text that was rendered
 * @param {number} endChar exclusive; an empty or inverted range matches nothing
 * @returns {Array<{line:number, els:Element[]}>} only systems with at least one element, in system order
 */
export function rangeElements(visualObj, startChar, endChar) {
  const out = [];
  const groups = visualObj && visualObj.engraver && visualObj.engraver.staffgroups;
  if (!groups || !(endChar > startChar)) return out;
  groups.forEach((sg, line) => {
    const els = [];
    for (const voice of (sg && sg.voices) || []) {
      for (const child of voice.children || []) {
        const ae = child.abcelem;
        if (!ae || !(ae.startChar >= 0) || !(ae.endChar > ae.startChar) || !child.elemset) continue;
        if (ae.startChar < endChar && ae.endChar > startChar) for (const el of child.elemset) if (el && !els.includes(el)) els.push(el);
      }
    }
    if (els.length) out.push({ line, els });
  });
  return out;
}

/**
 * Plain facts about a parsed tune for the accessible description of the score.
 * @param {object|null} tune abcjs visual object (works without a DOM render)
 * @param {(key:string) => string} [t] string lookup for the words "sharp" and "flat" (keys `notation.keySharp`, `notation.keyFlat`); defaults to English
 * @returns {{title:string, key:string, meter:string, staves:number}} empty strings / 0 when unknown
 */
export function summaryParts(tune, t = (k) => ({ 'notation.keySharp': 'sharp', 'notation.keyFlat': 'flat' })[k]) {
  const out = { title: '', key: '', meter: '', staves: 0 };
  if (!tune) return out;
  const title = tune.metaText && tune.metaText.title;
  out.title = typeof title === 'string' ? title.trim() : '';
  try {
    const key = tune.getKeySignature && tune.getKeySignature();
    if (key && key.root) out.key = [key.root, (key.acc === 'sharp' || key.acc === '#') ? t('notation.keySharp') : (key.acc === 'flat' || key.acc === 'b') ? t('notation.keyFlat') : '', key.mode || ''].filter(Boolean).join(' ');
    const meter = tune.getMeterFraction && tune.getMeterFraction();
    if (meter && meter.num && meter.den) out.meter = `${meter.num}/${meter.den}`;
  } catch { /* partial tunes: leave the field empty */ }
  const first = (tune.lines || []).find((l) => l && l.staff);
  out.staves = first ? first.staff.length : 0;
  return out;
}

/**
 * Union of rectangles.
 * @param {Array<{x:number, y:number, width:number, height:number}>} boxes
 * @returns {{x:number, y:number, width:number, height:number}|null} null for an empty list
 */
export function unionBox(boxes) {
  let x1 = Infinity; let y1 = Infinity; let x2 = -Infinity; let y2 = -Infinity;
  for (const b of boxes) {
    if (!b || !(b.width >= 0) || !(b.height >= 0)) continue;
    x1 = Math.min(x1, b.x); y1 = Math.min(y1, b.y);
    x2 = Math.max(x2, b.x + b.width); y2 = Math.max(y2, b.y + b.height);
  }
  return x1 === Infinity ? null : { x: x1, y: y1, width: x2 - x1, height: y2 - y1 };
}

/** The UI font (with fallbacks) for the words abcjs draws (title, tempo, annotations, chord symbols ...). abcjs's own default is a serif
 * (Times) and Helvetica; the music symbols are not text and stay as they are. */
export const SCORE_FONT_FACE = '"Plus Jakarta Sans", "Segoe UI", sans-serif';
/** abcjs `%%xxxfont` options with abcjs's default size and style, so only the face changes. */
const SCORE_FONT_SIZES = {
  titlefont: '20', subtitlefont: '16', composerfont: '14 italic', tempofont: '15 bold', annotationfont: '12', gchordfont: '12',
  partsfont: '15', textfont: '16', wordsfont: '16', vocalfont: '13 bold', historyfont: '16', infofont: '14 italic',
  measurefont: '14 italic', repeatfont: '13', voicefont: '13 bold', headerfont: '12', footerfont: '12',
};
/** @returns {Record<string,string>} the `format` render parameter of abcjs: every text font set to the UI font */
export function scoreFormat() {
  return Object.fromEntries(Object.entries(SCORE_FONT_SIZES).map(([k, v]) => [k, `${SCORE_FONT_FACE} ${v}`]));
}
