"""Checks on video/publish.py. Run: python -m unittest discover -s video/tests"""

from __future__ import annotations

import json
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import publish  # noqa: E402
from publish import PublishError  # noqa: E402

SRT = """1
00:00:00,500 --> 00:00:01,250
Welcome!

2
00:00:01,250 --> 00:00:02,900
Plain text, two lines
of caption.
"""


class PureTests(unittest.TestCase):
    def test_course_ids(self):
        self.assertEqual([publish.course_id(v) for v in ("m01", "m09", "m10", "m1")], ["m1", "m9", "m10", "m1"])
        for bad in ("m00", "x01", "m", "m1a", "../m1"):
            with self.assertRaises(PublishError):
                publish.course_id(bad)

    def test_srt_to_vtt(self):
        vtt = publish.srt_to_vtt(SRT.replace("\n", "\r\n"))
        self.assertTrue(vtt.startswith("WEBVTT\n\n"))
        self.assertIn("00:00:00.500 --> 00:00:01.250\nWelcome!\n", vtt)
        self.assertIn("Plain text, two lines\nof caption.", vtt, "commas in the text stay")
        self.assertNotIn("\n1\n", vtt)

    def test_chapters(self):
        got = publish.chapters_json("0:00 Welcome\n0:17 What is ABC?\n1:02:03 Late\n", 4000)
        self.assertEqual(got, [{"start": 0.0, "title": "Welcome"}, {"start": 17.0, "title": "What is ABC?"},
                               {"start": 3723.0, "title": "Late"}])
        for bad in ("0:05 Starts late\n", "0:00 A\n0:10 B\n0:05 C\n", "0:00 A\n9:00 Past the end\n", "zero Welcome\n"):
            with self.assertRaises(PublishError):
                publish.chapters_json(bad, 300)

    def test_upload_order_puts_the_playlist_last(self):
        order = publish.upload_order(["index.m3u8", "chapters.json", "seg-001.m4s", "init.mp4", "captions.en.vtt", "seg-000.m4s"])
        self.assertEqual(order[-1], "index.m3u8")
        self.assertEqual(set(order[:3]), {"init.mp4", "seg-000.m4s", "seg-001.m4s"})

    def test_every_published_file_type_has_a_content_type(self):
        self.assertEqual(publish.CONTENT_TYPES[".m3u8"], "application/vnd.apple.mpegurl")
        self.assertEqual(set(publish.CONTENT_TYPES), {".m3u8", ".m4s", ".mp4", ".vtt", ".json"})

    def test_stack_outputs(self):
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp) / "out.json"
            p.write_text(json.dumps({"MusicAbcWeb": {"VideoBucket": "b", "DistributionId": "E1"}}), encoding="utf-8")
            self.assertEqual(publish.stack_outputs(p), ("b", "E1"))
            p.write_text(json.dumps({"MusicAbcWeb": {"DistributionId": "E1"}}), encoding="utf-8")
            with self.assertRaises(PublishError):
                publish.stack_outputs(p)

    def test_find_render_skips_drafts_and_parts(self):
        with tempfile.TemporaryDirectory() as tmp:
            d = Path(tmp) / "m03" / "out" / "Title"
            d.mkdir(parents=True)
            for name in ("Title.mp4", "Title_draft.mp4", "video_all.mp4"):
                (d / name).write_bytes(b"")
            self.assertEqual(publish.find_render("m03", Path(tmp)).name, "Title.mp4")
            (d / "Other.mp4").write_bytes(b"")
            with self.assertRaises(PublishError):
                publish.find_render("m03", Path(tmp))
            with self.assertRaises(PublishError):
                publish.find_render("m04", Path(tmp))


@unittest.skipUnless(shutil.which("ffmpeg") and shutil.which("ffprobe"), "ffmpeg is not installed")
class EndToEndTests(unittest.TestCase):
    """A 5-second test clip with a keyframe every second goes through the whole local publish step."""

    def test_publish_local(self):
        with tempfile.TemporaryDirectory() as tmp:
            out, pub = Path(tmp) / "out", Path(tmp) / "publish"
            folder = out / "m02" / "out" / "Clip"
            folder.mkdir(parents=True)
            src = folder / "Clip.mp4"
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "testsrc=size=320x180:rate=30:duration=5",
                            "-f", "lavfi", "-i", "sine=frequency=440:duration=5", "-c:v", "libx264", "-g", "30",
                            "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", str(src)], check=True)
            (folder / "Clip.srt").write_text(SRT, encoding="utf-8")
            (folder / "Clip_chapters.txt").write_text("0:00 Start\n0:02 Middle\n", encoding="utf-8")

            s = publish.publish_local("m02", out, pub)
            self.assertEqual(s["id"], "m2")
            dest = pub / "m2"
            self.assertGreaterEqual(s["chunks"], 1)
            self.assertAlmostEqual(s["seconds"], 5.0, delta=0.6)
            names = {p.name for p in dest.iterdir()}
            self.assertTrue({"index.m3u8", "init.mp4", "captions.en.vtt", "chapters.json"} <= names)
            self.assertTrue(all(Path(n).suffix in publish.CONTENT_TYPES for n in names))
            meta = json.loads((dest / "chapters.json").read_text(encoding="utf-8"))
            self.assertEqual([c["title"] for c in meta["chapters"]], ["Start", "Middle"])
            # no subtitle stream and no chapter track: the init segment holds video and audio only
            r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=codec_type", "-of", "csv=p=0",
                                str(dest / "index.m3u8")], capture_output=True, text=True, check=True)
            self.assertEqual(sorted(r.stdout.split()), ["audio", "video"])

            # a broken playlist is caught
            (dest / sorted(n for n in names if n.endswith(".m4s"))[0]).unlink()
            with self.assertRaises(PublishError):
                publish.check_playlist(dest, s["seconds"])


if __name__ == "__main__":
    unittest.main()
