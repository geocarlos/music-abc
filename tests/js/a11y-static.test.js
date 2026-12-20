// Static accessibility checks (task 43). There is no browser here, so the app's own DOM code runs against a tiny fake DOM
// (helpers/fake-dom.js), the result is serialised to an HTML string, and `scanHtml` (helpers/a11y-scan.js) checks the string:
// every button/link/control has an accessible name, role="img" has an aria-label, ids and aria references resolve, dialogs
// and tables are named. The same scan runs over index.html (plus landmarks) and over every compiled lesson's HTML.
// The last tests prove the scan can fail, so a regression would not slip through silently.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { installFakeDom } from './helpers/fake-dom.js';
import { scanHtml, scanLandmarks, parseHtml } from './helpers/a11y-scan.js';
import { compileContent, readSource } from '../../tools/lib/compile.mjs';
import { loadAbcjs } from './helpers/load-abcjs.js';
import { setStrings } from '../../src/music_abc/assets/js/core/i18n.js';
import { setAbcjs } from '../../src/music_abc/assets/js/core/abc-engine.js';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const assets = path.join(repo, 'src', 'music_abc', 'assets');
const en = JSON.parse(fs.readFileSync(path.join(assets, 'strings', 'en.json'), 'utf8'));
const instruments = JSON.parse(fs.readFileSync(path.join(assets, 'instruments.json'), 'utf8'));
setStrings(en);

// abcjs is real for parsing; drawing needs a browser, so a rendered score is replaced by a hidden placeholder svg.
const real = loadAbcjs();
setAbcjs({
  ...real,
  renderAbc: (el, abc) => {
    const svg = el.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('aria-hidden', 'true');
    svg.getBBox = () => ({ x: 0, y: 0, width: 0, height: 0 });
    el.append(svg);
    return real.parseOnly(abc);
  },
});

const dom = installFakeDom();
test.after(() => dom.restore());
const warn = console.warn; const log = console.log;
const quiet = (fn) => { console.warn = () => {}; console.log = () => {}; try { return fn(); } finally { console.warn = warn; console.log = log; } };

const expectClean = (html, what) => assert.deepEqual(scanHtml(html), [], what);

// ---- the page ---------------------------------------------------------------------------------------------------

function indexHtml() {
  // Fill the strings the way translateDom does: data-i18n text and data-i18n-label as aria-label.
  const get = (k) => k.split('.').reduce((o, p) => (o ? o[p] : undefined), en) ?? en[k];
  return fs.readFileSync(path.join(assets, 'index.html'), 'utf8')
    .replace(/<([a-z0-9]+)([^>]*?)\sdata-i18n="([\w.]+)"([^>]*)>(<\/\1>)?/gi, (_, tag, a, k, b) => `<${tag}${a}${b}>${get(k)}</${tag}>`)
    .replace(/\sdata-i18n-label="([\w.]+)"/g, (_, k) => ` aria-label="${get(k)}"`);
}

test('index.html has named landmarks, a skip link, a live region and a language', () => {
  const html = indexHtml();
  assert.deepEqual(scanLandmarks(html), []);
  expectClean(html, 'index.html');
});

test('the shell UI built at run time has no unnamed controls', () => {
  const doc = dom.document;
  const holder = doc.createElement('div');
  doc.body.append(holder);
  return Promise.all([import('../../src/music_abc/assets/js/shell/nav.js'), import('../../src/music_abc/assets/js/shell/shortcuts-help.js')]).then(([nav, help]) => {
    const navEl = doc.createElement('nav');
    navEl.setAttribute('aria-label', en.nav.label);
    nav.createNav(navEl, { onCheatSheet() {}, onShortcuts() {}, onAbout() {} });
    holder.append(navEl);
    help.toggleShortcutsPanel();
    const dialog = doc.querySelector('dialog.shortcuts-panel');
    assert.ok(dialog && dialog.open, 'the shortcuts panel opens');
    expectClean(holder.outerHTML + dialog.outerHTML, 'nav and shortcuts panel');
    assert.ok(navEl.querySelectorAll('.nav-item').length >= 8);
    help.toggleShortcutsPanel();
    assert.equal(doc.querySelector('dialog.shortcuts-panel'), null, 'toggle closes it');
    return import('../../src/music_abc/assets/js/shell/about-panel.js').then((about) => {
      about.toggleAboutPanel();
      const dlg = doc.querySelector('dialog.about-panel');
      assert.ok(dlg && dlg.open, 'the about panel opens');
      expectClean(dlg.outerHTML, 'about panel');
      assert.equal(dlg.querySelector('a').getAttribute('href'), 'https://gratiosoft.com/contact');
      about.toggleAboutPanel();
      assert.equal(doc.querySelector('dialog.about-panel'), null, 'toggle closes it');
    });
  });
});

// ---- exercise widgets -------------------------------------------------------------------------------------------

const built = compileContent(readSource(path.join(repo, 'content')), { instruments });
const lessons = [...built.outputs].filter(([n]) => n.startsWith('lessons/')).map(([, text]) => JSON.parse(text));

test('compiled lesson HTML passes the scan (links, tables, images)', () => {
  let n = 0;
  for (const lesson of lessons) {
    for (const b of lesson.blocks) {
      for (const html of [b.html, b.promptHtml]) if (typeof html === 'string') { n += 1; expectClean(html, `${lesson.id}`); }
    }
  }
  for (const [name, text] of built.outputs) if (name.startsWith('cheatsheets/')) { n += 1; expectClean(text, name); }
  assert.ok(n > 100, `scanned ${n} HTML strings`);
});

const specsByType = new Map();
for (const lesson of lessons) {
  for (const b of lesson.blocks) {
    if (b.kind !== 'exercise') continue;
    const spec = b.spec || b.exercise || b;
    if (!specsByType.has(spec.type)) specsByType.set(spec.type, []);
    specsByType.get(spec.type).push({ id: lesson.id, spec });
  }
}

const ctx = () => ({
  lessonId: 'x', stepId: 'x', audioAvailable: true, ctrlEnterPlays: false, tokens: { style: 'folk', instrument: 'piano' }, fill: (s) => s,
  onEdit() {}, announce() {}, saveToBook: null, setCapstone: null, setUnsaved: null, tapOffset: () => 0, setPersonalization() {},
});

// One family per row, as the manual smoke list names them.
const FAMILIES = {
  choice: ['qc', 'listen', 'match', 'order'],
  editing: ['live', 'fill', 'fix', 'write'],
  prompt: ['prompt'],
  book: ['book'],
  'build and ear': ['build', 'ear'],
  rhythm: ['rhythm'],
  staff: ['staff'],
};

for (const [family, types] of Object.entries(FAMILIES)) {
  test(`${family} widgets (${types.join(', ')}): every control has a name, scores are labelled`, async () => {
    await import('../../src/music_abc/assets/js/exercises/types/builtin.js');
    const { getType } = await import('../../src/music_abc/assets/js/exercises/types/index.js');
    let mounted = 0;
    let withEditor = 0;
    for (const type of types) {
      const def = getType(type);
      assert.ok(def, `${type} is registered`);
      const list = specsByType.get(type) || [];
      assert.ok(list.length > 0, `content has a ${type} step`);
      for (const { id, spec } of list.slice(0, 40)) {
        const el = dom.document.createElement('div');
        dom.document.body.append(el);
        const widget = quiet(() => def.mount(el, spec, ctx()));
        const html = el.outerHTML;
        assert.ok(html.length > 50, `${type} in ${id} built something`);
        assert.deepEqual(scanHtml(html), [], `${type} in ${id}`);
        assert.doesNotMatch(html, /class="[^"]*\bprimary\b/, `${type} in ${id}: a widget draws no primary button (the step runner owns it)`);
        if (['live', 'fill', 'fix', 'write', 'staff'].includes(type)) assert.match(html, /role="img"[^>]*aria-label="[^"]+"/, `${type} in ${id}: the score has a label`);
        if (/class="[^"]*\bwb-editor\b/.test(html)) {
          withEditor += 1;
          assert.doesNotMatch(html, /class="[^"]*\bnt-toggle\b/, `${type} in ${id}: no "Show ABC text" toggle next to an editor that already shows the text`);
        }
        // The fresh widget is the state a learner meets first; mark states are checked in the unit tests of each widget.
        quiet(() => widget.destroy());
        el.remove();
        mounted += 1;
      }
    }
    assert.ok(mounted >= types.length, `${family}: ${mounted} mounted`);
    if (family === 'editing') assert.ok(withEditor > 0, 'editing: some widgets with an editor were checked for the toggle');
  });
}

// ---- the scan itself -------------------------------------------------------------------------------------------

test('the scan fails on an unnamed button, link, summary and role=button', () => {
  for (const bad of ['<button type="button"></button>', '<button><svg aria-hidden="true"></svg></button>', '<a href="#/x"></a>',
    '<details><summary></summary></details>', '<span role="button" tabindex="0"></span>']) {
    assert.ok(scanHtml(bad).some((p) => /no accessible name/.test(p)), bad);
  }
  for (const good of ['<button>Go</button>', '<button aria-label="Go"><svg aria-hidden="true"></svg></button>', '<a href="#/x">Home</a>',
    '<button aria-labelledby="a"></button><span id="a">Go</span>']) assert.deepEqual(scanHtml(good), [], good);
});

test('the scan fails on unlabelled inputs and accepts the usual labelling', () => {
  for (const bad of ['<input type="text">', '<select></select>', '<textarea></textarea>', '<label for="q">Q</label>', '<input id="x" type="checkbox"><label for="y">Y</label>']) {
    assert.notDeepEqual(scanHtml(bad), [], bad);
  }
  for (const good of ['<label for="q">Q</label><input id="q">', '<label><input type="radio"> Yes</label>', '<input aria-label="Q">', '<input type="hidden">',
    '<select aria-labelledby="l"></select><span id="l">L</span>']) assert.deepEqual(scanHtml(good), [], good);
});

test('the scan fails on a score or icon without a label, a missing alt, an unnamed dialog and a headerless table', () => {
  assert.ok(scanHtml('<div role="img"></div>').some((p) => /role="img" without aria-label/.test(p)));
  assert.ok(scanHtml('<div role="img" aria-label=" "></div>').length > 0);
  assert.deepEqual(scanHtml('<div role="img" aria-label="4 bars in G major, 4/4"></div>'), []);
  assert.ok(scanHtml('<svg></svg>').some((p) => /neither hidden nor labelled/.test(p)));
  assert.ok(scanHtml('<img src="a.png">').some((p) => /no alt/.test(p)));
  assert.ok(scanHtml('<dialog open></dialog>').some((p) => /no name/.test(p)));
  assert.ok(scanHtml('<table><tr><td>1</td></tr></table>').some((p) => /no header cells/.test(p)));
  assert.ok(scanHtml('<button aria-describedby="nope">Go</button>').some((p) => /missing id/.test(p)));
  assert.ok(scanHtml('<p id="a"></p><p id="a"></p>').some((p) => /duplicate id/.test(p)));
});

test('the landmark scan fails when a landmark, the live region or a name is missing', () => {
  const page = indexHtml();
  assert.deepEqual(scanLandmarks(page), []);
  assert.ok(scanLandmarks(page.replace(/<main\b/, '<div').replace('</main>', '</div>')).some((p) => /<main>/.test(p)));
  assert.ok(scanLandmarks(page.replace(/<nav [^>]*>/, '<nav>')).some((p) => /<nav> landmark has no name/.test(p)));
  assert.ok(scanLandmarks(page.replace('aria-live="polite"', '')).some((p) => /live region/.test(p)));
  assert.ok(scanLandmarks(page.replace(' lang="en"', '')).some((p) => /lang/.test(p)));
});

test('a real widget regresses visibly: dropping a button name from built HTML fails the scan', () => {
  const nav = dom.document.createElement('nav');
  return import('../../src/music_abc/assets/js/shell/nav.js').then(({ createNav }) => {
    createNav(nav, { onCheatSheet() {}, onShortcuts() {} });
    const html = nav.outerHTML;
    assert.deepEqual(scanHtml(html), []);
    assert.ok(scanHtml(html.replace('>Shortcuts<', '><')).some((p) => /no accessible name/.test(p)));
  });
});

test('the parser keeps nesting so a wrapping label names its control', () => {
  const tree = parseHtml('<label><span>Name</span><input></label>');
  assert.equal(tree.children[0].children.length, 2);
});

// ---- never colour alone -----------------------------------------------------------------------------------------

test('a wrong and a right choice are marked with a symbol and words, not only a colour', async () => {
  await import('../../src/music_abc/assets/js/exercises/types/builtin.js');
  const { getType } = await import('../../src/music_abc/assets/js/exercises/types/index.js');
  const { gradeChoice } = await import('../../src/music_abc/assets/js/exercises/types/qc.js');
  const { qcBody } = await import('../../src/music_abc/assets/js/validators/grade-choice.js');
  const spec = specsByType.get('qc').map((x) => x.spec).find((x) => { const b = qcBody(x); return b.mode === 'single' && b.options.length > 1; });
  assert.ok(spec, 'a single-answer qc step exists');
  const body = qcBody(spec);
  const isRight = (i) => body.answer.includes(String(body.options[i].id));
  const el = dom.document.createElement('div');
  dom.document.body.append(el);
  const widget = getType('qc').mount(el, spec, ctx());
  const wrong = el.querySelectorAll('input').find((_, i) => !isRight(i));
  wrong.checked = true;
  widget.onResult(gradeChoice(spec, widget.getAnswer()), { attempts: 1, failedChecks: 1 });
  const marks = el.querySelectorAll('.ex-opt-mark').map((m) => m.textContent).filter(Boolean);
  assert.ok(marks.some((m) => m.includes('✗') && m.length > 3), `a wrong mark with words: ${marks}`);
  widget.reset();
  const right = el.querySelectorAll('input').find((_, i) => isRight(i));
  right.checked = true;
  widget.onResult(gradeChoice(spec, widget.getAnswer()), { attempts: 2, failedChecks: 1 });
  assert.ok(el.querySelectorAll('.ex-opt-mark').some((m) => m.textContent.includes('✓') && m.textContent.length > 3));
});
