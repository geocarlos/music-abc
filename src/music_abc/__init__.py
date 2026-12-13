"""music-abc: a tutorial app for music theory with ABC notation."""

from importlib.metadata import PackageNotFoundError, version

try:
    __version__ = version("music-abc")
except PackageNotFoundError:  # running from a source tree without installation
    __version__ = "0.0.0+unknown"


def main(argv: "list[str] | None" = None) -> int:
    """Entry point. ``.app`` (and with it pywebview) is imported lazily, only when the window starts."""
    import sys

    from .appcore import parse_args
    from .paths import assets_dir

    args = parse_args(argv)
    if args.preview:
        from .paths import set_preview
        set_preview(True)  # before anything resolves a path
    if not (assets_dir() / "content" / "manifest.json").is_file():
        print("The lesson content has not been built yet. Run `npm run content:build` first.",
              file=sys.stderr)
        return 1
    from .app import run_app
    return run_app(args)
