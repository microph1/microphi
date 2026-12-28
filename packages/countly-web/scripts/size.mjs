// Per-entry brotli size report and budgets. Each feature is measured on its
// own, with the core left external: a feature's cost is what it adds to an app
// that already has the core. Budgets: measured + 10% for the class design (the
// function-style SDK's slice-1 + phase-2 core was 4669 B brotli; index was re-measured with the JSON request path of Otel: 5310 B).

import { build } from 'esbuild';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';

const root = new URL('..', import.meta.url).pathname;
const BUDGETS = { index: 5841, sessions: 1360, events: 640, consent: 636, views: 1108, users: 893, otel: 5450 };
const ENTRIES = {
  index: 'lib/index.js',
  sessions: 'lib/features/sessions.js',
  events: 'lib/features/events.js',
  consent: 'lib/features/consent.js',
  views: 'lib/features/views.js',
  users: 'lib/features/users.js',
  otel: 'lib/features/otel.js',
};
const brotli = (buf) => brotliCompressSync(buf, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length;
const coreExternal = {
  name: 'core-external',
  setup(b) {
    b.onResolve({ filter: /\/index\.js$/ }, () => ({ path: 'countly-core', external: true }));
  },
};

let over = false;
const rows = [];
for (const [name, entry] of Object.entries(ENTRIES)) {
  const out = await build({
    entryPoints: [`${root}${entry}`],
    bundle: true,
    format: 'esm',
    minify: true,
    target: 'es2022',
    legalComments: 'none',
    write: false,
    plugins: name === 'index' ? [] : [coreExternal],
  });
  const buf = Buffer.from(out.outputFiles[0].contents);
  const row = { entry: name, raw: buf.length, gzip: gzipSync(buf, { level: 9 }).length, brotli: brotli(buf), budget: BUDGETS[name] };
  if (row.brotli > row.budget) over = true;
  rows.push(row);
}

console.table(rows);
if (over) {
  console.error('an entry is over its brotli budget');
  process.exit(1);
}
