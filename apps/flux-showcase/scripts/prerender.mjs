#!/usr/bin/env node
/**
 * Static prerender: renders every page in scripts/pages.mjs in happy-dom with
 * the server build (dist-server/entry-server.js) and writes it as
 * Declarative Shadow DOM, with its own head, to dist/<page>/index.html, so
 * pages paint and index before any script runs. The client then adopts the
 * markup (see FluxElement.mount). Also writes sitemap.xml, robots.txt and a
 * page at the old address of each page that moved (MOVED).
 *
 *   npm run build:ssg
 *
 * Each page renders in its own process: the server DOM, its location and the
 * defined custom elements are process-wide.
 */
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MOVED, PAGES, SITE_ORIGIN, head, movedPage } from './pages.mjs';

const fromHere = (path) => fileURLToPath(new URL(path, import.meta.url));
const dist = fromHere('../dist/');
const template = fromHere('../dist-server/template.html');

const index = process.argv.indexOf('--page');
if (index === -1) {
  prerenderAll();
} else {
  await prerenderPage(PAGES[Number(process.argv[index + 1])]);
}

function prerenderAll() {
  const built = readFileSync(`${dist}index.html`, 'utf8');
  if (built.includes('shadowrootmode')) {
    throw new Error('dist/index.html is prerendered already; run vite build first (npm run build:ssg does both)');
  }
  // dist/index.html is overwritten by the first page: render every page from a copy
  copyFileSync(`${dist}index.html`, template);

  PAGES.forEach((_page, i) => {
    execFileSync(process.execPath, [fileURLToPath(import.meta.url), '--page', String(i)], { stdio: 'inherit' });
  });

  const urls = PAGES.filter((page) => !page.noindex).map((page) => `  <url><loc>${SITE_ORIGIN}${page.path}</loc></url>`);
  writeFileSync(`${dist}sitemap.xml`, `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`);
  writeFileSync(`${dist}robots.txt`, `User-agent: *\nAllow: /\n\nSitemap: ${SITE_ORIGIN}/sitemap.xml\n`);

  // the old addresses of pages that moved
  for (const page of MOVED) {
    const out = `${dist}${page.from.slice(1)}/index.html`;
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, movedPage(page));
    console.log(`moved ${page.from} → ${page.to}`);
  }
}

async function prerenderPage(page) {
  const { Window } = await import('happy-dom');
  const html = readFileSync(template, 'utf8');
  const bodyMatch = html.match(/<body[^>]*>([\s\S]*)<\/body>/);
  if (!bodyMatch) {
    throw new Error(`${template} has no <body>`);
  }

  // the real origin: components that build absolute URLs from location write the live one
  const window = new Window({ url: `${SITE_ORIGIN}${page.path}` });
  // the components module reads browser globals (HTMLElement, customElements,
  // localStorage, location...) when imported or mounted: expose every window
  // property Node does not define itself
  for (const name of Object.getOwnPropertyNames(window)) {
    if (!(name in globalThis)) {
      Object.defineProperty(globalThis, name, { value: window[name], configurable: true, writable: true });
    }
  }
  // Node has its own navigator and storage stubs: the page's win
  for (const name of ['window', 'document', 'navigator', 'localStorage', 'sessionStorage']) {
    Object.defineProperty(globalThis, name, { value: window[name], configurable: true, writable: true });
  }

  // same-origin fetches (e.g. /errors.json) read the built files: the build never hits the network
  const networkFetch = globalThis.fetch;
  globalThis.fetch = window.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input), window.location.href);
    if (url.origin !== window.location.origin) {
      return networkFetch(url, init);
    }
    try {
      const file = readFileSync(`${dist}${decodeURIComponent(url.pathname).slice(1)}`);
      return new Response(file, { status: 200, headers: { 'content-type': url.pathname.endsWith('.json') ? 'application/json' : 'text/plain' } });
    } catch {
      return new Response('not found', { status: 404 });
    }
  };

  // no scripts in the server DOM: the components come from the server build
  const scripts = bodyMatch[1].match(/<script[\s\S]*?<\/script>/g) ?? [];
  window.document.body.innerHTML = bodyMatch[1].replace(/<script[\s\S]*?<\/script>/g, '');

  const started = performance.now();
  const { render } = await import(new URL('../dist-server/entry-server.js', import.meta.url).href);
  const body = await render(window.document.body);
  const elapsed = Math.round(performance.now() - started);

  // the original body's scripts go after the prerendered markup
  const out = `${dist}${page.out}`;
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, html
    .replace(/<title>[\s\S]*?<\/title>/, () => head(page))
    .replace(bodyMatch[1], () => `${body}\n${scripts.join('\n')}`));

  const roots = (body.match(/shadowrootmode/g) ?? []).length;
  console.log(`prerendered ${page.path} → dist/${page.out}: ${roots} shadow roots, ${Math.round(body.length / 1024)} KB, ${elapsed} ms`);

  // components may have started timers (fxOnInit): stop everything
  await window.happyDOM.abort();
  window.close();
  process.exit(0);
}
