# Implementation Checkpoint

For: the next orchestrating implementation session. Read [`04-implementation-handoff.md`](04-implementation-handoff.md) first (process), then this file (where things stand). Last updated 2026-12-01.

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
| 8 PythonAppWindowAndLauncher | **not started** (deps 4, 7 are on `main`) | |
| 9 FractionAndPrescan | **implemented, not reviewed, not pushed** (see 2) | |
| 10 to 45 | not started | |

`main` at `41d55a6`. Python suite: 189 tests; `npm test` on `main`: 8 tests (task 9 adds 81).

## 2. Resume here

1. **Task 9**: commit `247cc76` on branch `feat/validators-prescan`, in the sibling worktree `C:\Users\geocarlos\workspace\music-abc-validators` (based on `main` at `5118e59`; rebase onto current `main` before pushing, no conflicts expected since it only adds JS files). Next step: spawn a fresh reviewer (loop step 3). The implementer made these calls where the plan is ambiguous; the reviewer should judge them against app plan 5.1 and content plan 8.2:
   - `K_NOT_LAST` = `M:`/`L:`/`Q:` after the first `K:` before any music/`V:`/`P:`; metadata fields (`T C R O S N B G H Z`) after `K:` = `HEADER_FIELD_IN_BODY`.
   - `BLANK_IN_TUNE` reported on the blank line; analysis continues in the same tune.
   - Repeats counted per voice and per `P:` section; a first `:|` without opener is legal.
   - `CHATTER` is a heuristic (3+ letter run with a letter outside the note/decoration alphabet).
   - `VOICE_NOT_DECLARED`: `V:` used in the body but not declared before `K:` (warning).
   - `PERC_NEEDS_K_CLEF`: only `K:`/`[K:clef=perc]` inside the voice counts, not `clef=perc` on the `V:` line.
   - Severities: warn = `CODE_FENCE`, `CHATTER`, `ENCODING_GLITCH`, `VOICE_NOT_DECLARED`, `HEADER_FIELD_IN_BODY`; info = `MISSING_FINAL_BAR`; error = the rest.
   - API: `prescan(text)` returns `{issues, tunes: [{index, startLine, endLine, x}], header}`; `en.json` keys are `prescan.<code lowercased>`.
2. **Task 8** in the main checkout (can run in parallel with the validators chain 9 → 17).
3. Then continue the backend/frontend order per the task plan's dependency table.

When done with the sibling worktree: `git worktree remove ../music-abc-validators`.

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
- Branch names: use the task's **Branch** field exactly (task 5's is `feat/python-workspace`).
- Local Node is 26; CI and `.nvmrc` pin 24 (`engines: >=24`). Python suite count is printed by `uv run python -m unittest discover -s tests`.
