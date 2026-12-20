"""Persistent per-user settings stored as JSON in %APPDATA%."""

from __future__ import annotations

import json
import math
import os
import re
import threading
from dataclasses import dataclass, field, fields
from pathlib import Path

from .fileio import replace_with_retry
from .paths import config_dir

SCHEMA_VERSION = 1
THEMES = ("auto", "light", "dark")
CURSOR_TYPES = ("bar", "dot", "highlight")
REDUCED_MOTION = ("auto", "on", "off")
ZOOM_RANGE = (0.8, 1.5)
TEMPO_RANGE = (25, 300)
EDITOR_WIDTH_RANGE = (200, 2000)
TAP_OFFSET_RANGE = (-500, 500)
WINDOW_DEFAULT = {"width": 1280, "height": 860, "maximized": False}
WINDOW_SIZE_RANGE = (300, 10000)
MAX_PATH_CHARS = 1024
AI_MODEL = re.compile(r"[A-Za-z0-9._\-]{1,64}")


def _default_window() -> dict:
    return dict(WINDOW_DEFAULT)


@dataclass
class Settings:
    schema_version: int = SCHEMA_VERSION
    theme: str = "dark"
    cursor_type: str = "bar"
    zoom: float = 1.0            # UI scale
    tempo: int = 100             # playback speed, percent of the tune's own tempo
    loop: bool = False
    chords_on: bool = True
    editor_width: int = 440
    workspace_dir: str = ""      # "" means the default (<Documents>\Music ABC, or MusicABC Preview)
    tap_offset_ms: int = 0
    reduced_motion: str = "auto"
    instrument: int = -1         # sandbox default: -1 as written in the tune, else GM program 0-127
    ai_model: str = "claude-opus-5-5"
    ai_consent: bool = False     # the one-time notice before the first send to Claude (task 46)
    window: dict = field(default_factory=_default_window)
    # True when the file on disk was written by a newer app: never overwritten.
    read_only: bool = field(default=False, init=False, repr=False, compare=False)

    _lock = threading.Lock()

    @classmethod
    def file(cls) -> Path:
        return config_dir() / "settings.json"

    @classmethod
    def load(cls) -> "Settings":
        s = cls()
        try:
            data = json.loads(cls.file().read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return s
        if not isinstance(data, dict):
            return s
        version = data.get("schema_version")
        if _is_int(version) and version > SCHEMA_VERSION:
            s.read_only = True  # use the fields we understand, but never write back
        try:
            s.apply(data)
            s._apply_window(data.get("window"))
        except (ValueError, TypeError, OverflowError):
            return cls()  # never let hand-edited bad data crash startup
        return s

    def apply(self, data: dict) -> None:
        """Merge user-editable values from the UI, ignoring anything invalid or unknown."""
        if data.get("theme") in THEMES:
            self.theme = data["theme"]
        if data.get("cursor_type") in CURSOR_TYPES:
            self.cursor_type = data["cursor_type"]
        if data.get("reduced_motion") in REDUCED_MOTION:
            self.reduced_motion = data["reduced_motion"]
        for key in ("loop", "chords_on", "ai_consent"):
            if isinstance(data.get(key), bool):
                setattr(self, key, data[key])
        if _is_num(data.get("editor_width")):
            lo, hi = EDITOR_WIDTH_RANGE
            self.editor_width = int(min(hi, max(lo, data["editor_width"])))
        if _is_num(data.get("zoom")):
            lo, hi = ZOOM_RANGE
            self.zoom = round(float(min(hi, max(lo, data["zoom"]))), 2)
        if _is_num(data.get("tempo")):
            lo, hi = TEMPO_RANGE
            self.tempo = int(min(hi, max(lo, data["tempo"])))
        if _is_num(data.get("tap_offset_ms")):
            lo, hi = TAP_OFFSET_RANGE
            self.tap_offset_ms = int(min(hi, max(lo, data["tap_offset_ms"])))
        if _is_num(data.get("instrument")) and int(data["instrument"]) == data["instrument"]:
            self.instrument = int(min(127, max(-1, data["instrument"])))
        model = data.get("ai_model")
        if isinstance(model, str) and AI_MODEL.fullmatch(model):
            self.ai_model = model
        wd = data.get("workspace_dir")
        if isinstance(wd, str) and len(wd) <= MAX_PATH_CHARS and "\0" not in wd:
            wd = wd.strip()
            if wd == "" or (not wd.startswith(("\\\\", "//")) and "://" not in wd):
                self.workspace_dir = wd

    def _apply_window(self, win) -> None:
        """Window geometry is app-owned (not set through ``apply``)."""
        if not isinstance(win, dict):
            return
        for key in ("width", "height"):
            v = win.get(key)
            if _is_int(v) and WINDOW_SIZE_RANGE[0] <= v <= WINDOW_SIZE_RANGE[1]:
                self.window[key] = v
        if isinstance(win.get("maximized"), bool):
            self.window["maximized"] = win["maximized"]

    def set_window(self, width: int, height: int, maximized: bool) -> None:
        self._apply_window({"width": width, "height": height, "maximized": maximized})

    def to_json(self) -> dict:
        return {f.name: getattr(self, f.name) for f in fields(self) if f.name != "read_only"}

    def ui_dict(self) -> dict:
        return {k: v for k, v in self.to_json().items() if k not in ("window", "schema_version")}

    def save(self) -> bool:
        """Write the settings file; returns False when the save was skipped (newer file) or failed."""
        if self.read_only:
            return False
        with self._lock:
            tmp = None
            try:
                target = self.file()
                tmp = target.with_name(f".{target.name}.{os.getpid()}.tmp")
                tmp.write_text(json.dumps(self.to_json(), indent=2), encoding="utf-8")
                replace_with_retry(tmp, target)
                return True
            except OSError:
                return False
            finally:
                if tmp is not None:
                    tmp.unlink(missing_ok=True)


def _is_num(v) -> bool:
    return isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v)


def _is_int(v) -> bool:
    return isinstance(v, int) and not isinstance(v, bool)
