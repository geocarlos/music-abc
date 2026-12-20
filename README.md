# Music ABC

An interactive tutorial for **basic music theory** and **ABC music notation**. You read a short idea,
then try it at once: edit a tune, see it as sheet music and hear it played.

Use it in two ways:

- **In your browser** at <https://abcmusic.gratiosoft.com>. Nothing to install and no account.
- **As a Windows desktop app.** The lessons, sheet music and playback work offline.

**[Open Music ABC in your browser: abcmusic.gratiosoft.com](https://abcmusic.gratiosoft.com)**

![A lesson in Music ABC: the lesson pane plays its part of the module video (0:33 of 0:54) above the lesson's objectives, and the exercise on the right asks what you hear in a clip.](docs/images/app-lesson.png)

Each module has a short narrated video, and every lesson can play its own part of it (see [Videos](#videos)).
The videos and the optional Claude assistant are the only parts that use the internet in the desktop app
(see [Privacy](#privacy)).

## What you will learn

- The basics of music: pitch and the staff, rhythm and meter, keys and scales, intervals and chords,
  and how to shape a melody
- ABC notation: the tune header, notes, lengths, bars, accidentals, repeats, chords, lyrics and
  decorations
- Writing and fixing tunes so they are correct ABC
- Putting voices and instruments together
- Managing tune books: many tunes in one file
- Writing good prompts to have Claude write ABC tunes, then checking and fixing what comes back

It is not tied to any genre. It is not a full music course and it does not teach programming.

## How it works

- 10 short modules, ending in a capstone: your own small tune book.
- Practice is part of every lesson. Exercises include editing a tune and listening, fixing a broken
  tune, filling blanks, ear training, tapping a rhythm, building chords and scales, writing from
  scratch, writing prompts and organising tune books.
- Your ABC is parsed and checked as you go, with hints on what to fix.
- Sheet music and playback run on your computer. The desktop app bundles a sound bank, so playback works with
  no internet.
- Your tunes are plain `.abc` text files in your Documents folder (in the desktop app) or kept in your
  browser (in the web version).

## Videos

Every module has a narrated video of 4 to 7 minutes. Its speakers walk through the same ABC examples as the lessons,
with sheet music, a keyboard and the code drawn as they play.

- **In a lesson**, press **Watch this lesson** at the top of the lesson. It plays only that lesson's part of the module
  video, with its own timeline, and stops at the part's end.
- **The whole module video** opens from the module's card on the home screen (**Video**) or from the
  **Whole module video** link in a lesson. Its chapter list is grouped by lesson.
- A module's video opens together with the module. While a module is locked, so is its video.
- Captions in English are available in every video. They are off at first; turn them on in the player.

The videos stream from <https://abcmusic.gratiosoft.com>, so they need an internet connection, in the desktop app
too. Everything else in the lesson works without them.

## Use it in the browser

Open <https://abcmusic.gratiosoft.com>. It is the same course as the desktop app, with the same lessons,
exercises, videos, Sandbox and Tune Books.

- You need a current desktop browser: Chrome, Edge, Firefox or Safari. The layout is made for a computer
  screen; phones are not supported yet.
- There is no account. Your tunes, tune books, progress and settings are kept in this browser on this
  computer. They do not follow you to another browser or device, and clearing the site's data in the browser
  deletes them. Use **Export...** in the Sandbox to save copies of your tunes as files.
- Import and Export use your browser's file picker and downloads.
- Playback loads its sound samples from the site as it needs them.
- The Claude assistant works as in the desktop app, with your own API key (see [Privacy](#privacy)).
- The desktop app's file and folder options (**Show in Explorer**, choosing the tunes folder, the Windows key
  store) are not in the browser.

## Install the desktop app

1. Download `MusicABC-Setup-<version>.exe` from the
   [Releases page](https://github.com/geocarlos/music-abc/releases).
2. Run it and accept the Windows permission prompt. It installs for all users in
   `C:\Program Files\Music ABC` and adds a Start menu entry.
3. Start **Music ABC** from the Start menu.

The installer is not code-signed, so Windows SmartScreen may warn when you run it. Choose
**More info**, then **Run anyway**.

You need Windows 10 (version 1809) or Windows 11, 64-bit. The app draws with the Microsoft Edge
WebView2 Runtime. Windows 11 has it. If the installer says it is missing, it points you to the
[download page](https://developer.microsoft.com/microsoft-edge/webview2/).

Uninstalling removes only the program. Your tunes and progress stay (see
[Where your data lives](#where-your-data-lives)).

## Import your own tunes

Use the **Import...** button in the Sandbox or in Tune Books. It opens a standard Windows file
dialog. Music ABC does not accept files dropped onto the window, and it does not register itself as
the app for `.abc` files.

## Where your data lives

In the desktop app:

| What | Where |
|---|---|
| Your tunes and tune books | `Documents\Music ABC` (`tunes` and `books` folders). The Documents folder is the real one Windows reports, so this follows OneDrive if it moves your Documents. You can change the folder in Settings. |
| Settings and progress | `%APPDATA%\MusicABC` (`settings.json`, `progress.json`) |
| Browser profile, logs and the encrypted API key | `%LOCALAPPDATA%\MusicABC` |

The uninstaller never touches these folders. To start from nothing, delete them yourself, or use
**Reset all progress** in Settings to clear only your lesson results.

In the web version, everything is kept in your browser's storage for the site (IndexedDB for your tunes,
books and progress; local storage for your settings). Nothing is sent to a server.

## Privacy

- **Offline by default.** In the desktop app, lessons, sheet music, playback, checking and saving all run on
  your computer with no network. The app has no telemetry, no analytics and no update check.
  The window only loads its own pages from a local server on `127.0.0.1`, and a content policy
  allows no other address except the video site below.
- **Videos** come from <https://abcmusic.gratiosoft.com>, only when you open a video or press
  **Watch this lesson**. The app asks the site for a short-lived link to that module's video, sending only the
  module's number and the app's version, then streams the video. No progress, settings or tunes are sent.
- **The Claude assistant** is the other exception. Prompt boxes have a **Send to Claude** button.
  - It talks to Anthropic only when you press that button, never at startup and never in the
    background.
  - It sends your prompt text. It also sends the tune text when you tick **Include the tune from the answer box**.
    A short fixed system prompt (asking for ABC 2.1 only) goes with it. Nothing else is sent: no
    progress, settings, file names or other tunes.
  - The call is made by the Python side of the app (`src/music_abc/ai.py`), never by the web page.
  - It needs your own Anthropic API key. Usage is billed to your own Anthropic account. The default model
    is `claude-opus-5-5`. You can change it with `ai_model` in `settings.json`.
  - The first time you press Send, a notice explains this and asks you to accept.
  - Without a key, Send is disabled and everything else still works. You can still finish any
    lesson step with its **Skip with help** and **Show solution** buttons.
- **In the web version**, you type your API key into Settings. The page keeps it in memory only, never stores or
  logs it, and forgets it when you close or reload the tab. The assistant's requests go through the site's own
  address (`abcmusic.gratiosoft.com/api/anthropic/`), which forwards them to Anthropic; the site keeps no copy.
  The web version has no analytics or tracking.
- **Where the key comes from** in the desktop app, first match wins:
  1. A key you enter in **Settings**. It is encrypted with Windows DPAPI for your Windows user and
     stored in `%LOCALAPPDATA%\MusicABC\ai-key.bin`. It is never written to `settings.json`, never
     logged and never given to the web page. **Remove key** deletes the file.
  2. The `ANTHROPIC_API_KEY` or `ANTHROPIC_AUTH_TOKEN` environment variable.
  3. An Anthropic command-line profile (`ant auth login`).
- The Microsoft Edge WebView2 Runtime is Microsoft's component, and its own behaviour is outside
  this app.

## Run from source

For contributors. You need:

- [uv](https://docs.astral.sh/uv/) with Python 3.14 (uv installs it for you)
- Node 24 and npm (see `.nvmrc`; used to build the lessons and run tests)
- Windows with the WebView2 Runtime

From the repository root, in PowerShell:

```powershell
uv sync
npm ci
npm run content:build
```

`npm run content:build` compiles the lessons in `content/` into `src/music_abc/assets/content/`.
The app refuses to start until you have run it.

### Sound bank

Playback needs the sound bank: MP3 samples in `src/music_abc/assets/soundbank/`. It is not stored
in git. Without it the app still starts, but playback is off and lessons say so. Pick one way:

- **Point at an existing bank.** If you have the folder already, set `MUSICABC_SOUNDBANK` to it
  (a local path, no URLs or network shares). Nothing is copied:

  ```powershell
  $env:MUSICABC_SOUNDBANK = "C:\path\to\soundbank"
  ```

- **Copy it** into `src/music_abc/assets/soundbank/` so it contains folders such as
  `acoustic_grand_piano-mp3`.
- **Render it** from the GeneralUser GS SoundFont. You need
  [ffmpeg](https://ffmpeg.org/) on `PATH` and `GeneralUser-GS.sf2` from
  <https://github.com/mrbumpy409/GeneralUser-GS>. The tool needs Python 3.12 packages, so run it in a
  throwaway environment (this takes a few minutes):

  ```powershell
  uv run --no-project --python 3.12 --with tinysoundfont==0.3.7 --with numpy python tools/make_soundbank.py --soundfont C:\path\to\GeneralUser-GS.sf2
  ```

### Start the app

```powershell
uv run music-abc
```

Add `--preview` to try the later parts of the course:

```powershell
uv run music-abc --preview
```

Preview unlocks every module and keeps its own progress, settings and tune books (in
`MusicABC-preview` folders and `Documents\MusicABC Preview`). It can run next to the normal app and
never changes your real progress. Other options: `--debug` (WebView developer tools),
`--reset-progress` (clear progress, keeping a safety copy) and `--version`.

### Tests and checks

```powershell
uv run python -m unittest discover -s tests -v
npm test
npm run content:lint
npm run content:build
```

CI runs these four on every pull request. To check the browser version too:

```powershell
npm run web:build
npm run smoke:web
```

`npm run web:build` writes the static site to `dist/web`. `npm run smoke:web` serves it locally and drives it in
headless Edge (it stands in a short test clip for the videos).

## The web version and the videos (maintainers)

- **Web site.** The browser version is a static site on AWS: S3 and CloudFront, with no servers or database.
  `infra/deploy.ps1` builds and deploys it. See [infra/README.md](infra/README.md).
- **Videos.** The videos are generated from the course's own examples by the scripts in `video/`, then packaged
  for streaming and uploaded with `video/publish.py`. See [video/README.md](video/README.md) and
  [the video plan](docs/plan/07-video-tutorials-plan.md). The lesson parts are set in `content/course.yml`
  (`video.lessons`; see [docs/content-authoring.md](docs/content-authoring.md)).

## Build the installer

You need everything under "Run from source", plus
[Inno Setup 6](https://jrsoftware.org/isinfo.php) (`winget install JRSoftware.InnoSetup`) unless you
only want the app folder.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File build.ps1
```

The script syncs Python, installs Node packages, builds the lessons, checks the sound bank, runs
PyInstaller and then Inno Setup. The result is `dist\installer\MusicABC-Setup-<version>.exe`, where
`<version>` comes from `pyproject.toml`.

| Option | Use |
|---|---|
| `-SoundFont <path>` | The SoundFont to render the sound bank from, when the bank is missing. Or set `MUSICABC_SOUNDFONT`. There is no default location. |
| `-IsccPath <path>` | Full path to `ISCC.exe` if Inno Setup is not in a standard place. |
| `-SkipInstaller` | Stop after PyInstaller: you get `dist\MusicABC\MusicABC.exe` and no installer. |

The release steps are in [docs/RELEASING.md](docs/RELEASING.md).

## Write or change lessons

Lessons are Markdown files in `content/`, with YAML front matter and fenced `exercise` blocks.
The lint checks every tune in them. Start with
[docs/content-authoring.md](docs/content-authoring.md). The exercise types and their fields are in
[section 4.5 of the application plan](docs/plan/02-application-plan.md#45-exercise-schemas).

## Contribute

See [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md). The design and the task list are in
[docs/plan/](docs/plan/).

## License

Music ABC is licensed under the Apache License 2.0: see [LICENSE](LICENSE). It bundles other
people's work under their own licenses: abcjs, hls.js (video streaming), the GeneralUser GS sound samples,
the Plus Jakarta Sans font, pywebview and the Python packages of the Claude assistant. They are listed, with their
licenses, in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
