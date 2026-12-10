import { Component, HydrateFrom, OnDestroy, OnInit, OnViewInit, ViewChild, html, registerPipe } from '@microphi/flux';

declare module '@microphi/flux' {
  interface FluxPipes {
    verdict: (rating: number, max: number) => string;
  }
}

registerPipe('verdict', (rating: number, max: number) => rating === 0 ? 'not rated' : `${rating}/${max}`);

/** a parent: passes [value] down, listens to (rated), persists the rating */
@Component({
  selector: 'rating-panel',
  template: html`
    <h3 #summary>{{ rating | verdict:max }}</h3>
    <star-rating [value]="rating" [max]="max" (rated)="rating = $event.detail"></star-rating>
    <p class="hint" fx-if="hint">{{ hint }}</p>
    <button class="reset" [disabled]="rating === 0" (click)="rating = 0">Reset</button>
  `,
})
export class RatingPanel implements OnInit, OnViewInit, OnDestroy {
  @HydrateFrom(sessionStorage) rating = 0;
  max = 5;
  hint = '';
  summaryText = '';

  @ViewChild('summary') summary!: HTMLHeadingElement;

  private timer?: ReturnType<typeof setTimeout>;

  fxOnInit() {
    // assigned outside a handler: re-renders because hint is initialised
    this.timer = setTimeout(() => this.hint = 'Use the arrow keys too');
  }

  fxOnViewInit() {
    this.summaryText = this.summary.textContent ?? '';
  }

  fxOnDestroy() {
    clearTimeout(this.timer);
  }
}
