"""Packaging files are checked as text (nothing is built here), plus the sound bank tool's mapping import."""

import importlib.util
import re
import sys
import tomllib
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def read(rel: str) -> str:
    return (ROOT / rel).read_text(encoding="utf-8")


def project_version() -> str:
    return tomllib.loads(read("pyproject.toml"))["project"]["version"]


class InnoScriptTests(unittest.TestCase):
    def setUp(self):
        self.iss = read("installer/MusicABC.iss")

    def test_no_registry_or_association(self):
        for needle in ("[Registry]", "ChangesAssociations", "fileassoc", "AbcHandlerIsFreeOrOurs",
                       "OpenWithProgids", "ProgId", "Software\\Classes", "SupportedTypes"):
            with self.subTest(needle=needle):
                self.assertNotIn(needle.lower(), self.iss.lower())
        self.assertNotRegex(self.iss.lower(), r"\.abc\b")

    def test_per_machine_start_menu_webview2_and_license(self):
        self.assertIn("PrivilegesRequired=admin", self.iss)
        self.assertIn("{autoprograms}", self.iss)
        self.assertIn("F3017226-FE2A-4295-8BDF-00C3A9A7E4C5", self.iss)  # WebView2 runtime client id
        self.assertIn("developer.microsoft.com/microsoft-edge/webview2", self.iss)
        self.assertIn("GeneralUser-GS-LICENSE.txt", self.iss)
        self.assertIn("THIRD-PARTY-NOTICES.md", self.iss)
        self.assertTrue((ROOT / "THIRD-PARTY-NOTICES.md").is_file())
        self.assertTrue((ROOT / "installer" / "GeneralUser-GS-LICENSE.txt").is_file())

    def test_version_comes_from_pyproject(self):
        # The script only has a fallback default; build.ps1 injects the real one with /DAppVersion.
        self.assertIn("AppVersion={#AppVersion}", self.iss)
        self.assertIn(f'#define AppVersion "{project_version()}"', self.iss)
        build = read("build.ps1")
        self.assertIn("pyproject.toml", build)
        self.assertIn("/DAppVersion=$version", build)
        info = read("installer/version_info.txt")
        self.assertIn(f"StringStruct('FileVersion', '{project_version()}')", info)
        self.assertIn(f"StringStruct('ProductVersion', '{project_version()}')", info)

    def test_own_app_id(self):
        m = re.search(r"AppId=\{\{([0-9A-F-]{36})\}", self.iss)
        self.assertIsNotNone(m)
        self.assertNotEqual(m.group(1), "9CD6ED82-16CC-4A4F-9255-5A0CF3A98E42")  # wildcat's id

    def test_uninstall_leaves_user_data(self):
        # No section may delete or run anything at uninstall; only comments mention the data folders.
        for needle in ("[uninstalldelete]", "[uninstallrun]", "[installdelete]", "documents", "appdata", "userdocs"):
            for line in self.iss.splitlines():
                if needle in line.lower():
                    self.assertTrue(line.lstrip().startswith(";"), line)


class SpecTests(unittest.TestCase):
    def setUp(self):
        self.spec = read("installer/MusicABC.spec")

    def test_collects_assets_and_webview(self):
        self.assertIn('"music_abc/assets"', self.spec)
        self.assertIn('collect_data_files("webview")', self.spec)
        for mod in ("clr", "webview.platforms.edgechromium", "webview.platforms.winforms"):
            self.assertIn(f'"{mod}"', self.spec)

    def test_collects_anthropic_for_the_lazy_import(self):
        self.assertIn('_closure("anthropic"', self.spec)
        self.assertIn("collect_all", self.spec)

    def test_names(self):
        self.assertIn('name="MusicABC"', self.spec)
        self.assertNotIn("wildcat", self.spec.lower())


class BuildScriptTests(unittest.TestCase):
    def test_no_media_stack_fallback(self):
        build = read("build.ps1")
        self.assertNotIn("media-stack", build)
        self.assertNotIn("..\\", build)
        self.assertIn("MUSICABC_SOUNDFONT", build)
        self.assertIn("acoustic_grand_piano-mp3\\C4.mp3", build)
        self.assertIn("npm ci", build)
        self.assertIn("content:build", build)
        self.assertIn("--python 3.12", build)

    def test_artifacts_are_ignored(self):
        ignore = read(".gitignore")
        for entry in ("build/", "dist/", "src/music_abc/assets/soundbank/"):
            self.assertIn(entry, ignore)


class MakeSoundbankTests(unittest.TestCase):
    def test_mapping_imports_without_heavy_dependencies(self):
        before = {m for m in ("numpy", "tinysoundfont") if m in sys.modules}
        spec = importlib.util.spec_from_file_location("make_soundbank_under_test", ROOT / "tools" / "make_soundbank.py")
        tool = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(tool)
        for mod in ("numpy", "tinysoundfont"):
            if mod not in before:
                self.assertNotIn(mod, sys.modules, f"importing the mapping must not import {mod}")
        table = tool.load_table()
        from music_abc import soundbank
        # same table as the app (a separate module object, so compare the data)
        self.assertEqual([(v.name, v.program, v.low, v.high) for v in table.BUNDLED],
                         [(v.name, v.program, v.low, v.high) for v in soundbank.BUNDLED])
        self.assertEqual(table.note_name(60), "C4")
        self.assertTrue(any(v.name == "acoustic_grand_piano" for v in table.BUNDLED))


if __name__ == "__main__":
    unittest.main()
