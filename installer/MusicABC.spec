# PyInstaller spec - one-folder, windowed build of Music ABC.
# Build with:  uv run pyinstaller installer/MusicABC.spec --noconfirm   (build.ps1 does this)
from importlib.metadata import PackageNotFoundError, packages_distributions, requires
from pathlib import Path

from packaging.requirements import Requirement
from PyInstaller.utils.hooks import collect_all, collect_data_files

ROOT = Path(SPECPATH).parent
PKG = ROOT / "src" / "music_abc"

# The whole assets dir: index.html, JS/CSS, the compiled lesson content (assets/content, built by
# `npm run content:build`), vendored abcjs, icons and the rendered sound bank (assets/soundbank).
datas = [(str(PKG / "assets"), "music_abc/assets")]
datas += collect_data_files("webview")          # pywebview's injected JS + .NET interop DLLs

hiddenimports = ["clr", "webview.platforms.edgechromium", "webview.platforms.winforms"]
binaries = []


def _closure(dist, seen):
    """Distribution names that `dist` needs at runtime (extras and other-platform markers skipped)."""
    if dist in seen:
        return
    seen.add(dist)
    try:
        reqs = requires(dist) or []
    except PackageNotFoundError:
        # A frozen app without the assistant must never ship: fail the build.
        raise SystemExit(f"Build error: required distribution '{dist}' (needed by anthropic) is not installed; "
                         "run `uv sync --frozen`.")
    for line in reqs:
        req = Requirement(line)
        if req.marker is not None and not req.marker.evaluate({"extra": ""}):
            continue
        _closure(req.name, seen)


# ai.py imports `anthropic` lazily inside functions, so PyInstaller's static analysis cannot see it.
# Collect it and every package it depends on (httpx2, pydantic, anyio, jiter, ...) explicitly.
_dists = set()
_closure("anthropic", _dists)
_owner = packages_distributions()
_modules = sorted({m for m, ds in _owner.items() if any(d.lower().replace("_", "-") in
                   {x.lower().replace("_", "-") for x in _dists} for d in ds)})
for _m in _modules:
    _d, _b, _h = collect_all(_m)
    datas += _d
    binaries += _b
    hiddenimports += _h
hiddenimports += ["anthropic"]

a = Analysis(
    [str(ROOT / "installer" / "launcher.py")],
    pathex=[str(ROOT / "src")],
    binaries=binaries,
    datas=datas,
    hiddenimports=hiddenimports,
    excludes=["tkinter", "PIL", "numpy", "webview.platforms.qt", "webview.platforms.gtk",
              "webview.platforms.cocoa", "webview.platforms.android"],
    noarchive=False,
)
pyz = PYZ(a.pure)

exe = EXE(
    pyz,
    a.scripts,
    [],
    exclude_binaries=True,
    name="MusicABC",
    icon=str(PKG / "assets" / "icon.ico"),
    console=False,
    upx=False,
    version=str(ROOT / "installer" / "version_info.txt"),
)

coll = COLLECT(exe, a.binaries, a.datas, name="MusicABC", upx=False)
