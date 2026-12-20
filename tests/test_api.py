import json
import logging.handlers
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from music_abc import api as api_mod
from music_abc.ai import AiService
from music_abc.api import Api, Dialogs
from music_abc.fileio import MAX_BYTES
from music_abc.progress import ProgressStore
from music_abc.settings import Settings
from music_abc.workspace import Workspace

TUNE = "X:1\nT:Test\nM:4/4\nL:1/4\nK:C\nCDEF|\n"
CAFE = "X:1\nT:Caf\u00e9\nK:C\nC|\n"

# The bridge contract shared with the JS mock (tests/js/bridge-mock.test.js reads the same file).
FIXTURE = Path(__file__).parent / "js" / "fixtures" / "api-methods.json"
DOCUMENTED = set(json.loads(FIXTURE.read_text(encoding="utf-8")))


class Fake:
    def __init__(self):
        self.open = None
        self.save = None
        self.folder = None
        self.revealed = []

    def dialogs(self) -> Dialogs:
        return Dialogs(open_file=lambda: self.open, save_file=lambda name: self.save,
                       choose_folder=lambda: self.folder)


class ApiTestBase(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self._tmp.cleanup)
        self.base = Path(self._tmp.name)
        self.fake = Fake()
        self.settings = Settings()
        self.settings.save = mock.Mock(return_value=True)  # never touch the real config dir
        self.progress = ProgressStore(self.base / "progress.json")
        self.ws = Workspace(self.base / "ws")
        self.ws.ensure()
        self.api = Api(self.settings, self.progress, self.ws, self.fake.dialogs(),
                       reveal=self.fake.revealed.append, log_dir=self.base / "logs",
                       assets_dir=self.base / "assets", soundbank_dir=self.base / "sb", ai=self.make_ai())
        self.addCleanup(self.api._close)

    def make_ai(self, env=None):
        """Never the real environment, key file or network."""
        self.ai_calls = []
        outer = self

        class Messages:
            def create(self, **kw):
                outer.ai_calls.append(kw)
                from types import SimpleNamespace as N
                return N(content=[N(type="text", text="X:1\nK:C\nC|\n")], stop_reason="end_turn",
                         stop_details=None, model="m", usage=N(input_tokens=1, output_tokens=2))
        client = type("C", (), {"beta": type("B", (), {"messages": Messages()})()})()
        return AiService(key_path=self.base / "ai-key.bin", client_factory=lambda key: client,
                         env={"ANTHROPIC_API_KEY": "k"} if env is None else env)


class SandboxDirtyTests(ApiTestBase):
    def test_reports_flag_to_the_app_callback(self):
        seen = []
        api = Api(self.settings, self.progress, self.ws, self.fake.dialogs(), on_unsaved=seen.append)
        self.addCleanup(api._close)
        self.assertEqual(api.set_unsaved(True), {"ok": True})
        self.assertEqual(api.set_unsaved(False), {"ok": True})
        self.assertEqual(seen, [True, False])

    def test_rejects_non_bool_and_works_without_callback(self):
        for bad in (1, "yes", None, []):
            self.assertFalse(self.api.set_unsaved(bad)["ok"])
        self.assertTrue(self.api.set_unsaved(True)["ok"])

    def test_overlong_tune_id_is_refused(self):
        self.assertFalse(self.api.tune_read("tunes/" + "a" * 400 + ".abc")["ok"])


class SurfaceTests(ApiTestBase):
    def test_public_names_equal_documented_list(self):
        public = {n for n in dir(Api) if not n.startswith("_")}
        self.assertEqual(public, DOCUMENTED)

    def test_no_webview_import(self):
        code = "import sys, music_abc.api; assert 'webview' not in sys.modules"
        r = subprocess.run([sys.executable, "-c", code], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr)

    def test_every_method_rejects_wrong_types(self):
        calls = [
            ("progress_update", (5, {})), ("progress_update", ("record_step", "x")),
            ("progress_reset", (5,)), ("tune_read", (5,)), ("tune_read", (None,)),
            ("tune_save", (5, "x", "")), ("tune_save", (None, 5, "")), ("tune_save", (None, "x", 5)),
            ("tune_delete", ([],)), ("book_read", (5,)), ("book_save", (5, "x")),
            ("book_save", ("books/a.abc", 5)), ("book_append", (5, "x")),
            ("book_append", ("books/My Tune Book.abc", 5)), ("book_create", (5,)),
            ("book_backup", (5,)), ("book_backup", (None,)), ("book_delete", (5,)),
            ("export_dialog", (5, "n")), ("export_dialog", ("t", 5)),
            ("settings_update", ("x",)), ("settings_update", ([],)), ("reveal", (5,)),
            ("log_client_error", (5,)), ("log_client_error", (None,)),
            ("video_source", (3,)), ("video_source", (None,)), ("video_source", ("",)), ("video_source", ("../m3",)),
        ]
        for name, args in calls:
            with self.subTest(name=name, args=args):
                r = getattr(self.api, name)(*args)
                self.assertFalse(r["ok"])
                self.assertIsInstance(r["error"], str)

    def test_folder_separation(self):
        self.ws.save("books/b.abc", TUNE)
        self.ws.save("tunes/t.abc", TUNE)
        for call in (lambda: self.api.tune_read("books/b.abc"), lambda: self.api.tune_delete("books/b.abc"),
                     lambda: self.api.tune_save("books/b.abc", TUNE),
                     lambda: self.api.book_read("tunes/t.abc"), lambda: self.api.book_save("tunes/t.abc", TUNE),
                     lambda: self.api.book_append("tunes/t.abc", TUNE),
                     lambda: self.api.book_backup("tunes/t.abc"),
                     lambda: self.api.book_delete("tunes/t.abc")):
            self.assertFalse(call()["ok"])
        self.assertTrue(self.api.tune_read("tunes/t.abc")["ok"])
        self.assertTrue(self.api.book_read("books/b.abc")["ok"])

    def test_no_absolute_or_escaping_paths(self):
        outside = self.base / "secret.abc"
        outside.write_text(TUNE)
        for bad in (str(outside), "../secret.abc", "tunes/../../secret.abc", "tunes\\..\\x.abc",
                    "/tunes/a.abc", "C:/x.abc", "tunes/sub/a.abc"):
            for name in ("tune_read", "book_read", "tune_delete", "reveal"):
                r = getattr(self.api, name)(bad)
                self.assertFalse(r["ok"], (name, bad))
            self.assertFalse(self.api.tune_save(bad, TUNE)["ok"])
        self.assertEqual(self.fake.revealed, [])

    def test_errors_contain_no_absolute_path(self):
        r = self.api.tune_read("tunes/missing.abc")
        self.assertFalse(r["ok"])
        self.assertNotIn(str(self.base), r["error"])
        self.ws.save("tunes/x.abc", TUNE)
        with mock.patch.object(Workspace, "read", side_effect=PermissionError(13, "Denied", str(self.base))):
            r = self.api.tune_read("tunes/x.abc")
        self.assertEqual(r, {"ok": False, "error": "Denied"})

    def test_unexpected_exception_is_contained(self):
        with mock.patch.object(Workspace, "list", side_effect=RuntimeError("boom " + str(self.base))):
            r = self.api.workspace_list()
        self.assertFalse(r["ok"])
        self.assertNotIn(str(self.base), r["error"])


class StateAndProgressTests(ApiTestBase):
    def test_get_state(self):
        (self.base / "assets" / "content").mkdir(parents=True)
        (self.base / "assets" / "content" / "manifest.json").write_text("{}")
        self.ws.save(None, TUNE, "Alpha")
        r = self.api.get_state()
        self.assertTrue(r["ok"])
        self.assertEqual([t["id"] for t in r["workspace"]["tunes"]], ["tunes/Alpha.abc"])
        self.assertEqual([b["id"] for b in r["workspace"]["books"]], ["books/My Tune Book.abc"])
        self.assertFalse(r["offline_sound"])
        self.assertEqual(len(r["content_hash"]), 64)
        self.assertEqual(r["platform"], "desktop")
        self.assertIn("theme", r["settings"])
        self.assertIn("lessons", r["progress"])
        json.dumps(r)

    def test_get_state_preview_flag(self):
        self.assertIs(self.api.get_state()["preview"], False)
        preview = Api(self.settings, self.progress, self.ws, self.fake.dialogs(), log_dir=self.base / "logs",
                      assets_dir=self.base / "assets", soundbank_dir=self.base / "sb", ai=self.make_ai(),
                      preview=True)
        self.addCleanup(preview._close)
        self.assertIs(preview.get_state()["preview"], True)

    def test_get_state_without_manifest(self):
        self.assertIsNone(self.api.get_state()["content_hash"])

    def test_progress_update_reset_dismiss(self):
        r = self.api.progress_update("set_lesson_status", {"lesson": "m1-l1", "status": "in_progress"})
        self.assertTrue(r["ok"], r)
        self.assertEqual(r["progress"]["lessons"]["m1-l1"]["status"], "in_progress")
        self.assertFalse(self.api.progress_update("nope", {})["ok"])
        self.assertFalse(self.api.progress_update("record_step", {"junk": 1})["ok"])
        self.assertFalse(self.api.progress_reset("bogus")["ok"])
        self.assertTrue(self.api.progress_reset("m1-l1")["ok"])
        self.progress.notice = "hello"
        self.assertEqual(self.api.progress_dismiss_notice()["progress"]["notice"], "")

    def test_progress_read_only_error_shape(self):
        self.progress.read_only = True
        r = self.api.progress_update("set_lesson_status", {"lesson": "m1-l1", "status": "completed"})
        self.assertFalse(r["ok"])


class WorkspaceTests(ApiTestBase):
    def test_tune_round_trip(self):
        r = self.api.tune_save(None, TUNE, "My Song")
        self.assertEqual(r, {"ok": True, "id": "tunes/My Song.abc"})
        self.assertEqual(self.api.tune_read(r["id"])["text"], TUNE)
        self.assertTrue(self.api.tune_save(r["id"], TUNE + "\n")["ok"])
        listed = self.api.workspace_list()["items"]
        self.assertEqual({i["kind"] for i in listed}, {"tune", "book"})
        self.assertTrue(self.api.tune_delete(r["id"])["ok"])
        self.assertFalse(self.api.tune_read(r["id"])["ok"])

    def test_book_flow(self):
        bid = self.api.book_create("Practice")["id"]
        self.assertEqual(bid, "books/Practice.abc")
        r = self.api.book_append(bid, "T:One\nK:C\nC|\n")
        self.assertEqual(r["x"], 1)
        self.assertEqual(self.api.book_append(bid, "T:Two\nK:C\nD|\n")["x"], 2)
        self.assertEqual([b["id"] for b in self.api.book_list()["items"]],
                         ["books/My Tune Book.abc", "books/Practice.abc"])
        self.assertTrue(self.api.book_save(bid, TUNE)["ok"])
        self.assertEqual(self.api.book_read(bid)["text"], TUNE)

    def test_book_backup(self):
        bid = self.api.book_create("Practice")["id"]
        self.api.book_save(bid, TUNE)
        r = self.api.book_backup(bid)
        self.assertTrue(r["ok"])
        self.assertRegex(r["backup"], r"^Practice\.\d{8}-\d{6}\.abc\.bak$")
        self.assertNotIn("/", r["backup"])
        copy = self.base / "ws" / "books" / r["backup"]
        self.assertEqual(copy.read_text(encoding="utf-8"), TUNE)
        self.assertEqual([b["id"] for b in self.api.book_list()["items"]],
                         ["books/My Tune Book.abc", "books/Practice.abc"])

    def test_book_delete_moves_a_book_to_the_trash(self):
        bid = self.api.book_create("Gone")["id"]
        self.assertEqual(self.api.book_delete(bid), {"ok": True})
        self.assertNotIn(bid, [b["id"] for b in self.api.book_list()["items"]])
        self.assertTrue(list((self.base / "ws" / ".trash").iterdir()))
        self.assertFalse(self.api.book_delete(bid)["ok"])

    def test_book_backup_errors_contain_no_path(self):
        for bad in ("books/missing.abc", "books/" + "a" * 400 + ".abc", "tunes/x.abc", "../x"):
            r = self.api.book_backup(bad)
            self.assertFalse(r["ok"], bad)
            self.assertNotIn(str(self.base), r["error"])
        bid = self.api.book_create("P")["id"]
        with mock.patch.object(Workspace, "book_backup", side_effect=PermissionError(13, "Denied", str(self.base))):
            self.assertEqual(self.api.book_backup(bid), {"ok": False, "error": "Denied"})

    def test_reveal_valid_id_only(self):
        self.ws.save(None, TUNE, "A")
        self.assertTrue(self.api.reveal("tunes/A.abc")["ok"])
        self.assertEqual(self.fake.revealed, [str(self.ws.path_of("tunes/A.abc"))])
        self.assertFalse(self.api.reveal("tunes/none.abc")["ok"])
        self.assertEqual(len(self.fake.revealed), 1)

    def test_reveal_without_callable(self):
        self.api._reveal = None
        self.ws.save(None, TUNE, "A")
        self.assertFalse(self.api.reveal("tunes/A.abc")["ok"])


class DialogTests(ApiTestBase):
    def test_import_utf8_and_latin1(self):
        u = self.base / "u.abc"
        u.write_bytes(CAFE.encode("utf-8"))
        self.fake.open = str(u)
        r = self.api.import_dialog()
        self.assertTrue(r["ok"])
        self.assertEqual((r["name"], r["text"]), ("u", CAFE))
        self.assertNotIn(str(self.base), json.dumps(r))
        latin = self.base / "l.abc"
        latin.write_bytes(CAFE.encode("latin-1"))
        self.fake.open = str(latin)
        r = self.api.import_dialog()
        self.assertTrue(r["ok"])
        self.assertEqual(r["text"], CAFE)
        self.assertTrue(r["warning"])

    def test_import_cancel_and_oversize_and_missing(self):
        self.fake.open = None
        self.assertFalse(self.api.import_dialog()["ok"])
        big = self.base / "big.abc"
        with open(big, "wb") as f:
            f.truncate(MAX_BYTES + 1)
        self.fake.open = str(big)
        r = self.api.import_dialog()
        self.assertFalse(r["ok"])
        self.assertNotIn(str(self.base), r["error"])
        self.fake.open = str(self.base / "missing.abc")
        r = self.api.import_dialog()
        self.assertFalse(r["ok"])
        self.assertNotIn(str(self.base), r["error"])
        self.fake.open = 5
        self.assertFalse(self.api.import_dialog()["ok"])

    def test_export(self):
        out = self.base / "out.abc"
        self.fake.save = str(out)
        r = self.api.export_dialog(TUNE, "Song")
        self.assertEqual(r, {"ok": True, "name": "out.abc"})
        self.assertEqual(out.read_text(encoding="utf-8"), TUNE)
        self.fake.save = str(self.base / "noext")
        self.assertEqual(self.api.export_dialog(TUNE, "Song")["name"], "noext.abc")
        self.fake.save = None
        self.assertFalse(self.api.export_dialog(TUNE, "Song")["ok"])


class SettingsTests(ApiTestBase):
    def test_update_reports_saved_flag(self):
        r = self.api.settings_update({"theme": "dark", "zoom": 1.2})
        self.assertEqual((r["ok"], r["settings"]["theme"], r["settings_saved"]), (True, "dark", True))
        self.settings.save.return_value = False
        self.assertFalse(self.api.settings_update({"theme": "light"})["settings_saved"])

    def test_update_cannot_change_workspace_dir(self):
        self.api.settings_update({"workspace_dir": str(self.base / "elsewhere")})
        self.assertEqual(self.settings.workspace_dir, "")

    def test_choose_workspace(self):
        new = self.base / "new ws"
        new.mkdir()
        self.fake.folder = str(new)
        r = self.api.choose_workspace()
        self.assertTrue(r["ok"], r)
        self.assertEqual(self.settings.workspace_dir, str(new))
        self.settings.save.assert_called()
        self.assertTrue((new / "tunes").is_dir())
        self.assertEqual(self.api.tune_save(None, TUNE, "Z")["id"], "tunes/Z.abc")
        self.assertTrue((new / "tunes" / "Z.abc").is_file())
        self.assertEqual(r["workspace"]["tunes"], [])

    def test_choose_workspace_rejections(self):
        self.fake.folder = None
        self.assertFalse(self.api.choose_workspace()["ok"])
        self.fake.folder = str(self.base / "nope")
        self.assertFalse(self.api.choose_workspace()["ok"])
        self.assertEqual(self.settings.workspace_dir, "")
        unwritable = self.base / "ro"
        unwritable.mkdir()
        self.fake.folder = str(unwritable)
        with mock.patch.object(api_mod.tempfile, "TemporaryFile", side_effect=PermissionError(13, "x")):
            r = self.api.choose_workspace()
        self.assertFalse(r["ok"])
        self.assertEqual(self.settings.workspace_dir, "")


class LogTests(ApiTestBase):
    def test_logs_code_to_rotating_file(self):
        self.assertTrue(self.api.log_client_error("ERR_RENDER:m1-l2")["ok"])
        self.api._close()
        text = (self.base / "logs" / api_mod.LOG_FILE).read_text(encoding="utf-8")
        self.assertIn("ERR_RENDER:m1-l2", text)

    def test_free_text_and_long_codes_refused(self):
        for bad in ("my tune is CDEF with a name", "x" * 81, "", "a\nb", "caf\u00e9"):
            self.assertFalse(self.api.log_client_error(bad)["ok"], bad)
        self.assertFalse((self.base / "logs" / api_mod.LOG_FILE).exists())

    def test_handler_is_rotating(self):
        self.api.log_client_error("A")
        handler = self.api._logger.handlers[0]
        self.assertIsInstance(handler, logging.handlers.RotatingFileHandler)
        self.assertEqual(handler.maxBytes, api_mod.LOG_MAX_BYTES)



class VideoSourceTest(unittest.TestCase):
    def test_the_link_comes_from_the_injected_service_and_nothing_else_is_asked(self):
        from music_abc.video import VideoLinks
        asked = []
        body = json.dumps({"ok": True, "base": "/videos/m3/", "expires": 9,
                           "query": "Policy=a&Signature=b&Key-Pair-Id=K1", "playlist": "index.m3u8",
                           "captions": "captions.en.vtt", "chapters": "chapters.json"}).encode()
        links = VideoLinks(env={}, opener=lambda url, timeout: asked.append(url) or (200, body))
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp)
            ws = Workspace(base / "ws")
            ws.ensure()
            settings = Settings()
            settings.save = mock.Mock(return_value=True)
            api = Api(settings, ProgressStore(base / "p.json"), ws, Fake().dialogs(), video=links)
            api.get_state()
            self.assertEqual(asked, [])  # nothing at start
            out = api.video_source("m3")
        self.assertTrue(out["ok"])
        self.assertEqual(out["base"], "https://abcmusic.gratiosoft.com/videos/m3/")
        self.assertEqual(asked, ["https://abcmusic.gratiosoft.com/api/video/m3"])

if __name__ == "__main__":
    unittest.main()


class AiBridgeTests(ApiTestBase):
    def test_status_shape_has_no_key_and_no_enable_flag(self):
        st = self.api.ai_status()
        self.assertEqual(st, {"ok": True, "configured": True, "source": "env",
                              "model": "claude-opus-5-5", "consent": False, "stored_file": False})

    def test_status_unconfigured(self):
        self.api._ai = self.make_ai(env={})
        st = self.api.ai_status()
        self.assertEqual((st["configured"], st["source"]), (False, "none"))

    def test_generate_requires_consent_then_works(self):
        out = self.api.ai_generate("hello")
        self.assertEqual((out["ok"], out["kind"]), (False, "consent"))
        self.assertEqual(self.ai_calls, [])
        self.api.settings_update({"ai_consent": True})
        out = self.api.ai_generate("hello", "X:1\nK:C\nC|\n")
        self.assertTrue(out["ok"])
        self.assertEqual(len(self.ai_calls), 1)

    def test_generate_unconfigured_refuses_without_call(self):
        self.api._ai = self.make_ai(env={})
        self.settings.ai_consent = True
        out = self.api.ai_generate("hello")
        self.assertEqual((out["ok"], out["kind"]), (False, "no_key"))
        self.assertEqual(self.ai_calls, [])

    def test_generate_validation(self):
        self.settings.ai_consent = True
        for args in [(5,), ("",), ("x" * 20001,), ("ok", 7), ("ok", "x" * 200001), (None,)]:
            with self.subTest(args=args):
                self.assertFalse(self.api.ai_generate(*args)["ok"])
        self.assertEqual(self.ai_calls, [])
        self.assertTrue(self.api.ai_generate("x" * 20000, "y" * 200000)["ok"])

    def test_set_key_validation_never_echoes(self):
        for bad in ("", "a b", "x" * 600, 5, None):
            out = self.api.ai_set_key(bad)
            self.assertFalse(out["ok"])
            self.assertNotIn("xxxx", json.dumps(out))

    @unittest.skipUnless(sys.platform == "win32", "DPAPI is Windows only")
    def test_set_and_clear_key(self):
        out = self.api.ai_set_key("sk-ant-abc123")
        self.assertEqual(out, {"ok": True, "source": "settings"})
        self.assertNotIn("sk-ant-abc123", json.dumps(self.api.ai_status()))
        self.assertNotIn("sk-ant-abc123", json.dumps(self.settings.to_json()))
        self.assertEqual(self.api.ai_clear_key(), {"ok": True, "source": "env"})

    def test_cancel_ok(self):
        self.assertEqual(self.api.ai_cancel(), {"ok": True})


    def test_consent_setting_roundtrip_and_no_enabled_key(self):
        out = self.api.settings_update({"ai_consent": True, "ai_enabled": True, "ai_model": "bad model!"})
        self.assertTrue(out["settings"]["ai_consent"])
        self.assertNotIn("ai_enabled", out["settings"])
        self.assertEqual(out["settings"]["ai_model"], "claude-opus-5-5")
