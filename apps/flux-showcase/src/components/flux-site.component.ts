import { injector } from '@microphi/di';
import { Component, OnViewInit, Router, css, html, takeUntilDestroyed } from '@microphi/flux';

const REPO = 'https://github.com/microph1/microphi';

interface TopLink {
  label: string;
  href: string;
  /** the paths it is active on */
  section: string[];
}

/** the top bar: the site's areas, not its sections; the docs sidebar does the rest */
const TOP: TopLink[] = [
  { label: 'Docs', href: '/docs', section: ['/docs', '/router'] },
  { label: 'Ecosystem', href: '/ecosystem', section: ['/ecosystem'] },
  { label: 'Playground', href: '/playground', section: ['/playground'] },
  { label: 'Agents', href: '/agents', section: ['/agents'] },
];

/**
 * The shell: the top bar, the routed page and the footer. Links, in-page ones
 * included (`/#size`, the hero's `#demo`), are handled by the router.
 */
@Component({
  selector: 'flux-site',
  style: css`
    :host {
      display: block;
    }

    nav.top {
      position: fixed;
      inset: 0 0 auto 0;
      z-index: 20;
      height: var(--nav-height);
      background: rgba(7, 2, 15, 0.78);
      backdrop-filter: blur(12px) saturate(1.2);
      border-bottom: 1px solid var(--line);
    }

    .bar {
      display: flex;
      align-items: center;
      gap: 40px;
      max-width: var(--page-width);
      height: 100%;
      margin: 0 auto;
      padding: 0 32px;
    }

    .brand {
      display: inline-flex;
      align-items: baseline;
      gap: 8px;
      font: 400 15px var(--display);
      letter-spacing: 0.16em;
      color: var(--text);
      text-decoration: none;
      white-space: nowrap;
    }

    .brand span {
      color: var(--magenta-hot);
    }

    .links {
      display: flex;
      align-items: center;
      gap: 4px;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .links a {
      display: block;
      padding: 8px 12px;
      font: 500 15px var(--font);
      color: var(--ink-200);
      text-decoration: none;
      border-radius: var(--radius);
      transition: color 120ms, background 120ms;
    }

    .links a:hover {
      color: var(--text);
      background: rgba(157, 134, 214, 0.1);
    }

    .links a.active {
      color: var(--magenta-hot);
    }

    .end {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-left: auto;
    }

    .github {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 7px 12px;
      font: 500 14px var(--font);
      color: var(--ink-100);
      text-decoration: none;
      border: 1px solid var(--line);
      border-radius: var(--radius);
      transition: border-color 120ms;
    }

    .github:hover {
      border-color: var(--ink-300);
    }

    .github svg {
      width: 16px;
      height: 16px;
      fill: currentColor;
    }

    .start {
      padding: 8px 14px;
      font: 600 14px var(--font);
      color: var(--accent-ink);
      background: var(--magenta);
      border-radius: var(--radius);
      text-decoration: none;
      white-space: nowrap;
      transition: background 120ms;
    }

    .start:hover {
      background: var(--magenta-hot);
    }

    .menu {
      display: none;
      align-items: center;
      justify-content: center;
      width: 40px;
      height: 40px;
      padding: 0;
      color: var(--text);
      background: none;
      border: 1px solid var(--line);
      border-radius: var(--radius);
      cursor: pointer;
    }

    .menu svg {
      width: 18px;
      height: 18px;
      stroke: currentColor;
      stroke-width: 2;
      fill: none;
    }

    a:focus-visible,
    button:focus-visible {
      outline: 2px solid var(--cyan);
      outline-offset: 2px;
    }

    router-outlet {
      display: block;
      min-height: 100vh;
    }

    footer {
      position: relative;
      border-top: 1px solid var(--line);
      background: rgba(7, 2, 15, 0.6);
    }

    .footer {
      display: grid;
      grid-template-columns: minmax(0, 1.4fr) repeat(3, minmax(0, 1fr));
      gap: 40px;
      max-width: var(--page-width);
      margin: 0 auto;
      padding: 64px 32px 32px;
    }

    .footer p {
      max-width: 38ch;
      margin: 14px 0 0;
      font-size: 14.5px;
      line-height: 1.6;
      color: var(--ink-300);
    }

    .footer h2 {
      margin: 0 0 14px;
      font: 600 11px / 1.4 var(--mono);
      letter-spacing: 0.2em;
      text-transform: uppercase;
      color: var(--amber);
    }

    .footer ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .footer li + li {
      margin-top: 8px;
    }

    .footer ul a {
      font-size: 14.5px;
      color: var(--ink-200);
      text-decoration: none;
    }

    .footer ul a:hover {
      color: var(--cyan);
    }

    .footer p a,
    .legal a {
      color: var(--cyan);
    }

    .legal {
      max-width: var(--page-width);
      margin: 0 auto;
      padding: 20px 32px 40px;
      font: 13px var(--mono);
      color: var(--muted);
    }

    .mobile-only {
      display: none;
    }

    @media (max-width: 860px) {
      .bar {
        gap: 16px;
        padding: 0 20px;
      }

      .links,
      .github {
        display: none;
      }

      .menu {
        display: inline-flex;
      }

      /* the folded menu: the same links, stacked under the bar */
      .links.open {
        position: absolute;
        inset: var(--nav-height) 0 auto 0;
        display: flex;
        flex-direction: column;
        align-items: stretch;
        gap: 0;
        padding: 8px 12px 16px;
        background: rgba(7, 2, 15, 0.97);
        border-bottom: 1px solid var(--line);
      }

      .links.open a {
        padding: 12px;
        font-size: 17px;
      }

      .links .mobile-only {
        display: block;
      }

      .footer {
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 32px;
        padding: 48px 20px 24px;
      }

      .footer .about {
        grid-column: 1 / -1;
      }

      .legal {
        padding: 20px 20px 32px;
      }
    }
  `,
  template: html`
    <nav class="top" aria-label="Site">
      <div class="bar">
        <a class="brand" href="/" aria-label="flux, home">μφ <span>flux</span></a>
        <ul class="links" id="site-menu" [class.open]="menuOpen">
          <li fx-for="link of links; track link.href">
            <a [href]="link.href" [class.active]="isActive(link, path)" [attr.aria-current]="isActive(link, path) ? 'page' : null">{{ link.label }}</a>
          </li>
          <li class="mobile-only"><a [href]="repo" rel="external">GitHub</a></li>
        </ul>
        <div class="end">
          <a class="github" [href]="repo + '/tree/master/packages/flux'" rel="external">
            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"/></svg>
            GitHub
          </a>
          <a class="start" href="/docs/quick-start">Get started</a>
          <button class="menu" aria-label="Menu" aria-controls="site-menu" [attr.aria-expanded]="menuOpen ? 'true' : 'false'" (click)="menuOpen = !menuOpen">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>
          </button>
        </div>
      </div>
    </nav>

    <router-outlet></router-outlet>

    <footer>
      <div class="footer">
        <div class="about">
          <a class="brand" href="/">μφ <span>flux</span></a>
          <p>
            Web components with Angular's ergonomics. This site is a flux app: every section is a native custom
            element, prerendered, and run under a CSP without unsafe-eval. <a href="/docs/this-site">How it is built</a>.
          </p>
        </div>
        <div>
          <h2>Docs</h2>
          <ul>
            <li><a href="/docs">Introduction</a></li>
            <li><a href="/docs/quick-start">Quick start</a></li>
            <li><a href="/docs/templates">Templates</a></li>
            <li><a href="/router">Routing</a></li>
            <li><a href="/docs/ssr">Prerendering</a></li>
          </ul>
        </div>
        <div>
          <h2>Ecosystem</h2>
          <ul>
            <li><a href="/ecosystem">All packages</a></li>
            <li><a href="/ecosystem/di">@microphi/di</a></li>
            <li><a href="/ecosystem/store">@microphi/store</a></li>
            <li><a href="/ecosystem/endpoint">@microphi/endpoint</a></li>
          </ul>
        </div>
        <div>
          <h2>Resources</h2>
          <ul>
            <li><a href="/playground">Playground</a></li>
            <li><a href="/agents">For AI agents</a></li>
            <li><a [href]="repo" rel="external">GitHub</a></li>
            <li><a href="https://www.npmjs.com/package/@microphi/flux" rel="external">npm</a></li>
          </ul>
        </div>
      </div>
      <div class="legal">@microphi/flux · MIT licensed · part of <a [href]="repo" rel="external">microphi</a></div>
    </footer>
  `,
})
export class FluxSite implements OnViewInit {
  readonly links = TOP;
  readonly repo = REPO;

  /** the path shown, for the active link */
  path = '/';
  /** the folded menu, on narrow screens */
  menuOpen = false;

  // after the first render, not in the constructor: <flux-site> upgrades as soon as
  // its module defines it, before bootstrap() has provided the Router
  fxOnViewInit() {
    injector(Router).route$.pipe(takeUntilDestroyed(this)).subscribe((route) => {
      this.path = route.path;
      this.menuOpen = false;
    });
  }

  isActive(link: TopLink, path: string): boolean {
    return link.section.some((section) => path === section || path.startsWith(`${section}/`));
  }
}
