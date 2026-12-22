import { Component, css, html } from '@microphi/flux';
import { codeStyles, highlight } from '../highlight';
import { GITHUB, LAYERS } from '../data/stack';
import { docStyles } from './doc.styles';
import './docs-shell.component';

/** the microphi packages around flux: one card per package, by where it runs */
@Component({
  selector: 'site-ecosystem',
  style: codeStyles + docStyles + css`
    :host {
      display: block;
    }

    article {
      max-width: none;
    }

    header {
      max-width: 780px;
      border-bottom: 0;
      margin-bottom: 0;
    }

    .layer {
      scroll-margin-top: calc(var(--nav-height) + 24px);
      padding: 40px 0 16px;
      border-top: 1px solid var(--line);
    }

    .layer h2 {
      margin: 8px 0 8px;
    }

    .layer > p {
      max-width: 68ch;
      margin: 0 0 28px;
    }

    .packages {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 440px), 1fr));
      gap: 16px;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .packages > li {
      display: flex;
      margin: 0;
    }

    .card {
      display: flex;
      flex-direction: column;
      flex: 1;
      min-width: 0;
      padding: 22px 22px 20px;
      background: rgba(24, 10, 61, 0.45);
      border: 1px solid var(--line);
      border-radius: var(--radius);
      transition: border-color 160ms;
    }

    .card:hover {
      border-color: rgba(0, 229, 255, 0.45);
    }

    h3 {
      margin: 0 0 4px;
      font: 600 16px var(--mono);
      color: var(--text);
    }

    .card .tagline {
      margin: 0 0 12px;
      font: 500 14px var(--font);
      color: var(--amber);
    }

    .card .body {
      margin: 0 0 16px;
      font-size: 15px;
      line-height: 1.65;
    }

    .card pre {
      margin: 0 0 18px;
      font-size: 12.5px;
    }

    .card .links {
      margin-top: auto;
    }

    .card .links a.primary {
      color: var(--accent-ink);
      background: var(--cyan);
      border-color: var(--cyan);
      font-weight: 600;
    }
  `,
  template: html`
    <docs-shell>
      <article>
        <header>
          <div class="kicker">Ecosystem</div>
          <h1>flux is one part of microphi</h1>
          <p class="tagline">Small TypeScript packages, one design, front to back</p>
          <div class="lead">
            <p>
              microphi is a set of small TypeScript packages that share one design: decorators record what you mean, a
              runtime reads it, and every package ships with the test doubles for it. Take one, or build the whole app,
              front to back, on the same container.
            </p>
          </div>
          <pre class="install" [innerHTML]="install"></pre>
        </header>

        <section class="layer" fx-for="layer of layers; track layer.id" [id]="layer.id">
          <div class="kicker">{{ layer.kicker }}</div>
          <h2>{{ layer.title }}</h2>
          <p>{{ layer.intro }}</p>
          <ul class="packages">
            <li fx-for="pkg of layer.packages; track pkg.name">
              <div class="card">
                <h3>{{ pkg.name }}</h3>
                <p class="tagline">{{ pkg.tagline }}</p>
                <p class="body">{{ pkg.body }}</p>
                <pre [innerHTML]="pkg.code"></pre>
                <div class="links">
                  <a class="primary" [href]="pkg.docs">Docs</a>
                  <a [href]="pkg.source" rel="external">Source ↗</a>
                  <a [href]="pkg.npm" rel="external">npm ↗</a>
                </div>
              </div>
            </li>
          </ul>
        </section>
      </article>
    </docs-shell>
  `,
})
export class SiteEcosystem {
  readonly install = highlight(`// one container from the UI to the database
npm i @microphi/flux @microphi/di @microphi/store
npm i @microphi/endpoint @microphi/sql`);

  readonly layers = LAYERS.map((layer) => ({
    ...layer,
    packages: layer.packages.map((pkg) => ({
      ...pkg,
      code: highlight(pkg.code),
      docs: pkg.home ?? `/ecosystem/${pkg.name.replace('@microphi/', '')}`,
      source: `${GITHUB}/${pkg.name.replace('@microphi/', '')}#readme`,
      npm: `https://www.npmjs.com/package/${pkg.name}`,
    })),
  }));
}
