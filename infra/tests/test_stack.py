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

from stack import CSP, WebStack  # noqa: E402

# Same shape as soundbank.web_sample_table(): [representative, low, high] per instrument.
TABLE = {
    "piano": ["acoustic_grand_piano", 21, 108],
    "percussion": ["percussion", 27, 87],
    "instruments": {"violin": ["violin", 53, 103], "accordion": ["accordion", 29, 96]},
}


def synth() -> Template:
    with tempfile.TemporaryDirectory() as tmp:
        table = Path(tmp) / "sample-table.json"
        table.write_text(json.dumps(TABLE), encoding="utf-8")
        app = cdk.App()
        stack = WebStack(app, "Test", sample_table=table)
        return Template.from_stack(stack)


class WebStackTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.t = synth()
        cls.dist = next(iter(cls.t.find_resources("AWS::CloudFront::Distribution").values()))["Properties"]["DistributionConfig"]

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


if __name__ == "__main__":
    unittest.main()
