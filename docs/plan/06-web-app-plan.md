# Web app plan: from pywebview to a browser app on AWS serverless

Written for: engineers continuing this repo on the `web-app` branch (they know the desktop code in `src/music_abc/`).
Status: built and checked locally (JS, Python, infra and a headless-browser smoke run). Not deployed to AWS yet. Section 8 lists what is open.

## 1. Goal and scope

Ship the same tutorial as a regular web application that runs in a modern desktop browser, hosted on AWS with no servers to run:

- **Hosting:** static files in a private S3 bucket, served by CloudFront. No Lambda, no API Gateway, no database. Cost is close to zero at tutorial traffic.
- **Same learning content, exercises, validators and look.** The frontend in `src/music_abc/assets/` is shared.
- **The desktop app is unchanged in behaviour.** pywebview, the loopback server, the Python `Api` and its tests keep working. The web build is an extra artifact.

Out of scope for v1: accounts, sync between devices, server-side progress, a shared AI key, drag and drop, and a mobile layout pass.

## 2. What was coupled to the desktop, and what replaces it

The frontend already talked to Python through one seam (`window.pywebview.api`, wrapped by `js/bridge.js`), and an in-memory mock already implemented the 27 public methods of `music_abc.api.Api` (`tests/js/fixtures/api-methods.json`). The browser build reuses that seam.

| Desktop piece | Web replacement | Where |
|---|---|---|
| `api.py`: the 27 methods and their rules | One JS implementation, `buildApi`, shared by the mock and the browser build | `js/core/api-core.js` |
| `app.py`: window, native dialogs, single instance, close prompt | Browser tab; file picker and download; `beforeunload` for unsaved work | `js/web/web-bridge.js`, `js/web/files.js` |
| `server.py`: loopback server, CSP header, tokenised URLs | CloudFront + S3; CSP as a response header and as a meta tag | `infra/stack.py`, `tools/lib/web-build.mjs` |
| `workspace.py`, `progress.py`, `settings.py`: files, progress, settings on disk | IndexedDB (files, trash, backups, progress) and localStorage (settings) | `js/web/store.js` |
| `ai.py`: Anthropic SDK, DPAPI key | Same request and error mapping in the browser; key in memory only | `js/web/direct-ai.js` |
| `fileio.py`: encoding detection, newline and BOM handling | Same detection in JS (UTF-8 with or without BOM, else Windows-1252, 20 MB cap) | `js/web/files.js` |
| `soundbank.py`: sample lookup with piano fallback | The same table, read by a CloudFront Function | `soundbank.web_sample_table()`, `infra/cloudfront/sample-fallback.js` |

## 3. Decisions

Where a decision reverses an earlier owner decision, it is marked **(reverses)**.

1. **Storage is per browser (IndexedDB), not in an account.** **(reverses)** the earlier "real `.abc` files, no browser-only storage as the primary store" decision (`01-learning-content-plan.md` Q5, `02-application-plan.md` section 2.1). Reason: serverless hosting with no login. Cost: data lives in one browser profile. Mitigations: Import and Export; the Settings page says where the data is (`settings.webStorageHelp`); durable storage is requested from the browser.
2. **The assistant's calls go through the site's own path, `api/anthropic/*`.** The page calls a relative path; CloudFront forwards it to `api.anthropic.com` (origin with HTTPS only, no caching, only the four headers the call needs, no `Origin`, no cookies, no access logs). **(reverses)** the desktop rule "the app makes no remote calls and no AI host appears in the shipped JS", which is a web-only exception for the host; the page itself names no other host. The earlier draft (a direct browser call) needed that exception, so it was dropped. Alternative if the owner prefers it: a Lambda in the same path (same Python code as `ai.py`), which adds a function and a cost. The learner's key transits AWS infrastructure in either design, and is never stored by us.
3. **The learner's key is held in memory only.** The "remember on this device" option from the first draft is not built.
4. **Progress and tune books are not synced.** Each browser has its own. Sync is post-v1 (accounts plus a database).
5. **Static hosting only.** S3 (private, origin access control) plus CloudFront. Infrastructure in AWS CDK for Python, in its own project `infra/` with its own lock file, so the desktop app's dependencies are untouched.
6. **The page picks the web bridge from a meta tag** (`<meta name="musicabc-build" content="web">`), not from an inline script, so the CSP stays strict. The desktop page has no such tag.
7. **Browsers:** current Chrome, Edge, Firefox and Safari on desktop. Import and export use `<input type=file>` and `<a download>`, not the File System Access API.
8. **Build:** `npm run web:build` produces `dist/web/`. No bundler, as on the desktop.

## 4. Architecture as built

```
Browser (desktop, modern)
  index.html (+ build meta tag and CSP meta, web build only)
    js/bridge.js          pywebview bridge (desktop)  |  web bridge (meta tag)  |  mock (?mock=1)
    js/core/api-core.js   the 27 methods and all rules, shared by mock and web
    js/web/web-bridge.js  loads state from storage, wires the adapters into buildApi
    js/web/store.js       IndexedDB (files, trash, backups, progress, meta) + localStorage (settings)
    js/web/files.js       import (file picker, decode) and export (download)
    js/web/direct-ai.js   assistant calls to api/anthropic/v1/messages?beta=true (key in memory)

AWS (infra/, CDK for Python)
  S3 bucket (private, OAC, TLS only)  <-  CloudFront distribution
     default        -> site files; security headers (CSP, nosniff, no-referrer, HSTS, CORP)
     sf/*           -> site files; CloudFront Function picks the sample (sample-fallback.js)
     api/anthropic/* -> api.anthropic.com (HTTPS only, no cache, 4 request headers); Function strips the prefix
  No Lambda, no API Gateway, no database.
```

## 5. What was built, file by file

### 5.1 Shared core and the mock (refactor)
- `js/core/api-core.js`: the rules (ported from `settings.py`, `progress.py`, `workspace.py`, `api.py`) and `buildApi(ctx)`, the 27 methods over pluggable adapters (`io`, `dialogs`, `ai`). Every write is awaited before it is reported OK. Unexpected errors become `Something went wrong.` (like `api.py` `_safe`).
- `js/bridge-mock.js`: now only the in-memory adapters, the fake dialogs and the fake assistant. Same flags and same exports, so the existing tests (`bridge-mock*.test.js`, `ai-client.test.js`) pass unchanged.
- `js/bridge.js`: a web branch (meta tag). Desktop path unchanged.
- `api.py`: `get_state` reports `"platform": "desktop"`; the web build reports `"web"`.
- `js/shell/settings.js` and `app.js`: on the web the tune-folder row is replaced by a note about browser storage. The folder chooser is not offered in the browser.

### 5.2 Browser storage and files
- `js/web/store.js`: IndexedDB database `musicabc` (version 1) with stores `files`, `trash`, `backups`, `progress`, `meta`; settings under the localStorage key `musicabc.settings`.
- `js/web/web-bridge.js`: on start it loads settings, progress (a damaged document is set aside with a notice), files and backups; on the very first run it creates `My Tune Book.abc` (as the desktop does). A delete moves the text to `trash` first. A refused write becomes a failed call with a clear message (quota or general).
- `js/web/files.js`: `decodeAbc` (BOM stripped, CRLF normalised, Windows-1252 fallback with a warning, 20 MB cap); `createFileDialogs` (file picker started from the click; download as `name.abc`).
- Unsaved work: `set_unsaved` drives a `beforeunload` prompt.

### 5.3 Browser assistant
- `js/web/direct-ai.js`: the same endpoint, beta header, `fallbacks`, `output_config`, system prompt, model, 120 s timeout and two retries on 408/409/429/5xx as `ai.py`. Errors map to the same kinds and messages; a rate limit carries `retry_after`. Busy and cancel rules match `ai.py` (cancel aborts the request). The key is never returned to the page.

### 5.4 Sound samples
- `soundbank.web_sample_table()`: one entry per GM instrument, `[representative, low, high]`, plus the piano and the drum map. Kept small because CloudFront Functions are capped at 10 KB (the generated function is about 7.2 KB).
- `tests/js/fixtures/web-sample-fallback.json` records what `sample_candidates` answers for all 129 names and all 128 pitches. `tests/test_soundbank.py` regenerates it and checks it (`MUSICABC_UPDATE_FIXTURE=1` rewrites it). `tests/js/web-sample-fallback.test.js` runs the CloudFront Function against it.
- The bank is generated and gitignored. The web build copies its `*-mp3` folders to `dist/web/sf/` and fails clearly if the piano is missing.

### 5.5 Static build
- `tools/web-build.mjs` (`npm run web:build`): content build (the same one as the desktop), copy assets (no `soundbank/`, no Python), copy samples to `sf/`, inject the markers, write `web-build.json` (version, time, content hash) and `dist/web-infra/sample-table.json`, then check the output (required files, no `.py`, no raw bank folder). Result: about 1,700 files.
- `tools/lib/web-build.mjs`: the pure helpers, including the CSP string, which must equal the desktop server's and the CDK stack's (tests check all three).

### 5.6 Infrastructure (`infra/`)
- `infra/stack.py`: bucket, OAC, the two Functions, the response-headers policy, the default and two extra behaviours, and outputs (`SiteBucket`, `DistributionId`, `SiteUrl`).
- `infra/app.py`: synthesizes into `infra/cdk.out` (pinned, because CDK otherwise writes to a temp folder without the CLI).
- `infra/deploy.ps1`: build, `cdk deploy` (via `npx aws-cdk@2`), `aws s3 sync dist/web --delete`, CloudFront invalidation of `/*`.
- `infra/README.md`: commands, file list, notes (default certificate; bucket retained; no access logs).

### 5.7 Tests and checks
| Check | Command | Covers |
|---|---|---|
| JS unit tests | `npm test` | 1,268 tests, including the new web bridge, direct AI client, sample function, build library |
| Python unit tests | `uv run python -m unittest discover -s tests` | 284 tests, including the fixture and the `platform` key |
| Infra tests | `uv run --project infra python -m unittest discover -s infra/tests` | 8 checks on the synthesized template (private bucket, TLS-only, one external origin, header set, function size) |
| Browser smoke | `npm run web:build` then `npm run smoke:web` | headless Edge: web bridge answers, home shows 10 cards, samples reachable, a tune and a progress step survive a reload, text round-trips, no console errors |

The browser smoke is the one manual-free check of the browser flow (owner rule: anything beyond five manual steps is automated).

## 6. Phases and status

| Phase | Work | Status |
|---|---|---|
| P0 | This plan, decisions reviewed | Decisions 1 and 2 need owner sign-off (section 8) |
| P1 | Bridge seam, shared core, `platform` | Done |
| P2 | Web bridge: settings, progress, workspace, files | Done, tested in node and in the browser |
| P3 | Assistant client | Done, tested with a fake `fetch` (wire format from the bundled SDK) |
| P4 | Static build and sample fallback | Done |
| P5 | CDK stack and deploy script | Synthesizes and is tested; **not deployed** (needs an AWS account, credentials and a region) |
| P6 | Smoke run and README | Smoke done locally against `dist/web`; a run against the deployed URL and a README section are not done |

## 7. Risks

| Risk | Mitigation |
|---|---|
| Learner loses work when browser data is cleared | Export; the Settings note; durable storage requested; `trash` keeps deleted text |
| The learner's key is visible to AWS infrastructure in transit | Key in memory only; no access logs on that path; the header allow-list; owner decision 2 |
| A same-origin path for the assistant is a web-only exception to the desktop's "no remote calls" rule | Only the web build has the path; the page names no host; `tests/test_stack.py` asserts the single external origin |
| Behaviour drift between desktop and web | Shared frontend and shared core; Python vectors reused for sample lookup; the same CSP string checked in three places |
| CloudFront Function size (10 KB) | Compact table; a test checks the size |
| Sound bank is 35 MB | Samples load on first play only; long cache on the `sf/*` path |
| Safari and Firefox not run here | Smoke ran in headless Edge only; a manual pass in each browser before a release |

## 8. Open items and owner decisions

1. **Sign off decisions 1 and 2** (per-browser storage; assistant through CloudFront). Decision 2 is the one that touches the desktop's no-remote-calls rule for the web build only.
2. **Deploy.** Needs an AWS account, credentials and a region. Run `infra/deploy.ps1 -Profile <profile> -Region <region>` after `npx aws-cdk@2 bootstrap`. Not run yet, because it creates billable resources in a live account.
3. **Custom domain** (optional): needs an ACM certificate in `us-east-1`.
4. **Other browsers:** run the smoke test in Firefox and Safari before a release.
5. **Not built:** "remember my key on this device"; sync across devices; a deployed smoke run against the real URL.
6. **Git:** the branch is committed locally. Pushing and opening the PR to `main` (goal.md) is waiting for the owner.
