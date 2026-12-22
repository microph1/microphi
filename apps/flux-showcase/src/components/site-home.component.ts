import { Component, OnDestroy, css, html } from '@microphi/flux';
import { LAYERS } from '../data/stack';
import { footprintOf, kilobytes } from '../data/footprints';
import { codeStyles, highlight } from '../highlight';
import { bands } from './shared.styles';

interface Pillar {
  /** a big glyph or number, as HTML */
  figure: string;
  title: string;
  body: string;
  href: string;
  link: string;
}

const INSTALL = 'npm i @microphi/flux @microphi/di rxjs reflect-metadata';

const FIRST_COMPONENT = `@Component({
  selector: 'fx-counter',
  template: html\`
    <button (click)="counter = counter + 1">
      clicked {{ counter }} times
    </button>
  \`,
})
export class FxCounter {
  counter = 0;
}

@App({ declarations: [FxCounter] })
class Counter {}

bootstrap(Counter);`;

/**
 * The home page, as one argument: why flux (the pillars), how it looks
 * (elements, streams, the feature cards), the proof (sizes, the live board),
 * the ecosystem around it, and how to start.
 */
@Component({
  selector: 'site-home',
  style: bands + codeStyles + css`
    :host {
      display: block;
    }

    /* why: three pillars, right under the hero */
    .pillars {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 1px;
      margin: 0;
      padding: 0;
      list-style: none;
      background: var(--line);
      border: 1px solid var(--line);
      border-radius: var(--radius);
      overflow: hidden;
    }

    .pillars li {
      display: flex;
      flex-direction: column;
      padding: 28px 28px 24px;
      background: rgba(13, 2, 33, 0.92);
    }

    .pillars .figure {
      font: 400 30px / 1 var(--display);
      color: var(--text);
    }

    .pillars .figure em {
      font-style: normal;
      color: var(--magenta-hot);
    }

    .pillars h3 {
      margin: 18px 0 8px;
      font: 600 18px / 1.3 var(--font);
      color: var(--text);
    }

    .pillars p {
      margin: 0 0 18px;
      font-size: 15.5px;
      line-height: 1.6;
      color: var(--ink-200);
    }

    .pillars a,
    .more a {
      margin-top: auto;
      font: 500 14px var(--font);
      color: var(--cyan);
      text-decoration: none;
    }

    .pillars a:hover,
    .more a:hover {
      text-decoration: underline;
      text-underline-offset: 3px;
    }

    .more {
      margin: 32px 0 0;
    }

    /* ecosystem: the packages by where they run */
    .layers {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 32px;
    }

    .layer-kicker {
      margin-bottom: 12px;
      font: 600 11px / 1.4 var(--mono);
      letter-spacing: 0.2em;
      text-transform: uppercase;
      color: var(--muted);
    }

    .layer ul {
      margin: 0;
      padding: 0;
      list-style: none;
      border-top: 1px solid var(--line);
    }

    .layer a {
      display: block;
      padding: 12px 0;
      border-bottom: 1px solid var(--line);
      text-decoration: none;
    }

    .pkg {
      display: block;
      font: 500 15px var(--mono);
      color: var(--text);
      transition: color 120ms;
    }

    .what {
      font-size: 14px;
      color: var(--ink-200);
    }

    .layer a:hover .pkg {
      color: var(--cyan);
    }

    /* get started */
    .start {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr);
      gap: 48px;
      align-items: center;
    }

    .start .intro {
      margin-bottom: 28px;
    }

    .steps {
      margin: 0 0 32px;
      padding: 0;
      list-style: none;
      counter-reset: step;
    }

    .steps li {
      position: relative;
      padding: 0 0 18px 40px;
      font-size: 16px;
      color: var(--ink-200);
      counter-increment: step;
    }

    .steps li::before {
      content: counter(step);
      position: absolute;
      left: 0;
      top: 0;
      width: 26px;
      height: 26px;
      font: 600 13px / 26px var(--mono);
      text-align: center;
      color: var(--magenta-hot);
      border: 1px solid var(--magenta-dim);
      border-radius: 50%;
    }

    .steps code {
      font: 0.9em var(--mono);
      color: var(--cyan);
    }

    .install {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 24px;
      padding: 10px 10px 10px 16px;
      font: 13.5px var(--mono);
      color: var(--ink-100);
      background: rgba(7, 2, 15, 0.86);
      border: 1px solid var(--line);
      border-radius: var(--radius);
    }

    .install > span {
      min-width: 0;
      overflow-x: auto;
      white-space: nowrap;
    }

    .install .prompt {
      color: var(--magenta-hot);
    }

    .install button {
      flex: none;
      padding: 6px 12px;
      font: 600 12px var(--font);
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--ink-100);
      background: transparent;
      border: 1px solid var(--line);
      border-radius: var(--radius);
      cursor: pointer;
    }

    .install button:hover {
      border-color: var(--cyan);
    }

    .ctas {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
    }

    .button {
      display: inline-block;
      padding: 12px 20px;
      font: 600 15px var(--font);
      text-decoration: none;
      border-radius: var(--radius);
      transition: background 120ms, border-color 120ms;
    }

    .button.primary {
      color: var(--accent-ink);
      background: var(--magenta);
    }

    .button.primary:hover {
      background: var(--magenta-hot);
    }

    .button.secondary {
      color: var(--text);
      border: 1px solid var(--line);
    }

    .button.secondary:hover {
      border-color: var(--ink-300);
    }

    @media (max-width: 960px) {
      .pillars,
      .layers,
      .start {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
  template: html`
    <site-hero id="top"></site-hero>

    <section class="band" id="why">
      <div class="kicker">Why flux</div>
      <h2>The components you would write in Angular, as elements the browser owns</h2>
      <p class="intro">
        flux keeps the parts of Angular that make large apps pleasant (decorators, dependency injection, RxJS, typed
        templates) and drops the parts that make them heavy: no modules, no zone, no virtual DOM, no runtime between
        your component and the page.
      </p>
      <ul class="pillars">
        <li fx-for="pillar of pillars; track pillar.title">
          <span class="figure" [innerHTML]="pillar.figure"></span>
          <h3>{{ pillar.title }}</h3>
          <p>{{ pillar.body }}</p>
          <a [href]="pillar.href">{{ pillar.link }} →</a>
        </li>
      </ul>
    </section>

    <section class="band" id="elements">
      <div class="kicker">Native custom elements</div>
      <h2>Use it anywhere HTML goes</h2>
      <p class="intro">
        A flux component is not a description of DOM that a runtime reconciles: it is a custom element the browser
        itself knows about.
      </p>
      <site-elements></site-elements>
    </section>

    <section class="band" id="streams">
      <div class="kicker">RxJS built in</div>
      <h2>Observables straight into the template</h2>
      <p class="intro">
        A component property holding any Observable renders as its latest value: a Subject, a store's select(), any
        stream. flux subscribes while the element is on the page and unsubscribes when it leaves. No async pipe, no
        subscribe, no takeUntil.
      </p>
      <site-streams></site-streams>
    </section>

    <section class="band" id="features">
      <div class="kicker">In the box</div>
      <h2>Everything a real app needs</h2>
      <p class="intro">
        Not a view layer you have to complete: components, DI, streams, typed templates and a store, designed together.
      </p>
      <site-features></site-features>
      <p class="more"><a href="/docs">Read the docs →</a></p>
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

    <section class="band" id="ecosystem">
      <span id="stack"></span>
      <div class="kicker">Ecosystem</div>
      <h2>One stack, front to back</h2>
      <p class="intro">
        flux is part of microphi: small TypeScript packages that share one container, one decorator-driven design and
        their own test doubles. The same DI runs your components, your API and your database access.
      </p>
      <div class="layers">
        <div class="layer" fx-for="layer of layers; track layer.id">
          <div class="layer-kicker">{{ layer.kicker }}</div>
          <ul>
            <li fx-for="pkg of layer.packages; track pkg.name">
              <a [href]="pkg.href">
                <span class="pkg">{{ pkg.name }}</span>
                <span class="what">{{ pkg.tagline }}</span>
              </a>
            </li>
          </ul>
        </div>
      </div>
      <p class="more"><a href="/ecosystem">Every package, with code →</a></p>
    </section>

    <section class="band" id="start">
      <div class="start">
        <div>
          <div class="kicker">Get started</div>
          <h2>A component in three steps</h2>
          <p class="intro">No CLI, no generator: a class, a template and one call.</p>
          <ol class="steps">
            <li>Install flux, the container and RxJS.</li>
            <li>Turn on <code>experimentalDecorators</code> in tsconfig.json.</li>
            <li>Declare your components in an <code>@App</code> and <code>bootstrap</code> it.</li>
          </ol>
          <div class="install">
            <span><span class="prompt">$</span> {{ install }}</span>
            <button (click)="copy()">{{ copied ? 'Copied' : 'Copy' }}</button>
          </div>
          <div class="ctas">
            <a class="button primary" href="/docs/quick-start">Read the quick start</a>
            <a class="button secondary" href="/playground">Open the playground</a>
          </div>
        </div>
        <pre [innerHTML]="firstComponent"></pre>
      </div>
    </section>
  `,
})
export class SiteHome implements OnDestroy {
  readonly install = INSTALL;
  readonly firstComponent = highlight(FIRST_COMPONENT);
  copied = false;

  readonly pillars: Pillar[] = [
    {
      figure: '&lt;<em>el</em>&gt;',
      title: 'Native custom elements',
      body: 'Every component is a real element with its own shadow DOM, usable from plain HTML, React or Vue. Nothing to wrap, nothing to adapt.',
      href: '#elements',
      link: 'See it on this page',
    },
    {
      figure: 'x<em>$</em>',
      title: 'RxJS, built in',
      body: 'Put an Observable in a property and the template shows its latest value. Subscriptions follow the element: no async pipe, no cleanup.',
      href: '#streams',
      link: 'How streams render',
    },
    {
      figure: `${kilobytes(footprintOf('flux').js.gzip)}<em>KB</em>`,
      title: 'A fraction of the weight',
      body: 'Compiled templates and fine-grained updates, with no eval: a whole app gzipped, under a strict Content Security Policy.',
      href: '#size',
      link: 'Compare nine frameworks',
    },
  ];

  readonly layers = LAYERS.map((layer) => ({
    ...layer,
    packages: layer.packages.map((pkg) => ({
      ...pkg,
      href: pkg.home ?? `/ecosystem/${pkg.name.replace('@microphi/', '')}`,
    })),
  }));

  private reset?: ReturnType<typeof setTimeout>;

  async copy() {
    await navigator.clipboard.writeText(INSTALL);
    this.copied = true;
    clearTimeout(this.reset);
    this.reset = setTimeout(() => {
      this.copied = false;
    }, 1800);
  }

  fxOnDestroy() {
    clearTimeout(this.reset);
  }
}
