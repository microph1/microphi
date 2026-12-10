import { Component, Input, OnChanges, css, html } from '@microphi/flux';
import { codeStyles, highlight } from '../highlight';
import { bands } from './shared.styles';

const ROUTES = `@App({
  declarations: [FluxSite, SiteHome, SiteNotFound],
  providers: [provideRouter([
    { path: '', component: SiteHome },
    { path: 'router', loadComponent: () =>
      import('./site-router.component').then((m) => m.SiteRouter) },
    { path: 'router/:name', loadComponent: () =>
      import('./site-router.component').then((m) => m.SiteRouter) },
    { path: '**', component: SiteNotFound },
  ])],
})
class Showcase {}`;

const PAGE = `@Component({ selector: 'site-router', template })
export class SiteRouter implements OnChanges<SiteRouter> {
  @Input() name?: string;   // from :name
  @Input() from?: string;   // from ?from=

  fxOnChanges() {
    this.changes++;         // same route, new params: same instance
  }
}`;

/**
 * The router's own page, loaded on first visit: this module, and the
 * <site-router> element it defines, are not in the main bundle.
 */
@Component({
  selector: 'site-router',
  style: bands + codeStyles + css`
    :host {
      display: block;
      padding-top: 40px;
    }

    .columns {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(340px, 1fr));
      gap: 28px;
    }

    pre {
      margin: 0;
      padding: 18px 20px;
      overflow-x: auto;
      font: 13px / 1.6 var(--mono);
      border: 1px solid var(--line);
      border-radius: 6px;
      background: rgba(7, 2, 15, 0.7);
    }

    .live {
      padding: 20px 22px;
    }

    .live ul {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      margin: 0 0 20px;
      padding: 0;
      list-style: none;
    }

    .live a {
      display: inline-block;
      padding: 6px 12px;
      font: 13px var(--mono);
      color: var(--cyan);
      border: 1px solid var(--line);
      border-radius: 6px;
      text-decoration: none;
    }

    .live a:hover {
      border-color: var(--cyan);
    }

    dl {
      display: grid;
      grid-template-columns: max-content 1fr;
      gap: 8px 18px;
      margin: 0;
      font: 14px var(--mono);
    }

    dt {
      color: var(--muted);
    }

    dd {
      margin: 0;
      color: var(--amber);
    }
  `,
  template: html`
    <section class="band" id="routing">
      <div class="kicker">Routing</div>
      <h2>A router that sees into shadow roots</h2>
      <p class="intro">
        Routes on the History API, params as typed inputs, lazy pages, and links that work from any component:
        the browser alone never finds an <code>#id</code> inside a shadow root, the router does.
        This page was loaded on demand.
      </p>

      <div class="columns">
        <pre [innerHTML]="routes"></pre>

        <div class="screen">
          <div class="bar"><i></i><i></i><i></i><span>site-router</span></div>
          <div class="live">
            <ul>
              <li><a id="to-ada" href="/router/ada">/router/ada</a></li>
              <li><a id="to-grace" href="/router/grace?from=nav">/router/grace?from=nav</a></li>
              <li><a id="to-none" href="/router">/router</a></li>
              <li><a id="to-demo" href="/#demo">/#demo</a></li>
            </ul>
            <dl>
              <dt>name</dt><dd class="name">{{ name ?? '(none)' }}</dd>
              <dt>from</dt><dd class="from">{{ from ?? '(none)' }}</dd>
              <dt>changes</dt><dd class="changes">{{ changes }}</dd>
            </dl>
          </div>
        </div>
      </div>
    </section>

    <section class="band" id="params">
      <div class="kicker">Params are inputs</div>
      <h2>The routed component, as written</h2>
      <p class="intro">
        <code>:params</code> and query parameters arrive as the component's own <code>@Input()</code>s, before the
        first render. Following a link to the same route with other params keeps the instance and calls
        <code>fxOnChanges</code>: the counter above keeps counting.
      </p>
      <pre [innerHTML]="page"></pre>
    </section>
  `,
})
export class SiteRouter implements OnChanges<SiteRouter> {
  @Input() name?: string;
  @Input() from?: string;

  /** fxOnChanges calls on this instance */
  changes = 0;

  readonly routes = highlight(ROUTES);
  readonly page = highlight(PAGE);

  fxOnChanges() {
    this.changes++;
  }
}
