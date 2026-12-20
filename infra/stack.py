"""The browser version of Music ABC on AWS: no servers, only storage and a CDN.

    browser -> CloudFront -> S3 (private bucket with the static site from `npm run web:build`)
                          -> api.anthropic.com, only under /api/anthropic/* (the learner's assistant calls)
                          -> S3 (private bucket with the video tutorials), only under /videos/*, signed URLs only
                          -> Lambda (function URL), only under /api/video/*: signs a link to one video

The video pieces (docs/plan/07-video-tutorials-plan.md) are added when a public signing key is given: the bucket,
the CloudFront public key and key group, the two paths, and the signing Lambda. The private key is in SSM Parameter
Store (infra/video-keys.mjs creates it), never in the template.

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
from aws_cdk import aws_iam as iam
from aws_cdk import aws_lambda as lambda_
from aws_cdk import aws_logs as logs
from aws_cdk import aws_route53 as route53
from aws_cdk import aws_route53_targets as targets
from aws_cdk import aws_s3 as s3
from constructs import Construct

HERE = Path(__file__).resolve().parent

# Must equal CSP in tools/lib/web-build.mjs (tests/js/web-build.test.js checks it). The desktop copy adds the video site.
CSP = (
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
    "img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self' data:; "
    "connect-src 'self'; object-src 'none'; frame-src 'none'; "
    "base-uri 'none'; form-action 'none'"
)
ANTHROPIC_PATH = "api/anthropic/*"
ANTHROPIC_HEADERS = ["x-api-key", "anthropic-version", "anthropic-beta", "content-type"]
SAMPLE_PATH = "sf/*"
VIDEO_PATH = "videos/*"
VIDEO_LINK_PATH = "api/video/*"
VIDEO_KEY_PARAMETER = "/musicabc/video-signing-key"  # infra/video-keys.mjs PARAMETER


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
                 zone_name: str | None = None, hosted_zone_id: str | None = None,
                 video_public_key: str | None = None, video_ids: tuple[str, ...] = (),
                 video_concurrency: int | None = None, **kwargs) -> None:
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
                # Browsers ask again (a cheap 304 when nothing changed) before using a stored file, so a deploy reaches
                # them at once. Without it they guessed a lifetime and ran an old player.js beside a new lesson view.
                # A response that sets its own Cache-Control keeps it.
                cloudfront.ResponseCustomHeader(header="Cache-Control", value="no-cache", override=False),
            ]),
        )

        assistant_request = cloudfront.OriginRequestPolicy(
            self, "AssistantRequest",
            header_behavior=cloudfront.OriginRequestHeaderBehavior.allow_list(*ANTHROPIC_HEADERS),
            query_string_behavior=cloudfront.OriginRequestQueryStringBehavior.all(),
            cookie_behavior=cloudfront.OriginRequestCookieBehavior.none(),
        )

        extra_behaviors = {}
        video_bucket = None
        if video_public_key:
            video_bucket, extra_behaviors = self._videos(
                video_public_key, video_ids, domain_name, headers, video_concurrency)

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
                **extra_behaviors,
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
        if video_bucket is not None:
            cdk.CfnOutput(self, "VideoBucket", value=video_bucket.bucket_name,
                          description="Video tutorials go here under videos/<id>/ (video/publish.py does it)")
        cdk.CfnOutput(self, "SiteUrl", value=f"https://{domain_name}/" if domain_name
                      else f"https://{distribution.distribution_domain_name}/")

    def _videos(self, public_key_pem: str, video_ids: tuple[str, ...], domain_name: str | None,
                site_headers: cloudfront.ResponseHeadersPolicy, concurrency: int | None):
        """The video bucket, served only with a signed URL, and the Lambda that signs one. Returns the bucket and
        the two extra behaviours."""
        if not video_ids:
            raise ValueError("video_ids must list the course modules that may have a video")
        videos = s3.Bucket(
            self, "Videos",  # name generated by CloudFormation (owner decision D1), so it never clashes
            block_public_access=s3.BlockPublicAccess.BLOCK_ALL,
            encryption=s3.BucketEncryption.S3_MANAGED,
            enforce_ssl=True,
            removal_policy=cdk.RemovalPolicy.RETAIN,
        )
        key = cloudfront.PublicKey(self, "VideoSigningKey", encoded_key=public_key_pem,
                                   comment="Music ABC: verifies signed video links")
        key_group = cloudfront.KeyGroup(self, "VideoKeyGroup", items=[key])

        # The desktop page runs on http://127.0.0.1:<port>, so the chunks and captions are fetched cross-origin:
        # CORS for any origin without credentials (the signature is in the query string) and a cross-origin CORP.
        video_headers = cloudfront.ResponseHeadersPolicy(
            self, "VideoHeaders",
            cors_behavior=cloudfront.ResponseHeadersCorsBehavior(
                access_control_allow_credentials=False,
                access_control_allow_headers=["*"],
                access_control_allow_methods=["GET", "HEAD"],
                access_control_allow_origins=["*"],
                access_control_max_age=cdk.Duration.days(1),
                origin_override=True,
            ),
            security_headers_behavior=cloudfront.ResponseSecurityHeadersBehavior(
                content_type_options=cloudfront.ResponseHeadersContentTypeOptions(override=True),
                referrer_policy=cloudfront.ResponseHeadersReferrerPolicy(
                    referrer_policy=cloudfront.HeadersReferrerPolicy.NO_REFERRER, override=True),
                strict_transport_security=cloudfront.ResponseHeadersStrictTransportSecurity(
                    access_control_max_age=cdk.Duration.days(365), include_subdomains=True, override=True),
            ),
            custom_headers_behavior=cloudfront.ResponseCustomHeadersBehavior(custom_headers=[
                cloudfront.ResponseCustomHeader(
                    header="Cross-Origin-Resource-Policy", value="cross-origin", override=True),
            ]),
        )

        log_group = logs.LogGroup(self, "VideoLinkLogs", retention=logs.RetentionDays.ONE_MONTH,
                                  removal_policy=cdk.RemovalPolicy.DESTROY)
        fn = lambda_.Function(
            self, "VideoLink",
            runtime=lambda_.Runtime.NODEJS_22_X,
            handler="index.handler",
            code=lambda_.Code.from_asset(str(HERE / "lambda" / "video-link")),
            memory_size=128,
            timeout=cdk.Duration.seconds(5),
            log_group=log_group,
            reserved_concurrent_executions=concurrency,
            environment={
                "KEY_PARAMETER": VIDEO_KEY_PARAMETER,
                "KEY_PAIR_ID": key.public_key_id,
                "VIDEO_IDS": ",".join(video_ids),
                "SITE_HOST": domain_name or "*",
            },
            description="Music ABC: signs a link to one video tutorial",
        )
        fn.add_to_role_policy(iam.PolicyStatement(
            actions=["ssm:GetParameter"],
            resources=[self.format_arn(service="ssm", resource="parameter",
                                       resource_name=VIDEO_KEY_PARAMETER.lstrip("/"))],
        ))
        url = fn.add_function_url(auth_type=lambda_.FunctionUrlAuthType.AWS_IAM)

        behaviors = {
            VIDEO_PATH: cloudfront.BehaviorOptions(
                origin=origins.S3BucketOrigin.with_origin_access_control(videos),
                viewer_protocol_policy=cloudfront.ViewerProtocolPolicy.HTTPS_ONLY,
                # Plain GETs only (hls.js sends no custom headers, so the browser makes no preflight); CloudFront adds
                # the CORS headers itself, so S3 needs no CORS rules and never sees the Origin header.
                allowed_methods=cloudfront.AllowedMethods.ALLOW_GET_HEAD,
                # The cache key leaves out the query string, so every learner's signed request shares one cached copy.
                cache_policy=cloudfront.CachePolicy.CACHING_OPTIMIZED,
                response_headers_policy=video_headers,
                trusted_key_groups=[key_group],
            ),
            VIDEO_LINK_PATH: cloudfront.BehaviorOptions(
                origin=origins.FunctionUrlOrigin.with_origin_access_control(url),
                viewer_protocol_policy=cloudfront.ViewerProtocolPolicy.HTTPS_ONLY,
                allowed_methods=cloudfront.AllowedMethods.ALLOW_GET_HEAD,
                cache_policy=cloudfront.CachePolicy.CACHING_DISABLED,
                response_headers_policy=site_headers,
            ),
        }
        return videos, behaviors
