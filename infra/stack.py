"""The browser version of Music ABC on AWS: no servers, only storage and a CDN.

    browser -> CloudFront -> S3 (private bucket with the static site from `npm run web:build`)
                          -> api.anthropic.com, only under /api/anthropic/* (the learner's assistant calls)

CloudFront adds the security headers (the same content security policy the desktop server sends, plus HSTS),
runs two CloudFront Functions (the sound-sample fallback under /sf/, and the path rewrite for /api/anthropic/),
and forwards only the headers the assistant needs (no Origin, no cookies). The bucket is private and reached through
origin access control. Nothing here stores learner data: tunes, books and progress live in each browser.
"""

from __future__ import annotations

from pathlib import Path

import aws_cdk as cdk
from aws_cdk import aws_certificatemanager as acm
from aws_cdk import aws_cloudfront as cloudfront
from aws_cdk import aws_cloudfront_origins as origins
from aws_cdk import aws_route53 as route53
from aws_cdk import aws_route53_targets as targets
from aws_cdk import aws_s3 as s3
from constructs import Construct

HERE = Path(__file__).resolve().parent

# Must equal CSP in tools/lib/web-build.mjs (tests/js/web-build.test.js checks it).
CSP = (
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
    "img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self' data:; "
    "connect-src 'self'; object-src 'none'; frame-src 'none'; "
    "base-uri 'none'; form-action 'none'"
)
ANTHROPIC_PATH = "api/anthropic/*"
ANTHROPIC_HEADERS = ["x-api-key", "anthropic-version", "anthropic-beta", "content-type"]
SAMPLE_PATH = "sf/*"


def function_source(name: str, table: str | None = None) -> str:
    """The CloudFront Function source; the sample table is written in at synth time."""
    source = (HERE / "cloudfront" / name).read_text(encoding="utf-8")
    if table is not None:
        if "__SAMPLE_TABLE__" not in source:
            raise ValueError(f"{name} has no table placeholder")
        source = source.replace("__SAMPLE_TABLE__", table.strip())
    return source


class WebStack(cdk.Stack):
    def __init__(self, scope: Construct, construct_id: str, *, sample_table: Path,
                 domain_name: str | None = None, certificate_arn: str | None = None,
                 zone_name: str | None = None, hosted_zone_id: str | None = None, **kwargs) -> None:
        super().__init__(scope, construct_id, **kwargs)
        if domain_name and not (certificate_arn and zone_name and hosted_zone_id):
            raise ValueError("a custom domain needs certificate_arn, zone_name and hosted_zone_id")

        site = s3.Bucket(
            self, "Site",
            block_public_access=s3.BlockPublicAccess.BLOCK_ALL,
            encryption=s3.BucketEncryption.S3_MANAGED,
            enforce_ssl=True,
            removal_policy=cdk.RemovalPolicy.RETAIN,
        )
        site_origin = origins.S3BucketOrigin.with_origin_access_control(site)

        sample_fn = cloudfront.Function(
            self, "SampleFallback",
            code=cloudfront.FunctionCode.from_inline(
                function_source("sample-fallback.js", sample_table.read_text(encoding="utf-8"))),
            runtime=cloudfront.FunctionRuntime.JS_2_0,
        )
        anthropic_fn = cloudfront.Function(
            self, "AnthropicRewrite",
            code=cloudfront.FunctionCode.from_inline(function_source("anthropic-rewrite.js")),
            runtime=cloudfront.FunctionRuntime.JS_2_0,
        )

        headers = cloudfront.ResponseHeadersPolicy(
            self, "SecurityHeaders",
            security_headers_behavior=cloudfront.ResponseSecurityHeadersBehavior(
                content_security_policy=cloudfront.ResponseHeadersContentSecurityPolicy(
                    content_security_policy=CSP, override=True),
                content_type_options=cloudfront.ResponseHeadersContentTypeOptions(override=True),
                referrer_policy=cloudfront.ResponseHeadersReferrerPolicy(
                    referrer_policy=cloudfront.HeadersReferrerPolicy.NO_REFERRER, override=True),
                strict_transport_security=cloudfront.ResponseHeadersStrictTransportSecurity(
                    access_control_max_age=cdk.Duration.days(365), include_subdomains=True, override=True),
            ),
            custom_headers_behavior=cloudfront.ResponseCustomHeadersBehavior(custom_headers=[
                cloudfront.ResponseCustomHeader(
                    header="Cross-Origin-Resource-Policy", value="same-origin", override=True),
            ]),
        )

        assistant_request = cloudfront.OriginRequestPolicy(
            self, "AssistantRequest",
            header_behavior=cloudfront.OriginRequestHeaderBehavior.allow_list(*ANTHROPIC_HEADERS),
            query_string_behavior=cloudfront.OriginRequestQueryStringBehavior.all(),
            cookie_behavior=cloudfront.OriginRequestCookieBehavior.none(),
        )

        custom = {}
        if domain_name:
            # The certificate must be an ACM certificate in us-east-1 (a CloudFront requirement).
            custom = {
                "domain_names": [domain_name],
                "certificate": acm.Certificate.from_certificate_arn(self, "SiteCert", certificate_arn),
            }

        distribution = cloudfront.Distribution(
            self, "Distribution",
            comment="Music ABC (browser version)",
            default_root_object="index.html",
            price_class=cloudfront.PriceClass.PRICE_CLASS_100,
            minimum_protocol_version=cloudfront.SecurityPolicyProtocol.TLS_V1_2_2021,
            http_version=cloudfront.HttpVersion.HTTP2_AND_3,
            **custom,
            default_behavior=cloudfront.BehaviorOptions(
                origin=site_origin,
                viewer_protocol_policy=cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
                allowed_methods=cloudfront.AllowedMethods.ALLOW_GET_HEAD,
                cache_policy=cloudfront.CachePolicy.CACHING_OPTIMIZED,
                response_headers_policy=headers,
            ),
            additional_behaviors={
                SAMPLE_PATH: cloudfront.BehaviorOptions(
                    origin=site_origin,
                    viewer_protocol_policy=cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
                    allowed_methods=cloudfront.AllowedMethods.ALLOW_GET_HEAD,
                    cache_policy=cloudfront.CachePolicy.CACHING_OPTIMIZED,
                    response_headers_policy=headers,
                    function_associations=[cloudfront.FunctionAssociation(
                        function=sample_fn, event_type=cloudfront.FunctionEventType.VIEWER_REQUEST)],
                ),
                ANTHROPIC_PATH: cloudfront.BehaviorOptions(
                    origin=origins.HttpOrigin(
                        "api.anthropic.com", protocol_policy=cloudfront.OriginProtocolPolicy.HTTPS_ONLY),
                    viewer_protocol_policy=cloudfront.ViewerProtocolPolicy.HTTPS_ONLY,
                    allowed_methods=cloudfront.AllowedMethods.ALLOW_ALL,
                    cache_policy=cloudfront.CachePolicy.CACHING_DISABLED,
                    origin_request_policy=assistant_request,
                    response_headers_policy=headers,
                    function_associations=[cloudfront.FunctionAssociation(
                        function=anthropic_fn, event_type=cloudfront.FunctionEventType.VIEWER_REQUEST)],
                ),
            },
        )

        if domain_name:
            # Alias records in the existing public zone: the custom name points at the distribution.
            zone = route53.HostedZone.from_hosted_zone_attributes(
                self, "Zone", hosted_zone_id=hosted_zone_id, zone_name=zone_name)
            target = route53.RecordTarget.from_alias(targets.CloudFrontTarget(distribution))
            route53.ARecord(self, "SiteA", zone=zone, record_name=domain_name, target=target)
            route53.AaaaRecord(self, "SiteAaaa", zone=zone, record_name=domain_name, target=target)

        cdk.CfnOutput(self, "SiteBucket", value=site.bucket_name,
                      description="Upload dist/web here (infra/deploy.ps1 does it)")
        cdk.CfnOutput(self, "DistributionId", value=distribution.distribution_id)
        cdk.CfnOutput(self, "SiteUrl", value=f"https://{domain_name}/" if domain_name
                      else f"https://{distribution.distribution_domain_name}/")
