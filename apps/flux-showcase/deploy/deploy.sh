#!/usr/bin/env bash
# Publishes dist/ (npm run build:ssg) to www.microphi.io: S3 behind CloudFront.
#
#   npm run deploy            # after npm run build:ssg
#
# Hashed bundles under assets/ are cached for a year; everything else (pages,
# llms.txt, errors.json, the embeddable element) revalidates on every request.
set -euo pipefail

BUCKET="${SITE_BUCKET:-mp-microphi-website}"
DISTRIBUTION="${SITE_DISTRIBUTION:-E1UQKHKVA4KQ4O}"
cd "$(dirname "$0")/.."

if ! grep -q shadowrootmode dist/index.html; then
  echo "dist/ is not prerendered: run npm run build:ssg first" >&2
  exit 1
fi

# new bundles first, so no page ever points at a file that is not there yet
aws s3 sync dist/assets "s3://$BUCKET/assets" \
  --cache-control "public, max-age=31536000, immutable"

aws s3 sync dist "s3://$BUCKET" --delete --exclude "assets/*" \
  --cache-control "public, max-age=0, must-revalidate"

# then drop the bundles no page refers to any more
aws s3 sync dist/assets "s3://$BUCKET/assets" --delete \
  --cache-control "public, max-age=31536000, immutable"

aws cloudfront create-invalidation --distribution-id "$DISTRIBUTION" --paths "/*" \
  --query 'Invalidation.Id' --output text
