import { Component, EventEmitter, Input, Output, css, html } from '@microphi/flux';
import { iconButtonStyles, icons, tokens as t } from '../tokens';

/**
 * "26–50 of 238" with previous and next. Shows nothing when everything fits on
 * one page. Emits `(turn)` with the page index asked for (0-based).
 */
@Component({
  selector: 'fx-pager',
  style: css`
    ${iconButtonStyles}

    :host { display: block; }

    nav {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 6px;
      font-family: ${t.fontMono};
      font-size: ${t.textXs};
      color: ${t.textMuted};
      font-variant-numeric: tabular-nums;
    }

    span { margin-right: 6px; }

    .icon-button[disabled] { opacity: 0.3; pointer-events: none; }
  `,
  template: html`
    <nav fx-if="total > size" aria-label="Pages">
      <span>{{ page * size + 1 }}–{{ last() }} of {{ total }}</span>
      <button type="button" class="icon-button" aria-label="Previous page"
              [disabled]="page === 0" (click)="turn.emit(page - 1)">${icons.previous}</button>
      <button type="button" class="icon-button" aria-label="Next page"
              [disabled]="total <= last()" (click)="turn.emit(page + 1)">${icons.next}</button>
    </nav>
  `,
})
export class Pager {
  /** the page showing, 0-based */
  @Input() page = 0;
  /** items per page */
  @Input() size = 25;
  @Input() total = 0;

  @Output() turn = new EventEmitter<number>();

  /** the 1-based position of the last item on this page */
  last(): number {
    return Math.min((this.page + 1) * this.size, this.total);
  }
}
