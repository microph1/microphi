import { LAYERS } from './stack';

export interface NavLink {
  label: string;
  href: string;
  /** another site: opens as an external link */
  external?: boolean;
}

export interface NavGroup {
  title: string;
  links: NavLink[];
}

const REPO = 'https://github.com/microph1/microphi/tree/master';

/**
 * The docs sidebar, in reading order: the pager at the foot of a docs page
 * follows it too. The Ecosystem group lists every package of LAYERS (stack.ts)
 * that has a page of its own, so a package added there (a UI library, say)
 * gets its entry here, linking /ecosystem/<slug>, without touching this file.
 * (Not PACKAGE_DOCS: this file is in every docs page, the long docs are not.)
 */
export const DOCS_NAV: NavGroup[] = [
  {
    title: 'Getting started',
    links: [
      { label: 'Introduction', href: '/docs' },
      { label: 'Quick start', href: '/docs/quick-start' },
    ],
  },
  {
    title: 'Guide',
    links: [
      { label: 'Components', href: '/docs/components' },
      { label: 'Templates and rendering', href: '/docs/templates' },
      { label: 'Routing', href: '/router' },
      { label: 'Prerendering and hydration', href: '/docs/ssr' },
    ],
  },
  {
    title: 'API',
    links: [
      { label: 'Template syntax', href: '/docs/template-syntax' },
      { label: 'Decorators and lifecycle', href: '/docs/decorators' },
      { label: 'Error codes', href: `${REPO}/packages/flux/ERRORS.md`, external: true },
    ],
  },
  {
    title: 'Ecosystem',
    links: [
      { label: 'Overview', href: '/ecosystem' },
      ...LAYERS.flatMap((layer) => layer.packages)
        .filter((pkg) => !pkg.home)
        .map((pkg) => ({ label: pkg.name, href: `/ecosystem/${pkg.name.replace('@microphi/', '')}` })),
    ],
  },
  {
    title: 'Resources',
    links: [
      { label: 'Playground', href: '/playground' },
      { label: 'Performance', href: '/docs/performance' },
      { label: 'For AI agents', href: '/agents' },
      { label: 'How this site is built', href: '/docs/this-site' },
    ],
  },
];

/** the site's own pages in sidebar order, for previous / next */
export const READING_ORDER: NavLink[] = DOCS_NAV.flatMap((group) => group.links).filter((link) => !link.external);

/** previous and next of a docs page, by its path */
export function neighbours(path: string): { previous?: NavLink; next?: NavLink } {
  const index = READING_ORDER.findIndex((link) => link.href === path);
  if (index === -1) {
    return {};
  }
  return { previous: READING_ORDER[index - 1], next: READING_ORDER[index + 1] };
}
