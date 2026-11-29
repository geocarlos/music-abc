"""Reading and writing ABC files without changing what the user did not edit.

ABC files in the wild are UTF-8 (sometimes with a BOM) or legacy Windows-1252, with either line
ending. The editor works on text with ``\\n`` line ends, so the file's encoding, BOM and newline
style are remembered on read and restored on write.
"""

from __future__ import annotations

import os
import time
from dataclasses import asdict, dataclass
from pathlib import Path

MAX_BYTES = 20 * 1024 * 1024  # an ABC file this large is almost certainly not one


@dataclass
class AbcDocument:
    path: str
    text: str           # always "\n" line ends
    newline: str        # "\r\n" or "\n": what the file used (CRLF wins on mixed files)
    encoding: str       # "utf-8" or "cp1252"
    bom: bool
    warning: str = ""

    def to_json(self) -> dict:
        return asdict(self)


def replace_with_retry(src: str | Path, dst: str | Path, *, attempts: int = 5,
                       delay: float = 0.02) -> None:
    """``os.replace`` that retries on PermissionError (Windows indexers, antivirus and OneDrive can
    briefly lock a file). Backs off 20 ms, 40 ms, ... capped at 100 ms; re-raises after the last try."""
    for i in range(attempts):
        try:
            os.replace(src, dst)
            return
        except PermissionError:
            if i == attempts - 1:
                raise
            time.sleep(min(0.1, delay * (2 ** i)))


def read_abc(path: str | Path) -> AbcDocument:
    p = Path(path)
    if p.stat().st_size > MAX_BYTES:
        raise ValueError(f"File is too large to be ABC notation ({p.stat().st_size // 1_000_000} MB)")
    raw = p.read_bytes()
    bom = raw.startswith(b"\xef\xbb\xbf")
    warning = ""
    try:
        text = raw.decode("utf-8-sig")
        encoding = "utf-8"
    except UnicodeDecodeError:
        text = raw.decode("cp1252", errors="replace")
        encoding = "cp1252"
        warning = "The file is not UTF-8; it was read as Windows-1252 and will be saved the same way."
    newline = "\r\n" if "\r\n" in text else "\n"
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    return AbcDocument(str(p.resolve()), text, newline, encoding, bom, warning)


def write_abc(path: str | Path, text: str, *, newline: str = "\n", encoding: str = "utf-8",
              bom: bool = False) -> Path:
    """Write atomically (temp file + replace) so a failed save never truncates the original."""
    p = Path(path)
    if newline not in ("\n", "\r\n"):
        newline = "\n"
    if encoding not in ("utf-8", "cp1252"):
        encoding = "utf-8"
    body = text.replace("\r\n", "\n").replace("\r", "\n")
    if newline != "\n":
        body = body.replace("\n", newline)
    try:
        data = body.encode(encoding)
    except UnicodeEncodeError:
        # Characters typed that Windows-1252 cannot hold: upgrade the file to UTF-8 rather than lose them.
        data = body.encode("utf-8")
        encoding = "utf-8"
    if encoding == "utf-8" and bom:
        data = b"\xef\xbb\xbf" + data
    tmp = p.with_name(f".{p.name}.{os.getpid()}.tmp")
    try:
        tmp.write_bytes(data)
        replace_with_retry(tmp, p)
    finally:
        if tmp.exists():
            tmp.unlink(missing_ok=True)
    return p.resolve()


NEW_TUNE = """X:1
T:
C:
R:
M:4/4
L:1/4
K:C
"""
