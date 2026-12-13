// Content lint (task 17): the clean fixture, one broken fixture per check, the CLI exit codes, the report, the URL
// scan and the manifest snapshot. Broken fixtures are small mutations of tests/js/fixtures/content, built in memory
// (and written to a temp directory when the CLI is run on them).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { compileContent, readSource } from '../../tools/lib/compile.mjs';
import { URL_ALLOWLIST, scanAssetUrls, scanUrls } from '../../tools/lib/lint.mjs';
import { missingIds, snapshotLessons } from '../../tools/lib/run-lint.mjs';
import { loadAbcjs } from './helpers/load-abcjs.js';
import { createEngine } from '../../src/music_abc/assets/js/validators/index.js';
import { evaluateProgress } from '../../src/music_abc/assets/js/validators/progress-rules.js';
import { gradeFix, gradeFill, gradeWrite, gradeLive, solutionValues } from '../../src/music_abc/assets/js/validators/grade-edit.js';
import { gradeQc, gradePairs } from '../../src/music_abc/assets/js/validators/grade-choice.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '..', '..');
const FIXTURE = path.join(here, 'fixtures', 'content');
const SNAPSHOT = path.join(here, 'fixtures', 'manifest-snapshot.json');
const LINT = path.join(repo, 'tools', 'content-lint.mjs');
const instruments = JSON.parse(fs.readFileSync(path.join(repo, 'src', 'music_abc', 'assets', 'instruments.json'), 'utf8'));

const tmpDirs = [];
const tmp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'abc-lint-')); tmpDirs.push(d); return d; };
test.after(() => { for (const d of tmpDirs) fs.rmSync(d, { recursive: true, force: true }); });

const fixture = () => readSource(FIXTURE); // LF text even when the checkout has CRLF
const run = (files) => compileContent(files, { instruments });
const edit = (name, fn) => (files) => { const f = new Map(files); const before = f.get(name); const after = fn(before); assert.notEqual(after, before, `the edit of ${name} changed nothing`); f.set(name, after); return f; };
const replace = (name, from, to) => edit(name, (t) => t.replace(from, to));
const L1 = 'm02-pitch/01-first-notes.md';
const L2 = 'm02-pitch/02-bars.md';
const TUNEBOOK = 'data/tunebooks/messy.abc';

/** The fixture plus a lesson m2-l4 with one key point and the given step (YAML, without the fence). */
const withStep = (yaml, front = '') => (files) => {
  const f = new Map(files);
  f.set('m02-pitch/04-extra.md', `---\nid: m2-l4\ntitle: Extra\nmodule: 2\norder: 4\nkind: lesson\nobjectives: ["Practice"]\nprereqs: [m2-l1]\n${front}---\n## Key point\nSomething short.\n\n\`\`\`exercise\n${yaml}\n\`\`\`\n`);
  return f;
};
const withBody = (body, front = '') => (files) => {
  const f = new Map(files);
  f.set('m02-pitch/04-extra.md', `---\nid: m2-l4\ntitle: Extra\nmodule: 2\norder: 4\nkind: lesson\n${front || 'objectives: ["Practice"]\n'}prereqs: [m2-l1]\n---\n${body}`);
  return f;
};
const HEAD = 'X:1\nT:Mine\nM:4/4\nL:1/4\nK:C\n';
const indent = (s) => s.replace(/^(?=.)/gm, '  ');
const QC = 'type: qc\nid: m2-l4-s1\nprompt: "Pick."\nmode: single\noptions:\n  - {id: a, text: "A"}\n  - {id: b, text: "B"}\nanswer: [a]';
const WRITE = (rubric, solution = 'C D E F |]') => `type: write\nid: m2-l4-s1\nprompt: "Write."\nabc: |\n${indent(HEAD)}rubric:\n  - ${rubric}\nsolution: |\n${indent(HEAD + solution)}\n`;
const FILL = (accept, abcLine = 'C D @{b1} F |]') => `type: fill\nid: m2-l4-s1\nprompt: "Fill."\nabc: |\n${indent(HEAD + abcLine)}\nblanks:\n  b1: {${accept}}`;
const kp = (n) => Array.from({ length: n }, (_, i) => `## Key point\nPoint ${i + 1}.\n`).join('\n');
const ex = (n) => `\`\`\`exercise\n${QC.replace('m2-l4-s1', `m2-l4-s${n}`)}\n\`\`\`\n`;

const errors = (r) => r.problems.filter((p) => p.severity === 'error');
const warnings = (r) => r.problems.filter((p) => p.severity === 'warning');
const text = (r) => r.problems.map((p) => p.message).join('\n');

test('the fixture, with the 15 snippets of the content plan, lints clean (no errors, no warnings)', () => {
  const r = run(fixture());
  assert.equal(r.ok, true, text(r));
  assert.deepEqual(r.problems, []);
  const gallery = JSON.parse(r.outputs.get('lessons/m2-l3.json'));
  assert.equal(gallery.blocks.filter((b) => b.kind === 'example').length, 15);
});

test('CRLF checkouts lint the same as LF ones, with the same line numbers', () => {
  const dir = tmp();
  fs.cpSync(FIXTURE, dir, { recursive: true });
  const crlf = (p) => { for (const e of fs.readdirSync(p, { withFileTypes: true })) { const f = path.join(p, e.name); if (e.isDirectory()) crlf(f); else fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace(/\r?\n/g, '\r\n')); } };
  crlf(dir);
  assert.ok(fs.readFileSync(path.join(dir, L1), 'utf8').includes('\r\n'));
  assert.deepEqual(run(readSource(dir)).problems, []);
  const bad = replace(L1, '```\n\n```exercise', 'C D E |]\n```\n\n```exercise');
  assert.equal(text(run(bad(readSource(dir)))), text(run(bad(fixture()))));
});

// ---- one broken fixture per check -------------------------------------------------------------------------

const EX_END = 'C D E F |]\n```\n\n```exercise';
const lineIn = (name, needle, nth = 0) => { const lines = fixture().get(name).split('\n'); let at = -1; for (let i = 0; i <= nth; i++) at = lines.indexOf(needle, at + 1); return at + 1; };
const broken = [
  // ABC: parse, pre-scan, bars
  ['abcjs warning in an example', replace(L1, EX_END, 'C D !bogus! E F |]\n```\n\n```exercise'), 'ABCJS_WARNING'],
  ['pre-scan error in an example', replace(L1, 'K:C\nC D E F |]', 'C D E F |]'), 'K_MISSING'],
  ['short bar in an example', replace(L1, EX_END, 'C D E |]\n```\n\n```exercise'), 'BAR_LENGTH'],
  ['voices that are not the same length', replace(L1, 'K:C\nC D E F |]', '%%score 1 2\nV:1\nV:2\nK:C\nV:1\nC D E F |]\nV:2\nC, D, E, |]'), 'BAR_LENGTH'],
  ['bar too long in a listen clip', withStep('type: listen\nid: m2-l4-s1\nprompt: "Listen."\naudioAlt: "Four notes go up."\nclip:\n  abc: |\n' + indent(indent(HEAD + 'C D E F G |]')) + '\n  programFromAbc: true\nquestion:\n  mode: single\n  options:\n    - {id: a, text: "Up"}\n    - {id: b, text: "Down"}\n  answer: [a]'), 'BAR_LENGTH'],
  ['abcjs warning in a data file', replace(TUNEBOOK, 'K:G\nG A B c |]', 'K:G\nG A !bogus! B c |]'), 'ABCJS_WARNING'],
  ['seeded defect in a data file without a directive', edit(TUNEBOOK, (t) => t.replace('%lint-expect: X_DUPLICATE\n', '')), 'X_DUPLICATE'],
  // expect: exact matching, both ways
  ['a start with a defect it does not declare', replace(L2, 'expect: [BAR_LENGTH]\n', ''), 'BAR_LENGTH'],
  ['a declared code the start does not produce', replace(L2, 'expect: [BAR_LENGTH]', 'expect: [BAR_LENGTH, GLUED_TUNES]'), 'expect_missing'],
  ['a declared code in place of the real one', replace(L2, 'expect: [BAR_LENGTH]', 'expect: [ABCJS_WARNING]'), 'expect_missing'],
  ['expect on a step without starting ABC', replace(L1, 'mode: single', 'mode: single\nexpect: [BAR_LENGTH]'), 'expect_unused'],
  ['an unknown code in a data file directive', replace(TUNEBOOK, '%lint-expect: X_DUPLICATE', '%lint-expect: X_DUPLICATE NOPE'), 'expect_code'],
  ['a data file directive for a code that is not produced', replace(TUNEBOOK, '%lint-expect: X_DUPLICATE', '%lint-expect: X_DUPLICATE GLUED_TUNES'), 'expect_missing'],
  // solutions pass, starts fail
  ['a fix solution that still has the defect', replace(L2, 'C D E F | G A B c |]', 'C D E F | G A |]'), 'solution_fails'],
  ['a fix start that already passes', replace(L2, 'T:Short\n  M:4/4\n  L:1/4\n  K:C\n  C D E F | G A B |]', 'T:Short\n  M:4/4\n  L:1/4\n  K:C\n  C D E F | G A B c |]\n  % same music'), 'start_passes'],
  ['a write solution that fails its rubric', withStep(WRITE('{check: bars.match, weight: 1, label: "Bars add up"}', 'C D E |]')), 'solution_fails'],
  ['a write start that already passes its rubric', withStep(WRITE('{check: parse.noWarnings, weight: 1, label: "No warnings"}')), 'start_passes'],
  ['a fill answer that breaks the bar', withStep(FILL('accept: ["E", "E3"]')), 'BAR_LENGTH'],
  // playback
  ['a %%MIDI program outside the bank', replace(L1, 'K:C\nC D E F |]', 'K:C\n%%MIDI program 100\nC D E F |]'), 'MIDI_PROGRAM_OUTSIDE_BANK'],
  ['a percussion voice without K:clef=perc', replace(L1, 'K:C\nC D E F |]', '%%score 1 2\nV:1\nV:2 clef=perc\nK:C\nV:1\nC D E F |]\nV:2\n[C^g] ^g [c^g] ^g |]'), 'PERC_NEEDS_K_CLEF'],
  // accessibility, tokens, references (spec stage, so the lint stage does not run)
  ['a listen step without audioAlt', withStep('type: listen\nid: m2-l4-s1\nprompt: "Listen."\nclip: {abc: "X:1", programFromAbc: true}\nquestion: {mode: single, options: [{id: a, text: A}, {id: b, text: B}], answer: [a]}'), 'audio_alt_missing'],
  ['a token in a plain lesson', replace(L1, 'Letters name pitches.', 'Letters in {{style}} name pitches.'), 'token_not_allowed'],
  ['an undefined glossary term', replace(L1, 'glossary: [pitch]', 'glossary: [pitch, nothing]'), 'unknown_ref'],
  ['an unknown prerequisite', replace(L2, 'prereqs: [m2-l1]', 'prereqs: [m2-l1, m5-l1]'), 'unknown_ref'],
  // structure and front matter
  ['more than 3 passive blocks in a row', withBody(`${kp(4)}\n${ex(1)}`), 'interleave'],
  ['fewer than 1 exercise per 3 key points', withBody(`${kp(3)}\n${ex(1)}\n${kp(3)}`), 'exercise_ratio'],
  ['missing objectives', edit(L1, (t) => t.replace('objectives: ["Read a short scale"]\n', '')), 'objectives_missing'],
  ['optional on a lesson that may not be optional', replace(L1, 'kind: lesson\n', 'kind: lesson\noptional: true\n'), 'optional_not_allowed'],
  ['a prerequisite that comes later', replace(L1, 'estimatedMinutes: 5', 'estimatedMinutes: 5\nprereqs: [m2-l2]'), 'prereq_order'],
  // external addresses
  ['an external address in lesson text', replace(L1, 'Letters name pitches.', 'Letters name pitches (see https://example.com/notes).'), 'external_url'],
  ['an external address in a tunebook comment', replace(TUNEBOOK, 'T:One', 'T:One\n% from http://example.com/one.abc'), 'external_url'],
];

for (const [name, mutate, code] of broken) {
  test(`broken: ${name} fails with ${code}`, () => {
    const r = run(mutate(fixture()));
    assert.equal(r.ok, false, `expected an error, got:\n${text(r) || '(nothing)'}`);
    assert.ok(errors(r).some((p) => p.code === code), `expected ${code}, got:\n${text(r)}`);
    for (const p of errors(r)) assert.match(p.message, /^[\w./-]+(?::\d+)?[:,] /, `message without a file: ${p.message}`);
  });
}

test('broken fixtures: `content:lint` exits 1 on every one of them (and 0 on the clean fixture), and writes the report', () => {
  const report = path.join(tmp(), 'report.json');
  const cli = (files, ...more) => {
    const dir = tmp();
    for (const [rel, t] of files) { fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true }); fs.writeFileSync(path.join(dir, rel), t); }
    return spawnSync(process.execPath, [LINT, '--src', dir, '--report', report, ...more], { encoding: 'utf8' });
  };
  const clean = cli(fixture());
  assert.equal(clean.status, 0, clean.stderr);
  assert.equal(JSON.parse(fs.readFileSync(report, 'utf8')).ok, true);
  for (const [name, mutate, code] of broken) {
    const r = cli(mutate(fixture()));
    assert.equal(r.status, 1, `${name}: expected exit 1\n${r.stdout}${r.stderr}`);
    const rep = JSON.parse(fs.readFileSync(report, 'utf8'));
    assert.equal(rep.ok, false);
    assert.ok(rep.problems.some((p) => p.code === code && p.severity === 'error'), `${name}: report lacks ${code}`);
  }
});

// ---- no false positives ------------------------------------------------------------------------------------

test('exact expect, pickup bars, several fill answers, percussion and the bank pass without a finding', () => {
  const fills = withStep(FILL('accept: ["E", "e", "E,"], choices: ["E", "e", "E,", "F"], normalize: [trim]'));
  assert.deepEqual(run(fills(fixture())).problems, []);
  const body = `${kp(1)}\n\`\`\`abc\nX:1\nT:Band\nM:4/4\nL:1/8\n%%score 1 2 3\nV:1 name=Lead\nV:2 name=Bass\nV:3 clef=perc name=Drums\nK:G\nV:1\n%%MIDI program 24\nD2 | G2 B2 d2 B2 | G6 |]\nV:2\n%%MIDI program 32\nz2 | G,2 G,2 D,2 G,2 | G,6 |]\nV:3\nK:clef=perc\n%%MIDI channel 10\n%%MIDI program 0\nz2 | c2 c2 c2 c2 | c6 |]\n\`\`\`\n\n${ex(1)}`;
  const r = run(withBody(body)(fixture()));
  assert.deepEqual(r.problems, []);
  // two tunes with different meters in one block, and a program on only one of two voices (no header program)
  const multi = `${kp(1)}\n\`\`\`abc\nX:1\nT:a\nM:4/4\nL:1/4\nK:C\nC D E F |]\n\nX:2\nT:b\nM:3/4\nL:1/4\nK:G\nG A B |]\n\`\`\`\n\n\`\`\`abc\nX:1\nT:c\nM:4/4\nL:1/4\n%%score 1 2\nV:1 name=A\nV:2 name=B\nK:C\nV:1\n%%MIDI program 24\nC D E F |]\nV:2\nC, D, E, F, |]\n\`\`\`\n\n${ex(1)}`;
  assert.deepEqual(run(withBody(multi)(fixture())).problems, []);
  const solid = run(withStep('type: live\nid: m2-l4-s1\nprompt: "Change the key."\ntask: "Try K:D."\nabc: |\n' + indent(HEAD + 'C D E F |]') + '\ngoal:\n  checks:\n    - {name: header.equals, field: K, value: D}')(fixture()));
  assert.deepEqual(solid.problems.filter((p) => p.severity === 'error'), [], text(solid));
});

test('a start that is not music yet (a write template) and a build step are fine', () => {
  const build = withStep('type: build\nid: m2-l4-s1\nprompt: "Build C major."\ntarget: {kind: scale, root: C, quality: major}\ninput: typed');
  assert.deepEqual(run(build(fixture())).problems, []);
  assert.deepEqual(run(withStep(WRITE('{check: bars.match, weight: 1, label: "Bars add up"}'))(fixture())).problems, []);
});

// ---- warnings do not fail ----------------------------------------------------------------------------------

const HEADER_PROGRAM = replace(L1, 'K:C\nC D E F |]', '%%score 1 2\n%%MIDI program 24\nV:1\nV:2\nK:C\nV:1\nC D E F |]\nV:2\nC, D, E, F, |]');
const warnCases = [
  ['a header %%MIDI program in a two-voice tune', HEADER_PROGRAM, 'MIDI_HEADER_PROGRAM'],
  ['a text block of more than 120 words', replace(L1, 'Letters name pitches.', `Letters name pitches. ${'word '.repeat(125)}`), 'long_text'],
  ['a regex-only fill blank', withStep(FILL('regex: "^E$"')), 'fill_unchecked'],
  ['a live goal that already holds', withStep('type: live\nid: m2-l4-s1\nprompt: "Play."\ntask: "Press play."\nabc: |\n' + indent(HEAD + 'C D E F |]') + '\ngoal:\n  checks:\n    - {name: parse.noWarnings}'), 'goal_met_at_start'],
];
for (const [name, mutate, code] of warnCases) {
  test(`warning only: ${name}`, () => {
    const r = run(mutate(fixture()));
    assert.equal(r.ok, true, text(r));
    assert.ok(warnings(r).some((p) => p.code === code), `expected a ${code} warning, got:\n${text(r) || '(nothing)'}`);
  });
}

test('warnings keep the exit code at 0 and are in the report', () => {
  const dir = tmp();
  for (const [rel, t] of HEADER_PROGRAM(fixture())) { fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true }); fs.writeFileSync(path.join(dir, rel), t); }
  const report = path.join(dir, '..', `${path.basename(dir)}-report.json`);
  const r = spawnSync(process.execPath, [LINT, '--src', dir, '--report', report], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stderr, /warning: m02-pitch\/01-first-notes\.md:\d+: .*%%MIDI program/);
  assert.ok(JSON.parse(fs.readFileSync(report, 'utf8')).problems.some((p) => p.code === 'MIDI_HEADER_PROGRAM'));
  fs.rmSync(report, { force: true });
});

// ---- messages name file, block and line --------------------------------------------------------------------

test('a message names the file, the line of the faulty ABC line, and the block or step', () => {
  const ex1 = run(replace(L1, EX_END, 'C D E |]\n```\n\n```exercise')(fixture()));
  const fence = lineIn(L1, '```abc');
  assert.match(text(ex1), new RegExp(`${L1.replace(/[./]/g, '\\$&')}:${fence + 6}: block 2 \\(abc example\\): Bar 1`));
  const step = run(replace(L2, 'expect: [BAR_LENGTH]\n', '')(fixture()));
  const at = replace(L2, 'expect: [BAR_LENGTH]\n', '')(fixture()).get(L2).split('\n').indexOf('  C D E F | G A B |]') + 1;
  assert.match(text(step), new RegExp(`02-bars\\.md:${at}: step m2-l2-s1 \\(fix\\), field abc: `));
  const sol = run(replace(L2, 'C D E F | G A B c |]', 'C D E F | G A |]')(fixture()));
  assert.match(text(sol), /02-bars\.md:\d+: step m2-l2-s1: the solution still fails the defect "bar2"/);
  const fill = run(withStep(FILL('accept: ["E", "E3"]'))(fixture()));
  assert.match(text(fill), /04-extra\.md:\d+: step m2-l4-s1 \(fill\), field abc with blank b1 = "E3": Bar 1/);
});

// ---- external addresses ------------------------------------------------------------------------------------

test('the address scan allows XML namespaces, flags everything else, and skips vendor code', () => {
  const found = scanUrls(new Map([['a.js', "x.setAttribute('xmlns', 'http://www.w3.org/2000/svg');\nfetch('https://cdn.example.com/a.js');\n"]]), { allow: URL_ALLOWLIST });
  assert.equal(found.length, 1);
  assert.match(found[0].message, /^a\.js:2: the external address https:\/\/cdn\.example\.com\/a\.js is not allowed/);
  const dir = tmp();
  fs.mkdirSync(path.join(dir, 'assets', 'vendor'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'assets', 'js'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'assets', 'vendor', 'lib.js'), '// https://vendor.example.com\n');
  fs.writeFileSync(path.join(dir, 'assets', 'js', 'a.js'), 'const u = "http://evil.example.org/x";\n');
  fs.writeFileSync(path.join(dir, 'assets', 'app.css'), 'a { background: url(http://x.example.org/y.png) }\n');
  const p = scanAssetUrls(path.join(dir, 'assets'), dir);
  assert.deepEqual(p.map((x) => x.file).sort(), ['assets/app.css', 'assets/js/a.js']);
});

test('the shipped assets have no external address (the real scan, with the namespace allowlist)', () => {
  assert.deepEqual(scanAssetUrls(path.join(repo, 'src', 'music_abc', 'assets'), repo), []);
});

// ---- scripts -----------------------------------------------------------------------------------------------

test('with only content/data (no course yet) the lint exits 0 and writes its report; a missing --src fails', () => {
  const report = path.join(tmp(), 'r.json');
  const lint = spawnSync(process.execPath, [LINT, '--report', report], { encoding: 'utf8' });
  assert.equal(lint.status, 0, lint.stderr);
  const r = JSON.parse(fs.readFileSync(report, 'utf8'));
  assert.deepEqual({ ...r, files: undefined }, { errors: 0, files: undefined, ok: true, problems: [], schema: 1, src: 'content', warnings: 0 });
  const empty = spawnSync(process.execPath, [LINT, '--src', tmp(), '--report', report], { encoding: 'utf8' });
  assert.equal(empty.status, 0, empty.stderr);
  assert.match(empty.stdout, /no content yet/);
  const missing = spawnSync(process.execPath, [LINT, '--src', path.join(tmp(), 'nope'), '--report', report], { encoding: 'utf8' });
  assert.equal(missing.status, 1);
});

test('content:build runs the lint first, writes the report even on failure, and writes no output then', () => {
  const dir = tmp(); const out = path.join(dir, 'out'); const report = path.join(dir, 'report.json');
  const src = path.join(dir, 'src');
  for (const [rel, t] of replace(L1, EX_END, 'C D E |]\n```\n\n```exercise')(fixture())) { fs.mkdirSync(path.dirname(path.join(src, rel)), { recursive: true }); fs.writeFileSync(path.join(src, rel), t); }
  const r = spawnSync(process.execPath, [path.join(repo, 'tools', 'content-build.mjs'), '--src', src, '--out', out, '--report', report], { encoding: 'utf8' });
  assert.equal(r.status, 1);
  assert.equal(fs.existsSync(out), false);
  assert.equal(JSON.parse(fs.readFileSync(report, 'utf8')).problems[0].code, 'BAR_LENGTH');
});

// ---- manifest snapshot -------------------------------------------------------------------------------------

// tests/js/fixtures/manifest-snapshot.json records the lesson and step ids of the content it names in `src` (the
// fixture course until task 27 added the real content/, which the file records now). Step ids are
// stored in learners' progress, so one that disappears from the manifest is a break; new ids are fine.
const UPDATE = 'To accept the change on purpose (the step or lesson was never published, or progress for it is migrated), run `node tools/content-lint.mjs --src <the snapshot src> --write-snapshot --allow-removal` and commit tests/js/fixtures/manifest-snapshot.json; otherwise restore the id.';

test('no published lesson or step id has disappeared (manifest snapshot)', () => {
  const snap = JSON.parse(fs.readFileSync(SNAPSHOT, 'utf8'));
  const r = run(readSource(path.join(repo, snap.src)));
  assert.equal(r.ok, true, text(r));
  assert.deepEqual(missingIds(snap, r.manifest), [], `Ids in ${path.relative(repo, SNAPSHOT)} are missing from the compiled manifest of ${snap.src}. ${UPDATE}`);
});

test('the snapshot check fails when an id disappears and allows new ids', () => {
  const snap = { lessons: snapshotLessons(run(fixture()).manifest) }; // built from the fixture here, so rewriting the committed snapshot from content/ cannot break this test
  const gone = run(edit(L2, (t) => t.slice(0, t.indexOf('## Key point\nOptional')))(fixture()));
  assert.deepEqual(missingIds(snap, gone.manifest), ['step m2-l2-s2']);
  const added = run(withStep(QC)(fixture()));
  assert.deepEqual(missingIds(snap, added.manifest), []);
  const lessonGone = new Map(fixture()); lessonGone.delete('m02-pitch/03-snippet-gallery.md');
  assert.deepEqual(missingIds(snap, run(lessonGone).manifest).slice(0, 1), ['lesson m2-l3']);
});

const materialize = (files) => {
  const dir = tmp();
  for (const [rel, t] of files) { fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true }); fs.writeFileSync(path.join(dir, rel), t); }
  return dir;
};

test('--write-snapshot refuses to drop ids or to write an empty snapshot, unless --allow-removal', () => {
  const dir = tmp(); const file = path.join(dir, 'snap.json'); const report = path.join(dir, 'r.json');
  const cli = (src, ...more) => spawnSync(process.execPath, [LINT, '--src', src, '--report', report, '--snapshot-file', file, '--write-snapshot', ...more], { encoding: 'utf8' });
  assert.equal(cli(FIXTURE).status, 0); // a first snapshot, and adding ids later, needs no flag
  const full = fs.readFileSync(file, 'utf8');
  const fewer = new Map(fixture()); fewer.delete('m02-pitch/03-snippet-gallery.md');
  const r = cli(materialize(fewer));
  assert.equal(r.status, 1);
  assert.match(r.stderr, /would be removed: lesson m2-l3/);
  assert.equal(fs.readFileSync(file, 'utf8'), full);
  const empty = cli(path.join(dir, 'no-content'));
  assert.equal(empty.status, 1); // --src missing
  const none = cli(materialize(new Map([['course.yml', 'modules:\n  - {id: m2, title: Pitch}\n']])));
  assert.equal(none.status, 1);
  assert.equal(fs.readFileSync(file, 'utf8'), full);
  assert.equal(cli(materialize(fewer), '--allow-removal').status, 0);
  assert.equal(Object.hasOwn(JSON.parse(fs.readFileSync(file, 'utf8')).lessons, 'm2-l3'), false);
  fs.rmSync(file);
  const emptyFirst = cli(materialize(new Map()));
  assert.equal(emptyFirst.status, 1);
  assert.match(emptyFirst.stderr, /empty snapshot/);
  assert.equal(cli(materialize(new Map()), '--allow-removal').status, 0);
});

test('lint directives are not shipped, and the content version does not depend on them', () => {
  const r = run(fixture());
  assert.equal(r.outputs.get('tunebooks/messy.abc').includes('lint-expect'), false);
  assert.ok(fixture().get(TUNEBOOK).includes('%lint-expect:'));
  const moved = run(edit(TUNEBOOK, (t) => `${t.replace('%lint-expect: X_DUPLICATE\n', '')}\n%lint-expect: X_DUPLICATE`)(fixture()));
  assert.equal(moved.ok, true, text(moved));
  assert.equal(moved.manifest.contentVersion, r.manifest.contentVersion); // where the directive sits does not matter
  const same = run(edit(TUNEBOOK, (t) => t.replace('%lint-expect: X_DUPLICATE', '%lint-expect: X_DUPLICATE\n%lint-expect: X_DUPLICATE'))(fixture()));
  assert.equal(same.manifest.contentVersion, r.manifest.contentVersion);
});

test('every %lint-expect directive of a file is read (the union applies to the whole file)', () => {
  const two = run(edit(TUNEBOOK, (t) => t.replace('%lint-expect: X_DUPLICATE\n', '%lint-expect: GLUED_TUNES\n%lint-expect: X_DUPLICATE\n'))(fixture()));
  assert.ok(errors(two).some((p) => p.code === 'expect_missing' && /GLUED_TUNES/.test(p.message)), text(two));
  assert.ok(!errors(two).some((p) => p.code === 'X_DUPLICATE' || /X_DUPLICATE/.test(p.message)), text(two));
});

test('content may not carry www. or protocol-relative addresses, and no namespace URI; ABC is not tripped', () => {
  for (const bad of ['see www.example.com', 'load //cdn.example.com/a.js', 'at http://www.w3.org/2000/svg']) {
    const r = run(replace(L1, 'Letters name pitches.', `Letters name pitches (${bad}).`)(fixture()));
    assert.ok(errors(r).some((p) => p.code === 'external_url'), bad);
  }
  assert.deepEqual(run(replace(L1, 'Letters name pitches.', 'Letters name pitches (the 3/4 bar, a // b, and e.g. www alone).')(fixture())).problems, []);
  assert.equal(scanUrls(new Map([['a.abc', 'X:1\nK:C\nC D E F || G A B c //\n']]), { loose: true }).length, 0);
  // `content` is only skipped directly under assets/
  const dir = tmp();
  fs.mkdirSync(path.join(dir, 'assets', 'js', 'content'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'assets', 'content'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'assets', 'js', 'content', 'a.js'), 'const u = "https://x.example.org";\n');
  fs.writeFileSync(path.join(dir, 'assets', 'content', 'b.json'), '"https://generated.example.org"');
  assert.deepEqual(scanAssetUrls(path.join(dir, 'assets'), dir).map((x) => x.file), ['assets/js/content/a.js']);
});

test('the bundled font licence is skipped, but anything else under fonts/ is still scanned', () => {
  const dir = tmp();
  fs.mkdirSync(path.join(dir, 'assets', 'fonts'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'assets', 'fonts', 'OFL.txt'), 'see https://github.com/tokotype/PlusJakartaSans\n');
  fs.writeFileSync(path.join(dir, 'assets', 'fonts', 'extra.css'), '@import url("https://fonts.googleapis.com/css");\n');
  assert.deepEqual(scanAssetUrls(path.join(dir, 'assets'), dir).map((x) => x.file), ['assets/fonts/extra.css']);
});

test('fill: blanks with accept values are still checked when another blank is regex-only', () => {
  const step = (a) => `type: fill\nid: m2-l4-s1\nprompt: "Fill."\nabc: |\n${indent(`${HEAD}C @{b1} @{b2} F |]`)}\nblanks:\n  b1: {accept: ${a}}\n  b2: {regex: "^[A-G]$"}`;
  const bad = run(withStep(step('["D", "D3"]'))(fixture()));
  assert.ok(errors(bad).some((p) => p.code === 'BAR_LENGTH' && /blank b1 = "D3"/.test(p.message)), text(bad));
  assert.ok(warnings(bad).some((p) => p.code === 'fill_unchecked'));
});

test('a %%MIDI program outside the bank is reported at its own line', () => {
  const r = run(replace(L1, 'K:C\nC D E F |]', 'K:C\n%%MIDI program 100\nC D E F |]')(fixture()));
  const fence = lineIn(L1, '```abc');
  assert.match(text(r), new RegExp(`:${fence + 6}: block 2 \\(abc example\\): The voice uses %%MIDI program 100`));
});

// ---- the real course: module 1 (task 27) --------------------------------------------------------------------------

const REAL = path.join(repo, 'content');
const real = compileContent(readSource(REAL), { instruments });
const strings = JSON.parse(fs.readFileSync(path.join(repo, 'src', 'music_abc', 'assets', 'strings', 'en.json'), 'utf8'));
const abcjs = loadAbcjs();
const module1 = () => [...real.outputs].filter(([k]) => /^lessons\/m1-l\d\.json$/.test(k)).flatMap(([, v]) => JSON.parse(v).blocks.filter((b) => b.kind === 'exercise').map((b) => b.spec));

test('content/ builds and lints clean, with all 10 modules listed and written', () => {
  assert.equal(real.ok, true, text(real));
  assert.deepEqual(real.problems, []);
  assert.deepEqual(real.manifest.modules.map((m) => m.id), ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7', 'm8', 'm9', 'm10']);
  assert.deepEqual(real.manifest.modules[0].lessons.map((l) => l.id), ['m1-l1', 'm1-l2', 'm1-l3']);
  assert.deepEqual(real.manifest.modules[1].lessons.map((l) => l.id), ['m2-l1', 'm2-l2', 'm2-l3', 'm2-l4']);
  assert.equal(real.manifest.modules[1].checkpoint.id, 'm2-cp');
  assert.deepEqual(real.manifest.modules[2].lessons.map((l) => l.id), ['m3-l1', 'm3-l2', 'm3-l3', 'm3-l4', 'm3-l5']);
  assert.equal(real.manifest.modules[2].checkpoint.id, 'm3-cp');
  assert.deepEqual(real.manifest.modules[3].lessons.map((l) => l.id), ['m4-l1', 'm4-l2', 'm4-l3', 'm4-l4', 'm4-l5']);
  assert.equal(real.manifest.modules[3].checkpoint.id, 'm4-cp');
  assert.deepEqual(real.manifest.modules[4].lessons.map((l) => l.id), ['m5-l1', 'm5-l2', 'm5-l3', 'm5-l4', 'm5-l5']);
  assert.equal(real.manifest.modules[4].checkpoint.id, 'm5-cp');
  assert.deepEqual(real.manifest.modules[5].lessons.map((l) => l.id), ['m6-l1', 'm6-l2', 'm6-l3', 'm6-l4', 'm6-l5']);
  assert.equal(real.manifest.modules[5].checkpoint.id, 'm6-cp');
  assert.deepEqual(real.manifest.modules[6].lessons.map((l) => l.id), ['m7-l1', 'm7-l2', 'm7-l3', 'm7-l4', 'm7-l5']);
  assert.equal(real.manifest.modules[6].checkpoint.id, 'm7-cp');
  assert.deepEqual(real.manifest.modules[7].lessons.map((l) => l.id), ['m8-l1', 'm8-l2', 'm8-l3', 'm8-l4']);
  assert.equal(real.manifest.modules[7].checkpoint.id, 'm8-cp');
  assert.deepEqual(real.manifest.modules[8].lessons.map((l) => l.id), ['m9-l1', 'm9-l2', 'm9-l3', 'm9-l4', 'm9-l5']);
  assert.equal(real.manifest.modules[8].checkpoint.id, 'm9-cp');
  assert.deepEqual(real.manifest.modules[9].lessons.map((l) => l.id), ['m10-l1', 'm10-l2']);
  assert.equal(real.manifest.modules[9].checkpoint, undefined); // the capstone has no checkpoint: its own check is the rubric
});

test('a module without lessons would not break unlocking, progress or "next"; every real module has some', () => {
  const fresh = evaluateProgress(real.manifest, {});
  assert.equal(fresh.next, 'm1-l1');
  assert.deepEqual(fresh.problems, []);
  const m1 = real.manifest.modules[0].lessons;
  const lessons = Object.fromEntries(m1.map((l) => [l.id, { status: 'completed', steps: Object.fromEntries(l.steps.map((s) => [s.id, { passed: true, helped: false }])) }]));
  const done = evaluateProgress(real.manifest, { lessons });
  assert.equal(done.modules[0].status, 'completed');
  assert.equal(done.next, 'm2-l1');
  for (const m of done.modules.slice(1)) assert.equal(m.status, 'not_started');
  assert.deepEqual(done.modules.slice(10).filter((m) => m.requiredTotal !== 0 || m.lessons.length !== 0), []);
});

test('module 1: every solution passes the runtime grader and every start fails it', () => {
  const steps = module1();
  assert.deepEqual([...new Set(steps.map((s) => s.type))].sort(), ['fill', 'fix', 'listen', 'live', 'match', 'qc', 'write']);
  for (const spec of steps) {
    const e = createEngine(abcjs, { strings, settings: { instruments, original: spec.abc } });
    if (spec.type === 'fix') {
      assert.equal(gradeFix(e, spec, spec.solution).passed, true, spec.id);
      assert.equal(gradeFix(e, spec, spec.abc).passed, false, spec.id);
    } else if (spec.type === 'write') {
      assert.equal(gradeWrite(e, spec, spec.solution).passed, true, spec.id);
      assert.equal(gradeWrite(e, spec, spec.abc).passed, false, spec.id);
    } else if (spec.type === 'fill') {
      assert.equal(gradeFill(spec, solutionValues(spec), { strings }).passed, true, spec.id);
      assert.equal(gradeFill(spec, {}, { strings }).passed, false, spec.id);
    } else if (spec.type === 'live') {
      assert.equal(gradeLive(e, spec, { text: spec.abc, acked: true }).passed, false, `${spec.id} start`);
    } else if (spec.type === 'match') {
      assert.equal(gradePairs(spec, spec.pairs.map((p, i) => i)).passed, true, spec.id);
      assert.equal(gradePairs(spec, []).passed, false, spec.id);
    } else {
      const body = spec.type === 'listen' ? spec.question : spec;
      assert.equal(gradeQc(spec, body.answer || []).passed, true, spec.id);
      if (body.mode !== 'preference') assert.equal(gradeQc(spec, []).passed, false, spec.id);
    }
  }
});

test('module 1: the live steps accept a real edit and reject a wrong one', () => {
  const byId = (id) => module1().find((s) => s.id === id);
  const grade = (spec, text) => gradeLive(createEngine(abcjs, { strings, settings: { instruments, original: spec.abc } }), spec, { text });
  const comment = byId('m1-l2-s4');
  assert.equal(grade(comment, comment.abc.replace('K:G\n', 'K:G\n% my note\n')).passed, true);
  assert.equal(grade(comment, comment.abc.replace('G A B c', 'G A B d')).passed, false, 'changed notes');
  const tempo = byId('m1-l3-s2');
  assert.equal(grade(tempo, tempo.abc.replace('K:C', 'K:D').replace('=80', '=120')).passed, true);
  assert.equal(grade(tempo, tempo.abc.replace('K:C', 'K:D')).passed, false, 'key only');
  assert.equal(grade(tempo, tempo.abc.replace('=80', '=120')).passed, false, 'tempo only');
  const one = byId('m1-l1-s3');
  assert.equal(gradeLive(createEngine(abcjs, { strings }), one, { text: one.abc.replace('G2', 'C2'), acked: true }).passed, true);
  assert.equal(gradeLive(createEngine(abcjs, { strings }), one, { text: one.abc.replace('G2', 'C2'), acked: false }).passed, false, 'no acknowledgement');
});

test('module 1: the preference steps store an instrument program from the bank and a style text', () => {
  const stores = module1().filter((s) => s.stores);
  assert.deepEqual(stores.map((s) => s.stores), ['style', 'instrument']);
  const programs = new Set(instruments.filter((i) => Number.isInteger(i.program)).map((i) => i.program));
  for (const o of stores[1].options) assert.ok(programs.has(Number(o.id)), o.text);
  assert.ok(stores[0].options.every((o) => o.text && !/^\d+$/.test(o.text)));
  assert.equal(module1().find((s) => s.id === 'm1-l3-s1').saveTo, 'book');
});
