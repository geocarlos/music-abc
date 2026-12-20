// Pure helpers for the static web build (tools/web-build.mjs). No file access here, so tests can run them directly.
// The CSP is the policy the desktop server sends (src/music_abc/server.py) without the video site in connect-src,
// since the web page gets its videos from its own origin; tests/js/web-build.test.js checks it.

export const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
  + "img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self' data:; "
  + "connect-src 'self'; object-src 'none'; frame-src 'none'; "
  + "base-uri 'none'; form-action 'none'";

export const BUILD_META = '<meta name="musicabc-build" content="web">';

// Files the static site must have to start, and one sample the piano plays (the bank is complete when it is there).
export const REQUIRED_FILES = [
  'index.html', 'tokens.css', 'app.css', 'js/bridge.js', 'js/web/web-bridge.js', 'js/web/direct-ai.js',
  'js/web/store.js', 'js/web/files.js', 'js/core/api-core.js', 'js/shell/app.js', 'content/manifest.json',
  'sf/acoustic_grand_piano-mp3/C4.mp3', 'vendor/hls/hls.light.esm.min.js',
  'icon.svg', 'icon.ico', 'favicon.ico', 'notes-bg.svg',
];

/**
 * Put the web markers into the page: the build meta tag (the bridge reads it) and the CSP as a meta tag, the
 * fallback for hosts that do not send the header. Both go right after the color-scheme meta tag.
 * @param {string} html the desktop page
 * @returns {string}
 */
export function injectBuildTags(html) {
  const anchor = /<meta name="color-scheme"[^>]*>/;
  if (!anchor.test(html)) throw new Error('index.html has no color-scheme meta tag to anchor the web markers on');
  if (html.includes('musicabc-build') || html.includes('Content-Security-Policy')) {
    throw new Error('index.html already has web markers');
  }
  const csp = `<meta http-equiv="Content-Security-Policy" content="${CSP}">`;
  return html.replace(anchor, (m) => `${m}\n  ${BUILD_META}\n  ${csp}`);
}

/** The `web-build.json` the page can read: the version, the build time and the content hash (or null). */
export function buildInfo({ version, built, contentHash }) {
  return { version, built, contentHash: contentHash ?? null };
}

/** The version from a `pyproject.toml` `version = "x.y.z"` line. Throws when it is missing. */
export function versionFromPyproject(text) {
  const m = /^version\s*=\s*"([^"]+)"/m.exec(text);
  if (!m) throw new Error('pyproject.toml has no version');
  return m[1];
}

/** The problems in a list of output paths: missing required files, and any Python source that would be published. */
export function outputProblems(paths) {
  const set = new Set(paths);
  const problems = REQUIRED_FILES.filter((f) => !set.has(f)).map((f) => `missing ${f}`);
  for (const p of paths) if (p.endsWith('.py') || p.endsWith('.pyc')) problems.push(`python file in the web output: ${p}`);
  for (const p of paths) if (p.split('/').includes('soundbank')) problems.push(`raw sound bank folder in the web output: ${p}`);
  return problems;
}
