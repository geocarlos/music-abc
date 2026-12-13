// One primary button per lesson step: the step runner owns it (Check while the step is open, Next step once it is done);
// widget buttons and Show solution are normal buttons.
import test from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDom } from './helpers/fake-dom.js';
import { setStrings } from '../../src/music_abc/assets/js/core/i18n.js';
import { registerType, unregisterType } from '../../src/music_abc/assets/js/exercises/types/index.js';
import { createStepRunner } from '../../src/music_abc/assets/js/lesson/step-runner.js';
import fs from 'node:fs';

setStrings(JSON.parse(fs.readFileSync(new URL('../../src/music_abc/assets/strings/en.json', import.meta.url), 'utf8')));
const dom = installFakeDom();
test.after(() => dom.restore());

let verdict = true;
const stub = {
  mount(el) {
    const b = dom.document.createElement('button');
    b.className = 'btn';
    b.textContent = 'Widget action';
    el.append(b);
    return { getAnswer: () => 'x', reset() {}, destroy() {}, focus() {} };
  },
  grade: async () => ({ passed: verdict, summary: 'x', items: [] }),
};
registerType('stubprim', stub);
test.after(() => unregisterType('stubprim'));

const primaries = (main) => main.querySelectorAll('.btn.primary').map((b) => b.textContent.trim());
const buttons = (main, text) => main.querySelectorAll('button').find((b) => b.textContent.trim().startsWith(text));

function run(index, total) {
  const main = dom.document.createElement('div');
  dom.document.body.append(main);
  const session = { engines: new Map(), results: new Map() };
  const runner = createStepRunner({
    main, lesson: { id: 'l1' }, step: { id: `s${index}`, index, required: true, spec: { type: 'stubprim', hints: [], prompt: 'p' }, blocks: [] }, total, session,
    tokens: {}, audioAvailable: false, shortcuts: {}, fillTokens() {}, goTo() {},
  });
  return { main, runner };
}

test('one primary over the step states: Check while open, Next step once passed, none on the last step', async () => {
  verdict = false;
  const { main, runner } = run(1, 3);
  assert.deepEqual(primaries(main), ['Check'], 'open');
  for (let i = 0; i < 4; i += 1) { buttons(main, 'Check').click(); await new Promise((r) => setTimeout(r, 5)); }
  assert.ok(/Show solution/.test(main.textContent));
  assert.deepEqual(primaries(main), ['Check'], 'failed checks, solution offered: still only Check');
  verdict = true;
  buttons(main, 'Check').click();
  await new Promise((r) => setTimeout(r, 5));
  assert.deepEqual(primaries(main), ['Next step'], 'passed');
  runner.destroy();

  const last = run(3, 3);
  buttons(last.main, 'Check').click();
  await new Promise((r) => setTimeout(r, 5));
  assert.deepEqual(primaries(last.main), [], 'the last step has no Next step; the lesson banner offers the next lesson');
  last.runner.destroy();
});
