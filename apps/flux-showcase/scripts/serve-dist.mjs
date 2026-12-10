#!/usr/bin/env node
/**
 * Serves dist/ the way CloudFront does in production: every request goes
 * through deploy/rewrite-index.js (the deployed CloudFront Function, run
 * as is), and a missing file answers dist/404.html with a 404, like the
 * distribution's error response. The prerender e2e suite runs against it.
 *
 *   node scripts/serve-dist.mjs <port>
 */
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const fromHere = (path) => fileURLToPath(new URL(path, import.meta.url));
const dist = fromHere('../dist');
const handler = new Function(`${readFileSync(fromHere('../deploy/rewrite-index.js'), 'utf8')}\nreturn handler;`)();

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
  '.png': 'image/png',
};

const port = Number(process.argv[2] ?? 4173);

createServer((req, res) => {
  const { uri } = handler({ request: { uri: new URL(req.url, 'http://localhost').pathname } });
  const send = (status, path) => {
    // read first: a missing file must throw before any header is written
    const body = readFileSync(path);
    res.writeHead(status, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream' });
    res.end(body);
  };
  try {
    send(200, `${dist}${decodeURIComponent(uri)}`);
  } catch {
    send(404, `${dist}/404.html`);
  }
}).listen(port, () => console.log(`dist/ on http://localhost:${port}`));
