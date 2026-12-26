/**
 * The samples the measurement scripts compare, and what every result file
 * records about where it was measured.
 *
 * Each sample is the same small app (the Vite starter counter; the default
 * `ng new` app with a counter button added for Angular) in one framework:
 * one folder per framework under a samples directory, each with its own
 * package.json, installed and buildable with `npm run build`.
 */
import { readFileSync } from 'node:fs';
import { cpus, loadavg, release, totalmem, type } from 'node:os';
import { join } from 'node:path';

export const SAMPLES = [
  { dir: 'vanilla-ts', name: 'Vanilla TS', package: 'vite', note: 'no framework, the baseline' },
  { dir: 'solid-ts', name: 'Solid', package: 'solid-js' },
  { dir: 'preact-ts', name: 'Preact', package: 'preact' },
  { dir: 'lit-ts', name: 'Lit', package: 'lit' },
  { dir: 'svelte-ts', name: 'Svelte', package: 'svelte' },
  { dir: 'flux', name: 'flux', package: '@microphi/flux', note: 'includes @microphi/di, rxjs and reflect-metadata' },
  { dir: 'vue-ts', name: 'Vue', package: 'vue' },
  { dir: 'react-ts', name: 'React', package: 'react', extra: ['react-dom'] },
  { dir: 'angular-zoneless', name: 'Angular zoneless', package: '@angular/core', note: 'the `ng new` app with provideZonelessChangeDetection and no zone.js' },
  { dir: 'angular', name: 'Angular', package: '@angular/core', note: 'the `ng new` app with zone.js, as the sample ships it' },
];

/**
 * The `rows` scenario: the counter plus 1000 rows, one of which changes per
 * click (samples/rows/, written by prepare-samples.mjs as `<base>-rows`).
 * Only the frameworks the site compares flux with.
 */
export const ROWS_SAMPLES = ['vanilla-ts', 'flux', 'vue-ts', 'react-ts', 'angular-zoneless', 'angular'].map((base) => {
  const sample = SAMPLES.find((candidate) => candidate.dir === base);
  return { ...sample, dir: `${base}-rows`, base, overlay: base === 'angular-zoneless' ? 'angular' : base };
});

/**
 * `node script.mjs <samples directory> [--flag value...] [sample dirs...]`:
 * the samples to measure (all by default) and the flags, as strings
 */
export function samplesFromArgs(usage) {
  const positional = [];
  const flags = {};
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    if (args[i].startsWith('--')) {
      flags[args[i].slice(2)] = args[++i];
    } else {
      positional.push(args[i]);
    }
  }
  const [root, ...only] = positional;
  if (!root) {
    console.error(`usage: ${usage}`);
    process.exit(1);
  }
  const pick = (list) => (only.length ? list.filter((sample) => only.includes(sample.dir) || only.includes(sample.base)) : list);
  return { root, samples: pick(SAMPLES), rowsSamples: pick(ROWS_SAMPLES), flags };
}

export function installedVersion(sampleDir, name) {
  return JSON.parse(readFileSync(join(sampleDir, 'node_modules', name, 'package.json'), 'utf8')).version;
}

/** the machine a measurement ran on; timings only compare within one file */
export function machine() {
  const cores = cpus();
  return {
    cpu: cores[0]?.model.trim() ?? 'unknown',
    logicalCores: cores.length,
    memoryGB: Math.round(totalmem() / 2 ** 30),
    os: `${type()} ${release()}`,
    node: process.version,
    loadAverage: loadavg().map((load) => Number(load.toFixed(2))),
  };
}

export const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};

/** median, min and max, rounded to `digits` */
export function summary(values, digits = 1) {
  const round = (value) => Number(value.toFixed(digits));
  return { median: round(median(values)), min: round(Math.min(...values)), max: round(Math.max(...values)) };
}
