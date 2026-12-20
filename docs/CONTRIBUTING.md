# Contributing

This guide is for people who change the code or the lessons. To set up a working copy, follow
"Run from source" in the [README](../README.md).

## The rules in short

- One task, one branch, one pull request into `main`. Never push to `main` directly.
- Use conventional commits.
- Every change leaves all four checks green (see below).
- Do not commit generated files.

## Branches

- Start from an up-to-date `main`:

  ```powershell
  git switch main
  git pull
  git switch -c <branch>
  ```

- Name the branch `<type>/<short-topic>`, for example `feat/ai-assistant`, `fix/no-abc-toggle-beside-editor`
  or `docs/readme-release`. Planned tasks use the branch given in the task plan.

## Commits

- Use [conventional commits](https://www.conventionalcommits.org/): `type(scope): subject`.
  - Types in use: `feat`, `fix`, `docs`, `chore`. Other conventional types are fine when they fit.
  - Scopes: `ci`, `server`, `workspace`, `progress`, `api`, `app`, `validators`, `content`, `player`,
    `editor`, `notation`, `lesson`, `exercises`, `shell`, `tools`, `installer`, `docs`.
- Keep the subject short and in the present tense. Use the body to say what changed and why.
- Do not add `Co-Authored-By` trailers or "Generated with" lines to commit messages or pull request
  descriptions. A hook in the maintainer's setup rejects them.
- Commit a completed, reviewed change as one commit. Tasks in the plan name their commit subject.

## Pull requests

- Push the branch and open a pull request into `main`. The title equals the commit subject.
- The description gives a short summary, the commands you ran with their results, the review
  outcome and any follow-ups you left for later.
- CI must be green before merging. The maintainer merges with a merge commit
  (`gh pr merge <n> --merge --delete-branch`), so the commit subject stays on `main`.

## Checks

From the repository root:

```powershell
uv run python -m unittest discover -s tests -v
npm test
npm run content:lint
npm run content:build
```

| Command | What it covers |
|---|---|
| `uv run python -m unittest discover -s tests -v` | Python: paths, settings, workspace, progress, API bridge, server, packaging files |
| `npm test` | JavaScript: validators, lesson runtime, exercises, shell, player (`node --test`) |
| `npm run content:lint` | Every lesson and every ABC block in `content/`, plus a scan for web addresses in the shipped files. Writes `content-lint-report.json` (not committed). |
| `npm run content:build` | Compiles `content/` into `src/music_abc/assets/content/` (not committed) |

New behaviour needs tests. Leave no `skip` or `only` behind.

## Task-plan conventions

The work is planned in [docs/plan/](plan/). Read [03-task-plan.md](plan/03-task-plan.md) before a
planned task. Its top sections hold the global definition of done and the conventions. The main ones:

- **Python:** standard library plus `pywebview`; `anthropic` is imported only inside `ai.py`, and
  lazily. Only `app.py` imports `webview`. Bridge methods return `{ok: false, error}` and never raise
  into the page. Type hints on public functions; tests use `unittest`.
- **JavaScript:** ES modules, no framework, no bundler. Validators are pure (no DOM). Use
  `textContent`, never `innerHTML`, for learner or AI text. No inline `style=`. UI text goes through
  `t(key)` and `strings/en.json`.
- **No remote calls.** No CDN, no analytics, no online soundfont. There are two exceptions. The
  Claude assistant is called from `src/music_abc/ai.py` on an explicit Send click. The module videos
  stream from the site when the learner opens one: `src/music_abc/video.py` asks for a signed link,
  and the page fetches the chunks from that single host, which the desktop CSP names in
  `connect-src` (`MUSICABC_VIDEO_BASE` points the link request at another site, for tests). The content lint
  scans for web addresses. With a key from the environment or an Anthropic profile, the SDK honours
  `ANTHROPIC_BASE_URL`. A key stored in Settings is pinned to `https://api.anthropic.com` in
  `ai.py`, so that variable cannot redirect it. Keep it that way.
- **Import:** files enter through the **Import...** button. Do not add drag-and-drop import or a
  file association.
- **Ids are stable.** Lesson, checkpoint and step ids (`m<N>-l<M>`, `m<N>-cp`, `<id>-s<k>`) are never
  renamed or reused. See [content-authoring.md](content-authoring.md).
- **No generated files in git:** `src/music_abc/assets/content/`, `src/music_abc/assets/soundbank/`,
  `node_modules/`, `.venv`, `dist/` and `build/`.
- Status marks in the task plan (done, partly done, blocked) are updated after a task merges. The
  [checkpoint](plan/05-implementation-checkpoint.md) records where the work stands.

## Lessons

Lessons have their own rules and a lint. See [content-authoring.md](content-authoring.md).

## Releases

Maintainers: see [RELEASING.md](RELEASING.md).
