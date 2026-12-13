// Checks of the `header` group: presence, value and order of the tune header fields.

import { issue } from './util.js';

const FIELD = { type: 'string', required: true, pattern: '^[A-Za-z]$', doc: 'Header field letter, for example K.' };
const MODES = { '': 'major', maj: 'major', major: 'major', ion: 'major', ionian: 'major', m: 'minor', min: 'minor', minor: 'minor', aeo: 'minor', aeolian: 'minor' };

// Field value of a tune; fields other than X, T and K are inherited from the file header.
function valueOf(ctx, tune, field) {
  const own = tune.header[field];
  const v = own !== undefined || field === 'X' || field === 'T' || field === 'K' ? own : ctx.model.fileHeader[field];
  return Array.isArray(v) ? v[0] : v;
}

function lineOf(tune, field) {
  const f = [...tune.fields].reverse().find((x) => x.key === field);
  return f ? f.line : tune.startLine;
}

// Comparable form of a value: keys as "tonic mode", meters as n/d, unit lengths reduced, other text trimmed.
function canon(field, v, ignoreCase) {
  let s = String(v).trim().replace(/\s+/g, ' ');
  if (field === 'K') {
    const m = /^([A-Ga-g])(#|b)?\s*([A-Za-z]*)(?:\s.*)?$/.exec(s);
    if (m) {
      const mode = m[3].toLowerCase();
      const word = MODES[mode] ?? (mode.length > 3 ? mode.slice(0, 3) : mode);
      return `${m[1].toUpperCase()}${m[2] || ''} ${word}`;
    }
  } else if (field === 'M') {
    if (s === 'C') s = '4/4'; else if (s === 'C|') s = '2/2';
    const m = /^(\d+)\s*\/\s*(\d+)$/.exec(s);
    if (m) s = `${Number(m[1])}/${Number(m[2])}`;
  } else if (field === 'L') {
    const m = /^(\d+)\s*\/\s*(\d+)$/.exec(s);
    if (m) {
      const g = (a, b) => (b ? g(b, a % b) : a);
      const d = g(Number(m[1]), Number(m[2])) || 1;
      s = `${Number(m[1]) / d}/${Number(m[2]) / d}`;
    }
  }
  return ignoreCase ? s.toLowerCase() : s;
}

// Lines of `K:` that follow another `K:` with no voice, part or music line in between (AI answers often write the key twice).
// A `K:` after music or a `V:` is a legitimate key or clef change.
function repeatedK(text, tune) {
  const lines = String(text).split(/\r\n|\r|\n/);
  const out = []; let open = false;
  for (let n = tune.startLine; n <= tune.endLine && n <= lines.length; n++) {
    const raw = lines[n - 1];
    if (/^K:/.test(raw)) { if (open) out.push(n); open = true; } else if (raw.trim() && raw[0] !== '%' && !/^[A-JL-OQ-UW-Za-jl-oq-uw-z]:/.test(raw)) open = false; // music, V: or P:
  }
  return out;
}

/**
 * Register the header checks.
 * @param {Function} register `register` of checks/index.js
 * @returns {void}
 */
export function registerHeader(register) {
  register('header.has', { field: FIELD }, (ctx, a) => ctx.tunes
    .filter((t) => valueOf(ctx, t, a.field) === undefined)
    .map((t) => issue('check.header.has.missing', { field: a.field }, { tune: t.index, line: t.startLine })), {
    requiresMusic: false,
    summary: 'Every tune has the header field.',
    messages: ['check.header.has.missing'],
  });

  register('header.required', {
    fields: { type: 'string[]', required: true, pattern: '^[A-Za-z]$', doc: 'Header field letters that must all be present.' },
  }, (ctx, a) => {
    const out = [];
    for (const t of ctx.tunes) {
      for (const f of a.fields) {
        if (valueOf(ctx, t, f) === undefined) out.push(issue('check.header.required.missing', { field: f }, { tune: t.index, line: t.startLine }));
      }
    }
    return out;
  }, {
    requiresMusic: false,
    summary: 'Every tune has all of the listed header fields.',
    messages: ['check.header.required.missing'],
  });

  register('header.equals', {
    field: FIELD,
    value: { type: 'string', required: true, doc: 'Expected value. K compares tonic and mode (D = Dmaj), M compares C = 4/4, L compares reduced fractions.' },
    ignoreCase: { type: 'bool', default: false },
  }, (ctx, a) => {
    const out = [];
    const want = canon(a.field, a.value, a.ignoreCase);
    for (const t of ctx.tunes) {
      const v = valueOf(ctx, t, a.field);
      if (v === undefined) out.push(issue('check.header.equals.missing', { field: a.field, expected: a.value }, { tune: t.index, line: t.startLine }));
      else if (canon(a.field, v, a.ignoreCase) !== want) {
        out.push(issue('check.header.equals.mismatch', { field: a.field, found: v, expected: a.value }, { tune: t.index, line: lineOf(t, a.field) }));
      }
    }
    return out;
  }, {
    requiresMusic: false,
    summary: 'The header field equals the value (musically for K, M and L).',
    messages: ['check.header.equals.missing', 'check.header.equals.mismatch'],
  });

  register('header.matches', {
    field: FIELD,
    pattern: { type: 'string', required: true, doc: 'Regular expression the value must match.' },
    flags: { type: 'string', pattern: '^[imsu]*$', default: '' },
    any: { type: 'bool', default: false, doc: 'true: when the field is written on several lines (such as N:), one line that matches is enough; default: the value the tune has for the field (the last line of a repeated field) is judged.' },
  }, (ctx, a) => {
    let re;
    try { re = new RegExp(a.pattern, a.flags || ''); } catch {
      return [issue('check.bad_args', { name: 'header.matches', arg: 'pattern', problem: 'is not a valid regular expression' })];
    }
    const out = [];
    for (const t of ctx.tunes) {
      const v = valueOf(ctx, t, a.field);
      // the model keeps the last line of a repeated field; with `any` every line of the field is tried
      const lines = t.fields.filter((x) => x.key === a.field).map((x) => String(x.value));
      const values = a.any && lines.length ? lines : [v];
      if (v === undefined) out.push(issue('check.header.matches.missing', { field: a.field }, { tune: t.index, line: t.startLine }));
      else if (!values.some((x) => re.test(x))) out.push(issue('check.header.matches.mismatch', { field: a.field, found: v, expected: a.pattern }, { tune: t.index, line: lineOf(t, a.field) }));
    }
    return out;
  }, {
    requiresMusic: false,
    summary: 'The header field matches the regular expression.',
    messages: ['check.header.matches.missing', 'check.header.matches.mismatch'],
  });

  register('header.kLast', {}, (ctx) => {
    const out = [];
    for (const t of ctx.tunes) {
      if (!t.fields.some((f) => f.key === 'K')) {
        out.push(issue('check.header.kLast.missing', {}, { tune: t.index, line: t.startLine }));
        continue;
      }
      for (const pi of ctx.prescan.issues) {
        if (pi.code === 'K_NOT_LAST' && pi.line >= t.startLine && pi.line <= t.endLine) {
          out.push(issue('check.header.kLast.after', { found: pi.params.found }, { tune: t.index, line: pi.line, col: pi.col }));
        }
      }
    }
    return out;
  }, {
    requiresMusic: false,
    summary: 'K: is the last field of the header (no M:, L: or Q: after it).',
    messages: ['check.header.kLast.missing', 'check.header.kLast.after'],
  });

  register('header.unique', {
    fields: { type: 'string[]', pattern: '^[A-Za-z]$', doc: 'Fields that may appear only once; default: X M L Q K R.' },
  }, (ctx, a) => {
    const out = [];
    const watch = a.fields || ['X', 'M', 'L', 'Q', 'K', 'R'];
    for (const t of ctx.tunes) {
      for (const f of watch) {
        const all = t.fields.filter((x) => x.key === f);
        if (all.length > 1) out.push(issue('check.header.unique.duplicate', { field: f, found: all.length }, { tune: t.index, line: all[1].line }));
      }
      // the model keeps only the first K: of a header (a second one reads as a key change), so repeats are counted on the lines
      if (watch.includes('K') && t.fields.filter((x) => x.key === 'K').length <= 1) {
        const rep = repeatedK(ctx.text, t);
        if (rep.length) out.push(issue('check.header.unique.duplicate', { field: 'K', found: rep.length + 1 }, { tune: t.index, line: rep[0] }));
      }
    }
    return out;
  }, {
    requiresMusic: false,
    summary: 'No header field is written twice in one tune.',
    messages: ['check.header.unique.duplicate'],
  });
}
