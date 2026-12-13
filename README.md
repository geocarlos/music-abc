# Music ABC

An interactive tutorial for **basic music theory** and **ABC music notation**. You read a short idea,
then try it at once: edit a tune, see it as sheet music and hear it played.

Music ABC is a Windows desktop app. It runs on your computer and works offline. The only thing that
can reach the internet is the optional Claude assistant, and only when you press **Send to Claude**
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
- Sheet music and playback run on your computer. A sound bank is bundled, so playback works with
  no internet.
- Your tunes are plain `.abc` text files in your Documents folder.

## Install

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

| What | Where |
|---|---|
| Your tunes and tune books | `Documents\Music ABC` (`tunes` and `books` folders). The Documents folder is the real one Windows reports, so this follows OneDrive if it moves your Documents. You can change the folder in Settings. |
| Settings and progress | `%APPDATA%\MusicABC` (`settings.json`, `progress.json`) |
| Browser profile, logs and the encrypted API key | `%LOCALAPPDATA%\MusicABC` |

The uninstaller never touches these folders. To start from nothing, delete them yourself, or use
**Reset all progress** in Settings to clear only your lesson results.

## Privacy

- **Offline by default.** Lessons, sheet music, playback, checking and saving all run on your
  computer with no network. The app has no telemetry, no analytics and no update check.
  The window only loads its own pages from a local server on `127.0.0.1`, and a content policy
  blocks any other address.
- **The Claude assistant is the one exception.** Prompt boxes have a **Send to Claude** button.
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
- **Where the key comes from**, first match wins:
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

CI runs these four on every pull request.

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
people's work under their own licenses: abcjs, the GeneralUser GS sound samples, the Plus Jakarta
Sans font, pywebview and the Python packages of the Claude assistant. They are listed, with their
licenses, in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
