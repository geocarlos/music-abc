import re
import subprocess
import sys
import unittest
from pathlib import Path
from types import SimpleNamespace

from music_abc import appcore
from music_abc.appcore import (ERROR_ALREADY_EXISTS, Debouncer, SingleInstance, background_color,
                               close_decision, is_app_url, make_navigation_guard, parse_args)

SRC = Path(appcore.__file__).resolve().parent
ORIGIN = "http://127.0.0.1:5000"


class FakeTimer:
    instances: list = []

    def __init__(self, delay, fn):
        self.delay, self.fn, self.cancelled, self.started, self.daemon = delay, fn, False, False, False
        FakeTimer.instances.append(self)

    def start(self):
        self.started = True

    def cancel(self):
        self.cancelled = True

    def fire(self):
        if not self.cancelled:
            self.fn()


class ParseArgsTests(unittest.TestCase):
    def test_defaults(self):
        a = parse_args([])
        self.assertFalse(a.debug)
        self.assertFalse(a.reset_progress)
        self.assertFalse(a.preview)

    def test_preview_flag(self):
        self.assertTrue(parse_args(["--preview"]).preview)

    def test_flags(self):
        a = parse_args(["--debug", "--reset-progress"])
        self.assertTrue(a.debug and a.reset_progress)

    def test_no_file_argument(self):
        with self.assertRaises(SystemExit):
            parse_args(["tune.abc"])

    def test_unknown_flag_rejected(self):
        with self.assertRaises(SystemExit):
            parse_args(["--nope"])


class DebouncerTests(unittest.TestCase):
    def setUp(self):
        FakeTimer.instances = []
        self.calls = 0

    def _fn(self):
        self.calls += 1

    def test_only_last_call_fires(self):
        d = Debouncer(1.0, self._fn, FakeTimer)
        d.call()
        d.call()
        d.call()
        self.assertEqual(len(FakeTimer.instances), 3)
        self.assertEqual([t.cancelled for t in FakeTimer.instances], [True, True, False])
        self.assertTrue(all(t.started and t.daemon and t.delay == 1.0 for t in FakeTimer.instances))
        for t in FakeTimer.instances:
            t.fire()
        self.assertEqual(self.calls, 1)

    def test_cancel(self):
        d = Debouncer(1.0, self._fn, FakeTimer)
        d.call()
        d.cancel()
        FakeTimer.instances[0].fire()
        self.assertEqual(self.calls, 0)
        d.flush()
        self.assertEqual(self.calls, 0)

    def test_flush_runs_pending_once(self):
        d = Debouncer(1.0, self._fn, FakeTimer)
        d.call()
        d.flush()
        d.flush()
        self.assertEqual(self.calls, 1)
        FakeTimer.instances[0].fire()
        self.assertEqual(self.calls, 1)


class SingleInstanceTests(unittest.TestCase):
    def _make(self, handle, error):
        closed = []
        names = []

        def create(name):
            names.append(name)
            return handle

        guard = SingleInstance("N", create, lambda: error, closed.append)
        return guard, closed, names

    def test_first_instance_holds_mutex(self):
        guard, closed, names = self._make(42, 0)
        self.assertTrue(guard.acquire())
        self.assertEqual(names, ["N"])
        self.assertEqual(closed, [])
        guard.release()
        self.assertEqual(closed, [42])
        guard.release()
        self.assertEqual(closed, [42])

    def test_second_instance_detected_and_handle_closed(self):
        guard, closed, _ = self._make(42, ERROR_ALREADY_EXISTS)
        self.assertFalse(guard.acquire())
        self.assertEqual(closed, [42])

    def test_creation_failure_does_not_block_startup(self):
        guard, closed, _ = self._make(None, 5)
        self.assertTrue(guard.acquire())
        self.assertEqual(closed, [])

    def test_mutex_name_is_a_session_local_named_mutex(self):
        self.assertTrue(appcore.MUTEX_NAME.startswith("Local\\"))

    def test_preview_has_its_own_mutex(self):
        self.assertEqual(appcore.mutex_name(False), appcore.MUTEX_NAME)
        self.assertEqual(appcore.mutex_name(True), appcore.PREVIEW_MUTEX_NAME)
        self.assertNotEqual(appcore.MUTEX_NAME, appcore.PREVIEW_MUTEX_NAME)
        self.assertTrue(appcore.PREVIEW_MUTEX_NAME.startswith("Local\\"))


class NavigationGuardTests(unittest.TestCase):
    def test_app_origin_allowed(self):
        for url in (ORIGIN + "/tok/", ORIGIN + "/tok/#/lesson/m1-l1", ORIGIN + "/tok/app.js?x=1"):
            self.assertTrue(is_app_url(url, ORIGIN), url)

    def test_everything_else_refused(self):
        for url in ("https://example.com/", "http://127.0.0.1:5001/tok/", "http://localhost:5000/tok/",
                    "https://127.0.0.1:5000/tok/", "file:///C:/Windows/win.ini", "about:blank",
                    "data:text/html,hi", "javascript:alert(1)", "http://127.0.0.1:5000@evil.com/",
                    "http://user:pw@127.0.0.1:5000/", "http://127.0.0.1:5000.evil.com/",
                    "http://127.0.0.1/", "", "http://[::1", None, 5):
            self.assertFalse(is_app_url(url, ORIGIN), repr(url))

    def test_guard_sets_cancel(self):
        guard = make_navigation_guard(ORIGIN)
        ok = SimpleNamespace(Uri=ORIGIN + "/tok/", Cancel=False)
        bad = SimpleNamespace(Uri="https://example.com/", Cancel=False)
        guard(None, ok)
        guard(None, bad)
        self.assertFalse(ok.Cancel)
        self.assertTrue(bad.Cancel)

    def test_guard_cancels_when_uri_unreadable(self):
        class Broken:
            Cancel = False

            @property
            def Uri(self):
                raise RuntimeError("boom")

        args = Broken()
        make_navigation_guard(ORIGIN)(None, args)
        self.assertTrue(args.Cancel)


class SmallHelperTests(unittest.TestCase):
    def test_background_color(self):
        self.assertEqual(background_color("dark", False), appcore.DARK_BACKGROUND)
        self.assertEqual(background_color("light", True), appcore.LIGHT_BACKGROUND)
        self.assertEqual(background_color("auto", True), appcore.DARK_BACKGROUND)
        self.assertEqual(background_color("auto", False), appcore.LIGHT_BACKGROUND)

    def test_close_decision(self):
        def never():
            raise AssertionError("must not ask when clean")

        self.assertIsNone(close_decision(False, never))
        self.assertIsNone(close_decision(True, lambda: True))
        self.assertIs(close_decision(True, lambda: False), False)


class AppSourceTests(unittest.TestCase):
    def setUp(self):
        self.app = (SRC / "app.py").read_text(encoding="utf-8")

    def test_unsaved_flag_is_wired_to_the_bridge(self):
        self.assertIn("on_unsaved=self._set_unsaved", self.app)
        self.assertIn("self.unsaved = bool(dirty)", self.app)

    def test_no_file_drop_code(self):
        self.assertNotIn("_on_drop", self.app)
        self.assertNotIn("drop", self.app.lower())
        self.assertNotIn("DOMEventHandler", self.app)

    def test_webview_only_imported_by_app(self):
        pattern = re.compile(r"^\s*(import webview|from webview)", re.M)
        for path in SRC.glob("*.py"):
            found = bool(pattern.search(path.read_text(encoding="utf-8")))
            self.assertEqual(found, path.name == "app.py", path.name)

    def test_app_imported_lazily_from_main(self):
        init = (SRC / "__init__.py").read_text(encoding="utf-8")
        self.assertNotRegex(init, r"(?m)^(from \.app|import music_abc\.app|from \. import app)")
        self.assertRegex(init, r"(?m)^    from \.app import")

    def test_closing_flushes_and_closes_api(self):
        self.assertIn("self.settings.save()", self.app)
        self.assertIn("self.api._close()", self.app)

    def test_no_lock_file_for_single_instance(self):
        self.assertIn("windows_single_instance", self.app)


class NoGuiImportTests(unittest.TestCase):
    def test_importing_package_and_core_does_not_load_webview(self):
        code = ("import sys, music_abc, music_abc.appcore, music_abc.api; "
                "sys.exit(1 if any(m == 'webview' or m.startswith('webview.') or m == 'music_abc.app' "
                "for m in sys.modules) else 0)")
        self.assertEqual(subprocess.run([sys.executable, "-c", code]).returncode, 0)


if __name__ == "__main__":
    unittest.main()
