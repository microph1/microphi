import { Component, EventEmitter, Input, Output, css, html } from '@microphi/flux';

/** a row of stars: [value] in, (rated) out, arrow keys on any star */
@Component({
  selector: 'star-rating',
  style: css`
    button { background: none; border: 0; font-size: 20px; cursor: pointer; }
    button.on { color: gold; }
  `,
  template: html`
    <button
      fx-for="star of stars; track star"
      [class.on]="star <= value"
      [style.opacity]="star <= value ? 1 : 0.4"
      [attr.aria-label]="'Rate ' + star + ' of ' + max"
      (click)="rate(star)"
      (keydown)="onKey($event)">★</button>
  `,
})
export class StarRating {
  @Input() value = 0;
  @Input() max = 5;
  @Output() rated = new EventEmitter<number>();

  get stars(): number[] {
    const stars: number[] = [];
    for (let star = 1; star <= this.max; star++) {
      stars.push(star);
    }
    return stars;
  }

  rate(star: number) {
    this.rated.emit(star);
  }

  onKey(event: KeyboardEvent) {
    if (event.key === 'ArrowRight') {
      this.rate(Math.min(this.max, this.value + 1));
    } else if (event.key === 'ArrowLeft') {
      this.rate(Math.max(0, this.value - 1));
    }
  }
}
