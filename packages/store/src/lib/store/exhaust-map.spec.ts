import { Observable, Subject } from 'rxjs';
import { Effect } from '../effect/effect';
import { Reduce } from '../reduce/reduce';
import { Store } from './store';
import { makeStore } from './types';

interface AuthState {
  token?: string;
}

interface AuthActions {
  readToken: (reason: string) => Observable<string>;
}

class AuthStore extends Store<AuthState, AuthActions> implements makeStore<AuthState, AuthActions> {
  /** one per effect run, completed by the test to settle it */
  runs: { reason: string; response: Subject<string> }[] = [];
  reduced: string[] = [];

  constructor() {
    super({});
  }

  @Effect('exhaustMap')
  readToken(reason: string): Observable<string> {
    const response = new Subject<string>();
    this.runs.push({ reason, response });
    return response;
  }

  @Reduce()
  onReadToken(state: AuthState, token: string): AuthState {
    this.reduced.push(token);
    return { ...state, token };
  }
}

describe('exhaustMap strategy', () => {
  let store: AuthStore;
  let loading: boolean[];

  beforeEach(() => {
    store = new AuthStore();
    loading = [];
    store.getLoadingFor('readToken').subscribe((value) => loading.push(value));
  });

  const settle = (index: number, token: string) => {
    store.runs[index].response.next(token);
    store.runs[index].response.complete();
  };

  it('drops a dispatch made while the effect is running', () => {
    store.dispatch('readToken', 'first');
    store.dispatch('readToken', 'second');

    expect(store.runs.map(({ reason }) => reason)).toEqual(['first']);

    settle(0, 'token-1');

    expect(store.reduced).toEqual(['token-1']);
    expect(store.runs).toHaveLength(1);
  });

  it('reports loading once, true exactly while the one effect runs', () => {
    store.dispatch('readToken', 'first');
    store.dispatch('readToken', 'second');

    expect(loading).toEqual([true]);

    settle(0, 'token-1');

    expect(loading).toEqual([true, false]);
  });

  it('runs again once the effect has completed', () => {
    store.dispatch('readToken', 'first');
    settle(0, 'token-1');

    store.dispatch('readToken', 'second');
    settle(1, 'token-2');

    expect(store.runs.map(({ reason }) => reason)).toEqual(['first', 'second']);
    expect(store.reduced).toEqual(['token-1', 'token-2']);
    expect(loading).toEqual([true, false, true, false]);
  });
});
