// Fake Countly for the browser suite: serves the package's static files and
// records every POST to `/i` with its decoded params. Answers can be scripted.
//
//   POST /__script  [{status, body}, ...]   answers for the next /i requests
//   POST /__reset                            forget requests and script
//   GET  /__requests                         recorded requests, oldest first
//   POST /v2/v1/{traces,logs}                OTLP/JSON ingest: recorded with its headers
//   GET  /__otlp                             recorded OTLP requests, oldest first
//   GET  /api/ping                           records its headers (traceparent) in /__pings

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const PORT = Number(process.env.PORT ?? 4518);
const root = new URL('..', import.meta.url).pathname;
const OK = { status: 200, body: '{"result":"Success"}' };

let requests = [];
let script = [];
let otlp = [];
let pings = [];

const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json' };

const readBody = (req) =>
  new Promise((resolve) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
  });

createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);

  if (url.pathname === '/i' && req.method === 'POST') {
    const body = await readBody(req);
    const answer = script.shift() ?? OK;
    requests.push({ at: Date.now(), params: Object.fromEntries(new URLSearchParams(body)), status: answer.status });
    res.writeHead(answer.status, { 'Content-Type': 'application/json' });
    res.end(answer.body);
    return;
  }
  if (/^\/v2\/v1\/(traces|logs)$/.test(url.pathname) && req.method === 'POST') {
    const body = await readBody(req);
    otlp.push({ path: url.pathname, headers: req.headers, json: JSON.parse(body) });
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end('{}');
    return;
  }
  if (url.pathname === '/api/ping') {
    pings.push(req.headers);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end('{"pong":true}');
    return;
  }
  if (url.pathname === '/__otlp' || url.pathname === '/__pings') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(url.pathname === '/__otlp' ? otlp : pings));
    return;
  }
  if (url.pathname === '/__script' && req.method === 'POST') {
    script = JSON.parse(await readBody(req));
    res.end('ok');
    return;
  }
  if (url.pathname === '/__reset' && req.method === 'POST') {
    requests = [];
    script = [];
    otlp = [];
    pings = [];
    res.end('ok');
    return;
  }
  if (url.pathname === '/__requests') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(requests));
    return;
  }

  const path = normalize(join(root, url.pathname));
  if (!path.startsWith(root)) {
    res.writeHead(403).end();
    return;
  }
  try {
    const data = await readFile(path);
    res.writeHead(200, {
      'Content-Type': types[extname(path)] ?? 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    res.end(data);
  } catch {
    res.writeHead(404).end();
  }
}).listen(PORT, '127.0.0.1', () => console.log(`test server on http://127.0.0.1:${PORT}`));
