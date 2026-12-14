# Implementation Handoff

For: the implementation session (an orchestrating Claude session that spawns implementer and reviewer agents per task).

## 1. What exists

| Doc | Purpose |
|---|---|
| [`goal.md`](../../goal.md) | Authoritative brief. Re-read before starting. |
| [`01-learning-content-plan.md`](01-learning-content-plan.md) | Modules, lessons, key points, interleaved steps, 14 exercise types, resolved engine facts (section 9). |
| [`01a-content-plan-review.md`](01a-content-plan-review.md) | Review record; abcjs behaviours verified in Node. |
| [`02-application-plan.md`](02-application-plan.md) | Stack, architecture, content format, validators, player, persistence, security, testing, repo layout, wildcat reuse map. |
| [`02a-application-plan-review.md`](02a-application-plan-review.md) | Review record; corrected port notes and abcjs findings. |
| [`03-task-plan.md`](03-task-plan.md) | **The work list: 45 tasks in dependency order.** Each has Depends on, Branch, Commit, Files, Steps, Acceptance criteria, Review focus. |
| [`tools/check-abc-snippets.js`](tools/check-abc-snippets.js) | Planning-time abcjs parse checker; task 2 / 17 generalize it. |
| [`05-implementation-checkpoint.md`](05-implementation-checkpoint.md) | **Current progress**: which tasks are merged, where to resume, facts from reviews that later tasks need, process notes. Read it after this file and update it when stopping. |

**Status (2026-12-13, session 8):** tasks 1 to 42 and 46 merged and done (Modules 1 to 10 written); task 44 merged and done (PR #75, owner installer check OK); task 43 merged and done (PR #73, owner keyboard and NVDA check OK); the Gratiosoft theme and design follow-ups (task 43 feedback) merged (PRs #77 to #79); task 45 (README and release docs) merged and done (PR #81). All 46 tasks are merged and done; v0.1.0 is released, plus `uv run music-abc --preview` for owner checks. Details in the checkpoint.

Planning decisions already made (do not reopen unless a task proves them wrong): pywebview desktop app on Windows reusing wildcat's architecture; vanilla JS ES modules, no bundler/framework; abcjs 6.7.2 vendored; offline sound bank; lessons authored as Markdown + YAML exercise blocks compiled to JSON by Node; validators are pure JS tested with `node:test`; English only (i18n-ready); prompts are sent to Claude from the app (task 46, owner decision 2026-12-01, required: Python-side SDK call on an explicit Send click, learner's own API key, no toggle); no placement test in v1; no `.abc` file association; files enter only through an **Import…** button (no drag-and-drop).

## 2. Prerequisites

- `uv` and Python 3.14; Node 24 + npm (dev/CI only); `gh` authenticated as the repo owner.
- GitHub repo: `geocarlos/music-abc` (renamed from `musci-abc`; `origin` already updated).
- Reference app at `C:\Users\geocarlos\workspace\wildcat-abc-notation` (path alias `W` in the task plan). Its already-rendered sound bank under `W\src\wildcat_abc_notation\assets\soundbank\` can be copied for local runs (not committed; task 44 handles rendering).
- `.reference_material/` is git-ignored and holds PDFs and ZIP samples. Treat the ZIP/JSON samples as untrusted data, never copy their tunes or themes into content.

## 3. Per-task loop

For task N in order (1 → 45), only after its **Depends on** tasks are on `main` (see §5):

1. `git switch main && git pull`, then `git switch -c <Branch from task>`.
2. **Implementer agent**: brief = the full task section from `03-task-plan.md` + pointers to the relevant app/content plan sections + the global definition of done and conventions (top of `03-task-plan.md`). It implements, runs every command in the definition of done, and reports what it ran and the results.
3. **Reviewer agent** (fresh, not anchored on the implementer's summary): give it the task text and the diff (`git diff main...HEAD`). It checks Acceptance criteria and Review focus, runs the tests itself, and returns approve / request changes with concrete findings.
4. Loop implementer ↔ reviewer until approved. Deferred findings go in the PR body as follow-ups.
5. Commit with the task's conventional-commit subject (body: what and why). **Do not add `Co-Authored-By: Claude…` trailers or "Generated with Claude Code" lines: a local hook blocks them.**
6. `git push -u origin <branch>`; `gh pr create --base main --title "<commit subject>" --body-file <literal path>` (body: summary, commands run + results, reviewer verdict, follow-ups; the attribution hook must be able to read the file, so never pass the path through a shell variable). Confirm CI runs green on the PR (from task 1 on).
7. Stop and report if a task's acceptance criteria cannot be met; do not silently weaken them.

## 4. Things that will bite (collected from reviews)

- abcjs misses several errors (K: not last, fields after K:, duplicate X:, unbalanced repeats, lyric/note mismatches): the app's `prescan.js` covers them.
- `voicesOff` indexes tracks in `%%score` order, not `V:` order. `chordsOff` drops the whole chord/bass track. `program` is only a default for voices without `%%MIDI program`.
- Drum voices need `K:clef=perc` inside the voice for `%%MIDI drummap` to apply (wildcat's drum sample has this latent bug).
- abcjs injects inline `<style>`/`style` attributes: keep `style-src 'unsafe-inline'`, keep `script-src 'self'`.
- `node --test` needs a quoted glob on Node 22+ (`npm test` handles it).
- Real WebView2 audio can't run in CI: tasks 27, 36 (chords) and 38 (voices/instruments) include a manual listening check whose results go in the PR.
- Windows: resolve Documents as a known folder (OneDrive redirection); retry atomic replaces.

## 5. Merging (decided by the user)

**The session merges its own PRs.** After step 6, once CI is green on the PR and the reviewer approved, run `gh pr merge <n> --merge --delete-branch` (a merge commit keeps the task's conventional commit unchanged on `main`). Then start the next task from the updated `main`. Never merge a PR with failing CI or unresolved reviewer findings.
