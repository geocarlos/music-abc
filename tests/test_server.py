import http.client
import os
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from music_abc import server, video
from music_abc.server import AppServer


class ServerTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls._tmp = tempfile.TemporaryDirectory()
        root = Path(cls._tmp.name)
        cls.assets = root / "assets"
        (cls.assets / "soundbank").mkdir(parents=True)
        (cls.assets / "abcjs").mkdir()
        (cls.assets / "content").mkdir()
        (cls.assets / "content" / "m1.json").write_text('{"a": 1}', encoding="utf-8")
        (cls.assets / "index.html").write_text("<!doctype html><title>t</title>", encoding="utf-8")
        (cls.assets / "app.js").write_text("console.log(1)", encoding="utf-8")
        (cls.assets / "logo.svg").write_text("<svg/>", encoding="utf-8")
        (cls.assets / "abcjs" / "abcjs.js").write_text("//abcjs", encoding="utf-8")
        (cls.assets / "soundbank" / "secret.txt").write_text("nope")
        (root / "outside.txt").write_text("outside")

        cls.bank = root / "bank"
        for rel, data in {
            "acoustic_grand_piano-mp3/C4.mp3": b"PIANO-C4",
            "violin-mp3/A4.mp3": b"VIOLIN-A4",
            "percussion-mp3/C2.mp3": b"DRUM-C2",
        }.items():
            f = cls.bank / rel
            f.parent.mkdir(parents=True, exist_ok=True)
            f.write_bytes(data)

        cls._patches = [
            mock.patch.dict(os.environ, {"MUSICABC_SOUNDBANK": str(cls.bank)}),
            mock.patch.object(server, "assets_dir", lambda: cls.assets),
        ]
        for p in cls._patches:
            p.start()
        cls.app = AppServer()
        cls.app.start()

    @classmethod
    def tearDownClass(cls):
        cls.app.stop()
        cls.app.httpd.server_close()
        for p in cls._patches:
            p.stop()
        cls._tmp.cleanup()

    def get(self, path: str, *, host: str | None = None, method: str = "GET"):
        conn = http.client.HTTPConnection("127.0.0.1", self.app.port, timeout=5)
        try:
            conn.putrequest(method, path, skip_host=host is not None)
            if host is not None:
                conn.putheader("Host", host)
            conn.endheaders()
            r = conn.getresponse()
            return r.status, dict(r.getheaders()), r.read()
        finally:
            conn.close()

    def url(self, rest: str = "") -> str:
        return f"{self.app.prefix}/{rest}"

    def test_uses_overridden_bank(self):
        self.assertEqual(self.app.bank, self.bank)
        self.assertTrue(self.app.has_soundbank())

    def test_page_with_csp(self):
        status, headers, body = self.get(self.url())
        self.assertEqual(status, 200)
        self.assertIn(b"<title>t</title>", body)
        self.assertIn("text/html", headers["Content-Type"])
        self.assertIn("script-src 'self'", headers["Content-Security-Policy"])
        self.assertEqual(headers["Cache-Control"], "no-store")
        self.assertEqual(headers["X-Content-Type-Options"], "nosniff")
        self.assertEqual(self.get(self.url("index.html"))[0], 200)

    def test_page_url_matches(self):
        self.assertEqual(self.app.page_url(), f"http://127.0.0.1:{self.app.port}{self.url()}")

    def test_head_has_no_body(self):
        status, headers, body = self.get(self.url(), method="HEAD")
        self.assertEqual(status, 200)
        self.assertEqual(body, b"")
        self.assertGreater(int(headers["Content-Length"]), 0)

    def test_assets_and_content_types(self):
        for path, ctype, body in (("app.js", "javascript", b"console.log(1)"),
                                  ("logo.svg", "image/svg+xml", b"<svg/>"),
                                  ("abcjs/abcjs.js", "javascript", b"//abcjs")):
            with self.subTest(path=path):
                status, headers, data = self.get(self.url(path))
                self.assertEqual(status, 200)
                self.assertIn(ctype, headers["Content-Type"])
                self.assertEqual(data, body)

    def test_content_json_and_modules(self):
        status, headers, data = self.get(self.url("content/m1.json"))
        self.assertEqual((status, data), (200, b'{"a": 1}'))
        self.assertIn("application/json", headers["Content-Type"])
        status, headers, _ = self.get(self.url("app.js"))
        self.assertIn("text/javascript", headers["Content-Type"])

    def test_only_index_carries_csp(self):
        for path in ("app.js", "logo.svg", "content/m1.json", "sf/violin-mp3/A4.mp3", "nothing"):
            with self.subTest(path=path):
                self.assertNotIn("Content-Security-Policy", self.get(self.url(path))[1])

    def test_csp_value(self):
        expected = ("default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
                    "img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self' data:; "
                    "connect-src 'self' https://abcmusic.gratiosoft.com; object-src 'none'; frame-src 'none'; "
                    "base-uri 'none'; form-action 'none'")
        self.assertEqual(server.CSP, expected)
        self.assertEqual(self.get(self.url())[1]["Content-Security-Policy"], expected)
        # The one remote host is the video site, and only for fetches (hls.js); nothing else names a host.
        self.assertIn(f"connect-src 'self' {video.SITE};", server.CSP)
        self.assertEqual(server.CSP.count("https:"), 1)
        self.assertNotIn("http:", server.CSP)
        self.assertFalse(hasattr(server, "ONLINE_SOUNDFONT"))
        self.assertFalse(hasattr(self.app, "soundfont_url"))

    def test_security_headers_on_every_kind_of_response(self):
        for path in ("", "app.js", "sf/violin-mp3/A4.mp3", "nothing.js", "sf/"):
            with self.subTest(path=path):
                _, headers, _ = self.get(self.url(path))
                self.assertEqual(headers["Cross-Origin-Resource-Policy"], "same-origin")
                self.assertEqual(headers["X-Content-Type-Options"], "nosniff")
                self.assertEqual(headers["Referrer-Policy"], "no-referrer")
        self.assertEqual(self.get("/wrong/")[1]["Cross-Origin-Resource-Policy"], "same-origin")

    def test_write_methods_are_refused(self):
        for method in ("POST", "PUT", "DELETE", "PATCH", "OPTIONS"):
            with self.subTest(method=method):
                status, headers, _ = self.get(self.url("app.js"), method=method)
                self.assertIn(status, (405, 501))
                self.assertEqual(headers.get("Cross-Origin-Resource-Policy"), "same-origin")

    def test_missing_asset_is_404(self):
        self.assertEqual(self.get(self.url("nothing.js"))[0], 404)

    def test_soundbank_dir_is_not_served_as_asset(self):
        self.assertEqual(self.get(self.url("soundbank/secret.txt"))[0], 404)
        self.assertEqual(self.get(self.url("soundbank/../soundbank/secret.txt"))[0], 404)

    def test_wrong_or_missing_token_is_404(self):
        self.assertEqual(self.get("/")[0], 404)
        self.assertEqual(self.get("/wrongtoken/app.js")[0], 404)
        self.assertEqual(self.get(self.app.prefix)[0], 404)  # no trailing slash

    def test_samples(self):
        status, headers, body = self.get(self.url("sf/violin-mp3/A4.mp3"))
        self.assertEqual((status, body), (200, b"VIOLIN-A4"))
        self.assertEqual(headers["Content-Type"], "audio/mpeg")
        self.assertIn("max-age", headers["Cache-Control"])

    def test_sample_falls_back_to_piano_when_missing(self):
        # viola maps to violin, which has no C4 in the fake bank -> the piano's C4
        status, _, body = self.get(self.url("sf/viola-mp3/C4.mp3"))
        self.assertEqual((status, body), (200, b"PIANO-C4"))

    def test_percussion_sample(self):
        self.assertEqual(self.get(self.url("sf/percussion-mp3/C2.mp3"))[2], b"DRUM-C2")
        self.assertEqual(self.get(self.url("sf/percussion-mp3/C1.mp3"))[0], 404)  # below the drum range

    def test_bad_sample_requests_are_404(self):
        for rel in ("sf/violin-mp3/Z9.mp3", "sf/kazoo-mp3/C4.mp3", "sf/violin/A4.mp3",
                    "sf/violin-mp3/A4.wav", "sf/violin-mp3/sub/A4.mp3", "sf/violin-mp3/", "sf/"):
            with self.subTest(rel=rel):
                self.assertEqual(self.get(self.url(rel))[0], 404)

    def test_path_traversal_is_refused(self):
        for rel in ("../outside.txt", "..%2Foutside.txt", "%2e%2e/outside.txt", "abcjs/../../outside.txt",
                    "..%5Coutside.txt", "sf/..%2F..%2Fbank%2Fviolin-mp3%2FA4.mp3"):
            with self.subTest(rel=rel):
                status, _, body = self.get(self.url(rel))
                self.assertEqual(status, 404)
                self.assertNotIn(b"outside", body)
                self.assertNotIn(b"VIOLIN", body)

    def test_host_header_must_be_loopback_with_port(self):
        port = self.app.port
        for host in (f"127.0.0.1:{port}", f"localhost:{port}"):
            self.assertEqual(self.get(self.url(), host=host)[0], 200)
        for host in ("evil.example", f"evil.example:{port}", "127.0.0.1", f"127.0.0.1:{port + 1}", ""):
            with self.subTest(host=host):
                self.assertEqual(self.get(self.url(), host=host)[0], 403)

    def test_tokens_differ_between_servers(self):
        other = AppServer()
        try:
            self.assertNotEqual(other.token, self.app.token)
        finally:
            other.httpd.server_close()


class MissingBankTests(unittest.TestCase):
    def test_missing_bank_is_404_not_a_crash(self):
        with tempfile.TemporaryDirectory() as d, \
                mock.patch.dict(os.environ, {"MUSICABC_SOUNDBANK": str(Path(d) / "absent")}):
            app = AppServer()
            app.start()
            try:
                self.assertFalse(app.has_soundbank())
                conn = http.client.HTTPConnection("127.0.0.1", app.port, timeout=5)
                conn.request("GET", f"{app.prefix}/sf/violin-mp3/A4.mp3")
                self.assertEqual(conn.getresponse().status, 404)
                conn.close()
            finally:
                app.stop()
                app.httpd.server_close()


if __name__ == "__main__":
    unittest.main()
