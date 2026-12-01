// Check registry (app plan 5.4): the single source of the check vocabulary. Every check declares its argument
// schema as data; `listChecks()` exposes names and schemas for `spec.js` and the content lint, `runCheck()` runs
// one check against an analysed text.
//
// A check is a pure function `(ctx, args) -> issue[]` (empty = pass). `ctx` is the context built by
// `createEngine(abcjs).analyze(text)`: {text, prescan, model, tunes, tune, scoped, settings, strings}. The runner
// narrows `ctx.tunes` to the tune named by the optional `tune` argument (0-based tune index, like `model.tunes[i].index`).
//
// Arg schema: {argName: {type, required?, enum?, pattern?, min?, max?, default?, doc?}} with `type` one of
// string, int, number, bool, ratio (0..1), fraction (number or "n/d"), string[]. For `string[]`, `enum` and
// `pattern` apply to every element.
//
// Result of runCheck: {name, pass, issues: [{code, severity, messageKey, params, location:{tune, voice, bar,
// line, col}, check, message?}], message, messages}. `message`/`messages` are rendered English when `ctx.strings`
// is set. `pass` is true when no issue has severity `error`.

import { render } from '../messages.js';
import { issue, scopeText, parseFraction, plural, voicesWithMusic } from './util.js';
import { registerParse } from './parse.js';
import { registerHeader } from './header.js';
import { registerBars } from './bars.js';
import { registerNotes } from './notes.js';
import { registerHarmony } from './harmony.js';
import { registerConstructs } from './constructs.js';
import { registerLyrics } from './lyrics.js';
import { registerPlayback } from './playback.js';
import { registerStructure } from './structure.js';
import { registerBook } from './book.js';

const TYPES = new Set(['string', 'int', 'number', 'bool', 'ratio', 'fraction', 'string[]']);
const TUNE_ARG = Object.freeze({ type: 'int', min: 0, doc: '0-based index of the tune to check; default: every tune of the file.' });

/** @type {Map<string, {name:string, group:string, summary:string, args:object, scoped:boolean, allowEmpty:boolean, messages:string[], fn:Function}>} */
const registry = new Map();

/**
 * Register a check.
 * @param {string} name `group.name`, for example `bars.match`
 * @param {Record<string, object>} argSchema argument schema (see the file comment); `tune` is added by the registry
 * @param {(ctx:object, args:object) => object[]} fn returns issues (see `issue()` in util.js); empty array = pass
 * @param {{summary?:string, scoped?:boolean, allowEmpty?:boolean, requiresMusic?:boolean, messages?:string[]}} [meta] `scoped:false` removes
 *   the `tune` argument (file-level checks); `allowEmpty` lets the check run when there is no tune; `requiresMusic`
 *   (default: true unless allowEmpty) makes a tune without music fail with check.notes.none;
 *   `messages` lists the message keys the check can produce (the key-coverage test reads it)
 * @returns {void}
 * @throws {Error} on a duplicate name or a malformed schema (programmer errors)
 */
export function register(name, argSchema, fn, meta = {}) {
  if (!/^[a-z]+(\.[A-Za-z]+)+$/.test(name)) throw new Error(`bad check name: ${name}`);
  if (registry.has(name)) throw new Error(`duplicate check: ${name}`);
  for (const [k, s] of Object.entries(argSchema)) {
    if (!TYPES.has(s.type)) throw new Error(`check ${name}: argument ${k} has unknown type ${s.type}`);
    if (k === 'tune' || k === 'name') throw new Error(`check ${name}: argument ${k} is reserved`);
  }
  registry.set(name, {
    name,
    group: name.split('.')[0],
    summary: meta.summary || '',
    args: argSchema,
    scoped: meta.scoped !== false,
    allowEmpty: !!meta.allowEmpty,
    requiresMusic: meta.requiresMusic ?? !meta.allowEmpty,
    messages: meta.messages || [],
    fn,
  });
}

/**
 * Look up a check.
 * @param {string} name
 * @returns {object|undefined} the registered definition (includes `fn`)
 */
export function getCheck(name) { return registry.get(name); }

/**
 * All checks as plain data (JSON-serializable): the vocabulary content and `spec.js` validate against.
 * @returns {Array<{name:string, group:string, summary:string, args:Record<string, object>, messages:string[]}>}
 *   sorted by name; `args` includes the implicit `tune` argument for tune-scoped checks
 */
export function listChecks() {
  return [...registry.values()].sort((a, b) => (a.name < b.name ? -1 : 1)).map((c) => ({
    name: c.name,
    group: c.group,
    summary: c.summary,
    args: JSON.parse(JSON.stringify(c.scoped ? { ...c.args, tune: TUNE_ARG } : c.args)),
    requiresMusic: c.requiresMusic,
    messages: [...c.messages],
  }));
}

function typeProblem(s, v) {
  const isStr = (x) => typeof x === 'string';
  switch (s.type) {
    case 'string': if (!isStr(v)) return 'must be text'; break;
    case 'int': if (!Number.isInteger(v)) return 'must be a whole number'; break;
    case 'number': if (typeof v !== 'number' || !Number.isFinite(v)) return 'must be a number'; break;
    case 'bool': if (typeof v !== 'boolean') return 'must be true or false'; break;
    case 'ratio': if (typeof v !== 'number' || !(v >= 0 && v <= 1)) return 'must be a number from 0 to 1'; break;
    case 'fraction': if (parseFraction(v) === null) return 'must be a number or a fraction such as 3/2'; break;
    case 'string[]': if (!Array.isArray(v) || v.length === 0 || !v.every(isStr)) return 'must be a non-empty list of text'; break;
    default: break;
  }
  if (s.min !== undefined && typeof v === 'number' && v < s.min) return `must be at least ${s.min}`;
  if (s.max !== undefined && typeof v === 'number' && v > s.max) return `must be at most ${s.max}`;
  const items = s.type === 'string[]' ? v : [v];
  if (s.type === 'string' || s.type === 'string[]') {
    for (const it of items) {
      if (s.enum && !s.enum.includes(it)) return `must be one of ${s.enum.join(', ')}`;
      if (s.pattern && !new RegExp(s.pattern).test(it)) return `${JSON.stringify(it)} is not in the expected form`;
    }
  }
  return null;
}

/**
 * Validate the arguments of a check against its schema (used by `runCheck` and by `spec.js`).
 * @param {string} name check name
 * @param {Record<string, unknown>} args arguments without `name`
 * @returns {Array<{arg:string, problem:string}>} empty when valid; an unknown check name gives one problem with arg `name`
 */
export function validateArgs(name, args) {
  const c = registry.get(name);
  if (!c) return [{ arg: 'name', problem: `there is no check called ${name}` }];
  const schema = c.scoped ? { ...c.args, tune: TUNE_ARG } : c.args;
  const out = [];
  for (const k of Object.keys(args)) if (!Object.hasOwn(schema, k)) out.push({ arg: k, problem: 'is not an argument of this check' });
  for (const [k, s] of Object.entries(schema)) {
    if (!Object.hasOwn(args, k) || args[k] === undefined) { if (s.required) out.push({ arg: k, problem: 'is required' }); continue; }
    const p = typeProblem(s, args[k]);
    if (p) out.push({ arg: k, problem: p });
  }
  return out;
}

function finish(ctx, name, issues) {
  const done = issues.map((i) => {
    const params = { ...i.params };
    if (params.scope === undefined) params.scope = scopeText(ctx.model, i.location && i.location.tune, i.location && i.location.voice);
    const out = { ...i, params, check: name };
    if (ctx.strings) out.message = render(out, ctx.strings);
    return out;
  });
  const messages = ctx.strings ? done.map((i) => i.message) : [];
  return { name, pass: !done.some((i) => i.severity === 'error'), issues: done, message: messages[0] || '', messages };
}

/**
 * Run one check.
 * @param {object} ctx analysed text from `createEngine(abcjs).analyze(text)`
 * @param {{name:string, [arg:string]: unknown}} spec check name plus its arguments (and optional `tune`)
 * @returns {{name:string, pass:boolean, issues:object[], message:string, messages:string[]}} never throws; an unknown
 *   check or bad arguments give a failing result with a `check.unknown` or `check.bad_args` issue
 */
export function runCheck(ctx, spec) {
  const { name, ...args } = spec || {};
  const c = registry.get(name);
  if (!c) return finish(ctx, String(name), [issue('check.unknown', { name })]);
  // the model could not be built: no check can say anything about the text, not even a file-level one
  if (ctx.model && ctx.model.error) return finish(ctx, name, [issue('check.crashed', { name, problem: ctx.model.error })]);
  const bad = validateArgs(name, args);
  if (bad.length) return finish(ctx, name, bad.map((b) => issue('check.bad_args', { name, arg: b.arg, problem: b.problem })));
  let tunes = ctx.model.tunes;
  const scoped = c.scoped && args.tune !== undefined;
  if (scoped) {
    if (!tunes[args.tune]) return finish(ctx, name, [issue('check.tune_missing', { tune: args.tune + 1, found: tunes.length, unit: plural(tunes.length, 'tune') })]);
    tunes = [tunes[args.tune]];
  }
  if (!tunes.length && !c.allowEmpty) return finish(ctx, name, [issue('check.no_tune')]);
  // a tune that was not analysed (too large) or has no music can never pass a tune-level check
  const issues = [];
  if (c.scoped) {
    const loc = (t) => ({ tune: t.index, line: t.startLine });
    for (const t of tunes.filter((x) => x.tooLarge)) issues.push(issue('check.too_large', {}, loc(t)));
    tunes = tunes.filter((x) => !x.tooLarge);
    if (c.requiresMusic) {
      for (const t of tunes.filter((x) => !voicesWithMusic(x).length)) issues.push(issue('check.notes.none', {}, loc(t)));
      tunes = tunes.filter((x) => voicesWithMusic(x).length);
    }
  }
  const { tune: _drop, ...rest } = args;
  const inner = { ...ctx, tunes, tune: scoped ? tunes[0] || null : null, scoped };
  try {
    if (tunes.length || c.allowEmpty) issues.push(...c.fn(inner, rest));
  } catch (err) {
    issues.push(issue('check.crashed', { name, problem: String(err && err.message ? err.message : err) }));
  }
  return finish(ctx, name, issues);
}

registerParse(register);
registerHeader(register);
registerBars(register);
registerNotes(register);
registerHarmony(register);
registerConstructs(register);
registerLyrics(register);
registerPlayback(register);
registerStructure(register);
registerBook(register);
