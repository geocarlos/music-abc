import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { prescan, PRESCAN_CODES, PRESCAN_SEVERITY } from '../../src/music_abc/assets/js/validators/prescan.js';
import { render, messageKey } from '../../src/music_abc/assets/js/validators/messages.js';

const FIX = new URL('./fixtures/prescan/', import.meta.url);
const read = (name) => fs.readFileSync(new URL(name, FIX), 'utf8');
const strings = JSON.parse(fs.readFileSync(
  new URL('../../src/music_abc/assets/strings/en.json', import.meta.url), 'utf8'));
const brief = (text) => prescan(text).issues.map((i) => [i.code, i.line, i.col]);

// code -> seeded fixture expectations: [code, line, col] in order (and nothing else)
const SEEDED = {
  X_MISSING: [['X_MISSING', 1, 1]],
  X_DUPLICATE: [['X_DUPLICATE', 8, 1]],
  X_NOT_FIRST: [['X_NOT_FIRST', 2, 1]],
  K_MISSING: [['K_MISSING', 1, 1]],
  K_NOT_LAST: [['K_NOT_LAST', 4, 1], ['K_NOT_LAST', 5, 1]],
  HEADER_FIELD_IN_BODY: [['HEADER_FIELD_IN_BODY', 6, 1], ['HEADER_FIELD_IN_BODY', 8, 1]],
  BLANK_IN_TUNE: [['BLANK_IN_TUNE', 7, 1]],
  GLUED_TUNES: [['GLUED_TUNES', 7, 1]],
  CODE_FENCE: [['CODE_FENCE', 1, 1], ['CODE_FENCE', 8, 1]],
  CHATTER: [['CHATTER', 1, 1], ['CHATTER', 8, 1]],
  REPEAT_UNBALANCED: [['REPEAT_UNBALANCED', 6, 2]],
  ENDING_WITHOUT_REPEAT: [['ENDING_WITHOUT_REPEAT', 6, 10], ['ENDING_WITHOUT_REPEAT', 6, 21]],
  CHORD_BRACKET_UNCLOSED: [['CHORD_BRACKET_UNCLOSED', 6, 1]],
  QUOTE_UNCLOSED: [['QUOTE_UNCLOSED', 6, 14]],
  DECORATION_UNCLOSED: [['DECORATION_UNCLOSED', 6, 1]],
  MISSING_FINAL_BAR: [['MISSING_FINAL_BAR', 6, 17]],
  ENCODING_GLITCH: [['ENCODING_GLITCH', 2, 6]],
  VOICE_NOT_DECLARED: [['VOICE_NOT_DECLARED', 9, 3]],
  PERC_NEEDS_K_CLEF: [['PERC_NEEDS_K_CLEF', 15, 1]],
};

test('the table covers every documented code exactly once', () => {
  assert.equal(PRESCAN_CODES.length, 19);
  assert.deepEqual(Object.keys(SEEDED).sort(), [...PRESCAN_CODES].sort());
  for (const c of PRESCAN_CODES) assert.ok(['error', 'warn', 'info'].includes(PRESCAN_SEVERITY[c]), c);
});

for (const code of PRESCAN_CODES) {
  const base = code.toLowerCase();
  test(`${code}: clean fixture has no issues`, () => {
    assert.deepEqual(brief(read(`${base}.clean.abc`)), []);
  });
  test(`${code}: seeded fixture reports the code at the right line and column`, () => {
    assert.deepEqual(brief(read(`${base}.seeded.abc`)), SEEDED[code]);
  });
  test(`${code}: issue shape, severity and a key in en.json`, () => {
    const issues = prescan(read(`${base}.seeded.abc`)).issues;
    assert.ok(issues.length > 0);
    for (const i of issues) {
      assert.deepEqual(Object.keys(i).sort(), ['code', 'col', 'line', 'params', 'severity']);
      assert.equal(i.severity, PRESCAN_SEVERITY[i.code]);
      assert.ok(Number.isInteger(i.line) && i.line >= 1 && Number.isInteger(i.col) && i.col >= 1);
      assert.equal(typeof i.params, 'object');
    }
    assert.equal(typeof strings[messageKey(code)], 'string', `en.json lacks ${messageKey(code)}`);
  });
}

test('en.json has a prescan message for every code and no stray prescan keys', () => {
  const keys = Object.keys(strings).filter((k) => k.startsWith('prescan.')).sort();
  assert.deepEqual(keys, PRESCAN_CODES.map(messageKey).sort());
});

test('every message of every seeded fixture renders without leftover placeholders', () => {
  for (const code of PRESCAN_CODES) {
    for (const i of prescan(read(`${code.toLowerCase()}.seeded.abc`)).issues) {
      const msg = render(i, strings);
      assert.ok(msg.length > 10, msg);
      assert.ok(!/[{}]/.test(msg), `${i.code}: ${msg}`);
      assert.ok(msg.includes(String(i.line)), `${i.code} message names its line: ${msg}`);
    }
  }
  assert.equal(render({ code: 'NOPE' }, strings), 'NOPE');
  assert.equal(render({ code: 'X_MISSING', line: 1, col: 1, params: {} }, {}), 'X_MISSING');
});

test('inline V:/K:/M:/L:/Q:/P:/w:/W: in the body are not flagged', () => {
  const text = [
    'X:1', 'T:Inline', 'M:4/4', 'L:1/4', 'V:1', 'K:C',
    'V:1', 'C D E F |', 'M:3/4', 'L:1/8', 'Q:1/4=90', 'P:B', 'K:G', 'G2 A2 B2 |', 'w: la la la',
    '[M:4/4] c4 |', '[L:1/4] [K:D] [Q:1/4=80] [P:C] d4 |]', 'W: closing words', '',
  ].join('\n');
  assert.deepEqual(brief(text), []);
});

test('metadata fields after K: are flagged, header metadata is not', () => {
  const t = 'X:1\nT:A\nC:Me\nR:waltz\nO:Here\nS:Book\nN:note\nB:b\nG:g\nH:h\nZ:z\nK:C\nC D E F|\n';
  assert.deepEqual(brief(t), []);
  const bad = t + 'O:Late\nT:Again\n';
  assert.deepEqual(brief(bad), [['HEADER_FIELD_IN_BODY', 14, 1], ['HEADER_FIELD_IN_BODY', 15, 1]]);
});

test('repeat semantics', () => {
  const head = 'X:1\nK:C\n';
  assert.deepEqual(brief(head + 'C D E F :|\nG A B c |]\n'), [], 'first :| repeats from the start');
  assert.deepEqual(brief(head + '|: C D :| E F :| G A |]\n'), [['REPEAT_UNBALANCED', 3, 15]]);
  assert.deepEqual(brief(head + '|: C D |: E F :| G A |]\n'), [['REPEAT_UNBALANCED', 3, 2]]);
  assert.deepEqual(brief(head + '|: C D :: E F :| G A |]\n'), []);
  assert.deepEqual(brief(head + '|: C D :|: E F :| G A |]\n'), []);
  assert.deepEqual(brief(head + '|: C D :||: E F :| G A |]\n'), []);
  assert.deepEqual(brief(head + '|: C D |1 E F :|2 G A |]\n'), []);
  assert.deepEqual(brief(head + '|: C D |\nP:B\n|: E F |]\n'),
    [['REPEAT_UNBALANCED', 3, 2], ['REPEAT_UNBALANCED', 5, 2]]);
  // repeats are counted per voice
  const v = 'X:1\nV:1\nV:2\nK:C\nV:1\n|: C D |\nV:2\nC, D, :|\nV:1\nE F :|\n';
  assert.deepEqual(brief(v), [], 'V:1 balanced; the first :| of V:2 repeats from its start');
  const v2 = 'X:1\nV:1\nV:2\nK:C\nV:1\n|: C D |\nV:2\n|: C, D, |]\nV:1\nE F :|\n';
  assert.deepEqual(brief(v2), [['REPEAT_UNBALANCED', 8, 2]]);
});

test('endings: both numbered endings need the :| of their repeat', () => {
  const head = 'X:1\nK:C\n';
  assert.deepEqual(brief(head + '|: C D |1 E F :|2 G A |]\n'), []);
  assert.deepEqual(brief(head + '|: C D [1 E F :|[2 G A |]\n'), []);
  assert.deepEqual(brief(head + '|: C D |1,3 E F :|2,4 G A |]\n'), []);
  assert.deepEqual(brief(head + 'C D |1 E F |]\n'), [['ENDING_WITHOUT_REPEAT', 3, 6]]);
});

test('chord, quote and decoration scans leave valid constructs alone', () => {
  const head = 'X:1\nK:C\n';
  assert.deepEqual(brief(head + '"Am"[CEG]2 !trill!A "C/G"[A,C]  .D !fermata!E |]\n'), []);
  assert.deepEqual(brief(head + '["Am"CEG] "F#m7b5"A  !p! B | % a "comment\n'), []);
  assert.deepEqual(brief(head + 'C D !\n'), [['MISSING_FINAL_BAR', 3, 3]]);
  assert.deepEqual(brief(head + '[CEG |]\n'), [['CHORD_BRACKET_UNCLOSED', 3, 1]]);
  assert.deepEqual(brief(head + '[|C D|]\n'), []);
});

test('chatter heuristic: prose is flagged, dense music is not', () => {
  const head = 'X:1\nK:C\n';
  assert.deepEqual(brief(head + 'abc def gab cde |]\n'), []);
  assert.deepEqual(brief(head + 'Tabc Hdef "Some chord text here" a |]\n'), []);
  assert.deepEqual(brief(head + 'a b c |]\nEnjoy!\n'), [['CHATTER', 4, 1]]);
  assert.deepEqual(brief('Title: Something\n' + head + 'a |]\n'), [['CHATTER', 1, 1]]);
});

test('voices: declared in the header, perc needs K:clef=perc in the voice body', () => {
  const ok = 'X:1\nV:1\nV:2 clef=perc\nK:C\nV:1\nC |\nV:2\nK:clef=perc\nC |]\n';
  assert.deepEqual(brief(ok), []);
  const inline = 'X:1\nV:1\nV:2 clef=perc\nK:C\n[V:1] C |\n[V:2][K:clef=perc] C |]\n';
  assert.deepEqual(brief(inline), []);
  const clefOnly = 'X:1\nV:1\nV:2 clef=perc\nK:C\nV:1\nC |\nV:2 clef=perc\nC |]\n';
  assert.deepEqual(brief(clefOnly), [['PERC_NEEDS_K_CLEF', 8, 1]]);
  const undeclared = 'X:1\nK:C\n[V:3] C |]\n';
  assert.deepEqual(brief(undeclared), [['VOICE_NOT_DECLARED', 3, 4]]);
});

test('MISSING_FINAL_BAR ignores comments, continuations and lyric lines', () => {
  const head = 'X:1\nK:C\n';
  assert.deepEqual(brief(head + 'C D E F |] % end\nw: a b c d\n'), []);
  assert.deepEqual(brief(head + 'C D E F |\\\nG A B c |]\n'), []);
  assert.deepEqual(brief(head + 'C D E F | G A B c  % no bar\n'), [['MISSING_FINAL_BAR', 3, 17]]);
});

test('multi-tune files: tune ranges and the file header', () => {
  const text = read('x_duplicate.clean.abc');
  const r = prescan(text);
  assert.deepEqual(r.tunes.map((t) => [t.startLine, t.endLine, t.x]), [[1, 6, '1'], [8, 13, '2']]);
  assert.equal(r.header, null);
  const h = prescan('%abc-2.1\n%%writefields T\nC:Anonymous\n\n' + text);
  assert.deepEqual(h.header, { startLine: 1, endLine: 3 });
  assert.deepEqual(h.issues, []);
  assert.deepEqual(h.tunes.map((t) => t.startLine), [5, 12]);
});

test('messy AI output and a messy real-world style file report all defects', () => {
  assert.deepEqual(brief(read('messy_ai_output.abc')), [
    ['CHATTER', 1, 1], ['CODE_FENCE', 3, 1], ['QUOTE_UNCLOSED', 9, 1], ['GLUED_TUNES', 10, 1],
    ['MISSING_FINAL_BAR', 13, 17], ['CODE_FENCE', 14, 1], ['CHATTER', 16, 1],
  ]);
  assert.deepEqual(brief(read('messy_realworld.abc')), [
    ['BLANK_IN_TUNE', 8, 1], ['X_DUPLICATE', 11, 1], ['K_MISSING', 11, 1], ['ENCODING_GLITCH', 12, 6],
  ]);
});

test('CRLF, CR and BOM input equal LF input', () => {
  for (const name of ['messy_ai_output.abc', 'messy_realworld.abc', 'header_field_in_body.seeded.abc',
    'perc_needs_k_clef.seeded.abc']) {
    const lf = read(name).replace(/\r\n/g, '\n');
    const expected = prescan(lf);
    assert.deepEqual(prescan(lf.replace(/\n/g, '\r\n')), expected, `${name} CRLF`);
    assert.deepEqual(prescan(lf.replace(/\n/g, '\r')), expected, `${name} CR`);
    assert.deepEqual(prescan('\uFEFF' + lf), expected, `${name} BOM`);
  }
});

test('content-plan snippets (15) produce zero issues', () => {
  const md = fs.readFileSync(new URL('../../docs/plan/01-learning-content-plan.md', import.meta.url), 'utf8')
    .replace(/\r/g, '');
  const blocks = [...md.matchAll(/```abc\n([\s\S]*?)```/g)].map((m) => m[1]);
  assert.equal(blocks.length, 15);
  blocks.forEach((b, i) => assert.deepEqual(prescan(b).issues, [], `snippet ${i}`));
});

test('never throws on odd input', () => {
  for (const v of [undefined, null, 42, {}, [], '', '\n', '\r\n\r\n', '   ', '\0', '%%%%', '[', '"', '!',
    '|:', ':|', 'X:', 'K:']) {
    const r = prescan(v);
    assert.ok(Array.isArray(r.issues) && Array.isArray(r.tunes));
  }
  assert.deepEqual(prescan('').issues, []);
});

function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

test('fuzz: random garbage, structured junk and 1 MB inputs never throw and run fast', () => {
  const rand = rng(12345);
  const alphabet = 'ABCDEFGabcdefgz|:[]!"%\n\r\\ X:K:V:T:w:M: 123,-/^_=()<>{}.~`\u00C3\u00A9\uFFFD\u20AC';
  const t0 = performance.now();
  for (let k = 0; k < 300; k++) {
    let s = '';
    const len = Math.floor(rand() * 400);
    for (let i = 0; i < len; i++) s += alphabet[Math.floor(rand() * alphabet.length)];
    const r = prescan(s);
    for (const i of r.issues) assert.ok(PRESCAN_CODES.includes(i.code) && i.line >= 1 && i.col >= 1);
  }
  const MB = 1024 * 1024;
  const big = (unit) => unit.repeat(Math.ceil(MB / unit.length)).slice(0, MB);
  const parts = [];
  for (let i = 0; i < MB; i++) parts.push(alphabet[Math.floor(rand() * alphabet.length)]);
  const inputs = [
    parts.join(''),
    big('X:1\nK:C\nC D E F | G A B c |]\n\n'),
    big('[1'), big('['), big('"'), big('!a'), big('|:'), big('[A:'), big('X:1\n'),
    big('\n'), big('T:x\n\n'), big('abc \\'), big('[V:1]'), big('"a" !b! [c] |1 '),
  ];
  for (const text of inputs) {
    const t1 = performance.now();
    const r = prescan(text);
    assert.ok(Array.isArray(r.issues));
    assert.ok(performance.now() - t1 < 3000, `slow input starting ${JSON.stringify(text.slice(0, 12))}`);
  }
  assert.ok(performance.now() - t0 < 30000);
});

test('legacy +name+ decorations are not chatter', () => {
  for (const m of ['+fermata+C D|]', '+ppp+C D|]', '+crescendo(+C D E+crescendo)+F|]']) {
    assert.deepEqual(brief(`X:1\nT:a\nK:C\n${m}`), [], m);
  }
});

test('an inline field left open before a later ] is unclosed; valid ones are not', () => {
  assert.deepEqual(brief('X:1\nT:a\nK:C\nCDEF|[K:G GABc|]'), [['CHORD_BRACKET_UNCLOSED', 4, 6]]);
  for (const f of ['[K:G]', '[V:1 name="a b"]', '[M:6/8]', '[Q:1/4=120]', '[P:A]']) {
    assert.deepEqual(brief(`X:1\nT:a\nK:C\nV:1\n${f} CDEF|]`).filter((i) => i[0] === 'CHORD_BRACKET_UNCLOSED'), [], f);
  }
});

test('X_DUPLICATE compares numerically and ignores trailing comments', () => {
  assert.deepEqual(brief('X:1\nT:a\nK:C\nC|]\n\nX:01\nT:b\nK:C\nC|]').map((i) => i[0]), ['X_DUPLICATE']);
  const r = prescan('X:1 % c\nT:a\nK:C\nC|]\n\nX:1\nT:b\nK:C\nC|]');
  assert.equal(r.tunes[0].x, '1');
  assert.deepEqual(r.issues.map((i) => i.code), ['X_DUPLICATE']);
});

test('inline field closing bracket is quote-aware; free-text fields may hold | and [', () => {
  const unclosed = (f) => brief(`X:1\nT:a\nK:C\nV:1\n${f} CDEF|]`).filter((i) => i[0] === 'CHORD_BRACKET_UNCLOSED' || i[0] === 'QUOTE_UNCLOSED');
  for (const f of ['[r: see bar 3 | 4 ]', '[r: a [b] c]', '[T:a|b]', '[V:1 name="a[b]"]', '[V:1 name="a]b"]']) {
    assert.deepEqual(unclosed(f), [], f);
  }
});

test('unclosed inline fields scan in linear time', () => {
  for (const unit of ['[K:a ', '[r:"']) {
    const t0 = Date.now();
    const r = prescan('X:1\nK:C\n' + unit.repeat(Math.ceil(1e6 / unit.length)) + ']');
    assert.ok(Array.isArray(r.issues));
    assert.ok(Date.now() - t0 < 1500, `${unit} took ${Date.now() - t0} ms`);
  }
});
