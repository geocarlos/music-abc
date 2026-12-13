<#
.SYNOPSIS
  Build MusicABC.exe (PyInstaller) and the Program Files installer (Inno Setup).

.EXAMPLE
  ./build.ps1                 # full build -> dist\installer\MusicABC-Setup-<ver>.exe
  ./build.ps1 -SkipInstaller  # just dist\MusicABC\MusicABC.exe
  ./build.ps1 -SoundFont C:\fonts\GeneralUser-GS.sf2   # SoundFont used when the sound bank must be rendered
  # or set MUSICABC_SOUNDFONT; there is no built-in default location.
#>
param(
    [switch]$SkipInstaller,
    [string]$IsccPath,
    [string]$SoundFont
)
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

if (-not $SkipInstaller) {
    # Find Inno Setup first so a missing install fails before the slow steps.
    if (-not $IsccPath) {
        $IsccPath = @(
            "$env:LOCALAPPDATA\Programs\Inno Setup 6\ISCC.exe",
            "${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe",
            "$env:ProgramFiles\Inno Setup 6\ISCC.exe"
        ) | Where-Object { Test-Path $_ } | Select-Object -First 1
    }
    if (-not $IsccPath) { throw "Inno Setup 6 (ISCC.exe) not found. Install it: winget install JRSoftware.InnoSetup (or pass -IsccPath)" }
}

Write-Host "==> Syncing environment (uv)"
uv sync --frozen
if ($LASTEXITCODE) { throw "uv sync failed" }

# The version comes from pyproject.toml (the single source); Inno Setup gets it as /DAppVersion.
$version = (uv run python -c "import tomllib; print(tomllib.load(open('pyproject.toml','rb'))['project']['version'])").Trim()
if ($LASTEXITCODE -or -not $version) { throw "could not read the version from pyproject.toml" }
Write-Host "==> Music ABC $version"

Write-Host "==> Lesson content (npm ci, content:build)"
npm ci
if ($LASTEXITCODE) { throw "npm ci failed" }
npm run content:build
if ($LASTEXITCODE) { throw "content:build failed" }

# The offline sound bank is rendered from a SoundFont (not stored in git).
$bankProbe = "src\music_abc\assets\soundbank\acoustic_grand_piano-mp3\C4.mp3"
if (-not (Test-Path $bankProbe)) {
    if (-not $SoundFont) { $SoundFont = $env:MUSICABC_SOUNDFONT }
    if (-not $SoundFont -or -not (Test-Path $SoundFont)) {
        throw ("The sound bank is missing and no SoundFont was given. Download GeneralUser-GS.sf2 from " +
               "https://github.com/mrbumpy409/GeneralUser-GS and pass it with -SoundFont <path> " +
               "(or set MUSICABC_SOUNDFONT). ffmpeg must be on PATH.")
    }
    Write-Host "==> Rendering the sound bank from $SoundFont (takes a few minutes)"
    uv run --no-project --python 3.12 --with tinysoundfont==0.3.7 --with numpy python tools/make_soundbank.py --soundfont (Resolve-Path $SoundFont).Path
    if ($LASTEXITCODE) { throw "Sound bank rendering failed" }
    if (-not (Test-Path $bankProbe)) { throw "Sound bank rendering did not produce $bankProbe" }
}

Write-Host "==> PyInstaller"
uv run pyinstaller installer/MusicABC.spec --noconfirm --clean --distpath dist --workpath build
if ($LASTEXITCODE) { throw "PyInstaller failed" }

if ($SkipInstaller) { Write-Host "==> Done: dist\MusicABC\MusicABC.exe"; return }

Write-Host "==> Inno Setup"
& $IsccPath "/DAppVersion=$version" "installer\MusicABC.iss"
if ($LASTEXITCODE) { throw "ISCC failed" }
Write-Host "==> Done: dist\installer\MusicABC-Setup-$version.exe"
