import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { compileContent, readSource, stableJson, writeOutputs } from '../../tools/lib/compile.mjs';
import { evaluateProgress } from '../../src/music_abc/assets/js/validators/progress-rules.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '..', '..');
const FIXTURE = path.join(here, 'fixtures', 'content');
const BUILD = path.join(repo, 'tools', 'content-build.mjs');
const instruments = JSON.parse(fs.readFileSync(path.join(repo, 'src', 'music_abc', 'assets', 'instruments.json'), 'utf8'));

const tmpDirs = [];
const tmp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'abc-content-')); tmpDirs.push(d); return d; };
test.after(() => { for (const d of tmpDirs) fs.rmSync(d, { recursive: true, force: true }); });

const fixture = () => readSource(FIXTURE); // LF text even when the checkout has CRLF (autocrlf on Windows)
const compile = (files) => compileContent(files, { instruments });
const withFile = (name, fn) => { const f = fixture(); f.set(name, fn(f.get(name))); return f; };
const build = (...args) => spawnSync(process.execPath, [BUILD, '--report', path.join(tmp(), 'report.json'), ...args], { encoding: 'utf8' }); // keep the repo's report out of the tests
const listFiles = (dir) => fs.readdirSync(dir, { recursive: true, withFileTypes: true })
  .filter((e) => e.isFile()).map((e) => path.relative(dir, path.join(e.parentPath, e.name)).split(path.sep).join('/')).sort();
const copyDir = (from, to) => { fs.cpSync(from, to, { recursive: true }); };

const LESSON = 'm02-pitch/01-first-notes.md';
const appendTo = (extra) => withFile(LESSON, (t) => `${t}\n${extra}\n`);
const codes = (r) => r.errors.map((e) => e.code);
const messages = (r) => r.errors.map((e) => e.message).join('\n');
const textHtml = (r, id = 'm2-l1') => JSON.parse(r.outputs.get(`lessons/${id}.json`)).blocks.filter((b) => b.kind === 'text').map((b) => b.html).join('');

test('the fixture compiles to the documented files', () => {
  const r = compile(fixture());
  assert.equal(r.ok, true, messages(r));
  assert.deepEqual([...r.outputs.keys()].sort(), [
    'cheatsheets/m2.html', 'glossary.json', 'lessons/m2-cp.json', 'lessons/m2-l1.json', 'lessons/m2-l2.json', 'lessons/m2-l3.json',
    'manifest.json', 'prompt-checklist.json', 'samples/index.json', 'samples/sample-one.json', 'tunebooks/messy.abc',
  ]);
  const m = r.manifest;
  assert.equal(m.contentVersion.length, 64);
  assert.deepEqual(m.glossary, ['bar', 'pitch']);
  assert.deepEqual(m.modules[0].lessons.map((l) => l.id), ['m2-l1', 'm2-l2', 'm2-l3']);
  assert.deepEqual(m.modules[0].lessons[1].steps, [{ id: 'm2-l2-s1', required: true }, { id: 'm2-l2-s2', required: false }]);
  assert.deepEqual(m.modules[0].checkpoint.steps, [{ id: 'm2-cp-s1', points: 2, required: true }]);
  const lesson = JSON.parse(r.outputs.get('lessons/m2-l1.json'));
  assert.deepEqual(lesson.blocks.map((b) => b.kind), ['text', 'example', 'exercise']);
  assert.equal(lesson.blocks[0].keyPoint, true);
  assert.match(lesson.blocks[0].html, /<code>C D E<\/code>/);
  assert.match(lesson.blocks[0].html, /<a href="#\/cheatsheet\/m2">/);
  assert.equal(lesson.blocks[1].abc, 'X:1\nT:Up\nM:4/4\nL:1/4\nK:C\nC D E F |]\n');
  assert.equal(lesson.blocks[2].promptHtml, 'Which letter comes after <strong>C</strong>?');
  assert.equal(lesson.blocks[2].spec.id, 'm2-l1-s1');
  assert.equal(JSON.parse(r.outputs.get('samples/sample-one.json')).id, 'sample-one');
  assert.match(r.outputs.get('cheatsheets/m2.html'), /<table>/);
  assert.equal(r.outputs.get('tunebooks/messy.abc').includes('\r'), false);
});

test('the manifest is what progress-rules reads', () => {
  const m = compile(fixture()).manifest;
  const p = evaluateProgress(m, { lessons: {}, checkpoints: {} });
  assert.deepEqual(p.problems, []);
  assert.equal(p.next, 'm2-l1');
  assert.equal(p.lessons['m2-l2'].requiredTotal ?? 1, 1);
});

test('a module video in course.yml reaches the manifest, and a module without one has no video key', () => {
  const plain = compile(fixture());
  assert.equal('video' in JSON.parse(plain.outputs.get('manifest.json')).modules[0], false);
  const withVideo = compile(withFile('course.yml', (t) => `${t.trimEnd()}\n    video: {minutes: 4}\n`));
  assert.deepEqual(withVideo.errors, []);
  assert.deepEqual(JSON.parse(withVideo.outputs.get('manifest.json')).modules[0].video, { minutes: 4 });
  for (const bad of ['video: 4', 'video: {minutes: 0}', 'video: {minutes: 2.5}', 'video: {minutes: 61}', 'video: {minutes: 4, url: x}']) {
    const r = compile(withFile('course.yml', (t) => `${t.trimEnd()}\n    ${bad}\n`));
    assert.ok(messages(r).includes('video must look like {minutes: 4}'), bad);
  }
});

test('a module video can give each lesson its part, as seconds in the manifest; parts are checked', () => {
  const ok = compile(withFile('course.yml', (t) => `${t.trimEnd()}\n    video: {minutes: 4, lessons: {m2-l1: "0:15-1:03", m2-cp: "3:05-3:50"}}\n`));
  assert.deepEqual(ok.errors, []);
  assert.deepEqual(JSON.parse(ok.outputs.get('manifest.json')).modules[0].video,
    { minutes: 4, lessons: { 'm2-l1': { start: 15, end: 63 }, 'm2-cp': { start: 185, end: 230 } } });
  for (const bad of ['{m2-l1: "1:03-0:15"}', '{m2-l1: "0:15"}', '{m2-l1: "0:15-9:00"}', '{m2-l1: 15}']) {
    const r = compile(withFile('course.yml', (t) => `${t.trimEnd()}\n    video: {minutes: 4, lessons: ${bad}}\n`));
    assert.match(messages(r), /video\.lessons\.m2-l1 must be a part of the video/, bad);
  }
  const foreign = compile(withFile('course.yml', (t) => `${t.trimEnd()}\n    video: {minutes: 4, lessons: {m3-l1: "0:15-1:03"}}\n`));
  assert.match(messages(foreign), /names m3-l1, which is not a lesson or checkpoint of this module/);
});

test('token defaults come from course.yml and are exposed in the manifest', () => {
  assert.deepEqual(compile(fixture()).manifest.tokens, { instrument: 'piano', style: 'folk' });
  const r = compile(withFile('course.yml', (t) => t.replace('  style:\n    default: folk\n', '')));
  assert.ok(codes(r).includes('token_no_default'), messages(r));
  assert.match(r.errors.find((e) => e.code === 'token_no_default').message, /02-bars\.md/);
  assert.ok(codes(compile(withFile('course.yml', (t) => `${t}  extra: 1\n`))).length > 0);
});

test('tokens in prose are only allowed in text that leads into a prompt or optional step', () => {
  const r = compile(withFile(LESSON, (t) => t.replace('Letters name pitches.', 'Letters in {{style}} name pitches.')));
  assert.deepEqual(codes(r), ['token_not_allowed']);
  assert.match(r.errors[0].message, /^m02-pitch\/01-first-notes\.md:\d+/);
});

test('spec errors surface with the file name, a line and the step', () => {
  const r = compile(withFile('m02-pitch/02-bars.md', (t) => t.replace('type: fix', 'type: fixx')));
  assert.equal(r.ok, false);
  assert.equal(r.outputs, null);
  const e = r.errors.find((x) => x.code === 'unknown_type');
  assert.ok(e, messages(r));
  assert.equal(e.file, 'm02-pitch/02-bars.md');
  assert.ok(e.line > 1);
  assert.match(e.message, /^m02-pitch\/02-bars\.md:\d+, lesson m2-l2, step m2-l2-s1/);
  assert.ok(codes(compile(withFile('m02-pitch/02-bars.md', (t) => t.replace('name: bars.match', 'name: bars.nope')))).includes('unknown_check'));
  assert.ok(codes(compile(appendTo('```exercise\ntype: ear\nid: m2-l1-s2\nprompt: x\n```'))).includes('audio_alt_missing'));
  assert.ok(codes(compile(withFile(LESSON, (t) => t.replace('m2-l1-s1', 'm2-l1-s9x')))).includes('id_format'));
});

test('front matter and structure problems', () => {
  assert.ok(codes(compile(withFile(LESSON, (t) => t.replace('module: 2', 'module: 3')))).includes('module_mismatch'));
  assert.ok(codes(compile(withFile(LESSON, (t) => t.replace('glossary: [pitch]', 'glossary: [nope]')))).includes('unknown_ref'));
  const f = fixture(); f.set('m07-x/01.md', f.get(LESSON));
  assert.ok(codes(compile(f)).includes('module_unknown'));
  assert.ok(codes(compile(withFile(LESSON, (t) => t.replace(/^---\n/, '')))).includes('front_matter'));
  const nofm = fixture(); nofm.delete('course.yml');
  assert.ok(codes(compile(nofm)).includes('course_missing'));
  assert.ok(codes(compile(appendTo('```\nexercise\n```\n\n- item\n\n  ```exercise\n  type: qc\n  ```'))).includes('nested_fence'));
});

test('raw HTML in Markdown is rejected with file and line, not escaped', () => {
  const cases = ['<b>bold</b>', '<script>alert(1)</script>', '<div>\nblock\n</div>', 'text <span>inline</span> text', '<!-- comment -->', '<img src=x onerror=alert(1)>', '<br/>'];
  for (const html of cases) {
    const r = compile(appendTo(html));
    assert.equal(r.ok, false, `accepted: ${html}`);
    assert.ok(codes(r).includes('raw_html'), `${html}: ${codes(r)}`);
    assert.match(r.errors[0].message, /^m02-pitch\/01-first-notes\.md:\d+: /);
  }
  const base = fixture().get(LESSON).split('\n').length; // the appended text starts after the file's own lines
  const r = compile(appendTo('line one\n\n<b>here</b>'));
  assert.equal(r.errors[0].line, base + 3);
  assert.ok(codes(compile(withFile('data/cheatsheets/m2.md', (t) => `${t}\n<u>x</u>\n`))).includes('raw_html'));
  assert.ok(codes(compile(withFile(LESSON, (t) => t.replace('**C**', '<b>C</b>')))).includes('raw_html'));
});

test('HTML-looking text inside code is fine and entities stay text', () => {
  const r = compile(appendTo('Use `<b>` and `a < b` and &lt;script&gt; and 5 < 6 > 3.\n\n    <div>indented code</div>\n\n```text\n<script>x</script>\n```'));
  assert.equal(r.ok, true, messages(r));
  const html = textHtml(r);
  assert.ok(!html.includes('<script>') && !html.includes('<div>'));
  assert.match(html, /&lt;script&gt;/);
});

test('external, javascript:, data:, mailto: and relative links are rejected', () => {
  const bad = [
    '[x](https://example.com)', '[x](http://example.com/a)', '[x](//example.com)', '[x](javascript:alert(1))', '[x](JaVaScRiPt:alert(1))',
    '[x](data:text/html;base64,AAAA)', '[x](mailto:a@b.c)', '[x](other.md)', '[x](../x)', '[x](/abs)', '[x](#top)', '[x]()', '[x](#/ok) [y](ftp://h)',
    '<https://example.com>', '<mailto:a@b.c>', '[x][r]\n\n[r]: https://example.com', '[r]\n\n[r]: javascript:alert(1)',
  ];
  for (const md of bad) {
    const r = compile(appendTo(md));
    assert.equal(r.ok, false, `accepted: ${md}`);
    assert.ok(codes(r).includes('bad_link') || codes(r).includes('raw_html'), `${md}: ${codes(r)}`);
  }
  const r = compile(appendTo('[x](https://example.com)'));
  assert.equal(r.errors[0].code, 'bad_link');
  assert.match(r.errors[0].message, /only internal routes/);
  assert.match(r.errors[0].message, /^m02-pitch\/01-first-notes\.md:\d+: /);
  assert.ok(codes(compile(withFile('data/cheatsheets/m2.md', (t) => `${t}\n[x](https://example.com)\n`))).includes('bad_link'));
});

test('internal routes are accepted, including reference style; bare URLs are not linkified', () => {
  const r = compileContent(appendTo('[ok](#/lesson/m2-l2/1) and [ref][r]\n\n[r]: #/sandbox\n\nplain https://example.com text'), { instruments, lint: () => [] }); // the lint (content.test.js) rejects the bare address
  assert.equal(r.ok, true, messages(r));
  const html = textHtml(r);
  assert.match(html, /<a href="#\/sandbox">ref<\/a>/);
  assert.equal((html.match(/<a /g) || []).length, 3); // the cheat sheet link of the fixture, plus the two above
  assert.ok(!/<a [^>]*example\.com/.test(html));
});

test('images are rejected', () => {
  for (const md of ['![alt](#/x)', '![alt](https://example.com/a.png)', '![alt][r]\n\n[r]: #/x']) {
    const r = compile(appendTo(md));
    assert.ok(codes(r).includes('image_not_allowed'), md);
  }
});

test('YAML: anchors, aliases, duplicate keys, custom tags and bad syntax are errors with a line', () => {
  const ex = (body) => appendTo(`\`\`\`exercise\ntype: qc\nid: m2-l1-s2\nprompt: x\nmode: single\n${body}\n\`\`\``);
  const opts = '  - {id: a, text: "A"}\n  - {id: b, text: "B"}';
  const alias = compile(ex(`options: &o\n${opts}\nanswer: [a]\nfeedback:\n  a: x\nextra: *o`));
  assert.ok(codes(alias).includes('yaml_alias'), messages(alias));
  assert.ok(codes(compile(ex(`options:\n${opts}\nanswer: [a]\nanswer: [b]`))).includes('yaml'));
  assert.ok(codes(compile(ex(`options:\n${opts}\nanswer: !!js/function "function(){}"`))).includes('yaml'));
  assert.ok(codes(compile(ex(`options:\n${opts}\nanswer: !custom [a]`))).includes('yaml'));
  const syntax = compile(ex('options: [unclosed'));
  assert.ok(codes(syntax).includes('yaml'));
  assert.match(syntax.errors.find((e) => e.code === 'yaml').message, /^m02-pitch\/01-first-notes\.md:\d+: invalid YAML/);
  const fm = compile(withFile(LESSON, (t) => t.replace('kind: lesson', 'kind: lesson\nkind: lesson')));
  assert.ok(codes(fm).includes('yaml'));
  const merge = compile(withFile(LESSON, (t) => t.replace('kind: lesson', 'base: &b {x: 1}\nother: *b\nkind: lesson')));
  assert.ok(codes(merge).includes('yaml_alias'));
});

test('lesson ids cannot be used for path traversal', () => {
  for (const id of ['../../evil', 'm2-l1/../../x', 'm2-l3\\..\\x', '..', 'm2-l1.json', 'M2-L1']) {
    const r = compile(withFile(LESSON, (t) => t.replace('id: m2-l1\n', `id: "${id.replace(/\\/g, '\\\\')}"\n`)));
    assert.equal(r.ok, false, id);
    assert.equal(r.outputs, null);
  }
});

test('output is deterministic and independent of line endings', () => {
  const a = compile(fixture());
  const b = compile(fixture());
  assert.equal(a.manifest.contentVersion, b.manifest.contentVersion);
  assert.deepEqual([...a.outputs], [...b.outputs]);
  const crlf = new Map([...fixture()].map(([k, v]) => [k, v.replace(/\n/g, '\r\n')]));
  const dir = tmp();
  copyDir(FIXTURE, path.join(dir, 'src'));
  for (const [k, v] of crlf) fs.writeFileSync(path.join(dir, 'src', ...k.split('/')), v);
  const c = compileContent(readSource(path.join(dir, 'src')), { instruments });
  assert.equal(c.manifest.contentVersion, a.manifest.contentVersion);
  for (const text of a.outputs.values()) assert.equal(text.includes('\r'), false);
  assert.notEqual(compile(withFile(LESSON, (t) => t.replace('Letters name pitches.', 'Letters name pitches!'))).manifest.contentVersion, a.manifest.contentVersion);
  assert.equal(stableJson({ b: 1, a: { d: 1, c: [{ z: 1, y: undefined }] } }), '{\n  "a": {\n    "c": [\n      {\n        "z": 1\n      }\n    ],\n    "d": 1\n  },\n  "b": 1\n}\n');
});

test('the CLI writes the documented files, twice byte-identically, and replaces stale output', () => {
  const out = tmp();
  const r1 = build('--src', FIXTURE, '--out', out);
  assert.equal(r1.status, 0, r1.stderr);
  const files = listFiles(out);
  assert.deepEqual(files, ['cheatsheets/m2.html', 'glossary.json', 'lessons/m2-cp.json', 'lessons/m2-l1.json', 'lessons/m2-l2.json', 'lessons/m2-l3.json', 'manifest.json', 'prompt-checklist.json', 'samples/index.json', 'samples/sample-one.json', 'tunebooks/messy.abc']);
  const snapshot = Object.fromEntries(files.map((f) => [f, fs.readFileSync(path.join(out, f))]));
  fs.writeFileSync(path.join(out, 'lessons', 'stale.json'), '{}');
  const r2 = build(`--src=${FIXTURE}`, `--out=${out}`);
  assert.equal(r2.status, 0, r2.stderr);
  assert.deepEqual(listFiles(out), files);
  for (const f of files) assert.ok(snapshot[f].equals(fs.readFileSync(path.join(out, f))), f);
  assert.equal(JSON.parse(fs.readFileSync(path.join(out, 'manifest.json'), 'utf8')).contentVersion.length, 64);
});

test('an empty or missing src gives an empty but valid manifest', () => {
  const r = compile(new Map());
  assert.equal(r.ok, true);
  assert.deepEqual(r.manifest.modules, []);
  assert.deepEqual(r.manifest.glossary, []);
  assert.equal(evaluateProgress(r.manifest, {}).next, null);
  const out = tmp();
  const run = build('--src', tmp(), '--out', out);
  assert.equal(run.status, 0, run.stderr);
  assert.deepEqual(listFiles(out), ['glossary.json', 'manifest.json', 'prompt-checklist.json']);
  const m = JSON.parse(fs.readFileSync(path.join(out, 'manifest.json'), 'utf8'));
  assert.equal(m.schema, 1);
  assert.deepEqual(m.modules, []);
  assert.equal(m.contentVersion, r.manifest.contentVersion);
});

test('a data-only content/ (the prompt checklist, no course.yml yet) builds with no modules', () => {
  const out = tmp();
  const src = tmp(); // the repo's content/ has a course now, so use its data folder alone
  fs.mkdirSync(path.join(src, 'data'));
  fs.copyFileSync(path.join(here, '..', '..', 'content', 'data', 'prompt-checklist.yml'), path.join(src, 'data', 'prompt-checklist.yml'));
  fs.cpSync(path.join(repo, 'content', 'data', 'ai-output-samples'), path.join(src, 'data', 'ai-output-samples'), { recursive: true });
  const run = build('--src', src, '--out', out);
  assert.equal(run.status, 0, run.stderr);
  const samples = fs.readdirSync(path.join(repo, 'content', 'data', 'ai-output-samples')).filter((f) => f.endsWith('.abc')).map((f) => `samples/${f.replace(/.abc$/, '.json')}`);
  assert.deepEqual(listFiles(out), ['glossary.json', 'manifest.json', 'prompt-checklist.json', ...samples, 'samples/index.json'].sort());
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(out, 'manifest.json'), 'utf8')).modules, []);
  assert.ok(JSON.parse(fs.readFileSync(path.join(out, 'prompt-checklist.json'), 'utf8')).items.length >= 9);
  // data files alone are fine; a lesson without course.yml is still an error
  const files = new Map([['data/prompt-checklist.yml', 'items:\n  - {id: a, label: A, regex: abc}\n']]);
  assert.equal(compile(files).ok, true);
  files.set('m01-x/01.md', '---\nid: m1-l1\n---\n');
  assert.ok(codes(compile(files)).includes('course_missing'));
});

test('nothing is written when the content has errors, and the exit code is 1 with the file and line', () => {
  const dir = tmp();
  const src = path.join(dir, 'src'); const out = path.join(dir, 'out');
  copyDir(FIXTURE, src);
  const file = path.join(src, 'm02-pitch', '01-first-notes.md');
  fs.writeFileSync(file, `${fs.readFileSync(file, 'utf8')}\n[x](https://example.com)\n`);
  const run = build('--src', src, '--out', out);
  assert.equal(run.status, 1);
  assert.match(run.stderr, /m02-pitch\/01-first-notes\.md:\d+: link/);
  assert.equal(fs.existsSync(out), false);
  assert.equal(build('--bogus').status, 1);
});

test('the lint stage runs after validation, can fail the build, and sees the parsed lessons', () => {
  let seen = null;
  const ok = compileContent(fixture(), { instruments, lint: (ctx) => { seen = ctx; return [{ severity: 'warning', code: 'w', file: null, line: null, message: 'careful' }]; } });
  assert.equal(ok.ok, true);
  assert.equal(ok.warnings.length, 1);
  assert.deepEqual(seen.lessons.map((l) => l.meta.id), ['m2-l1', 'm2-l2', 'm2-l3', 'm2-cp']);
  assert.equal(seen.course.modules.length, 1);
  const fail = compileContent(fixture(), { instruments, lint: () => [{ severity: 'error', code: 'x', file: 'f', line: 1, message: 'f:1: broken' }] });
  assert.equal(fail.ok, false);
  assert.equal(fail.outputs, null);
  let called = false;
  compileContent(withFile(LESSON, (t) => t.replace('type: qc', 'type: nope')), { instruments, lint: () => { called = true; return []; } });
  assert.equal(called, false);
});

test('an explicit --src that is missing or not a directory fails and leaves the output untouched', () => {
  const dir = tmp();
  const out = path.join(dir, 'out');
  assert.equal(build('--src', FIXTURE, '--out', out).status, 0);
  const before = fs.readFileSync(path.join(out, 'manifest.json'), 'utf8');
  for (const src of [path.join(dir, 'missing'), path.join(FIXTURE, 'course.yml')]) {
    const run = build('--src', src, '--out', out);
    assert.equal(run.status, 1);
    assert.match(run.stderr, /not a directory/);
    assert.equal(fs.readFileSync(path.join(out, 'manifest.json'), 'utf8'), before);
  }
});

test('the output directory is never deleted blindly: foreign files, overlapping paths and failed writes', () => {
  const dir = tmp();
  const src = path.join(dir, 'src'); copyDir(FIXTURE, src);
  const out = path.join(dir, 'out');
  assert.equal(build('--src', src, '--out', out).status, 0);
  const before = fs.readFileSync(path.join(out, 'manifest.json'), 'utf8');
  // foreign files, also inside a compiler folder: refuse and keep everything
  for (const rel of ['notes.txt', 'samples/mine.txt', 'mine/x.json']) {
    const f = path.join(out, ...rel.split('/'));
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, 'mine');
    const run = build('--src', src, '--out', out);
    assert.equal(run.status, 1, rel);
    assert.match(run.stderr, /not compiler output/);
    assert.equal(fs.readFileSync(f, 'utf8'), 'mine');
    fs.rmSync(f); if (rel.includes('/') && rel !== 'samples/mine.txt') fs.rmSync(path.dirname(f), { recursive: true });
  }
  // out equal to, inside, or containing src
  for (const o of [src, path.join(src, 'build'), dir, path.dirname(dir)]) {
    const run = build('--src', src, '--out', o);
    assert.equal(run.status, 1, o);
    assert.match(run.stderr, /must not be the same or contain each other/);
  }
  assert.ok(fs.existsSync(path.join(src, 'course.yml')));
  assert.ok(fs.existsSync(path.join(src, 'm02-pitch', 'checkpoint.md')));
  // a failed write keeps the old output and removes the staging directory
  const bad = new Map([['manifest.json', '{}'], ['lessons/x.json', 42]]);
  assert.throws(() => writeOutputs(out, bad, src));
  assert.equal(fs.readFileSync(path.join(out, 'manifest.json'), 'utf8'), before);
  assert.deepEqual(fs.readdirSync(dir).filter((n) => n.includes('.tmp-') || n.includes('.old-')), []);
});

test('plain-text fields reject raw HTML; abc fields and the prompt are exempt', () => {
  const S2 = 'm2-l1-s2';
  const ex = (extra) => appendTo(`\`\`\`exercise
type: qc
id: ${S2}
prompt: Pick one
mode: single
options:
  - {id: a, text: "A"}
  - {id: b, text: "B"}
answer: [a]
${extra}
\`\`\``);
  assert.equal(compile(ex('hints: ["ok a < b"]')).ok, true);
  for (const extra of ['hints: ["<b>x</b>"]', 'success: "<img src=x>"', 'feedback: {a: "<script>x</script>"}', 'explain: "<!-- c -->"']) {
    const r = compile(ex(extra));
    assert.ok(codes(r).includes('raw_html'), extra);
    assert.match(r.errors.find((e) => e.code === 'raw_html').message, /^m02-pitch\/01-first-notes\.md:\d+: step m2-l1-s2/);
  }
  assert.ok(codes(compile(withFile(LESSON, (t) => t.replace('text: "D"', 'text: "<i>D</i>"')))).includes('raw_html'));
  assert.ok(codes(compile(withFile('data/glossary.yml', (t) => t.replace('How high or low a note sounds.', 'See <a href=x>this</a>')))).includes('glossary'));
  assert.ok(codes(compile(withFile('data/prompt-checklist.yml', (t) => t.replace('Say the meter.', '<b>Say</b>')))).includes('checklist'));
  const abc = compile(withFile('m02-pitch/02-bars.md', (t) => t.replace('solution: |', 'solution: |\n  %comment <b> decoration !<(! text')));
  assert.ok(!codes(abc).includes('raw_html'), messages(abc));
});

test('output names must be lowercase, not reserved and unique', () => {
  const add = (name) => { const f = fixture(); f.set(`data/tunebooks/${name}.abc`, 'X:1\nT:t\nM:4/4\nL:1/4\nK:C\nC D E F |]\n'); return compile(f); };
  for (const n of ['Messy2', 'con', 'NUL', 'com1', 'lpt9', 'a_b', 'a.b']) assert.ok(codes(add(n)).includes('file_name'), n);
  assert.equal(add('fine-2').ok, true);
  const f = fixture(); f.set('data/cheatsheets/Upper.md', '# x\n');
  assert.ok(codes(compile(f)).includes('file_name'));
});

test('errors in data files carry a line, and a broken glossary does not cascade', () => {
  const g = compile(withFile('data/glossary.yml', (t) => `${t}- id: bar
  term: Again
  definition: twice
`));
  const dup = g.errors.find((e) => e.code === 'glossary');
  assert.match(dup.message, /^data\/glossary\.yml:\d+: /);
  assert.ok(dup.line > 1);
  const c = compile(withFile('data/prompt-checklist.yml', (t) => `${t}  - id: key
    label: x
`));
  assert.ok(c.errors.find((e) => e.code === 'checklist').line > 1);
  const course = compile(withFile('course.yml', (t) => t.replace('color: "#3366aa"', 'color: red')));
  assert.ok(course.errors[0].line > 1);
  const fm = compile(withFile(LESSON, (t) => t.replace('module: 2', 'module: 3')));
  assert.ok(fm.errors.every((e) => e.line >= 2));
  // an unparsable glossary or checklist reports itself only
  const broken = compile(withFile('data/glossary.yml', () => 'a: [unclosed\n'));
  assert.deepEqual(codes(broken), ['yaml']);
  const broken2 = compile(withFile('data/prompt-checklist.yml', () => 'items: [unclosed\n'));
  assert.deepEqual(codes(broken2), ['yaml']);
});

test('leftover staging directories of crashed runs are swept, and nothing else', () => {
  const dir = tmp();
  const out = path.join(dir, 'out');
  const stale = ['out.tmp-111', 'out.old-222'].map((n) => path.join(dir, n));
  const keep = ['out.tmp-abc', 'other.tmp-1', 'out.old-1x'].map((n) => path.join(dir, n));
  for (const d of [...stale, ...keep]) { fs.mkdirSync(d); fs.writeFileSync(path.join(d, 'f'), 'x'); }
  assert.equal(build('--src', FIXTURE, '--out', out).status, 0);
  for (const d of stale) assert.equal(fs.existsSync(d), false, d);
  for (const d of keep) assert.equal(fs.existsSync(d), true, d);
});
