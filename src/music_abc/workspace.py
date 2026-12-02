"""The learner's workspace: tunes and tune books as confined, safely named ``.abc`` files.

Layout under the workspace root::

    tunes/*.abc      one tune per file
    books/*.abc      many tunes per file (``books/My Tune Book.abc`` is the default)
    .trash/          deleted files are moved here, never erased

Files are addressed by *ids*: workspace-relative POSIX paths such as ``tunes/My Tune.abc``. No public
method accepts a raw filesystem path. Every id is validated segment by segment and the resolved path
must stay inside the resolved root (``is_relative_to``), which also catches symlink and junction escapes.
All failures raise :class:`WorkspaceError`; the API bridge turns that into ``{ok: false, error}``.
"""

from __future__ import annotations

import re
import time
import unicodedata
from pathlib import Path

from .fileio import MAX_BYTES, read_abc, replace_with_retry, write_abc

TUNES_DIR = "tunes"
BOOKS_DIR = "books"
TRASH_DIR = ".trash"
DEFAULT_BOOK = "My Tune Book"
MAX_STEM = 80  # characters of file name without ".abc"
BACKUPS_KEPT = 10  # newest ``.abc.bak`` copies kept per book; older ones are pruned

_RESERVED = {"CON", "PRN", "AUX", "NUL", "CONIN$", "CONOUT$",
             *(f"COM{i}" for i in range(1, 10)), *(f"LPT{i}" for i in range(1, 10)),
             "COM\u00b9", "COM\u00b2", "COM\u00b3", "LPT\u00b9", "LPT\u00b2", "LPT\u00b3"}
_BAD_CHARS = re.compile(r'[<>:"/\\|?*\x00-\x1f]')
_X_LINE = re.compile(r"^X:[ \t]*(\d*)[ \t]*(?:%.*)?$", re.MULTILINE)


class WorkspaceError(Exception):
    """A workspace operation was refused or failed; the message is safe to show to the learner."""


def _why(e: OSError) -> str:
    """The OS reason without any path (``str(e)`` can contain one); a fixed fallback when there is none."""
    return e.strerror or "the file system refused"


def _is_reserved(stem: str) -> bool:
    # Windows treats "CON.txt" and "con . x" as the device too: only the part before the first dot counts.
    return stem.split(".", 1)[0].rstrip(" ").upper() in _RESERVED


def sanitize_name(name: str, default: str = "Untitled") -> str:
    """Turn any suggested name into a safe file stem (no extension, no separators, no reserved name)."""
    s = str(name or "")
    s = re.split(r"[\\/]", s)[-1]                      # drop any directory part, drive and UNC prefixes
    s = "".join(c for c in s if unicodedata.category(c) != "Cf")  # e.g. U+202E right-to-left override
    s = _BAD_CHARS.sub("_", s)
    s = s.strip(" .")                                  # Windows drops trailing dots and spaces
    if s.lower().endswith(".abc"):
        s = s[:-4]
    s = s.strip(" .")
    s = s[:MAX_STEM].rstrip(" .")
    if not s:
        s = default
    if _is_reserved(s):
        s = f"{s}_"
    return s


def _valid_filename(filename: str) -> bool:
    if not filename.lower().endswith(".abc"):
        return False
    stem = filename[:-4]
    return (bool(stem) and len(stem) <= MAX_STEM and stem == stem.strip(" .")
            and not _BAD_CHARS.search(stem) and not _is_reserved(stem))


def _is_tune(text: str) -> bool:
    """Whether text before the first ``X:`` is a tune that lost its ``X:`` (it has a ``K:`` line or music) and not just
    file header lines (comments such as ``%abc-2.1``, ``T:``/``C:``-style fields, blank lines)."""
    for line in text.split("\n"):
        s = line.strip()
        if s and not s.startswith("%") and (s.startswith("K:") or not re.match(r"[A-Za-z]:", s)):
            return True
    return False


def _number_tunes(text: str, first: int) -> str:
    """Give every tune of ``text`` (LF newlines) an ``X:`` line numbered ``first``, ``first + 1``, ...: each ``X:`` line
    is renumbered, and text before the first one that is itself a tune (``K:`` or music, no ``X:``) gets one; file header
    lines before the first ``X:`` stay as they are. Nothing else changes."""
    marks = list(_X_LINE.finditer(text))
    lead = text[:marks[0].start()] if marks else text
    out = []
    n = first
    if _is_tune(lead) or (not marks and lead.strip()):
        out.append(f"X:{n}\n{lead}")
        n += 1
    else:
        out.append(lead)
    for i, m in enumerate(marks):
        end = marks[i + 1].start() if i + 1 < len(marks) else len(text)
        out.append(f"X:{n}" + text[m.end():end])
        n += 1
    return "".join(out)


class Workspace:
    def __init__(self, root: str | Path) -> None:
        self._root = Path(root)

    # ----- setup -------------------------------------------------------------------------

    def ensure(self) -> None:
        """Create the folders and the default tune book; never overwrites anything."""
        try:
            for d in (TUNES_DIR, BOOKS_DIR):
                (self._root / d).mkdir(parents=True, exist_ok=True)
            book = self._root / BOOKS_DIR / f"{DEFAULT_BOOK}.abc"
            if not book.exists():
                write_abc(book, "")
        except OSError as e:
            raise WorkspaceError(f"Could not prepare the workspace folder: {_why(e)}") from e

    # ----- confinement -------------------------------------------------------------------

    def _real_root(self) -> Path:
        return self._root.resolve()

    def _confined(self, path: Path) -> Path:
        resolved = path.resolve()
        if not resolved.is_relative_to(self._real_root()):
            raise WorkspaceError("That location is outside the workspace.")
        return resolved

    def _path_for(self, id_: object) -> Path:
        """Validate an id and return its confined absolute path (the file need not exist)."""
        if not isinstance(id_, str) or not id_:
            raise WorkspaceError("Invalid file id.")
        if "\\" in id_ or "\x00" in id_ or ":" in id_ or id_.startswith("/"):
            raise WorkspaceError("Invalid file id.")
        parts = id_.split("/")
        if len(parts) != 2 or parts[0] not in (TUNES_DIR, BOOKS_DIR) or not _valid_filename(parts[1]):
            raise WorkspaceError("Invalid file id.")
        return self._confined(self._root / parts[0] / parts[1])

    def _folder(self, name: str) -> Path:
        folder = self._confined(self._root / name)
        try:
            folder.mkdir(parents=True, exist_ok=True)
        except OSError as e:
            raise WorkspaceError(f"Could not create {name}: {_why(e)}") from e
        return folder

    def _id_of(self, path: Path) -> str:
        return path.resolve().relative_to(self._real_root()).as_posix()

    @staticmethod
    def _unique_name(folder: Path, stem: str, ignore: str | None = None) -> str:
        """``stem.abc`` or ``stem (2).abc``...: unique ignoring case, because NTFS is case-insensitive."""
        taken = {p.name.lower() for p in folder.iterdir()} if folder.is_dir() else set()
        if ignore:
            taken.discard(ignore.lower())
        cand, n = f"{stem}.abc", 1
        while cand.lower() in taken:
            n += 1
            suffix = f" ({n})"
            cand = f"{stem[:MAX_STEM - len(suffix)].rstrip(' .')}{suffix}.abc"
        return cand

    # ----- reading -----------------------------------------------------------------------

    def list(self) -> list[dict]:
        """Summaries of every tune and book, tunes first, each group sorted by name."""
        out: list[dict] = []
        for kind, folder in (("tune", TUNES_DIR), ("book", BOOKS_DIR)):
            d = self._root / folder
            if not d.is_dir():
                continue
            for p in sorted(d.iterdir(), key=lambda q: q.name.lower()):
                if not _valid_filename(p.name):
                    continue
                try:
                    real = self._confined(p)
                    if not real.is_file():
                        continue
                    st = real.stat()
                except (WorkspaceError, OSError):
                    continue
                out.append({"id": f"{folder}/{p.name}", "name": p.name[:-4], "kind": kind,
                            "size": st.st_size, "mtime": st.st_mtime})
        return out

    def path_of(self, id_: str) -> Path:
        """Confined absolute path of an existing file, for handing to a trusted native action (reveal)."""
        return self._existing(id_)

    def read(self, id_: str) -> dict:
        path = self._existing(id_)
        try:
            doc = read_abc(path)
        except ValueError as e:
            raise WorkspaceError(str(e)) from e
        except OSError as e:
            raise WorkspaceError(f"Could not read the file: {_why(e)}") from e
        return {"id": id_, "text": doc.text, "newline": doc.newline, "encoding": doc.encoding,
                "bom": doc.bom, "warning": doc.warning}

    def _existing(self, id_: object) -> Path:
        path = self._path_for(id_)
        if not path.is_file():
            raise WorkspaceError("That file does not exist.")
        return path

    # ----- writing -----------------------------------------------------------------------

    @staticmethod
    def _check_text(text: object) -> str:
        if not isinstance(text, str):
            raise WorkspaceError("The text must be a string.")
        if len(text) > MAX_BYTES or len(text.encode("utf-8", errors="replace")) > MAX_BYTES:
            raise WorkspaceError("The text is too large to be ABC notation.")
        return text

    @staticmethod
    def _write(path: Path, text: str, **fmt) -> None:
        try:
            write_abc(path, text, **fmt)
        except OSError as e:
            raise WorkspaceError(f"Could not save the file: {_why(e)}") from e

    def save(self, id_: str | None, text: str, suggested_name: str = "") -> str:
        """Save over ``id_`` (keeping its encoding, BOM and newline style) or, with ``None``, create a
        new tune in ``tunes/`` named after ``suggested_name`` (numbered if the name is taken)."""
        text = self._check_text(text)
        if id_ is None:
            folder = self._folder(TUNES_DIR)
            stem = sanitize_name(suggested_name)
            path = self._confined(folder / self._unique_name(folder, stem))
            self._write(path, text)
            return self._id_of(path)
        path = self._path_for(id_)
        fmt: dict = {}
        if path.is_file():
            try:
                old = read_abc(path)
                fmt = {"newline": old.newline, "encoding": old.encoding, "bom": old.bom}
            except (ValueError, OSError):
                fmt = {}
        else:
            self._folder(path.parent.name)
        self._write(path, text, **fmt)
        return self._id_of(path)

    def import_text(self, name: str, text: str) -> str:
        """Add ``text`` as a new tune (from an Import dialog). Always creates; never overwrites."""
        return self.save(None, text, name)

    def rename(self, id_: str, new_name: str) -> str:
        path = self._existing(id_)
        stem = sanitize_name(new_name)
        # A change of letter case only is the same file on NTFS, so ignore the file's own name.
        name = self._unique_name(path.parent, stem, ignore=path.name)
        self._confined(path.parent / name)
        if name != path.name:
            try:
                replace_with_retry(path, path.parent / name)
            except OSError as e:
                raise WorkspaceError(f"Could not rename the file: {_why(e)}") from e
        return f"{path.parent.name}/{name}"

    def delete(self, id_: str) -> str:
        """Move the file into ``.trash/`` under a name that does not collide; returns its trash id."""
        path = self._existing(id_)
        trash = self._folder(TRASH_DIR)
        target = self._confined(trash / self._unique_name(trash, path.stem))
        try:
            replace_with_retry(path, target)
        except OSError as e:
            raise WorkspaceError(f"Could not delete the file: {_why(e)}") from e
        return f"{TRASH_DIR}/{target.name}"

    # ----- books -------------------------------------------------------------------------

    def book_create(self, name: str) -> str:
        folder = self._folder(BOOKS_DIR)
        path = self._confined(folder / self._unique_name(folder, sanitize_name(name, "Tune Book")))
        self._write(path, "")
        return self._id_of(path)

    def book_backup(self, id_: str) -> str:
        """Copy a book byte for byte to ``books/<name>.<YYYYMMDD-HHMMSS>.abc.bak`` (``-2``, ``-3``... when that
        second is taken) and return the backup's file NAME (never a path). The copy is created exclusively, so
        an existing backup is never overwritten, and a failed copy leaves no partial file. Only the newest
        ``BACKUPS_KEPT`` backups of the same book are kept. Backups are not ``.abc`` files, so they never show
        in the tune and book lists."""
        if not isinstance(id_, str) or not id_.startswith(BOOKS_DIR + "/"):
            raise WorkspaceError("That file is not a tune book.")
        path = self._existing(id_)
        try:
            data = path.read_bytes()
        except OSError as e:
            raise WorkspaceError(f"Could not read the book for the backup: {_why(e)}") from e
        stamp = time.strftime("%Y%m%d-%H%M%S")
        target = None
        for n in range(1, 1000):
            tail = "" if n == 1 else f"-{n}"
            cand = self._confined(path.parent / f"{path.stem}.{stamp}{tail}.abc.bak")
            try:
                with open(cand, "xb") as f:
                    target = cand
                    f.write(data)
                break
            except FileExistsError:
                target = None
                continue
            except OSError as e:
                if target is not None:
                    target.unlink(missing_ok=True)
                raise WorkspaceError(f"Could not make a backup: {_why(e)}") from e
        if target is None:
            raise WorkspaceError("Could not make a backup: too many backups in one second.")
        self._prune_backups(path, target)
        return target.name

    @staticmethod
    def _prune_backups(path: Path, just_made: Path) -> None:
        """Keep the newest ``BACKUPS_KEPT`` backups of this book, counting the one just made, which is never
        removed. Only files named exactly like the ones ``book_backup`` generates
        (``<name>.<YYYYMMDD-HHMMSS>[-N].abc.bak``) are app-managed and may be pruned; they are ordered by
        modification time, not by the stamp in the name, so a clock change cannot make the new one look old."""
        pattern = re.compile(re.escape(path.stem) + r"\.\d{8}-\d{6}(?:-\d+)?\.abc\.bak", re.IGNORECASE)
        found = []
        for p in path.parent.iterdir():
            if p.name.lower() == just_made.name.lower() or not pattern.fullmatch(p.name):
                continue
            try:
                found.append((p.stat().st_mtime_ns, p.name, p))
            except OSError:
                continue
        found.sort()
        for _, _, old in found[:max(0, len(found) - (BACKUPS_KEPT - 1))]:
            try:
                old.unlink()
            except OSError:
                pass  # a backup that cannot be pruned now is pruned next time

    def book_append(self, id_: str, abc: str) -> dict:
        """Append tunes to a book after a blank line. Every appended tune is numbered in turn from the next
        free ``X:`` (highest existing + 1): an ``X:`` line is replaced, a tune without one gets one. ``x`` is the
        first number."""
        if not isinstance(id_, str) or not id_.startswith(BOOKS_DIR + "/"):
            raise WorkspaceError("That file is not a tune book.")
        abc = self._check_text(abc)
        path = self._existing(id_)
        try:
            doc = read_abc(path)
        except ValueError as e:
            raise WorkspaceError(str(e)) from e
        except OSError as e:
            raise WorkspaceError(f"Could not read the file: {_why(e)}") from e
        numbers = [int(m.group(1)) for m in _X_LINE.finditer(doc.text) if m.group(1)]
        x = (max(numbers) if numbers else 0) + 1
        tune = abc.lstrip("\ufeff").replace("\r\n", "\n").replace("\r", "\n").strip("\n")
        if not tune.strip():
            raise WorkspaceError("There is no tune to add.")
        tune = _number_tunes(tune, x)
        existing = doc.text.rstrip("\n")
        new_text = (existing + "\n\n" if existing.strip() else "") + tune + "\n"
        self._check_text(new_text)
        self._write(path, new_text, newline=doc.newline, encoding=doc.encoding, bom=doc.bom)
        return {"id": id_, "x": x}


__all__ = ["Workspace", "WorkspaceError", "sanitize_name"]
