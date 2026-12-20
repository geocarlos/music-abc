// Content lint (app plan 4.6). `lintLessons(ctx)` is the lint stage `compileContent` runs once the spec validation is
// clean (see `lintContent` in compile.mjs); `scanUrls` / `scanAssetUrls` are the external-address scan.
//
// The checks themselves are the runtime's: ABC is analysed with `createEngine(abcjs)` of the shared validators
// (pre-scan, abcjs warnings, bar lengths, `midi.programs.inBank`) and the defects, rubrics and build targets of a
// step run through the same registry, rubric and build grader the lessons use. Nothing is re-implemented here.
//
// What an ABC text may produce. Codes: every pre-scan code, `ABCJS_WARNING`, `BAR_LENGTH` (a bar, or the bars of two
// voices, that do not add up), plus codes that can never be declared (`NO_MUSIC`, `MIDI_PROGRAM_OUTSIDE_BANK`, ...).
//   - A "clean" text (example, solution, clip, fill answer, tunebook without a directive) must produce no error.
//   - A "start" text (`abc`, `startingAbc` of a step) may declare `expect: [codes]`; the declared codes must all
//     appear and no other error may (exact match). Pre-scan warnings are only reported (never errors), unless declared.
//   - A data file (data/tunebooks, data/ai-output-samples) declares its seeded defects with a comment line
//     `%lint-expect: X_DUPLICATE GLUED_TUNES`; a `book` step's own `expect` also counts for its `file`. Known limit:
//     every directive of a file is read and the union applies to the whole file, not to one tune (per-tune scoping
//     was judged too ambiguous: a comment before `X:1` is both the file header and tune 1). The compiler strips the
//     directive lines from the compiled tunebooks and samples, so learners never see them.
// Accessibility: step `audioAlt` is enforced by the spec stage; image alt text needs no check because the compiler
// rejects images outright (`image_not_allowed`), so no image can reach the lint.
// Warnings never fail the build: VOICE_NOT_DECLARED and other warn-level pre-scan codes, `MIDI_HEADER_PROGRAM` (a
// header `%%MIDI program` in a multi-voice tune: abcjs applies the last one to every voice), long text blocks,
// a prerequisite that is optional.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadAbcjs } from './load-abcjs.mjs';
import { createEngine, runRubric, render } from '../../src/music_abc/assets/js/validators/index.js';
import { PRESCAN_SEVERITY } from '../../src/music_abc/assets/js/validators/prescan.js';
import { validateOutput } from '../../src/music_abc/assets/js/validators/prompt-score.js';
import { EXPECT_CODES } from '../../src/music_abc/assets/js/validators/spec.js';
import { staffProblems } from '../../src/music_abc/assets/js/validators/staff.js';
import { buildModel } from '../../src/music_abc/assets/js/validators/model.js';
import { gradeBuild, expectedBuild } from '../../src/music_abc/assets/js/validators/build.js';
import { buildGrid, onsetsFromAbc, meterInfo } from '../../src/music_abc/assets/js/validators/rhythm.js';
import { fillTemplate, gradeFix, hasNestedQuantifier } from '../../src/music_abc/assets/js/validators/grade-edit.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
/** Lessons that may be `optional: true` (content plan 4.5 and 7.5). */
export const OPTIONAL_LESSONS = Object.freeze(['m4-l5', 'm7-l5']);
/** Text blocks longer than this (words) get a warning. */
export const MAX_WORDS = 120;
/** Most text or example blocks in a row without an exercise. */
export const MAX_PASSIVE = 3;

const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
let strings = null;
const getStrings = () => strings || (strings = JSON.parse(fs.readFileSync(path.join(HERE, '../../src/music_abc/assets/strings/en.json'), 'utf8')));

const problem = (severity, code, file, line, text) => ({ severity, code, file: file || null, line: line || null, message: `${file ? `${file}${line ? `:${line}` : ''}: ` : ''}${text}` });

// ---- external addresses -----------------------------------------------------------------------------------

/** Addresses that may appear: XML namespace URIs (identifiers, never fetched) and links the user opens by clicking. Add to this list only with a reason. */
export const URL_ALLOWLIST = Object.freeze([
  'http://www.w3.org/2000/svg', // SVG namespace (createElementNS)
  'http://www.w3.org/1999/xlink',
  'http://www.w3.org/1999/xhtml',
  'http://www.w3.org/XML/1998/namespace',
  'https://gratiosoft.com/contact', // the About panel's contact link: opened by the user's click, never fetched by the app
]);
const URL_RE = /\b(?:https?|ftp|wss?):\/\/[^\s"'<>)\]}`,;]*/gi;
// content only: bare "www." hosts and protocol-relative "//host.tld/..." addresses (the scheme is what the first pattern needs)
const LOOSE_RE = /\bwww\.[a-z0-9-]+\.[a-z]{2,}[^\s"'<>)\]}`,;]*|(?<![:\w/.])\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/[^\s"'<>)\]}`,;]*)?/gi;
const SCAN_EXT = /\.(?:js|mjs|css|html|json|svg|md|txt|abc|yml|yaml)$/i;
const SCAN_SKIP = new Set(['vendor', 'soundbank', 'content']); // directly under assets/: third-party code, generated sound bank, generated content
const SCAN_SKIP_FILES = new Set(['fonts/OFL.txt']); // the bundled font's licence names the upstream addresses; the rest of fonts/ is still scanned

/**
 * Find external addresses (http, https, ftp, ws, wss) in text files.
 * @param {Map<string,string>|Array<[string,string]>} files name to text
 * @param {{allow?:readonly string[], loose?:boolean}} [o] `allow`: allowed addresses (exact; none by default, so content may not use even a namespace URI);
 *   `loose`: also flag `www.host.tld` and protocol-relative `//host.tld` (content; assets would trip over comments)
 * @returns {Array<object>} one error problem per address, with file and line
 */
export function scanUrls(files, { allow = [], loose = false } = {}) {
  const out = [];
  for (const [name, text] of files) {
    String(text).split('\n').forEach((line, i) => {
      for (const m of [...line.matchAll(URL_RE), ...(loose ? line.matchAll(LOOSE_RE) : [])]) {
        const url = m[0].replace(/[.:]+$/, '');
        if (!allow.includes(url)) out.push(problem('error', 'external_url', name, i + 1, `the external address ${url} is not allowed (the app makes no remote calls; write the name of the site without the address, or add a namespace URI to URL_ALLOWLIST in tools/lib/lint.mjs for assets)`));
      }
    });
  }
  return out;
}

/**
 * Scan the shipped assets (not vendor, soundbank or generated content) for external addresses; the namespace allowlist applies here only.
 * @param {string} assetsDir `src/music_abc/assets`
 * @param {string} rootDir repository root, for the file names in messages
 * @returns {Array<object>} problems
 */
export function scanAssetUrls(assetsDir, rootDir) {
  const files = [];
  const walk = (dir, top) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.isDirectory()) { if (!(top && SCAN_SKIP.has(e.name))) walk(path.join(dir, e.name), false); } else if (e.isFile() && SCAN_EXT.test(e.name) && !SCAN_SKIP_FILES.has(path.relative(assetsDir, path.join(dir, e.name)).split(path.sep).join('/'))) {
        files.push([path.relative(rootDir, path.join(dir, e.name)).split(path.sep).join('/'), fs.readFileSync(path.join(dir, e.name), 'utf8').replace(/\r\n?/g, '\n')]);
      }
    }
  };
  if (fs.existsSync(assetsDir)) walk(assetsDir, true);
  return scanUrls(files, { allow: URL_ALLOWLIST });
}

// ---- ABC analysis -----------------------------------------------------------------------------------------

/** The seeded-defect directive of a data file; `compile.mjs` strips these lines from the compiled output. */
export const LINT_EXPECT = /^%\s*lint-expect:(.*)$/;
/** An AI-output sample also declares what the learner-facing `validateOutput` reports for it (every code, warnings included, exactly). */
export const OUTPUT_EXPECT = /^%\s*output-expect:(.*)$/;
/** Any directive line the compiler strips from shipped data files. */
export const DIRECTIVE = /^%\s*(?:lint|output)-expect:/;
const BAR_CHECKS =['bars.match', 'voices.aligned', 'voices.barCountEqual'];

/**
 * Analyse one ABC text with the shared validators.
 * @returns {Array<{code:string, severity:'error'|'warning', line:(number|undefined), message:string}>}
 */
function scanAbc(engine, text, { allowNoMusic = false } = {}) {
  const ctx = engine.analyze(text);
  const res = engine.check(ctx, [{ name: 'parse.noPrescanErrors', severity: 'warn' }, { name: 'parse.noWarnings' }, ...BAR_CHECKS.map((name) => ({ name })), { name: 'midi.programs.inBank' }]);
  const found = []; const seen = new Set();
  const add = (code, severity, line, message) => { const k = `${code}|${line}|${message}`; if (!seen.has(k)) { seen.add(k); found.push({ code, severity, line, message }); } };
  for (const r of res.results) {
    for (const i of r.issues) {
      const line = i.location && i.location.line;
      if (r.name === 'parse.noPrescanErrors') add(i.code, PRESCAN_SEVERITY[i.code] === 'error' ? 'error' : 'warning', line, i.message);
      else if (r.name === 'parse.noWarnings') add(i.code === 'parse.noWarnings.warning' ? 'ABCJS_WARNING' : 'ABC_MODEL_WARNING', 'error', line, i.message);
      else if (r.name === 'midi.programs.inBank') {
        if (!i.code.endsWith('.outside')) continue;
        // the model only knows the tune; point at the first `%%MIDI program <n>` line that carries the offending number
        const n = i.params && i.params.program;
        const at = String(text).split('\n').findIndex((l) => new RegExp(`^\\s*%%MIDI\\s+program\\s+(?:\\d+\\s+)?${n}\\b`).test(l));
        add('MIDI_PROGRAM_OUTSIDE_BANK', 'error', at >= 0 ? at + 1 : line, i.message);
      } // "none" is fine: most snippets set no instrument
      else if (i.code === 'notes.none' || i.code === 'no_tune') { if (!allowNoMusic) add(i.code === 'no_tune' ? 'NO_TUNE' : 'NO_MUSIC', 'error', line, i.message); }
      else if (/^bars\.match\.|^voices\./.test(i.code)) add('BAR_LENGTH', 'error', line, i.message);
      else add(i.code.toUpperCase().replace(/\W+/g, '_'), 'error', line, i.message);
    }
  }
  for (const t of ctx.model.tunes) {
    const melodic = (t.voices || []).filter((v) => v.bars.length && !v.percussion);
    if (melodic.length > 1 && melodic.some((v) => v.programSource === 'tune')) {
      add('MIDI_HEADER_PROGRAM', 'warning', t.startLine, 'a %%MIDI program in the tune header applies to every voice (abcjs keeps the last one); repeat each V: line in the body and put %%MIDI program after it');
    }
  }
  return found;
}

// ---- where things are -------------------------------------------------------------------------------------

/** Line (1-based, in the lesson file) of the YAML key `key` inside the exercise fence that starts at `fenceLine`; block scalars map line n of the text to line + n. */
function fieldLoc(fileText, fenceLine, key, snippet) {
  const lines = String(fileText).split('\n');
  const first = String(snippet || '').split('\n')[0].trim();
  const re = new RegExp(`^\\s*(?:-\\s*)?${key}:\\s*(.*)$`);
  let fallback = null;
  for (let i = fenceLine; i < lines.length && !/^\s*```/.test(lines[i]); i++) {
    const m = re.exec(lines[i]);
    if (!m) continue;
    const block = /^[|>][-+0-9]*\s*(?:#.*)?$/.test(m[1]);
    if (block && first && (lines[i + 1] || '').trim() === first) return { line: i + 1, block };
    if (!fallback) fallback = { line: i + 1, block };
  }
  return fallback || { line: fenceLine, block: false };
}

function frontLine(text, key) {
  const lines = String(text).split('\n');
  for (let i = 1; i < lines.length && lines[i] !== '---'; i++) if (new RegExp(`^${key}:`).test(lines[i])) return i + 1;
  return 2;
}

// ---- the lint ---------------------------------------------------------------------------------------------

class Report {
  constructor() { this.list = []; }
  err(code, file, line, text) { this.list.push(problem('error', code, file, line, text)); }
  warn(code, file, line, text) { this.list.push(problem('warning', code, file, line, text)); }
  add(severity, code, file, line, text) { this.list.push(problem(severity, code, file, line, text)); }
}

/** Report what `found` says about a text; `expect` is the declared code list of a start text (none for a clean text). */
function judge(rep, where, found, expect) {
  const declared = new Set(expect || []);
  for (const f of found) {
    if (declared.has(f.code)) continue;
    const hint = declared.size ? ` (this text declares expect: ${[...declared].join(', ')})` : '';
    rep.add(f.severity, f.code, where.file, where.lineOf(f.line), `${where.who}: ${f.message}${hint}`);
  }
  const codes = new Set(found.map((f) => f.code));
  for (const c of declared) if (!codes.has(c)) rep.err('expect_missing', where.file, where.lineOf(), `${where.who}: declares expect ${c} but the text does not produce it (an \`expect\` list must match exactly; remove the code or restore the defect)`);
}

const normCheck = (c) => (typeof c === 'string' ? { name: c } : c);
const failedText = (r) => (r.messages && r.messages[0]) || r.name;

function lintStep(rep, l, b, ctx, engineFor, fileExpect) {
  const spec = b.spec; const type = spec.type; const fileText = ctx.files.get(l.file);
  const eng = engineFor(typeof spec.abc === 'string' ? spec.abc : undefined);
  const whereOf = (field, snippet, extra = '') => {
    const loc = fieldLoc(fileText, b._line, field.replace(/^.*\./, '').replace(/\[\d+\]/g, ''), snippet);
    return { file: l.file, who: `step ${spec.id} (${type}), field ${field}${extra}`, lineOf: (n) => (loc.block ? loc.line + (n || 1) : loc.line) };
  };
  const at = (field) => whereOf(field, spec[field]);
  const check = (field, text, expect, o, extra) => judge(rep, whereOf(field, text, extra), scanAbc(eng, text, o), expect);
  let startUsed = false;
  if (type !== 'fill') {
    for (const f of ['abc', 'startingAbc']) if (typeof spec[f] === 'string') { startUsed = true; check(f, spec[f], spec.expect, { allowNoMusic: type === 'write' }); }
    if (type === 'book' && typeof spec.file === 'string') { startUsed = true; if (spec.expect) fileExpect.set(`data/tunebooks/${spec.file}`, spec.expect); }
  }
  if (spec.expect && !startUsed) rep.err('expect_unused', l.file, b._line, `step ${spec.id}: expect only applies to the starting ABC (abc, startingAbc or a book file); this step has none that can be checked`);
  if (typeof spec.solution === 'string') check('solution', spec.solution);
  if (isObj(spec.clip) && typeof spec.clip.abc === 'string') check('clip.abc', spec.clip.abc);
  if (typeof spec.targetAbc === 'string') check('targetAbc', spec.targetAbc);
  if (type === 'staff') for (const p of staffProblems(spec, { abcjs: loadAbcjs(), buildModel })) rep.add(p.severity, p.code, l.file, at(p.field).lineOf(), `step ${spec.id} (staff), field ${p.field} (${p.code}): ${p.message}`);
  if (Array.isArray(spec.fallbackOptions)) spec.fallbackOptions.forEach((o, i) => { if (isObj(o) && typeof o.abc === 'string') check(`fallbackOptions[${i + 1}].abc`, o.abc); });

  if (type === 'fill' && typeof spec.abc === 'string' && isObj(spec.blanks)) {
    for (const [k, bl] of Object.entries(spec.blanks)) if (isObj(bl) && typeof bl.regex === 'string' && hasNestedQuantifier(bl.regex)) rep.err('fill_regex_nested', l.file, b._line, `step ${spec.id}: blank ${k} has a regex with a nested quantifier (such as (a+)+), which can run very slowly; rewrite it without repeating a repeated group`);
    const first = (k) => (Array.isArray(spec.blanks[k].accept) && spec.blanks[k].accept.length ? spec.blanks[k].accept[0] : null);
    const texts = new Map();
    for (const [k, bl] of Object.entries(spec.blanks)) {
      if (!isObj(bl) || !Array.isArray(bl.accept)) { rep.warn('fill_unchecked', l.file, b._line, `step ${spec.id}: blank ${k} has a regex but no accept list, so no filled-in answer can be parsed; add the answers you expect to accept`); continue; }
      for (const v of bl.accept) {
        // a regex-only blank has no known answer: leave it empty while the blanks with accept values are checked
        // the runtime's substitution (normalised values), so the lint parses exactly what the fill widget grades
        const others = Object.fromEntries(Object.keys(spec.blanks).map((n) => [n, first(n) ?? '']));
        texts.set(fillTemplate(spec.abc, spec.blanks, { ...others, [k]: v }), ` with blank ${k} = ${JSON.stringify(v)}`);
      }
    }
    for (const [text, extra] of texts) check('abc', text, undefined, undefined, extra);
  }

  if (type === 'fix' && typeof spec.abc === 'string' && typeof spec.solution === 'string' && Array.isArray(spec.defects)) {
    const checks = spec.defects.map((d) => normCheck(d.check));
    const sol = eng.check(spec.solution, checks);
    sol.results.forEach((r, i) => { if (!r.pass) rep.err('solution_fails', l.file, at('solution').lineOf(), `step ${spec.id}: the solution still fails the defect "${spec.defects[i].id}" (${spec.defects[i].label}): ${failedText(r)}`); });
    // the whole runtime rule (defects, no warnings, no new defect, compareToSolution), not only the defect checks
    if (sol.pass) { const g = gradeFix(eng, spec, spec.solution); if (!g.passed) rep.err('solution_fails', l.file, at('solution').lineOf(), `step ${spec.id}: the solution does not pass the fix grading: ${g.extra.map((e) => e.message).join('; ')}`); }
    const start = eng.check(spec.abc, checks);
    const coversBars = checks.some((c) => /^(?:bar|bars|voices)\./.test(c.name));
    if (!coversBars && !eng.check(spec.abc, ['bars.match', 'voices.aligned', 'voices.barCountEqual'].map((name) => ({ name }))).pass) rep.warn('start_unlisted_issue', l.file, at('abc').lineOf(), `step ${spec.id}: the starting ABC has bar-length or voice problems that no defect covers; list one as a defect, or the learner cannot know to fix it`);
    if (start.results.every((r) => r.pass)) rep.err('start_passes', l.file, at('abc').lineOf(), `step ${spec.id}: the starting ABC already passes every defect check, so there is nothing to fix`);
    else start.results.forEach((r, i) => { if (r.pass) rep.warn('defect_absent', l.file, at('abc').lineOf(), `step ${spec.id}: the defect "${spec.defects[i].id}" does not show in the starting ABC (its check already passes)`); });
  }
  if (type === 'write' && typeof spec.solution === 'string' && Array.isArray(spec.rubric)) {
    const opts = { passAt: spec.passAt };
    const sol = runRubric(eng.analyze(spec.solution), spec.rubric, opts);
    for (const p of sol.problems) rep.err('rubric_problem', l.file, b._line, `step ${spec.id}: rubric ${p.detail}`);
    if (!sol.passed) rep.err('solution_fails', l.file, at('solution').lineOf(), `step ${spec.id}: the solution does not pass its own rubric (${sol.percent}%): ${sol.results.filter((r) => !r.ok).map((r) => `${r.label}: ${r.message}`).join('; ')}`);
    if (runRubric(eng.analyze(typeof spec.abc === 'string' ? spec.abc : ''), spec.rubric, opts).passed) rep.err('start_passes', l.file, at('abc').lineOf(), `step ${spec.id}: the starting text already passes the rubric, so there is nothing to write`);
  }
  if (type === 'rhythm') {
    const abcjs = loadAbcjs();
    let grid = null;
    try { grid = buildGrid(spec, { abcjs }); } catch (e) { rep.err('rhythm_grid', l.file, b._line, `step ${spec.id}: ${e.message}`); }
    if (grid) for (const p of grid.problems) rep.err('rhythm_grid', l.file, b._line, `step ${spec.id}: the rhythm grid is unusable: ${p}`);
    const answer = Array.isArray(spec.fallbackOptions) ? spec.fallbackOptions.find((o) => isObj(o) && o.id === spec.fallbackAnswer) : null;
    const info = meterInfo(spec.meter);
    if (grid && grid.onsets.length && answer && typeof answer.abc === 'string' && info) {
      const got = onsetsFromAbc(answer.abc, info.wholePerBeat, abcjs).onsets;
      const span = (Math.floor((got[got.length - 1] || 0) / info.beatsPerBar + 1e-9) + 1) * info.beatsPerBar;
      const want = grid.onsets.filter((x) => x < span - 1e-9);
      if (got.length !== want.length || got.some((x, i) => Math.abs(x - want[i]) > 1e-6)) {
        rep.warn('rhythm_fallback_mismatch', l.file, b._line, `step ${spec.id}: the fallback answer "${spec.fallbackAnswer}" does not have the same onsets as the tapped rhythm (it has beats ${got.join(', ')}; the step expects ${want.join(', ')})`);
      }
    }
  }
  if (type === 'build' && isObj(spec.target) && expectedBuild(spec.target)) {
    const o = { acceptEnharmonic: spec.acceptEnharmonic, octaveAgnostic: spec.octaveAgnostic, rootPosition: spec.rootPosition };
    const sol = gradeBuild(spec.target, expectedBuild(spec.target).notes.map((n) => n.name), o);
    if (!sol.ok) rep.err('solution_fails', l.file, b._line, `step ${spec.id}: the expected notes do not pass the step's own grading: ${sol.issues.map((i) => render(i, getStrings())).join('; ')}`);
    if (gradeBuild(spec.target, [], o).ok) rep.err('start_passes', l.file, b._line, `step ${spec.id}: an empty answer passes the build target`);
  }
  if (type === 'live' && isObj(spec.goal) && typeof spec.abc === 'string' && Array.isArray(spec.goal.checks) && eng.check(spec.abc, spec.goal.checks.map(normCheck)).pass) {
    rep.warn('goal_met_at_start', l.file, b._line, `step ${spec.id}: the goal checks already pass on the starting ABC`);
  }
}

function lintStructure(rep, l, ctx) {
  const { meta, blocks, file } = l; const text = ctx.files.get(file);
  const lineOf = (b) => b._line || 1;
  let run = 0; let runStart = 0;
  blocks.forEach((b, i) => {
    if (b.kind === 'exercise') { run = 0; return; }
    if (run === 0) runStart = i;
    run += 1;
    if (run === MAX_PASSIVE + 1) rep.err('interleave', file, lineOf(blocks[runStart]), `more than ${MAX_PASSIVE} text or example blocks in a row without an exercise (from block ${runStart + 1}); add a step`);
    if (b.kind === 'text') {
      const words = (b._src || '').split(/\s+/).filter(Boolean).length;
      if (words > MAX_WORDS) rep.warn('long_text', file, lineOf(b), `block ${i + 1}: text of ${words} words (aim for at most ${MAX_WORDS}); split it or cut it`);
    }
  });
  const keyPoints = blocks.filter((b) => b.kind === 'text' && b.keyPoint);
  const exercises = blocks.filter((b) => b.kind === 'exercise').length;
  if (keyPoints.length > 0 && exercises * 3 < keyPoints.length) rep.err('exercise_ratio', file, lineOf(keyPoints[0]), `${keyPoints.length} key point(s) but ${exercises} exercise(s): at least 1 exercise per 3 key points`);
  if (!Array.isArray(meta.objectives) || !meta.objectives.length) rep.err('objectives_missing', file, frontLine(text, 'objectives'), `lesson ${meta.id}: objectives are required (what the learner will be able to do)`);
  if (meta.optional === true && !OPTIONAL_LESSONS.includes(meta.id)) rep.err('optional_not_allowed', file, frontLine(text, 'optional'), `lesson ${meta.id}: only ${OPTIONAL_LESSONS.join(' and ')} may be optional: true (use required: false on a step for a stretch task)`);
}

/** The learner-facing report of an AI-output sample must be what its `%output-expect:` lines declare (a clean sample declares none: write `%output-expect:`). A sample with no such line is not checked. */
function lintSampleOutput(rep, engine, rel, text) {
  const lines = text.split(/\r?\n/);
  const at = lines.findIndex((l) => OUTPUT_EXPECT.test(l));
  if (at < 0) return; // optional for lint (older fixtures); tests/js/prompt-samples.test.js requires it for every shipped sample
  const declared = new Set(lines.flatMap((l) => (OUTPUT_EXPECT.exec(l) || [, ''])[1].split(/[\s,]+/).filter(Boolean)));
  const shipped = lines.filter((l) => !DIRECTIVE.test(l)).join(String.fromCharCode(10));
  const found = new Set(validateOutput(shipped, { engine, maxProblems: 200 }).problems.map((p) => p.code));
  const extra = [...found].filter((c) => !declared.has(c)); const missing = [...declared].filter((c) => !found.has(c));
  if (extra.length || missing.length) rep.err('output_expect', rel, at + 1, `the sample's output report does not match its %output-expect: line${extra.length ? `; undeclared: ${extra.join(', ')}` : ''}${missing.length ? `; declared but not reported: ${missing.join(', ')}` : ''}`);
}

/**
 * The lint stage.
 * @param {{lessons:Array<object>, files:Map<string,string>, instruments:object[]}} ctx see `lintContent` in compile.mjs
 * @returns {Array<object>} problems
 */
export function lintLessons(ctx) {
  const rep = new Report();
  const abcjs = loadAbcjs();
  const engineFor = (original) => createEngine(abcjs, { strings: getStrings(), settings: { instruments: ctx.instruments, original } });
  const plain = engineFor();
  const index = new Map(ctx.lessons.map((l, i) => [l.meta.id, i]));
  const byId = new Map(ctx.lessons.map((l) => [l.meta.id, l]));
  const fileExpect = new Map();

  ctx.lessons.forEach((l, pos) => {
    lintStructure(rep, l, ctx);
    for (const p of l.meta.prereqs || []) {
      if (!index.has(p)) continue; // reported by the spec
      const line = frontLine(ctx.files.get(l.file), 'prereqs');
      if (index.get(p) >= pos) rep.err('prereq_order', l.file, line, `lesson ${l.meta.id}: prerequisite ${p} does not come before it in the course (modules in order, lessons by order, the checkpoint last)`);
      else if (byId.get(p).meta.optional === true) rep.warn('prereq_optional', l.file, line, `lesson ${l.meta.id}: prerequisite ${p} is optional, so it can be skipped`);
    }
    l.blocks.forEach((b, i) => {
      if (b.kind === 'example') judge(rep, { file: l.file, who: `block ${i + 1} (abc example)`, lineOf: (n) => b._line + (n || 0) }, scanAbc(plain, b.abc), undefined);
      else if (b.kind === 'exercise') lintStep(rep, l, b, ctx, engineFor, fileExpect);
    });
  });

  for (const [rel, text] of ctx.files) {
    if (!/^data\/(?:tunebooks|ai-output-samples)\/[^/]+\.abc$/.test(rel)) continue;
    const declared = [...(fileExpect.get(rel) || [])];
    text.split('\n').forEach((l, i) => {
      const m = LINT_EXPECT.exec(l);
      if (!m) return;
      for (const c of m[1].split(/[\s,]+/).filter(Boolean)) {
        if (!EXPECT_CODES.includes(c)) rep.err('expect_code', rel, i + 1, `${JSON.stringify(c)} is not an expect code (use ${EXPECT_CODES.join(', ')})`);
        declared.push(c);
      }
    });
    judge(rep, { file: rel, who: 'data file', lineOf: (n) => n || 1 }, scanAbc(plain, text), declared.filter((c) => EXPECT_CODES.includes(c)));
    if (rel.startsWith('data/ai-output-samples/')) lintSampleOutput(rep, plain, rel, text);
  }
  rep.list.push(...scanUrls(ctx.files, { loose: true }));
  return rep.list;
}
