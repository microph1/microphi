import { Component, OnDestroy, OnInit, css, html } from '@microphi/flux';
import { codeStyles, highlight } from '../highlight';
import { neighbours } from '../data/nav';
import { docStyles } from './doc.styles';
import { screen } from './shared.styles';
import './docs-shell.component';

interface Resource {
  title: string;
  href: string;
  /** what the link shows, e.g. the path */
  label: string;
  body: string;
}

interface CatalogEntry {
  code: string;
  title: string;
  status: 'thrown' | 'logged' | 'retired';
}

const GITHUB = 'https://github.com/microph1/microphi/tree/master';

const RESOURCES: Resource[] = [
  {
    title: 'llms.txt',
    href: '/llms.txt',
    label: '/llms.txt',
    body: 'The index, in the llmstxt.org format: what flux is, the rules that trip agents up, and where every doc lives.',
  },
  {
    title: 'llms-full.txt',
    href: '/llms-full.txt',
    label: '/llms-full.txt',
    body: 'Everything in one self-contained file: setup, tested example components and their tests, the rules, template syntax, router, flux-check, DI and every error code. Generated from the package docs, so it cannot drift.',
  },
  {
    title: 'errors.json',
    href: '/errors.json',
    label: '/errors.json',
    body: 'Every FLUX error code with its title, status, cause, fix and docs link. Also shipped in the npm package as @microphi/flux/errors.json.',
  },
  {
    title: 'Claude Code plugin',
    href: `${GITHUB}/plugins/flux`,
    label: 'plugins/flux',
    body: 'A flux skill Claude loads on its own when it touches flux code, plus /flux:new-component and /flux:explain-error.',
  },
];

const INSTALL = `// in a terminal
claude plugin marketplace add microph1/microphi
claude plugin install flux@microphi

// or just tell any agent
"Read /llms-full.txt before writing flux code,
 and run flux-check after every change."`;

/** the page for AI coding agents and the people who run them */
@Component({
  selector: 'site-agents',
  style: codeStyles + docStyles + screen + css`
    :host {
      display: block;
    }

    .cards {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 230px), 1fr));
      gap: 16px;
      margin: 0 0 16px;
      padding: 0;
      list-style: none;
    }

    .cards li {
      display: flex;
      flex-direction: column;
      margin: 0;
      padding: 20px;
      background: rgba(24, 10, 61, 0.45);
      border: 1px solid var(--line);
      border-radius: var(--radius);
      transition: border-color 160ms;
    }

    .cards li:hover {
      border-color: var(--magenta-dim);
    }

    h3 {
      margin: 0 0 8px;
      font: 600 17px var(--font);
      color: var(--text);
    }

    .cards p {
      margin: 0 0 16px;
      font-size: 14.5px;
      line-height: 1.6;
    }

    .cards a {
      margin-top: auto;
      font: 13px var(--mono);
      text-decoration: none;
    }

    .columns {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 24px;
    }

    .columns pre {
      margin: 0;
    }

    .live {
      padding: 20px 22px;
    }

    dl {
      display: grid;
      grid-template-columns: max-content 1fr;
      gap: 8px 18px;
      margin: 0 0 18px;
      font: 14px var(--mono);
    }

    dt {
      color: var(--muted);
    }

    dd {
      margin: 0;
      color: var(--amber);
    }

    .codes {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin: 0;
      padding: 0;
      list-style: none;
      font: 12px var(--mono);
    }

    .codes li {
      margin: 0;
      padding: 3px 7px;
      font: inherit;
      border: 1px solid var(--line);
      border-radius: 4px;
      color: var(--ink-200);
    }

    .codes li.logged {
      border-color: var(--cyan-dim);
    }

    .codes li.retired {
      opacity: 0.6;
      text-decoration: line-through;
    }
  `,
  template: html`
    <docs-shell>
      <div class="page">
        <article id="agents">
          <header>
            <div class="kicker">Resources</div>
            <h1>For AI agents</h1>
            <p class="tagline">Docs your coding agent can read</p>
            <div class="lead">
              <p>
                flux looks like Angular and is not, which is exactly where an agent goes wrong. These files give it the rules,
                a reference with tested examples, and every error code, in formats made to be read by a model.
              </p>
            </div>
          </header>

          <section id="files">
            <h2>The files</h2>
            <ul class="cards">
              <li fx-for="resource of resources; track resource.href">
                <h3>{{ resource.title }}</h3>
                <p>{{ resource.body }}</p>
                <a [href]="resource.href" rel="external">{{ resource.label }} →</a>
              </li>
            </ul>
          </section>

          <section id="setup">
            <h2>Setting up your agent</h2>
            <div class="columns">
              <pre [innerHTML]="install"></pre>

              <div class="screen" id="errors">
                <div class="bar"><i></i><i></i><i></i><span>errors.json</span></div>
                <div class="live">
                  <p class="loading" fx-if="state === 'loading'">Loading the catalog…</p>
                  <p class="failed" fx-if="state === 'failed'">The catalog could not be loaded.</p>
                  <dl fx-if="state === 'ready'">
                    <dt>codes</dt><dd class="total">{{ errors.length }}</dd>
                    <dt>thrown</dt><dd class="thrown">{{ count('thrown') }}</dd>
                    <dt>logged</dt><dd class="logged">{{ count('logged') }}</dd>
                    <dt>retired</dt><dd class="retired">{{ count('retired') }}</dd>
                  </dl>
                  <ul class="codes">
                    <li fx-for="entry of errors; track entry.code" [className]="entry.status" [attr.title]="entry.title">{{ entry.code }}</li>
                  </ul>
                </div>
              </div>
            </div>
          </section>

          <section id="tools">
            <h2>When your setup has more</h2>
            <p class="note">
              If your setup has them, the flux MCP server (<code>@microphi/flux-mcp</code>) checks templates and explains
              errors against your own project, and the dev-mode <code>window.__flux</code> API lets an agent inspect the
              components on a running page. Everything above works without them.
            </p>
          </section>

          <nav class="pager" aria-label="Previous and next page">
            <a class="previous" fx-if="pager.previous" [href]="pager.previous.href"><small>Previous</small>{{ pager.previous.label }}</a>
            <a class="next" fx-if="pager.next" [href]="pager.next.href"><small>Next</small>{{ pager.next.label }}</a>
          </nav>
        </article>

        <nav class="toc" aria-label="On this page">
          <p class="title">On this page</p>
          <ul>
            <li><a href="#files">The files</a></li>
            <li><a href="#setup">Setting up your agent</a></li>
            <li><a href="#tools">When your setup has more</a></li>
          </ul>
        </nav>
      </div>
    </docs-shell>
  `,
})
export class SiteAgents implements OnInit, OnDestroy {
  readonly resources = RESOURCES;
  readonly install = highlight(INSTALL);
  readonly pager = neighbours('/agents');

  errors: CatalogEntry[] = [];
  state: 'loading' | 'ready' | 'failed' = 'loading';

  private readonly abort = new AbortController();

  fxOnInit() {
    fetch('/errors.json', { signal: this.abort.signal })
      .then((response) => response.ok ? response.json() : Promise.reject(new Error(`HTTP ${response.status}`)))
      .then((catalog: { errors: CatalogEntry[] }) => {
        this.errors = catalog.errors;
        this.state = 'ready';
      })
      .catch((error: unknown) => {
        if (!this.abort.signal.aborted) {
          console.error('site-agents: cannot load /errors.json', error);
          this.state = 'failed';
        }
      });
  }

  fxOnDestroy() {
    this.abort.abort();
  }

  count(status: CatalogEntry['status']): number {
    return this.errors.filter((entry) => entry.status === status).length;
  }
}
