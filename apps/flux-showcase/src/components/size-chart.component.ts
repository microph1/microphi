import { Component, css, html } from '@microphi/flux';
import { FOOTPRINTS, Footprint, footprintOf, kilobytes } from '../data/footprints';

type Metric = 'gzip' | 'brotli' | 'raw';

interface Row {
  name: string;
  version: string;
  size: string;
  width: string;
  flux: boolean;
  note?: string;
  elements: string;
  native: boolean;
}

const LABELS: Record<Metric, string> = { gzip: 'gzip', brotli: 'brotli', raw: 'minified' };

/** how each framework gets to a native custom element; not measured, from each project's docs */
const CUSTOM_ELEMENTS: Record<string, { how: string; native?: boolean }> = {
  'Vanilla TS': { how: 'by hand' },
  Solid: { how: 'add-on: solid-element' },
  Preact: { how: 'add-on: preact-custom-element' },
  Lit: { how: 'native', native: true },
  Svelte: { how: 'opt-in: customElement' },
  flux: { how: 'native', native: true },
  Vue: { how: 'opt-in: defineCustomElement' },
  React: { how: 'third-party wrapper' },
  'Angular zoneless': { how: 'add-on: @angular/elements' },
  Angular: { how: 'add-on: @angular/elements' },
};

/**
 * The measured JavaScript of the same app in nine frameworks (Angular with
 * and without zone.js). `rows` is a
 * getter over `metric`: dependency tracking re-sorts the chart when the
 * metric is assigned.
 */
@Component({
  selector: 'size-chart',
  style: css`
    :host {
      display: block;
    }

    .head {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: end;
      gap: 18px;
      margin-bottom: 26px;
    }

    .metrics {
      display: inline-flex;
      padding: 3px;
      border: 1px solid var(--line);
      border-radius: var(--radius);
      background: rgba(7, 2, 15, 0.6);
    }

    .metrics button {
      padding: 7px 14px;
      font: 600 12px var(--font);
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: var(--muted);
      background: none;
      border: 0;
      border-radius: 2px;
      cursor: pointer;
    }

    .metrics button.active {
      color: var(--accent-ink);
      background: var(--cyan);
      box-shadow: var(--glow-cyan);
    }

    .metrics button:focus-visible {
      outline: 2px solid var(--cyan);
      outline-offset: 2px;
    }

    .legend {
      font: 12px var(--mono);
      color: var(--muted);
    }

    ol {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      gap: 10px;
    }

    li {
      display: grid;
      grid-template-columns: 150px 1fr 92px 210px;
      align-items: center;
      gap: 16px;
    }

    .name {
      font: 600 15px var(--font);
      white-space: nowrap;
    }

    .version {
      display: block;
      font: 11px var(--mono);
      color: var(--muted);
    }

    .track {
      height: 22px;
      background: repeating-linear-gradient(90deg, rgba(157, 134, 214, 0.08) 0 1px, transparent 1px 40px);
      border-bottom: 1px solid var(--line);
    }

    .bar {
      height: 100%;
      background: linear-gradient(90deg, rgba(0, 229, 255, 0.15), rgba(0, 229, 255, 0.45));
      border-right: 2px solid var(--cyan);
      transition: width 700ms cubic-bezier(0.2, 0.8, 0.2, 1);
    }

    .size {
      font: 600 15px var(--mono);
      text-align: right;
      white-space: nowrap;
    }

    li.flux .name {
      color: var(--magenta-hot);
      text-shadow: var(--glow-magenta);
    }

    li.flux .bar {
      background: linear-gradient(90deg, rgba(255, 43, 214, 0.25), rgba(255, 43, 214, 0.75));
      border-right-color: var(--magenta-hot);
      box-shadow: 0 0 24px -2px rgba(255, 43, 214, 0.6);
    }

    li.flux .size {
      color: var(--magenta-hot);
    }

    .elements {
      font: 12px var(--mono);
      color: var(--muted);
    }

    .elements.native {
      font: 600 12px var(--font);
      letter-spacing: 0.16em;
      text-transform: uppercase;
      color: var(--cyan);
      text-shadow: var(--glow-cyan);
    }

    .elements.native::before {
      content: '◆ ';
    }

    .verdict {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 1px;
      margin: 34px 0 22px;
      background: var(--line);
      border: 1px solid var(--line);
    }

    .verdict div {
      padding: 18px 20px;
      background: var(--ink-950);
    }

    .verdict b {
      display: block;
      font: 600 34px var(--font);
      color: var(--amber);
      text-shadow: 0 0 22px rgba(255, 179, 71, 0.4);
    }

    .verdict span {
      font-size: 14px;
      color: var(--muted);
    }

    .fine {
      font-size: 13.5px;
      color: var(--muted);
      max-width: 80ch;
    }

    .fine p {
      margin: 0 0 8px;
    }

    @media (max-width: 640px) {
      li {
        grid-template-columns: 96px 1fr 70px;
      }

      .elements {
        display: none;
        gap: 10px;
      }
    }
  `,
  template: html`
    <div class="head">
      <div class="metrics" role="group" aria-label="Compression">
        <button fx-for="option of metrics" [class.active]="metric === option" [attr.aria-pressed]="metric === option ? 'true' : 'false'" (click)="metric = option">{{ labels[option] }}</button>
      </div>
      <span class="legend">JavaScript shipped, {{ labels[metric] }}, smaller is better · last column: how you get a native custom element</span>
    </div>

    <ol>
      <li fx-for="row of rows; track row.name" [class.flux]="row.flux" [attr.title]="row.note">
        <span class="name">{{ row.name }}<span class="version">{{ row.version }}</span></span>
        <div class="track"><div class="bar" [style.width]="row.width"></div></div>
        <span class="size">{{ row.size }} KB</span>
        <span class="elements" [class.native]="row.native">{{ row.elements }}</span>
      </li>
    </ol>

    <div class="verdict">
      <div><b>{{ timesSmaller('Angular') }}×</b><span>smaller than Angular</span></div>
      <div><b>{{ timesSmaller('React') }}×</b><span>smaller than React</span></div>
      <div><b>{{ percentSmaller('Vue') }}%</b><span>smaller than Vue</span></div>
    </div>

    <div class="fine">
      <p>
        Preact, Lit, Solid and Svelte ship less: they leave dependency injection, RxJS and
        template type-checking to you. flux's figure includes <code>@microphi/di</code>, RxJS and <code>reflect-metadata</code>.
      </p>
      <p>
        Method: {{ app }}, one per framework, built with each framework's default Vite setup (the Angular CLI for Angular), measured {{ measuredAt }}.
        {{ compression }}. Angular is measured twice: with zone.js, as its sample ships, and zoneless, as <code>ng new</code> generates today; the verdicts compare with zone.js.
      </p>
    </div>
  `,
})
export class SizeChart {
  metrics: Metric[] = ['gzip', 'brotli', 'raw'];
  labels = LABELS;
  metric: Metric = 'gzip';

  app = FOOTPRINTS.app;
  measuredAt = FOOTPRINTS.measuredAt;
  compression = FOOTPRINTS.compression;

  /** sorted by the selected metric; re-evaluated when `metric` is assigned */
  get rows(): Row[] {
    const metric = this.metric;
    const frameworks = [...FOOTPRINTS.frameworks].sort((a, b) => a.js[metric] - b.js[metric]);
    const largest = Math.max(...frameworks.map((framework) => framework.js[metric]));

    return frameworks.map((framework: Footprint) => ({
      name: framework.name,
      version: framework.version,
      size: kilobytes(framework.js[metric]),
      width: `${Math.max(1.5, (framework.js[metric] / largest) * 100)}%`,
      flux: framework.name === 'flux',
      note: framework.note,
      elements: CUSTOM_ELEMENTS[framework.name]?.how ?? '',
      native: CUSTOM_ELEMENTS[framework.name]?.native ?? false,
    }));
  }

  timesSmaller(name: string): string {
    return (footprintOf(name).js[this.metric] / footprintOf('flux').js[this.metric]).toFixed(1);
  }

  percentSmaller(name: string): string {
    return Math.round((1 - footprintOf('flux').js[this.metric] / footprintOf(name).js[this.metric]) * 100).toString();
  }
}
