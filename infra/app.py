"""CDK app for the browser version. Synthesize with `uv run --project infra python infra/app.py` after
`npm run web:build` (it reads dist/web-infra/sample-table.json). Deploy with infra/deploy.ps1."""

from __future__ import annotations

import os
import sys
from pathlib import Path

import aws_cdk as cdk

sys.path.insert(0, str(Path(__file__).resolve().parent))

from stack import WebStack  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]


def main() -> None:
    # The CDK CLI sets CDK_OUTDIR and reads the manifest from it; a bare `python infra/app.py` uses infra/cdk.out.
    outdir = os.environ.get("CDK_OUTDIR") or str(Path(__file__).resolve().parent / "cdk.out")
    app = cdk.App(outdir=outdir)
    table = ROOT / "dist" / "web-infra" / "sample-table.json"
    if not table.is_file():
        raise SystemExit("dist/web-infra/sample-table.json is missing: run npm run web:build first")
    # Custom domain: a subdomain of gratiosoft.com in the Route53 zone of the same account. The certificate
    # is an ACM certificate in us-east-1 for that name (CloudFront needs it there).
    WebStack(
        app, "MusicAbcWeb", sample_table=table,
        domain_name="abcmusic.gratiosoft.com",
        certificate_arn="arn:aws:acm:us-east-1:546135990880:certificate/88659d48-b858-47c5-9660-d8f7faedea43",
        zone_name="gratiosoft.com",
        hosted_zone_id="Z0823214111O4LUA5A3OQ",
    )
    app.synth()


if __name__ == "__main__":
    main()
