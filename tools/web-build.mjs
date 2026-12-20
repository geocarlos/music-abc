// `npm run web:build`: the browser version of the app as a static site in dist/web/ (for S3 and CloudFront).
// Steps: compile the content (the same build as the desktop), copy the frontend assets, copy the sound bank to sf/,
// add the web markers to index.html, write web-build.json and the sample table the CloudFront Function uses, then check
// the output. Needs the sound bank built first (tools/make_soundbank.py) and uv for the sample table.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildInfo, injectBuildTags, outputProblems, REQUIRED_FILES, versionFromPyproject } from './lib/web-build.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const assets = path.join(root, 'src', 'music_abc', 'assets');
const bank = path.join(assets, 'soundbank');
const dist = path.join(root, 'dist', 'web');
const infraOut = path.join(root, 'dist', 'web-infra');

function fail(message) {
  console.error(`web:build failed: ${message}`);
  process.exit(1);
}

function listFiles(dir, base = dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) listFiles(p, base, out);
    else out.push(path.relative(base, p).split(path.sep).join('/'));
  }
  return out;
}

function main() {
  const version = versionFromPyproject(fs.readFileSync(path.join(root, 'pyproject.toml'), 'utf8'));
  if (!fs.existsSync(path.join(bank, 'acoustic_grand_piano-mp3', 'C4.mp3'))) {
    fail('the sound bank is not built (src/music_abc/assets/soundbank). Build it with tools/make_soundbank.py first.');
  }

  // 1. content, the same compile the desktop app ships
  execFileSync(process.execPath, [path.join(root, 'tools', 'content-build.mjs')], { stdio: 'inherit', cwd: root });

  // 2. a clean output folder (only dist/web and dist/web-infra are ever removed here)
  fs.rmSync(dist, { recursive: true, force: true });
  fs.rmSync(infraOut, { recursive: true, force: true });
  fs.mkdirSync(dist, { recursive: true });
  fs.mkdirSync(infraOut, { recursive: true });

  // 3. frontend assets: everything under assets/ except the bank (copied to sf/) and Python helpers
  fs.cpSync(assets, dist, {
    recursive: true,
    filter: (src) => {
      const rel = path.relative(assets, src).split(path.sep).join('/');
      return !(rel === 'soundbank' || rel.startsWith('soundbank/') || rel.endsWith('.py') || rel.endsWith('.pyc'));
    },
  });

  // 4. sound samples: the same instrument folders, served under sf/ as the desktop serves them
  for (const e of fs.readdirSync(bank, { withFileTypes: true })) {
    if (e.isDirectory() && e.name.endsWith('-mp3')) {
      fs.cpSync(path.join(bank, e.name), path.join(dist, 'sf', e.name), { recursive: true });
    }
  }

  // 4b. /favicon.ico for browsers and tools that ask for it without reading the page's icon links
  fs.copyFileSync(path.join(assets, 'icon.ico'), path.join(dist, 'favicon.ico'));

  // 5. the page: web markers and the CSP meta tag
  const indexPath = path.join(dist, 'index.html');
  fs.writeFileSync(indexPath, injectBuildTags(fs.readFileSync(indexPath, 'utf8')), 'utf8');

  // 6. the sample table the CloudFront Function uses (from soundbank.web_sample_table, the desktop's own table)
  const tableJson = execFileSync('uv', ['run', 'python', '-c',
    'import json; from music_abc import soundbank; print(json.dumps(soundbank.web_sample_table(), separators=(",", ":")))'],
  { cwd: root, encoding: 'utf8', env: { ...process.env, PYTHONUTF8: '1' } });
  fs.writeFileSync(path.join(infraOut, 'sample-table.json'), tableJson.trim() + '\n', 'utf8');

  // 7. build info the page reads (version, time, content hash)
  const manifest = path.join(dist, 'content', 'manifest.json');
  const contentHash = createHash('sha256').update(fs.readFileSync(manifest)).digest('hex');
  fs.writeFileSync(path.join(dist, 'web-build.json'),
    JSON.stringify(buildInfo({ version, built: new Date().toISOString(), contentHash }), null, 2) + '\n', 'utf8');

  // 8. check the output
  const problems = outputProblems(listFiles(dist));
  if (problems.length) fail(problems.join('; '));
  const count = listFiles(dist).length;
  console.log(`web:build wrote ${count} files to dist/web (version ${version}); required: ${REQUIRED_FILES.length} checked.`);
  console.log(`sample table: dist/web-infra/sample-table.json`);
}

main();
