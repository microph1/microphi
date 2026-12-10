import { Component, OnDestroy, OnInit, css, html } from '@microphi/flux';
import { codeStyles, highlight } from '../highlight';
import { bands } from './shared.styles';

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
  style: bands + codeStyles + css`
    :host {
      display: block;
      padding-top: 40px;
    }

    .cards {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
      gap: 18px;
      margin: 0 0 56px;
      padding: 0;
      list-style: none;
    }

    .cards li {
      display: flex;
      flex-direction: column;
      padding: 22px 22px 20px;
      background: linear-gradient(180deg, rgba(24, 10, 61, 0.7), rgba(7, 2, 15, 0.75));
      border: 1px solid var(--line);
      border-top: 2px solid var(--magenta-dim);
      border-radius: var(--radius);
      transition: border-color 200ms, box-shadow 200ms, transform 200ms;
    }

    .cards li:hover {
      border-top-color: var(--magenta);
      box-shadow: 0 -8px 40px -20px rgba(255, 43, 214, 0.7);
      transform: translateY(-2px);
    }

    h3 {
      margin: 0 0 8px;
      font: 600 19px var(--font);
      color: var(--text);
    }

    .cards p {
      margin: 0 0 18px;
      font-size: 14.5px;
      color: var(--ink-200);
    }

    .cards a {
      margin-top: auto;
      font: 13px var(--mono);
      color: var(--cyan);
      text-decoration: none;
    }

    .cards a:hover {
      text-shadow: var(--glow-cyan);
    }

    .columns {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(340px, 1fr));
      gap: 28px;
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
      padding: 3px 7px;
      border: 1px solid var(--line);
      border-radius: 4px;
      color: var(--ink-200);
    }

    .codes li.logged {
      border-color: var(--cyan-dim);
    }

    .codes li.retired {
      opacity: 0.45;
      text-decoration: line-through;
    }

    .note {
      max-width: 62ch;
      margin: 40px 0 0;
      color: var(--muted);
      font-size: 15px;
    }
  `,
  template: html`
    <section class="band" id="agents">
      <div class="kicker">For AI agents</div>
      <h2>Docs your coding agent can read</h2>
      <p class="intro">
        flux looks like Angular and is not, which is exactly where an agent goes wrong. These files give it the rules,
        a reference with tested examples, and every error code, in formats made to be read by a model.
      </p>

      <ul class="cards">
        <li fx-for="resource of resources; track resource.href">
          <h3>{{ resource.title }}</h3>
          <p>{{ resource.body }}</p>
          <a [href]="resource.href" rel="external">{{ resource.label }} →</a>
        </li>
      </ul>

      <div class="columns">
        <pre [innerHTML]="install"></pre>

        <div class="screen">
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

      <p class="note">
        If your setup has them, the flux MCP server (<code>@microphi/flux-mcp</code>) checks templates and explains
        errors against your own project, and the dev-mode <code>window.__flux</code> API lets an agent inspect the
        components on a running page. Everything above works without them.
      </p>
    </section>
  `,
})
export class SiteAgents implements OnInit, OnDestroy {
  readonly resources = RESOURCES;
  readonly install = highlight(INSTALL);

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
