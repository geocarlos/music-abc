# Deploys the browser version of Music ABC: make sure the video signing key exists, build the site, deploy the stack
# (S3 buckets, CloudFront, the video link Lambda), upload dist/web to the bucket and invalidate the CloudFront cache.
# The videos themselves are uploaded by video/publish.py --upload, after this.
#
# Usage (from the repository root):
#   powershell -NoProfile -ExecutionPolicy Bypass -File infra/deploy.ps1 [-Profile <aws profile>] [-Region <region>]
# First time in an account and region only: npx --yes aws-cdk@2 bootstrap (see infra/README.md).
param(
  [string]$Profile = '',
  [string]$Region = ''
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$awsArgs = @()
if ($Profile) { $awsArgs += @('--profile', $Profile) }
if ($Region) { $env:AWS_REGION = $Region; $env:CDK_DEFAULT_REGION = $Region }

$keyArgs = @()
if ($Profile) { $keyArgs += @('--profile', $Profile) }
if ($Region) { $keyArgs += @('--region', $Region) }
Write-Host '0/4 video signing key (node infra/video-keys.mjs ensure)'
node infra/video-keys.mjs ensure @keyArgs
if ($LASTEXITCODE -ne 0) { throw 'video-keys failed' }

Write-Host '1/4 building the site (npm run web:build)'
npm run web:build
if ($LASTEXITCODE -ne 0) { throw 'web:build failed' }

Write-Host '2/4 deploying the stack (cdk deploy)'
$outputs = Join-Path $root 'infra\cdk-outputs.json'
npx --yes aws-cdk@2 deploy MusicAbcWeb --app 'uv run --project infra python infra/app.py' `
  --outputs-file $outputs --require-approval never @awsArgs
if ($LASTEXITCODE -ne 0) { throw 'cdk deploy failed' }
$stack = (Get-Content $outputs -Raw | ConvertFrom-Json).MusicAbcWeb

Write-Host "3/4 uploading dist/web to s3://$($stack.SiteBucket)"
aws s3 sync (Join-Path $root 'dist\web') "s3://$($stack.SiteBucket)" --delete @awsArgs
if ($LASTEXITCODE -ne 0) { throw 'upload failed' }

Write-Host "4/4 invalidating the CloudFront cache ($($stack.DistributionId))"
aws cloudfront create-invalidation --distribution-id $stack.DistributionId --paths '/*' @awsArgs | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'invalidation failed' }

Write-Host "Deployed: $($stack.SiteUrl)"
