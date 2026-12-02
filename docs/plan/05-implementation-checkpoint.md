# Implementation Checkpoint

For: the next orchestrating implementation session. Read [`04-implementation-handoff.md`](04-implementation-handoff.md) first (process), then this file (where things stand). Last updated 2026-12-01 (session 4).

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
| 26 to 45 | not started | |

Manual checks: the user confirmed tasks 8 and 18 (window and shell) and the task 20/21 listening check on `#/dev/workbench` with the sound bank in session 3 (all fine).

## 2. Resume here

1. On `main` (`4554826`, after PR #32) the suites pass: Python 212 tests, `npm test` 708. There are no extra worktrees or open PRs, and the main checkout is clean on `main`.
2. **Next:**
   - **Two tasks are unblocked.** Task 26 (SandboxAndTuneLibrary) needs tasks 8, 21 and 23. Task 31 (PromptScoreAndPromptExercise) needs only task 25. They can run in parallel worktrees. Task 26 also removes the `#/dev/workbench` demo and adds the `#/cheatsheet/...` route.
   - **Then:** tasks 27 (the first content slice; needs 17, 24, 25 and 26) and 32 (needs 13 and 26). Task 40 needs both 26 and 31.
3. **No manual checks are blocking.** These optional owner checks are best done with real content after task 27, or with the dev courses below:
   - **Lesson runtime (task 22):**
     - screen-reader output of the feedback live region;
     - focus rings and contrast in both themes;
     - the narrow layout;
     - Alt+N, Alt+P and Alt+H in WebView2.
   - **Progress and settings (task 23):**
     - settings (tap offset, tune folder) persist across a real restart;
     - closing the window right after finishing a step keeps that step;
     - reset all creates the `progress.reset-*.bak` copy;
     - `<dialog>` focus and how rings and dots read aloud;
     - dark-theme contrast of dots, rings and the global link colour.
   - **Choice and editing widgets (tasks 24 and 25):**
     - real audio with the sound bank (listen; qc clip; order playback; the fill preview);
     - mouse and touch drag of the order handles;
     - screen-reader output for order hints, "Added/Removed" and per-blank "right/not right";
     - dark-theme contrast of the marks, blanks, diff and locked lines;
     - the wording of the new strings.
4. **Decided (owner, session 4):** checkpoint steps keep hints, Show solution and Skip, just like lesson steps (content plan: "retry allowed ... no penalty"). Do not restrict them.
5. **Still open for the owner.** The plans say nothing about these; the code currently does what each item says:
   - A checkpoint step finished with help earns 0 points.
     - Stored `helped` is sticky (`progress.py` ORs it in), so a later unaided pass in a new session still scores 0 for that step.
     - The `checks` map records helped and wrong the same way (`false`).
   - Retaking a checkpoint means pressing "Try again" on every step.
6. **Trying lessons with fixture content:**
   - **Courses:** `tests/js/fixtures/content` is the course with the 15 plan snippets in `m2-l3`. `content-choice` holds the qc, listen, match and order lessons (`m1-l1` to `m1-l4`). `content-edit` holds the live, fill, fix and write lessons (`m1-l1` to `m1-l4`).
   - **Build** one into the default output: `node tools/content-build.mjs --src tests/js/fixtures/<course>`.
   - **Open** it: start the server (command below), then open `<url>?mock=1#/home` or `<url>?mock=1#/lesson/m1-l1/1`.
   - **Mock flags:** `?readonly=1`, `?progressfail=1` and `?notice=1` exercise the progress bar and notices.
   - Afterwards run `npm run content:build` to restore the empty build. The output folder is git-ignored.
   - **How to rerun a listening check.** The orchestrator can start the server itself for the user (for later audio tasks 27, 36 and 38). Run it in the background from the main checkout with `$env:MUSICABC_SOUNDBANK` set to wildcat's rendered bank (`W\src\wildcat_abc_notation\assets\soundbank`):

     `uv run python -u -c "import time; from music_abc.server import AppServer; s=AppServer(); s.start(); print(s.page_url()); time.sleep(36000)"`

     Give the user the printed URL plus `?mock=1#/dev/workbench`. The page has no nav link, so the user must type the whole address.
   - **Stopping it.** Stop the background task when the user is done, then confirm that no `AppServer` process is left.

## 3. Facts later tasks must know (from reviews)

**Python API as built (tasks 3 to 7)**
- `Api(settings, progress, workspace, dialogs, window_ops=None, *, reveal=None, log_dir=None, assets_dir=None, soundbank_dir=None, workspace_factory=Workspace)`.
- `Dialogs` dataclass: `open_file()`, `save_file(suggested_name)`, `choose_folder()`, each returning `str | None`. Task 8 must build it from pywebview dialogs, pass the `reveal` callable, and call `Api._close()` on shutdown (releases the rotating log).
- Public bridge methods = app plan 3.2 table **plus `progress_dismiss_notice()`** (the plan table should gain it). A test asserts `dir(Api)` equals this list.
- Results: `{ok: true, ...}` or `{ok: false, error}`; cancelled dialogs return `{ok: false, cancelled: true}`. `settings_update` / `choose_workspace` include `settings_saved: bool` (`Settings.save()` now returns `bool`). `settings_update` ignores `workspace_dir`; only `choose_workspace` changes it.
- `get_state()` → `{ok, version, settings, settings_read_only, progress, workspace: {tunes, books}, offline_sound, content_hash}` (`content_hash` = sha256 of `assets/content/manifest.json` or `null`).
- Workspace ids are strictly `tunes/<name>.abc` / `books/<name>.abc`; `tune_*` accept only `tunes/`, `book_*` only `books/`.
- Progress store: ops `record_step {step, passed, helped?, content_version?}`, `record_checkpoint {id, score 0..1, passed, checks?, content_version?}`, `set_personalization {style?, instrument?}`, `set_lesson_status {lesson, status}`, `record_ear {kind, asked, correct}`, `set_capstone {status, book?}`; `reset("all" | "m3" | "m3-l2" | "m3-cp")`. Ids are ASCII and numbered from 1 (`m0`, `m03` rejected). Snapshot = full document + `notice` + `read_only`; the notice persists until `progress_dismiss_notice`. A newer-schema snapshot may lack keys: task 23 JS must tolerate that. `unavailable` (file locked) is not in the snapshot yet; it shows only through the notice and write errors.
- `fileio.replace_with_retry(src, dst)` is the shared retried replace.

**Shell and validators as built (tasks 8 to 11, 18)**
- Task 8: pure GUI-free helpers live in `appcore.py`, and only `app.py` imports `webview`. The navigation guard hooks WebView2 `NavigationStarting`. The unsaved-sandbox close prompt is dormant (`AbcApp.sandbox_dirty`) until task 26 adds a bridge setter for it.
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
