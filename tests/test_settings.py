import json
import os
import tempfile
import unittest
from unittest import mock

from music_abc.settings import SCHEMA_VERSION, Settings


class SettingsTests(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self._tmp.cleanup)
        patcher = mock.patch.dict(os.environ, {"APPDATA": self._tmp.name, "LOCALAPPDATA": self._tmp.name})
        patcher.start()
        self.addCleanup(patcher.stop)

    def write_file(self, text: str) -> None:
        Settings.file().write_text(text, encoding="utf-8")

    def test_defaults_when_no_file(self):
        self.assertEqual(Settings.load(), Settings())

    def test_file_lives_under_appdata(self):
        self.assertTrue(str(Settings.file()).startswith(self._tmp.name))
        self.assertIn("MusicABC", str(Settings.file()))

    def test_save_and_load_round_trip(self):
        s = Settings()
        s.apply({"theme": "dark", "zoom": 1.5, "tempo": 120, "instrument": 40, "loop": True,
                 "chords_on": False, "reduced_motion": "on", "tap_offset_ms": -40,
                 "workspace_dir": "D:\\Tunes", "cursor_type": "dot", "editor_width": 500})
        s.set_window(900, 700, True)
        s.save()
        t = Settings.load()
        self.assertEqual(t, s)
        self.assertEqual((t.theme, t.zoom, t.tempo, t.instrument, t.loop), ("dark", 1.5, 120, 40, True))
        self.assertEqual(t.window, {"width": 900, "height": 700, "maximized": True})
        self.assertEqual(t.schema_version, SCHEMA_VERSION)

    def test_save_reports_success_and_failure(self):
        self.assertTrue(Settings().save())
        with mock.patch("music_abc.settings.replace_with_retry", side_effect=PermissionError(13, "x")):
            self.assertFalse(Settings().save())

    def test_save_leaves_no_temp_file(self):
        Settings().save()
        self.assertEqual([p.name for p in Settings.file().parent.iterdir()], ["settings.json"])

    def test_invalid_values_rejected_per_field(self):
        bad = {
            "theme": "neon", "cursor_type": "laser", "reduced_motion": "maybe", "loop": 1,
            "chords_on": "yes", "zoom": "big", "tempo": None, "instrument": 1.5,
            "editor_width": True, "tap_offset_ms": "5", "workspace_dir": 5,
        }
        for key, value in bad.items():
            with self.subTest(key=key):
                t = Settings()
                t.apply({key: value})
                self.assertEqual(t, Settings())
        s = Settings()
        s.apply(bad)
        self.assertEqual(s, Settings())

    def test_non_finite_numbers_rejected(self):
        for key in ("instrument", "zoom", "tempo", "editor_width", "tap_offset_ms"):
            for lit in ("NaN", "Infinity", "-Infinity"):
                with self.subTest(key=key, lit=lit):
                    s = Settings()
                    s.apply(json.loads('{"%s": %s}' % (key, lit)))
                    self.assertEqual(s, Settings())
                    self.write_file('{"%s": %s, "theme": "dark"}' % (key, lit))
                    t = Settings.load()
                    self.assertEqual(getattr(t, key), getattr(Settings(), key))
                    self.assertEqual(t.theme, "dark")

    def test_load_survives_apply_exceptions(self):
        self.write_file('{"theme": "dark"}')
        with mock.patch.object(Settings, "apply", side_effect=OverflowError):
            self.assertEqual(Settings.load(), Settings())

    def test_workspace_dir_rejects_network_and_urls(self):
        for bad in ("\\\\server\\share", "//server/share", "https://x/y", "a\0b", "x" * 2000):
            with self.subTest(bad=bad[:20]):
                s = Settings()
                s.apply({"workspace_dir": bad})
                self.assertEqual(s.workspace_dir, "")
        s = Settings()
        s.apply({"workspace_dir": "C:\\Users\\me\\Tunes"})
        self.assertEqual(s.workspace_dir, "C:\\Users\\me\\Tunes")
        s.apply({"workspace_dir": ""})
        self.assertEqual(s.workspace_dir, "")

    def test_apply_clamps_numbers(self):
        s = Settings()
        s.apply({"zoom": 99, "tempo": 5000, "editor_width": 5, "instrument": 500, "tap_offset_ms": 9999})
        self.assertEqual((s.zoom, s.tempo, s.editor_width, s.instrument, s.tap_offset_ms),
                         (1.5, 300, 200, 127, 500))
        s.apply({"zoom": 0, "tempo": -3, "editor_width": 99999, "instrument": -50, "tap_offset_ms": -9999})
        self.assertEqual((s.zoom, s.tempo, s.editor_width, s.instrument, s.tap_offset_ms),
                         (0.8, 25, 2000, -1, -500))

    def test_apply_ignores_unknown_keys_and_window(self):
        s = Settings()
        s.apply({"bogus": 1, "notation_color": "#ffffff", "recent": ["a"], "window": {"width": 500},
                 "schema_version": 99, "read_only": True})
        self.assertEqual(s, Settings())
        self.assertFalse(s.read_only)

    def test_unknown_keys_in_file_ignored_and_dropped_on_save(self):
        self.write_file(json.dumps({"schema_version": 1, "theme": "light", "mystery": 7}))
        s = Settings.load()
        self.assertEqual(s.theme, "light")
        s.save()
        self.assertNotIn("mystery", json.loads(Settings.file().read_text(encoding="utf-8")))

    def test_newer_schema_is_read_only(self):
        original = json.dumps({"schema_version": SCHEMA_VERSION + 1, "theme": "dark", "future": [1]})
        self.write_file(original)
        s = Settings.load()
        self.assertTrue(s.read_only)
        self.assertEqual(s.theme, "dark")
        s.apply({"theme": "light"})
        self.assertFalse(s.save())  # skipped, reported
        self.assertEqual(Settings.file().read_text(encoding="utf-8"), original)
        self.assertNotIn("read_only", s.to_json())

    def test_garbage_files_give_defaults(self):
        for text in ("", "not json", "[1, 2, 3]", "null", '"str"', "{"):
            with self.subTest(text=text):
                self.write_file(text)
                self.assertEqual(Settings.load(), Settings())

    def test_invalid_bytes_give_defaults(self):
        Settings.file().write_bytes(b"\xff\xfe\x00garbage\x80")
        self.assertEqual(Settings.load(), Settings())

    def test_loaded_values_are_validated(self):
        self.write_file(json.dumps({
            "theme": "dark", "zoom": 50, "tempo": "fast",
            "window": {"width": 50, "height": 800, "maximized": 1},
        }))
        s = Settings.load()
        self.assertEqual(s.theme, "dark")
        self.assertEqual(s.zoom, 1.5)
        self.assertEqual(s.tempo, 100)
        self.assertEqual(s.window, {"width": 1280, "height": 800, "maximized": False})

    def test_bad_window_shape_gives_defaults(self):
        for win in (None, 5, "x", [1], {"width": "9"}):
            with self.subTest(win=win):
                self.write_file(json.dumps({"window": win}))
                self.assertEqual(Settings.load().window, {"width": 1280, "height": 860, "maximized": False})

    def test_window_defaults_not_shared_between_instances(self):
        a, b = Settings(), Settings()
        a.set_window(500, 500, True)
        self.assertEqual(b.window["width"], 1280)

    def test_ui_dict_hides_window_geometry(self):
        ui = Settings().ui_dict()
        self.assertNotIn("window", ui)
        self.assertNotIn("schema_version", ui)
        self.assertNotIn("read_only", ui)
        self.assertIn("theme", ui)
        json.dumps(ui)  # JSON-able for the bridge


if __name__ == "__main__":
    unittest.main()
