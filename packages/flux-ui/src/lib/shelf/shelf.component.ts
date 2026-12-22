import { Component, EventEmitter, Input, Output, css, html } from '@microphi/flux';
import { iconButtonStyles, icons, tokens as t } from '../tokens';

/**
 * A titled, horizontally scrolling row of cards: the cards are its content.
 * While `loading` it shows skeleton plates instead, and when `empty` it says
 * so. Optional "See all" link (`href`) and a refresh button that emits
 * `(refresh)`. Card width: `--fx-shelf-card`.
 */
@Component({
  selector: 'fx-shelf',
  style: css`
    ${iconButtonStyles}

    :host { display: flex; flex-direction: column; gap: 14px; min-width: 0; }

    .head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      min-height: 36px;
    }

    .heading {
      font-size: ${t.textXs};
      font-weight: 600;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: ${t.textMuted};
    }

    .actions { display: flex; align-items: center; gap: 4px; }

    .see-all {
      padding: 6px 12px;
      border-radius: 999px;
      color: ${t.textMuted};
      font-size: ${t.textXs};
      text-decoration: none;
      transition: background ${t.durationFast} ${t.ease}, color ${t.durationFast} ${t.ease};
    }

    .see-all:hover { background: ${t.fillHover}; color: ${t.text}; }
    .see-all:focus-visible { outline: 2px solid ${t.accent}; outline-offset: 2px; }

    .icon-button[disabled] { opacity: 0.4; pointer-events: none; }
    .icon-button[disabled] svg { animation: fx-spin 900ms linear infinite; }

    /* width 0 + min-width 100%: a row of cards must not widen the page */
    .track {
      display: grid;
      grid-auto-flow: column;
      grid-auto-columns: var(--fx-shelf-card, clamp(128px, 15vw, 164px));
      gap: 16px;
      overflow-x: auto;
      overscroll-behavior-x: contain;
      padding-bottom: 8px;
      width: 0;
      min-width: 100%;
      scroll-snap-type: x proximity;
      scrollbar-width: thin;
    }

    ::slotted(*) { scroll-snap-align: start; min-width: 0; }

    .plate {
      aspect-ratio: 1;
      border-radius: ${t.radiusM};
      background: linear-gradient(100deg, ${t.skeleton} 30%, ${t.fill} 50%, ${t.skeleton} 70%) 0 0 / 300% 100%;
      animation: fx-shimmer 1.4s ease-in-out infinite;
    }

    .empty { margin: 0; color: ${t.textMuted}; font-size: ${t.textS}; }

    @keyframes fx-shimmer { from { background-position: 100% 0; } to { background-position: 0 0; } }
    @keyframes fx-spin { to { transform: rotate(360deg); } }

    @media (prefers-reduced-motion: reduce) {
      .plate, .icon-button[disabled] svg { animation: none; }
    }
  `,
  template: html`
    <div class="head">
      <span class="heading">{{ heading }}</span>
      <div class="actions">
        <button type="button" class="icon-button" fx-if="refreshable"
                [attr.aria-label]="refreshLabel" [title]="refreshLabel"
                [disabled]="loading" (click)="refresh.emit()">${icons.refresh}</button>
        <a class="see-all" fx-if="href" href="{{ href }}">{{ seeAllText }}</a>
      </div>
    </div>

    <div class="track" fx-if="loading">
      <div class="plate" fx-for="n of plates; track n"></div>
    </div>
    <p class="empty" fx-if="!loading && empty">{{ emptyText }}</p>
    <div class="track" fx-if="!loading && !empty"><slot></slot></div>
  `,
})
export class Shelf {
  @Input() heading = '';
  /** shows a "See all" link to it */
  @Input() href?: string;
  @Input() seeAllText = 'See all';
  @Input() loading = false;
  /** nothing to show: the shelf says so rather than leaving a bare heading */
  @Input() empty = false;
  @Input() emptyText = 'Nothing here yet.';
  /** shows the refresh button */
  @Input() refreshable = false;
  @Input() refreshLabel = 'Refresh';

  @Output() refresh = new EventEmitter<void>();

  readonly plates = [1, 2, 3, 4, 5, 6];
}
