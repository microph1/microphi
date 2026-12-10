#!/usr/bin/env node
// Builds the agent-facing docs from the package docs, so they cannot drift:
//
//   public/llms.txt                         the llmstxt.org index
//   public/llms-full.txt                    the complete reference, one file
//   public/errors.json                      a copy of packages/flux/errors.json
//   plugins/flux/skills/flux/reference.md   llms-full.txt, bundled with the Claude Code skill
//   plugins/flux/skills/explain-error/errors.md  the FLUX and DI error catalogs, for /flux:explain-error
//
//   node scripts/build-llms.mjs          writes them
//   node scripts/build-llms.mjs --check  exits 1 when any of them is stale
//
// Sources: the READMEs, AGENTS.md and ERRORS.md of flux, di and
// flux-language-service, scripts/llms/intro.md, and the example files it
// includes with `<!-- include: path/from/repo/root -->`.

import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '../../..');

const GITHUB = 'https://github.com/microph1/microphi';
const blob = (path) => `${GITHUB}/blob/master/${path}`;
const tree = (path) => `${GITHUB}/tree/master/${path}`;

const read = (path) => readFileSync(join(repo, path), 'utf8');

/** shifts the markdown headings outside code fences by `levels` */
function shiftHeadings(markdown, levels) {
  let fenced = false;
  return markdown.split('\n').map((line) => {
    if (/^\s*```/.test(line)) {
      fenced = !fenced;
      return line;
    }
    return !fenced && /^#{1,6} /.test(line) ? '#'.repeat(levels) + line : line;
  }).join('\n');
}

/** rewrites links relative to `fromDir` (repo path) to GitHub URLs, so they work out of context */
function absoluteLinks(markdown, fromDir) {
  return markdown.replace(/\]\((?!https?:|#|mailto:)([^)\s]+)\)/g, (match, target) => {
    const [path, anchor] = target.split('#');
    const full = relative(repo, resolve(repo, fromDir, path));
    const url = existsSync(join(repo, full)) && statSync(join(repo, full)).isDirectory() ? tree(full) : blob(full);
    return `](${url}${anchor ? `#${anchor}` : ''})`;
  });
}

/** a package doc without its H1 title and badges, headings shifted, links absolute */
function section(path, levels, { dropUntil } = {}) {
  let markdown = read(path);
  // drop the H1 and anything before the first H2 that is only a badge line or a title
  markdown = markdown.replace(/^# .*\n/, '');
  if (dropUntil) {
    markdown = markdown.slice(markdown.indexOf(dropUntil));
  }
  return shiftHeadings(absoluteLinks(markdown.trim(), dirname(path)), levels);
}

/** only the `## heading` section of a markdown file, without the heading */
function onlySection(path, heading, levels) {
  const markdown = read(path);
  const start = markdown.indexOf(`\n${heading}\n`);
  if (start < 0) {
    throw new Error(`${path}: no "${heading}" section`);
  }
  const body = markdown.slice(start + heading.length + 2);
  const end = body.search(/^## /m);
  return shiftHeadings(absoluteLinks((end < 0 ? body : body.slice(0, end)).trim(), dirname(path)), levels);
}

function withIncludes(markdown) {
  return markdown.replace(/^<!-- include: (\S+) -->$/gm, (match, path) => {
    const language = path.endsWith('.ts') ? 'typescript' : '';
    return `\`\`\`${language}\n${read(path).trimEnd()}\n\`\`\``;
  });
}

const SUMMARY = 'flux (`@microphi/flux`) is an experimental web-component framework for TypeScript: every component is a native custom element with its own shadow DOM, declared with Angular-like decorators (`@Component`, `@Input`, `@Output`, `@ViewChild`, `@HostListener`, `@HydrateFrom`) and wired with the `@microphi/di` container. Templates use `{{ }}`, `[prop]`, `(event)`, `#ref`, `fx-for` and `fx-if`/`fx-else`, compile once without `eval`, and are type-checked by `flux-check`. It ships a History API router.';

export function buildFull() {
  const parts = [
    '# @microphi/flux: complete reference for coding agents',
    `> ${SUMMARY}`,
    `Generated from the package docs in ${GITHUB} (packages/flux, packages/di, packages/flux-language-service) by apps/flux-showcase/scripts/build-llms.mjs. It is self-contained: everything needed to write, check and test flux code is below.`,
    [
      'Contents:',
      '',
      '1. Start here: workflow, project setup, component anatomy, testing',
      '2. Rules and common mistakes (flux, then di)',
      '3. flux reference: components, template syntax, rendering, decorators, lifecycle, routing',
      '4. flux-check: type-checking templates',
      '5. @microphi/di: services, injection, aspects, TestBed and Mocked',
      '6. Error catalog: every FLUX and DI code, cause and fix',
    ].join('\n'),
    withIncludes(readFileSync(join(here, 'llms/intro.md'), 'utf8').trim()),
    '## Rules and common mistakes',
    section('packages/flux/AGENTS.md', 1, { dropUntil: '## Rules' }).replace(/^### Rules\n\n/, ''),
    '### @microphi/di rules',
    section('packages/di/AGENTS.md', 2, { dropUntil: '## Rules' }).replace(/^#### Rules\n\n/, ''),
    '## flux reference',
    section('packages/flux/README.md', 1, { dropUntil: '## Install' }),
    '## flux-check: type-checking templates',
    'Part of `@microphi/flux-language-service` (developed in the microphi repository, not published to npm yet: inside that repository the `flux-check` binary is linked by `npm install` once the package is built).',
    onlySection('packages/flux-language-service/README.md', '## `flux-check`', 1),
    '## @microphi/di: services, injection, testing',
    section('packages/di/README.md', 1, { dropUntil: '## Install' }),
    '## Error catalog',
    '### @microphi/flux',
    section('packages/flux/ERRORS.md', 2),
    '### @microphi/di',
    section('packages/di/ERRORS.md', 2),
  ];
  return parts.join('\n\n') + '\n';
}

/** the FLUX and DI error catalogs, for the explain-error skill */
export function buildErrors() {
  return [
    '# Error catalog: @microphi/flux and @microphi/di',
    `Generated from packages/flux/ERRORS.md and packages/di/ERRORS.md in ${GITHUB} by apps/flux-showcase/scripts/build-llms.mjs.`,
    '## @microphi/flux',
    section('packages/flux/ERRORS.md', 1),
    '## @microphi/di',
    section('packages/di/ERRORS.md', 1),
  ].join('\n\n') + '\n';
}

export function buildIndex() {
  return `# @microphi/flux

> ${SUMMARY}

Before writing flux code: it is not Angular (no NgModules, zones, \`*ngIf\` or constructor injection into components), it needs \`"experimentalDecorators": true\`, components get services through \`injector()\` in \`fxOnInit\`, every property a template reads must be initialised, and every template should pass \`flux-check -p tsconfig.json\`. Errors carry a code (\`FLUX003\`, \`DI002\`) with a documented cause and fix.

## Docs

- [Complete reference](/llms-full.txt): everything below in one self-contained file: setup, a tested component and its test, rules and common mistakes, template syntax, lifecycle, router, flux-check, DI and testing, every error code
- [Rules for coding agents](${blob('packages/flux/AGENTS.md')}): the do's and don'ts, shipped in the npm package as AGENTS.md
- [flux README](${blob('packages/flux/README.md')}): the full API: components, template syntax, rendering, decorators, lifecycle, routing
- [flux-check](${blob('packages/flux-language-service/README.md')}): the template type-checker and what it checks
- [@microphi/di README](${blob('packages/di/README.md')}): injection, providers, aspects, TestBed and Mocked
- [Worked examples](${tree('packages/flux/examples')}): components, a service and their jest tests, type-checked with flux-check and run in flux's test suite

## Errors

- [Error catalog (JSON)](/errors.json): every FLUX code with title, status, cause, fix and docs link; also in the npm package as \`@microphi/flux/errors.json\`
- [flux errors](${blob('packages/flux/ERRORS.md')}): the same catalog as markdown
- [di errors](${blob('packages/di/ERRORS.md')}): the DI codes

## Tools

- [Claude Code plugin](${tree('plugins/flux')}): a flux skill (rules, API, workflow) plus \`/flux:new-component\` and \`/flux:explain-error\`; install with \`claude plugin marketplace add microph1/microphi\` and \`claude plugin install flux@microphi\`
- [For AI agents](/agents): this page's human-readable counterpart

## Optional

- [Playground](/playground): write and run a flux component in the browser
- [Router page](/router): the router, live
- [Showcase source](${tree('apps/flux-showcase')}): this site, a flux app
`;
}

export function outputs() {
  const full = buildFull();
  return {
    'apps/flux-showcase/public/llms.txt': buildIndex(),
    'apps/flux-showcase/public/llms-full.txt': full,
    'apps/flux-showcase/public/errors.json': read('packages/flux/errors.json'),
    'plugins/flux/skills/flux/reference.md': full,
    'plugins/flux/skills/explain-error/errors.md': buildErrors(),
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes('--check');
  const stale = [];

  for (const [path, content] of Object.entries(outputs())) {
    const target = join(repo, path);
    if (check) {
      if (!existsSync(target) || readFileSync(target, 'utf8') !== content) {
        stale.push(path);
      }
    } else {
      writeFileSync(target, content);
    }
  }

  if (stale.length > 0) {
    console.error(`stale: ${stale.join(', ')}\nrun \`node scripts/build-llms.mjs\` in apps/flux-showcase (after \`npm run build:errors\` in packages/flux)`);
    process.exit(1);
  }
}
