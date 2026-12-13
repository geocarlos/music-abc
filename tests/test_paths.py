import os
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from music_abc import paths


class PathsTests(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self._tmp.cleanup)
        self.tmp = Path(self._tmp.name)

    def env(self, **kw):
        p = mock.patch.dict(os.environ, kw)
        p.start()
        self.addCleanup(p.stop)

    def test_config_and_local_dirs_use_env(self):
        self.env(APPDATA=str(self.tmp / "roam"), LOCALAPPDATA=str(self.tmp / "local"))
        self.assertEqual(paths.config_dir(), self.tmp / "roam" / "MusicABC")
        self.assertEqual(paths.local_dir(), self.tmp / "local" / "MusicABC")
        self.assertTrue(paths.config_dir().is_dir())

    def test_preview_profile_uses_separate_folders(self):
        self.env(APPDATA=str(self.tmp / "roam"), LOCALAPPDATA=str(self.tmp / "local"))
        lookup = lambda: self.tmp / "docs"
        normal = (paths.config_dir(), paths.local_dir(), paths.workspace_default(lookup))
        self.addCleanup(paths.set_preview, False)
        paths.set_preview(True)
        self.assertTrue(paths.is_preview())
        preview = (paths.config_dir(), paths.local_dir(), paths.workspace_default(lookup))
        for n, p in zip(normal, preview):
            self.assertNotEqual(n, p)
            self.assertIn("preview", p.name.lower())
        paths.set_preview(False)
        self.assertEqual((paths.config_dir(), paths.local_dir(), paths.workspace_default(lookup)), normal)

    def test_main_turns_preview_on_before_the_app_starts(self):
        # run_app builds Settings, progress and the window, all of which resolve paths: preview must be on by then.
        import sys
        import types

        import music_abc

        (self.tmp / "assets" / "content").mkdir(parents=True)
        (self.tmp / "assets" / "content" / "manifest.json").write_text("{}", encoding="utf-8")
        seen = []
        fake_app = types.ModuleType("music_abc.app")
        fake_app.run_app = lambda args: seen.append((paths.is_preview(), args.preview)) or 0
        self.addCleanup(paths.set_preview, False)
        with mock.patch.dict(sys.modules, {"music_abc.app": fake_app}), \
                mock.patch.object(paths, "assets_dir", lambda: self.tmp / "assets"):
            self.assertEqual(music_abc.main(["--preview"]), 0)
            paths.set_preview(False)
            self.assertEqual(music_abc.main([]), 0)
        self.assertEqual(seen, [(True, True), (False, False)])

    def test_assets_dir_in_source_tree(self):
        self.assertTrue((paths.assets_dir() / "instruments.json").is_file())

    def test_assets_dir_frozen_uses_meipass(self):
        with mock.patch.object(paths.sys, "frozen", True, create=True), \
                mock.patch.object(paths.sys, "_MEIPASS", str(self.tmp), create=True):
            self.assertEqual(paths.assets_dir(), self.tmp / "music_abc" / "assets")

    def test_soundbank_default_and_env_override(self):
        self.env(MUSICABC_SOUNDBANK="")
        self.assertEqual(paths.soundbank_dir(), paths.assets_dir() / "soundbank")
        self.env(MUSICABC_SOUNDBANK=str(self.tmp))
        self.assertEqual(paths.soundbank_dir(), self.tmp)

    def test_soundbank_rejects_urls_and_network_paths(self):
        for bad in ("https://example.com/sf", "http://x/y", "file://host/share",
                    "\\\\server\\share\\sf", "//server/share/sf"):
            with self.subTest(bad=bad):
                self.env(MUSICABC_SOUNDBANK=bad)
                self.assertEqual(paths.soundbank_dir(), paths.assets_dir() / "soundbank")

    def test_known_folder_is_used(self):
        docs = self.tmp / "OneDrive" / "Documents"
        self.assertEqual(paths.documents_dir(lambda: docs), docs)
        self.assertEqual(paths.workspace_default(lambda: docs), docs / "Music ABC")

    def test_known_folder_fallback(self):
        expected = Path.home() / "Documents"
        self.assertEqual(paths.documents_dir(lambda: None), expected)
        self.assertEqual(paths.workspace_default(lambda: None), expected / "Music ABC")

        def boom():
            raise OSError("no shell")

        self.assertEqual(paths.documents_dir(boom), expected)

    def test_real_lookup_does_not_crash(self):
        found = paths._windows_documents_folder()
        self.assertTrue(found is None or isinstance(found, Path))

    def test_is_abc(self):
        self.assertTrue(paths.is_abc(Path("a.abc")))
        self.assertTrue(paths.is_abc(Path("A.ABC")))
        self.assertFalse(paths.is_abc(Path("a.txt")))
        self.assertFalse(paths.is_abc(Path("abc")))


if __name__ == "__main__":
    unittest.main()
