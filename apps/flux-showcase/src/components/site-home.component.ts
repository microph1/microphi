import { Component, css, html } from '@microphi/flux';
import { LAYERS } from '../data/stack';
import { bands } from './shared.styles';

/** the home page: hero, the sections and the task board as a live demo */
@Component({
  selector: 'site-home',
  style: bands + css`
    :host {
      display: block;
    }

    .layers {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
      gap: 28px;
    }

    .layer-kicker {
      margin-bottom: 10px;
      font: 500 12px var(--mono);
      letter-spacing: 0.2em;
      text-transform: uppercase;
      color: var(--amber);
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
    }

    .what {
      font-size: 13.5px;
      color: var(--ink-200);
    }

    .layer a:hover .pkg {
      color: var(--cyan);
      text-shadow: var(--glow-cyan);
    }

    .more {
      margin: 28px 0 0;
      font: 14px var(--mono);
    }

    .more a {
      color: var(--cyan);
      text-decoration: none;
    }
  `,
  template: html`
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
    </section>

    <section class="band" id="stack">
      <div class="kicker">microphi</div>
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
              <a [href]="'/stack#' + layer.id">
                <span class="pkg">{{ pkg.name }}</span>
                <span class="what">{{ pkg.tagline }}</span>
              </a>
            </li>
          </ul>
        </div>
      </div>
      <p class="more"><a href="/stack">The whole stack, with code →</a></p>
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
  `,
})
export class SiteHome {
  readonly layers = LAYERS;
}
