// `npm run content:lint`: spec validation plus the content lint (app plan 4.6) over content/, and the external-address
// scan of the shipped assets. Writes content-lint-report.json (repo root unless --report; git-ignored); exit code 1 on
// any error. A missing content/ folder is fine: the assets are still scanned.
// Usage: node tools/content-lint.mjs [--src <dir>] [--report <file>] [--write-snapshot]
//   --write-snapshot  record the lesson and step ids of --src in tests/js/fixtures/manifest-snapshot.json (the
//                     deliberate way to accept that a published step id is gone; adding ids needs no update).
//                     Refuses (exit 1) when an id of the existing snapshot would disappear or the snapshot would be empty,
//                     unless --allow-removal; --snapshot-file picks another file (tests).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { formatProblems } from './lib/compile.mjs';
import { buildReport, lintSource, missingIds, snapshotLessons, stableJson, writeReport } from './lib/run-lint.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SNAPSHOT = path.join(root, 'tests', 'js', 'fixtures', 'manifest-snapshot.json');
const USAGE = 'usage: content-lint.mjs [--src <dir>] [--report <file>] [--write-snapshot [--allow-removal] [--snapshot-file <file>]]';

function parseArgs(argv) {
  const o = { srcGiven: false, src: path.join(root, 'content'), report: path.join(root, 'content-lint-report.json'), snapshot: false, allowRemoval: false, snapshotFile: SNAPSHOT };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--write-snapshot') { o.snapshot = true; continue; }
    if (argv[i] === '--allow-removal') { o.allowRemoval = true; continue; }
    const m = /^--(src|report|snapshot-file)(?:=(.*))?$/.exec(argv[i]);
    if (!m) throw new Error(`unknown argument ${argv[i]} (${USAGE})`);
    const value = m[2] !== undefined ? m[2] : argv[++i];
    if (!value) throw new Error(`--${m[1]} needs a value`);
    o[m[1] === 'snapshot-file' ? 'snapshotFile' : m[1]] = path.resolve(value);
    if (m[1] === 'src') o.srcGiven = true;
  }
  return o;
}

function main() {
  const o = parseArgs(process.argv.slice(2));
  if (o.srcGiven && !(fs.existsSync(o.src) && fs.statSync(o.src).isDirectory())) throw new Error(`--src ${o.src} is not a directory`);
  const { files, result, problems, errors, warnings } = lintSource(o.src, root);
  const rel = path.relative(root, o.src).split(path.sep).join('/');
  writeReport(o.report, buildReport(problems, { src: rel, files: files.size }));
  for (const line of formatProblems(problems)) console.error(line);
  if (errors.length) {
    console.error(`content-lint: ${errors.length} error(s), ${warnings.length} warning(s)`);
    return 1;
  }
  if (o.snapshot) {
    const lessons = snapshotLessons(result.manifest);
    const old = fs.existsSync(o.snapshotFile) ? JSON.parse(fs.readFileSync(o.snapshotFile, 'utf8')) : { lessons: {} };
    const gone = missingIds(old, result.manifest);
    if (!o.allowRemoval && (gone.length || !Object.keys(lessons).length)) {
      console.error(gone.length ? `content-lint: refusing to write the snapshot: these published ids would be removed: ${gone.join(', ')}` : `content-lint: refusing to write an empty snapshot (is ${rel} the right --src?)`);
      console.error('content-lint: pass --allow-removal if that is intended');
      return 1;
    }
    fs.writeFileSync(o.snapshotFile, stableJson({ schema: 1, src: rel, lessons }), 'utf8');
    console.log(`content-lint: wrote ${path.relative(root, o.snapshotFile).split(path.sep).join('/')} from ${rel}`);
  }
  console.log(files.size ? `content-lint: ok, ${files.size} file(s), ${warnings.length} warning(s)` : 'content-lint: no content yet (assets scanned)');
  return 0;
}

try {
  process.exitCode = main();
} catch (e) {
  console.error(`content-lint: ${e.message}`);
  process.exitCode = 1;
}
