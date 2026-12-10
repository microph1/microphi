#!/usr/bin/env node
// Generates errors.json, the machine-readable error catalog, from ERRORS.md.
//
//   node scripts/build-errors.mjs          writes errors.json
//   node scripts/build-errors.mjs --check  exits 1 when errors.json is stale
//
// ERRORS.md stays the source of truth: every entry is `## FLUXnnn`, an optional
// `**No longer thrown ...**` paragraph, a bold one-line title, the cause, and a
// paragraph starting with `Fix:`.

import { readFileSync, writeFileSync } from 'node:fs';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

/** keep in step with DOCS in src/lib/errors.ts: errors.spec.ts checks it against FluxError's message */
export const DOCS = 'https://github.com/microph1/microphi/blob/master/packages/flux/ERRORS.md';

const bold = /^\*\*(.+)\*\*$/s;

/**
 * @param {string} markdown the content of ERRORS.md
 * @returns {{ code: string, title: string, status: 'thrown' | 'logged' | 'retired', retired?: string, cause: string, fix: string, docs: string }[]}
 */
export function parseErrors(markdown) {
  const sections = markdown.split(/^## /m).slice(1);

  return sections.map((section) => {
    const [heading, ...rest] = section.split('\n');
    const code = heading.trim();
    if (!/^FLUX\d{3}$/.test(code)) {
      throw new Error(`ERRORS.md: unexpected heading "## ${heading}"`);
    }

    const paragraphs = rest.join('\n').split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);

    let retired;
    if (paragraphs[0]?.startsWith('**No longer thrown')) {
      // "**No longer thrown since X:** what replaced it."
      retired = paragraphs.shift().replace(/\*\*/g, '');
    }

    const title = paragraphs.shift()?.match(bold)?.[1];
    if (!title) {
      throw new Error(`ERRORS.md: ${code} has no bold title paragraph`);
    }

    const fixAt = paragraphs.findIndex((p) => p.startsWith('Fix:'));
    if (fixAt < 0) {
      throw new Error(`ERRORS.md: ${code} has no "Fix:" paragraph`);
    }

    const cause = paragraphs.slice(0, fixAt).join('\n\n');
    const fixText = paragraphs.slice(fixAt).join('\n\n').replace(/^Fix:\s*/, '');
    const fix = fixText.charAt(0).toUpperCase() + fixText.slice(1);
    const status = retired ? 'retired' : /reported with `console\.error`, not thrown/i.test(cause) ? 'logged' : 'thrown';

    return {
      code,
      title,
      status,
      ...(retired ? { retired } : {}),
      cause,
      fix,
      docs: `${DOCS}#${code.toLowerCase()}`,
    };
  });
}

/** the content errors.json must have */
export function buildCatalog() {
  const errors = parseErrors(readFileSync(`${root}/ERRORS.md`, 'utf8'));
  const catalog = {
    $comment: 'Generated from ERRORS.md by scripts/build-errors.mjs; do not edit.',
    package: '@microphi/flux',
    errorClass: 'FluxError',
    statuses: {
      thrown: 'thrown as a FluxError (error.code is the code)',
      logged: 'reported with console.error, execution continues',
      retired: 'no longer produced by the current version',
    },
    errors,
  };
  return JSON.stringify(catalog, null, 2) + '\n';
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const target = `${root}/errors.json`;
  const expected = buildCatalog();

  if (process.argv.includes('--check')) {
    let current = '';
    try {
      current = readFileSync(target, 'utf8');
    } catch {
      // missing counts as stale
    }
    if (current !== expected) {
      console.error('errors.json is stale: run `node scripts/build-errors.mjs` in packages/flux');
      process.exit(1);
    }
  } else {
    writeFileSync(target, expected);
  }
}
