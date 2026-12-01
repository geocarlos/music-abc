// The lint pipeline shared by `content-lint.mjs`, `content-build.mjs` and the tests: read the source, compile it
// (spec validation, then the lint stage of lint.mjs), scan the shipped assets for external addresses, and write the
// machine-readable report. Nothing is written to the content output here.
import fs from 'node:fs';
import path from 'node:path';
import { compileContent, readSource, stableJson } from './compile.mjs';
import { scanAssetUrls } from './lint.mjs';

/** Version of the report layout. */
export const REPORT_SCHEMA = 1;

/**
 * Compile and lint a source directory.
 * @param {string} src content directory (a missing one is an empty course)
 * @param {string} root repository root (holds `src/music_abc/assets`)
 * @returns {{files:Map<string,string>, result:object, problems:object[], errors:object[], warnings:object[]}}
 *   `result` is the `compileContent` result; its `outputs` are set only when the content itself has no errors
 */
export function lintSource(src, root) {
  const assets = path.join(root, 'src', 'music_abc', 'assets');
  const instruments = JSON.parse(fs.readFileSync(path.join(assets, 'instruments.json'), 'utf8'));
  const files = readSource(src);
  const result = compileContent(files, { instruments });
  const problems = [...result.problems, ...scanAssetUrls(assets, root)];
  return { files, result, problems, errors: problems.filter((p) => p.severity === 'error'), warnings: problems.filter((p) => p.severity === 'warning') };
}

/** The report written as `content-lint-report.json`: no timestamps or absolute paths, so it is deterministic. */
export function buildReport(problems, info) {
  const errors = problems.filter((p) => p.severity === 'error').length;
  return {
    schema: REPORT_SCHEMA, ok: errors === 0, src: info.src, files: info.files,
    errors, warnings: problems.filter((p) => p.severity === 'warning').length,
    problems: problems.map(({ severity, code, file, line, message }) => ({ severity, code, file, line, message })),
  };
}

/** Write the report (creates the folder). @param {string} file @param {object} report */
export function writeReport(file, report) {
  fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  fs.writeFileSync(file, stableJson(report), 'utf8');
}

/** Lesson id to step ids of a manifest, for the snapshot. @param {object} manifest @returns {Record<string,string[]>} */
export function snapshotLessons(manifest) {
  const out = {};
  for (const m of manifest.modules) for (const l of [...m.lessons, ...(m.checkpoint ? [m.checkpoint] : [])]) out[l.id] = l.steps.map((s) => s.id);
  return out;
}

/** Lesson and step ids of `snapshot.lessons` that the manifest no longer has. @returns {string[]} */
export function missingIds(snapshot, manifest) {
  const now = snapshotLessons(manifest); const out = [];
  for (const [id, steps] of Object.entries(snapshot.lessons || {})) {
    if (!Object.hasOwn(now, id)) { out.push(`lesson ${id}`); continue; }
    for (const s of steps) if (!now[id].includes(s)) out.push(`step ${s}`);
  }
  return out;
}

export { stableJson };
