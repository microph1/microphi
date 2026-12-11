#!/usr/bin/env bash
# One-time (and repeatable) setup of the distribution behind www.microphi.io
# and microphi.io: publishes deploy/rewrite-index.js as a CloudFront Function
# on viewer requests (apex to www redirect, index.html for page paths), serves
# both hosts on one certificate, and answers missing files with /404.html and
# a 404 instead of the SPA fallback to /index.html with a 200.
#
#   SITE_CERTIFICATE=arn:aws:acm:us-east-1:... deploy/configure-distribution.sh
set -euo pipefail

DISTRIBUTION="${SITE_DISTRIBUTION:-E1UQKHKVA4KQ4O}"
FUNCTION="${SITE_FUNCTION:-microphi-www-rewrite-index}"
# microphi.io and *.microphi.io: the apex is served (as a redirect to www) too
CERTIFICATE="${SITE_CERTIFICATE:?the ACM certificate (us-east-1) for microphi.io and *.microphi.io}"
cd "$(dirname "$0")"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

# the function: create it, or update its code
if etag="$(aws cloudfront describe-function --name "$FUNCTION" --query ETag --output text 2>/dev/null)"; then
  etag="$(aws cloudfront update-function --name "$FUNCTION" --if-match "$etag" \
    --function-config Comment="apex redirect and index.html for page paths",Runtime=cloudfront-js-2.0 \
    --function-code fileb://rewrite-index.js --query ETag --output text)"
else
  etag="$(aws cloudfront create-function --name "$FUNCTION" \
    --function-config Comment="apex redirect and index.html for page paths",Runtime=cloudfront-js-2.0 \
    --function-code fileb://rewrite-index.js --query ETag --output text)"
fi
arn="$(aws cloudfront publish-function --name "$FUNCTION" --if-match "$etag" \
  --query FunctionSummary.FunctionMetadata.FunctionARN --output text)"

# the distribution: attach the function, replace the error responses
aws cloudfront get-distribution-config --id "$DISTRIBUTION" > "$tmp/current.json"
jq --arg arn "$arn" --arg cert "$CERTIFICATE" '.DistributionConfig
  | .Aliases = { Quantity: 2, Items: ["www.microphi.io", "microphi.io"] }
  | .ViewerCertificate.ACMCertificateArn = $cert
  | .ViewerCertificate.Certificate = $cert
  | .DefaultCacheBehavior.FunctionAssociations = { Quantity: 1, Items: [{ FunctionARN: $arn, EventType: "viewer-request" }] }
  | .CustomErrorResponses = { Quantity: 2, Items: [
      { ErrorCode: 403, ResponsePagePath: "/404.html", ResponseCode: "404", ErrorCachingMinTTL: 60 },
      { ErrorCode: 404, ResponsePagePath: "/404.html", ResponseCode: "404", ErrorCachingMinTTL: 60 }
    ] }' "$tmp/current.json" > "$tmp/config.json"

aws cloudfront update-distribution --id "$DISTRIBUTION" \
  --if-match "$(jq -r .ETag "$tmp/current.json")" \
  --distribution-config "file://$tmp/config.json" \
  --query 'Distribution.Status' --output text
