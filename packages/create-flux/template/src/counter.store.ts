import { Injectable } from '@microphi/di';
import { Effect, makeStore, Reduce, Store } from '@microphi/store';
import { Observable, of } from 'rxjs';

export interface CounterState {
  count: number;
}

export interface CounterActions {
  increment: (by: number) => Observable<number>;
  reset: () => Observable<void>;
}

/**
 * State in @microphi/store: each action is an effect (what happens) and a
 * reducer (how the state changes). Swap `of(by)` for an HTTP call and nothing
 * else changes; the store tracks loading and errors per action.
 */
@Injectable()
export class CounterStore extends Store<CounterState, CounterActions> implements makeStore<CounterState, CounterActions> {
  constructor() {
    super({ count: 0 });
  }

  @Effect()
  increment(by: number): Observable<number> {
    return of(by);
  }

  @Reduce()
  onIncrement(state: CounterState, by: number): CounterState {
    return { ...state, count: state.count + by };
  }

  @Effect()
  reset(): Observable<void> {
    return of(undefined);
  }

  @Reduce()
  onReset(state: CounterState): CounterState {
    return { ...state, count: 0 };
  }
}
