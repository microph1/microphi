#!/usr/bin/env node
/**
 * Prepares the samples the measurement scripts run on, from a checkout of
 * the framework samples (one Vite starter app per framework, the `ng new`
 * app for Angular), without touching the original:
 *
 *   node scripts/prepare-samples.mjs <original samples> <work directory> [--install yes]
 *
 * 1. Copies every sample (without node_modules, dist and caches).
 * 2. Makes them comparable and buildable with today's packages:
 *    - flux uses the published @microphi/flux and @microphi/di, not file: links;
 *    - Angular gets the same counter button as the other samples;
 *    - angular-zoneless: the same app with provideZonelessChangeDetection and
 *      no zone.js, the setup `ng new` generates since Angular 21;
 *    - Vue's type-check (vue-tsc) needs TypeScript's JS API, so TypeScript 6;
 *    - Solid 2 moved its JSX types to @solidjs/web.
 * 3. Writes the `rows` variants (`<sample>-rows`) from samples/rows/: a
 *    counter and a list of 1000 rows in one component, written the way each
 *    framework's docs show a list (no memoised row components), with the
 *    starters' CSS emptied. `#increment` changes the count and one row per
 *    click; `#ticks` changes only the count, 1000 times, from setTimeout.
 * 4. With `--install yes`, runs `npm install` in every sample.
 */
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROWS_SAMPLES } from './frameworks.mjs';

const [from, to] = process.argv.slice(2).filter((arg, i, args) => !arg.startsWith('--') && !args[i - 1]?.startsWith('--'));
if (!from || !to) {
  console.error('usage: prepare-samples.mjs <original samples> <work directory> [--install yes]');
  process.exit(1);
}
const install = process.argv.includes('--install');
const overlays = join(dirname(fileURLToPath(import.meta.url)), 'samples');
const SKIP = new Set(['node_modules', 'dist', '.angular', '.git']);

function copy(source, target) {
  rmSync(target, { recursive: true, force: true });
  cpSync(source, target, { recursive: true, filter: (path) => !SKIP.has(basename(path)) });
}

/** replaces `before` with `after` in a sample file; throws when the file no longer has it */
function edit(sample, file, before, after) {
  const path = join(to, sample, file);
  const content = readFileSync(path, 'utf8');
  if (!content.includes(before)) {
    throw new Error(`${path} does not contain ${JSON.stringify(before)}: the original sample changed, update prepare-samples.mjs`);
  }
  writeFileSync(path, content.replace(before, after));
}

function editJson(sample, file, change) {
  const path = join(to, sample, file);
  const json = JSON.parse(readFileSync(path, 'utf8'));
  change(json);
  writeFileSync(path, `${JSON.stringify(json, null, 2)}\n`);
}

mkdirSync(to, { recursive: true });
for (const dir of readdirSync(from).filter((name) => existsSync(join(from, name, 'package.json')))) {
  copy(join(from, dir), join(to, dir));
}

// flux: the published packages
editJson('flux', 'package.json', (manifest) => {
  const flux = JSON.parse(execFileSync('npm', ['view', '@microphi/flux', '--json', 'version', 'peerDependencies'], { encoding: 'utf8' }));
  const di = execFileSync('npm', ['view', '@microphi/di', 'version'], { encoding: 'utf8' }).trim();
  manifest.dependencies['@microphi/flux'] = flux.version;
  manifest.dependencies['@microphi/di'] = `^${di}`;
  manifest.dependencies['reflect-metadata'] = flux.peerDependencies['reflect-metadata'];
});
rmSync(join(to, 'flux', 'package-lock.json'), { force: true });

// Angular: the counter the other samples have
edit('angular', 'src/app/app.component.html',
  '<p>Congratulations! Your app is running. 🎉</p>',
  '<p>Congratulations! Your app is running. 🎉</p>\n      <button type="button" (click)="increment()">count is {{ count }}</button>');
edit('angular', 'src/app/app.component.ts',
  "  title = 'angular';",
  "  title = 'angular';\n  count = 0;\n\n  increment() {\n    this.count++;\n  }");

copy(join(to, 'angular'), join(to, 'angular-zoneless'));
edit('angular-zoneless', 'src/app/app.config.ts', 'provideZoneChangeDetection({ eventCoalescing: true })', 'provideZonelessChangeDetection()');
edit('angular-zoneless', 'src/app/app.config.ts', 'import { ApplicationConfig, provideZoneChangeDetection }', 'import { ApplicationConfig, provideZonelessChangeDetection }');
editJson('angular-zoneless', 'angular.json', (config) => {
  config.projects.angular.architect.build.options.polyfills = [];
});
editJson('angular-zoneless', 'package.json', (manifest) => {
  manifest.name = 'angular-zoneless';
  delete manifest.dependencies['zone.js'];
});

// Vue: vue-tsc runs on TypeScript's JS API, which TypeScript 7 no longer has
editJson('vue-ts', 'package.json', (manifest) => {
  manifest.devDependencies.typescript = '~6.0.3';
});

// Solid 2: JSX types live in @solidjs/web
edit('solid-ts', 'tsconfig.app.json', '"jsxImportSource": "solid-js"', '"jsxImportSource": "@solidjs/web"');

// the rows variants
for (const sample of ROWS_SAMPLES) {
  copy(join(to, sample.base), join(to, sample.dir));
  cpSync(join(overlays, 'rows', sample.overlay), join(to, sample.dir), { recursive: true });
  // the starters' stylesheets differ (a centred flex body here, none there), and
  // laying out 1000 rows costs more than the update: every variant gets the
  // browser's defaults
  for (const css of readdirSync(join(to, sample.dir, 'src'), { recursive: true }).filter((file) => file.endsWith('.css'))) {
    writeFileSync(join(to, sample.dir, 'src', css), '');
  }
  editJson(sample.dir, 'package.json', (manifest) => {
    manifest.name = sample.dir;
  });
}

if (install) {
  for (const dir of readdirSync(to).filter((name) => existsSync(join(to, name, 'package.json')))) {
    console.log(`npm install ${dir}`);
    execFileSync('npm', ['install', '--no-audit', '--no-fund', '--loglevel=error'], { cwd: join(to, dir), stdio: 'inherit' });
  }
}
console.log(`samples ready in ${to}`);
