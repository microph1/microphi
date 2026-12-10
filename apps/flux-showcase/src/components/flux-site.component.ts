import { Component, HostListener, OnDestroy, OnInit, OnViewInit, css, html } from '@microphi/flux';

/** the page: hero, the size comparison, and the task board as a live demo */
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

    section.band,
    site-hero {
      scroll-margin-top: 64px;
    }

    section.band {
      position: relative;
      max-width: 1180px;
      margin: 0 auto;
      padding: 110px 32px;
    }

    .kicker {
      font: 500 12px var(--mono);
      letter-spacing: 0.3em;
      text-transform: uppercase;
      color: var(--amber);
    }

    h2 {
      margin: 10px 0 14px;
      font: 400 clamp(26px, 3.4vw, 40px) / 1.15 var(--display);
      letter-spacing: 0.02em;
    }

    .intro {
      max-width: 62ch;
      margin: 0 0 44px;
      color: var(--ink-200);
      font-size: 17px;
    }

    /* the demo sits in a window frame, like a screen in a rainy street */
    .screen {
      border: 1px solid var(--line);
      border-radius: 6px;
      background: rgba(13, 2, 33, 0.55);
      box-shadow: 0 0 0 1px rgba(255, 43, 214, 0.08), 0 30px 80px -30px rgba(255, 43, 214, 0.35);
      overflow: hidden;
    }

    .screen .bar {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 10px 14px;
      font: 12px var(--mono);
      color: var(--muted);
      border-bottom: 1px solid var(--line);
      background: rgba(7, 2, 15, 0.7);
    }

    .screen .bar i {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: var(--ink-700);
    }

    .screen .bar i:first-child {
      background: var(--magenta);
      box-shadow: var(--glow-magenta);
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
      <a class="brand" href="#top">μφ <span>flux</span></a>
      <ul>
        <li><a href="#elements">Elements</a></li>
        <li><a href="#features">Features</a></li>
        <li><a href="#size">Size</a></li>
        <li><a href="#demo">Demo</a></li>
        <li><a href="https://github.com/microph1/microphi/tree/master/packages/flux">GitHub</a></li>
      </ul>
    </nav>

    <site-hero id="top"></site-hero>

    <section class="band" id="elements">
      <div class="kicker">The headline feature</div>
      <h2>Native custom elements</h2>
      <p class="intro">
        A flux component is not a description of DOM that a runtime reconciles: it is a custom element the browser
        itself knows about. Use it anywhere HTML goes.
      </p>
      <site-elements></site-elements>
    </section>

    <section class="band" id="features">
      <div class="kicker">In the box</div>
      <h2>Everything a real app needs</h2>
      <p class="intro">
        Not a view layer you have to complete: components, DI, streams, typed templates and a store, designed together.
      </p>
      <site-features></site-features>
    </section>

    <section class="band" id="size">
      <div class="kicker">The numbers</div>
      <h2>The same app, nine frameworks</h2>
      <p class="intro">
        One counter app, built for production with each framework's default setup, then weighed.
        flux carries a full toolkit and still ships a fraction of the big three.
      </p>
      <size-chart></size-chart>
    </section>

    <section class="band" id="demo">
      <div class="kicker">Live</div>
      <h2>A task board, in flux</h2>
      <p class="intro">
        Everything on this page is flux. The board below uses keyed lists, typed @Output events,
        persistence and dependency tracking. Open the devtools: every component is a native custom element.
      </p>
      <div class="screen">
        <div class="bar"><i></i><i></i><i></i><span>flux-tasks</span></div>
        <flux-tasks></flux-tasks>
      </div>
    </section>

    <footer>
      This page is a flux app: every section is a native custom element, rendered under a CSP without unsafe-eval.<br>
      @microphi/flux · MIT · part of <a href="https://github.com/microph1/microphi">microphi</a>
    </footer>
  `,
})
export class FluxSite implements OnInit, OnViewInit, OnDestroy {
  nativeElement!: HTMLElement;

  private readonly onHashChange = () => this.scrollTo(location.hash, false);

  /**
   * In-page links: the browser resolves `#id` against the document, but the
   * sections live in this component's shadow root, so it never finds them.
   * Clicks from nested components (the hero's buttons) arrive here too, as
   * click is a composed event.
   */
  @HostListener('click')
  navigate(event: MouseEvent) {
    const link = event.composedPath().find((node): node is HTMLAnchorElement => node instanceof HTMLAnchorElement);
    const hash = link?.getAttribute('href');
    if (!hash?.startsWith('#') || !this.section(hash)) {
      return;
    }

    event.preventDefault();
    if (location.hash !== hash) {
      history.pushState(null, '', hash);
    }
    this.scrollTo(hash, true);
  }

  fxOnInit() {
    // back / forward between in-page links
    window.addEventListener('hashchange', this.onHashChange);
    window.addEventListener('popstate', this.onHashChange);
  }

  fxOnViewInit() {
    // opened with a hash: wait for the sections' own components to lay out
    if (location.hash) {
      setTimeout(() => this.scrollTo(location.hash, false), 150);
    }
  }

  fxOnDestroy() {
    window.removeEventListener('hashchange', this.onHashChange);
    window.removeEventListener('popstate', this.onHashChange);
  }

  private section(hash: string): HTMLElement | null {
    return hash.length > 1 ? this.nativeElement.shadowRoot!.getElementById(hash.slice(1)) : null;
  }

  private scrollTo(hash: string, smooth: boolean) {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.section(hash)?.scrollIntoView({ behavior: smooth && !reduced ? 'smooth' : 'auto' });
  }
}
