import { App, bootstrap, Component, html } from '@microphi/flux';

interface Row {
  id: number;
  value: number;
}

const TICKS = 1000;

@Component({
  selector: 'fx-app',
  template: html`
    <button id="increment" (click)="increment()">count is {{ count }}</button>
    <button id="ticks" (click)="ticks()">{{ total }} timer updates</button>
    <ul>
      <li fx-for="row of rows; track row.id">row {{ row.id }}: {{ row.value }}</li>
    </ul>
  `,
})
class FxAppComponent {
  count = 0;
  total = TICKS;
  rows: Row[] = Array.from({ length: 1000 }, (_, id) => ({ id, value: 0 }));

  increment() {
    this.rows[this.count % this.rows.length].value++;
    this.count++;
  }

  ticks() {
    let left = TICKS;
    const step = () => {
      this.count++;
      if (--left) setTimeout(step);
    };
    setTimeout(step);
  }
}

@App({
  declarations: [FxAppComponent],
})
class FluxApp {}

bootstrap(FluxApp);
