import { injector } from '@microphi/di';
import { Component, OnDestroy, OnViewInit, Router, css, html } from '@microphi/flux';
import { Subscription } from 'rxjs';

/**
 * The shell: the nav, the routed page and the footer. Links, in-page ones
 * included (`/#size`, the hero's `#demo`), are handled by the router.
 */
@Component({
  selector: 'flux-site',
  style: css`
    :host {
      display: block;
    }

    nav {
      position: fixed;
      inset: 0 0 auto 0;
      z-index: 20;
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 16px 32px;
      background: linear-gradient(to bottom, rgba(7, 2, 15, 0.92), rgba(7, 2, 15, 0));
      backdrop-filter: blur(2px);
    }

    .brand {
      font: 400 15px var(--display);
      letter-spacing: 0.18em;
      color: var(--text);
      text-decoration: none;
    }

    .brand span {
      color: var(--magenta);
      text-shadow: var(--glow-magenta);
    }

    nav ul {
      display: flex;
      gap: 26px;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    nav a {
      font: 500 13px var(--font);
      letter-spacing: 0.16em;
      text-transform: uppercase;
      color: var(--muted);
      text-decoration: none;
      transition: color 150ms, text-shadow 150ms;
    }

    nav ul a:hover {
      color: var(--cyan);
      text-shadow: var(--glow-cyan);
    }

    nav ul a.active {
      color: var(--magenta);
      text-shadow: var(--glow-magenta);
    }

    router-outlet {
      display: block;
      min-height: 100vh;
    }

    footer {
      padding: 50px 32px 70px;
      text-align: center;
      font: 13px var(--mono);
      color: var(--muted);
      border-top: 1px solid var(--line);
    }

    footer a {
      color: var(--cyan);
    }

    @media (max-width: 720px) {
      nav ul {
        display: none;
      }
    }
  `,
  template: html`
    <nav>
      <a class="brand" href="/#top">μφ <span>flux</span></a>
      <ul>
        <li><a href="/#elements">Elements</a></li>
        <li><a href="/#streams">RxJS</a></li>
        <li><a href="/#features">Features</a></li>
        <li><a href="/#size">Size</a></li>
        <li><a href="/#demo">Demo</a></li>
        <li><a href="/stack" [class.active]="path.startsWith('/stack')">Stack</a></li>
        <li><a href="/guides/ssr" [class.active]="path === '/guides/ssr'">SSR</a></li>
        <li><a href="/router" [class.active]="path.startsWith('/router')">Router</a></li>
        <li><a href="/playground" [class.active]="path.startsWith('/playground')">Playground</a></li>
        <li><a href="/agents" [class.active]="path.startsWith('/agents')">Agents</a></li>
        <li><a href="https://github.com/microph1/microphi/tree/master/packages/flux">GitHub</a></li>
      </ul>
    </nav>

    <router-outlet></router-outlet>

    <footer>
      This page is a flux app: every section is a native custom element, rendered under a CSP without unsafe-eval. <a href="/guides/this-site">How it is built</a>.<br>
      @microphi/flux · MIT · part of <a href="https://github.com/microph1/microphi">microphi</a>
    </footer>
  `,
})
export class FluxSite implements OnViewInit, OnDestroy {
  /** the path shown, for the active nav link */
  path = '/';

  private subscription?: Subscription;

  // after the first render, not in the constructor: <flux-site> upgrades as soon as
  // its module defines it, before bootstrap() has provided the Router
  fxOnViewInit() {
    this.subscription = injector(Router).route$.subscribe((route) => this.path = route.path);
  }

  fxOnDestroy() {
    this.subscription?.unsubscribe();
  }
}
