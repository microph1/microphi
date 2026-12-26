import { Component, Input, css, html } from '@microphi/flux';
import type { BenchRow, BenchView } from '../data/benchmarks';

interface Bar extends BenchRow {
  width: string;
  rangeLeft: string;
  rangeWidth: string;
  range: string;
}

/**
 * A measured comparison: tabs when there is more than one view, a bar per
 * framework (the median, with the spread of the runs as a band behind it),
 * and how flux fares against the big three. The updates chart; the size
 * chart has its own, with the custom-element column.
 */
@Component({
  selector: 'bench-panel',
  style: css`
    :host {
      display: block;
    }

    .head {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: end;
      gap: 14px 18px;
      margin-bottom: 22px;
    }

    .views {
      display: inline-flex;
      flex-wrap: wrap;
      padding: 3px;
      border: 1px solid var(--line);
      border-radius: var(--radius);
      background: rgba(7, 2, 15, 0.6);
    }

    .views button {
      padding: 7px 12px;
      font: 600 12px var(--font);
      letter-spacing: 0.1em;
      text-transform: uppercase;
      color: var(--muted);
      background: none;
      border: 0;
      border-radius: 2px;
      cursor: pointer;
    }

    .views button.active {
      color: var(--accent-ink);
      background: var(--cyan);
    }

    .views button:focus-visible {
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
      gap: 8px;
    }

    li {
      display: grid;
      grid-template-columns: 150px 1fr 88px;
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
      position: relative;
      height: 20px;
      background: repeating-linear-gradient(90deg, rgba(157, 134, 214, 0.08) 0 1px, transparent 1px 40px);
      border-bottom: 1px solid var(--line);
    }

    .bar {
      position: relative;
      height: 100%;
      background: linear-gradient(90deg, rgba(0, 229, 255, 0.15), rgba(0, 229, 255, 0.45));
      border-right: 2px solid var(--cyan);
      transition: width 600ms cubic-bezier(0.2, 0.8, 0.2, 1);
    }

    /* fastest to slowest run */
    .range {
      position: absolute;
      top: 7px;
      height: 6px;
      background: rgba(236, 226, 255, 0.28);
      border-left: 1px solid var(--ink-100);
      border-right: 1px solid var(--ink-100);
      transition: left 600ms, width 600ms;
    }

    .value {
      font: 600 14px var(--mono);
      text-align: right;
      white-space: nowrap;
    }

    li.baseline .name,
    li.baseline .value {
      color: var(--muted);
    }

    li.baseline .bar {
      background: repeating-linear-gradient(135deg, rgba(157, 134, 214, 0.16) 0 6px, transparent 6px 12px);
      border-right-color: var(--ink-300);
    }

    li.flux .name,
    li.flux .value {
      color: var(--magenta-hot);
    }

    li.flux .bar {
      background: linear-gradient(90deg, rgba(255, 43, 214, 0.25), rgba(255, 43, 214, 0.75));
      border-right-color: var(--magenta-hot);
    }

    .sr {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }

    .about {
      margin: 16px 0 0;
      font-size: 14px;
      line-height: 1.6;
      color: var(--ink-200);
      max-width: 80ch;
    }

    .verdict {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 1px;
      margin: 26px 0 0;
      padding: 0;
      list-style: none;
      background: var(--line);
      border: 1px solid var(--line);
    }

    .verdict li {
      display: block;
      padding: 16px 20px;
      background: var(--ink-950);
    }

    .verdict b {
      display: block;
      font: 600 30px var(--font);
      color: var(--ink-100);
    }

    .verdict li.favourable b {
      color: var(--amber);
    }

    .verdict span {
      font-size: 14px;
      color: var(--ink-200);
    }

    @media (max-width: 640px) {
      li {
        grid-template-columns: 104px 1fr 70px;
        gap: 10px;
      }

      .name {
        font-size: 14px;
      }

      .value {
        font-size: 13px;
      }

      .verdict {
        grid-template-columns: minmax(0, 1fr);
      }

      .verdict b {
        display: inline;
        margin-right: 8px;
        font-size: 24px;
      }
    }
  `,
  template: html`
    <div class="head">
      <div class="views" role="group" [attr.aria-label]="label" fx-if="views.length > 1">
        <button fx-for="option of views; track option.key" [class.active]="option.key === view.key" [attr.aria-pressed]="option.key === view.key ? 'true' : 'false'" (click)="selected = option.key">{{ option.label }}</button>
      </div>
      <span class="legend">{{ view.legend }}</span>
    </div>

    <ol [attr.aria-label]="view.legend">
      <li fx-for="bar of bars; track bar.name" [class.flux]="bar.flux" [class.baseline]="bar.baseline" [attr.title]="bar.note">
        <span class="name">{{ bar.name }}<span class="version">{{ bar.version }}</span></span>
        <div class="track">
          <div class="bar" [style.width]="bar.width"></div>
          <div class="range" [style.left]="bar.rangeLeft" [style.width]="bar.rangeWidth"></div>
        </div>
        <span class="value">{{ bar.label }}<span class="sr">, {{ bar.range }}</span></span>
      </li>
    </ol>

    <p class="about">{{ view.about }}</p>

    <ul class="verdict">
      <li fx-for="item of view.verdicts; track item.text" [class.favourable]="item.favourable"><b>{{ item.figure }}</b><span>{{ item.text }}</span></li>
    </ul>
  `,
})
export class BenchPanel {
  /** the views, the first one shown first */
  @Input() views: BenchView[] = [];
  /** names the group of tabs for assistive technology */
  @Input() label = 'View';

  selected: string | undefined = undefined;

  get view(): BenchView {
    return this.views.find((view) => view.key === this.selected) ?? this.views[0] ?? { key: '', label: '', legend: '', about: '', rows: [], verdicts: [] };
  }

  /** scaled to the slowest run on show, so a band never leaves its track */
  get bars(): Bar[] {
    const rows = this.view.rows;
    const largest = Math.max(...rows.map((row) => row.max), 0) || 1;
    const percent = (value: number) => `${((value / largest) * 100).toFixed(2)}%`;
    return rows.map((row) => ({
      ...row,
      width: `max(3px, ${percent(row.value)})`,
      rangeLeft: percent(row.min),
      rangeWidth: `max(2px, ${percent(row.max - row.min)})`,
      range: `runs from ${row.rangeLabel}`,
    }));
  }
}
