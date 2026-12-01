// Golden JSON files for model tests: readable (2-space indent, stable key order, fractions as "n/d" strings,
// short objects and arrays on one line). Run with UPDATE_GOLDENS=1 to (re)write them, then review by hand.
import fs from 'node:fs';
import assert from 'node:assert/strict';

const MAX_INLINE = 150;

function isFraction(v) {
  const k = v && typeof v === 'object' && !Array.isArray(v) ? Object.keys(v) : [];
  return k.length === 2 && k[0] === 'n' && k[1] === 'd' && Number.isInteger(v.n) && Number.isInteger(v.d);
}

function compact(v) {
  if (isFraction(v)) return JSON.stringify(v.d === 1 ? String(v.n) : `${v.n}/${v.d}`);
  if (Array.isArray(v)) return `[${v.map(compact).join(', ')}]`;
  if (v && typeof v === 'object') {
    return `{${Object.entries(v).map(([k, x]) => `${JSON.stringify(k)}: ${compact(x)}`).join(', ')}}`;
  }
  return JSON.stringify(v);
}

function pretty(v, indent) {
  const flat = compact(v);
  if (flat.length + indent.length <= MAX_INLINE || v === null || typeof v !== 'object' || isFraction(v)) return flat;
  const inner = `${indent}  `;
  if (Array.isArray(v)) return `[\n${v.map((x) => inner + pretty(x, inner)).join(',\n')}\n${indent}]`;
  return `{\n${Object.entries(v).map(([k, x]) => `${inner}${JSON.stringify(k)}: ${pretty(x, inner)}`).join(',\n')}\n${indent}}`;
}

/**
 * Format a value as golden JSON text.
 * @param {unknown} value plain data (fractions `{n,d}` become strings)
 * @returns {string} text ending in a newline
 */
export function formatGolden(value) {
  return `${pretty(value, '')}\n`;
}

/**
 * Compare a value with the golden file, or write the file when `UPDATE_GOLDENS=1`.
 * @param {URL} file golden file location
 * @param {unknown} value data to compare
 * @returns {void}
 */
export function checkGolden(file, value) {
  const text = formatGolden(value);
  if (process.env.UPDATE_GOLDENS === '1') { fs.writeFileSync(file, text); return; }
  assert.ok(fs.existsSync(file), `missing golden ${file.pathname} (run with UPDATE_GOLDENS=1)`);
  assert.equal(text, fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n'));
}
