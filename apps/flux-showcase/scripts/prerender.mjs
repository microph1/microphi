#!/usr/bin/env node
/**
 * Static prerender: renders dist/index.html's components in happy-dom with
 * the server build (dist-server/entry-server.js) and writes their markup back
 * into dist/index.html as Declarative Shadow DOM, so the page paints before
 * any script runs. The client then mounts over it (see FluxElement.mount).
 *
 *   npm run build:ssg
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Window } from 'happy-dom';

const page = fileURLToPath(new URL('../dist/index.html', import.meta.url));
const entry = new URL('../dist-server/entry-server.js', import.meta.url).href;

const html = readFileSync(page, 'utf8');
const bodyMatch = html.match(/<body[^>]*>([\s\S]*)<\/body>/);
if (!bodyMatch) {
  throw new Error(`${page} has no <body>`);
}

if (bodyMatch[1].includes('shadowrootmode')) {
  throw new Error(`${page} is prerendered already; run vite build first (npm run build:ssg does both)`);
}

// the components module reads browser globals (HTMLElement, customElements,
// localStorage, location...) when imported or mounted: expose every window
// property Node does not define itself
const window = new Window({ url: 'http://localhost/' });
for (const name of Object.getOwnPropertyNames(window)) {
  if (!(name in globalThis)) {
    Object.defineProperty(globalThis, name, { value: window[name], configurable: true, writable: true });
  }
}
// Node has its own navigator and storage stubs: the page's win
for (const name of ['window', 'document', 'navigator', 'localStorage', 'sessionStorage']) {
  Object.defineProperty(globalThis, name, { value: window[name], configurable: true, writable: true });
}

// no scripts in the server DOM: the components come from the server build
const scripts = bodyMatch[1].match(/<script[\s\S]*?<\/script>/g) ?? [];
window.document.body.innerHTML = bodyMatch[1].replace(/<script[\s\S]*?<\/script>/g, '');

const started = performance.now();
const { render } = await import(entry);
const body = await render(window.document.body);
const elapsed = Math.round(performance.now() - started);

// the original body's scripts (if any) go after the prerendered markup
writeFileSync(page, html.replace(bodyMatch[1], `${body}\n${scripts.join('\n')}`));

const roots = (body.match(/shadowrootmode/g) ?? []).length;
console.log(`prerendered ${roots} shadow roots into dist/index.html (${Math.round(body.length / 1024)} KB of markup) in ${elapsed} ms`);

// components may have started timers (fxOnInit): stop everything
await window.happyDOM.abort();
window.close();
process.exit(0);
