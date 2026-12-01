// Grading of the editing exercises `live`, `fill`, `fix` and `write` (app plan 4.5, 5): pure functions that compose the
// check registry, the rubric engine and `compare` per type. The widgets (exercises/types/) stay thin: they collect the
// answer, call a grader and show the result. No DOM, no window; the validator `engine` (`createEngine(abcjs, ...)`) is injected.
//
// Every grader returns the shape the exercise runner shows: `{passed, summary, items?}`, plus extra fields for the widget
// (`marks`, `blanks`, `diff`). All texts are plain text.
//
// Engine settings the content needs: `settings.original` (the starting ABC; `tempo.faster`, `source.changed`) and
// `settings.instruments` (`midi.programs.inBank`). Build it with
// `createEngine(abcjs, {strings, settings: {instruments, original: spec.abc}})`.
//
// Fill rules. A blank is `{accept?:[text], regex?:text, choices?:[text], normalize?:['trim','collapse-space']}`. The learner's
// value is normalised with `normalize` (default: trim only) and compared with the accepted answers, normalised the same way:
// CASE IS NEVER FOLDED (g is not G). `regex` must match the whole normalised value. `fillTemplate` puts the normalised values
// into the template; the content lint uses it too, so the lint parses exactly what the runtime would grade.

import { feedbackForFix, feedbackForBlanks, feedbackForRubric } from './feedback.js';
import { runRubric } from './rubric.js';
import { interpolate } from './messages.js';
import { lineSpans, normalizeLocked } from '../editor/editor-model.js';
import { lineDiff, diffStats } from '../components/diff.js';

const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const say = (strings, key, params = {}) => {
  const tpl = strings && strings[key];
  return typeof tpl === 'string' ? interpolate(tpl, params) : '';
};
const stringsOf = (ctx, opts) => (opts && opts.strings) || (ctx && ctx.strings) || null;
const lf = (s) => String(s ?? '').replace(/\r\n?/g, '\n');

// ---- fill ------------------------------------------------------------------------------------------------

/** Blank marker in a template: `@{b1}`. */
export const BLANK_RE = /@\{([^}]*)\}/g;

/**
 * Normalise a learner's value for one blank.
 * @param {unknown} value
 * @param {{normalize?:string[]}} [blank]
 * @returns {string}
 */
export function normalizeBlank(value, blank) {
  const ops = blank && Array.isArray(blank.normalize) ? blank.normalize : ['trim'];
  let s = String(value ?? '');
  if (ops.includes('collapse-space')) s = s.replace(/\s+/g, ' ');
  if (ops.includes('trim')) s = s.trim();
  return s;
}

/**
 * Put values into a fill template.
 * @param {string} abc template with `@{id}` blanks
 * @param {Record<string, object>} blanks the spec's blank definitions (for normalisation)
 * @param {Record<string, string>} values value per blank id (a missing id gives an empty blank)
 * @returns {string}
 */
export function fillTemplate(abc, blanks, values) {
  return String(abc).replace(BLANK_RE, (_, id) => normalizeBlank(values && values[id], isObj(blanks) ? blanks[id] : undefined));
}

/**
 * 1-based template line of the first occurrence of each blank.
 * @param {string} abc
 * @returns {Record<string, number>}
 */
export function blankLines(abc) {
  const out = {};
  lf(abc).split('\n').forEach((line, i) => { for (const m of line.matchAll(BLANK_RE)) if (!(m[1] in out)) out[m[1]] = i + 1; });
  return out;
}

/**
 * What each blank shows when the solution is revealed: its first accepted answer (a regex-only blank has none).
 * @param {{blanks:Record<string,object>}} spec
 * @returns {Record<string,string>}
 */
export function solutionValues(spec) {
  const out = {};
  for (const [id, b] of Object.entries(isObj(spec.blanks) ? spec.blanks : {})) out[id] = Array.isArray(b.accept) && b.accept.length ? b.accept[0] : '';
  return out;
}

/** Longest normalised value a regex blank is tested against (longer fails; guards against slow patterns). */
export const MAX_BLANK_CHARS = 200;

/**
 * Whether a regex has a nested quantifier such as `(a+)+`, the shape that can backtrack catastrophically.
 * @param {string} source
 * @returns {boolean}
 */
export const hasNestedQuantifier = (source) => /[+*}]\)\s*[+*{]/.test(String(source));

function blankOk(blank, value) {
  const v = normalizeBlank(value, blank);
  if (v === '') return false;
  if (Array.isArray(blank.accept) && blank.accept.some((a) => normalizeBlank(a, blank) === v)) return true;
  if (typeof blank.regex === 'string' && v.length <= MAX_BLANK_CHARS) {
    try { return new RegExp(`^(?:${blank.regex})$`).test(v); } catch { return false; }
  }
  return false;
}

/**
 * Grade a `fill` step.
 * @param {{abc:string, blanks:Record<string,object>}} spec
 * @param {Record<string,string>} values what the learner typed or chose, by blank id
 * @param {{strings?:Record<string,string>}} [opts]
 * @returns {{passed:boolean, summary:string, items:Array<{label:string, ok:boolean, message:string}>,
 *   blanks:Record<string,{id:string, ok:boolean, status:string, message:string, line:number}>}} `items` lists only the blanks still wrong
 */
export function gradeFill(spec, values, opts = {}) {
  const strings = opts.strings || null;
  const lines = blankLines(spec.abc);
  const graded = {};
  for (const [id, b] of Object.entries(isObj(spec.blanks) ? spec.blanks : {})) {
    const value = values && values[id];
    const ok = blankOk(b, value);
    const empty = normalizeBlank(value, b) === '';
    graded[id] = { ok, value: String(value ?? ''), message: ok ? '' : say(strings, empty ? 'exercise.fill.empty' : 'exercise.fill.wrong', { blank: id, line: lines[id] ?? '' }) };
  }
  const fb = feedbackForBlanks(graded, { strings });
  const blanks = {};
  for (const [id, b] of Object.entries(fb.blanks)) blanks[id] = { ...b, line: lines[id] ?? 0 };
  const items = Object.values(blanks).filter((b) => !b.ok).map((b) => ({ label: say(strings, 'exercise.fill.label', { blank: b.id, line: b.line }), ok: false, message: b.message }));
  return { passed: fb.allCorrect, summary: fb.summary, items, blanks };
}

// ---- marks (where to look) --------------------------------------------------------------------------------

/**
 * Turn issue locations into character ranges (bars, from the note model) and line numbers (everything else).
 * @param {{model:{text:string, tunes:object[]}}} ctx analysed text
 * @param {Array<{tune?:number, voice?:string, bar?:number, line?:number}>} locations
 * @returns {{ranges:Array<{start:number, end:number, kind:'error'}>, lines:number[]}} `ranges` for `workbench.highlight`
 *   (offsets refer to the model's text, which has LF line breaks); `lines` are 1-based
 */
export function marksFor(ctx, locations) {
  const ranges = []; const lines = new Set();
  const model = ctx && ctx.model;
  const seen = new Set();
  for (const loc of locations || []) {
    if (!isObj(loc)) continue;
    if (Number.isInteger(loc.bar) && model) {
      for (const t of model.tunes.filter((x) => loc.tune === undefined || x.index === loc.tune)) {
        for (const v of t.voices || []) {
          if (loc.voice !== undefined && v.id !== loc.voice) continue;
          const bar = v.bars.find((b) => b.number === loc.bar);
          if (bar && bar.endChar > bar.startChar && !seen.has(`${bar.startChar}:${bar.endChar}`)) {
            seen.add(`${bar.startChar}:${bar.endChar}`);
            ranges.push({ start: bar.startChar, end: bar.endChar, kind: 'error' });
          }
        }
      }
    }
    if (Number.isInteger(loc.line)) lines.add(loc.line);
  }
  return { ranges, lines: [...lines].sort((a, b) => a - b) };
}

/** `marks` of a grade: ranges, lines, and one message per line (for the editor's gutter and underlines). */
function marksOf(ctx, entries) {
  const m = marksFor(ctx, entries.flatMap((e) => e.issues.map((i) => i.location || {})));
  const messages = {};
  for (const e of entries) for (const i of e.issues) { const l = i.location && i.location.line; if (Number.isInteger(l) && !messages[l]) messages[l] = e.message; }
  return { ranges: m.ranges, lines: m.lines, messages };
}

// ---- fix --------------------------------------------------------------------------------------------------

/** Checks whose failure at a new place counts as a NEW defect. */
const SANITY = Object.freeze(['bars.match', 'voices.aligned', 'voices.barCountEqual']);

/**
 * Sanity issues of `ctx` in excess of the starting text's: per check and voice, the failing issues beyond the number
 * the start had (the last ones are reported). Shared with the lint, which uses it with `ctx` = the start itself.
 * @param {object} engine validator engine
 * @param {object} ctx analysed text
 * @param {string} startText the starting ABC
 * @param {Array<{check:object}>} [defects] content defects: starting issues at a bar a defect already points at are the
 *   defect's, so they do not count as old (else fixing them and breaking another bar would go unnoticed)
 * @returns {object[]} issues
 */
export function newSanityIssues(engine, ctx, startText, defects = []) {
  const group = (c, keep = () => true) => {
    const m = new Map();
    for (const r of engine.check(c, SANITY.map((name) => ({ name }))).results) {
      for (const i of r.issues.filter(keep)) { const k = `${r.name}|${(i.location && i.location.voice) ?? ''}`; if (!m.has(k)) m.set(k, []); m.get(k).push(i); }
    }
    return m;
  };
  const startCtx = engine.analyze(startText);
  const spot = (i) => `${(i.location && i.location.voice) ?? ''}|${i.location && i.location.bar}`;
  const pointedAt = (c) => new Set(engine.check(c, defects.map((d) => d.check)).issues.filter((i) => i.location && Number.isInteger(i.location.bar)).map(spot));
  const listed = pointedAt(startCtx);
  const now = pointedAt(ctx); // a bar a failing defect already points at is reported as that defect, not as new
  const before = group(startCtx, (i) => !listed.has(spot(i)));
  const out = [];
  for (const [k, list] of group(ctx, (i) => !now.has(spot(i)))) out.push(...list.slice((before.get(k) || []).length));
  return out.slice(0, 2);
}

/**
 * Grade a `fix` step. Passes only when ALL of these hold:
 *   1. every defect check passes;
 *   2. there are no abcjs warnings (`parse.noWarnings`) and no pre-scan warning or error;
 *   3. no new defect: no bar-length or voice-alignment problem at a place that was fine in the starting text, and, with
 *      `compareToSolution`, the music equals the solution's (beaming never matters; `ignore: [spelling]` accepts
 *      enharmonic spellings).
 * Defect ids and labels are content's; a hidden open defect shows neither label nor place.
 * @param {object} engine validator engine (see the file header)
 * @param {{abc:string, solution?:string, defects:Array<object>, compareToSolution?:{ignore?:string[]}}} spec
 * @param {string} text the learner's ABC
 * @param {{previouslyFixed?:string[], strings?:Record<string,string>}} [opts]
 * @returns {{passed:boolean, summary:string, items:Array<{label:string, ok:boolean, message:string}>, fixedIds:string[],
 *   newlyFixed:string[], extra:Array<{label:string, message:string}>,
 *   marks:{ranges:object[], lines:number[], messages:Record<number,string>}}} `extra` lists what is wrong besides the
 *   content defects (warnings, new defects); it is also appended to `items`
 */
export function gradeFix(engine, spec, text, opts = {}) {
  const ctx = engine.analyze(text);
  const strings = stringsOf(ctx, opts);
  const fb = feedbackForFix(ctx, spec.defects, { strings, previouslyFixed: opts.previouslyFixed });

  const items = fb.items.map((d) => ({
    label: d.hidden ? say(strings, 'exercise.fix.hiddenLabel') : d.label,
    ok: d.fixed,
    message: d.fixed ? '' : d.messages.slice(0, 2).join(' ') || d.message,
  }));
  const extra = [];
  const addExtra = (key, results, max = 2) => {
    for (const r of results) for (const m of (r.messages || []).slice(0, max)) extra.push({ label: say(strings, key), message: m, issues: r.issues });
  };

  addExtra('exercise.fix.warning', engine.check(ctx, [{ name: 'parse.noWarnings' }, { name: 'parse.noPrescanErrors', severity: 'warn' }]).results.filter((r) => !r.pass), 3);
  // A new defect: a sanity check has more failing issues for a voice than the starting text had (counts, not places,
  // so inserting or deleting a bar above an old problem is not "new"). The issues in excess are the last ones.
  for (const x of newSanityIssues(engine, ctx, spec.abc, spec.defects)) extra.push({ label: say(strings, 'exercise.fix.newProblem'), message: x.message || engine.render(x), issues: [x] });

  if (isObj(spec.compareToSolution) && typeof spec.solution === 'string' && fb.allFixed && !extra.length) {
    const ignore = Array.isArray(spec.compareToSolution.ignore) ? spec.compareToSolution.ignore : [];
    for (const d of engine.compare(ctx, spec.solution, { level: 'pitch', acceptEnharmonic: ignore.includes('spelling'), limit: 3 })) {
      extra.push({ label: say(strings, 'exercise.fix.newProblem'), message: d.message || '', issues: [d] });
    }
  }

  const shown = new Set(items.map((i) => i.message).filter(Boolean));
  for (let k = extra.length - 1; k >= 0; k--) if (shown.has(extra[k].message) || extra.findIndex((e) => e.message === extra[k].message) < k) extra.splice(k, 1);
  const marks = marksOf(ctx, [...fb.items.filter((d) => !d.fixed && !d.hidden).map((d) => ({ issues: d.issues, message: d.message })), ...extra]);
  for (const e of extra) items.push({ label: e.label, ok: false, message: e.message });
  return {
    passed: fb.allFixed && extra.length === 0, summary: fb.summary, items,
    extra: extra.map(({ label, message }) => ({ label, message })),
    fixedIds: fb.items.filter((d) => d.fixed).map((d) => d.id), newlyFixed: fb.newlyFixed, marks,
  };
}

// ---- write ------------------------------------------------------------------------------------------------

/**
 * Resolve `lockedLines` (line numbers, or regular expressions as text) against a template.
 * @param {Array<number|string>} spec
 * @param {string} template
 * @returns {number[]} sorted 1-based line numbers, as the editor's `lockedLines` option takes them
 */
export function resolveLockedLines(spec, template) {
  const lines = lf(template).split('\n');
  const out = [];
  for (const item of Array.isArray(spec) ? spec : []) {
    if (Number.isInteger(item)) { out.push(item); continue; }
    if (typeof item !== 'string' || !item) continue;
    let re;
    try { re = new RegExp(item); } catch { continue; }
    lines.forEach((l, i) => { if (re.test(l)) out.push(i + 1); });
  }
  return normalizeLocked(out, lineSpans(lf(template)).length);
}

/**
 * Grade a `write` step with the rubric engine (required/stretch semantics are the rubric's, see rubric.js).
 * @param {object} engine validator engine
 * @param {{rubric:Array<object>, passAt?:number}} spec
 * @param {string} text
 * @param {{strings?:Record<string,string>}} [opts]
 * @returns {{passed:boolean, summary:string, items:Array<{label:string, ok:boolean, message:string}>, rubric:object,
 *   marks:{ranges:object[], lines:number[], messages:Record<number,string>}}} one `items` entry per criterion; a failed
 *   one shows the content's `failMessage` followed by the check's own messages (they name the bar or line); stretch
 *   criteria are labelled as bonus
 */
export function gradeWrite(engine, spec, text, opts = {}) {
  const ctx = engine.analyze(text);
  const strings = stringsOf(ctx, opts);
  const result = runRubric(ctx, spec.rubric, { passAt: spec.passAt });
  const fb = feedbackForRubric(result, { strings });
  const items = fb.items.map((r) => ({
    label: r.stretch ? say(strings, 'exercise.write.bonusLabel', { label: r.label }) : r.label,
    ok: r.ok,
    message: r.ok ? '' : [r.message, ...r.details.filter((d) => d !== r.message)].filter(Boolean).join(' '),
  }));
  const marks = marksOf(ctx, result.results.filter((r) => !r.ok).map((r) => ({ issues: r.issues, message: r.message })));
  return { passed: fb.passed, summary: [fb.summary, fb.bonus].filter(Boolean).join(' '), items, rubric: result, marks };
}

// ---- live -------------------------------------------------------------------------------------------------

/**
 * Grade a `live` step: the goal checks when `goal` is given; otherwise "the text differs from the start" (and, when
 * `ack` is set, the learner pressed "I tried it"). A pass carries a line diff against the start.
 * @param {object} engine validator engine (`settings.original` = the start, for `tempo.faster` and `source.changed`)
 * @param {{abc:string, goal?:{checks:object[]}, ack?:boolean}} spec
 * @param {{text:string, acked?:boolean}} answer
 * @param {{strings?:Record<string,string>}} [opts]
 * @returns {{passed:boolean, summary:string, items:Array<{label:string, ok:boolean, message:string}>, diff:Array<object>}}
 */
export function gradeLive(engine, spec, answer, opts = {}) {
  const text = lf(answer && answer.text);
  const ctx = engine.analyze(text);
  const strings = stringsOf(ctx, opts);
  const diff = lineDiff(spec.abc, text);
  const changed = diffStats(diff).changed && text.trim() !== lf(spec.abc).trim();
  const miss = (message) => [{ label: say(strings, 'exercise.live.goal'), ok: false, message }];
  let passed = true; let items = [];
  if (isObj(spec.goal) && Array.isArray(spec.goal.checks) && spec.goal.checks.length) {
    const res = engine.check(ctx, spec.goal.checks);
    passed = res.pass;
    items = res.results.filter((r) => !r.pass).map((r) => miss([...new Set(r.messages || [])].slice(0, 2).join(' ') || r.name)[0]);
  } else if (!changed) {
    passed = false; items = miss(say(strings, 'exercise.live.unchanged'));
  } else if (spec.ack === true && !(answer && answer.acked)) {
    passed = false; items = miss(say(strings, 'exercise.live.needAck'));
  }
  return { passed, summary: passed ? '' : say(strings, 'exercise.live.summary'), items, diff: passed ? diff : [] };
}
