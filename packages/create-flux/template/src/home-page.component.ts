import { injector } from '@microphi/di';
import { Component, css, html } from '@microphi/flux';
import { EMPTY, Observable } from 'rxjs';
import { CounterStore } from './counter.store';

/**
 * `count$` is an Observable: the template reads its latest value. flux
 * subscribes while the element is on the page and unsubscribes when it
 * leaves, so there is no subscribe() and no cleanup here.
 */
@Component({
  selector: 'home-page',
  style: css`
    output {
      display: block;
      margin: 16px 0;
      font-size: 48px;
    }
  `,
  template: html`
    <h1>flux</h1>
    <output>{{ count$ }}</output>
    <button (click)="increment()">+1</button>
    <button (click)="reset()">reset</button>
  `,
})
export class HomePage {
  // initialised: only properties the instance owns are watched
  count$: Observable<number> = EMPTY;
  private store!: CounterStore;

  // services come from @microphi/di in fxOnInit, not the constructor
  fxOnInit() {
    this.store = injector(CounterStore);
    this.count$ = this.store.select((state) => state.count);
  }

  // in a handler count$ is the Observable itself: dispatch, don't read it
  increment() {
    this.store.dispatch('increment', 1);
  }

  reset() {
    this.store.dispatch('reset');
  }
}
