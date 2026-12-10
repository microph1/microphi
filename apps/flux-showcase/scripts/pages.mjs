/**
 * Every page the prerender writes, with the head it gets: crawlers and link
 * previews read these before (or without) running any script. Add a route to
 * main.ts and it needs an entry here, or it only renders in the browser.
 */
export const SITE_ORIGIN = process.env.SITE_ORIGIN ?? 'https://www.microphi.io';

const SITE_NAME = 'flux';

export const PAGES = [
  {
    path: '/',
    out: 'index.html',
    title: 'flux — web components with Angular\'s ergonomics',
    description: 'Native custom elements with decorators, dependency injection, a compiled renderer, typed templates, SSR and a router, in a fraction of a framework\'s weight.',
  },
  {
    path: '/router',
    out: 'router/index.html',
    title: 'Router — flux',
    description: 'History API routing for flux: lazy components, route params and query strings, nested outlets, all in shadow DOM.',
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
    path: '/stack',
    out: 'stack/index.html',
    title: 'The microphi stack — flux',
    description: 'flux is one part of microphi: dependency injection, an RxJS store, API endpoints for Lambda, Express and Workers, SQLite storage, fluid SCSS utilities and more, on one container.',
  },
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
