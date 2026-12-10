import { Component, css, html } from '@microphi/flux';
import { bands } from './shared.styles';

/** the home page: hero, the sections and the task board as a live demo */
@Component({
  selector: 'site-home',
  style: bands + css`
    :host {
      display: block;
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
  `,
})
export class SiteHome {}
