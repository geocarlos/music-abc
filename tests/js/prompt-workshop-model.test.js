// The pure logic of the Prompt Workshop: which checklist items a kind of prompt uses (against the real checklist), what
// would be saved, when work is unsaved, the stale-result counter and the sample list.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compileContent, readSource } from '../../tools/lib/compile.mjs';
import { MODES, checklistIds, createSeq, createWorkshop, liveStatus, sampleIds, sampleLabel } from '../../src/music_abc/assets/js/tools/prompt-workshop-model.js';

const repo = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const instruments = JSON.parse(fs.readFileSync(path.join(repo, 'src', 'music_abc', 'assets', 'instruments.json'), 'utf8'));
const items = JSON.parse(compileContent(readSource(path.join(repo, 'content')), { instruments }).outputs.get('prompt-checklist.json')).items;

const FENCED = 'Sure! Here you go:\n\n```abc\nX:1\nT:A\nM:4/4\nL:1/4\nK:C\nC D E F |]\n```\n\nEnjoy!\n';

test('modes: the core nine items for a new tune, their own items plus the format for repair and follow-up', () => {
  assert.deepEqual(MODES, ['write', 'repair', 'followup']);
  const core = checklistIds(items, 'write');
  assert.equal(core.length, 9);
  assert.ok(core.every((id) => !/^(?:repair|followup)-/.test(id)));
  assert.deepEqual(checklistIds(items, 'repair'), ['format', 'repair-quote', 'repair-keep'].sort((a, b) => items.findIndex((i) => i.id === a) - items.findIndex((i) => i.id === b)));
  assert.deepEqual(checklistIds(items, 'followup').filter((id) => id !== 'format').every((id) => id.startsWith('followup-')), true);
  assert.deepEqual(checklistIds(items, 'nonsense'), core);
  assert.deepEqual(checklistIds(null, 'write'), []);
});

test('the workshop state: prompt, mode and text to save', () => {
  const w = createWorkshop({ prompt: 'a\r\nb', mode: 'repair' });
  assert.equal(w.prompt, 'a\nb');
  assert.equal(w.mode, 'repair');
  w.setMode('bogus'); assert.equal(w.mode, 'repair');
  assert.equal(createWorkshop({ mode: 'bogus' }).mode, 'write');
  assert.equal(w.textToSave(), '');
  assert.equal(w.canSave(), false);
  assert.equal(w.hasUnsaved(), false);
  w.setPasted(FENCED);
  assert.equal(w.textToSave(), 'X:1\nT:A\nM:4/4\nL:1/4\nK:C\nC D E F |]\n', 'fences and chatter are not saved');
  assert.equal(w.canSave(), true);
  assert.equal(w.hasUnsaved(), true);
});

test('saving, repairing and unsaved work', () => {
  const w = createWorkshop();
  w.setPasted(FENCED);
  w.markSaved();
  assert.equal(w.hasUnsaved(), false, 'saved as it is');
  w.startRepair(w.textToSave());
  assert.equal(w.repairing, true);
  assert.equal(w.hasUnsaved(), false, 'nothing changed yet');
  w.editRepair('X:1\nT:B\nM:4/4\nL:1/4\nK:C\nC D E F |]\n');
  assert.equal(w.hasUnsaved(), true);
  assert.match(w.textToSave(), /T:B/);
  const during = w.textToSave();
  w.editRepair(`${during}G |]\n`); // typed while a save was in flight: what was saved is not what is there now
  w.markSaved(during);
  assert.equal(w.hasUnsaved(), true);
  w.markSaved();
  assert.equal(w.hasUnsaved(), false);
  w.stopRepair();
  assert.equal(w.repairing, false);
  assert.equal(w.hasUnsaved(), true, 'back to the pasted text, which differs from the saved repair');
  w.setPasted('   ');
  assert.equal(w.hasUnsaved(), false, 'nothing to lose');
  w.editRepair('ignored when not repairing');
  assert.equal(w.repairText, null);
});

test('a pasted answer with no tune cannot be saved', () => {
  const w = createWorkshop();
  w.setPasted('Sorry, I cannot write music.');
  assert.equal(w.canSave(), false);
  w.setPasted('X:1\nT:t\nK:C\nC|]\n'); assert.equal(w.canSave(), true);
  w.setPasted('T:t\nM:4/4\nK:C\nC|]\n'); assert.equal(w.canSave(), true, 'a missing X: is a problem to repair, not a reason to refuse');
});

test('the stale-result counter: only the newest result counts, cancel drops all', () => {
  const s = createSeq();
  const a = s.next(); const b = s.next();
  assert.equal(s.isCurrent(a), false);
  assert.equal(s.isCurrent(b), true);
  s.cancel();
  assert.equal(s.isCurrent(b), false);
});

test('liveStatus counts errors and warnings', () => {
  assert.deepEqual(liveStatus({ problems: [] }), { errors: 0, warnings: 0, clean: true });
  assert.deepEqual(liveStatus({ problems: [{ severity: 'error' }, { severity: 'warn' }, { severity: 'warn' }] }), { errors: 1, warnings: 2, clean: false });
  assert.deepEqual(liveStatus(null), { errors: 0, warnings: 0, clean: true });
});

test('sample ids come from the compiled index; labels fall back to the id', () => {
  assert.deepEqual(sampleIds({ samples: ['a-b', 'a-b', '../x', 7, 'ok_1', ''] }), ['a-b', 'ok_1']);
  assert.deepEqual(sampleIds(null), []);
  assert.deepEqual(sampleIds({ samples: 'nope' }), []);
  assert.equal(sampleLabel('two-keys', { 'workshop.sample.two-keys': 'Two keys' }), 'Two keys');
  assert.equal(sampleLabel('two-keys', {}), 'two keys');
  assert.equal(sampleLabel('x', () => undefined), 'x');
  const strings = JSON.parse(fs.readFileSync(path.join(repo, 'src', 'music_abc', 'assets', 'strings', 'en.json'), 'utf8'));
  for (const f of fs.readdirSync(path.join(repo, 'content', 'data', 'ai-output-samples'))) {
    const id = f.replace(/\.abc$/, '');
    assert.equal(typeof strings[`workshop.sample.${id}`], 'string', `a label for sample ${id}`);
  }
});

test('an untouched sample is not unsaved work; changed or unchecked paste text is', () => {
  const w = createWorkshop();
  w.loadSample(FENCED);
  assert.equal(w.hasUnsaved(), false, 'just loaded a sample');
  w.setDraft(`${FENCED}% edited`);
  assert.equal(w.hasUnsaved(), true, 'edited and not checked yet');
  w.setDraft(FENCED);
  assert.equal(w.hasUnsaved(), false, 'back to the sample');
  w.startRepair(w.textToSave());
  assert.equal(w.hasUnsaved(), false, 'repair not edited yet');
  w.editRepair(`${w.repairText}% fix\n`);
  assert.equal(w.hasUnsaved(), true);
  const v = createWorkshop();
  v.setDraft('some text the learner typed');
  assert.equal(v.hasUnsaved(), true, 'unchecked paste text counts');
  v.setPasted('some text the learner typed'); // checked: no tune, nothing to save, nothing to lose
  assert.equal(v.hasUnsaved(), false);
  v.setDraft('');
  assert.equal(v.hasUnsaved(), false);
});

test('editing the paste box after a check, then saving, clears the unsaved state', () => {
  const w = createWorkshop();
  w.setPasted(FENCED);
  w.setDraft('X:1\nT:Edited\nK:C\nC|]\n');
  assert.equal(w.hasUnsaved(), true);
  assert.equal(w.draftPending(), true);
  w.setPasted('X:1\nT:Edited\nK:C\nC|]\n'); // Save checks what the box holds now, then saves it
  assert.equal(w.draftPending(), false);
  w.markSaved();
  assert.equal(w.hasUnsaved(), false);
  assert.match(w.textToSave(), /Edited/);
  // while a repair is being edited, paste-box edits are not part of what Save stores
  w.startRepair(w.textToSave());
  w.setDraft('something else');
  assert.equal(w.draftPending(), false);
  w.markSaved();
  assert.equal(w.hasUnsaved(), false);
});
