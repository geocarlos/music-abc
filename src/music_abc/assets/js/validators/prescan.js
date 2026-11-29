// Line-based ABC pre-scan: finds what abcjs does not report (app plan 5.1).
// Pure and tolerant: no DOM, no globals, never throws, linear in the input size.
//
// Issue: {code, severity: 'error'|'warn'|'info', line (1-based), col (1-based), params}
//
// Decisions worth knowing (see the task 9 report):
// - Positions of fields: `K_NOT_LAST` covers M:/L:/Q: written after the first K: and before any music, V: or P:.
//   Metadata fields T C R O S N B G H Z after the first K: are `HEADER_FIELD_IN_BODY`, wherever they sit.
// - A blank line followed by more tune content is `BLANK_IN_TUNE` (reported on the blank line); the lines
//   after it are still analysed as part of the same tune so one defect does not cascade.
// - Repeats are counted per voice and per section (a section ends at `P:` or at the end of the tune).
//   A first `:|` without `|:` is legal (repeat from the start); a later one without opener is unbalanced.

/** Every code the pre-scan can emit, in documentation order. */
export const PRESCAN_CODES = Object.freeze([
  'X_MISSING', 'X_DUPLICATE', 'X_NOT_FIRST', 'K_MISSING', 'K_NOT_LAST', 'HEADER_FIELD_IN_BODY',
  'BLANK_IN_TUNE', 'GLUED_TUNES', 'CODE_FENCE', 'CHATTER', 'REPEAT_UNBALANCED', 'ENDING_WITHOUT_REPEAT',
  'CHORD_BRACKET_UNCLOSED', 'QUOTE_UNCLOSED', 'DECORATION_UNCLOSED', 'MISSING_FINAL_BAR',
  'ENCODING_GLITCH', 'VOICE_NOT_DECLARED', 'PERC_NEEDS_K_CLEF',
]);

/** Severity of each code. */
export const PRESCAN_SEVERITY = Object.freeze({
  X_MISSING: 'error', X_DUPLICATE: 'error', X_NOT_FIRST: 'error', K_MISSING: 'error', K_NOT_LAST: 'error',
  HEADER_FIELD_IN_BODY: 'warn', BLANK_IN_TUNE: 'error', GLUED_TUNES: 'error', CODE_FENCE: 'warn',
  CHATTER: 'warn', REPEAT_UNBALANCED: 'error', ENDING_WITHOUT_REPEAT: 'error',
  CHORD_BRACKET_UNCLOSED: 'error', QUOTE_UNCLOSED: 'error', DECORATION_UNCLOSED: 'error',
  MISSING_FINAL_BAR: 'info', ENCODING_GLITCH: 'warn', VOICE_NOT_DECLARED: 'warn', PERC_NEEDS_K_CLEF: 'error',
});

const METADATA_FIELDS = new Set(['T', 'C', 'R', 'O', 'S', 'N', 'B', 'G', 'H', 'Z']);
// Inline fields whose payload is free text (may hold '|' and '[').
const FREE_TEXT_FIELDS = new Set('rTNIWwHBCOSZGRDF'.split(''));
const K_LAST_FIELDS = new Set(['M', 'L', 'Q']);
// Letters that can appear in music (notes, rests, spacers, decoration shortcuts). A run of 3+ letters with
// a letter outside this set is prose.
const MUSIC_LETTERS = new Set('ABCDEFGabcdefgzZxXyYHLMOPSTuv'.split(''));
const ENDING_AT = /\d[\d,-]*/y;
const MOJIBAKE = /\uFFFD|\u00E2\u20AC|[\u00C2\u00C3][\u0080-\u00BF\u0152\u0153\u0160\u0161\u0178\u017D\u017E\u0192\u02C6\u02DC\u2013\u2014\u2018-\u201E\u2020-\u2022\u2026\u2030\u2039\u203A\u20AC\u2122]/;

/**
 * Pre-scan ABC text. Never throws.
 * @param {string} text raw file or tune text (CRLF, CR and LF are all accepted)
 * @returns {{issues: Array<{code:string,severity:string,line:number,col:number,params:object}>,
 *            tunes: Array<{index:number,startLine:number,endLine:number,x:(string|null)}>,
 *            header: ({startLine:number,endLine:number}|null)}}
 *   issues sorted by line then column; `tunes` and `header` give 1-based line ranges.
 */
export function prescan(text) {
  try {
    return run(typeof text === 'string' ? text : '');
  } catch {
    return { issues: [], tunes: [], header: null };
  }
}

function classify(raw, state) {
  if (raw.trim() === '') return 'blank';
  if (/^\s*```/.test(raw)) return 'fence';
  if (state.inText) {
    if (/^%%\s*end(text|ps)\b/.test(raw)) state.inText = false;
    return 'comment';
  }
  if (raw[0] === '%') {
    if (/^%%\s*begin(text|ps)\b/.test(raw)) state.inText = true;
    return 'comment';
  }
  if (/^[A-Za-z+]:/.test(raw)) return 'field';
  return isProse(raw) ? 'chatter' : 'music';
}

function isProse(raw) {
  let s = raw.replace(/%.*$/, '');
  s = s.replace(/"[^"]*"?/g, ' ').replace(/![^!]*!?/g, ' ').replace(/\[[A-Za-z]:[^\]]*\]?/g, ' ')
    .replace(/\+[^+\s]*\+/g, ' ');
  const runs = s.match(/[A-Za-z]{3,}/g);
  if (!runs) return false;
  for (const r of runs) for (const ch of r) if (!MUSIC_LETTERS.has(ch)) return true;
  return false;
}

function run(text) {
  const issues = [];
  const add = (code, line, col, params = {}) =>
    issues.push({ code, severity: PRESCAN_SEVERITY[code], line, col, params });

  if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
  const raw = text.split(/\r\n|\r|\n/);
  const lines = [];
  const cls = { inText: false };
  for (let i = 0; i < raw.length; i++) {
    const kind = classify(raw[i], cls);
    const ln = { no: i + 1, text: raw[i], kind };
    if (MOJIBAKE.test(raw[i])) {
      add('ENCODING_GLITCH', ln.no, raw[i].search(MOJIBAKE) + 1);
    }
    if (kind === 'fence') add('CODE_FENCE', ln.no, raw[i].indexOf('`') + 1);
    else if (kind === 'chatter') add('CHATTER', ln.no, 1);
    lines.push(ln);
  }

  // Blocks: runs of non-blank lines (fences and chatter are transparent).
  const blocks = [];
  let curBlock = null;
  let pendingBlank = null;
  for (const ln of lines) {
    if (ln.kind === 'blank') {
      curBlock = null;
      if (pendingBlank === null) pendingBlank = ln.no;
    } else if (ln.kind === 'fence' || ln.kind === 'chatter') {
      // transparent
    } else {
      if (!curBlock) {
        curBlock = { lines: [], blankBefore: pendingBlank };
        blocks.push(curBlock);
        pendingBlank = null;
      }
      curBlock.lines.push(ln);
    }
  }

  const hasMusicOrK = (ls) => ls.some((l) => l.kind === 'music' || (l.kind === 'field' && l.text[0] === 'K'));
  const isX = (l) => l.kind === 'field' && l.text[0] === 'X';
  const firstContent = (ls) => ls.find((l) => l.kind !== 'comment') || ls[0];

  const tunes = [];
  let header = null;
  let cur = null;
  const xSeen = new Map();
  const newTune = (ls) => {
    cur = { index: tunes.length, lines: ls.slice(), x: null };
    tunes.push(cur);
    return cur;
  };
  let lastXBlock = -1;
  blocks.forEach((b, bi) => { if (b.lines.some(isX)) lastXBlock = bi; });
  const laterX = (bi) => lastXBlock > bi;

  blocks.forEach((b, bi) => {
    const ls = b.lines;
    const xs = [];
    ls.forEach((l, i) => { if (isX(l)) xs.push(i); });
    const loose = xs.length ? ls.slice(0, xs[0]) : ls;
    const glued = xs.length > 0;
    const content = loose.filter((l) => l.kind !== 'comment');
    const looseHasMusic = loose.some((l) => l.kind === 'music');

    if (content.length) {
      if (glued && !hasMusicOrK(loose)) {
        // fields written before X: in the same tune
        const t = newTune(loose);
        t.pending = true;
        add('X_NOT_FIRST', ls[xs[0]].no, 1, { found: `${loose.find((l) => l.kind === 'field').text[0]}:` });
      } else if (!cur && !glued && !hasMusicOrK(loose) && laterX(bi)) {
        // fields before the first tune: part of the file header
        header = { startLine: header ? header.startLine : loose[0].no, endLine: loose[loose.length - 1].no };
      } else if (!cur) {
        newTune(loose);
        add('X_MISSING', firstContent(loose).no, 1);
      } else {
        // continuation after a blank line (stray content, or the prefix of a glued tune)
        const stray = loose.some((l) => l.kind === 'music' ||
          (l.kind === 'field' && l.text[0] !== 'w' && l.text[0] !== 'W' && l.text[0] !== '+'));
        if (stray && b.blankBefore !== null) {
          add('BLANK_IN_TUNE', b.blankBefore, 1, { next: firstContent(loose).no });
        }
        for (const x of loose) cur.lines.push(x);
      }
    }

    if (!xs.length) return;
    xs.forEach((xi, k) => {
      const end = k + 1 < xs.length ? xs[k + 1] : ls.length;
      const seg = ls.slice(xi, end);
      const xl = ls[xi];
      const val = xl.text.slice(2).replace(/%.*$/, '').trim();
      const key = /^\d+$/.test(val) ? val.replace(/^0+(?=\d)/, '') : val;
      // glued: music (or K) immediately before this X:
      const prev = k === 0 ? loose : ls.slice(xs[k - 1], xi);
      if (prev.some((l) => l.kind === 'music')) {
        add('GLUED_TUNES', xl.no, 1, { found: val });
      }
      let t;
      if (k === 0 && cur && cur.pending) {
        t = cur;
        t.pending = false;
        for (const x of seg) t.lines.push(x);
      } else {
        t = newTune(seg);
      }
      t.x = val;
      if (xSeen.has(key)) add('X_DUPLICATE', xl.no, 1, { found: val, first: xSeen.get(key) });
      else xSeen.set(key, xl.no);
    });
  });

  for (const t of tunes) analyzeTune(t, add);

  issues.sort((a, b) => a.line - b.line || a.col - b.col);
  return {
    issues,
    tunes: tunes.map((t) => ({
      index: t.index,
      startLine: t.lines[0].no,
      endLine: t.lines[t.lines.length - 1].no,
      x: t.x,
    })),
    header,
  };
}

function voiceState() {
  return { open: null, closes: 0, endings: [], bars: 0, sinceBar: false, last: null, percReady: false, usedPerc: false };
}

function analyzeTune(tune, add) {
  const lines = tune.lines;
  let seenK = false;
  let kScan = false;
  const declared = new Set();
  const percVoices = new Set();
  const flaggedVoice = new Set();
  const voices = new Map();
  let curVoice = '';
  const vs = (id) => {
    let v = voices.get(id);
    if (!v) { v = voiceState(); voices.set(id, v); }
    return v;
  };

  const flushSection = () => {
    for (const v of voices.values()) {
      if (v.open) add('REPEAT_UNBALANCED', v.open.line, v.open.col, { bar: v.open.bar, found: '|:' });
      for (const e of v.endings) {
        const bad = e.first ? !e.closedAfter : !e.closedBefore;
        if (bad) add('ENDING_WITHOUT_REPEAT', e.line, e.col, { bar: e.bar, found: e.text });
      }
      v.open = null; v.closes = 0; v.endings = [];
    }
  };

  const hasK = lines.some((l) => l.kind === 'field' && l.text[0] === 'K');
  if (!hasK) add('K_MISSING', lines[0].no, 1);

  for (const l of lines) {
    if (l.kind === 'comment') continue;
    if (l.kind === 'field') {
      const letter = l.text[0];
      const value = l.text.slice(2);
      if (letter === 'X') continue;
      if (letter === 'K') {
        if (!seenK) { seenK = true; kScan = true; } else if (/clef\s*=\s*"?perc/i.test(value)) vs(curVoice).percReady = true;
        continue;
      }
      if (letter === 'V') {
        const m = /^\s*([^\s\]]+)/.exec(value);
        const id = m ? m[1] : '';
        kScan = false;
        if (m) {
          const isPerc = /clef\s*=\s*"?perc/i.test(value);
          if (!seenK) { declared.add(id); if (isPerc) percVoices.add(id); } else {
            curVoice = id;
            if (isPerc) percVoices.add(id);
            if (!declared.has(id) && !flaggedVoice.has(id)) {
              flaggedVoice.add(id);
              add('VOICE_NOT_DECLARED', l.no, 3 + value.search(/\S/), { found: id });
            }
          }
        }
        continue;
      }
      if (seenK) {
        if (METADATA_FIELDS.has(letter)) { add('HEADER_FIELD_IN_BODY', l.no, 1, { found: `${letter}:` }); continue; }
        if (kScan && K_LAST_FIELDS.has(letter)) { add('K_NOT_LAST', l.no, 1, { found: `${letter}:` }); continue; }
      }
      if (letter === 'P') { flushSection(); }
      if (letter === 'P' || letter === 'w' || letter === 'W') kScan = false;
      continue;
    }
    // music line
    kScan = false;
    scanMusic(l, vs, () => curVoice, (id) => { curVoice = id; }, {
      add, declared, percVoices, flaggedVoice, seenK, flushSection,
    });
  }
  flushSection();

  for (const v of voices.values()) {
    if (v.last && !v.last.endsWithBar) add('MISSING_FINAL_BAR', v.last.line, v.last.col, {});
  }
}

function scanMusic(l, vs, getVoice, setVoice, ctx) {
  const s = l.text;
  const { add } = ctx;
  const n = s.length;
  let i = 0;
  let q = -1;
  let commentAt = n;
  let endIdx = 0; // end (exclusive) of the last significant character, inline fields excluded
  let endBar = false; // that character closes a bar line

  const enterVoice = (id, col) => {
    setVoice(id);
    if (ctx.seenK && !ctx.declared.has(id) && !ctx.flaggedVoice.has(id)) {
      ctx.flaggedVoice.add(id);
      add('VOICE_NOT_DECLARED', l.no, col, { found: id });
    }
  };

  while (i < n) {
    const c = s[i];
    if (q >= 0) { if (c === '"') { q = -1; endIdx = i + 1; endBar = false; } i++; continue; }
    if (c === '%' && s[i - 1] !== '\\') { commentAt = i; break; }
    const voice = vs(getVoice());
    if (c === '"') { q = i; i++; continue; }
    if (c === '!') {
      // a decoration is !name! without spaces; a lone ! before a space or at the end is a line break
      const nx = s[i + 1];
      if (nx !== undefined && nx.trim() !== '') {
        let j = i + 1;
        while (j < n && s[j] !== '!' && s[j].trim() !== '') j++;
        endBar = false;
        if (s[j] === '!') { i = j + 1; endIdx = i; voice.sinceBar = true; continue; }
        add('DECORATION_UNCLOSED', l.no, i + 1, {});
        endIdx = i + 1;
      }
      i++; continue;
    }
    if (c === '[' && s[i + 1] !== '|') {
      const nx = s[i + 1];
      if (nx !== undefined && /[A-Za-z]/.test(nx) && s[i + 2] === ':') {
        // One forward, quote-aware pass from the field body: finds the closing ']' (quotes may hold ']'),
        // and for non-free-text fields stops at the first '|' or '[' outside quotes (a field body never holds
        // them, so the field was left open). Never rescans: the scan resumes at the stop character.
        const free = FREE_TEXT_FIELDS.has(nx);
        let j = i + 3;
        let inQ = false;
        let stop = -1;
        for (; j < n; j++) {
          const cj = s[j];
          if (cj === '"') inQ = !inQ;
          else if (!inQ) {
            if (cj === ']') break;
            if (!free && (cj === '|' || cj === '[')) { stop = j; break; }
          }
        }
        if (stop >= 0) {
          add('CHORD_BRACKET_UNCLOSED', l.no, i + 1, {});
          i = stop; endIdx = i; endBar = false; continue;
        }
        if (j >= n) { add('CHORD_BRACKET_UNCLOSED', l.no, i + 1, {}); break; }
        const body = s.slice(i + 1, j);
        const letter = nx;
        if (letter === 'V') {
          const m = /^V:\s*([^\s\]]+)/.exec(body);
          if (m) {
            enterVoice(m[1], i + 2 + body.indexOf(m[1]));
            if (/clef\s*=\s*"?perc/i.test(body)) ctx.percVoices.add(m[1]);
          }
        } else if (letter === 'K') {
          if (/clef\s*=\s*"?perc/i.test(body)) voice.percReady = true;
        } else if (letter === 'P') {
          ctx.flushSection();
        }
        i = j + 1; continue;
      }
      if (nx !== undefined && /\d/.test(nx)) {
        ENDING_AT.lastIndex = i + 1;
        const m = ENDING_AT.exec(s);
        addEnding(voice, l.no, i + 1, m[0]);
        i += 1 + m[0].length; endIdx = i; endBar = false; continue;
      }
      // chord: closes at ']' unless a bar line, another '[' or the end of the line comes first
      let j = i + 1;
      let closed = false;
      while (j < n) {
        const cj = s[j];
        if (cj === '"') { const e = s.indexOf('"', j + 1); if (e < 0) { j = n; break; } j = e + 1; continue; }
        if (cj === ']') { closed = true; break; }
        if (cj === '|' || cj === '[' || cj === '%') break;
        j++;
      }
      endBar = false;
      if (!closed) { add('CHORD_BRACKET_UNCLOSED', l.no, i + 1, {}); i++; endIdx = i; continue; }
      voice.sinceBar = true;
      i = j + 1; endIdx = i; continue;
    }
    if (c === '|' || c === ':' || (c === '[' && s[i + 1] === '|')) {
      let j = i;
      while (j < n) {
        const cj = s[j];
        if (cj === '|' || cj === ':') j++;
        else if (cj === '[' && j === i && s[j + 1] === '|') j++;
        else if (cj === ']' && s[j - 1] === '|') j++;
        else break;
      }
      const tok = s.slice(i, j);
      handleBar(voice, tok, l.no, i + 1, add);
      let k = j;
      if (tok.includes('|') && /\d/.test(s[k] || '')) {
        ENDING_AT.lastIndex = k;
        const m = ENDING_AT.exec(s);
        addEnding(voice, l.no, k + 1, m[0]);
        k += m[0].length;
      }
      i = k === i ? i + 1 : k;
      endIdx = i;
      endBar = k === j && tok.includes('|') && /[|]]?$/.test(tok);
      continue;
    }
    if (c.trim() !== '') { voice.sinceBar = true; endIdx = i + 1; endBar = false; }
    i++;
  }
  if (q >= 0) {
    add('QUOTE_UNCLOSED', l.no, q + 1, {});
    const rest = s.slice(0, commentAt).trimEnd();
    endIdx = rest.length;
    endBar = /[|]]?$/.test(rest);
  }

  if (endIdx > 0 && s[endIdx - 1] !== String.fromCharCode(92)) {
    const v = vs(getVoice());
    v.last = { line: l.no, col: endIdx, endsWithBar: endBar };
    if (ctx.percVoices.has(getVoice()) && !v.percReady && !v.usedPerc) {
      v.usedPerc = true;
      add('PERC_NEEDS_K_CLEF', l.no, s.search(/\S/) + 1, { found: getVoice() });
    }
  }
}

function addEnding(voice, line, col, text) {
  const nums = text.split(/[,-]/).map(Number);
  voice.endings.push({
    line, col, text: `[${text}`, bar: voice.bars + 1,
    first: nums.includes(1), closedAfter: false, closedBefore: voice.closes > 0 || voice.open !== null,
  });
  voice.sinceBar = false;
}

function handleBar(voice, tok, line, col, add) {
  if (!tok.includes('|') && tok !== '::') return;
  if (voice.sinceBar) { voice.bars++; voice.sinceBar = false; }
  let closes = false;
  let opens = false;
  if (tok === '::') { closes = true; opens = true; } else {
    const first = tok.indexOf('|');
    const last = tok.lastIndexOf('|');
    closes = /:/.test(tok.slice(0, first));
    opens = /:/.test(tok.slice(last + 1));
  }
  if (closes) {
    if (!voice.open && voice.closes > 0) {
      add('REPEAT_UNBALANCED', line, col, { bar: voice.bars + 1, found: ':|' });
    }
    voice.open = null;
    voice.closes++;
    for (const e of voice.endings) if (e.first) e.closedAfter = true;
  }
  if (opens) {
    if (voice.open) add('REPEAT_UNBALANCED', voice.open.line, voice.open.col, { bar: voice.open.bar, found: '|:' });
    voice.open = { line, col: col + tok.lastIndexOf('|') + 1, bar: voice.bars + 1 };
  }
}
