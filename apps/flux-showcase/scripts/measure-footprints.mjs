#!/usr/bin/env node
/**
 * Measures the production builds of the same small app written with each
 * framework (see frameworks.mjs), and writes src/data/footprints.json.
 *
 *   node scripts/measure-footprints.mjs <samples directory>
 *
 * Each sample must already be built (`npm run build`). Sizes are of the
 * JavaScript and CSS in dist/, raw and compressed at the levels servers
 * commonly use: gzip -9 and brotli quality 11.
 */
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';
import { installedVersion, machine, samplesFromArgs } from './frameworks.mjs';

const { root, samples } = samplesFromArgs('measure-footprints.mjs <samples directory>');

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

const frameworks = samples.map((sample) => {
  const sampleDir = join(root, sample.dir);
  const output = files(join(sampleDir, 'dist'));

  return {
    name: sample.name,
    version: installedVersion(sampleDir, sample.package),
    package: sample.package,
    ...(sample.note ? { note: sample.note } : {}),
    js: size(output.filter((path) => extname(path) === '.js')),
    css: size(output.filter((path) => extname(path) === '.css')),
  };
});

const result = {
  measuredAt: new Date().toISOString().slice(0, 10),
  app: 'The Vite starter counter app (the default `ng new` app with a counter button for Angular), production build',
  compression: 'gzip level 9, brotli quality 11',
  script: 'apps/flux-showcase/scripts/measure-footprints.mjs',
  machine: machine(),
  frameworks,
};

const target = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'data', 'footprints.json');
mkdirSync(dirname(target), { recursive: true });
writeFileSync(target, `${JSON.stringify(result, null, 2)}\n`);

for (const framework of frameworks) {
  const kb = (bytes) => `${(bytes / 1024).toFixed(1)} KB`.padStart(9);
  console.log(`${framework.name.padEnd(17)} ${framework.version.padEnd(9)} js ${kb(framework.js.raw)}  gzip ${kb(framework.js.gzip)}  brotli ${kb(framework.js.brotli)}`);
}
console.log(`\nwritten to ${target}`);
