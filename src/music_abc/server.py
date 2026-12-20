"""Loopback HTTP server that feeds the WebView.

URL layout (everything sits under a random per-process token):

    /<tok>/                          the app page (assets/index.html)
    /<tok>/<file>                    bundled assets (JS modules, CSS, icons, abcjs, content/ JSON)
    /<tok>/sf/<instr>-mp3/<Note>.mp3 sound bank samples for abcjs (see soundbank.py)

Documents never travel through the server: Python reads and writes them through the JS bridge.
Only the page carries the CSP (module scripts inherit it). Only GET and HEAD are answered.
The CSP is the web build's policy plus one host in ``connect-src``: the site the module videos stream from
(``video.SITE``; hls.js fetches the playlist, chunks and captions, and plays them through a ``blob:`` MediaSource).
There is no online sound fallback: a missing bank simply yields 404 for samples.
"""

from __future__ import annotations

import mimetypes
import secrets
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit

from . import soundbank
from .paths import assets_dir, soundbank_dir

mimetypes.add_type("image/svg+xml", ".svg")
mimetypes.add_type("text/javascript", ".js")
mimetypes.add_type("audio/mpeg", ".mp3")

CSP = ("default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
       "img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self' data:; "
       "connect-src 'self' https://abcmusic.gratiosoft.com; object-src 'none'; frame-src 'none'; "
       "base-uri 'none'; form-action 'none'")


class AppServer:
    def __init__(self) -> None:
        self.token = secrets.token_urlsafe(16)
        self.bank = soundbank_dir()
        handler = type("Handler", (_Handler,), {"app": self})
        self.httpd = ThreadingHTTPServer(("127.0.0.1", 0), handler)
        self.httpd.daemon_threads = True
        self.port = self.httpd.server_address[1]
        self.thread = threading.Thread(target=self.httpd.serve_forever, name="musicabc-http", daemon=True)

    @property
    def origin(self) -> str:
        return f"http://127.0.0.1:{self.port}"

    @property
    def prefix(self) -> str:
        return f"/{self.token}"

    def page_url(self) -> str:
        return f"{self.origin}{self.prefix}/"

    def has_soundbank(self) -> bool:
        return soundbank.is_complete(self.bank)

    def start(self) -> None:
        self.thread.start()

    def stop(self) -> None:
        self.httpd.shutdown()


class _Handler(BaseHTTPRequestHandler):
    app: AppServer
    server_version = "MusicABC"
    protocol_version = "HTTP/1.1"

    def log_message(self, format, *args):  # silence console logging
        pass

    def handle(self) -> None:
        try:
            super().handle()
        except (ConnectionError, TimeoutError):  # client went away between requests
            pass

    def _send(self, status: int, body: bytes, ctype: str, *, cache: bool = False, csp: bool = False) -> None:
        self.send_response(status)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        self.send_header("Cache-Control", "max-age=86400" if cache else "no-store")
        if csp:
            self.send_header("Content-Security-Policy", CSP)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def _not_found(self) -> None:
        self._send(404, b"not found", "text/plain; charset=utf-8")

    def _file(self, path: Path, *, cache: bool, csp: bool = False) -> None:
        try:
            data = path.read_bytes()
        except OSError:
            self._not_found()
            return
        ctype = mimetypes.guess_type(path.name)[0] or "application/octet-stream"
        if ctype.startswith("text/") or ctype in ("application/json", "image/svg+xml"):
            ctype += "; charset=utf-8"
        self._send(200, data, ctype, cache=cache, csp=csp)

    def _method_not_allowed(self) -> None:
        # Any request body is never read, so the connection must not be reused.
        body = b"method not allowed"
        self.send_response(405)
        self.send_header("Content-Type", "text/plain; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Allow", "GET, HEAD")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Connection", "close")
        self.end_headers()
        self.wfile.write(body)
        self.close_connection = True

    do_POST = do_PUT = do_DELETE = do_PATCH = do_OPTIONS = _method_not_allowed

    def do_HEAD(self):
        self.do_GET()

    def do_GET(self):
        host = self.headers.get("Host", "")
        if host not in (f"127.0.0.1:{self.app.port}", f"localhost:{self.app.port}"):
            self._send(403, b"forbidden", "text/plain")
            return
        url = urlsplit(self.path)
        prefix = self.app.prefix + "/"
        if not url.path.startswith(prefix):
            self._not_found()
            return
        rel = unquote(url.path[len(prefix):])
        try:
            if rel in ("", "index.html"):
                # The page is re-read on every load so a dev reload (F5) picks up edits.
                self._file(assets_dir() / "index.html", cache=False, csp=True)
            elif rel.startswith("sf/"):
                self._sample(rel[3:])
            else:
                self._asset(rel)
        except (ConnectionError, TimeoutError):
            pass

    def _asset(self, rel: str) -> None:
        base = assets_dir().resolve()
        target = (base / rel).resolve()
        if not target.is_relative_to(base) or not target.is_file() or target.is_relative_to(
                (base / "soundbank").resolve()):
            self._not_found()
            return
        self._file(target, cache=False)

    def _sample(self, rel: str) -> None:
        # rel = "<instrument>-mp3/<Note>.mp3"
        folder, _, fname = rel.partition("/")
        if not folder.endswith("-mp3") or not fname.endswith(".mp3") or "/" in fname:
            self._not_found()
            return
        found = soundbank.find_sample(self.app.bank, folder[:-4], fname[:-4])
        if found is None:
            self._not_found()
            return
        self._file(found, cache=True)
