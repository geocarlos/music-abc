"""The bridge class exposed to JavaScript (``window.pywebview.api``).

No ``webview`` import: native dialogs and Explorer access are injected callables, so the whole bridge is
testable with fakes. Every public method returns a JSON-able dict, either ``{"ok": True, ...}`` or
``{"ok": False, "error": "..."}``; nothing is ever raised to JavaScript and no error text contains an
absolute path. Private members are underscore-prefixed because pywebview exposes every public attribute.

No method accepts a filesystem path from JS: files are workspace ids (``tunes/x.abc``, ``books/y.abc``),
and native paths only ever come from the injected dialogs.
"""

from __future__ import annotations

import functools
import hashlib
import logging
import logging.handlers
import re
import tempfile
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Callable

from . import __version__, paths
from .ai import AiKeyError, AiService, fail as ai_fail
from .fileio import MAX_BYTES, read_abc, write_abc
from .progress import ProgressStore
from .settings import Settings
from .soundbank import is_complete
from .video import VideoLinks
from .workspace import BOOKS_DIR, TUNES_DIR, Workspace, WorkspaceError

MAX_NAME_CHARS = 200
MAX_PAYLOAD_KEYS = 200
MAX_ID_CHARS = 300
MAX_AI_PROMPT_CHARS = 20_000
MAX_AI_CONTEXT_CHARS = 200_000
LOG_CODE = re.compile(r"[A-Za-z0-9_.:\-]{1,80}")
LOG_MAX_BYTES = 256 * 1024
LOG_BACKUPS = 2
LOG_FILE = "client-errors.log"


@dataclass
class Dialogs:
    """Native dialogs, injected by the app. Each returns a path string, or ``None`` when cancelled."""
    open_file: Callable[[], "str | None"]
    save_file: Callable[[str], "str | None"]   # argument: suggested file name
    choose_folder: Callable[[], "str | None"]


def _safe(fn: Callable[..., dict]) -> Callable[..., dict]:
    """Turn every failure into ``{"ok": False, "error": ...}`` with a path-free, user-safe message."""
    @functools.wraps(fn)
    def wrapper(self: "Api", *args: Any, **kwargs: Any) -> dict:
        try:
            return fn(self, *args, **kwargs)
        except (WorkspaceError, ValueError) as e:  # ProgressError is a ValueError
            return {"ok": False, "error": str(e) or "The request was not valid."}
        except OSError as e:
            return {"ok": False, "error": e.strerror or "A file operation failed."}
        except Exception:  # a bug must still not reach JS
            return {"ok": False, "error": "Something went wrong."}
    return wrapper


def _str(value: Any, what: str, *, max_chars: int = MAX_NAME_CHARS, allow_empty: bool = True) -> str:
    if not isinstance(value, str):
        raise ValueError(f"{what} must be text.")
    if len(value) > max_chars:
        raise ValueError(f"{what} is too long.")
    if not allow_empty and not value:
        raise ValueError(f"{what} is required.")
    return value


def _id_in(value: Any, folder: str, what: str) -> str:
    if not isinstance(value, str) or len(value) > MAX_ID_CHARS or not value.startswith(folder + "/"):
        raise ValueError(f"That is not a {what} id.")
    return value


class Api:
    def __init__(self, settings: Settings, progress: ProgressStore, workspace: Workspace,
                 dialogs: Dialogs, window_ops: Any = None, *,
                 reveal: "Callable[[str], None] | None" = None,
                 on_unsaved: "Callable[[bool], None] | None" = None,
                 log_dir: "str | Path | None" = None,
                 assets_dir: "str | Path | None" = None,
                 soundbank_dir: "str | Path | None" = None,
                 workspace_factory: Callable[[Path], Workspace] = Workspace,
                 ai: "AiService | None" = None,
                 video: "VideoLinks | None" = None,
                 preview: bool = False) -> None:
        self._settings = settings
        self._preview = bool(preview)
        self._progress = progress
        self._workspace = workspace
        self._dialogs = dialogs
        self._window_ops = window_ops
        self._reveal = reveal
        self._on_unsaved = on_unsaved
        self._log_dir = Path(log_dir) if log_dir is not None else None
        self._assets_dir = Path(assets_dir) if assets_dir is not None else None
        self._soundbank_dir = Path(soundbank_dir) if soundbank_dir is not None else None
        self._workspace_factory = workspace_factory
        self._logger: "logging.Logger | None" = None
        self._ai = ai if ai is not None else AiService()
        self._video = video if video is not None else VideoLinks()

    # ----- state ---------------------------------------------------------------------------------

    def _workspace_info(self) -> dict:
        items = self._workspace.list()
        return {"tunes": [i for i in items if i["kind"] == "tune"],
                "books": [i for i in items if i["kind"] == "book"]}

    def _manifest_hash(self) -> "str | None":
        base = self._assets_dir if self._assets_dir is not None else paths.assets_dir()
        try:
            return hashlib.sha256((base / "content" / "manifest.json").read_bytes()).hexdigest()
        except OSError:
            return None

    def _offline_sound(self) -> bool:
        try:
            bank = self._soundbank_dir if self._soundbank_dir is not None else paths.soundbank_dir()
            return is_complete(bank)
        except OSError:
            return False

    @_safe
    def get_state(self) -> dict:
        return {"ok": True, "version": __version__, "platform": "desktop", "settings": self._settings.ui_dict(),
                "settings_read_only": bool(self._settings.read_only),
                "progress": self._progress.snapshot(), "workspace": self._workspace_info(),
                "offline_sound": self._offline_sound(), "content_hash": self._manifest_hash(),
                "preview": self._preview}

    # ----- progress ------------------------------------------------------------------------------

    @_safe
    def progress_update(self, op: Any, payload: Any) -> dict:
        _str(op, "The operation", max_chars=40, allow_empty=False)
        if not isinstance(payload, dict) or len(payload) > MAX_PAYLOAD_KEYS:
            raise ValueError("The payload must be an object.")
        return {"ok": True, "progress": self._progress.update(op, payload)}

    @_safe
    def progress_reset(self, scope: Any) -> dict:
        _str(scope, "The scope", max_chars=20, allow_empty=False)
        return {"ok": True, "progress": self._progress.reset(scope)}

    @_safe
    def progress_dismiss_notice(self) -> dict:
        return {"ok": True, "progress": self._progress.dismiss_notice()}

    # ----- workspace: tunes and books -------------------------------------------------------------

    @_safe
    def workspace_list(self) -> dict:
        return {"ok": True, "items": self._workspace.list()}

    @_safe
    def tune_read(self, id: Any) -> dict:
        return {"ok": True, **self._workspace.read(_id_in(id, TUNES_DIR, "tune"))}

    @_safe
    def tune_save(self, id: Any, text: Any, suggested_name: Any = "") -> dict:
        if id is not None:
            _id_in(id, TUNES_DIR, "tune")
        _str(text, "The text", max_chars=MAX_BYTES)
        _str(suggested_name, "The name")
        return {"ok": True, "id": self._workspace.save(id, text, suggested_name)}

    @_safe
    def tune_delete(self, id: Any) -> dict:
        self._workspace.delete(_id_in(id, TUNES_DIR, "tune"))
        return {"ok": True}

    @_safe
    def book_list(self) -> dict:
        return {"ok": True, "items": [i for i in self._workspace.list() if i["kind"] == "book"]}

    @_safe
    def book_read(self, id: Any) -> dict:
        return {"ok": True, **self._workspace.read(_id_in(id, BOOKS_DIR, "book"))}

    @_safe
    def book_save(self, id: Any, text: Any) -> dict:
        _id_in(id, BOOKS_DIR, "book")
        _str(text, "The text", max_chars=MAX_BYTES)
        return {"ok": True, "id": self._workspace.save(id, text)}

    @_safe
    def book_append(self, id: Any, abc: Any) -> dict:
        _id_in(id, BOOKS_DIR, "book")
        _str(abc, "The tune", max_chars=MAX_BYTES)
        return {"ok": True, **self._workspace.book_append(id, abc)}

    @_safe
    def book_backup(self, id: Any) -> dict:
        """Copy the book to a timestamped ``.abc.bak`` next to it; returns the backup's file name (no path)."""
        return {"ok": True, "backup": self._workspace.book_backup(_id_in(id, BOOKS_DIR, "book"))}

    @_safe
    def book_delete(self, id: Any) -> dict:
        """Move a book into ``.trash`` (never erased)."""
        self._workspace.delete(_id_in(id, BOOKS_DIR, "book"))
        return {"ok": True}

    @_safe
    def book_create(self, name: Any) -> dict:
        _str(name, "The name")
        return {"ok": True, "id": self._workspace.book_create(name)}

    # ----- native dialogs --------------------------------------------------------------------------

    @_safe
    def import_dialog(self) -> dict:
        chosen = self._dialogs.open_file()
        if not chosen:
            return {"ok": False, "cancelled": True, "error": "Nothing was chosen."}
        if not isinstance(chosen, str):
            raise ValueError("The file dialog returned an invalid value.")
        path = Path(chosen)
        doc = read_abc(path)  # UTF-8 (BOM or not), else Windows-1252; 20 MB cap raises ValueError
        return {"ok": True, "name": path.stem, "text": doc.text, "warning": doc.warning}

    @_safe
    def export_dialog(self, text: Any, name: Any) -> dict:
        _str(text, "The text", max_chars=MAX_BYTES)
        _str(name, "The name")
        chosen = self._dialogs.save_file(name)
        if not chosen:
            return {"ok": False, "cancelled": True, "error": "Nothing was saved."}
        target = Path(chosen)
        if not paths.is_abc(target):
            target = target.with_name(target.name + ".abc")
        write_abc(target, text)
        return {"ok": True, "name": target.name}

    # ----- settings and workspace folder -------------------------------------------------------------

    @_safe
    def settings_update(self, values: Any) -> dict:
        if not isinstance(values, dict) or len(values) > MAX_PAYLOAD_KEYS:
            raise ValueError("The settings must be an object.")
        # The workspace folder changes only through choose_workspace (dialog, validation, re-rooting).
        self._settings.apply({k: v for k, v in values.items() if k != "workspace_dir"})
        saved = self._settings.save()
        return {"ok": True, "settings": self._settings.ui_dict(), "settings_saved": saved}

    @_safe
    def choose_workspace(self) -> dict:
        chosen = self._dialogs.choose_folder()
        if not chosen:
            return {"ok": False, "cancelled": True, "error": "No folder was chosen."}
        if not isinstance(chosen, str):
            raise ValueError("The folder dialog returned an invalid value.")
        folder = Path(chosen)
        if not folder.is_dir():
            raise ValueError("That folder does not exist.")
        try:
            with tempfile.TemporaryFile(dir=folder):
                pass
        except OSError:
            raise ValueError("That folder is not writable.") from None
        candidate = self._workspace_factory(folder)
        candidate.ensure()
        previous = self._settings.workspace_dir
        self._settings.apply({"workspace_dir": str(folder)})
        if self._settings.workspace_dir != str(folder).strip():
            self._settings.workspace_dir = previous
            raise ValueError("That folder cannot be used.")
        self._workspace = candidate
        saved = self._settings.save()
        return {"ok": True, "settings": self._settings.ui_dict(), "settings_saved": saved,
                "workspace": self._workspace_info()}

    @_safe
    def reveal(self, id: Any) -> dict:
        if not isinstance(id, str):
            raise ValueError("Invalid file id.")
        if self._reveal is None:
            raise ValueError("Showing files is not available.")
        self._reveal(str(self._workspace.path_of(id)))
        return {"ok": True}

    @_safe
    def set_unsaved(self, dirty: Any) -> dict:
        """Tell the app whether any tool holds unsaved work (the window-close prompt reads it)."""
        if not isinstance(dirty, bool):
            raise ValueError("The flag must be true or false.")
        if self._on_unsaved is not None:
            self._on_unsaved(dirty)
        return {"ok": True}

    # ----- optional AI assistant (task 46) -----------------------------------------------------------
    # The key is never returned. Nothing here calls the network unless ``ai_generate`` runs.

    @_safe
    def ai_status(self) -> dict:
        source = self._ai.source()
        return {"ok": True, "configured": source != "none", "source": source,
                "model": self._settings.ai_model, "consent": bool(self._settings.ai_consent),
                "stored_file": self._ai.has_stored_file()}

    @_safe
    def ai_set_key(self, key: Any) -> dict:
        try:
            self._ai.set_key(key)
        except AiKeyError as e:
            return {"ok": False, "error": str(e)}
        return {"ok": True, "source": self._ai.source()}

    @_safe
    def ai_clear_key(self) -> dict:
        try:
            self._ai.clear_key()
        except AiKeyError as e:
            return {"ok": False, "error": str(e)}
        return {"ok": True, "source": self._ai.source()}

    @_safe
    def ai_generate(self, prompt: Any, context: Any = "") -> dict:
        _str(prompt, "The prompt", max_chars=MAX_AI_PROMPT_CHARS, allow_empty=False)
        if context is None:
            context = ""
        _str(context, "The tune", max_chars=MAX_AI_CONTEXT_CHARS)
        if not self._settings.ai_consent:
            return ai_fail("consent")
        if self._ai.source() == "none":
            return ai_fail("no_key")
        return self._ai.generate(prompt, context, self._settings.ai_model)

    @_safe
    def ai_cancel(self) -> dict:
        self._ai.cancel()
        return {"ok": True}

    # ----- module tutorial videos (docs/plan/07-video-tutorials-plan.md) -----------------------------------
    # The only call to the site; it runs when the learner opens a video, never at start.

    @_safe
    def video_source(self, module_id: Any) -> dict:
        return self._video.source(_str(module_id, "The module id", max_chars=8, allow_empty=False))

    # ----- diagnostics -------------------------------------------------------------------------------

    def _client_logger(self) -> logging.Logger:
        if self._logger is None:
            folder = self._log_dir if self._log_dir is not None else paths.local_dir()
            folder.mkdir(parents=True, exist_ok=True)
            handler = logging.handlers.RotatingFileHandler(
                folder / LOG_FILE, maxBytes=LOG_MAX_BYTES, backupCount=LOG_BACKUPS,
                encoding="utf-8", delay=True)
            handler.setFormatter(logging.Formatter("%(asctime)s %(message)s"))
            logger = logging.Logger(f"music_abc.client.{id(self)}")
            logger.addHandler(handler)
            self._logger = logger
        return self._logger

    def _close(self) -> None:
        """Release the log file (tests and shutdown)."""
        if self._logger is not None:
            for h in list(self._logger.handlers):
                h.close()
                self._logger.removeHandler(h)
            self._logger = None

    @_safe
    def log_client_error(self, msg: Any) -> dict:
        """Record a short error *code* (letters, digits, ``_ . : -``, 80 chars). Free text is refused,
        so learner input can never reach the log."""
        if not isinstance(msg, str) or not LOG_CODE.fullmatch(msg):
            raise ValueError("The error code is not valid.")
        self._client_logger().error(msg)
        return {"ok": True}
