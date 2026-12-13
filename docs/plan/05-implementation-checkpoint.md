# Implementation Checkpoint

For: the next orchestrating implementation session. Read [`04-implementation-handoff.md`](04-implementation-handoff.md) first (process), then this file (where things stand). Last updated 2026-12-13 (session 8).

## 1. Status

| Task | State | PR |
|---|---|---|
| 1 RepoScaffoldingAndCi | merged | #2 |
| 2 VendoredAbcjsAndInstruments | merged | #3 |
| 3 PythonPathsSettingsFileio | merged | #4 |
| 4 PythonSoundbankAndServer | merged | #5 |
| 5 PythonWorkspaceStore | merged | #6 |
| 6 PythonProgressStore | merged | #7 |
| 7 PythonApiBridge | merged | #8 |
| 8 PythonAppWindowAndLauncher | merged | #10 |
| 9 FractionAndPrescan | merged | #11 |
| 10 NoteModelAndAbcEngine | merged | #13 |
| 11 CompareAndCoreChecks | merged | #14 |
| 18 FrontendShellFoundation | merged | #12 |
| 12 ExtendedChecks | merged | #16 |
| 13 BookOperationsAndBookChecks | merged | #18 |
| 19 EditorAndNotationFactories | merged | #19 |
| 20 PlayerFactoryAudioManagerSnippet | merged | #20 |
| 14 RubricFeedbackAndMessages | merged | #21 |
| 21 WorkbenchComponent | merged | #22 |
| 15 ProgressRulesAndSpec | merged | #23 |
| 16 ContentCompiler | merged | #25 |
| 22 LessonRuntimeAndExerciseEngine | merged | #26 |
| 17 ContentLint | merged | #27 |
| docs: session 4 checkpoint | merged | #28, #29 |
| 23 ProgressWiringHomeAndSettings | merged | #31 |
| 24 ExerciseTypesChoiceGroup | merged | #30 |
| 25 ExerciseTypesEditingGroup | merged | #32 |
| 26 SandboxAndTuneLibrary | merged | #35 |
| 31 PromptScoreAndPromptExercise | merged | #36 |
| 40 PromptWorkshopTool | merged | #37 |
| docs: optional Claude assistant (task 46) | merged | #38 |
| docs: Claude assistant required | merged | #39 |
| 32 TunebookManagerAndBookExercise | merged | #40 |
| 27 FirstVerticalSliceModule1 | merged | #41 |
| 46 ClaudeAssistant | merged | #42 |
| docs: session 5 checkpoint | merged | #43 |
| 29 RhythmExercise | merged | #44 |
| 30 StaffExercise | merged | #45 |
| 28 BuildAndEarExercises | merged | #46 |
| docs: session 6 checkpoint, owner checks of 28 to 30 | merged | #47, #48 |
| docs: session 6 end state | merged | #49 |
| 33 ContentModule2Pitch | merged | #50 |
| docs: session 7 progress and markers | merged | #51, #56, #57 |
| 34 ContentModule3Rhythm | merged | #52 |
| 35 ContentModule4KeysScales | merged | #53 |
| 36 ContentModule5IntervalsChords | merged | #54 |
| 37 ContentModule6ShapingMelody | merged | #55 |
| 38 ContentModule7VoicesInstruments | merged | #58 |
| docs: tasks 34 to 38 | merged | #59 |
| app: `--preview` mode for owner checks | merged | #60 |
| docs: tasks 36 and 38 done, `--preview` owner checks | merged | #61 |
| 39 ContentModule8TuneBooks | merged | #62 |
| docs: task 39 markers | merged | #63, #64, #65, #66 |
| 41 ContentModule9WritingWithAi | merged | #67 |
| docs: task 41 done | merged | #70 |
| 42 CapstoneModule10 | merged | #69 |
| docs: task 42 markers and owner check | merged | #71, #72 |
| 43 AccessibilityAndThemePolish | merged | #73 |
| docs: task 43 markers, owner check, session 8 notes | merged | #74 |
| 44 PackagingSoundbankInstaller | merged | #75 |
| docs: task 44 markers and installer check | merged | #76 |
| task 43 feedback: Gratiosoft brand theme and font | merged | #77 |
| task 43 feedback: design critique fixes (hierarchy, notices, home cards, tints) | merged | #78 |
| fix: no "Show ABC text" toggle next to an editor | merged | #79 |
| docs: checkpoint after the theme and design follow-ups | merged | #80 |
| 45 ReleaseDocsAndReadme | merged | #81 |
| docs: task 45 done | merged | #82 |
| docs: tasks 43 and 44 done | merged | #83 |
| fix: home card text inside its card | merged | #84 |
| fix: no outer page scroll bar | merged | #85 |
| **release v0.1.0** (tag on `2530992`) | published by the owner | |

Manual checks:
- **Session 3:** the user confirmed tasks 8 and 18 (window and shell) and the task 20/21 listening check on `#/dev/workbench` with the sound bank (all fine).
- **Session 5:** the owner confirmed task 26 (all 7 sandbox checks) and task 46 (all 9 real-key checks). The owner approved tasks 27, 32 and 40 and completed module 1 in the real app.
- **Session 6:** the owner confirmed all the manual checks of tasks 28, 29 and 30 (all OK). They were run on a check course where each test lesson is its own module (see section 4, "Owner checks").
- **Session 7:** the owner asked to merge task 33 once it was reviewed and CI was green, so it merged before the manual run-through. The app was launched for the check on the real course with a scratch data folder. The owner went through Module 1 and steps 1 to 4 of lesson 2.1, closed the window, and said to move on. The owner then waived the rest of the run-through, provided no errors were found. The orchestrator re-read every Module 2 lesson and the checkpoint (pitches, octave marks, staff positions in both clefs, ledger lines, half and whole steps, bar totals, the checkpoint solutions), found no errors, and marked task 33 done.
- **Session 7, tasks 34 to 38:** the owner asked for each PR to merge once reviewed and CI is green, so they merged before their manual checks. The owner then waived the module run-throughs for tasks 34, 35 and 37, provided an error read found no errors. Three fresh read-only agents checked Modules 3, 4 and 6 (every ABC block, theory statement, answer and audioAlt, with the real graders) and found none, so those tasks are ✅. Tasks 36 and 38 needed a real listen. The owner ran `uv run music-abc --preview` (PR #60) and confirmed all three: 5.4 chords off then on and toggled, 7.1 muting each voice, and 7.3 changing voice 2 from flute (73) to acoustic bass (32). Tasks 36 and 38 are ✅.
- **Session 7, task 39:** merged once reviewed and CI was green (PR #62). The owner ran `uv run music-abc --preview`, saved the 1.3 tune with **Save to My Tune Book**, then in 8.1 step 1 merged My Tune Book and pressed Check: both tunes Fine, numbered 1 and 2. Task 39 is ✅.
- **Session 8, task 41:** the owner completed the Module 9 offline run-through with `uv run music-abc --preview` (section 2, item 3 of session 7) and reported that everything worked. Task 41 is ✅.
- **Session 8, task 42:** merged once reviewed and CI was green (PR #69, merged on the owner's request). The owner ran the capstone check in `uv run music-abc --preview` (section 2, item 3: plan, build, export, self-review, the outcome summary) and reported it OK. Task 42 is ✅.
- **Session 8, task 44:** the owner ran the installer check (install, Start menu, audio, progress kept after restart, Import, single instance, no `.abc` association, Send to Claude with a real key, uninstall keeps data) and reported it OK. Task 44 is ✅.
- **Session 8, task 43:** the owner ran the keyboard-only and NVDA check (item 3) on the merged theme and design changes and reported it OK. Task 43 is ✅. All 46 tasks are done.

## 2. Resume here

1. **State of `main`** (`806c9d4`, after PR #81, task 45; all 46 tasks merged): the suites pass. Python has 282 tests (1 skipped off Windows), `npm test` 1214, the contrast tool 114 pairs, content lint 83 files, and the build gives 10 modules and 51 lessons (Modules 1 to 10 written). Tasks 1 to 42 and 46 are done (tasks 41 and 42 confirmed by the owner in session 8). Task 43 is ✅: the owner ran the keyboard-only and NVDA check in session 8 and reported it OK. Task 44 is ✅: the owner ran the installer check (item 3) in session 8 and reported it OK. Task 45 is ✅: merged; every README command was run in a clean `git archive` copy, 36 relative links resolve, CI green.
2. **Next:**
   - **Released:** v0.1.0 is published (GitHub release with `MusicABC-Setup-0.1.0.exe`, SHA-256 `d585deb2...7601fbc`), built from `2530992` after PRs #84 (home card overflow) and #85 (outer scroll bar). The tag was moved twice before publishing, while the release was still a draft; after publishing, never move a tag: bump the version instead (`docs/RELEASING.md`).
   - **For the next release (owner notes):**
     - Staff "name" steps (e.g. 2.1 step 4, `ex-staff-names` in `exercises/types/staff.js` ~line 182): no space between the "Note 1" label and its select. The label text ends with a space, but `.ex-opt label` is `display: inline-flex` (`app.css` ~line 241), which drops it. Fix with a gap on the row (e.g. `.ex-staff-names .ex-opt { display: flex; align-items: center; gap: 8px; }`) and line the selects up (a fixed label width or a two-column grid). Check other `label` + control rows that rely on a trailing space (build, ear and settings rows) for the same problem.
   - Task 45 follow-ups (in PR #81): re-check `THIRD-PARTY-NOTICES.md` after any dependency bump (it follows the current `dist` inventory); Rust crate notices in `jiter` and `pydantic-core` are covered by their shipped license files; the README has no screenshots.
   - **Theme as built (owner feedback on task 43, PRs #77 to #79):**
     - Tokens: `--accent-fill #d63a00` with white `--on-accent` (4.70:1) for primary buttons, the skip link, checkbox ticks and `::selection`; `--brand` `#f55322` light / `#ff5722` dark only for graphics with no text (icon, active-tab underline, progress rings); `--accent` `#cf3200` light / `#ffbf9c` dark for links and text; `--focus` `#5b1ee1` / `#b69cff`; danger `#8f0e2c` / `#fb6f8a`.
     - Tint: the "warm-bar" variant (warm `--bar`, lightly tinted `--surface`/`--surface-2`); the subtle, medium and neutral variants are in the header comment of `tokens.css`.
     - Plus Jakarta Sans (variable woff2, 60 KB) in `assets/fonts/`; the shell waits for it (at most 1.5 s) before `router.start()`, and abcjs titles and annotations use it (`scoreFormat()`). The content URL scan skips only `fonts/OFL.txt`.
     - Checkboxes and radios are drawn by the app (`appearance: none`, native in forced colours), with a faded disabled state.
     - One primary per view: the step runner owns it (Check while open, Next step when terminal); widget buttons pass `primary: false`; the lesson-complete link is primary only on the last step. `tests/js/step-primary.test.js` counts them.
     - Home cards: Start / Continue / Review (`cardTarget()` in `home-model.js`). No-sound notices are info lines. App-focused headings (`tabindex="-1"`) show no outline.
     - A workbench shows "Show ABC text" only when its editor is hidden (`textToggle: opts.showEditor === false`).
   - Theme follow-ups: a hanging font file blanks the window for up to 1.5 s and the score then uses the fallback face; light danger vs text under protan simulation is 1.19 (danger always has words or an icon); at 640x420 with UI scale 1.5 the top bar fills most of the window (pre-existing).
   - **Decided by the owner (session 8):** the installer publisher stays `geocarlos` for now (`AppPublisher` in `installer/MusicABC.iss`, `CompanyName` in `installer/version_info.txt`).
   - Separate bug (suggested as its own session): on a completed step, ticking a wrong option keeps the old pass message on screen (pre-existing; `step-runner.js` and the choice widgets).
   - Task 44 follow-ups (in PR #75): one-file bank probe; `--only` validated after the heavy imports; `setuptools`/`bottle`/`pythonnet` in the PYZ; numpy assertion skips if already imported; spec test is text only.
   - Task 43 follow-ups (in PR #73): zoom writes not debounced and announced at the limit; the static scan counts `title` as a name and does not scan result-state DOM; the shortcuts-panel `max-width` reset is not asserted; piano colours are fixed hex values; `listen` audioAlt collapsed when sound works; untranslated abcjs mode names in the aria summary; screen-reader-only instrument hint; rhythm announces every tap.
   - Task 42 follow-ups (in PR #69): no leave guard on lesson steps (the unsaved flag drives only the window-close prompt); a skipped or helped build step is not auto-saved; Tune B voices must be `V:1` and `V:2`; empty chord symbols, one-note slurs and a lone `|:` pass the older checks.
   - Session 7 ran tasks 33 to 41 one at a time, each started by the owner. Each content task: implementer, fresh reviewer, fix round, PR, merge once reviewed and CI is green (owner instruction, session 7), then update the markers at once (see section 4).
   - The content tasks run in sequence, so there is little to parallelise until task 43. A small code follow-up can run beside a content task: wiring the staff input into `build` (`input: staff`, see section 3, session 6).
   - **Task 46 is done.** Module 9 (task 41) is written around "Send to Claude". The plan docs (#39) describe the required assistant.
3. **Task 44 owner check (done, session 8):** the installer. Build it (or use the one already built from the merged code) with `powershell -NoProfile -ExecutionPolicy Bypass -File build.ps1` at the repo root on `main` (bank present, so no render; about 2 minutes); output `dist\installer\MusicABC-Setup-0.1.0.exe`.
   1. Run the installer, accept UAC, finish with "Launch Music ABC" ticked. `C:\Program Files\Music ABC` holds `MusicABC.exe`, `LICENSE.txt` and `GeneralUser-GS-LICENSE.txt`.
   2. Close the app; start it from the Start menu ("Music ABC"). The window shows the orange note icon.
   3. Open a lesson with a Play button (for example 1.1 Play example) and hear it.
   4. Advance one step, close the app, start it again: the progress is kept.
   5. Sandbox or Tune Books: Import..., pick any `.abc` file: it appears.
   6. With the app open, start it again from the Start menu: "Music ABC is already running." and no second window.
   7. Right-click an `.abc` file, Open with: Music ABC is not registered for `.abc`.
   8. Settings: paste your API key and save; in a lesson prompt step (for example 9.2 step 1) type a prompt, accept the notice, Send to Claude: an answer appears.
   9. Uninstall (Settings > Apps > Installed apps > Music ABC): `C:\Program Files\Music ABC` is gone; `Documents\Music ABC`, `%APPDATA%\MusicABC` and `%LOCALAPPDATA%\MusicABC` remain.
   Report pass or fail per item.
   **Task 43 owner check (done, session 8; covered the merged theme and design changes, in light and dark):** keyboard only, in the real window, then NVDA spot checks (the full lists are in `tools/smoke.md`). Close any open preview window, run `uv run music-abc --preview` on `main`.
   1. Press Tab from the top: Skip link, top bar, page, with a visible focus ring. Press `?`: the Keyboard shortcuts list opens, focus on Close; press `?` or Escape: it closes and focus returns. Press `Ctrl +`, `Ctrl -`, `Ctrl 0`: the size changes in 10% steps and resets. Close and reopen: the size is kept.
   2. Lesson 1.1, step 1 (listen): Tab to the checkboxes, Space on "A steady pulse" and "A melody that moves up and down", Ctrl+Enter, Alt+N. Step 2 (qc): arrow Down to a choice, Ctrl+Enter.
   3. Lesson 1.2, step 1 (match): Enter on a line, Tab to its target, Enter; a wrong pairing shows a cross plus words; Ctrl+Enter when all are placed. Step 2 (fill): type `4` in the meter blank, Tab, type `C`, Ctrl+Enter. Step 3 (fix): in the editor, end of the `L:` line, Enter, type `K:C`, Ctrl+Enter. Press `?` in the editor: it types `?` and opens nothing.
   4. Lesson 1.3, step 1 (write): Ctrl+End in the editor, type four bars ending `|]`, Ctrl+Enter. Typing in a header line is refused with a message.
   5. Lesson 6.5, step 1 (order): Tab to an item, Space to pick up, Up/Down, Space to drop; Escape cancels. The greyed Move buttons at the list ends are skipped by Tab.
   6. Lesson 9.2, step 1 (prompt): type a prompt, Ctrl+Enter; checklist rows say present or missing in words. Show solution (Enter twice) finishes it.
   7. Lesson 8.1, step 1 (book): Tab to Edit file text, Enter, Ctrl+End, Enter twice, type a second tune (`X:2`, `T:`, `M:`, `L:`, `K:G`, `G A B c | d4 |]`), Ctrl+Enter.
   8. Lesson 2.4, step 1 (ear): Show the notes, choose the interval, Tab to Answer, Enter, Enter on Next round; after four rounds Ctrl+Enter. Step 2 (build): Tab to the piano, arrows and Enter/Space to pick notes, Ctrl+Enter.
   9. Lesson 3.1, step 1 (rhythm): Tab to the Tap pad, Space once per beat, eight times, Ctrl+Enter; or open "Cannot tap? Choose the pattern instead", Down to a pattern, Ctrl+Enter.
   10. Lesson 2.1, step 2 (staff): finish step 1 first; Tab to "Staff input, treble clef", arrows Up/Down move the cursor, Enter places a note; place E, G, B; Ctrl+Enter.
   11. Ctrl+/ in a lesson: the cheat sheet opens. Pick the Module 4, 5, 8 and 9 sheets: no horizontal scroll bar, nothing clipped, tables readable. Repeat at 150% zoom. Ctrl+/ or Escape closes it.
   12. Settings: Reduced motion On, play a long tune: the cursor does not scroll smoothly, the tap pad does not flash. Theme Dark, then Light: text and focus stay clearly visible (also on the piano keys).
   13. NVDA on: landmarks with `D`; options and the score summary are read; results are spoken once; match and order announce pick-up and drop; the staff announces the cursor; the `?` and Ctrl+/ dialogs read their titles.
   Report pass or fail per item.
   **Task 42 owner check (done, session 8):** build and export a capstone book. Close any open preview window, then run `uv run music-abc --preview` (Module 10 is unlocked there; checked with `evaluateProgress(..., {unlockAll: true})`).
   1. Open Module 10, lesson **Plan your mini tune book**. Step 1: choose the plan whose tunes differ in at least two of key, meter, tempo and mood; Check.
   2. Step 2: type a prompt for Tune C, or press Show solution; Check (or continue after the solution).
   3. Step 3 (plan): either edit the book in **Edit file text** as the prompt says, or press **Show solution**, copy the shown text, press **Try again**, **Edit file text**, select all, paste. Press **Back to the tune list**, then **Check**. A pass says the book was saved as My Capstone in Tune Books.
   4. Open **Build, polish and ship**. Step 1 should say "Continuing from your saved book My Capstone in Tune Books".
   5. Write tunes A, B and C (or use Show solution, copy, Try again, paste, as in 3). **Back to the tune list**, **Check**: every required item passes and the status says the book was saved.
   6. **Preview** a tune from the list and play it.
   7. Press **Export file...**, choose a folder, save. The status says "Exported as <name>". If you have another ABC tool (or wildcat), open the file there.
   8. Step 2: tick all five self-review boxes, Check. Step 3: pick a reflection answer. The lesson completes.
   9. Home, **What you can do**: open O3 to O6. Module 10 steps passed without help are listed as evidence, and their links open those steps; steps finished with Show solution or Skip are counted separately ("finished with the solution or a skip"). In **Tune Books**, My Capstone exists.
   Module 9 (task 41, done): complete Module 9 offline with the provided samples. Close any open preview window, run `uv run music-abc --preview`. If Send to Claude is enabled (a key in preview Settings, `ANTHROPIC_API_KEY`, or a CLI profile), do not press it; every step works either way.
   1. Lesson 9.1: in steps 1 to 3 delete the extra `e` in bar 3, the two `!...!` decorations, and one of the two `K:D` lines, pressing Check each time. Step 4: choose the first and third options. Step 5: play the clip and choose "Hanging".
   2. Lesson 9.2: type a prompt (or Show solution), press Check; do the match and order steps.
   3. Lesson 9.3: step 1 delete the fence lines and the two chatter lines; step 2 delete the `d` in bar 2 and add `G` at the end of bar 3; do the match step; step 4 (Lantern Walk preloaded) write a repair prompt (or Show solution), Check.
   4. Lesson 9.4: three follow-ups (or Show solution each); the tune is Kite Hill. In the live step change bar 4 to `c B A G`, Play, Check, see "What you changed". Answer the qc.
   5. Lesson 9.5: answer the qc; write the book prompt (or Show solution). Book step: Edit file text, delete the `e` in bar 3 of River Steps, add a blank line before Hill Song, add `C:Anonymous` and `R:ballad` to Hill Song, press Back to the tune list, then Renumber X:, then Check. Answer the final qc.
   6. Checkpoint 9: the provided two-voice answer is preloaded with no problems; type a prompt covering at least 7 of the 9 items (or Show solution), Check: it passes.
   These optional owner checks are still open:
   - **Session 4 list:** lesson runtime, progress and settings, choice and editing widgets (screen reader, contrast, narrow layout, real audio).
   - **Prompt widget and workshop:** the wording.
   - **Task 32:** mouse and keyboard reorder and renumber in the real app (approved without a recorded run).
   - **"Send to Claude"** from a Module 9 lesson step with a real key (Module 9 now exists).
   - Before asking the owner for any of these, prepare them as described in section 4, "Owner checks".
4. **Decided by the owner:**
   - **Session 4:** checkpoint steps keep hints, Show solution and Skip.
   - **Session 5:**
     - The Claude assistant is **required** (no toggle; see section 3).
     - The model is `claude-opus-5-5` for now, Claude only; other providers may come later.
     - "Include the tune" defaults to off in repair and on in follow-up (orchestrator default, not questioned by the owner).
5. **Still open for the owner** (from session 4, unchanged): a checkpoint step finished with help earns 0 points (stored `helped` is sticky); retaking a checkpoint means "Try again" on every step.
6. **Trying lessons with fixture content:**
   - **Courses:**
     - `tests/js/fixtures/content` (the 15 plan snippets in `m2-l3`);
     - `content-choice` (qc, listen, match, order) and `content-edit` (live, fill, fix, write);
     - `content-prompt` (prompt write, repair, followup, paste) and `content-book` (book step);
     - `content-ear` (build, and all six ear kinds), `content-rhythm` (rhythm with `pattern` and `abc`) and `content-staff` (place, name, fallback, bass clef, `K:D`, `targetAbc`, rhythm).
   - **Build** one with `node tools/content-build.mjs --src tests/js/fixtures/<course>`, then run `npm run content:build` to restore the real content. The real `content/` now has module 1, so the default build is no longer empty.
   - **Mock flags:**
     - `?mock=1`, `?readonly=1`, `?cancel=1`, `?progressfail=1`, `?notice=1`;
     - `?backupfail=1`, `?bookwritefail=1` (task 32);
     - `?ai=1`, `?aifail=<kind>`, `?aidelay=<ms>` (task 46).
   - **Owner checks in the real window:** the owner runs `uv run music-abc --preview` (or plain `uv run music-abc`) from the main checkout on `main`, with numbered steps. See section 4, "Owner checks". The old orchestrator-side launcher with `MUSICABC_SOUNDBANK` and a scratch data folder is retired.
   - **Close the window before deleting a worktree** it runs from. Deleting a worktree under a running app removed its `.venv` and crashed pythonnet on shutdown (exit 82); harmless but confusing.

## 3. Facts later tasks must know (from reviews)

**Python API as built (tasks 3 to 7)**
- `Api(settings, progress, workspace, dialogs, window_ops=None, *, reveal=None, log_dir=None, assets_dir=None, soundbank_dir=None, workspace_factory=Workspace)`.
- `Dialogs` dataclass: `open_file()`, `save_file(suggested_name)`, `choose_folder()`, each returning `str | None`. Task 8 must build it from pywebview dialogs, pass the `reveal` callable, and call `Api._close()` on shutdown (releases the rotating log).
- Public bridge methods = app plan 3.2 table **plus `progress_dismiss_notice()`** (the plan table should gain it). A test asserts `dir(Api)` equals this list.
- Results: `{ok: true, ...}` or `{ok: false, error}`; cancelled dialogs return `{ok: false, cancelled: true}`. `settings_update` / `choose_workspace` include `settings_saved: bool` (`Settings.save()` now returns `bool`). `settings_update` ignores `workspace_dir`; only `choose_workspace` changes it.
- `get_state()` → `{ok, version, settings, settings_read_only, progress, workspace: {tunes, books}, offline_sound, content_hash, preview}` (`content_hash` = sha256 of `assets/content/manifest.json` or `null`).
- Workspace ids are strictly `tunes/<name>.abc` / `books/<name>.abc`; `tune_*` accept only `tunes/`, `book_*` only `books/`.
- Progress store: ops `record_step {step, passed, helped?, content_version?}`, `record_checkpoint {id, score 0..1, passed, checks?, content_version?}`, `set_personalization {style?, instrument?}`, `set_lesson_status {lesson, status}`, `record_ear {kind, asked, correct}`, `set_capstone {status, book?}`; `reset("all" | "m3" | "m3-l2" | "m3-cp")`. Ids are ASCII and numbered from 1 (`m0`, `m03` rejected). Snapshot = full document + `notice` + `read_only`; the notice persists until `progress_dismiss_notice`. A newer-schema snapshot may lack keys: task 23 JS must tolerate that. `unavailable` (file locked) is not in the snapshot yet; it shows only through the notice and write errors.
- `fileio.replace_with_retry(src, dst)` is the shared retried replace.

**Shell and validators as built (tasks 8 to 11, 18)**
- Task 8: pure GUI-free helpers live in `appcore.py`, and only `app.py` imports `webview`. The navigation guard hooks WebView2 `NavigationStarting`. The close prompt is driven by the bridge method `set_unsaved(bool)` (from task 40; it was `sandbox_set_dirty` in task 26) through the shell's shared unsaved flag.
- Task 18: the public API method list lives in `tests/js/fixtures/api-methods.json`. Both `tests/test_api.py` and the JS mock test assert against that file, so a new bridge method means updating it. `bridge-mock.js` mirrors the validation in `progress.py`, `Settings.apply` and `workspace.py`. URL flags: `?mock=1`, `?readonly=1`, `?cancel=1`. The lesson route is `#/lesson/<id>/<step>`.
- Task 9: `prescan(text)` returns `{issues, tunes, header}`. `VOICE_NOT_DECLARED` is a warning, so lint and exercises must fail only on errors.
- Task 10:
  - abcjs quirks: it exposes only warning strings (no `warningObjects`); `duration` excludes the tuplet factor; `startChar` is unreliable with CRLF and with a file header.
  - The model parses one tune at a time. Bars carry `meter`, `beats`, `key` and `kind`. `Z<n>` expands to n bars.
  - Size guards: `MAX_TUNE_CHARS` (1 MiB) and `MAX_VOICE_SWITCHES` (1500) mark a tune `tooLarge`.
- Task 11: `createEngine(abcjs, {strings})`.
  - Results are `{name, pass, issues, message}`; issues carry `messageKey`, `params` and `location`.
  - Bar lengths count the meter's denominator note. Bar positions are physical, so a pickup is bar 1, while `bars.count` counts musically.
  - No vacuous passes: each check declares a `requiresMusic` flag in the registry.
- Task 12:
  - abcjs rewrites `b`/`#` in chord text to `♭`/`♯`; `build.parseChordSymbol` normalises them.
  - abcjs silently drops `!staccato!`, so content must write `.C`.
  - `midi.programs.inBank` needs `createEngine(abcjs, {settings: {instruments}})`; `tempo.faster` and `source.changed` need `settings.original` or an `original` arg (tasks 17 and 22).
  - `has.decoration`'s argument is `decoration`, not the `name` written in plan 5.4.

**Session 3 (tasks 13, 14, 19 to 21)**
- **abcjs `%%MIDI program` per voice (pinned by golden tests in `player-options.test.js`):**
  - **Header** placement is global: a `%%MIDI program` before `K:` makes the last one win for every voice, and it overrides the player's `defaultProgram`.
  - **Per-voice** programs work only when each `V:n` is repeated as a plain line in the **body**, followed by `%%MIDI program N`.
  - **Not supported:** the bracket forms (`[V:1]` plus a program line, or `[V:1]%%MIDI program`) and a `program=` attribute on `V:`.
  - A voice with no program of its own gets `defaultProgram`.

  All content (especially Module 7) must use the body pattern. Task 17's lint should flag a header `%%MIDI program` in a multi-voice tune.
- **Task 13** (`validators/book.js`, `checks/book.js`):
  - `parseBook`/`joinBook` round-trips any text byte for byte.
  - Operations keep the header, the EOL style and tune bodies unchanged. `mergeBooks` converts later books to the first book's EOL.
  - Stray comment blocks that sit between two blank lines are dropped by split, delete, normalise and merge.
  - Spec shapes:
    - `book.sorted.by` is a list;
    - `book.preserved.originals` takes book texts;
    - `book.required.fields` takes letters like `R|G`;
    - `book.indexMatches` reads a `% INDEX` block, which `writeIndex` produces.
  - `engine.analyze()` ctx now carries `abcjs`.
  - Task 32 should call `renumber` after merge or duplicate, warn about header scope and EOL on merge, and take a `.abc.bak` backup.
- **Task 14** (`rubric.js`, `feedback.js`):
  - **Rubric pass rule:** with no `passAt`, every non-stretch item must pass (stricter than the plan's literal "100% of required"). With `passAt`, `required:true` items gate and the weighted ratio must reach `passAt`; checkpoints use `0.7`. `stretch:true` or `required:false` items are bonus only, and an empty or all-stretch rubric never passes. `percent` is floored to one decimal.
  - **Show solution (decided, following plan 4.5 literally):** `solutionState(n)` → `{offered (from 3 failed checks), requestable: true}`. Any reveal before a pass makes that pass `completed_with_help`, and skip needs 3 failed checks.
  - **i18n:** `t()` throws on a missing key under `node --test` (`NODE_TEST_CONTEXT`/`NODE_ENV=test`, `setStrict`) and returns the key in the browser. The key-coverage test in `i18n.test.js` scans the registry, the prescan, compare and feedback codes, and key literals under `validators/**`.
  - **For tasks 22 and 25:** a `failMessage` replaces the check message, so render `details`/`issues` locations too. The `fix` pass rule (all defects fixed, plus `parse.noWarnings`, plus no new defect) must be combined by the caller.
- **Task 19:**
  - `createEditor` and `createNotation` are factories. `notation.render(text)` returns `{visualObj, warnings, lineOffset}`; pass these to `editor.setWarnings`. Editing clears markers.
  - In the editor, Esc then Tab, or Ctrl+M, makes Tab move focus (WCAG 2.1.2).
  - `core/abcjs-loader.js` (`loadAbcjs()`) loads the vendored bundle on demand.
  - Fixed in `abc-engine.js`: warnings for tunes after the first were numbered as tune 0.
- **Task 20:**
  - `createPlayer({abcjs, audioAvailable})` with `configure({warp, loop, chordsOff, voicesOff, defaultProgram})`.
  - The shared `audioManager` makes one playback at a time. `playSnippet` returns `{stop}` and calls `onEnd` exactly once.
  - Loads are token-cancelled. Async continuations must compare against the current load before writing state; reviews caught two stale-write bugs here.
  - Real `CreateSynth` cannot run in Node, so the transport tests use a fake synth.
- **Task 21:**
  - `createWorkbench(root, opts)`: voice mute buttons map to the model's `trackIndex`, mute state is kept per `V:` id, and the last audible voice cannot be muted.
  - Shortcuts are scoped to the workbench root and call `stopPropagation`. Lesson and exercise workbenches **must** pass `ctrlEnterPlays: false`, or the shell's Ctrl+Enter "check" shortcut never fires.
  - Pass `audioAvailable` from `offline_sound`, otherwise each workbench probes the bank itself.
  - Only the first tune of a multi-tune text renders and plays.
  - The mock-gated `#/dev/workbench` demo stays until task 26, which removes it (noted in the task plan).
- **Task 15** (`progress-rules.js`, `spec.js`):
  - **Decision: checkpoints gate completion, not unlocking.** Modules 1 to 3 unlock in order on their *blocking lessons* alone, and Modules 4+ open once those lessons are done. A failed or untaken checkpoint locks nothing. `cleared` (ring/badge) needs the checkpoint at 70% or more, and `next` suggests it.
    - Known behaviour: content that adds a required lesson to an already-cleared Module 1 to 3 relocks later modules that have no progress yet.
  - `checkpointScore` floors the ratio to 4 decimals and computes `passed` from it. Record exactly that ratio with `record_checkpoint`, so the store's `round(x,4)` is a no-op (verified across 3,007 cases).
  - `evaluateProgress(manifest, snapshot)` returns `{modules (unlocked, cleared, lockedBy, requiredDone/Total), lessons, reviewQueue, next, unknown, problems}`. The manifest shape task 16 must emit is documented in the `progress-rules.js` header.
  - `validateCourse(lessons, {instruments, tokenDefaults, promptItems, outputSamples, tunebooks, glossary})`. It throws a `TypeError` unless `instruments` is a non-empty list with programs. Each problem is `{severity, code, file, lesson, step, field, message}`.
    - Tokens are allowed only in `prompt`/`task` of prompt and optional steps. Text blocks go through `validateProse(text, {allowTokens})`, which is true only for prompt-type and optional lessons.
    - **Decision:** a `fill` blank with `choices` needs `accept` (a non-empty subset of `choices`).
    - Defects use `check: {name, ...args}`.
  - The spec does no ABC inspection. Task 17 owns: `expect` exact matching, solutions pass and starts fail, `fill` substitution, the header `%%MIDI program` warning, and the content rules (`optional` only for 4.5 and 7.5, objectives present, cross-module prereqs).

**Session 4 (tasks 15 to 17, 22)**
- **Task 16** (`tools/lib/compile.mjs`, `tools/content-build.mjs`; the formats are documented in the `compile.mjs` header):
  - **Source formats:**
    - `course.yml` is `{title?, tokens: {style: {default}, instrument: {default}}, modules: [{id, title, color?, icon?, estimatedMinutes?}]}`. Module folders match by number (`m02-pitch` is `m2`).
    - `glossary.yml` is a list of `{id, term, definition}`.
    - `prompt-checklist.yml` is `{items: [...]}`.
  - **Outputs:**
    - `manifest.json` holds `{schema, contentVersion, title, tokens, modules, glossary}`.
    - `lessons/<id>.json` has blocks `text {html, keyPoint?}`, `example {abc}` and `exercise {spec, promptHtml?}`.
    - Also `glossary.json`, `prompt-checklist.json`, `cheatsheets/*.html`, `samples/*.json` and `tunebooks/*.abc`.
  - **Plain-text contract:** every string except `blocks[].html`, `promptHtml` and the cheat sheets is plain text and must be set with `textContent`. The build rejects raw HTML in those fields.
  - **Rejected by the build:**
    - raw HTML in Markdown;
    - images;
    - links that are not `#/...`;
    - YAML aliases, custom tags and duplicate keys.
  - **Writes are atomic:** the build stages into `<out>.tmp-<pid>`, then swaps it in. It refuses when `--out` overlaps `--src` or holds files it did not write. An explicit `--src` that is missing is an error; only the default `content/` may be absent.
  - **Output names:** file stems must match `[a-z0-9][a-z0-9-]*`, with Windows reserved names rejected.
- **Task 17** (`tools/lib/lint.mjs`, `run-lint.mjs`, `load-abcjs.mjs`):
  - **Shared validators:** the lint uses the runtime's validators (`createEngine` with `settings.original`, `runRubric`, `gradeBuild`). The report is `content-lint-report.json` in the repo root, git-ignored and uploaded by CI.
  - **`expect`:** matching is exact and by code only. It applies only to a step's start text. The new code `BAR_LENGTH` covers bars that don't add up.
  - **Seeded defects in data files:** tunebooks and AI-output samples declare them with `%lint-expect: CODE ...` lines. These apply to the whole file and are stripped from the compiled output.
  - **Snapshot of published step ids:** `tests/js/fixtures/manifest-snapshot.json` (`{schema, src, lessons}`) guards against a published step id disappearing.
    - Its `src` is the fixture course for now.
    - **Task 27 must run** `node tools/content-lint.mjs --src content --write-snapshot --allow-removal` once to switch it to real content.
    - Without `--allow-removal` the command refuses to drop ids.
  - **Content URL scan:** content has no allowlist and also flags `www.` and `//host`. The XML-namespace allowlist applies to assets only.
  - **Fixtures:** the 15 content-plan snippets are fixture lesson `m2-l3`.
- **Task 22** (`js/lesson/`, `js/exercises/`, `core/dom.js`):
  - **Widget contract:** `registerType(type, {mount, grade})`, where `mount(el, spec, ctx) -> {getAnswer, reset, destroy, showSolution?, onResult?, focus?}`.
    - `grade(spec, answer, ctx) -> {passed, items?, summary?}` is an addition to the plan.
    - `ctx` carries `ctrlEnterPlays: false`, `audioAvailable`, tokens, `fill()`, `announce()` and `setPersonalization(key, value)`. The last is a no-op until the shell supplies it.
    - `onResult(grade, {attempts, failedChecks})`.
  - **Engine** (`exercises/engine.js`):
    - States: idle, editing, checking, failed, passed and helped. Passed and helped are terminal until reset.
    - A check token plus `abort` guard against stale async grades.
    - A grader that throws or returns garbage gives a neutral error, not a failed attempt.
    - Callbacks go through `setHandlers`/`clearHandlers`, so a remounted view gets them.
  - **Never blocks:** Next is enabled for passed or helped steps, unknown types, failed mounts, and `required: false` stretch steps.
  - **Hooks for task 23:**
    - The render ctx `onStepResult({lesson, step, passed, helped, kind, lessonKind, points})`. A skip arrives as `passed: true, helped: true`.
    - `clearSessions()` (exported from `lesson-view.js`) must be called after a progress reset.
  - **Tokens:** substituted at text-node level from personalization, then `manifest.tokens`.
  - **No `innerHTML`:** the shell test bans it. Use `core/dom.js` `setCompiledHtml` (DOMParser plus `importNode`) for compiled HTML.
  - **Mock widget:** the `?mock=1` demo `qc` widget is registered with `ifMissing`, so task 24's real `qc` replaces it automatically.

**Session 4, part 2 (tasks 23 to 25)**
- **Task 23** (`shell/progress-client.js`, `home-model.js`, `home.js`, `progress-map.js`, `settings.js`, `confirm.js`, `progress-notice.js`; `lesson/sessions.js`):
  - **Progress client:**
    - It is a single serial queue, debounced 500 ms. It flushes on route change, `beforeunload`, `pagehide` and `visibilitychange` (hidden).
    - A failed op stays at the head of the queue, with time-based backoff (1, 2, 4, 8, 16, then 30 s), and nothing behind it is sent first. A flush during backoff sends nothing.
    - Store keys `progressPending` and `progressError` drive a persistent "N not saved yet" bar, which clears only when the queue is empty.
    - Ops are dropped only in read-only mode, or when client validation rejects them. Validation mirrors `progress.py`: ids, score, `instrument` an int 0 to 127, `style` 1 to 40 characters with no control characters.
    - A reset clears the queue only after it succeeds.
    - Payload builders take only ids, flags and scores, so no learner ABC can reach progress.
  - **Checkpoints** (`advanceCheckpointRun` in `home-model.js`):
    - At most one attempt is recorded per run, when the last outstanding required step gets its result. The run is seeded from saved steps after a reload only if no attempt exists yet.
    - Scoring: helped steps earn 0, stretch steps are ignored, and weights come from `spec.points`.
  - **Rings:** a ring counts the required steps of blocking lessons plus one unit for the checkpoint, rounded down. A module never shows 100% before it is cleared.
  - **Routing:** `router.replace()` (which uses `history.replaceState`) clamps deep links. A locked lesson route shows the reason and a link. A finished lesson shows "Next lesson".
  - **Tokens:** `tokenValues(..., programs)` maps a stored instrument program to its name using `instruments.json`.
  - **Mock flags:** `?readonly=1` now also makes progress read-only. New flags: `?progressfail=1` and `?notice=1`.
  - **Global link colour:** a global `a { color: var(--accent) }` was added.
- **Task 24** (`validators/grade-choice.js`; `exercises/types/qc.js`, `listen.js`, `match.js`, `order.js`, `builtin.js`; `components/dnd.js`):
  - **Registration:** `types/builtin.js` registers the four types and is imported from `lesson-view.js`.
  - **Grading:** grading is pure and returns ids and statuses. Lookups use `Object.create(null)` and `Object.hasOwn`.
  - **Reveal:** the answer is revealed after 2 failed checks, counted with `failedChecks`.
  - **Personalization:** `qc` `stores: instrument` saves the GM program number. `stores: style` saves the option text.
  - **Widget behaviour:**
    - `match` is select-then-target, for both pointer and keyboard; there is no pointer drag.
    - `order` uses `dnd.js`, with Space to pick up, arrows to move, and Escape to cancel. It shows a static ✗ marker.
    - `audioAlt` is a disclosure that is open when there is no sound.
    - Example blocks (a qc `clip`, `order` `playback`) are destroyed with the widget.
  - **Spec check:** `spec.js` `matchItems` rejects a distractor that duplicates a category item, which would make the step unsolvable.
- **Task 25** (`validators/grade-edit.js`; `exercises/types/live.js`, `fill.js`, `fix.js`, `write.js`, `edit-common.js`, `edit-types.js`; `components/diff.js`):
  - **Registration:** `types/index.js` registers `edit-types.js`. There are now two registration paths; both are fine (`registerType` is a Map set).
  - **`fix` pass rule:** every listed defect passes, there are no abcjs or prescan warnings, and there is no new defect.
    - A new defect means a check/voice has more failing issues than the start did. The comparison counts issues, not bar numbers, so inserting or removing bars does not cause false alarms.
    - An issue at a bar a listed defect points at counts as that defect.
  - **`fill`:**
    - Normalisation is trim only by default, and case is never folded.
    - A `regex` must match the whole value, and only runs on values of 200 characters or fewer.
  - **`write`** uses `runRubric`, and `lockedLines` accepts numbers or regexes.
  - **`live`** checks either `goal` checks, or "changed" plus an optional acknowledgement.
  - **Lint changes for content authors (task 27):**
    - `fill` substitution uses the runtime's `fillTemplate`.
    - A `fix` solution must pass the full `gradeFix`, so a prescan warning in a solution (for example `VOICE_NOT_DECLARED`) is an error.
    - New error `fill_regex_nested`: its heuristic also flags safe patterns like `([A-G][,']*)+`; rewrite those.
    - New warning `start_unlisted_issue`: a fix start has bar or voice problems that no listed defect covers.

**Session 5 (tasks 26, 27, 31, 32, 40 and 46)**
- **Task 26** (`tools/sandbox.js` plus `sandbox-model.js`, `tools/cheatsheet.js`, `components/dialog.js`, `components/toast.js`):
  - **Router:** `createRouter(win, onRoute, {canLeave})`. A view registers a leave guard with `ctx.setLeaveGuard`. The canonical hash rewrite runs only after the guard says yes.
  - **Run queue:** sandbox actions run in a queue that bails once the view is left.
  - **Dialogs:** `openDialog({buttons, input?})`; `shell/confirm.js` wraps it.
  - **Toasts:** they use two persistent live regions.
  - **Cheat sheets:** routes `#/cheatsheet[/<name>]`. Ctrl+/ opens the panel, and links inside lessons open the panel instead of leaving the lesson. Sheets are looked up as `m<N>` or `m0<N>`.
  - **Import:** only through the Import... button.
- **Shared unsaved-work flag (task 40, used by 26 and 32):**
  - `shell/unsaved.js` `createUnsaved(send, {timeoutMs})` aggregates owners. Views call `ctx.setUnsaved(owner, bool)` and clear it on dispose.
  - The bridge method is `set_unsaved` (renamed from `sandbox_set_dirty`). The native close prompt says "You have unsaved work".
  - **A new view that holds unsaved text must use this flag.**
- **Task 31** (`validators/prompt-score.js`, `exercises/types/prompt.js`, `content/data/prompt-checklist.yml`):
  - **Checklist items:** `{id, label, hint, weight, required, min, rules[]}`. There are the 9 plan items plus `repair-*` and `followup-*` items.
  - **Scoring:** the score coaches. It gates only through a step's `requiredItems` and `passAt`.
  - **Output validation:** `stripFences` returns a `lineMap`. `validateOutput` reports in the line numbers of the pasted text.
  - **Compiler:** a data-only `content/` builds; `course_missing` fires only for files outside `data/`. `header.unique` catches a second `K:` right after the first.
- **Task 40** (`tools/prompt-workshop.js` plus its model, `components/prompt-parts.js`):
  - **Samples:** they declare `%output-expect: CODE...`, and lint requires `validateOutput` to report exactly those codes. The compiler writes `samples/index.json`, and the stem `index` is reserved. Repaired solutions live in `tests/js/fixtures/ai-output-solutions/`.
  - **`book_append`** renumbers **every** appended tune. Lines before the first `X:` are numbered only if they hold `K:` or music, and a BOM is stripped.
- **Task 32** (`tools/tunebook-model.js`, `tunebook-panel.js`, `tunebook-manager.js`, `validators/grade-book.js`, `exercises/types/book.js`):
  - **`book_backup(id)`:** writes `books/<name>.<YYYYMMDD-HHMMSS>[-N].abc.bak` and keeps the newest 10. It never prunes the file it just made, and prunes only files with the exact generated name.
  - **When a backup is made:** before every bulk write and every Save that changes the file.
  - **`book_delete(id)`:** moves a book to `.trash`.
  - **`book` widget:** `spec.tools` restricts the buttons only, because the file-text editor is always available (task 39 may want a second-book field).
- **Task 27** (`content/course.yml`, `content/m01-orientation/`):
  - **Planned modules:** modules without lessons show as "Coming soon" and are left out of the totals. Home says "N% of the lessons available so far".
  - **`saveTo: book`** on `write` steps: re-grade, then `book_create("My Tune Book")` if missing, then `book_append`. The button stays disabled until the next edit.
  - **Snapshot:** the manifest snapshot now tracks the real `content/`.
  - **Personalization:** the instrument choice feeds only the `{{instrument}}` text; lessons play "as written".
  - **Authoring lessons (for content tasks):**
    - a `qc` stores one choice;
    - `listen` cannot be a preference step;
    - a free-text `fill` blank cannot be graded, and a blank cannot have both `accept` and `regex`;
    - say "four beats", not "quarter notes", before module 3 teaches them.
- **Task 46** (`src/music_abc/ai.py`, `tools/ai-client.js`, `components/ai-send.js`; **required**):
  - **SDK and request:** `anthropic>=2.16.0` (built on httpx2), imported lazily, the only network path. `client.beta.messages.create`: `claude-opus-5-5`, `max_tokens` 16000, effort `medium`, `betas=["server-side-fallback-2026-07-01"]`, `fallbacks="default"`. It sends no `thinking` and no sampling parameters. Only `text` blocks are used, after a `stop_reason` check.
  - **Key:** DPAPI-encrypted in `local_dir()/ai-key.bin`. The stored-key client is pinned to `https://api.anthropic.com`. The key never reaches JS, settings, logs or error text.
  - **Bridge:** `ai_status` (`{configured, source, model, consent, stored_file}`), `ai_set_key`, `ai_clear_key`, `ai_generate(prompt, context?)`, `ai_cancel`. At most one SDK call is outstanding; after Cancel a new send answers `busy` until the old call returns.
  - **Settings:** `ai_model` and `ai_consent`. There is no toggle.
  - **Prompt inputs:** without a key they show a notice linking to Settings, and Send is disabled. Consent is asked once. Skip and Show solution are untouched.
  - **Widget ctx:** it now carries `api`.

**Session 6 (tasks 28, 29 and 30)**
- **Task 29** (`validators/rhythm.js`, `player/metronome.js`, `components/tap-pad.js`, `components/tap-calibration.js`, `exercises/types/rhythm.js`):
  - **Grid:**
    - `tempo` is beats per minute of the meter's beat, and compound meters count the dotted beat.
    - A `pattern` whose onsets all lie in bar 1 repeats in each of `bars` bars; otherwise the list is the whole exercise.
    - An `abc` gives onsets from its first voice (rests and tied continuations are not onsets). It should cover `bars` bars.
  - **Rejected by lint and spec:**
    - an `abc` that starts with a pickup or partial bar (lint error `rhythm_grid`; start with rests instead, `z C C C|`);
    - an `abc` whose `M:` differs from the step's `meter` (spec error `meter_mismatch`).
    - Lint also warns with `rhythm_fallback_mismatch` when the `fallbackAnswer` abc's onsets differ from the grid.
  - **Alignment:**
    - A guided take (Start, count-in, click) is graded by clock, minus `tap_offset_ms`. A positive offset means taps register late.
    - Free tapping without Start aligns to the first tap. Guided takes are a deviation from plan 4.5's "align to first tap".
  - **Tolerance and pass rule:** the tolerance is `min(spec, 0.45 × shortest onset gap)`, with a 25 ms floor. A step passes when hits/onsets ≥ `minHitRatio` and extra taps ≤ `floor(onsets × (1 − ratio))`, so tapping every subdivision fails.
  - **Metronome:**
    - It schedules from `AudioContext.currentTime` with a look-ahead and claims the shared audio manager.
    - The run ends `tailS` (0.3 s) plus the output latency after the last beat, so a late last tap still counts.
    - A tap after a guided take ends keeps the take ("finished and kept").
    - A context that is not `running` after opening ends the run with an error.
  - **Calibration:** 4 taps against clicks at 90 bpm. It writes `tap_offset_ms` through `ctx.updateSettings` and rejects a run whose spread is over 120 ms.
  - **Widget ctx:** it now carries `tapOffset()`, from `opts.getTapOffset` in `step-runner.js`, which reads the store's settings.
- **Task 30** (`validators/staff.js`, `components/staff-input.js`, `exercises/types/staff.js`):
  - **Target names are sounding pitches:** in `K:D`, `F4` is F natural (written `=F`) and `F#4` is the key's own F. Spelling counts: Gb4 does not match a target F#4.
  - **`notation.js`:**
    - `onRender(fn)` is the overlay hook. Hooks run after each render (with `svg: null` for empty text) and can unsubscribe; a hook that throws is caught.
    - `abcOptions` is a new render option.
    - `createExampleBlock` takes `textToggle` (default on); name mode turns it off so the clip cannot give away the answer.
  - **The fallback is always on:** the spec rejects `fallback: false` (code `staff_fallback`). The widget adds any target missing from author `choices`, and `defaultChoices` never drops a target.
  - **Rejected by lint and spec:**
    - spec errors: `staff_key` (keys that need double accidentals), `staff_rhythm` (`rhythm: true` without `targetAbc`), and `staff_targets` for more than 64 targets;
    - lint errors from `staffProblems`: `staff_targets` (no readable notes), `staff_range` (beyond 4 ledger lines) and `staff_duration` (with `rhythm`, a length outside whole, half, quarter or eighth);
    - lint warning: `staff_choice_missing`.
  - **Modes:** in place mode, each click or Enter appends a note and the accidental palette applies to the next note only. Name mode reveals the answers after 2 failed checks; place mode shows the expected note at once.
  - **Registration:** `staff` is registered in `types/index.js`, not `builtin.js`.
- **Task 28** (`validators/ear.js`, `components/piano.js`, `exercises/types/build.js`, `build-model.js`, `ear.js`):
  - **Pool ids per kind:**
    - interval: `P1` to `P8`, where `A4` and `d5` may not be in the same pool;
    - chord: `major`, `minor`, `dim`, `aug`, `sus2`, `sus4`, `dom7`, `maj7`, `min7`, `dim7`, `m7b5`, `major6`, `minor6`;
    - scale: `major`, `minor`, `harmonicMinor`, `melodicMinor`, `majorPentatonic`, `minorPentatonic`;
    - mode: `ionian` to `locrian`;
    - direction: `up`, `down`, `same`;
    - progression: numerals in a major key such as `I-V-vi-IV` or `ii-V7-I`. Only the diatonic chords are allowed: `I`, `ii`/`ii7`, `iii`/`iii7`, `IV`, `V`/`V7`, `vi`/`vi7` and `viio`.
    - `spec.js` validates pools with `poolProblems` from `ear.js`, so the spec and the generator share one table.
  - **Avoid in content:** pools that sound alike on different roots (`m7b5` and `minor6`).
  - **Generated clips:** `K:C` with explicit accidentals, `M:none` and a bank `%%MIDI program`. A `spec.instrument` outside the bank (including drums) plays piano 0. Lint cannot see generated clips; `content-ear.test.js` generates and parses them.
  - **Seeds:**
    - A fixed `seed` repeats the first attempt. Later attempts use `seed + attempt × golden ratio`.
    - Leaving a step and coming back replays the same seed and counts those rounds again.
  - **Read rounds:** a correct round answered after "Show the notes" is worth 0.5 in checkpoints only. Read rounds never count in accuracy.
  - **Accuracy reporting:** `ctx.recordEar({kind, asked, correct})` goes through `progress-client.js` `recordEar`, which is validated like `progress.py`.
  - **Build:**
    - typed or piano input; `input: staff` falls back to the piano (follow-up);
    - the piano spans C4 to B5 and emits names like `F#4`.
  - **Not served by `ear`:** "wrong note in a scale", mode flavour and "which harmonization clashes". Author those with `qc` plus `listen`.

**Session 7 (task 33)**
- **Task 33** (`content/m02-pitch/`, `tests/js/content-m02.test.js`):
  - **Plan departures (widget limits):**
    - There is no timer, so 2.3's timed 8-item set is two untimed 4-note `staff` name steps (treble, bass).
    - `build` typed grades letters, not `,` or `'`, so 2.2's BUILD is a `fill`.
    - No `ear` kind asks "same or different note name", so 2.2 uses two `listen` steps.
    - `fill` cannot hide the notes it shows, so 2.1's "letters of an engraved phrase" is a `staff` name step.
    - 2.4's LISTEN plus QC is an `ear` interval step with the pool `[m2, M2]`.
    - No rests in Module 2 (the plan's 2.2 example lost its `z`).
  - **Checks patterns for later content tasks:**
    - **`fix` steps:** add `compareToSolution: {ignore: [beaming]}`; a defect check alone passes any edit that removes the defect (even replacing the note with `z`).
    - **`live` goals:** `notes.letters` ignores octaves, so pin pitches too (for example with `notes.inRange`).
    - **Clef:** anchor `header.matches` (`^C\s+clef=bass$`) to reject a second clef. `K:C bass` and the `V:` clef form are rejected; prompts say to write `clef=bass`.
    - **`write` steps:** a `write` without `passAt` is all-or-nothing. Checkpoint 2's write keeps it that way on purpose, because `passAt: 0.7` would let a treble tune pass.
    - **Note presence:** no check can require that a given pitch is present (`notes.inRange` only bounds).
  - **Explain labels and names before they appear:**
    - widget labels need explaining first (the ear widget says "Minor second"/"Major second");
    - octave-numbered names (`E4`) are explained in the `m2-l1` key point, before the staff widget shows them.
  - **Checkpoint 2:** weights 3/3/4. Its write rubric: parses, `clef=bass`, 4 bars that match, notes from `C,` to `c`.
  - **Deferred:** the `m2-l3-s1` live goal has no bar-length check; the checkpoint write's `clef=bass` match is unanchored; `m2-l2-s4` is acknowledgement-only.

**Session 7 (tasks 34 to 38)**
- **Checks added or changed** (all off by default where optional; messages in `en.json`; tests in `checks-extended.test.js`):
  - `has.tie` (task 34) counts a tie only when the next non-grace event is a note or chord of the same pitch; abcjs sets the tie flag on any hyphen, and a rest breaks a tie.
  - `tie.samePitch` (task 37): every tie joins two notes of the same pitch (fails into a rest, to another note, or at the end of the tune).
  - `structure.relation {a, b, relation: same|varied|different, barsPerPart, differ?}` (task 37): compares written sections bar by bar (pitch and length; pickup skipped; repeats not expanded). A rest-only bar fails, which content also uses to reject rest bars (`a` against itself). A bad `differ` gives `check.bad_args`. Lenient: a transposed copy passes `different`; chord note order matters.
  - `bar.startsWithChordTone` (task 36) gains `requireNotes: true` (a bar with no note fails) and `chords: [...]` (the chord in force at each bar's first note must equal the given symbol, normalised through `parseChordSymbol`).
  - `live` steps accept `chordsOff: true` (task 36), which starts the workbench with Chords off; `workbenchOptionsFor` in `edit-common.js` is the tested helper.
- **Grading limits content tasks must design around:**
  - There is no note-count check: block degenerate answers with `requireNotes`, `structure.relation` self-comparison, `variation.maxIdenticalBars` or `notes.inRange` (needs at least one note).
  - `compare` and every check ignore beaming, so a beaming exercise must be an exact-string `fill` (task 34).
  - `compareToSolution` can reject valid fixes (task 37's bar 5: lengthening a different note); either relax it or tell the learner exactly which fix to make.
  - `gradeWrite` does not enforce `lockedLines` (the editor does), and `header.matches` is the only way to grade `P:`/clef lines.
  - Redundant accidentals cannot be detected, so key fixes grade the `K:` line (task 35).
  - `has.rest` counts `x`.
  - No check sees `%%MIDI channel 10`; the model has `voice.channel`, so a `midi.drumChannel` check is feasible (task 38 follow-up).
  - `build` has scale, chord and interval targets only, so progressions are `fill` or `write`.
- **abcjs 6.7.2 playback facts (task 37, measured with `setUpAudio`):** `!f!` is the default volume (audible only after a softer mark); slurs and `!tenuto!` change playback by about 1 ms; `!fermata!`, `H`, `~`, `!staccato!` and `!marcato!` are silent. Drums need `%%MIDI channel 10` (without it they play program 0 on pitches 36/38/42) and `K:clef=perc` in the voice body (task 38). `%%score (1 2)` renders one staff with one (bass) clef.
- **Checkpoint shapes:** each written checkpoint makes its write step mandatory at 70% (weights 2/3/5 in M3, 3/3/4 in M4, 2/2/2/4 in M5, 4/6 in M6; M7 is a single all-or-nothing write in 3 voices: melody, bass, pad). Every content test asserts its arithmetic with `checkpointScore`.
- **Optional lessons** (`m4-l5`, `m7-l5`) are tested not to block the checkpoint or module completion with `evaluateProgress`.
- **Deferred (listed in each PR):** M3 checkpoint prompt "two of the notes are short" (true per bar); M4 note-count gap and minor-key regex (`K:Aaeolian`, lowercase); M5 fix accepts any symbol containing A and the `Bm` fill only `Bm`; M6 bar-5 feedback "4 of 4 fixed" next to "A new problem", slur extent ungraded, `P:` lines grader-unenforced; M7 drum channel ungraded, the rest-bar message wording ("section", "2 such bars"), the 7.2 fix not enforcing "do not change the melody", a bass in the melody's octave passing on averages.

**Session 7 (task 39, Module 8)**
- **`mergeFile` on `book` steps** (new field): names a `content/data/tunebooks` fixture that the Merge box offers instead of the workspace books. `spec.js` requires the `merge` tool and a known fixture; `fixtureMergeSource` in `tunebook-model.js` builds the source. Without it, Merge lists the workspace books.
- **`My Tune Book` always exists:** `workspace.py` creates an empty `books/My Tune Book.abc` at start, so Merge always lists it. Merging it when empty gives "There are no tunes to merge." Lesson 8.1 relies on this: with a 1.3 save it merges, otherwise the learner types a second tune. A test pins the error text.
- **`book` widget limits content must design around:**
  - it has one text, so "Split to new file" in a step keeps only the chosen tune (8.4 grades keep-only-one); real multi-file split is in the Tune Books screen;
  - the "Write index" button is hidden when `tools` is set, so an index step is typed in Edit file text and graded by `book.indexMatches`;
  - Try again shows only when the step is terminal, so a wrong split is undone by leaving the lesson and opening it again (`books.keepOnlyBody` now says so);
  - `order` needs every item, so "choose 3 of 5 and order them" is a `match` plus an `order` (8.3);
  - `fill` and `fix` cannot run `book.*` checks, so every multi-tune fix is a `book` step.
- **`book.*` grading limits:**
  - `book.preserved` fingerprints title plus pitches and durations, so an `M:` change that leaves the notes alone still passes;
  - nothing checks repeated information fields, and `book.consistentField R` cannot tell which R: word fits a tune;
  - content lint does not check that a `book` solution passes its rubric; `content-m08.test.js` does.
- **Seeded fixtures:** fields below `K:` give `HEADER_FIELD_IN_BODY` (a warning, caught by `parse.noPrescanErrors` at warn level), not `K_NOT_LAST`.
- **Checkpoint shape:** M8 is one all-or-nothing `book` step with 10 rubric items; `sorted` accepts title order or key order.

**Session 7 (task 41, Module 9)**
- **Outcomes:** AI prompting is O4 in the plan's outcome table (O5 is voices).
- **Prompt checklist:** the workshop test pins the core items at exactly 9; new items must be prefixed `repair-` or `followup-`. A step can score a subset of items with its own pass mark (9.5 uses 7 items, pass at 5). It is a rule-based coach: a bare keyword list passes, and pasting the checklist labels scores 9/9 (pinned in `content-m09.test.js`).
- **Prompt `paste` steps:** Show solution fills only the prompt, not the sample; Try again (shown only when the step is terminal) calls `widget.reset()`, which reloads `samples[0]` and clears the prompt.
- **Send to Claude key sources** (`ai.py` `source()`): Settings key, then `ANTHROPIC_API_KEY`/`ANTHROPIC_AUTH_TOKEN`, then a CLI profile. `--preview` has its own Settings and consent, but the environment and profile are shared, so Send can be enabled in preview. Write lesson text that is true with and without a key.
- **Book widget:** while Edit file text is on, every other toolbar button is disabled; the learner presses **Back to the tune list** first.
- **abcjs warnings:** unknown decorations warn; a 5-beat bar in 4/4 and a repeated `K:` do not.

**Assets**
- `instruments.json`: 26 `{program, name, family}` + one `{name: "Drum kit", family: "Percussion", drums: true}` with **no `program`**. UI `instruments.js` and the `midi.programs.inBank` check must filter `drums` entries.
- abcjs vendored files are `-text` in `.gitattributes` (hash stability).

**Open follow-ups (small, pick up when touching the file)**
- `server` tests: add `..%5C` and drive-letter traversal cases; assert `Connection: close` on 405.
- `workspace.py`: replace `f"...{e.strerror or e}"` with a fixed fallback string (avoid path leak).
- `api.py`: friendlier OSError messages in `_safe`; length cap on ids in `_id_in`.
- `progress.py`: optionally expose `unavailable` in the snapshot; no fsync; orphaned `.tmp` files are not swept.
- `book.js`: `renumber` keeps a non-numeric `X:` suffix, but stray comment blocks are dropped by split, delete and merge (consider a UI note). `book.required` wording for `R|G` is awkward.
- `editor.js` and `notation.js`:
  - Enter at the end of a locked line is refused.
  - Reverting a refused edit wipes native undo.
  - `selectionColor` is read only at render time.
  - `stripTags` strips learner-typed tags in warning text.
  - Mode names in the aria summary come from abcjs untranslated.
- `rubric.js` and `feedback.js`:
  - the `percent` floor and the pass test use tolerances in different places (they disagree only within 1e-9);
  - `check.crashed` shows a technical `{problem}`;
  - `parse.noWarnings` renders "column :" if `col` is missing;
  - the wording-style test regexes are loose.
- `workbench.js`:
  - the instrument-picker hint is screen-reader-only (consider a visible hint, or disabling the picker when every voice has its own program);
  - the `lastVoice` alert lingers until the next toggle;
  - there are no DOM-level lifecycle tests (no fake DOM in the project).
- **Content pipeline (tasks 16 and 17):**
  - `readSource` normalises CRLF in tunebooks too, so a module 8 fixture that tests CRLF needs another route (task 38).
  - Prompt-checklist regexes are syntax-checked only.
  - There is no input size cap.
  - If `--out` is a junction, the build replaces it with a real folder.
  - `expect` does not count occurrences.
  - ABC inside check arguments (for example `book.preserved` originals) is not linted.
- **Lesson runtime (task 22):**
  - `#/cheatsheet/...` links fall back to home until task 26.
  - Tokens split across elements are not substituted.
  - There are no DOM tests for `step-runner`, `lesson-view` or `feedback-panel`.
- **Progress, home and settings (task 23):**
  - An op that can never succeed blocks every later op, while the bar shows the problem. Only a bug could cause this now. Consider a "discard" escape hatch after repeated failures.
  - A send already in flight when the window closes may not complete.
  - Not built:
    - the checkpoint "failure reveals the related lesson link" from the content plan;
    - outcome evidence (the O1 to O6 summary counts lessons only);
    - the abcjs version in About.
  - `view.home.body` in `en.json` is unused.
  - A retried `progress_update` after a transport failure could double-count one attempt.
- **Choice widgets (task 24):**
  - `audioAlt` on `listen` is collapsed when sound is available; consider keeping it open always.
  - `match` has no pointer drag.
  - The end Move up/down buttons are `aria-disabled` but tabbable.
  - There are no widget DOM tests.
- **Editing widgets (task 25):**
  - Content `feedback` overrides per reason code are not applied.
  - `fix`'s `previouslyFixed`/`newlyFixed` is computed but not shown.
  - For a missing `K:`, the panel shows two items for one cause.
  - The nested-quantifier heuristic misses `(a|aa)+`; the 200-character cap bounds it.
  - The comment "none exist yet" above the registrations in `types/index.js` is stale.

- **Session 5 follow-ups:**
  - **Sandbox:** declining after the Back button duplicates a history entry; no leave guard is set if the sandbox module fails to load; no Delete button in the UI.
  - **Prompt widget and workshop:**
    - on a `paste: true` step, Show solution does not fill a sample output;
    - `validateOutput` takes about 1.3 s on a 200 KB paste;
    - checklist regexes are tuned on about 30 strings (plan risk R6);
    - text typed into the paste box while a repair is open is not counted as unsaved.
  - **Book manager:** no `#/books/<id>` deep link; a split that fails midway leaves the files it already created; widget split and merge are limited.
  - **Module 1:** the 1.2 fix step's start report lists two overlapping key problems; the mock has no default `My Tune Book.abc`.
  - **Claude assistant:**
    - profile detection with `APPDATA` unset, and WIF credentials, report `none`;
    - `ai_model` can be set from JS within a safe pattern;
    - after Cancel, the busy wait can last until the SDK timeout (120 s, 2 retries);
    - no lint rule says "no step requires the assistant".

- **Session 6 follow-ups:**
  - **Rhythm:**
    - Check grades a partial take while the click is still running.
    - Start uses both `aria-pressed` and a changing label.
    - The beat indicator is not shifted by output latency and keeps the last beat text during the tail.
    - Mid-tune `M:`/`Q:` changes are ignored.
    - The rejection message says "pickup" for a lone incomplete bar.
  - **Staff:**
    - The staff shifts down about 27 px when the first very high note is placed.
    - A `targetAbc` whose `K:` carries extra accidentals (`K:D _b`) loses them.
    - Name mode still creates a hidden `<pre hidden>` text view.
  - **Build and ear:**
    - Wire the staff input into `build` (`input: staff`).
    - Progressions in a minor key.
    - The piano makes no sound on key press.
    - Ear stats count again when a step is revisited.
    - The default sharps/flats choice in `build`.
  - None of the three widgets has DOM-level lifecycle tests, because there is no DOM harness.

## 4. Process notes learned

- **PR body**: the `block-coauthor` hook reads the `--body-file` to check for attribution. Write the body with the Write tool to the scratchpad and pass the **literal path**; a shell variable (`$f`) makes the hook block the whole command. No `Co-Authored-By` / "Generated with" lines anywhere.
- **Parallel chains**: the Agent tool's `isolation: "worktree"` fails in this repo (`c:` vs `C:` drive-case mismatch) and leaves a locked worktree under `.claude/worktrees` (remove it with `git worktree remove --force --force` and delete its branch). Use a manual sibling worktree instead: `git worktree add -b <branch> ../music-abc-validators main`, `npm ci` there, and tell the agent to `cd` into it in every command.
- **Loop that worked**: implementer commits ONE commit with the task subject and amends on fix rounds; reviewer is read-only and runs all four commands itself; after a fix round either the same reviewer re-checks (via SendMessage) or, for trivial fixes, the orchestrator re-runs the tests. PR body: What / Commands run / Review / Follow-ups (+ CI run link for task 1). Then `gh pr checks --watch`, `gh pr merge <n> --merge --delete-branch`.
- Reviewers found real bugs in 4 of 7 tasks (mostly data-loss and validation edge cases): keep asking them to try adversarial inputs with scratch scripts.
- Session 2: the auto-mode classifier blocked `gh pr merge` until the user explicitly asked for the merges.
- Stacked PRs: `gh pr merge --delete-branch` on a base branch **closes** the stacked PR instead of retargeting it. Before merging a base, run `gh pr edit <child> --base main`. If a PR was already closed, restore the branch with `git push origin <sha>:refs/heads/<branch>`, run `gh pr reopen`, then retarget. After the base merges, rebase the child onto `origin/main` with `git rebase --skip` for already-merged commits, then force-push with lease (a retarget alone does not trigger CI).
- `gh pr merge --delete-branch` also removes a worktree that has the merged branch checked out.
- Tests that rewrite line endings must normalise fixtures first: autocrlf checks fixtures out as CRLF on Windows.
- `en.json` mixes flat dotted keys (validators) and nested objects (shell); `core/i18n.js` `t()` resolves both.
- PR bodies must not contain the "Generated with" line either, even when a system attribution reminder asks for it: the hook blocks it.
- Re-reviews after fixes caught regressions twice (task 10's tie carry, task 11's no-music gate), so keep re-reviewing.
- Branch names: use the task's **Branch** field exactly (task 5's is `feat/python-workspace`).
- Local Node is 26; CI and `.nvmrc` pin 24 (`engines: >=24`). Python suite count is printed by `uv run python -m unittest discover -s tests`.
- **Session 3: merges.** The classifier again blocked `gh pr merge` until the user named the PRs ("merge 18, 19 and 20"). That approval covers only the PRs named, so ask again for later ones.
- **Session 3: hook and `gh pr create`.** The `block-coauthor` hook mis-parses `--body-file "<path>"` when more commands follow it on the same line (it reads `path";` as the file name). Run `gh pr create` as the last command of its call.
- **Session 3: stray servers.** Implementers driving headless Chrome left `python -m http.server 8765` running twice. One of them locked a worktree folder, so `gh pr merge --delete-branch` could not remove it. Tell agents to kill exactly the PIDs they start, and check with `Get-CimInstance Win32_Process | ? CommandLine -match 'http\.server'` before removing worktrees.
- **Session 3: parallel PRs.** Parallel PRs from separate worktrees tend to conflict in `strings/en.json` (both append keys). Merge one, rebase the other onto `origin/main`, keep both key sets, run the full suite, then force-push with lease so CI runs on the combined code. Rebase even when GitHub says MERGEABLE if the first PR added a cross-cutting test (task 14's key-coverage test).
- **Session 3: re-reviews.** Re-reviews caught a regression again: task 20's first fix round introduced a stale-write that left audio unstoppable. Keep re-reviewing non-trivial fix rounds.
- **Session 4: what reviews caught.**
  - Task 16: `--out` cleanup deleted files the compiler had not written, and a mistyped `--src` wiped the output.
  - Task 22: a step wedged when the learner left it mid-check, and a widget mount failure disabled Next.
  - Task 17: `--write-snapshot` could silently drop ids.

  Keep asking reviewers for destructive-path and async-race probes.
- **Session 4: combined test before merging parallel PRs.** Before merging parallel PRs, merge both branches into a detached HEAD in one worktree and run the full suite. Task 17's asset URL scan and task 22's i18n coverage test both reach across folders the other PR touched.
- **Session 4: three parallel tasks (23, 24 and 25)** worked well. Three things made it smooth:
  - each widget task got its own dev course (`content-choice`, `content-edit`), so nothing touched the shared fixture or task 17's snapshot;
  - registrations were kept to one line;
  - `en.json` used separate namespaces.

  The only conflict was one JSDoc line.
  - Merge order: merge one PR, rebase the next onto `origin/main`, run the full suite, force-push with lease, wait for CI on the new head (`gh run list --branch <b> --limit 1 --json headSha`), then merge. Repeat for the third.
  - A cross-task fact found mid-flight (task 24's instrument stored as a program number) was relayed to task 23's running implementer with SendMessage, which avoided a fix round.
- **Session 4: the shared scratchpad `server.log`** is written by every agent's server, so an agent once read another agent's URL. Tell agents to capture their server URL from their own process output.
- **Session 4: what reviews caught (part 2).**
  - Task 23: failed progress ops were dropped after two flush-counted tries.
  - Task 24: example blocks kept playing after leaving a step.
  - Task 25: "new defect" false positives when bars shift, and a fill regex that could hang the grader.
- **Session 5: merges.**
  - The owner's "approved" or "merge N" was enough for the classifier, PR by PR.
  - **The classifier blocked `git push --force-with-lease`.** To update a pushed PR branch after `main` moved, merge `origin/main` into the branch, resolve the conflicts, check that the tree matches the tested rebase (`git diff <tested> HEAD` is empty) and push normally (fast-forward). Rebase only branches that have not been pushed yet.
- **Session 5: parallel PRs.** Parallel PRs again conflicted at the end of `app.css` and `en.json` (keep both blocks; watch for a missing comma between JSON blocks). Merging in a temporary detached worktree first caught it. Shared-infrastructure decisions (the unsaved flag) were given to one task, and the others adopted it after it merged.
- **Session 5: owner checks.** The orchestrator launched the real app per PR from the branch's worktree, with the sound bank. Owners sometimes close the window early, so check the exit output and offer to relaunch.
- **Session 5: Bash wrapper.** The Bash tool's wrapper breaks on heredocs that contain apostrophes (`can't`). Write scripts to the scratchpad and run them by path.
- **Session 5: owner pivot.** A mid-session pivot (AI calls, from "no" to "optional" to "required") went through docs-only PRs (#38, #39) before code, so reviewers judged against the current plan.
- **Session 5: usage limits.** A subscription usage limit stopped two agents mid-task. Resuming them with SendMessage kept their work; repeat any decision sent just before the stop, in case it was never read.
- **Session 5: what reviews caught.**
  - Task 26: a queued Ctrl+S could write text the learner had discarded.
  - Task 31: line numbers in two different bases.
  - Task 40: duplicate `X:` in `book_append`, then a regression with lead comments.
  - Task 32: `book_backup` pruned the backup it had just created.
  - Task 46: cancel and resend could run two billed calls.
- **Session 6: three parallel widget tasks (28, 29 and 30)** went smoothly with the session 4 pattern:
  - one sibling worktree, one dev course and one `en.json` namespace per task;
  - one CSS block per task at the end of `app.css`, under a `/* task N */` comment.
  - **Merge order:** merge as soon as each task is approved. Rebase the next unpushed branch onto `main`, keep both sides of each conflict, run the full suite, then push and open the PR. A branch that has not been pushed needs no force-push.
  - The third rebase had five conflicts (`app.css`, `builtin.js`, `lesson-view.js`, `step-runner.js`, `spec.js` imports). A union merge left two problems to fix by hand: a duplicated option line in an object literal, and a duplicate import with an unused name. Read every resolved hunk before continuing.
  - The reviewer of the last task re-checked the rebased branch, including that nothing from the earlier tasks was lost.
- **Session 6: merges.** The owner's "merge the PRs once reviewed and CI is green" covered all three PRs.
- **Session 6: reviewer advice to add a `Co-Authored-By` trailer.** Reviewers read the global definition of done (item 4) and the harness attribution reminder. Tell them the repo hook forbids trailers.
- **Session 6: stray servers.** A reviewer could not stop its own scratch server, and the orchestrator stopped it by PID after checking that it was listening on the port the reviewer named. Ask reviewers to record their PIDs.
- **Session 6: what reviews caught.**
  - Task 29: a tap just after the run wiped the guided take; Space after Start stopped the run; pickups were mis-gridded; every tap was announced.
  - Task 30: name mode leaked the answer through "Show ABC text"; unsolvable `targetAbc` steps passed lint; `defaultChoices` dropped a high target's fallback button.
  - Task 28: progression pools accepted numerals outside the key, so the clip could contradict its label.
- **Owner checks (session 6, required from now on).** Never list a manual check as "open" without a ready way to do it. The owner ran `uv run music-abc`, found nothing to check (the new widgets were only in test courses), and was rightly annoyed. Before asking:
  - **Content:** open the app on content that shows the feature. For widgets that are not in real lessons yet, build a check course: copy the dev-course lessons, give each one its own module numbered 4 or higher (with no Modules 1 to 3, every such module is unlocked), and put a bold "CHECK (task N)" line with numbered actions at the top of each lesson's first key point. Lint it.
  - **Separate data:** set `APPDATA` and `LOCALAPPDATA` to a scratch folder so the owner's real progress and settings are untouched. Run `.venv\Scripts\python.exe -m music_abc` directly, because `uv` also uses `LOCALAPPDATA`. Set `MUSICABC_SOUNDBANK`.
  - **Restore:** run `npm run content:build` when the window closes.
  - **Launch it for the owner** and give a short list per module: what to click, and what should happen.
  - **Real lessons first:** once a content task puts a widget in real lessons (task 33 for staff, build and ear; task 34 for rhythm), check on the real course instead, still with a separate data folder, so the owner's own progress is not changed.
  - **The scripts are not in the repo:** the session 6 scripts (a course generator and a PowerShell launcher) lived in the session scratchpad and are gone. Rebuild them from this note, or add a reusable launcher under `tools/` if checks keep coming.
- **Owner checks (session 7, replaces the scratch launchers): the owner runs every check with `uv run music-abc --preview`.** The owner was rightly annoyed, twice, at checks only reachable through orchestrator-side scratch launchers with faked progress. Their own progress locks Modules 4+ behind Modules 1 to 3.
  - **What `--preview` does (PR #60):** the same app with every module and lesson unlocked. It keeps separate `MusicABC-preview` data and a `Documents\MusicABC Preview` workspace, so the owner's progress is never touched. It runs beside the normal app.
  - **How to hand over a check:**
    - give the exact command (`uv run music-abc --preview`, or plain `uv run music-abc`);
    - give numbered steps: module and lesson title, step number, what to click, what should be seen or heard;
    - verify first that the command reaches the feature, for example with `evaluateProgress(manifest, emptySnapshot, {unlockAll: true})` on the built manifest;
    - tell the owner to close any open preview window first (single instance).
  - **Sound:** the app plays only if `src/music_abc/assets/soundbank/` exists (git-ignored; task 44 renders it). It was missing in the main checkout, and the owner heard nothing. The orchestrator copied wildcat's bank there, and the README now has the copy command. Before any listening check, confirm `is_complete(soundbank_dir())`.
  - **Content:** the app reads the built `assets/content/`, so run `npm run content:build` on `main` before a check.
  - **Widgets not yet in real lessons:** a check course is still needed, but it must be reachable with a documented command, not a scratch script.
- **Session 7: merges.** The owner's "merge the PR once reviewed and CI is green" was enough for the classifier. When the owner asks to merge before a manual check, say so in the PR body and record the check as open here.
- **Session 7: docs during a running task.** Checkpoint updates went through a sibling worktree (`../music-abc-docs` on `docs/...`), so the implementer's working tree in the main checkout stayed untouched.
- **Session 7: usage limit.** The task 34 implementer hit the 5-hour limit and was resumed with SendMessage, as in session 5.
- **Session 7: what reviews caught.**
  - Task 33: two wrong statements in learner hints (staff positions), widget labels and octave names used before they were taught, a `live` goal that ignored octaves, and `fix` steps that accepted any in-range edit.
  - Task 34: a beaming fill whose notes appeared only in the hint, a tie into a rest counting as a tie, a rests-only 6/8 write passing.
  - Task 35: none must-fix.
  - Task 36: the checkpoint melody write accepted rest bars and changed chord symbols (fixed with new check options, since voices come in Module 7).
  - Task 37: valid fixes rejected by `compareToSolution`, and a silent `!f!` offered as the example decoration.
  - Task 38: none must-fix; a wording round for the shared-staff clef, the drum channel line and a forward reference.
  - Task 41: approved; nits on a disabled Renumber button in text mode, a hint missing Try again, key wording that named only Settings, and two near-identical sample titles. The commit had landed on local `main`, because `gh pr merge --delete-branch` run from the shared checkout had switched it to `main`. Merge docs PRs from a sibling worktree while an implementer runs.
  - Task 39: the 8.1 fallback described a hidden Merge box that never happens (the empty My Tune Book always exists), and an 8.4 prompt claimed a tune used only C to G when it had an A. Lesson: check prose about UI state against the code that builds it.
- **Session 7: briefing implementers with earlier review lessons** cut fix rounds: each content brief listed the patterns reviews had caught so far (verify every factual sentence, explain labels first, `compareToSolution` on fixes, block degenerate writes, don't promise what the rubric can't grade).
- **Session 7: mark tasks as soon as they qualify** (owner instruction): update `03-task-plan.md` markers right after each merge, ✅ or ☑️, without waiting to be asked. A fresh read-only error read of a module stands in for the owner's run-through; listening checks still need a real listen.
- **Session 7: the attribution hook checks `--body-file` before the command runs**, so write the PR body with the Write tool first, in a separate call. The commit hook can read a `-F` file only through a `C:/...` path.
- **Session 7: merging docs PRs.** The classifier blocked `gh pr merge` for docs PRs that the owner's "merge once reviewed" did not cover; the owner approved them one by one.

- **Session 8: merges.** The owner named each PR ("merge 69 and 70", "merge 71", "merge 72") and later said "merge the PR once reviewed and CI is green" for task 43. Docs PRs were merged from the sibling worktree `../music-abc-docs` with `gh pr merge <n> --merge`; the remote branch was deleted with `git push origin --delete <branch>` and the worktree removed by hand, so the main checkout never switched branches under an agent.
- **Session 8: a shell cwd can lock the content build.** The orchestrator's Bash shell was left with its cwd inside `src/music_abc/assets/content/cheatsheets`, and the reviewer's `npm run content:build` failed with `EPERM ... rename assets\content`. Keep shells at the repo root (`cd /c/Users/.../music-abc` at the start of a command) and never `cd` into generated folders.
- **Session 8: usage limit and account switch.** The task 43 implementer stopped on the 5-hour limit mid fix round. After the owner switched subscription, SendMessage resumed it with the whole fix list repeated, and it finished from its saved state.
- **Session 8: owner requests mid-task.** The owner's cheat sheet overflow report was relayed to the running task 43 implementer with SendMessage (it is WCAG reflow, so in scope), and landed in the same commit.
- **Session 8: what reviews caught.**
  - Task 42: the all-six badge counted lessons finished with help; long build drafts were lost silently on leaving (now the unsaved flag, plus lesson text, since lesson steps have no leave guard); export file names (`.abc.abc`, Windows reserved names, the template placeholder); Reset leaving the unsaved flag stale.
  - Task 43: `dialog.confirm { max-width: 32rem }` silently capped the cheat sheet (44rem) and shortcuts (40rem) panels, and `overflow-wrap: anywhere` in table cells then crushed column 1; the dark-theme focus ring on white piano keys was 2.2:1; blocking every key while a dialog is open broke the Ctrl+/ toggle. Lesson: when two classes set the same property, check the computed value, not the rule you wrote.
- **Session 8: the `--preview` reachability check** used `evaluateProgress(manifest, emptySnapshot, {unlockAll: true})` from `validators/progress-rules.js` on the built `assets/content/manifest.json` (Module 10 lessons unlocked) before handing over the task 42 check.

- **Session 8: owner design feedback after task 43.** The owner asked for the Gratiosoft brand (from the company website repo's `variables.scss`), then reacted to the result: near-black text on bright orange was "the worst", and they wanted orange tints instead of grey. A design critique (no `/design:design-critique` command in this session; done by hand from screenshots) became one follow-up PR. Lessons:
  - Look at the screenshots yourself before the review: it caught the pale dark accent and a screenshot state that turned out to be a real pre-existing bug (stale pass feedback on completed steps).
  - Colour changes cascade: fixing danger vs accent made danger match body text; give the implementer every pair to keep apart (text, ink, accent) at once.
  - Reviewers computing contrast from CSS can miss a later override (the piano ring); ask for computed styles in the browser before calling a must-fix.
  - A late font re-render detached the player's timings; load the font before the first render instead.
  - "One primary per view" needs one owner (the step runner) and a test that counts them; widget-level primaries kept slipping in.
- **Session 8: worktree cleanup.** `git worktree remove` failed with "Permission denied" while finished agent shells still had the folder as cwd; git unregistered it, but the folder stays until those shells exit (session end).
