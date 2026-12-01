// Accessor and thin wrappers around the vendored abcjs (6.7.2). The abcjs instance is injected, so Node tests
// and the browser share the same code: the browser calls `setAbcjs(window.ABCJS)` once at boot, tests pass
// `{abcjs}` explicitly or call `setAbcjs(loadAbcjs())`.
//
// Only `renderAbc` touches the DOM (through abcjs, on the element it is given). `getAbcjs` is the only place
// that looks at a global, as a last resort when nothing was injected.

let injected = null;

/**
 * Inject the abcjs module (or `null` to clear it).
 * @param {object|null} instance the ABCJS API object (`parseOnly`, `renderAbc`, `synth`, ...)
 * @returns {void}
 */
export function setAbcjs(instance) {
  injected = instance || null;
}

/**
 * The injected abcjs, else a global `ABCJS` (browser script tag).
 * @returns {object}
 * @throws {Error} when no abcjs is available
 */
export function getAbcjs() {
  if (injected) return injected;
  const g = typeof globalThis !== 'undefined' ? globalThis.ABCJS : undefined;
  if (g && typeof g.parseOnly === 'function') return g;
  throw new Error('abcjs is not available: call setAbcjs(ABCJS) first');
}

function decodeEntities(s) {
  return s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
}

/** Strip HTML tags (abcjs wraps the culprit character in a span) and decode the few entities it escapes. */
function stripTags(s) {
  return decodeEntities(String(s).replace(/<[^>]*>/g, ''));
}

/**
 * Turn one abcjs warning string into a plain object. abcjs formats warnings as
 * `Music Line:<line>:<col>: <message>:  <context with a <span> around the culprit>`, where `<line>` counts from
 * the first line of the tune (the `X:` line) and `<col>` is 1-based.
 * @param {string} raw the warning text from `tune.warnings`
 * @param {number} [startLine=1] line, in the text that was parsed, of the tune's first line
 * @returns {{line:number, col:number, message:string, context:string, raw:string}} `line` is 1-based in the
 *   parsed text (`startLine` already added); an unrecognised format gives `line = startLine`, `col = 1`.
 */
export function normalizeWarning(raw, startLine = 1) {
  const m = /^Music Line:(\d+):(\d+): ([\s\S]*?):  ([\s\S]*)$/.exec(String(raw));
  if (!m) return { line: startLine, col: 1, message: stripTags(raw).trim(), context: '', raw: String(raw) };
  return {
    line: startLine + Number(m[1]) - 1,
    col: Number(m[2]),
    message: stripTags(m[3]).trim(),
    context: stripTags(m[4]),
    raw: String(raw),
  };
}

function xLines(text) {
  const out = [];
  const lines = text.split(/\r\n|\r|\n/);
  for (let i = 0; i < lines.length; i++) if (lines[i].startsWith('X:')) out.push(i + 1);
  return out;
}

function annotate(tunes, text, first = 0) {
  const starts = xLines(text);
  return tunes.map((tune, i) => {
    const index = first + i;
    const startLine = starts.length ? starts[Math.min(index, starts.length - 1)] : 1;
    const warnings = (tune.warnings || []).map((w) => ({ ...normalizeWarning(w, startLine), tune: index }));
    return { index, startLine, tune, warnings };
  });
}

/**
 * Parse ABC text without rendering. Never throws on bad ABC (abcjs reports problems as warnings).
 * @param {string} text ABC text, one tune or a whole file
 * @param {{abcjs?: object}} [opts] `abcjs` overrides the injected instance
 * @returns {Array<{index:number, startLine:number, tune:object,
 *   warnings:Array<{line:number,col:number,message:string,context:string,raw:string,tune:number}>}>}
 *   one entry per abcjs tune; `tune` is the abcjs object, `warnings` are normalized with per-tune line offset
 *   (`startLine` of the tune added, so `line` is 1-based in `text`)
 */
export function parseAbc(text, opts = {}) {
  const abcjs = opts.abcjs || getAbcjs();
  const src = typeof text === 'string' ? text : '';
  return annotate(abcjs.parseOnly(src) || [], src);
}

/**
 * Render ABC into a DOM element through abcjs (the only function in this module that touches the DOM).
 * @param {Element|string} target element or element id/selector accepted by `abcjs.renderAbc`
 * @param {string} text ABC text
 * @param {object} [opts] abcjs `renderAbc` options, plus `abcjs` to override the injected instance
 * @returns {{tunes:object[], warnings:Array<{line:number,col:number,message:string,context:string,raw:string,tune:number}>}}
 *   the abcjs visual objects and the normalized warnings of all tunes
 */
export function renderAbc(target, text, opts = {}) {
  const { abcjs: override, ...abcOpts } = opts;
  const abcjs = override || getAbcjs();
  const src = typeof text === 'string' ? text : '';
  const tunes = abcjs.renderAbc(target, src, abcOpts) || [];
  // With `startingTune` abcjs returns only that tune, so its index in the text is not 0.
  const annotated = annotate(tunes, src, Number(abcOpts.startingTune) || 0);
  return { tunes, warnings: annotated.flatMap((a) => a.warnings) };
}
