// `npm run content:build`: compile content/ (Markdown + YAML) to the JSON the app loads (app plan 4.4).
// Usage: node tools/content-build.mjs [--src <dir>] [--out <dir>]
// Writes only when spec validation and the lint stage are clean. A missing source directory is not an error: it
// writes an empty, valid manifest (the app and CI stay green until the real content exists).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compileContent, formatProblems, readSource, writeOutputs } from './lib/compile.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function parseArgs(argv) {
  const opts = { srcGiven: false, src: path.join(root, 'content'), out: path.join(root, 'src', 'music_abc', 'assets', 'content') };
  for (let i = 0; i < argv.length; i++) {
    const m = /^--(src|out)(?:=(.*))?$/.exec(argv[i]);
    if (!m) throw new Error(`unknown argument ${argv[i]} (usage: content-build.mjs [--src <dir>] [--out <dir>])`);
    const value = m[2] !== undefined ? m[2] : argv[++i];
    if (!value) throw new Error(`--${m[1]} needs a directory`);
    opts[m[1]] = path.resolve(value);
    if (m[1] === 'src') opts.srcGiven = true;
  }
  return opts;
}

function main() {
  const { src, out, srcGiven } = parseArgs(process.argv.slice(2));
  if (srcGiven && !(fs.existsSync(src) && fs.statSync(src).isDirectory())) throw new Error(`--src ${src} is not a directory`);
  const instruments = JSON.parse(fs.readFileSync(path.join(root, 'src', 'music_abc', 'assets', 'instruments.json'), 'utf8'));
  const result = compileContent(readSource(src), { instruments });
  for (const line of formatProblems(result.problems)) console.error(line);
  if (!result.ok) {
    console.error(`content-build: ${result.errors.length} error(s); nothing was written`);
    return 1;
  }
  writeOutputs(out, result.outputs, src);
  const lessons = result.manifest.modules.reduce((n, m) => n + m.lessons.length + (m.checkpoint ? 1 : 0), 0);
  console.log(`content-build: ${result.manifest.modules.length} module(s), ${lessons} lesson(s), ${result.outputs.size} file(s), version ${result.manifest.contentVersion.slice(0, 12)}`);
  return 0;
}

try {
  process.exitCode = main();
} catch (e) {
  console.error(`content-build: ${e.message}`);
  process.exitCode = 1;
}
