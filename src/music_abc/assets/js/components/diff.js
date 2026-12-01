/** Line diff (pure): what changed between a starting text and the learner's text. Used by the `live` widget to show
 * "what you changed" on a pass. Plain text in, plain data out; the caller renders it with `textContent`. */

/** Above this many lines per side the diff falls back to a cheap common-prefix/suffix split (keeps the work bounded). */
export const MAX_DIFF_LINES = 400;

const split = (s) => {
  const text = String(s ?? '').replace(/\r\n?/g, '\n');
  return text === '' ? [] : text.replace(/\n$/, '').split('\n');
};

/**
 * Line diff by longest common subsequence.
 * @param {string} before starting text
 * @param {string} after current text
 * @returns {Array<{type:('same'|'add'|'del'), text:string, from?:number, to?:number}>} in reading order; `from` is the
 *   1-based line in `before` (same, del), `to` the 1-based line in `after` (same, add)
 */
export function lineDiff(before, after) {
  const a = split(before);
  const b = split(after);
  let head = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) head++;
  let tail = 0;
  while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
  const ma = a.slice(head, a.length - tail);
  const mb = b.slice(head, b.length - tail);
  const out = [];
  for (let i = 0; i < head; i++) out.push({ type: 'same', text: a[i], from: i + 1, to: i + 1 });

  let middle = [];
  if (ma.length > MAX_DIFF_LINES || mb.length > MAX_DIFF_LINES) {
    middle = [...ma.map((text, i) => ({ type: 'del', text, from: head + i + 1 })), ...mb.map((text, i) => ({ type: 'add', text, to: head + i + 1 }))];
  } else {
    const n = ma.length; const m = mb.length;
    const L = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = ma[i] === mb[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    let i = 0; let j = 0;
    while (i < n || j < m) {
      if (i < n && j < m && ma[i] === mb[j]) { middle.push({ type: 'same', text: ma[i], from: head + i + 1, to: head + j + 1 }); i++; j++; }
      else if (i < n && (j >= m || L[i + 1][j] >= L[i][j + 1])) { middle.push({ type: 'del', text: ma[i], from: head + i + 1 }); i++; }
      else { middle.push({ type: 'add', text: mb[j], to: head + j + 1 }); j++; }
    }
  }
  out.push(...middle);
  for (let k = 0; k < tail; k++) out.push({ type: 'same', text: a[a.length - tail + k], from: a.length - tail + k + 1, to: b.length - tail + k + 1 });
  return out;
}

/**
 * Count the changes of a diff.
 * @param {ReturnType<typeof lineDiff>} diff
 * @returns {{added:number, removed:number, changed:boolean}}
 */
export function diffStats(diff) {
  const added = diff.filter((d) => d.type === 'add').length;
  const removed = diff.filter((d) => d.type === 'del').length;
  return { added, removed, changed: added + removed > 0 };
}
