#!/usr/bin/env node
/**
 * Measures the production builds of the same small app (the Vite starter
 * counter; the default `ng new` app for Angular) written with each framework,
 * and writes src/data/footprints.json for the site.
 *
 *   node scripts/measure-footprints.mjs /opt/dev/frontend_footprints_experiments
 *
 * Each sample must already be built (`npx vite build`, `npx ng build`). Sizes
 * are per file type, raw and compressed at the levels servers commonly use:
 * gzip -9 and brotli quality 11.
 */
import { readFileSync, readdirSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';

const SAMPLES = [
  { dir: 'vanilla-ts', name: 'Vanilla TS', package: 'vite', note: 'no framework, the baseline' },
  { dir: 'solid-ts', name: 'Solid', package: 'solid-js' },
  { dir: 'preact-ts', name: 'Preact', package: 'preact' },
  { dir: 'lit-ts', name: 'Lit', package: 'lit' },
  { dir: 'svelte-ts', name: 'Svelte', package: 'svelte' },
  { dir: 'flux', name: 'flux', package: '@microphi/flux', note: 'includes @microphi/di, rxjs and reflect-metadata' },
  { dir: 'vue-ts', name: 'Vue', package: 'vue' },
  { dir: 'react-ts', name: 'React', package: 'react', extra: ['react-dom'] },
  { dir: 'angular', name: 'Angular', package: '@angular/core', note: 'the default `ng new` app, with zone.js' },
];

const root = process.argv[2];
if (!root) {
  console.error('usage: measure-footprints.mjs <samples directory>');
  process.exit(1);
}

function files(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : [path];
  });
}

function size(paths) {
  let raw = 0;
  let gzip = 0;
  let brotli = 0;
  for (const path of paths) {
    const content = readFileSync(path);
    raw += content.length;
    gzip += gzipSync(content, { level: 9 }).length;
    brotli += brotliCompressSync(content, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length;
  }
  return { raw, gzip, brotli };
}

function installedVersion(sampleDir, name) {
  const manifest = JSON.parse(readFileSync(join(sampleDir, 'node_modules', name, 'package.json'), 'utf8'));
  return manifest.version;
}

const frameworks = SAMPLES.map((sample) => {
  const sampleDir = join(root, sample.dir);
  const output = files(join(sampleDir, 'dist'));
  const js = output.filter((path) => extname(path) === '.js');
  const css = output.filter((path) => extname(path) === '.css');

  return {
    name: sample.name,
    version: installedVersion(sampleDir, sample.package),
    package: sample.package,
    ...(sample.note ? { note: sample.note } : {}),
    js: size(js),
    css: size(css),
  };
});

const result = {
  measuredAt: new Date().toISOString().slice(0, 10),
  app: 'The Vite starter counter app (the default `ng new` app for Angular), production build',
  compression: 'gzip level 9, brotli quality 11',
  frameworks,
};

const target = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'data', 'footprints.json');
mkdirSync(dirname(target), { recursive: true });
writeFileSync(target, `${JSON.stringify(result, null, 2)}\n`);

for (const framework of frameworks) {
  const kb = (bytes) => `${(bytes / 1024).toFixed(1)} KB`.padStart(9);
  console.log(`${framework.name.padEnd(11)} ${framework.version.padEnd(9)} js ${kb(framework.js.raw)}  gzip ${kb(framework.js.gzip)}  brotli ${kb(framework.js.brotli)}`);
}
console.log(`\nwritten to ${target}`);
