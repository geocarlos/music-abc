// Content spec (app plan 4.3 to 4.6): validates lesson front matter and every exercise block at build time.
// Pure: no DOM, no file access. The caller (the content compiler and the lint) reads the files and passes data in.
//
// The 14 per-type field tables of app plan 4.5 are DATA in this file (`COMMON_FIELDS`, `TYPE_TABLE`), written
// with tiny descriptor constructors; one small engine (`walk`) checks a value against a descriptor. There is no
// JSON-schema layer. Check names and argument shapes are not repeated here: they are looked up in the check
// registry (`listChecks()` / `validateArgs()` of checks/index.js), so a typo in content fails the build.
//
// Every problem is `{severity: 'error'|'warning', code, file, lesson, step, field, message}`; `message` names the
// file, lesson, step id and field, so the lint can print it as is.
//
// Interpretation notes where app plan 4.5 is silent or self-contradictory (also in the task report):
//   - A defect's `check` is `{name, ...args}` (as in `feedbackForFix`); the `check: {bar: {...}}` form of the
//     4.3 example predates the registry. A bare check name (string) is accepted too, with sibling `args` in rubric items.
//   - Rubric items: `check` and `label` are required; `weight` defaults to 1 (as in rubric.js); `failMessage` is optional
//     (5.5: the check's own message is the fallback).
//   - `fill` blanks: `accept` alone, `regex` alone, or `accept` together with `choices` (a dropdown needs a right
//     answer, so `accept` must be a non-empty subset of `choices`). `choices` alone is an error.
//   - Fields the table lists without `?` are required, with two deliberate exceptions: the `octaveAgnostic` field of `build` is
//     optional (default true), and the `solution` of `write` is required although the table omits it, because the 4.6 lint
//     proves that solutions pass (`fix` likewise). `solution` is optional for other types.
//   - Tokens `{{style}}` and `{{instrument}}` are allowed only in the `prompt` and `task` fields of `prompt` steps
//     and of optional (`required: false`) steps. This is strict on purpose. The compiler (task 16) must therefore call
//     `validateProse(text, {allowTokens: true})` only for text blocks of lessons whose steps are prompt-type or
//     optional, and `allowTokens: false` for every other text block.
//   - Options: every function accepts missing or non-object options. The only throw is a `TypeError` when
//     `options.instruments` is not a non-empty array with at least one program (it is needed whenever an exercise is checked).

import { listChecks, validateArgs } from './checks/index.js';
import { PRESCAN_CODES } from './prescan.js';
import { MAX_HINTS } from './feedback.js';
import { isClef, keySignature, parseName, positionOf } from './staff.js';
import { expectedBuild } from './build.js';
import { poolProblems } from './ear.js';
import { isLessonId, isCheckpointId, isStepId, parseId } from './progress-rules.js';

// ---- vocabulary -------------------------------------------------------------------------------------------

/** The 14 exercise types (app plan 4.5). */
export const TYPES = Object.freeze(['qc', 'listen', 'live', 'fill', 'fix', 'staff', 'rhythm', 'ear', 'build', 'write', 'match', 'order', 'prompt', 'book']);
/** Lesson kinds. */
export const KINDS = Object.freeze(['lesson', 'checkpoint', 'capstone']);
/** Personalization tokens that may appear in content. */
export const TOKENS = Object.freeze(['style', 'instrument']);
/** Codes a block may declare in `expect`: the pre-scan codes, `ABCJS_WARNING` (a deliberate abcjs warning) and `BAR_LENGTH` (bars that do not add up). */
export const EXPECT_CODES = Object.freeze([...PRESCAN_CODES, 'ABCJS_WARNING', 'BAR_LENGTH']);
/** Types whose steps need audio, so they need an `audioAlt`. */
export const AUDIO_TYPES = Object.freeze(['listen', 'ear', 'rhythm']);
/** Tunebook tools a `book` step may offer. */
export const BOOK_TOOLS = Object.freeze(['reorder', 'rename', 'delete', 'duplicate', 'split', 'merge', 'renumber']);
/** Outcomes a lesson can list. */
export const OUTCOMES = Object.freeze(['O1', 'O2', 'O3', 'O4', 'O5', 'O6']);

// ---- descriptor constructors (the tables below are built from them) ---------------------------------------

const S = (o = {}) => ({ t: 'string', ...o });
const B = () => ({ t: 'bool' });
const I = (min, max, o = {}) => ({ t: 'int', min, max, ...o });
const N = (o = {}) => ({ t: 'number', ...o });
const R = () => ({ t: 'ratio' });
const E = (values) => ({ t: 'enum', values });
const L = (of, o = {}) => ({ t: 'list', of, ...o });
const O = (fields, required = [], o = {}) => ({ t: 'object', fields, required, ...o });
const M = (of, o = {}) => ({ t: 'map', of, ...o });
const ANY = { t: 'any' };
const CHECK = { t: 'check' };
const RUBRIC = (o = {}) => ({ t: 'rubric', ...o });

const ID = S({ pattern: /^[A-Za-z0-9][A-Za-z0-9_-]{0,39}$/, what: 'an id of letters, digits, - and _ (up to 40)' });
const PITCH = S({ pattern: /^[A-G](?:##|bb|#|b)?-?[0-9]$/, what: 'a pitch name such as E4 or Bb3' });
const OPTION = O({ id: ID, text: S(), explain: S() }, ['id', 'text']);
const QC_BODY = {
  mode: E(['single', 'multi', 'preference']),
  options: L(OPTION, { min: 2, max: 5, uniqueBy: 'id' }),
  answer: L(ID, { min: 1, unique: true }),
};

// ---- common fields (all types) ----------------------------------------------------------------------------

/**
 * Common fields of every exercise block (app plan 4.5), as descriptors. `required` lists the mandatory ones.
 * @type {{fields: Record<string, object>, required: string[]}}
 */
export const COMMON_FIELDS = Object.freeze({
  required: ['type', 'id', 'prompt'],
  fields: {
    type: E(TYPES),
    id: S(),
    prompt: S(),
    abc: S(),
    solution: { t: 'solution' },
    hints: L(S(), { max: MAX_HINTS, what: 'hints' }),
    success: S(),
    feedback: M(S(), { key: /^[A-Za-z][A-Za-z0-9_.-]{0,59}$/ }),
    required: B(),
    points: N({ min: 0 }),
    audioAlt: S(),
    instrument: { t: 'instrument' },
    expect: L(E(EXPECT_CODES), { min: 1, unique: true }),
  },
});

// ---- per-type tables (app plan 4.5) -----------------------------------------------------------------------
// fields: descriptors; required: mandatory fields; oneOf: groups of which exactly one field must be present;
// rules: names of cross-field rules (functions below).

/** @type {Record<string, {fields: Record<string, object>, required: string[], oneOf?: string[][], rules?: string[], summary: string}>} */
export const TYPE_TABLE = Object.freeze({
  qc: {
    summary: 'multiple choice: single, multi or preference',
    fields: { ...QC_BODY, clip: O({ abc: S(), play: B() }, ['abc']), stores: E(['style', 'instrument']) },
    required: ['mode', 'options'],
    rules: ['qcAnswer'],
  },
  listen: {
    summary: 'listen to a clip, then answer a multiple choice question',
    fields: {
      clip: O({ abc: S(), chordsOff: B(), voicesOff: L(I(0, 63), { unique: true }), programFromAbc: { t: 'literal', value: true } }, ['abc', 'programFromAbc']),
      question: O({ mode: E(['single', 'multi']), options: QC_BODY.options, answer: QC_BODY.answer }, ['mode', 'options', 'answer']),
    },
    required: ['clip', 'question'],
    rules: ['listenAnswer'],
  },
  live: {
    summary: 'change running ABC and hear the effect',
    fields: { task: S(), goal: O({ checks: L(CHECK, { min: 1, max: 6 }) }, ['checks']), ack: B(), chordsOff: B() },
    required: ['abc', 'task'],
  },
  fill: {
    summary: 'fill the blanks of an ABC template',
    fields: {
      blanks: M(O({
        accept: L(S(), { min: 1 }), regex: S({ max: 200 }), choices: L(S(), { min: 2, unique: true }),
        normalize: L(E(['trim', 'collapse-space']), { unique: true }),
      }), { key: /^[A-Za-z][A-Za-z0-9_]{0,19}$/, min: 1 }),
    },
    required: ['abc', 'blanks'],
    rules: ['fillBlanks'],
  },
  fix: {
    summary: 'repair broken ABC; every defect is a named check',
    fields: {
      defects: L(O({ id: ID, label: S(), hidden: B(), check: CHECK }, ['id', 'label', 'check']), { min: 1, max: 5, uniqueBy: 'id' }),
      compareToSolution: O({ ignore: L(E(['beaming', 'spelling']), { min: 1, unique: true }) }, ['ignore']),
    },
    required: ['abc', 'defects', 'solution'],
    rules: ['solutionIsString', 'startDiffers'],
  },
  staff: {
    summary: 'place or name notes on a staff',
    fields: {
      mode: E(['place', 'name']), clef: E(['treble', 'bass', 'alto', 'tenor']), key: S({ pattern: /^[A-G][#b]?m?$/, what: 'a key such as G or Dm' }),
      targets: L(PITCH, { min: 1 }), targetAbc: S(), rhythm: B(), ordered: B(), choices: L(S(), { min: 2, unique: true }),
      fallback: { t: 'fallback' },
    },
    required: ['mode', 'clef'],
    oneOf: [['targets', 'targetAbc']],
    rules: ['staffSpec'],
  },
  rhythm: {
    summary: 'tap a rhythm; accessible fallback picks the pattern',
    fields: {
      pattern: L(N({ min: 0 }), { min: 1, max: 64 }), meter: S({ pattern: /^[1-9][0-9]?\/(?:1|2|4|8|16|32)$/, what: 'a meter such as 4/4' }),
      tempo: I(30, 300), bars: I(1, 32), tolerance: I(20, 500), minHitRatio: N({ min: 0, max: 1, exclusiveMin: true }), countIn: I(0, 4),
      fallbackOptions: L(O({ id: ID, abc: S() }, ['id', 'abc']), { min: 2, max: 5, uniqueBy: 'id' }), fallbackAnswer: ID,
    },
    required: ['meter', 'tempo', 'bars', 'countIn', 'fallbackOptions', 'fallbackAnswer'],
    oneOf: [['abc', 'pattern']],
    rules: ['fallbackAnswerKnown', 'rhythmAbcMeter'],
  },
  ear: {
    summary: 'ear training rounds against generated truth',
    fields: {
      kind: E(['interval', 'chord', 'scale', 'mode', 'progression', 'direction']), pool: L(S({ pattern: /^\S{1,30}$/, what: 'an id without spaces' }), { min: 1, unique: true }),
      rounds: I(1, 50), passAt: R(), play: E(['melodic', 'harmonic']), rootRange: { t: 'rootRange' }, seed: I(0, 2 ** 31 - 1),
    },
    required: ['kind', 'pool', 'rounds', 'passAt', 'play', 'rootRange'],
    rules: ['earPool'],
  },
  build: {
    summary: 'build a scale, chord or interval note by note',
    fields: {
      target: O({ kind: E(['scale', 'chord', 'interval']), root: S(), quality: S(), pattern: { t: 'pattern' } }, ['kind', 'root'], { oneOf: [['quality', 'pattern']] }),
      input: E(['typed', 'keyboard', 'staff']), octaveAgnostic: B(), rootPosition: B(), acceptEnharmonic: B(),
    },
    required: ['target', 'input'],
    rules: ['buildTarget'],
  },
  write: {
    summary: 'write ABC that satisfies a rubric',
    fields: { lockedLines: L({ t: 'lockedLine' }, { min: 1 }), rubric: RUBRIC(), passAt: R(), saveTo: E(['book']) },
    required: ['rubric', 'solution'],
    rules: ['solutionIsString', 'startDiffers', 'rubricPassAt'],
  },
  match: {
    summary: 'match pairs or sort items into categories',
    fields: {
      pairs: L(O({ left: S(), right: S() }, ['left', 'right']), { min: 2, max: 10 }),
      categories: L(O({ id: ID, label: S(), items: L(S(), { min: 1 }) }, ['id', 'label', 'items']), { min: 2, max: 6, uniqueBy: 'id' }),
      distractors: L(S(), { min: 1 }),
    },
    required: [],
    oneOf: [['pairs', 'categories']],
    rules: ['matchItems'],
  },
  order: {
    summary: 'put items in order',
    fields: {
      items: L(O({ id: ID, text: S() }, ['id', 'text']), { min: 2, max: 12, uniqueBy: 'id' }),
      answer: L(ID, { min: 2, unique: true }), constraints: L(O({ before: ID, after: ID }, ['before', 'after']), { min: 1 }), playback: B(),
    },
    required: ['items'],
    oneOf: [['answer', 'constraints']],
    rules: ['orderRefs'],
  },
  prompt: {
    summary: 'write, repair or follow up an AI prompt (checklist scoring)',
    fields: {
      mode: E(['write', 'repair', 'followup']), task: S(), checklist: L(S({ pattern: /^[a-z][a-z0-9-]{0,39}$/, what: 'a checklist item id' }), { min: 1, unique: true }),
      requiredItems: L(S({ pattern: /^[a-z][a-z0-9-]{0,39}$/, what: 'a checklist item id' }), { min: 1, unique: true }), passAt: R(),
      outputSamples: L(S({ pattern: /^[A-Za-z0-9][A-Za-z0-9_.-]{0,59}$/, what: 'a sample id' }), { min: 1, unique: true }),
      paste: B(), outputRubric: RUBRIC(), referencePrompt: S(),
    },
    required: ['mode', 'task', 'checklist'],
    rules: ['promptRefs'],
  },
  book: {
    summary: 'organize a tune book file',
    fields: {
      file: S({ pattern: /^[A-Za-z0-9][A-Za-z0-9_.-]*\.abc$/, what: 'a data/tunebooks file name ending in .abc' }), startingAbc: S(), task: S(),
      mergeFile: S({ pattern: /^[A-Za-z0-9][A-Za-z0-9_.-]*\.abc$/, what: 'a data/tunebooks file name ending in .abc' }),
      tools: L(E(BOOK_TOOLS), { min: 1, unique: true }), rubric: RUBRIC({ needGroup: 'book' }),
      capstone: B(),
    },
    required: ['task', 'tools', 'rubric'],
    oneOf: [['file', 'startingAbc']],
    rules: ['bookRefs'],
  },
});

/** Lesson front matter (app plan 4.3), as descriptors. */
export const FRONT_MATTER = Object.freeze({
  required: ['id', 'title', 'module', 'order'],
  fields: {
    id: S(), title: S({ max: 120 }), module: I(1, 10), order: I(1, 99), kind: E(KINDS), optional: B(), estimatedMinutes: I(1, 180),
    objectives: L(S(), { min: 1, max: 8 }), prereqs: L(S(), { unique: true }), outcomes: L(E(OUTCOMES), { unique: true }),
    glossary: L(S({ pattern: /^[a-z0-9][a-z0-9-]{0,59}$/, what: 'a glossary term id' }), { unique: true }),
  },
});

// ---- problem reporting ------------------------------------------------------------------------------------

function reporter(base, out) {
  const where = [];
  if (base.file) where.push(String(base.file));
  if (base.lesson) where.push(`lesson ${base.lesson}`);
  if (base.step) where.push(`step ${base.step}`);
  const prefix = where.join(', ');
  const add = (severity, field, code, text) => {
    const f = field ? `field ${field}` : '';
    const head = [prefix, f].filter(Boolean).join(', ');
    out.push({ severity, code, file: base.file || null, lesson: base.lesson || null, step: base.step || null, field: field || null, message: `${head ? `${head}: ` : ''}${text}` });
  };
  return { err: (field, code, text) => add('error', field, code, text), warn: (field, code, text) => add('warning', field, code, text) };
}

const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const show = (v) => { try { const s = JSON.stringify(v); return s === undefined ? String(v) : (s.length > 40 ? `${s.slice(0, 37)}...` : s); } catch { return String(v); } };
const sub = (path, key) => (path ? `${path}.${key}` : key);

// ---- the engine -------------------------------------------------------------------------------------------

function checkNode(node, path, env) {
  // a check given as a name, or as {name, ...args}; `extra` merges sibling `args` of a rubric item
  const { err } = env.r;
  let name; let args;
  if (typeof node === 'string') { name = node; args = {}; } else if (isObj(node)) { ({ name, ...args } = node); } else { err(path, 'bad_check', 'must name a check, for example {name: bars.match}'); return null; }
  if (typeof name !== 'string' || !name) { err(path, 'bad_check', 'needs a check name ("name: bars.match")'); return null; }
  return { name, args };
}

function checkAgainstRegistry(name, args, path, env) {
  const { err } = env.r;
  const known = listChecks();
  if (!known.some((c) => c.name === name)) {
    const group = name.split('.')[0];
    const near = known.filter((c) => c.group === group).map((c) => c.name).slice(0, 8);
    err(path, 'unknown_check', `there is no check called ${name}${near.length ? ` (checks in ${group}: ${near.join(', ')})` : ''}`);
    return;
  }
  for (const p of validateArgs(name, args)) err(sub(path, p.arg), 'bad_check_args', `${name}: argument ${p.arg} ${p.problem}`);
}

function walk(d, v, path, env, ctx = {}) {
  const { err } = env.r;
  switch (d.t) {
    case 'any': return;
    case 'string': {
      if (typeof v !== 'string' || !v.trim()) { err(path, 'type', `must be ${d.what || 'a non-empty text'}${typeof v === 'string' ? '' : ` (got ${show(v)})`}`); return; }
      if (d.max && v.length > d.max) err(path, 'too_long', `must be at most ${d.max} characters`);
      if (d.pattern && !d.pattern.test(v)) err(path, 'format', `${show(v)} is not ${d.what || 'in the expected form'}`);
      return;
    }
    case 'bool': if (typeof v !== 'boolean') err(path, 'type', `must be true or false (got ${show(v)})`); return;
    case 'int': {
      if (!Number.isInteger(v)) { err(path, 'type', `must be a whole number (got ${show(v)})`); return; }
      if (d.min !== undefined && v < d.min) err(path, 'range', `must be at least ${d.min} (got ${v})`);
      if (d.max !== undefined && v > d.max) err(path, 'range', `must be at most ${d.max} (got ${v})`);
      return;
    }
    case 'number': {
      if (typeof v !== 'number' || !Number.isFinite(v)) { err(path, 'type', `must be a finite number (got ${show(v)})`); return; }
      if (d.min !== undefined && (d.exclusiveMin ? v <= d.min : v < d.min)) err(path, 'range', `must be ${d.exclusiveMin ? 'more than' : 'at least'} ${d.min} (got ${v})`);
      if (d.max !== undefined && v > d.max) err(path, 'range', `must be at most ${d.max} (got ${v})`);
      return;
    }
    case 'ratio': if (typeof v !== 'number' || !(v >= 0 && v <= 1)) err(path, 'range', `must be a number from 0 to 1 (got ${show(v)})`); return;
    case 'enum': if (!d.values.includes(v)) err(path, 'enum', `must be one of ${d.values.join(', ')} (got ${show(v)})`); return;
    case 'literal': if (v !== d.value) err(path, 'literal', `must be ${show(d.value)} (got ${show(v)})`); return;
    case 'list': {
      if (!Array.isArray(v)) { err(path, 'type', `must be a list (got ${show(v)})`); return; }
      if (d.max !== undefined && v.length > d.max) err(path, d.what === 'hints' ? 'too_many_hints' : 'too_many', d.what === 'hints' ? `has ${v.length} hints; at most ${MAX_HINTS} are allowed` : `has ${v.length} entries; at most ${d.max} are allowed`);
      if (d.min !== undefined && v.length < d.min) err(path, 'too_few', `needs at least ${d.min} ${d.min === 1 ? 'entry' : 'entries'} (got ${v.length})`);
      v.forEach((x, i) => walk(d.of, x, `${path}[${i + 1}]`, env, ctx));
      if (d.unique) { const seen = new Set(); for (const x of v) { const k = JSON.stringify(x); if (seen.has(k)) err(path, 'duplicate', `lists ${show(x)} more than once`); seen.add(k); } }
      if (d.uniqueBy) { const seen = new Set(); for (const x of v) { if (!isObj(x)) continue; const k = x[d.uniqueBy]; if (seen.has(k)) err(path, 'duplicate', `uses ${d.uniqueBy} ${show(k)} more than once`); seen.add(k); } }
      return;
    }
    case 'map': {
      if (!isObj(v)) { err(path, 'type', `must be a map (got ${show(v)})`); return; }
      const keys = Object.keys(v);
      if (d.min !== undefined && keys.length < d.min) err(path, 'too_few', `needs at least ${d.min} ${d.min === 1 ? 'entry' : 'entries'}`);
      for (const k of keys) {
        if (d.key && !d.key.test(k)) err(sub(path, k), 'format', `the key ${show(k)} is not in the expected form`);
        walk(d.of, v[k], sub(path, k), env, ctx);
      }
      return;
    }
    case 'object': {
      if (!isObj(v)) { err(path, 'type', `must be a map of fields (got ${show(v)})`); return; }
      objectFields(d, v, path, env, ctx);
      return;
    }
    case 'check': {
      const c = checkNode(v, path, env);
      if (c) checkAgainstRegistry(c.name, c.args, path, env);
      return;
    }
    case 'rubric': rubric(d, v, path, env); return;
    case 'solution': if (!(typeof v === 'string' && v.trim()) && !isObj(v)) err(path, 'type', 'must be ABC text or a typed object'); return;
    case 'instrument':
      if (!Number.isInteger(v)) { err(path, 'type', `must be a program number from instruments.json (got ${show(v)})`); return; }
      if (!env.programs.has(v)) err(path, 'instrument', `program ${v} is not in instruments.json (use one of: ${[...env.programs].sort((a, b) => a - b).join(', ')})`);
      return;
    case 'fallback': if (v !== true && v !== false && v !== 'choices') err(path, 'enum', `must be choices, true or false (got ${show(v)})`); return;
    case 'pattern': {
      const ok = (Number.isInteger(v) && v >= 0 && v <= 24) || (Array.isArray(v) && v.length >= 1 && v.length <= 12 && v.every((x) => Number.isInteger(x) && x >= 0 && x <= 24));
      if (!ok) err(path, 'type', `must be a semitone count or a list of semitone counts from 0 to 24 (got ${show(v)})`);
      return;
    }
    case 'lockedLine': {
      if (Number.isInteger(v) && v >= 1) return;
      if (typeof v === 'string' && v) { try { new RegExp(v); } catch (e) { err(path, 'regex', `is not a valid regular expression (${e.message})`); } return; }
      err(path, 'type', `must be a line number (1 or more) or a regular expression (got ${show(v)})`);
      return;
    }
    case 'rootRange': {
      const part = (x) => (Number.isInteger(x) && x >= 0 && x <= 127) || (typeof x === 'string' && PITCH.pattern.test(x));
      if (!Array.isArray(v) || v.length !== 2 || !v.every(part)) { err(path, 'type', `must be [low, high] as MIDI numbers (0 to 127) or pitch names such as C3 (got ${show(v)})`); return; }
      if (typeof v[0] === 'number' && typeof v[1] === 'number' && v[0] > v[1]) err(path, 'range', 'low must not be above high');
      return;
    }
    default: throw new Error(`unknown descriptor type ${d.t}`);
  }
}

function objectFields(d, v, path, env, ctx) {
  const { err } = env.r;
  for (const k of Object.keys(v)) if (!Object.hasOwn(d.fields, k)) err(sub(path, k), 'unknown_field', `is not a field of ${d.label || (path || 'this block')}`);
  for (const k of d.required || []) if (!Object.hasOwn(v, k) || v[k] === undefined || v[k] === null) err(sub(path, k), 'missing_field', 'is required');
  for (const [k, fd] of Object.entries(d.fields)) if (Object.hasOwn(v, k) && v[k] !== undefined && v[k] !== null) walk(fd, v[k], sub(path, k), env, ctx);
  for (const group of d.oneOf || []) {
    const have = group.filter((k) => Object.hasOwn(v, k) && v[k] !== undefined && v[k] !== null);
    if (have.length !== 1) err(path || group[0], have.length ? 'conflict' : 'missing_field', have.length ? `use only one of ${group.join(' or ')} (found ${have.join(' and ')})` : `needs one of ${group.join(' or ')}`);
  }
}

// ---- rubric -----------------------------------------------------------------------------------------------

const RUBRIC_ITEM_FIELDS = new Set(['check', 'args', 'weight', 'label', 'failMessage', 'required', 'stretch']);

function rubric(d, v, path, env) {
  const { err } = env.r;
  if (!Array.isArray(v)) { err(path, 'type', `must be a list of rubric items (got ${show(v)})`); return; }
  if (!v.length) { err(path, 'too_few', 'needs at least one rubric item'); return; }
  let gating = 0; let gatingWeight = 0; let hasGroup = !d.needGroup;
  v.forEach((it, i) => {
    const p = `${path}[${i + 1}]`;
    if (!isObj(it)) { err(p, 'type', `must be a map with a check (got ${show(it)})`); return; }
    for (const k of Object.keys(it)) if (!RUBRIC_ITEM_FIELDS.has(k)) err(sub(p, k), 'unknown_field', 'is not a rubric item field (check, args, weight, label, failMessage, required, stretch)');
    if (it.label === undefined) err(sub(p, 'label'), 'missing_field', 'is required'); else walk(S(), it.label, sub(p, 'label'), env);
    if (it.failMessage !== undefined) walk(S(), it.failMessage, sub(p, 'failMessage'), env);
    if (it.weight !== undefined && !(typeof it.weight === 'number' && Number.isFinite(it.weight) && it.weight >= 0)) err(sub(p, 'weight'), 'weight', `must be a finite number of at least 0 (got ${show(it.weight)})`);
    for (const k of ['required', 'stretch']) if (it[k] !== undefined && typeof it[k] !== 'boolean') err(sub(p, k), 'type', `must be true or false (got ${show(it[k])})`);
    if (it.required === true && it.stretch === true) err(p, 'conflict', 'an item cannot be both required and stretch');
    if (it.args !== undefined && !isObj(it.args)) err(sub(p, 'args'), 'type', 'must be a map of check arguments');
    if (it.check === undefined) err(sub(p, 'check'), 'missing_field', 'is required');
    else {
      const c = checkNode(it.check, sub(p, 'check'), env);
      if (c) {
        const args = { ...c.args, ...(isObj(it.args) ? it.args : {}) };
        checkAgainstRegistry(c.name, args, sub(p, 'check'), env);
        if (d.needGroup && c.name.startsWith(`${d.needGroup}.`)) hasGroup = true;
      }
    }
    const stretch = it.stretch === true || it.required === false;
    if (!stretch) { gating += 1; gatingWeight += typeof it.weight === 'number' && Number.isFinite(it.weight) && it.weight > 0 ? it.weight : (it.weight === undefined ? 1 : 0); }
  });
  if (gating === 0) err(path, 'no_gating', 'needs at least one item that is not stretch, otherwise nothing decides a pass');
  if (!hasGroup) err(path, 'no_group_check', `needs at least one ${d.needGroup}.* check`);
  env.rubrics.push({ path, gating, gatingWeight });
}

// ---- cross-field rules ------------------------------------------------------------------------------------

const has = (v, k) => isObj(v) && Object.hasOwn(v, k) && v[k] !== undefined && v[k] !== null;
const ids = (list) => (Array.isArray(list) ? list.filter(isObj).map((x) => x.id) : []);

function answerRule(body, path, env, { allowPreference }) {
  const { err } = env.r;
  if (!isObj(body)) return;
  const optionIds = new Set(ids(body.options));
  if (body.mode === 'preference') {
    if (!allowPreference) err(sub(path, 'mode'), 'enum', 'preference is not allowed here');
    if (has(body, 'answer')) err(sub(path, 'answer'), 'conflict', 'a preference question has no answer (it always passes)');
    return;
  }
  if (has(body, 'mode') && !has(body, 'answer')) err(sub(path, 'answer'), 'missing_field', 'is required unless mode is preference');
  if (Array.isArray(body.answer)) {
    for (const a of body.answer) if (typeof a === 'string' && !optionIds.has(a)) err(sub(path, 'answer'), 'unknown_ref', `${show(a)} is not an option id`);
    if (body.mode === 'single' && body.answer.length !== 1) err(sub(path, 'answer'), 'single_answer', `a single-answer question needs exactly one answer (got ${body.answer.length})`);
  }
}

const RULES = {
  qcAnswer(s, env) {
    answerRule(s, '', env, { allowPreference: true });
    if (has(s, 'stores') && s.mode !== 'preference') env.r.err('stores', 'conflict', 'only a preference question stores a choice');
    if (s.stores === 'instrument' && Array.isArray(s.options)) {
      for (const o of s.options) if (isObj(o) && !(typeof o.id === 'string' && /^(0|[1-9][0-9]{0,2})$/.test(o.id) && env.programs.has(Number(o.id)))) env.r.err('options', 'instrument', `option ${show(o.id)} must be the program number of an instrument in instruments.json when stores is instrument`);
    }
  },
  listenAnswer(s, env) { answerRule(s.question, 'question', env, { allowPreference: false }); },
  fillBlanks(s, env) {
    const { err } = env.r;
    if (typeof s.abc !== 'string' || !isObj(s.blanks)) return;
    const used = new Set([...s.abc.matchAll(/@\{([^}]*)\}/g)].map((m) => m[1]));
    if (!used.size) err('abc', 'no_blank', 'has no blank; write blanks as @{b1}');
    for (const u of used) if (!Object.hasOwn(s.blanks, u)) err('abc', 'unknown_ref', `blank @{${u}} has no entry in blanks`);
    for (const k of Object.keys(s.blanks)) {
      if (!used.has(k)) err(`blanks.${k}`, 'unused_blank', `is not used in abc (no @{${k}})`);
      const b = s.blanks[k];
      if (!isObj(b)) continue;
      const src = ['accept', 'regex', 'choices'].filter((x) => has(b, x));
      const bad = !(src.length === 1 && src[0] !== 'choices') && !(src.length === 2 && src.includes('accept') && src.includes('choices'));
      if (bad) err(`blanks.${k}`, 'blank_source', src.length ? `use accept, regex, or accept together with choices (found ${src.join(' and ')}; choices alone has no right answer)` : 'needs accept or regex (choices only together with accept)');
      if (has(b, 'regex')) { try { new RegExp(b.regex); } catch (e) { err(`blanks.${k}.regex`, 'regex', `is not a valid regular expression (${e.message})`); } }
      if (Array.isArray(b.accept) && Array.isArray(b.choices)) for (const a of b.accept) if (!b.choices.includes(a)) err(`blanks.${k}.accept`, 'unknown_ref', `${show(a)} is not one of the choices`);
    }
  },
  solutionIsString(s, env) { if (has(s, 'solution') && typeof s.solution !== 'string') env.r.err('solution', 'type', `must be ABC text for a ${s.type} step`); },
  startDiffers(s, env) {
    if (typeof s.abc === 'string' && typeof s.solution === 'string' && s.abc.trim() === s.solution.trim()) env.r.err('solution', 'same_as_start', 'is identical to abc; the starting text must fail what the solution passes');
  },
  fallbackAnswerKnown(s, env) {
    if (typeof s.fallbackAnswer === 'string' && Array.isArray(s.fallbackOptions) && !ids(s.fallbackOptions).includes(s.fallbackAnswer)) env.r.err('fallbackAnswer', 'unknown_ref', `${show(s.fallbackAnswer)} is not a fallbackOptions id`);
  },
  rhythmAbcMeter(s, env) {
    if (typeof s.abc !== 'string' || typeof s.meter !== 'string') return;
    const m = /^M:\s*([^\s%]+)/m.exec(s.abc);
    if (!m) return;
    const written = m[1] === 'C' ? '4/4' : m[1] === 'C|' ? '2/2' : m[1];
    if (written !== s.meter) env.r.err('abc', 'meter_mismatch', `has M:${m[1]} but the step's meter is ${show(s.meter)}; the tap grid would not match the notation`);
  },
  earPool(s, env) {
    // pool ids per kind live in ear.js (the generator and the content spec cannot disagree)
    if (typeof s.kind !== 'string' || !Array.isArray(s.pool)) return;
    for (const problem of poolProblems(s.kind, s.pool)) env.r.err('pool', 'unknown_ref', problem);
  },
  buildTarget(s, env) {
    const t = s.target;
    if (!isObj(t) || !['scale', 'chord', 'interval'].includes(t.kind) || typeof t.root !== 'string') return;
    if (has(t, 'quality') === has(t, 'pattern')) return; // reported by oneOf
    if (!expectedBuild(t)) env.r.err('target', 'build_target', `${show(t.quality ?? t.pattern)} is not a ${t.kind} the build exercise knows with root ${show(t.root)}`);
  },
  rubricPassAt(s, env) {
    const rb = env.rubrics.find((x) => x.path === 'rubric');
    if (has(s, 'passAt') && rb && rb.gating > 0 && rb.gatingWeight <= 0) env.r.err('rubric', 'zero_weight', 'with passAt the counted items need a total weight above 0');
  },
  matchItems(s, env) {
    if (!Array.isArray(s.categories)) return;
    const seen = new Set();
    for (const c of s.categories) for (const it of isObj(c) && Array.isArray(c.items) ? c.items : []) { if (seen.has(it)) env.r.err('categories', 'duplicate', `item ${show(it)} appears in more than one place`); seen.add(it); }
    for (const d of Array.isArray(s.distractors) ? s.distractors : []) if (seen.has(d)) env.r.err('distractors', 'duplicate', `distractor ${show(d)} is also a category item, so the step could not be solved`);
  },
  orderRefs(s, env) {
    const { err } = env.r;
    const have = new Set(ids(s.items));
    if (Array.isArray(s.answer)) {
      for (const a of s.answer) if (typeof a === 'string' && !have.has(a)) err('answer', 'unknown_ref', `${show(a)} is not an item id`);
      if (have.size && s.answer.length !== have.size) err('answer', 'answer_length', `must list every item exactly once (${have.size} items, ${s.answer.length} answers)`);
    }
    if (Array.isArray(s.constraints)) {
      const edges = new Map();
      for (const c of s.constraints) {
        if (!isObj(c)) continue;
        for (const k of ['before', 'after']) if (typeof c[k] === 'string' && !have.has(c[k])) err('constraints', 'unknown_ref', `${show(c[k])} is not an item id`);
        if (c.before === c.after) err('constraints', 'cycle', `${show(c.before)} cannot come before itself`);
        if (!edges.has(c.before)) edges.set(c.before, []);
        edges.get(c.before).push(c.after);
      }
      const state = new Map();
      const cyc = (n) => { if (state.get(n) === 1) return true; if (state.get(n) === 2) return false; state.set(n, 1); for (const m of edges.get(n) || []) if (cyc(m)) return true; state.set(n, 2); return false; };
      if ([...edges.keys()].some((n) => cyc(n))) err('constraints', 'cycle', 'the before/after constraints contradict each other (they form a cycle)');
    }
  },
  promptRefs(s, env) {
    const { err } = env.r;
    if (Array.isArray(s.requiredItems) && Array.isArray(s.checklist)) for (const r of s.requiredItems) if (!s.checklist.includes(r)) err('requiredItems', 'unknown_ref', `${show(r)} is not in checklist`);
    if (env.promptItems && Array.isArray(s.checklist)) for (const c of s.checklist) if (!env.promptItems.has(c)) err('checklist', 'unknown_ref', `${show(c)} is not an item of prompt-checklist.yml`);
    if (env.samples && Array.isArray(s.outputSamples)) for (const c of s.outputSamples) if (!env.samples.has(c)) err('outputSamples', 'unknown_ref', `${show(c)} is not a known output sample`);
    if (s.mode === 'repair' && !(Array.isArray(s.outputSamples) && s.outputSamples.length) && s.paste !== true) err('mode', 'repair_source', 'a repair step needs outputSamples or paste: true (something to repair)');
  },
  staffSpec(s, env) {
    const { err } = env.r;
    if (s.fallback === false) err('fallback', 'staff_fallback', 'cannot be false: the choice-button fallback is always on, so that no lesson depends on placing notes with the mouse');
    if (typeof s.key === 'string' && !keySignature(s.key)) err('key', 'staff_key', `${show(s.key)} needs double accidentals in its signature, which the staff widget does not draw; use another key`);
    if (s.rhythm === true && typeof s.targetAbc !== 'string') err('rhythm', 'staff_rhythm', 'needs targetAbc: plain targets carry no note values, so the lengths would never be graded');
    if (Array.isArray(s.targets) && s.targets.length > 64) err('targets', 'staff_targets', 'at most 64 targets (the staff input holds 64 notes)');
    if (s.mode === 'place' && isClef(s.clef) && Array.isArray(s.targets)) {
      for (const t of s.targets) { const n = parseName(t); if (n && positionOf(s.clef, n.letter, n.octave) === null) err('targets', 'staff_range', `${show(t)} is more than four ledger lines away from the ${s.clef} staff`); }
    }
    if (Array.isArray(s.choices)) {
      const names = s.choices.map((c) => parseName(c));
      s.choices.forEach((c, i) => { if (!names[i]) err('choices', 'staff_choice', `${show(c)} is not a pitch name such as E4 or Bb3`); });
    }
  },
  bookRefs(s, env) {
    for (const f of ['file', 'mergeFile']) if (typeof s[f] === 'string' && env.tunebooks && !env.tunebooks.has(s[f])) env.r.err(f, 'unknown_ref', `${s[f]} is not in data/tunebooks`);
    if (typeof s.mergeFile === 'string' && !(Array.isArray(s.tools) && s.tools.includes('merge'))) env.r.err('mergeFile', 'merge_tool', 'needs the merge tool in tools, or the learner could not use it');
  },
};

// ---- tokens -----------------------------------------------------------------------------------------------

const TOKEN_RE = /\{\{\s*([^{}]*?)\s*\}\}/g;

/**
 * Personalization tokens found in a text.
 * @param {string} text
 * @returns {string[]} token names in order, such as `['style']`, with unknown names included (the caller checks them)
 */
export function findTokens(text) {
  return typeof text === 'string' ? [...text.matchAll(TOKEN_RE)].map((m) => m[1]) : [];
}

/**
 * Validate the tokens in a piece of prose (a text block of a lesson).
 * @param {string} text the prose
 * @param {{file?:string, lesson?:string, field?:string, allowTokens?:boolean, tokenDefaults?:Record<string,string>}} [o]
 *   `allowTokens`: the block may carry `{{style}}`/`{{instrument}}` (prose of `prompt` and optional steps)
 * @returns {Array<object>} problems (see the file comment)
 */
export function validateProse(text, o) {
  o = isObj(o) ? o : {};
  const out = []; const r = reporter({ file: o.file, lesson: o.lesson }, out);
  tokenProblems(text, o.field || 'text', !!o.allowTokens, o.tokenDefaults, r);
  return out;
}

function tokenProblems(text, field, allowed, defaults, r) {
  for (const t of findTokens(text)) {
    if (!TOKENS.includes(t)) r.err(field, 'token_unknown', `{{${t}}} is not a token (use ${TOKENS.map((x) => `{{${x}}}`).join(' or ')})`);
    else if (!allowed) r.err(field, 'token_not_allowed', `{{${t}}} is only allowed in the prompt or task of a prompt step or an optional step`);
    else if (defaults && !(typeof defaults[t] === 'string' && defaults[t].trim())) r.err(field, 'token_no_default', `{{${t}}} has no default in course.yml`);
  }
}

function walkTokens(v, path, allowedAt, defaults, r, depth = 0) {
  if (depth > 40) return; // a YAML alias can make a value refer to itself
  if (typeof v === 'string') tokenProblems(v, path, allowedAt(path), defaults, r);
  else if (Array.isArray(v)) v.forEach((x, i) => walkTokens(x, `${path}[${i + 1}]`, allowedAt, defaults, r, depth + 1));
  else if (isObj(v)) for (const k of Object.keys(v)) walkTokens(v[k], path ? `${path}.${k}` : k, allowedAt, defaults, r, depth + 1);
}

// ---- public API -------------------------------------------------------------------------------------------

function programsOf(instruments) {
  const set = new Set(Array.isArray(instruments) ? instruments.filter((i) => isObj(i) && Number.isInteger(i.program) && !i.drums).map((i) => i.program) : []);
  if (!set.size) throw new TypeError('spec: options.instruments must be the contents of instruments.json (a non-empty array with at least one program)');
  return set;
}

const toSet = (x) => (x === undefined || x === null ? null : new Set(x));

/**
 * @typedef {object} SpecOptions
 * @property {Array<{program?:number, drums?:boolean}>} instruments contents of `instruments.json` (required; the drums entry has no program and is ignored)
 * @property {string} [file] file name used in messages
 * @property {Record<string,string>} [tokenDefaults] defaults from `course.yml`; when given, a used token must have one
 * @property {Iterable<string>} [promptItems] item ids of `prompt-checklist.yml`; when given, `checklist` ids are checked against it
 * @property {Iterable<string>} [outputSamples] sample ids; when given, `outputSamples` are checked against it
 * @property {Iterable<string>} [tunebooks] file names in `data/tunebooks`; when given, `book.file` is checked against it
 * @property {Iterable<string>} [glossary] defined glossary term ids (course-level check of front matter `glossary`)
 */

/**
 * Validate one exercise block.
 * @param {object} spec the parsed `exercise` fence
 * @param {SpecOptions & {lesson?:string, kind?:string, index?:number}} opts `lesson`: the id of the lesson the block belongs to (the step id
 *   must be `<lesson>-s<n>`); `kind`: `checkpoint` allows `points`; `index`: 0-based block position, used to name a step without a valid id
 * @returns {Array<{severity:string, code:string, file:(string|null), lesson:(string|null), step:(string|null), field:(string|null), message:string}>}
 */
export function validateExercise(spec, opts) {
  opts = isObj(opts) ? opts : {};
  const programs = programsOf(opts.instruments);
  const out = [];
  const stepName = isObj(spec) && typeof spec.id === 'string' && spec.id ? spec.id : `#${(opts.index ?? 0) + 1}`;
  const r = reporter({ file: opts.file, lesson: opts.lesson, step: stepName }, out);
  if (!isObj(spec)) { r.err(null, 'type', 'an exercise block must be a map of fields'); return out; }
  const env = { r, programs, rubrics: [], promptItems: toSet(opts.promptItems), samples: toSet(opts.outputSamples), tunebooks: toSet(opts.tunebooks) };

  const type = TYPES.includes(spec.type) ? spec.type : null;
  if (!type) {
    r.err('type', spec.type === undefined ? 'missing_field' : 'unknown_type', spec.type === undefined ? `is required (one of ${TYPES.join(', ')})` : `unknown type ${show(spec.type)} (use one of ${TYPES.join(', ')})`);
    return out;
  }
  const table = TYPE_TABLE[type];
  const desc = { t: 'object', label: `a ${type} step`, fields: { ...COMMON_FIELDS.fields, ...table.fields }, required: [...COMMON_FIELDS.required, ...table.required], oneOf: table.oneOf };
  objectFields(desc, spec, '', env, {});
  for (const name of table.rules || []) RULES[name](spec, env);

  // id convention: <lessonId>-s<n>
  if (typeof spec.id === 'string' && spec.id) {
    const parsed = isStepId(spec.id) ? parseId(spec.id) : null;
    if (!parsed) r.err('id', 'id_format', `${show(spec.id)} is not a step id (write ${opts.lesson || '<lesson id>'}-s<number>, numbered from 1 without leading zeros)`);
    else if (opts.lesson && parsed.parent !== opts.lesson) r.err('id', 'id_mismatch', `${show(spec.id)} does not belong to lesson ${opts.lesson} (expected ${opts.lesson}-s<number>)`);
  }
  if (has(spec, 'points') && opts.kind !== 'checkpoint') r.err('points', 'points_outside_checkpoint', 'points are only used in checkpoints');
  const needsAudio = AUDIO_TYPES.includes(type) || (type === 'qc' && isObj(spec.clip) && spec.clip.play === true);
  if (needsAudio && !has(spec, 'audioAlt')) r.err('audioAlt', 'audio_alt_missing', `is required for ${type === 'qc' ? 'a clip that plays automatically' : `${type} steps`}: a text alternative so the step works without sound`);
  // tokens: allowed only in prompt/task of prompt steps and optional steps
  const tokenOk = type === 'prompt' || spec.required === false;
  walkTokens(spec, '', (path) => tokenOk && (path === 'prompt' || path === 'task'), opts.tokenDefaults, r);
  return out;
}

/**
 * Validate lesson front matter.
 * @param {object} meta the parsed front matter
 * @param {SpecOptions} opts
 * @returns {Array<object>} problems (see `validateExercise`)
 */
export function validateFrontMatter(meta, opts) {
  opts = isObj(opts) ? opts : {};
  const out = [];
  const lessonId = isObj(meta) && typeof meta.id === 'string' ? meta.id : null;
  const r = reporter({ file: opts.file, lesson: lessonId }, out);
  if (!isObj(meta)) { r.err(null, 'type', 'the front matter must be a map of fields'); return out; }
  const env = { r, programs: new Set(), rubrics: [] };
  objectFields({ t: 'object', label: 'the lesson front matter', fields: FRONT_MATTER.fields, required: FRONT_MATTER.required }, meta, '', env, {});
  const kind = meta.kind === undefined ? 'lesson' : meta.kind;
  if (typeof meta.id === 'string') {
    const parsed = (kind === 'checkpoint' ? isCheckpointId(meta.id) : isLessonId(meta.id)) ? parseId(meta.id) : null;
    if (!parsed) r.err('id', 'id_format', `${show(meta.id)} is not ${kind === 'checkpoint' ? 'a checkpoint id (m<N>-cp, for example m3-cp)' : 'a lesson id (m<N>-l<M>, for example m3-l3; numbers start at 1, no leading zeros)'}`);
    else {
      if (Number.isInteger(meta.module) && parsed.module !== meta.module) r.err('module', 'module_mismatch', `module ${meta.module} does not match the id ${meta.id}`);
      if (kind === 'checkpoint' && (parsed.module < 2 || parsed.module > 9)) r.err('id', 'id_format', 'checkpoints exist for modules 2 to 9');
    }
  }
  if (kind === 'checkpoint' && meta.optional === true) r.err('optional', 'conflict', 'a checkpoint cannot be optional');
  if (lessonId && Array.isArray(meta.prereqs)) for (const p of meta.prereqs) if (p === lessonId) r.err('prereqs', 'prereq_self', 'a lesson cannot be its own prerequisite');
  if (Array.isArray(meta.prereqs)) for (const p of meta.prereqs) if (typeof p === 'string' && !isLessonId(p) && !isCheckpointId(p)) r.err('prereqs', 'id_format', `${show(p)} is not a lesson or checkpoint id`);
  if (opts.glossary && Array.isArray(meta.glossary)) { const g = new Set(opts.glossary); for (const t of meta.glossary) if (typeof t === 'string' && !g.has(t)) r.err('glossary', 'unknown_ref', `the term ${show(t)} is not defined in glossary.yml`); }
  walkTokens(meta, '', () => false, undefined, r);
  return out;
}

/**
 * Validate one lesson: front matter plus every exercise block, ids unique within the lesson, checkpoint weights.
 * @param {{file?:string, meta:object, exercises:object[]}} lesson `exercises` in order of appearance
 * @param {SpecOptions} opts
 * @returns {Array<object>} problems (see `validateExercise`)
 */
export function validateLesson(lesson, opts) {
  opts = isObj(opts) ? opts : {};
  const o = { ...opts, file: (lesson && lesson.file) || opts.file };
  const out = validateFrontMatter(lesson && lesson.meta, o);
  const meta = isObj(lesson && lesson.meta) ? lesson.meta : {};
  const kind = meta.kind === undefined ? 'lesson' : meta.kind;
  const lessonId = typeof meta.id === 'string' ? meta.id : undefined;
  const r = reporter({ file: o.file, lesson: lessonId }, out);
  const list = Array.isArray(lesson && lesson.exercises) ? lesson.exercises : [];
  const seen = new Set();
  list.forEach((ex, index) => {
    out.push(...validateExercise(ex, { ...o, lesson: lessonId, kind, index }));
    if (isObj(ex) && typeof ex.id === 'string') {
      if (seen.has(ex.id)) { reporter({ file: o.file, lesson: lessonId, step: ex.id }, out).err('id', 'duplicate_id', `step id ${ex.id} is used more than once in this lesson (ids must be unique and are never reused)`); }
      seen.add(ex.id);
    }
  });
  const gating = list.filter((e) => isObj(e) && e.required !== false);
  if (kind === 'checkpoint') {
    if (!gating.length) r.err('exercises', 'no_gating', 'a checkpoint needs at least one required step');
    else if (gating.every((e) => has(e, 'points') && !(e.points > 0))) r.err('points', 'zero_weight', 'the required steps have a total weight of 0, so the checkpoint can never pass');
  } else if (meta.optional !== true && kind === 'lesson' && list.length && !gating.length) {
    r.warn('exercises', 'only_optional_steps', 'this lesson has only optional steps, so it never blocks the next lesson; mark it optional: true or make a step required');
  }
  return out;
}

/**
 * Validate a whole course: every lesson plus the rules that need all lessons (unique lesson ids and step ids,
 * unique `order` within a module, prerequisites exist, one checkpoint per module).
 * @param {Array<{file?:string, meta:object, exercises:object[]}>} lessons
 * @param {SpecOptions} opts
 * @returns {{problems:Array<object>, errors:Array<object>, warnings:Array<object>, ok:boolean}}
 */
export function validateCourse(lessons, opts) {
  opts = isObj(opts) ? opts : {};
  const problems = [];
  const list = Array.isArray(lessons) ? lessons : [];
  for (const l of list) problems.push(...validateLesson(l, opts));
  const lessonIds = new Map(); const stepIds = new Map(); const orders = new Map(); const checkpoints = new Map();
  for (const l of list) {
    const meta = isObj(l && l.meta) ? l.meta : {};
    const file = l && l.file;
    const id = typeof meta.id === 'string' ? meta.id : null;
    if (!id) continue;
    const r = reporter({ file, lesson: id }, problems);
    if (lessonIds.has(id)) r.err('id', 'duplicate_id', `lesson id ${id} is already used by ${lessonIds.get(id) || 'another file'}`); else lessonIds.set(id, file);
    const okey = `${meta.module}:${meta.kind === 'checkpoint' ? 'cp' : 'l'}:${meta.order}`;
    if (Number.isInteger(meta.module) && Number.isInteger(meta.order)) {
      if (orders.has(okey)) r.err('order', 'duplicate_order', `order ${meta.order} in module ${meta.module} is already used by ${orders.get(okey)}`); else orders.set(okey, id);
    }
    if (meta.kind === 'checkpoint') {
      if (checkpoints.has(meta.module)) r.err('id', 'duplicate_checkpoint', `module ${meta.module} already has the checkpoint ${checkpoints.get(meta.module)}`); else checkpoints.set(meta.module, id);
    }
    for (const ex of Array.isArray(l.exercises) ? l.exercises : []) {
      if (!isObj(ex) || typeof ex.id !== 'string') continue;
      if (stepIds.has(ex.id) && stepIds.get(ex.id) !== id) reporter({ file, lesson: id, step: ex.id }, problems).err('id', 'duplicate_id', `step id ${ex.id} is also used in lesson ${stepIds.get(ex.id)}`);
      stepIds.set(ex.id, id);
    }
  }
  for (const l of list) {
    const meta = isObj(l && l.meta) ? l.meta : {};
    if (typeof meta.id !== 'string' || !Array.isArray(meta.prereqs)) continue;
    for (const p of meta.prereqs) if (typeof p === 'string' && (isLessonId(p) || isCheckpointId(p)) && !lessonIds.has(p)) reporter({ file: l.file, lesson: meta.id }, problems).err('prereqs', 'unknown_ref', `prerequisite ${p} is not a lesson of this course`);
  }
  const errors = problems.filter((p) => p.severity === 'error');
  return { problems, errors, warnings: problems.filter((p) => p.severity === 'warning'), ok: errors.length === 0 };
}
