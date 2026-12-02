// Prompt scoring and AI-output validation (app plan 5.6). Pure: no DOM, no window, no network; abcjs reaches the
// validators through an injected engine.
//
// Prompt side. `scorePrompt(text, checklist, ids)` applies the rules of `content/data/prompt-checklist.yml` (compiled to
// `prompt-checklist.json`) to a learner's prompt and returns, per item, `{present, evidence, hint}` plus a COACHING
// score. The rules live in that data file, not here; this file only evaluates them. The score never gates a step by
// itself: a step passes the prompt only through `requiredItems` (every one present) and/or `passAt` (a share of the
// weight), both chosen by the content author (see `promptPasses`).
//
// Checklist item: {id, label, hint?, weight?, required?, min?, rules: [{label?, regex?, keywords?, flags?}]} (an item may carry
// one `regex` or `keywords` of its own instead of `rules`). An item is
// present when at least `min` (default 1) of its rules match. A rule is a regular expression (flags default `i`) or a
// list of keywords matched as whole words, any case.
//
// Safety. Regexes come from content, so `validateChecklist` (used by the content compiler) rejects invalid, over-long
// and the common nested-quantifier shape such as (a+)+. That check is a best-effort guard, NOT a proof of safety
// (`^(a|aa)+$` or `^(.*a){12}x` slip through). The real limits are that `scorePrompt` never looks at more than
// MAX_PROMPT_CHARS characters, that patterns are short, and that the tests time every shipped rule on long adversarial text.
//
// Output side. `stripFences(text)` removes Markdown fences and chatter around an AI answer. `validateOutput(text, {engine})`
// reports what is wrong with it in plain language through the existing pre-scan and checks (no second parser).

import { prescan } from './prescan.js';
import { createEngine } from './index.js';
import { gradeWrite, hasNestedQuantifier } from './grade-edit.js';

/** Longest prompt that is scored; the rest is ignored (`truncated` is set). */
export const MAX_PROMPT_CHARS = 8000;
/** Longest AI output that is analysed. */
export const MAX_OUTPUT_CHARS = 200000;
/** Longest regex source accepted in a checklist rule. */
export const MAX_RULE_CHARS = 800;
/** Longest piece of the prompt shown as evidence. */
const MAX_EVIDENCE = 60;
const EPS = 1e-9;

const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);

/** The rules of an item: its `rules` list, or the item's own `regex`/`keywords` as one rule (the short form). */
function rulesOf(it) {
  if (Array.isArray(it.rules)) return it.rules;
  if (it.regex !== undefined || it.keywords !== undefined || it.rules !== undefined) {
    return it.rules !== undefined ? it.rules : [{ label: it.label, regex: it.regex, keywords: it.keywords, flags: it.flags }];
  }
  return undefined;
}
const escapeRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// ---- checklist data -----------------------------------------------------------------------------------------------

/**
 * Check the rule part of checklist items (the id and the plain-text rules are the compiler's). Used by the content
 * compiler, so a bad pattern fails the build instead of the learner's screen.
 * @param {unknown[]} items
 * @returns {Array<{id:string, problem:string}>} one entry per defect
 */
export function validateChecklist(items) {
  const out = [];
  for (const it of Array.isArray(items) ? items : []) {
    if (!isObj(it)) continue;
    const id = String(it.id);
    const bad = (problem) => out.push({ id, problem });
    if (it.weight !== undefined && !(typeof it.weight === 'number' && it.weight > 0 && it.weight <= 100)) bad('weight must be a number above 0');
    if (it.required !== undefined && typeof it.required !== 'boolean') bad('required must be true or false');
    const rules = rulesOf(it);
    if (!Array.isArray(rules) || !rules.length) { bad('needs a rules list (or a regex or keywords) with at least one rule'); continue; }
    if (it.min !== undefined && !(Number.isInteger(it.min) && it.min >= 1 && it.min <= rules.length)) bad(`min must be a whole number from 1 to the number of rules (${rules.length})`);
    rules.forEach((r, i) => {
      const at = `rule ${i + 1}`;
      if (!isObj(r)) return bad(`${at} must be a map with regex or keywords`);
      const hasRe = r.regex !== undefined && r.regex !== null; const hasKw = r.keywords !== undefined && r.keywords !== null;
      if (hasRe === hasKw) return bad(`${at} needs exactly one of regex or keywords`);
      if (r.label !== undefined && typeof r.label !== 'string') bad(`${at}: label must be text`);
      if (r.flags !== undefined && !(typeof r.flags === 'string' && /^[ims]*$/.test(r.flags))) bad(`${at}: flags may only use i, m and s`);
      if (hasKw) {
        if (!Array.isArray(r.keywords) || !r.keywords.length || r.keywords.some((k) => typeof k !== 'string' || !k.trim() || k.length > 60)) bad(`${at}: keywords must be a list of short words`);
      } else if (typeof r.regex !== 'string' || !r.regex) {
        bad(`${at}: regex must be text`);
      } else if (r.regex.length > MAX_RULE_CHARS) {
        bad(`${at}: regex is longer than ${MAX_RULE_CHARS} characters`);
      } else if (hasNestedQuantifier(r.regex)) {
        bad(`${at}: regex has a nested quantifier such as (a+)+, which can hang on long text`);
      } else {
        try { new RegExp(r.regex, r.flags === undefined ? 'i' : r.flags); } catch (e) { bad(`${at}: regex is not valid (${e.message})`); }
      }
    });
  }
  return out;
}

const compiled = new WeakMap();
/** Compile one rule to a RegExp (cached per rule object); null when it cannot be built. */
function regexOf(rule) {
  if (compiled.has(rule)) return compiled.get(rule);
  let re = null;
  try {
    if (Array.isArray(rule.keywords)) {
      const words = rule.keywords.filter((k) => typeof k === 'string' && k.trim()).map((k) => escapeRe(k.trim()).replace(/\s+/g, '\\s+'));
      if (words.length) re = new RegExp(`\\b(?:${words.join('|')})\\b`, 'i');
    } else if (typeof rule.regex === 'string' && rule.regex.length <= MAX_RULE_CHARS && !hasNestedQuantifier(rule.regex)) {
      re = new RegExp(rule.regex, typeof rule.flags === 'string' ? rule.flags.replace(/[^ims]/g, '') : 'i');
    }
  } catch { re = null; }
  compiled.set(rule, re);
  return re;
}

const clip = (s) => {
  const one = String(s).replace(/\s+/g, ' ').trim();
  return one.length > MAX_EVIDENCE ? `${one.slice(0, MAX_EVIDENCE - 3)}...` : one;
};

// ---- scoring ------------------------------------------------------------------------------------------------------

/**
 * Score a prompt against the checklist.
 * @param {string} text the learner's prompt
 * @param {Array<object>} checklist the compiled `prompt-checklist.json` items
 * @param {string[]} [ids] the items this step uses (default: all); an unknown id is listed in `unknown`
 * @param {{requiredItems?:string[]}} [opts]
 * @returns {{items:Array<{id:string, label:string, present:boolean, evidence:string, hint:string, weight:number,
 *   required:boolean, missing:string[]}>, earned:number, max:number, ratio:number, percent:number, present:number,
 *   total:number, requiredMissing:string[], unknown:string[], truncated:boolean}}
 *   `evidence` is the first piece of the prompt that matched (plain text); `missing` names the rules that did not match;
 *   `ratio` is the coaching score from 0 to 1 (weighted share of present items)
 */
export function scorePrompt(text, checklist, ids, opts = {}) {
  const full = typeof text === 'string' ? text : '';
  const truncated = full.length > MAX_PROMPT_CHARS;
  const body = truncated ? full.slice(0, MAX_PROMPT_CHARS) : full;
  const byId = new Map((Array.isArray(checklist) ? checklist : []).filter(isObj).map((i) => [i.id, i]));
  const wanted = Array.isArray(ids) ? ids : [...byId.keys()];
  const unknown = wanted.filter((id) => !byId.has(id));
  let earned = 0; let max = 0;
  const items = wanted.filter((id) => byId.has(id)).map((id) => {
    const it = byId.get(id);
    const rules = rulesOf(it) || [];
    const need = Number.isInteger(it.min) && it.min >= 1 ? Math.min(it.min, Math.max(1, rules.length)) : 1;
    const hits = []; const missing = [];
    rules.forEach((rule, i) => {
      const re = isObj(rule) ? regexOf(rule) : null;
      const m = re ? re.exec(body) : null;
      if (m) hits.push(m[0]); else missing.push(isObj(rule) && typeof rule.label === 'string' && rule.label ? rule.label : `rule ${i + 1}`);
    });
    const present = hits.length >= need && rules.length > 0;
    const weight = typeof it.weight === 'number' && it.weight > 0 ? it.weight : 1;
    max += weight;
    if (present) earned += weight;
    return {
      id, label: String(it.label ?? id), present, evidence: present ? clip(hits[0]) : '', hint: typeof it.hint === 'string' ? it.hint : '',
      weight, required: it.required === true, missing: present ? [] : missing,
    };
  });
  const ratio = max > 0 ? earned / max : 0;
  const requiredMissing = (Array.isArray(opts.requiredItems) ? opts.requiredItems : []).filter((id) => !items.some((i) => i.id === id && i.present));
  return {
    items, earned, max, ratio, percent: Math.floor(ratio * 1000 + 1e-6) / 10, present: items.filter((i) => i.present).length,
    total: items.length, requiredMissing, unknown, truncated,
  };
}

/**
 * Whether a scored prompt passes the step. Only what the author set gates: every `requiredItems` item present, and, when
 * `passAt` (0 to 1) is set, the coaching ratio at or above it. With neither, any non-blank prompt passes (the score is
 * coaching, not a gate).
 * @param {ReturnType<typeof scorePrompt>} score
 * @param {{requiredItems?:string[], passAt?:number}} [rules]
 * @param {string} [text] the prompt (a blank prompt never passes)
 * @returns {boolean}
 */
export function promptPasses(score, rules = {}, text = ' ') {
  if (!String(text).trim()) return false;
  if (score.requiredMissing.length) return false;
  if (typeof rules.passAt === 'number' && score.ratio < rules.passAt - EPS) return false;
  return true;
}

// ---- fences and chatter -------------------------------------------------------------------------------------------

const FENCE = /^\s*```/;
const LOOKS_ABC = /^\s*[XK]:/m;

/**
 * Remove what AI answers wrap around a tune: Markdown code fences, and prose before, after or inside them.
 * With fenced blocks, only the blocks that look like ABC (contain an X: or K: line) are kept (all of them, separated
 * by a blank line; if none looks like ABC, the first block). Prose lines inside what is kept are dropped as chatter.
 * @param {string} text
 * @returns {{text:string, fences:number, chatter:number, outside:number, lineMap:number[]}} `lineMap[i]` is the line of the original text that
 *   became line i+1 of `text`; `fences`: fence lines removed; `chatter`: prose
 *   lines removed from the kept part; `outside`: non-blank lines dropped because they were outside the kept fences
 */
export function stripFences(text) {
  const src = (typeof text === 'string' ? text : '').replace(/^﻿/, '');
  const lines = src.split(/\r\n|\r|\n/).map((t, i) => ({ t, n: i + 1 }));
  const fenceAt = lines.flatMap((l, i) => (FENCE.test(l.t) ? [i] : []));
  let kept = lines; let outside = 0;
  if (fenceAt.length) {
    const blocks = [];
    for (let k = 0; k < fenceAt.length; k += 2) {
      const from = fenceAt[k] + 1;
      const to = k + 1 < fenceAt.length ? fenceAt[k + 1] : lines.length; // an unclosed fence runs to the end
      blocks.push(lines.slice(from, to));
    }
    const abc = blocks.filter((b) => LOOKS_ABC.test(b.map((l) => l.t).join('\n')));
    const chosen = abc.length ? abc : blocks.slice(0, 1);
    kept = chosen.flatMap((b, i) => (i ? [{ t: '', n: b.length ? b[0].n : 0 }, ...b] : b));
    const keptCount = chosen.reduce((n, b) => n + b.filter((l) => l.t.trim()).length, 0);
    outside = lines.filter((l) => l.t.trim() && !FENCE.test(l.t)).length - keptCount;
  }
  const chatterLines = new Set(prescan(kept.map((l) => l.t).join('\n')).issues.filter((i) => i.code === 'CHATTER').map((i) => i.line));
  const cleaned = kept.filter((_, i) => !chatterLines.has(i + 1));
  if (!fenceAt.length) outside = 0;
  while (cleaned.length && !cleaned[0].t.trim()) cleaned.shift();
  while (cleaned.length && !cleaned[cleaned.length - 1].t.trim()) cleaned.pop();
  return {
    text: cleaned.length ? `${cleaned.map((l) => l.t).join('\n')}
` : '', fences: fenceAt.length, chatter: chatterLines.size, outside: Math.max(0, outside),
    lineMap: cleaned.map((l) => l.n),
  };
}

// ---- output validation --------------------------------------------------------------------------------------------

/** Codes `validateOutput` reports besides the pre-scan codes. */
export const OUTPUT_CODES = Object.freeze(['TOO_LARGE', 'NO_TUNE', 'K_DUPLICATE', 'HEADER_DUPLICATE', 'BAR_OVER', 'BAR_UNDER', 'PARSE_WARNING', 'VOICES_MISALIGNED']);

const CHECK_CODE = {
  'check.bars.match.over': 'BAR_OVER', 'check.bars.match.under': 'BAR_UNDER', 'check.parse.noWarnings.warning': 'PARSE_WARNING',
};

/**
 * Validate an AI answer in plain language. The text is analysed after `stripFences` (so one fence does not hide a bar
 * problem), and the fences and chatter themselves are reported as warnings. Everything else comes from the existing
 * pre-scan and checks: missing `X:` or `K:`, a duplicate `K:`, bars that are too long or too short, abcjs warnings,
 * voices that do not line up, and the other pre-scan errors.
 * @param {string} text what the learner pasted
 * @param {{engine?:object, abcjs?:object, strings?:Record<string,string>, maxProblems?:number}} opts `engine` is
 *   `createEngine(abcjs, {strings})`; or give `abcjs` (and `strings`) and one is made
 * @returns {{ok:boolean, abc:string, stripped:{fences:number, chatter:number, outside:number}, tunes:number, voices:number,
 *   truncated:boolean, problems:Array<{code:string, severity:'error'|'warn', message:string, line?:number, bar?:number,
 *   voice?:string, messageKey?:string}>}} `ok` is true when there is no error (warnings such as a fence do not fail);
 *   `abc` is the stripped text, the one to render and fix; every `line` (and the "Line N" in messages) counts lines of the PASTED text
 */
export function validateOutput(text, opts = {}) {
  const engine = opts.engine || (opts.abcjs ? createEngine(opts.abcjs, { strings: opts.strings }) : null);
  if (!engine) throw new TypeError('validateOutput needs an engine or abcjs');
  const cap = Number.isInteger(opts.maxProblems) && opts.maxProblems > 0 ? opts.maxProblems : 12;
  const raw = typeof text === 'string' ? text : '';
  const truncated = raw.length > MAX_OUTPUT_CHARS;
  const body = truncated ? raw.slice(0, MAX_OUTPUT_CHARS) : raw;
  const problems = [];
  let lineMap = [];
  // every line number a problem shows (its "Line N" text included) is a line of what the learner pasted
  const orig = (n) => (Number.isInteger(n) && n >= 1 ? lineMap[n - 1] ?? n : n);
  const push = (code, severity, issue, extra = {}) => problems.push({ code, severity, message: issue.message || engine.render(issue), messageKey: issue.messageKey, ...extra });
  const pushMapped = (code, severity, issue, extra = {}) => {
    const loc = issue.location ? { ...issue.location, line: orig(issue.location.line) } : undefined;
    const params = { ...(issue.params || {}) };
    for (const k of ['first', 'next']) if (k in params) params[k] = orig(params[k]);
    const line = orig(issue.line ?? (loc && loc.line));
    const mapped = { ...issue, params, ...(loc ? { location: loc } : {}), ...(line !== undefined ? { line } : {}) };
    push(code, severity, { ...mapped, message: undefined }, { ...extra, line });
  };

  if (truncated) push('TOO_LARGE', 'error', { messageKey: 'check.output.too_large', code: 'TOO_LARGE', params: { max: MAX_OUTPUT_CHARS } });

  // what surrounds the tune: reported, then removed
  const seen = { CODE_FENCE: 0, CHATTER: 0 };
  for (const i of prescan(body).issues) {
    if (i.code in seen && seen[i.code]++ < 3) push(i.code, 'warn', i, { line: i.line });
  }
  const stripped = stripFences(body);
  const abc = stripped.text;
  lineMap = stripped.lineMap;
  const ctx = engine.analyze(abc);
  const tunes = ctx.tunes.length;

  if (!abc.trim() || !tunes) {
    push('NO_TUNE', 'error', { messageKey: 'check.no_tune', code: 'NO_TUNE', params: {} });
  } else {
    for (const i of ctx.prescan.issues) {
      if (i.code === 'CODE_FENCE' || i.code === 'CHATTER' || i.severity === 'info') continue;
      pushMapped(i.code, i.severity === 'error' ? 'error' : 'warn', i);
    }
    const res = engine.check(ctx, [{ name: 'header.unique', fields: ['K', 'M', 'L', 'Q'] }, { name: 'bars.match' }, { name: 'voices.aligned' }, { name: 'voices.barCountEqual' }, { name: 'parse.noWarnings' }]);
    for (const r of res.results) {
      for (const i of r.issues) {
        const code = CHECK_CODE[i.messageKey] || (i.messageKey === 'check.header.unique.duplicate' ? (i.params && i.params.field === 'K' ? 'K_DUPLICATE' : 'HEADER_DUPLICATE') : null) || (r.name.startsWith('voices.') ? 'VOICES_MISALIGNED' : null);
        if (!code) continue;
        const loc = i.location || {};
        pushMapped(code, 'error', i, { bar: loc.bar, voice: loc.voice, check: r.name });
      }
    }
  }
  const voices = new Set(ctx.tunes.flatMap((t) => (t.voices || []).filter((v) => v.bars && v.bars.length).map((v) => v.id))).size;
  const rank = { error: 0, warn: 1 };
  problems.sort((a, b) => rank[a.severity] - rank[b.severity] || (a.line ?? 1e9) - (b.line ?? 1e9));
  return { ok: !problems.some((p) => p.severity === 'error'), abc, stripped: { fences: stripped.fences, chatter: stripped.chatter, outside: stripped.outside }, tunes, voices, truncated, problems: problems.slice(0, cap) };
}

/**
 * A `fix`-style spec for the learner's repair of an output: one defect per kind of problem, each a registered check, so
 * `gradeFix` lists what is fixed and what remains. Fences and chatter are not defects (they are stripped).
 * @param {ReturnType<typeof validateOutput>} report
 * @param {Record<string,string>} [strings] en.json table (labels)
 * @returns {{abc:string, defects:Array<{id:string, label:string, check:object}>}}
 */
export function fixSpecFor(report, strings = {}) {
  const label = (key, fallback) => (typeof strings[key] === 'string' ? strings[key] : fallback);
  const defects = [];
  const FROM = { // the check behind a problem -> the defect that watches it
    'bars.match': ['bars', 'defect_bars', 'Fix the bars of the tune that do not add up to the meter.', {}],
    'header.unique': ['dupHeader', 'defect_header', 'Fix the header of the tune: a line such as K: is written twice.', { fields: ['K', 'M', 'L', 'Q'] }],
    'voices.aligned': ['voices', 'defect_voices', 'Fix the voices of the tune so they line up bar by bar.', {}],
    'voices.barCountEqual': ['voiceCount', 'defect_voices', 'Fix the voices of the tune so they line up bar by bar.', {}],
    'parse.noWarnings': ['parse', 'defect_parse', 'Fix the music of the tune so the score reader shows no warning.', {}],
  };
  for (const name of new Set(report.problems.map((p) => p.check).filter((c) => FROM[c]))) {
    const [id, key, fallback, args] = FROM[name];
    defects.push({ id, label: label(`check.output.${key}`, fallback), check: { name, ...args } });
  }
  const prescanCodes = [...new Set(report.problems.filter((p) => p.severity === 'error' && !OUTPUT_CODES.includes(p.code) && p.code !== 'NO_TUNE').map((p) => p.code))];
  if (prescanCodes.length) defects.push({ id: 'structure', label: label('check.output.defect_structure', 'Fix the structure of the tune, such as a missing X: or K: line.'), check: { name: 'prescan.clean', codes: prescanCodes } });
  return { abc: report.abc, defects };
}

// ---- grading a prompt step ----------------------------------------------------------------------------------------

/**
 * Grade a `prompt` step (pure; the widget supplies the data). The prompt part passes by `promptPasses`; when the step has
 * `paste: true` the pasted output must also validate without errors and meet `outputRubric`.
 * @param {object} spec the step
 * @param {{prompt?:string, output?:string}} answer
 * @param {{checklist:object[], engine?:object, strings?:Record<string,string>}} env `engine` is needed for output checks
 * @returns {{passed:boolean, summary:string, items:Array<{label:string, ok:boolean, message?:string}>, score:ReturnType<typeof scorePrompt>,
 *   output:(ReturnType<typeof validateOutput>|null)}} `items` lists what is still missing (checklist hints, output problems);
 *   a passing prompt lists nothing, whatever its score
 */
export function gradePrompt(spec, answer, env) {
  const strings = env.strings || {};
  const say = (key, params = {}) => (typeof strings[key] === 'string' ? strings[key].replace(/\{(\w+)\}/g, (_, k) => (params[k] ?? '')) : key);
  const prompt = String((answer && answer.prompt) || '');
  const score = scorePrompt(prompt, env.checklist, spec.checklist, { requiredItems: spec.requiredItems });
  const items = [];
  const blank = !prompt.trim();
  const promptOk = promptPasses(score, spec, prompt);
  // missing checklist items are listed only when the prompt itself failed its gate; otherwise they are coaching, not blockers
  if (blank) items.push({ label: say('prompt.grade.blank'), ok: false });
  else if (!promptOk) {
    for (const i of score.items) {
      if (i.present) continue;
      const gate = score.requiredMissing.includes(i.id);
      items.push({ label: gate ? say('prompt.grade.required', { label: i.label }) : i.label, ok: false, message: i.hint });
    }
  }
  const promptItems = items.length;
  let output = null; let outputOk = true;
  if (spec.paste === true) {
    const pasted = String((answer && answer.output) || '');
    if (!pasted.trim()) { outputOk = false; items.push({ label: say('prompt.grade.noOutput'), ok: false }); }
    else if (env.engine) {
      output = validateOutput(pasted, { engine: env.engine, strings });
      for (const p of output.problems.filter((x) => x.severity === 'error')) items.push({ label: say('prompt.grade.outputProblem'), ok: false, message: p.message });
      outputOk = output.ok;
      if (outputOk && Array.isArray(spec.outputRubric) && spec.outputRubric.length) {
        const g = gradeWrite(env.engine, { rubric: spec.outputRubric }, output.abc, { strings });
        outputOk = g.passed;
        for (const it of g.items.filter((x) => !x.ok)) items.push({ label: it.label, ok: false, message: it.message });
      }
    }
  }
  const passed = promptOk && outputOk;
  const why = items[promptItems]; // the first output problem, when the prompt was fine
  const summary = blank ? say('prompt.grade.blank')
    : promptOk && why ? [why.label, why.message].filter(Boolean).join(': ')
      : say('prompt.score', { present: score.present, total: score.total });
  return { passed, summary: passed ? '' : summary, items: passed ? [] : items, score, output };
}
