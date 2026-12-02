import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { setStrings, t, setStrict, isStrict } from '../../src/music_abc/assets/js/core/i18n.js';
import { listChecks, register } from '../../src/music_abc/assets/js/validators/index.js';
import { issue } from '../../src/music_abc/assets/js/validators/checks/util.js';
import { PRESCAN_CODES } from '../../src/music_abc/assets/js/validators/prescan.js';
import { COMPARE_CODES } from '../../src/music_abc/assets/js/validators/compare.js';
import { messageKey } from '../../src/music_abc/assets/js/validators/messages.js';
import { FEEDBACK_KEYS } from '../../src/music_abc/assets/js/validators/feedback.js';

const stringsUrl = new URL('../../src/music_abc/assets/strings/en.json', import.meta.url);
const validatorsDir = fileURLToPath(new URL('../../src/music_abc/assets/js/validators/', import.meta.url));

test.afterEach(() => setStrict(null));

test('t resolves flat dotted keys and nested keys', () => {
  setStrings({ 'prescan.x_missing': 'Line {line}: no X.', nav: { home: 'Home' } });
  assert.equal(t('prescan.x_missing', { line: 3 }), 'Line 3: no X.');
  assert.equal(t('nav.home'), 'Home');
  setStrict(false);
  assert.equal(t('nav.missing'), 'nav.missing');
  assert.equal(t('constructor'), 'constructor');
  assert.equal(t('nav.constructor'), 'nav.constructor');
});

test('t fills {name} placeholders, keeps unknown ones and handles numbers and zero', () => {
  setStrings({ a: 'Bar {bar} of {n}: {x}' });
  assert.equal(t('a', { bar: 0, n: 4 }), 'Bar 0 of 4: {x}');
  assert.equal(t('a'), 'Bar {bar} of {n}: {x}');
});

test('a missing key throws in strict mode (the test default) and returns the key in production', () => {
  setStrings({ a: 'x' });
  assert.equal(isStrict(), true, 'the Node test runner turns strict mode on');
  assert.throws(() => t('no.such.key'), /missing string: no\.such\.key/);
  assert.throws(() => t('a.deeper'), /missing string/);
  assert.throws(() => t(''), /missing string/);
  setStrict(false);
  assert.equal(isStrict(), false);
  assert.equal(t('no.such.key'), 'no.such.key');
  setStrict(true);
  assert.throws(() => t('no.such.key'));
  // nothing loaded yet is also a gap
  setStrings(null);
  assert.throws(() => t('a'));
});

test('strict mode is decided from the environment unless forced', () => {
  const saved = { NODE_ENV: process.env.NODE_ENV, NODE_TEST_CONTEXT: process.env.NODE_TEST_CONTEXT };
  const restore = () => { for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; } };
  try {
    delete process.env.NODE_ENV;
    delete process.env.NODE_TEST_CONTEXT;
    assert.equal(isStrict(), false);
    process.env.NODE_ENV = 'test';
    assert.equal(isStrict(), true);
    process.env.NODE_ENV = 'production';
    assert.equal(isStrict(), false);
    process.env.NODE_TEST_CONTEXT = 'child-v8';
    assert.equal(isStrict(), true);
    setStrict(false);
    assert.equal(isStrict(), false);
  } finally { restore(); }
});

test('en.json holds both the validator and shell string blocks', () => {
  const strings = JSON.parse(readFileSync(stringsUrl, 'utf8'));
  setStrings(strings);
  assert.notEqual(t('prescan.x_missing'), 'prescan.x_missing');
  assert.equal(typeof strings.nav, 'object');
});

// ---- key coverage: every code and message key used under validators/ has a string -------------------------

const KEY_LITERAL = /['"`]((?:check|prescan|compare|build|feedback)\.[A-Za-z_]+(?:\.[A-Za-z_]+)*)['"`]/g;

function jsFiles(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = path.join(dir, n);
    return statSync(p).isDirectory() ? jsFiles(p) : n.endsWith('.js') ? [p] : [];
  });
}

/**
 * Every message key the validators can produce, with where it came from. Sources: the registry (`listChecks()`
 * declared `messages`), the pre-scan and compare code lists, the feedback key list, and every key-shaped string
 * literal in `validators/**`.
 */
function usedKeys() {
  const used = new Map();
  const add = (key, from) => { if (!used.has(key)) used.set(key, from); };
  for (const c of listChecks()) for (const k of c.messages) add(k, `registry: ${c.name}`);
  for (const code of PRESCAN_CODES) add(messageKey(code), `prescan code ${code}`);
  for (const code of COMPARE_CODES) add(`compare.${code.toLowerCase()}`, `compare code ${code}`);
  for (const k of FEEDBACK_KEYS) add(k, 'feedback.js FEEDBACK_KEYS');
  const checkNames = new Set(listChecks().map((c) => c.name)); // 'prescan.clean' is a check name, not a message key
  for (const file of jsFiles(validatorsDir)) {
    const src = readFileSync(file, 'utf8');
    for (const m of src.matchAll(KEY_LITERAL)) if (!checkNames.has(m[1])) add(m[1], `${path.relative(validatorsDir, file)}`);
  }
  return used;
}

const missingFrom = (used, strings) => [...used].filter(([k]) => typeof strings[k] !== 'string').map(([k, from]) => `${k} (${from})`);

test('every issue code and message key used under validators/ has a string in en.json', () => {
  const strings = JSON.parse(readFileSync(stringsUrl, 'utf8'));
  const used = usedKeys();
  assert.ok(used.size > 150, `scan found only ${used.size} keys`);
  assert.deepEqual(missingFrom(used, strings), []);
});

test('the scan covers prescan codes, compare codes, registry messages and source literals', () => {
  const used = usedKeys();
  for (const k of ['prescan.k_missing', 'compare.pitch', 'check.bars.match.over', 'check.book.sorted.unsorted', 'build.spelling', 'feedback.hint.label', 'check.crashed']) {
    assert.ok(used.has(k), k);
  }
  assert.equal(used.size >= PRESCAN_CODES.length + COMPARE_CODES.length, true);
});

test('the key-coverage test fails when a code, a registry message or a source literal lacks a string', () => {
  const strings = JSON.parse(readFileSync(stringsUrl, 'utf8'));
  // a string table without one key reports exactly that key
  const gap = { ...strings };
  delete gap['check.bars.match.over'];
  const lacking = missingFrom(usedKeys(), gap);
  assert.equal(lacking.length, 1);
  assert.match(lacking[0], /^check\.bars\.match\.over \(registry: bars\.match\)/);
  delete gap['prescan.x_missing'];
  assert.equal(missingFrom(usedKeys(), gap).length, 2);
  // an injected check that declares a key nobody wrote a string for is caught
  register('zz.fake', {}, () => [issue('check.zz.fake.broken')], { allowEmpty: true, messages: ['check.zz.fake.broken'] });
  assert.deepEqual(missingFrom(usedKeys(), strings), ['check.zz.fake.broken (registry: zz.fake)']);
});

test('strings: validator messages are short, whole sentences without stray spaces', () => {
  const strings = JSON.parse(readFileSync(stringsUrl, 'utf8'));
  for (const [k, v] of Object.entries(strings)) {
    if (!/^(check|prescan|compare|build|feedback)\./.test(k)) continue;
    assert.equal(typeof v, 'string', k);
    assert.ok(v.length <= 320, `${k} is too long`);
    if (k !== 'feedback.hint.label') assert.match(v, /[.)"!]$/, `${k} should end like a sentence`);
    assert.doesNotMatch(v, /\s{2}|^\s|\s$/, `${k} has stray spaces`);
    assert.match(v, /^[A-Z{]/, `${k} should start with a capital letter or a placeholder`);
  }
});

test('strings: every message names a place and says what to do or expect', () => {
  const strings = JSON.parse(readFileSync(stringsUrl, 'utf8'));
  const place = /\{(line|bar|scope|voice|index|tune|title|where|at|field|who|blank)\}|\b(file|book|music|tune|tunes|melody|bass|header|text|notes|comment block|instrument list|check|blanks?|exercise)\b/i;
  const action = /expected|needs?\b|must|should|\b(Add|Write|Remove|Move|Give|Use|Choose|Change|Keep|Shorten|Raise|Lower|Start|Put|Make|Join|Fix|Check|Re-|Try|Close|Declare|Number|List|End|Set|Type|Read|Fill|Click|Compare|Correct|Report)\b|start the bar|at least|at most|unlocks|fix it/;
  const exempt = new Set(['check.midi.programs.inBank.no_bank', 'check.book.preserved.unavailable', 'build.target', 'feedback.hint.label', 'feedback.solution.available', 'feedback.notes.ok', 'feedback.blank.correct']);
  for (const [k, v] of Object.entries(strings)) {
    if (!/^(check|prescan|compare|build)\./.test(k) || exempt.has(k)) continue;
    assert.match(v, place, `${k} names no place: ${v}`);
    assert.match(v, action, `${k} states no expectation: ${v}`);
  }
});

// ---- UI keys used by the lesson runtime, exercise widgets and shell resolve in en.json ----------------------

test('every t() key literal under lesson/, exercises/, components/ and shell/ exists in en.json', () => {
  const strings = JSON.parse(readFileSync(stringsUrl, 'utf8'));
  setStrings(strings);
  const jsRoot = fileURLToPath(new URL('../../src/music_abc/assets/js/', import.meta.url));
  const T_CALL = /\bt\(\s*['"]([A-Za-z][\w]*(?:\.[\w]+)+)['"]/g;
  let seen = 0;
  for (const dir of ['lesson', 'exercises', 'components', 'shell', 'tools']) {
    for (const file of jsFiles(path.join(jsRoot, dir))) {
      for (const m of readFileSync(file, 'utf8').matchAll(T_CALL)) {
        seen += 1;
        assert.doesNotThrow(() => t(m[1]), `${m[1]} (${path.relative(jsRoot, file)})`);
      }
    }
  }
  assert.ok(seen > 50, `scan found only ${seen} keys`);
});
