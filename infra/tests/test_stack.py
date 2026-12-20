"""Checks on the synthesized web stack. Run: uv run --project infra python -m unittest discover -s infra/tests"""

from __future__ import annotations

import json
import sys
import tempfile
import unittest
from pathlib import Path

import aws_cdk as cdk
from aws_cdk.assertions import Template

HERE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(HERE))

from app import ROOT, module_ids  # noqa: E402
from stack import CSP, WebStack  # noqa: E402

# Same shape as soundbank.web_sample_table(): [representative, low, high] per instrument.
TABLE = {
    "piano": ["acoustic_grand_piano", 21, 108],
    "percussion": ["percussion", 27, 87],
    "instruments": {"violin": ["violin", 53, 103], "accordion": ["accordion", 29, 96]},
}


# A throwaway public key for synthesis only (its private half was never kept).
TEST_PUBLIC_KEY = """-----BEGIN PUBLIC KEY-----
MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAqXrntNSEYg+VIWXBL8jP
Hhtmxx4KLhyLeclLehPPz2pbIEkB80o89fHnkOJf7jOUZ9vUdASrpF4dDKsrPuWT
sXSyaJog9Xi2kGV0oKCkueayb53kRhXjEPrMcyYM7DM0Lj7QNtYtiKVJcmO8XvFr
kozZIMXqdtmUbFmC3/UkH6Fj2bZ1etpJUKUp0b/Madt+oqHisv9OkTKLv8fGaFW1
VvzVdkdz3j4YuaUTXn/n44z9euTO5GVR77xuE1aNT8v99U6RS/zWU2SI3ZcFhqos
4sAyjHSInArPTzVcV+FscSUcKdyPd0+88VVJcA8Absfpin/Qx5yZZSOEZyV9p1qU
SwIDAQAB
-----END PUBLIC KEY-----
"""


def synth(**video) -> Template:
    with tempfile.TemporaryDirectory() as tmp:
        table = Path(tmp) / "sample-table.json"
        table.write_text(json.dumps(TABLE), encoding="utf-8")
        app = cdk.App()
        stack = WebStack(app, "Test", sample_table=table, **video)
        return Template.from_stack(stack)


def dist_config(t: Template) -> dict:
    return next(iter(t.find_resources("AWS::CloudFront::Distribution").values()))["Properties"]["DistributionConfig"]


class WebStackTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.t = synth()
        cls.dist = dist_config(cls.t)

    def test_bucket_is_private_and_tls_only(self):
        self.t.has_resource_properties("AWS::S3::Bucket", {
            "PublicAccessBlockConfiguration": {
                "BlockPublicAcls": True, "BlockPublicPolicy": True,
                "IgnorePublicAcls": True, "RestrictPublicBuckets": True,
            },
        })
        policy = next(iter(self.t.find_resources("AWS::S3::BucketPolicy").values()))["Properties"]["PolicyDocument"]
        self.assertTrue(any(
            s.get("Effect") == "Deny" and s.get("Condition", {}).get("Bool", {}).get("aws:SecureTransport") == "false"
            for s in policy["Statement"]))

    def test_site_is_read_only_through_cloudfront(self):
        policies = self.t.find_resources("AWS::CloudFront::OriginAccessControl")
        self.assertEqual(len(policies), 1)
        self.t.resource_count_is("AWS::CloudFront::Distribution", 1)

    def test_two_extra_paths_and_a_default_that_serves_the_site(self):
        self.assertEqual(self.dist["DefaultRootObject"], "index.html")
        paths = sorted(b["PathPattern"] for b in self.dist["CacheBehaviors"])
        self.assertEqual(paths, ["api/anthropic/*", "sf/*"])
        for b in self.dist["CacheBehaviors"]:
            self.assertFalse(b["PathPattern"].startswith("/"), b["PathPattern"])

    def test_the_only_external_origin_is_the_anthropic_api_over_https(self):
        origins = {o["Id"]: o for o in self.dist["Origins"]}
        external = [o for o in origins.values() if "CustomOriginConfig" in o]
        self.assertEqual([o["DomainName"] for o in external], ["api.anthropic.com"])
        self.assertEqual(external[0]["CustomOriginConfig"]["OriginProtocolPolicy"], "https-only")
        api = next(b for b in self.dist["CacheBehaviors"] if b["PathPattern"] == "api/anthropic/*")
        self.assertEqual(api["ViewerProtocolPolicy"], "https-only")
        self.assertEqual(api["CachePolicyId"], "4135ea2d-6df8-44a3-9df3-4b5a84be39ad")  # CACHING_DISABLED

    def test_assistant_requests_forward_only_the_headers_it_needs(self):
        policy = next(iter(self.t.find_resources("AWS::CloudFront::OriginRequestPolicy").values()))["Properties"]["OriginRequestPolicyConfig"]
        self.assertEqual(policy["HeadersConfig"]["HeaderBehavior"], "whitelist")
        self.assertEqual(sorted(policy["HeadersConfig"]["Headers"]),
                         sorted(["x-api-key", "anthropic-version", "anthropic-beta", "content-type"]))
        self.assertEqual(policy["CookiesConfig"]["CookieBehavior"], "none")

    def test_security_headers_carry_the_same_csp_as_the_desktop_server(self):
        policy = next(iter(self.t.find_resources("AWS::CloudFront::ResponseHeadersPolicy").values()))["Properties"]["ResponseHeadersPolicyConfig"]
        self.assertEqual(policy["SecurityHeadersConfig"]["ContentSecurityPolicy"]["ContentSecurityPolicy"], CSP)
        self.assertIn("connect-src 'self'", CSP)  # the page never names another host
        self.assertTrue(policy["SecurityHeadersConfig"]["StrictTransportSecurity"]["IncludeSubdomains"])
        custom = {h["Header"]: h["Value"] for h in policy["CustomHeadersConfig"]["Items"]}
        self.assertEqual(custom["Cross-Origin-Resource-Policy"], "same-origin")

    def test_site_files_are_revalidated_so_a_deploy_reaches_browsers(self):
        policies = self.t.find_resources("AWS::CloudFront::ResponseHeadersPolicy")
        site = next(p for p in policies.values()
                    if "SecurityHeadersConfig" in p["Properties"]["ResponseHeadersPolicyConfig"]
                    and "ContentSecurityPolicy" in p["Properties"]["ResponseHeadersPolicyConfig"]["SecurityHeadersConfig"]
                    and CSP in json.dumps(p))
        items = site["Properties"]["ResponseHeadersPolicyConfig"]["CustomHeadersConfig"]["Items"]
        self.assertIn({"Header": "Cache-Control", "Value": "no-cache", "Override": False}, items)

    def test_two_cloudfront_functions_under_the_size_limit(self):
        fns = list(self.t.find_resources("AWS::CloudFront::Function").values())
        self.assertEqual(len(fns), 2)
        for fn in fns:
            code = fn["Properties"]["FunctionCode"]
            self.assertLess(len(code.encode("utf-8")), 10 * 1024, "CloudFront Functions are capped at 10 KB")
            self.assertNotIn("__SAMPLE_TABLE__", code)

    def test_the_sample_table_is_embedded(self):
        codes = [f["Properties"]["FunctionCode"] for f in self.t.find_resources("AWS::CloudFront::Function").values()]
        self.assertTrue(any('"violin"' in c and '"accordion"' in c for c in codes))


class VideoTests(unittest.TestCase):
    """The video pieces (docs/plan/07-video-tutorials-plan.md, section 2), present only with a public key."""

    @classmethod
    def setUpClass(cls) -> None:
        cls.t = synth(video_public_key=TEST_PUBLIC_KEY, video_ids=("m1", "m2"), domain_name=None)
        cls.dist = dist_config(cls.t)
        cls.behaviors = {b["PathPattern"]: b for b in cls.dist["CacheBehaviors"]}

    def test_without_a_key_nothing_of_the_videos_is_there(self):
        t = synth()
        for kind in ("AWS::Lambda::Function", "AWS::CloudFront::PublicKey", "AWS::CloudFront::KeyGroup"):
            t.resource_count_is(kind, 0)
        t.resource_count_is("AWS::S3::Bucket", 1)

    def test_two_private_buckets_with_generated_names(self):
        buckets = self.t.find_resources("AWS::S3::Bucket")
        self.assertEqual(len(buckets), 2)
        for b in buckets.values():
            self.assertNotIn("BucketName", b["Properties"], "names are generated, so they never clash (decision D1)")
            self.assertTrue(b["Properties"]["PublicAccessBlockConfiguration"]["RestrictPublicBuckets"])
            self.assertEqual(b["DeletionPolicy"], "Retain")

    def test_videos_need_a_signed_url(self):
        v = self.behaviors["videos/*"]
        self.assertEqual(len(v["TrustedKeyGroups"]), 1)
        self.assertEqual(v["ViewerProtocolPolicy"], "https-only")
        self.assertEqual(sorted(v["AllowedMethods"]), ["GET", "HEAD"])
        self.assertEqual(v["CachePolicyId"], "658327ea-f89d-4fab-a63d-7e88639e58f6")  # CACHING_OPTIMIZED: no query in the key
        self.assertNotIn("TrustedKeyGroups", self.behaviors["sf/*"], "only the videos are signed")
        self.t.has_resource_properties("AWS::CloudFront::PublicKey", {
            "PublicKeyConfig": {"EncodedKey": TEST_PUBLIC_KEY}})

    def test_video_files_can_be_fetched_from_the_desktop_page(self):
        v = self.behaviors["videos/*"]
        policies = self.t.find_resources("AWS::CloudFront::ResponseHeadersPolicy")
        video = next(p for k, p in policies.items() if {"Ref": k} == v["ResponseHeadersPolicyId"])
        cfg = video["Properties"]["ResponseHeadersPolicyConfig"]
        cors = cfg["CorsConfig"]
        self.assertEqual(cors["AccessControlAllowOrigins"]["Items"], ["*"])
        self.assertFalse(cors["AccessControlAllowCredentials"])
        custom = {h["Header"]: h["Value"] for h in cfg["CustomHeadersConfig"]["Items"]}
        self.assertEqual(custom["Cross-Origin-Resource-Policy"], "cross-origin")
        site = next(p for k, p in policies.items() if {"Ref": k} == self.dist["DefaultCacheBehavior"]["ResponseHeadersPolicyId"])
        site_custom = {h["Header"]: h["Value"] for h in site["Properties"]["ResponseHeadersPolicyConfig"]["CustomHeadersConfig"]["Items"]}
        self.assertEqual(site_custom["Cross-Origin-Resource-Policy"], "same-origin", "the rest of the site keeps same-origin")
        self.assertNotIn("CorsConfig", site["Properties"]["ResponseHeadersPolicyConfig"])

    def test_the_link_lambda_is_only_reachable_through_cloudfront(self):
        self.t.has_resource_properties("AWS::Lambda::Url", {"AuthType": "AWS_IAM"})
        oacs = [o["Properties"]["OriginAccessControlConfig"] for o in self.t.find_resources("AWS::CloudFront::OriginAccessControl").values()]
        self.assertIn("lambda", [o["OriginAccessControlOriginType"] for o in oacs])
        api = self.behaviors["api/video/*"]
        self.assertEqual(api["CachePolicyId"], "4135ea2d-6df8-44a3-9df3-4b5a84be39ad")  # CACHING_DISABLED
        self.assertEqual(sorted(api["AllowedMethods"]), ["GET", "HEAD"])

    def test_the_lambda_reads_only_its_key_and_knows_the_video_ids(self):
        fn = next(iter(self.t.find_resources("AWS::Lambda::Function").values()))["Properties"]
        env = fn["Environment"]["Variables"]
        self.assertEqual(env["VIDEO_IDS"], "m1,m2")
        self.assertEqual(env["KEY_PARAMETER"], "/musicabc/video-signing-key")
        self.assertEqual(env["SITE_HOST"], "*")
        self.assertTrue(fn["Runtime"].startswith("nodejs"))
        statements = [s for p in self.t.find_resources("AWS::IAM::Policy").values()
                      for s in p["Properties"]["PolicyDocument"]["Statement"]]
        ssm = [s for s in statements if "ssm:GetParameter" in (s["Action"] if isinstance(s["Action"], list) else [s["Action"]])]
        self.assertEqual(len(ssm), 1)
        self.assertIn("parameter/musicabc/video-signing-key", json.dumps(ssm[0]["Resource"]))
        self.assertNotIn("PRIVATE KEY", json.dumps(self.t.to_json()), "the private key never reaches the template")

    def test_the_site_host_is_the_custom_domain_when_there_is_one(self):
        t = synth(video_public_key=TEST_PUBLIC_KEY, video_ids=("m1",), domain_name="abc.example.com",
                  certificate_arn="arn:aws:acm:us-east-1:111111111111:certificate/x", zone_name="example.com",
                  hosted_zone_id="Z1")
        fn = next(iter(t.find_resources("AWS::Lambda::Function").values()))["Properties"]
        self.assertEqual(fn["Environment"]["Variables"]["SITE_HOST"], "abc.example.com")

    def test_video_ids_are_required(self):
        with self.assertRaises(ValueError):
            synth(video_public_key=TEST_PUBLIC_KEY)



class ModuleIdsTests(unittest.TestCase):
    """The video signer answers only for the course's modules, read from course.yml in either entry style."""

    def test_the_real_course_has_ten_modules(self):
        self.assertEqual(module_ids(ROOT / "content" / "course.yml"), tuple(f"m{n}" for n in range(1, 11)))

    def test_one_line_and_block_entries(self):
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / "course.yml"
            p.write_text("modules:\n  - {id: m1, title: A}\n  - id: m2\n    title: B\n", encoding="utf-8")
            self.assertEqual(module_ids(p), ("m1", "m2"))

    def test_no_modules_stops(self):
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / "course.yml"
            p.write_text("title: x\n", encoding="utf-8")
            with self.assertRaises(SystemExit):
                module_ids(p)


if __name__ == "__main__":
    unittest.main()
