# Browser version on AWS (infra)

The browser version of Music ABC is a static site. AWS hosts it with no servers:

- **S3**: a private bucket holding `dist/web` (built by `npm run web:build`).
- **CloudFront**: serves the bucket over HTTPS with the security headers, and adds two small CloudFront Functions:
  - `sf/*`: picks the sound sample for an instrument and pitch (the same rules as the desktop app, `soundbank.web_sample_table`).
  - `api/anthropic/*`: forwards the learner's assistant calls to the Anthropic API. The page never names that host.
- No Lambda, no database. Tunes, books and progress stay in each browser.

The plan and the reasons are in `docs/plan/06-web-app-plan.md`.

## Files

| File | What it is |
|---|---|
| `app.py` | CDK app: reads `dist/web-infra/sample-table.json` and synthesizes the `MusicAbcWeb` stack |
| `stack.py` | The stack: bucket, functions, response headers, behaviours |
| `cloudfront/sample-fallback.js` | Sample lookup function (table written in at synth time) |
| `cloudfront/anthropic-rewrite.js` | Path rewrite for the assistant |
| `deploy.ps1` | Build, deploy, upload, invalidate |
| `tests/test_stack.py` | Checks on the synthesized template |
| `pyproject.toml`, `uv.lock` | Own Python project for CDK, separate from the app's lock file |

## Commands

```powershell
# checks (no AWS account needed)
uv run --project infra python -m unittest discover -s infra/tests
uv run --project infra python infra/app.py        # synthesizes into infra/cdk.out

# first time in an AWS account and region
npx --yes aws-cdk@2 bootstrap

# deploy (uses your AWS credentials and region)
powershell -NoProfile -ExecutionPolicy Bypass -File infra/deploy.ps1 -Profile <profile> -Region <region>
```

## Notes

- The distribution uses the default CloudFront certificate (`*.cloudfront.net`). A custom domain needs an ACM certificate in `us-east-1` and is not set up yet.
- The bucket is retained when the stack is deleted, so the site files are not lost by accident.
- CloudFront access logging is off: the assistant's requests carry the learner's key in a header, and that must not end up in logs.
- A CloudFront Function is capped at 10 KB; `tests/test_stack.py` checks the size.
