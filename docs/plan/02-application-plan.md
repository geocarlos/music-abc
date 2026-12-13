# Application Plan: Music Theory with ABC Notation (tutorial app)

Status: v1, reviewed (see `02a-application-plan-review.md`); the open questions are resolved in section 12. Scope: architecture, tech stack, content format, validators, player, persistence, UX, security, testing, packaging, process. What is taught is in `01-learning-content-plan.md` (called "content plan" below); notes from its review are in `01a-content-plan-review.md`. A task breakdown comes in a later document.

Reference app: `wildcat-abc-notation` (same author: pywebview + loopback server + vendored abcjs 6.7.2 + offline sound bank + PyInstaller/Inno Setup). Called "wildcat" below. Wildcat is a viewer/editor; this app is a tutorial, so it keeps wildcat's engine layer (server, files, rendering, playback, sound bank, build) and adds a content/exercise layer on top.

---

## 1. Overview, goals, non-goals, platforms

**What it is.** A desktop app where a learner works through 43 short lessons (10 modules). Each lesson interleaves one short key point with one interactive step. Next to the lesson there is always a live ABC editor, rendered sheet music and a player. Progress, the learner's tunes and tune books are stored locally.

**Goals**
- G1. Deliver the content plan: 14 exercise types, auto-checked with specific feedback, per-module checkpoints, a capstone.
- G2. Offline by default: no network at runtime, bundled sound bank, bundled abcjs, no telemetry. The one exception is the Claude assistant (task 46, owner decision 2026-12-01: required). It calls the Claude API from Python only when the learner clicks "Send to Claude", with the learner's own key. Everything else works with no network.
- G3. Learner's work is real `.abc` files in a visible user folder, usable in any other ABC tool.
- G4. Minimal stack: Python standard library + pywebview on the Python side (plus the Anthropic SDK, imported lazily by `ai.py` for the optional assistant), vanilla JS (ES modules) on the front side, no bundler, no framework, no runtime npm dependencies.
- G5. Testable: all grading logic is pure JS tested under Node against the vendored abcjs; content is linted in CI.
- G6. Accessible (keyboard, contrast, screen-reader labels, non-audio alternatives) and light/dark.

**Non-goals (v1)**
- No cloud accounts, sync, multi-user, analytics or leaderboard.
- No AI providers other than Claude in v1 (alternatives may come later). No AI call without an explicit Send click, and no background calls.
- No full notation editor (no click-to-edit score except the `STAFF` exercise's input widget), no MIDI/audio export, no printing/PDF engraving.
- No mobile, macOS, Linux packaging in v1 (the code stays portable, see below). English only (strings externalized, see 9 and 7).
- No in-app content authoring UI (content is authored in the repo as files).
- No placement test and no `.abc` file association in v1 (decisions in section 12). Modules still open freely after Module 3, which is the skip-ahead path.
- No static/hosted build (the bridge keeps a seam for it, nothing more).

**Target platform.** Windows 10 1809+ / Windows 11 x64, Edge WebView2 runtime (preinstalled on Windows 11; the installer checks and links to it, as wildcat does). Python code is kept OS-neutral except `reveal`, `MessageBox` and path locations (isolated in `paths.py`/`app.py`), so a later Linux/macOS port only needs a small adapter.

---

## 2. Stack decision

### 2.1 Desktop (pywebview) vs plain static web app

| Criterion | Desktop: pywebview + loopback server | Static site (PWA) |
|---|---|---|
| Learner's tunes/books as real `.abc` files in a folder | Yes (Python file IO, atomic writes, encodings, from wildcat) | Only via File System Access API (Chromium-only, permission prompts) or downloads/uploads; otherwise IndexedDB blobs, which breaks G3 and content plan Q5 |
| Offline | Native; sound bank (about 25 to 35 MB for 26 instruments plus drums) ships in the installer | Needs service worker + cache management for tens of MB; first-run requires network or a large download |
| Sound bank / abcjs / content reuse from wildcat | Direct reuse (server, `soundbank.py`, `player.js`) | Sample mapping must move to a service worker or be pre-expanded into files |
| Distribution | Installer, file association, double-click `.abc` | Zero install, URL only; easier to share |
| Dev/test loop | Same as web: assets are plain files; wildcat's `?mock=1` browser mode works | Simplest |
| Security surface | Loopback server needs hardening (already solved in wildcat) | Browser sandbox |

**Decision: pywebview desktop app reusing wildcat's architecture.** The deciding factors are real `.abc` files on disk (a stated outcome is "manage ABC tune books"), guaranteed offline use and the large reuse of proven code.

**Dev/test stand-in, not a second product.** The frontend talks to Python only through `js/bridge.js`, which returns `window.pywebview.api` when present and otherwise (page opened as `?mock=1` in a normal browser) the in-memory `bridge-mock.js`, the same pattern as wildcat's `mock-api.js` (wait for `pywebviewready`, else load the mock). No localStorage/IndexedDB adapter, no static-site work in v1.

### 2.2 Tech stack table

| Layer | Choice | Version | License | Notes |
|---|---|---|---|---|
| Language (backend) | Python | >= 3.14 (as `pyproject.toml`) | PSF | stdlib only except pywebview |
| Package/build tooling | uv, `uv_build` | `uv_build>=0.13.8,<0.14.0` (as skeleton) | MIT/Apache-2.0 | `uv sync --frozen`, `uv run` |
| Desktop shell | pywebview (EdgeChromium/WebView2, WinForms backend) | `>=6.2.1` (as wildcat) | BSD-3-Clause | only runtime Python dependency |
| WebView engine | Microsoft Edge WebView2 Runtime | evergreen | Microsoft redistributable | not bundled; installer checks |
| Notation + synth | abcjs (`abcjs-basic-min.js`), vendored, no CDN | 6.7.2 (the version all content was verified against; changing it requires re-running the content lint) | MIT | vendored in `assets/vendor/abcjs/` with LICENSE |
| Frontend | Vanilla JS ES modules, plain CSS (custom properties), semantic HTML | ES2023 (WebView2 evergreen) | n/a | no framework, no bundler, no TypeScript; JSDoc types on public module functions |
| Local server | `http.server.ThreadingHTTPServer` on 127.0.0.1, per-run token | stdlib | PSF | from wildcat `server.py` |
| Content authoring | Markdown + YAML front matter + fenced `exercise` YAML blocks | n/a | n/a | see section 4 |
| Content compiler/lint (dev/CI only) | Node scripts using `js-yaml` (MIT) and `markdown-it` (MIT, `html: false`); exercise specs are validated by plain JS (`validators/spec.js`), no JSON-schema library | pinned in `package-lock.json` | MIT | emits compiled JSON; no Node needed at runtime |
| JS tests | `node:test` + `node:assert/strict` (built-in) | Node 24 LTS (a dev/CI prerequisite, decided in section 12) | MIT | zero test dependencies |
| Python tests | `unittest` (as wildcat; run `uv run python -m unittest`) | stdlib | PSF | no pytest dependency needed |
| Sound bank (generated, not in git) | MP3 samples rendered from GeneralUser GS with `tools/make_soundbank.py` (tinysoundfont, numpy, ffmpeg as build-time only tools; tinysoundfont has no wheel for Python 3.14, so it runs in a throwaway `uv run --no-project --python 3.12 --with tinysoundfont==0.3.7 --with numpy` environment, as wildcat's `build.ps1` does) | GeneralUser GS 2.0 (as wildcat) | GeneralUser GS License (permissive, shipped in installer) | 26 programs plus drum kit (about 35 MB), mapping in `soundbank.py`. Shortcut for developers: the table is identical to wildcat's, so copy or point `MUSICABC_SOUNDBANK` at wildcat's already rendered `assets/soundbank/` |
| Freezing | PyInstaller one-folder windowed | `>=6.22.3` (as wildcat) | GPL-2.0 with bootloader exception (output may be licensed freely) | spec adapted from wildcat |
| Installer | Inno Setup 6 | 6.x | Inno Setup license (free) | adapted from wildcat `.iss` |
| CI | GitHub Actions, `windows-latest` | n/a | n/a | section 10 |
| App license | Apache-2.0 (same as wildcat) | | | decision, not an open question |

Dependencies added versus the skeleton: `pywebview` (runtime), `pyinstaller` (dev group). Node dev tooling lives in `package.json` (private, `devDependencies` only: `js-yaml`, `markdown-it`). Nothing from npm is shipped except the vendored abcjs file.

Stack verdict (review): the stack is the minimum that meets the goal (real `.abc` files, offline, proven wildcat code). Two simplifications were applied: no JSON-schema layer (the check registry is the single source of truth for the content vocabulary) and no browser/static adapter. The ES-module frontend and the Node-side content compiler stay because the grading logic must run under `node:test` and in the content lint from the same files.

### 2.3 Frontend modularity rule

Wildcat uses classic scripts with a global `WC` namespace. Here every frontend file is an ES module (`<script type="module">`, allowed by CSP `script-src 'self'`) so that:
- `validators/*` and `content/*` modules are importable from Node tests unchanged (no DOM, no globals, abcjs injected);
- UI modules import only from `core/`, `validators/`, `bridge`.
abcjs itself is loaded as a classic script (global `ABCJS`); modules get it from a single `core/abc-engine.js` accessor (`getAbcjs()`), which tests replace with the Node-loaded instance. Verified in review: `abcjs-basic-min.js` is a UMD bundle that loads under Node with a tiny `window`/`document` stub (as `docs/plan/tools/check-abc-snippets.js` does), and `parseOnly(text)[0].setUpAudio({chordsOff, voicesOff})` and `ABCJS.synth.getMidiFile(...)` both work there, so playback options (programs per voice, muted voices, chords) can be asserted in Node without audio.

---

## 3. Architecture

### 3.1 Diagram

```
+-------------------------------------------------------------------------------+
| Windows process: music-abc.exe (PyInstaller)                                  |
|                                                                               |
|  Python backend                         pywebview window (WebView2)           |
|  +-------------------------+            +----------------------------------+ |
|  | app.py  AbcApp, Api     |<--bridge-->| Frontend (ES modules)            | |
|  |  window, events, close  |  JSON calls| shell/ nav, progress map, theme  | |
|  | server.py loopback http |--http----->| lesson/ renderer, step runner    | |
|  |  token, CSP, assets, sf/|  127.0.0.1 | editor/ ABC text editor+warnings | |
|  | soundbank.py mapping    |            | notation/ abcjs render + cursor  | |
|  | fileio.py  atomic IO    |            | player/ synth, timing, metronome | |
|  | workspace.py tunes/books|            | exercises/ engine + 14 widgets   | |
|  | progress.py store+migr. |            | validators/ PURE (prescan, model,| |
|  | settings.py             |            |   compare, checks, rubric, book) | |
|  | paths.py                |            | tools/ prompt workshop, tunebook | |
|  +-------------------------+            |   manager, sandbox               | |
|        |        |                       +----------------------------------+ |
|        v        v                                                             |
|  %APPDATA%\MusicABC     Documents\Music ABC\  (tunes/, books/)                |
|  settings.json progress.json            *.abc files                           |
|                                                                               |
|  Bundled read-only assets: assets/ (html/js/css), vendor/abcjs, content/*.json,|
|  soundbank/<instrument>-mp3/<Note>.mp3                                        |
+-------------------------------------------------------------------------------+

Build time only:  content/**/*.md --(tools/content-build.mjs)--> assets/content/*.json
                  content lint (schema + abcjs parse + bar check) runs in the same step
```

Data flow rules (from wildcat): documents never travel through the HTTP server; Python reads/writes files and hands text to JS through the bridge. The server only serves read-only assets and samples. Python calls into JS only via `window.mabc.<method>` (none are needed in v1).

### 3.2 Python backend modules (`src/music_abc/`)

| Module | Responsibility | Origin |
|---|---|---|
| `__init__.py`, `__main__.py` | `__version__`, `main()` entry (`music_abc:main`, already in `pyproject.toml`); `main()` imports `.app` lazily so tests and tools can import the package without pywebview | skeleton; version handling from wildcat |
| `app.py` | `AbcApp` window lifecycle (pywebview), close handler (native MessageBox save prompt only for an unsaved sandbox buffer), window size/maximized persistence (debounced), the native open dialog behind the Import button, single-instance guard (named Windows mutex via `ctypes`, not a lock file, so a crash never leaves it stale), `--debug`, `--reset-progress`, `--preview` (every module unlocked, for owner checks: `paths.set_preview(True)` moves config, local data and the default workspace to `MusicABC-preview` / `MusicABC Preview` folders, its own mutex, `get_state().preview` makes the JS pass `{unlockAll: true}` to `evaluateProgress`, and a banner shows) | adapt wildcat `app.py` (drop recent files, CLI file argument and single-document state; keep `_on_resized`/`_on_maximized` debounce, `_message_box`; the `_on_loaded` DOM drop binding is NOT kept, see 3.2) |
| `api.py` | the `Api` bridge class (no `webview` import: dialog and window access are injected callables), so `test_api` runs on CI with a fake window | new; method shapes from wildcat `Api` |
| `server.py` | token-prefixed loopback server, Host check, path-traversal-safe asset serving, `sf/` sample route, security headers, CSP | port wildcat `server.py`; changes in section 9 |
| `soundbank.py` | GM names, `BUNDLED` 26 voices, aliases, `find_sample`, `is_complete` | port unchanged (the 26 programs match content plan 7.3). The Node lint cannot import Python, so `assets/instruments.json` (program, friendly name, family; hand-maintained) is the shared list and a Python unit test asserts its programs equal `BUNDLED` |
| `fileio.py` | `read_abc`/`write_abc` atomic, encoding/BOM/newline preservation, 20 MB cap, `NEW_TUNE` | port unchanged; update `NEW_TUNE` to the course header (`C:`, `R:` fields) |
| `paths.py` | `assets_dir`, `soundbank_dir` (env override `MUSICABC_SOUNDBANK`), `config_dir` (`%APPDATA%\MusicABC`), `local_dir` (WebView profile), new `workspace_dir` (default `<Documents>\Music ABC`, where `<Documents>` comes from `SHGetKnownFolderPath(FOLDERID_Documents)` via `ctypes`, because Documents is often redirected to OneDrive; fallback `~\Documents`), PyInstaller `_MEIPASS` handling (`<_MEIPASS>/music_abc/assets`) | adapt wildcat `paths.py` (`is_abc`, `ABC_EXTENSIONS` kept) |
| `settings.py` | dataclass + validated `apply()`, atomic JSON save, versioned | adapt (section 7.4) |
| `progress.py` | progress store: load/validate, atomic save with `.bak` (replace is retried a few times: Windows indexers, antivirus and OneDrive can briefly lock a file), update operations (`record_step`, `record_checkpoint`, `set_personalization`), reset | new |
| `workspace.py` | learner's tunes and tune books: list, read, create, save, rename, delete (to a `.trash` subfolder, not permanent), safe-name sanitizer (Windows reserved names, length, no separators, case-insensitive collision check because NTFS is case-insensitive), path confinement to the workspace root, append-tune-to-book helper, import/export | new (uses `fileio`) |
| `ai.py` (task 46) | Claude assistant (required feature): credential lookup (SDK env/profile, or a key stored DPAPI-encrypted in `local_dir`), one `messages.create` call per click with `claude-opus-5-5`, explicit effort, server-side refusal fallbacks, `stop_reason` check, SDK errors mapped to fixed path-free messages; the only module that imports `anthropic` (lazily) and the only code that touches the network | new |
| dialogs (injected into `api.py` by `app.py`) | open/save dialogs with `.abc` filter, folder dialog for changing the workspace | wildcat `open_dialog`/`save_as` |

Bridge API (`Api`, all return JSON-able dicts; every argument type-checked, errors returned as `{ok: false, error}` never raised; no method accepts a raw filesystem path from JS except values previously returned by Python or chosen in a native dialog):

| Method | Purpose |
|---|---|
| `get_state()` | app version, settings, progress, workspace info (`tunes[]`, `books[]` summaries), `offline_sound`, content manifest hash |
| `progress_update(op, payload)` | `record_step`, `record_checkpoint`, `set_personalization`, `set_lesson_status`; returns the new progress slice |
| `progress_reset(scope)` | `all` or one module/lesson (confirmed in JS) |
| `workspace_list()` / `tune_read(id)` / `tune_save(id\|null, text, suggested_name)` / `tune_delete(id)` | tune files by workspace-relative id |
| `book_list()` / `book_read(id)` / `book_save(id, text)` / `book_append(id, abc)` / `book_create(name)` | tune books (`books/*.abc`); `book_append` assigns the next free `X:` |
| `import_dialog()` / `export_dialog(text, name)` | native open/save outside the workspace (copy-in / copy-out) |
| `settings_update(values)` | validated merge, returns UI-visible settings |
| `choose_workspace()` | folder dialog, validated writable |
| `reveal(id)` | open Explorer on a workspace file |
| `log_client_error(msg)` | write to a rotating local log in `local_dir` (no network) |
| `ai_status()` / `ai_set_key(key)` / `ai_clear_key()` / `ai_generate(prompt, context?)` / `ai_cancel()` | task 46, Claude assistant. `ai_status` never returns the key, only `{configured, source, model, consent}`. `ai_generate` refuses without a credential or before consent, and runs one call at a time. |

Tunes are addressed by ids (workspace-relative POSIX path like `books/My Tune Book.abc`), not absolute paths. Importing a `.abc` file is an explicit **"Import..." button** (sandbox and tune book screens) that calls `import_dialog()`: Python shows the native open dialog, reads the file and returns `{name, text}` (or copies it into the workspace), so JS never handles a native path and no Python-to-JS call is needed. Drag-and-drop of files onto the window is deliberately not supported: wildcat's README records it as unreliable in WebView2 and removed it. (`window.mabc.<method>` stays as a seam for future Python-to-JS calls; v1 defines none.)

### 3.3 Frontend modules (`src/music_abc/assets/js/`)

| Module | Responsibility | Origin |
|---|---|---|
| `bridge.js`, `bridge-mock.js` | `bridge.js` waits for `pywebviewready` and returns `window.pywebview.api`; with `?mock=1` it loads the in-memory `bridge-mock.js` | wildcat `waitForBridge` in `app.js` + `mock-api.js` (126 lines, same idea, new method set) |
| `core/util.js` | `$`, `debounce`, `clamp`, `fmtTime`, `stripTags`, `Status` (flash/pin), `popover`, focus helpers, new `announce()` live-region | port wildcat `util.js` (100 lines; ES exports instead of the `WC` global; `popover` registers document-level listeners at import, keep that) |
| `core/abc-engine.js` | `getAbcjs()`, `parseAbc(text)`, `renderAbc(target, text, opts)` wrappers, warning normalization (line/col from `warningObjects`, tags stripped) | new, from `notation.js` render calls |
| `core/store.js` | tiny observable store (`get/set/subscribe`) for app state: current lesson, step, theme, progress | new (about 60 lines) |
| `core/i18n.js` + `strings/en.json` | `t(key, params)` with `{name}` interpolation; all UI and validator messages | new |
| `shell/` (`app.js`, `nav.js`, `progress-map.js`, `settings.js`, `router.js`) | layout, hash router (`#/lesson/m3-l2/step/2`), module/lesson tree, progress map, settings panel, theme, window-size responsiveness | adapt pieces of wildcat `app.js` (517 lines, mostly a single-document controller: only these parts carry over: boot sequence and `applySettings`, settings popover wiring, `persist`/debounced zoom, `setZoom` plus Ctrl+wheel zoom, splitter drag with pointer capture, `ResizeObserver` re-layout with `keepPlayback`, keyboard handler incl. the Space `keyup` guard and `isTyping`, toolbar `pointerdown` focus trick). New/Open/Save/Recent/tune-picker/colour-picker code is not reused; the document model moves to the sandbox |
| `lesson/` (`loader.js`, `lesson-view.js`, `step-runner.js`) | fetch compiled lesson JSON, render key-point HTML blocks, reveal steps sequentially, persist step results, completion rules (3.4 below) | new |
| `components/workbench.js` | `createWorkbench(root, opts)`: editor + notation + player bar wired together (the render flow of wildcat `rerender()`: render, `Player.setTune`, `setWarnings` with the per-tune line offset, caret-to-selection, click-to-seek). Used by `live/fix/write/fill/build/book` widgets, lessons and the sandbox | new, extracted from wildcat `app.js` `rerender`/`setupPlayer` |
| `editor/editor.js` | `createEditor(root)`: textarea editor with gutter, Tab (execCommand to keep undo), undo preserved (value written only on load), locked-line support for templates, warning list (click to jump), inline error markers from prescan + abcjs | adapt wildcat `editor.js` (118 lines). Wildcat grabs `#editor`, `#gutter`, `#warnings` at load as singletons and exports `WC.Editor`; make it a factory per container. Add locked lines, prescan issues. Reuse `parseWarning` (abcjs warning HTML to `{line, col, text}`; abcjs line numbers are relative to the tune start, so add the tune's line offset) |
| `notation/notation.js` | `createNotation(root)`: abcjs render, three cursor types, click-to-seek, caret-to-selection (`engraver.rangeHighlight`), exercise-feedback highlighting, staff overlay hook for `STAFF` | port wildcat `notation.js` (269 lines; it captures `#notation-pane`/`#paper` at load and keeps module-level state, so convert to a factory; the cursor overlay `<g>` appended inside the svg, `setTimings` grouping, `pick()` and `staffWidthFor` carry over). Remove colour pickers (`selectionColor` constant becomes a token). New `highlightRange(startChar, endChar, kind)`: generalize wildcat's `barsOfLine` walk over `visualObj.engraver.staffgroups[].voices[].children[]` (`abcelem.startChar/endChar`, `elemset`) to add a CSS class to every element in a range, so several failing bars can be marked at once (abcjs `rangeHighlight` supports one range only) |
| `player/player.js` | `createPlayer()` over `CreateSynth` + `TimingCallbacks` | port wildcat `player.js` (278 lines; singleton `WC.Player` becomes a factory; its logic carries over unchanged: lazy primed synth, token-cancelled loads, `keep` re-render, warped timeline, loop restart, `registerAudioContext`+`resume` on the user gesture) plus additions in section 6. All players share one `audio-manager.js` rule: starting playback stops any other |
| `player/metronome.js` | WebAudio click track (no asset), count-in, tap timeline | new |
| `player/snippet.js` | `playSnippet(abc, opts)` for EAR/LISTEN clips and read-only example blocks (no DOM render and no cursor: `ABCJS.parseOnly(abc)[0]` already has `setUpAudio`, which is all `CreateSynth.init` needs) | new, ~60 lines using `CreateSynth` directly |
| `exercises/engine.js` | step state machine (idle, editing, checking, passed, failed, helped), attempts, hint ladder, show-solution rule, result events | new |
| `exercises/types/<type>.js` x14 | one widget per type, shared contract `mount(el, spec, ctx) -> {getAnswer, reset, destroy}` plus `check()` delegating to validators | new |
| `validators/*` | pure grading logic, section 5 | new |
| `tools/prompt-workshop.js` | prompt editor, live checklist, paste-output panel with fence stripping and repair routing | new (UI around `validators/prompt-score.js`) |
| `tools/tunebook-manager.js` | tune list (reorder, rename, delete, duplicate, split, merge, renumber), index generator, file-level editor | new (UI around `validators/book.js`) |
| `tools/sandbox.js` | free playground: editor + score + player, open/save tunes, "My Tunes" list, built-in cheat sheets | new (composes editor, notation, player) |
| `components/` | keyboard graphic (`piano.js`), staff overlay (`staff-input.js`), drag/drop list (`dnd.js`, keyboard-operable), tap pad (`tap-pad.js`), toast, dialog | new |
| `instruments.js` | friendly names for the 26 supported programs, read from `assets/instruments.json` | replaces wildcat `instruments.js` (24 lines, lists all 128 GM families) |

### 3.4 Lesson completion rules (applied in `lesson/step-runner.js` and pure `progress-rules.js`)
- Lesson complete when all required steps passed; skipping after 3 failed checks marks the lesson `completed_with_help` (review queue only), as per content plan section 5.
- Steps never block permanently. Optional steps are `required: false` ("stretch").
- Within a module lessons unlock in order; modules open freely after Module 3; checkpoints pass at 70% weighted. Computed by pure functions, unit-tested in Node.
- Lesson front matter may set `optional: true` (content plan lessons 4.5 and 7.5): an optional lesson never blocks unlocking the next lesson or finishing its module.
- Id conventions (content plan 1:1): lesson `m<N>-l<M>` (`m3-l3`, `m10-l1`), checkpoint `m<N>-cp` (N = 2 to 9), step `<lesson or checkpoint id>-s<k>`. Directories use zero-padded names (`m03-rhythm`), ids never do.

---

## 4. Content format

### 4.1 Decision
Markdown with YAML front matter per lesson, with fenced `exercise` blocks in YAML (as proposed in content plan section 6). A Node build step compiles all content to JSON consumed by the app; the runtime has no Markdown or YAML parser.

Why not pure JSON: lesson prose is the bulk of the content and is much more pleasant to author and review in Markdown; the fence format enforces key point, then exercise, then key point, then exercise. Why compile: keeps runtime tiny, lets us sanitize Markdown once (raw HTML disabled), and lets the lint produce one artifact per run. Trade-off accepted: contributors need Node to build content (they already need it for JS tests). Compiled output is git-ignored; `content:build` runs before app start in dev (`uv run python -m music_abc` checks that `assets/content/manifest.json` exists and prints the command if not) and in CI/`build.ps1`.

### 4.2 Where content lives

```
content/
  course.yml                    module order, titles, colors/icons, estimated minutes
  m01-orientation/
    01-what-you-will-do.md      one file per lesson
    02-anatomy-of-a-tune.md
    03-first-tune.md
    checkpoint.md               (modules 2..9) checkpoint = same format, front matter kind: checkpoint
  m02-pitch/ ... m10-capstone/
  data/
    glossary.yml
    prompt-checklist.yml        items, regexes, hints, weights (used by PROMPT exercises)
    cheatsheets/*.md            per-module ABC cheat sheet (only features that render/play)
    ai-output-samples/*.abc     original "AI outputs" with seeded defects (9.x)
    tunebooks/*.abc             original messy files for module 8, capstone starter
```
The 26-program list is `src/music_abc/assets/instruments.json` (shared by the app, the Node lint and a Python test; section 3.2), not a content file. There is no JSON-schema directory: exercise shapes are checked by `validators/spec.js` (section 4.6).
Fixtures for modules 8/9 are original, never copied from the sample ZIPs (content plan A2).

### 4.3 Lesson file

````md
---
id: m3-l3                 # stable, referenced by progress; never reused
title: Rests and pickups
module: 3
order: 3
kind: lesson              # lesson | checkpoint | capstone
optional: false           # true only for 4.5 and 7.5
estimatedMinutes: 6
objectives: ["Write silence with z", "Recognize a pickup bar"]
prereqs: [m3-l2]
outcomes: [O2, O3]
glossary: [rest, pickup]
---
## Key point
`z` is a rest; it takes lengths like a note (`z2`).

```exercise
type: fix
id: m3-l3-s1               # must equal <lesson id>-s<n>, unique, stable
prompt: "Bar 2 is one beat short. Fix it."
abc: |
  X:1
  T:Rest it
  M:4/4
  L:1/4
  K:C
  C D E F | G A B |]
defects:
  - {id: bar2, label: "Bar 2 has 4 beats", check: {name: bar.duration, voice: "1", bar: 2, beats: 4}}
solution: |
  X:1
  ...
hints: ["Count the beats in bar 2."]
success: "All bars add up to four beats."
```
````
Rules:
- Each `## Key point` heading starts a text block; the next `exercise` fence is the step that uses it. Lint: no more than 3 consecutive non-interactive blocks; at least 1 exercise per 3 key points; no text block longer than ~120 words (warning).
- Inline Markdown subset only: paragraphs, emphasis, inline code, lists, tables (cheat-sheet cards), blockquote-callouts. ABC examples shown (not editable) use a plain ```` ```abc ```` fence and render as sheet music with a play button (read-only "example" blocks). Raw HTML is rejected.
- Tokens `{{style}}`, `{{instrument}}` only in `prompt`/prose of `prompt` and optional steps, with `default:` fallbacks defined in `course.yml`.
- `solution` is shipped inside the compiled JSON (offline app; it is not a secret). The UI shows it only after the allowed number of attempts or on request.

### 4.4 Compiled artifact
`assets/content/manifest.json` (`contentVersion` = hash, module/lesson index with titles, `optional` flags, step counts, step ids and `required` flags, glossary index) and one `assets/content/lessons/<id>.json` per lesson:
`{id, title, ..., blocks:[{kind:"text", html}, {kind:"example", abc}, {kind:"exercise", spec}]}` plus shared `glossary.json`, `prompt-checklist.json`, `cheatsheets/*.html`, `samples/*.json`, `tunebooks/*.abc`. Loaded lazily by `lesson/loader.js` through the loopback server (`fetch` same-origin), cached in memory.

### 4.5 Exercise schemas

This section is authoritative for field names. The illustrative fence in content plan section 6 (`startingAbc`, `check: {barCheck...}`) predates it: here the starting text is `abc` and a `fix` lists `defects`, each with one named check. Common fields (all types), enforced by `validators/spec.js`:

| Field | Type | Notes |
|---|---|---|
| `type` | enum | `qc listen live fill fix staff rhythm ear build write match order prompt book` |
| `id` | string | `<lessonId>-s<n>`; unique across the course |
| `prompt` | string | inline Markdown |
| `abc` | string | optional starting ABC (shown in editor or rendered) |
| `solution` | string or typed | revealed after 3 failed checks or on request |
| `hints` | string[] (max 3) | progressive |
| `success` | string | shown on pass |
| `feedback` | map reasonCode to string | overrides default messages from `strings/en.json` |
| `required` | bool, default true | false = stretch |
| `points` | number | only in checkpoints (weights) |
| `audioAlt` | string | required whenever the step needs audio (listen, ear, rhythm, any `autoplay`); text alternative so the step is answerable without sound |
| `instrument` | program number | must be in `assets/instruments.json`; default piano |

Per-type fields (`check` always references registered checks by name, never code):

| Type | Fields | Grading |
|---|---|---|
| `qc` | `mode: single\|multi\|preference`; `options:[{id,text,explain?}]` (2 to 5); `answer:[id]` (omitted for `preference`); `clip?:{abc,play?:bool}` | exact id match; preference always passes and stores the choice (`personalization` key via `stores: style\|instrument`) |
| `listen` | `clip:{abc, chordsOff?, voicesOff?:int[], programFromAbc:true}`; `question` as a `qc` body (`mode`, `options`, `answer`); `audioAlt` required | as `qc`; `clip` plays with `Player.playSnippet` |
| `live` | `abc`; `task` text; `goal?: {checks:[...]}` (e.g. `header.equals K D`, `tempo.faster`, `source.changed`); `ack?: true` ("I tried it" button); `chordsOff?: true` starts the player with Chords switched off (lesson 5.4) | goal checks if given, else passes when ABC differs from start plus the ack; shows diff vs start on pass |
| `fill` | `abc` with blanks written `@{b1}`; `blanks:{b1:{accept:[strings] \| regex \| choices:[...], normalize?:[trim,collapse-space]}}` ; case never normalized for notes | per blank exact/regex/set; blank-level green/red; the filled template must parse (lint verifies with each accepted answer) |
| `fix` | `abc` (broken); `defects:[{id,label,hidden?:bool,check:{...}}]` (1 to 5); `solution`; `compareToSolution?:{ignore:[beaming,spelling]}` | each defect is a named check; pass = all defects resolved AND `parse.noWarnings` AND no new defects; feedback lists fixed/remaining with locations |
| `staff` | `mode: place\|name`; `clef`, `key?`, `targets:["E4","G4"]` or `targetAbc`; `rhythm?: bool`; `choices?:[...]` for name mode; `fallback: choices` (default on) | placed MIDI + spelling vs targets (order if `ordered`); name mode exact letter+octave; always offers the choice-button fallback |
| `rhythm` | `abc` (single-pitch rhythm line) or `pattern:[onsets in beats]`; `meter`, `tempo`, `bars`, `tolerance?:ms (default 120)`, `minHitRatio?: 0.8`, `countIn: bars`; `fallbackOptions:[{id,abc}]`, `fallbackAnswer` | tap timestamps vs grid after aligning to first tap, adaptive tolerance; accessible fallback pick-the-pattern; calibration offset from settings |
| `ear` | `kind: interval\|chord\|scale\|mode\|progression\|direction`; `pool:[ids]`; `rounds`; `passAt`; `play: melodic\|harmonic`; `rootRange`; `seed?`; `instrument` | answer vs generated truth, per-category accuracy kept in progress; replay shows staff + ABC; `audioAlt` explains how to check by reading |
| `build` | `target:{kind:scale\|chord\|interval, root, quality \| pattern}`; `input: typed\|keyboard\|staff`; `octaveAgnostic: true`; `rootPosition?: bool`; `acceptEnharmonic?: bool` | pitch-class set / semitone pattern; per-note feedback ("F should be sharp in G major") |
| `write` | `abc?` template; `lockedLines?:[line numbers or regex]`; `rubric:[{check, args?, weight, label, failMessage, required?, stretch?}]`; `passAt?` | rubric engine; never judges taste; stretch checks are bonus |
| `match` | `pairs:[{left,right}]` or `categories:[{id,label,items:[...]}]`; `distractors?` | pairs vs key; keyboard operable (select, then select target) |
| `order` | `items:[{id,text}]`; `answer:[ids]` or `constraints:[{before,after}]`; `playback?:true` | equality or constraint satisfaction; reports first wrong position |
| `prompt` | `mode: write\|repair\|followup`; `task` (the scenario); `checklist: [itemIds]` from `prompt-checklist.yml`; `requiredItems?`; `passAt?`; `outputSamples?:[sample ids]`; `paste?: bool`; `outputRubric?:[...]` ; `referencePrompt?` | prompt checklist scoring (coaching score; gate only if `requiredItems`); output validation via pre-scan + parse + bar check after fence stripping; repair routes to a `fix`-style editor |
| `book` | `file` (a `data/tunebooks/*.abc` fixture) or `startingAbc`; `mergeFile` (optional fixture offered under "Merge with" instead of the learner's workspace books; needs the `merge` tool); `task`; `tools:[reorder,rename,delete,duplicate,split,merge,renumber]`; `rubric:[{check:book.*...}]` | book-level checks (section 5.7); per-tune pass/fail table plus file-level messages |

Check names are a closed vocabulary (the registry in section 5.4 is the single source; `spec.js` looks names and argument shapes up in it), so a typo in content fails the build without a second schema to keep in sync.

### 4.6 Content lint (`tools/content-lint.mjs`, run by `npm run content:lint` and CI)
Generalizes `docs/plan/tools/check-abc-snippets.js` (it moves to `tools/` and is refactored to import the same `validators/` modules the app uses, so lint and runtime cannot disagree). Content has no ordering constraint on the build: `content:build` runs lint first and writes JSON only when lint is clean.

| Check | Detail |
|---|---|
| Front matter + spec | `validators/spec.js` validates lesson front matter and each exercise block (required fields per type, check names and args from the registry); ids unique and equal to `<lessonId>-s<n>`; prereqs exist; glossary terms defined; no Markdown link except internal `#/...` routes |
| Structure | interleave rule (max 3 consecutive non-interactive blocks), at least 1 exercise per 3 key points, no raw HTML, Markdown compiles |
| Every ABC snippet parses | every `abc`, `solution`, `clip.abc`, `example` fence, fixture file and each accepted `fill` answer (substituted) parsed with the vendored abcjs 6.7.2: zero abcjs warnings, plus zero pre-scan errors, except in blocks marked `expect: [codes]` (seeded-defect `fix`/`book` starts must produce exactly the declared codes) |
| Bar-length check | per voice, every bar equals the meter (pickup and last-bar rule), voices aligned; blocks that intentionally break it declare `expect` |
| Solutions pass, starts fail | for `fix`/`write`/`fill`/`build`: the stored `solution` passes its own checks and the starting state fails at least one (as content plan section 6) |
| Playback support | `%%MIDI program` values in `instruments.json`; decorations used in playable examples limited to those audible (or marked visual-only in text); drum voices contain `K:clef=perc`; no global instrument assumption; optionally assert via `setUpAudio` that each voice's track gets the intended program |
| Accessibility | `audioAlt` present for listen/ear/rhythm; images have alt |
| Personalization | tokens only where allowed; defaults defined |
| Output | `assets/content/*` JSON; non-zero exit on any error; warnings summarized; machine-readable report `content-lint-report.json` uploaded as a CI artifact |

---

## 5. Validator design

All code in `src/music_abc/assets/js/validators/` as ES modules with no DOM and no globals. The abcjs instance is injected (`createEngine(abcjs)`), so Node tests load the vendored `abcjs-basic-min.js` (technique already used in `check-abc-snippets.js`: `new Function` with stub `window/document`; put it in `tests/js/helpers/load-abcjs.js`) and the browser passes the global `ABCJS`.

Pipeline for every check:

```
text --prescan--> {tunes[], issues[]} ---+
text --abcjs.parseOnly--> parse tree ---> model (normalized) ---> checks / compare / rubric ---> Result
                                                                       Result = {ok, issues[], score?}
```
`issue = {code, severity: error|warn|info, line, col?, bar?, voice?, params, message}`; `message` rendered from `strings/en.json` by code, with `{bar}`, `{expected}`, `{found}` placeholders ("bar 3 has 5 beats; expected 4"). Locations are 1-based lines and source char offsets so the editor and the notation can highlight them.

### 5.1 `prescan.js` (line-based; compensates for what abcjs does not report)
Inputs: raw text (CRLF normalized). Splits into file header and tunes by blank lines and `X:` lines. Findings (code, severity):

| Code | Detects |
|---|---|
| `X_MISSING`, `X_DUPLICATE`, `X_NOT_FIRST` | tune without `X:`, same number twice in a file, `X:` not the first field |
| `K_MISSING`, `K_NOT_LAST` | tune without `K:`; header fields after the first `K:` in the header block |
| `HEADER_FIELD_IN_BODY` | metadata fields (`C: R: O: S: N: B: G: H: Z:`, `T:` after body start) written after `K:` (not part of the header; content plan 8.2). Inline `V: K: M: L: Q: P: w: W:` are legal in the body and not flagged |
| `BLANK_IN_TUNE` | blank line followed by music lines not preceded by a new `X:` (abcjs reports it as an extra headerless tune) |
| `GLUED_TUNES` | `X:` found immediately after music lines without a blank line (second tune merged into the first) |
| `CODE_FENCE`, `CHATTER` | markdown fences and prose lines (AI output), offered as auto-strip in the prompt workshop |
| `REPEAT_UNBALANCED`, `ENDING_WITHOUT_REPEAT` | `|:`/`:|`/`[1`/`[2` counted per voice and section (abcjs silently accepts) |
| `CHORD_BRACKET_UNCLOSED`, `QUOTE_UNCLOSED`, `DECORATION_UNCLOSED` | `[CEG`, `"Am`, `!f` per line |
| `MISSING_FINAL_BAR` | last music line does not end with a bar line (info/warn) |
| `ENCODING_GLITCH` | U+FFFD or typical mojibake sequences |
| `VOICE_NOT_DECLARED`, `PERC_NEEDS_K_CLEF` | `V:` used in body but not in header; drum voice lacking `K:clef=perc` before notes (abcjs 6.7.2 ignores `drummap` without it) |
| `LYRIC_COUNT` | (computed in the model, listed here for completeness; see 5.2) |

Prescan is purely textual, tolerant (never throws), and unit-tested with one fixture per code, including real-world-style messy input authored for the repo.

### 5.2 `model.js` (normalized note model)
Built from `abcjs.parseOnly(text)` (`lines[].staff[].voices[]`), merged with prescan metadata. Per tune:

```
Tune { index, startLine, endLine, header:{X,T[],M,L,Q,K,C,R,...}, meter:{num,den}|null,
       key:{tonic,mode,accidentals}, tempo:{beatDen, bpm}, voices:[Voice], warnings:[...], raw }
Voice { id, name, clef, program, channel, drummap, bars:[Bar] }
Bar   { index, startChar, endChar, duration: Frac, kind: normal|pickup|final|partial,
        repeatStart, repeatEnd, ending, events:[Event] }
Event { type: note|rest|chord|grace, onset: Frac (within bar), dur: Frac,
        pitches:[{midi, letter, octave, acc, pc, tieNext}], chordSymbols[], decorations[],
        slurStart, slurEnd, tuplet?, lyrics:[syllables], srcStart, srcEnd }
```
Key points:
- Durations and onsets are exact rationals (`{n,d}` with gcd reduction). abcjs gives floats (tuplets such as 1/12); convert by continued fractions with a bounded denominator (960) and unit-test triplets/dotted/broken rhythm.
- Voice ids are mapped from the header `V:` declarations (prescan) to abcjs staff/voice positions. Verified against abcjs 6.7.2 in review: the audio track index (what `voicesOff` takes) is the voice's position in the flattened `lines[].staff[].voices[]` order, and that order follows `%%score`, not the `V:` declaration order (with `%%score 2 1`, `voicesOff:[0]` mutes voice 2). `model.js` exposes `voice.trackIndex`; a golden test covers `%%score 1 2`, `2 1`, `(1 2)` and `{1 2}`.
- Pitch comes from abcjs resolved pitch (key signature and measure accidentals applied), plus spelling (letter + accidental) for enharmonic-aware checks.
- Lyric slot counting implemented here: syllables vs note slots, counting `-`, `_` and `*` per content plan 6.4 (abcjs gives per-note lyrics but no mismatch warning).
- Pickup rule: first bar may be short if the last bar completes the meter; `M:none`/free meter skips bar checks (used by generated EAR snippets).

### 5.3 `compare.js`
`compare(model, targetModel, opts)` returns a diff list `{code, bar, voice, expected, found}`.
- Levels: `pitch` (MIDI exact, with `acceptEnharmonic` option and `octaveAgnostic` option), `pitchClass`, `letterStep` (diatonic distance for harmony checks), `duration` (exact rational, optional `tolerateSplitTies`), `structure` (bar count, repeats, endings, voices, tunes).
- Ignores by default: whitespace, beaming, comments, decoration spelling aliases (`.` vs `!staccato!`), `x` vs `z` (configurable). `fill` and `fix` use `compareToSolution` only where a unique answer exists; otherwise defect checks decide.

### 5.4 Check registry (`checks/index.js`)
Each check is a pure function `(ctx, args) -> {ok, issues[]}` where `ctx = {text, prescan, tunes, tune, settings}`. Closed vocabulary (the schemas enumerate it):

| Group | Checks |
|---|---|
| parse | `parse.noWarnings`, `parse.noPrescanErrors`, `parse.tuneCount`, `prescan.clean {codes?}` (named prescan codes absent, e.g. `MISSING_FINAL_BAR`) |
| header | `header.has`, `header.equals`, `header.matches`, `header.kLast`, `header.required[]`, `header.unique` |
| bars | `bars.match` (all bars equal meter incl. pickup rule), `bars.count`, `bars.min`, `bar.duration {voice, bar, beats}`, `voices.aligned`, `voices.count`, `voices.barCountEqual` |
| notes | `notes.inRange {low, high}`, `notes.pitchClassesWithin`, `notes.startsOn/endsOn tonic`, `notes.hasAccidentalInScale`, `notes.letters` (sequence), `notes.onlyMappedDrums` |
| harmony | `bar.startsWithChordTone` (against chord symbols; `requireNotes`, `chords` pin the symbols), `chord.pitchClassSet`, `bass.rootOnBeatOne`, `bass.belowMelody`, `harmony.thirdAbove {ratio: 0.8}` (letter-step distance 2 or 5) |
| constructs | `has.repeat`, `has.ending`, `has.tie`, `has.slur`, `has.rest`, `has.dotted`, `has.decoration {name?}`, `has.chordSymbols`, `has.lyrics`, `has.tuplet`, `has.grace`, `repeats.balanced`, `variation.maxIdenticalBars` |
| lyrics | `lyrics.slotsMatchNotes` |
| playback | `midi.programs.distinct`, `midi.programs.inBank`, `tempo.faster {than}`, `source.changed` |
| structure | `structure.form {parts, barsPerPart}` , `score.directive %%score` |
| book | `book.xUnique`, `book.xConsecutive {from}`, `book.tuneCount`, `book.required[]`, `book.consistentField {field}`, `book.sorted {by}`, `book.preserved {originals}` (by title + note-sequence hash), `book.allRender`, `book.noBlankInTune`, `book.indexMatches`, `book.tunesDiffer {fields, min}` (capstone: differ in at least two of key, meter, tempo, mood), `source.hasComment {prefix, minLines}` (capstone `% PROMPT:` lines) |

Every check accepts an optional `tune: <index>` argument to scope it to one tune of a multi-tune file (capstone criteria 4 to 6 apply to tunes A, B and C separately). Coverage was cross-checked against every checkpoint and the capstone criteria in the content plan (sections 3 and 5); rubric items and defect ids are named in the content, never in code.

### 5.5 `rubric.js`
`runRubric(ctx, items) -> {score, max, passed, results:[{label, ok, weight, message, required}]}`. Pass = all `required` items ok and weighted score >= `passAt` (default 100% of required; checkpoints 70% weighted per content plan). Stretch items add bonus only. Each failed item produces its `failMessage` (content) or the check's own specific message.

### 5.6 Other pure modules

| Module | Role |
|---|---|
| `feedback.js` | assembles result into UI feedback: per-defect list for `fix`, per-blank map for `fill`, per-note for `build`/`staff`; escalation (hint ladder) |
| `build.js` | scale/chord/interval truth tables: semitone patterns, key spelling helper, pitch-class set comparison, root-position check |
| `staff.js` | pure y-to-pitch mapping for `STAFF` (treble/bass, ledger lines, accidental palette), pitch to ABC spelling given key |
| `ear.js` | seeded RNG (mulberry32), question generator per kind, accuracy bookkeeping, ABC clip builder (`[CE]` harmonic vs `C E` melodic, progression in key) |
| `rhythm.js` | tap evaluation: align to first tap, adaptive tolerance, hit/miss/early/late classification, calibration offset |
| `prompt-score.js` | applies `prompt-checklist.json` rules (regex, keyword sets, simple count heuristics) to learner prompts; returns per-item `{present, evidence, hint}` and a coaching score; configurable `requiredItems`; output side: `stripFences(text)`, then prescan + parse + bars + header checks |
| `book.js` | pure text operations over a tune book: `splitTunes`, `mergeBooks`, `renumber`, `reorder`, `renameTitle`, `duplicate`, `deleteTune`, `buildIndex`, `normalizeBlankLines`; used by the BOOK checker and the tunebook manager UI so the manager and grader share semantics |
| `progress-rules.js` | lesson/module/checkpoint completion and unlock rules, weighted scoring, review queue |
| `spec.js` | build-time validation of lesson front matter and exercise blocks against the per-type field tables (4.5) and the check registry; used only by `tools/content-lint.mjs` and its tests |

### 5.7 Feedback style
Every message names a location and expectation, never just "wrong": "Bar 3 has 5 beats; expected 4 (M:4/4)." Messages are keyed (`bars.over`, `bars.under`, `repeat.open_without_close`) in `strings/en.json`, parameterized, plain language, with an optional "learn more" link to a lesson id. Content `feedback` can override per key per exercise.

---

## 6. Player requirements

Base: wildcat `player.js` (CreateSynth + TimingCallbacks, lazy primed synth, warped timeline, keep-position re-render) and `notation.js` cursor (bar/dot/highlight, click-to-seek). Keep these; do not use `SynthController` (wildcat found it resets badly on re-render). Both become factories (section 3.3) because lessons show several scores and one live workbench.

**abcjs 6.7.2 facts verified in review** (vendored `abcjs-basic-min.js`, source read plus Node runs with `getMidiFile`/`setUpAudio`):
- `chordsOff` and `voicesOff` are options of `CreateSynth.init({options})`; they reach the sequencer through `visualObj.setUpAudio(options)`. `chordsOff:true` removes the whole chord/bass accompaniment track (verified: the extra channel disappears from the MIDI output). `voicesOff` is `true` or an array of track indices; listed tracks stay in the timeline but emit no notes (verified: that voice's note-ons vanish, others and the chord track remain).
- Track index = flattened voice order = `%%score` order (section 5.2). Muting is a synth-time option only; the rendered score is unchanged, so no ABC-derived muted variant is needed.
- Per-voice instruments come from `%%MIDI program` placed after that voice's `V:` line (a global line applies to the next voices); the synth `program` option is only a default for voices without their own `%%MIDI program` (verified: with `program:40`, voices declaring 73 and 33 keep them), so wildcat's "instrument" setting never overrode explicit programs; the lesson player drops it, the sandbox keeps it as "default instrument for voices that declare none".
- `parseOnly(text)[0]` objects expose `setUpAudio`, `millisecondsPerMeasure`, `getBeatsPerMeasure`, so `playSnippet` needs no DOM.
- Both options force a new synth (like tempo): the primed synth is discarded and priming repeats (a short "Loading sound" each time).

| Requirement | Design |
|---|---|
| Play / pause / stop / loop | as wildcat; keyboard: Space (outside editor), Ctrl+Enter plays from anywhere, Esc stops |
| Tempo | percent warp slider 25 to 300% (wildcat), persisted; lesson `Q:` is the 100% reference |
| Cursor | port wildcat three cursor types; highlight pairs with prefers-reduced-motion (no smooth scrolling) |
| Chords toggle | `Player.configure({chordsOff})` added to the `options` object built in `_ensureSynth` and to the "audio changed, discard synth" condition in `configure` (today only `warp`/`program` trigger it); button "Chords" in the player bar; per-step default via spec (`chords: off` for lesson 5.4's first listen) |
| Per-voice mute | `Player.configure({voicesOff:[trackIndex]})`, same plumbing; the player bar lists voices (names from `V:` `name=`/`snm=`, track index from `model.js`) as toggle buttons, shown only for multi-voice tunes; a change discards the primed synth and resumes at the same position |
| Instrument | no global setting in lessons: the wildcat `program` option is removed from the lesson player; each voice plays its `%%MIDI program`. The sandbox may keep it as an optional "default instrument" (applies only to voices that declare none); off by default and never active in lessons |
| Snippet playback | `playSnippet(abc, {chordsOff?, voicesOff?, tempo?, onEnd})`: `parseOnly` visualObj plus its own `CreateSynth`, no render, no cursor, no effect on the main tune. For EAR: a single interval (`C G` melodic or `[CG]` harmonic), a chord, a scale, a progression, generated by `ear.js`. The shared audio manager cancels any other playback first |
| Metronome and tap | `metronome.js`: WebAudio click (oscillator, no assets), count-in bars, accents on beat 1, schedule from `AudioContext.currentTime`; tap capture uses `performance.now()`; user-adjustable latency offset (setting `tap_offset_ms`, calibrated by a 4-tap "calibrate" button) |
| Offline sound bank | `soundFontUrl: 'sf/'` served from the bundled bank through `soundbank.find_sample` (port unchanged). Missing bank in a source checkout: no silent online fallback (see 9); the app shows a non-blocking banner "Audio samples not installed (run build or tools/make_soundbank)" and the player is disabled, content stays usable |
| Loading UX | "Loading sound..." state with `aria-live` text; first-play priming can take a moment |
| Errors | player errors surfaced via `announce()` and status bar, never alert dialogs |

Spike S1 is dropped: the assumptions were verified (above), so what remains is regular test work: Node tests for `trackIndex` order and for `setUpAudio` programs and `chordsOff`/`voicesOff` effects, and a manual listen to lessons 5.4 and 7.1 in the first vertical slice (real WebView2 audio cannot run on CI).

---

## 7. Persistence

### 7.1 Locations

| What | Where | Format |
|---|---|---|
| Settings | `%APPDATA%\MusicABC\settings.json` | JSON, `schema_version` |
| Progress | `%APPDATA%\MusicABC\progress.json` (+ `progress.json.bak` of the previous good save) | JSON, `schema_version` |
| Learner tunes | `<workspace>\tunes\*.abc` | ABC (one tune per file) |
| Tune books | `<workspace>\books\*.abc` (incl. default `My Tune Book.abc`) | ABC (many tunes) |
| Deleted files | `<workspace>\.trash\` | moved, not erased |
| WebView profile | `%LOCALAPPDATA%\MusicABC\webview` | managed by WebView2 |
| Logs | `%LOCALAPPDATA%\MusicABC\logs\app.log` (rotating, local) | text |
| Workspace default | `<Documents known folder>\Music ABC` (follows OneDrive Known Folder Move; user can change in settings; stored in settings). The uninstaller never touches it | folder |

Why Documents: the learner's `.abc` files are their own work, should be visible, backed-up and openable by other tools (and by wildcat). Installed program files stay read-only (as wildcat).

### 7.2 Progress schema (v1)
```json
{
  "schema_version": 1,
  "created": "2026-01-01T10:00:00Z", "updated": "...",
  "content_version": "<hash of manifest when last written>",
  "personalization": {"style": "calm", "instrument": 73},
  "lessons": {
    "m3-l3": {"status": "completed_with_help", "updated": "...",
              "steps": {"m3-l3-s1": {"passed": true, "attempts": 2, "helped": false, "at": "..."}}}
  },
  "checkpoints": {
    "m3-cp": {"best": 0.83, "passed": true,
              "attempts": [{"at": "...", "score": 0.67, "checks": {"bars.match": true}}]}
  },
  "ear": {"interval": {"asked": 24, "correct": 17}},
  "capstone": {"status": "in_progress", "book": "books/My Capstone.abc"}
}
```
Status per lesson is derived (stored for convenience, recomputed on load from `steps` and the current manifest, so adding or removing steps in a content update re-evaluates cleanly). Unknown ids (removed lessons/steps) are kept but ignored. Raw learner answers/ABC are not stored in progress (the work is in the `.abc` files). Attempts arrays capped (last 10).

### 7.3 Integrity
- Atomic write (temp + replace, as wildcat `Settings.save`/`write_abc`), debounced from the UI (500 ms) and flushed on window close.
- Corrupt or unreadable `progress.json`: rename to `progress.corrupt-<ts>.json`, load `.bak` if valid, else start fresh and show a notice (never silently discard).
- Concurrency: a named Windows mutex (section 3.2) stops a second instance from running; it shows "already running" and exits, so there are never two writers.

### 7.4 Versioning and migrations
- Both JSON files carry integer `schema_version` (1 in v1). Write the migration hook (ordered list of `migrate_N_to_N1(dict)`, empty in v1) but no migrations until a v2 exists; when one does, write a one-time `progress.v<N>.bak` first. Files with a newer version than the app are opened read-only with a notice (no downgrade writes).
- Settings (adapted from wildcat): `theme` (auto/light/dark), `cursor_type`, `zoom` (UI scale 0.8 to 1.5), `tempo`, `loop`, `chords_on`, `editor_width`, `workspace_dir`, `tap_offset_ms`, `reduced_motion` (auto/on/off), `window {width,height,maximized}`. Dropped from wildcat: custom colors, recent files (workspace listing replaces it); `instrument` survives only as the sandbox's optional default (section 6). Wildcat's `Settings.apply`/`ui_dict`/`load` structure and its `width/height/maximized` handling (kept out of `ui_dict`) carry over. Validation per field in `apply()` as wildcat.
- Content updates: step ids are stable and never reused. v1 enforces it with a committed manifest snapshot test (`tests/js/content.test.js`) that fails when a published id disappears; the `retired-ids.yml` mechanism is deferred until a first release exists.

### 7.5 Tune and book handling in the app
- Lesson 1.3 "save to My Tune Book": `book_append("books/My Tune Book.abc", abc)` assigns the next free `X:`; module 8 exercises read that file.
- Sandbox: "New tune", "Save", "Save as", list of workspace tunes and books, Import/Export (native dialogs). Encoding, BOM and newline preservation from `fileio.py`. Unsaved edits prompt on navigation and on close.
- The tunebook manager operates on a book file; operations are pure `book.js` transformations on text, preview then write (atomic); a timestamped backup (`.abc.bak`) is made before bulk operations (split/merge/renumber), matching lesson 8.4's "keep a backup".

---

## 8. UX

### 8.1 Layout
Two panes (resizable splitter, remembered):
- Left, **lesson pane** (about 40%): breadcrumb (Module > Lesson), the current key point, then the current step's prompt, hints, Check, Show solution, feedback area. Previous steps collapse above, completed ones stay re-openable.
- Right, **interactive pane** (about 60%): the step's widget. For editing types it is editor (top) + sheet music + player bar (bottom, sticky); for `qc/match/order/ear/rhythm/staff` it is the widget plus a compact score/player when relevant.
- Top bar: course menu (progress map), Sandbox, Tune Books, Prompt Workshop, Cheat sheet, Settings.
- Narrow windows (< 900 px): stacked layout (lesson on top, interactive below) with a toggle; min window 640x420 (wildcat). Notation re-renders on resize (debounced; `keep` re-render preserves playback position as in wildcat).

### 8.2 Navigation and progress map
- Home screen: "Continue where you left off", module cards with progress rings, checkpoint markers, estimated time left.
- Progress map: 10 modules as a vertical path; lesson dots with states (not started, in progress, completed, completed with help); locked lessons are visually distinct but never hidden (modules open freely after Module 3). Final "can do" summary mapping outcomes O1 to O6 to the exercises that proved them.
- Routes (`#/home`, `#/lesson/<id>/<step>`, `#/sandbox`, `#/books`, `#/prompts`, `#/settings`) so Back/Forward work and refresh keeps place.
- Shortcuts: Ctrl+Enter check, Alt+H hint, Alt+N / Alt+P next/previous step, Space play (outside text inputs), Ctrl+S save (sandbox), Ctrl+/ cheat sheet, `?` shortcuts list.

### 8.3 Accessibility (WCAG 2.1 AA target)
- Everything operable by keyboard: visible focus ring, logical tab order, drag-and-drop (`match`, `order`, tunebook reorder) has a keyboard mode (select, move with arrows, confirm) and Move up/down buttons; staff click input has a keyboard alternative (arrow keys move a cursor line/space, Enter places, plus the choice-button fallback).
- Landmarks and labels: `main`, `nav`, `aside` regions; every control has an accessible name; feedback and player state go through an `aria-live="polite"` region (`announce()`); rendered score SVG gets `role="img"` with an `aria-label` built from the tune title and a text summary ("4 bars in G major, 4/4"); an "ABC text" view is always available as the accessible equivalent of the score.
- Non-audio alternatives for every audio-dependent step (`audioAlt`, `rhythm` pattern-picker fallback, `ear` "show the notes" read-and-answer variant that grants lower credit weight only in checkpoints, never blocking).
- Contrast: color tokens designed for >= 4.5:1 text and >= 3:1 UI/notation against paper in both themes; never color alone for pass/fail (icons + text); cursor colors validated in both themes.
- Motion: respects `prefers-reduced-motion` (no animated scroll, no shake animation on wrong match; static marker instead).
- Zoom: UI scale setting and Ctrl +/- (notation zoom as in wildcat), min touch/click target 32 px.
- Audit step in the test plan: manual screen-reader pass (NVDA) on one lesson of each widget family before release.

### 8.4 Themes
CSS custom properties on `:root`; `theme: auto|light|dark` (auto follows `prefers-color-scheme` via WebView2). Background color passed to pywebview at window creation to avoid flash (wildcat does this). Notation colors derive from tokens (notation ink on paper in light; light ink on dark paper in dark), not user-configurable.

### 8.5 Tone and microcopy
Concise, one idea per screen, strings in `strings/en.json`; no timers except optional rhythm tap; no streaks or guilt mechanics.

---

## 9. Security

Inherits wildcat's server hardening, tightened:

| Control | Detail |
|---|---|
| Bind | `127.0.0.1`, ephemeral port; never `0.0.0.0` |
| Secret path | random per-process token as the first path segment (`secrets.token_urlsafe(16)`); every other path is 404 |
| Host header check | only `127.0.0.1:<port>` / `localhost:<port>` (anti DNS-rebinding), 403 otherwise |
| Methods | GET/HEAD only (wildcat defines no `do_POST`, so `BaseHTTPRequestHandler` already answers other methods with 501; add a test, no code needed) |
| Path traversal | asset path resolved and checked `is_relative_to(assets_dir)`; `soundbank/` is not served as plain files, only through the `sf/` route that validates `<instrument>-mp3/<Note>.mp3` shape against the mapping; `content/` JSON served as read-only assets |
| Headers | `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Cache-Control: no-store` (samples cacheable), plus `Cross-Origin-Resource-Policy: same-origin` |
| CSP (on the page) | `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self' data:; connect-src 'self'; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'`. Same as wildcat except **no online soundfont host in `connect-src`**. Decision from the abcjs 6.7.2 source: abcjs inserts an inline `<style>` element into every rendered SVG (`insertStyles`, on each render) and sets `style` attributes with `setAttribute("style", ...)` (chord-symbol accidentals use `font-size:0.7em`; its hidden measuring `div` uses `visibility:hidden`). A strict `style-src 'self'` would log CSP violations on every render and drop that sizing, so `'unsafe-inline'` stays for styles. The protection that matters, `script-src 'self'` (no inline or eval scripts), is strict. Own code must not rely on it: set styles through CSSOM/classes, never `style=` markup. No spike needed |
| Navigation | the window only ever shows the app origin: Markdown links are limited to internal `#/` routes (lint), `target=_blank` is not used, and a `loaded`/navigation guard in `app.py` cancels any other URL so `window.pywebview.api` is never exposed to a foreign page |
| No remote calls | no CDN, fonts, analytics or update check. Static test in CI greps the built assets and content for `http://`/`https://` URLs outside an allowlist (namespace URIs, docs links shown as text). The only outbound connection the app can make is task 46's Claude call, made only on a Send click. It goes from Python through the Anthropic SDK and never from the page, so the CSP keeps `connect-src 'self'` and no AI host appears in assets or content |
| Dev-only sound location | wildcat's online soundfont fallback is dropped (it needs the CSP host and a network); `MUSICABC_SOUNDBANK` points at a local folder, never a URL |
| Bridge | methods validate types and ranges, never execute strings, accept ids not paths (workspace-confined), sanitize names (no `..`, no drive or UNC, no reserved Windows names, `.abc` extension enforced, length cap), 20 MB cap on read, atomic write; return structured errors; `window.pywebview.api` only exposes the `Api` class (private members underscore-prefixed) |
| Content safety | learner and AI-pasted ABC is data: rendered by abcjs only; `innerHTML` is never used with learner text (abcjs warning strings are tag-stripped as in wildcat `stripTags`, rendered via `textContent`); compiled Markdown HTML is generated at build time from trusted repo content with raw HTML disabled |
| AI | every prompt input has "Send to Claude" as its main action (task 46); "Copy prompt" and the paste box stay for samples and repair. Rules: <br>• There is no toggle: it works whenever a key is configured, and without one prompt inputs show a notice pointing to Settings. <br>• A one-time consent notice appears before the first send. <br>• Nothing is sent without a "Send to Claude" click, and nothing at startup or in the background. <br>• It sends only the prompt, plus in repair and follow-up modes the tune text the learner chose. <br>• An entered API key is encrypted with DPAPI for the current Windows user in `local_dir`. It is never in `settings.json`, never sent to JS, never logged and never in error text. <br>• The answer is untrusted text that goes through the same strip, validate and repair flow as a pasted answer. |
| Privacy | progress and tunes stay local; logs contain no learner text beyond error codes |
| Dependency hygiene | vendored abcjs hash recorded in `assets/vendor/abcjs/SHA256`; CI `npm audit` (dev tooling) and `uv lock --check`; pywebview/pyinstaller pinned by `uv.lock` |

---

## 10. Testing, CI, packaging, versioning

### 10.1 Test layers

| Layer | Tool | What |
|---|---|---|
| Python unit | `unittest` | port wildcat tests: `test_fileio` (encodings, BOM, newline, atomic), `test_server` (token, Host check, traversal, CSP header, `sf/` mapping; it patches `server.assets_dir` and `MUSICABC_SOUNDBANK`, adjust names), `test_soundbank` (mapping/aliases/ranges, plus `instruments.json` equals `BUNDLED`), `test_settings` (validation, atomic save); add `test_progress` (corruption recovery, `.bak`, unknown ids, newer schema read-only), `test_workspace` (name sanitizer, confinement, trash, append-tune numbering, case-insensitive collisions), `test_api` (argument validation against `api.py` with fake dialogs; no `webview` import needed) |
| JS unit (pure) | `npm test` (= `node --test "tests/js/**/*.test.js"`; quote the glob so Node, not the shell, expands it on Windows; Node 22+ treats arguments as globs and a bare directory name matches nothing) | prescan (one fixture per code), model (fractions, tuplets, pickup, voices, lyrics slots), compare, each check, rubric, prompt-score (positive/negative prompts), `book.js` ops, `ear.js` (seeded determinism), `rhythm.js`, `staff.js`, `progress-rules.js`, `feedback.js` |
| Content tests | `node tools/content-lint.mjs` + `node --test tests/js/content.test.js` | lint passes; every `fix`/`write`/`fill`/`build` exercise: solution passes and start fails; every `prompt` sample classified as expected; snapshot of the compiled manifest (step ids stable) |
| Golden validator tests | `tests/js/fixtures/*.abc` + expected JSON | regression for model output; abcjs upgrade shows diffs immediately |
| UI smoke | wildcat's browser mock approach (`?mock=1`, `bridge-mock.js`); no browser automation in v1 (Playwright is NOT adopted); manual checklist plus optional local `msedge --headless --screenshot` | page loads, a lesson renders, a step passes, no console errors; kept as a manual script in `tools/smoke.md`. Also run once on the frozen exe before a release (R9) |
| Accessibility | manual checklist per release, axe-core run locally on demand (not a project dependency) | section 8.3 |

Node-testable by design: no validator imports DOM or `window`; abcjs injected.

### 10.2 CI (GitHub Actions, `.github/workflows/ci.yml`, `runs-on: windows-latest`)
Triggers: push and pull request to `main`. One job, sequential steps (split only if it becomes slow):
1. `astral-sh/setup-uv` (installs Python 3.14 from `pyproject.toml`), `uv sync --frozen`, `uv lock --check`, `uv run python -m unittest discover -s tests -v`. Nothing in the Python tests imports `webview` (section 3.2), so no GUI or WebView2 is needed on the runner.
2. `actions/setup-node` (24), `npm ci`, `npm test`.
3. `npm run content:lint` (spec, abcjs parse, bar lengths, solution/start checks, external-URL scan of assets and content), then `npm run content:build`; upload `content-lint-report.json`; failing lint fails the PR.
Everything needs only the repo (abcjs is vendored; no sound bank, no audio, no network beyond package installs), which is why it is feasible on `windows-latest`. Not in PR CI: sound bank rendering (SoundFont + ffmpeg, slow), PyInstaller and the installer: those are local, via `build.ps1`, as in wildcat. A manual `release.yml` (cache the bank, run `build.ps1`, attach the installer) is optional and post-v1.

### 10.3 Packaging and distribution
Reuse wildcat's build almost verbatim:
- `build.ps1` (adapted; 69 lines in wildcat): `uv sync --frozen`; `npm ci && npm run content:build` (new); ensure sound bank (`tools/make_soundbank.py` ported, fed from `soundbank.py`; probe file `assets/soundbank/acoustic_grand_piano-mp3/C4.mp3`; needs GeneralUser-GS.sf2 + ffmpeg, env `MUSICABC_SOUNDFONT`; runs under the throwaway Python 3.12 environment, section 2.2; drop wildcat's hard-coded `..\media-stack` fallback path); PyInstaller with `installer/MusicABC.spec` (port of `WildcatABC.spec`: datas = whole `assets` incl. compiled content, vendored abcjs and the bank, under `music_abc/assets`; `collect_data_files("webview")`; hiddenimports `clr`, `webview.platforms.edgechromium`, `webview.platforms.winforms`; excludes as wildcat; entry `installer/launcher.py`); Inno Setup `installer/MusicABC.iss` (port: per-machine install, WebView2 check, Start-menu shortcut, GeneralUser-GS license file included, new AppId GUID, version injected `/DAppVersion`; **no `.abc` association**: drop wildcat's `[Registry]` block, `ChangesAssociations`, the `fileassoc` task and `AbcHandlerIsFreeOrOurs`; uninstall leaves the workspace and `%APPDATA%` data alone).
- `installer/launcher.py`, `version_info.txt`, icon: adapt. `make_doc_icon.py`, `abc-file.ico` and `samples/` are not needed.
- Sound bank: generated, git-ignored (`src/music_abc/assets/soundbank/`), as wildcat. Package size about 80 to 110 MB installed (PyInstaller + WebView DLLs + bank). Documented in README with the SoundFont download link.
- Distribution: installer exe attached to GitHub releases; silent install flags as wildcat. No auto-update (offline-first); the About screen shows the version and content version.

### 10.4 Versioning
- App: SemVer in `pyproject.toml` (`version`), `__version__` read from package metadata with a source fallback; Conventional Commits (goal.md) feed release notes.
- Content: `contentVersion` hash in the manifest; progress stores it for diagnostics only. Step id stability enforced by the manifest snapshot test (7.4).
- abcjs: pinned vendored version with SHA256; upgrading is a deliberate PR that must keep the golden and content tests green.
- Schemas: `schema_version` integers for settings/progress (7.4).

### 10.5 Process (goal.md "Execution" and "Version control")
The task document derived from this plan must make these rules executable:
- One task = one branch (`feat/<task-slug>`, `fix/...`, `chore/...`, `docs/...`) = one PR to `main`. The implementer agent builds it with tests; the reviewer agent reviews the diff against the task text; only a reviewed and approved task is committed, pushed and opened as a PR. Never push to `main` directly.
- Conventional Commits for every commit and PR title (`feat(player): add chordsOff toggle`); scopes follow the modules in section 3 (`server`, `workspace`, `progress`, `validators`, `content`, `player`, `editor`, `lesson`, `installer`, `ci`).
- A task's definition of done includes: `uv run python -m unittest`, `npm test`, `npm run content:lint` green; the CI workflow (task 1 or 2 of the breakdown, so every later PR is checked) passes on the PR.
- Task order puts the CI workflow and the content lint skeleton first, then a vertical slice (server, bridge, workbench, validators core, module 1 and 3, all 14 widgets once), then bulk content, then packaging.

---

## 11. Repository layout

```
music-abc/
  goal.md  README.md  LICENSE
  pyproject.toml  uv.lock  .python-version
  package.json  package-lock.json            # dev tooling only (js-yaml, markdown-it); scripts: test, content:lint, content:build
  build.ps1
  .github/workflows/ci.yml                   # release.yml optional, post-v1
  docs/plan/                                 # 01, 01a, this file, later task/handoff docs
  content/                                   # authored lessons (section 4)
    course.yml
    m01-orientation/ ... m10-capstone/
    data/ (glossary.yml, prompt-checklist.yml, cheatsheets/, ai-output-samples/, tunebooks/)
  src/music_abc/
    __init__.py  __main__.py
    app.py  api.py  server.py  soundbank.py  fileio.py  paths.py  settings.py  progress.py  workspace.py
    assets/
      index.html  app.css  tokens.css  icon.ico  logo.svg  instruments.json
      vendor/abcjs/ (abcjs-basic-min.js, LICENSE.md, SHA256)
      strings/en.json
      js/
        bridge.js  bridge-mock.js
        core/ (util.js, abc-engine.js, store.js, i18n.js)
        shell/ (app.js, nav.js, router.js, progress-map.js, settings.js)
        lesson/ (loader.js, lesson-view.js, step-runner.js)
        editor/editor.js
        notation/notation.js
        player/ (player.js, audio-manager.js, metronome.js, snippet.js)
        exercises/ (engine.js, types/{qc,listen,live,fill,fix,staff,rhythm,ear,build,write,match,order,prompt,book}.js)
        validators/ (prescan.js, model.js, fraction.js, compare.js, rubric.js, feedback.js,
                     build.js, staff.js, ear.js, rhythm.js, prompt-score.js, book.js,
                     progress-rules.js, spec.js, checks/*.js, index.js)
        tools/ (prompt-workshop.js, tunebook-manager.js, sandbox.js)
        components/ (workbench.js, piano.js, staff-input.js, dnd.js, tap-pad.js, dialog.js)
        instruments.js
      content/                               # GENERATED by content:build (git-ignored)
      soundbank/                             # GENERATED (git-ignored)
  tests/
    test_fileio.py test_server.py test_soundbank.py test_settings.py
    test_progress.py test_workspace.py test_api.py
    js/ (helpers/load-abcjs.js, prescan.test.js, model.test.js, compare.test.js, checks.test.js,
         rubric.test.js, prompt-score.test.js, book.test.js, ear.test.js, rhythm.test.js,
         staff.test.js, progress-rules.test.js, content.test.js, fixtures/)
  tools/
    content-build.mjs  content-lint.mjs  make_soundbank.py  smoke.md
  installer/
    MusicABC.spec  MusicABC.iss  launcher.py  version_info.txt  GeneralUser-GS-LICENSE.txt
```

`.gitignore` adds `src/music_abc/assets/content/`, `src/music_abc/assets/soundbank/`, `node_modules/`, plus wildcat's entries. `docs/plan/tools/check-abc-snippets.js` stays as the planning aid; `tools/content-lint.mjs` supersedes it.

---

## 12. Risks, mitigations, open questions

| # | Risk | Mitigation |
|---|---|---|
| R1 | abcjs misses errors (K: last, duplicate X:, unbalanced repeats, lyric counts, blank-line splits) | own prescan and model checks (section 5); fixture per code; lint blocks content with unintended defects |
| R2 | `STAFF` click-to-pitch is the costliest widget | isolated `staff-input.js` + pure `staff.js`; choice-button and typed-ABC fallback always on; no lesson depends on placement; scheduled last |
| R3 | `voicesOff` takes a track index that follows `%%score` order, not `V:` order | resolved by reading abcjs 6.7.2 and running it (section 6); `model.js` exposes `trackIndex`; golden tests for `%%score 1 2`, `2 1`, `(1 2)`, `{1 2}`; no spike |
| R4 | Tap timing precision and latency in WebView2/Windows (audio output latency, GC jitter) | adaptive tolerance, calibration, pattern-picker fallback, `RHYTHM` never blocks (skip allowed) |
| R5 | Content volume (43 lessons plus fixtures) is the real critical path | content lint and spec checks first; vertical slice (module 1 and 3 complete, all 14 types demonstrated at least once) before bulk authoring |
| R6 | Prompt-checklist regexes are brittle or too strict | coaching score not a gate (except required items), test corpus of good/bad prompts in `tests/js`, tune with real learners; keep rules in data (`prompt-checklist.yml`) |
| R7 | abcjs injects inline `<style>` and `style` attributes | resolved: `style-src` keeps `'unsafe-inline'` as in wildcat; `script-src 'self'` stays strict (section 9) |
| R8 | Sound bank not in git: contributors and CI cannot hear/play | CI never needs audio; player degrades gracefully with a banner; documented bank build; developers can reuse wildcat's rendered bank via `MUSICABC_SOUNDBANK` |
| R9 | Python 3.14 plus pywebview plus PyInstaller compatibility drift | pinned by `uv.lock`, same toolchain as wildcat (already working); smoke test of the frozen exe before release |
| R10 | Progress/content drift after content updates | stable step ids, derived status, manifest snapshot test, tolerant loader |
| R11 | Installed size and first-play latency (each `chordsOff`/`voicesOff`/tempo change re-primes the synth) | bank limited to 26 instruments (as wildcat); lazy synth priming; snippet synth reuse |

**Decisions already made (not open):** desktop pywebview; vanilla ES modules; compiled Markdown content (Node build step, no JSON-schema library); `unittest` + `node:test`; workspace in the Documents known folder; Apache-2.0; no online fallback for sound; English only; Claude assistant on every prompt input, with the learner's own API key (task 46, required, owner decision 2026-12-01); Windows only for v1; one-job CI; CSP keeps `'unsafe-inline'` for styles only.

**Former open questions, now decided (review)**
1. Node as a contributor/CI prerequisite: **accepted.** The grading logic and the lint must run against abcjs under Node anyway, so a Python-only content pipeline would still need Node. Runtime and installer need no Node.
2. Placement test in v1: **no.** It adds a content file, a flow, a progress field and a home entry for little value: modules already open freely after Module 3 and lessons are short. Revisit after real learners use v1.
3. `.abc` file association: **skip.** Wildcat is the viewer that owns `.abc`; a tutorial that also claims the association fights it and adds registry code. Learners open work from the workspace folder inside the app, and the sandbox and tune book screens have an explicit "Import..." button (native file dialog); drag-and-drop of files onto the window is not used because it is unreliable in WebView2 (wildcat removed it).

Nothing is left open for the human except the items in `02a-application-plan-review.md`.

---

## 13. Reuse map from wildcat (summary)

Wildcat layout (checked): `src/wildcat_abc_notation/{app,server,soundbank,fileio,paths,settings}.py` and a flat `assets/` (`index.html`, `app.css`, `app.js`, `editor.js`, `notation.js`, `player.js`, `util.js`, `instruments.js`, `mock-api.js`, icons) with abcjs at `assets/abcjs/abcjs-basic-min.js`. Wildcat's JS are classic scripts sharing a `WC` global and bound to fixed DOM ids.

| Wildcat file | Action | Changes |
|---|---|---|
| `server.py` (152 lines) | port | rename; remove `ONLINE_SOUNDFONT` and its `connect-src` entry and `soundfont_url()`/online branch; keep CSP otherwise (incl. `'unsafe-inline'` styles); add `Cross-Origin-Resource-Policy`; keep token, Host check, traversal guard, `sf/` route; serve `content/` JSON and ES modules (`.js` already mapped to `text/javascript`); only `index.html` gets the CSP header (module scripts inherit it) |
| `soundbank.py` (176 lines) | port unchanged | `instruments.json` plus a test that it equals `BUNDLED` |
| `fileio.py` (86 lines) | port unchanged | new `NEW_TUNE` |
| `paths.py` (54 lines) | adapt | `MusicABC` names, `MUSICABC_SOUNDBANK`, `workspace_dir()` via known folder |
| `settings.py` (104 lines) | adapt | new fields, `schema_version`, drop colours/recent |
| `app.py` (313 lines) | split and adapt | window lifecycle stays in `app.py`; the bridge moves to `api.py` (new methods, no `webview` import). Do not reuse `_on_loaded`/`_on_drop` (file drop was removed from wildcat; import goes through the Import button and `import_dialog()`). Reuse `_on_closing`, window-state handlers, `_message_box`, `_initial_size`, `webview.start(gui="edgechromium", storage_path=...)`. Drop recent files, `open_path`, document state except for the sandbox |
| `assets/abcjs/*` | copy | to `assets/vendor/abcjs/`, add `SHA256` |
| `assets/notation.js` (269) | port | factory per container, ES module, `highlightRange`, no colour pickers (details in 3.3) |
| `assets/player.js` (278) | port | factory, ES module, `chordsOff`/`voicesOff` plumbing, drop `program`, audio manager; `snippet.js` and `metronome.js` are new files |
| `assets/editor.js` (118) | adapt | factory, locked lines, prescan markers |
| `assets/util.js` (100) | port | ES exports |
| `assets/app.js` (517) | mine, do not port | pieces listed in 3.3; document, recent, colour code is dropped |
| `assets/app.css`, `index.html` | adapt | token CSS, new shell; move the inline `style="position:absolute"` on the icon sprite to a class (own code must not use `style=` markup) |
| `assets/instruments.js` (24) | replace | reads `instruments.json` |
| `assets/mock-api.js` (126) | replace | `bridge-mock.js` with the new method set |
| `tests/test_{fileio,server,settings,soundbank}.py` | port | `server` test patches `assets_dir` and the bank env var (rename); CSP expectation drops the online host |
| `tools/make_soundbank.py` | port | package paths; runs under Python 3.12 |
| `build.ps1` (69), `installer/*.spec`, `.iss`, `launcher.py`, `version_info.txt` | adapt | names, GUID, content build step, no file association (10.3) |
| `docs/plan/tools/check-abc-snippets.js` | evolve | becomes `tools/content-lint.mjs` using shared validators |
