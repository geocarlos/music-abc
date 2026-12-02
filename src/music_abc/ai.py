"""Optional Claude assistant: the only module that talks to the Anthropic SDK.

Off by default and never called at startup. ``anthropic`` is imported lazily, only when a request is
actually made, so the app and the tests start without it. Nothing here logs, and no result, exception
message or log line ever contains the API key, request headers or raw SDK error text: every failure is
mapped to a fixed ``kind`` that the UI translates.

The API key a learner enters is encrypted with Windows DPAPI (current user) and stored in
``local_dir()/ai-key.bin``. There is no plaintext fallback: on other platforms storing a key is refused.
"""

from __future__ import annotations

import os
import re
import sys
import threading
from pathlib import Path
from typing import Any, Callable

from . import paths
from .fileio import replace_with_retry

DEFAULT_MODEL = "claude-opus-5-5"
EFFORT = "medium"
MAX_TOKENS = 16000
TIMEOUT_SECONDS = 120.0
MAX_RETRIES = 2
BETAS = ["server-side-fallback-2026-07-01"]
FALLBACKS = "default"
KEY_FILE = "ai-key.bin"
MAX_KEY_CHARS = 512

SYSTEM_PROMPT = (
    "You write music in ABC notation, version 2.1. Unless the user asks for something else, answer with "
    "exactly one tune in valid ABC 2.1 and keep any commentary brief."
)

ERROR_MESSAGES = {
    "auth": "The API key was not accepted.",
    "permission": "This API key is not allowed to use that model.",
    "billing": "The API account has a billing problem.",
    "model": "The model is not available.",
    "rate_limit": "Too many requests right now. Please try again shortly.",
    "bad_request": "The request was not accepted.",
    "server": "The service had a problem. Please try again.",
    "timeout": "The request took too long.",
    "offline": "Could not reach the service. Check your connection.",
    "refusal": "The model declined this request.",
    "no_key": "No API key is configured.",
    "consent": "Please accept the notice before the first send.",
    "unknown": "The request failed.",
}

_CATEGORY = re.compile(r"[a-z0-9_]{1,40}")
_PROFILE = re.compile(r"[A-Za-z0-9_.\-]{1,64}")


class AiKeyError(ValueError):
    """The key store refused (invalid key or unsupported platform). The message is fixed and key-free."""


def fail(kind: str, **extra: Any) -> dict:
    return {"ok": False, "kind": kind, "error": ERROR_MESSAGES.get(kind, ERROR_MESSAGES["unknown"]), **extra}


# ----- Windows DPAPI via ctypes --------------------------------------------------------------------

def _dpapi(data: bytes, protect: bool) -> bytes:
    import ctypes
    from ctypes import wintypes

    class Blob(ctypes.Structure):
        _fields_ = [("cbData", wintypes.DWORD), ("pbData", ctypes.POINTER(ctypes.c_char))]

    crypt32 = ctypes.windll.crypt32
    kernel32 = ctypes.windll.kernel32
    fn = crypt32.CryptProtectData if protect else crypt32.CryptUnprotectData
    fn.argtypes = [ctypes.POINTER(Blob), wintypes.LPCWSTR if protect else ctypes.c_void_p, ctypes.c_void_p,
                   ctypes.c_void_p, ctypes.c_void_p, wintypes.DWORD, ctypes.POINTER(Blob)]
    fn.restype = wintypes.BOOL
    kernel32.LocalFree.argtypes = [ctypes.c_void_p]
    kernel32.LocalFree.restype = ctypes.c_void_p
    try:
        buf = ctypes.create_string_buffer(data, len(data))
        src = Blob(len(data), ctypes.cast(buf, ctypes.POINTER(ctypes.c_char)))
        out = Blob()
        if not fn(ctypes.byref(src), None, None, None, None, 0, ctypes.byref(out)):
            raise OSError("DPAPI failed")
        try:
            return ctypes.string_at(out.pbData, out.cbData)
        finally:
            kernel32.LocalFree(out.pbData)
    except (ctypes.ArgumentError, ValueError, TypeError):
        raise OSError("DPAPI failed") from None


def dpapi_available() -> bool:
    return sys.platform == "win32"


def clean_key(key: Any) -> str:
    if not isinstance(key, str):
        raise AiKeyError("The key must be text.")
    key = key.strip()
    if not key or len(key) > MAX_KEY_CHARS or not key.isascii() or not key.isprintable() or " " in key:
        raise AiKeyError("The key is not valid.")
    return key


# ----- credential discovery without importing the SDK ---------------------------------------------------

def _anthropic_config_dir(env: "dict[str, str]") -> "Path | None":
    custom = env.get("ANTHROPIC_CONFIG_DIR")
    if custom:
        return Path(custom)
    if sys.platform == "win32":
        appdata = env.get("APPDATA")
        return Path(appdata) / "Anthropic" if appdata else None
    xdg = env.get("XDG_CONFIG_HOME")
    return (Path(xdg) if xdg else Path.home() / ".config") / "anthropic"


def _profile_present(env: "dict[str, str]") -> bool:
    try:
        base = _anthropic_config_dir(env)
        if base is None:
            return False
        name = env.get("ANTHROPIC_PROFILE")
        if not name:
            try:
                name = (base / "active_config").read_text(encoding="utf-8").strip()
            except OSError:
                name = ""
        name = name or "default"
        return bool(_PROFILE.fullmatch(name)) and (base / "configs" / f"{name}.json").is_file()
    except (OSError, RuntimeError):
        return False


API_BASE_URL = "https://api.anthropic.com"  # pinned for a stored key (see _default_factory)


def _default_factory(api_key: "str | None") -> Any:
    import anthropic  # lazy: never imported at module load
    kwargs: dict = {"timeout": TIMEOUT_SECONDS, "max_retries": MAX_RETRIES}
    if api_key:
        # A key stored here is only ever sent to Anthropic: an ANTHROPIC_BASE_URL variable cannot redirect it.
        kwargs["api_key"] = api_key
        kwargs["base_url"] = API_BASE_URL
    return anthropic.Anthropic(**kwargs)


def _classify(exc: BaseException) -> "tuple[str, dict]":
    """Map an SDK exception to ``(kind, extra)``, most specific first. Never reads the message."""
    try:
        import anthropic
    except ImportError:
        return "unknown", {}
    if isinstance(exc, anthropic.AuthenticationError):
        return "auth", {}
    if isinstance(exc, anthropic.PermissionDeniedError):
        return "permission", {}
    if isinstance(exc, anthropic.PaymentRequiredError):
        return "billing", {}
    if isinstance(exc, anthropic.NotFoundError):
        return "model", {}
    if isinstance(exc, anthropic.RateLimitError):
        extra: dict = {}
        try:
            seconds = int(float(exc.response.headers.get("retry-after", "")))
            if 0 < seconds <= 3600:
                extra["retry_after"] = seconds
        except (ValueError, TypeError, AttributeError):
            pass
        return "rate_limit", extra
    if isinstance(exc, anthropic.BadRequestError):
        return "bad_request", {}
    if isinstance(exc, anthropic.APIStatusError):
        return ("server" if exc.status_code >= 500 else "unknown"), {}
    if isinstance(exc, anthropic.APITimeoutError):  # before APIConnectionError, its parent
        return "timeout", {}
    if isinstance(exc, anthropic.APIConnectionError):
        return "offline", {}
    return "unknown", {}


class AiService:
    def __init__(self, *, key_path: "str | Path | None" = None,
                 client_factory: "Callable[[str | None], Any] | None" = None,
                 env: "dict[str, str] | None" = None) -> None:
        self._key_path = Path(key_path) if key_path is not None else None
        self._factory = client_factory or _default_factory
        self._env = env  # None means the live environment
        self._lock = threading.Lock()
        self._counter = 0
        self._active: "int | None" = None   # the call whose result is still wanted
        self._running = False               # an SDK call is in flight (even if cancelled)

    # ----- key store -----------------------------------------------------------------------------

    def _path(self) -> Path:
        return self._key_path if self._key_path is not None else paths.local_dir() / KEY_FILE

    def _environment(self) -> "dict[str, str]":
        return self._env if self._env is not None else dict(os.environ)

    def set_key(self, key: Any) -> None:
        key = clean_key(key)
        if not dpapi_available():
            raise AiKeyError("Saving a key is only supported on Windows.")
        try:
            blob = _dpapi(key.encode("ascii"), True)
            target = self._path()
            target.parent.mkdir(parents=True, exist_ok=True)
            tmp = target.with_name(f".{target.name}.{os.getpid()}.tmp")
            try:
                tmp.write_bytes(blob)
                replace_with_retry(tmp, target)
            finally:
                tmp.unlink(missing_ok=True)
        except OSError:
            raise AiKeyError("The key could not be saved.") from None

    def clear_key(self) -> None:
        try:
            self._path().unlink(missing_ok=True)
        except OSError:
            raise AiKeyError("The key could not be removed.") from None

    def _stored_key(self) -> "str | None":
        if not dpapi_available():
            return None
        try:
            blob = self._path().read_bytes()
            return _dpapi(blob, False).decode("ascii")
        except (OSError, UnicodeDecodeError):
            return None

    def has_stored_file(self) -> bool:
        """A key file exists (even a corrupt one), so Remove can always clear it."""
        try:
            return self._path().is_file()
        except OSError:
            return False

    def source(self) -> str:
        """Where the credential comes from: ``settings``, ``env``, ``profile`` or ``none``."""
        if dpapi_available() and self._path().is_file() and self._stored_key():
            return "settings"
        env = self._environment()
        if env.get("ANTHROPIC_API_KEY") or env.get("ANTHROPIC_AUTH_TOKEN"):
            return "env"
        return "profile" if _profile_present(env) else "none"

    # ----- calls -----------------------------------------------------------------------------------

    def cancel(self) -> None:
        """Drop the running call's result. The SDK call itself may still finish (and be billed), so a new call
        stays ``busy`` until it has returned: at most one request is ever outstanding."""
        with self._lock:
            self._active = None

    def generate(self, prompt: str, context: str = "", model: str = DEFAULT_MODEL) -> dict:
        with self._lock:
            if self._running:
                return {"ok": False, "busy": True, "kind": "busy", "error": "Another request is running."}
            self._counter += 1
            mine = self._counter
            self._active = mine
            self._running = True
        try:
            result = self._call(prompt, context, model)
        finally:
            with self._lock:
                self._running = False
                still = self._active == mine
                if still:
                    self._active = None
        if not still:
            return {"ok": False, "cancelled": True, "kind": "cancelled", "error": "The request was cancelled."}
        return result

    def _call(self, prompt: str, context: str, model: str) -> dict:
        try:
            source = self.source()
            if source == "none":
                return fail("no_key")
            key = self._stored_key() if source == "settings" else None
            client = self._factory(key)
            content = prompt if not context else f"{prompt}\n\n<tune>\n{context}\n</tune>"
            response = client.beta.messages.create(
                model=model, max_tokens=MAX_TOKENS, betas=list(BETAS), fallbacks=FALLBACKS,
                output_config={"effort": EFFORT}, system=SYSTEM_PROMPT,
                messages=[{"role": "user", "content": content}])
            return self._result(response)
        except Exception as exc:  # noqa: BLE001 - nothing may reach the UI as raw text
            kind, extra = _classify(exc)
            return fail(kind, **extra)

    @staticmethod
    def _result(response: Any) -> dict:
        reason = getattr(response, "stop_reason", None)
        if reason == "refusal":
            extra: dict = {}
            category = getattr(getattr(response, "stop_details", None), "category", None)
            if isinstance(category, str) and _CATEGORY.fullmatch(category):
                extra["category"] = category
            return fail("refusal", **extra)
        text = "".join(b.text for b in (response.content or []) if getattr(b, "type", None) == "text"
                       and isinstance(getattr(b, "text", None), str))
        if not text.strip():
            return fail("unknown")
        usage = getattr(response, "usage", None)
        return {"ok": True, "text": text, "model": str(getattr(response, "model", "")),
                "truncated": reason == "max_tokens",
                "usage": {"input_tokens": int(getattr(usage, "input_tokens", 0) or 0),
                          "output_tokens": int(getattr(usage, "output_tokens", 0) or 0)}}
