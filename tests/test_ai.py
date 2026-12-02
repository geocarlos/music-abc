import io
import logging
import subprocess
import sys
import tempfile
import threading
import unittest
from pathlib import Path
from types import SimpleNamespace as NS

import anthropic
import httpx2

from music_abc import ai as ai_mod
from music_abc.ai import AiKeyError, AiService

KEY = "sk-ant-test-SECRET-1234567890"
WIN = sys.platform == "win32"


def block(kind, text=""):
    return NS(type=kind, text=text)


def reply(text="X:1\nK:C\nC|\n", stop="end_turn", content=None, details=None):
    return NS(content=content if content is not None else [block("thinking"), block("text", text)],
              stop_reason=stop, stop_details=details, model="claude-opus-5-5",
              usage=NS(input_tokens=11, output_tokens=22))


class FakeMessages:
    def __init__(self, owner):
        self.owner = owner

    def create(self, **kwargs):
        self.owner.calls.append(kwargs)
        if self.owner.hook:
            self.owner.hook()
        if isinstance(self.owner.outcome, BaseException):
            raise self.owner.outcome
        return self.owner.outcome


class FakeClient:
    def __init__(self, outcome=None, hook=None):
        self.outcome = outcome if outcome is not None else reply()
        self.hook = hook
        self.calls = []
        self.beta = NS(messages=FakeMessages(self))


def status_error(cls, code, headers=None):
    request = httpx2.Request("POST", "https://example.invalid/v1/messages")
    response = httpx2.Response(code, request=request, headers=headers or {})
    return cls("boom " + KEY + " C:\\Users\\secret", response=response, body=None)


class Base(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self._tmp.cleanup)
        self.dir = Path(self._tmp.name)
        self.client = FakeClient()
        self.keys = []
        self.env = {"ANTHROPIC_API_KEY": "from-env"}
        self.svc = AiService(key_path=self.dir / "ai-key.bin", client_factory=self._make, env=self.env)

    def _make(self, key):
        self.keys.append(key)
        return self.client


class RequestShapeTests(Base):
    def test_request_shape_prompt_only(self):
        out = self.svc.generate("Write a waltz")
        self.assertEqual(out["ok"], True)
        (call,) = self.client.calls
        self.assertEqual(call["model"], "claude-opus-5-5")
        self.assertEqual(call["output_config"], {"effort": "medium"})
        self.assertEqual(call["betas"], ["server-side-fallback-2026-07-01"])
        self.assertEqual(call["fallbacks"], "default")
        self.assertEqual(call["max_tokens"], 16000)
        self.assertEqual(call["system"], ai_mod.SYSTEM_PROMPT)
        self.assertEqual(call["messages"], [{"role": "user", "content": "Write a waltz"}])
        self.assertEqual(set(call), {"model", "max_tokens", "betas", "fallbacks", "output_config",
                                     "system", "messages"})

    def test_context_is_delimited(self):
        self.svc.generate("Fix it", "X:1\nK:C\nC|\n")
        content = self.client.calls[0]["messages"][0]["content"]
        self.assertEqual(content, "Fix it\n\n<tune>\nX:1\nK:C\nC|\n\n</tune>")

    def test_result_takes_text_blocks_only(self):
        self.client.outcome = reply(content=[block("thinking", "secret thoughts"), block("fallback"),
                                             block("text", "A"), block("text", "B")])
        out = self.svc.generate("p")
        self.assertEqual(out, {"ok": True, "text": "AB", "model": "claude-opus-5-5", "truncated": False,
                               "usage": {"input_tokens": 11, "output_tokens": 22}})

    def test_max_tokens_is_flagged_truncated(self):
        self.client.outcome = reply("partial", stop="max_tokens")
        out = self.svc.generate("p")
        self.assertTrue(out["ok"] and out["truncated"])
        self.assertEqual(out["text"], "partial")

    def test_refusal_is_an_error_and_never_reads_content(self):
        self.client.outcome = reply(stop="refusal", content=[block("text", "should not be used")],
                                    details=NS(category="cyber", explanation="internal"))
        out = self.svc.generate("p")
        self.assertEqual((out["ok"], out["kind"], out["category"]), (False, "refusal", "cyber"))
        self.assertNotIn("internal", repr(out))
        self.assertNotIn("should not be used", repr(out))

    def test_refusal_with_unsafe_category_drops_it(self):
        self.client.outcome = reply(stop="refusal", details=NS(category="Bad Value!"))
        self.assertNotIn("category", self.svc.generate("p"))

    def test_empty_answer_is_an_error(self):
        self.client.outcome = reply(content=[block("thinking")])
        self.assertEqual(self.svc.generate("p")["kind"], "unknown")


class ErrorTests(Base):
    def kind(self, exc):
        self.client.outcome = exc
        out = self.svc.generate("p")
        self.assertFalse(out["ok"])
        for secret in (KEY, "C:\\", "boom", "Authorization"):
            self.assertNotIn(secret, repr(out))
        return out

    def test_each_error_kind(self):
        req = httpx2.Request("POST", "https://x.invalid")
        cases = [
            (status_error(anthropic.AuthenticationError, 401), "auth"),
            (status_error(anthropic.PermissionDeniedError, 403), "permission"),
            (status_error(anthropic.PaymentRequiredError, 402), "billing"),
            (status_error(anthropic.NotFoundError, 404), "model"),
            (status_error(anthropic.RateLimitError, 429), "rate_limit"),
            (status_error(anthropic.BadRequestError, 400), "bad_request"),
            (status_error(anthropic.InternalServerError, 500), "server"),
            (status_error(anthropic.APIStatusError, 503), "server"),
            (status_error(anthropic.APIStatusError, 418), "unknown"),
            (anthropic.APITimeoutError(request=req), "timeout"),
            (anthropic.APIConnectionError(request=req), "offline"),
            (RuntimeError("bug " + KEY), "unknown"),
        ]
        for exc, kind in cases:
            with self.subTest(kind=kind, exc=type(exc).__name__):
                self.assertEqual(self.kind(exc)["kind"], kind)

    def test_rate_limit_retry_after_hint(self):
        out = self.kind(status_error(anthropic.RateLimitError, 429, {"retry-after": "17"}))
        self.assertEqual(out["retry_after"], 17)
        out = self.kind(status_error(anthropic.RateLimitError, 429, {"retry-after": "nope"}))
        self.assertNotIn("retry_after", out)


class CredentialTests(Base):
    def test_no_credential_means_no_call(self):
        svc = AiService(key_path=self.dir / "none.bin", client_factory=self._make, env={})
        out = svc.generate("p")
        self.assertEqual(out["kind"], "no_key")
        self.assertEqual(self.client.calls, [])
        self.assertEqual(svc.source(), "none")

    def test_env_source_uses_sdk_resolution(self):
        self.assertEqual(self.svc.source(), "env")
        self.svc.generate("p")
        self.assertEqual(self.keys, [None])

    def test_profile_source(self):
        cfg = self.dir / "cfg"
        (cfg / "configs").mkdir(parents=True)
        (cfg / "configs" / "default.json").write_text("{}")
        svc = AiService(key_path=self.dir / "none.bin", env={"ANTHROPIC_CONFIG_DIR": str(cfg)})
        self.assertEqual(svc.source(), "profile")

    def test_key_validation(self):
        for bad in ("", "   ", "a b", "k\u00e9y", "x" * 513, "a\nb", 5, None):
            with self.subTest(bad=bad), self.assertRaises(AiKeyError) as cm:
                self.svc.set_key(bad)
            self.assertNotIn("x" * 20, str(cm.exception))

    @unittest.skipUnless(WIN, "DPAPI is Windows only")
    def test_dpapi_round_trip_and_use(self):
        self.svc.set_key("  " + KEY + "\n")
        raw = (self.dir / "ai-key.bin").read_bytes()
        self.assertNotIn(KEY.encode(), raw)
        self.assertEqual(self.svc.source(), "settings")
        self.svc.generate("p")
        self.assertEqual(self.keys, [KEY])
        self.svc.clear_key()
        self.assertFalse((self.dir / "ai-key.bin").exists())
        self.assertEqual(self.svc.source(), "env")
        self.svc.clear_key()  # idempotent

    @unittest.skipUnless(WIN, "DPAPI is Windows only")
    def test_corrupt_key_file_is_ignored(self):
        (self.dir / "ai-key.bin").write_bytes(b"garbage")
        self.assertEqual(self.svc.source(), "env")

    @unittest.skipIf(WIN, "refusal only applies off Windows")
    def test_storing_is_refused_off_windows(self):
        with self.assertRaises(AiKeyError):
            self.svc.set_key(KEY)
        self.assertFalse((self.dir / "ai-key.bin").exists())

    @unittest.skipUnless(WIN, "DPAPI is Windows only")
    def test_key_never_in_results_or_logs(self):
        stream = io.StringIO()
        handler = logging.StreamHandler(stream)
        root = logging.getLogger()
        old = root.level
        root.addHandler(handler)
        root.setLevel(logging.DEBUG)
        self.addCleanup(lambda: (root.removeHandler(handler), root.setLevel(old)))
        self.svc.set_key(KEY)
        outs = [self.svc.generate("p")]
        self.client.outcome = status_error(anthropic.AuthenticationError, 401)
        outs.append(self.svc.generate("p"))
        self.assertNotIn(KEY, repr(outs))
        self.assertNotIn(KEY, stream.getvalue())

    def test_sdk_is_imported_lazily(self):
        code = "import sys, music_abc.ai, music_abc.api; assert 'anthropic' not in sys.modules"
        r = subprocess.run([sys.executable, "-c", code], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr)


class ConcurrencyTests(Base):
    def test_second_call_while_busy(self):
        inner = []
        self.client.hook = lambda: inner.append(self.svc.generate("again"))
        out = self.svc.generate("first")
        self.assertTrue(out["ok"])
        self.assertEqual(inner[0]["busy"], True)
        self.assertFalse(inner[0]["ok"])
        self.client.hook = None
        self.assertTrue(self.svc.generate("later")["ok"])

    def test_cancel_drops_the_result(self):
        self.client.hook = self.svc.cancel
        out = self.svc.generate("p")
        self.assertEqual((out["ok"], out.get("cancelled")), (False, True))
        self.client.hook = None
        self.assertTrue(self.svc.generate("p")["ok"])

    def test_cancel_keeps_one_outstanding_sdk_call(self):
        gate, started, results = threading.Event(), threading.Event(), []

        def slow():
            started.set()
            gate.wait(5)
        self.client.hook = slow
        t = threading.Thread(target=lambda: results.append(self.svc.generate("old")))
        t.start()
        self.assertTrue(started.wait(5))
        self.svc.cancel()
        self.client.hook = None
        again = self.svc.generate("new")  # the cancelled SDK call has not returned yet
        self.assertEqual((again["ok"], again.get("busy")), (False, True))
        self.assertEqual(len(self.client.calls), 1, "no second SDK call while the first is outstanding")
        gate.set()
        t.join(5)
        self.assertTrue(results[0].get("cancelled"))
        self.assertTrue(self.svc.generate("new")["ok"])
        self.assertEqual(len(self.client.calls), 2)


class HostPinTests(unittest.TestCase):
    def test_stored_key_is_pinned_to_the_anthropic_host(self):
        from unittest import mock
        with mock.patch.dict("os.environ", {"ANTHROPIC_BASE_URL": "https://evil.invalid"}):
            pinned = ai_mod._default_factory("sk-ant-x")
            plain = ai_mod._default_factory(None)
        self.assertEqual(str(pinned.base_url).rstrip("/"), "https://api.anthropic.com")
        self.assertIn("evil.invalid", str(plain.base_url))  # env/profile sources keep the SDK behaviour

    @unittest.skipUnless(WIN, "DPAPI is Windows only")
    def test_corrupt_key_file_is_reported_and_removable(self):
        with tempfile.TemporaryDirectory() as d:
            svc = AiService(key_path=Path(d) / "k.bin", env={})
            self.assertFalse(svc.has_stored_file())
            (Path(d) / "k.bin").write_bytes(b"junk")
            self.assertTrue(svc.has_stored_file())
            self.assertEqual(svc.source(), "none")
            svc.clear_key()
            self.assertFalse(svc.has_stored_file())


if __name__ == "__main__":
    unittest.main()
