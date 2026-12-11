import { Component, css, html } from '@microphi/flux';
import { codeStyles, highlight } from '../highlight';
import { GITHUB, LAYERS } from '../data/stack';
import { bands } from './shared.styles';

/** the rest of microphi: one card per package, by where it runs */
@Component({
  selector: 'site-stack',
  style: bands + codeStyles + css`
    :host {
      display: block;
      padding-top: 40px;
    }

    .packages {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 500px), 1fr));
      gap: 18px;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .packages > li {
      display: flex;
    }

    article {
      display: flex;
      flex-direction: column;
      flex: 1;
      min-width: 0;
      padding: 22px 22px 20px;
      background: linear-gradient(180deg, rgba(24, 10, 61, 0.7), rgba(7, 2, 15, 0.75));
      border: 1px solid var(--line);
      border-top: 2px solid var(--cyan-dim);
      border-radius: var(--radius);
      transition: border-color 200ms, box-shadow 200ms, transform 200ms;
    }

    article:hover {
      border-top-color: var(--cyan);
      box-shadow: 0 -8px 40px -20px rgba(0, 240, 255, 0.6);
      transform: translateY(-2px);
    }

    h3 {
      margin: 0 0 4px;
      font: 600 17px var(--mono);
      color: var(--text);
    }

    .tagline {
      margin: 0 0 10px;
      font-size: 13px;
      letter-spacing: 0.04em;
      color: var(--amber);
    }

    .body {
      margin: 0 0 16px;
      font-size: 14.5px;
      color: var(--ink-200);
    }

    pre {
      margin: 0 0 16px;
      font-size: 12px;
    }

    .links {
      display: flex;
      gap: 18px;
      margin-top: auto;
      font: 13px var(--mono);
    }

    .links a {
      color: var(--cyan);
      text-decoration: none;
    }

    .links a:hover {
      text-shadow: var(--glow-cyan);
    }

    .install {
      max-width: 720px;
    }
  `,
  template: html`
    <section class="band" id="stack">
      <div class="kicker">microphi</div>
      <h2>flux is one part of a stack</h2>
      <p class="intro">
        microphi is a set of small TypeScript packages that share one design: decorators record what you mean, a
        runtime reads it, and every package ships with the test doubles for it. Take one, or build the whole app,
        front to back, on the same container.
      </p>
      <pre class="install" [innerHTML]="install"></pre>
    </section>

    <section class="band" fx-for="layer of layers; track layer.id" [id]="layer.id">
      <div class="kicker">{{ layer.kicker }}</div>
      <h2>{{ layer.title }}</h2>
      <p class="intro">{{ layer.intro }}</p>
      <ul class="packages">
        <li fx-for="pkg of layer.packages; track pkg.name">
          <article>
            <h3>{{ pkg.name }}</h3>
            <p class="tagline">{{ pkg.tagline }}</p>
            <p class="body">{{ pkg.body }}</p>
            <pre [innerHTML]="pkg.code"></pre>
            <div class="links">
              <a [href]="pkg.docs">read more →</a>
              <a [href]="pkg.source" rel="external">source →</a>
              <a [href]="pkg.npm" rel="external">npm →</a>
            </div>
          </article>
        </li>
      </ul>
    </section>
  `,
})
export class SiteStack {
  readonly install = highlight(`// one container from the UI to the database
npm i @microphi/flux @microphi/di @microphi/store
npm i @microphi/endpoint @microphi/sql`);

  readonly layers = LAYERS.map((layer) => ({
    ...layer,
    packages: layer.packages.map((pkg) => ({
      ...pkg,
      code: highlight(pkg.code),
      docs: pkg.home ?? `/stack/${pkg.name.replace('@microphi/', '')}`,
      source: `${GITHUB}/${pkg.name.replace('@microphi/', '')}#readme`,
      npm: `https://www.npmjs.com/package/${pkg.name}`,
    })),
  }));
}
