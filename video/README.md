# Video tutorials

One narrated tutorial video per course module, generated from the course's own ABC examples with
[media-tools](https://github.com/geocarlos/media-tools) (ffmpeg, Manim, Kokoro text-to-speech, a General MIDI soundfont).
The scripts and specs are committed. Everything they produce goes to `video/out/`, which is git-ignored.

```
video/
  build.py              spec -> audio examples -> bed music -> project.json -> mt produce
  modules/mNN.py        the spec of one module: scenes, narration, voices, ABC examples (pure data)
  modules/mNN_scenes.py the animations that are specific to that module (Manim)
  lib/abcmini.py        small ABC reader: note timing, pitch and source position (drives audio, staff and code highlight)
  lib/vscene.py         Manim pieces: staff, keyboard, ABC code view, playback driver, quiz/recap/title scenes
  lib/bedgen.py         bed-music generator (drums, bass, stabs, marimba, pad) in sections that sync to the scenes
  lib/spec.py           expands compact spec entries (quiz -> question + think timer + answer; outro card)
  publish.py            final renders -> chunked streaming (HLS), captions, chapters; --upload sends them to AWS
  tests/                checks on publish.py (python -m unittest discover -s video/tests)
  out/                  generated: renders, audio, caches (ignored)
```

## Requirements

- the media-tools checkout next to this repo (`../media-stack/media-tools`, or set `MEDIA_TOOLS`) with `uv sync` done,
  the GeneralUser GS soundfont and abc2midi (`python mt.py doctor` must be green for ffmpeg, abc2midi and the soundfont)
- Manim Community: `uv tool install manim` (the build finds `manim` on PATH, in `~/.local/bin`, or in `MT_MANIM`)
- ffmpeg and ffprobe on PATH

## Build

```sh
python video/build.py m01 --draft         # half size and frame rate: for iterating (a few minutes)
python video/build.py m01                 # final: 1920x1080, 30 fps, loudness-normalised for YouTube (-14 LUFS)
python video/build.py m01 --only title hear1 --draft     # a few scenes
python video/build.py m01 --no-render     # only write the project, the audio examples and the bed music
python video/build.py m01 --subtitles burn   # captions baked into the picture (default: soft, see below)
```

The video ends up in `video/out/<id>/out/<title>/<title>.mp4` (with `_draft` for drafts), next to its subtitles and a
`_chapters.txt` for a YouTube description. Subtitles are a selectable track inside the MP4 (switch them on in the player) and also a separate `.srt` file; `--subtitles burn` bakes them
into the picture, `--subtitles off` leaves them out. Re-runs are cheap: narration, scene renders and examples are cached.

## Publish to the app

The app streams the videos from AWS in short chunks (HLS), so a right-click cannot save them
(`docs/plan/07-video-tutorials-plan.md`, section 2.7). `publish.py` prepares and uploads them:

```sh
python video/publish.py m01               # package into video/out/publish/m1/ and check (no AWS)
python video/publish.py all               # every module with a final render
python video/publish.py all --upload --profile <p> --region <r>   # after infra/deploy.ps1: upload and invalidate
```

Per module it writes `index.m3u8`, `init.mp4` and `seg-NNN.m4s` (no re-encoding: the chunks follow the render's
keyframes), `captions.en.vtt` from the `.srt` and `chapters.json` from `_chapters.txt`. It uploads them to
`s3://<VideoBucket>/videos/<course id>/` (`m1`, not `m01`) with the playlist last, deletes files of an older upload that
are no longer listed, and invalidates `/videos/<course id>/*`. At the end it prints the `video: {minutes: N}` lines for
`content/course.yml`: the app shows a video button only for modules that have one.

## How a module is made

- **Voices.** Four speakers, each a Kokoro voice with a coloured badge on screen while they talk: Aria (narrator),
  Leo (tips), Professor Finch (definitions), Nova (quizzes). Set `who` on a scene.
- **Sound examples.** A `hear` scene holds ABC text. It is rendered through the soundfont, and the staff, the keyboard and the
  highlighted letters of the code light up in time with it (one clock, `vscene.follow`). `parts` gives A/B comparisons.
- **Narration-synced animation.** Word timings from Whisper are passed to each Manim scene (`MT_CUES`), so
  `self.word("third")` waits until the narrator says it.
- **Bed music.** `bed` picks a mood per scene: `intro` (drums alone, then the band), `groove`, `light` (under narration, ducked
  18 dB), `off` (silence, used for listening examples), `stinger`, `outro`. The music is cut to the scene boundaries
  with `music.sync`.
- **Sound effects.** Whooshes on transitions, impacts, clicks and a riser, synthesised by media-tools.
- **Transitions.** Any ffmpeg `xfade` type per scene (`tr`).

To add a module: copy `modules/m03.py` and `modules/m03_scenes.py`, write the narration and ABC, add the custom scenes.
