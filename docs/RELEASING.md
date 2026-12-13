# Releasing

This guide is for maintainers. It makes a Windows installer and publishes it as a GitHub release.

## Before you start

- You are on an up-to-date `main` with a clean working tree.
- The tools from "Run from source" and "Build the installer" in the [README](../README.md) are
  installed: uv, Node 24, Inno Setup 6 and `gh` signed in as the repo owner.
- The sound bank is in `src/music_abc/assets/soundbank/`. If it is not, have the SoundFont ready
  (`-SoundFont <path>` or `MUSICABC_SOUNDFONT`).

## 1. Bump the version

Pick the new version, for example `0.2.0`. Change it in these places on a branch
`chore/release-<version>`:

1. `pyproject.toml`: `version = "0.2.0"` (this is the source of truth; `build.ps1` reads it for the
   installer name and `uv run music-abc --version` shows it).
2. `package.json`: `"version"`, to keep it in step (and run `npm install --package-lock-only` so
   `package-lock.json` follows).
3. `installer/version_info.txt`: `filevers`, `prodvers`, `FileVersion` and `ProductVersion`.
4. `installer/MusicABC.iss`: the fallback `#define AppVersion "0.2.0"`.
5. Run `uv lock` so `uv.lock` records the new project version.

`tests/test_packaging.py` fails if `pyproject.toml`, `version_info.txt` and the `.iss` default
disagree, so run the tests after the edit.

## 2. Run the checks

```powershell
uv run python -m unittest discover -s tests -v
npm test
npm run content:lint
npm run content:build
```

All four must pass. `npm run content:lint` is the content gate: every tune parses without warnings
and every solution passes. `npm test` also fails if a published lesson or step id has disappeared
(see "Ids" in [content-authoring.md](content-authoring.md)).

Open a pull request with the version bump, wait for CI, and merge.

## 3. Build the installer

On the merged `main`:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File build.ps1
```

Options: `-SoundFont <path>`, `-IsccPath <path>`, `-SkipInstaller`. The output is
`dist\installer\MusicABC-Setup-<version>.exe`. Use `-SkipInstaller` to check only the PyInstaller
step (`dist\MusicABC\MusicABC.exe`).

## 4. Run the smoke checklist

Install the built installer on a Windows machine (a clean user or a virtual machine is best) and go
through [tools/smoke.md](../tools/smoke.md). Also check:

- The installed folder `C:\Program Files\Music ABC` holds `MusicABC.exe`, `README.md`, `LICENSE.txt`,
  `THIRD-PARTY-NOTICES.md` and `GeneralUser-GS-LICENSE.txt`.
- The app starts from the Start menu and a lesson with a Play button makes sound.
- Progress is kept after closing and reopening.
- **Import...** works. A second start shows "Music ABC is already running."
- Right-click an `.abc` file, then Open with: Music ABC is not listed as registered for it.
- With a real API key in Settings, Send to Claude from a Module 9 prompt step returns an answer.
- Uninstalling removes `C:\Program Files\Music ABC` and keeps `Documents\Music ABC`,
  `%APPDATA%\MusicABC` and `%LOCALAPPDATA%\MusicABC`.

Note the result in the release notes. Do not publish a build that fails the checklist.

## 5. Tag and publish

```powershell
git tag v0.2.0
git push origin v0.2.0
gh release create v0.2.0 dist\installer\MusicABC-Setup-0.2.0.exe --title "Music ABC 0.2.0" --notes-file <notes-file>
```

The notes say what changed, the smoke result, and that the installer is unsigned, so Windows
SmartScreen may warn on first run. Do not commit the installer or the sound bank.

## Optional: a release workflow

CI (`.github/workflows/ci.yml`) runs the tests but does not build the installer, because the sound
bank is not in git and the build needs Inno Setup. A release workflow would need to:

- run on a pushed `v*` tag on `windows-latest`;
- fetch the SoundFont (or a cached sound bank) and install ffmpeg and Inno Setup;
- run `build.ps1` and upload `dist\installer\MusicABC-Setup-<version>.exe` to the release.

Add it only if you accept fetching the SoundFont in CI. Until then, releases are built by hand as
above.
