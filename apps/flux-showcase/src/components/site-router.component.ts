import { Component, Input, OnChanges, css, html } from '@microphi/flux';
import { codeStyles, highlight } from '../highlight';
import { neighbours } from '../data/nav';
import { docStyles } from './doc.styles';
import { screen } from './shared.styles';
import './docs-shell.component';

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

const GUARD = `// a page that moved: the guard answers its new path
const moved = (to: (route: ActivatedRoute) => string): CanActivate => (route) => to(route);

{ path: 'stack/:doc', component: SiteNotFound,
  canActivate: [moved((route) => \`/ecosystem/\${route.params['doc']}\`)] }

// or keep people out
{ path: 'admin', component: AdminPage, canActivate: [() => injector(Session).isAdmin$] }`;

/**
 * The router's own page, loaded on first visit: this module, and the
 * <site-router> element it defines, are not in the main bundle.
 */
@Component({
  selector: 'site-router',
  style: codeStyles + docStyles + screen + css`
    :host {
      display: block;
    }

    .columns {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 24px;
      margin-bottom: 8px;
    }

    .columns pre {
      margin: 0;
      font-size: 12.5px;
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

    .live li + li {
      margin-top: 0;
    }

    .live a {
      display: inline-block;
      padding: 6px 12px;
      font: 13px var(--mono);
      color: var(--cyan);
      border: 1px solid var(--line);
      border-radius: var(--radius);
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
    <docs-shell>
      <div class="page">
        <article>
          <header>
            <div class="kicker">Guide</div>
            <h1>Routing</h1>
            <p class="tagline">A router that sees into shadow roots</p>
            <div class="lead">
              <p>
                Routes on the History API, params as typed inputs, lazy pages, and links that work from any component:
                the browser alone never finds an <code>#id</code> inside a shadow root, the router does.
                This page was loaded on demand.
              </p>
            </div>
            <div class="links">
              <a href="https://github.com/microph1/microphi/tree/master/packages/flux#routing" rel="external">Router reference on GitHub ↗</a>
            </div>
          </header>

          <section id="routing">
            <h2>Routes, live</h2>
            <p>The router page of this site, as routed, and links that change what it shows.</p>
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

          <section id="params">
            <h2>Params are inputs</h2>
            <p>
              <code>:params</code> and query parameters arrive as the component's own <code>@Input()</code>s, before the
              first render. Following a link to the same route with other params keeps the instance and calls
              <code>fxOnChanges</code>: the counter above keeps counting.
            </p>
            <pre [innerHTML]="page"></pre>
          </section>

          <section id="guards">
            <h2>Guards and redirects</h2>
            <p>
              A route's <code>canActivate</code> guards run before it is shown (and before a lazy page loads): each answers
              <code>true</code>, <code>false</code> to cancel, or a path to redirect to, directly, as a Promise or as an
              Observable. This site redirects the pages that moved that way.
            </p>
            <pre [innerHTML]="guard"></pre>
          </section>

          <nav class="pager" aria-label="Previous and next page">
            <a class="previous" fx-if="pager.previous" [href]="pager.previous.href"><small>Previous</small>{{ pager.previous.label }}</a>
            <a class="next" fx-if="pager.next" [href]="pager.next.href"><small>Next</small>{{ pager.next.label }}</a>
          </nav>
        </article>

        <nav class="toc" aria-label="On this page">
          <p class="title">On this page</p>
          <ul>
            <li><a href="#routing">Routes, live</a></li>
            <li><a href="#params">Params are inputs</a></li>
            <li><a href="#guards">Guards and redirects</a></li>
          </ul>
        </nav>
      </div>
    </docs-shell>
  `,
})
export class SiteRouter implements OnChanges<SiteRouter> {
  @Input() name?: string;
  @Input() from?: string;

  /** fxOnChanges calls on this instance */
  changes = 0;

  readonly routes = highlight(ROUTES);
  readonly page = highlight(PAGE);
  readonly guard = highlight(GUARD);
  readonly pager = neighbours('/router');

  fxOnChanges() {
    this.changes++;
  }
}
