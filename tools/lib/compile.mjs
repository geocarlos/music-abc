// Content compiler (app plan 4.3 and 4.4): pure functions that turn the source files of `content/` (Markdown with
// YAML front matter, YAML data, ABC fixtures) into the compiled artifact the app loads (JSON, sanitized HTML, ABC).
// Nothing here touches the disk except `readSource` and `writeOutputs`; `compileContent` takes a map of files and
// returns a map of files, so build, lint and tests share it. The runtime needs no Markdown or YAML parser: prose is
// rendered to HTML here, raw HTML, images and every link except an internal `#/...` route are rejected here.
//
// Plain text: every string in the output except `blocks[].html`, `blocks[].promptHtml` and the cheat sheet HTML is PLAIN
// TEXT (hints, success, feedback, options, tasks, glossary, checklist labels, ...). The build rejects raw HTML in
// them (`<` followed by a letter, `/`, `!` or `?`), and the runtime must still set them with `textContent`, never
// `innerHTML`. ABC fields (`abc`, `solution`, ...) are exempt because ABC can contain `<`.
//
// Output safety: `writeOutputs` refuses an output directory that equals, contains or lies inside the source, builds the
// new output in a sibling staging directory and swaps it in, and refuses an existing output directory that holds
// files it did not produce (so it never deletes foreign files). The previous output survives a failed build.
//
// Determinism: object keys are sorted in every JSON file (array order is kept, it is meaningful), line endings are
// `\n`, there are no timestamps or absolute paths, and `contentVersion` is a sha256 over all other output files.
//
// Source layout (app plan 4.2):
//   course.yml                       {title?, tokens?: {style: {default}, instrument: {default}}, modules: [{id: m2, title, color?, icon?, estimatedMinutes?, video?: {minutes, lessons?: {m2-l1: "0:15-1:03"}}}]}
//   m<NN>-<name>/*.md                lessons and the checkpoint (module directory matched by its number)
//   data/glossary.yml                [{id, term, definition}]
//   data/prompt-checklist.yml        {items: [{id, label, hint?, weight?, required?, min?, rules: [{label?, regex? | keywords?, flags?}]}]} (rules: validators/prompt-score.js)
//   data/cheatsheets/<name>.md       Markdown, compiled to HTML
//   data/ai-output-samples/<id>.abc  compiled to samples/<id>.json {id, abc}, plus samples/index.json {samples: [id...]} (declare the output with `%output-expect:`, see lint.mjs)
//   data/tunebooks/<name>.abc        copied (without `%lint-expect:` directive lines)
//
// The lint stage (task 17, `lint.mjs`) hooks in through `options.lint` (default `lintContent`).
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import yaml from 'js-yaml';
import MarkdownIt from 'markdown-it';
import { validateCourse, validateProse, TOKENS } from '../../src/music_abc/assets/js/validators/spec.js';
import { validateChecklist } from '../../src/music_abc/assets/js/validators/prompt-score.js';
import { isModuleId, isLessonId, isCheckpointId } from '../../src/music_abc/assets/js/validators/progress-rules.js';
import { lintLessons, DIRECTIVE } from './lint.mjs';

/** Version of the manifest layout. */
export const SCHEMA = 1;

const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const SAFE_NAME = /^[A-Za-z0-9][A-Za-z0-9_-]{0,59}$/; // ids inside YAML data
const FILE_STEM = /^[a-z0-9][a-z0-9-]{0,59}$/; // output file names: lowercase, so they are safe on case-insensitive disks
const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/; // Windows device names
const RAW_HTML = /<[A-Za-z/!?]/;
const ABC_KEYS = new Set(['abc', 'solution', 'startingAbc', 'targetAbc']);
const TERM_ID = /^[a-z0-9][a-z0-9-]{0,59}$/;
const DEAD_LINK = /\]\(\s*<?\s*(?:javascript|vbscript|data|file):|\]:\s*(?:javascript|vbscript|data|file):/i;
const ROUTE = /^#\/[^\s\u0000-\u001f]*$/;

// ---- problems ---------------------------------------------------------------------------------------------

/**
 * @typedef {object} Problem
 * @property {'error'|'warning'} severity
 * @property {string} code
 * @property {string|null} file source file, relative to `src`, with `/` separators
 * @property {number|null} line 1-based line in that file, when known
 * @property {string} message full text, starting with `file:line`
 */

function problem(severity, code, file, line, text) {
  const where = file ? `${file}${line ? `:${line}` : ''}: ` : '';
  return { severity, code, file: file || null, line: line || null, message: `${where}${text}` };
}

/** 1-based line of the first `id: <id>` (or `- id: <id>`) line in a YAML text, or null. */
function idLine(text, id) {
  const re = new RegExp(`^\\s*(?:-\\s*)?id:\\s*["']?${String(id).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["']?\\s*(?:#.*)?$`);
  const i = String(text).split('\n').findIndex((l) => re.test(l));
  return i < 0 ? null : i + 1;
}

/** Add a line to a problem that came from the spec validators (their message starts with the file name). */
function withLine(p, line) {
  if (!line) return { ...p, line: null };
  const msg = p.file && p.message.startsWith(p.file) ? `${p.file}:${line}${p.message.slice(p.file.length)}` : p.message;
  return { ...p, line, message: msg };
}

// ---- Markdown ---------------------------------------------------------------------------------------------

// The detector parses with html enabled so raw HTML shows up as tokens we can reject with a line number
// (html:false would silently turn it into text). Rendering always goes through the html:false instance.
const detector = new MarkdownIt({ html: true, linkify: false, typographer: false });
const renderer = new MarkdownIt({ html: false, linkify: false, typographer: false });

function walkTokens(tokens, fn, line) {
  for (const t of tokens) {
    const here = t.map ? t.map[0] : line;
    fn(t, here);
    if (t.children) walkTokens(t.children, fn, here);
  }
}

/**
 * Reject everything the lesson Markdown subset forbids.
 * @param {object[]} tokens markdown-it tokens (parsed with html enabled)
 * @param {{file:string, lineBase:number, problems:Problem[]}} ctx `lineBase`: line of the first line of the parsed text, minus 1
 */
function sanitizeTokens(tokens, ctx) {
  const bad = (code, line, text) => ctx.problems.push(problem('error', code, ctx.file, ctx.lineBase + (line || 0) + 1, text));
  walkTokens(tokens, (t, line) => {
    if (t.type === 'html_block' || t.type === 'html_inline') {
      bad('raw_html', line, `raw HTML is not allowed (${JSON.stringify(t.content.trim().slice(0, 40))}); use Markdown, or put code in backticks`);
    } else if (t.type === 'image') {
      bad('image_not_allowed', line, 'images are not allowed in content (describe it in text or use an abc example)');
    } else if (t.type === 'link_open') {
      const href = t.attrGet('href') || '';
      if (!ROUTE.test(href)) bad('bad_link', line, `link ${JSON.stringify(href.slice(0, 60))} is not allowed: only internal routes such as #/lesson/m2-l1/1 can be linked`);
    } else if (t.type === 'text' && DEAD_LINK.test(t.content)) {
      // markdown-it refuses to build a link for these schemes and leaves the source as text; fail instead of shipping a dead link
      bad('bad_link', line, `a link with a script, data or file address is not allowed (${JSON.stringify(t.content.trim().slice(0, 40))})`);
    } else if (t.type === 'fence' && t.level > 0 && /^(exercise|abc)\b/.test(t.info.trim())) {
      bad('nested_fence', line, `an ${t.info.trim().split(/\s+/)[0]} block must start at the left margin, not inside a list or quote`);
    }
  }, 0);
}

function renderTokens(tokens) {
  return renderer.renderer.render(tokens, renderer.options, {});
}

/**
 * Compile a whole Markdown document (cheat sheets) to sanitized HTML.
 * @param {string} text Markdown source
 * @param {string} file file name for messages
 * @param {Problem[]} problems receives errors
 * @returns {string} HTML (empty when problems were added)
 */
export function markdownToHtml(text, file, problems) {
  const env = {};
  const tokens = detector.parse(text, env);
  const before = problems.length;
  sanitizeTokens(tokens, { file, lineBase: 0, problems });
  return problems.length > before ? '' : renderTokens(tokens);
}

/** Inline Markdown (the `prompt` field of an exercise) to sanitized HTML; `lineBase` is the 1-based line of the text minus 1. */
function inlineToHtml(text, file, lineBase, problems) {
  const tokens = detector.parseInline(text, {});
  const before = problems.length;
  sanitizeTokens(tokens, { file, lineBase, problems });
  return problems.length > before ? '' : renderTokens(tokens);
}

// ---- YAML -------------------------------------------------------------------------------------------------

/** True when two places of a parsed YAML value are the same object: an anchor and alias (or a cycle). */
function hasSharedRefs(root) {
  const seen = new Set();
  const visit = (v) => {
    if (v === null || typeof v !== 'object') return false;
    if (seen.has(v)) return true;
    seen.add(v);
    return (Array.isArray(v) ? v : Object.values(v)).some(visit);
  };
  return visit(root);
}

/**
 * Parse YAML with the core schema (no timestamps, binary, merge keys or custom tags), rejecting anchors and aliases
 * and duplicate keys (js-yaml itself throws on those).
 * @param {string} text YAML source
 * @param {string} file name for messages
 * @param {number} lineBase 1-based line of the first YAML line, minus 1
 * @param {Problem[]} problems receives errors
 * @returns {{ok:boolean, value:any}}
 */
export function parseYaml(text, file, lineBase, problems) {
  let value;
  try {
    value = yaml.load(text, { schema: yaml.CORE_SCHEMA });
  } catch (e) {
    const line = e && e.mark ? lineBase + e.mark.line + 1 : lineBase + 1;
    problems.push(problem('error', 'yaml', file, line, `invalid YAML: ${e && e.reason ? e.reason : String(e && e.message).split('\n')[0]}`));
    return { ok: false, value: undefined };
  }
  if (hasSharedRefs(value)) {
    problems.push(problem('error', 'yaml_alias', file, lineBase + 1, 'YAML anchors and aliases (&name, *name) are not allowed; write the value out'));
    return { ok: false, value: undefined };
  }
  return { ok: true, value };
}

// ---- deterministic JSON -----------------------------------------------------------------------------------

function sortKeys(v) {
  if (Array.isArray(v)) return v.map(sortKeys);
  if (isObj(v)) { const o = {}; for (const k of Object.keys(v).sort()) if (v[k] !== undefined) o[k] = sortKeys(v[k]); return o; }
  return v;
}

/** JSON with sorted keys, 2-space indent and a final newline. @param {unknown} v @returns {string} */
export function stableJson(v) {
  return `${JSON.stringify(sortKeys(v), null, 2)}\n`;
}

const sha256 = (s) => createHash('sha256').update(s).digest('hex');

// ---- lint hook --------------------------------------------------------------------------------------------

/**
 * The lint stage (task 17, `tools/lib/lint.mjs`). `compileContent` calls it once the spec validation is clean and
 * writes nothing when it returns an error.
 * @param {{course:object, lessons:Array<{file:string, meta:object, exercises:object[], blocks:object[], lines:Map<string,number>}>, files:Map<string,string>, instruments:object[]}} ctx
 *   `course`: the parsed `course.yml`; `lessons`: parsed lessons in course order (a module's checkpoint last), with their compiled `blocks`; `files`: every source file (LF text)
 * @returns {Problem[]} problems with `severity` `error` or `warning`
 */
export function lintContent(ctx) {
  return lintLessons(ctx);
}

// ---- reading and writing ----------------------------------------------------------------------------------

const SOURCE_EXT = /\.(md|yml|abc)$/;

/**
 * Read every source file under `src` as LF text (BOM stripped, CRLF normalised).
 * @param {string} src directory; a missing directory gives an empty map
 * @returns {Map<string,string>} posix relative path to text, sorted by path
 */
export function readSource(src) {
  const files = new Map();
  if (!fs.existsSync(src) || !fs.statSync(src).isDirectory()) return files;
  const walk = (dir, rel) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) walk(path.join(dir, e.name), r);
      else if (e.isFile() && SOURCE_EXT.test(e.name)) files.set(r, normalizeText(fs.readFileSync(path.join(dir, e.name), 'utf8')));
    }
  };
  walk(src, '');
  return new Map([...files].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

/** @param {string} s @returns {string} the text without BOM and with `\n` line ends */
export function normalizeText(s) {
  return s.replace(/^﻿/, '').replace(/\r\n?/g, '\n');
}

const MANAGED_DIRS = new Map([['lessons', /\.json$/], ['cheatsheets', /\.html$/], ['samples', /\.json$/], ['tunebooks', /\.abc$/]]);
const MANAGED_FILES = ['manifest.json', 'glossary.json', 'prompt-checklist.json'];

/** Real path of `p` even when it does not exist yet (the nearest existing ancestor is resolved). */
function realish(p) {
  const rest = [];
  let cur = path.resolve(p);
  for (;;) {
    try { return path.join(fs.realpathSync.native(cur), ...rest.reverse()); } catch { /* keep climbing */ }
    const up = path.dirname(cur);
    if (up === cur) return path.resolve(p);
    rest.push(path.basename(cur));
    cur = up;
  }
}

const inside = (child, parent) => { const r = path.relative(parent, child); return r === '' || (!r.startsWith('..') && !path.isAbsolute(r)); };

/** Throws when `out` equals, contains or lies inside `src`. @param {string} out @param {string} src */
export function assertSeparate(out, src) {
  const o = realish(out); const s = realish(src);
  if (inside(o, s) || inside(s, o)) throw new Error(`the output directory (${out}) and the source directory (${src}) must not be the same or contain each other`);
}

/** Throws when `root` exists and holds a file the compiler does not produce. */
function assertOwned(root) {
  if (!fs.existsSync(root)) return;
  if (!fs.statSync(root).isDirectory()) throw new Error(`the output path ${root} exists and is not a directory`);
  const foreign = [];
  for (const e of fs.readdirSync(root, { recursive: true, withFileTypes: true })) {
    if (e.isDirectory()) continue;
    const rel = path.relative(root, path.join(e.parentPath, e.name)).split(path.sep).join('/');
    const [top, ...rest] = rel.split('/');
    const ok = rest.length === 0 ? MANAGED_FILES.includes(top) : MANAGED_DIRS.has(top) && MANAGED_DIRS.get(top).test(rel);
    if (!ok || !e.isFile()) foreign.push(rel);
  }
  if (foreign.length) throw new Error(`the output directory ${root} holds files that are not compiler output (${foreign.slice(0, 3).join(', ')}); use an empty directory`);
}

/** Remove `<out>.tmp-<pid>` and `<out>.old-<pid>` siblings left by a crashed run (exact name pattern only). */
function sweepStale(root) {
  const parent = path.dirname(root);
  if (!fs.existsSync(parent)) return;
  const base = path.basename(root);
  const re = /^(.*)\.(?:tmp|old)-\d+$/;
  for (const e of fs.readdirSync(parent, { withFileTypes: true })) {
    const m = re.exec(e.name);
    if (e.isDirectory() && m && m[1] === base) fs.rmSync(path.join(parent, e.name), { recursive: true, force: true });
  }
}

/**
 * Replace the compiled output in `out`: build in a sibling staging directory, then swap it in. Refuses (throws) when
 * `out` overlaps `src` or holds foreign files; a failed write leaves the previous output untouched.
 * @param {string} out output directory
 * @param {Map<string,string>} outputs relative path to text
 * @param {string} [src] source directory, checked against `out`
 */
export function writeOutputs(out, outputs, src) {
  const root = path.resolve(out);
  if (src) assertSeparate(root, src);
  assertOwned(root);
  const stage = `${root}.tmp-${process.pid}`;
  const old = `${root}.old-${process.pid}`;
  sweepStale(root);
  try {
    fs.mkdirSync(stage, { recursive: true });
    for (const [rel, text] of outputs) {
      const target = path.resolve(stage, rel);
      if (path.isAbsolute(rel) || !inside(target, stage)) throw new Error(`refusing to write outside the output directory: ${rel}`);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, text, 'utf8');
    }
    fs.mkdirSync(path.dirname(root), { recursive: true });
    const had = fs.existsSync(root);
    if (had) fs.renameSync(root, old);
    try { fs.renameSync(stage, root); } catch (e) { if (had) fs.renameSync(old, root); throw e; }
    // the new output is already in place; failing to remove the old copy is only a warning
    if (had) { try { fs.rmSync(old, { recursive: true, force: true }); } catch (e) { console.warn(`warning: could not remove ${old} (${e.message}); delete it by hand`); } }
  } finally {
    fs.rmSync(stage, { recursive: true, force: true });
  }
}

// ---- parts of the source ----------------------------------------------------------------------------------

function parseCourse(files, problems) {
  const empty = { title: null, tokens: {}, modules: [] };
  if (!files.has('course.yml')) {
    // data files alone (the prompt checklist, glossary, ...) are fine before the first module exists
    if ([...files.keys()].some((k) => !k.startsWith('data/'))) problems.push(problem('error', 'course_missing', 'course.yml', null, 'course.yml is missing (it lists the modules)'));
    return empty;
  }
  const { ok, value } = parseYaml(files.get('course.yml'), 'course.yml', 0, problems);
  if (!ok) return empty;
  const text0 = files.get('course.yml');
  const err = (line, code, text) => problems.push(problem('error', code, 'course.yml', line, text));
  if (!isObj(value)) { err(1, 'course', 'course.yml must be a map with a modules list'); return empty; }
  const course = { title: null, tokens: {}, modules: [] };
  for (const k of Object.keys(value)) if (!['title', 'tokens', 'modules'].includes(k)) err(null, 'course', `unknown key ${JSON.stringify(k)} (use title, tokens, modules)`);
  if (value.title !== undefined) { if (typeof value.title === 'string' && value.title.trim()) course.title = value.title; else err(null, 'course', 'title must be a non-empty text'); }
  if (value.tokens !== undefined) {
    if (!isObj(value.tokens)) err(null, 'course', 'tokens must be a map such as {style: {default: folk}}');
    else for (const [name, def] of Object.entries(value.tokens)) {
      if (!TOKENS.includes(name)) err(null, 'course', `${JSON.stringify(name)} is not a token (use ${TOKENS.join(', ')})`);
      else if (!isObj(def) || typeof def.default !== 'string' || !def.default.trim()) err(null, 'course', `tokens.${name} needs a default: a non-empty text`);
      else course.tokens[name] = def.default;
    }
  }
  if (!Array.isArray(value.modules) || !value.modules.length) { err(null, 'course', 'modules must be a non-empty list'); return course; }
  const seen = new Set();
  value.modules.forEach((m, i) => {
    const at = `modules[${i + 1}]`;
    if (!isObj(m)) { err(null, 'course', `${at} must be a map`); return; }
    for (const k of Object.keys(m)) if (!['id', 'title', 'color', 'icon', 'estimatedMinutes', 'video'].includes(k)) err(null, 'course', `${at}: unknown key ${JSON.stringify(k)}`);
    if (!isModuleId(m.id)) { err(null, 'course', `${at}: id must look like m3 (got ${JSON.stringify(m.id)})`); return; }
    if (seen.has(m.id)) err(idLine(text0, m.id), 'course', `${at}: module ${m.id} is listed twice`);
    seen.add(m.id);
    if (typeof m.title !== 'string' || !m.title.trim()) err(idLine(text0, m.id), 'course', `${at} (${m.id}): title must be a non-empty text`);
    if (m.color !== undefined && !(typeof m.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(m.color))) err(idLine(text0, m.id), 'course', `${at} (${m.id}): color must look like #3366aa`);
    if (m.icon !== undefined && !(typeof m.icon === 'string' && /^[a-z0-9-]{1,40}$/.test(m.icon))) err(idLine(text0, m.id), 'course', `${at} (${m.id}): icon must be a lowercase name such as note`);
    if (m.estimatedMinutes !== undefined && !(Number.isInteger(m.estimatedMinutes) && m.estimatedMinutes > 0 && m.estimatedMinutes <= 1000)) err(idLine(text0, m.id), 'course', `${at} (${m.id}): estimatedMinutes must be a whole number`);
    // `video: {minutes: 4, lessons: {m3-l1: "0:13-1:03"}}` says the module's tutorial video is published
    // (video/publish.py); the app shows it only then. `lessons` gives each lesson its part of the video (its chapters),
    // which the lesson plays in place; the ids are checked against the module's lessons once those are parsed.
    let video;
    if (m.video !== undefined) {
      const okVideo = isObj(m.video) && Object.keys(m.video).every((k) => k === 'minutes' || k === 'lessons')
        && Number.isInteger(m.video.minutes) && m.video.minutes > 0 && m.video.minutes <= 60
        && (m.video.lessons === undefined || isObj(m.video.lessons));
      if (!okVideo) err(idLine(text0, m.id), 'course', `${at} (${m.id}): video must look like {minutes: 4} (whole minutes, 1 to 60), with an optional lessons map`);
      else {
        video = { minutes: m.video.minutes };
        if (m.video.lessons) {
          video.lessons = {};
          for (const [lid, range] of Object.entries(m.video.lessons)) {
            const r = parseClip(range);
            if (!r || r.end > m.video.minutes * 60 + 60) err(idLine(text0, m.id), 'course', `${at} (${m.id}): video.lessons.${lid} must be a part of the video such as "1:03-2:18"`);
            else video.lessons[lid] = r;
          }
        }
      }
    }
    course.modules.push({ id: m.id, title: m.title, color: m.color, icon: m.icon, estimatedMinutes: m.estimatedMinutes, video });
  });
  return course;
}

/** `"1:03-2:18"` -> {start: 63, end: 138}, or null. */
function parseClip(text) {
  const m = typeof text === 'string' ? /^(\d{1,2}):([0-5]\d)-(\d{1,2}):([0-5]\d)$/.exec(text) : null;
  if (!m) return null;
  const start = Number(m[1]) * 60 + Number(m[2]);
  const end = Number(m[3]) * 60 + Number(m[4]);
  return end > start ? { start, end } : null;
}

function parseGlossary(files, problems) {
  const file = 'data/glossary.yml';
  if (!files.has(file)) return [];
  const { ok, value } = parseYaml(files.get(file), file, 0, problems);
  if (!ok) return null; // null: unusable, so dependent reference checks are skipped
  if (value === null || value === undefined) return [];
  const list = Array.isArray(value) ? value : (isObj(value) && Array.isArray(value.terms) ? value.terms : null);
  if (!list) { problems.push(problem('error', 'glossary', file, 1, 'the glossary must be a list of {id, term, definition}')); return null; }
  const terms = []; const seen = new Set();
  list.forEach((t, i) => {
    const bad = (text) => problems.push(problem('error', 'glossary', file, isObj(t) ? idLine(files.get(file), t.id) : null, `entry ${i + 1}: ${text}`));
    if (!isObj(t) || !TERM_ID.test(t.id || '')) return bad(`id must be a lowercase term id such as pitch-class (got ${JSON.stringify(isObj(t) ? t.id : t)})`);
    if (typeof t.term !== 'string' || !t.term.trim() || typeof t.definition !== 'string' || !t.definition.trim()) return bad(`${t.id} needs a term and a definition (non-empty text)`);
    for (const k of ['term', 'definition']) if (RAW_HTML.test(t[k])) return bad(`${t.id}: ${k} is plain text; raw HTML is not allowed`);
    if (seen.has(t.id)) return bad(`${t.id} is defined twice`);
    seen.add(t.id);
    terms.push({ id: t.id, term: t.term, definition: t.definition });
  });
  return terms.sort((a, b) => (a.id < b.id ? -1 : 1));
}

function parseChecklist(files, problems) {
  const file = 'data/prompt-checklist.yml';
  if (!files.has(file)) return [];
  const { ok, value } = parseYaml(files.get(file), file, 0, problems);
  if (!ok) return null;
  if (value === null || value === undefined) return [];
  const list = Array.isArray(value) ? value : (isObj(value) && Array.isArray(value.items) ? value.items : null);
  if (!list) { problems.push(problem('error', 'checklist', file, 1, 'the checklist must be {items: [...]} with an id on each item')); return null; }
  const seen = new Set();
  list.forEach((it, i) => {
    const bad = (text) => problems.push(problem('error', 'checklist', file, isObj(it) ? idLine(files.get(file), it.id) : null, `item ${i + 1}: ${text}`));
    if (!isObj(it) || typeof it.id !== 'string' || !SAFE_NAME.test(it.id)) return bad('needs an id such as key-and-meter');
    for (const k of ['label', 'hint']) if (RAW_HTML.test(it[k])) return bad(`${it.id}: ${k} is plain text; raw HTML is not allowed`);
    if (seen.has(it.id)) return bad(`${it.id} is used twice`);
    seen.add(it.id);
    for (const k of ['regex']) if (typeof it[k] === 'string') { try { new RegExp(it[k]); } catch (e) { bad(`${it.id}: ${k} is not a valid regular expression (${e.message})`); } }
  });
  // the rules themselves (task 31): shape, safe regexes, weights, `min`
  for (const p of validateChecklist(list)) problems.push(problem('error', 'checklist', file, idLine(files.get(file), p.id), `item ${p.id}: ${p.problem}`));
  return list;
}

/** The `data/<dir>/<name><ext>` files as [stem, text]. */
function dataFiles(files, dir, ext, problems) {
  const out = []; const seen = new Set();
  for (const [rel, text] of files) {
    const m = new RegExp(`^data/${dir}/([^/]+)\\${ext}$`).exec(rel);
    if (!m) continue;
    const bad = (why) => problems.push(problem('error', 'file_name', rel, null, `the file name ${JSON.stringify(m[1])} ${why}`));
    if (!FILE_STEM.test(m[1])) { bad('must use only lowercase letters, digits and - (it becomes an output file name)'); continue; }
    if (RESERVED.test(m[1])) { bad('is a reserved Windows device name'); continue; }
    if (seen.has(m[1])) { bad('is used twice'); continue; }
    seen.add(m[1]);
    out.push([m[1], text, rel]);
  }
  return out;
}

/** Drop the `%lint-expect:` and `%output-expect:` lines (lint directives, see lint.mjs): they are not shipped to learners and do not change the content version. */
const stripDirectives = (text) => text.split('\n').filter((l) => !DIRECTIVE.test(l)).join('\n');

// ---- lessons ----------------------------------------------------------------------------------------------

const FRONT = /^---\n([\s\S]*?)\n---(?:\n|$)/;

function parseLesson(file, text, problems) {
  const m = FRONT.exec(text);
  if (!m) { problems.push(problem('error', 'front_matter', file, 1, 'the file must start with a --- front matter block (id, title, module, order)')); return null; }
  const fm = parseYaml(m[1], file, 1, problems);
  if (!fm.ok) return null;
  const meta = fm.value;
  const bodyStart = m[0].split('\n').length - 1; // lines used by the front matter (0-based line of the body)
  const body = text.slice(m[0].length);
  const env = {};
  const tokens = detector.parse(body, env);
  const before = problems.length;
  sanitizeTokens(tokens, { file, lineBase: bodyStart, problems });
  const bodyLines = body.split('\n');
  const srcOf = (from, to) => bodyLines.slice(from, to).join('\n');

  const blocks = []; const exercises = []; const lines = new Map();
  let pending = null; // {tokens, from, to, keyPoint}
  const flush = () => {
    if (pending && pending.tokens.length) {
      blocks.push({ kind: 'text', html: renderTokens(pending.tokens), keyPoint: pending.keyPoint || undefined, _src: srcOf(pending.from, pending.to), _line: bodyStart + pending.from + 1 });
    }
    pending = null;
  };
  const add = (t) => {
    if (!pending) pending = { tokens: [], from: t.map ? t.map[0] : 0, to: 0, keyPoint: false };
    pending.tokens.push(t);
    if (t.map) pending.to = Math.max(pending.to, t.map[1]);
  };
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.level === 0 && t.type === 'heading_open' && t.tag === 'h2') {
      flush();
      const title = tokens[i + 1].content.trim();
      pending = { tokens: [], from: t.map[1], to: t.map[1], keyPoint: /^key point$/i.test(title) };
      if (pending.keyPoint) { i += 2; continue; }
      pending.from = t.map[0];
    }
    if (t.level === 0 && t.type === 'fence') {
      const kind = t.info.trim().split(/\s+/)[0];
      if (kind === 'exercise' || kind === 'abc') {
        flush();
        const line = bodyStart + t.map[0] + 1;
        if (kind === 'abc') { blocks.push({ kind: 'example', abc: t.content, _line: line }); continue; }
        const y = parseYaml(t.content, file, line, problems);
        if (!y.ok) continue;
        if (!isObj(y.value)) { problems.push(problem('error', 'exercise', file, line, 'an exercise block must be a map of fields (type, id, prompt, ...)')); continue; }
        const spec = y.value;
        exercises.push(spec);
        if (typeof spec.id === 'string' && !lines.has(spec.id)) lines.set(spec.id, line);
        let promptHtml;
        if (typeof spec.prompt === 'string') promptHtml = inlineToHtml(spec.prompt, file, line, problems);
        blocks.push({ kind: 'exercise', spec, promptHtml: promptHtml || undefined, _line: line });
        continue;
      }
    }
    add(t);
  }
  flush();
  return { file, meta, exercises, blocks, lines, ok: problems.length === before };
}

/** Field paths of the exercise strings that contain raw HTML; `prompt` (inline Markdown) and ABC fields are exempt. */
function plainTextHtml(v, top, pathName = '', out = [], depth = 0) {
  if (depth > 30) return out;
  if (typeof v === 'string') { if (RAW_HTML.test(v)) out.push(pathName); } else if (Array.isArray(v)) v.forEach((x, i) => plainTextHtml(x, false, `${pathName}[${i + 1}]`, out, depth + 1));
  else if (isObj(v)) for (const [k, x] of Object.entries(v)) if (!ABC_KEYS.has(k) && !(top && k === 'prompt')) plainTextHtml(x, false, pathName ? `${pathName}.${k}` : k, out, depth + 1);
  return out;
}

const clean = (b) => { const { _src, _line, ...rest } = b; return rest; }; // eslint-disable-line no-unused-vars

function lessonJson(l) {
  const m = l.meta;
  return {
    id: m.id, title: m.title, module: m.module, order: m.order, kind: m.kind || 'lesson', optional: m.optional === true,
    estimatedMinutes: m.estimatedMinutes, objectives: m.objectives || [], prereqs: m.prereqs || [], outcomes: m.outcomes || [], glossary: m.glossary || [],
    blocks: l.blocks.map(clean),
  };
}

const stepsOf = (l, checkpoint) => l.exercises.map((e) => {
  const s = { id: e.id, required: e.required !== false };
  if (checkpoint) s.points = typeof e.points === 'number' ? e.points : 1;
  return s;
});

// ---- the compiler -----------------------------------------------------------------------------------------

/**
 * @typedef {object} CompileResult
 * @property {boolean} ok no errors (warnings allowed)
 * @property {Problem[]} problems
 * @property {Problem[]} errors
 * @property {Problem[]} warnings
 * @property {Map<string,string>|null} outputs relative output path to text; null when `ok` is false
 * @property {object|null} manifest the manifest object (same content as `manifest.json`); null when `ok` is false
 */

/**
 * Compile the source files of a course.
 * @param {Map<string,string>} files source files from `readSource` (an empty map compiles to an empty, valid course)
 * @param {{instruments:Array<object>, lint?:(ctx:object)=>Problem[]}} options `instruments`: contents of `instruments.json`; `lint`: the lint stage (default `lintContent`)
 * @returns {CompileResult}
 */
export function compileContent(files, options) {
  const o = options || {};
  const lint = typeof o.lint === 'function' ? o.lint : lintContent;
  const problems = [];
  const course = parseCourse(files, problems);
  const glossaryOrNull = parseGlossary(files, problems);
  const checklistOrNull = parseChecklist(files, problems);
  const glossary = glossaryOrNull || [];
  const checklist = checklistOrNull || [];

  const cheatsheets = []; const samples = []; const tunebooks = [];
  for (const [stem, text, rel] of dataFiles(files, 'cheatsheets', '.md', problems)) cheatsheets.push([stem, markdownToHtml(text, rel, problems)]);
  for (const [stem, text, rel] of dataFiles(files, 'ai-output-samples', '.abc', problems)) {
    if (stem === 'index') problems.push(problem('error', 'file_name', rel, null, 'the file name "index" is reserved for the list of samples'));
    else samples.push([stem, stripDirectives(text)]);
  }
  for (const [stem, text] of dataFiles(files, 'tunebooks', '.abc', problems)) tunebooks.push([`${stem}.abc`, stripDirectives(text)]);

  // module directories (matched by number) and lessons
  const moduleNumbers = new Map(course.modules.map((m) => [Number(m.id.slice(1)), m.id]));
  const dirOf = new Map();
  const parsed = [];
  for (const [rel, text] of files) {
    const m = /^(m0*(\d+)(?:-[^/]*)?)\/([^/]+\.md)$/.exec(rel);
    if (!m) continue;
    const n = Number(m[2]);
    if (!moduleNumbers.has(n)) { problems.push(problem('error', 'module_unknown', rel, null, `module ${n} (directory ${m[1]}) is not listed in course.yml`)); continue; }
    if (dirOf.has(n) && dirOf.get(n) !== m[1]) { problems.push(problem('error', 'module_dir', rel, null, `module ${n} has two directories (${dirOf.get(n)} and ${m[1]})`)); continue; }
    dirOf.set(n, m[1]);
    const l = parseLesson(rel, text, problems);
    if (l) { l.moduleNumber = n; parsed.push(l); }
  }
  for (const l of parsed) {
    if (isObj(l.meta) && Number.isInteger(l.meta.module) && l.meta.module !== l.moduleNumber) problems.push(problem('error', 'module_mismatch', l.file, 2, `front matter says module ${l.meta.module} but the file is in the directory of module ${l.moduleNumber}`));
  }

  // spec validation (task 15), with the course-level reference sets
  const instruments = o.instruments;
  const spec = validateCourse(parsed.map((l) => ({ file: l.file, meta: l.meta, exercises: l.exercises })), {
    instruments,
    tokenDefaults: course.tokens,
    promptItems: checklistOrNull ? checklist.map((i) => i.id) : undefined,
    outputSamples: samples.map(([s]) => s),
    tunebooks: tunebooks.map(([n]) => n),
    glossary: glossaryOrNull ? glossary.map((t) => t.id) : undefined,
  });
  const lineOf = new Map(parsed.map((l) => [l.file, l.lines]));
  for (const p of spec.problems) problems.push(withLine(p, lineOf.has(p.file) ? ((p.step && lineOf.get(p.file).get(p.step)) || 2) : null));
  for (const l of parsed) {
    if (!isObj(l.meta)) continue;
    for (const ex of l.exercises) {
      const found = plainTextHtml(ex, true);
      for (const field of found) problems.push(problem('error', 'raw_html', l.file, l.lines.get(ex.id) || null, `step ${ex.id}, field ${field}: raw HTML is not allowed in this text (it is shown as plain text)`));
    }
  }

  // tokens in prose: only in the text that leads into a prompt or optional step
  for (const l of parsed) {
    const meta = isObj(l.meta) ? l.meta : {};
    l.blocks.forEach((b, i) => {
      if (b.kind !== 'text') return;
      const next = l.blocks.slice(i + 1).find((x) => x.kind === 'exercise');
      const allowTokens = meta.optional === true || (!!next && isObj(next.spec) && (next.spec.type === 'prompt' || next.spec.required === false));
      for (const p of validateProse(b._src, { file: l.file, lesson: typeof meta.id === 'string' ? meta.id : undefined, field: 'text', allowTokens, tokenDefaults: course.tokens })) problems.push(withLine(p, b._line));
    });
  }

  // video parts name lessons of their own module
  for (const m of course.modules) {
    for (const lid of Object.keys((m.video && m.video.lessons) || {})) {
      const l = parsed.find((x) => isObj(x.meta) && x.meta.id === lid);
      if (!l || l.moduleNumber !== Number(m.id.slice(1))) problems.push(problem('error', 'course', 'course.yml', idLine(files.get('course.yml'), m.id), `${m.id}: video.lessons names ${lid}, which is not a lesson or checkpoint of this module`));
    }
  }

  if (!problems.some((p) => p.severity === 'error')) {
    const ordered = course.modules.flatMap((m) => {
      const own = parsed.filter((l) => l.moduleNumber === Number(m.id.slice(1))).sort((a, b) => a.meta.order - b.meta.order);
      return [...own.filter((l) => l.meta.kind !== 'checkpoint'), ...own.filter((l) => l.meta.kind === 'checkpoint')];
    });
    for (const p of lint({ course, lessons: ordered, files, instruments }) || []) problems.push(p);
  }
  const errors = problems.filter((p) => p.severity === 'error');
  const warnings = problems.filter((p) => p.severity === 'warning');
  if (errors.length) return { ok: false, problems, errors, warnings, outputs: null, manifest: null };

  // ---- outputs
  const outputs = new Map();
  const modules = course.modules.map((m) => {
    const n = Number(m.id.slice(1));
    const own = parsed.filter((l) => l.moduleNumber === n).sort((a, b) => a.meta.order - b.meta.order);
    const entry = (l, cp) => ({ id: l.meta.id, title: l.meta.title, kind: l.meta.kind || 'lesson', optional: l.meta.optional === true, order: l.meta.order, estimatedMinutes: l.meta.estimatedMinutes, prereqs: l.meta.prereqs || [], outcomes: l.meta.outcomes || [], steps: stepsOf(l, cp) });
    const cp = own.find((l) => l.meta.kind === 'checkpoint');
    return { id: m.id, title: m.title, color: m.color, icon: m.icon, estimatedMinutes: m.estimatedMinutes, video: m.video, lessons: own.filter((l) => l !== cp).map((l) => entry(l, false)), checkpoint: cp ? entry(cp, true) : undefined };
  });
  for (const l of parsed) {
    const id = l.meta.id;
    if (!(isLessonId(id) || isCheckpointId(id))) throw new Error(`internal: unsafe lesson id ${id}`); // the spec rejects these; never build a path from anything else
    outputs.set(`lessons/${id}.json`, stableJson(lessonJson(l)));
  }
  outputs.set('glossary.json', stableJson({ terms: glossary }));
  outputs.set('prompt-checklist.json', stableJson({ items: checklist }));
  for (const [stem, html] of cheatsheets) outputs.set(`cheatsheets/${stem}.html`, html);
  for (const [stem, abc] of samples) outputs.set(`samples/${stem}.json`, stableJson({ id: stem, abc }));
  if (samples.length) outputs.set('samples/index.json', stableJson({ samples: samples.map(([stem]) => stem) })); // the list the Prompt Workshop offers
  for (const [name, abc] of tunebooks) outputs.set(`tunebooks/${name}`, abc);

  const body = { schema: SCHEMA, title: course.title, tokens: course.tokens, modules, glossary: glossary.map((t) => t.id) };
  const h = createHash('sha256');
  for (const [rel, text] of [...outputs, ['manifest.json', stableJson(body)]].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) h.update(`${rel}\0${text.length}\0${text}\0`);
  const manifest = { ...body, contentVersion: h.digest('hex') };
  outputs.set('manifest.json', stableJson(manifest));
  return { ok: true, problems, errors, warnings, outputs, manifest: JSON.parse(outputs.get('manifest.json')) };
}

/** One line per problem for the console. @param {Problem[]} problems @returns {string[]} */
export function formatProblems(problems) {
  return problems.map((p) => `${p.severity === 'error' ? 'error' : 'warning'}: ${p.message}`);
}

export { sha256 };
