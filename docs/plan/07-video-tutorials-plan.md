# Video tutorials in the app, and four UI updates

Written for: the owner, and the engineers who build it (they know `src/music_abc/`, `infra/` and `video/`).
Status: plan, decisions made (section 9). Ready to build.

## 1. Goal and scope

1. **Videos.** Each module gets the tutorial video made in `video/` (one per module, about 4 minutes each, 14 to 25 MB, H.264 and AAC).
   The videos are stored in a private S3 bucket. The desktop app and the web app both stream them from AWS, and the
   installer does not include them. There is no permanent public link to a video, and a video cannot be saved with
   "Save video as" or a download button (section 2.7).
2. **Visual style.** The app takes on the look of the videos.
3. **Platform-only elements.** The web app hides elements that only work on the desktop, and the desktop app hides elements that only work on the web.
4. **Steps stay open.** When the learner moves to the next step, a step they had open stays open.
5. **No empty step boxes.** A step with no lesson text does not show an expandable box.

Out of scope: learner accounts, a "watched" mark in the progress data, downloading videos for offline use, and videos for single lessons.

## 2. Video delivery: how it works

### 2.1 Recommendation: CloudFront signed URLs, created by one small Lambda

```
App (desktop or web)
  1. asks for a link        GET https://abcmusic.gratiosoft.com/api/video/m3
                            (web: same origin; desktop: Python makes the call)
  2. the Lambda checks "m3" against a fixed list, signs a CloudFront URL with a
     6-hour expiry that covers videos/m3/* and returns
       { video, captions, chapters, expires }
  3. the player (hls.js) loads videos/m3/index.m3u8 and then the chunks, each with the signature appended:
                            https://abcmusic.gratiosoft.com/videos/m3/seg-004.m4s?Policy=...&Signature=...&Key-Pair-Id=...
                            and feeds them to <video> through a blob: MediaSource address (section 2.7)

AWS (added to the existing MusicAbcWeb stack)
  S3 bucket for videos (new, private, OAC only, Block Public Access on)
  CloudFront: the existing distribution gets two more paths
     videos/*     -> video bucket. Requires a signed URL (trusted key group). Long cache; the cache key ignores the query string.
     api/video/*  -> Lambda function URL (OAC, IAM auth), no caching
  Lambda (Node.js, no dependencies; infra/lambda/video-link): reads the signing key from SSM Parameter Store (SecureString)
  CloudFront public key + key group (the public half; the private half never goes into the repo)
```

This is the approach you suggested, with one change: the Lambda signs a **CloudFront** URL instead of an S3
pre-signed URL. Reasons:

| | CloudFront signed URL (recommended) | S3 pre-signed URL |
|---|---|---|
| Host the page loads from | the site's own domain. The web CSP does not change. | `*.s3.amazonaws.com`, a new host in the CSP of both apps |
| Caching, edge delivery | yes | no, every view is read from the bucket |
| Cost of data sent out | CloudFront: the first 1 TB per month is free | S3 data-out pricing from the first GB |
| Revoking every link at once | rotate the key pair | rotate the Lambda's IAM credentials |
| One link for video, captions and chapters | yes: a custom policy with a `videos/m3/*` wildcard | no: one signature per file |

Signed **cookies** are not used: the desktop page runs on `http://127.0.0.1:<port>`, so a cookie for the AWS domain
would be a third-party cookie, and WebView2 may block it.

The bucket name is set by CDK (`musicabc-videos-<account>-<region>`), so a name clash is not possible. If you want a readable fixed
name (for example `gratiosoft-music-abc-videos`), it is a one-line change. See decision D1.

### 2.2 What "not public" means here (please read)

The app has no sign-in. So the Lambda gives a link to **anyone who asks it the way the app does**. With this design:

- no permanent public URL exists. Links expire after 6 hours, the bucket cannot be listed or read directly, and a shared link stops working;
- every link can be revoked at once by rotating the key;
- a person who opens the app, or copies its request, can still watch or download a video.

Real restriction ("only people who bought it" or "only registered learners") needs accounts, for example Amazon Cognito
on the web plus a sign-in in the desktop app. That is a larger project. The Lambda is the single place where a check
would go later, so this design does not block it. See decision D2.

Cost and abuse limits: reserved concurrency on the Lambda (if the account allows it), a budget alarm on the account,
and the CloudFront price class the site already uses. AWS WAF rate limiting is possible, but it costs about $6 a month
or more, so it is not included.

### 2.3 Desktop specifics

- **Python asks for the link.** A new `Api.video_source(module_id)` in `api.py` calls the
  endpoint with `urllib` (standard library, 10 s timeout) and returns the same shape as the web bridge. The base URL is a
  constant, and the `MUSICABC_VIDEO_BASE` environment variable overrides it for tests.
- **CSP:** the desktop server's `connect-src` adds `https://abcmusic.gratiosoft.com`, because hls.js fetches the playlist,
  chunks and captions itself. `media-src` keeps `blob:` (already allowed) for the MediaSource address. hls.js runs with
  `enableWorker: false`, so no `worker-src blob:` is needed. This is a second exception to the
  desktop's "no remote calls" rule (the assistant was the first). The three CSP copies (server, web build, stack) are checked
  against each other by tests today. The desktop copy becomes its own string, and the test is updated to match.
- **CORS and CORP:** the `videos/*` path gets its own response-headers policy:
  `Access-Control-Allow-Origin: *` (no credentials: the signature is in the query string) and
  `Cross-Origin-Resource-Policy: cross-origin`. Without them the desktop page could not fetch the chunks or the captions.
  The site's other paths keep their current headers.
- **Offline:** if the request fails, the player area shows "Videos need an internet connection" and a Retry button.
  The rest of the app keeps working offline as it does today.

### 2.4 Captions and chapters

- Browsers and WebView2 **do not show the subtitle track inside the MP4** (`mov_text`). The publish step converts the
  `.srt` to WebVTT, and the player adds it as `<track kind="subtitles" srclang="en">`. Captions are off by default; the
  learner can switch them on.
- The publish step turns `_chapters.txt` into `chapters.json`. A chapter list under the player jumps to each chapter.

### 2.5 Publish step (`video/publish.py`)

For each module that has a final render:

1. Package as HLS without re-encoding: `-c copy -sn -map_chapters -1 -f hls -hls_segment_type fmp4 -hls_time 6
   -hls_playlist_type vod -hls_flags independent_segments`. Result: `index.m3u8`, `init.mp4` and `seg-NNN.m4s` chunks
   (about 6 s each, cut at keyframes). The embedded subtitle and chapter tracks are dropped. If the renders' keyframes
   are too far apart for even chunks, re-encode the video track only, with a 2 s keyframe interval (same quality settings).
2. Write `captions.en.vtt` and `chapters.json`.
3. Upload everything to `s3://<bucket>/videos/m3/` (the key keeps the `videos/` prefix CloudFront forwards) with the correct `Content-Type` (`application/vnd.apple.mpegurl`,
   `video/iso.segment`, `video/mp4`, `text/vtt`, `application/json`) and `Cache-Control: max-age=86400`.
   The S3 keys use the course ids (`m3`), not the video ids (`m03`). Chunks from an older upload that are no longer listed are deleted.
4. Invalidate `/videos/m3/*` and print each module's duration, so it can go into `course.yml`.

Uses ffmpeg and the AWS CLI only. It does not touch media-tools.

### 2.6 How the app knows a module has a video

`content/course.yml` gets an optional field per module: `video: {minutes: 4}`. The content build copies it into the
manifest. Without that field, the app shows no video button for the module and makes no network call. This lets
videos go live one module at a time.

### 2.7 Not easy to save (chunked streaming)

Owner requirement: a video must not be saveable with a right-click "Save video as" or a download button.

- A plain `blob:` address is not enough: if the app downloads the whole MP4 and plays it from a blob, Chrome and Edge still
  save the whole file, and playback waits for the full download.
- **Chunked streaming (HLS):** the video is stored as a playlist and short chunks (section 2.5). The player,
  [hls.js](https://github.com/video-dev/hls.js) (Apache-2.0, vendored under `assets/vendor/hls/` with its licence and a
  SHA256, like abcjs, and listed in `THIRD-PARTY-NOTICES.md`), fetches the chunks and feeds them to `<video>` through
  Media Source Extensions. The element's source is a `blob:` MediaSource address, so "Save video" has no file to save,
  and a single chunk is a few seconds of video that does not play on its own. Safari plays HLS natively; it uses the
  signed playlist directly.
- **Signatures on every chunk:** the playlist names chunks by relative path with no query string. The player adds the
  signed query string to each request (hls.js `xhrSetup`). The 6-hour policy covers `videos/m3/*`, so one signature covers all of them.
- **Player settings:** `controlsList="nodownload"`,
  `disablePictureInPicture`, and the context menu on the player is turned off.
- **Limits:** this stops casual saving. Developer tools, stream-ripping tools and screen recording still work. Only DRM
  (licence servers, encrypted packaging) would stop them; it is not planned.

## 3. Video in the UI

- **Home, module card:** a "Watch the video (4 min)" button next to the module's main action. It is shown even while
  the module is locked, because watching is a good preview.
- **New route `#/video/m3`** (single-column layout): title, player, captions, chapter list, and a "Start the module" or "Continue" link.
  Uses the browser's built-in controls, with hls.js as the source (section 2.7).
- **First lesson of a module:** a short "Watch the module video" link under the objectives.
- **Loading states:** "Loading video…", "Videos need an internet connection" (desktop offline), and "This video is not available right now" (any other error).
  When a link is about to expire during a long session, the page requests a new one and resumes from the same time.
- **Mock bridge (`?mock=1`):** returns a short local HLS test clip (a few chunks) under `tests/js/fixtures/`, so the view can be tested without AWS.

## 4. Visual style taken from the videos

The videos use (`video/lib/vscene.py`): a navy background `#0E1726`, panels `#17243B`, warm off-white text `#F4F1EA`,
muted blue-grey `#8FA3BF`, amber `#FFB703` for headings and highlights, and teal, coral, violet, sky, lime and pink as
secondary colours. They also use rounded panels, an amber bar beside headings, pill badges, and one colour per speaker
(Aria the narrator, Leo for tips, Professor Finch for definitions, Nova for quizzes).

Proposed changes (the scope depends on decision D3):

- **Dark theme = the video palette.** `--bg`, `--surface`, `--text`, `--text-muted` and `--accent` change to the navy, off-white
  and amber colours. Accents must still pass the contrast tests in `tests/js/tokens.test.js` and
  `tools/a11y-contrast.mjs`, so some colours may shift slightly.
- **Light theme = the same palette on a light background:** navy text, a darker amber or orange for text, and teal as a second accent.
- **Motifs:** a heading bar beside lesson headings; lesson boxes take the speakers' colours: "Key point" takes Professor Finch's colour,
  hints take Leo's, and checkpoint questions take Nova's. This connects the app to the videos.
- **Font:** the app keeps Plus Jakarta Sans (bundled and licensed). The videos use Segoe UI, which is a Windows system font and cannot be bundled for the web.
  Or the videos switch to Plus Jakarta Sans in a later render. See decision D3.
- Checked by the existing token and contrast tests, plus screenshots of home, a lesson and settings in both themes from
  the headless smoke run, for you to review.

## 5. Platform-only elements

Elements found so far that are wrong on the **web**:

| Where | Element | Fix |
|---|---|---|
| Tune books / sandbox toolbar (`tunebook-manager.js`) | "Show in Explorer" button | desktop only |
| Settings, assistant (`settings.js`, `settings.aiHelp`) | "stored encrypted for your Windows user… `ANTHROPIC_API_KEY` environment variable" | a web version of the text: "kept in memory for this tab only" |
| Settings, About | "Offline sound" | web: hide the row, or reword it as "Sound" |

Way of working (one task):

1. A single helper, `platform()`: `desktop` | `web` | `mock`, from the store. Elements are marked with it, so the checks are not spread across the code.
2. A full audit of every view (home, lesson, sandbox, tune books, prompt workshop, cheat sheet, settings, shortcuts help, dialogs and
   toasts), and of the strings in `en.json` that mention Windows, Explorer, folders, files on disk, the browser, or downloads.
3. **An automated test** renders each view with the bridge mock as `desktop` and as `web`, and checks a list of
   forbidden texts and controls for each. This replaces a manual click-through (owner rule: more than five manual steps means an automated test).

## 6. Lesson pane: steps stay open, no empty boxes

Today (`lesson-view.js`): a step change is a route change. The lesson pane is rebuilt, and every earlier step is
created again as a closed `<details>`. Steps with no text still get a `<details>` with nothing inside.

- **Steps stay open.** The per-lesson session (`sessions.js`, already kept across steps) records which steps are open. When the learner leaves
  a step by pressing Next, it is recorded as open. Toggling a box updates the record. When the pane is rebuilt, the recorded
  boxes are created open. Open boxes are rendered when they are created, not when first opened. Scope is the session. Reopening the app
  starts with the boxes closed (decision D4 offers alternatives).
- **No empty boxes.** A past step with no blocks is shown as a plain line ("Step 2 of 5 - Done") with no disclosure triangle. A current
  step with no blocks shows only its label.
- Tests: `lesson-runtime.test.js` gets cases for "open after Next", "stays closed if the learner closed it" and "no `<details>` for an empty step".
  This is small: about 30 lines of code.

## 7. Phases

| # | Work | Depends on | Checks |
|---|---|---|---|
| V0 | Owner decisions (section 9) | | |
| V1 | Lesson pane: steps stay open, no empty boxes (done, `d825c6d`) | | JS tests |
| V2 | Platform-only elements: helper, audit, fixes, automated test (done) | | JS tests (`tests/js/platform-ui.test.js`) |
| V3 | Infra: video bucket, key group, `videos/*` and `api/video/*` behaviours, signer Lambda, SSM key, headers policy (built and tested; not deployed) | D1, D2 | `infra/tests` (private bucket, trusted key group on `videos/*`, Lambda only through OAC, CORP and CORS only on `videos/*`), Lambda unit tests with a test key |
| V4 | `video/publish.py`: HLS packaging, VTT, chapters, upload, invalidate (built; all ten modules package and check locally; upload not run) | V3 | unit tests for the SRT to VTT and chapter conversion; a dry-run flag that packages locally and checks the playlist |
| V5 | App: `video_source` in `api.py`, the web bridge and the mock; desktop CSP; `course.yml` `video` field; content build (done; no module has the `video` field until V8) | V3 contract | Python and JS tests; CSP tests updated |
| V6 | App: vendored hls.js, video route, home card button, first-lesson link, loading and offline states, link refresh, no-download settings (done) | V5 | JS tests; the web smoke test plays the mock HLS clip and checks the player's source is a `blob:` address |
| V7 | Visual style (done) | D3 | token and contrast tests; smoke screenshots for review |
| V8 | Deploy and publish all ten videos; a smoke run against the live site (done 2026-12-19: 20 of 20 live checks) | V3 to V6 | `npm run smoke:web` against the real URL checks that a signed link plays and an unsigned one returns 403 |

V1, V2 and V7 do not depend on AWS and can ship first.

**Owner check after V8 (desktop, 4 steps):** 1. `uv run music-abc`. 2. On Home, press "Watch the video" on Module 1.
3. The video plays. Switch on captions in the player. 4. Click a chapter: the video jumps there.

## 8. Risks

| Risk | Mitigation |
|---|---|
| A determined user saves a video anyway (developer tools, stream rippers, screen recording) | Accepted: chunked streaming stops casual saving only (section 2.7). DRM is not planned |
| Links can be obtained by anyone with the app (no accounts) | Expiry, key rotation, budget alarm. Accounts if needed later (D2) |
| Unexpected data-out costs from abuse | CloudFront free tier, Lambda concurrency cap, budget alarm. WAF available later |
| The signing private key leaks | Stored only in SSM SecureString. Generated by `infra/video-keys.mjs` (run by `deploy.ps1`) on the first deploy, never written to the repo or `cdk.out`; an infra test checks that no private key reaches the template. Rotation documented in `infra/README.md` |
| The desktop app now streams from the internet | Python makes the only call; `media-src` names a single host; clear offline state |
| A video and its lessons get out of step after content changes | `video/publish.py` prints the content hash it was rendered against. A note in `docs/content-authoring.md` |
| Video titles differ from course titles (`m04` "Keys and scales" vs. "Accidentals, keys and scales") | The app shows the course title. Align the video spec titles in a later render if you want |

## 9. Owner decisions (decided 2026-12-19)

- **D1. Bucket name:** CDK-generated (`musicabc-videos-<account>-<region>`).
- **D2. Access level:** expiring links are enough. No permanent public URL; anyone using the app can watch (section 2.2). Sign-in is not planned.
- **D3. Style scope:** (a) the video palette becomes the dark theme, and the light theme is adjusted to match. The default theme stays `auto`, the
  Gratiosoft orange stays, and the app keeps Plus Jakarta Sans.
- **D4. Steps stay open:** a step left with Next stays open, and the learner's toggles are remembered for the session (not across restarts).
- **D5. Video placement:** module card button, the `#/video/<id>` page, and a link in the module's first lesson.
- **D6. Saving videos:** videos must not be saveable with "Save video as" or a download button. Chunked streaming (HLS with hls.js), section 2.7.

## 10. Owner feedback after V8 (2026-12-19) and resume point

Owner feedback: the cards' "Watch the video" button looks bad; the video page leaves the right side empty; videos feel
apart from the lessons; a locked module's video must be locked too; the restyle (V7) missed: the **video frames are the
style reference** (`video/out/review_final/*.png`, Manim-like: one deep navy canvas, no boxed panels, big bold headings
with a coloured bar whose colour changes per topic, saturated teal/amber/coral/violet/sky for meaning, filled pills,
round speaker letter badges, faint music-note background).

Decisions: per-lesson clip played **inline in the lesson pane** ("Watch this lesson (0:59)", no network until pressed);
cards get a small one-line link "▶ Video · 4 min" (open modules only); video page in two columns on wide windows.
Plan: functional fixes first, then the restyle (navy look as the default theme), screenshots to the owner **before any
deploy**. Version: the owner chose **1.0.0** (2026-12-19); bumped in `pyproject.toml`, `package.json`, the lock files
and the installer files.

State (2026-12-19, later session): the functional fixes are done and committed: lesson parts in `course.yml`
(checked against the chapters by `tests/js/video-clips.test.js`), "Watch this lesson" played inline in the lesson pane,
the card's one-line "Video · N min" link on open modules only, a locked module's video page shows what opens it, and
the video page in two columns with chapters grouped by lesson. `npm run smoke:web` covers all of it (24 checks).
Not deployed yet. Next: the restyle from the video frames, screenshots for the owner, then redeploy (`infra/deploy.ps1`),
PR, and the 1.0.0 release (`docs/RELEASING.md`).

Restyle (same day, committed after the functional fixes): dark navy is now the default theme (`settings.py`, the web
and mock bridges, `index.html`); light and auto stay in Settings. From the frames: a faint scattered-notes background
(`assets/notes-bg.svg`), heavier headings with a wider bar, pill buttons with an amber main button (navy text) in dark,
module cards as filled panels with a module colour (six in turn: `--hue-1..6`) as top strip and progress arc, locked
cards a darker fill instead of a dashed outline, the lesson boxes as tinted fills with the speakers' round letter badges
(F key point, A objectives, L hints), filled "completed" pills. All colours are tokens with contrast pairs
(`tools/a11y-contrast.mjs`, 172 pairs; `tests/js/tokens.test.js`). Existing installs keep a saved "auto" theme until
changed in Settings. Next: owner review of the screenshots, then redeploy, PR and the 1.0.0 release.

Owner feedback (2026-12-20): "Watch this lesson" loaded the whole module video (3:58 timeline, from 0:00), so it did not
read as the lesson's part. Fixed: a lesson part has its own controls (`js/video/part-controls.js`) with a timeline from
0:00 to the part's length; seeking and replay stay inside the part, and it pauses at the part's end. The video page keeps
the browser's controls. The HLS chunks (8.3 s) do not line up with the parts, so the part is not a separate stream.
The site also sends `Cache-Control: no-cache` now, so a deploy reaches browsers at once.
