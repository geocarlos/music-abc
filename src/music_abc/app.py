"""Desktop window (pywebview / Edge WebView2) and application lifecycle.

This is the only module that imports ``webview``; ``music_abc.main`` imports it lazily so the unit tests
never load a GUI. The page talks to Python through ``window.pywebview.api`` (the ``Api`` class in
``api.py``); there is no Python-to-JS channel in v1.
"""

from __future__ import annotations

import argparse
import ctypes
import subprocess
import sys
from pathlib import Path

import webview

from .api import Api, Dialogs
from .appcore import (Debouncer, background_color, close_decision, make_navigation_guard, mutex_name,
                      system_prefers_dark, windows_single_instance)
from .paths import APP_NAME, assets_dir, local_dir, workspace_default
from .progress import ProgressError, ProgressStore
from .server import AppServer
from .settings import Settings
from .workspace import Workspace, WorkspaceError

ABC_FILTER = ("ABC notation (*.abc)", "All files (*.*)")

# MessageBoxW flags/results
_MB_OK, _MB_YESNO, _MB_ICONWARNING, _MB_ICONINFO, _MB_TASKMODAL = 0x0, 0x4, 0x30, 0x40, 0x2000
_IDYES, _IDNO = 6, 7


def _message_box(hwnd: int, text: str, title: str, flags: int) -> int:
    try:
        return ctypes.windll.user32.MessageBoxW(hwnd, text, title, flags)
    except Exception:
        return _IDNO


def _first(result) -> "str | None":
    """pywebview returns a path, a sequence of paths, or None; normalise to one path or None."""
    if not result:
        return None
    value = result if isinstance(result, str) else result[0]
    return str(value) if value else None


def _reveal(path: str) -> None:
    target = Path(path)
    if target.exists():
        subprocess.Popen(["explorer.exe", "/select,", str(target)])


class AbcApp:
    def __init__(self, settings: Settings, progress: ProgressStore, workspace: Workspace,
                 preview: bool = False) -> None:
        self.settings = settings
        self.preview = preview
        self.server = AppServer()
        self.server.start()
        self.window: "webview.Window | None" = None
        # True while a tool (sandbox, prompt workshop) holds unsaved work; the page reports it through `set_unsaved`.
        self.unsaved = False
        self._state = "normal"  # normal | maximized | minimized
        self._save_settings = Debouncer(1.0, self.settings.save)
        self.api = Api(
            settings, progress, workspace,
            Dialogs(open_file=self._open_dialog, save_file=self._save_dialog,
                    choose_folder=self._folder_dialog),
            reveal=_reveal, on_unsaved=self._set_unsaved, preview=preview)
        self._closed = False

    def _set_unsaved(self, dirty: bool) -> None:
        self.unsaved = bool(dirty)

    # -- native dialogs (called from the bridge thread) ---------------------------------------------
    def _start_dir(self) -> str:
        folder = Path(self.settings.workspace_dir) if self.settings.workspace_dir else workspace_default()
        return str(folder) if folder.is_dir() else ""

    def _open_dialog(self) -> "str | None":
        return _first(self.window.create_file_dialog(
            webview.FileDialog.OPEN, directory=self._start_dir(), file_types=ABC_FILTER))

    def _save_dialog(self, suggested_name: str) -> "str | None":
        name = suggested_name or "untitled.abc"
        if not name.lower().endswith(".abc"):
            name += ".abc"
        target = _first(self.window.create_file_dialog(
            webview.FileDialog.SAVE, directory=self._start_dir(), save_filename=name,
            file_types=ABC_FILTER))
        if target and not Path(target).suffix:
            target += ".abc"
        return target

    def _folder_dialog(self) -> "str | None":
        return _first(self.window.create_file_dialog(
            webview.FileDialog.FOLDER, directory=self._start_dir()))

    # -- events -------------------------------------------------------------------------------------
    def _on_shown(self) -> None:
        """Install the navigation guard on the WebView2 control once it exists."""
        try:
            self.window.native.webview.NavigationStarting += make_navigation_guard(self.server.origin)
        except Exception:
            # Without the guard the page could leave the app origin: refuse to keep running.
            print("navigation guard could not be installed", file=sys.stderr)
            try:
                self.window.destroy()
            except Exception:
                pass

    def _on_closing(self) -> "bool | None":
        """Runs on the GUI thread; returning False cancels the close."""
        decision = close_decision(self.unsaved, self._confirm_discard)
        if decision is None:
            self._shutdown()
        return decision

    def _confirm_discard(self) -> bool:
        answer = _message_box(self._hwnd(), "You have unsaved work. Close anyway?",
                              APP_NAME, _MB_YESNO | _MB_ICONWARNING | _MB_TASKMODAL)
        return answer == _IDYES

    def _shutdown(self) -> None:
        """Flush what is pending and release resources; safe to call twice. Progress is written
        synchronously on every update, so only settings can be pending."""
        if self._closed:
            return
        self._closed = True
        self._save_settings.cancel()
        self.settings.save()
        self.api._close()

    def _hwnd(self) -> int:
        try:
            return int(self.window.native.Handle.ToInt64())
        except Exception:
            return 0

    # pywebview fires maximized/minimized/restored *before* the matching resized event.
    def _on_maximized(self) -> None:
        if self._closed:
            return
        self._state = "maximized"
        self.settings.window["maximized"] = True
        self._save_settings.call()

    def _on_minimized(self) -> None:
        self._state = "minimized"

    def _on_restored(self) -> None:
        if self._closed:
            return
        if self._state == "maximized":
            self.settings.window["maximized"] = False
            self._save_settings.call()
        self._state = "normal"

    def _on_resized(self, width: int, height: int) -> None:
        if self._closed or self.window is None or self._state != "normal" or width < 300 or height < 300:
            return
        self.settings.set_window(int(width), int(height), self.settings.window["maximized"])
        self._save_settings.call()

    def _initial_size(self) -> tuple[int, int]:
        w, h = self.settings.window["width"], self.settings.window["height"]
        try:
            screen = webview.screens[0]
            w = min(w, int(screen.width * 0.95))
            h = min(h, int(screen.height * 0.92))
        except Exception:
            pass
        return max(w, 640), max(h, 420)

    def run(self, debug: bool = False) -> None:
        width, height = self._initial_size()
        maximized = bool(self.settings.window["maximized"])
        self._state = "maximized" if maximized else "normal"
        webview.settings["OPEN_EXTERNAL_LINKS_IN_BROWSER"] = False  # new-window requests hit the guard
        self.window = webview.create_window(
            f"{APP_NAME} (preview)" if self.preview else APP_NAME,
            url=self.server.page_url(),
            js_api=self.api,
            width=width,
            height=height,
            maximized=maximized,
            min_size=(640, 420),
            text_select=True,
            zoomable=False,
            background_color=background_color(self.settings.theme, system_prefers_dark()),
        )
        self.window.events.shown += self._on_shown
        self.window.events.closing += self._on_closing
        self.window.events.resized += self._on_resized
        self.window.events.maximized += self._on_maximized
        self.window.events.minimized += self._on_minimized
        self.window.events.restored += self._on_restored
        icon = assets_dir() / "icon.ico"
        try:
            webview.start(
                gui="edgechromium",
                debug=debug,
                private_mode=False,
                storage_path=str(local_dir() / "webview"),
                icon=str(icon) if icon.is_file() else None,
            )
        finally:
            self._shutdown()
            self.server.stop()


def run_app(args: argparse.Namespace) -> int:
    preview = bool(getattr(args, "preview", False))
    guard = windows_single_instance(mutex_name(preview))
    if not guard.acquire():
        print(f"{APP_NAME} is already running.", file=sys.stderr)
        _message_box(0, f"{APP_NAME} is already running.", APP_NAME, _MB_OK | _MB_ICONINFO | _MB_TASKMODAL)
        return 0
    try:
        settings = Settings.load()
        progress = ProgressStore()
        if args.reset_progress:
            try:
                progress.reset("all")
                print("Progress was reset (a safety copy was kept).", file=sys.stderr)
            except ProgressError as e:
                print(f"Progress was not reset: {e}", file=sys.stderr)
        root = Path(settings.workspace_dir) if settings.workspace_dir else workspace_default()
        workspace = Workspace(root)
        try:
            workspace.ensure()
        except WorkspaceError as e:
            print(f"Workspace not ready: {e}", file=sys.stderr)  # the bridge reports errors per call
        AbcApp(settings, progress, workspace, preview).run(debug=args.debug)
        return 0
    finally:
        guard.release()

