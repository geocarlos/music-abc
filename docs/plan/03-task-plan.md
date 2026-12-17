# Task Plan: Music Theory with ABC Notation (tutorial app)

Status: v1. Derived from `goal.md`, `01-learning-content-plan.md` ("content plan"), `02-application-plan.md` ("app plan", section numbers refer to it; its `02a` review is already applied) and the reference app `wildcat-abc-notation` ("wildcat"). 46 tasks (task 46, the Claude assistant, was added on 2026-12-01 and runs between 40 and 41).

## How to use this plan

- Execute tasks in number order. Each task = one branch = one PR to `main`. The implementer agent builds it, the reviewer agent checks the diff against the task text (Steps, Acceptance criteria, Review focus), then the task is committed (conventional commit), pushed and a PR opened. Never push to `main` directly.
- A task may only rely on earlier tasks listed under **Depends on**. Every task leaves `main` green.
- **Paths.** `W` = `C:\Users\geocarlos\workspace\wildcat-abc-notation`; `Wpkg` = `W\src\wildcat_abc_notation`; `Wassets` = `Wpkg\assets`. `P` = `src/music_abc` and `A` = `src/music_abc/assets` in this repo. `V` = `A/js/validators`.
- "Port" = copy the wildcat file, then apply exactly the listed changes. Do not copy wildcat features the app plan drops (recent files, colour pickers, online soundfont, file association, drag-and-drop file import).
- Sizes are targets (a few hundred to ~1500 changed lines). If a task grows beyond that, the implementer stops and splits it along the Steps, noting the split in the PR.
- Content tasks (33 to 42) are the only ones that author lessons; they must follow section 4 of the app plan and the lesson texts of the content plan (wording is finalized by the author; ABC snippets of the content plan are the starting point).

## Global definition of done (every task)

1. All commands pass locally and in CI: `uv run python -m unittest discover -s tests -v`, `npm test`, `npm run content:lint`, and (once task 16 exists) `npm run content:build`. Tasks that add no tests of a kind still keep that command green.
2. New behaviour has tests as listed in the task; no `skip`/`only` left behind.
3. Reviewer approval recorded in the PR description (findings fixed or explicitly deferred with a follow-up note).
4. Conventional Commit message (subject as given in the task; body states what and why; attribution trailer per repo rule) and PR title equal to the commit subject. Scopes: `ci`, `server`, `workspace`, `progress`, `api`, `app`, `validators`, `content`, `player`, `editor`, `notation`, `lesson`, `exercises`, `shell`, `tools`, `installer`, `docs`.
5. No generated artifacts committed (`assets/content/`, `assets/soundbank/`, `node_modules/`, `.venv`).

## Global conventions

- **Python**: stdlib only plus `pywebview` (and `anthropic`, imported lazily by `ai.py` only, from task 46); type hints on public functions; `unittest`; no import of `webview` outside `app.py`; all errors returned as `{ok: false, error}` from the bridge, never raised to JS.
- **JS**: ES modules, plain CSS custom properties, no framework, no bundler, no TypeScript, JSDoc on exported functions; validators are pure (no DOM, no `window`, abcjs injected); no `innerHTML` with learner or AI text (use `textContent`); no inline `style=` markup (CSSOM or classes); UI strings through `t(key)` from `strings/en.json`.
- **No remote calls**: no CDN, no online soundfont, no analytics; the URL scan (task 17) enforces it. The one exception is task 46's Claude assistant: called only from Python (`ai.py`) on an explicit Send click, never from JS, never in the background. Nothing else may call out.
- **Genre-neutral content**: examples are original scales, arpeggios and short phrases; nothing copied from the sample ZIPs; "your style" comes from the learner's personalization (`{{style}}`, `{{instrument}}`) with defaults.
- **ABC must pass the lint**: every ABC block in content parses with the vendored abcjs 6.7.2 with zero warnings and zero pre-scan errors, bars add up, solutions pass and starts fail, except blocks declaring `expect: [codes]` (seeded defects). Instruments only from `assets/instruments.json` (26 programs).
- **Process rules**: ids are stable (`m<N>-l<M>`, `m<N>-cp`, `<id>-s<k>`), never reused; every audio step has `audioAlt`; every key point is delivered immediately before the step using it.
- **Import UX**: files enter the app only via an explicit "Import..." button (native dialog through `import_dialog()`); there is no drag-and-drop file import (unreliable in WebView2, removed from wildcat).

## Dependency overview

**Status legend** (updated 2026-12-13, session 8): ✅ done (merged, acceptance criteria met) · ☑️ partially done (code merged; manual acceptance check still pending, see `05-implementation-checkpoint.md` section 2) · 🚫 blocked · no mark = not started.

| # | Task | Depends on | Area |
|---|---|---|---|
| 1 | RepoScaffoldingAndCi ✅ | none | tooling |
| 2 | VendoredAbcjsAndInstruments ✅ | 1 | tooling |
| 3 | PythonPathsSettingsFileio ✅ | 1 | backend |
| 4 | PythonSoundbankAndServer ✅ | 2, 3 | backend |
| 5 | PythonWorkspaceStore ✅ | 3 | backend |
| 6 | PythonProgressStore ✅ | 3 | backend |
| 7 | PythonApiBridge ✅ | 3, 5, 6 | backend |
| 8 | PythonAppWindowAndLauncher ✅ | 4, 7 | backend |
| 9 | FractionAndPrescan ✅ | 2 | validators |
| 10 | NoteModelAndAbcEngine ✅ | 9 | validators |
| 11 | CompareAndCoreChecks ✅ | 10 | validators |
| 12 | ExtendedChecks ✅ | 11 | validators |
| 13 | BookOperationsAndBookChecks ✅ | 11 | validators |
| 14 | RubricFeedbackAndMessages ✅ | 11 | validators |
| 15 | ProgressRulesAndSpec ✅ | 12, 13, 14 | validators |
| 16 | ContentCompiler ✅ | 15 | content pipeline |
| 17 | ContentLint ✅ | 16 | content pipeline |
| 18 | FrontendShellFoundation ✅ | 4, 7 | frontend |
| 19 | EditorAndNotationFactories ✅ | 10, 18 | frontend |
| 20 | PlayerFactoryAudioManagerSnippet ✅ | 18, 10 | frontend |
| 21 | WorkbenchComponent ✅ | 19, 20 | frontend |
| 22 | LessonRuntimeAndExerciseEngine ✅ | 14, 15, 16, 21 | frontend |
| 23 | ProgressWiringHomeAndSettings ✅ | 6, 22 | frontend |
| 24 | ExerciseTypesChoiceGroup ✅ | 22 | exercises |
| 25 | ExerciseTypesEditingGroup ✅ | 12, 22 | exercises |
| 26 | SandboxAndTuneLibrary ✅ | 8, 21, 23 | tools |
| 27 | FirstVerticalSliceModule1 ✅ | 17, 24, 25, 26 | content |
| 28 | BuildAndEarExercises ✅ | 22, 27 | exercises |
| 29 | RhythmExercise ✅ | 22, 27 | exercises |
| 30 | StaffExercise ✅ | 22, 27 | exercises |
| 31 | PromptScoreAndPromptExercise ✅ | 25 | exercises |
| 32 | TunebookManagerAndBookExercise ✅ | 13, 26 | tools/exercises |
| 33 | ContentModule2Pitch ✅ | 28, 30 | content |
| 34 | ContentModule3Rhythm ✅ | 29, 33 | content |
| 35 | ContentModule4KeysScales ✅ | 34 | content |
| 36 | ContentModule5IntervalsChords ✅ | 35 | content |
| 37 | ContentModule6ShapingMelody ✅ | 36 | content |
| 38 | ContentModule7VoicesInstruments ✅ | 37 | content |
| 39 | ContentModule8TuneBooks ✅ | 32, 38 | content |
| 40 | PromptWorkshopTool ✅ | 31, 26 | tools |
| 41 | ContentModule9WritingWithAi ✅ | 39, 40 | content |
| 42 | CapstoneModule10 ✅ | 41 | content |
| 43 | AccessibilityAndThemePolish ✅ | 42 | polish |
| 44 | PackagingSoundbankInstaller ✅ | 43 | release |
| 45 | ReleaseDocsAndReadme ✅ | 44 | release |
| 46 | ClaudeAssistant ✅ (run after 40, before 41) | 40 | tools |

Tasks 3 to 8 (backend), 9 to 17 (validators and pipeline) and 18 to 21 (frontend base) are three mostly independent chains after task 2; run them in the numeric order given unless the orchestrator parallelizes them in separate worktrees.

---

## 1. RepoScaffoldingAndCi ✅
Set up dependencies, tooling scripts, directory skeleton and the CI workflow so every later PR is gated.

Make the repo build and test from day one: Python dependencies via uv, `package.json` with the three scripts, placeholder tests that pass, and one GitHub Actions job.

- **Depends on**: none
- **Branch**: `chore/repo-scaffolding-ci`
- **Commit**: `chore(ci): add tooling scaffold and CI workflow`
- **Files**
  - modify `pyproject.toml`: add dependency `pywebview>=6.2.1`; dependency group `dev = ["pyinstaller>=6.22.3"]`; real `description`, `license = "Apache-2.0"`; keep `uv_build` backend and the `music-abc = "music_abc:main"` script. Regenerate `uv.lock`.
  - create `package.json` (private, `"type": "module"`, devDependencies `js-yaml`, `markdown-it`; scripts `test`: `node --test "tests/js/**/*.test.js"`, `content:lint`: `node tools/content-lint.mjs`, `content:build`: `node tools/content-build.mjs`), `package-lock.json`, `.nvmrc`/`engines` Node 24.
  - create `tools/content-lint.mjs` and `tools/content-build.mjs` as stubs that print "no content yet" and exit 0 (replaced in tasks 16 and 17).
  - create `tests/test_smoke.py` (imports `music_abc`, asserts `__version__` exists) and `tests/js/smoke.test.js` (`node:test`, asserts 1 + 1).
  - modify `src/music_abc/__init__.py`: `__version__` from `importlib.metadata` with fallback; `main()` stays a stub that imports `.app` lazily later.
  - create `.github/workflows/ci.yml`: trigger push and pull_request to `main`; `windows-latest`; steps per app plan 10.2 (setup-uv, `uv sync --frozen`, `uv lock --check`, unittest discover; setup-node 24, `npm ci`, `npm test`, `npm run content:lint`, `npm run content:build`; upload `content-lint-report.json` if present; `npm audit --omit=dev` non-blocking).
  - modify `.gitignore`: add `node_modules/`, `src/music_abc/assets/content/`, `src/music_abc/assets/soundbank/`, `content-lint-report.json`, `*.bak`.
  - create `LICENSE` (Apache-2.0), skeleton dirs with `.gitkeep` only where needed (`content/`, `tests/js/fixtures/`).
- **Steps**: edit files; run `uv sync`, `uv lock`, `npm install`; run the four commands locally; push and confirm the workflow runs green on the PR.
- **Acceptance criteria**
  - `uv sync --frozen`, `uv lock --check`, `uv run python -m unittest discover -s tests -v`, `npm ci`, `npm test`, `npm run content:lint`, `npm run content:build` all exit 0 locally.
  - The CI workflow is green on the PR (state the run link in the PR).
  - `pywebview` and `pyinstaller` appear in `uv.lock`; `node_modules` is not tracked.
- **Review focus**: lock files committed and consistent; glob quoting in `npm test` works on Windows; CI has no network use beyond installs; scripts named exactly as the app plan requires.

## 2. VendoredAbcjsAndInstruments ✅
Vendor abcjs 6.7.2, record its hash, add the Node abcjs loader and the shared instrument list.

Everything that parses or plays ABC depends on one pinned abcjs and on one instrument list shared by Python, Node and the UI.

- **Depends on**: 1
- **Branch**: `feat/vendor-abcjs-instruments`
- **Commit**: `feat(validators): vendor abcjs and add node loader and instrument list`
- **Files**
  - copy `Wassets\abcjs\abcjs-basic-min.js` and its LICENSE to `A/vendor/abcjs/` (check the version string is 6.7.2); create `A/vendor/abcjs/SHA256` (hash of the min file).
  - create `tests/js/helpers/load-abcjs.js`: loads the vendored UMD bundle with a tiny `window`/`document` stub via `new Function` (technique from `docs/plan/tools/check-abc-snippets.js`), exports `loadAbcjs()` (cached).
  - create `A/instruments.json`: the 26 programs from content plan 7.3 as `[{program, name, family}]` plus the drum kit entry marked `drums: true`.
  - create `tests/js/abcjs.test.js` and `tests/js/instruments.test.js`.
- **Steps**: copy and hash; write loader; write instrument JSON from the content plan list; tests.
- **Acceptance criteria**
  - Test asserts the SHA256 file matches the actual file hash and `ABCJS.signature` contains `6.7.2`.
  - Test asserts `parseOnly("X:1\nK:C\nC D E F|]")[0]` yields 4 notes with no warnings, and `setUpAudio` exists on the result.
  - `instruments.json` has exactly 26 unique programs, all 0 to 127, each with name and family.
  - `npm test` green.
- **Review focus**: abcjs file byte-identical to wildcat's; loader has no network access; list equals content plan 7.3.

## 3. PythonPathsSettingsFileio ✅
Port paths, settings and atomic ABC file IO from wildcat with the new names and fields.

- **Depends on**: 1
- **Branch**: `feat/python-paths-settings-fileio`
- **Commit**: `feat(app): add paths, settings and atomic abc file io`
- **Files**
  - create `P/paths.py` from `Wpkg\paths.py`: `MusicABC` app names, `assets_dir`, `soundbank_dir` (env `MUSICABC_SOUNDBANK`, never a URL), `config_dir` (`%APPDATA%\MusicABC`), `local_dir`, `workspace_default()` via `SHGetKnownFolderPath(FOLDERID_Documents)` with `ctypes` and fallback `~\Documents`, `<_MEIPASS>/music_abc/assets` handling, `is_abc`/`ABC_EXTENSIONS`.
  - create `P/settings.py` from `Wpkg\settings.py`: fields per app plan 7.4 (`theme`, `cursor_type`, `zoom` 0.8 to 1.5, `tempo`, `loop`, `chords_on`, `editor_width`, `workspace_dir`, `tap_offset_ms`, `reduced_motion`, `window`), `schema_version`, validated `apply()`, `ui_dict` without window geometry, atomic save; drop colours and recent files.
  - create `P/fileio.py` from `Wpkg\fileio.py` unchanged except `NEW_TUNE` (course header with `X:1`, `T:`, `C:`, `R:`, `M:4/4`, `L:1/4`, `K:C`).
  - create `tests/test_paths.py`, port `W\tests\test_fileio.py` and `W\tests\test_settings.py` (rename, new fields; add: invalid values rejected, unknown keys ignored, newer `schema_version` handled).
- **Steps**: port module by module; adapt tests; add known-folder test with the ctypes call injectable/mocked.
- **Acceptance criteria**
  - `uv run python -m unittest discover -s tests -v` green; tests cover encodings/BOM/newline preservation, 20 MB cap, atomic write leaves no temp file, settings validation per field, workspace default fallback.
  - No import of `webview` anywhere; no wildcat names (`wildcat`, `WC`) left (`grep` in review).
- **Review focus**: diff against wildcat only where listed; path functions OS-neutral except known-folder lookup; no network paths accepted for the sound bank.

## 4. PythonSoundbankAndServer ✅
Port the sound-bank mapping and the hardened loopback server (no online fallback).

- **Depends on**: 2, 3
- **Branch**: `feat/python-soundbank-server`
- **Commit**: `feat(server): add soundbank mapping and hardened loopback server`
- **Files**
  - create `P/soundbank.py` unchanged from `Wpkg\soundbank.py`.
  - create `P/server.py` from `Wpkg\server.py`: remove `ONLINE_SOUNDFONT`, `soundfont_url()` and the online `connect-src` host; keep token prefix, Host check, traversal guard, `sf/` route, CSP (`style-src 'self' 'unsafe-inline'`); add `Cross-Origin-Resource-Policy: same-origin`; serve `content/` JSON and `.js` modules as `text/javascript`; only `index.html` carries CSP; soundbank not served as plain files.
  - create `tests/test_soundbank.py` and `tests/test_server.py` (ports; patch `server.assets_dir` and `MUSICABC_SOUNDBANK`); new tests: POST/PUT answer 501 (or 405), CSP string equals the app plan 9 value, no external host in CSP, `instruments.json` programs equal `soundbank.BUNDLED`.
- **Steps**: port; drop online branch; adapt tests; add the new header and method tests.
- **Acceptance criteria**
  - Tests cover: wrong token 404, bad Host 403, `..` traversal 404, `sf/` shape validation, headers present, missing bank returns 404 not a crash.
  - `grep -r "http" P/server.py` shows no external URL.
  - Python suite green.
- **Review focus**: security controls identical or stricter than wildcat; no new dependencies.

## 5. PythonWorkspaceStore ✅
Learner tunes and tune books as confined, safely named `.abc` files.

- **Depends on**: 3
- **Branch**: `feat/python-workspace`
- **Commit**: `feat(workspace): add confined tune and book storage`
- **Files**
  - create `P/workspace.py`: `Workspace(root)` with `ensure()` (creates `tunes/`, `books/`, default `books/My Tune Book.abc`), `list()`, `read(id)`, `save(id|None, text, suggested_name)`, `rename`, `delete` (move to `.trash/`, never erase), `book_create(name)`, `book_append(id, abc)` (assigns next free `X:` and a blank line separator), `import_text(name, text)`, safe-name sanitizer (reserved Windows names, length cap, no separators/drive/UNC/`..`, `.abc` enforced, case-insensitive collision), path confinement via `is_relative_to`.
  - create `tests/test_workspace.py`.
- **Steps**: implement using `fileio`; ids are workspace-relative POSIX paths.
- **Acceptance criteria**
  - Tests: traversal ids rejected (`../x`, absolute, UNC, `CON.abc`), case-insensitive collision gets a numbered name, delete moves to `.trash`, `book_append` numbering (empty book, gaps, existing X:), encodings preserved through save, 20 MB cap, directory symlink escape rejected where supported.
  - Python suite green.
- **Review focus**: no API accepts a raw path; atomic writes through `fileio`; trash collision handling.

## 6. PythonProgressStore ✅
Versioned, corruption-tolerant progress persistence.

- **Depends on**: 3
- **Branch**: `feat/python-progress-store`
- **Commit**: `feat(progress): add versioned progress store with recovery`
- **Files**
  - create `P/progress.py`: schema v1 per app plan 7.2; `load()`, `update(op, payload)` for `record_step`, `record_checkpoint`, `set_personalization`, `set_lesson_status`, `record_ear`, `set_capstone`; `reset(scope)`; atomic save with retried replace (Windows lock tolerance) and `.bak` of the previous good file; corrupt file renamed `progress.corrupt-<ts>.json` then `.bak` then fresh start with a `notice` field; attempts capped to last 10; unknown ids kept; newer `schema_version` opened read-only (writes refused with an error); empty `MIGRATIONS` list hook.
  - create `tests/test_progress.py`.
- **Steps**: implement store and validation (type/range checks per op); tests with temp dirs.
- **Acceptance criteria**
  - Tests: round trip, corrupt file recovery (with and without `.bak`), unknown ids preserved, newer schema read-only, attempts cap, replace retry (mock `os.replace` failing twice), no raw learner ABC stored, each op rejects bad payloads.
  - Python suite green.
- **Review focus**: no data loss paths; `notice` surfaced rather than silent discard.

## 7. PythonApiBridge ✅
The `Api` class exposed to JS, free of any `webview` import.

- **Depends on**: 3, 5, 6
- **Branch**: `feat/python-api-bridge`
- **Commit**: `feat(api): add bridge api with injected dialogs`
- **Files**
  - create `P/api.py`: `Api(settings, progress, workspace, dialogs, window_ops, ...)`; methods per app plan 3.2 table: `get_state`, `progress_update`, `progress_reset`, `workspace_list`, `tune_read/save/delete`, `book_list/read/save/append/create`, `import_dialog` (calls injected open dialog, reads the file with `fileio`, returns `{ok, name, text}`; the caller then saves into the workspace through `tune_save`/`book_append`), `export_dialog`, `settings_update`, `choose_workspace`, `reveal`, `log_client_error` (rotating local log, no learner text beyond a code). Private members underscore-prefixed. Every argument type/range-checked; all results `{ok, ...}` or `{ok: false, error}`.
  - create `tests/test_api.py` with fake dialogs and temp dirs.
- **Steps**: implement; ensure dialogs and `reveal` are constructor-injected callables.
- **Acceptance criteria**
  - Tests: every method rejects wrong types; no method accepts an absolute path from JS; `import_dialog` returns decoded text for a UTF-8 and a latin-1 BOM-less file and `{ok: false}` on cancel/oversize; `dir(Api)` public names equal the documented list (guards accidental exposure); module imports without `webview` installed (assert `"webview" not in sys.modules` after import).
  - Python suite green.
- **Review focus**: the public surface equals the plan; error shape consistent; no Python-to-JS channel needed (no drop handler).

## 8. PythonAppWindowAndLauncher ✅
Window lifecycle, navigation guard, single-instance mutex, entry point and launcher.

- **Depends on**: 4, 7
- **Branch**: `feat/python-app-window`
- **Commit**: `feat(app): add pywebview window, navigation guard and launcher`
- **Files**
  - create `P/app.py` from `Wpkg\app.py`: `AbcApp` (window creation with theme-matched background, `webview.start(gui="edgechromium", storage_path=local_dir/"webview")`), debounced `_on_resized`/`_on_maximized`, `_message_box` for the unsaved-sandbox prompt on close, `_on_closing` flushes settings/progress, native dialog callables for `Api` (open/save/folder with `.abc` filter), navigation guard cancelling any URL outside the app origin, named-mutex single instance via `ctypes` ("already running" box then exit), CLI `--debug`, `--reset-progress`. Do NOT port `_on_loaded`/`_on_drop`, recent files, `open_path` or CLI file argument.
  - modify `P/__init__.py`/`P/__main__.py`: `main()` lazily imports `.app`; check `assets/content/manifest.json` exists else print `npm run content:build` and exit 1.
  - create `A/index.html` minimal placeholder page (replaced in task 18) so the window shows something.
  - create `installer/launcher.py` (adapt `W\installer\launcher.py`).
  - create `tests/test_app_pure.py` for the pure parts (arg parsing, debounce helper, mutex wrapper with injected functions, navigation-guard predicate, no-drop-handler assertion by reading source for `_on_drop`).
- **Steps**: port; split pure helpers so they test without GUI; manual run `uv run music-abc` (local; not in CI).
- **Acceptance criteria**
  - Python suite green on CI (no GUI import at test time).
  - Manual: window opens, shows the placeholder served through the token URL, closes cleanly, second launch shows "already running"; note the result in the PR.
  - `grep -n "drop" P/app.py` finds no file-drop code.
- **Review focus**: lazy import of `.app`; guard blocks external URLs; mutex not a lock file; flush on close.

## 9. FractionAndPrescan ✅
Exact rational arithmetic and the line-based ABC pre-scan.

- **Depends on**: 2
- **Branch**: `feat/validators-prescan`
- **Commit**: `feat(validators): add fractions and abc prescan`
- **Files**
  - create `V/fraction.js` (gcd-reduced `{n,d}`, add/sub/mul/cmp, `fromFloat` by continued fractions with denominator bound 960).
  - create `V/prescan.js`: tolerant, never throws; splits file header and tunes; emits all codes in app plan 5.1 (`X_MISSING`, `X_DUPLICATE`, `X_NOT_FIRST`, `K_MISSING`, `K_NOT_LAST`, `HEADER_FIELD_IN_BODY`, `BLANK_IN_TUNE`, `GLUED_TUNES`, `CODE_FENCE`, `CHATTER`, `REPEAT_UNBALANCED`, `ENDING_WITHOUT_REPEAT`, `CHORD_BRACKET_UNCLOSED`, `QUOTE_UNCLOSED`, `DECORATION_UNCLOSED`, `MISSING_FINAL_BAR`, `ENCODING_GLITCH`, `VOICE_NOT_DECLARED`, `PERC_NEEDS_K_CLEF`) as `issue` objects (code, severity, 1-based line, col, params).
  - create `A/strings/en.json` with the first message block (prescan codes, placeholders `{bar}`, `{expected}`, `{found}`) and `V/messages.js` (`render(issue, strings)`).
  - create `tests/js/fraction.test.js`, `tests/js/prescan.test.js`, fixtures under `tests/js/fixtures/prescan/` (one clean and one seeded file per code, including messy real-world-style input authored for the repo).
- **Steps**: write fraction, prescan, fixtures, message renderer.
- **Acceptance criteria**
  - One passing test per code with correct line number; clean fixtures produce no issues; CRLF input equals LF input; fuzz test (random garbage, empty, 1 MB) never throws.
  - `inline V:/K:/M:/L:/Q:/P:/w:/W:` in the body are not flagged `HEADER_FIELD_IN_BODY`.
  - `npm test` green.
- **Review focus**: false positives on valid ABC (run against the 15 content-plan snippets: zero issues); message keys all exist in `en.json`.

## 10. NoteModelAndAbcEngine ✅
Normalized note model from abcjs plus the injectable engine accessor.

- **Depends on**: 9
- **Branch**: `feat/validators-model`
- **Commit**: `feat(validators): add note model and abc engine accessor`
- **Files**
  - create `A/js/core/abc-engine.js`: `setAbcjs(instance)`, `getAbcjs()`, `parseAbc(text)`, `renderAbc(target, text, opts)`, warning normalization (line/col from `warningObjects`, tags stripped, per-tune line offset).
  - create `V/model.js`: `buildModel(text, {abcjs, prescan})` returning `Tune/Voice/Bar/Event` per app plan 5.2: exact fractions, tuplets, pickup rule and `M:none`, pitch with letter/accidental/octave/midi/pc, ties, decorations, chord symbols, `trackIndex` (flattened `%%score` order), lyric slot counting (`-`, `_`, `*`, `|`), `program`/`channel`/`drummap`, header map.
  - create `tests/js/model.test.js` and golden fixtures `tests/js/fixtures/model/*.abc` + `*.json`.
- **Steps**: implement; produce goldens by running the model and reviewing them by hand once.
- **Acceptance criteria**
  - Tests: triplet `(3abc` durations 1/12-type fractions exact; dotted and `>` rhythm; pickup bar; key signature and measure accidentals resolved (content plan 4.1 snippet `E ^F F G | F4`); `trackIndex` golden for `%%score 1 2`, `2 1`, `(1 2)`, `{1 2}`; `setUpAudio({voicesOff:[0]})` mutes the expected voice and `chordsOff` removes the chord track (assert on `ABCJS.synth.getMidiFile` or `sequence` output); drum voice with `K:clef=perc` maps to 36/38/42; lyric slot count for content plan 6.4 snippet.
  - All 15 content-plan snippets build a model with the expected bar totals.
  - `npm test` green.
- **Review focus**: no DOM or global use; fractions never floats in comparisons; golden JSON readable.

## 11. CompareAndCoreChecks ✅
Model comparison and the first half of the check registry.

- **Depends on**: 10
- **Branch**: `feat/validators-compare-checks`
- **Commit**: `feat(validators): add model compare and core checks`
- **Files**
  - create `V/compare.js` (`compare(model, target, opts)`: levels pitch, pitchClass, letterStep, duration, structure; options `acceptEnharmonic`, `octaveAgnostic`, `tolerateSplitTies`; default ignores whitespace, beaming, comments, decoration aliases).
  - create `V/checks/index.js` (registry: `register(name, argSchema, fn)`, `getCheck`, `listChecks`, `runCheck(ctx, {name,...args})`, per-check `tune:` scoping) and `V/checks/parse.js`, `header.js`, `bars.js`, `notes.js` implementing the parse, header, bars and notes groups of app plan 5.4 (`parse.*`, `prescan.clean`, `header.*`, `bars.*`, `bar.duration`, `voices.*`, `notes.*`).
  - create `V/index.js` (public API: `createEngine(abcjs)` returning `analyze(text)`, `check(text, checks)`).
  - tests: `tests/js/compare.test.js`, `tests/js/checks-core.test.js`.
- **Steps**: implement registry first with arg-shape declarations (used later by `spec.js`), then the checks.
- **Acceptance criteria**
  - Each check has at least one passing and one failing test with an asserted message containing location ("Bar 3 has 5 beats; expected 4").
  - `tune: n` scoping tested on a 2-tune file; compare tests for enharmonic, octave-agnostic and ignored beaming.
  - `listChecks()` exposes names and arg schemas as data.
  - `npm test` green.
- **Review focus**: registry is the single vocabulary source; messages keyed in `en.json`; no content-specific logic in code.

## 12. ExtendedChecks ✅
Harmony, constructs, lyrics, playback and structure checks.

- **Depends on**: 11
- **Branch**: `feat/validators-extended-checks`
- **Commit**: `feat(validators): add harmony, construct, lyric and playback checks`
- **Files**
  - create `V/checks/harmony.js` (`bar.startsWithChordTone`, `chord.pitchClassSet`, `bass.rootOnBeatOne`, `bass.belowMelody`, `harmony.thirdAbove {ratio:0.8}` using letter-step distance 2 or 5), `constructs.js` (`has.*`, `repeats.balanced`, `variation.maxIdenticalBars`), `lyrics.js` (`lyrics.slotsMatchNotes`), `playback.js` (`midi.programs.distinct`, `midi.programs.inBank` reading `instruments.json`, `tempo.faster`, `source.changed`), `structure.js` (`structure.form`, `score.directive`); register all in `index.js`.
  - create `V/build.js` (scale/chord/interval truth tables, key spelling helper, pitch-class set comparison, root-position check) and `tests/js/build.test.js`.
  - tests: `tests/js/checks-extended.test.js`.
- **Steps**: implement each check with fixtures taken from the checkpoint and capstone criteria in content plan section 3 and 5.
- **Acceptance criteria**
  - Pass and fail test per check; build tests cover major scale pattern for all 12 roots, natural/harmonic minor, triads, G7, enharmonic acceptance and "F should be sharp in G major" feedback.
  - Third-above check passes a diatonic parallel-third example and fails a random line.
  - `npm test` green.
- **Review focus**: vocabulary covers every checkpoint criterion (reviewer cross-checks content plan checkpoints 2 to 9 against the registry list).

## 13. BookOperationsAndBookChecks ✅
Pure tune-book operations and the book-level checks.

- **Depends on**: 11
- **Branch**: `feat/validators-book`
- **Commit**: `feat(validators): add tune book operations and book checks`
- **Files**
  - create `V/book.js`: `splitTunes`, `mergeBooks`, `renumber`, `reorder`, `renameTitle`, `duplicate`, `deleteTune`, `buildIndex`, `normalizeBlankLines`, file-header preservation.
  - create `V/checks/book.js`: `book.xUnique`, `book.xConsecutive`, `book.tuneCount`, `book.required`, `book.consistentField`, `book.sorted`, `book.preserved` (title + note-sequence hash), `book.allRender`, `book.noBlankInTune`, `book.indexMatches`, `book.tunesDiffer`, `source.hasComment`.
  - tests: `tests/js/book.test.js`, `tests/js/checks-book.test.js`, fixtures `tests/js/fixtures/books/` (original messy books: glued tunes, duplicate X:, blank line inside a tune, header after K:, stray text).
- **Steps**: implement operations as text-to-text functions; checks reuse prescan and model.
- **Acceptance criteria**
  - Round-trip: `merge(split(book))` preserves all tunes (`book.preserved`); renumber yields X:1..n; reorder keeps tune text byte-identical; each defect fixture triggers exactly its code.
  - `book.tunesDiffer` requires differences in at least two of key, meter, tempo, mood as in capstone criterion 3.
  - `npm test` green.
- **Review focus**: operations never alter tune bodies; CRLF/LF preserved.

## 14. RubricFeedbackAndMessages ✅
Rubric engine and the feedback assembly used by all widgets.

- **Depends on**: 11
- **Branch**: `feat/validators-rubric-feedback`
- **Commit**: `feat(validators): add rubric engine and feedback assembly`
- **Files**
  - create `V/rubric.js` (`runRubric(ctx, items)`: required/stretch, weights, `passAt`, default 100% of required, checkpoint 70% weighted, per-item `failMessage` or the check message).
  - create `V/feedback.js` (per-defect list for `fix` with fixed/remaining and locations; per-blank map for `fill`; per-note for `build`/`staff`; hint ladder and show-solution rule after 3 failed checks; `completed_with_help` marking input).
  - extend `A/strings/en.json` with all check message keys (`bars.over`, `bars.under`, `repeat.open_without_close`, ...) and `A/js/core/i18n.js` (`t(key, params)` with `{name}` interpolation, missing key throws in tests and returns the key in production).
  - tests: `tests/js/rubric.test.js`, `tests/js/feedback.test.js`, `tests/js/i18n.test.js`, a test that every issue code and message key used by `V/**` exists in `en.json`.
- **Steps**: implement; add the key-coverage test by scanning the registry and prescan code lists.
- **Acceptance criteria**
  - Rubric tests: required item failing blocks pass; stretch adds bonus only; weighted 70% threshold; messages include location.
  - Key-coverage test fails if a code lacks a string.
  - `npm test` green.
- **Review focus**: messages concise, plain language, always name a location and an expectation.

## 15. ProgressRulesAndSpec ✅
Completion/unlock rules and build-time content spec validation.

- **Depends on**: 12, 13, 14
- **Branch**: `feat/validators-progress-rules-spec`
- **Commit**: `feat(validators): add progress rules and content spec validation`
- **Files**
  - create `V/progress-rules.js`: lesson complete when required steps passed; `completed_with_help` after 3 failed checks and skip; in-module sequential unlock; a module opens when all earlier modules' lessons are done; optional lessons (`optional: true`) never block; checkpoints pass at 70% weighted; review queue; status derived from steps and the current manifest (removed/added steps re-evaluate cleanly).
  - create `V/spec.js`: validates lesson front matter and every exercise block against the 14 per-type field tables (app plan 4.5), common fields, `audioAlt` rules, id convention (`<lessonId>-s<n>`), tokens only where allowed, check names and argument shapes looked up in the registry (`listChecks()`), `expect` codes valid.
  - tests: `tests/js/progress-rules.test.js`, `tests/js/spec.test.js` (a valid and an invalid example per type).
- **Steps**: implement; derive the per-type tables as data in `spec.js`, not as separate schema files.
- **Acceptance criteria**
  - Tests for: unlock order, optional lessons, checkpoint threshold boundary (69% fails, 70% passes), derived status after a step is added to content.
  - Spec rejects: unknown type, unknown check name, wrong arg shape, missing `audioAlt` on listen/ear/rhythm, id mismatch, more than 3 hints, instrument outside `instruments.json`.
  - `npm test` green.
- **Review focus**: spec table matches app plan 4.5 field-for-field; no JSON-schema dependency.

## 16. ContentCompiler ✅
Markdown + YAML to compiled JSON (`content:build`).

- **Depends on**: 15
- **Branch**: `feat/content-compiler`
- **Commit**: `feat(content): add markdown and yaml content compiler`
- **Files**
  - replace `tools/content-build.mjs`: reads `content/course.yml` and lesson files (`js-yaml` front matter, `markdown-it` with `html: false`), splits `## Key point` text blocks, fenced `exercise` YAML blocks and plain ```` ```abc ```` example blocks, validates through `V/spec.js`, runs the lint stage (task 17 hooks in; here a no-op placeholder function) and writes `A/content/manifest.json` (contentVersion hash, module/lesson index, `optional`, step ids and `required`, glossary index), `lessons/<id>.json`, `glossary.json`, `prompt-checklist.json`, `cheatsheets/*.html`, `samples/*.json`, `tunebooks/*.abc`.
  - create `tools/lib/compile.mjs` (pure functions used by build, lint and tests) and tiny sample content under `tests/js/fixtures/content/` (course.yml, 1 module, 2 lessons, 1 checkpoint).
  - create `tests/js/content-compiler.test.js`.
- **Steps**: implement; build writes only when lint (placeholder) is clean; resolve token defaults from `course.yml`.
- **Acceptance criteria**
  - `node tools/content-build.mjs --src tests/js/fixtures/content --out <tmp>` produces the documented files; raw HTML in Markdown is rejected; links other than `#/...` rejected; deterministic output (two runs give an identical hash).
  - With no `content/` directory the real `npm run content:build` still exits 0 and writes an empty-but-valid manifest (so CI stays green until task 27).
  - `npm test` green.
- **Review focus**: output matches app plan 4.4; no runtime Markdown/YAML parser needed; sanitization at build time.

## 17. ContentLint ✅
Generalize `docs/plan/tools/check-abc-snippets.js` into the full content lint and wire the snapshot test.

- **Depends on**: 16
- **Branch**: `feat/content-lint`
- **Commit**: `feat(content): add content lint with abc, bar and solution checks`
- **Files**
  - replace `tools/content-lint.mjs` (uses `tests/js/helpers`-style abcjs loader moved into `tools/lib/load-abcjs.mjs`, and the shared `V/` modules): checks per app plan 4.6: front matter + spec, structure (interleave: max 3 consecutive non-interactive blocks, at least 1 exercise per 3 key points, text block over ~120 words warns), every ABC snippet parses with zero abcjs warnings and zero prescan errors unless `expect: [codes]` (exact match), bar lengths per voice, solutions pass and starts fail for fix/write/fill/build, each accepted `fill` answer substituted and parsed, playback support (`%%MIDI program` in bank, perc voices have `K:clef=perc`), accessibility (`audioAlt`, image alt), personalization tokens, external-URL scan of `A/` (excluding vendor) and `content/` with an allowlist, glossary terms defined, prereqs exist.
  - wire the lint into `content-build.mjs` (build runs lint first); write `content-lint-report.json`.
  - create `tests/js/content.test.js`: runs the lint on the fixture content (clean) and on intentionally broken fixtures (each check fails as expected); manifest snapshot test with `tests/js/fixtures/manifest-snapshot.json` that fails when a published step id disappears (adding ids is allowed; update instruction in the failure message).
  - keep `docs/plan/tools/check-abc-snippets.js` untouched (planning aid).
- **Steps**: port logic; add checks; add broken fixtures; hook CI to upload the report.
- **Acceptance criteria**
  - `npm run content:lint` exits 0 on repo content and non-zero for each broken fixture (tested).
  - Re-running the old snippet check over the content plan's 15 snippets with the new lint yields the same (clean) result: add them as a fixture lesson in `tests/js/fixtures/content/`.
  - CI uploads `content-lint-report.json`.
- **Review focus**: lint and runtime share validators; each failure message names file, block and line; no false positives on the 15 plan snippets.

## 18. FrontendShellFoundation ✅
HTML shell, design tokens, core modules, bridge with mock, router and a navigable empty shell.

- **Depends on**: 4, 7
- **Branch**: `feat/frontend-shell`
- **Commit**: `feat(shell): add frontend shell, core modules and mock bridge`
- **Files**
  - replace `A/index.html` (CSP-compatible, `<script type="module">`, landmarks `header/nav/main/aside`, `aria-live` region, icon sprite without inline `style=`), `A/tokens.css` (light/dark tokens, contrast >= 4.5:1 text and 3:1 UI), `A/app.css` (two-pane layout with splitter, stacked below 900 px, min size 640x420).
  - create `A/js/bridge.js`, `A/js/bridge-mock.js` (in-memory implementation of the whole `Api` method set; `?mock=1` loads it; pattern of `Wassets\mock-api.js` and `waitForBridge` in `Wassets\app.js`).
  - create `A/js/core/util.js` (port `Wassets\util.js` as ES exports; add `announce()`), `core/store.js` (observable store), `core/i18n.js` (if not yet present from task 14, extend), `shell/router.js` (hash routes `#/home`, `#/lesson/<id>/<step>`, `#/sandbox`, `#/books`, `#/prompts`, `#/settings`), `shell/app.js` (boot: bridge, state, settings apply, theme, splitter with pointer capture, ResizeObserver hook, keyboard guards incl. Space `keyup` and `isTyping`, toolbar `pointerdown` focus trick; mine `Wassets\app.js` only for these pieces), `shell/nav.js` (top bar), `A/js/instruments.js` (reads `instruments.json`).
  - tests: `tests/js/store.test.js`, `tests/js/router.test.js` (pure route parse/format), `tests/js/bridge-mock.test.js` (mock API contract equals the Python public method list, read from a committed `tests/js/fixtures/api-methods.json` that `tests/test_api.py` also asserts).
- **Steps**: build shell; ensure the page works at `index.html?mock=1` in a normal browser; manual check in the real window via `uv run music-abc` once content build placeholder exists.
- **Acceptance criteria**
  - Node tests green; Python test asserting the `Api` method list equals `api-methods.json` green.
  - Manual (note in PR): `?mock=1` loads with no console error, theme switch works, route changes via Back/Forward, splitter drag works, layout stacks below 900 px.
  - Zero inline `style=` attributes in `index.html` (test greps).
- **Review focus**: CSP compliance (no inline scripts), mock and real bridge share one method set, no wildcat globals (`WC`).

## 19. EditorAndNotationFactories ✅
Per-container editor and notation factories ported from wildcat.

- **Depends on**: 10, 18
- **Branch**: `feat/editor-notation-factories`
- **Commit**: `feat(editor): add editor and notation factories`
- **Files**
  - create `A/js/editor/editor.js` from `Wassets\editor.js`: `createEditor(root)` (gutter, Tab via `execCommand` to keep undo, value written only on load, warning list with click-to-jump, inline markers from prescan plus abcjs, `lockedLines` support, `parseWarning` with tune line offset, `setValue/getValue/onChange/setMarkers/destroy`).
  - create `A/js/notation/notation.js` from `Wassets\notation.js`: `createNotation(root)` (abcjs render via `abc-engine`, three cursor types, click-to-seek, caret-to-selection via `rangeHighlight`, `staffWidthFor`, `setTimings` grouping), selection colour from tokens (no pickers), new `highlightRange(startChar, endChar, kind)` generalizing wildcat's `barsOfLine` walk over `engraver.staffgroups[].voices[].children[]`, `role="img"` with `aria-label` summary, ABC text view toggle.
  - CSS additions in `A/app.css` for editor/notation/markers.
  - create `tests/js/editor-pure.test.js` for pure helpers split out (`parseWarning`, line-offset mapping, locked-line mask) in `A/js/editor/editor-model.js`.
- **Steps**: port; make no module-level DOM captures; add a small demo route `#/dev/workbench` (dev only, removed in task 21 if superseded) or use `?mock=1` manual page.
- **Acceptance criteria**
  - Pure tests green (warning parsing from abcjs HTML strings, offset mapping, locked lines reject edits in the mask function).
  - Manual in `?mock=1`: two editors and two scores on one page work independently; highlight of two failing bars simultaneously; no console errors (note in PR).
  - `grep` shows no `document.getElementById('editor'|'paper'...)` singletons.
- **Review focus**: factory isolation, destroy cleanup of listeners, learner text only via `textContent`.

## 20. PlayerFactoryAudioManagerSnippet ✅
Player factory with chords/voices options, shared audio manager and snippet playback.

- **Depends on**: 10, 18
- **Branch**: `feat/player-factory-snippet`
- **Commit**: `feat(player): add player factory, audio manager and snippet playback`
- **Files**
  - create `A/js/player/player.js` from `Wassets\player.js`: `createPlayer()`; keep lazy primed synth, token-cancelled loads, `keep` re-render, warped timeline, loop restart, `registerAudioContext`+`resume`; add `configure({chordsOff, voicesOff})` into the `options` of `_ensureSynth` and into the "discard synth" condition; drop the `program` option for lessons (kept only as optional `defaultProgram` for the sandbox); `soundFontUrl: 'sf/'`; missing bank detection exposing `audioAvailable`.
  - create `A/js/player/audio-manager.js` (starting playback stops any other player, snippet or metronome) and `A/js/player/snippet.js` (`playSnippet(abc, {chordsOff, voicesOff, tempo, onEnd})` using `parseOnly(...)[0]` with `CreateSynth`, no DOM).
  - create `A/js/player/player-options.js` (pure: builds the abcjs `setUpAudio` options from `{chordsOff, voicesOff}` and warp, decides when to discard the synth).
  - tests: `tests/js/player-options.test.js` (option building, discard rules, `getMidiFile` checks that `voicesOff:[trackIndex]` and `chordsOff` behave using the model's `trackIndex`, per-voice `%%MIDI program` preserved when a default program is given).
- **Steps**: port, factory-ize, add plumbing; do not use `SynthController`.
- **Acceptance criteria**
  - Node tests green with the assertions above.
  - Manual with a sound bank (note in PR; reuse wildcat's via `MUSICABC_SOUNDBANK`): play/pause/stop/loop, tempo warp, starting a second player stops the first, snippet plays without touching the main tune; without a bank the player shows the disabled banner text, no exception.
- **Review focus**: no global singletons; AudioContext resumed on user gesture; no network fetch of samples.

## 21. WorkbenchComponent ✅
Editor + notation + player bar wired together, reusable by lessons, widgets and the sandbox.

- **Depends on**: 19, 20
- **Branch**: `feat/workbench-component`
- **Commit**: `feat(editor): add workbench component with player bar`
- **Files**
  - create `A/js/components/workbench.js`: `createWorkbench(root, opts)` extracted from wildcat `rerender`/`setupPlayer` flow (render, `player.setTune`, `setWarnings` with tune line offset, caret-to-selection, click-to-seek, debounced re-render, `keep` position), options `{readOnly, lockedLines, chords, tempo, showEditor, instrumentDefault}`; events `onChange`, `onRendered`; `highlight(ranges)`.
  - player bar: play/pause/stop/loop, tempo slider 25 to 300 %, Chords toggle, per-voice mute buttons (only for multi-voice tunes; names from `V:` `name=`/`snm=`, track index from `model.js`), "Loading sound..." with `aria-live`, banner when the bank is missing; shortcuts Space (outside inputs), Ctrl+Enter, Esc.
  - `A/js/components/example-block.js`: read-only ABC example (score + play button) used by lesson blocks.
  - CSS in `A/app.css`; tests `tests/js/workbench-pure.test.js` for the pure voice-list builder in `components/workbench-model.js`.
- **Steps**: implement and demo on a dev route; then remove any dev route left from task 19.
- **Acceptance criteria**
  - Pure tests: voice list for `%%score 2 1` maps button to the right `trackIndex`; single-voice tune shows no voice buttons.
  - Manual (note in PR): edit text re-renders and updates warnings; muting a voice mid-play resumes at the same position; two workbenches on one page do not cross-talk.
  - `npm test` green.
- **Review focus**: lifecycle (`destroy`), debouncing, accessibility names on every control.

## 22. LessonRuntimeAndExerciseEngine ✅
Lesson loading and rendering, the step runner and the exercise state machine.

- **Depends on**: 14, 15, 16, 21
- **Branch**: `feat/lesson-runtime-engine`
- **Commit**: `feat(lesson): add lesson loader, step runner and exercise engine`
- **Files**
  - create `A/js/lesson/loader.js` (fetch manifest and lesson JSON from the loopback server, in-memory cache), `lesson/lesson-view.js` (breadcrumb, key-point blocks, example blocks, collapsed previous steps re-openable), `lesson/step-runner.js` (reveal steps sequentially, completion rules via `progress-rules.js`, "completed with help", Alt+N/Alt+P, Ctrl+Enter check, Alt+H hint).
  - create `A/js/exercises/engine.js` (state machine idle/editing/checking/passed/failed/helped, attempts, hint ladder, show-solution after 3 fails or on request, result events) and the widget contract `mount(el, spec, ctx) -> {getAnswer, reset, destroy}` with a registry `exercises/types/index.js`.
  - feedback panel component (list of fixed/remaining, success text, aria-live announcements).
  - tests: `tests/js/engine.test.js` (pure transitions: attempts, hint ladder, solution unlock, help flag).
  - a trivial built-in test widget registered only under `?mock=1` to demo the contract.
- **Steps**: implement; wire route `#/lesson/<id>/<step>`; use fixture content built by `content:build` from `tests/js/fixtures/content` via an env var for the dev server/mock bridge.
- **Acceptance criteria**
  - Engine tests green (3 failures unlock solution; skip marks helped; passed is terminal until reset).
  - Manual with the fixture content under `?mock=1`: a lesson renders, steps reveal in order, route refresh keeps place.
  - A lesson with an unknown exercise type shows a visible error panel, not a blank screen.
- **Review focus**: widget contract is minimal and typed in JSDoc; step ids and states come from compiled content only.

## 23. ProgressWiringHomeAndSettings ✅
Persist progress through the bridge; home screen, progress map and settings panel.

- **Depends on**: 6, 22
- **Branch**: `feat/progress-home-settings`
- **Commit**: `feat(shell): wire progress persistence, home screen and settings`
- **Files**
  - create `A/js/shell/progress-client.js` (debounced 500 ms `progress_update`, flush on route change and `beforeunload`, applies returned slice to the store, shows the `notice` from corrupt-file recovery), `shell/home.js` (continue where you left off, module cards with progress rings, estimated time left), `shell/progress-map.js` (vertical path, lesson dots with 4 states, locked distinct but never hidden, outcome O1 to O6 "can do" summary placeholder), `shell/settings.js` (theme, cursor type, zoom, reduced motion, tap offset field, workspace folder via `choose_workspace`, reset progress with confirm, About with versions).
  - extend `bridge-mock.js` accordingly.
  - tests: `tests/js/progress-client.test.js` (debounce and flush with a fake bridge), `tests/js/home-model.test.js` (pure derivation of ring percentages and next-lesson).
- **Steps**: implement; settings round trip through `settings_update`.
- **Acceptance criteria**
  - Node tests green; settings changes persist across reload in the real app (manual) and in the mock (in-memory).
  - Reset-progress confirmation required; reset scope `all` and per module work (mock test).
  - Locked lessons show a reason, never hide.
- **Review focus**: no lost updates on fast navigation; progress contains no learner ABC.

## 24. ExerciseTypesChoiceGroup ✅
`qc`, `listen`, `match`, `order` widgets and the keyboard-operable drag/drop component.

- **Depends on**: 22
- **Branch**: `feat/exercises-choice-group`
- **Commit**: `feat(exercises): add qc, listen, match and order widgets`
- **Files**
  - create `A/js/exercises/types/qc.js` (single/multi/preference with `stores: style|instrument` into `personalization`, per-option explanation, reveal after 2 tries), `listen.js` (clip via `playSnippet`, `chordsOff`/`voicesOff`, `audioAlt` shown), `match.js` (pairs and categories), `order.js` (answer or constraints, `playback`, first-wrong-position feedback), `components/dnd.js` (pointer drag plus keyboard select/move with arrows and Move up/down buttons, reduced-motion safe, static incorrect marker instead of shake).
  - pure grading in `V/grade-choice.js` (qc/match/order grading) with `tests/js/grade-choice.test.js`.
- **Steps**: implement grading as pure functions first; widgets call them.
- **Acceptance criteria**
  - Grading tests cover exact id matching, multi-select, preference always passes, constraint-satisfaction ordering, categories with distractors.
  - Manual under `?mock=1` with a dev lesson containing each widget (fixture): keyboard-only operation of match and order works; focus ring visible; feedback announced via the live region.
  - `npm test` green.
- **Review focus**: no color-only feedback; `audioAlt` always reachable; spec field names exactly as app plan 4.5.

## 25. ExerciseTypesEditingGroup ✅
`live`, `fill`, `fix`, `write` widgets backed by the workbench and the validators.

- **Depends on**: 12, 22
- **Branch**: `feat/exercises-editing-group`
- **Commit**: `feat(exercises): add live, fill, fix and write widgets`
- **Files**
  - create `A/js/exercises/types/live.js` (goal checks or changed-plus-ack, diff vs start on pass), `fill.js` (inline `@{b}` blanks, exact/regex/choices, normalization, per-blank green/red, text and icon), `fix.js` (defects list with fixed/remaining and highlighted bars/lines via `highlightRange`, hidden defects, `compareToSolution`), `write.js` (template with locked lines, rubric via `runRubric`, stretch bonus, per-criterion list).
  - pure `V/grade-edit.js` composing checks/rubric/compare per type with `tests/js/grade-edit.test.js` (fixtures from content plan 1.2 FIX missing `K:`, 3.2 bar total, 5.2 missing bracket).
  - small `components/diff.js` (line diff, pure) + test.
- **Steps**: grading in pure modules, widgets thin; show feedback through the shared panel.
- **Acceptance criteria**
  - Tests: `fix` passes only when all defects resolved AND no prescan/parse warnings AND no new defect; `fill` rejects wrong-case notes; `write` rubric required/stretch semantics; locked lines cannot be edited (editor mask).
  - Manual under `?mock=1` with a fixture lesson of each type; solution reveal after 3 fails.
  - `npm test` green.
- **Review focus**: learner text never via `innerHTML`; defect ids are content-defined; feedback names bar/line numbers.

## 26. SandboxAndTuneLibrary ✅
Free playground, My Tunes library, explicit Import button, cheat sheet panel.

- **Depends on**: 8, 21, 23
- **Branch**: `feat/sandbox-tune-library`
- **Commit**: `feat(tools): add sandbox, tune library and import button`
- **Files**
  - create `A/js/tools/sandbox.js` (workbench plus New tune, Save, Save as, tune/book list from `workspace_list`, Reveal in Explorer, Export via `export_dialog`, unsaved-changes prompt on route change and (via `app.py` callback) on window close, optional "default instrument" for voices without `%%MIDI program`), **"Import..." button** calling `import_dialog()` then saving the returned text into the workspace through `tune_save` (name collision handled by the bridge), `components/dialog.js`, `components/toast.js`, `tools/cheatsheet.js` (Ctrl+/ panel, content from `cheatsheets/*.html` when present).
  - modify `P/app.py` only if the unsaved-buffer close prompt needs a JS callback hook (`window.mabc.hasUnsaved()` query before close); keep it minimal and covered in `tests/test_app_pure.py`.
  - tests: `tests/js/sandbox-model.test.js` (dirty tracking, suggested-name from `T:` title), extend `tests/test_api.py` if a method needs adjusting.
  - remove the temporary mock-gated `#/dev/workbench` demo kept by task 21 (`js/dev/dev-workbench.js`, the `dev` route in `shell/router.js`/`shell/views.js` and its router test, `dev.*` strings, `.dev-*` CSS); keep `core/abcjs-loader.js`.
- **Steps**: implement; verify the flow `Import... -> list shows it -> open -> edit -> save` in the real app.
- **Acceptance criteria**
  - Node tests green; Python suite green.
  - Manual (note in PR): Import button opens the native dialog and adds a `.abc` file to the workspace; there is NO drag-and-drop handling anywhere (`grep -rn "dragover\|ondrop\|'drop'" A/js/tools A/js/shell` returns nothing for file drops; `dnd.js` internal list reordering is unrelated).
  - Unsaved edits prompt on navigation; Ctrl+S saves.
- **Review focus**: ids not paths; import goes only through the dialog; atomic save; encoding preserved.

## 27. FirstVerticalSliceModule1 ✅
Module 1 content end to end plus the manual listening check, proving the whole pipeline.

- **Depends on**: 17, 24, 25, 26
- **Branch**: `feat/content-module-1-slice`
- **Commit**: `feat(content): add module 1 lessons and course skeleton`
- **Files**
  - create `content/course.yml` (all 10 modules with titles, estimated minutes, token defaults `style`/`instrument`; later modules listed with `lessons: []` until authored, or marked `planned` so the manifest stays valid), `content/m01-orientation/01-what-you-will-do.md`, `02-anatomy-of-a-tune.md`, `03-first-tune.md` (content plan 1.1 to 1.3: qc, listen, live, match, fill, fix, write, qc), `content/data/glossary.yml` (terms for module 1), `content/data/cheatsheets/m01.md`.
  - lesson 1.3 saves the tune with `book_append("books/My Tune Book.abc", abc)` through a "Save to My Tune Book" button in the `write` widget (`saveTo: book` option added to `spec.js` and `write.js`).
  - modify the manifest snapshot fixture to include the new step ids.
  - create `tools/smoke.md` (manual checklist: load, play each lesson, pass each step, wrong-answer feedback, restart app and see progress, listen check for 1.1 and 1.3 with the real sound bank).
  - tests: extend `tests/js/content.test.js` (all module 1 solutions pass, starts fail).
- **Steps**: author per content plan with finalized wording; run lint; run the app and complete Module 1 by hand.
- **Acceptance criteria**
  - `npm run content:lint` and `content:build` green; every module 1 ABC block clean; steps have `audioAlt` where audio is needed.
  - Manual smoke checklist executed and results pasted in the PR (including the audio listening check).
  - Module 1 is completable in the real app and progress survives restart; the saved tune appears in `My Tune Book.abc` with `X:` assigned.
- **Review focus**: interleaving (no more than 3 consecutive non-interactive blocks), concise wording, genre-neutral examples, the personalization choice in 1.1 step 4 actually stored.

## 28. BuildAndEarExercises ✅
`build` and `ear` widgets with the keyboard graphic.

- **Depends on**: 22, 27
- **Branch**: `feat/exercises-build-ear`
- **Commit**: `feat(exercises): add build and ear widgets with piano component`
- **Files**
  - create `A/js/components/piano.js` (keyboard graphic, click/keyboard select, accessible names), `A/js/exercises/types/build.js` (typed/keyboard/staff-less input, per-note feedback), `ear.js` (rounds, `passAt`, per-category accuracy sent to `record_ear`, replay shows staff and ABC, `audioAlt` read-and-answer variant).
  - create `V/ear.js` (mulberry32 seeded RNG, generators for interval/chord/scale/mode/progression/direction, clip builder `[CE]` vs `C E`, accuracy bookkeeping) and `tests/js/ear.test.js`; `tests/js/build-widget-model.test.js` for build grading glue.
  - add a demo lesson to `tests/js/fixtures/content/` for each widget.
- **Steps**: pure modules first; widgets; manual listen.
- **Acceptance criteria**
  - Tests: same seed gives the same questions; generated clips parse with zero warnings (`M:none`); ear truth tables for all kinds; build accepts any octave/voicing unless `rootPosition`.
  - Manual: play each ear kind with the sound bank; keyboard-only answer works (PR note).
  - `npm test` and lint green.
- **Review focus**: clips use only bank instruments; accuracy persisted via bridge only as counts.

## 29. RhythmExercise ✅
Metronome, tap pad and the `rhythm` widget with accessible fallback.

- **Depends on**: 22, 27
- **Branch**: `feat/exercise-rhythm`
- **Commit**: `feat(exercises): add rhythm tap widget and metronome`
- **Files**
  - create `A/js/player/metronome.js` (WebAudio oscillator click, count-in bars, accent on beat 1, scheduling from `AudioContext.currentTime`, registered with the audio manager), `A/js/components/tap-pad.js` (Space/click, `performance.now()`), `V/rhythm.js` (align to first tap, adaptive tolerance default 120 ms, `minHitRatio` 0.8, hit/miss/early/late classification, calibration offset), `A/js/exercises/types/rhythm.js` (timeline view, pattern-picker fallback from `fallbackOptions`, skip allowed), a 4-tap calibration control in settings writing `tap_offset_ms`.
  - tests: `tests/js/rhythm.test.js` (perfect taps, constant offset, jitter within/over tolerance, missing taps, extra taps, offset calibration).
- **Steps**: pure evaluation first; widget; calibration.
- **Acceptance criteria**
  - Tests green as above; fallback option answer passes without any tap.
  - Manual: tap along in the real window; calibration changes the stored offset (PR note).
  - Never blocks progress: skip marks `completed_with_help` (engine test reused).
- **Review focus**: scheduling not driven by `setTimeout` drift; no timers imposed on the learner.

## 30. StaffExercise ✅
Pure pitch mapping, the staff input overlay and the `staff` widget (costliest widget, scheduled late, fallback always on).

- **Depends on**: 22, 27
- **Branch**: `feat/exercise-staff`
- **Commit**: `feat(exercises): add staff input widget and pitch mapping`
- **Files**
  - create `V/staff.js` (y-to-pitch for treble/bass, ledger lines, accidental palette, pitch to ABC spelling given key) and `tests/js/staff.test.js`.
  - create `A/js/components/staff-input.js` (SVG overlay hooked into `notation` via an overlay hook, click to place, keyboard alternative: arrows move cursor line/space, Enter places, Delete removes) and `A/js/exercises/types/staff.js` (`place` and `name` modes, `ordered`, `rhythm?`, choice-button fallback on by default, shows produced ABC, wrong notes highlighted with expected name).
  - add the overlay hook to `A/js/notation/notation.js` (minimal, documented).
- **Steps**: pure mapping with tests; overlay; widget; fallback.
- **Acceptance criteria**
  - Tests: every line/space and ledger position for both clefs maps to the right MIDI and letter; spelling in `K:D` gives `^F` handling; name mode exact letter+octave.
  - Manual: place E4/G4/B4, keyboard-only placement, and the choice-button fallback completes the same step (PR note).
  - `npm test` green.
- **Review focus**: no lesson can depend on placement (fallback visible by default); stable overlay after re-render and zoom.

## 31. PromptScoreAndPromptExercise ✅
Prompt checklist scoring, output validation helpers and the `prompt` widget.

- **Depends on**: 25
- **Branch**: `feat/prompt-score-exercise`
- **Commit**: `feat(exercises): add prompt scoring and prompt widget`
- **Files**
  - create `content/data/prompt-checklist.yml` (items from content plan 9.2: goal/style, key+mode, meter+tempo, length+form, voices+programs, constraints, format, metadata, extras; with regexes, keyword sets, hints, weights, `required` flags) and compile it to `prompt-checklist.json` (extend the compiler if needed).
  - create `V/prompt-score.js` (`scorePrompt(text, checklist, ids)` returning per-item `{present, evidence, hint}` and a coaching score; `stripFences(text)`; `validateOutput(text)` using prescan, parse, bars and header checks and listing problems in plain language).
  - create `A/js/exercises/types/prompt.js` (modes `write`, `repair`, `followup`; checklist panel; paste box; fence stripping; output report; "Fix it" routes to a fix-style editor; `referencePrompt` comparison; "Copy prompt" via clipboard; no network).
  - tests: `tests/js/prompt-score.test.js` with a corpus of at least 8 good and 8 bad prompts (including the content plan reference prompt scoring 9/9 and "make it nice" scoring low), fence/chatter stripping cases.
- **Steps**: data first, scorer, widget.
- **Acceptance criteria**
  - Corpus tests green; the reference prompt hits every item; regexes tested against negatives (no false positive on unrelated numbers).
  - `validateOutput` flags: code fences, chatter, bar over/under, duplicate `K:`, missing `X:`.
  - Lint green with a fixture lesson containing a `prompt` step.
- **Review focus**: coaching score is never a gate unless `requiredItems`; rules live in data not code.

## 32. TunebookManagerAndBookExercise ✅
Tune-list manager UI over a book file and the `book` widget.

- **Depends on**: 13, 26
- **Branch**: `feat/tunebook-manager-book-exercise`
- **Commit**: `feat(tools): add tunebook manager and book exercise widget`
- **Files**
  - create `A/js/tools/tunebook-manager.js` (tune list with reorder via `dnd.js` and Move up/down, rename title, delete, duplicate, split to new file, merge another book, renumber, generate index; preview then atomic write; a timestamped `.abc.bak` before split/merge/renumber via a new bridge method `book_backup(id)` (add to `api.py`, `api-methods.json`, mock and tests); file-level editor; **"Import..." button** to bring a book in), route `#/books`.
  - create `A/js/exercises/types/book.js` (fixture `file` from `data/tunebooks/*.abc` or `startingAbc`, tools allowed per spec, rubric of `book.*` checks, per-tune pass/fail table and file-level messages).
  - tests: `tests/js/tunebook-model.test.js` (UI-model glue over `book.js`), Python `tests/test_api.py` additions for `book_backup`.
- **Steps**: implement manager on top of `book.js`; widget embeds the manager with a restricted toolset.
- **Acceptance criteria**
  - Python and Node tests green; backup file created before a bulk operation (test).
  - Manual: reorder with mouse and keyboard, renumber rewrites `X:`, all tunes still render; content-plan 8.3 flow works (PR note).
- **Review focus**: manager and grader share `book.js`; no destructive operation without preview or backup.

## 33. ContentModule2Pitch ✅
Author Module 2 (4 lessons) and Checkpoint 2.

- **Depends on**: 28, 30
- **Branch**: `feat/content-module-2`
- **Commit**: `feat(content): add module 2 pitch and the staff`
- **Files**: `content/m02-pitch/01-notes-letters-staff.md`, `02-octaves.md`, `03-clefs-bass-staff.md`, `04-steps-semitones-keyboard.md`, `checkpoint.md` (ids `m2-l1`..`m2-l4`, `m2-cp`, content plan section 3 module 2, including the checkpoint `STAFF`/`FIX`/`WRITE` with weights); glossary terms; cheat sheet `content/data/cheatsheets/m02.md`; snapshot fixture update; tests extension in `tests/js/content.test.js` as needed.
- **Steps**: author each lesson (key point, then step, never more than 3 consecutive non-interactive blocks); every ABC from the content plan reused or improved and linted; `audioAlt` on all audio steps.
- **Acceptance criteria**
  - `npm run content:lint` green; solutions pass and starts fail; every `staff` step has the choice fallback; clefs lesson shows the same pitches in both clefs (checked by compare in a test).
  - Manual: complete Module 2 in the app, checkpoint passes at 70% (PR note).
- **Review focus**: concision, theory term and ABC spelling taught together, the checkpoint criteria equal content plan 3 checkpoint 2.

## 34. ContentModule3Rhythm ✅
Author Module 3 (5 lessons) and Checkpoint 3.

- **Depends on**: 29, 33
- **Branch**: `feat/content-module-3`
- **Commit**: `feat(content): add module 3 rhythm and meter`
- **Files**: `content/m03-rhythm/01-beat-note-values.md` to `05-tempo-beaming.md`, `checkpoint.md` (ids `m3-l1`..`m3-l5`, `m3-cp`); rhythm steps with `fallbackOptions`; pickup example (short first bar is intentional: bar check passes via the pickup rule); glossary and cheat sheet `m03`; snapshot update.
- **Steps**: as task 33; the 3.3 pickup and 3.4 tie across the bar examples must lint clean.
- **Acceptance criteria**
  - Lint green, including bar-length per voice and `expect` codes only on seeded defects; every `rhythm` step has a fallback and `audioAlt`; checkpoint 3 uses `rhythm` + three bar-length `fix` defects + a 6/8 `write` with a rest and a dotted rhythm.
  - Manual: complete Module 3 in the app; Module 4 onwards unlock freely after it (PR note).
- **Review focus**: bar totals correct in every example (6/8, 3/4), tap steps never block.

## 35. ContentModule4KeysScales ✅
Author Module 4 (5 lessons, 4.5 optional) and Checkpoint 4.

- **Depends on**: 34
- **Branch**: `feat/content-module-4`
- **Commit**: `feat(content): add module 4 accidentals, keys and scales`
- **Files**: `content/m04-keys-scales/01-sharps-flats-naturals.md` to `05-modes-taste.md` (`m4-l5` with `optional: true`), `checkpoint.md` (`m4-cp`); key-signature mapping cards (C 0, G 1#, D 2#, A 3#, E 4#, F 1b, Bb 2b, Eb 3b, Ab 4b); glossary and cheat sheet; snapshot update.
- **Steps**: as task 33; scales via `build`; mode steps use only descriptive options.
- **Acceptance criteria**
  - Lint green; `m4-l5` marked optional and does not block module completion (progress-rules test fixture or manifest assertion); checkpoint `BUILD` Bb major validated by semitone pattern with enharmonic option documented.
  - Manual: complete Module 4 (PR note).
- **Review focus**: accidental-scope explanation correct (`E ^F F G | F4`), key signatures up to 4 sharps/flats.

## 36. ContentModule5IntervalsChords ✅
Author Module 5 (5 lessons) and Checkpoint 5.

- **Depends on**: 35
- **Branch**: `feat/content-module-5`
- **Commit**: `feat(content): add module 5 intervals and chords`
- **Files**: `content/m05-intervals-chords/01-intervals.md` to `05-progressions.md`, `checkpoint.md` (`m5-l1`..`m5-l5`, `m5-cp`); triad snippet with `L:1/2` and `[CEG] [FAc]`; `5.4` chords toggle step (`chords: off` first listen via spec option); progression `WRITE` rubric `bar.startsWithChordTone`; glossary; cheat sheet.
- **Steps**: as task 33; ear pools restricted to intervals/chords taught so far.
- **Acceptance criteria**
  - Lint green; ear steps have `audioAlt`; checkpoint criteria equal content plan checkpoint 5 (4 intervals, Am and F chords, 4-bar melody over a progression).
  - Manual listen to 5.4 with chords on and off using the real bank (PR note).
- **Review focus**: chord bracket vs chord symbol distinction, symbols before the note.

## 37. ContentModule6ShapingMelody ✅
Author Module 6 (5 lessons) and Checkpoint 6.

- **Depends on**: 36
- **Branch**: `feat/content-module-6`
- **Commit**: `feat(content): add module 6 shaping a melody`
- **Files**: `content/m06-shaping-melody/01-repeats-endings.md` to `05-phrase-form.md`, `checkpoint.md` (`m6-l1`..`m6-l5`, `m6-cp`); lyrics lesson uses `lyrics.slotsMatchNotes`; decoration lesson lists only audible decorations (`!fermata!` and `~` marked visual-only); 6.5 template with locked structure; cheat sheet.
- **Steps**: as task 33; checkpoint `FIX` has four seeded defects with `expect` codes declared.
- **Acceptance criteria**
  - Lint green; every decoration in playable examples is audible or called visual-only in the text; 16-bar template solution passes the rubric (A A' B A, ends on tonic) and the starting template fails.
  - Manual: complete Module 6 (PR note).
- **Review focus**: tie vs slur wording, triplet bar totals, lyric counting with `_` and `*`.

## 38. ContentModule7VoicesInstruments ✅
Author Module 7 (5 lessons, 7.5 optional) and Checkpoint 7.

- **Depends on**: 37
- **Branch**: `feat/content-module-7`
- **Commit**: `feat(content): add module 7 voices and instruments`
- **Files**: `content/m07-voices-instruments/01-texture.md` to `05-drums.md` (`m7-l5` optional), `checkpoint.md` (`m7-cp`); prebuilt 3-voice tune for mute/unmute; instrument steps use only the 26 programs; drum snippet with `K:clef=perc`, `drummap` and `%%MIDI channel 10`; checkpoint rubric `%%score`, 3 voices, distinct programs in bank, aligned bars, `bass.belowMelody`; cheat sheet.
- **Steps**: as task 33; verify with the model that `voicesOff` indexes match the `%%score` order used in each prebuilt tune.
- **Acceptance criteria**
  - Lint green (including `PERC_NEEDS_K_CLEF` absent in valid drum examples and present in the seeded defect); a Node test asserts via `setUpAudio` that each voice of the 7.3 example gets its intended program.
  - Manual listening check of 7.1 (mute per voice) and 7.3 (instrument change) in the real app with the bank (PR note).
- **Review focus**: no global instrument override in lessons; register advice sound; drum voice playing.

## 39. ContentModule8TuneBooks ✅
Author Module 8 (4 lessons) and Checkpoint 8, with original book fixtures.

- **Depends on**: 32, 38
- **Branch**: `feat/content-module-8`
- **Commit**: `feat(content): add module 8 managing tune books`
- **Files**: `content/m08-tune-books/01-many-tunes-one-file.md` to `04-splitting-merging-cleaning.md`, `checkpoint.md` (`m8-l1`..`m8-l4`, `m8-cp`); `content/data/tunebooks/*.abc` (original fixtures: 3-tune book in 6/8, 3/4, 4/4; messy books with glued tunes, duplicate X:, blank line inside a tune, header after `K:`; two 2-tune books to merge; checkpoint messy 4-tune file); 8.3 `ORDER` step; index `FILL`; cheat sheet.
- **Steps**: as task 33; seeded defects declare `expect`; fixtures authored fresh (never copied from the sample ZIPs).
- **Acceptance criteria**
  - Lint green; for each `book` exercise the reference solution (committed alongside as `solution`) passes all rubric checks and the starting file fails the declared ones; `book.preserved` holds for merge/split tasks.
  - Lesson 1.3's saved tune is usable in 8.1 (`My Tune Book.abc` flow, PR note with manual run).
- **Review focus**: genre-neutral `R:` values (waltz, march, ballad), originality of fixtures.

## 40. PromptWorkshopTool ✅
Standalone prompt workshop (paste-only AI) reachable from the top bar.

- **Depends on**: 31, 26
- **Branch**: `feat/prompt-workshop`
- **Commit**: `feat(tools): add prompt workshop`
- **Files**
  - create `A/js/tools/prompt-workshop.js` and route `#/prompts`: prompt editor with live checklist (from `prompt-checklist.json`), "Copy prompt", paste panel with fence stripping and the output report, render/play of the pasted tune in a workbench, "Repair here" (editable workbench with live validators), "Save to workspace" through `tune_save`/`book_append`; explicit notice that nothing is sent anywhere.
  - create `content/data/ai-output-samples/*.abc` (original seeded-defect outputs: fences, chatter, bar over/under, duplicate `K:`, missing `X:`, voices out of alignment, invalid decoration) with `expect` codes declared; extend lint and compiler to handle `samples/*.json`.
  - tests: `tests/js/prompt-samples.test.js` (each sample is classified as expected by `validateOutput`, repaired solution passes), `tests/js/prompt-workshop-model.test.js`.
- **Steps**: build tool on the existing scorer and workbench; add samples.
- **Acceptance criteria**
  - Tests green; the tool works with no network (static scan from task 17 stays green).
  - Manual: score a prompt, paste a fenced output, repair, listen, save (PR note).
- **Review focus**: no remote call, no API key field; pasted text only via `textContent` or abcjs.

## 41. ContentModule9WritingWithAi ✅
Author Module 9 (5 lessons) and Checkpoint 9.

- **Depends on**: 39, 40, 46
- **Branch**: `feat/content-module-9`
- **Commit**: `feat(content): add module 9 writing abc with ai`
- **Files**: `content/m09-writing-with-ai/01-ai-strengths-weaknesses.md` to `05-ai-tutor-and-tunebooks.md`, `checkpoint.md` (`m9-l1`..`m9-l5`, `m9-cp`); `prompt` steps referencing the checklist and `outputSamples`; 9.3 repair `FIX` on provided samples; 9.5 prompt for a 3-tune book plus `BOOK` repair of a provided output; checkpoint passes at >= 7/9 checklist items and valid output (2 voices); `{{style}}`/`{{instrument}}` tokens only in prompt text with defaults; cheat sheet.
- **Steps**: as task 33; no step needs a network. `prompt` steps send to Claude through task 46's "Send to Claude" button, and lessons are written around it. Provided samples stay for repair steps, and Skip and Show solution keep steps finishable without a key. The advice on AI limits applies to the button's answers.
- **Acceptance criteria**
  - Lint green; every sample referenced exists and is classified as declared; token defaults resolve when personalization is unset (test with the compiler).
  - Manual: complete Module 9 offline with provided samples (PR note).
- **Review focus**: advice on AI limits accurate and neutral about vendors; the example prompt scores 9/9.

## 42. CapstoneModule10 ✅
Author Module 10, the capstone validator configuration and the "can do" summary.

- **Depends on**: 41
- **Branch**: `feat/capstone-module-10`
- **Commit**: `feat(content): add capstone module and final summary`
- **Files**: `content/m10-capstone/01-plan-your-book.md`, `02-build-polish-ship.md` (`m10-l1`, `m10-l2`, kind `capstone`); capstone rubric as data using `book.*`, per-tune `tune:` scoped checks (tune A >= 16 bars with repeat, tie or slur, decoration, chord symbols; tune B >= 2 voices, `%%score`, distinct programs, aligned bars, bass below melody; tune C `source.hasComment {prefix: "% PROMPT:"}` or `N:` plus a "what I changed" note), header requirements, `book.tunesDiffer`, all render; self-review checklist (`qc` multi, honor system) and a reflection question; export via `export_dialog`; extend `A/js/shell/progress-map.js` with the final outcome O1 to O6 "can do" summary mapped to the passed exercises (data from manifest `outcomes`); `set_capstone` progress op wired.
  - tests: `tests/js/capstone.test.js` with a complete passing sample book and one failing sample per required criterion.
- **Steps**: author; build fixtures; wire summary.
- **Acceptance criteria**
  - Capstone tests green (each criterion has a failing fixture); lint green; manual: build and export a capstone book, open the exported file in another ABC tool/wildcat if available (PR note).
  - Summary lists each outcome with the exercises that proved it.
- **Review focus**: criteria equal content plan section 5; stretch items bonus only.

## 43. AccessibilityAndThemePolish ✅
Close the accessibility, contrast and motion requirements across the app.

- **Depends on**: 42
- **Branch**: `feat/a11y-theme-polish`
- **Commit**: `feat(shell): polish accessibility, themes and motion`
- **Files**: modify `A/tokens.css`, `A/app.css`, shell, widgets as needed; create `tools/a11y-contrast.mjs` (computes token contrast ratios for both themes and cursor colours; used by a test), `tests/js/contrast.test.js`, `tests/js/a11y-static.test.js` (static checks over built HTML strings: every button/control has an accessible name, `role="img"` scores have `aria-label`, landmarks present); extend `tools/smoke.md` with the NVDA checklist (one lesson per widget family) and keyboard-only pass; `?` shortcuts list overlay; `prefers-reduced-motion` handling (no animated scroll, static incorrect marker); UI zoom setting and Ctrl +/- ; min target 32 px.
- **Steps**: audit using the checklist in app plan 8.3, fix findings, record the manual results.
- **Acceptance criteria**
  - Contrast test: text >= 4.5:1 and UI/cursor >= 3:1 in light and dark.
  - Every non-audio alternative present (lint already enforces `audioAlt`); keyboard-only completion of one lesson per widget family recorded in the PR.
  - `npm test`, lint and Python suite green.
- **Review focus**: never color alone for pass/fail; focus order logical; reduced motion honored.

## 44. PackagingSoundbankInstaller ✅
Sound bank tool, PyInstaller spec, Inno Setup script and build script.

- **Depends on**: 43
- **Branch**: `feat/packaging-installer`
- **Commit**: `feat(installer): add soundbank tool, pyinstaller spec and inno setup`
- **Files**: create `tools/make_soundbank.py` (port `W\tools\make_soundbank.py`; package paths; reads mapping from `soundbank.py`; runs under the throwaway Python 3.12 env; no hard-coded `..\media-stack` fallback), `build.ps1` (port: `uv sync --frozen`; `npm ci && npm run content:build`; ensure sound bank with probe `assets/soundbank/acoustic_grand_piano-mp3/C4.mp3`, env `MUSICABC_SOUNDFONT`; PyInstaller; Inno Setup with `/DAppVersion`), `installer/MusicABC.spec` (port: datas = whole `assets` incl. compiled content, vendored abcjs and bank under `music_abc/assets`; `collect_data_files("webview")`; hiddenimports `clr`, `webview.platforms.edgechromium`, `webview.platforms.winforms`; `anthropic` and its dependencies collected for task 46's lazy import, and the frozen app's assistant checked once with a real key), `installer/MusicABC.iss` (port: per-machine, WebView2 check with link, Start-menu shortcut, new AppId GUID, GeneralUser-GS license included; **no `[Registry]` block, no `ChangesAssociations`, no file-association task**; uninstall leaves the workspace and `%APPDATA%` alone), `installer/version_info.txt`, `installer/GeneralUser-GS-LICENSE.txt`, icon.
  - tests: `tests/test_packaging.py` (spec and iss parsed as text: no `[Registry]`, no association strings, `AppVersion` from `pyproject`; `make_soundbank` mapping import test without heavy deps).
- **Steps**: port; build locally on Windows; run the frozen exe through `tools/smoke.md`.
- **Acceptance criteria**
  - `build.ps1` completes locally producing the installer (PR notes size and a screenshot-free smoke result: app starts, lesson plays audio, progress persists, import button works, second instance blocked).
  - CI (unchanged) green; no installer or bank committed.
- **Review focus**: no association registry code; uninstall preserves learner data; license file shipped.

## 45. ReleaseDocsAndReadme ✅
README, contributor and release documentation, final checks.

- **Depends on**: 44
- **Branch**: `docs/readme-release`
- **Commit**: `docs(docs): add readme and release guide`
- **Files**: `README.md` (what it is, screenshots optional, install, run from source, sound bank setup incl. `MUSICABC_SOUNDBANK` shortcut and SoundFont link, Node 24 and uv prerequisites, commands `uv run music-abc`, `npm test`, `npm run content:lint|build`, content authoring guide: lesson format and check vocabulary pointers, how to add a lesson, import via the Import button, data locations, privacy statement: offline by default, no telemetry; the Claude assistant (task 46) sends only the prompt (and chosen tune text) to Anthropic on an explicit Send click, needs the learner's own API key, is billed to the learner's own API account, and stores an entered key encrypted for the current Windows user), `docs/RELEASING.md` (version bump, content lint, smoke checklist run, `build.ps1`, GitHub release with the installer, optional release workflow note), `docs/CONTRIBUTING.md` (branch/commit/PR rules from goal.md, task-plan conventions, test commands), `docs/content-authoring.md` (front matter, exercise fields table link to app plan 4.5, tips), update `docs/plan` status lines if needed; `LICENSE` third-party notices (abcjs MIT, GeneralUser GS).
- **Steps**: write docs from the implemented behaviour; verify every command in the README on a clean checkout.
- **Acceptance criteria**
  - Commands in the README copy-paste successfully (verified and noted in the PR); links resolve; no mention of drag-and-drop import or a file association as features.
  - CI green.
- **Review focus**: accuracy against the code, offline/privacy claims true, license notices complete.

## 46. ClaudeAssistant ✅
A "Send to Claude" action on every prompt input (the prompt workshop and `prompt` steps). It sends the learner's prompt to the Claude API with the learner's own API key and puts the answer in the output area. Owner decisions on 2026-12-01: first that it be added, then that it be **required, not optional** ("a prompt box that can't be processed by AI makes no sense"). The task keeps its number so other ids stay stable, but it is scheduled **after 40 and before 41**, so Module 9 is written around it.

- **Depends on**: 40 (and 3, 7, 23: settings, bridge, settings screen)
- **Branch**: `feat/ai-assistant`
- **Commit**: `feat(tools): add claude assistant to prompt inputs`
- **Decisions this task implements**
  - **Required, no toggle.** The assistant is active whenever a credential is configured. Settings has only the key field (Save, Remove) and a status line.
    - Without a credential, every prompt input shows "Add your Claude API key in Settings to send prompts" with a link to Settings, and Send is disabled. Checklist coaching still works while the learner types.
    - The app makes network calls only when the learner clicks Send. There are no background or startup calls, so the rest of the app stays offline.
  - **Primary action.** "Send to Claude" is the main button next to every prompt box. "Copy prompt" may stay as a secondary action.
    - The answer lands in the output area, which is the existing paste box, and the existing Check, report and repair flow runs on it unchanged.
    - The paste box stays, because provided AI-output samples and repair exercises still load through it.
  - **Provider and model:** Claude, through the official Anthropic Python SDK (`anthropic`), called from Python only. The model is `claude-opus-5-5`, stored as setting `ai_model` with that default (no other model is offered in the UI for v1; alternatives may come later).
  - **Request shape:** adaptive thinking (the model's default), `output_config.effort` set explicitly (start at `medium`; tune it in the manual check), `max_tokens` 16000, non-streaming.
  - **Refusals:** server-side fallbacks with `fallbacks: "default"` (beta `server-side-fallback-2026-07-01`). Always check `stop_reason` before reading `content`; on `refusal` show a plain message.
  - **The answer is not cleaned or fixed by the app.** The raw answer goes through the same `stripFences`, `validateOutput`, report and repair flow as a pasted answer. Module 9 teaches spotting AI mistakes, so the learner sees what the model returned.
  - **What is sent:** only the prompt text, plus in repair and follow-up modes the tune text the learner chose to include. No progress, settings, file names, paths or other tunes. A short fixed system prompt asks for ABC 2.1 only.
  - **Credentials:** a key the learner enters in Settings, or the SDK's own resolution (`ANTHROPIC_API_KEY`, or an `ant auth login` profile).
    - An entered key is encrypted with Windows DPAPI (`CryptProtectData` via `ctypes`, current user) and stored in `local_dir()/ai-key.bin`.
    - The key is never in `settings.json` and never logged or echoed in errors.
    - It is never sent to JS: JS sees only `{configured, source: "env" | "profile" | "settings" | "none"}`.
    - "Remove key" deletes the file.
  - **Consent, once:** before the first send, a one-time notice says what is sent, to whom (Anthropic), that calls are billed to the learner's own API account, and gives a link-free, plain-text pointer to Anthropic's privacy terms. Acceptance is stored as `ai_consent`, and every send still needs a click.
  - **Lessons never block:** a learner without a key can still finish a `prompt` step through the step's normal Skip and Show solution (task 22 rule). No new gates are added.
  - **Dependency exception:** `anthropic` is added to `pyproject.toml`/`uv.lock` as the only runtime dependency besides `pywebview`. Only `ai.py` imports it, lazily, so the app starts and the tests run without a network.
- **Files**
  - create `P/ai.py` (`AiService`):
    - credential lookup and DPAPI key store;
    - `generate(prompt, context)` that builds the request, calls the SDK, checks `stop_reason` and returns `{text, model, usage}`;
    - SDK exceptions mapped most-specific-first to fixed, path-free messages (authentication, permission, rate limit with retry hint, connection/offline, server error, refusal, timeout);
    - an injectable client factory for tests.
  - modify `P/api.py`:
    - `ai_status()` returns `{configured, source, model, consent}`;
    - `ai_set_key(key)` validates type and length, without echoing the key;
    - `ai_clear_key()`;
    - `ai_generate(prompt, context?)` validates that `prompt` is a non-empty string of at most 20,000 characters and `context` at most 200,000, refuses when unconfigured or before consent, and runs one call at a time (a second call while one is running returns `{ok:false, busy:true}`);
    - `ai_cancel()` marks the running call so its result is dropped (the SDK call itself may finish).
    - Update `tests/js/fixtures/api-methods.json` and `bridge-mock.js` (mock flags `?ai=1` gives a canned answer with a seeded defect, `?aifail=<kind>` gives each error kind).
  - modify `P/settings.py` (`ai_model` string default `claude-opus-5-5`, `ai_consent` bool) and `A/js/shell/settings.js` (an "AI assistant" section: key field with Save and Remove, status line; the key field is cleared after save and never pre-filled).
  - modify `A/js/tools/prompt-workshop.js` and `A/js/exercises/types/prompt.js` (`write`, `repair` and `followup` modes):
    - "Send to Claude" as the primary action, with busy state and Cancel; the answer goes into the output area and runs Check;
    - errors as toasts; a note that the text goes to Anthropic;
    - the no-key notice; the consent notice before the first send;
    - grading unchanged.
  - strings under `ai.*` in `strings/en.json`.
  - tests:
    - `tests/test_ai.py`: fake client; request shape (model, effort, fallbacks beta, system prompt, no extra data); refusal; each error mapping; key store round-trip with DPAPI on Windows and a skip elsewhere; the key never appears in results, logs or exceptions; unconfigured and no-consent refusals; one call at a time.
    - `tests/test_api.py` additions, and `tests/js/ai-client.test.js` (mock bridge flows; button and notice rules: no key gives the notice and a disabled Send; consent is asked once; there is no toggle).
- **Steps**: write `ai.py` against a fake client first; then the bridge and settings; then the buttons; finally a real call with the owner's key.
- **Acceptance criteria**
  - Python and Node tests green with no network access (CI never calls the API).
  - No network connection is made except on a Send click. The static URL scan (task 17) stays green: no AI host appears in JS, CSS, HTML or content, and the CSP keeps `connect-src 'self'`.
  - Without a key, prompt inputs show the notice. Lesson steps stay finishable through Skip and Show solution.
  - Manual (PR note, owner's key):
    - enter the key and see consent once;
    - send a prompt from the workshop and from a `prompt` step;
    - get an answer that is reported and repairable;
    - see the error messages for a wrong key and with the network off;
    - remove the key and see the notice come back.
- **Review focus**: the key never reaches JS, logs, settings or error text; nothing is sent without an explicit click; no hidden calls at startup; the answer is treated as untrusted text (`textContent` or abcjs only).

---

## Traceability

### Goal expected outcomes

| Goal outcome (`goal.md`) | Delivered by tasks |
|---|---|
| Understand the basics of music theory (O1) | 33, 34, 35, 36, 37 (content); 24 to 30 (widgets: staff, ear, build, rhythm); 11, 12 (checks); 42 (summary) |
| Understand the basics of ABC notation (O2) | 27, 33 to 37; 9 to 11 (prescan, model, checks); 26 (sandbox, cheat sheets) |
| Write or edit tunes correctly in ABC (O3) | 25 (live/fill/fix/write), 11, 12, 14 (checks, rubric); 27, 33 to 37; 42 (capstone) |
| Write good AI prompts for ABC generation (O4) | 31 (prompt scoring and widget), 40 (workshop), 46 (Claude assistant), 41 (Module 9), 42 (capstone tune C) |
| Put voices and instruments together in harmony (O5) | 10, 12 (trackIndex, harmony checks), 20, 21 (chords/voice mute, per-voice programs), 36, 38 (Modules 5 and 7), 42 (tune B) |
| Manage ABC tune books (O6) | 5, 7 (workspace, book API), 13 (book ops and checks), 26 (library, Import), 32 (manager and book widget), 39 (Module 8), 42 (capstone) |
| Concise, practical, interleaved teaching (How to teach) | 15, 17 (interleave lint), 22 (lesson runtime), 24 to 32 (14 exercise types), all content tasks |
| Offline, desktop, real `.abc` files (stack decision) | 3 to 8, 20, 26, 44 |
| Process (conventional commits, task PRs, reviewer) | 1 (CI), Global definition of done, 45 (CONTRIBUTING) |

### Content modules

| Module (content plan) | Lessons / checkpoint | Authoring task | Enabling tasks |
|---|---|---|---|
| 1 Orientation and your first tune | m1-l1 to m1-l3 | 27 | 16, 17, 24, 25, 26 |
| 2 Pitch and the staff | m2-l1 to m2-l4, m2-cp | 33 | 28, 30 |
| 3 Rhythm and meter | m3-l1 to m3-l5, m3-cp | 34 | 29 |
| 4 Accidentals, keys, scales | m4-l1 to m4-l5 (4.5 optional), m4-cp | 35 | 12 (build checks), 28 |
| 5 Intervals and chords | m5-l1 to m5-l5, m5-cp | 36 | 20, 21 (chords toggle), 28 |
| 6 Shaping a melody | m6-l1 to m6-l5, m6-cp | 37 | 12 (lyrics, constructs) |
| 7 Harmony, voices, instruments | m7-l1 to m7-l5 (7.5 optional), m7-cp | 38 | 10, 12, 20, 21 |
| 8 Managing tune books | m8-l1 to m8-l4, m8-cp | 39 | 13, 32 |
| 9 Writing ABC with AI | m9-l1 to m9-l5, m9-cp | 41 | 31, 40 |
| 10 Capstone | m10-l1, m10-l2 | 42 | 13, 41 |

### Exercise types

| Type | Task | Type | Task |
|---|---|---|---|
| `qc`, `listen`, `match`, `order` | 24 | `build`, `ear` | 28 |
| `live`, `fill`, `fix`, `write` | 25 | `rhythm` | 29 |
| `staff` | 30 | `prompt` | 31 |
| `book` | 32 | | |
