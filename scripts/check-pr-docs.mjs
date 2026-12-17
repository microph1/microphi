#!/usr/bin/env node
// The docs half of the PR pre-flight checklist (AGENTS.md), as a CI gate.
//
//   node scripts/check-pr-docs.mjs [base]    base defaults to origin/master
//
// A PR that changes the source of a published package must change its
// README.md or AGENTS.md too. When a change needs no docs (an internal fix, a
// refactor), the PR carries the `docs-not-needed` label: CI passes it in
// PR_LABELS. A flux README change with no website change is a warning, since
// the site explains much of the same API.

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import process from 'node:process';

const SKIP_LABEL = 'docs-not-needed';
const base = process.argv[2] ?? 'origin/master';

const labels = (process.env.PR_LABELS ?? '').split(',').map((label) => label.trim()).filter(Boolean);
if (labels.includes(SKIP_LABEL)) {
  console.log(`label "${SKIP_LABEL}": docs check skipped`);
  process.exit(0);
}

const changed = execFileSync('git', ['diff', '--name-only', `${base}...HEAD`], { encoding: 'utf8' })
  .split('\n')
  .filter(Boolean);

/** a package's source file whose change can reach consumers: not a spec, not test data */
const isSource = (file) => /^packages\/[^/]+\/src\//.test(file) && !/\.spec\.[cm]?[jt]s$|\/__fixtures__\//.test(file);

const packages = new Set(changed.filter(isSource).map((file) => file.split('/')[1]));
const missing = [];

for (const name of packages) {
  const manifest = `packages/${name}/package.json`;
  if (!existsSync(manifest) || JSON.parse(readFileSync(manifest, 'utf8')).private) {
    continue;
  }
  const documented = changed.includes(`packages/${name}/README.md`) || changed.includes(`packages/${name}/AGENTS.md`);
  if (!documented) {
    missing.push(name);
  }
}

if (changed.includes('packages/flux/README.md') && !changed.some((file) => file.startsWith('apps/flux-showcase/src/'))) {
  console.log('::warning::packages/flux/README.md changed but the website (apps/flux-showcase/src) did not: check the pages that explain the same API.');
}

if (missing.length > 0) {
  for (const name of missing) {
    console.log(`::error::packages/${name}/src changed, but neither packages/${name}/README.md nor packages/${name}/AGENTS.md did.`);
  }
  console.log(`Walk the "Pre-flight Checklist Before Opening PRs" in AGENTS.md (README, AGENTS.md, ERRORS.md, website, agent docs). If the change really needs no docs, add the "${SKIP_LABEL}" label to the PR.`);
  process.exit(1);
}

console.log(packages.size > 0 ? `docs changed with the source of: ${[...packages].join(', ')}` : 'no package source changed');
