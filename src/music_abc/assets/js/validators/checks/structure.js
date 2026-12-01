// Checks of the `structure` and `score` groups: form as parts of equal length, and the %%score directive.

import { issue, selectVoices, musicalBars, voicesWithMusic, plural } from './util.js';

const DIRECTIVE = /^%%(score|staves)\s+(.*)$/;

// `%%score` or `%%staves` lines among source lines (first line number given), trailing comment removed.
function directivesIn(lines, firstLine) {
  const out = [];
  lines.forEach((raw, i) => {
    const m = DIRECTIVE.exec(raw);
    if (m) out.push({ line: firstLine + i, text: m[2].replace(/\s%.*$/, '').trim() });
  });
  return out;
}

const norm = (s) => String(s).trim().replace(/\s+/g, ' ');

// Part markers of the music (after K:), each with its source position. A standalone `P:` line, or a `[P:x]` that
// does not follow a `[V:n]` on its line, starts a part in every voice (`voice: null`); a `[P:x]` after `[V:n]` on
// the same line starts a part in voice n only.
function partLines(tune) {
  const k = tune.fields.find((f) => f.key === 'K');
  const out = [];
  tune.raw.split('\n').forEach((raw, i) => {
    const line = tune.startLine + i;
    if (k && line <= k.line) return;
    const m = /^P:\s*(.*)$/.exec(raw);
    if (m) { out.push({ line, col: 0, label: m[1].replace(/\s%.*$/, '').trim(), voice: null }); return; }
    if (/^[A-Za-z]:/.test(raw) || raw[0] === '%') return;
    const re = /\[(V|P):\s*([^\]]*)\]/g;
    let voice = null;
    let hit;
    while ((hit = re.exec(raw))) {
      if (hit[1] === 'V') voice = hit[2].trim().split(/\s+/)[0];
      else out.push({ line, col: hit.index, label: hit[2].trim(), voice });
    }
  });
  return out;
}

// Position of a bar's first event, against marker positions: [line, 0-based column].
const before = (m, bar) => {
  const col = bar.events[0] ? bar.events[0].col - 1 : 0;
  return m.line < bar.line || (m.line === bar.line && m.col <= col);
};

// Bars of a voice per part: a bar belongs to the last marker written before it (bars before the first one form a
// part of their own). A pickup and the bar that completes it count as one bar, in the part that has the completing bar.
function partsOf(voice, marks) {
  const parts = marks.map((m) => ({ ...m, bars: 0 }));
  let implicit = null;
  for (const bar of voice.bars) {
    if (bar.kind === 'pickup') continue;
    let idx = -1;
    marks.forEach((m, i) => { if (before(m, bar)) idx = i; });
    if (idx < 0) {
      if (!implicit) { implicit = { line: bar.line, label: '', bars: 0 }; parts.unshift(implicit); }
      implicit.bars++;
    } else parts[implicit ? idx + 1 : idx].bars++;
  }
  // markers written for other voices leave empty parts here: only parts with this voice's bars count
  return parts.filter((p) => p.bars > 0);
}

/**
 * Register the structure and score checks.
 * @param {Function} register `register` of checks/index.js
 * @returns {void}
 */
export function registerStructure(register) {
  register('structure.form', {
    parts: { type: 'int', min: 1, required: true, doc: 'Number of parts (sections) of the tune.' },
    barsPerPart: { type: 'int', min: 1, required: true, doc: 'Bars in each part.' },
    voice: { type: 'string', doc: 'Voice id (V:); default: every melodic voice, each judged by its own P: lines.' },
  }, (ctx, a) => {
    const out = [];
    const total = a.parts * a.barsPerPart;
    for (const t of ctx.tunes) {
      const { voices, problems } = selectVoices(t, a.voice, 'all');
      out.push(...problems);
      const allMarks = partLines(t);
      for (const v of voices) {
        // this voice's own markers; a voice without any falls back to the plain total
        const marks = allMarks.filter((m) => m.voice === null || m.voice === v.id);
        const loc = { tune: t.index, voice: v.id, line: t.startLine };
        if (marks.length) {
          // the tune labels its parts with P: lines: judge the number of parts and each part
          const parts = partsOf(v, marks);
          if (parts.length !== a.parts) {
            out.push(issue('check.structure.form.parts', { found: parts.length, expected: a.parts, unit: plural(parts.length, 'part'), per: a.barsPerPart }, { ...loc, line: parts.length ? parts[0].line : t.startLine }));
          }
          parts.forEach((p, i) => {
            if (p.bars !== a.barsPerPart) {
              out.push(issue('check.structure.form.part', {
                index: i + 1, label: p.label ? ` (P:${p.label})` : '', found: p.bars, unit: plural(p.bars, 'bar'), expected: a.barsPerPart,
              }, { ...loc, line: p.line }));
            }
          });
          continue;
        }
        const found = musicalBars(v);
        if (found === total) continue;
        const p = { found, unit: plural(found, 'bar'), expected: total, parts: a.parts, per: a.barsPerPart, partUnit: plural(a.parts, 'part') };
        if (found < total) {
          const last = v.bars[v.bars.length - 1];
          out.push(issue('check.structure.form.short', { ...p, missing: total - found, missingUnit: plural(total - found, 'bar') }, { ...loc, bar: last.number }));
        } else {
          const first = total + (v.bars.some((b) => b.kind === 'pickup') ? 2 : 1); // physical number of the first extra bar
          out.push(issue('check.structure.form.long', { ...p, extra: found - total, extraUnit: plural(found - total, 'bar') }, { ...loc, bar: first }));
        }
      }
    }
    return out;
  }, {
    summary: 'The tune has the given number of parts of equal length. With P: lines in a voice each part is judged (the number of parts and the bars of each; music before the first P: counts as a part of its own); a voice without P: lines is judged by the total, parts times barsPerPart bars. Bars are counted as written (repeats are not expanded); a pickup and its final bar count as one.',
    messages: [
      'check.structure.form.short', 'check.structure.form.long', 'check.structure.form.parts', 'check.structure.form.part', 'check.voice_missing',
    ],
  });

  register('score.directive', {
    value: { type: 'string', doc: 'Exact directive text after %%score, for example "1 2" or "(1 2) 3"; default: any.' },
    coversAllVoices: { type: 'bool', default: true, doc: 'Every voice with music must be named in the directive.' },
  }, (ctx, a) => {
    const out = [];
    // a %%score in the file header (before the first tune) applies to every tune
    const first = ctx.model.tunes[0];
    const header = first ? directivesIn(ctx.model.text.split('\n').slice(0, first.startLine - 1), 1) : [];
    for (const t of ctx.tunes) {
      const own = directivesIn(t.raw.split('\n'), t.startLine);
      const found = own.length ? own : header;
      if (!found.length) { out.push(issue('check.score.directive.missing', {}, { tune: t.index, line: t.startLine })); continue; }
      const d = found[0];
      if (a.value !== undefined && norm(d.text) !== norm(a.value)) {
        out.push(issue('check.score.directive.mismatch', { found: norm(d.text), expected: norm(a.value) }, { tune: t.index, line: d.line }));
        continue;
      }
      if (a.coversAllVoices !== false) {
        const named = new Set(d.text.match(/[^\s(){}|[\]*+]+/g) || []);
        for (const v of voicesWithMusic(t)) {
          if (v.id !== '' && !named.has(v.id)) out.push(issue('check.score.directive.voice', { voice: v.id, found: norm(d.text) }, { tune: t.index, voice: v.id, line: d.line }));
        }
      }
    }
    return out;
  }, {
    summary: 'The tune (or the file header) has a %%score or %%staves line, optionally with the given text, that names every voice.',
    messages: ['check.score.directive.missing', 'check.score.directive.mismatch', 'check.score.directive.voice'],
  });
}
