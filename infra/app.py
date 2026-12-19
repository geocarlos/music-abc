"""CDK app for the browser version. Synthesize with `uv run --project infra python infra/app.py` after
`npm run web:build` (it reads dist/web-infra/sample-table.json). Deploy with infra/deploy.ps1."""

from __future__ import annotations

import sys
from pathlib import Path

import aws_cdk as cdk

sys.path.insert(0, str(Path(__file__).resolve().parent))

from stack import WebStack  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]


def main() -> None:
    app = cdk.App(outdir=str(Path(__file__).resolve().parent / "cdk.out"))
    table = ROOT / "dist" / "web-infra" / "sample-table.json"
    if not table.is_file():
        raise SystemExit("dist/web-infra/sample-table.json is missing: run npm run web:build first")
    WebStack(app, "MusicAbcWeb", sample_table=table)
    app.synth()


if __name__ == "__main__":
    main()
