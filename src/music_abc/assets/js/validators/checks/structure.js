// Checks of the `structure` and `score` groups: form as parts of equal length, and the %%score directive.

import { issue, selectVoices, musicalBars, voicesWithMusic, plural, scopeText } from './util.js';
import { signature } from './constructs.js';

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

  // How two sections of the tune relate, bar by bar, comparing the pitches and lengths of each bar (not decorations,
  // chord symbols or lyrics). Sections are runs of `barsPerPart` bars counted from the first bar (a pickup is skipped).
  register('structure.relation', {
    a: { type: 'int', min: 1, required: true, doc: 'Number of the first section (1 is the first run of bars).' },
    b: { type: 'int', min: 1, required: true, doc: 'Number of the section compared with it.' },
    relation: { type: 'string', required: true, enum: ['same', 'varied', 'different'], doc: 'same: every bar of b equals the bar of a at the same place; varied: some bars equal, some not; different: no bar equal.' },
    barsPerPart: { type: 'int', min: 1, default: 4, doc: 'Bars in each section.' },
    differ: { type: 'string', pattern: '^[0-9]+(,[0-9]+)*$', doc: 'With relation varied: the places in the section (for example "3" or "3,4") that must differ; every other place must be equal.' },
    voice: { type: 'string', doc: 'Voice id (V:); default: every melodic voice.' },
  }, (ctx, a) => {
    const out = [];
    const per = a.barsPerPart ?? 4;
    const want = a.differ === undefined ? null : a.differ.split(',').map(Number);
    if (want && a.relation !== 'varied') return [issue('check.bad_args', { name: 'structure.relation', arg: 'differ', problem: 'only goes with relation varied' })];
    if (want && want.some((n) => n < 1 || n > per)) return [issue('check.bad_args', { name: 'structure.relation', arg: 'differ', problem: `holds a place outside 1 to ${per} (barsPerPart)` })];
    for (const t of ctx.tunes) {
      const { voices, problems } = selectVoices(t, a.voice, 'all');
      out.push(...problems);
      for (const v of voices) {
        const bars = v.bars.filter((b) => b.kind !== 'pickup');
        const loc = { tune: t.index, voice: v.id };
        const scope = scopeText(ctx.model, t.index, v.id);
        const section = (n) => bars.slice((n - 1) * per, n * per);
        const need = Math.max(a.a, a.b) * per;
        if (bars.length < need) {
          out.push(issue('check.structure.relation.short', { scope, found: bars.length, unit: plural(bars.length, 'bar'), need, per, section: bars.length < a.a * per ? a.a : a.b }, { ...loc, line: t.startLine }));
          continue;
        }
        const first = section(a.a);
        const second = section(a.b);
        const empty = [...first.map((b) => [a.a, b]), ...second.map((b) => [a.b, b])].filter(([, b]) => signature(b) === null);
        if (empty.length) {
          const [sec, b] = empty[0];
          out.push(issue('check.structure.relation.empty', { scope, bar: b.number, section: sec, count: empty.length, unit: plural(empty.length, 'bar') }, { ...loc, bar: b.number, line: b.line }));
          continue;
        }
        const equal = second.map((b, i) => signature(b) === signature(first[i]));
        const place = (i) => ({ ...loc, bar: second[i].number, line: second[i].line });
        const sameAt = (i) => ({ scope, section: a.b, other: a.a, bar: second[i].number, from: first[i].number, place: i + 1 });
        if (a.relation === 'same') {
          equal.forEach((e, i) => { if (!e) out.push(issue('check.structure.relation.same', sameAt(i), place(i))); });
        } else if (a.relation === 'different') {
          equal.forEach((e, i) => { if (e) out.push(issue('check.structure.relation.different', sameAt(i), place(i))); });
        } else if (want) {
          equal.forEach((e, i) => {
            const mustDiffer = want.includes(i + 1);
            if (mustDiffer && e) out.push(issue('check.structure.relation.change', sameAt(i), place(i)));
            if (!mustDiffer && !e) out.push(issue('check.structure.relation.keep', sameAt(i), place(i)));
          });
        } else if (equal.every(Boolean)) {
          out.push(issue('check.structure.relation.copy', { scope, section: a.b, other: a.a }, { ...loc, bar: second[0].number, line: second[0].line }));
        } else if (!equal.some(Boolean)) {
          out.push(issue('check.structure.relation.unrelated', { scope, section: a.b, other: a.a }, { ...loc, bar: second[0].number, line: second[0].line }));
        }
      }
    }
    return out;
  }, {
    summary: 'Two sections of the tune (runs of barsPerPart bars) relate as asked, comparing the pitches and lengths of each bar: same (every bar equal), varied (some equal, some not; optionally only the places listed in differ) or different (no bar equal). A section with a rest-only bar fails, so silence cannot pass as repetition. Sections are the bars as written (physical bars), not the bars as played: repeat signs and endings are not expanded.',
    messages: [
      'check.structure.relation.short', 'check.structure.relation.empty', 'check.structure.relation.same', 'check.structure.relation.different',
      'check.structure.relation.change', 'check.structure.relation.keep', 'check.structure.relation.copy', 'check.structure.relation.unrelated', 'check.voice_missing', 'check.bad_args',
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
