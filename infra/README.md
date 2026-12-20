# Browser version on AWS (infra)

The browser version of Music ABC is a static site. AWS hosts it with no servers:

- **S3**: a private bucket holding `dist/web` (built by `npm run web:build`).
- **CloudFront**: serves the bucket over HTTPS with the security headers, and adds two small CloudFront Functions:
  - `sf/*`: picks the sound sample for an instrument and pitch (the same rules as the desktop app, `soundbank.web_sample_table`).
  - `api/anthropic/*`: forwards the learner's assistant calls to the Anthropic API. The page never names that host.
- **Video tutorials** (`docs/plan/07-video-tutorials-plan.md`): a second private bucket, served at `videos/*` only with a
  CloudFront signed URL, and a small Lambda at `api/video/*` that signs a 6-hour link for one module. The Lambda is
  reachable only through CloudFront (function URL with origin access control). These pieces are added once the signing
  key exists (`infra/keys/video-public.pem`).
- No database. Tunes, books and progress stay in each browser.

The plan and the reasons are in `docs/plan/06-web-app-plan.md`.

## Files

| File | What it is |
|---|---|
| `app.py` | CDK app: reads `dist/web-infra/sample-table.json` and synthesizes the `MusicAbcWeb` stack |
| `stack.py` | The stack: bucket, functions, response headers, behaviours |
| `cloudfront/sample-fallback.js` | Sample lookup function (table written in at synth time) |
| `cloudfront/anthropic-rewrite.js` | Path rewrite for the assistant |
| `lambda/video-link/` | The video link Lambda (Node.js, no dependencies): `index.mjs` handler, `sign.mjs` signer (tested in `tests/js/video-link.test.js`) |
| `video-keys.mjs` | Creates the signing key pair: private key in SSM (`/musicabc/video-signing-key`, SecureString), public key in `keys/video-public.pem` |
| `keys/video-public.pem` | The public signing key (committed after the first deploy; public keys are safe to share) |
| `deploy.ps1` | Signing key, build, deploy, upload, invalidate |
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

## Video tutorials

```powershell
# deploy.ps1 runs this first; on the first run it creates the key pair (commit keys/video-public.pem afterwards)
node infra/video-keys.mjs ensure --profile <profile> --region <region>
# then upload the videos (see video/README.md)
python video/publish.py all --upload --profile <profile> --region <region>
```

- **Rotating the key** (every link stops working at once): `node infra/video-keys.mjs rotate ...`, then run
  `infra/deploy.ps1` right away, then commit the new public key. Between the two steps new links fail, because
  CloudFront still has the old public key.
- **Cost limits:** set `MUSICABC_VIDEO_CONCURRENCY` (for example 5) before deploying to reserve, and so cap, the Lambda's
  concurrency. A new account may have too little concurrency to reserve any, so it is off by default. A budget alarm on the
  account is recommended.
- Links are open to anyone who uses the app (there are no accounts). See the plan, section 2.2.

## Notes

- The distribution uses the default CloudFront certificate (`*.cloudfront.net`). A custom domain needs an ACM certificate in `us-east-1` and is not set up yet.
- The bucket is retained when the stack is deleted, so the site files are not lost by accident.
- CloudFront access logging is off: the assistant's requests carry the learner's key in a header, and that must not end up in logs.
- A CloudFront Function is capped at 10 KB; `tests/test_stack.py` checks the size.
