/**
 * Every page the prerender writes, with the head it gets: crawlers and link
 * previews read these before (or without) running any script. Add a route to
 * main.ts and it needs an entry here, or it only renders in the browser.
 */
import { readFileSync } from 'node:fs';

export const SITE_ORIGIN = process.env.SITE_ORIGIN ?? 'https://www.microphi.io';

const SITE_NAME = 'flux';

/** gzipped KB of the counter app per framework (src/data/footprints.json), for descriptions that cite them */
const FOOTPRINTS = JSON.parse(readFileSync(new URL('../src/data/footprints.json', import.meta.url), 'utf8'));
const gzip = (name) => (FOOTPRINTS.frameworks.find((framework) => framework.name === name).js.gzip / 1024).toFixed(1);

/** the packages of the ecosystem, each with its page at /ecosystem/<slug> (PACKAGE_DOCS in src/data/docs.ts) */
const PACKAGES = [
  ['styles', 'Flex-first, fluid SCSS utilities on a Utopia scale: fx- classes for flex and grid layout, spacing and type that grow with the viewport.'],
  ['di', 'Dependency injection for TypeScript: injectable singletons, abstract tokens, cycle detection with the path, @Before / @After / @Cache aspects and a TestBed with Mocked.'],
  ['store', 'State management in pure RxJS: effects and reducers as decorated methods, typed dispatch, loading states, a concurrency strategy per action and testable time.'],
  ['list', 'An ordered list with lookup by id: a Map plus an array of ids, upsert / append / prepend semantics and an operations$ stream.'],
  ['debug', 'Namespaced debug logging switched on by DEBUG or localStorage.debug, with per-namespace colours, timings and a hook to ship logs anywhere.'],
  ['endpoint', 'One decorated API class served on AWS Lambda, Express, Cloudflare Workers or as MCP tools, with Standard Schema validation and serverless.yml generated from its metadata.'],
  ['sql', 'SQLite storage from decorated entities over node:sqlite, libSQL / Turso or Cloudflare D1, with the driver injected, atomic upserts and migrations.'],
  ['json-db', 'A file-based JSON database with full-text search through minisearch: documents you can read and commit, and no server to run.'],
];

export const PAGES = [
  {
    path: '/',
    out: 'index.html',
    title: 'flux — web components built around RxJS',
    description: `flux renders RxJS Observables straight into native custom elements, with dependency injection, a store, type-checked templates, prerendering and a router. The same counter app: ${gzip('flux')} KB gzipped, against ${gzip('Angular')} KB for Angular.`,
  },
  {
    path: '/docs',
    out: 'docs/index.html',
    title: 'Introduction — flux',
    description: 'flux builds user interfaces out of native custom elements: Observables render straight into templates, with dependency injection, type-checked templates and a compiled renderer.',
  },
  ...[
    ['quick-start', 'Quick start', 'Install flux, enable decorators, write a component and bootstrap the app: from an empty folder to a running custom element.'],
    ['components', 'Components', 'flux components: inputs and outputs, services from @microphi/di, scoped styles, using them outside flux, and testing them.'],
    ['templates', 'Templates and rendering', 'flux templates: fx-for and fx-if, Observables in templates, fine-grained updates through dependency tracking, expressions and type-checking.'],
    ['ssr', 'Prerendering and hydration', 'Render flux components to Declarative Shadow DOM so pages paint and index before any script, then hydrate: the client adopts the markup, keeping animations, focus and scroll.'],
    ['template-syntax', 'Template syntax', 'Every binding a flux template can hold: interpolation, pipes, property, attribute, class and style bindings, events, refs, fx-for, fx-if and fx-let.'],
    ['decorators', 'Decorators and lifecycle', 'The flux decorators (@Component, @Input, @Output, @ViewChild, @HostListener, @HydrateFrom), the lifecycle hooks and the functions around them.'],
    ['performance', 'Performance', 'flux measured against Angular, React, Vue and five more frameworks: JavaScript shipped, and main-thread CPU per update on a counter and a 1000-row list, with the method and the scripts.'],
    ['this-site', 'How this site is built', 'www.microphi.io is a flux app: lazy routes, prerendered pages hydrated on the client, S3 and CloudFront, end-to-end tests against the production edge function, and light OpenTelemetry.'],
  ].map(([slug, title, description]) => ({
    path: `/docs/${slug}`,
    out: `docs/${slug}/index.html`,
    title: `${title} — flux`,
    description,
  })),
  {
    path: '/router',
    out: 'router/index.html',
    title: 'Router — flux',
    description: 'History API routing for flux: lazy components, route params and query strings, guards and redirects, links that reach into shadow roots.',
  },
  {
    path: '/router/ada',
    out: 'router/ada/index.html',
    title: 'Router: /router/ada — flux',
    description: 'A route with a parameter, rendered by the flux router.',
  },
  {
    path: '/router/grace',
    out: 'router/grace/index.html',
    title: 'Router: /router/grace — flux',
    description: 'A route with a parameter, rendered by the flux router.',
  },
  {
    path: '/playground',
    out: 'playground/index.html',
    title: 'Playground — flux',
    description: 'Write a flux component in TypeScript and run it in a sandbox, in the browser.',
  },
  {
    path: '/agents',
    out: 'agents/index.html',
    title: 'Built for coding agents — flux',
    description: 'An MCP server, runtime introspection, llms.txt and machine-readable error codes: flux is made to be written by agents as well as people.',
  },
  {
    path: '/ecosystem',
    out: 'ecosystem/index.html',
    title: 'The microphi ecosystem — flux',
    description: 'flux is one part of microphi: dependency injection, an RxJS store, API endpoints for Lambda, Express and Workers, SQLite storage, fluid SCSS utilities and more, on one container.',
  },
  ...PACKAGES.map(([slug, description]) => ({
    path: `/ecosystem/${slug}`,
    out: `ecosystem/${slug}/index.html`,
    title: `@microphi/${slug} — microphi`,
    description,
  })),
  {
    // the `**` route; CloudFront serves it with a 404 status for any path not listed here
    path: '/404',
    out: '404.html',
    title: 'Not found — flux',
    description: 'No page here.',
    noindex: true,
  },
];

const escape = (text) => text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/** the tags that replace the page's <title> */
export function head(page) {
  const url = `${SITE_ORIGIN}${page.path === '/' ? '/' : page.path}`;
  const title = escape(page.title);
  const description = escape(page.description);
  return [
    `<title>${title}</title>`,
    `<meta name="description" content="${description}">`,
    page.noindex ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${url}">`,
    '<meta property="og:type" content="website">',
    `<meta property="og:site_name" content="${SITE_NAME}">`,
    `<meta property="og:title" content="${title}">`,
    `<meta property="og:description" content="${description}">`,
    `<meta property="og:url" content="${url}">`,
    '<meta name="twitter:card" content="summary">',
  ].join('\n  ');
}

/**
 * Pages that moved, from their old path to the new one: the site is live and
 * these addresses are linked from elsewhere. The prerender writes a small page
 * at each old path that sends browsers on and tells crawlers where the page is
 * now; inside the app, the `moved` guards in src/main.ts do the same.
 */
export const MOVED = [
  { from: '/stack', to: '/ecosystem' },
  ...PACKAGES.map(([slug]) => ({ from: `/stack/${slug}`, to: `/ecosystem/${slug}` })),
  { from: '/guides/ssr', to: '/docs/ssr' },
  { from: '/guides/this-site', to: '/docs/this-site' },
];

/** the page written at a moved path: no script, so the page CSP is not involved */
export function movedPage({ to }) {
  const url = `${SITE_ORIGIN}${to}`;
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="refresh" content="0; url=${to}">
  <link rel="canonical" href="${url}">
  <meta name="robots" content="noindex">
  <title>Moved — flux</title>
</head>
<body>
  <p>This page moved to <a href="${to}">${url}</a>.</p>
</body>
</html>
`;
}
