import test from 'node:test';
import assert from 'node:assert/strict';
import { createMockApi } from '../../src/music_abc/assets/js/bridge-mock.js';

const step = (api, payload) => api.progress_update('record_step', payload);

test('record_step stores the real shapes and keeps completed status', async () => {
  const api = createMockApi();
  const first = await step(api, { step: 'm1-l1-s2', passed: false });
  const lesson = first.progress.lessons['m1-l1'];
  assert.deepEqual(Object.keys(lesson.steps['m1-l1-s2']).sort(), ['at', 'attempts', 'helped', 'passed']);
  assert.equal(lesson.status, 'in_progress');
  assert.ok(lesson.updated);
  assert.equal(first.progress.notice, '');
  await step(api, { step: 'm1-l1-s2', passed: true, helped: true });
  const again = (await step(api, { step: 'm1-l1-s2', passed: false })).progress.lessons['m1-l1'].steps['m1-l1-s2'];
  assert.deepEqual([again.passed, again.attempts, again.helped], [true, 3, true]);
  await api.progress_update('set_lesson_status', { lesson: 'm1-l1', status: 'completed' });
  const kept = await step(api, { step: 'm1-l1-s3', passed: true });
  assert.equal(kept.progress.lessons['m1-l1'].status, 'completed');
});

test('record_step rejects bad ids, types and unknown keys', async () => {
  const api = createMockApi();
  for (const bad of [{ step: 'm0-l1-s1', passed: true }, { step: 'm1-l1-s0', passed: true }, { step: 'm100-l1-s1', passed: true },
    { step: 'm1-l1-s1000', passed: true }, { step: 'm1-l1', passed: true }, { step: 'm1-l1-s1', passed: 1 },
    { step: 'm1-l1-s1' }, { step: 'm1-l1-s1', passed: true, extra: 1 }, { step: 'm1-l1-s1', passed: true, helped: 'y' },
    { step: 'm1-l1-s1', passed: true, content_version: 'bad version' }, 'x', null]) {
    assert.equal((await step(api, bad)).ok, false, JSON.stringify(bad));
  }
  assert.deepEqual((await api.get_state()).progress.lessons, {});
  assert.equal((await step(api, { step: 'm3-cp-s12', passed: true })).ok, true);
});

test('record_checkpoint validates score and checks and keeps attempts, best and passed', async () => {
  const api = createMockApi();
  for (const bad of [{ id: 'm1-cp', score: 1.1, passed: true }, { id: 'm1-cp', score: -0.1, passed: true },
    { id: 'm1-l1', score: 0.5, passed: true }, { id: 'm1-cp', score: 0.5, passed: true, checks: { 'bad id!': true } },
    { id: 'm1-cp', score: 0.5, passed: true, checks: { a: 1 } }, { id: 'm1-cp', score: NaN, passed: true }]) {
    assert.equal((await api.progress_update('record_checkpoint', bad)).ok, false, JSON.stringify(bad));
  }
  await api.progress_update('record_checkpoint', { id: 'm1-cp', score: 0.9, passed: true, checks: { a: true } });
  const res = await api.progress_update('record_checkpoint', { id: 'm1-cp', score: 0.33333, passed: false });
  const cp = res.progress.checkpoints['m1-cp'];
  assert.equal(cp.best, 0.9);
  assert.equal(cp.passed, true);
  assert.equal(cp.attempts.length, 2);
  assert.deepEqual(Object.keys(cp.attempts[1]).sort(), ['at', 'checks', 'score']);
  assert.equal(cp.attempts[1].score, 0.3333);
  for (let i = 0; i < 12; i += 1) await api.progress_update('record_checkpoint', { id: 'm1-cp', score: 0.1, passed: false });
  assert.equal((await api.get_state()).progress.checkpoints['m1-cp'].attempts.length, 10);
});

test('personalization, lesson status, ear and capstone enforce their rules', async () => {
  const api = createMockApi();
  const u = (op, p) => api.progress_update(op, p);
  assert.equal((await u('set_personalization', {})).ok, false);
  assert.equal((await u('set_personalization', { style: '  ' })).ok, false);
  assert.equal((await u('set_personalization', { style: 'a\nb' })).ok, false);
  assert.equal((await u('set_personalization', { instrument: 128 })).ok, false);
  assert.equal((await u('set_personalization', { instrument: -1 })).ok, false);
  const p = await u('set_personalization', { style: ' folk ', instrument: 24 });
  assert.deepEqual(p.progress.personalization, { style: 'folk', instrument: 24 });

  assert.equal((await u('set_lesson_status', { lesson: 'm1-l1', status: 'done' })).ok, false);
  assert.equal((await u('set_lesson_status', { lesson: 'm1', status: 'completed' })).ok, false);
  assert.equal((await u('set_lesson_status', { lesson: 'm2-cp', status: 'completed_with_help' })).ok, true);

  assert.equal((await u('record_ear', { kind: 'timbre', asked: 1, correct: 0 })).ok, false);
  assert.equal((await u('record_ear', { kind: 'chord', asked: 0, correct: 0 })).ok, false);
  assert.equal((await u('record_ear', { kind: 'chord', asked: 1001, correct: 0 })).ok, false);
  assert.equal((await u('record_ear', { kind: 'chord', asked: 3, correct: 4 })).ok, false);
  await u('record_ear', { kind: 'chord', asked: 3, correct: 2 });
  assert.deepEqual((await u('record_ear', { kind: 'chord', asked: 2, correct: 2 })).progress.ear.chord, { asked: 5, correct: 4 });

  assert.equal((await u('set_capstone', {})).ok, false);
  assert.equal((await u('set_capstone', { status: 'finished' })).ok, false);
  assert.equal((await u('set_capstone', { status: 'in_progress', book: '../x.abc' })).ok, false);
  assert.equal((await u('set_capstone', { status: 'in_progress', book: 'C:/x.abc' })).ok, false);
  assert.deepEqual((await u('set_capstone', { status: 'in_progress', book: 'books/My Capstone.abc' })).progress.capstone,
    { status: 'in_progress', book: 'books/My Capstone.abc' });
  assert.equal((await u('nope', {})).ok, false);
  assert.equal((await u('record_ear', 5)).ok, false);
});

test('progress_reset accepts only all, module, lesson and checkpoint ids', async () => {
  const api = createMockApi();
  await step(api, { step: 'm1-l1-s1', passed: true });
  await step(api, { step: 'm1-l2-s1', passed: true });
  await step(api, { step: 'm2-l1-s1', passed: true });
  await api.progress_update('record_checkpoint', { id: 'm1-cp', score: 1, passed: true });
  for (const bad of ['m1-l1-s1', 'm0', 'x', 'm1-', 'M1', 'm100']) assert.equal((await api.progress_reset(bad)).ok, false, bad);
  assert.deepEqual(Object.keys((await api.progress_reset('m1-l1')).progress.lessons).sort(), ['m1-l2', 'm2-l1']);
  const mod = (await api.progress_reset('m1')).progress;
  assert.deepEqual(Object.keys(mod.lessons), ['m2-l1']);
  assert.deepEqual(mod.checkpoints, {});
  assert.deepEqual((await api.progress_reset('all')).progress.lessons, {});
});

test('settings_update validates and clamps like Settings.apply', async () => {
  const api = createMockApi();
  const s = (await api.settings_update({
    theme: 'neon', cursor_type: 'dot', reduced_motion: 'maybe', zoom: 9, tempo: 5, editor_width: 99999.7,
    tap_offset_ms: -900, instrument: 300, loop: 'yes', chords_on: false, workspace_dir: 'C:\\x', bogus: 1,
  })).settings;
  assert.deepEqual([s.theme, s.cursor_type, s.reduced_motion], ['auto', 'dot', 'auto']);
  assert.deepEqual([s.zoom, s.tempo, s.editor_width, s.tap_offset_ms, s.instrument], [1.5, 25, 2000, -500, 127]);
  assert.deepEqual([s.loop, s.chords_on, s.workspace_dir, 'bogus' in s], [false, false, '', false]);
  assert.equal((await api.settings_update({ zoom: 0.12345 })).settings.zoom, 0.8);
  assert.equal((await api.settings_update({ zoom: 1.2345 })).settings.zoom, 1.23);
  assert.equal((await api.settings_update({ instrument: 1.5 })).settings.instrument, 127);
  assert.equal((await api.settings_update({ instrument: -5 })).settings.instrument, -1);
  assert.equal((await api.settings_update([])).ok, false);
  assert.equal((await api.settings_update(null)).ok, false);
});

test('query flags: zoom is clamped, readonly and cancel behave', async () => {
  assert.equal((await createMockApi('?zoom=7').get_state()).settings.zoom, 1.5);
  const ro = createMockApi('?mock=1&readonly=1');
  assert.equal((await ro.get_state()).settings_read_only, true);
  const saved = await ro.settings_update({ theme: 'dark' });
  assert.equal(saved.ok, true);
  assert.equal(saved.settings_saved, false);
  assert.equal((await createMockApi().settings_update({ theme: 'dark' })).settings_saved, true);

  const cancel = createMockApi('?cancel=1');
  for (const res of [await cancel.import_dialog(), await cancel.export_dialog('X:1', 'a'), await cancel.choose_workspace()]) {
    assert.equal(res.ok, false);
    assert.equal(res.cancelled, true);
  }
  assert.equal((await createMockApi().import_dialog()).ok, true);
});

test('workspace ids follow workspace.py', async () => {
  const api = createMockApi();
  for (const id of ['tunes/../x.abc', 'tunes/a/b.abc', 'tunes/x.txt', 'tunes/.abc', 'tunes/CON.abc', 'tunes/con.txt.abc',
    'tunes/LPT1.abc', 'tunes/a:b.abc', 'tunes/a\\b.abc', 'tunes/a?.abc', 'tunes/ x .abc', 'tunes/x .abc', `tunes/${'a'.repeat(81)}.abc`,
    'tunes//x.abc', 'tunes/x.abc/', 'books/x.abc']) {
    assert.equal((await api.tune_save(id, 'X:1\n')).ok, false, id);
  }
  assert.equal((await api.tune_save(`tunes/${'a'.repeat(80)}.abc`, 'X:1\n')).ok, true);
  assert.equal((await api.book_save('books/x.abc', 'X:1\n')).ok, true);
  assert.equal((await api.book_save('tunes/x.abc', 'X:1\n')).ok, false);
});

test('saving to a new id creates the file; reading or deleting a missing one fails', async () => {
  const api = createMockApi();
  assert.equal((await api.tune_read('tunes/new.abc')).error, 'That file does not exist.');
  assert.deepEqual(await api.tune_save('tunes/new.abc', 'X:1\n'), { ok: true, id: 'tunes/new.abc' });
  assert.equal((await api.tune_read('tunes/NEW.abc')).ok, true); // case-insensitive like NTFS
  assert.equal((await api.tune_delete('tunes/missing.abc')).ok, false);
  assert.equal((await api.tune_delete('tunes/new.abc')).ok, true);
  assert.equal((await api.book_append('books/missing.abc', 'K:C\nC\n')).ok, false);
  assert.equal((await api.reveal('tunes/missing.abc')).ok, false);
});

test('suggested names are sanitised and numbered like the real workspace', async () => {
  const api = createMockApi();
  assert.equal((await api.tune_save(null, 'x', '..\\evil/../my:tune?.abc')).id, 'tunes/my_tune_.abc');
  assert.equal((await api.tune_save(null, 'x', 'CON')).id, 'tunes/CON_.abc');
  // The sample workspace already holds tunes/untitled.abc; numbering ignores case like NTFS.
  assert.equal((await api.tune_save(null, 'x', '')).id, 'tunes/Untitled (2).abc');
  assert.equal((await api.tune_save(null, 'x', 'UNTITLED')).id, 'tunes/UNTITLED (3).abc');
  assert.equal((await api.book_create('   ')).id, 'books/Tune Book.abc');
  assert.equal((await api.tune_save(null, 'x', 'a'.repeat(150))).id.length, 'tunes/'.length + 80 + 4);
  assert.equal((await api.tune_save(null, 'x', 'n'.repeat(201))).ok, false);
  assert.equal((await api.book_append('books/sample-book.abc', '  \n')).error, 'There is no tune to add.');
});

test('reset all clears every progress section; a module reset keeps other modules and the personal choices', async () => {
  const api = createMockApi();
  const seed = async () => {
    for (const s of ['m1-l1-s1', 'm1-cp-s1', 'm2-l1-s1', 'm10-l1-s1']) await api.progress_update('record_step', { step: s, passed: true });
    await api.progress_update('record_checkpoint', { id: 'm1-cp', score: 0.9, passed: true });
    await api.progress_update('record_checkpoint', { id: 'm2-cp', score: 0.5, passed: false });
    await api.progress_update('set_personalization', { style: 'folk', instrument: 40 });
    await api.progress_update('record_ear', { kind: 'interval', asked: 4, correct: 3 });
    await api.progress_update('set_capstone', { status: 'in_progress' });
  };
  await seed();
  const mod = (await api.progress_reset('m1')).progress;
  assert.deepEqual(Object.keys(mod.lessons).sort(), ['m10-l1', 'm2-l1'], 'm1 goes, m10 is not mistaken for m1');
  assert.deepEqual(Object.keys(mod.checkpoints), ['m2-cp']);
  assert.deepEqual([mod.personalization.style, mod.ear.interval.asked, mod.capstone.status], ['folk', 4, 'in_progress']);
  const all = (await api.progress_reset('all')).progress;
  assert.deepEqual([all.lessons, all.checkpoints, all.personalization, all.ear, all.capstone], [{}, {}, {}, {}, {}]);
  assert.equal(all.schema_version, 1);
  await seed();
  assert.deepEqual(Object.keys((await api.progress_reset('m1-cp')).progress.checkpoints), ['m2-cp']);
  assert.equal((await api.get_state()).progress.lessons['m1-cp'], undefined);
});

test('flags: readonly refuses every progress write, progressfail fails them, notice starts with a notice that dismisses', async () => {
  const ro = createMockApi('?readonly=1');
  assert.equal((await ro.get_state()).progress.read_only, true);
  for (const res of [await ro.progress_update('record_step', { step: 'm1-l1-s1', passed: true }), await ro.progress_reset('all')]) {
    assert.equal(res.ok, false);
    assert.match(res.error, /newer version/);
  }
  assert.equal((await ro.progress_update('record_step', { step: 'bad', passed: true })).ok, false);
  const fail = createMockApi('?progressfail=1');
  assert.equal((await fail.progress_update('record_step', { step: 'm1-l1-s1', passed: true })).ok, false);
  assert.deepEqual((await fail.get_state()).progress.lessons, {});

  const n = createMockApi('?notice=1');
  assert.ok((await n.get_state()).progress.notice);
  assert.equal((await n.progress_dismiss_notice()).progress.notice, '');
  assert.equal((await n.get_state()).progress.notice, '');
});

test('choose_workspace changes the folder shown in settings', async () => {
  const api = createMockApi();
  assert.equal((await api.get_state()).settings.workspace_dir, '');
  const res = await api.choose_workspace();
  assert.equal(res.ok, true);
  assert.match(res.settings.workspace_dir, /Music ABC/);
  assert.equal((await api.settings_update({ workspace_dir: 'C:/other' })).settings.workspace_dir, res.settings.workspace_dir);
});

test('query flag preview=1 reports preview in get_state', async () => {
  assert.equal((await createMockApi('?mock=1&preview=1').get_state()).preview, true);
  assert.equal((await createMockApi('?mock=1').get_state()).preview, false);
});
