"""Signed links to the module tutorial videos (docs/plan/07-video-tutorials-plan.md, section 2.3).

Python asks the site's ``/api/video/<id>`` endpoint and hands the answer to the page, which then streams the chunks
itself (the desktop CSP names the site in ``connect-src`` for that). The call happens only when the learner opens a
video. Standard library only.

The answer the page gets has the shape the web bridge returns::

    {"ok": True, "base": "https://<site>/videos/m3/", "query": "Policy=...&Signature=...&Key-Pair-Id=...",
     "expires": 1767225600, "playlist": "index.m3u8", "captions": "captions.en.vtt", "chapters": "chapters.json"}

or ``{"ok": False, "kind": "offline" | "unavailable", "error": "..."}``.
"""

from __future__ import annotations

import json
import os
import re
import urllib.error
import urllib.request
from typing import Any, Callable

from . import __version__

SITE = "https://abcmusic.gratiosoft.com"   # the web app's site; desktop CSP connect-src names the same host
BASE_ENV = "MUSICABC_VIDEO_BASE"            # tests and staging point the app at another site
TIMEOUT_SECONDS = 10
MAX_ANSWER_BYTES = 16 * 1024
MODULE_ID = re.compile(r"m[1-9][0-9]?")  # the course module ids, as in api-core.js
QUERY = re.compile(r"Policy=[A-Za-z0-9_~-]{1,4096}&Signature=[A-Za-z0-9_~-]{1,4096}&Key-Pair-Id=[A-Za-z0-9]{1,64}")
FILE_NAME = re.compile(r"[a-z0-9][a-z0-9.\-]{0,39}")

MESSAGES = {
    "offline": "Videos need an internet connection.",
    "unavailable": "This video is not available right now.",
}


def fail(kind: str) -> dict:
    return {"ok": False, "kind": kind, "error": MESSAGES[kind]}


def _default_open(url: str, timeout: float) -> tuple[int, bytes]:
    req = urllib.request.Request(url, headers={"Accept": "application/json",
                                               "User-Agent": f"music-abc/{__version__}"})
    with urllib.request.urlopen(req, timeout=timeout) as res:  # noqa: S310 - https, fixed host
        return res.status, res.read(MAX_ANSWER_BYTES + 1)


class VideoLinks:
    """Asks the site for a signed link. ``opener(url, timeout) -> (status, body)`` is injectable for tests."""

    def __init__(self, *, env: "dict[str, str] | None" = None,
                 opener: "Callable[[str, float], tuple[int, bytes]] | None" = None) -> None:
        self._env = env
        self._open = opener or _default_open

    def site(self) -> str:
        env = self._env if self._env is not None else os.environ
        base = (env.get(BASE_ENV) or "").strip().rstrip("/")
        return base if re.fullmatch(r"https?://[A-Za-z0-9.\-]+(:\d{1,5})?", base) else SITE

    def source(self, module_id: str) -> dict:
        if not MODULE_ID.fullmatch(module_id):
            raise ValueError("That is not a module id.")
        site = self.site()
        try:
            status, body = self._open(f"{site}/api/video/{module_id}", TIMEOUT_SECONDS)
        except urllib.error.HTTPError:
            return fail("unavailable")      # the site answered, with an error (404: no such video)
        except OSError:                     # URLError, timeouts, refused connections: no usable answer
            return fail("offline")
        if status != 200 or len(body) > MAX_ANSWER_BYTES:
            return fail("unavailable")
        return _checked(body, site, module_id)


def _checked(body: bytes, site: str, module_id: str) -> dict:
    """Only a well-formed link for the module that was asked reaches the page."""
    try:
        data: Any = json.loads(body.decode("utf-8"))
    except (UnicodeDecodeError, ValueError):
        return fail("unavailable")
    if not isinstance(data, dict) or data.get("ok") is not True:
        return fail("unavailable")
    files = {k: data.get(k) for k in ("playlist", "captions", "chapters")}
    expires = data.get("expires")
    if (data.get("base") != f"/videos/{module_id}/"
            or not isinstance(data.get("query"), str) or not QUERY.fullmatch(data["query"])
            or not isinstance(expires, int) or isinstance(expires, bool) or expires <= 0
            or not all(isinstance(v, str) and FILE_NAME.fullmatch(v) for v in files.values())):
        return fail("unavailable")
    return {"ok": True, "base": f"{site}/videos/{module_id}/", "query": data["query"], "expires": expires, **files}
