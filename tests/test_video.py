"""Signed video links (src/music_abc/video.py). Never the network: the opener is a fake."""

import json
import socket
import unittest
import urllib.error

from music_abc import video
from music_abc.video import SITE, VideoLinks

QUERY = "Policy=eyJTdGF0ZW1lbnQiOltdfQ__&Signature=abc~def-ghi_&Key-Pair-Id=K2JCJMDEHXQW5F"
GOOD = {"ok": True, "base": "/videos/m3/", "query": QUERY, "expires": 1767225600,
        "playlist": "index.m3u8", "captions": "captions.en.vtt", "chapters": "chapters.json"}


class FakeOpener:
    def __init__(self, status=200, body=None, raises=None):
        self.status, self.raises, self.urls = status, raises, []
        self.body = json.dumps(GOOD).encode() if body is None else body

    def __call__(self, url, timeout):
        self.urls.append((url, timeout))
        if self.raises is not None:
            raise self.raises
        return self.status, self.body


def links(env=None, **kw):
    opener = FakeOpener(**kw)
    return VideoLinks(env=env or {}, opener=opener), opener


class VideoLinksTest(unittest.TestCase):
    def test_a_good_answer_gets_an_absolute_base_on_the_site(self):
        v, opener = links()
        res = v.source("m3")
        self.assertEqual(opener.urls, [(f"{SITE}/api/video/m3", video.TIMEOUT_SECONDS)])
        self.assertEqual(res, {**GOOD, "base": f"{SITE}/videos/m3/"})

    def test_the_environment_can_point_at_another_site(self):
        v, opener = links(env={video.BASE_ENV: "http://127.0.0.1:8123/"})
        self.assertEqual(v.source("m3")["base"], "http://127.0.0.1:8123/videos/m3/")
        self.assertEqual(opener.urls[0][0], "http://127.0.0.1:8123/api/video/m3")
        for bad in ("file:///c:/x", "https://a.example/path", "javascript:alert(1)", ""):
            with self.subTest(bad=bad):
                self.assertEqual(VideoLinks(env={video.BASE_ENV: bad}).site(), SITE)

    def test_only_module_ids_are_asked_for(self):
        v, opener = links()
        for bad in ("m", "m0", "m100", "../m3", "m3/", "M3", "x1"):
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                v.source(bad)
        self.assertEqual(opener.urls, [])

    def test_no_answer_is_offline(self):
        for exc in (urllib.error.URLError("no route"), socket.timeout("slow"), TimeoutError(), ConnectionRefusedError()):
            with self.subTest(exc=type(exc).__name__):
                v, _ = links(raises=exc)
                self.assertEqual(v.source("m3"), {"ok": False, "kind": "offline", "error": video.MESSAGES["offline"]})

    def test_an_error_answer_is_unavailable(self):
        http_404 = urllib.error.HTTPError("u", 404, "Not Found", {}, None)
        for kw in ({"raises": http_404}, {"status": 503}, {"body": b"not json"}, {"body": b"\xff\xfe"},
                   {"body": b"[]"}, {"body": json.dumps({"ok": False, "error": "no such video"}).encode()},
                   {"body": b"x" * (video.MAX_ANSWER_BYTES + 1)}):
            with self.subTest(kw=str(kw)[:60]):
                v, _ = links(**kw)
                self.assertEqual(v.source("m3")["kind"], "unavailable")

    def test_a_malformed_link_never_reaches_the_page(self):
        bad = [{"base": "/videos/m4/"}, {"base": "https://evil.example/videos/m3/"}, {"query": "Policy=a&Signature=b"},
               {"query": QUERY + "&x=<script>"}, {"expires": "soon"}, {"expires": True}, {"expires": 0},
               {"playlist": "../index.m3u8"}, {"captions": None}, {"chapters": "https://x/y.json"}]
        for change in bad:
            with self.subTest(change=change):
                v, _ = links(body=json.dumps({**GOOD, **change}).encode())
                self.assertEqual(v.source("m3")["kind"], "unavailable")


if __name__ == "__main__":
    unittest.main()
