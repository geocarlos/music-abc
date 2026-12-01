# Implementation Checkpoint

For: the next orchestrating implementation session. Read [`04-implementation-handoff.md`](04-implementation-handoff.md) first (process), then this file (where things stand). Last updated 2026-12-01 (session 2).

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
| 13 to 17, 19 to 45 | not started | |


## 2. Resume here

1. All session-2 PRs are merged. On `main` the suites pass with Python 212 tests and `npm test` 306. There are no extra worktrees.
2. Next tasks: 13 and 14 (each needs 11), then 15 (needs 12, 13 and 14), plus 19 and 20 (they need 10 and 18). These can run as two parallel chains in a sibling worktree: validators 13 to 17 and frontend 19 to 21.
3. **Manual checks no human has done yet** (the user was given these steps):
   - Task 8 needs the real window opened. Until task 16 builds the content, a temporary `src/music_abc/assets/content/manifest.json` containing `{}` is needed to launch it; delete it afterwards. Check that the window shows the shell, that a second launch shows "already running", and that closing exits cleanly.
   - Task 18 needs these checked in that window: the theme switch from Settings, Back and Forward, splitter drag and arrow keys on a lesson route, stacking below 900 px, and Ctrl +/−/0 zoom persisting across a restart.
   - If the user reports a problem with any of these, fix it before task 19 builds on the shell.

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

**Assets**
- `instruments.json`: 26 `{program, name, family}` + one `{name: "Drum kit", family: "Percussion", drums: true}` with **no `program`**. UI `instruments.js` and the `midi.programs.inBank` check must filter `drums` entries.
- abcjs vendored files are `-text` in `.gitattributes` (hash stability).

**Open follow-ups (small, pick up when touching the file)**
- `server` tests: add `..%5C` and drive-letter traversal cases; assert `Connection: close` on 405.
- `workspace.py`: replace `f"...{e.strerror or e}"` with a fixed fallback string (avoid path leak).
- `api.py`: friendlier OSError messages in `_safe`; length cap on ids in `_id_in`.
- `progress.py`: optionally expose `unavailable` in the snapshot; no fsync; orphaned `.tmp` files are not swept.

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
