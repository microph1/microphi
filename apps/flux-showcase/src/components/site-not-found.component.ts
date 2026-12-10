import { Component, css, html } from '@microphi/flux';
import { bands } from './shared.styles';

/** the router's `**` route */
@Component({
  selector: 'site-not-found',
  style: bands + css`
    :host {
      display: block;
      padding-top: 40px;
    }
  `,
  template: html`
    <section class="band">
      <div class="kicker">404</div>
      <h2>Nothing routes here</h2>
      <p class="intro">No route matched this path, so the router showed its <code>**</code> route. <a href="/">Back home</a>.</p>
    </section>
  `,
})
export class SiteNotFound {}
