# Review: Application Plan (02)

Verdict: **approved after edits.** The architecture (pywebview + loopback server + vendored abcjs + offline sound bank, vanilla ES modules, Markdown content compiled in a Node build step, pure Node-testable validators) is sound and fits every content-plan feature: all 14 exercise types, checkpoints, capstone, AI prompt workshop, tunebook manager, voices/instruments. The reuse map and several S1 assumptions were wrong or unverified; they are now corrected in the plan from the actual wildcat and abcjs sources.

Method: read goal.md, both content docs, the skeleton, and all of wildcat (server.py, app.py, paths.py, settings.py, soundbank.py, assets `app.js`, `notation.js`, `player.js`, `editor.js`, `util.js`, `index.html`, build.ps1, installer .iss/.spec). Read the vendored abcjs 6.7.2 minified source and ran it under Node 26 (`parseOnly`, `setUpAudio`, `getMidiFile`, `synth.sequence`) to test `voicesOff`, `chordsOff`, per-voice programs and `%%score` ordering.

## Issues found

| # | Severity | Issue | Resolution |
|---|---|---|---|
| 1 | High | Port notes assumed wildcat modules could be ported as-is; they are singletons bound to fixed DOM ids (`#paper`, `#editor`, global `WC.Player`). Lessons need several scores, a workbench per exercise, example blocks and snippet clips | 3.3 and 13: `createEditor/createNotation/createPlayer` factories, new `components/workbench.js` (extracted from wildcat `rerender`/`setupPlayer`), shared `audio-manager.js` |
| 2 | High | `app.js` (517 lines) was listed as "adapt"; it is a single-document controller (New/Open/Save/Recent, tune picker, colour pickers). Only boot, settings wiring, zoom, splitter, ResizeObserver, keyboard guards carry over | 3.3 and 13 list exactly what to mine and what to drop |
| 3 | High | S1 assumptions: `voicesOff` index is the **flattened track index in `%%score` order**, not `V:` order (verified: with `%%score 2 1`, `voicesOff:[0]` mutes voice 2). `chordsOff` removes the whole chord/bass track. The synth `program` option is only a default for voices without `%%MIDI program` (wildcat's "instrument override" never overrode explicit programs). The "ABC-derived muted variant" fallback is unnecessary | Section 6 rewritten with findings; `model.js` exposes `trackIndex`; spike S1 dropped, risk R3 closed, tests added instead |
| 4 | Medium | CSP without `'unsafe-inline'` styles would not work cleanly: abcjs inserts an inline `<style>` into every SVG (`insertStyles`) and uses `setAttribute("style")` (chord accidental tspans). Strict styles would log violations each render and lose sizing | Keep wildcat's `style-src 'self' 'unsafe-inline'`; `script-src 'self'` stays strict; own code uses CSSOM/classes only (wildcat's inline `style=` on the sprite is moved). Risk R7 closed |
| 5 | Medium | `playSnippet` planned a hidden DOM render; `parseOnly(...)[0]` already has `setUpAudio` (verified), so no DOM is needed | 3.3 and 6 |
| 6 | Medium | `node --test tests/js` does not work on Node 22+/24 (arguments are globs; a bare directory matches nothing) | `npm test` = `node --test "tests/js/**/*.test.js"` |
| 7 | Medium | Content lint (Node) was to read the instrument list from `soundbank.py` (Python) | `assets/instruments.json` shared by app and lint, Python test asserts it equals `BUNDLED` |
| 8 | Medium | `ajv` plus 14 JSON schemas duplicate the closed check vocabulary (two sources of truth) and add weight for AI-built tasks | Dropped; `validators/spec.js` checks shapes against the check registry. devDependencies now `js-yaml`, `markdown-it` |
| 9 | Medium | Checkpoint/capstone criteria not fully covered by the check vocabulary (rests, dotted rhythm, min bars, tunes differ, `% PROMPT:` lines, prescan codes as defects, scoping to tune A/B/C) | Added `has.rest`, `has.dotted`, `bars.min`, `prescan.clean`, `book.tunesDiffer`, `source.hasComment`, per-check `tune:` scope |
| 10 | Medium | Default workspace `~\Documents` is wrong when Documents is redirected (OneDrive); atomic `replace` can fail transiently on Windows | Known-folder lookup via `ctypes`; retried replace; case-insensitive name collisions |
| 11 | Medium | `test_api` would need to import `app.py`, which imports pywebview (GUI deps on CI) | `api.py` without `webview` import (dialogs injected); `main()` imports `.app` lazily |
| 12 | Medium | Goal's process (task-by-task PRs, conventional commits, reviewer approval before commit) only mentioned in passing | New 10.5 "Process"; CI first in the task order |
| 13 | Low | Over-engineering: browser localStorage/IndexedDB adapter "for a static build", release workflow with sound-bank caching, `retired-ids.yml` diff lint, migration framework, lock file for single instance, placement test, `.abc` association, multiple CI jobs | Replaced by in-memory `bridge-mock.js`, optional post-v1 release workflow, manifest snapshot test, empty migration hook, named mutex, one CI job; the last two decided below |
| 14 | Low | Id/schema consistency with content plan: lesson-level `optional` (4.5, 7.5) missing; checkpoint id undefined; content plan's fence example (`startingAbc`, `check:`) conflicts with 4.5 | Front-matter `optional`, id conventions `m<N>-l<M>`, `m<N>-cp`, `<id>-s<k>`; 4.5 declared authoritative |
| 15 | Low | Sound bank: tinysoundfont needs a throwaway Python 3.12 env; wildcat's rendered bank is identical to the one needed here | Documented; `MUSICABC_SOUNDBANK` lets developers reuse wildcat's bank |
| 16 | Low | Navigation could expose `pywebview.api` to a foreign page via links | Internal `#/` links only (lint) plus a navigation guard |

Confirmed fine: scope (no AI calls, no authoring UI, no hosting), data flow (documents via bridge, not HTTP), server hardening, atomic persistence, accessibility section, the exercise-type table (14 types match the content plan), the 26-program bank.

## Decisions recorded (were open questions)
- Node as dev/CI prerequisite: accepted (lint and grading need abcjs under Node regardless).
- Placement test: not in v1.
- `.abc` file association: skipped (wildcat owns it; an explicit "Import..." button imports files; drag-and-drop was dropped because it is unreliable in WebView2).

## Left for the human
- Nothing blocking. Optional to confirm: skip placement and file association (both easy to add later).
- Real WebView2 audio cannot be tested in CI; lessons 5.4 and 7.1 need a manual listen in the first vertical slice.
- `abcjs` `voicesOff`/`chordsOff` were verified at the sequencing level in Node, not by ear in a browser.
- Nothing committed.
