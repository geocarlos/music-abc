// Loads the vendored abcjs UMD bundle in Node with a tiny window/document stub (no network, no DOM). Shared by the tests and the content lint.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

/** Absolute path of the vendored abcjs bundle. */
export const ABCJS_PATH = path.resolve(here, '../../src/music_abc/assets/vendor/abcjs/abcjs-basic-min.js');

let cached = null;

/**
 * Load (once) and return the vendored abcjs module.
 * @returns {object} the ABCJS API (parseOnly, synth, signature, ...)
 */
export function loadAbcjs() {
  if (cached) return cached;
  const el = () => ({ style: {}, appendChild() {}, setAttribute() {} });
  const win = {
    document: { createElement: el, createElementNS: el, getElementById: () => null, querySelector: () => null },
    navigator: { userAgent: 'node' },
  };
  win.window = win;
  win.self = win;
  const src = fs.readFileSync(ABCJS_PATH, 'utf8');
  const mod = { exports: {} };
  new Function('module', 'exports', 'window', 'self', 'document', 'navigator', src)(
    mod, mod.exports, win, win, win.document, win.navigator);
  const api = mod.exports && mod.exports.parseOnly ? mod.exports : (mod.exports && mod.exports.default) || win.ABCJS;
  if (!api || typeof api.parseOnly !== 'function') throw new Error('abcjs failed to load');
  cached = api;
  return cached;
}
