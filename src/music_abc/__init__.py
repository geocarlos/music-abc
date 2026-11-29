"""music-abc: a tutorial app for music theory with ABC notation."""

from importlib.metadata import PackageNotFoundError, version

try:
    __version__ = version("music-abc")
except PackageNotFoundError:  # running from a source tree without installation
    __version__ = "0.0.0+unknown"


def main() -> None:
    """Entry point; will import `.app` lazily once it exists."""
    print("Hello from music-abc!")
